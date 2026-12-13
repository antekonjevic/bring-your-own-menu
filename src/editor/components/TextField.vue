<script setup lang="ts">
import { computed, useId } from 'vue';
import { errorsFor } from '../draft';
import FieldErrors from './FieldErrors.vue';

const props = defineProps<{
  label: string;
  path?: string;
  hint?: string;
  placeholder?: string;
  multiline?: boolean;
  type?: string;
  autocomplete?: string;
}>();
const model = defineModel<string | undefined>();
const id = useId();
const errors = computed(() => (props.path ? errorsFor(props.path) : []));
const value = computed({
  get: () => model.value ?? '',
  set: (v: string) => (model.value = v === '' ? undefined : v),
});
</script>

<template>
  <div class="field" :class="{ 'field--invalid': errors.length }">
    <label :for="id" class="field__label">{{ label }}</label>
    <textarea
      v-if="multiline"
      :id="id"
      v-model="value"
      rows="2"
      :placeholder="placeholder"
      :aria-invalid="errors.length > 0 || undefined"
      :aria-describedby="errors.length ? `${id}-err` : hint ? `${id}-hint` : undefined"
    />
    <input
      v-else
      :id="id"
      v-model="value"
      :type="type ?? 'text'"
      :placeholder="placeholder"
      :autocomplete="autocomplete ?? 'off'"
      :aria-invalid="errors.length > 0 || undefined"
      :aria-describedby="errors.length ? `${id}-err` : hint ? `${id}-hint` : undefined"
    />
    <p v-if="hint" :id="`${id}-hint`" class="field__hint">{{ hint }}</p>
    <FieldErrors :id="`${id}-err`" :errors="errors" />
  </div>
</template>
