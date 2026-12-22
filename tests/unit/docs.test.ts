// The owner guides are the product for anyone who is not a developer: a broken
// link or a renamed button in them strands an owner halfway through setup.
// These checks keep the guides working and in step with the editor, and keep
// them from sending owners back to the old way of publishing (a fork on GitHub Pages).
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXPORT_NAME, HOSTING_GUIDE, PROJECT_REPOSITORY, PROJECT_SITE, SETUP_GUIDE } from '../../src/core/project';
import { ROOT } from './helpers';

const GUIDES = [
  'README.md',
  'CONTRIBUTING.md',
  'SECURITY.md',
  ...readdirSync(join(ROOT, 'docs'))
    .filter((f) => f.endsWith('.md'))
    .map((f) => `docs/${f}`),
];
const OWNER_GUIDES = GUIDES.filter(
  (f) => !['CONTRIBUTING.md', 'SECURITY.md', 'docs/architecture.md', 'docs/extending.md', 'docs/design.md', 'docs/testing.md'].includes(f),
);
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8');
/** Markdown without fenced code blocks, where links and headings are not links and headings. */
const prose = (file: string) => read(file).replace(/^```[\s\S]*?^```/gm, '');

/** GitHub's heading anchors: lower case, punctuation dropped, spaces to dashes, repeats numbered. */
function anchors(file: string): Set<string> {
  const seen = new Map<string, number>();
  const out = new Set<string>();
  for (const [, text] of prose(file).matchAll(/^#{1,6}\s+(.+?)\s*#*$/gm)) {
    const base = text!
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '')
      .replace(/ /g, '-');
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    out.add(n ? `${base}-${n}` : base);
  }
  return out;
}

interface Link {
  file: string;
  target: string;
}

function links(file: string): Link[] {
  return [...prose(file).matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)].map((m) => ({ file, target: m[1]! }));
}

/** A link to this repository on GitHub, as the local path it points to. */
function repositoryPath(target: string): string | null {
  const m = new RegExp(`^${PROJECT_REPOSITORY.replace(/[.]/g, '\\.')}/(?:blob|tree)/main/([^#]*)(#.*)?$`).exec(target);
  return m ? `${m[1]}${m[2] ?? ''}` : null;
}

describe('the guides', () => {
  const all = GUIDES.flatMap(links);

  it('have links to check', () => {
    expect(all.length).toBeGreaterThan(30);
  });

  it.each(GUIDES)('%s: every link to a file or heading in the repository works', (file) => {
    const broken: string[] = [];
    for (const { target } of links(file)) {
      if (/^(mailto:|https?:)/.test(target) && !repositoryPath(target)) continue;
      const local = repositoryPath(target);
      const [path, hash] = (local ?? target).split('#') as [string, string | undefined];
      const resolved = local !== null ? path : path ? relative(ROOT, join(dirname(join(ROOT, file)), path)) : file;
      if (!existsSync(join(ROOT, resolved))) {
        broken.push(`${target} (no file ${resolved})`);
        continue;
      }
      if (hash && resolved.endsWith('.md') && !anchors(resolved).has(hash)) {
        broken.push(`${target} (no heading #${hash} in ${resolved}; there are: ${[...anchors(resolved)].join(', ')})`);
      }
    }
    expect(broken).toEqual([]);
  });

  it('point owners at the editor on the project site, and the editor points back at guides that exist', () => {
    expect(read('docs/setup.md')).toContain(`${PROJECT_SITE}edit/`);
    expect(read('README.md')).toContain(`${PROJECT_SITE}edit/`);
    for (const guide of [SETUP_GUIDE, HOSTING_GUIDE]) {
      const path = repositoryPath(guide);
      expect(path && existsSync(join(ROOT, path)), guide).toBe(true);
    }
  });

  it('name the exported file as the editor does', () => {
    for (const file of ['README.md', 'docs/setup.md', 'docs/hosting.md', 'docs/publishing.md']) {
      expect(read(file), file).toContain(`\`${EXPORT_NAME}\``);
    }
    expect(read('src/welcome/Welcome.vue')).toContain(EXPORT_NAME);
  });
});

describe('the setup guide', () => {
  const headings = [...prose('docs/setup.md').matchAll(/^## (.+)$/gm)].map((m) => m[1]!);

  it('walks through the owner flow in order: build, export, put online, check, QR', () => {
    const flow = [
      /^1\. Build your menu/,
      /^2\. Export your website/,
      /^3\. Put it online/,
      /^4\. Check your site/,
      /^5\. Print the QR code/,
    ];
    const found = flow.map((re) => headings.findIndex((h) => re.test(h)));
    expect(found.every((i) => i >= 0), `headings: ${headings.join(' | ')}`).toBe(true);
    expect(found).toEqual([...found].sort((a, b) => a - b));
    expect(headings.filter((h) => /^\d\. /.test(h))).toHaveLength(flow.length);
  });

  it('has an overview table that links to every step', () => {
    const setupAnchors = anchors('docs/setup.md');
    const table = links('docs/setup.md').filter((l) => l.target.startsWith('#'));
    for (const re of [/^#1-/, /^#2-/, /^#3-/, /^#4-/, /^#5-/]) {
      const link = table.find((l) => re.test(l.target));
      expect(link, `no link to step ${re}`).toBeDefined();
      expect(setupAnchors.has(link!.target.slice(1))).toBe(true);
    }
  });

  it('is the list of steps owners pick from when asking for help', () => {
    const form = read('.github/ISSUE_TEMPLATE/setup-help.yml');
    const options = [...form.matchAll(/^ {8}- (\d\. .+)$/gm)].map((m) => m[1]!);
    const steps = headings
      .filter((h) => /^\d\. /.test(h))
      .map((h) => h.replace(/`/g, '').replace('(Optional) ', ''));
    expect(options).toEqual(steps);
  });

  it('sends owners to the hosting guide for the one step that happens outside the editor', () => {
    const step = /## 3\. Put it online\n([\s\S]*?)\n## /.exec(read('docs/setup.md'))![1]!;
    expect(step).toContain('(hosting.md)');
  });
});

// Hosting a venue's menu on GitHub Pages is against its terms, so nothing an
// owner reads may lead there: no fork, no workflow, no github.io address.
describe('owners are never sent to GitHub to host their menu', () => {
  const OLD_FLOW = /\bforks?\b|Sync fork|Publish menu|Run workflow|Actions tab|github\.io\/[<y]|menu\.zip/i;
  const OWNER_FACING = [
    ...OWNER_GUIDES,
    'src/welcome/Welcome.vue',
    'src/editor/components/PublishPanel.vue',
    'src/editor/components/StartScreen.vue',
    'src/editor/components/VenuePanel.vue',
    '.github/ISSUE_TEMPLATE/setup-help.yml',
  ];

  it.each(OWNER_FACING)('%s: no fork, workflow or github.io address', (file) => {
    const hit = OLD_FLOW.exec(read(file));
    expect(hit?.[0], file).toBeUndefined();
  });

  it.each(OWNER_FACING)('%s: GitHub Pages is only ever named as a place not to host a menu', (file) => {
    for (const line of read(file).split('\n').filter((l) => /GitHub Pages/i.test(l))) {
      expect(line, file).toMatch(/not allowed/);
    }
  });

  it('the hosting guide says what any host must do, and why GitHub Pages is not one of them', () => {
    const hosting = read('docs/hosting.md');
    expect(hosting).toMatch(/## What the host must do/);
    expect(hosting).toMatch(/GitHub Pages[^.\n]*not allowed/);
    expect(hosting).toContain('index.html');
  });

  it('the repository carries no folder or workflow for building a venue menu', () => {
    expect(existsSync(join(ROOT, 'menu'))).toBe(false);
    const deploy = read('.github/workflows/deploy.yml');
    expect(deploy).toMatch(/^name: Deploy the project site$/m);
    expect(deploy).not.toMatch(/menu\.zip|Publish menu/);
    expect(read('build/site.ts')).not.toMatch(/readBundle|MENU_DIR/);
  });
});

describe('the editor labels the guides quote', () => {
  const editor = readdirSync(join(ROOT, 'src/editor'), { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.(vue|ts)$/.test(f))
    .map((f) => read(`src/editor/${f}`))
    .join('\n');
  const labels = [
    'Start from scratch',
    'Open…',
    'Sections & items',
    'Translations',
    'Export & QR',
    'Export website',
    "Your menu's address",
    'Download SVG (for print)',
    'Download PNG',
    'Import a file',
    'Download the CSV template',
    'Pause the menu',
    'Add photo',
    'Items without a photo',
  ];

  it.each(labels)('“%s” is in the guides and in the editor', (label) => {
    expect(OWNER_GUIDES.some((f) => read(f).includes(label)), 'not quoted by any guide').toBe(true);
    expect(editor.includes(label), 'not in the editor').toBe(true);
  });

  it('no guide quotes the old QR field name', () => {
    for (const f of OWNER_GUIDES) expect(read(f), f).not.toContain('**Your own domain**');
  });
});
