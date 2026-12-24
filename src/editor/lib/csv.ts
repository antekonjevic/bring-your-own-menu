// CSV import of items: one language per file, columns
// section, name, description, price, price label, allergens, tags.
// Several prices for one item: repeat the row with another price label.

import { labels } from '../../core/catalog';
import { currencyDecimals } from '../../core/format';
import { ALLERGENS, type Allergen, LIMITS, type Section, TAGS, type Tag } from '../../core/schema';
import { uniqueId } from './ids';
import { parsePrice } from './price';

export const CSV_COLUMNS = ['section', 'name', 'description', 'price', 'price label', 'allergens', 'tags'] as const;

// The byte-order mark makes Excel read the file as UTF-8, so its letters stay intact.
export const CSV_TEMPLATE = [
  '\uFEFFsection,name,description,price,price label,allergens,tags',
  'Tapas,Patatas bravas,"Crispy potatoes, spicy tomato sauce, aioli",6.50,,eggs,vegetarian; spicy',
  'Tapas,Pan con tomate,,4.00,,gluten,vegan',
  'Wine,Plavac Mali,"House red, Pelješac",4.00,0.1 l,sulphites,signature',
  'Wine,Plavac Mali,"House red, Pelješac",26.00,0.75 l,sulphites,signature',
  '',
].join('\r\n');

const SEPARATORS = [',', ';', '\t'];

/** The separator used most in the first row that is not empty, outside quotes. */
function separatorOf(src: string): string {
  const counts = SEPARATORS.map(() => 0);
  let quoted = false;
  for (const c of src.replace(/^[\r\n]+/, '')) {
    if (c === '"') quoted = !quoted;
    else if (quoted) continue;
    else if (c === '\n' || c === '\r') break;
    else if (SEPARATORS.includes(c)) counts[SEPARATORS.indexOf(c)]!++;
  }
  return SEPARATORS[counts.indexOf(Math.max(...counts))]!;
}

/** RFC 4180 CSV, with every row the spreadsheet has, blank ones too, so that row numbers match. */
function readCsv(text: string): { rows: string[][]; separator: string; badQuoteRow?: number } {
  const src = text.replace(/^\uFEFF/, '');
  const separator = separatorOf(src);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let closed = false;
  let quoteRow = 0;
  let badQuoteRow: number | undefined;
  const endField = () => {
    row.push(field);
    field = '';
    closed = false;
  };
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') {
        quoted = false;
        closed = true;
      } else field += c;
    } else if (c === separator) endField();
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      endField();
      rows.push(row);
      row = [];
    } else if (c === '"' && !closed && field.trim() === '') {
      field = '';
      quoted = true;
      quoteRow = rows.length + 1;
    } else {
      if (closed && c.trim() !== '') badQuoteRow ??= quoteRow;
      field += c;
    }
  }
  if (quoted) badQuoteRow ??= quoteRow;
  if (field !== '' || row.length) {
    endField();
    rows.push(row);
  }
  return { rows, separator, badQuoteRow };
}

const isBlank = (row: string[]) => row.every((cell) => cell.trim() === '');

/** The rows of a CSV with "," ";" (Excel in many European countries) or tabs as the separator, without blank rows. */
export function parseCsv(text: string): string[][] {
  return readCsv(text).rows.filter((r) => !isBlank(r));
}

// What owners write around a price, with the currencies it can stand for (none listed: several, so not checked).
const CURRENCY_WORDS: Record<string, string[]> = {
  '€': ['EUR'], eur: ['EUR'], euro: ['EUR'], euros: ['EUR'], eura: ['EUR'],
  kn: ['HRK'], kuna: ['HRK'], kune: ['HRK'], hrk: ['HRK'],
  ft: ['HUF'], huf: ['HUF'],
  rsd: ['RSD'], din: ['RSD'], дин: ['RSD'], рсд: ['RSD'],
  km: ['BAM'], bam: ['BAM'], км: ['BAM'],
  mkd: ['MKD'], den: ['MKD'], ден: ['MKD'],
  czk: ['CZK'], kč: ['CZK'], pln: ['PLN'], zł: ['PLN'], ron: ['RON'], lei: ['RON'], bgn: ['BGN'], лв: ['BGN'],
  chf: ['CHF'], fr: ['CHF'], sfr: ['CHF'], gbp: ['GBP'], '£': ['GBP'], usd: ['USD'], $: [],
  sek: ['SEK'], nok: ['NOK'], dkk: ['DKK'], kr: [], try: ['TRY'], tl: ['TRY'], '₺': ['TRY'],
};
const WORD = `(${Object.keys(CURRENCY_WORDS).sort((a, b) => b.length - a.length).join('|').replace('$', '\\$')})`;
const BEFORE = new RegExp(`^${WORD}(?:\\.(?!\\d))?\\s*`, 'iu');
const AFTER = new RegExp(`\\s*${WORD}\\.?$`, 'iu');

/** A price with its currency signs and words, or a closing dash ("6,-"), taken off. */
function readPrice(raw: string, decimals: number): { amount?: number; words: string[] } {
  const words: string[] = [];
  let text = raw.trim();
  for (const re of [BEFORE, AFTER]) {
    const word = re.exec(text)?.[1]?.toLowerCase();
    if (!word) continue;
    words.push(word);
    text = text.replace(re, '');
    // "Fr.50" may be 50 or 0.50.
    if (re === BEFORE && /^\p{L}/u.test(word) && /^[.,]/.test(text)) return { words };
  }
  return { amount: parsePrice(text.replace(/^(\d.*?)[.,]?\s*[-–—]+$/, '$1'), decimals), words };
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

/** The column a heading stands for. "Allergens" counts in most languages: Alergeni, Allergènes, Allergen (EU), Алергени… */
function columnOf(heading: string): (typeof CSV_COLUMNS)[number] | undefined {
  const key = heading.trim().toLowerCase().replace(/\s+/g, ' ').normalize('NFD').replace(/\p{M}/gu, '');
  return ALIASES[key] ?? (/^(?:all?erg|алл?ерг|αλλεργ)/.test(key) ? 'allergens' : undefined);
}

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

/** The largest price the menu format takes (src/core/schema.ts). */
const MAX_PRICE = 1_000_000;
/** Text to compare by: extra spaces inside it do not make another section, item or size. */
const sameText = (value: string) => value.replace(/\s+/g, ' ');

export interface CsvResult {
  sections: Section[];
  /** Any error means that nothing should be imported. */
  errors: string[];
  /** What the owner should know or check after the import. */
  notes: string[];
  itemCount: number;
}

/**
 * Turns CSV text into sections. `text` wraps a value for the menu's format:
 * a plain string for one-language menus, { [lang]: value } otherwise.
 * `currency` is the menu's, to point out prices marked with another one.
 */
export function csvToSections(csv: string, text: (value: string) => Section['title'], currency?: string): CsvResult {
  const { rows, separator, badQuoteRow } = readCsv(csv.normalize('NFC'));
  const errors: string[] = [];
  const notes: string[] = [];
  const failed = (...messages: string[]): CsvResult => ({ sections: [], errors: messages, notes: [], itemCount: 0 });
  if (badQuoteRow) {
    return failed(`Row ${badQuoteRow}: a quotation mark (") is opened but not closed properly, so the rows after it cannot be read.`);
  }
  const headerIndex = rows.findIndex((r) => !isBlank(r));
  if (headerIndex < 0 || rows.slice(headerIndex + 1).every(isBlank)) return failed('The file has no rows of items under its header.');

  const headings = rows[headerIndex]!.map((h) => h.trim());
  if (headings.filter(Boolean).length === 1 && /[,;\t]/.test(headings.join(''))) {
    return failed('All the text is in one column, so the columns cannot be told apart. In Excel, open the file with Data → From Text/CSV, check that every column is separate, and save it again.');
  }
  const header = headings.map(columnOf);
  const col = (name: (typeof CSV_COLUMNS)[number]) => header.indexOf(name);
  for (const required of ['section', 'name', 'price'] as const) {
    if (col(required) < 0) errors.push(`The header row has no "${required}" column. The columns are: ${CSV_COLUMNS.join(', ')}.`);
  }
  header.forEach((name, i) => {
    if (name && col(name) !== i) errors.push(`The columns "${headings[col(name)]}" and "${headings[i]}" both stand for "${name}". Keep one of them.`);
  });
  if (errors.length) return failed(...errors);
  headings.forEach((heading, i) => {
    if (heading && !header[i] && rows.slice(headerIndex + 1).some((r) => r[i]?.trim())) {
      notes.push(`The column "${heading}" was left out. The columns are: ${CSV_COLUMNS.join(', ')}.`);
    }
  });

  const sections: Section[] = [];
  const bySection = new Map<string, Section>();
  const byItem = new Map<string, { item: Section['items'][number]; descriptionRow: number; prices: Map<string, { amount: number; row: number }> }>();
  const ids = new Set<string>();
  const newId = (from: string, fallback?: string) => {
    const id = uniqueId(from, ids, fallback);
    ids.add(id);
    return id;
  };
  const otherCurrencies = new Set<string>();
  let lostLetters = false;
  let thousands = false;
  const decimals = currencyDecimals(currency ?? 'EUR');
  let itemCount = 0;

  rows.forEach((row, index) => {
    if (index <= headerIndex || isBlank(row)) return;
    const line = index + 1;
    const cell = (name: (typeof CSV_COLUMNS)[number]) => (col(name) >= 0 ? (row[col(name)] ?? '').trim() : '');
    const get = (name: (typeof CSV_COLUMNS)[number]) => cell(name).replace(/\s*[\r\n]+\s*/g, ' ');
    const checkLength = (what: string, value: string, max: number) => {
      if (value.length > max) errors.push(`Row ${line}: the ${what} is too long (${value.length} characters, at most ${max} fit).`);
    };
    const sectionName = get('section');
    const name = get('name');
    if (!sectionName) return errors.push(`Row ${line}: the section is empty.`);
    if (!name) return errors.push(`Row ${line}: the name is empty.`);

    // A decimal comma without quotes splits a price in two: 6,50 becomes 6 and 50.
    const next = (row[col('price') + 1] ?? '').trim();
    if (separator === ',' && /^\d+$/.test(get('price')) && /^\d{1,2}$/.test(next)) {
      return errors.push(`Row ${line}: the price could be ${get('price')} or ${get('price')},${next}, because "${next}" stands alone in the next column. Write the price like 6.50, and a size with its unit, like 50 g.`);
    }
    const stray = row.find((value, i) => value.trim() && !headings[i]);
    if (stray) return errors.push(`Row ${line}: "${stray.trim()}" is in a column that has no heading.`);
    const damaged = row.find((value) => value.includes('\uFFFD'));
    if (damaged) return errors.push(`Row ${line}: "${damaged.trim()}" has a damaged letter (\uFFFD). Correct it in the spreadsheet.`);
    const suspect = [sectionName, name, get('description'), get('price label')].find((value) => /\?\p{L}/u.test(value));
    if (suspect && !lostLetters) {
      lostLetters = true;
      notes.push(`Row ${line}: "${suspect}" has a question mark where a letter may be missing. Excel's plain CSV can lose letters this way. If so, save the spreadsheet as "CSV UTF-8 (Comma delimited)" and import it again.`);
    }

    const priceText = get('price');
    const { amount, words } = readPrice(priceText, decimals);
    if (priceText !== '' && amount === undefined) {
      return errors.push(`Row ${line}: the price "${priceText}" is not a number. Write it like 6.50.`);
    }
    if (amount !== undefined && amount > MAX_PRICE) return errors.push(`Row ${line}: the price "${priceText}" is too large.`);
    // 1.200 is almost always 1200, but some programs write 1.20 with an extra zero.
    if (amount !== undefined && decimals === 2 && !thousands && /^\D*\d{1,3}[.,]\d{3}\D*$/.test(priceText)) {
      thousands = true;
      notes.push(`Row ${line}: the price "${priceText}" was read as ${amount}. Check it, and any others written like this.`);
    }
    const other = words.find((w) => currency && CURRENCY_WORDS[w]!.length && !CURRENCY_WORDS[w]!.includes(currency));
    if (other && !otherCurrencies.has(other)) {
      otherCurrencies.add(other);
      notes.push(`Row ${line}: the price "${priceText}" is marked with another currency than your menu, which shows ${currency}. Amounts are not converted. Check the prices, and the currency under Venue.`);
    }

    let section = bySection.get(sameText(sectionName));
    if (!section) {
      checkLength('section', sectionName, LIMITS.shortText);
      if (sections.length === LIMITS.sections) errors.push(`Row ${line}: "${sectionName}" is one section too many. A menu can have at most ${LIMITS.sections} sections.`);
      section = { id: newId(sectionName, 'section'), title: text(sectionName), items: [] };
      bySection.set(sameText(sectionName), section);
      sections.push(section);
    }

    const allergens: Allergen[] = [];
    for (const word of cell('allergens').split(/[;,|\r\n]/).filter((w) => w.trim())) {
      const found = findAllergen(word);
      if (found) allergens.push(found);
      else errors.push(`Row ${line}: "${word.trim()}" is not one of the 14 allergens (${ALLERGENS.join(', ')}).`);
    }
    const tags: Tag[] = [];
    for (const word of cell('tags').split(/[;,|\r\n]/).filter((w) => w.trim())) {
      const found = findTag(word);
      if (found) tags.push(found);
      else errors.push(`Row ${line}: "${word.trim()}" is not a known tag (${TAGS.join(', ')}).`);
    }

    const key = `${sameText(sectionName)}\u0000${sameText(name)}`;
    let entry = byItem.get(key);
    if (!entry) {
      checkLength('name', name, LIMITS.shortText);
      if (section.items.length === LIMITS.itemsPerSection) {
        errors.push(`Row ${line}: "${name}" is one item too many. A section can have at most ${LIMITS.itemsPerSection} items.`);
      }
      entry = { item: { id: newId(name), name: text(name), prices: [] }, descriptionRow: 0, prices: new Map() };
      byItem.set(key, entry);
      section.items.push(entry.item);
      itemCount++;
    }
    const { item, prices } = entry;

    const description = cell('description').replace(/\r\n?/g, '\n');
    if (description && !item.description) {
      checkLength('description', description, LIMITS.longText);
      item.description = text(description);
      entry.descriptionRow = line;
    } else if (description && JSON.stringify(text(description)) !== JSON.stringify(item.description)) {
      notes.push(`Row ${line}: "${name}" has another description than in row ${entry.descriptionRow}. The first one was kept.`);
    }

    const label = get('price label');
    checkLength('price label', label, LIMITS.shortText);
    if (amount !== undefined) {
      const same = prices.get(sameText(label));
      const size = label ? `for "${label}"` : 'without a price label';
      if (!same) {
        if (item.prices.length === LIMITS.pricesPerItem) {
          errors.push(`Row ${line}: "${name}" already has ${LIMITS.pricesPerItem} prices, the most one item can have.`);
        }
        item.prices.push({ ...(label ? { label: text(label) } : {}), amount });
        prices.set(sameText(label), { amount, row: line });
      } else if (same.amount === amount) {
        notes.push(`Row ${line}: "${name}" has the same price ${size} as in row ${same.row}. It was imported once.`);
      } else {
        errors.push(`Row ${line}: "${name}" already has another price ${size} in row ${same.row}. Give each size its own price label, or each item its own name.`);
      }
    } else if (label) {
      notes.push(`Row ${line}: "${label}" of "${name}" has no price, so this size was left out.`);
    }

    // Rows of one item may each name some of its allergens and tags: keep them all.
    if (allergens.length) item.allergens = [...new Set([...(item.allergens ?? []), ...allergens])];
    if (tags.length) item.tags = [...new Set([...(item.tags ?? []), ...tags])];
  });

  return { sections, errors, notes, itemCount };
}
