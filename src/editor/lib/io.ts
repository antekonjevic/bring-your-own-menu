// Export to a finished website, and the ways in: an exported zip, a
// menu.json, a CSV, or an example.

import { BundleError, LIMITS, readBundle, writeZip } from '../../core/bundle';
import { EXPORT_NAME } from '../../core/project';
import type { Menu } from '../../core/schema';
import { formatProblems, validateMenu } from '../../core/validate';
import { cleanSvg } from '../../core/svg';
import { allFiles, markExported, plain, referencedPaths, repairIds } from '../draft';
import { loadFont } from './fonts';
import { svgAdvice } from './images';
import { EditorFileMissing } from './stale';

export class ImportProblem extends Error {
  constructor(
    message: string,
    public details: string[] = [],
  ) {
    super(message);
  }
}

const MIME: Record<string, string> = {
  webp: 'image/webp',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  avif: 'image/avif',
  svg: 'image/svg+xml',
};
const mimeOf = (path: string) => MIME[path.slice(path.lastIndexOf('.') + 1).toLowerCase()] ?? 'application/octet-stream';

// The renderer is only needed for an export, so it is not part of the editor's
// first load. It is fetched soon after, so that a tab left open while a new
// version of the editor goes online can still export.
let renderer: Promise<typeof import('../../site/render')> | undefined;
function loadRenderer() {
  renderer ??= import('../../site/render').catch(() => {
    renderer = undefined;
    throw new EditorFileMissing('The export code could not be loaded.');
  });
  return renderer;
}
export function prepareExport(): void {
  setTimeout(() => void loadRenderer().catch(() => {}), 1500);
}

/**
 * The menu as a finished website, zipped: the pages guests open, plus the
 * menu.json and images the editor reads back when the zip is imported again.
 */
export async function buildExport(doc: Menu): Promise<{ bytes: Uint8Array; menu: Menu }> {
  const files = allFiles();
  const images = new Map<string, Uint8Array>();
  for (const path of referencedPaths(doc)) {
    const blob = files.get(path);
    if (!blob) continue;
    let bytes = new Uint8Array(await blob.arrayBuffer());
    if (path.toLowerCase().endsWith('.svg')) {
      // Drafts can hold a logo from before this check. Exported, it would keep the zip from opening again.
      const svg = cleanSvg(bytes);
      if (!svg.ok) throw new ImportProblem(`${svgAdvice('Your SVG logo', svg)} You can replace it under Venue › Logo.`);
      bytes = new Uint8Array(svg.bytes);
    }
    images.set(path, bytes);
  }
  // Checked once more, as nothing after this looks at the menu before guests do.
  // The checked copy also has its fields in the format's order, whatever order the forms filled them in.
  const checked = validateMenu(
    { ...plain(doc), exportedAt: new Date().toISOString().replace(/\.\d+Z$/, 'Z') },
    new Set(images.keys()),
  );
  if (!checked.ok) throw new ImportProblem('The menu has problems, so it was not exported.', formatProblems(checked.problems));
  const menu = checked.menu;
  const { renderMenuSite } = await loadRenderer();
  const site = await renderMenuSite(menu, images, { loadFont, source: true });
  return { bytes: writeZip(site.files), menu };
}

export function download(data: Blob | Uint8Array | string, name: string, type = 'application/octet-stream'): void {
  const blob = data instanceof Blob ? data : new Blob([data as BlobPart], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  if (name === EXPORT_NAME) markExported();
}

function fromBundleBytes(bytes: Uint8Array, source: string): { doc: Menu; files: Map<string, Blob>; notes: string[] } {
  let bundle;
  try {
    bundle = readBundle(bytes, { maxBytes: LIMITS.bundleBytesHard });
  } catch (error) {
    if (error instanceof BundleError) throw new ImportProblem(`${source} could not be opened.`, [error.message]);
    throw error;
  }
  const result = validateMenu(repairIds(bundle.menu), new Set(bundle.files.keys()));
  if (!result.ok) throw new ImportProblem(`${source} has problems, so it was not opened.`, formatProblems(result.problems));
  const files = new Map<string, Blob>();
  for (const [path, data] of bundle.files) files.set(path, new Blob([data as BlobPart], { type: mimeOf(path) }));
  return { doc: result.menu, files, notes: bundle.notes };
}

export async function importBundle(file: File) {
  return fromBundleBytes(new Uint8Array(await file.arrayBuffer()), `"${file.name}"`);
}

/** A hand-written menu.json: it has no photos, so any image references are dropped. */
export async function importMenuJson(file: File): Promise<{ doc: Menu; files: Map<string, Blob>; notes: string[] }> {
  let doc: unknown;
  try {
    doc = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new ImportProblem(`"${file.name}" is not valid JSON.`, [error instanceof Error ? error.message : String(error)]);
  }
  const notes: string[] = [];
  const d = doc as Partial<Menu>;
  if (d && typeof d === 'object') {
    if (d.venue?.logo) {
      delete d.venue.logo;
      notes.push('The logo was left out: a menu.json on its own carries no images. Add it again under Venue.');
    }
    let photos = 0;
    for (const s of Array.isArray(d.sections) ? d.sections : []) {
      for (const i of Array.isArray(s?.items) ? s.items : []) {
        if (i?.photo) {
          delete i.photo;
          photos++;
        }
      }
    }
    if (photos) notes.push(`${photos} photo reference(s) were left out: import the exported zip file instead to keep photos.`);
  }
  const result = validateMenu(repairIds(doc));
  if (!result.ok) throw new ImportProblem(`"${file.name}" has problems, so it was not opened.`, formatProblems(result.problems));
  return { doc: result.menu, files: new Map(), notes };
}

// ── Examples ─────────────────────────────────────────────────────────────

const exampleDocs = import.meta.glob<Menu>('../../../examples/*/menu.json', { eager: true, import: 'default' });
const exampleAssets = import.meta.glob<string>('../../../examples/*/assets/**/*', {
  eager: true,
  query: '?url',
  import: 'default',
});

export const examples = Object.entries(exampleDocs)
  .map(([path, doc]) => ({ name: /examples\/([^/]+)\//.exec(path)![1]!, doc }))
  .sort((a, b) => a.name.localeCompare(b.name));

export async function loadExample(name: string): Promise<{ doc: Menu; files: Map<string, Blob> }> {
  const example = examples.find((e) => e.name === name);
  if (!example) throw new ImportProblem(`There is no example called "${name}".`);
  const files = new Map<string, Blob>();
  for (const [path, url] of Object.entries(exampleAssets)) {
    const m = new RegExp(`examples/${name}/(assets/.+)$`).exec(path);
    if (!m) continue;
    const res = await fetch(url).catch(() => undefined);
    if (!res?.ok) {
      throw new ImportProblem('The example could not be loaded.', [
        'Check your internet connection. If it works, the editor was updated while this tab was open: reload the page and try again.',
      ]);
    }
    const blob = await res.blob();
    files.set(m[1]!, new Blob([blob], { type: mimeOf(m[1]!) }));
  }
  return { doc: plain(example.doc), files };
}

export function emptyMenu(): Menu {
  return {
    schemaVersion: 1,
    settings: { status: 'live', currency: 'EUR', languages: ['en'], defaultLanguage: 'en' },
    theme: { preset: 'paper', layout: 'list' },
    venue: { name: '' },
    sections: [{ id: 'section-1', title: '', items: [] }],
  };
}
