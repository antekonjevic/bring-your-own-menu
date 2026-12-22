// menu → website (docs/architecture.md, "The exported website"). Renders one
// menu to a set of static files: one page per language, one stylesheet, one
// small script, the fonts it uses, its photos and its menu.json.
//
// This runs in the editor (the owner's browser) when a menu is exported, and
// in Node for the demo menus, the tests and `npm run render`. It therefore
// touches no file system and no Node or DOM API: files come in and go out as bytes.

import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { menuJsonBytes } from '../core/bundle';
import { fonts } from '../core/catalog';
import { escapeHtml } from '../core/format';
import { type Menu, referencedAssets } from '../core/schema';
import { fontFaceCss, resolveTheme, themeCss, usedFonts, usedLayouts } from '../core/theme';
import guestJs from '../guest/guest.js?raw';
import MenuComponent from '../menu/Menu.vue';
import { menuCss, minifyCss } from '../menu/styles';
import { createView, type MenuView } from '../menu/view';

// The host is unknown, so the policy travels in the page itself, not in a header.
export const CSP = [
  "default-src 'none'",
  "img-src 'self' data: blob:",
  "style-src 'self'",
  "font-src 'self'",
  "script-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

export interface SiteOptions {
  /** The bytes of a font file in src/fonts, by its file name. */
  loadFont: (file: string) => Promise<Uint8Array>;
  /**
   * Absolute URL the menu is served at (with trailing slash), for share
   * metadata. Defaults to the address stored in the menu (settings.url).
   */
  siteUrl?: string | undefined;
  /** Adds a robots meta tag (demos are not indexed). */
  noindex?: boolean;
  /** Adds menu.json, so the exported website can be opened in the editor again. */
  source?: boolean;
}

export interface Site {
  /** Every file of the website, by its path relative to the site's folder. */
  files: Map<string, Uint8Array>;
  pages: string[];
  bytes: { html: number; css: number; js: number };
}

const encoder = new TextEncoder();

/**
 * A short content hash for file names, so a changed stylesheet or script gets
 * a new address and no cache serves the old one. FNV-1a, twice; not
 * cryptographic. (Web Crypto is not used: browsers only offer it over HTTPS.)
 */
export function contentHash(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x85ebca6b);
  }
  const hex = (n: number) => (n >>> 0).toString(16).padStart(8, '0');
  return (hex(a) + hex(b)).slice(0, 10);
}

/** Light minification for the guest script: drop comment lines and indentation. */
export function minifyJs(js: string): string {
  return js
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('//'))
    .join('\n');
}

export async function renderMenuHtml(view: MenuView): Promise<string> {
  return renderToString(createSSRApp(MenuComponent, { view }));
}

interface PageInput {
  view: MenuView;
  menu: Menu;
  body: string;
  prefix: string;
  css: string;
  js: string;
  preloadFonts: string[];
  siteUrl: string | undefined;
  noindex: boolean;
}

export function menuPage(p: PageInput): string {
  const { view, menu } = p;
  const e = escapeHtml;
  const title = view.paused ? view.venue.name : `${view.venue.name} · ${view.labels.menu}`;
  const description = view.venue.tagline || `${view.venue.name} · ${view.labels.menu}`;
  const def = menu.settings.defaultLanguage;
  const pageUrl = (lang: string) => (p.siteUrl ? `${p.siteUrl}${lang === def ? '' : `${lang}/`}` : undefined);
  const head: string[] = [
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<meta http-equiv="Content-Security-Policy" content="${CSP}">`,
    `<title>${e(title)}</title>`,
    `<meta name="description" content="${e(description)}">`,
    `<meta name="theme-color" content="${view.theme.colors.background}">`,
    `<meta name="color-scheme" content="${view.theme.scheme}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:title" content="${e(title)}">`,
    `<meta property="og:description" content="${e(description)}">`,
    `<meta property="og:locale" content="${e(view.lang.replace('-', '_'))}">`,
  ];
  if (p.noindex) head.push('<meta name="robots" content="noindex">');
  const url = pageUrl(view.lang);
  if (url) {
    head.push(`<meta property="og:url" content="${e(url)}">`, `<link rel="canonical" href="${e(url)}">`);
    for (const lang of menu.settings.languages) {
      head.push(`<link rel="alternate" hreflang="${e(lang)}" href="${e(pageUrl(lang)!)}">`);
    }
    if (menu.venue.logo && !menu.venue.logo.endsWith('.svg')) {
      head.push(`<meta property="og:image" content="${e(p.siteUrl + menu.venue.logo)}">`);
    }
  }
  head.push(
    menu.venue.logo && !view.paused
      ? `<link rel="icon" href="${e(p.prefix + menu.venue.logo)}">`
      : '<link rel="icon" href="data:,">',
  );
  for (const file of p.preloadFonts) {
    head.push(`<link rel="preload" href="${p.prefix}static/fonts/${file}" as="font" type="font/woff2" crossorigin>`);
  }
  head.push(`<link rel="stylesheet" href="${p.prefix}${p.css}">`);
  head.push(`<script src="${p.prefix}${p.js}" defer></script>`);

  const langs = menu.settings.languages.join(' ');
  return (
    `<!doctype html>\n<html lang="${e(view.lang)}" dir="${view.dir}" data-langs="${e(langs)}" data-default-lang="${e(def)}">\n` +
    `<head>\n${head.join('\n')}\n</head>\n<body>\n${p.body}\n</body>\n</html>\n`
  );
}

/**
 * Renders a validated menu to a website. `files` holds the menu's images.
 * Every path in the result is relative, so the site works at the root of a
 * domain and in any folder of any host.
 */
export async function renderMenuSite(menu: Menu, files: ReadonlyMap<string, Uint8Array>, opts: SiteOptions): Promise<Site> {
  const out = new Map<string, Uint8Array>();
  const theme = resolveTheme(menu.theme);
  const paused = menu.settings.status === 'paused';
  const siteUrl = opts.siteUrl ?? menu.settings.url;
  const fontIds = usedFonts(theme);
  const fontFiles = fontIds.flatMap((id) => [fonts[id]!.files.latin, fonts[id]!.files['latin-ext']]);

  // Stylesheet: fonts, theme variables, base, and only the layouts this menu uses.
  const css = minifyCss(
    [fontFaceCss(fontIds, (file) => `fonts/${file}`), themeCss(theme), menuCss(paused ? [] : usedLayouts(menu))].join(
      '\n',
    ),
  );
  const cssPath = `static/menu.${contentHash(css)}.css`;
  const js = minifyJs(guestJs);
  const jsPath = `static/menu.${contentHash(js)}.js`;
  out.set(cssPath, encoder.encode(css));
  out.set(jsPath, encoder.encode(js));
  for (const file of fontFiles) out.set(`static/fonts/${file}`, await opts.loadFont(file));

  // Photos and logo: only the ones the menu refers to.
  for (const path of new Set(referencedAssets(menu))) {
    const bytes = files.get(path);
    if (bytes) out.set(path, bytes);
  }

  const def = menu.settings.defaultLanguage;
  const pages: string[] = [];
  let htmlBytes = 0;
  for (const lang of [def, ...menu.settings.languages.filter((l) => l !== def)]) {
    const prefix = lang === def ? '' : '../';
    const view = createView(menu, {
      lang,
      assetUrl: (path) => prefix + path,
      languageHref: (target) => {
        if (target === lang) return './';
        return target === def ? prefix : `${prefix}${target}/`;
      },
    });
    const body = await renderMenuHtml(view);
    const html = menuPage({
      view,
      menu,
      body,
      prefix,
      css: cssPath,
      js: jsPath,
      preloadFonts: fontIds.map((id) => fonts[id]!.files.latin),
      siteUrl,
      noindex: Boolean(opts.noindex),
    });
    const page = lang === def ? 'index.html' : `${lang}/index.html`;
    out.set(page, encoder.encode(html));
    pages.push(page);
    htmlBytes = Math.max(htmlBytes, html.length);
  }

  if (opts.source) out.set('menu.json', menuJsonBytes(menu));
  return { files: out, pages, bytes: { html: htmlBytes, css: css.length, js: js.length } };
}
