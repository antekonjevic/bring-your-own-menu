// The menu format, defined once.
// From this one definition come the TypeScript types, the validation used by
// the editor and the renderer, and the published JSON Schema.

import { z } from 'zod';
import { bodyFontIds, COLOR_ROLES, headingFontIds, layoutIds, presetIds } from './catalog';
import { languageName } from './format';

export const ALLERGENS = [
  'gluten',
  'crustaceans',
  'eggs',
  'fish',
  'peanuts',
  'soy',
  'milk',
  'nuts',
  'celery',
  'mustard',
  'sesame',
  'sulphites',
  'lupin',
  'molluscs',
] as const;
export type Allergen = (typeof ALLERGENS)[number];

export const TAGS = ['vegan', 'vegetarian', 'gluten-free', 'spicy', 'new', 'signature'] as const;
export type Tag = (typeof TAGS)[number];

export const LIMITS = {
  shortText: 120,
  longText: 1000,
  sections: 60,
  itemsPerSection: 300,
  pricesPerItem: 6,
  languages: 12,
} as const;

const tuple = (ids: string[]) => ids as [string, ...string[]];
const list = (values: readonly string[]) => values.join(', ');

export const LANGUAGE_CODE = /^[a-z]{2,3}(-[a-z0-9]{2,8})?$/;
export const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SITE_URL = /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?\/(?:[^\s/]+\/)*$/;
export const ASSET_PATH = /^assets\/(?:[a-z0-9_-]+\/)*[a-z0-9][a-z0-9._-]*\.(?:webp|jpe?g|png|avif|svg)$/i;

const languageCode = z
  .string()
  .regex(LANGUAGE_CODE, 'should be a lower-case language code such as "en", "hr" or "pt-br"');

function localText(max: number) {
  const text = z.string().max(max, `is too long (at most ${max} characters)`);
  return z.union([text, z.record(languageCode, text)], {
    error: 'should be text, or a set of translations such as { "en": "…", "hr": "…" }',
  });
}

const shortText = localText(LIMITS.shortText);
const longText = localText(LIMITS.longText);

const id = z
  .string()
  .max(64, 'is too long (at most 64 characters)')
  .regex(ID_PATTERN, 'should use only lower-case letters, digits and single dashes, such as "house-red"');

const assetPath = z
  .string()
  .regex(ASSET_PATH, 'should be a path to an image inside the bundle, such as "assets/items/house-red.webp"')
  .refine((p) => !p.split('/').includes('..'), 'must not point outside the bundle');

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'should be a colour such as "#C8A15A"');

export const priceSchema = z.strictObject({
  label: shortText.optional(),
  amount: z
    .number({ error: 'should be a number, such as 6.5' })
    .min(0, 'cannot be negative')
    .max(1_000_000, 'is too large'),
});

export const itemSchema = z.strictObject({
  id,
  name: shortText,
  description: longText.optional(),
  photo: assetPath.optional(),
  prices: z.array(priceSchema).max(LIMITS.pricesPerItem, `can have at most ${LIMITS.pricesPerItem} prices`),
  allergens: z
    .array(z.enum(ALLERGENS, { error: `should be one of: ${list(ALLERGENS)}` }))
    .optional(),
  tags: z.array(z.enum(TAGS, { error: `should be one of: ${list(TAGS)}` })).optional(),
  available: z.boolean({ error: 'should be true or false' }).optional(),
});

const layoutId = z.enum(tuple(layoutIds), { error: `should be one of: ${list(layoutIds)}` });

export const sectionSchema = z.strictObject({
  id,
  title: shortText,
  description: longText.optional(),
  layout: layoutId.optional(),
  items: z.array(itemSchema).max(LIMITS.itemsPerSection, `can have at most ${LIMITS.itemsPerSection} items`),
});

export const themeSchema = z.strictObject({
  preset: z.enum(tuple(presetIds), { error: `should be one of: ${list(presetIds)}` }).optional(),
  layout: layoutId.optional(),
  colors: z.partialRecord(z.enum(COLOR_ROLES, { error: `should be one of: ${list(COLOR_ROLES)}` }), hexColor).optional(),
  fonts: z
    .strictObject({
      heading: z.enum(tuple(headingFontIds), { error: `should be one of: ${list(headingFontIds)}` }).optional(),
      body: z.enum(tuple(bodyFontIds), { error: `should be one of: ${list(bodyFontIds)}` }).optional(),
    })
    .optional(),
  corners: z.enum(['sharp', 'soft', 'round'], { error: 'should be one of: sharp, soft, round' }).optional(),
  currencyDisplay: z.enum(['symbol', 'code', 'none'], { error: 'should be one of: symbol, code, none' }).optional(),
  missingPhoto: z.enum(['placeholder', 'none'], { error: 'should be one of: placeholder, none' }).optional(),
  unavailable: z.enum(['hide', 'sold-out'], { error: 'should be one of: hide, sold-out' }).optional(),
});

export const settingsSchema = z.strictObject({
  status: z.enum(['live', 'paused'], { error: 'should be "live" or "paused"' }).optional(),
  currency: z.string().regex(/^[A-Z]{3}$/, 'should be a three-letter currency code such as "EUR"'),
  languages: z
    .array(languageCode)
    .min(1, 'needs at least one language')
    .max(LIMITS.languages, `can have at most ${LIMITS.languages} languages`),
  defaultLanguage: languageCode,
  /** Where the menu is published, when the owner has typed it: used for the QR code and for share links. */
  url: z
    .string()
    .max(200, 'is too long (at most 200 characters)')
    .regex(SITE_URL, 'should be a web address ending in a slash, such as "https://menu.your-venue.com/"')
    .optional(),
});

export const venueSchema = z.strictObject({
  name: shortText,
  tagline: shortText.optional(),
  logo: assetPath.optional(),
  info: z
    .strictObject({
      address: shortText.optional(),
      hours: longText.optional(),
      wifi: z
        .strictObject({
          network: z.string().max(LIMITS.shortText),
          password: z.string().max(LIMITS.shortText).optional(),
        })
        .optional(),
      phone: z.string().max(40, 'is too long').optional(),
    })
    .optional(),
});

const menuShape = z.strictObject({
  $schema: z.string().optional(),
  schemaVersion: z.literal(1, { error: 'should be 1' }),
  exportedAt: z.iso.datetime({ error: 'should be a date and time such as "2026-12-12T10:00:00Z"' }).optional(),
  settings: settingsSchema,
  theme: themeSchema.optional(),
  venue: venueSchema,
  sections: z.array(sectionSchema).max(LIMITS.sections, `can have at most ${LIMITS.sections} sections`),
  footer: longText.optional(),
});

export type LocalText = string | Record<string, string>;
export type Price = z.infer<typeof priceSchema>;
export type Item = z.infer<typeof itemSchema>;
export type Section = z.infer<typeof sectionSchema>;
export type Theme = z.infer<typeof themeSchema>;
export type Settings = z.infer<typeof settingsSchema>;
export type Venue = z.infer<typeof venueSchema>;
export type Menu = z.infer<typeof menuShape>;

function hasDefaultText(text: LocalText | undefined, lang: string): boolean {
  if (text === undefined) return false;
  if (typeof text === 'string') return text.trim() !== '';
  return (text[lang] ?? '').trim() !== '';
}

/** Rules that span several fields. */
export const menuSchema = menuShape.superRefine((menu, ctx) => {
  const { languages, defaultLanguage } = menu.settings;
  const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message });
  // Only the default language is ever required.
  const missing = languages.length > 1 ? `is missing in ${languageName(defaultLanguage)}` : 'is missing';

  if (!languages.includes(defaultLanguage)) {
    issue(['settings', 'defaultLanguage'], `should be one of the menu's languages (${list(languages)})`);
  }
  if (new Set(languages).size !== languages.length) {
    issue(['settings', 'languages'], 'lists the same language twice');
  }
  if (!hasDefaultText(menu.venue.name, defaultLanguage)) {
    issue(['venue', 'name'], missing);
  }

  const sectionIds = new Set<string>();
  const itemIds = new Set<string>();
  menu.sections.forEach((section, s) => {
    if (sectionIds.has(section.id)) issue(['sections', s, 'id'], `"${section.id}" is used by another section`);
    sectionIds.add(section.id);
    if (!hasDefaultText(section.title, defaultLanguage)) issue(['sections', s, 'title'], missing);

    section.items.forEach((item, i) => {
      if (itemIds.has(item.id)) issue(['sections', s, 'items', i, 'id'], `"${item.id}" is used by another item`);
      itemIds.add(item.id);
      if (!hasDefaultText(item.name, defaultLanguage)) issue(['sections', s, 'items', i, 'name'], missing);
      if (item.allergens && new Set(item.allergens).size !== item.allergens.length) {
        issue(['sections', s, 'items', i, 'allergens'], 'lists the same allergen twice');
      }
      if (item.tags && new Set(item.tags).size !== item.tags.length) {
        issue(['sections', s, 'items', i, 'tags'], 'lists the same tag twice');
      }
    });
  });
});

/** All image paths a menu refers to. */
export function referencedAssets(menu: Menu): string[] {
  const paths: string[] = [];
  if (menu.venue.logo) paths.push(menu.venue.logo);
  for (const section of menu.sections) {
    for (const item of section.items) if (item.photo) paths.push(item.photo);
  }
  return paths;
}

/** The published JSON Schema (schema/menu.schema.json). */
export function menuJsonSchema(): object {
  return {
    ...z.toJSONSchema(menuShape, { target: 'draft-2020-12', unrepresentable: 'any' }),
    title: 'Bring Your Own Menu — menu.json',
  };
}
