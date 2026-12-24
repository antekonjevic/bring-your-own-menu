// The app's own words on a guest page, in every language the editor offers.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { labelFiles, type Labels } from '../../src/core/catalog';
import { englishLabels, labelsFor, textLanguage } from '../../src/core/format';
import { ALLERGENS, type Menu, TAGS } from '../../src/core/schema';
import { renderMenuSite } from '../../src/site/render';
import { loadFont, minimal, ROOT } from './helpers';

const OFFERED = [...readFileSync(join(ROOT, 'src/editor/components/VenuePanel.vue'), 'utf8').match(/const COMMON = \[([^\]]+)\]/)![1]!.matchAll(/'([^']+)'/g)].map(
  (m) => m[1]!,
);
const english = labelFiles.en as Labels;
const PLAIN = (Object.keys(english) as (keyof Labels)[]).filter((k) => k !== 'allergen' && k !== 'tag');

describe('labels', () => {
  it('has the list of offered languages', () => {
    expect(OFFERED.length).toBeGreaterThanOrEqual(23);
  });

  it.each(OFFERED)('%s has a complete label file, or the editor warns about it', (lang) => {
    const file = labelFiles[lang];
    if (!file) return expect(englishLabels(lang)).toBe('all');
    for (const key of PLAIN) expect(file[key], key).toMatch(/\S/);
    for (const tag of TAGS) expect(file.tag?.[tag], tag).toMatch(/\S/);
    const missing = ALLERGENS.filter((id) => !file.allergen?.[id]);
    expect(englishLabels(lang)).toEqual(missing);
    for (const id of missing) expect(labelsFor(lang).allergen[id]).toBe(english.allergen[id]);
  });

  it.each(Object.keys(labelFiles))('%s has no unknown or repeated labels', (lang) => {
    const file = labelFiles[lang]!;
    expect(Object.keys(english)).toEqual(expect.arrayContaining(Object.keys(file)));
    expect(ALLERGENS).toEqual(expect.arrayContaining(Object.keys(file.allergen!)));
    expect(TAGS).toEqual(expect.arrayContaining(Object.keys(file.tag!)));
    const names = Object.values(labelsFor(lang).allergen);
    expect(new Set(names).size).toBe(names.length);
  });

  it('warns only where a label is in English', () => {
    expect(OFFERED.filter((lang) => englishLabels(lang).length)).toEqual(['bs']);
    expect(englishLabels('bs')).toEqual(['molluscs']);
    expect(englishLabels('ja')).toBe('all');
    expect(englishLabels('pt-br')).toEqual([]);
  });

  // The names in Annex II of Regulation (EU) No 1169/2011, spot-checked where languages are easy to mix up.
  it('uses the official allergen names', () => {
    expect(labelsFor('fr').allergen).toMatchObject({ nuts: 'Fruits à coque', peanuts: 'Arachides' });
    expect(labelsFor('es').allergen).toMatchObject({ nuts: 'Frutos de cáscara', lupin: 'Altramuces' });
    expect(labelsFor('pt').allergen).toMatchObject({ nuts: 'Frutos de casca rija', lupin: 'Tremoço' });
    expect(labelsFor('cs').allergen).toMatchObject({ gluten: 'Lepek', nuts: 'Skořápkové plody', peanuts: 'Arašídy' });
    expect(labelsFor('sk').allergen).toMatchObject({ nuts: 'Orechy', peanuts: 'Arašidy', molluscs: 'Mäkkýše' });
    expect(labelsFor('sl').allergen).toMatchObject({ celery: 'Listna zelena', molluscs: 'Mehkužci' });
    expect(labelsFor('hu').allergen).toMatchObject({ nuts: 'Diófélék', lupin: 'Csillagfürt' });
    expect(labelsFor('hr').allergen).toMatchObject({ nuts: 'Orašasto voće', crustaceans: 'Rakovi' });
    expect(labelsFor('nb').allergen).toMatchObject({ crustaceans: 'Skalldyr', molluscs: 'Bløtdyr' });
    expect(labelsFor('fi').allergen).toMatchObject({ crustaceans: 'Äyriäiset', molluscs: 'Nilviäiset' });
  });
});

describe('text in another language than the page', () => {
  it('knows which language a text is really in', () => {
    expect(textLanguage({ en: 'Wine', de: 'Wein' }, 'de', 'en')).toBeUndefined();
    expect(textLanguage({ en: 'Wine' }, 'de', 'en')).toBe('en');
    expect(textLanguage({ it: 'Vino' }, 'de', 'en')).toBe('it');
    expect(textLanguage('Wine', 'de', 'en')).toBe('en');
    expect(textLanguage('Wine', 'en', 'en')).toBeUndefined();
    expect(textLanguage(undefined, 'de', 'en')).toBeUndefined();
    expect(textLanguage('', 'de', 'en')).toBeUndefined();
  });

  async function pages(change: (menu: Menu) => void) {
    const menu = minimal();
    change(menu);
    const site = await renderMenuSite(menu, new Map(), { loadFont });
    return (path: string) => new TextDecoder().decode(site.files.get(path)).replace(/<!--[^]*?-->/g, '');
  }

  it('is marked with its language, so a screen reader pronounces it right', async () => {
    const page = await pages((m) => {
      m.settings.languages = ['en', 'de'];
      m.sections[0]!.title = { en: 'Drinks', de: 'Getränke' };
      m.sections[0]!.items[0]!.description = { en: 'Cold and fresh' };
    });
    expect(page('de/index.html')).toContain('<p class="item__desc" lang="en">Cold and fresh</p>');
    expect(page('de/index.html')).toContain('class="section__title">Getränke</h2>');
    expect(page('index.html')).toContain('<p class="item__desc">Cold and fresh</p>');
  });

  it('keeps its direction on a right-to-left page, with numbers and passwords left to right', async () => {
    const page = await pages((m) => {
      m.settings.languages = ['en', 'ar'];
      m.settings.defaultLanguage = 'en';
      m.venue.info = { phone: '+385 1 234 5678', wifi: { network: 'Bar!', password: 'abc!' } };
      m.sections[0]!.items[0]!.allergens = ['milk'];
    });
    const ar = page('ar/index.html');
    expect(ar).toMatch(/<html lang="ar" dir="rtl"/);
    expect(ar).toContain('<h3 class="item__name" lang="en" dir="ltr">Beer</h3>');
    expect(ar).toContain('<a href="tel:+38512345678" dir="ltr">+385 1 234 5678</a>');
    expect(ar).toContain('<span class="info__secret" dir="ltr">abc!</span>');
    expect(ar).toContain('<span lang="en" dir="ltr">Milk</span>');
    expect(page('index.html')).not.toMatch(/dir="(?!ltr" data-langs)/);
  });

  it('language links are named by what they show, and send their page to the next one', async () => {
    const page = await pages((m) => (m.settings.languages = ['en', 'hu']));
    expect(page('index.html')).toMatch(/<a href="hu\/" referrerpolicy="same-origin" hreflang="hu" lang="hu"><span>HU<\/span><span class="vh"> Magyar<\/span><\/a>/);
  });
});
