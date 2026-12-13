// Draws the illustrated "photos" used by the demo menus and saves them as WebP.
// Maintainer tool, not part of the build: `node scripts/demo-photos.mjs`.
// The demos use drawings rather than stock photos so the repository carries
// no third-party images. Owners replace them with their own photos.

import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const root = new URL('..', import.meta.url).pathname;

// Each dish: table colour, plate colour, and a list of food shapes.
// Shapes: [kind, x, y, size, colour, extra] in a 0–1 space over the plate.
const dishes = {
  'konoba/prsut-sir': { table: '#6b4a32', plate: '#f4efe6', food: [['slices', 0.36, 0.45, 0.3, '#c96a6a', 6], ['wedges', 0.66, 0.42, 0.16, '#efd9a0', 4], ['dots', 0.55, 0.7, 0.05, '#2f3a22', 7]] },
  'konoba/salata-hobotnica': { table: '#2f4b5a', plate: '#fbfaf7', food: [['cubes', 0.5, 0.52, 0.3, '#e8c97a', 14], ['curls', 0.5, 0.48, 0.26, '#b0546a', 8], ['dots', 0.5, 0.5, 0.03, '#4b7a2f', 18]] },
  'konoba/peka': { table: '#3b2b22', plate: '#2b2b2b', food: [['chunks', 0.42, 0.45, 0.3, '#7a4128', 9], ['cubes', 0.6, 0.58, 0.24, '#d9a548', 12], ['dots', 0.5, 0.5, 0.025, '#4c6b2a', 10]] },
  'konoba/pasticada': { table: '#7a5a3a', plate: '#f6f1e7', food: [['sauce', 0.5, 0.5, 0.36, '#5b2a1b', 0], ['chunks', 0.42, 0.45, 0.16, '#6e321f', 4], ['pillows', 0.62, 0.55, 0.2, '#efe0b8', 10]] },
  'konoba/riba': { table: '#41606b', plate: '#fbfbf8', food: [['fish', 0.5, 0.5, 0.42, '#9aa6ad', 0], ['wedges', 0.78, 0.72, 0.1, '#f1d04b', 2], ['dots', 0.3, 0.72, 0.03, '#4f7a2a', 8]] },
  'konoba/rozata': { table: '#8a6a4a', plate: '#f8f4ec', food: [['custard', 0.5, 0.5, 0.3, '#e9c27a', 0], ['dots', 0.62, 0.35, 0.03, '#a83a2a', 3]] },
  'studio/burrata': { table: '#d9d2c5', plate: '#ffffff', food: [['cubes', 0.5, 0.55, 0.32, '#d8452f', 10], ['cubes', 0.5, 0.5, 0.28, '#f0b429', 6], ['ball', 0.48, 0.46, 0.16, '#fbf8f1', 0], ['dots', 0.5, 0.5, 0.025, '#3f7a35', 14]] },
  'studio/beetroot': { table: '#e4ddd0', plate: '#f4f1ea', food: [['sauce', 0.5, 0.52, 0.32, '#e8dcc0', 0], ['discs', 0.5, 0.5, 0.26, '#9b1f55', 7], ['dots', 0.5, 0.5, 0.02, '#7a5a2a', 30], ['dots', 0.5, 0.45, 0.02, '#5c8a3a', 10]] },
  'studio/tartare': { table: '#22303a', plate: '#f2f2ee', food: [['mound', 0.5, 0.5, 0.2, '#c8434a', 0], ['cubes', 0.5, 0.5, 0.33, '#9cc46a', 10], ['dots', 0.5, 0.5, 0.02, '#f4ecd8', 16]] },
  'studio/chicken': { table: '#cfc5b3', plate: '#ffffff', food: [['sauce', 0.42, 0.55, 0.24, '#f3efe4', 0], ['chunks', 0.5, 0.46, 0.22, '#8a4a22', 4], ['dots', 0.5, 0.5, 0.035, '#4e8a32', 16], ['flat', 0.7, 0.66, 0.16, '#e1b878', 0]] },
  'studio/mussels': { table: '#2d3b45', plate: '#e9e6df', food: [['shells', 0.5, 0.5, 0.34, '#1f2230', 12], ['dots', 0.5, 0.5, 0.025, '#5f8a3a', 12]] },
  'studio/tart': { table: '#e6e0d6', plate: '#ffffff', food: [['slice', 0.5, 0.52, 0.32, '#3a2018', 0], ['ball', 0.7, 0.66, 0.07, '#f7f2e6', 0], ['dots', 0.36, 0.38, 0.012, '#ffffff', 10]] },
};

function draw({ table, plate, food, seed }) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const W = 1200;
  const H = 900;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  // Table with soft light and grain.
  const light = g.createRadialGradient(W * 0.3, H * 0.2, 50, W * 0.5, H * 0.5, W * 0.8);
  light.addColorStop(0, table);
  light.addColorStop(1, '#000');
  g.fillStyle = table;
  g.fillRect(0, 0, W, H);
  g.globalAlpha = 0.35;
  g.fillStyle = light;
  g.fillRect(0, 0, W, H);
  g.globalAlpha = 0.06;
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = rnd() > 0.5 ? '#fff' : '#000';
    g.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 30, 1.5);
  }
  g.globalAlpha = 1;
  // Plate with shadow.
  const cx = W / 2;
  const cy = H / 2;
  const R = H * 0.47;
  g.save();
  g.shadowColor = 'rgba(0,0,0,.35)';
  g.shadowBlur = 50;
  g.shadowOffsetY = 18;
  g.fillStyle = plate;
  g.beginPath();
  g.arc(cx, cy, R, 0, Math.PI * 2);
  g.fill();
  g.restore();
  const rim = g.createRadialGradient(cx, cy, R * 0.7, cx, cy, R);
  rim.addColorStop(0, 'rgba(0,0,0,0)');
  rim.addColorStop(0.75, 'rgba(0,0,0,.08)');
  rim.addColorStop(1, 'rgba(255,255,255,.15)');
  g.fillStyle = rim;
  g.beginPath();
  g.arc(cx, cy, R, 0, Math.PI * 2);
  g.fill();

  const P = (x, y) => [cx + (x - 0.5) * 2 * R, cy + (y - 0.5) * 2 * R];
  const shade = (col, amt) => {
    const n = parseInt(col.slice(1), 16);
    const f = (v) => Math.max(0, Math.min(255, Math.round(v + amt)));
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  };
  const blob = (x, y, r, col, wob = 0.15) => {
    const grad = g.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    grad.addColorStop(0, shade(col, 35));
    grad.addColorStop(1, shade(col, -25));
    g.fillStyle = grad;
    g.beginPath();
    const n = 14;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const rr = r * (1 + (rnd() - 0.5) * wob);
      const px = x + Math.cos(a) * rr;
      const py = y + Math.sin(a) * rr;
      if (i) g.lineTo(px, py);
      else g.moveTo(px, py);
    }
    g.closePath();
    g.fill();
  };
  g.shadowColor = 'rgba(0,0,0,.25)';
  g.shadowBlur = 12;
  g.shadowOffsetY = 4;
  for (const [kind, fx, fy, size, col, n] of food) {
    const [x, y] = P(fx, fy);
    const r = size * R * 1.75;
    const count = kind === 'dots' ? n : Math.round(n * 1.8);
    if (kind === 'sauce') blob(x, y, r, col, 0.25);
    else if (kind === 'ball' || kind === 'custard' || kind === 'mound') blob(x, y, r, col, kind === 'mound' ? 0.3 : 0.06);
    else if (kind === 'flat') {
      g.fillStyle = col;
      g.beginPath();
      g.ellipse(x, y, r * 1.4, r, 0.4, 0, Math.PI * 2);
      g.fill();
    } else if (kind === 'slice') {
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(x - r, y + r * 0.6);
      g.lineTo(x + r, y + r * 0.6);
      g.lineTo(x, y - r);
      g.closePath();
      g.fill();
      g.fillStyle = shade(col, 60);
      g.fillRect(x - r, y + r * 0.5, r * 2, r * 0.12);
    } else if (kind === 'fish') {
      g.fillStyle = col;
      g.beginPath();
      g.ellipse(x - r * 0.1, y, r, r * 0.38, -0.15, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.moveTo(x + r * 0.8, y - r * 0.1);
      g.lineTo(x + r * 1.25, y - r * 0.45);
      g.lineTo(x + r * 1.2, y + r * 0.3);
      g.closePath();
      g.fill();
      g.strokeStyle = shade(col, -50);
      g.lineWidth = 4;
      for (let i = 0; i < 6; i++) {
        g.beginPath();
        g.moveTo(x - r * 0.5 + i * r * 0.22, y - r * 0.3);
        g.lineTo(x - r * 0.6 + i * r * 0.22, y + r * 0.3);
        g.stroke();
      }
      g.fillStyle = '#222';
      g.beginPath();
      g.arc(x - r * 0.85, y - r * 0.08, r * 0.05, 0, Math.PI * 2);
      g.fill();
    } else {
      for (let i = 0; i < count; i++) {
        const a = rnd() * Math.PI * 2;
        const d = rnd() * r * (kind === 'dots' ? 1.4 : 0.9);
        const px = x + Math.cos(a) * d;
        const py = y + Math.sin(a) * d;
        const k = r * (kind === 'dots' ? 0.6 : 0.3) * (0.7 + rnd() * 0.6);
        g.save();
        g.translate(px, py);
        g.rotate(rnd() * Math.PI);
        if (kind === 'cubes' || kind === 'chunks') {
          g.fillStyle = shade(col, (rnd() - 0.5) * 30);
          const w = k * (kind === 'chunks' ? 1.5 : 1);
          g.beginPath();
          g.roundRect(-w / 2, -w / 2, w, w * 0.85, w * 0.2);
          g.fill();
        } else if (kind === 'slices' || kind === 'curls') {
          g.strokeStyle = col;
          g.lineWidth = k * 0.45;
          g.lineCap = 'round';
          g.beginPath();
          g.arc(0, 0, k * 0.8, 0, Math.PI * (kind === 'curls' ? 1.4 : 1.1));
          g.stroke();
          if (kind === 'slices') {
            g.strokeStyle = '#f3e4dc';
            g.lineWidth = k * 0.1;
            g.beginPath();
            g.arc(0, 0, k * 1.03, 0, Math.PI * 1.1);
            g.stroke();
          }
        } else if (kind === 'wedges') {
          g.fillStyle = col;
          g.beginPath();
          g.moveTo(0, 0);
          g.arc(0, 0, k * 2, 0, 0.9);
          g.closePath();
          g.fill();
        } else if (kind === 'discs') {
          g.fillStyle = shade(col, (rnd() - 0.5) * 30);
          g.beginPath();
          g.arc(0, 0, k * 0.8, 0, Math.PI * 2);
          g.fill();
        } else if (kind === 'pillows') {
          g.fillStyle = col;
          g.beginPath();
          g.ellipse(0, 0, k * 0.7, k * 0.45, 0, 0, Math.PI * 2);
          g.fill();
          g.strokeStyle = shade(col, -30);
          g.lineWidth = 2;
          g.stroke();
        } else if (kind === 'shells') {
          g.fillStyle = col;
          g.beginPath();
          g.ellipse(0, 0, k * 1.1, k * 0.5, 0, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = '#e8b06a';
          g.beginPath();
          g.ellipse(0, 0, k * 0.75, k * 0.28, 0, 0, Math.PI * 2);
          g.fill();
        } else {
          g.fillStyle = col;
          g.beginPath();
          g.arc(0, 0, k * 0.5 + 3, 0, Math.PI * 2);
          g.fill();
        }
        g.restore();
      }
    }
  }
  return c.toDataURL('image/webp', 0.72);
}

const browser = await chromium.launch();
const page = await browser.newPage();
let seed = 7;
for (const [name, dish] of Object.entries(dishes)) {
  const [example, file] = name.split('/');
  const url = await page.evaluate(draw, { ...dish, seed: (seed += 101) });
  const bytes = Buffer.from(url.split(',')[1], 'base64');
  const out = join(root, 'examples', example, 'assets', 'items', `${file}.webp`);
  await writeFile(out, bytes);
  console.log(`${out.replace(root, '')}  ${(bytes.length / 1024).toFixed(0)} KB`);
}
await browser.close();
