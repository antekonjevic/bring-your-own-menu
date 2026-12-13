<script setup lang="ts">
import { computed, watch } from 'vue';
import { layouts } from '../../core/catalog';
import { labelsFor, localize } from '../../core/format';
import { ALLERGENS, type Item, type Menu, TAGS } from '../../core/schema';
import { resolveTheme } from '../../core/theme';
import { draft, errorsFor, pruneFiles } from '../draft';
import { uniqueId } from '../lib/ids';
import ImageField from './ImageField.vue';
import LocalField from './LocalField.vue';

const props = defineProps<{ item: Item; s: number; i: number; layout: string }>();
const emit = defineEmits<{ move: [to: number] }>();
const doc = computed(() => draft.doc as Menu);
const base = computed(() => `sections.${props.s}.items.${props.i}`);
const en = labelsFor('en');
const showsPhotos = computed(() => layouts[props.layout]?.photos ?? false);
const unavailable = computed(() => resolveTheme(doc.value.theme).unavailable);

// New items get a placeholder id; give them a readable one from the name.
watch(
  () => localize(props.item.name, doc.value.settings.defaultLanguage, doc.value.settings.defaultLanguage),
  (name) => {
    if (!name || !/^item(-\d+)?$/.test(props.item.id)) return;
    const taken = doc.value.sections.flatMap((s) => s.items.filter((it) => it !== props.item).map((it) => it.id));
    props.item.id = uniqueId(name, taken);
  },
);

function toggle<T extends string>(list: T[] | undefined, value: T, on: boolean): T[] | undefined {
  const next = (list ?? []).filter((v) => v !== value);
  if (on) next.push(value);
  return next.length ? next : undefined;
}
function setAllergen(a: (typeof ALLERGENS)[number], on: boolean) {
  const next = toggle(props.item.allergens, a, on);
  if (next) props.item.allergens = ALLERGENS.filter((x) => next.includes(x));
  else delete props.item.allergens;
}
function setTag(t: (typeof TAGS)[number], on: boolean) {
  const next = toggle(props.item.tags, t, on);
  if (next) props.item.tags = TAGS.filter((x) => next.includes(x));
  else delete props.item.tags;
}
function setAmount(p: number, raw: string) {
  const value = raw.trim() === '' ? Number.NaN : Number(raw.replace(',', '.'));
  (props.item.prices[p] as { amount: number | undefined }).amount = Number.isNaN(value) ? undefined : value;
}
function addPrice() {
  props.item.prices.push({ label: '', amount: undefined as unknown as number });
}
function removePrice(p: number) {
  props.item.prices.splice(p, 1);
}
const photo = computed({
  get: () => props.item.photo,
  set: (v: string | undefined) => {
    if (v) props.item.photo = v;
    else delete props.item.photo;
    void pruneFiles();
  },
});
const available = computed({
  get: () => props.item.available !== false,
  set: (on: boolean) => {
    if (on) delete props.item.available;
    else props.item.available = false;
  },
});
</script>

<template>
  <div class="item-editor">
    <LocalField v-model="item.name" label="Name" :path="`${base}.name`" required />
    <LocalField v-model="item.description" label="Description" :path="`${base}.description`" multiline />

    <fieldset class="prices-editor">
      <legend class="field__label">Prices</legend>
      <div v-for="(price, p) in item.prices" :key="p" class="price-row">
        <LocalField
          v-model="price.label"
          compact
          :label="item.prices.length > 1 ? `Size ${p + 1}` : 'Size (optional)'"
          :path="`${base}.prices.${p}.label`"
          placeholder="e.g. 0.5 l"
        />
        <div class="field field--compact" :class="{ 'field--invalid': errorsFor(`${base}.prices.${p}.amount`).length }">
          <label class="field__label" :for="`amount-${item.id}-${p}`">Price ({{ doc.settings.currency }})</label>
          <input
            :id="`amount-${item.id}-${p}`"
            type="text"
            inputmode="decimal"
            :value="price.amount ?? ''"
            placeholder="6.50"
            @input="setAmount(p, ($event.target as HTMLInputElement).value)"
          />
          <p v-for="e in errorsFor(`${base}.prices.${p}.amount`)" :key="e" class="field__error">{{ e }}</p>
        </div>
        <button type="button" class="btn btn--small btn--quiet" :aria-label="`Remove price ${p + 1}`" @click="removePrice(p)">
          Remove
        </button>
      </div>
      <button type="button" class="btn btn--small" @click="addPrice">
        {{ item.prices.length ? 'Add another size and price' : 'Add a price' }}
      </button>
    </fieldset>

    <ImageField
      v-model="photo"
      label="Photo"
      kind="photo"
      :name="item.id"
      :path="`${base}.photo`"
      :hint="showsPhotos ? 'Optional. Resized for you; each layout crops it from the centre.' : `Not shown: this section uses the ${layouts[layout]?.label} layout, which has no photos.`"
    />

    <fieldset class="checks">
      <legend class="field__label">Allergens</legend>
      <label v-for="a in ALLERGENS" :key="a" class="check">
        <input
          type="checkbox"
          :checked="item.allergens?.includes(a) ?? false"
          @change="setAllergen(a, ($event.target as HTMLInputElement).checked)"
        />
        {{ en.allergen[a] }}
      </label>
    </fieldset>

    <fieldset class="checks">
      <legend class="field__label">Tags</legend>
      <label v-for="t in TAGS" :key="t" class="check">
        <input type="checkbox" :checked="item.tags?.includes(t) ?? false" @change="setTag(t, ($event.target as HTMLInputElement).checked)" />
        {{ en.tag[t] }}
      </label>
    </fieldset>

    <div class="field-row field-row--end">
      <label class="check">
        <input v-model="available" type="checkbox" />
        Available
        <span class="muted">{{ unavailable === 'hide' ? '(unavailable items are hidden)' : '(unavailable items show “Sold out”)' }}</span>
      </label>
      <div v-if="doc.sections.length > 1" class="field field--compact">
        <label class="field__label" :for="`move-${item.id}`">Move to section</label>
        <select :id="`move-${item.id}`" :value="s" @change="emit('move', Number(($event.target as HTMLSelectElement).value))">
          <option v-for="(section, n) in doc.sections" :key="section.id" :value="n">
            {{ localize(section.title, doc.settings.defaultLanguage, doc.settings.defaultLanguage) || `Section ${n + 1}` }}
          </option>
        </select>
      </div>
    </div>
  </div>
</template>
