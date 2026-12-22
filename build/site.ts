// The project's own site: the welcome page, the editor at /edit/ and the demo
// menus at /demo/<name>/. Run as `npm run build`, into dist/.
//
// No venue's menu is built here. Owners export their menu from the editor as a
// finished website (src/site/render.ts) and host it themselves.

import { cp, mkdir, rm } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { layouts, presets } from '../src/core/catalog';
import { localize } from '../src/core/format';
import { renderMenuSite } from '../src/site/render';
import type { DemoLink } from '../src/welcome/types';
import { loadExamples } from './examples';
import { fontLoader, renderWelcomeSite, writeSite } from './render';

const env = process.env;
const ROOT = process.cwd();
// Overridable so tests can build into a temporary folder.
const DIST = env.BYOM_OUT_DIR ?? join(ROOT, 'dist');
const EDITOR_BUILD = join(ROOT, '.build/editor');
/** Where the site will be served, when known: used for the demos' share links. */
const siteUrl = env.SITE_URL ? env.SITE_URL.replace(/\/?$/, '/') : undefined;

await rm(DIST, { recursive: true, force: true });
await mkdir(DIST, { recursive: true });

const loadFont = fontLoader(ROOT);
const demos: DemoLink[] = [];
for (const example of await loadExamples(join(ROOT, 'examples'))) {
  const site = await renderMenuSite(example.menu, example.files, {
    loadFont,
    siteUrl: siteUrl ? `${siteUrl}demo/${example.name}/` : undefined,
    noindex: true,
  });
  await writeSite(join(DIST, 'demo', example.name), site.files);
  const def = example.menu.settings.defaultLanguage;
  const layout = layouts[example.menu.theme?.layout ?? 'list']?.label ?? '';
  const preset = presets[example.menu.theme?.preset ?? 'paper']?.label ?? '';
  demos.push({
    name: example.name,
    title: localize(example.menu.venue.name, def, def),
    description: `${localize(example.menu.venue.tagline, def, def)} · ${layout} layout, ${preset} preset`,
    href: `demo/${example.name}/`,
  });
}
await renderWelcomeSite(DIST, { demos, editorHref: 'edit/' });
console.log(`Rendered the welcome page and ${demos.length} demo menu(s).`);

try {
  await cp(EDITOR_BUILD, join(DIST, 'edit'), { recursive: true });
} catch {
  console.warn('The editor was not built (run `npm run build:editor`), so /edit/ is missing.');
}
console.log(`Site written to ${relative(ROOT, DIST)}/`);
