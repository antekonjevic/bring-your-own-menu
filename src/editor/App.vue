<script setup lang="ts">
import { computed, ref } from 'vue';
import { languageName, localize } from '../core/format';
import type { Menu } from '../core/schema';
import AppDialog from './components/AppDialog.vue';
import MenuPanel from './components/MenuPanel.vue';
import PreviewFrame from './components/PreviewFrame.vue';
import PublishPanel from './components/PublishPanel.vue';
import StartScreen from './components/StartScreen.vue';
import StylePanel from './components/StylePanel.vue';
import TranslationsPanel from './components/TranslationsPanel.vue';
import VenuePanel from './components/VenuePanel.vue';
import { ask, tell } from './dialog';
import { LIMITS } from '../core/schema';
import { continueHere, draft, replaceDraft, StorageProblem, validation } from './draft';
import { CSV_TEMPLATE, csvToSections } from './lib/csv';
import { focusLater } from './lib/focus';
import { decodeText } from './lib/decode';
import { avoidTakenIds } from './lib/ids';
import { download, emptyMenu, examples, ImportProblem, importBundle, importMenuJson, loadExample } from './lib/io';

const TABS = [
  { id: 'venue', label: 'Venue' },
  { id: 'menu', label: 'Sections & items' },
  { id: 'translations', label: 'Translations' },
  { id: 'style', label: 'Style' },
  { id: 'publish', label: 'Export & QR' },
] as const;
type Tab = (typeof TABS)[number]['id'];

const tab = ref<Tab>('venue');
const fileInput = ref<HTMLInputElement>();
const doc = computed(() => (draft.access === 'here' ? (draft.doc as Menu | null) : null));
const problemCount = computed(() => (validation.value && !validation.value.ok ? validation.value.problems.length : 0));
const showStart = ref(false);

async function confirmReplace(): Promise<boolean> {
  if (!draft.doc && !draft.unreadable) return true;
  const answer = await ask(
    'Replace your current draft?',
    'Your current draft will be replaced. If you want to keep it, export it first.',
    [
      { label: 'Cancel', value: 'cancel' },
      { label: 'Replace draft', value: 'replace', primary: true },
    ],
  );
  return answer === 'replace';
}

async function guarded(action: () => Promise<void>) {
  try {
    await action();
  } catch (error) {
    if (error instanceof ImportProblem) await tell(error.message, 'Nothing was changed.', error.details);
    else if (error instanceof StorageProblem) await tell(error.message, ['Your current draft was not changed.', error.advice].filter(Boolean));
    else await tell('Something went wrong', error instanceof Error ? error.message : String(error));
  }
}

async function openExample(name: string) {
  if (!(await confirmReplace())) return;
  await guarded(async () => {
    const { doc: d, files } = await loadExample(name);
    await replaceDraft(d, files);
    showStart.value = false;
    tab.value = 'venue';
    await focusLater('.tabs [aria-current]');
  });
}
async function openEmpty() {
  if (!(await confirmReplace())) return;
  await guarded(async () => {
    await replaceDraft(emptyMenu(), new Map());
    showStart.value = false;
    tab.value = 'venue';
    await focusLater('.tabs [aria-current]');
  });
}

function pickFile() {
  fileInput.value?.click();
}

/** The text of a spreadsheet file, or null when the owner cancels. Asks when the file does not say how its letters are stored. */
async function readCsvFile(file: File, languages: string[]): Promise<string | null> {
  const { text, readings, samples } = decodeText(new Uint8Array(await file.arrayBuffer()), languages);
  if (text !== undefined) return text;
  let answer = 'none';
  if (readings.length === 1) {
    answer = await ask(
      'Are all these letters right?',
      `"${file.name}" does not say how its special letters are stored. Check these words from it, letter by letter:`,
      [
        { label: 'No', value: 'none' },
        { label: 'Yes, all are right', value: '0' },
      ],
      samples,
    );
  } else if (readings.length) {
    answer = await ask(
      'Which line has all the letters right?',
      `"${file.name}" does not say how its special letters are stored, so it can be read in more than one way. Check these words from it, letter by letter:`,
      [{ label: 'None is right', value: 'none' }, ...readings.map((_, i) => ({ label: `${'ABC'[i]} is right`, value: String(i) }))],
      samples.map((sample, i) => `${'ABC'[i]}: ${sample}`),
    );
  }
  if (answer === 'cancel') return null;
  if (answer !== 'none') return readings[Number(answer)]!;
  throw new ImportProblem(`The letters in "${file.name}" cannot be read reliably, so it was not imported.`, [
    'In Excel, save it with File → Save As → CSV UTF-8 (Comma delimited).',
    'In Numbers, choose File → Export To → CSV, and under Advanced Options the text encoding Unicode (UTF-8).',
    'In Google Sheets, choose File → Download → Comma Separated Values (.csv).',
  ]);
}

async function importCsv(file: File) {
  const base = draft.doc ?? emptyMenu();
  const lang = draft.doc ? draft.editLang : base.settings.defaultLanguage;
  const multi = base.settings.languages.length > 1;
  const csv = await readCsvFile(file, [lang, ...base.settings.languages, ...navigator.languages]);
  if (csv === null) return;
  const result = csvToSections(csv, (value) => (multi ? { [lang]: value } : value), base.settings.currency);
  if (result.errors.length) throw new ImportProblem(`"${file.name}" has problems, so it was not imported.`, result.errors);
  let mode = 'replace';
  if (draft.doc?.sections.some((s) => s.items.length || localize(s.title, lang, lang) || localize(s.description, lang, lang))) {
    mode = await ask(
      `Import ${result.itemCount} items in ${result.sections.length} sections`,
      `The texts are imported as ${languageName(lang)}. Should they replace your current sections, or be added after them?`,
      [
        { label: 'Cancel', value: 'cancel' },
        { label: 'Add after', value: 'add' },
        { label: 'Replace sections', value: 'replace', primary: true },
      ],
    );
    if (mode === 'cancel') return;
  }
  if (mode === 'add' && draft.doc!.sections.length + result.sections.length > LIMITS.sections) {
    throw new ImportProblem('The menu would have too many sections, so nothing was imported.', [
      `Your menu has ${draft.doc!.sections.length} sections and the file has ${result.sections.length}. A menu can have at most ${LIMITS.sections}.`,
    ]);
  }
  if (!draft.doc) await replaceDraft(base, new Map());
  const target = draft.doc!;
  if (mode === 'replace') target.sections = result.sections;
  else {
    avoidTakenIds(result.sections, target.sections);
    target.sections.push(...result.sections);
  }
  showStart.value = false;
  tab.value = 'menu';
  const notes = [...result.notes];
  if (multi && lang !== base.settings.defaultLanguage) {
    notes.push(`The names are still missing in ${languageName(base.settings.defaultLanguage)}, the menu's default language. Add them under Translations before you export.`);
  }
  await tell(
    notes.length ? 'Imported, with notes' : 'Import finished',
    `${result.itemCount} items were imported. Check them under Sections & items, then add photos and translations.`,
    notes,
  );
}

async function onFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const name = file.name.toLowerCase();
  await guarded(async () => {
    if (/\.(csv|tsv|txt)$/.test(name)) return importCsv(file);
    if (!(await confirmReplace())) return;
    if (name.endsWith('.json')) {
      const { doc: d, files, notes } = await importMenuJson(file);
      await replaceDraft(d, files);
      if (notes.length) await tell('Imported, with notes', 'The menu was imported.', notes);
    } else {
      const bundle = await importBundle(file);
      await replaceDraft(bundle.doc, bundle.files);
      if (bundle.notes.length) await tell('Imported, with notes', 'The menu was imported.', bundle.notes);
    }
    showStart.value = false;
  });
}
</script>

<template>
  <div class="app">
    <header class="topbar">
      <div class="topbar__title">
        <strong>Menu editor</strong>
        <span v-if="doc" class="save-state" :data-state="draft.saveState" role="status">
          {{ !draft.storage ? 'Not saved in this browser' : draft.saveState === 'saving' ? 'Saving…' : draft.saveState === 'error' ? 'Could not save in this browser' : 'Saved in this browser' }}
        </span>
      </div>
      <div v-if="draft.ready && draft.access === 'here'" class="topbar__actions">
        <div v-if="doc && doc.settings.languages.length > 1" class="field field--inline">
          <label for="edit-lang" class="field__label">Editing</label>
          <select id="edit-lang" v-model="draft.editLang">
            <option v-for="l in doc.settings.languages" :key="l" :value="l">
              {{ languageName(l) }}{{ l === doc.settings.defaultLanguage ? ' (default)' : '' }}
            </option>
          </select>
        </div>
        <details class="dropdown">
          <summary class="btn">Open…</summary>
          <div class="dropdown__menu" @click="($event.currentTarget as HTMLElement).parentElement?.removeAttribute('open')">
            <button type="button" @click="pickFile">Import a file (zip, json, csv)…</button>
            <button type="button" @click="download(CSV_TEMPLATE, 'menu-template.csv', 'text/csv')">Download the CSV template</button>
            <hr />
            <button v-for="e in examples" :key="e.name" type="button" @click="openExample(e.name)">Example: {{ e.name }}</button>
            <button type="button" @click="openEmpty">Start from scratch</button>
          </div>
        </details>
        <button v-if="doc" type="button" class="btn btn--primary" @click="tab = 'publish'">
          Export{{ problemCount ? ` (${problemCount} to fix)` : '' }}
        </button>
      </div>
      <input ref="fileInput" class="vh" type="file" accept=".zip,.json,.csv,.tsv,.txt,application/zip,application/json,text/csv" tabindex="-1" aria-hidden="true" @change="onFile" />
    </header>

    <p v-if="!draft.storage" class="notice notice--warn app-notice" role="alert">
      <strong>This browser cannot keep your menu.</strong> Its storage is blocked or full. You can work here, but
      everything you do is lost when you close or reload this tab. Export your website before you leave. If you had a
      draft here, it was not deleted: allow this site to store data, or free some space, and reload the page.
    </p>
    <p v-else-if="doc && draft.saveState === 'error'" class="notice notice--warn app-notice" role="alert">
      <strong>Your latest changes could not be saved in this browser.</strong> Its storage may be full or blocked. Export
      your website now to keep them, and do not close this tab before that.
    </p>

    <div v-if="!draft.ready" class="loading">Loading…</div>
    <main v-else-if="draft.access === 'elsewhere' && draft.conflict" class="start">
      <h1>Which version do you want to keep?</h1>
      <p class="start__lead">
        Your menu was opened in another tab, while this tab had changes that were not saved yet. There are now two
        versions, and only one can be kept.
      </p>
      <p class="inline">
        <button type="button" class="btn" @click="continueHere(true)">Keep this tab's version</button>
        <button type="button" class="btn" @click="continueHere()">Use the saved version</button>
      </p>
    </main>
    <main v-else-if="draft.access === 'elsewhere'" class="start">
      <h1>Your menu is open in another tab</h1>
      <p class="start__lead">
        You can edit it in one tab at a time, so that no changes get lost. Your work is saved. To edit it in this tab
        instead, continue here: the other tab saves first, then stops.
      </p>
      <p><button type="button" class="btn btn--primary" @click="continueHere()">Continue here</button></p>
    </main>
    <StartScreen
      v-else-if="!doc || showStart"
      @example="openExample"
      @empty="openEmpty"
      @import="pickFile"
    />
    <div v-else class="workspace">
      <div class="editor-pane">
        <nav class="tabs" aria-label="Editor sections">
          <button
            v-for="t in TABS"
            :key="t.id"
            type="button"
            class="tab"
            :aria-current="tab === t.id ? 'page' : undefined"
            @click="tab = t.id"
          >
            {{ t.label }}
          </button>
        </nav>
        <VenuePanel v-if="tab === 'venue'" />
        <MenuPanel v-else-if="tab === 'menu'" />
        <TranslationsPanel v-else-if="tab === 'translations'" />
        <StylePanel v-else-if="tab === 'style'" />
        <PublishPanel v-else-if="tab === 'publish'" />
      </div>
      <aside class="preview-pane" aria-label="Preview">
        <PreviewFrame />
      </aside>
    </div>
    <AppDialog />
  </div>
</template>
