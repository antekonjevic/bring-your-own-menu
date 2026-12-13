// theme block → CSS variables + root attributes.
// The CSS does everything else. Variables go into a generated stylesheet,
// never inline styles, so the page's CSP can forbid inline styles.

import {
  type ColorRole,
  COLOR_ROLES,
  type Corners,
  DEFAULT_LAYOUT,
  DEFAULT_PRESET,
  fonts,
  layouts,
  presets,
  UNICODE_RANGES,
} from './catalog';
import type { Menu, Theme } from './schema';

export interface ResolvedTheme {
  preset: string;
  scheme: 'light' | 'dark';
  layout: string;
  colors: Record<ColorRole, string>;
  fonts: { heading: string; body: string };
  corners: Corners;
  currencyDisplay: 'symbol' | 'code' | 'none';
  missingPhoto: 'placeholder' | 'none';
  unavailable: 'hide' | 'sold-out';
}

/** Fills in every default: the preset's values with the owner's overrides on top. */
export function resolveTheme(theme: Theme | undefined): ResolvedTheme {
  const t = theme ?? {};
  const presetId = t.preset && presets[t.preset] ? t.preset : DEFAULT_PRESET;
  const preset = presets[presetId]!;
  const colors = { ...preset.colors };
  for (const role of COLOR_ROLES) {
    const value = t.colors?.[role];
    if (value) colors[role] = value.toUpperCase();
  }
  return {
    preset: presetId,
    scheme: preset.scheme,
    layout: t.layout && layouts[t.layout] ? t.layout : DEFAULT_LAYOUT,
    colors,
    fonts: {
      heading: t.fonts?.heading ?? preset.fonts.heading,
      body: t.fonts?.body ?? preset.fonts.body,
    },
    corners: t.corners ?? preset.corners,
    currencyDisplay: t.currencyDisplay ?? 'symbol',
    missingPhoto: t.missingPhoto ?? 'placeholder',
    unavailable: t.unavailable ?? 'sold-out',
  };
}

/** The layouts a menu actually uses: the menu's own plus any section override. */
export function usedLayouts(menu: Menu): string[] {
  const resolved = resolveTheme(menu.theme);
  const used = new Set([resolved.layout]);
  for (const section of menu.sections) if (section.layout && layouts[section.layout]) used.add(section.layout);
  return [...used].sort((a, b) => layouts[a]!.order - layouts[b]!.order);
}

// ── Colour maths (WCAG 2.2) ──────────────────────────────────────────────

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Black or white, whichever reads better on the given colour. */
export function onColor(hex: string): string {
  return contrast(hex, '#000000') >= contrast(hex, '#FFFFFF') ? '#000000' : '#FFFFFF';
}

export interface ContrastCheck {
  foreground: ColorRole;
  background: ColorRole;
  ratio: number;
  required: number;
  ok: boolean;
}

/**
 * The colour pairs the menu actually paints. Body text needs 4.5:1 (WCAG AA);
 * the accent is used for headings, icons and borders, which need 3:1.
 */
const PAIRS: [ColorRole, ColorRole, number][] = [
  ['text', 'background', 4.5],
  ['muted', 'background', 4.5],
  ['text', 'surface', 4.5],
  ['muted', 'surface', 4.5],
  ['accent', 'background', 3],
  ['accent', 'surface', 3],
];

export function checkContrast(colors: Record<ColorRole, string>): ContrastCheck[] {
  return PAIRS.map(([foreground, background, required]) => {
    const ratio = contrast(colors[foreground], colors[background]);
    return { foreground, background, ratio, required, ok: ratio >= required };
  });
}

// ── Output ───────────────────────────────────────────────────────────────

const RADII: Record<Corners, { radius: string; small: string; pill: string }> = {
  sharp: { radius: '0', small: '0', pill: '0' },
  soft: { radius: '10px', small: '6px', pill: '8px' },
  round: { radius: '20px', small: '12px', pill: '999px' },
};

function fontStack(id: string): string {
  const font = fonts[id] ?? fonts.inter!;
  return `'${font.family}', ${font.fallback}`;
}

export function themeVariables(t: ResolvedTheme): Record<string, string> {
  const r = RADII[t.corners];
  return {
    '--c-accent': t.colors.accent,
    '--c-on-accent': onColor(t.colors.accent),
    '--c-bg': t.colors.background,
    '--c-surface': t.colors.surface,
    '--c-text': t.colors.text,
    '--c-muted': t.colors.muted,
    '--font-heading': fontStack(t.fonts.heading),
    '--font-body': fontStack(t.fonts.body),
    '--radius': r.radius,
    '--radius-sm': r.small,
    '--radius-pill': r.pill,
  };
}

/** The generated stylesheet that carries the theme. */
export function themeCss(t: ResolvedTheme): string {
  const vars = Object.entries(themeVariables(t))
    .map(([k, v]) => `${k}:${v}`)
    .join(';');
  return `:root{${vars};color-scheme:${t.scheme}}`;
}

/** Attributes on the menu root; the CSS keys off them. */
export function rootAttributes(t: ResolvedTheme): Record<string, string> {
  return {
    'data-preset': t.preset,
    'data-scheme': t.scheme,
    'data-corners': t.corners,
    'data-missing-photo': t.missingPhoto,
    'data-heading-font': t.fonts.heading,
  };
}

/** The font files a theme needs (one or two families). */
export function usedFonts(t: ResolvedTheme): string[] {
  return [...new Set([t.fonts.heading, t.fonts.body])].filter((id) => fonts[id]);
}

/** @font-face rules for the given fonts. `url` maps a file name to the URL it is served at. */
export function fontFaceCss(ids: string[], url: (file: string) => string): string {
  return ids
    .flatMap((id) => {
      const font = fonts[id]!;
      return (['latin-ext', 'latin'] as const).map(
        (subset) =>
          `@font-face{font-family:'${font.family}';font-style:normal;font-display:swap;font-weight:${font.weight};` +
          `src:url(${url(font.files[subset])}) format('woff2');unicode-range:${UNICODE_RANGES[subset]}}`,
      );
    })
    .join('\n');
}
