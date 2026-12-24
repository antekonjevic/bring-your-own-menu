// Validation with messages written for venue owners, not developers.
// Used by the editor (next to each field and on import) and by `npm run render`.

import type { z } from 'zod';
import { languageName } from './format';
import { migrate } from './migrate';
import { type Menu, menuSchema, referencedAssets } from './schema';

export type PathSegment = string | number;

export interface Problem {
  /** Path inside menu.json, e.g. ["sections", 0, "items", 2, "name"]. */
  path: PathSegment[];
  /** The same path joined with dots, used by the editor to find the field. */
  key: string;
  /** Where the problem is, in words: Section 2 “Wine” › item 3 “Rosé” › price 1 › amount. */
  where: string;
  /** What is wrong: "should be a number, such as 6.5". */
  message: string;
}

export type ValidationResult = { ok: true; menu: Menu; problems: [] } | { ok: false; problems: Problem[] };

const TYPE_WORDS: Record<string, string> = {
  number: 'a number',
  string: 'text',
  array: 'a list',
  object: 'a group of fields',
  boolean: 'true or false',
  record: 'a group of fields',
};

const errorMap: z.core.$ZodErrorMap = (iss) => {
  switch (iss.code) {
    case 'invalid_type':
      if (iss.input === undefined) return 'is missing';
      return `should be ${TYPE_WORDS[iss.expected] ?? iss.expected}`;
    case 'unrecognized_keys':
      return iss.keys.length === 1
        ? `has a field this format does not know: "${iss.keys[0]}". Check its spelling`
        : `has fields this format does not know: ${iss.keys.map((k) => `"${k}"`).join(', ')}. Check their spelling`;
    case 'invalid_value':
      return `should be one of: ${iss.values.map((v) => String(v)).join(', ')}`;
    case 'too_small':
      return iss.origin === 'array' ? `needs at least ${String(iss.minimum)}` : `is too small`;
    case 'too_big':
      return iss.origin === 'string' ? `is too long (at most ${String(iss.maximum)} characters)` : 'is too large';
    default:
      return undefined;
  }
};

const FIELD_WORDS: Record<string, string> = {
  settings: 'Settings',
  theme: 'Style',
  venue: 'Venue',
  footer: 'Footer',
  schemaVersion: 'schemaVersion',
  defaultLanguage: 'default language',
  languages: 'languages',
  currency: 'currency',
  status: 'status',
  url: 'menu address',
  name: 'name',
  tagline: 'tagline',
  logo: 'logo',
  info: 'info',
  address: 'address',
  hours: 'opening hours',
  wifi: 'Wi-Fi',
  network: 'network name',
  password: 'password',
  phone: 'phone',
  title: 'title',
  description: 'description',
  photo: 'photo',
  prices: 'prices',
  amount: 'amount',
  label: 'size label',
  allergens: 'allergens',
  tags: 'tags',
  available: 'available',
  layout: 'layout',
  preset: 'preset',
  colors: 'colours',
  fonts: 'fonts',
  heading: 'heading font',
  body: 'body font',
  corners: 'corners',
  currencyDisplay: 'currency display',
  missingPhoto: 'missing photos',
  unavailable: 'unavailable items',
  id: 'id',
};

/** Fields that can hold a text per language. */
const LOCAL_TEXT = /^(name|title|tagline|description|footer|label|hours|address)$/;

function textOf(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') {
    const first = Object.values(value as Record<string, unknown>).find((v) => typeof v === 'string' && v);
    return first as string | undefined;
  }
  return undefined;
}

function quote(text: string | undefined): string {
  if (!text) return '';
  const short = text.length > 40 ? `${text.slice(0, 39)}…` : text;
  return ` “${short}”`;
}

/** Describes a path inside menu.json in words, using names from the document itself. */
export function describePath(path: PathSegment[], doc: unknown): string {
  const parts: string[] = [];
  let node: unknown = doc;
  let parentKey: PathSegment | undefined;
  for (const segment of path) {
    const child: unknown =
      node && typeof node === 'object' ? (node as Record<string | number, unknown>)[segment] : undefined;
    if (typeof segment === 'number') {
      const n = segment + 1;
      if (parentKey === 'sections') {
        parts.push(`Section ${n}${quote(textOf((child as { title?: unknown } | undefined)?.title))}`);
      } else if (parentKey === 'items') {
        parts.push(`item ${n}${quote(textOf((child as { name?: unknown } | undefined)?.name))}`);
      } else if (parentKey === 'prices') {
        parts.push(`price ${n}`);
      } else if (parentKey === 'allergens' || parentKey === 'tags' || parentKey === 'languages') {
        parts[parts.length - 1] += ` (number ${n})`;
      } else {
        parts.push(`number ${n}`);
      }
    } else if (segment !== 'sections' && segment !== 'items' && segment !== 'prices') {
      if (parentKey !== undefined && LOCAL_TEXT.test(String(parentKey)) && typeof node === 'object') {
        parts[parts.length - 1] += ` (${segment})`;
      } else {
        parts.push(FIELD_WORDS[segment] ?? `"${segment}"`);
      }
    }
    parentKey = segment;
    node = child;
  }
  if (parts.length === 0) return 'The menu';
  const [first, ...rest] = parts;
  return [first!.charAt(0).toUpperCase() + first!.slice(1), ...rest].join(' › ');
}

function problem(path: PathSegment[], message: string, doc: unknown): Problem {
  const key = path.join('.');
  const { languages, defaultLanguage } = (doc as Menu).settings ?? {};
  if (message.startsWith('is too long (') && Array.isArray(languages) && languages.length > 1) {
    // The language goes into the message, which is also shown next to the field.
    const last = String(path.at(-1));
    const translated = LOCAL_TEXT.test(String(path.at(-2)));
    if (translated || LOCAL_TEXT.test(last)) {
      const inLanguage = `is too long in ${languageName(translated ? last : defaultLanguage)} (`;
      return { path, key, where: describePath(translated ? path.slice(0, -1) : path, doc), message: message.replace('is too long (', inLanguage) };
    }
  }
  return { path, key, where: describePath(path, doc), message };
}

/**
 * Migrates and validates a menu.json document. When `files` is given, also
 * checks that every image the menu refers to is in the bundle.
 */
export function validateMenu(input: unknown, files?: ReadonlySet<string>): ValidationResult {
  const migrated = migrate(input);
  if (!migrated.ok) return { ok: false, problems: [{ path: [], key: '', where: 'The menu', message: migrated.message }] };

  const result = menuSchema.safeParse(migrated.doc, { error: errorMap });
  if (!result.success) {
    const seen = new Set<string>();
    const problems: Problem[] = [];
    for (const iss of result.error.issues) {
      const p = problem(iss.path as PathSegment[], iss.message, migrated.doc);
      const id = `${p.key}|${p.message}`;
      if (!seen.has(id)) {
        seen.add(id);
        problems.push(p);
      }
    }
    return { ok: false, problems };
  }

  if (files) {
    const missing: Problem[] = [];
    const menu = result.data;
    const check = (path: PathSegment[], asset: string | undefined) => {
      if (asset && !files.has(asset)) missing.push(problem(path, `refers to "${asset}", which is not in the bundle`, menu));
    };
    check(['venue', 'logo'], menu.venue.logo);
    menu.sections.forEach((section, s) =>
      section.items.forEach((item, i) => check(['sections', s, 'items', i, 'photo'], item.photo)),
    );
    if (missing.length) return { ok: false, problems: missing };
  }

  return { ok: true, menu: result.data, problems: [] };
}

/** One line per problem, for import errors and the command line. */
export function formatProblems(problems: Problem[]): string[] {
  return problems.map((p) => (p.path.length ? `${p.where}: ${p.message}.` : p.message));
}

export { referencedAssets };
