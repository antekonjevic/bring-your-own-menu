// The phone field is free text, and guests tap it to call. A wrong number is
// worse than no link: a number is linked only when it can be read one way.

export interface PhonePart {
  text: string;
  /** tel: address; without one the part is shown as plain text. */
  href?: string;
}

const digits = (text: string) => text.replace(/\D/g, '');

/** Countries whose numbers keep their first 0 from abroad: Italy, San Marino, the Vatican, Ivory Coast, Gabon and Congo. */
const KEEP_ZERO = new Set(['39', '378', '379', '225', '241', '242']);

const HOURS_AFTER = /(?<![^\s(,;])(\d{1,2})(?:[.:]\d\d)?\s*[-–]\s*(\d{1,2})(?:[.:]\d\d)?(?!\d|[-–.\s/]*\d)/g;
const HOURS_BEFORE = /^\s*\(?(\d{1,2})(?:[.:]\d\d)?\s*[-–]\s*(\d{1,2})(?:[.:]\d\d)?\)?\s/g;
/** Digits that are not part of the number: opening hours ("0-24"), further lines ("123 4567-8"), letters to dial ("0800 100 TAXI"). */
function hasMoreThanNumbers(field: string): boolean {
  for (const hours of [HOURS_AFTER, HOURS_BEFORE]) {
    for (const [, from, to] of field.matchAll(hours)) if (Number(from) <= 24 && Number(to) <= 24) return true;
  }
  for (const [, before, line] of field.matchAll(/(\d+)\s*[-–]\s*(\d{1,2})(?!\d|[-–.\s/]*\d)/g)) {
    const more = Number(line) - Number(before!.slice(-line!.length));
    if (more > 0 && more < 10 && (line!.length === 1 || before!.length > 4)) return true;
  }
  return /\d[-–]\p{Lu}{3}|^[^\d]*(?:\d[\s-]*){1,7}\p{Lu}{3}/u.test(field);
}

/** What to dial for one written number, or '' when it is not clearly one number. */
function dial(text: string, minDigits: number): string {
  let number = text.trim();
  // "+385 (0)91…" and "+385 091…": that 0 is only for calls inside the country.
  const abroad = /^((?:\+|00)\s*(\d{1,3}))(?:[\s.\-/]*\(0(\d*)\)|[\s.\-/]+0(?=[\s.\-/]*\d))/.exec(number);
  if (abroad && !KEEP_ZERO.has(abroad[2]!)) number = `${abroad[1]}${abroad[3] ?? ''}${number.slice(abroad[0].length)}`;
  if (!/^\+?[\d\s.\-–/()\u00a0]+$/.test(number) || /\([^)]*$|\([^\d)]*\)|^[^(]*\)/.test(number)) return '';
  const all = digits(number);
  if (all.length < minDigits || all.length > (all.startsWith('00') ? 17 : 15)) return '';
  return `tel:${number.startsWith('+') ? '+' : ''}${all}`;
}

/**
 * Joins "091/123-4567", where the slash follows an area code, and splits
 * "01 234 567 / 091 234 5678". Undefined when it could be either, as in
 * "01 234 567 / 568".
 */
function splitAtSlashes(text: string): string[] | undefined {
  const [first = '', ...rest] = text.split('/');
  const numbers = [first];
  for (const next of rest) {
    const current = numbers[numbers.length - 1]!;
    const abroad = /^\s*(\+|00)/.test(current);
    const length = digits(current).replace(/^00/, '').length;
    if (/^\s*[+0(]/.test(next) && length >= 6) numbers.push(next);
    else if (length <= (abroad ? 8 : /^\s*\(?0/.test(current) ? 6 : 4)) numbers[numbers.length - 1] = `${current}/${next}`;
    else return undefined;
  }
  return numbers;
}

/** The phone field as printed, with each number in it as a link, or none when any of them is unclear. */
export function phoneParts(field: string): PhonePart[] {
  const plain = [{ text: field }];
  if (hasMoreThanNumbers(field)) return plain;
  // Words and most punctuation separate numbers, and so does the + of a second number.
  const pieces = field
    .split(/[^\d\s+().\-–/\u00a0]+|(?=\+)/)
    .flatMap((piece) => splitAtSlashes(piece) ?? [undefined])
    .filter((piece) => piece === undefined || digits(piece));
  if (!pieces.length || pieces.includes(undefined)) return plain;

  // A short number such as 112 or 1414 counts when it stands alone.
  const alone = pieces.length === 1 && digits(field) === field.replace(/\s/g, '');
  const numbers = (pieces as string[]).map((piece) => {
    const text = piece.replace(/^[^\d+(]+|[^\d)]+$/g, '').replace(/^\((?=[^)]*$)/, '');
    return { text, href: dial(text, alone ? 3 : 6) };
  });
  if (numbers.some((n) => !n.href)) return plain;
  if (numbers.length === 1) return [{ text: field, href: numbers[0]!.href }];

  const parts: PhonePart[] = [];
  let at = 0;
  for (const n of numbers) {
    const start = field.indexOf(n.text, at);
    if (start > at) parts.push({ text: field.slice(at, start) });
    parts.push(n);
    at = start + n.text.length;
  }
  if (at < field.length) parts.push({ text: field.slice(at) });
  return parts;
}
