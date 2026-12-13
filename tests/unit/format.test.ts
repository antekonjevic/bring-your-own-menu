import { describe, expect, it } from 'vitest';
import { formatPrice, labelsFor, languageName, localize } from '../../src/core/format';

const nb = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');

describe('formatPrice', () => {
  it('follows the menu language', () => {
    expect(nb(formatPrice(6.5, 'EUR', 'hr', 'symbol'))).toBe('6,50 €');
    expect(nb(formatPrice(6.5, 'EUR', 'de', 'symbol'))).toBe('6,50 €');
    expect(nb(formatPrice(6.5, 'EUR', 'en', 'symbol'))).toBe('€6.50');
  });
  it('supports code and number-only display', () => {
    expect(nb(formatPrice(6.5, 'EUR', 'de', 'code'))).toBe('6,50 EUR');
    expect(nb(formatPrice(6.5, 'EUR', 'hr', 'none'))).toBe('6,50');
    expect(nb(formatPrice(1200, 'JPY', 'en', 'none'))).toBe('1,200');
  });
});

describe('localize', () => {
  it('falls back to the default language when a translation is missing', () => {
    expect(localize({ en: 'Wine', hr: 'Vino' }, 'de', 'en')).toBe('Wine');
    expect(localize({ en: 'Wine', hr: 'Vino' }, 'hr', 'en')).toBe('Vino');
    expect(localize('Pošip', 'de', 'en')).toBe('Pošip');
  });
});

describe('labels', () => {
  it('ship English, Croatian, German and Italian, falling back to English', () => {
    expect(labelsFor('hr').soldOut).toBe('Rasprodano');
    expect(labelsFor('it').allergen.milk).toBe('Latte');
    expect(labelsFor('fr').soldOut).toBe('Sold out');
    expect(languageName('de')).toBe('Deutsch');
  });
});
