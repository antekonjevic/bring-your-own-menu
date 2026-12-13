<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import { addFile, draft, errorsFor, fileSize, fileUrl, pruneFiles } from '../draft';
import { tell } from '../dialog';
import { formatBytes, processLogo, processPhoto } from '../lib/images';
import FieldErrors from './FieldErrors.vue';

const props = defineProps<{ label: string; kind: 'photo' | 'logo'; name: string; path?: string; hint?: string }>();
const model = defineModel<string | undefined>();
const id = useId();
const busy = ref(false);
const input = ref<HTMLInputElement>();
const errors = computed(() => (props.path ? errorsFor(props.path) : []));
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
  if (!file) return;
  busy.value = true;
  try {
    const out = props.kind === 'logo' ? await processLogo(file) : await processPhoto(file);
    const dir = props.kind === 'logo' ? 'assets' : 'assets/items';
    const path = `${dir}/${props.name}-${await hashOf(out.blob)}.${out.ext}`;
    await addFile(path, out.blob);
    model.value = path;
    await pruneFiles();
  } catch (error) {
    await tell('This image could not be used', error instanceof Error ? error.message : String(error));
  } finally {
    busy.value = false;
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
