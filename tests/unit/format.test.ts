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
  it('never rounds a price, whatever the browser thinks of the currency', () => {
    for (const display of ['symbol', 'code', 'none'] as const) {
      expect(formatPrice(120.5, 'RSD', 'en', display)).toContain('120.50');
      expect(formatPrice(1250.5, 'HUF', 'en', display)).toContain('1,250.50');
      expect(formatPrice(99.5, 'JPY', 'en', display)).toContain('99.50');
      expect(formatPrice(1.255, 'EUR', 'en', display)).toContain('1.255');
      expect(formatPrice(1.25, 'KWD', 'en', display)).toContain('1.250');
      expect(formatPrice(6.500000000001, 'EUR', 'en', display)).toMatch(/6\.50(?!\d)/);
    }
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
  it('come in the language of the page, falling back to English', () => {
    expect(labelsFor('hr').soldOut).toBe('Rasprodano');
    expect(labelsFor('it').allergen.milk).toBe('Latte');
    expect(labelsFor('fr').soldOut).toBe('Épuisé');
    expect(labelsFor('pt-br').soldOut).toBe('Esgotado');
    expect(labelsFor('ja').soldOut).toBe('Sold out');
    expect(languageName('de')).toBe('Deutsch');
  });
});
