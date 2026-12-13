// Renders one menu to a folder of static files: one page per language, one
// stylesheet, one small script, the fonts it uses and its photos.

import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { fonts, presets } from '../src/core/catalog';
import { escapeHtml } from '../src/core/format';
import { type Menu, referencedAssets } from '../src/core/schema';
import { fontFaceCss, resolveTheme, themeCss, usedFonts, usedLayouts } from '../src/core/theme';
import guestJs from '../src/guest/guest.js?raw';
import MenuComponent from '../src/menu/Menu.vue';
import { menuCss, minifyCss } from '../src/menu/styles';
import { createView, type MenuView } from '../src/menu/view';
import type { DemoLink } from '../src/welcome/types';
import Welcome from '../src/welcome/Welcome.vue';
import welcomeCss from '../src/welcome/welcome.css?raw';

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
  /** Absolute URL the menu is served at (with trailing slash), when known. Used for share metadata. */
  siteUrl?: string | undefined;
  /** Root of the repository, where src/fonts lives. */
  repoRoot: string;
  /** The bundle itself, copied so the editor can reopen the published menu. */
  bundle?: Uint8Array | undefined;
  /** A note for the robots meta tag (demos are not indexed). */
  noindex?: boolean;
}

function hash(content: string | Uint8Array): string {
  return createHash('sha256').update(content).digest('hex').slice(0, 10);
}

async function write(path: string, content: string | Uint8Array): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content);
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

/** Renders a validated menu into `outDir`. `files` holds the bundle's images. */
export async function renderMenuSite(
  menu: Menu,
  files: ReadonlyMap<string, Uint8Array>,
  outDir: string,
  opts: SiteOptions,
): Promise<{ pages: string[]; bytes: { html: number; css: number; js: number } }> {
  const theme = resolveTheme(menu.theme);
  const paused = menu.settings.status === 'paused';
  const fontIds = usedFonts(theme);
  const fontFiles = fontIds.flatMap((id) => [fonts[id]!.files.latin, fonts[id]!.files['latin-ext']]);

  // Stylesheet: fonts, theme variables, base, and only the layouts this menu uses.
  const css = minifyCss(
    [fontFaceCss(fontIds, (file) => `fonts/${file}`), themeCss(theme), menuCss(paused ? [] : usedLayouts(menu))].join(
      '\n',
    ),
  );
  const cssPath = `static/menu.${hash(css)}.css`;
  const js = minifyJs(guestJs);
  const jsPath = `static/menu.${hash(js)}.js`;
  await write(join(outDir, cssPath), css);
  await write(join(outDir, jsPath), js);
  for (const file of fontFiles) {
    await write(join(outDir, 'static/fonts', file), await readFile(join(opts.repoRoot, 'src/fonts', file)));
  }

  // Photos and logo: only the ones the menu refers to.
  for (const path of new Set(referencedAssets(menu))) {
    const bytes = files.get(path);
    if (bytes) await write(join(outDir, path), bytes);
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
      siteUrl: opts.siteUrl,
      noindex: Boolean(opts.noindex),
    });
    const page = lang === def ? 'index.html' : `${lang}/index.html`;
    await write(join(outDir, page), html);
    pages.push(page);
    htmlBytes = Math.max(htmlBytes, html.length);
  }

  if (opts.bundle) await write(join(outDir, 'menu.zip'), opts.bundle);
  return { pages, bytes: { html: htmlBytes, css: css.length, js: js.length } };
}

export async function renderWelcomeSite(
  outDir: string,
  props: { demos: DemoLink[]; editorHref: string; repositoryUrl: string | undefined },
): Promise<void> {
  const body = await renderToString(createSSRApp(Welcome, props));
  const css = minifyCss(welcomeCss);
  const cssPath = `static/welcome.${hash(css)}.css`;
  await write(join(outDir, cssPath), css);
  const html =
    '<!doctype html>\n<html lang="en">\n<head>\n' +
    [
      '<meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1">',
      `<meta http-equiv="Content-Security-Policy" content="${CSP}">`,
      '<title>Bring Your Own Menu: a free QR menu website</title>',
      '<meta name="description" content="A free QR menu website for one bar or restaurant, hosted on GitHub Pages. Build the menu here, publish it on your own site.">',
      `<meta name="theme-color" content="${presets.paper!.colors.background}">`,
      '<link rel="icon" href="data:,">',
      `<link rel="stylesheet" href="${cssPath}">`,
    ].join('\n') +
    `\n</head>\n<body>\n${body}\n</body>\n</html>\n`;
  await write(join(outDir, 'index.html'), html);
}
