// QR codes for the site's address, as SVG and PNG.
import qrcode from 'qrcode-generator';

export interface Qr {
  size: number;
  isDark: (row: number, col: number) => boolean;
}

export function makeQr(text: string): Qr {
  // Level M survives a scuffed or partly covered print and keeps codes small.
  const qr = qrcode(0, 'M');
  qr.addData(text, 'Byte');
  qr.make();
  return { size: qr.getModuleCount(), isDark: (r, c) => qr.isDark(r, c) };
}

const QUIET = 4;

export function qrSvg(text: string): string {
  const qr = makeQr(text);
  const total = qr.size + QUIET * 2;
  let d = '';
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) if (qr.isDark(r, c)) d += `M${c + QUIET} ${r + QUIET}h1v1h-1z`;
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges">` +
    `<rect width="${total}" height="${total}" fill="#fff"/><path fill="#000" d="${d}"/></svg>\n`
  );
}

export function qrPng(text: string, pixels = 1200): Promise<Blob> {
  const qr = makeQr(text);
  const total = qr.size + QUIET * 2;
  const cell = Math.max(1, Math.floor(pixels / total));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = cell * total;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#000';
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) if (qr.isDark(r, c)) g.fillRect((c + QUIET) * cell, (r + QUIET) * cell, cell, cell);
  }
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not draw the QR code.'))), 'image/png'),
  );
}
