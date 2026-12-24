// How letters are read from spreadsheet files, with the files built byte by byte.
import { describe, expect, it } from 'vitest';
import { csvToSections } from '../../src/editor/lib/csv';
import { decodeText } from '../../src/editor/lib/decode';

/** ASCII as it is, and the given code for every other letter. */
function encode(text: string, codes: Record<string, number>): Uint8Array {
  return Uint8Array.from(text, (c) => {
    const code = c.charCodeAt(0) < 0x80 ? c.charCodeAt(0) : codes[c];
    if (code === undefined) throw new Error(`no code for ${c}`);
    return code;
  });
}
const WINDOWS_1250 = { Č: 0xc8, č: 0xe8, Ć: 0xc6, ć: 0xe6, Đ: 0xd0, đ: 0xf0, Š: 0x8a, š: 0x9a, Ž: 0x8e, ž: 0x9e, ř: 0xf8, '€': 0x80, ü: 0xfc, ä: 0xe4 };
const WINDOWS_1252 = { è: 0xe8, æ: 0xe6, é: 0xe9, ü: 0xfc, ä: 0xe4, ß: 0xdf, '€': 0x80 };
const MAC_ROMAN = { è: 0x8f, é: 0x8e, ü: 0x9f, ä: 0x8a, ö: 0x9a };
const MAC_CENTRAL_EUROPE = { č: 0x8b, š: 0xe4, ž: 0xec };
const MAC_CROATIAN = { č: 0xe8, ć: 0xe6, š: 0xb9, ž: 0xbe };

const CROATIAN = 'section;name;price\r\nJela;Ćevapčići;6,50 €\r\nJela;Šopska;5\r\nPića;Đumbir žuti;4\r\n';
const utf16 = (text: string, little: boolean) =>
  Uint8Array.from([0xfeff, ...Array.from(text, (c) => c.charCodeAt(0))].flatMap((u) => (little ? [u & 255, u >> 8] : [u >> 8, u & 255])));

describe('files that say how they are stored', () => {
  const utf8 = new TextEncoder().encode(CROATIAN);
  it.each([
    ['UTF-8', utf8],
    ['UTF-8 with its mark', Uint8Array.from([0xef, 0xbb, 0xbf, ...utf8])],
    ['UTF-16, little end first (Excel "Unicode Text")', utf16(CROATIAN, true)],
    ['UTF-16, big end first', utf16(CROATIAN, false)],
  ])('%s', (_, bytes) => expect(decodeText(bytes, ['en']).text).toBe(CROATIAN));

  it('reads an Excel "Unicode Text" file to the end', () => {
    const { text } = decodeText(utf16('section\tname\tprice\r\nPiće\tŽuja\t1.200,00\r\n', true), []);
    expect(csvToSections(text!, (v) => v).sections[0]!.items[0]).toMatchObject({ name: 'Žuja', prices: [{ amount: 1200 }] });
  });

  it.each([
    ['a workbook renamed to .csv', Uint8Array.from([0x50, 0x4b, 3, 4, 0, 0, 0xff])],
    ['UTF-16 without its mark', utf16('section', true).slice(2)],
    ['a mark that is not true', Uint8Array.from([0xef, 0xbb, 0xbf, 0x41, 0xe8, 0x2c])],
    ['UTF-16 cut in the middle', Uint8Array.from([0xff, 0xfe, 0x41])],
  ])('refuses %s', (_, bytes) => expect(decodeText(bytes, ['hr'])).toEqual({ readings: [], samples: [] }));
});

describe('files that do not say it', () => {
  it('never settles on one reading alone', () => {
    for (const bytes of [encode(CROATIAN, WINDOWS_1250), encode('Käse', WINDOWS_1252), encode('Käse', MAC_ROMAN), encode('juneća šnita', MAC_CROATIAN)]) {
      expect(decodeText(bytes, ['hr']).text).toBeUndefined();
    }
  });

  it('puts Windows-1250 first for Central European languages, and Windows-1252 for others', () => {
    const bytes = encode(CROATIAN, WINDOWS_1250);
    expect(decodeText(bytes, ['en', 'hr-HR']).readings[0]).toBe(CROATIAN);
    expect(decodeText(bytes, ['en']).readings).toContain(CROATIAN);
    const french = 'Crème brûlée'.replace('û', 'u');
    expect(decodeText(encode(french, WINDOWS_1252), ['fr']).readings[0]).toBe(french);
    expect(decodeText(encode(french, WINDOWS_1252), ['hr']).readings).toContain(french);
  });

  it('shows words with every special letter, the same words for each reading', () => {
    const { samples } = decodeText(encode(CROATIAN, WINDOWS_1250), ['hr']);
    expect(samples[0]).toBe('Ćevapčići · € · Šopska · Đumbir · žuti');
    expect(samples[1]).toContain('Æevapèiæi');
  });

  it('offers one reading when Windows-1250 and 1252 agree and a Mac makes no sense', () => {
    expect(decodeText(encode('Käse', WINDOWS_1252), ['de'])).toEqual({ readings: ['Käse'], samples: ['Käse'] });
  });

  it('offers the right reading of a Western European Mac file', () => {
    expect(decodeText(encode('Entrée, Müsli', MAC_ROMAN), ['en']).readings).toContain('Entrée, Müsli');
  });

  it('shows the wrong letters of a Croatian Mac file, so the owner can refuse it', () => {
    for (const [text, codes] of [['čašica žuta', MAC_CENTRAL_EUROPE], ['čaša žuta', MAC_CROATIAN]] as const) {
      const { readings, samples } = decodeText(encode(text, codes), ['hr']);
      expect(readings).not.toContain(text);
      for (const sample of samples) expect(sample).not.toMatch(/ž/);
    }
  });
});
