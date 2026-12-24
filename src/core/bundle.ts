// Reading and writing the zip the editor exports (docs/architecture.md, "The
// exported website"). The part of it the editor reads back is the bundle:
// menu.json and the images under assets/. Every zip is treated as untrusted:
// paths, file types and sizes are checked before anything is used.

import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { ASSET_PATH } from './schema';
import { cleanSvg } from './svg';

export const LIMITS = {
  /** What the editor allows on export; hosts with a browser upload take files of about this size. */
  bundleBytes: 20 * 1024 * 1024,
  /** What an import accepts, so a zip just over the export limit still opens. */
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
  /** What was left out, in words for the owner. */
  notes: string[];
}

const IGNORED = /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db|desktop\.ini)(\/|$)/;
// The generated half of an exported website (pages, stylesheet, script, fonts),
// at the top of the zip or inside one folder. It is rebuilt on every export,
// so an import skips it without unpacking it.
const GENERATED = /^(?:[^/]+\/)?(?:(?:[a-z0-9-]+\/)?index\.html|static\/.+)$/i;

function mb(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Checks that a photo's first bytes match its extension. SVG files are read in full instead (svg.ts). */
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
    default:
      return false;
  }
}

function checkPath(name: string): void {
  if (name.includes('\\') || name.startsWith('/') || /^[a-z]:/i.test(name)) {
    throw new BundleError(`The bundle contains a file with an unsafe path: "${name}".`);
  }
  if (name.split('/').some((part) => part === '..' || part === '.')) {
    throw new BundleError(`The bundle contains a file that points outside the bundle: "${name}".`);
  }
}

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** The checksum of every file, from the list at the end of the zip. fflate does not compare them itself. None for the rare zip64 format. */
function checksums(zip: Uint8Array): Map<string, number> | undefined {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  let end = zip.length - 22;
  while (view.getUint32(end, true) !== 0x06054b50) end--;
  const sums = new Map<string, number>();
  let at = view.getUint32(end + 16, true);
  if (at === 0xffffffff || view.getUint16(end + 10, true) === 0xffff) return undefined;
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    const nameEnd = at + 46 + view.getUint16(at + 28, true);
    const utf8 = view.getUint16(at + 8, true) & 2048;
    sums.set(strFromU8(zip.subarray(at + 46, nameEnd), !utf8), view.getUint32(at + 16, true));
    at = nameEnd + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return sums;
}

/** Reads and checks a bundle. Throws BundleError with a message for the owner. */
export function readBundle(zip: Uint8Array, opts: { maxBytes?: number } = {}): Bundle {
  const maxBytes = opts.maxBytes ?? LIMITS.bundleBytesHard;
  if (zip.byteLength > maxBytes) {
    throw new BundleError(`The bundle is ${mb(zip.byteLength)}, which is more than the limit of ${mb(maxBytes)}.`);
  }
  if (!(zip[0] === 0x50 && zip[1] === 0x4b)) {
    throw new BundleError('This file is not a zip file. Use the zip file the editor exported.');
  }

  const names: string[] = [];
  let total = 0;
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(zip, {
      filter: (file) => {
        if (file.name.endsWith('/') || IGNORED.test(file.name)) return false;
        checkPath(file.name);
        if (GENERATED.test(file.name)) return false;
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
    const sums = checksums(zip);
    for (const [name, bytes] of Object.entries(entries)) if (sums && sums.get(name) !== crc32(bytes)) throw new Error(`Checksum of ${name}`);
  } catch (error) {
    if (error instanceof BundleError) throw error;
    throw new BundleError('The zip file is damaged and cannot be opened. Download or copy it again, or export it from the editor again.');
  }

  // A bundle zipped by hand from a folder has everything inside one top folder.
  let prefix = '';
  if (!entries['menu.json']) {
    const nested = Object.keys(entries).filter((n) => n.endsWith('/menu.json') && n.split('/').length === 2);
    if (nested.length === 1) prefix = nested[0]!.slice(0, -'menu.json'.length);
  }

  const files = new Map<string, Uint8Array>();
  const damaged = new Map<string, string>();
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
        `The bundle contains "${name}". Besides the website's own pages, it may only hold menu.json and image files (WebP, JPEG, PNG, AVIF, SVG) inside the assets folder.`,
      );
    }
    if (name.toLowerCase().endsWith('.svg')) {
      const svg = cleanSvg(bytes);
      if (svg.ok) files.set(name, svg.bytes);
      else if (svg.unsafe) throw new BundleError(`"${name}" ${svg.why}, which is not allowed. Use a PNG instead, or a plain SVG.`);
      else damaged.set(name, svg.why);
      continue;
    }
    if (!sniffImage(name, bytes)) throw new BundleError(`"${name}" is not the kind of image its name says it is.`);
    files.set(name, bytes);
  }

  if (!menuBytes) throw new BundleError('The zip file has no menu.json, so it is not a menu exported from the editor.');
  if (menuBytes.byteLength > LIMITS.menuJsonBytes) throw new BundleError('menu.json is too large.');

  let menu: unknown;
  try {
    menu = JSON.parse(strFromU8(menuBytes).replace(/^\uFEFF/, ''));
  } catch (error) {
    const detail = error instanceof Error ? ` (${error.message})` : '';
    throw new BundleError(`menu.json is not valid JSON${detail}. If you edited it by hand, check for a missing comma or quote.`);
  }
  return { menu, files, notes: [...damaged].map(([path, why]) => leaveOut(menu, path, why)) };
}

/**
 * Takes a damaged SVG out of the menu. Browsers show nothing for such a file,
 * so it must not keep the owner from opening everything else.
 */
function leaveOut(menu: unknown, path: string, why: string): string {
  const { venue, sections } = (menu ?? {}) as { venue?: { logo?: unknown }; sections?: { items?: { photo?: unknown }[] }[] };
  if (venue?.logo === path) delete venue.logo;
  for (const section of Array.isArray(sections) ? sections : []) {
    for (const item of Array.isArray(section?.items) ? section.items : []) if (item?.photo === path) delete item.photo;
  }
  return `The picture "${path}" was left out, because it ${why}. Add it again as a PNG, or as an SVG saved by a drawing program.`;
}

/** menu.json as it is written into an exported website. */
export function menuJsonBytes(menu: object): Uint8Array {
  return strToU8(`${JSON.stringify(menu, null, 2)}\n`);
}

const STORED = /\.(?:webp|jpe?g|png|avif|woff2)$/i;

/** Zips a set of files. Images and fonts are stored as they are, since they are already compressed. */
export function writeZip(files: ReadonlyMap<string, Uint8Array>, mtime = new Date()): Uint8Array {
  const entries: Record<string, [Uint8Array, { level: 0 | 9; mtime: Date }]> = {};
  for (const [path, bytes] of [...files].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    entries[path] = [bytes, { level: STORED.test(path) ? 0 : 9, mtime }];
  }
  return zipSync(entries);
}
