// The deploy build itself, run as the Publish menu workflow runs it: a broken bundle fails with a readable message, a
// browser-renamed newer bundle wins, an empty menu folder gives the welcome
// screen, and the address from the Pages settings ends up in the page.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';

const menu = (name: string, exportedAt?: string, extra: Record<string, unknown> = {}) => ({
  schemaVersion: 1,
  ...(exportedAt ? { exportedAt } : {}),
  settings: { currency: 'EUR', languages: ['en'], defaultLanguage: 'en' },
  venue: { name },
  sections: [{ id: 'drinks', title: 'Drinks', items: [{ id: 'beer', name: 'Beer', prices: [{ amount: 4 }] }] }],
  ...extra,
});
const zip = (doc: unknown) => zipSync({ 'menu.json': strToU8(JSON.stringify(doc)) });

function build(bundles: Record<string, Uint8Array | string>, env: Record<string, string> = {}) {
  const tmp = mkdtempSync(join(tmpdir(), 'byom-build-'));
  mkdirSync(join(tmp, 'menu'));
  for (const [name, bytes] of Object.entries(bundles)) writeFileSync(join(tmp, 'menu', name), bytes);
  const summary = join(tmp, 'summary.md');
  writeFileSync(summary, '');
  const run = spawnSync(process.execPath, ['.build/tools/site.js'], {
    env: { ...process.env, BYOM_MENU_DIR: join(tmp, 'menu'), BYOM_OUT_DIR: join(tmp, 'site'), GITHUB_STEP_SUMMARY: summary, ...env },
    encoding: 'utf8',
  });
  return { ...run, summary: readFileSync(summary, 'utf8'), site: join(tmp, 'site') };
}

test('a broken bundle fails the build with a message the owner can act on', () => {
  const bad = menu('Bad Bar');
  (bad.sections[0]!.items[0]!.prices[0] as { amount: unknown }).amount = 'four';
  const run = build({ 'menu.zip': zip(bad) });
  expect(run.status).toBe(1);
  expect(run.stderr).toContain('Section 1 “Drinks” › item 1 “Beer” › price 1 › amount: should be a number');
  expect(run.summary).toContain('Your menu was not published');
  expect(run.summary).toContain('Your current menu is still live');
  expect(existsSync(join(run.site, 'index.html'))).toBe(false);
});

test('a file that is not a bundle fails with a plain explanation', () => {
  const run = build({ 'menu.zip': 'hello' });
  expect(run.status).toBe(1);
  expect(run.summary).toContain('This file is not a zip file');
});

test('a menu from a newer version asks the owner to sync the fork', () => {
  const run = build({ 'menu.zip': zip({ ...menu('Future Bar'), schemaVersion: 2 }) });
  expect(run.status).toBe(1);
  expect(run.summary).toContain('Sync fork');
});

test('the most recently exported bundle is published, even when the browser renamed it', () => {
  const run = build({
    'menu.zip': zip(menu('Old Name', '2026-12-01T10:00:00Z')),
    'menu (1).zip': zip(menu('New Name', '2026-12-10T10:00:00Z')),
  });
  expect(run.status).toBe(0);
  const html = readFileSync(join(run.site, 'index.html'), 'utf8');
  expect(html).toContain('New Name');
  expect(run.summary).toContain('the newest was used');
  expect(existsSync(join(run.site, 'menu.zip'))).toBe(true);
  expect(existsSync(join(run.site, 'edit', 'index.html'))).toBe(true);
});

test('with no bundle, the run publishes the welcome screen, the demos and the editor, and says why', () => {
  const run = build({ 'README.md': '# Your menu goes here', 'menu.json': '{}' }, { GITHUB_ACTIONS: 'true' });
  expect(run.status).toBe(0);
  expect(run.summary).toContain('No menu published yet');
  expect(run.summary).toContain('run **Publish menu** again');
  // A menu.json uploaded instead of menu.zip is pointed out, not silently dropped.
  expect(run.stdout).toContain('::warning title=Ignored file::menu/menu.json is not a menu bundle');
  expect(run.stdout).not.toContain('README.md is not');
  expect(readFileSync(join(run.site, 'index.html'), 'utf8')).toContain('A free QR menu website for your bar or restaurant');
  for (const page of ['demo/bar/index.html', 'demo/konoba/index.html', 'demo/studio/index.html', 'edit/index.html', '.nojekyll']) {
    expect(existsSync(join(run.site, page)), page).toBe(true);
  }
  expect(existsSync(join(run.site, 'menu.zip'))).toBe(false);
});

test('the address from the Pages settings, such as a custom domain, is used in the published page', () => {
  const run = build(
    { 'menu.zip': zip(menu('Domain Bar', '2026-12-10T10:00:00Z', { settings: { currency: 'EUR', languages: ['en', 'hr'], defaultLanguage: 'en' } })) },
    { SITE_URL: 'https://menu.example.com' },
  );
  expect(run.status).toBe(0);
  const html = readFileSync(join(run.site, 'index.html'), 'utf8');
  expect(html).toContain('<link rel="canonical" href="https://menu.example.com/">');
  expect(html).toContain('<meta property="og:url" content="https://menu.example.com/">');
  expect(readFileSync(join(run.site, 'hr', 'index.html'), 'utf8')).toContain('<link rel="canonical" href="https://menu.example.com/hr/">');
  expect(run.summary).toContain('Live at https://menu.example.com/');
});

test('without a Pages address the page still works, with relative links only', () => {
  const run = build({ 'menu.zip': zip(menu('Local Bar', '2026-12-10T10:00:00Z')) });
  expect(run.status).toBe(0);
  const html = readFileSync(join(run.site, 'index.html'), 'utf8');
  expect(html).not.toContain('rel="canonical"');
  expect(html).not.toMatch(/(href|src)="\/(?!\/)/);
});
