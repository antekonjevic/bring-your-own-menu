// Addresses that used to end up in a printed QR code and lead nowhere.
import { domainToASCII } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SITE_URL } from '../../src/core/schema';
import { normalizeSiteAddress, readSiteAddress } from '../../src/editor/lib/site';

describe('the address in the QR code', () => {
  it.each([
    ['https://bar.hr/menu/index.html', 'https://bar.hr/menu/'],
    ['bar.hr/index.htm', 'https://bar.hr/'],
    ['https://bar.hr/menu/index.html/', 'https://bar.hr/menu/'],
    ['https://bar.hr//menu//', 'https://bar.hr/menu/'],
    ['bar.hr/menu-1.5', 'https://bar.hr/menu-1.5/'],
    ['bar.hr:8443/menu', 'https://bar.hr:8443/menu/'],
    ['kavana-šok.hr/piće', `https://${domainToASCII('kavana-šok.hr')}/pi%C4%87e/`],
  ])('%s becomes %s', (input, expected) => {
    expect(readSiteAddress(input)).toEqual({ url: expected, problem: '' });
    expect(expected).toMatch(SITE_URL);
    expect(normalizeSiteAddress(expected)).toBe(expected);
  });

  it.each([
    ['https://bar.hr/menu/menu.html', /“menu\.html”.*https:\/\/bar\.hr\/menu\/$/],
    ['bar.hr/menu.pdf', /“menu\.pdf”.*https:\/\/bar\.hr\/$/],
    ['bar.hr/start.php?x=1', /“start\.php”/],
    ['https://bar.hr/menu/?lang=hr', /“\?”.*https:\/\/bar\.hr\/menu\/$/],
    ['bar.hr?lang=hr', /“\?”.*https:\/\/bar\.hr\/$/],
    ['bar.hr/menu/index.html#s-wine', /“#”.*https:\/\/bar\.hr\/menu\/$/],
    ['ftp://bar.hr', /not a web address/],
    ['info@bar.hr', /not a web address/],
    ['12.5', /not a web address/],
  ])('%s is refused, with what to do', (input, problem) => {
    const result = readSiteAddress(input);
    expect(result.url).toBe('');
    expect(result.problem).toMatch(problem);
  });

  it('says nothing about an empty field', () => {
    expect(readSiteAddress('  ')).toEqual({ url: '', problem: '' });
  });
});
