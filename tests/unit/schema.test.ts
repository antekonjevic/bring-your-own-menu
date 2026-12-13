import { describe, expect, it } from 'vitest';
import { menuJsonSchema } from '../../src/core/schema';
import { formatProblems, validateMenu } from '../../src/core/validate';
import { EXAMPLES, example, minimal } from './helpers';

describe('menu validation', () => {
  it.each(EXAMPLES)('accepts the %s example, including its images', (name) => {
    const { menu, files } = example(name);
    const result = validateMenu(menu, new Set(files.keys()));
    expect(result.ok ? [] : formatProblems(result.problems)).toEqual([]);
  });

  it('accepts the smallest possible menu', () => {
    expect(validateMenu(minimal()).ok).toBe(true);
  });

  function problems(mutate: (m: ReturnType<typeof minimal>) => void, files?: Set<string>): string[] {
    const m = minimal();
    mutate(m);
    const result = validateMenu(m, files);
    return result.ok ? [] : formatProblems(result.problems);
  }

  it('explains a price that is not a number, naming the section and item', () => {
    expect(problems((m) => ((m.sections[0]!.items[0]!.prices[0] as { amount: unknown }).amount = 'six'))).toEqual([
      'Section 1 “Drinks” › item 1 “Beer” › price 1 › amount: should be a number, such as 6.5.',
    ]);
  });

  it('explains a missing name', () => {
    expect(problems((m) => (m.sections[0]!.items[0]!.name = ''))).toEqual(['Section 1 “Drinks” › item 1 › name: is missing.']);
  });

  it('explains an unknown allergen and lists the valid ones', () => {
    const [line] = problems((m) => ((m.sections[0]!.items[0] as { allergens: string[] }).allergens = ['egg']));
    expect(line).toContain('allergens (number 1): should be one of: gluten, crustaceans, eggs');
  });

  it('points out a misspelt field', () => {
    expect(problems((m) => ((m.sections[0]!.items[0] as Record<string, unknown>).pirce = 4))).toEqual([
      'Section 1 “Drinks” › item 1 “Beer”: has a field this format does not know: "pirce". Check its spelling.',
    ]);
  });

  it('requires the default language to be one of the languages', () => {
    expect(problems((m) => (m.settings.defaultLanguage = 'de'))).toEqual([
      "Settings › default language: should be one of the menu's languages (en).",
    ]);
  });

  it('rejects duplicate ids', () => {
    expect(problems((m) => m.sections.push({ id: 'drinks', title: 'More', items: [] }))[0]).toContain('is used by another section');
  });

  it('rejects images that point outside the bundle or are not in it', () => {
    expect(problems((m) => (m.venue.logo = 'assets/../../etc/passwd.png'))[0]).toContain('should be a path to an image inside the bundle');
    expect(problems((m) => (m.venue.logo = 'assets/logo.png'), new Set())).toEqual([
      'Venue › logo: refers to "assets/logo.png", which is not in the bundle.',
    ]);
  });

  it('tells the owner to sync the fork for a menu from a newer version', () => {
    const [line] = problems((m) => ((m as { schemaVersion: number }).schemaVersion = 99));
    expect(line).toContain('Sync fork');
  });

  it('describes translation problems with the language', () => {
    expect(problems((m) => (m.venue.tagline = { en: 'x'.repeat(200) }))).toEqual([
      'Venue › tagline (en): is too long (at most 120 characters).',
    ]);
  });
});

describe('JSON Schema', () => {
  it('is generated from the same definition and lists the discovered presets and layouts', () => {
    const schema = JSON.stringify(menuJsonSchema());
    for (const word of ['paper', 'bistro', 'fresh', 'midnight', 'list', 'rows', 'cards', 'sulphites']) {
      expect(schema).toContain(`"${word}"`);
    }
  });
});
