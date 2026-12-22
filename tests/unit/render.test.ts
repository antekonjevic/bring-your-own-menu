import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import type { Menu } from '../../src/core/schema';
import { contentHash, renderMenuSite, type SiteOptions } from '../../src/site/render';
import { EXAMPLES, example, loadFont, minimal } from './helpers';

const decoder = new TextDecoder();

async function render(menu: Menu, files = new Map<string, Uint8Array>(), opts: Partial<SiteOptions> = {}) {
  const result = await renderMenuSite(menu, files, { loadFont, ...opts });
  const read = (p: string) => decoder.decode(result.files.get(p));
  /** File names directly inside a folder of the site. */
  const list = (dir: string) =>
    [...result.files.keys()].filter((p) => p.startsWith(`${dir}/`) && !p.slice(dir.length + 1).includes('/')).map((p) => p.slice(dir.length + 1));
  return { result, read, list, html: read('index.html') };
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
    const { html, read, list } = await render(menu, files);
    const statics = list('static').filter((f) => /\.(css|js)$/.test(f));
    const bytes = [html, ...statics.map((f) => read(`static/${f}`))]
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
    const { read, list } = await render(menu, files);
    expect(list('static/fonts').sort()).toEqual([
      'fraunces-latin-ext.woff2',
      'fraunces-latin.woff2',
      'source-sans-latin-ext.woff2',
      'source-sans-latin.woff2',
    ]);
    const css = list('static').find((f) => f.endsWith('.css'))!;
    const text = read(`static/${css}`);
    expect(text).toContain('.items--rows');
    expect(text).toContain('.items--list');
    expect(text).not.toContain('.items--cards');
  });
});

describe('the exported website', () => {
  it('holds everything a host needs and nothing else: pages, static files, photos', async () => {
    const { menu, files } = example('bar');
    const { result } = await render(menu, files);
    for (const path of result.files.keys()) {
      expect(path).toMatch(/^(?:(?:[a-z-]+\/)?index\.html|static\/menu\.[0-9a-f]{10}\.(?:css|js)|static\/fonts\/[a-z-]+\.woff2|assets\/.+)$/);
    }
    expect(result.files.has('index.html')).toBe(true);
  });

  it('adds menu.json only when asked, so demos do not carry it', async () => {
    const menu = minimal();
    expect((await render(menu)).result.files.has('menu.json')).toBe(false);
    const { read } = await render(menu, new Map(), { source: true });
    expect(JSON.parse(read('menu.json'))).toEqual(menu);
  });

  it("uses the menu's own address for canonical and share links, in every language", async () => {
    const menu = minimal();
    menu.settings.languages = ['en', 'hr'];
    menu.settings.url = 'https://menu.example.com/';
    const { html, read } = await render(menu);
    expect(html).toContain('<link rel="canonical" href="https://menu.example.com/">');
    expect(html).toContain('<meta property="og:url" content="https://menu.example.com/">');
    expect(html).toContain('<link rel="alternate" hreflang="hr" href="https://menu.example.com/hr/">');
    expect(read('hr/index.html')).toContain('<link rel="canonical" href="https://menu.example.com/hr/">');
  });

  it('works without an address, with relative links only', async () => {
    const { html } = await render(minimal());
    expect(html).not.toContain('rel="canonical"');
    expect(html).not.toMatch(/https?:\/\//);
  });

  it('is the same on every run, and names the stylesheet after its content', async () => {
    const { menu, files } = example('studio');
    const one = await render(menu, files);
    const two = await render(menu, files);
    expect([...two.result.files.keys()]).toEqual([...one.result.files.keys()]);
    for (const [path, bytes] of one.result.files) expect(two.result.files.get(path), path).toEqual(bytes);
    const css = one.list('static').find((f) => f.endsWith('.css'))!;
    expect(css).toBe(`menu.${contentHash(one.read(`static/${css}`))}.css`);
    menu.theme = { ...menu.theme, corners: 'sharp' };
    expect((await render(menu, files)).list('static')).not.toContain(css);
  });
});
