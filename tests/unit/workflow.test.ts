// The deploy workflow is the one piece an owner runs but never reads. These
// checks keep it in step with the setup guide (docs/setup.md) and the build:
// started by hand, Pages permissions, the site address from the Pages settings
// (so a custom domain is picked up), the built folder uploaded as the artifact,
// and only GitHub's own actions, since every fork runs this with Pages rights.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEPLOY_WORKFLOW } from '../../src/core/project';
import { ROOT } from './helpers';

const WORKFLOWS = join(ROOT, '.github/workflows');
const read = (file: string) => readFileSync(join(WORKFLOWS, file), 'utf8');
const deploy = read(DEPLOY_WORKFLOW);
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
  scripts: Record<string, string>;
  engines: { node: string };
};

/** The lines of a block: those after `header` that are indented deeper than it. */
function block(yaml: string, header: RegExp): string[] {
  const lines = yaml.split('\n');
  const at = lines.findIndex((l) => header.test(l));
  if (at < 0) throw new Error(`No ${header} in the workflow`);
  const indent = /^ */.exec(lines[at]!)![0].length;
  const out: string[] = [];
  for (const line of lines.slice(at + 1)) {
    if (line.trim() === '' || line.trim().startsWith('#')) continue;
    if (/^ */.exec(line)![0].length <= indent) break;
    out.push(line.trim());
  }
  return out;
}

/** The lines of the job step that has a line matching `line`, from its `- ` onwards. */
function step(yaml: string, line: RegExp): string[] {
  const lines = yaml.split('\n');
  let start = lines.findIndex((l) => line.test(l));
  if (start < 0) throw new Error(`No ${line} in the workflow`);
  while (start > 0 && !/^\s*- /.test(lines[start]!)) start--;
  const marker = /^ */.exec(lines[start]!)![0].length;
  const out = [lines[start]!.replace(/^\s*- /, '').trim()];
  for (const l of lines.slice(start + 1)) {
    if (l.trim() === '' || l.trim().startsWith('#')) continue;
    if (/^ */.exec(l)![0].length <= marker) break;
    out.push(l.trim());
  }
  return out;
}

describe('the Publish menu workflow', () => {
  it('is the workflow the docs and the editor link to', () => {
    expect(existsSync(join(WORKFLOWS, DEPLOY_WORKFLOW))).toBe(true);
    expect(deploy).toMatch(/^name: Publish menu$/m);
  });

  it('runs only when started by hand, so the owner decides when a menu goes live', () => {
    expect(block(deploy, /^on:/)).toEqual(['workflow_dispatch:']);
  });

  it('has the permissions GitHub Pages needs, and nothing more', () => {
    expect(block(deploy, /^permissions:/).sort()).toEqual(['contents: read', 'id-token: write', 'pages: write']);
  });

  it('never cancels a deploy halfway', () => {
    expect(block(deploy, /^concurrency:/)).toEqual(['group: pages', 'cancel-in-progress: false']);
  });

  it('builds with the address from the Pages settings, so a custom domain is used', () => {
    expect(step(deploy, /^\s*id: pages$/)).toContain('uses: actions/configure-pages@v5');
    const build = step(deploy, /name: Check the menu and build the site/);
    expect(build).toContain('run: npm run build');
    expect(build).toContain('SITE_URL: ${{ steps.pages.outputs.base_url }}');
  });

  it('runs the same build as `npm run build`, ending with the site builder', () => {
    expect(pkg.scripts.build).toMatch(/node \.build\/tools\/site\.js$/);
    expect(readFileSync(join(ROOT, 'build/site.ts'), 'utf8')).toContain("join(ROOT, 'dist')");
  });

  it('uploads the built site as the Pages artifact and deploys only after a good build', () => {
    expect(step(deploy, /uses: actions\/upload-pages-artifact@/)).toContain('path: dist');
    const job = block(deploy, /^ {2}deploy:/);
    expect(job).toContain('needs: build');
    expect(job).toContain('name: github-pages');
    expect(job.some((l) => l.startsWith('uses: actions/deploy-pages@'))).toBe(true);
    // The deploy job only takes the artifact: it never checks out or builds anything.
    expect(job.some((l) => /checkout|npm/.test(l))).toBe(false);
  });

  it('installs from the lockfile without downloading test browsers', () => {
    const install = step(deploy, /name: Install/);
    expect(install).toContain('run: npm ci --no-audit --no-fund');
    expect(install).toContain("PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: '1'");
    expect(existsSync(join(ROOT, 'package-lock.json'))).toBe(true);
  });
});

describe('every workflow', () => {
  const files = readdirSync(WORKFLOWS).filter((f) => /\.ya?ml$/.test(f));

  it.each(files)('%s uses only GitHub’s own actions, pinned to a major version', (file) => {
    const uses = [...read(file).matchAll(/uses:\s*(\S+)/g)].map((m) => m[1]!);
    expect(uses.length).toBeGreaterThan(0);
    for (const action of uses) expect(action).toMatch(/^actions\/[a-z-]+@v\d+$/);
  });

  it.each(files)('%s uses a Node version the project supports', (file) => {
    const min = Number(/>=\s*(\d+)/.exec(pkg.engines.node)![1]);
    const versions = [...read(file).matchAll(/node-version:\s*(\d+)/g)].map((m) => Number(m[1]));
    expect(versions.length).toBeGreaterThan(0);
    for (const v of versions) expect(v).toBeGreaterThanOrEqual(min);
  });

  it.each(files)('%s has no tabs, which YAML does not allow', (file) => {
    expect(read(file)).not.toContain('\t');
  });
});
