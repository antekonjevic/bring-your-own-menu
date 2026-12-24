// An exported menu → a folder of static files, from the command line:
//   npm run render -- menu-site.zip out/
// It renders with the same code as the editor's Export button, so it is a way
// to rebuild a website from its zip (or from an older menu.zip) without a
// browser, for example after updating this project.

import { readFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { BundleError, readBundle } from '../src/core/bundle';
import { formatProblems, validateMenu } from '../src/core/validate';
import { renderMenuSite } from '../src/site/render';
import { fontLoader, writeSite } from './render';

function fail(file: string, lines: string[]): never {
  console.error(`\n✖ "${file}" could not be rendered.\n`);
  for (const line of lines) console.error(`  • ${line}`);
  console.error('\nOpen the menu in the editor, fix it and export it again.\n');
  process.exit(1);
}

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  console.error('Usage: npm run render -- <menu-site.zip> <output folder>');
  process.exit(2);
}

let bundle;
try {
  bundle = readBundle(new Uint8Array(await readFile(input)));
} catch (error) {
  if (error instanceof BundleError) fail(input, [error.message]);
  throw error;
}
for (const note of bundle.notes) console.warn(note);
const result = validateMenu(bundle.menu, new Set(bundle.files.keys()));
if (!result.ok) fail(input, formatProblems(result.problems));
else {
  const site = await renderMenuSite(result.menu, bundle.files, { loadFont: fontLoader(process.cwd()), source: true });
  const out = resolve(output);
  await rm(out, { recursive: true, force: true });
  await writeSite(out, site.files);
  const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;
  console.log(`Rendered ${site.pages.length} page(s) into ${out}: ${site.pages.join(', ')}`);
  console.log(`Sizes before compression: page ${kb(site.bytes.html)}, CSS ${kb(site.bytes.css)}, JS ${kb(site.bytes.js)}`);
}
