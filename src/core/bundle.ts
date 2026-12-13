// Reading and writing menu.zip (docs/architecture.md, "The bundle"). The build treats every bundle as
// untrusted: paths, file types and sizes are checked before anything is used.

import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { ASSET_PATH } from './schema';

export const LIMITS = {
  /** What the editor allows on export (GitHub's web upload takes up to 25 MB). */
  bundleBytes: 20 * 1024 * 1024,
  /** What the build accepts, so a bundle just over the editor limit still publishes. */
  bundleBytesHard: 25 * 1024 * 1024,
  menuJsonBytes: 2 * 1024 * 1024,
  fileBytes: 5 * 1024 * 1024,
  totalBytes: 100 * 1024 * 1024,
  files: 2000,
  logoBytes: 50 * 1024,
  photoTargetBytes: 100 * 1024,
} as const;

export class BundleError extends Error {
  override name = 'BundleError';
}

export interface Bundle {
  /** The parsed menu.json, not yet validated. */
  menu: unknown;
  /** Image files by their path inside the bundle, e.g. "assets/items/house-red.webp". */
  files: Map<string, Uint8Array>;
}

const IGNORED = /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db|desktop\.ini)(\/|$)/;

function mb(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Checks that a file's first bytes match its extension. */
export function sniffImage(path: string, bytes: Uint8Array): boolean {
  const ext = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  switch (ext) {
    case 'jpg':
    case 'jpeg':
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case 'png':
      return bytes[0] === 0x89 && ascii(1, 4) === 'PNG';
    case 'webp':
      return ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP';
    case 'avif':
      return ascii(4, 8) === 'ftyp' && /^avi[fs]$/.test(ascii(8, 12));
    case 'svg':
      return /<svg[\s>]/i.test(strFromU8(bytes.subarray(0, 4096)));
    default:
      return false;
  }
}

/**
 * SVG files can carry scripts. Logos are shown with <img>, where scripts never
 * run, but the file itself is also served from the site, so anything active is
 * refused.
 */
export function svgProblem(bytes: Uint8Array): string | undefined {
  const text = strFromU8(bytes);
  if (/<script[\s>]/i.test(text)) return 'contains a script';
  if (/<foreignObject[\s>]/i.test(text)) return 'contains embedded HTML';
  if (/\son[a-z]+\s*=/i.test(text)) return 'contains event handlers';
  if (/javascript:/i.test(text)) return 'contains a javascript: link';
  if (/<!ENTITY/i.test(text)) return 'contains XML entities';
  if (/(?:href|src)\s*=\s*["']\s*(?:https?:)?\/\//i.test(text)) return 'loads files from another website';
  return undefined;
}

function checkPath(name: string): void {
  if (name.includes('\\') || name.startsWith('/') || /^[a-z]:/i.test(name)) {
    throw new BundleError(`The bundle contains a file with an unsafe path: "${name}".`);
  }
  if (name.split('/').some((part) => part === '..' || part === '.')) {
    throw new BundleError(`The bundle contains a file that points outside the bundle: "${name}".`);
  }
}

/** Reads and checks a bundle. Throws BundleError with a message for the owner. */
export function readBundle(zip: Uint8Array, opts: { maxBytes?: number } = {}): Bundle {
  const maxBytes = opts.maxBytes ?? LIMITS.bundleBytesHard;
  if (zip.byteLength > maxBytes) {
    throw new BundleError(`The bundle is ${mb(zip.byteLength)}, which is more than the limit of ${mb(maxBytes)}.`);
  }
  if (!(zip[0] === 0x50 && zip[1] === 0x4b)) {
    throw new BundleError('This file is not a zip file. Export the menu from the editor to get a menu.zip.');
  }

  const names: string[] = [];
  let total = 0;
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(zip, {
      filter: (file) => {
        if (file.name.endsWith('/') || IGNORED.test(file.name)) return false;
        checkPath(file.name);
        names.push(file.name);
        if (names.length > LIMITS.files) throw new BundleError(`The bundle has more than ${LIMITS.files} files.`);
        if (file.originalSize > LIMITS.fileBytes) {
          throw new BundleError(`"${file.name}" is ${mb(file.originalSize)}, more than the ${mb(LIMITS.fileBytes)} allowed per file.`);
        }
        total += file.originalSize;
        if (total > LIMITS.totalBytes) throw new BundleError('The bundle unpacks to more data than is allowed.');
        return true;
      },
    });
  } catch (error) {
    if (error instanceof BundleError) throw error;
    throw new BundleError('The zip file is damaged and cannot be opened. Export it from the editor again.');
  }

  // A bundle zipped by hand from a folder has everything inside one top folder.
  let prefix = '';
  if (!entries['menu.json']) {
    const nested = Object.keys(entries).filter((n) => n.endsWith('/menu.json') && n.split('/').length === 2);
    if (nested.length === 1) prefix = nested[0]!.slice(0, -'menu.json'.length);
  }

  const files = new Map<string, Uint8Array>();
  let menuBytes: Uint8Array | undefined;
  for (const [fullName, bytes] of Object.entries(entries)) {
    if (prefix && !fullName.startsWith(prefix)) {
      throw new BundleError(`The bundle contains "${fullName}" outside its menu folder.`);
    }
    const name = fullName.slice(prefix.length);
    if (bytes.byteLength > LIMITS.fileBytes) throw new BundleError(`"${name}" is too large.`);
    if (name === 'menu.json') {
      menuBytes = bytes;
      continue;
    }
    if (!ASSET_PATH.test(name)) {
      throw new BundleError(
        `The bundle contains "${name}". A bundle may only hold menu.json and image files (WebP, JPEG, PNG, AVIF, SVG) inside the assets folder.`,
      );
    }
    if (!sniffImage(name, bytes)) throw new BundleError(`"${name}" is not the kind of image its name says it is.`);
    if (name.toLowerCase().endsWith('.svg')) {
      const why = svgProblem(bytes);
      if (why) throw new BundleError(`"${name}" ${why}, which is not allowed. Use a PNG instead, or a plain SVG.`);
    }
    files.set(name, bytes);
  }

  if (!menuBytes) throw new BundleError('The bundle has no menu.json. Export the menu from the editor to get a complete bundle.');
  if (menuBytes.byteLength > LIMITS.menuJsonBytes) throw new BundleError('menu.json is too large.');

  let menu: unknown;
  try {
    menu = JSON.parse(strFromU8(menuBytes).replace(/^\uFEFF/, ''));
  } catch (error) {
    const detail = error instanceof Error ? ` (${error.message})` : '';
    throw new BundleError(`menu.json is not valid JSON${detail}. If you edited it by hand, check for a missing comma or quote.`);
  }
  return { menu, files };
}

/** Writes a bundle. Images are stored as they are, since they are already compressed. */
export function writeBundle(menu: object, files: ReadonlyMap<string, Uint8Array>, mtime = new Date()): Uint8Array {
  const entries: Record<string, [Uint8Array, { level: 0 | 9; mtime: Date }]> = {
    'menu.json': [strToU8(`${JSON.stringify(menu, null, 2)}\n`), { level: 9, mtime }],
  };
  for (const [path, bytes] of [...files].sort(([a], [b]) => a.localeCompare(b))) {
    entries[path] = [bytes, { level: 0, mtime }];
  }
  return zipSync(entries);
}

/** The menu.json inside a bundle, for picking the newest of several bundles. */
export function peekExportedAt(zip: Uint8Array): number | undefined {
  try {
    const entries = unzipSync(zip, { filter: (f) => f.name === 'menu.json' || f.name.endsWith('/menu.json') });
    const bytes = Object.values(entries)[0];
    if (!bytes) return undefined;
    const doc = JSON.parse(strFromU8(bytes)) as { exportedAt?: unknown };
    const time = typeof doc.exportedAt === 'string' ? Date.parse(doc.exportedAt) : Number.NaN;
    return Number.isNaN(time) ? undefined : time;
  } catch {
    return undefined;
  }
}
