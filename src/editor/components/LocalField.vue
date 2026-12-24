<script setup lang="ts">
// A text field that can differ per language. It edits the language chosen
// at the top of the editor and shows the default language as a hint.
import { computed, useId } from 'vue';
import { languageName } from '../../core/format';
import type { LocalText } from '../../core/schema';
import { draft, errorsFor, readLocal, writeLocal } from '../draft';
import FieldErrors from './FieldErrors.vue';

const props = defineProps<{
  label: string;
  path?: string;
  hint?: string;
  placeholder?: string;
  multiline?: boolean;
  required?: boolean;
  compact?: boolean;
}>();
const model = defineModel<LocalText | undefined>();
const id = useId();
const settings = computed(() => draft.doc!.settings);
const lang = computed(() => draft.editLang);
const isDefault = computed(() => lang.value === settings.value.defaultLanguage);
const multi = computed(() => settings.value.languages.length > 1);
// Only the default language is ever required, whichever one is being edited.
const errors = computed(() =>
  (props.path ? errorsFor(props.path) : []).map((e) =>
    e === 'is missing' && multi.value ? `is missing in ${languageName(settings.value.defaultLanguage)}` : e,
  ),
);
const fallback = computed(() => readLocal(model.value, settings.value.defaultLanguage));
const shared = computed(() => typeof model.value === 'string' && model.value !== '');

const value = computed({
  get: () => (typeof model.value === 'string' && !isDefault.value ? '' : readLocal(model.value, lang.value)),
  set: (text: string) => {
    const next = writeLocal(model.value, lang.value, text, settings.value);
    model.value = next === undefined && props.required ? '' : next;
  },
});
const nextLang = computed(() => {
  const all = settings.value.languages;
  return all[(all.indexOf(lang.value) + 1) % all.length] ?? lang.value;
});
function switchLang() {
  draft.editLang = nextLang.value;
}
const placeholder = computed(() => {
  if (!isDefault.value && fallback.value) return shared.value ? `${fallback.value} (same in all languages)` : fallback.value;
  return props.placeholder;
});
</script>

<template>
  <div class="field" :class="{ 'field--invalid': errors.length, 'field--compact': compact }">
    <label :for="id" class="field__label">
      {{ label }}
      <button
        v-if="multi"
        type="button"
        class="field__lang"
        :title="`Editing ${languageName(lang)}. Switch to ${languageName(nextLang)}`"
        :aria-label="`Editing ${languageName(lang)}. Switch to ${languageName(nextLang)}`"
        @click="switchLang"
      >
        {{ lang.toUpperCase() }}
      </button>
    </label>
    <textarea
      v-if="multiline"
      :id="id"
      v-model="value"
      rows="2"
      :lang="lang"
      :placeholder="placeholder"
      :aria-invalid="errors.length > 0 || undefined"
      :aria-describedby="errors.length ? `${id}-err` : undefined"
    />
    <input
      v-else
      :id="id"
      v-model="value"
      type="text"
      :lang="lang"
      :placeholder="placeholder"
      :aria-invalid="errors.length > 0 || undefined"
      :aria-describedby="errors.length ? `${id}-err` : undefined"
    />
    <p v-if="hint" class="field__hint">{{ hint }}</p>
    <FieldErrors :id="`${id}-err`" :errors="errors" />
  </div>
</template>
