// Every translatable text in a menu, for the translations table and for
// removing a language.

import { localize } from '../../core/format';
import type { LocalText, Menu } from '../../core/schema';

export interface TextSlot {
  /** Path key, matching validation problems, e.g. "sections.0.items.1.name". */
  key: string;
  group: string;
  label: string;
  multiline: boolean;
  get: () => LocalText | undefined;
  set: (value: LocalText | undefined) => void;
}

export function textSlots(doc: Menu): TextSlot[] {
  const def = doc.settings.defaultLanguage;
  const slots: TextSlot[] = [];
  const add = <T extends object, K extends keyof T>(
    key: string,
    group: string,
    label: string,
    obj: T,
    prop: K,
    multiline = false,
  ) =>
    slots.push({
      key,
      group,
      label,
      multiline,
      get: () => obj[prop] as LocalText | undefined,
      set: (v) => {
        if (v === undefined) delete obj[prop];
        else obj[prop] = v as T[K];
      },
    });

  add('venue.name', 'Venue', 'Name', doc.venue, 'name');
  add('venue.tagline', 'Venue', 'Tagline', doc.venue, 'tagline');
  if (doc.venue.info) {
    add('venue.info.address', 'Venue', 'Address', doc.venue.info, 'address');
    add('venue.info.hours', 'Venue', 'Opening hours', doc.venue.info, 'hours', true);
  }
  doc.sections.forEach((section, s) => {
    const group = `Section: ${localize(section.title, def, def) || `#${s + 1}`}`;
    add(`sections.${s}.title`, group, 'Section title', section, 'title');
    add(`sections.${s}.description`, group, 'Section description', section, 'description', true);
    section.items.forEach((item, i) => {
      const name = localize(item.name, def, def) || `Item ${i + 1}`;
      add(`sections.${s}.items.${i}.name`, group, 'Name', item, 'name');
      add(`sections.${s}.items.${i}.description`, group, `${name}: description`, item, 'description', true);
      item.prices.forEach((price, p) => {
        if (price.label !== undefined) add(`sections.${s}.items.${i}.prices.${p}.label`, group, `${name}: size ${p + 1}`, price, 'label');
      });
    });
  });
  add('footer', 'Footer', 'Footer', doc, 'footer', true);
  return slots;
}

/** Removes one language's text everywhere. */
export function removeLanguage(doc: Menu, lang: string): void {
  for (const slot of textSlots(doc)) {
    const value = slot.get();
    if (value && typeof value === 'object' && lang in value) {
      const next = { ...value };
      delete next[lang];
      const keys = Object.keys(next);
      slot.set(keys.length ? next : undefined);
    }
  }
  doc.settings.languages = doc.settings.languages.filter((l) => l !== lang);
}

/** When a menu goes from several languages to one, objects become plain strings again. */
export function collapseToSingleLanguage(doc: Menu): void {
  const [only] = doc.settings.languages;
  if (doc.settings.languages.length !== 1 || !only) return;
  for (const slot of textSlots(doc)) {
    const value = slot.get();
    if (value && typeof value === 'object') slot.set(value[only] ?? Object.values(value)[0]);
  }
}
