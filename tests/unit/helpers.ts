import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Menu } from '../../src/core/schema';

export const ROOT = join(import.meta.dirname, '../..');

function tree(dir: string, base = dir, out = new Map<string, Uint8Array>()): Map<string, Uint8Array> {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory()) tree(p, base, out);
    else out.set(relative(base, p), new Uint8Array(readFileSync(p)));
  }
  return out;
}

export function example(name: string): { menu: Menu; files: Map<string, Uint8Array> } {
  const dir = join(ROOT, 'examples', name);
  const menu = JSON.parse(readFileSync(join(dir, 'menu.json'), 'utf8')) as Menu;
  const files = new Map([...tree(join(dir, 'assets'))].map(([p, b]) => [`assets/${p}`, b] as const));
  return { menu, files };
}

export const EXAMPLES = ['bar', 'konoba', 'studio'];

export function minimal(): Menu {
  return {
    schemaVersion: 1,
    settings: { currency: 'EUR', languages: ['en'], defaultLanguage: 'en' },
    venue: { name: 'Test Bar' },
    sections: [{ id: 'drinks', title: 'Drinks', items: [{ id: 'beer', name: 'Beer', prices: [{ amount: 4 }] }] }],
  };
}
