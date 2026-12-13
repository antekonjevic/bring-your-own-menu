import { describe, expect, it } from 'vitest';
import { layouts, presets } from '../../src/core/catalog';
import { checkContrast, contrast, onColor, resolveTheme, themeCss } from '../../src/core/theme';

describe('presets', () => {
  it.each(Object.keys(presets))('%s passes WCAG AA for every pair the menu paints', (id) => {
    const failures = checkContrast(presets[id]!.colors).filter((c) => !c.ok);
    expect(failures).toEqual([]);
  });

  it('ship at least the four v1 presets and three layouts', () => {
    expect(Object.keys(presets)).toEqual(['paper', 'bistro', 'fresh', 'midnight']);
    expect(Object.keys(layouts)).toEqual(['list', 'rows', 'cards']);
  });

  it('text on the accent colour is always readable', () => {
    for (const p of Object.values(presets)) expect(contrast(p.colors.accent, onColor(p.colors.accent))).toBeGreaterThanOrEqual(4.5);
  });
});

describe('resolveTheme', () => {
  it('fills every default when there is no theme', () => {
    expect(resolveTheme(undefined)).toMatchObject({
      preset: 'paper',
      layout: 'list',
      currencyDisplay: 'symbol',
      missingPhoto: 'placeholder',
      unavailable: 'sold-out',
      corners: 'soft',
    });
  });

  it('puts owner overrides on top of the preset', () => {
    const t = resolveTheme({ preset: 'midnight', colors: { accent: '#c8a15a' }, fonts: { heading: 'oswald' } });
    expect(t.colors.accent).toBe('#C8A15A');
    expect(t.colors.background).toBe(presets.midnight!.colors.background);
    expect(t.fonts).toEqual({ heading: 'oswald', body: 'inter' });
    expect(themeCss(t)).toContain('--c-accent:#C8A15A');
  });

  it('flags custom colours that are hard to read', () => {
    const t = resolveTheme({ colors: { muted: '#CCCCCC' } });
    expect(checkContrast(t.colors).filter((c) => !c.ok).map((c) => c.foreground)).toContain('muted');
  });
});
