// Photos and logos are resized and compressed in the browser, so the owner
// needs no image tools. Photos are resized, never cropped: each
// layout crops them to its own shape.

import { LIMITS, svgProblem } from '../../core/bundle';

export interface Processed {
  blob: Blob;
  ext: 'webp' | 'jpg' | 'png' | 'svg';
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

/** Logos: SVG kept as it is when safe and small, anything else becomes a PNG. */
export async function processLogo(file: File): Promise<Processed> {
  if (file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg')) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const problem = svgProblem(bytes);
    if (problem) throw new Error(`This SVG ${problem}, which is not allowed. Use a PNG instead.`);
    if (bytes.byteLength > LIMITS.logoBytes) {
      throw new Error(`This SVG is ${Math.round(bytes.byteLength / 1024)} KB; logos can be at most 50 KB. Use a simpler SVG or a PNG.`);
    }
    return { blob: new Blob([bytes], { type: 'image/svg+xml' }), ext: 'svg' };
  }
  for (const [w, h] of [[720, 288], [540, 216], [400, 160], [300, 120]] as const) {
    const canvas = await draw(file, w, h);
    const blob = await toBlob(canvas, 'image/png');
    if (blob && blob.size <= LIMITS.logoBytes) return { blob, ext: 'png' };
  }
  throw new Error('This logo is too detailed to fit in 50 KB. Try an SVG, or a simpler PNG.');
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
