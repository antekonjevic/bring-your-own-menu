// Photos and logos are resized and compressed in the browser, so the owner
// needs no image tools. Photos are resized, never cropped: each
// layout crops them to its own shape.

import { shallowReactive } from 'vue';
import { LIMITS } from '../../core/bundle';
import { cleanSvg } from '../../core/svg';

export interface Processed {
  blob: Blob;
  ext: 'webp' | 'jpg' | 'png' | 'svg';
}

/** The items (or the venue) an image is being processed for. It goes on when the field is closed. */
export const working = shallowReactive(new Set<object>());

/** Waits until every image is ready, but at most `ms`. */
export async function imagesReady(ms: number): Promise<void> {
  const end = Date.now() + ms;
  while (working.size && Date.now() < end) await new Promise((resolve) => setTimeout(resolve, 50));
}

const PHOTO_EDGE = 1200;

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

async function draw(file: Blob, maxW: number, maxH: number): Promise<HTMLCanvasElement> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('This file could not be read as an image. Use a JPEG, PNG, WebP or HEIC photo exported as JPEG.');
  }
  const scale = Math.min(1, maxW / bitmap.width, maxH / bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const g = canvas.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}

/** Any common image in → one web-ready file, aiming at ≤ ~100 KB. */
export async function processPhoto(file: Blob): Promise<Processed> {
  let edge = PHOTO_EDGE;
  let best: Processed | undefined;
  for (let attempt = 0; attempt < 3; attempt++) {
    const canvas = await draw(file, edge, edge);
    for (const quality of [0.8, 0.7, 0.6, 0.5]) {
      let blob = await toBlob(canvas, 'image/webp', quality);
      let ext: Processed['ext'] = 'webp';
      // Browsers that cannot write WebP fall back to PNG silently; use JPEG then.
      if (!blob || blob.type !== 'image/webp') {
        blob = await toBlob(canvas, 'image/jpeg', quality);
        ext = 'jpg';
      }
      if (!blob) throw new Error('This photo could not be compressed.');
      if (!best || blob.size < best.blob.size) best = { blob, ext };
      if (blob.size <= LIMITS.photoTargetBytes) return { blob, ext };
    }
    edge = Math.round(edge * 0.75);
  }
  return best!;
}

/** Why an SVG logo cannot be used, and what to do instead. */
export function svgAdvice(what: string, { unsafe, why }: { unsafe: boolean; why: string }): string {
  return (
    `${what} ${why}${unsafe ? ', which is not allowed in a logo' : ''}. ` +
    'Save the logo again as a plain SVG (in Illustrator: File › Export › Export As), or use a PNG.'
  );
}

/** Logos: SVG kept, without anything that is not a drawing; anything else becomes a PNG. */
export async function processLogo(file: File): Promise<Processed> {
  if (file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg')) {
    const svg = cleanSvg(new Uint8Array(await file.arrayBuffer()));
    if (!svg.ok) throw new Error(svgAdvice('This SVG', svg));
    const { bytes } = svg;
    if (bytes.byteLength > LIMITS.logoBytes) {
      throw new Error(`This SVG is ${Math.round(bytes.byteLength / 1024)} KB; logos can be at most 50 KB. Use a simpler SVG or a PNG.`);
    }
    return { blob: new Blob([bytes as BlobPart], { type: 'image/svg+xml' }), ext: 'svg' };
  }
  for (const [w, h] of [[720, 288], [540, 216], [400, 160], [300, 120]] as const) {
    const canvas = await draw(file, w, h);
    const blob = await toBlob(canvas, 'image/png');
    if (blob && blob.size <= LIMITS.logoBytes) return { blob, ext: 'png' };
  }
  throw new Error('This logo is too detailed to fit in 50 KB. Try an SVG, or a simpler PNG.');
}

/** Why the browser did not store an image. WebKit gives no reason at all in a private window. */
export function storageProblem(error: unknown): string {
  // The draft code may already have put it in words.
  const { message, advice } = (error ?? {}) as { message?: string; advice?: string };
  if (advice !== undefined) return `${message}. ${advice}`.trim();
  const full = error instanceof Error && error.name === 'QuotaExceededError';
  return (
    (full
      ? 'There is no room left for it in the storage this browser gives the editor. '
      : 'This browser does not let the editor store pictures. That is usual in a private window. ') +
    `${full ? 'Free some space on this device, or open' : 'Open'} the editor in a normal window and add the image there. ` +
    'To take this menu along, export it here and import the file in the other window. Nothing else in your menu was changed.'
  );
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
