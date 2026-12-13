import { describe, expect, it } from 'vitest';
import { validateMenu } from '../../src/core/validate';
import { CSV_TEMPLATE, csvToSections, parseCsv } from '../../src/editor/lib/csv';
import { minimal } from './helpers';

describe('CSV import', () => {
  it('parses quotes, escaped quotes, semicolons and Windows line endings', () => {
    expect(parseCsv('a,b\r\n"x, y","say ""hi"""\r\n')).toEqual([['a', 'b'], ['x, y', 'say "hi"']]);
    expect(parseCsv('a;b\n1,5;2\n')).toEqual([['a', 'b'], ['1,5', '2']]);
  });

  it('turns the downloadable template into a valid menu', () => {
    const result = csvToSections(CSV_TEMPLATE, (v) => v);
    expect(result.errors).toEqual([]);
    expect(result.sections.map((s) => s.id)).toEqual(['tapas', 'wine']);
    const wine = result.sections[1]!.items[0]!;
    expect(wine.prices).toEqual([{ label: '0.1 l', amount: 4 }, { label: '0.75 l', amount: 26 }]);
    expect(result.sections[0]!.items[0]!.tags).toEqual(['vegetarian', 'spicy']);
    expect(validateMenu({ ...minimal(), sections: result.sections }).ok).toBe(true);
  });

  it('accepts allergen names in the shipped languages and European decimal commas', () => {
    const r = csvToSections('section;name;price;allergens\nJela;Riba;12,50;Riba, Mlijeko\n', (v) => ({ hr: v }));
    expect(r.errors).toEqual([]);
    expect(r.sections[0]!.items[0]).toMatchObject({ name: { hr: 'Riba' }, prices: [{ amount: 12.5 }], allergens: ['fish', 'milk'] });
  });

  it('explains what is wrong, row by row', () => {
    const r = csvToSections('section,name,price,allergens\nFood,,4\nFood,Soup,four\nFood,Bread,2,glutin\n', (v) => v);
    expect(r.errors).toEqual([
      'Row 2: the name is empty.',
      'Row 3: the price "four" is not a number. Write it like 6.50.',
      expect.stringContaining('Row 4: "glutin" is not one of the 14 allergens'),
    ]);
    expect(csvToSections('name,price\nx,1\n', (v) => v).errors[0]).toContain('no "section" column');
  });
});
