import { describe, expect, it } from 'vitest';
import { formatProblems, validateMenu } from '../../src/core/validate';
import { minimal } from './helpers';

const LONG = 'x'.repeat(121);

function problems(languages: string[], mutate: (m: ReturnType<typeof minimal>) => void) {
  const m = minimal();
  m.settings.languages = languages;
  m.settings.defaultLanguage = languages[0]!;
  mutate(m);
  const result = validateMenu(m);
  return result.ok ? [] : result.problems;
}
const lines = (...args: Parameters<typeof problems>) => formatProblems(problems(...args));

describe('problems in a menu with more than one language', () => {
  it('name the language of a missing text', () => {
    expect(lines(['hr', 'en'], (m) => (m.sections[0]!.items[0]!.name = { en: 'Beer' }))).toEqual([
      'Section 1 “Drinks” › item 1 “Beer” › name: is missing in Hrvatski.',
    ]);
    expect(lines(['hr', 'en'], (m) => (m.sections[0]!.title = ''))).toEqual(['Section 1 › title: is missing in Hrvatski.']);
    expect(lines(['hr', 'en'], (m) => (m.venue.name = { en: 'Bar' }))).toEqual(['Venue › name: is missing in Hrvatski.']);
  });

  it('name the language of a text that is too long, once, also in the message shown next to the field', () => {
    const found = problems(['hr', 'en'], (m) => (m.sections[0]!.items[0]!.name = { hr: 'Pivo', en: LONG }));
    expect(found.map((p) => p.message)).toEqual(['is too long in English (at most 120 characters)']);
    expect(found[0]!.where).toMatch(/› name$/);
    expect(found[0]!.key).toBe('sections.0.items.0.name.en');
  });

  it('name the default language for a text shared by all, because that is where it is edited', () => {
    expect(lines(['hr', 'en'], (m) => (m.venue.tagline = LONG))).toEqual([
      'Venue › tagline: is too long in Hrvatski (at most 120 characters).',
    ]);
  });

  it('name no language for fields that have none', () => {
    expect(lines(['hr', 'en'], (m) => (m.venue.info = { wifi: { network: LONG } }))[0]).toBe(
      'Venue › info › Wi-Fi › network name: is too long (at most 120 characters).',
    );
  });

  it('stay short when there is one language', () => {
    expect(lines(['en'], (m) => (m.venue.name = ''))).toEqual(['Venue › name: is missing.']);
    expect(lines(['en'], (m) => (m.venue.tagline = LONG))).toEqual(['Venue › tagline: is too long (at most 120 characters).']);
  });
});
