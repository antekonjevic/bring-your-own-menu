import { describe, expect, it } from 'vitest';
import { csvToSections } from '../../src/editor/lib/csv';
import { currencyDecimals } from '../../src/core/format';
import { parsePrice } from '../../src/editor/lib/price';

describe('parsePrice', () => {
  it.each([
    ['6.50', 6.5], ['6,50', 6.5], ['6,5', 6.5], ['6.', 6], ['6', 6], ['.5', 0.5], ['0.05', 0.05], [' 12,90 ', 12.9],
    ['1200', 1200], ['1.200', 1200], ['1,200', 1200], ['1 200', 1200], ['1\u00a0200,50', 1200.5], ["1'200.50", 1200.5],
    ['1.200,00', 1200], ['1,200.00', 1200], ['1.234.567,8', 1234567.8], ['1.234.567', 1234567],
    ['1 234 567', 1234567], ['12\u202f000', 12000], ['12’000', 12000],
  ])('reads %j as %d', (raw, amount) => expect(parsePrice(raw)).toBe(amount));

  it.each(['', '.', ',', 'abc', '-5', '6.50 €', '0.500', '1234,567', '1.20,50', '1,20.50', '1.200.50', '1e5', '6..5',
    '6 50', "6'50", '12 00', '6 50,00', '1 2345', "1 234'567", '1200 500', '0 500', '6 ,50', '6, 50', '1\t200', '1 200,500'])(
    'refuses %j',
    (raw) => expect(parsePrice(raw)).toBeUndefined(),
  );
});

describe('currencies with three decimals', () => {
  it('reads 1.250 as decimals and refuses 1,250', () => {
    expect(currencyDecimals('KWD')).toBe(3);
    expect(parsePrice('1.250', 3)).toBe(1.25);
    expect(parsePrice('1,250', 3)).toBeUndefined();
    expect(parsePrice('1 250.500', 3)).toBe(1250.5);
    expect(parsePrice('6 50', 3)).toBeUndefined();
    expect(parsePrice('1.250', currencyDecimals('EUR'))).toBe(1250);
  });

  it('does the same in a spreadsheet, and points out a price that could be read two ways', () => {
    const load = (price: string, currency: string) => csvToSections(`section;name;price\nFood;Soup;${price}\n`, (v) => v, currency);
    expect(load('1.250', 'KWD').sections[0]!.items[0]!.prices[0]!.amount).toBe(1.25);
    expect(load('1,250', 'KWD').errors[0]).toContain('Row 2');
    const eur = load('6.500', 'EUR');
    expect(eur.sections[0]!.items[0]!.prices[0]!.amount).toBe(6500);
    expect(eur.notes.join()).toContain('was read as 6500');
    expect(load('6.50', 'EUR').notes).toEqual([]);
    expect(load('6 50', 'EUR').errors[0]).toContain('Row 2');
    expect(load('1 200', 'EUR').sections[0]!.items[0]!.prices[0]!.amount).toBe(1200);
  });
});
