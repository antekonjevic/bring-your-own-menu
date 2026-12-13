// The owner's site address in the editor's export panel: what goes into the QR
// code, and the links to the owner's fork that follow an export.
import { describe, expect, it } from 'vitest';
import { normalizeSiteAddress, publishLinks, repositoryOfSite, siteOfEditor } from '../../src/editor/lib/site';

describe('normalizeSiteAddress', () => {
  it.each([
    ['menu.your-venue.com', 'https://menu.your-venue.com/'],
    ['  https://menu.your-venue.com//  ', 'https://menu.your-venue.com/'],
    ['http://menu.your-venue.com', 'https://menu.your-venue.com/'],
    ['Bar-Luna-Owner.github.io/bar-luna', 'https://bar-luna-owner.github.io/bar-luna/'],
    ['https://owner.github.io/Bar-Luna/', 'https://owner.github.io/Bar-Luna/'],
  ])('%s → %s', (input, expected) => {
    expect(normalizeSiteAddress(input)).toBe(expected);
  });

  it.each(['', '   ', 'bar luna', 'localhost', 'not an address', 'https://'])('refuses %j', (input) => {
    expect(normalizeSiteAddress(input)).toBe('');
  });
});

describe('siteOfEditor', () => {
  it('finds the site above /edit/, at the root and under a project path', () => {
    expect(siteOfEditor('https://owner.github.io/bar-luna/edit/')).toBe('https://owner.github.io/bar-luna/');
    expect(siteOfEditor('https://owner.github.io/bar-luna/edit/index.html')).toBe('https://owner.github.io/bar-luna/');
    expect(siteOfEditor('https://menu.your-venue.com/edit/')).toBe('https://menu.your-venue.com/');
    expect(siteOfEditor('http://localhost:4310/edit/?x=1#y')).toBe('http://localhost:4310/');
  });

  it('is null outside the editor folder', () => {
    expect(siteOfEditor('https://owner.github.io/bar-luna/')).toBeNull();
  });
});

describe('repositoryOfSite', () => {
  it('reads the fork from a project site address', () => {
    expect(repositoryOfSite('https://Bar-Luna-Owner.github.io/bar-luna/')).toEqual({ owner: 'bar-luna-owner', name: 'bar-luna' });
  });

  it('reads a user site as the <user>.github.io repository', () => {
    expect(repositoryOfSite('https://owner.github.io/')).toEqual({ owner: 'owner', name: 'owner.github.io' });
  });

  it('knows nothing about custom domains or other hosts', () => {
    expect(repositoryOfSite('https://menu.your-venue.com/')).toBeNull();
    expect(repositoryOfSite('https://github.io.example.com/x/')).toBeNull();
    expect(repositoryOfSite('')).toBeNull();
  });
});

describe('publishLinks', () => {
  it("links to the fork's menu upload page and to the deploy workflow", () => {
    expect(publishLinks({ owner: 'owner', name: 'bar-luna' })).toEqual({
      upload: 'https://github.com/owner/bar-luna/upload/main/menu',
      workflow: 'https://github.com/owner/bar-luna/actions/workflows/deploy.yml',
    });
  });
});
