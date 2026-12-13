// Which bundle in menu/ to publish: the most recently exported one,
// so a browser-renamed download such as "menu (1).zip" still wins.

export interface Candidate {
  name: string;
  bytes: Uint8Array;
  /** exportedAt from menu.json, in ms; 0 when missing. */
  exportedAt: number;
  /** The "(n)" a browser adds to repeated downloads. */
  copy: number;
  /** File modification time; only a last resort, since git checkouts reset it. */
  mtime: number;
}

/** "menu (3).zip" → 3, "menu-2.zip" → 2, "menu.zip" → 0. */
export function copyNumber(name: string): number {
  const m = /\((\d+)\)\.zip$/i.exec(name) ?? /[-_ ](\d+)\.zip$/i.exec(name);
  return m ? Number(m[1]) : 0;
}

/** Newest export first; without dates, the highest "(n)" copy, then the newest file. */
export function sortBundles<T extends Candidate>(candidates: T[]): T[] {
  return [...candidates].sort((a, b) => b.exportedAt - a.exportedAt || b.copy - a.copy || b.mtime - a.mtime);
}
