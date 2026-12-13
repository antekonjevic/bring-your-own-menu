// CSV import of items: one language per file, columns
// section, name, description, price, price label, allergens, tags.
// Several prices for one item: repeat the row with another price label.

import { labels } from '../../core/catalog';
import { ALLERGENS, type Allergen, type Section, TAGS, type Tag } from '../../core/schema';
import { uniqueId } from './ids';

export const CSV_COLUMNS = ['section', 'name', 'description', 'price', 'price label', 'allergens', 'tags'] as const;

export const CSV_TEMPLATE = [
  'section,name,description,price,price label,allergens,tags',
  'Tapas,Patatas bravas,"Crispy potatoes, spicy tomato sauce, aioli",6.50,,eggs,vegetarian; spicy',
  'Tapas,Pan con tomate,,4.00,,gluten,vegan',
  'Wine,Plavac Mali,"House red, Pelješac",4.00,0.1 l,sulphites,signature',
  'Wine,Plavac Mali,"House red, Pelješac",26.00,0.75 l,sulphites,signature',
  '',
].join('\r\n');

/** RFC 4180 CSV, with "," or ";" as the separator (Excel uses ";" in many European locales). */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] ?? '';
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === sep) {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

const ALIASES: Record<string, (typeof CSV_COLUMNS)[number]> = {
  section: 'section',
  category: 'section',
  name: 'name',
  item: 'name',
  description: 'description',
  price: 'price',
  amount: 'price',
  'price label': 'price label',
  pricelabel: 'price label',
  'price_label': 'price label',
  size: 'price label',
  allergens: 'allergens',
  tags: 'tags',
};

function lookup<T extends string>(values: readonly T[], kind: 'allergen' | 'tag') {
  const names = new Map<string, T>();
  for (const v of values) {
    names.set(v, v);
    for (const l of Object.values(labels)) names.set((l[kind] as Record<string, string>)[v]!.toLowerCase(), v);
  }
  return (word: string) => names.get(word.trim().toLowerCase());
}
const findAllergen = lookup<Allergen>(ALLERGENS, 'allergen');
const findTag = lookup<Tag>(TAGS, 'tag');

export interface CsvResult {
  sections: Section[];
  errors: string[];
  itemCount: number;
}

/**
 * Turns CSV text into sections. `text` wraps a value for the menu's format:
 * a plain string for one-language menus, { [lang]: value } otherwise.
 */
export function csvToSections(csv: string, text: (value: string) => Section['title']): CsvResult {
  const rows = parseCsv(csv);
  const errors: string[] = [];
  if (rows.length < 2) return { sections: [], errors: ['The file has no rows of items under its header.'], itemCount: 0 };

  const header = rows[0]!.map((h) => ALIASES[h.trim().toLowerCase()]);
  const col = (name: (typeof CSV_COLUMNS)[number]) => header.indexOf(name);
  for (const required of ['section', 'name', 'price'] as const) {
    if (col(required) < 0) errors.push(`The header row has no "${required}" column. The columns are: ${CSV_COLUMNS.join(', ')}.`);
  }
  if (errors.length) return { sections: [], errors, itemCount: 0 };

  const sections: Section[] = [];
  const bySection = new Map<string, Section>();
  const byItem = new Map<string, Section['items'][number]>();
  const sectionIds: string[] = [];
  const itemIds: string[] = [];
  let itemCount = 0;

  rows.slice(1).forEach((row, index) => {
    const line = index + 2;
    const get = (name: (typeof CSV_COLUMNS)[number]) => (col(name) >= 0 ? (row[col(name)] ?? '').trim() : '');
    const sectionName = get('section');
    const name = get('name');
    if (!sectionName) return errors.push(`Row ${line}: the section is empty.`);
    if (!name) return errors.push(`Row ${line}: the name is empty.`);

    const priceText = get('price').replace(/\s|€|\$|£/g, '');
    const amount = Number(/^\d+,\d{1,2}$/.test(priceText) ? priceText.replace(',', '.') : priceText.replace(/,/g, ''));
    if (priceText !== '' && (!Number.isFinite(amount) || amount < 0)) {
      return errors.push(`Row ${line}: the price "${get('price')}" is not a number. Write it like 6.50.`);
    }

    let section = bySection.get(sectionName);
    if (!section) {
      const id = uniqueId(sectionName, sectionIds, 'section');
      sectionIds.push(id);
      section = { id, title: text(sectionName), items: [] };
      bySection.set(sectionName, section);
      sections.push(section);
    }

    const allergens: Allergen[] = [];
    for (const word of get('allergens').split(/[;,|]/).filter((w) => w.trim())) {
      const found = findAllergen(word);
      if (found) {
        if (!allergens.includes(found)) allergens.push(found);
      } else errors.push(`Row ${line}: "${word.trim()}" is not one of the 14 allergens (${ALLERGENS.join(', ')}).`);
    }
    const tags: Tag[] = [];
    for (const word of get('tags').split(/[;,|]/).filter((w) => w.trim())) {
      const found = findTag(word);
      if (found) {
        if (!tags.includes(found)) tags.push(found);
      } else errors.push(`Row ${line}: "${word.trim()}" is not a known tag (${TAGS.join(', ')}).`);
    }

    const key = `${sectionName}\u0000${name}`;
    const label = get('price label');
    const price = priceText === '' ? undefined : { ...(label ? { label: text(label) } : {}), amount };
    const existing = byItem.get(key);
    if (existing) {
      if (price) existing.prices.push(price);
      return;
    }
    const id = uniqueId(name, itemIds);
    itemIds.push(id);
    const description = get('description');
    const item: Section['items'][number] = {
      id,
      name: text(name),
      ...(description ? { description: text(description) } : {}),
      prices: price ? [price] : [],
      ...(allergens.length ? { allergens } : {}),
      ...(tags.length ? { tags } : {}),
    };
    byItem.set(key, item);
    section.items.push(item);
    itemCount++;
  });

  return { sections, errors, itemCount };
}
