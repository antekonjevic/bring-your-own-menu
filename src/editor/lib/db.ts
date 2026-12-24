// The draft lives in this browser's IndexedDB: the menu document in one
// store, photos in another (they are too large for localStorage).
//
// Every saved draft carries a stamp, `rev`. A tab may only write over the
// draft it last read or wrote itself, so two tabs can never overwrite each
// other's work, even where nothing else keeps them apart.

const DB_NAME = 'bring-your-own-menu';
const VERSION = 1;

/** Another tab has saved since this one last read or wrote the draft. */
export class StaleDraft extends Error {}

function connect(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('draft')) db.createObjectStore('draft');
      if (!db.objectStoreNames.contains('files')) db.createObjectStore('files');
    };
    req.onsuccess = () => {
      const db = req.result;
      // The browser closed it, or a newer editor wants to upgrade it: connect again next time.
      db.onclose = () => (dbPromise = undefined);
      db.onversionchange = () => {
        db.close();
        dbPromise = undefined;
      };
      resolve(db);
    };
    req.onerror = () => reject(req.error);
  });
}

let dbPromise: Promise<IDBDatabase> | undefined;
function db(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = connect();
    dbPromise.catch(() => (dbPromise = undefined));
  }
  return dbPromise;
}

interface Stored {
  doc: unknown;
  savedAt: number;
  /** Missing in drafts saved by older versions of the editor. */
  rev?: string;
}
const revOf = (stored: Stored | undefined) => (stored ? (stored.rev ?? `saved-${stored.savedAt}`) : '');

/** One transaction over both stores: all of it happens, or none of it. */
async function transact(mode: IDBTransactionMode, work: (draft: IDBObjectStore, files: IDBObjectStore, fail: (e: Error) => void) => void) {
  const d = await db();
  await new Promise<void>((resolve, reject) => {
    const tx = d.transaction(['draft', 'files'], mode);
    let failure: unknown;
    const fail = (error: unknown) => {
      failure = error;
      tx.abort();
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(failure ?? tx.error ?? new Error('The browser stopped saving.'));
    try {
      work(tx.objectStore('draft'), tx.objectStore('files'), fail);
    } catch (error) {
      fail(error);
    }
  });
}

/** Runs `next` with the stored draft, or fails when it is not the one this tab knows. `null` accepts any. */
function whenCurrent(draft: IDBObjectStore, rev: string | null, fail: (e: Error) => void, next: (stored: Stored | undefined) => void) {
  const get = draft.get('current') as IDBRequest<Stored | undefined>;
  get.onsuccess = () => {
    // No draft at all: the owner cleared the browser's data. This tab still has everything, so it may write.
    if (rev !== null && get.result && revOf(get.result) !== rev) return fail(new StaleDraft('The draft was changed in another tab.'));
    try {
      next(get.result);
    } catch (error) {
      fail(error as Error);
    }
  };
}

export interface OpenedDraft {
  doc: unknown;
  /** The stamp it was found with, and the one it has now. */
  was: string;
  rev: string;
  files: Map<string, Blob>;
}

export const draftDb = {
  /** Reads the draft and stamps it with `next`, so that a tab that had it before can no longer write over it. */
  async open(next: string): Promise<OpenedDraft | undefined> {
    let found: OpenedDraft | undefined;
    const read = (stamp: boolean) =>
      transact(stamp ? 'readwrite' : 'readonly', (draft, files, fail) =>
        whenCurrent(draft, null, fail, (stored) => {
          found = undefined;
          if (!stored) return;
          const out: OpenedDraft = { doc: stored.doc, was: revOf(stored), rev: stamp ? next : revOf(stored), files: new Map() };
          found = out;
          const cursor = files.openCursor();
          cursor.onsuccess = () => {
            if (!cursor.result) return;
            out.files.set(String(cursor.result.key), cursor.result.value as Blob);
            cursor.result.continue();
          };
          if (stamp) draft.put({ ...stored, rev: next } satisfies Stored, 'current');
        }),
      );
    // A full disk refuses the stamp, but the draft can still be read.
    await read(true).catch(() => read(false));
    return found;
  },

  /**
   * Saves the document together with its files, in one go. With `replace` the
   * stored files become exactly `files`; otherwise only those not in `keep` go.
   */
  write(doc: unknown, o: { rev: string | null; next: string; files: ReadonlyMap<string, Blob>; keep?: ReadonlySet<string>; replace?: boolean }) {
    return transact('readwrite', (draft, files, fail) =>
      whenCurrent(draft, o.rev, fail, (stored) => {
        if (o.replace || !stored) {
          files.clear();
          for (const [path, blob] of o.files) files.put(blob, path);
        } else {
          const keys = files.getAllKeys();
          keys.onsuccess = () => {
            for (const key of keys.result) if (!o.keep?.has(String(key))) files.delete(key);
          };
        }
        draft.put({ doc, savedAt: Date.now(), rev: o.next } satisfies Stored, 'current');
      }),
    );
  },

  putFile: (path: string, blob: Blob, rev: string) =>
    transact('readwrite', (draft, files, fail) => whenCurrent(draft, rev, fail, () => void files.put(blob, path))),
};
