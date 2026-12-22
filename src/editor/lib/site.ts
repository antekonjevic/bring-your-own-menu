// The address the owner's menu is published at, as typed in the export panel.
// It goes into the QR code and into the exported pages' share links.

/** "menu.bar.com", "https://bar.com/Menu" → "https://…/" with one trailing slash; "" when empty or not an address. */
export function normalizeSiteAddress(input: string): string {
  const text = input.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  if (!text || /\s/.test(text)) return '';
  const host = text.split('/')[0]!;
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?$/i.test(host)) return '';
  return `https://${text.replace(/^[^/]+/, (h) => h.toLowerCase())}/`;
}
