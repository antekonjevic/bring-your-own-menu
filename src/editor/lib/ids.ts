// Stable ids for sections and items, made from their names.

import type { Section } from '../../core/schema';

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/đ/g, 'd')
    .replace(/ß/g, 'ss')
    .replace(/æ/g, 'ae')
    .replace(/ø/g, 'o')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');
}

/** A slug of `text` that is not in `taken`, e.g. "house-red-2". */
export function uniqueId(text: string, taken: Iterable<string>, fallback = 'item'): string {
  const used = taken instanceof Set ? taken : new Set(taken);
  const base = slugify(text) || fallback;
  if (!used.has(base)) return base;
  for (let n = 2; ; n++) if (!used.has(`${base}-${n}`)) return `${base}-${n}`;
}

/** Gives the sections and items to be added new ids where the menu already uses theirs. */
export function avoidTakenIds(added: Section[], menu: Section[]): void {
  const taken = new Set(menu.flatMap((s) => [s.id, ...s.items.map((i) => i.id)]));
  for (const entry of added.flatMap((s) => [s, ...s.items])) {
    entry.id = uniqueId(entry.id, taken);
    taken.add(entry.id);
  }
}
