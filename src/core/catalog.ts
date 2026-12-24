// Everything that can be added by dropping a file into a folder (docs/extending.md).
// Nothing here is a hand-maintained list: presets, layouts, fonts, label
// languages and icons are discovered at build time with import.meta.glob.

import fontManifest from '../fonts/manifest.json';
import type en from '../i18n/en.json';

export type Corners = 'sharp' | 'soft' | 'round';
export const COLOR_ROLES = ['accent', 'background', 'surface', 'text', 'muted'] as const;
export type ColorRole = (typeof COLOR_ROLES)[number];

export interface PresetDef {
  label: string;
  description: string;
  order: number;
  scheme: 'light' | 'dark';
  colors: Record<ColorRole, string>;
  fonts: { heading: string; body: string };
  corners: Corners;
}

export interface LayoutDef {
  label: string;
  description: string;
  order: number;
  /** Whether the layout shows item photos at all. */
  photos: boolean;
}

export interface FontDef {
  label: string;
  character: string;
  family: string;
  roles: ('heading' | 'body')[];
  weight: string;
  fallback: string;
  files: { latin: string; 'latin-ext': string };
}

export type Labels = typeof en;
/** A label file. It may lack labels that could not be checked: those stay in English. */
export type LabelFile = Partial<Omit<Labels, 'allergen' | 'tag'>> & {
  allergen?: Partial<Labels['allergen']>;
  tag?: Partial<Labels['tag']>;
};

function byFileName<T>(modules: Record<string, T>, pattern: RegExp): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [path, value] of Object.entries(modules)) {
    const name = pattern.exec(path)?.[1];
    if (name) out[name] = value;
  }
  return out;
}

function sortByOrder<T extends { order: number }>(record: Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.entries(record).sort(([, a], [, b]) => a.order - b.order));
}

export const presets: Record<string, PresetDef> = sortByOrder(
  byFileName(
    import.meta.glob<PresetDef>('../presets/*.json', { eager: true, import: 'default' }),
    /\/([^/]+)\.json$/,
  ),
);

export const layouts: Record<string, LayoutDef> = sortByOrder(
  byFileName(
    import.meta.glob<LayoutDef>('../layouts/*/meta.json', { eager: true, import: 'default' }),
    /\/layouts\/([^/]+)\/meta\.json$/,
  ),
);

export const fonts: Record<string, FontDef> = fontManifest as Record<string, FontDef>;

export const FALLBACK_LABEL_LANGUAGE = 'en';

export const labelFiles: Record<string, LabelFile> = byFileName(
  import.meta.glob<LabelFile>('../i18n/*.json', { eager: true, import: 'default' }),
  /\/([^/]+)\.json$/,
);
const english = labelFiles[FALLBACK_LABEL_LANGUAGE] as Labels;

export const labels: Record<string, Labels> = Object.fromEntries(
  Object.entries(labelFiles).map(([lang, file]) => [
    lang,
    { ...english, ...file, allergen: { ...english.allergen, ...file.allergen }, tag: { ...english.tag, ...file.tag } },
  ]),
);

export const icons: Record<string, string> = byFileName(
  import.meta.glob<string>('../icons/*.svg', { eager: true, query: '?raw', import: 'default' }),
  /\/([^/]+)\.svg$/,
);

export const presetIds = Object.keys(presets);
export const layoutIds = Object.keys(layouts);
export const fontIds = Object.keys(fonts);
export const headingFontIds = fontIds.filter((id) => fonts[id]!.roles.includes('heading'));
export const bodyFontIds = fontIds.filter((id) => fonts[id]!.roles.includes('body'));
export const labelLanguages = Object.keys(labels);

export const DEFAULT_PRESET = 'paper';
export const DEFAULT_LAYOUT = 'list';

/** Unicode ranges of the two subsets every font ships in. */
export const UNICODE_RANGES = {
  latin:
    'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  'latin-ext':
    'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
} as const;
