/**
 * Reads a price as an owner writes it: 6.50, 6,50, 1.200,00, 1,200.00, 1 200 or 1200.
 * Returns undefined when the text is not a price or could mean two amounts, so nothing is ever guessed silently.
 *
 * With one separator, one or two digits after it are decimals (6,5 is 6.5) and exactly three are thousands
 * (1.200 is 1200). With both separators, the last one is the decimal point.
 *
 * `decimals` is the currency's. With three (KWD, BHD, TND…), 1.250 is a normal price and 1,250 could mean two amounts.
 */
export function parsePrice(raw: string, decimals = 2): number | undefined {
  let text = raw.trim();
  // A space or an apostrophe separates thousands and nothing else: "6 50" is not 650.
  const spaced = /^[1-9]\d{0,2}([ \u00a0\u2009\u202f'’])\d{3}(?:\1\d{3})*(?:[.,]\d*)?$/.exec(text);
  if (spaced) text = text.replaceAll(spaced[1]!, '');
  if (decimals === 3 && /^\d+[.,]\d{3}$/.test(text)) return text.includes('.') ? Number(text) : undefined;
  if (/^\d+[.,]?$/.test(text)) return Number.parseInt(text, 10);
  if (/^\d*[.,]\d{1,2}$/.test(text)) return Number(text.replace(',', '.'));
  if (/^[1-9]\d{0,2}(?:(?:\.\d{3})+|(?:,\d{3})+)$/.test(text)) return Number(text.replace(/[.,]/g, ''));
  if (/^[1-9]\d{0,2}(?:\.\d{3})+,\d{1,2}$/.test(text)) return Number(text.replace(/\./g, '').replace(',', '.'));
  if (/^[1-9]\d{0,2}(?:,\d{3})+\.\d{1,2}$/.test(text)) return Number(text.replace(/,/g, ''));
  return undefined;
}
