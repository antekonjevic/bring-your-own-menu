// The one document the editor works on, plus its photos. Saved to IndexedDB
// automatically, so a draft survives closing the browser.

import { reactive, shallowRef, toRaw, watch } from 'vue';
import { migrate } from '../core/migrate';
import type { LocalText, Menu } from '../core/schema';
import { type ValidationResult, validateMenu } from '../core/validate';
import { closeDialog, tell } from './dialog';
import { draftDb, StaleDraft } from './lib/db';
import { uniqueId } from './lib/ids';
import { imagesReady, working } from './lib/images';
import { claim, isHolding, type Left, letGo, taken, takeOver, watchTabs } from './lib/tabs';

export const draft = reactive({
  doc: null as Menu | null,
  ready: false,
  saveState: 'saved' as 'saved' | 'saving' | 'error',
  /** False when this browser cannot store anything: the menu then lives in this tab only. */
  storage: true,
  /** Whether this tab edits the draft, or another one does. */
  access: 'here' as 'here' | 'elsewhere',
  /** Another tab saved a different version, and this one has work of its own: the owner chooses. */
  conflict: false,
  /** Why the stored draft cannot be opened, e.g. it is from a newer editor. It is left as it is. */
  unreadable: '',
  /** The language the forms are editing. */
  editLang: 'en',
  /** Bumped whenever the set of files changes. */
  filesVersion: 0,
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

// Files on their way into the menu: saved, but not in the document yet. They are never pruned.
const adding = new Set<string>();

export async function addFile(path: string, blob: Blob): Promise<void> {
  const before = files.get(path);
  adding.add(path);
  setFile(path, blob);
  if (!draft.storage) return;
  try {
    await inTurn(async () => {
      if (!isHolding()) throw new StorageProblem(ELSEWHERE);
      await draftDb.putFile(path, blob, rev);
    });
  } catch (error) {
    adding.delete(path);
    setFile(path, before);
    if (error instanceof StaleDraft) stopEditing();
    throw storageProblem(error, 'photo');
  }
}

function setFile(path: string, blob: Blob | undefined): void {
  if (blob) files.set(path, blob);
  else files.delete(path);
  const url = urls.get(path);
  if (url) URL.revokeObjectURL(url);
  urls.delete(path);
  draft.filesVersion++;
}

/** Paths the current document refers to. */
export function referencedPaths(doc: Menu | null = draft.doc): Set<string> {
  const used = new Set<string>();
  if (!doc) return used;
  if (doc.venue.logo) used.add(doc.venue.logo);
  for (const s of doc.sections) for (const i of s.items) if (i.photo) used.add(i.photo);
  return used;
}

/** Drops files nothing refers to any more. The stored ones go with the next save of the document. */
export async function pruneFiles(): Promise<void> {
  const used = referencedPaths();
  for (const path of adding) if (used.has(path)) adding.delete(path);
  for (const path of [...files.keys()]) if (!used.has(path) && !adding.has(path)) setFile(path, undefined);
}

/** Puts another menu in the editor, in memory only. */
function show(doc: Menu, newFiles: ReadonlyMap<string, Blob>): void {
  for (const url of urls.values()) URL.revokeObjectURL(url);
  urls.clear();
  files.clear();
  adding.clear();
  for (const [path, blob] of newFiles) files.set(path, blob);
  draft.doc = doc;
  draft.editLang = doc.settings?.defaultLanguage ?? 'en';
  draft.unreadable = '';
  draft.filesVersion++;
}

/** Replaces the whole draft. When it cannot be stored, the old draft stays as it was, here and in the browser. */
export async function replaceDraft(doc: Menu, newFiles: Map<string, Blob>): Promise<void> {
  const next = plain(doc);
  await inTurn(async () => {
    if (draft.storage) {
      try {
        if (!isHolding()) throw new StorageProblem(ELSEWHERE);
        const stamp = newRev();
        await draftDb.write(next, { rev, next: stamp, files: newFiles, replace: true });
        saved(stamp, JSON.stringify(next), journal);
      } catch (error) {
        if (error instanceof StaleDraft) stopEditing();
        // With a draft at stake, nothing changes. Without one, the owner can at least work unsaved.
        if (draft.doc || draft.unreadable || !isHolding()) throw storageProblem(error, 'menu');
        workWithoutStorage();
      }
    }
    show(next, newFiles);
  });
  if (draft.storage) keepStorage();
}

/**
 * Gives sections and items that share an id with an earlier one an id of their own.
 * Older versions of the CSV import could make such menus, and nothing in the editor changes an id.
 * Takes any document, valid or not; one without duplicates comes back untouched.
 */
export function repairIds<T>(doc: T): T {
  const sections = listOf((doc as { sections?: unknown } | null)?.sections);
  const items = sections.flatMap((s) => listOf(s.items));
  const taken = new Set([...sections, ...items].map((x) => String(x.id)));
  for (const list of [sections, items]) {
    const seen = new Set<string>();
    for (const x of list) {
      if (typeof x.id !== 'string') continue;
      if (seen.has(x.id)) taken.add((x.id = uniqueId(x.id, taken)));
      seen.add(x.id);
    }
  }
  return doc;
}
const listOf = (value: unknown): { id?: string; items?: unknown }[] =>
  Array.isArray(value) ? value.filter((x) => typeof x === 'object' && x !== null) : [];

// ── Saving ───────────────────────────────────────────────────────────────

const ELSEWHERE = 'This menu is now open in another tab';

/** The stamp of the stored draft this tab last read or wrote, and the one being written. See lib/db.ts. */
let rev = '';
let nextRev = '';
/** What is stored, and what was last exported, as text to compare with. */
let savedJson = '';
let exportedJson = '';
let saveTimer: ReturnType<typeof setTimeout> | undefined;

const newRev = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/** Reads and writes happen one after the other, each knowing the outcome of the one before. */
let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const result = queue.then(work);
  queue = result.catch(() => {});
  return result;
}

/** A failure to store something, in words for the owner. The message is a title, `advice` the rest. */
export class StorageProblem extends Error {
  constructor(
    message: string,
    public advice = '',
  ) {
    super(message);
  }
}
function storageProblem(error: unknown, what: 'menu' | 'photo'): StorageProblem {
  if (error instanceof StorageProblem) return error;
  if (error instanceof StaleDraft) return new StorageProblem(ELSEWHERE);
  console.warn('Could not save', error);
  const full = (error as { name?: string } | null)?.name === 'QuotaExceededError';
  return new StorageProblem(
    full ? `There is not enough room left in this browser to save this ${what}` : `This browser could not save this ${what}`,
    full ? 'Free some space on this device, or use smaller photos, and try again.' : 'In a private window that is normal: use an ordinary window instead. Otherwise reload the page and try again.',
  );
}

function saved(stamp: string, json: string, journalThen: string): void {
  rev = nextRev = stamp;
  savedJson = json;
  if (journal === journalThen) clearJournal();
  draft.saveState = 'saved';
}

const hasUnsaved = () => draft.doc !== null && JSON.stringify(draft.doc) !== savedJson;

function save(force = false): Promise<void> {
  clearTimeout(saveTimer);
  saveTimer = undefined;
  return inTurn(async () => {
    if (!draft.doc || !draft.storage || !isHolding()) return;
    const json = JSON.stringify(draft.doc);
    if (json === savedJson && !force) {
      if (!saveTimer) draft.saveState = 'saved';
      return;
    }
    const journalThen = journal;
    nextRev = newRev();
    try {
      await draftDb.write(JSON.parse(json), {
        rev: force ? null : rev,
        next: nextRev,
        files: new Map(files),
        keep: new Set([...referencedPaths(), ...adding]),
        replace: force,
      });
      saved(nextRev, json, journalThen);
      if (saveTimer) draft.saveState = 'saving';
    } catch (error) {
      nextRev = rev;
      if (error instanceof StaleDraft) return stopEditing();
      console.warn('Could not save the draft', error);
      draft.saveState = 'error';
    }
  });
}

watch(
  () => draft.doc,
  (doc) => {
    if (!doc || !draft.ready || !draft.storage || draft.access !== 'here') return;
    draft.saveState = 'saving';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => void save(), 400);
  },
  { deep: true },
);

/** Asks the browser not to clear the draft by itself. Some browsers ask the owner, so nothing waits for the answer. */
let askedToKeep = false;
function keepStorage(): void {
  if (askedToKeep) return;
  askedToKeep = true;
  const storage = navigator.storage;
  if (!storage?.persist) return;
  void storage
    .persisted()
    .then((kept) => kept || storage.persist())
    .catch(() => {});
}

// ── Leaving the page ─────────────────────────────────────────────────────
// A page that closes gets no time to finish a save. Text not saved yet goes
// into localStorage, which is written on the spot, and is picked up next time.
// Photos are stored as they are added, so they need no such care.

const JOURNAL = 'bring-your-own-menu:unsaved';
let journal = '';

function writeJournal(): boolean {
  try {
    const text = JSON.stringify({ after: [rev, nextRev], doc: draft.doc });
    localStorage.setItem(JOURNAL, text);
    journal = text;
    return true;
  } catch {
    return false;
  }
}
function readJournal(): { after: string[]; doc: Menu } | undefined {
  try {
    journal = localStorage.getItem(JOURNAL) ?? '';
    return journal ? JSON.parse(journal) : undefined;
  } catch {
    return undefined;
  }
}
function clearJournal(): void {
  journal = '';
  try {
    localStorage.removeItem(JOURNAL);
  } catch {
    // Blocked: then there is none.
  }
}

const canSave = () => draft.storage && isHolding();
function saveNow(): void {
  if (!canSave() || !hasUnsaved()) return;
  writeJournal();
  void save();
}

/** The menu was exported as it is now, so nothing is lost if it cannot be kept in the browser. */
export function markExported(): void {
  exportedJson = JSON.stringify(draft.doc);
}

function beforeLeaving(event: BeforeUnloadEvent): void {
  if (draft.doc && working.size && (isHolding() || !draft.storage)) {
    // An image that is not ready yet would be lost.
    saveNow();
    event.preventDefault();
    event.returnValue = true;
    return;
  }
  if (!draft.doc || !hasUnsaved() || JSON.stringify(draft.doc) === exportedJson) return;
  if (canSave() && draft.saveState !== 'error' && writeJournal()) return void save();
  event.preventDefault();
  event.returnValue = true;
}

// ── One tab at a time ────────────────────────────────────────────────────

/** This tab no longer edits. Work it could not save stays here until the owner chooses. */
function stopEditing(): void {
  letGo();
  clearTimeout(saveTimer);
  saveTimer = undefined;
  draft.access = 'elsewhere';
  draft.conflict = hasUnsaved();
  if (!draft.conflict) draft.doc = null;
  closeDialog('cancel');
}

/** Text that could not be saved the usual way reaches the next tab through the journal. */
function passOn(): void {
  if (hasUnsaved() && writeJournal()) savedJson = JSON.stringify(draft.doc);
}

/** This tab letting go, or taking over. One waits for the other. */
let handing: Promise<void> | undefined;
let opening: Promise<unknown> | undefined;
/** Another tab wants to continue: save first, then let go. */
function handOver(): void {
  if (!canSave() || handing) return;
  // Asked while this tab is still opening the draft: right after that.
  if (opening) return void opening.then(handOver, handOver);
  if (draft.access !== 'here') return;
  handing = saveAndLetGo().finally(() => (handing = undefined));
}
async function saveAndLetGo(): Promise<void> {
  draft.access = 'elsewhere';
  closeDialog('cancel');
  await imagesReady(2500);
  await save();
  if (!isHolding()) return;
  passOn();
  letGo({ unsaved: hasUnsaved(), images: working.size > 0 });
  stopEditing();
}

function workWithoutStorage(): void {
  draft.storage = false;
  draft.saveState = 'error';
  letGo();
}

async function openStored(): Promise<void> {
  const stored = await inTurn(() => draftDb.open(newRev()));
  const left = readJournal();
  rev = nextRev = stored?.rev ?? '';
  savedJson = stored ? JSON.stringify(stored.doc) : '';
  draft.access = 'here';
  draft.conflict = false;
  draft.unreadable = '';
  draft.saveState = 'saved';
  draft.doc = null;
  const same = left && JSON.stringify(left.doc) === savedJson;
  if (same) clearJournal();
  if (!stored && !left) return;

  const result = migrate(left && !same ? left.doc : stored!.doc);
  if (!result.ok) {
    draft.unreadable = result.message;
    return;
  }
  show(repairIds(result.doc) as unknown as Menu, stored?.files ?? new Map());
  if (left && !same) {
    // Left behind by a closed tab, and then another tab saved something else: the owner chooses.
    if (stored && !left.after.includes(stored.was)) return stopEditing();
    writeJournal();
  }
  // An upgraded or repaired document, or text from the journal.
  if (hasUnsaved()) void save();
  keepStorage();
}

/** Opens the draft in this tab, or finds that another tab has it. */
async function openHere(claimed: () => Promise<boolean>): Promise<void> {
  try {
    if (await claimed()) await openStored();
    // Not claimed, or taken by another tab in the meantime.
    if (!isHolding()) stopEditing();
  } catch (error) {
    console.warn('Could not read the saved draft', error);
    draft.access = 'here';
    workWithoutStorage();
  }
  draft.ready = true;
}

async function takeAndOpen(keepMine: boolean): Promise<Left> {
  if (draft.conflict) clearJournal();
  const left = await takeOver();
  if (keepMine) {
    draft.access = 'here';
    draft.conflict = false;
    await save(true);
    draft.ready = true;
  } else await openHere(() => Promise.resolve(true));
  return left;
}

/** "Continue here", in a tab that does not edit. `keepMine` saves this tab's version over the stored one. */
export async function continueHere(keepMine = false): Promise<void> {
  draft.ready = false;
  // Clicked while this tab was still letting go: first one, then the other.
  let lost = false;
  if (handing) {
    await handing;
    lost = working.size > 0;
    // Some of this tab's work reached nobody: the owner chooses first.
    if (draft.conflict) return void (draft.ready = true);
    await taken();
  }
  const work = takeAndOpen(keepMine).finally(() => (opening = undefined));
  opening = work;
  const { unsaved, images } = await work;
  if (unsaved) {
    await tell('The other tab has changes that could not be saved', 'They are not in the menu you see here. To keep them, go back to that tab and choose its version.');
  }
  if (images || lost) {
    await tell('A photo or logo is missing', 'It was still being processed when the menu moved to another tab, so it is not in the menu you see here. Add it again.');
  }
}

export async function startDraft(): Promise<void> {
  watchTabs({
    take: handOver,
    lost: () => {
      const processing = working.size > 0;
      stopEditing();
      if (processing) void tell('A photo or logo was not added', 'This menu was opened in another tab while it was being processed. Add it again there.');
    },
  });
  window.addEventListener('beforeunload', beforeLeaving);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && saveNow());
  window.addEventListener('pagehide', (event) => {
    saveNow();
    // Kept for the Back button: until then, other tabs are free to edit.
    if (event.persisted && canSave()) {
      passOn();
      letGo();
    }
  });
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted || !draft.storage || draft.access !== 'here') return;
    void openHere(async () => {
      const mine = await claim(500);
      if (mine && !hasUnsaved()) return true;
      if (mine) await save();
      else stopEditing();
      return false;
    });
  });
  await openHere(() => claim(500));
}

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
 * Writes `text` for `lang`. A plain string is text in the default language, shown
 * in every language, and stays plain while the default language is edited.
 * (setDefaultLanguage in lib/slots.ts names its language before the default changes.)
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
