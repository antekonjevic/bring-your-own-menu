// The two things Node builds. `npm run build` gives the project's own site:
// the welcome page, the editor and the demos, and never a venue's menu.
// `npm run render` turns an exported zip into a folder, with the code the
// editor's Export button runs, and refuses a broken file in plain words.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';

const menu = (name: string, extra: Record<string, unknown> = {}) => ({
  schemaVersion: 1,
  settings: { currency: 'EUR', languages: ['en'], defaultLanguage: 'en' },
  venue: { name },
  sections: [{ id: 'drinks', title: 'Drinks', items: [{ id: 'beer', name: 'Beer', prices: [{ amount: 4 }] }] }],
  ...extra,
});
const zip = (doc: unknown, more: Record<string, Uint8Array> = {}) => zipSync({ 'menu.json': strToU8(JSON.stringify(doc)), ...more });

function render(file: Uint8Array | string) {
  const tmp = mkdtempSync(join(tmpdir(), 'byom-render-'));
  writeFileSync(join(tmp, 'menu-site.zip'), file);
  const run = spawnSync(process.execPath, ['.build/tools/menu.js', join(tmp, 'menu-site.zip'), join(tmp, 'site')], { encoding: 'utf8' });
  return { ...run, site: join(tmp, 'site') };
}

test('the project site is the welcome page, the demos and the editor, with no menu of its own', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'byom-build-'));
  const run = spawnSync(process.execPath, ['.build/tools/site.js'], {
    env: { ...process.env, BYOM_OUT_DIR: tmp, SITE_URL: 'https://project.example/byom' },
    encoding: 'utf8',
  });
  expect(run.status, run.stderr).toBe(0);
  expect(readFileSync(join(tmp, 'index.html'), 'utf8')).toContain('A free QR menu website for your bar or restaurant');
  for (const page of ['demo/bar/index.html', 'demo/konoba/index.html', 'demo/studio/index.html', 'edit/index.html']) {
    expect(existsSync(join(tmp, page)), page).toBe(true);
  }
  // Demos are examples: found under the project's address, not indexed, and not offered as a menu to reopen.
  const demo = readFileSync(join(tmp, 'demo/bar/index.html'), 'utf8');
  expect(demo).toContain('<link rel="canonical" href="https://project.example/byom/demo/bar/">');
  expect(demo).toContain('<meta name="robots" content="noindex">');
  expect(readdirSync(tmp).sort()).toEqual(['demo', 'edit', 'index.html', 'static']);
  expect(existsSync(join(tmp, 'demo/bar/menu.json'))).toBe(false);
});

test('a broken menu is refused with a message the owner can act on, and nothing is written', () => {
  const bad = menu('Bad Bar');
  (bad.sections[0]!.items[0]!.prices[0] as { amount: unknown }).amount = 'four';
  const run = render(zip(bad));
  expect(run.status).toBe(1);
  expect(run.stderr).toContain('Section 1 “Drinks” › item 1 “Beer” › price 1 › amount: should be a number');
  expect(existsSync(join(run.site, 'index.html'))).toBe(false);
});

test('a file that is not a zip is refused with a plain explanation', () => {
  const run = render('hello');
  expect(run.status).toBe(1);
  expect(run.stderr).toContain('This file is not a zip file');
});

test("a menu from a newer version points to the editor on the project's site", () => {
  const run = render(zip({ ...menu('Future Bar'), schemaVersion: 2 }));
  expect(run.status).toBe(1);
  expect(run.stderr).toContain('newer version');
  expect(run.stderr).toContain('/edit/');
});

test("the menu's own address ends up in the rendered pages, and the zip's old pages do not", () => {
  const doc = menu('Domain Bar', { settings: { currency: 'EUR', languages: ['en', 'hr'], defaultLanguage: 'en', url: 'https://menu.example.com/' } });
  const run = render(zip(doc, { 'index.html': strToU8('<h1>Stale page from the last export</h1>'), 'static/menu.0000000000.css': strToU8('old{}') }));
  expect(run.status, run.stderr).toBe(0);
  const html = readFileSync(join(run.site, 'index.html'), 'utf8');
  expect(html).toContain('Domain Bar');
  expect(html).not.toContain('Stale page');
  expect(html).toContain('<link rel="canonical" href="https://menu.example.com/">');
  expect(html).toContain('<meta property="og:url" content="https://menu.example.com/">');
  expect(readFileSync(join(run.site, 'hr', 'index.html'), 'utf8')).toContain('<link rel="canonical" href="https://menu.example.com/hr/">');
  expect(existsSync(join(run.site, 'static/menu.0000000000.css'))).toBe(false);
  // The rendered folder can be zipped and opened in the editor again.
  expect(JSON.parse(readFileSync(join(run.site, 'menu.json'), 'utf8'))).toEqual(doc);
});

test('without an address the pages still work, with relative links only', () => {
  const run = render(zip(menu('Local Bar')));
  expect(run.status, run.stderr).toBe(0);
  const html = readFileSync(join(run.site, 'index.html'), 'utf8');
  expect(html).not.toContain('rel="canonical"');
  expect(html).not.toMatch(/(href|src)="\/(?!\/)/);
});
