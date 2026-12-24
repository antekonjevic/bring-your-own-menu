<script setup lang="ts">
// One price. While the owner types, the field keeps their text exactly and
// stores what it means; after they leave, it shows the stored amount.
import { computed, ref, watch } from 'vue';
import { currencyDecimals, priceDecimals } from '../../core/format';
import type { Price } from '../../core/schema';
import { errorsFor } from '../draft';
import { parsePrice } from '../lib/price';
import FieldErrors from './FieldErrors.vue';

const props = defineProps<{ price: Price; id: string; path: string; currency: string }>();

const digits = computed(() => currencyDecimals(props.currency));
function show(amount: unknown): string {
  return typeof amount === 'number' ? amount.toFixed(priceDecimals(amount, props.currency)) : '';
}

/** What was typed, until it is a price and the field is left. */
const typed = ref<string>();
let stored: number | undefined;
function onInput(event: Event) {
  typed.value = (event.target as HTMLInputElement).value;
  stored = parsePrice(typed.value, digits.value);
  (props.price as { amount: number | undefined }).amount = stored;
}
function onBlur(event: Event) {
  // Switching to another window also sends blur, but the owner is still in the field.
  if (document.activeElement === event.target) return;
  if (stored !== undefined) typed.value = undefined;
}
// The amount was changed from somewhere else: the typed text is out of date.
watch(
  () => props.price.amount,
  (amount) => {
    if (amount !== stored) typed.value = undefined;
  },
);

const errors = computed(() => {
  const found = errorsFor(props.path);
  if (!found.length || !typed.value?.trim() || stored !== undefined) return found;
  return [`this is not a clear price. Write only the number, such as ${show(6.5)} or ${show(1200)}`];
});
</script>

<template>
  <div class="field field--compact" :class="{ 'field--invalid': errors.length }">
    <label class="field__label" :for="id">Price ({{ currency }})</label>
    <input
      :id="id"
      type="text"
      inputmode="decimal"
      autocomplete="off"
      :value="typed ?? show(price.amount)"
      placeholder="6.50"
      :aria-invalid="errors.length > 0 || undefined"
      :aria-describedby="errors.length ? `${id}-err` : undefined"
      @input="onInput"
      @blur="onBlur"
    />
    <FieldErrors :id="`${id}-err`" :errors="errors" />
  </div>
</template>
