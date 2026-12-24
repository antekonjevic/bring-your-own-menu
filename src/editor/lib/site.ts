// The address the owner's menu is published at, as typed in the export panel.
// It goes into the QR code and into the exported pages' share links. A printed
// code cannot be changed, so an address that may not work is refused, with the
// reason, instead of being turned into something else.

export type SiteAddress = { url: string; problem: '' } | { url: ''; problem: string };

const refuse = (problem: string): SiteAddress => ({ url: '', problem });
const NOT_AN_ADDRESS = refuse('This is not a web address. Type it like menu.your-venue.com.');

/** The page the website itself puts in its folder, so the folder's address opens it too. */
const INDEX_PAGE = /\/index\.html?$/i;
const FILE_NAME = /\/([^/]+\.(?:x?html?|shtml|php\d?|aspx?|jsp|cgi|pdf|zip|json|txt|xml|css|js|jpe?g|png|gif|webp|svg|docx?))$/i;

/** "menu.bar.com", "https://bar.com/Menu" → "https://…/" with one trailing slash. Empty input gives neither an address nor a problem. */
export function readSiteAddress(input: string): SiteAddress {
  const text = input.trim().replace(/^https?:\/\//i, '');
  if (!text) return refuse('');
  if (/\s/.test(text)) return refuse('A web address has no spaces. Copy it from the address bar of your browser, with your menu open.');
  if (/[\\@]/.test(text)) return NOT_AN_ADDRESS;

  const extra = /[?#]/.exec(text)?.[0];
  const typed = (extra ? text.slice(0, text.indexOf(extra)) : text).replace(/\/+$/, '');
  let parsed: URL;
  try {
    // Letters such as š become the form phones and QR codes expect.
    parsed = new URL(`https://${typed}`);
  } catch {
    return NOT_AN_ADDRESS;
  }
  const host = typed.split(/[/:]/)[0]!.toLowerCase();
  if (/^[\0-\x7f]*$/.test(host) && host !== parsed.hostname) return NOT_AN_ADDRESS;
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(parsed.hostname)) return NOT_AN_ADDRESS;

  const path = parsed.pathname.replace(/\/{2,}/g, '/').replace(/\/$/, '');
  const url = `https://${parsed.host}${path.replace(INDEX_PAGE, '')}/`;
  const file = FILE_NAME.exec(path.replace(INDEX_PAGE, ''))?.[1];
  if (file) {
    return refuse(`This address ends in a file name, “${file}”. Type the address of the folder your menu is in, for example ${url.slice(0, -file.length - 1)}`);
  }
  if (extra) {
    return refuse(`Leave out everything from the “${extra}” on: it does not belong in a printed code. Your menu's own address is probably ${url}`);
  }
  return { url, problem: '' };
}

/** The address as it goes into the code, or "" when empty or refused. */
export function normalizeSiteAddress(input: string): string {
  return readSiteAddress(input).url;
}
