// The Node side of rendering: fonts from the repository, files onto the disk,
// and the project site's welcome page. The renderer itself is src/site/render.ts,
// which also runs in the editor.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { presets } from '../src/core/catalog';
import { minifyCss } from '../src/menu/styles';
import { contentHash, CSP } from '../src/site/render';
import type { DemoLink } from '../src/welcome/types';
import Welcome from '../src/welcome/Welcome.vue';
import welcomeCss from '../src/welcome/welcome.css?raw';

/** Reads font files from src/fonts, for the renderer. */
export function fontLoader(repoRoot: string): (file: string) => Promise<Uint8Array> {
  return async (file) => new Uint8Array(await readFile(join(repoRoot, 'src/fonts', file)));
}

/** Writes a rendered site into a folder. */
export async function writeSite(outDir: string, files: ReadonlyMap<string, Uint8Array | string>): Promise<void> {
  for (const [path, content] of files) {
    const target = join(outDir, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  }
}

export async function renderWelcomeSite(outDir: string, props: { demos: DemoLink[]; editorHref: string }): Promise<void> {
  const body = await renderToString(createSSRApp(Welcome, props));
  const css = minifyCss(welcomeCss);
  const cssPath = `static/welcome.${contentHash(css)}.css`;
  const html =
    '<!doctype html>\n<html lang="en">\n<head>\n' +
    [
      '<meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1">',
      `<meta http-equiv="Content-Security-Policy" content="${CSP}">`,
      '<title>Bring Your Own Menu: a free QR menu website</title>',
      '<meta name="description" content="A free QR menu website for one bar or restaurant. Build the menu here, export it as a finished website, and host it anywhere.">',
      `<meta name="theme-color" content="${presets.paper!.colors.background}">`,
      '<link rel="icon" href="data:,">',
      `<link rel="stylesheet" href="${cssPath}">`,
    ].join('\n') +
    `\n</head>\n<body>\n${body}\n</body>\n</html>\n`;
  await writeSite(outDir, new Map([[cssPath, css], ['index.html', html]]));
}
