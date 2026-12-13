// The menu's CSS as strings, for the build (one stylesheet per site) and for
// the editor preview. Layout CSS is found automatically, one file per layout.

import baseCss from './base.css?raw';

const layoutModules = import.meta.glob<string>('../layouts/*/layout.css', {
  eager: true,
  query: '?raw',
  import: 'default',
});

export const layoutCss: Record<string, string> = {};
for (const [path, css] of Object.entries(layoutModules)) {
  const name = /\/layouts\/([^/]+)\//.exec(path)?.[1];
  if (name) layoutCss[name] = css;
}

export { baseCss };

/** Base CSS plus the given layouts, in a stable order. */
export function menuCss(layouts: string[]): string {
  return [baseCss, ...layouts.map((name) => layoutCss[name] ?? '')].join('\n');
}

/** A small, safe CSS minifier: comments and redundant whitespace only. */
export function minifyCss(css: string): string {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{};,>])\s*/g, '$1')
    .replace(/:\s+/g, ':')
    .replace(/;}/g, '}')
    .trim();
}
