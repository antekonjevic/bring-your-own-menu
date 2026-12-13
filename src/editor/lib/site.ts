// The owner's site address, and the GitHub pages that go with it. The editor
// runs both on the project's site (where owners build their first menu) and on
// each owner's own site, so the address is only taken from the page when this
// site actually publishes a menu; otherwise the owner types it.

import { DEPLOY_WORKFLOW } from '../../core/project';

/** "menu.bar.com", "https://user.github.io/bar-luna" → "https://…/" with one trailing slash; "" when empty or not an address. */
export function normalizeSiteAddress(input: string): string {
  const text = input.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  if (!text || /\s/.test(text)) return '';
  const host = text.split('/')[0]!;
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?$/i.test(host)) return '';
  return `https://${text.replace(/^[^/]+/, (h) => h.toLowerCase())}/`;
}

/** The address of the site this editor is served from: …/<repo>/edit/ → …/<repo>/. */
export function siteOfEditor(href: string): string | null {
  const here = new URL(href);
  const at = here.pathname.lastIndexOf('/edit/');
  if (at < 0) return null;
  return `${here.origin}${here.pathname.slice(0, at + 1)}`;
}

export interface GitHubRepository {
  owner: string;
  name: string;
}

/**
 * The repository behind a github.io address: https://user.github.io/bar-luna/ →
 * user/bar-luna, https://user.github.io/ → user/user.github.io. Null for any
 * other address (a custom domain says nothing about the repository).
 */
export function repositoryOfSite(address: string): GitHubRepository | null {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return null;
  }
  const m = /^([a-z0-9-]+)\.github\.io$/i.exec(url.hostname);
  if (!m) return null;
  const owner = m[1]!.toLowerCase();
  const first = url.pathname.split('/').filter(Boolean)[0];
  return { owner, name: first ?? `${owner}.github.io` };
}

/** Links to the two places the owner goes after exporting: the upload page and the deploy workflow. */
export function publishLinks(repo: GitHubRepository): { upload: string; workflow: string } {
  const base = `https://github.com/${repo.owner}/${repo.name}`;
  return { upload: `${base}/upload/main/menu`, workflow: `${base}/actions/workflows/${DEPLOY_WORKFLOW}` };
}
