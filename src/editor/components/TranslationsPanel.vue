<script setup lang="ts">
// The default-language text next to one translation at a time, so the table
// stays two columns however many languages the menu has. Missing translations
// are flagged; guests see the default language in their place.
import { computed, ref, watch } from 'vue';
import { languageName } from '../../core/format';
import type { Menu } from '../../core/schema';
import { draft, readLocal, writeLocal } from '../draft';
import { textSlots } from '../lib/slots';

const doc = computed(() => draft.doc as Menu);
const settings = computed(() => doc.value.settings);
const others = computed(() => settings.value.languages.filter((l) => l !== settings.value.defaultLanguage));
const onlyMissing = ref(false);

// Follow the language picked at the top of the editor, unless that is the default.
const target = ref(others.value.includes(draft.editLang) ? draft.editLang : (others.value[0] ?? ''));
watch(others, (list) => {
  if (!list.includes(target.value)) target.value = list[0] ?? '';
});
watch(
  () => draft.editLang,
  (lang) => {
    if (others.value.includes(lang)) target.value = lang;
  },
);

// The row being edited stays in the table until the owner leaves it, even when
// its text is no longer missing or was emptied to type it again.
const editing = ref('');
function leaveRow(event: FocusEvent) {
  const row = event.currentTarget as HTMLElement;
  // Switching to another window also sends focusout, but the owner is still in the row.
  if (row.contains(event.relatedTarget as Node | null) || row.contains(document.activeElement)) return;
  editing.value = '';
}
watch([onlyMissing, target], () => (editing.value = ''));

const allSlots = computed(() => textSlots(doc.value));
const filled = (slot: (typeof allSlots.value)[number]) => slot.get() !== undefined && slot.get() !== '';
const slots = computed(() => allSlots.value.filter(filled));
const isShared = (slot: { get: () => unknown }) => typeof slot.get() === 'string';
const missing = (slot: (typeof slots.value)[number], lang: string) => !isShared(slot) && !readLocal(slot.get(), lang).trim();
const missingIn = (lang: string) => slots.value.filter((slot) => missing(slot, lang)).length;
const missingCount = computed(() => missingIn(target.value));
const missingTotal = computed(() => others.value.reduce((n, l) => n + missingIn(l), 0));
const visible = computed(() =>
  allSlots.value.filter((s) => s.key === editing.value || (filled(s) && (!onlyMissing.value || missing(s, target.value)))),
);

function value(slot: (typeof slots.value)[number], lang: string) {
  return isShared(slot) && lang !== settings.value.defaultLanguage ? '' : readLocal(slot.get(), lang);
}
function update(slot: (typeof slots.value)[number], lang: string, text: string) {
  slot.set(writeLocal(slot.get(), lang, text, settings.value) ?? (slot.key.endsWith('name') || slot.key.endsWith('title') ? '' : undefined));
}
function separate(slot: (typeof slots.value)[number]) {
  const v = slot.get();
  if (typeof v === 'string') slot.set({ [settings.value.defaultLanguage]: v });
}
</script>

<template>
  <div class="panel">
    <p v-if="!others.length" class="notice">
      This menu has one language. Add languages under Venue → Languages to translate it.
    </p>
    <template v-else>
      <div class="translations__bar">
        <div class="field field--inline">
          <label for="target-lang" class="field__label">Translate into</label>
          <select id="target-lang" v-model="target">
            <option v-for="l in others" :key="l" :value="l">
              {{ languageName(l) }}{{ missingIn(l) ? ` (${missingIn(l)} missing)` : '' }}
            </option>
          </select>
        </div>
        <label class="check"><input v-model="onlyMissing" type="checkbox" /> Show only missing</label>
      </div>
      <p class="panel__intro">
        <strong>{{ missingCount }}</strong> missing in {{ languageName(target) }}<template v-if="others.length > 1">,
        {{ missingTotal }} across all languages</template>. Guests see the {{ languageName(settings.defaultLanguage) }}
        text wherever one is missing.
      </p>
      <p v-if="onlyMissing && !visible.length" class="notice">Everything is translated into {{ languageName(target) }}.</p>
      <div v-else class="table-wrap">
        <table class="translations">
          <thead>
            <tr>
              <th scope="col">Text</th>
              <th scope="col">{{ languageName(settings.defaultLanguage) }} <span class="pill">Default</span></th>
              <th scope="col">{{ languageName(target) }}</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="(slot, n) in visible" :key="slot.key">
              <tr v-if="n === 0 || visible[n - 1]!.group !== slot.group" class="translations__group">
                <th colspan="3" scope="rowgroup">{{ slot.group }}</th>
              </tr>
              <tr @focusin="editing = slot.key" @focusout="leaveRow">
                <th scope="row" class="translations__label">{{ slot.label }}</th>
                <td>
                  <textarea
                    :value="value(slot, settings.defaultLanguage)"
                    :rows="slot.multiline ? 2 : 1"
                    :lang="settings.defaultLanguage"
                    :aria-label="`${slot.label}, ${languageName(settings.defaultLanguage)}`"
                    @input="update(slot, settings.defaultLanguage, ($event.target as HTMLTextAreaElement).value)"
                  />
                </td>
                <td v-if="isShared(slot)" class="translations__shared">
                  Same in all languages.
                  <button type="button" class="link" @click="separate(slot)">Translate this</button>
                </td>
                <td v-else :class="{ 'translations__missing': missing(slot, target) }">
                  <textarea
                    :value="value(slot, target)"
                    :rows="slot.multiline ? 2 : 1"
                    :lang="target"
                    :placeholder="missing(slot, target) ? 'Missing' : ''"
                    :aria-label="`${slot.label}, ${languageName(target)}${missing(slot, target) ? ', missing' : ''}`"
                    @input="update(slot, target, ($event.target as HTMLTextAreaElement).value)"
                  />
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>
