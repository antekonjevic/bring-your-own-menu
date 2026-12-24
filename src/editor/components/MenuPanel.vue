<script setup lang="ts">
import { computed, reactive, watch } from 'vue';
import { layouts } from '../../core/catalog';
import { formatPrice, localize } from '../../core/format';
import type { Item, Menu, Section } from '../../core/schema';
import { resolveTheme } from '../../core/theme';
import { draft, fileUrl, pruneFiles, uid, validation } from '../draft';
import { ask } from '../dialog';
import { focusLater, keepFocus } from '../lib/focus';
import { uniqueId } from '../lib/ids';
import ItemEditor from './ItemEditor.vue';
import LocalField from './LocalField.vue';

const doc = computed(() => draft.doc as Menu);
const def = computed(() => doc.value.settings.defaultLanguage);
const theme = computed(() => resolveTheme(doc.value.theme));
const open = reactive(new Set<number>());
const t = (text: Parameters<typeof localize>[0]) => localize(text, draft.editLang, def.value);

const allIds = () => doc.value.sections.flatMap((s) => s.items.map((i) => i.id));
const problemCount = (prefix: string) => {
  const v = validation.value;
  return v && !v.ok ? v.problems.filter((p) => p.key === prefix || p.key.startsWith(`${prefix}.`)).length : 0;
};

function move<T>(event: Event, list: T[], from: number, to: number) {
  if (to < 0 || to >= list.length) return;
  const [x] = list.splice(from, 1);
  list.splice(to, 0, x!);
  void keepFocus(event);
}

function addSection() {
  const id = uniqueId('section', doc.value.sections.map((s) => s.id), 'section');
  const section: Section = { id, title: '', items: [] };
  doc.value.sections.push(section);
  open.add(uid(doc.value.sections[doc.value.sections.length - 1]!));
  void focusLater(`[data-section="${id}"] :is(input, textarea)`);
}
function addItem(section: Section) {
  const id = uniqueId('item', allIds());
  section.items.push({ id, name: '', prices: [{ amount: undefined as unknown as number }] });
  open.add(uid(section.items[section.items.length - 1]!));
  void focusLater(`[data-item="${id}"] :is(input, textarea)`);
}
async function removeSection(s: number) {
  const section = doc.value.sections[s]!;
  if (section.items.length) {
    const answer = await ask(
      'Delete this section?',
      `“${t(section.title) || 'Untitled'}” and its ${section.items.length} item(s) will be deleted.`,
      [
        { label: 'Cancel', value: 'cancel' },
        { label: 'Delete section', value: 'delete', primary: true },
      ],
    );
    if (answer !== 'delete') return;
  }
  doc.value.sections.splice(s, 1);
  const next = doc.value.sections[s] ?? doc.value.sections[s - 1];
  await focusLater(`[data-section="${next?.id}"] .disclosure`, '[data-add-section]');
  await pruneFiles();
}
const hasContent = (item: Item) =>
  [item.name, item.description, ...item.prices.map((p) => p.label)].some((text) => t(text).trim()) ||
  item.prices.some((p) => p.amount !== undefined) ||
  Boolean(item.photo || item.allergens?.length || item.tags?.length || item.available === false);
async function removeItem(section: Section, i: number) {
  const item = section.items[i]!;
  if (hasContent(item)) {
    const answer = await ask('Delete this item?', `“${t(item.name) || 'Untitled'}” will be deleted.`, [
      { label: 'Cancel', value: 'cancel' },
      { label: 'Delete item', value: 'delete', primary: true },
    ]);
    if (answer !== 'delete') return;
  }
  section.items.splice(i, 1);
  const next = section.items[i] ?? section.items[i - 1];
  await focusLater(`[data-item="${next?.id}"] .disclosure`, `[data-section="${section.id}"] [data-add-item]`);
  await pruneFiles();
}
function moveToSection(from: number, i: number, to: number) {
  if (to === from) return;
  const [item] = doc.value.sections[from]!.items.splice(i, 1);
  doc.value.sections[to]!.items.push(item!);
  void focusLater(`[data-item="${item!.id}"] .disclosure`);
}
function toggle(key: number) {
  if (open.has(key)) open.delete(key);
  else open.add(key);
}
function priceSummary(item: Item): string {
  return item.prices
    .filter((p) => typeof p.amount === 'number')
    .map((p) => `${p.label ? `${t(p.label)} ` : ''}${formatPrice(p.amount, doc.value.settings.currency, def.value, theme.value.currencyDisplay)}`)
    .join(' · ');
}
function sectionLayout(section: Section) {
  return section.layout && layouts[section.layout] ? section.layout : theme.value.layout;
}

// Placeholder section ids become readable once the section has a title.
watch(
  () => doc.value.sections.map((s) => localize(s.title, def.value, def.value)),
  (titles) => {
    doc.value.sections.forEach((s, n) => {
      if (titles[n] && /^section(-\d+)?$/.test(s.id)) {
        s.id = uniqueId(titles[n]!, doc.value.sections.filter((x) => x !== s).map((x) => x.id), 'section');
      }
    });
  },
);
</script>

<template>
  <div class="panel">
    <p class="panel__intro">Sections are the parts of your menu, such as Starters or Wine. Open an item to edit it.</p>
    <section
      v-for="(section, s) in doc.sections"
      :key="uid(section)"
      class="card section-card"
      :data-section="section.id"
    >
      <div class="section-card__head">
        <button
          type="button"
          class="disclosure"
          :aria-expanded="open.has(uid(section))"
          @click="toggle(uid(section))"
        >
          <span class="disclosure__title">{{ t(section.title) || 'Untitled section' }}</span>
          <span class="muted">{{ section.items.length }} item{{ section.items.length === 1 ? '' : 's' }}</span>
          <span v-if="problemCount(`sections.${s}`)" class="pill pill--error">{{ problemCount(`sections.${s}`) }} to fix</span>
        </button>
        <div class="reorder">
          <button type="button" class="icon-btn" :disabled="s === 0" :aria-label="`Move section ${s + 1} up`" @click="move($event, doc.sections, s, s - 1)">↑</button>
          <button type="button" class="icon-btn" :disabled="s === doc.sections.length - 1" :aria-label="`Move section ${s + 1} down`" @click="move($event, doc.sections, s, s + 1)">↓</button>
          <button type="button" class="icon-btn" :aria-label="`Delete section ${s + 1}`" @click="removeSection(s)">✕</button>
        </div>
      </div>

      <div v-if="open.has(uid(section))" class="section-card__body">
        <LocalField v-model="section.title" label="Section title" :path="`sections.${s}.title`" required />
        <LocalField v-model="section.description" label="Section description" :path="`sections.${s}.description`" placeholder="e.g. Served from 12:00" />
        <div class="field">
          <label class="field__label" :for="`layout-${section.id}`">Layout for this section</label>
          <select
            :id="`layout-${section.id}`"
            :value="section.layout ?? ''"
            @change="(e) => { const v = (e.target as HTMLSelectElement).value; if (v) section.layout = v; else delete section.layout; }"
          >
            <option value="">Same as the menu ({{ layouts[theme.layout]?.label }})</option>
            <option v-for="(l, id) in layouts" :key="id" :value="id">{{ l.label }}</option>
          </select>
        </div>
      </div>

      <ol class="item-list">
        <li v-for="(item, i) in section.items" :key="uid(item)" class="item-row" :data-item="item.id">
          <div class="item-row__head">
            <button type="button" class="disclosure" :aria-expanded="open.has(uid(item))" @click="toggle(uid(item))">
              <img v-if="item.photo" class="item-row__thumb" :src="(void draft.filesVersion, fileUrl(item.photo))" alt="" />
              <span class="disclosure__title" :class="{ muted: item.available === false }">{{ t(item.name) || 'Untitled item' }}</span>
              <span class="muted item-row__price">{{ priceSummary(item) }}</span>
              <span v-if="item.available === false" class="pill">Unavailable</span>
              <span v-if="problemCount(`sections.${s}.items.${i}`)" class="pill pill--error">To fix</span>
            </button>
            <div class="reorder">
              <button type="button" class="icon-btn" :disabled="i === 0" :aria-label="`Move ${t(item.name) || 'item'} up`" @click="move($event, section.items, i, i - 1)">↑</button>
              <button type="button" class="icon-btn" :disabled="i === section.items.length - 1" :aria-label="`Move ${t(item.name) || 'item'} down`" @click="move($event, section.items, i, i + 1)">↓</button>
              <button type="button" class="icon-btn" :aria-label="`Delete ${t(item.name) || 'item'}`" @click="removeItem(section, i)">✕</button>
            </div>
          </div>
          <ItemEditor
            v-if="open.has(uid(item))"
            :item="item"
            :s="s"
            :i="i"
            :layout="sectionLayout(section)"
            @move="(to) => moveToSection(s, i, to)"
          />
        </li>
      </ol>
      <button type="button" class="btn btn--small" data-add-item @click="addItem(section)">Add item</button>
    </section>
    <button type="button" class="btn" data-add-section @click="addSection">Add section</button>
  </div>
</template>
