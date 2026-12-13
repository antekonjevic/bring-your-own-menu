// The owner guides are the product for anyone who is not a developer: a broken
// link or a renamed button in them strands an owner halfway through setup.
// These checks keep the guides working and in step with the editor and the
// deploy workflow.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PROJECT_REPOSITORY, PROJECT_SITE, SETUP_GUIDE } from '../../src/core/project';
import { ROOT } from './helpers';

const GUIDES = [
  'README.md',
  'CONTRIBUTING.md',
  'SECURITY.md',
  'menu/README.md',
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

  it('point owners at the project, its site and its editor', () => {
    const setup = read('docs/setup.md');
    expect(setup).toContain(`${PROJECT_SITE}edit/`);
    expect(setup).toContain(PROJECT_REPOSITORY);
    expect(read('README.md')).toContain(`${PROJECT_SITE}edit/`);
    expect(repositoryPath(SETUP_GUIDE)).toBe('docs/setup.md');
  });
});

describe('the setup guide', () => {
  const headings = [...prose('docs/setup.md').matchAll(/^## (.+)$/gm)].map((m) => m[1]!);

  it('walks through the owner flow in order: build, export, fork, upload, Pages, run, check, domain, QR', () => {
    const flow = [
      /^1\. Build your menu/,
      /^2\. Export `menu\.zip`/,
      /^3\. Fork the project/,
      /^4\. Upload `menu\.zip` to your fork/,
      /^5\. Turn on GitHub Pages/,
      /^6\. Run the Publish menu workflow/,
      /^7\. Check your site/,
      /^8\. \(Optional\) Use your own domain/,
      /^9\. Print the QR code/,
    ];
    const found = flow.map((re) => headings.findIndex((h) => re.test(h)));
    expect(found.every((i) => i >= 0), `headings: ${headings.join(' | ')}`).toBe(true);
    expect(found).toEqual([...found].sort((a, b) => a - b));
  });

  it('has an overview table that links to every step', () => {
    const setupAnchors = anchors('docs/setup.md');
    const table = links('docs/setup.md').filter((l) => l.target.startsWith('#'));
    for (const re of [/^#1-/, /^#2-/, /^#3-/, /^#4-/, /^#5-/, /^#6-/, /^#7-/, /^#8-/, /^#9-/]) {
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

  it('sets Pages to deploy from GitHub Actions, not from a branch', () => {
    const setup = read('docs/setup.md');
    expect(setup).toMatch(/\*\*Source\*\*, choose \*\*GitHub Actions\*\*/);
    expect(setup).toContain('enable them');
  });
});

describe('publishing is a manual step everywhere', () => {
  const workflow = /^name: (.+)$/m.exec(readFileSync(join(ROOT, '.github/workflows/deploy.yml'), 'utf8'))![1]!;

  it.each(OWNER_GUIDES.filter((f) => /Upload files/.test(read(f))))(
    '%s: every upload is followed by running the workflow',
    (file) => {
      expect(read(file)).toContain(`**${workflow}**`);
      expect(read(file)).toContain('Run workflow');
    },
  );

  it.each(OWNER_GUIDES)('%s: does not promise that uploading alone rebuilds the site', (file) => {
    expect(read(file)).not.toMatch(/rebuilds (automatically|with)|on every push|is live a minute or two later/i);
  });

  it('the editor, the build summary and the welcome screen say the same', () => {
    for (const file of ['src/editor/components/PublishPanel.vue', 'build/site.ts', 'src/welcome/Welcome.vue']) {
      expect(read(file), file).toContain(workflow);
    }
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
    'Export menu.zip',
    "Your menu's address",
    'Download SVG (for print)',
    'Download PNG',
    'The published menu',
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
