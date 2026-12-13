import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { renderMenuSite } from '../../build/render';
import type { Menu } from '../../src/core/schema';
import { EXAMPLES, ROOT, example, minimal } from './helpers';

async function render(menu: Menu, files = new Map<string, Uint8Array>()) {
  const out = mkdtempSync(join(tmpdir(), 'byom-'));
  const result = await renderMenuSite(menu, files, out, { repoRoot: ROOT });
  const read = (p: string) => readFileSync(join(out, p), 'utf8');
  return { out, result, read, html: read('index.html') };
}

describe('the guest page', () => {
  it.each(EXAMPLES)('%s: one page per language, relative paths only, no inline styles', async (name) => {
    const { menu, files } = example(name);
    const { result, read } = await render(menu, files);
    expect(result.pages).toHaveLength(menu.settings.languages.length);
    for (const page of result.pages) {
      const html = read(page);
      expect(html).toContain('http-equiv="Content-Security-Policy"');
      expect(html).not.toMatch(/\sstyle="/);
      expect(html).not.toMatch(/<script>(?!<\/script>)/);
      expect(html).not.toMatch(/(?:href|src)="\/(?!\/)/);
    }
  });

  it.each(EXAMPLES)('%s: page, stylesheet and script stay under 40 KB compressed', async (name) => {
    const { menu, files } = example(name);
    const { out, html } = await render(menu, files);
    const statics = readdirSync(join(out, 'static')).filter((f) => /\.(css|js)$/.test(f));
    const bytes = [html, ...statics.map((f) => readFileSync(join(out, 'static', f), 'utf8'))]
      .map((s) => gzipSync(s).byteLength)
      .reduce((a, b) => a + b, 0);
    expect(bytes).toBeLessThan(40 * 1024);
  });

  it('escapes all venue content', async () => {
    const menu = minimal();
    menu.venue.name = '<img src=x onerror=alert(1)>';
    menu.sections[0]!.items[0]!.description = '<script>alert(1)</script>';
    const { html } = await render(menu);
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<script>alert');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });

  it('shows the menu text without JavaScript', async () => {
    const { menu, files } = example('bar');
    const { html } = await render(menu, files);
    for (const text of ['The Copper Tap', 'Bura Pale Ale', '€3.50', 'Spiced almonds', 'Tree nuts', 'hoppy2026']) expect(html).toContain(text);
  });

  it('marks sold-out items or hides them, by setting', async () => {
    const { menu, files } = example('bar');
    expect((await render(menu, files)).html).toContain('Sold out');
    menu.theme = { ...menu.theme, unavailable: 'hide' };
    const hidden = (await render(menu, files)).html;
    expect(hidden).not.toContain('Sour Cherry Gose');
    expect(hidden).not.toContain('Sold out');
  });

  it('renders the paused screen with the venue name and no items', async () => {
    const { menu, files } = example('bar');
    menu.settings.status = 'paused';
    const { html, read } = await render(menu, files);
    expect(html).toContain('The menu is temporarily unavailable');
    expect(html).not.toContain('Bura Pale Ale');
    expect(read('hr/index.html')).toContain('Jelovnik je privremeno nedostupan');
  });

  it('handles a menu with missing translations, no logo, no photos and one section', async () => {
    const menu = minimal();
    menu.settings.languages = ['en', 'de'];
    menu.sections[0]!.items[0]!.description = { en: 'Cold and fresh' };
    const { html, read } = await render(menu);
    const de = read('de/index.html');
    expect(de).toContain('lang="de"');
    expect(de).toContain('Cold and fresh');
    expect(de).toContain('href="../"');
    expect(html).not.toContain('class="nav"');
    expect(html).not.toContain('class="legend"');
    expect(html).not.toContain('class="logo"');
  });

  it('shows language pills for a few languages and a dropdown with full names for many', async () => {
    const few = minimal();
    few.settings.languages = ['en', 'de', 'hr', 'it'];
    const { html: fewHtml } = await render(few);
    expect(fewHtml).not.toContain('langs--many');
    expect(fewHtml).not.toContain('<details');

    const many = minimal();
    many.settings.languages = ['en', 'de', 'hr', 'it', 'fr', 'es', 'nl', 'pl'];
    const { html, read } = await render(many);
    expect(html).toContain('langs--many');
    expect(html).toMatch(/<summary>[\s\S]*English[\s\S]*<\/summary>/);
    expect(html).toContain('>Deutsch</a>');
    expect(html).toContain('>Polski</a>');
    expect(read('fr/index.html')).toMatch(/<summary>[\s\S]*Français[\s\S]*<\/summary>/);
  });

  it('loads only the fonts and layouts the menu uses', async () => {
    const { menu, files } = example('konoba');
    const { out } = await render(menu, files);
    expect(readdirSync(join(out, 'static/fonts')).sort()).toEqual([
      'fraunces-latin-ext.woff2',
      'fraunces-latin.woff2',
      'source-sans-latin-ext.woff2',
      'source-sans-latin.woff2',
    ]);
    const css = readdirSync(join(out, 'static')).find((f) => f.endsWith('.css'))!;
    const text = readFileSync(join(out, 'static', css), 'utf8');
    expect(text).toContain('.items--rows');
    expect(text).toContain('.items--list');
    expect(text).not.toContain('.items--cards');
  });
});
