<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { languageName } from '../../core/format';
import type { Menu } from '../../core/schema';
import { draft, fileUrl, plain, referencedPaths } from '../draft';

const frame = ref<HTMLIFrameElement>();
const lang = ref(draft.doc?.settings.defaultLanguage ?? 'en');
const languages = computed(() => draft.doc?.settings.languages ?? []);
let timer: ReturnType<typeof setTimeout> | undefined;

function send() {
  const doc = draft.doc;
  const win = frame.value?.contentWindow;
  if (!doc || !win) return;
  const assets: Record<string, string> = {};
  for (const path of referencedPaths(doc)) assets[path] = fileUrl(path);
  if (!languages.value.includes(lang.value)) lang.value = doc.settings.defaultLanguage;
  win.postMessage({ type: 'render', menu: plain(doc) as Menu, lang: lang.value, assets }, location.origin);
}
function schedule() {
  clearTimeout(timer);
  timer = setTimeout(send, 120);
}

watch(() => [draft.doc, draft.filesVersion, lang.value], schedule, { deep: true });
// Follow the language being edited.
watch(() => draft.editLang, (l) => (lang.value = l));

function onMessage(event: MessageEvent) {
  if (event.origin !== location.origin || event.source !== frame.value?.contentWindow) return;
  if (event.data?.type === 'preview-ready') send();
  if (event.data?.type === 'preview-lang') lang.value = event.data.lang;
}
onMounted(() => window.addEventListener('message', onMessage));
onBeforeUnmount(() => window.removeEventListener('message', onMessage));
</script>

<template>
  <div class="preview">
    <div class="preview__bar">
      <span class="preview__title">Preview</span>
      <div v-if="languages.length > 1" class="segmented" role="group" aria-label="Preview language">
        <button
          v-for="l in languages"
          :key="l"
          type="button"
          :aria-pressed="l === lang"
          :title="languageName(l)"
          @click="lang = l"
        >
          {{ l.toUpperCase() }}
        </button>
      </div>
    </div>
    <div class="phone">
      <iframe ref="frame" src="preview.html" title="Preview of the menu on a phone" @load="send" />
    </div>
    <p class="preview__note">This is what guests see on a phone. It uses the same design as your published menu.</p>
  </div>
</template>
