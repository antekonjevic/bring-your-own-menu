// The one document the editor works on, plus its photos. Saved to IndexedDB
// automatically, so a draft survives closing the browser.

import { reactive, shallowRef, toRaw, watch } from 'vue';
import type { LocalText, Menu } from '../core/schema';
import { type ValidationResult, validateMenu } from '../core/validate';
import { draftDb } from './lib/db';

export const draft = reactive({
  doc: null as Menu | null,
  ready: false,
  saveState: 'saved' as 'saved' | 'saving' | 'error',
  /** The language the forms are editing. */
  editLang: 'en',
  /** Bumped whenever the set of files changes. */
  filesVersion: 0,
  /** Whether this site has a published menu.zip the editor can reopen. */
  publishedAvailable: false,
});

const files = new Map<string, Blob>();
const urls = new Map<string, string>();

export function plain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function fileUrl(path: string): string {
  let url = urls.get(path);
  const blob = files.get(path);
  if (!url && blob) {
    url = URL.createObjectURL(blob);
    urls.set(path, url);
  }
  return url ?? '';
}

export const fileSize = (path: string | undefined) => (path ? (files.get(path)?.size ?? 0) : 0);
export const hasFile = (path: string) => files.has(path);
export const allFiles = () => new Map(files);

export async function addFile(path: string, blob: Blob): Promise<void> {
  files.set(path, blob);
  const old = urls.get(path);
  if (old) URL.revokeObjectURL(old);
  urls.delete(path);
  draft.filesVersion++;
  await draftDb.putFile(path, blob);
}

/** Paths the current document refers to. */
export function referencedPaths(doc: Menu | null = draft.doc): Set<string> {
  const used = new Set<string>();
  if (!doc) return used;
  if (doc.venue.logo) used.add(doc.venue.logo);
  for (const s of doc.sections) for (const i of s.items) if (i.photo) used.add(i.photo);
  return used;
}

/** Drops files nothing refers to any more. */
export async function pruneFiles(): Promise<void> {
  const used = referencedPaths();
  for (const path of [...files.keys()]) {
    if (used.has(path)) continue;
    files.delete(path);
    const url = urls.get(path);
    if (url) URL.revokeObjectURL(url);
    urls.delete(path);
    await draftDb.deleteFile(path);
  }
  draft.filesVersion++;
}

export async function replaceDraft(doc: Menu, newFiles: Map<string, Blob>): Promise<void> {
  for (const url of urls.values()) URL.revokeObjectURL(url);
  urls.clear();
  files.clear();
  await draftDb.clearFiles();
  for (const [path, blob] of newFiles) {
    files.set(path, blob);
    await draftDb.putFile(path, blob);
  }
  draft.doc = plain(doc);
  draft.editLang = doc.settings.defaultLanguage;
  draft.filesVersion++;
  await draftDb.saveDoc(plain(doc));
  draft.saveState = 'saved';
}

export async function loadDraft(): Promise<boolean> {
  const stored = await draftDb.loadDoc();
  if (!stored?.doc) return false;
  const loaded = await draftDb.loadFiles();
  for (const [path, blob] of loaded) files.set(path, blob);
  draft.doc = stored.doc as Menu;
  draft.editLang = draft.doc.settings?.defaultLanguage ?? 'en';
  draft.filesVersion++;
  return true;
}

// ── Autosave ─────────────────────────────────────────────────────────────

let saveTimer: ReturnType<typeof setTimeout> | undefined;
watch(
  () => draft.doc,
  (doc) => {
    if (!doc || !draft.ready) return;
    draft.saveState = 'saving';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      draftDb.saveDoc(plain(doc)).then(
        () => (draft.saveState = 'saved'),
        () => (draft.saveState = 'error'),
      );
    }, 400);
  },
  { deep: true },
);

// ── Validation, debounced ────────────────────────────────────────────────

export const validation = shallowRef<ValidationResult | null>(null);
let validateTimer: ReturnType<typeof setTimeout> | undefined;
function revalidate(): void {
  clearTimeout(validateTimer);
  validateTimer = setTimeout(() => {
    validation.value = draft.doc ? validateMenu(plain(draft.doc), new Set(files.keys())) : null;
  }, 150);
}
watch(() => [draft.doc, draft.filesVersion], revalidate, { deep: true });

/** Problems for one field, e.g. "sections.0.items.2.name" (including its translations). */
export function errorsFor(key: string): string[] {
  const result = validation.value;
  if (!result || result.ok) return [];
  return result.problems
    .filter((p) => p.key === key || (p.key.startsWith(`${key}.`) && !p.key.slice(key.length + 1).includes('.')))
    .map((p) => p.message);
}

// ── Localised text helpers ───────────────────────────────────────────────

export function readLocal(value: LocalText | undefined, lang: string): string {
  if (value === undefined) return '';
  if (typeof value === 'string') return value;
  return value[lang] ?? '';
}

/**
 * Writes `text` for `lang`. A plain string means "the same in every language"
 * and stays plain while the default language is edited.
 */
export function writeLocal(
  value: LocalText | undefined,
  lang: string,
  text: string,
  settings: { languages: string[]; defaultLanguage: string },
): LocalText | undefined {
  const isDefault = lang === settings.defaultLanguage;
  if (value === undefined || typeof value === 'string') {
    if (isDefault || settings.languages.length === 1) return text === '' ? undefined : text;
    if (!text) return value;
    return { ...(value ? { [settings.defaultLanguage]: value } : {}), [lang]: text };
  }
  const next: Record<string, string> = { ...value };
  if (text) next[lang] = text;
  else delete next[lang];
  return Object.keys(next).length ? next : undefined;
}

// ── Stable keys for list rendering ───────────────────────────────────────
// Ids change while a name is typed; rows are keyed by object identity instead.

const uids = new WeakMap<object, number>();
let nextUid = 1;
export function uid(obj: object): number {
  const raw = toRaw(obj);
  let id = uids.get(raw);
  if (!id) uids.set(raw, (id = nextUid++));
  return id;
}
