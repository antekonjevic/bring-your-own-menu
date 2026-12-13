import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { BundleError, peekExportedAt, readBundle, writeBundle } from '../../src/core/bundle';
import { validateMenu } from '../../src/core/validate';
import { example, minimal } from './helpers';

const json = (v: unknown) => strToU8(JSON.stringify(v));
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

describe('bundles', () => {
  it('round-trips a menu with its photos', () => {
    const { menu, files } = example('konoba');
    const zip = writeBundle(menu, files);
    const back = readBundle(zip);
    expect(back.menu).toEqual(menu);
    expect([...back.files.keys()].sort()).toEqual([...files.keys()].sort());
    expect(validateMenu(back.menu, new Set(back.files.keys())).ok).toBe(true);
  });

  const fails = (entries: Record<string, Uint8Array>, message: RegExp) =>
    expect(() => readBundle(zipSync(entries))).toThrowError(message);

  it('refuses paths that point outside the bundle', () => {
    fails({ 'menu.json': json(minimal()), 'assets/../../evil.png': PNG }, /outside the bundle/);
  });
  it('refuses files that are not images in the assets folder', () => {
    fails({ 'menu.json': json(minimal()), 'index.html': strToU8('<h1>x</h1>') }, /may only hold menu.json and image files/);
    fails({ 'menu.json': json(minimal()), 'assets/run.js': strToU8('alert(1)') }, /may only hold/);
  });
  it('refuses an image whose content does not match its name', () => {
    fails({ 'menu.json': json(minimal()), 'assets/photo.png': strToU8('not a png') }, /not the kind of image/);
  });
  it('refuses SVG files with scripts', () => {
    fails({ 'menu.json': json(minimal()), 'assets/logo.svg': strToU8('<svg><script>alert(1)</script></svg>') }, /contains a script/);
    fails({ 'menu.json': json(minimal()), 'assets/logo.svg': strToU8('<svg onload="alert(1)"></svg>') }, /event handlers/);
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
    expect(() => readBundle(writeBundle(minimal(), new Map()), { maxBytes: 10 })).toThrowError(/more than the limit/);
  });
  it('reads the export date for choosing the newest bundle', () => {
    expect(peekExportedAt(writeBundle({ ...minimal(), exportedAt: '2026-12-01T10:00:00Z' }, new Map()))).toBe(Date.parse('2026-12-01T10:00:00Z'));
    expect(peekExportedAt(writeBundle(minimal(), new Map()))).toBeUndefined();
  });
});
