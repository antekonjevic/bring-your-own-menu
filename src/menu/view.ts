// A validated menu + a language → everything the components print, already
// localised and formatted. The components only turn this into markup.

import { FALLBACK_LABEL_LANGUAGE, icons, type Labels, layouts } from '../core/catalog';
import { englishLabels, formatPrice, labelsFor, languageName, localize, textLanguage } from '../core/format';
import { type PhonePart, phoneParts } from '../core/phone';
import type { Allergen, LocalText, Menu, Tag } from '../core/schema';
import { type ResolvedTheme, resolveTheme } from '../core/theme';

export interface RenderOptions {
  lang: string;
  /** URL of an image in the bundle: a relative path when built, a blob: URL in the editor. */
  assetUrl: (path: string) => string;
  /** Link to this page in another language. */
  languageHref: (lang: string) => string;
}

/**
 * lang and dir attributes for text that is not in the page's language, such as
 * a missing translation, so screen readers pronounce it right. Empty otherwise.
 */
export interface TextAttrs {
  lang?: string;
  dir?: 'ltr' | 'rtl';
}

export interface Mark {
  id: string;
  label: string;
  attrs: TextAttrs;
}

export interface ItemView {
  id: string;
  name: string;
  nameAttrs: TextAttrs;
  description: string;
  descriptionAttrs: TextAttrs;
  photo: string | undefined;
  prices: { label: string; labelAttrs: TextAttrs; amount: string }[];
  allergens: Mark[];
  tags: Mark[];
  soldOut: boolean;
  /** The first photos on the page load at once; the rest are lazy. */
  eager: boolean;
}

export interface SectionView {
  id: string;
  anchor: string;
  title: string;
  titleAttrs: TextAttrs;
  description: string;
  descriptionAttrs: TextAttrs;
  layout: string;
  photos: boolean;
  items: ItemView[];
}

export interface MenuView {
  lang: string;
  dir: 'ltr' | 'rtl';
  labels: Labels;
  /** For the app's own labels, when they are in English on this page. */
  labelAttrs: TextAttrs;
  /** For numbers, network names and passwords, which read left to right in every language. */
  ltr: TextAttrs;
  theme: ResolvedTheme;
  paused: boolean;
  venue: {
    name: string;
    nameAttrs: TextAttrs;
    tagline: string;
    taglineAttrs: TextAttrs;
    logo: string | undefined;
    address: string;
    addressAttrs: TextAttrs;
    hours: string;
    hoursAttrs: TextAttrs;
    wifi: { network: string; password: string } | undefined;
    /** The phone field, in pieces: each number that is clear is a link. */
    phone: PhonePart[];
  };
  languages: { code: string; name: string; href: string; current: boolean }[];
  sections: SectionView[];
  footer: string;
  footerAttrs: TextAttrs;
  legend: Mark[];
  /** Icon symbols the page uses, as SVG markup for the sprite. */
  sprite: string;
}

const RTL = new Set(['ar', 'he', 'fa', 'ur', 'yi', 'ps', 'sd', 'ckb', 'dv']);
const EAGER_PHOTOS = 2;

const direction = (lang: string) => (RTL.has(lang.split('-')[0]!) ? 'rtl' : 'ltr');

function toSymbol(name: string): string {
  const svg = icons[name] ?? '';
  const viewBox = /viewBox="([^"]+)"/.exec(svg)?.[1] ?? '0 0 24 24';
  const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  return `<symbol id="i-${name}" viewBox="${viewBox}">${inner}</symbol>`;
}

export function createView(menu: Menu, opts: RenderOptions): MenuView {
  const { lang } = opts;
  const fallback = menu.settings.defaultLanguage;
  const t = (text: LocalText | undefined) => localize(text, lang, fallback);
  const dir = direction(lang);
  const attrsFor = (language: string | undefined): TextAttrs => {
    if (!language || language === lang) return {};
    return direction(language) === dir ? { lang: language } : { lang: language, dir: direction(language) };
  };
  const attrs = (text: LocalText | undefined) => attrsFor(textLanguage(text, lang, fallback));
  const theme = resolveTheme(menu.theme);
  const labels = labelsFor(lang);
  const inEnglish = englishLabels(lang);
  const labelAttrs = attrsFor(inEnglish === 'all' ? FALLBACK_LABEL_LANGUAGE : undefined);
  const allergenMark = (id: Allergen): Mark => ({
    id,
    label: labels.allergen[id],
    attrs: attrsFor(inEnglish === 'all' || inEnglish.includes(id) ? FALLBACK_LABEL_LANGUAGE : undefined),
  });
  const usedIcons = new Set<string>();
  const usedAllergens = new Set<Allergen>();
  let photosLeft = EAGER_PHOTOS;

  const sections: SectionView[] = [];
  for (const section of menu.sections) {
    const layout = section.layout && layouts[section.layout] ? section.layout : theme.layout;
    const photos = layouts[layout]?.photos ?? false;
    const items: ItemView[] = [];
    for (const item of section.items) {
      const soldOut = item.available === false;
      if (soldOut && theme.unavailable === 'hide') continue;
      const photo = photos && item.photo ? opts.assetUrl(item.photo) : undefined;
      const eager = Boolean(photo) && photosLeft > 0;
      if (eager) photosLeft--;
      const allergens = (item.allergens ?? []).map((id: Allergen) => {
        usedAllergens.add(id);
        usedIcons.add(id);
        return allergenMark(id);
      });
      const tags = (item.tags ?? []).map((id: Tag) => {
        usedIcons.add(id);
        return { id, label: labels.tag[id], attrs: labelAttrs };
      });
      if (photos && !item.photo && theme.missingPhoto === 'placeholder') usedIcons.add('ui-placeholder');
      items.push({
        id: item.id,
        name: t(item.name),
        nameAttrs: attrs(item.name),
        description: t(item.description),
        descriptionAttrs: attrs(item.description),
        photo,
        prices: item.prices.map((p) => ({
          label: t(p.label),
          labelAttrs: attrs(p.label),
          amount: formatPrice(p.amount, menu.settings.currency, lang, theme.currencyDisplay),
        })),
        allergens,
        tags,
        soldOut,
        eager,
      });
    }
    if (items.length === 0) continue;
    sections.push({
      id: section.id,
      anchor: `s-${section.id}`,
      title: t(section.title),
      titleAttrs: attrs(section.title),
      description: t(section.description),
      descriptionAttrs: attrs(section.description),
      layout,
      photos,
      items,
    });
  }

  const info = menu.venue.info ?? {};
  if (info.address) usedIcons.add('ui-address');
  if (info.hours) usedIcons.add('ui-hours');
  if (info.wifi?.network) usedIcons.add('ui-wifi');
  if (info.phone) usedIcons.add('ui-phone');

  const legend = [...usedAllergens]
    .sort((a, b) => labels.allergen[a].localeCompare(labels.allergen[b], lang))
    .map(allergenMark);

  return {
    lang,
    dir,
    labels,
    labelAttrs,
    ltr: dir === 'rtl' ? { dir: 'ltr' } : {},
    theme,
    paused: menu.settings.status === 'paused',
    venue: {
      name: t(menu.venue.name),
      nameAttrs: attrs(menu.venue.name),
      tagline: t(menu.venue.tagline),
      taglineAttrs: attrs(menu.venue.tagline),
      logo: menu.venue.logo ? opts.assetUrl(menu.venue.logo) : undefined,
      address: t(info.address),
      addressAttrs: attrs(info.address),
      hours: t(info.hours),
      hoursAttrs: attrs(info.hours),
      wifi: info.wifi?.network ? { network: info.wifi.network, password: info.wifi.password ?? '' } : undefined,
      phone: info.phone ? phoneParts(info.phone) : [],
    },
    languages:
      menu.settings.languages.length > 1
        ? menu.settings.languages.map((code) => ({
            code,
            name: languageName(code),
            href: opts.languageHref(code),
            current: code === lang,
          }))
        : [],
    sections,
    footer: t(menu.footer),
    footerAttrs: attrs(menu.footer),
    legend,
    sprite: [...usedIcons].sort().map(toSymbol).join(''),
  };
}
