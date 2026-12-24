import { describe, expect, it } from 'vitest';
import type { Menu } from '../../src/core/schema';
import { validateMenu } from '../../src/core/validate';
import { repairIds, writeLocal } from '../../src/editor/draft';
import { collapseToSingleLanguage, countMissingDefault, countTexts, removeLanguage, setDefaultLanguage } from '../../src/editor/lib/slots';
import { EXAMPLES, example, minimal } from './helpers';

const item = (id: string, photo?: string) => ({ id, name: id, prices: [{ amount: 1 }], ...(photo ? { photo } : {}) });

describe('duplicate ids from the old "Add after" import', () => {
  it('keeps the first id, gives later ones a new id, and leaves photos on their items', () => {
    const menu = minimal();
    menu.sections = [
      { id: 'bar', title: 'Bar', items: [item('cola', 'assets/items/a.webp'), item('cola-2', 'assets/items/b.webp')] },
      { id: 'bar-2', title: 'Bar', items: [item('cola-2', 'assets/items/c.webp'), item('cola-2-2')] },
      { id: 'bar-2', title: 'Bar', items: [item('cola-2')] },
    ];
    expect(validateMenu(menu).ok).toBe(false);
    repairIds(menu);
    expect(validateMenu(menu).ok).toBe(true);
    expect(menu.sections.map((s) => s.id)).toEqual(['bar', 'bar-2', 'bar-2-2']);
    expect(menu.sections.flatMap((s) => s.items.map((i) => [i.id, i.photo]))).toEqual([
      ['cola', 'assets/items/a.webp'],
      ['cola-2', 'assets/items/b.webp'],
      ['cola-2-3', 'assets/items/c.webp'],
      ['cola-2-2', undefined],
      ['cola-2-4', undefined],
    ]);
  });

  it.each(EXAMPLES)('does not change the %s example, nor broken documents', (name) => {
    const { menu } = example(name);
    const before = JSON.stringify(menu);
    expect(JSON.stringify(repairIds(menu))).toBe(before);
    for (const bad of [null, 'x', 3, {}, { sections: 'x' }, { sections: [null, { items: [null, {}, {}] }] }]) {
      expect(repairIds(structuredClone(bad))).toEqual(bad);
    }
  });
});

describe('changing languages', () => {
  const menu = (): Menu => ({
    ...minimal(),
    settings: { currency: 'EUR', languages: ['en', 'hr', 'de'], defaultLanguage: 'en' },
    venue: { name: 'Harbour', tagline: { en: 'Fish', de: 'Fisch' } },
    footer: 'Thanks',
  });

  it('marks plain text with its language when the default changes', () => {
    const m = menu();
    setDefaultLanguage(m, 'hr');
    expect(m.settings.defaultLanguage).toBe('hr');
    expect(m.venue).toEqual({ name: { en: 'Harbour' }, tagline: { en: 'Fish', de: 'Fisch' } });
    expect(m.sections[0]!.items[0]!.name).toEqual({ en: 'Beer' });
    expect(countMissingDefault(m)).toBe(5);
    expect(writeLocal(m.footer, 'hr', 'Hvala', m.settings)).toEqual({ en: 'Thanks', hr: 'Hvala' });
  });

  it('never passes text off as another language when languages are removed', () => {
    const m = menu();
    setDefaultLanguage(m, 'hr');
    expect(countTexts(m, 'en')).toBe(5);
    removeLanguage(m, 'en');
    collapseToSingleLanguage(m);
    expect(m.venue).toEqual({ name: '', tagline: { de: 'Fisch' } });
    m.venue.tagline = { de: 'Fisch', hr: 'Riba' };
    removeLanguage(m, 'de');
    collapseToSingleLanguage(m);
    expect(m.settings.languages).toEqual(['hr']);
    expect(m.venue).toEqual({ name: '', tagline: 'Riba' });
  });

  it('keeps text in a language that is not on the list', () => {
    const m = menu();
    m.settings.languages = ['en', 'de'];
    m.footer = { fr: 'Merci' };
    removeLanguage(m, 'de');
    collapseToSingleLanguage(m);
    expect(m.footer).toEqual({ fr: 'Merci' });
  });
});
