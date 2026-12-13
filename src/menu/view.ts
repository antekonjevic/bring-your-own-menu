// A validated menu + a language → everything the components print, already
// localised and formatted. The components only turn this into markup.

import { icons, type Labels, layouts } from '../core/catalog';
import { formatPrice, labelsFor, languageName, localize } from '../core/format';
import type { Allergen, Menu, Tag } from '../core/schema';
import { type ResolvedTheme, resolveTheme } from '../core/theme';

export interface RenderOptions {
  lang: string;
  /** URL of an image in the bundle: a relative path when built, a blob: URL in the editor. */
  assetUrl: (path: string) => string;
  /** Link to this page in another language. */
  languageHref: (lang: string) => string;
}

export interface Mark {
  id: string;
  label: string;
}

export interface ItemView {
  id: string;
  name: string;
  description: string;
  photo: string | undefined;
  prices: { label: string; amount: string }[];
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
  description: string;
  layout: string;
  photos: boolean;
  items: ItemView[];
}

export interface MenuView {
  lang: string;
  dir: 'ltr' | 'rtl';
  labels: Labels;
  theme: ResolvedTheme;
  paused: boolean;
  venue: {
    name: string;
    tagline: string;
    logo: string | undefined;
    address: string;
    hours: string;
    wifi: { network: string; password: string } | undefined;
    phone: string;
    phoneHref: string;
  };
  languages: { code: string; name: string; href: string; current: boolean }[];
  sections: SectionView[];
  footer: string;
  legend: Mark[];
  /** Icon symbols the page uses, as SVG markup for the sprite. */
  sprite: string;
}

const RTL = new Set(['ar', 'he', 'fa', 'ur', 'yi', 'ps', 'sd', 'ckb', 'dv']);
const EAGER_PHOTOS = 2;

function toSymbol(name: string): string {
  const svg = icons[name] ?? '';
  const viewBox = /viewBox="([^"]+)"/.exec(svg)?.[1] ?? '0 0 24 24';
  const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  return `<symbol id="i-${name}" viewBox="${viewBox}">${inner}</symbol>`;
}

export function createView(menu: Menu, opts: RenderOptions): MenuView {
  const { lang } = opts;
  const fallback = menu.settings.defaultLanguage;
  const t = (text: Parameters<typeof localize>[0]) => localize(text, lang, fallback);
  const theme = resolveTheme(menu.theme);
  const labels = labelsFor(lang);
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
        return { id, label: labels.allergen[id] };
      });
      const tags = (item.tags ?? []).map((id: Tag) => {
        usedIcons.add(id);
        return { id, label: labels.tag[id] };
      });
      if (photos && !item.photo && theme.missingPhoto === 'placeholder') usedIcons.add('ui-placeholder');
      items.push({
        id: item.id,
        name: t(item.name),
        description: t(item.description),
        photo,
        prices: item.prices.map((p) => ({
          label: t(p.label),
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
      description: t(section.description),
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
    .map((id) => ({ id, label: labels.allergen[id] }));

  return {
    lang,
    dir: RTL.has(lang.split('-')[0]!) ? 'rtl' : 'ltr',
    labels,
    theme,
    paused: menu.settings.status === 'paused',
    venue: {
      name: t(menu.venue.name),
      tagline: t(menu.venue.tagline),
      logo: menu.venue.logo ? opts.assetUrl(menu.venue.logo) : undefined,
      address: t(info.address),
      hours: t(info.hours),
      wifi: info.wifi?.network ? { network: info.wifi.network, password: info.wifi.password ?? '' } : undefined,
      phone: info.phone ?? '',
      phoneHref: info.phone ? `tel:${info.phone.replace(/[^\d+]/g, '')}` : '',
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
    legend,
    sprite: [...usedIcons].sort().map(toSymbol).join(''),
  };
}
