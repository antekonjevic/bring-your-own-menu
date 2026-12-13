// Text in the right language, prices, currency, language names.

import { FALLBACK_LABEL_LANGUAGE, type Labels, labels } from './catalog';
import type { LocalText } from './schema';

/** Text in `lang`, falling back to the default language, then to any language. */
export function localize(text: LocalText | undefined, lang: string, fallback: string): string {
  if (text === undefined) return '';
  if (typeof text === 'string') return text;
  return text[lang] || text[fallback] || Object.values(text).find(Boolean) || '';
}

/** Whether `text` has its own value in `lang` (not a fallback). */
export function hasTranslation(text: LocalText | undefined, lang: string): boolean {
  if (text === undefined) return true;
  if (typeof text === 'string') return true;
  return Boolean(text[lang]?.trim());
}

/** App labels (nav, legend, paused screen) in `lang`; English when we do not ship that language. */
export function labelsFor(lang: string): Labels {
  return labels[lang] ?? labels[lang.split('-')[0]!] ?? labels[FALLBACK_LABEL_LANGUAGE]!;
}

/** The locale used for number formatting. */
function locale(lang: string): string {
  try {
    return Intl.getCanonicalLocales(lang)[0] ?? 'en';
  } catch {
    return 'en';
  }
}

export type CurrencyDisplay = 'symbol' | 'code' | 'none';

export function formatPrice(amount: number, currency: string, lang: string, display: CurrencyDisplay): string {
  const loc = locale(lang);
  try {
    if (display === 'none') {
      const digits = new Intl.NumberFormat(loc, { style: 'currency', currency }).resolvedOptions()
        .minimumFractionDigits;
      return new Intl.NumberFormat(loc, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(amount);
    }
    return new Intl.NumberFormat(loc, {
      style: 'currency',
      currency,
      currencyDisplay: display === 'code' ? 'code' : 'narrowSymbol',
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

/** A language's name in that language, e.g. "Deutsch" for "de". */
export function languageName(code: string): string {
  const shipped = labels[code]?.name;
  if (shipped) return shipped;
  try {
    const name = new Intl.DisplayNames([code], { type: 'language' }).of(code);
    if (name && name !== code) return name.charAt(0).toLocaleUpperCase(code) + name.slice(1);
  } catch {
    // fall through
  }
  return code.toUpperCase();
}

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
