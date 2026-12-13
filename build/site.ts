// bundle → static site (docs/architecture.md, "What a deploy does"). Run by the deploy workflow as `npm run build`.
//
// With a bundle in menu/: validate it and render the menu. With none: render
// the welcome screen and the demo menus. Both also get the editor at /edit/.
// On an invalid bundle this exits with an error and a plain-language summary,
// and the workflow stops before deploying, so the live site is untouched.

import { appendFile, cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { BundleError, peekExportedAt, readBundle } from '../src/core/bundle';
import { layouts, presets } from '../src/core/catalog';
import { localize } from '../src/core/format';
import { formatProblems, validateMenu } from '../src/core/validate';
import type { DemoLink } from '../src/welcome/types';
import { type Candidate, copyNumber, sortBundles } from './choose';
import { loadExamples } from './examples';
import { renderMenuSite, renderWelcomeSite } from './render';

const env = process.env;
const ROOT = process.cwd();
// Overridable so tests can build from a temporary menu folder into a temporary site.
const DIST = env.BYOM_OUT_DIR ?? join(ROOT, 'dist');
const MENU_DIR = env.BYOM_MENU_DIR ?? join(ROOT, 'menu');
const EDITOR_BUILD = join(ROOT, '.build/editor');

const siteUrl = env.SITE_URL ? env.SITE_URL.replace(/\/?$/, '/') : undefined;
const repositoryUrl =
  env.GITHUB_SERVER_URL && env.GITHUB_REPOSITORY ? `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}` : undefined;

// ── Reporting ────────────────────────────────────────────────────────────

async function summary(markdown: string): Promise<void> {
  if (env.GITHUB_STEP_SUMMARY) await appendFile(env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
}

function annotate(kind: 'error' | 'warning' | 'notice', title: string, message: string): void {
  if (!env.GITHUB_ACTIONS) return;
  const clean = (s: string) => s.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  console.log(`::${kind} title=${clean(title)}::${clean(message)}`);
}

async function fail(file: string, lines: string[]): Promise<never> {
  const intro = `The file "${file}" could not be published. Your current menu is still live; nothing was changed.`;
  console.error(`\n✖ ${intro}\n`);
  for (const line of lines) console.error(`  • ${line}`);
  console.error('\nFix this in the editor, export the menu again, upload the new file and run Publish menu again.\n');
  annotate('error', 'Menu not published', `${intro}\n${lines.join('\n')}`);
  await summary(
    [
      '## ❌ Your menu was not published',
      '',
      `The file **${file}** has ${lines.length === 1 ? 'a problem' : `${lines.length} problems`}. ` +
        '**Your current menu is still live; nothing was changed.**',
      '',
      ...lines.map((line) => `- ${line}`),
      '',
      'Open the editor, fix the menu, export it again, upload the new `menu.zip` to the `menu` folder and run **Publish menu** again.',
      repositoryUrl
        ? `See [Troubleshooting](${repositoryUrl}/blob/main/docs/troubleshooting.md) if you are stuck.`
        : 'See docs/troubleshooting.md in your repository if you are stuck.',
    ].join('\n'),
  );
  process.exit(1);
}

// ── Finding the bundle ───────────────────────────────────────────────────

async function findBundles(): Promise<Candidate[]> {
  let names: string[];
  try {
    names = await readdir(MENU_DIR);
  } catch {
    return [];
  }
  const candidates: Candidate[] = [];
  for (const name of names) {
    if (!/\.zip$/i.test(name)) {
      if (name !== 'README.md' && !name.startsWith('.')) {
        annotate('warning', 'Ignored file', `menu/${name} is not a menu bundle and was ignored. Only .zip files exported from the editor are used.`);
      }
      continue;
    }
    const path = join(MENU_DIR, name);
    const bytes = new Uint8Array(await readFile(path));
    candidates.push({
      name,
      bytes,
      exportedAt: peekExportedAt(bytes) ?? 0,
      copy: copyNumber(name),
      mtime: (await stat(path)).mtimeMs,
    });
  }
  return sortBundles(candidates);
}

// ── Main ─────────────────────────────────────────────────────────────────

function kb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

async function main(): Promise<void> {
  await rm(DIST, { recursive: true, force: true });
  await mkdir(DIST, { recursive: true });

  const bundles = await findBundles();
  if (bundles.length > 0) {
    const chosen = bundles[0]!;
    const file = `menu/${chosen.name}`;
    console.log(`Publishing ${file}${bundles.length > 1 ? ` (newest of ${bundles.length} bundles)` : ''}.`);
    let bundle;
    try {
      bundle = readBundle(chosen.bytes);
    } catch (error) {
      if (error instanceof BundleError) await fail(file, [error.message]);
      throw error;
    }
    const result = validateMenu(bundle.menu, new Set(bundle.files.keys()));
    if (!result.ok) await fail(file, formatProblems(result.problems));
    else {
      const out = await renderMenuSite(result.menu, bundle.files, DIST, {
        siteUrl,
        repoRoot: ROOT,
        bundle: chosen.bytes,
      });
      const venue = localize(result.menu.venue.name, result.menu.settings.defaultLanguage, result.menu.settings.defaultLanguage);
      console.log(`Rendered ${out.pages.length} page(s): ${out.pages.join(', ')}`);
      console.log(`Sizes before compression: page ${kb(out.bytes.html)}, CSS ${kb(out.bytes.css)}, JS ${kb(out.bytes.js)}`);
      await summary(
        [
          '## ✅ Your menu was published',
          '',
          `**${venue}**, from \`${file}\`, in ${result.menu.settings.languages.length} language(s).`,
          result.menu.settings.status === 'paused' ? '\nThe menu is **paused**: guests see the "temporarily unavailable" screen.' : '',
          siteUrl ? `\nLive at ${siteUrl} — guests who visited recently may see the old menu for up to 10 more minutes.` : '',
          bundles.length > 1
            ? `\nThe \`menu\` folder has ${bundles.length} bundles; the newest was used. You can delete the older ones.`
            : '',
        ].join('\n'),
      );
    }
  } else {
    console.log('No bundle in menu/. Building the welcome screen and the demo menus.');
    const examples = await loadExamples(join(ROOT, 'examples'));
    const demos: DemoLink[] = [];
    for (const example of examples) {
      const demoUrl = siteUrl ? `${siteUrl}demo/${example.name}/` : undefined;
      await renderMenuSite(example.menu, example.files, join(DIST, 'demo', example.name), {
        siteUrl: demoUrl,
        repoRoot: ROOT,
        noindex: true,
      });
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
    await renderWelcomeSite(DIST, { demos, editorHref: 'edit/', repositoryUrl });
    console.log(`Rendered the welcome screen and ${demos.length} demo menu(s).`);
    await summary(
      '## No menu published yet\n\nThe `menu` folder has no `menu.zip`, so the site shows the welcome screen and the demo menus. Build your menu in the editor at `/edit/`, export it, upload `menu.zip` to the `menu` folder and run **Publish menu** again.',
    );
  }

  try {
    await cp(EDITOR_BUILD, join(DIST, 'edit'), { recursive: true });
  } catch {
    console.warn('The editor was not built (run `npm run build:editor`), so /edit/ is missing.');
  }
  await writeFile(join(DIST, '.nojekyll'), '');
  console.log(`Site written to ${relative(ROOT, DIST)}/`);
}

await main();
