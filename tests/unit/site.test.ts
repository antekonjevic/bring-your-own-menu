// The menu's address as the owner types it in the export panel: what goes into
// the QR code and into the exported pages' share links.
import { describe, expect, it } from 'vitest';
import { SITE_URL } from '../../src/core/schema';
import { normalizeSiteAddress } from '../../src/editor/lib/site';

describe('normalizeSiteAddress', () => {
  const cases = [
    ['menu.your-venue.com', 'https://menu.your-venue.com/'],
    ['  https://menu.your-venue.com//  ', 'https://menu.your-venue.com/'],
    ['http://menu.your-venue.com', 'https://menu.your-venue.com/'],
    ['Your-Venue.com/menu', 'https://your-venue.com/menu/'],
    ['https://your-venue.com/Menu/Summer/', 'https://your-venue.com/Menu/Summer/'],
  ] as const;

  it.each(cases)('%s → %s', (input, expected) => {
    expect(normalizeSiteAddress(input)).toBe(expected);
  });

  it.each(cases)('%s gives an address the menu format accepts', (input) => {
    expect(normalizeSiteAddress(input)).toMatch(SITE_URL);
  });

  it.each(['', '   ', 'bar luna', 'localhost', 'not an address', 'https://'])('refuses %j', (input) => {
    expect(normalizeSiteAddress(input)).toBe('');
  });
});
