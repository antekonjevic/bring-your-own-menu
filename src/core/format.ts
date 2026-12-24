// Text in the right language, prices, currency, language names.

import { FALLBACK_LABEL_LANGUAGE, labelFiles, type Labels, labels } from './catalog';
import type { Allergen, LocalText } from './schema';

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

/**
 * The language `text` is really in on a page in `lang`: undefined when that is
 * `lang` itself. A plain string was typed in the default language.
 */
export function textLanguage(text: LocalText | undefined, lang: string, fallback: string): string | undefined {
  const own = typeof text === 'object' ? [lang, fallback, ...Object.keys(text)].find((l) => text[l]) : text && fallback;
  return own && own !== lang ? own : undefined;
}

/** The label file used for `lang`: its own, or that of the language without its region (pt for pt-br). */
function labelLanguage(lang: string): string | undefined {
  return [lang, lang.split('-')[0]!].find((l) => labelFiles[l]);
}

/** App labels (nav, legend, paused screen) in `lang`; English where we do not ship them. */
export function labelsFor(lang: string): Labels {
  return labels[labelLanguage(lang) ?? FALLBACK_LABEL_LANGUAGE]!;
}

/** Which labels guests see in English on a page in `lang`: all of them, or the names of a few allergens. */
export function englishLabels(lang: string): 'all' | Allergen[] {
  const file = labelLanguage(lang);
  if (!file) return 'all';
  return (Object.keys(labels[FALLBACK_LABEL_LANGUAGE]!.allergen) as Allergen[]).filter((id) => !labelFiles[file]!.allergen?.[id]);
}

/** The locale used for number formatting. */
function locale(lang: string): string {
  try {
    return Intl.getCanonicalLocales(lang)[0] ?? 'en';
  } catch {
    return 'en';
  }
}

/** How many decimals prices in this currency have: 2 for EUR, 0 for JPY, 3 for KWD. */
export function currencyDecimals(currency: string): number {
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().minimumFractionDigits ?? 2;
  } catch {
    return 2; // the currency code is half-typed
  }
}

/**
 * How many decimals this amount is shown with: the currency's, and more when it needs them.
 * Browsers disagree on some currencies (RSD and HUF have none in Chrome), and guests must see the price as it was typed.
 * After four decimals there is only calculation noise, such as 6.500000000001.
 */
export function priceDecimals(amount: number, currency: string): number {
  const usual = currencyDecimals(currency);
  const own = /\.(\d+)$/.exec(String(Number(amount.toFixed(4))))?.[1]!.length ?? 0;
  return own > usual ? Math.max(own, 2) : usual;
}

export type CurrencyDisplay = 'symbol' | 'code' | 'none';

export function formatPrice(amount: number, currency: string, lang: string, display: CurrencyDisplay): string {
  const loc = locale(lang);
  const digits = priceDecimals(amount, currency);
  const decimals = { minimumFractionDigits: digits, maximumFractionDigits: digits };
  try {
    if (display === 'none') return new Intl.NumberFormat(loc, decimals).format(amount);
    return new Intl.NumberFormat(loc, {
      ...decimals,
      style: 'currency',
      currency,
      currencyDisplay: display === 'code' ? 'code' : 'narrowSymbol',
    }).format(amount);
  } catch {
    return `${amount.toFixed(digits)} ${currency}`;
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
