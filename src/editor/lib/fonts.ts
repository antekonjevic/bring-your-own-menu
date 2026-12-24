// The font files, as the editor serves them: for the style gallery, the
// preview, and for copying into an exported website.

import { EditorFileMissing } from './stale';

const fontUrls = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../../fonts/*.woff2', { eager: true, query: '?url', import: 'default' })).map(
    ([path, url]) => [path.slice(path.lastIndexOf('/') + 1), url],
  ),
);

export const fontUrl = (file: string): string => fontUrls[file] ?? '';

export async function loadFont(file: string): Promise<Uint8Array> {
  const res = await fetch(fontUrl(file)).catch(() => undefined);
  if (!res?.ok) throw new EditorFileMissing(`Could not load the font file ${file}.`);
  return new Uint8Array(await res.arrayBuffer());
}
