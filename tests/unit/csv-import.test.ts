// CSV files as Excel, Numbers and Google Sheets write them, and rows that must be refused rather than guessed.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Section } from '../../src/core/schema';
import { validateMenu } from '../../src/core/validate';
import { CSV_TEMPLATE, csvToSections, parseCsv } from '../../src/editor/lib/csv';
import { ROOT, minimal } from './helpers';

const load = (csv: string, currency?: string) => csvToSections(csv, (v) => v, currency);
const items = (csv: string) => {
  const r = load(csv);
  expect(r.errors).toEqual([]);
  return r.sections.flatMap((s) => s.items);
};
const price = (cell: string) => load(`section;name;price\nFood;Soup;${cell}\n`);
const valid = (sections: Section[]) => validateMenu({ ...minimal(), sections });

describe('prices', () => {
  it.each([
    ['1.200,00', 1200], ['1.200', 1200], ['1.234,50', 1234.5], ['1,234.50', 1234.5], ['1 200', 1200], ['6,5', 6.5],
    ['6,50 €', 6.5], ['€6.50', 6.5], ['€ .50', 0.5], ['EUR 6,50', 6.5], ['6,50 eur', 6.5], ['49 kn', 49], ['49,00 HRK', 49],
    ['1.200 Ft', 1200], ['1.200,00 RSD', 1200], ['350 din.', 350], ['12 KM', 12], ['Fr. 8.50', 8.5], ['120 Kč', 120], ['25 zł', 25],
    ['6,-', 6], ['6.\u2013 €', 6], ['1\u00a0200,00\u00a0€', 1200],
  ])('reads %j as %d', (cell, amount) => {
    const r = price(cell);
    expect(r.errors).toEqual([]);
    expect(r.sections[0]!.items[0]!.prices).toEqual([{ amount }]);
  });

  it.each(['four', '-5', '6,50/7,50', '1.20,50', '0.500', '1e5', '€', 'Fr.50', 'lip.50', '5 kn 50 lp', '6.50 xyz'])(
    'refuses %j, naming the row and the text',
    (cell) => expect(price(cell).errors).toEqual([expect.stringMatching(/^Row 2: the price ".+" /)]),
  );
  it('quotes the price as it was typed', () => expect(price('1.20,50 €').errors[0]).toContain('"1.20,50 €"'));

  it('refuses a decimal comma that split the price into two cells', () => {
    expect(load('section,name,price\nFood,Soup,6,50\n').errors[0]).toMatch(/^Row 2: .*6,50/);
    expect(load('section,name,price,price label\nFood,Soup,6,50\n').errors[0]).toMatch(/^Row 2: .*6,50/);
    expect(load('section,name,price,description\nFood,Soup,6,5\n').errors[0]).toMatch(/^Row 2: .*6,5/);
  });

  it('says so when a price is marked with another currency than the menu shows', () => {
    const csv = 'section;name;price\nFood;Soup;49 kn\nFood;Fish;90 kn\nFood;Bread;2 €\n';
    expect(load(csv, 'EUR').notes).toEqual([expect.stringMatching(/^Row 2: .*"49 kn".*EUR/)]);
    expect(load('section;name;price\nFood;Soup;49 kn\n', 'HRK').notes).toEqual([]);
  });
});

describe('repeated rows for one item', () => {
  const head = 'section,name,description,price,price label,allergens,tags\n';

  it('merges the allergens and tags of every row', () => {
    const [wine] = items(`${head}Wine,Plavac,,4,0.1 l,sulphites,\nWine,Plavac,Red,26,0.75 l,"milk; sulphites",new\nWine,Plavac,,40,1.5 l,eggs,\n`);
    expect([...wine!.allergens!].sort()).toEqual(['eggs', 'milk', 'sulphites']);
    expect(wine).toMatchObject({ tags: ['new'], description: 'Red' });
    expect(wine!.prices).toHaveLength(3);
  });

  it('keeps the first of two descriptions, and says so', () => {
    const r = load(`${head}Wine,Plavac,Red,4,0.1 l,,\nWine,Plavac,Dark red,26,0.75 l,,\n`);
    expect(r.sections[0]!.items[0]!.description).toBe('Red');
    expect(r.notes).toEqual([expect.stringMatching(/^Row 3: .*"Plavac".*description.*first/)]);
  });

  it('refuses two prices for one size, and skips an exact repeat with a note', () => {
    expect(load(`${head}Wine,Plavac,,4,0.1 l,,\nWine,Plavac,,5,0.1 l,,\n`).errors[0]).toMatch(/^Row 3: .*"Plavac".*0\.1 l/);
    const r = load(`${head}Wine,Plavac,,4,0.1 l,,\nWine,Plavac,,4,0.1 l,milk,\n`);
    expect(r.errors).toEqual([]);
    expect(r.sections[0]!.items[0]).toMatchObject({ prices: [{ label: '0.1 l', amount: 4 }], allergens: ['milk'] });
    expect(r.notes[0]).toMatch(/^Row 3: /);
  });

  it('says so when a size has no price', () => {
    expect(load(`${head}Wine,Plavac,,,0.1 l,,\n`).notes[0]).toMatch(/^Row 2: .*0\.1 l.*no price/);
  });
});

describe('columns', () => {
  it.each(['Allergen', 'ALLERGENI', 'Alergeni', 'Allergene', 'Allergènes', 'Alérgenos', 'Alergény', 'Allergeenit', 'Allergies', 'Алергени', 'Аллергены', 'Αλλεργιογόνα', ' allergens (EU) '])('reads allergens from a column called %j', (h) => {
    expect(items(`section;name;price;${h}\nFood;Soup;4;milk\n`)[0]!.allergens).toEqual(['milk']);
  });
  it('names a column it leaves out, when there is something in it', () => {
    expect(load('section,name,price,contains,empty\nFood,Soup,4,milk,\n').notes).toEqual([expect.stringContaining('"contains"')]);
  });
  it('refuses two columns for the same thing', () => {
    expect(load('section,name,price,amount\nFood,Soup,4,5\n').errors[0]).toMatch(/"price" and "amount"/);
  });
  it('explains a file whose columns all ended up in one cell', () => {
    expect(load('"section,name,price"\n"Food,Soup,4"\n').errors[0]).toMatch(/one column/);
  });
});

describe('limits of the menu format', () => {
  it('names the row of a text that is too long', () => {
    const long = 'x'.repeat(121);
    const r = load(`section,name,description,price,price label\n${long},Soup,,4,\nFood,${long},,4,\nFood,Fish,${'y'.repeat(1001)},4,\nFood,Bread,,4,${long}\n`);
    expect(r.errors).toEqual([
      expect.stringMatching(/^Row 2: the section .*120/),
      expect.stringMatching(/^Row 3: the name .*120/),
      expect.stringMatching(/^Row 4: the description .*1000/),
      expect.stringMatching(/^Row 5: the price label .*120/),
    ]);
  });

  it('names the row with one price, item or section too many, once', () => {
    const rows = (n: number, row: (i: number) => string) => `section,name,price,price label\n${Array.from({ length: n }, (_, i) => row(i)).join('\n')}`;
    expect(load(rows(8, (i) => `Wine,Plavac,4,size ${i}`)).errors).toEqual([expect.stringMatching(/^Row 8: .*6 prices/)]);
    expect(load(rows(302, (i) => `Wine,Plavac ${i},4,`)).errors).toEqual([expect.stringMatching(/^Row 302: .*300 items/)]);
    expect(load(rows(62, (i) => `Wine ${i},Plavac,4,`)).errors).toEqual([expect.stringMatching(/^Row 62: .*60 sections/)]);
    expect(load('section,name,price\nWine,Plavac,2000000\n').errors[0]).toMatch(/^Row 2: .*too large/);
  });

  it('accepts a file exactly at the limits, and the menu is valid', () => {
    const name = 'n'.repeat(120);
    const r = load(`section,name,price,price label\n${[1, 2, 3, 4, 5, 6].map((n) => `Wine,${name},${n},size ${n}`).join('\n')}\n`);
    expect(r.errors).toEqual([]);
    expect(valid(r.sections).ok).toBe(true);
  });
});

describe('ids', () => {
  it('are unique across sections and items', () => {
    const r = load('section,name,price\nCola,Cola,4\nCola,Cola 2,4\nCola 2,Cola,4\n');
    const ids = r.sections.flatMap((s) => [s.id, ...s.items.map((i) => i.id)]);
    expect(new Set(ids).size).toBe(5);
  });
});

describe('files as spreadsheets write them', () => {
  const expected = [['section', 'name', 'price'], ['Food', 'Soup, hot; spicy', '6,50']];

  it.each([
    ['commas', 'section,name,price\r\nFood,"Soup, hot; spicy","6,50"\r\n'],
    ['semicolons', 'section;name;price\r\nFood;"Soup, hot; spicy";6,50\r\n'],
    ['tabs', 'section\tname\tprice\r\nFood\tSoup, hot; spicy\t6,50'],
    ['old Mac line endings', 'section;name;price\rFood;"Soup, hot; spicy";6,50\r'],
    ['a byte-order mark', '\uFEFFsection;name;price\nFood;"Soup, hot; spicy";6,50\n'],
    ['spaces before quotes', 'section, name, price\nFood, "Soup, hot; spicy" , "6,50"\n'],
  ])('separated by or with %s', (_, csv) => {
    expect(parseCsv(csv).map((r) => r.map((c) => c.trim()))).toEqual(expected);
  });

  it('finds the separator outside quotes', () => {
    expect(items('section;name;price;"a, b, c, d, e"\nFood;Soup;4;\n')).toHaveLength(1);
  });

  it('ignores blank rows and still names the row the spreadsheet shows', () => {
    const r = load('\r\n;;\r\n SECTION ;Name;PRICE\r\n;;\r\n\r\n  Food ;  Soup ;4\r\nFood;"Two\r\nlines";4\r\nFood;Fish;x\r\n;;\r\n');
    expect(r.errors).toEqual([expect.stringMatching(/^Row 8: /)]);
  });

  it('keeps line breaks in descriptions, and makes names one line', () => {
    const [soup] = items('section,name,description,price,allergens\r\nFood,"Hot\r\nsoup","One\r\ntwo",4,"milk\neggs"\r\n');
    expect(soup).toMatchObject({ id: 'hot-soup', name: 'Hot soup', description: 'One\ntwo', allergens: ['milk', 'eggs'] });
  });

  it('refuses quotation marks that do not pair up, instead of swallowing rows', () => {
    expect(load('section,name,price\nFood,"Soup,4\nFood,Bread,2\n').errors).toEqual([expect.stringMatching(/^Row 2: .*quotation mark/)]);
    expect(load('section,name,price\nFood,"Soup,4\nFood,"Bread",2\n').errors[0]).toMatch(/^Row 2: .*quotation mark/);
  });

  it('refuses damaged letters and points out letters that became question marks', () => {
    expect(load('section,name,price\nFood,Pelje\uFFFDac,4\n').errors[0]).toMatch(/^Row 2: .*Pelje/);
    expect(load('section,name,price\nFood,?evap?i?i,4\n').notes[0]).toMatch(/^Row 2: .*\?evap\?i\?i/);
    expect(load('section,name,price\nFood,Hungry?,4\n').notes).toEqual([]);
  });

  it('matches letters that a Mac stored in two parts', () => {
    expect(items(`section,name,price,allergens\nJela,Riba,4,${'Orašasti plodovi'.normalize('NFD')}\n`)[0]!.allergens).toEqual(['nuts']);
  });

  it('the template opens in Excel with its letters intact', () => {
    expect(CSV_TEMPLATE.startsWith('\uFEFF')).toBe(true);
  });
});

it('the guide names the Excel choice that keeps every letter', () => {
  const guide = readFileSync(join(ROOT, 'docs/publishing.md'), 'utf8');
  expect(guide).toContain('**CSV UTF-8 (Comma delimited)**');
  expect(guide).not.toContain('Save As → CSV**');
});
