// The draft lives in this browser's IndexedDB: the menu document in one
// store, photos in another (they are too large for localStorage).

const DB_NAME = 'bring-your-own-menu';
const VERSION = 1;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('draft')) db.createObjectStore('draft');
      if (!db.objectStoreNames.contains('files')) db.createObjectStore('files');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

let dbPromise: Promise<IDBDatabase> | undefined;
const db = () => (dbPromise ??= open());

function run<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  return db().then(
    (d) =>
      new Promise<T>((resolve, reject) => {
        const tx = d.transaction(store, mode);
        const req = fn(tx.objectStore(store));
        tx.oncomplete = () => resolve(req ? req.result : (undefined as T));
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export interface StoredDraft {
  doc: unknown;
  savedAt: number;
}

export const draftDb = {
  loadDoc: () => run<StoredDraft | undefined>('draft', 'readonly', (s) => s.get('current') as IDBRequest<StoredDraft | undefined>),
  saveDoc: (doc: unknown) => run('draft', 'readwrite', (s) => void s.put({ doc, savedAt: Date.now() } satisfies StoredDraft, 'current')),
  async loadFiles(): Promise<Map<string, Blob>> {
    const d = await db();
    return new Promise((resolve, reject) => {
      const out = new Map<string, Blob>();
      const req = d.transaction('files', 'readonly').objectStore('files').openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return resolve(out);
        out.set(String(cursor.key), cursor.value as Blob);
        cursor.continue();
      };
      req.onerror = () => reject(req.error);
    });
  },
  putFile: (path: string, blob: Blob) => run('files', 'readwrite', (s) => void s.put(blob, path)),
  deleteFile: (path: string) => run('files', 'readwrite', (s) => void s.delete(path)),
  clearFiles: () => run('files', 'readwrite', (s) => void s.clear()),
};
