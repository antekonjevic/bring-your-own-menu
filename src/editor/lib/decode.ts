// The text of a spreadsheet file. CSV files do not say how their letters are
// stored: Excel's plain "CSV" uses the old code page of the computer, where one
// byte is "č" in Central Europe and "è" in Western Europe.

export interface Decoded {
  /** The text, when there is only one way to read it. */
  text?: string;
  /** Otherwise the ways to read it, the likeliest first. None means the file is not readable text. */
  readings: string[];
  /** For each reading, words that together show every special letter in the file. */
  samples: string[];
}

/** Languages written with the letters of Windows-1250. */
const CENTRAL_EUROPEAN = new Set(['hr', 'bs', 'sr', 'sl', 'cs', 'sk', 'pl', 'hu', 'ro', 'sq']);
/** Signs that no word has between two letters: the file was read the wrong way. */
const BROKEN_WORD = /\p{L}[‰†‡¤¦¬¶¸¯¨ˇ˘˛˝˙©®±÷‹›¿¡°∞≤≥∂∑∏∫Ω√≈∆◊]\p{L}/u;
// eslint-disable-next-line no-control-regex -- codes these alphabets leave empty
const EMPTY_CODE = /[\u0000\u0080-\u009F\uFFFD]/;

function strict(bytes: Uint8Array, encoding: string): string | undefined {
  try {
    return new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch {
    return undefined;
  }
}

/** `languages`: the ones the text may be in, to put the likeliest reading first. */
export function decodeText(bytes: Uint8Array, languages: readonly string[]): Decoded {
  const [a, b] = bytes;
  const encoding = a === 0xff && b === 0xfe ? 'utf-16le' : a === 0xfe && b === 0xff ? 'utf-16be' : 'utf-8';
  const text = strict(bytes, encoding);
  // Plain text has no zero codes: a workbook with the wrong name does, and so does UTF-16 without its mark.
  if (text !== undefined) return text.includes('\0') ? { readings: [], samples: [] } : { text, readings: [], samples: [] };
  if (encoding !== 'utf-8' || (a === 0xef && b === 0xbb && bytes[2] === 0xbf)) return { readings: [], samples: [] };

  const windows = ['windows-1252', 'windows-1250'];
  if (languages.some((l) => CENTRAL_EUROPEAN.has(l.toLowerCase().split('-')[0]!))) windows.reverse();
  const possible = [...windows, 'macintosh']
    .map((name) => new TextDecoder(name).decode(bytes))
    .filter((reading, i, all) => !EMPTY_CODE.test(reading) && all.indexOf(reading) === i);
  const whole = possible.filter((reading) => !BROKEN_WORD.test(reading));
  const readings = whole.length ? whole : possible;
  return { readings, samples: sampleWords(bytes, readings) };
}

/** The same words from every reading: in these alphabets, one byte is always one letter. */
function sampleWords(bytes: Uint8Array, readings: string[]): string[] {
  const seen = new Set<number>();
  const ranges: [number, number][] = [];
  const isBreak = (byte: number | undefined) => byte === undefined || byte <= 0x20 || byte === 0x22 || byte === 0x2c || byte === 0x3b;
  bytes.forEach((byte, i) => {
    if (byte < 0x80 || seen.has(byte)) return;
    let start = i;
    let end = i + 1;
    while (!isBreak(bytes[start - 1])) start--;
    while (!isBreak(bytes[end])) end++;
    for (const shown of bytes.subarray(start, end)) if (shown >= 0x80) seen.add(shown);
    ranges.push([start, end]);
  });
  return readings.map((reading) => ranges.map(([start, end]) => reading.slice(start, end)).join(' · '));
}
