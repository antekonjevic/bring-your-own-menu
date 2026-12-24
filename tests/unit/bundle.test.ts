import { strFromU8, strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { BundleError, readBundle, writeZip } from '../../src/core/bundle';
import { validateMenu } from '../../src/core/validate';
import { renderMenuSite } from '../../src/site/render';
import { bundleZip, example, loadFont, minimal } from './helpers';

const json = (v: unknown) => strToU8(JSON.stringify(v));
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

const fails = (entries: Record<string, Uint8Array>, message: RegExp) =>
  expect(() => readBundle(zipSync(entries))).toThrowError(message);

describe('bundles', () => {
  it('round-trips a menu with its photos', () => {
    const { menu, files } = example('konoba');
    const back = readBundle(bundleZip(menu, files));
    expect(back.menu).toEqual(menu);
    expect([...back.files.keys()].sort()).toEqual([...files.keys()].sort());
    expect(validateMenu(back.menu, new Set(back.files.keys())).ok).toBe(true);
  });

  it('refuses paths that point outside the bundle', () => {
    fails({ 'menu.json': json(minimal()), 'assets/../../evil.png': PNG }, /outside the bundle/);
  });
  it('refuses files that are not images in the assets folder', () => {
    fails({ 'menu.json': json(minimal()), 'notes.html': strToU8('<h1>x</h1>') }, /may only hold menu.json and image files/);
    fails({ 'menu.json': json(minimal()), 'assets/run.js': strToU8('alert(1)') }, /may only hold/);
  });
  it('refuses an image whose content does not match its name', () => {
    fails({ 'menu.json': json(minimal()), 'assets/photo.png': strToU8('not a png') }, /not the kind of image/);
  });
  it('refuses SVG files with scripts', () => {
    fails({ 'menu.json': json(minimal()), 'assets/logo.svg': strToU8('<svg><script>alert(1)</script></svg>') }, /contains a script/);
    fails({ 'menu.json': json(minimal()), 'assets/logo.svg': strToU8('<svg onload="alert(1)"></svg>') }, /event handlers/);
  });
  it('refuses a zip with a damaged file instead of opening it with a wrong price', () => {
    const zip = zipSync({ 'menu.json': strToU8(JSON.stringify(minimal())) }, { level: 0 });
    const at = strFromU8(zip, true).indexOf('"amount":') + 9;
    expect(readBundle(zip).menu).toEqual(minimal());
    zip[at] = zip[at]! ^ 1;
    expect(() => readBundle(zip)).toThrowError(/damaged/);
  });
  it('explains a missing or broken menu.json', () => {
    fails({ 'assets/a.png': PNG }, /has no menu.json/);
    fails({ 'menu.json': strToU8('{ "schemaVersion": 1, ') }, /not valid JSON/);
  });
  it('explains a file that is not a zip', () => {
    expect(() => readBundle(strToU8('hello'))).toThrowError(BundleError);
  });
  it('accepts a bundle zipped from a folder, ignoring macOS extras', () => {
    const b = readBundle(zipSync({ 'menu/menu.json': json(minimal()), '__MACOSX/menu/._menu.json': strToU8('x'), 'menu/.DS_Store': strToU8('x') }));
    expect(b.menu).toEqual(minimal());
  });
  it('enforces the size limit', () => {
    expect(() => readBundle(bundleZip(minimal()), { maxBytes: 10 })).toThrowError(/more than the limit/);
  });
});

describe('an exported website', () => {
  it('opens again as the menu and photos it was made from', async () => {
    const { menu, files } = example('konoba');
    const site = await renderMenuSite(menu, files, { loadFont, source: true });
    expect([...site.files.keys()]).toEqual(expect.arrayContaining(['index.html', 'en/index.html', 'menu.json', 'assets/logo.svg']));
    const back = readBundle(writeZip(site.files));
    expect(back.menu).toEqual(menu);
    expect([...back.files.keys()].sort()).toEqual([...files.keys()].sort());
  });

  it('opens when it was unzipped and zipped again from its folder', async () => {
    const site = await renderMenuSite(minimal(), new Map(), { loadFont, source: true });
    const refolded = new Map([...site.files].map(([path, bytes]) => [`menu-site/${path}`, bytes] as const));
    expect(readBundle(writeZip(refolded)).menu).toEqual(minimal());
  });

  it('skips only the generated pages and static files, and still refuses anything else', () => {
    const page = strToU8('<h1>x</h1>');
    const ok = readBundle(zipSync({ 'menu.json': json(minimal()), 'index.html': page, 'hr/index.html': page, 'static/menu.1.js': strToU8('x') }));
    expect(ok.files.size).toBe(0);
    fails({ 'menu.json': json(minimal()), 'index.html': page, 'extra/run.js': strToU8('alert(1)') }, /may only hold/);
    fails({ 'menu.json': json(minimal()), 'static/../../evil.js': strToU8('x') }, /outside the bundle/);
  });
});
