<script setup lang="ts">
import { computed, onUnmounted, ref, useId } from 'vue';
import { localize } from '../../core/format';
import type { Item, Menu } from '../../core/schema';
import { addFile, draft, errorsFor, fileSize, fileUrl, pruneFiles } from '../draft';
import { tell } from '../dialog';
import { formatBytes, processLogo, processPhoto, storageProblem, working } from '../lib/images';
import FieldErrors from './FieldErrors.vue';

const props = defineProps<{ label: string; kind: 'photo' | 'logo'; name: string; path: string; hint?: string }>();
const model = defineModel<string | undefined>();
const id = useId();
const input = ref<HTMLInputElement>();
const errors = computed(() => errorsFor(props.path));
/** What the image belongs to: "sections.0.items.2.photo" → that item. */
const owner = computed(() => {
  let node: unknown = draft.doc;
  for (const key of props.path.split('.').slice(0, -1)) node = (node as Record<string, unknown> | null | undefined)?.[key];
  return node as Item | Menu['venue'] | undefined;
});
const busy = computed(() => !!owner.value && working.has(owner.value));
let closed = false;
onUnmounted(() => (closed = true));
const url = computed(() => {
  void draft.filesVersion;
  return model.value ? fileUrl(model.value) : '';
});
const size = computed(() => {
  void draft.filesVersion;
  return fileSize(model.value);
});

async function hashOf(blob: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return [...new Uint8Array(digest).slice(0, 4)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function choose(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  (event.target as HTMLInputElement).value = '';
  const to = owner.value;
  const { kind, name } = props;
  if (!file || !to) return;
  // By the time the image is ready, this field may be closed and the item moved, deleted, or part of a draft that was replaced.
  const inMenu = () =>
    draft.doc && (to === draft.doc.venue || draft.doc.sections.some((s) => (s.items as unknown[]).includes(to)));
  const failed = async (title: string, why: string) => {
    const lang = draft.doc!.settings.defaultLanguage;
    await tell(closed ? `The ${kind} for “${localize(to.name, lang, lang) || 'Untitled item'}” was not added` : title, why);
  };
  working.add(to);
  try {
    const out = kind === 'logo' ? await processLogo(file) : await processPhoto(file);
    const dir = kind === 'logo' ? 'assets' : 'assets/items';
    const path = `${dir}/${name}-${await hashOf(out.blob)}.${out.ext}`;
    if (!inMenu()) return;
    try {
      await addFile(path, out.blob);
    } catch (error) {
      // Not kept for this visit only: the menu would come back later without it.
      await pruneFiles().catch(() => {});
      if (inMenu()) await failed('This image could not be saved', storageProblem(error));
      return;
    }
    // Set on the item itself: a closed field can no longer pass a value on.
    if (inMenu()) (to as Record<string, unknown>)[kind] = path;
    await pruneFiles();
  } catch (error) {
    if (!inMenu()) return;
    await failed('This image could not be used', error instanceof Error && error.message ? error.message : 'The browser could not process it. Try again, or use a JPEG or PNG.');
  } finally {
    working.delete(to);
  }
}

async function remove() {
  model.value = undefined;
  await pruneFiles();
}
</script>

<template>
  <div class="field image-field" :class="{ 'field--invalid': errors.length }">
    <span :id="`${id}-label`" class="field__label">{{ label }}</span>
    <div class="image-field__row">
      <div class="image-field__thumb" :class="`image-field__thumb--${kind}`">
        <img v-if="url" :src="url" alt="" />
        <span v-else class="image-field__none">{{ kind === 'logo' ? 'No logo' : 'No photo' }}</span>
      </div>
      <div class="image-field__actions">
        <input :id="id" ref="input" class="vh" type="file" accept="image/*" :aria-labelledby="`${id}-label`" @change="choose" />
        <button type="button" class="btn btn--small" :disabled="busy" @click="input?.click()">
          {{ busy ? 'Processing…' : model ? 'Replace' : kind === 'logo' ? 'Add logo' : 'Add photo' }}
        </button>
        <button v-if="model" type="button" class="btn btn--small btn--quiet" @click="remove">Remove</button>
        <span v-if="size" class="image-field__size">{{ formatBytes(size) }}</span>
      </div>
    </div>
    <p v-if="hint" class="field__hint">{{ hint }}</p>
    <FieldErrors :id="`${id}-err`" :errors="errors" />
  </div>
</template>
