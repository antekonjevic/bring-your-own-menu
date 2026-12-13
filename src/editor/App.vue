<script setup lang="ts">
import { computed, ref } from 'vue';
import { languageName } from '../core/format';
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
import { draft, replaceDraft, validation } from './draft';
import { CSV_TEMPLATE, csvToSections } from './lib/csv';
import { download, emptyMenu, examples, fetchPublished, ImportProblem, importBundle, importMenuJson, loadExample } from './lib/io';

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
const doc = computed(() => draft.doc as Menu | null);
const problemCount = computed(() => (validation.value && !validation.value.ok ? validation.value.problems.length : 0));
const showStart = ref(false);

async function confirmReplace(): Promise<boolean> {
  if (!draft.doc) return true;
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
  });
}
async function openEmpty() {
  if (!(await confirmReplace())) return;
  await replaceDraft(emptyMenu(), new Map());
  showStart.value = false;
  tab.value = 'venue';
}
async function openPublished() {
  if (!(await confirmReplace())) return;
  await guarded(async () => {
    const published = await fetchPublished();
    if (!published) throw new ImportProblem('This site has no published menu yet.');
    await replaceDraft(published.doc, published.files);
    showStart.value = false;
  });
}

function pickFile() {
  fileInput.value?.click();
}

async function importCsv(file: File) {
  const base = draft.doc ?? emptyMenu();
  const lang = draft.doc ? draft.editLang : base.settings.defaultLanguage;
  const multi = base.settings.languages.length > 1;
  const result = csvToSections(await file.text(), (value) => (multi ? { [lang]: value } : value));
  if (result.errors.length) throw new ImportProblem(`"${file.name}" has problems, so it was not imported.`, result.errors);
  let mode = 'replace';
  if (draft.doc && draft.doc.sections.some((s) => s.items.length)) {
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
  if (!draft.doc) await replaceDraft(base, new Map());
  const target = draft.doc!;
  if (mode === 'replace') target.sections = result.sections;
  else {
    const taken = new Set(target.sections.flatMap((s) => [s.id, ...s.items.map((i) => i.id)]));
    for (const s of result.sections) {
      while (taken.has(s.id)) s.id += '-2';
      for (const i of s.items) while (taken.has(i.id)) i.id += '-2';
      target.sections.push(s);
    }
  }
  showStart.value = false;
  tab.value = 'menu';
  await tell('Import finished', `${result.itemCount} items were imported. Check them under Sections & items, then add photos and translations.`);
}

async function onFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const name = file.name.toLowerCase();
  await guarded(async () => {
    if (name.endsWith('.csv') || name.endsWith('.txt')) return importCsv(file);
    if (!(await confirmReplace())) return;
    if (name.endsWith('.json')) {
      const { doc: d, files, notes } = await importMenuJson(file);
      await replaceDraft(d, files);
      if (notes.length) await tell('Imported, with notes', 'The menu was imported.', notes);
    } else {
      const bundle = await importBundle(file);
      await replaceDraft(bundle.doc, bundle.files);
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
          {{ draft.saveState === 'saving' ? 'Saving…' : draft.saveState === 'error' ? 'Could not save in this browser' : 'Saved in this browser' }}
        </span>
      </div>
      <div class="topbar__actions">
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
            <button v-if="draft.publishedAvailable" type="button" @click="openPublished">The published menu</button>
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
      <input ref="fileInput" class="vh" type="file" accept=".zip,.json,.csv,.txt,application/zip,application/json,text/csv" tabindex="-1" aria-hidden="true" @change="onFile" />
    </header>

    <div v-if="!draft.ready" class="loading">Loading…</div>
    <StartScreen
      v-else-if="!doc || showStart"
      @example="openExample"
      @empty="openEmpty"
      @import="pickFile"
      @published="openPublished"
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
