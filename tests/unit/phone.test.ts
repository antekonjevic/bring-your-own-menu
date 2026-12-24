// The phone field: what a guest's phone dials (src/core/phone.ts).
import { describe, expect, it } from 'vitest';
import { phoneParts } from '../../src/core/phone';
import { renderMenuSite } from '../../src/site/render';
import { loadFont, minimal } from './helpers';

const links = (field: string) => phoneParts(field).flatMap((p) => (p.href ? [p.href] : []));

describe('phoneParts', () => {
  it.each([
    ['+385 (0)91 123 4567', 'tel:+385911234567'],
    ['+385(0)91/123-4567', 'tel:+385911234567'],
    ['00385 (0) 91 123 4567', 'tel:00385911234567'],
    ['+44 (020) 7946 0958', 'tel:+442079460958'],
    ['+39 (0)6 1234 5678', 'tel:+390612345678'],
    ['+385 21 000 000', 'tel:+38521000000'],
    ['091 123 4567', 'tel:0911234567'],
    ['(01) 234-567', 'tel:01234567'],
    ['091/123-4567', 'tel:0911234567'],
    ['+49 8362/930830', 'tel:+498362930830'],
    ['Tel: 01 2345 678 (WhatsApp)', 'tel:012345678'],
    ['1414', 'tel:1414'],
    ['+385 021 123 456', 'tel:+38521123456'],
    ['+385 0 21 123 456', 'tel:+38521123456'],
    ['+39 06 1234 5678', 'tel:+390612345678'],
    ['089 12345-0', 'tel:089123450'],
    ['01/2345-650', 'tel:012345650'],
    ['01 234 5678 BAR', 'tel:012345678'],
  ])('%s dials %s, with the text as typed', (field, href) => {
    expect(phoneParts(field)).toEqual([{ text: field, href }]);
  });

  it.each([
    ['01 234 5678 / 091 234 5678', ['tel:012345678', 'tel:0912345678']],
    ['01 234 5678, 091 234 5678', ['tel:012345678', 'tel:0912345678']],
    ['+385 1 234 5678 +385 (0)91 234 5678', ['tel:+38512345678', 'tel:+385912345678']],
    ['Bar 01 234 5678 or (091) 234 5678.', ['tel:012345678', 'tel:0912345678']],
  ])('links each number in %s', (field, expected) => {
    expect(links(field)).toEqual(expected);
    expect(phoneParts(field).map((p) => p.text).join('')).toBe(field);
  });

  it.each(['+385 1 234 567 / 568', '01 234 5678 091 234 5678', '01 234 5678 ext. 12', '091 123 4567 (0-24h)', '0800 PIZZA', 'ask inside', '01 234 5678, 99',
    '021 123 456 (0-24)', '021 123 456 0-24', '021 123 456 0–24h', '021/123-456 (8-16)', '091 123 4567 08-22', '123 456 8.00-16.00', '(0-24) 021 123 456', '0-24 021 123 456', '01 234 5678 (0-24), 091 234 5678',
    '210 1234567-8', '210 1234567-68', '224 123 456-7', '0800 100 TAXI', '1-800-555-FOOD'])(
    'links nothing in %s, which could be read in more than one way',
    (field) => {
      expect(phoneParts(field)).toEqual([{ text: field }]);
    },
  );
});

it('the page links each number and prints the field as typed', async () => {
  const menu = minimal();
  menu.venue.info = { phone: '01 234 5678 / 091 234 5678' };
  const site = await renderMenuSite(menu, new Map(), { loadFont });
  const html = new TextDecoder().decode(site.files.get('index.html')).replace(/<!--[^]*?-->/g, '');
  expect(html).toContain('<a href="tel:012345678">01 234 5678</a><span> / </span><a href="tel:0912345678">091 234 5678</a>');
});
