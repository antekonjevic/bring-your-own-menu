<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { LIMITS } from '../../core/bundle';
import { EXPORT_NAME, HOSTING_GUIDE } from '../../core/project';
import type { Menu } from '../../core/schema';
import { draft, fileSize, referencedPaths, validation } from '../draft';
import { tell } from '../dialog';
import { formatBytes, working } from '../lib/images';
import { buildExport, download, ImportProblem } from '../lib/io';
import { qrPng, qrSvg } from '../lib/qr';
import { normalizeSiteAddress, readSiteAddress } from '../lib/site';
import { EditorFileMissing, recoverEditor } from '../lib/stale';
import EnglishLabels from './EnglishLabels.vue';

const doc = computed(() => draft.doc as Menu);
const problems = computed(() => (validation.value && !validation.value.ok ? validation.value.problems : []));
const size = computed(() => {
  void draft.filesVersion;
  let bytes = JSON.stringify(doc.value).length;
  for (const path of referencedPaths(doc.value)) bytes += fileSize(path);
  return bytes;
});
const tooBig = computed(() => size.value > LIMITS.bundleBytes);
const exporting = ref(false);
const exported = ref(false);

// ── The menu's address ───────────────────────────────────────────────────
// Typed by the owner, since only they know where they host the menu. It is
// kept in the menu itself (settings.url), so it comes back with an import.
const address = ref(doc.value.settings.url ?? '');
const siteUrl = computed(() => doc.value.settings.url ?? '');
const addressProblem = computed(() => readSiteAddress(address.value).problem);
watch(address, (text) => {
  const url = normalizeSiteAddress(text);
  if (url) doc.value.settings.url = url;
  else delete doc.value.settings.url;
});
// Another menu was opened while this panel is showing.
watch(siteUrl, (url) => {
  if (url !== normalizeSiteAddress(address.value)) address.value = url;
});
// A menu from before file names were refused can hold an address that leads nowhere.
watch(
  siteUrl,
  (url) => {
    const checked = normalizeSiteAddress(url);
    if (!url || checked === url) return;
    if (checked) doc.value.settings.url = checked;
    else delete doc.value.settings.url;
  },
  { immediate: true },
);

async function exportSite() {
  exporting.value = true;
  try {
    const { bytes } = await buildExport(doc.value);
    if (bytes.byteLength > LIMITS.bundleBytes) {
      await tell('The menu is too large', `The website is ${formatBytes(bytes.byteLength)}; the limit is ${formatBytes(LIMITS.bundleBytes)}. Remove some photos and try again.`);
      return;
    }
    download(bytes, EXPORT_NAME, 'application/zip');
    exported.value = true;
  } catch (error) {
    if (error instanceof EditorFileMissing) return void (await recoverEditor(download));
    await tell(
      'The website could not be exported',
      error instanceof Error ? error.message : String(error),
      error instanceof ImportProblem ? error.details : [],
    );
  } finally {
    exporting.value = false;
  }
}

// ── QR code ──────────────────────────────────────────────────────────────
// A sister project for owners who want a styled code; the plain one above is enough to print.
const STYLED_QR_URL = 'https://qr-code-generator.konjevicante.com/';
const svg = computed(() => (siteUrl.value ? qrSvg(siteUrl.value) : ''));
const svgSrc = computed(() => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.value)}`);
function downloadSvg() {
  download(svg.value, 'menu-qr.svg', 'image/svg+xml');
}
async function downloadPng() {
  download(await qrPng(siteUrl.value), 'menu-qr.png', 'image/png');
}
</script>

<template>
  <div class="panel">
    <section class="card">
      <h2>Your menu's address</h2>
      <p class="card__intro">
        Where guests will find your menu, on the web hosting you choose. It goes into the QR code and into the exported
        pages, for search engines and link previews.
      </p>
      <div class="field">
        <label class="field__label" for="site-address">Your menu's address</label>
        <input
          id="site-address"
          v-model="address"
          placeholder="menu.your-venue.com"
          autocomplete="off"
          inputmode="url"
          :aria-invalid="addressProblem ? true : undefined"
          :aria-describedby="addressProblem ? 'site-address-problem site-address-hint' : 'site-address-hint'"
        />
        <p id="site-address-hint" class="field__hint">
          For example <code>menu.your-venue.com</code> or <code>your-venue.com/menu</code>. Do not know it yet? Leave it
          empty, export, and come back once your menu is online.
        </p>
        <p v-if="addressProblem" id="site-address-problem" class="field__error">{{ addressProblem }}</p>
      </div>
    </section>

    <section class="card">
      <h2>Export</h2>
      <p class="card__intro">
        You get one file, <code>{{ EXPORT_NAME }}</code>: your menu as a finished website, ready for any web hosting.
      </p>
      <div v-if="problems.length" class="notice notice--error" role="status">
        <strong>Fix {{ problems.length === 1 ? 'this problem' : `these ${problems.length} problems` }} before exporting:</strong>
        <ul>
          <li v-for="p in problems.slice(0, 20)" :key="p.key + p.message">{{ p.where }}: {{ p.message }}.</li>
        </ul>
        <p v-if="problems.length > 20">…and {{ problems.length - 20 }} more.</p>
      </div>
      <p>
        Size about <strong>{{ formatBytes(size) }}</strong> of {{ formatBytes(LIMITS.bundleBytes) }}.
        <span v-if="tooBig" class="field__error">Too large: remove some photos.</span>
      </p>
      <EnglishLabels />
      <p v-if="working.size" class="notice" role="status">A photo is still being processed. You can export as soon as it is ready.</p>
      <button type="button" class="btn btn--primary" :disabled="problems.length > 0 || tooBig || exporting || working.size > 0" @click="exportSite">
        Export website
      </button>

      <div v-if="exported" class="notice notice--ok" role="status">
        <strong>Saved {{ EXPORT_NAME }} to your downloads. Now put it online:</strong>
        <ol>
          <li>
            Upload it to your web hosting. Some hosts take the zip file as it is; for others, unzip it and upload
            everything inside. <a :href="HOSTING_GUIDE" target="_blank" rel="noopener">How to put it online</a>
          </li>
          <li>
            Open your menu's address<template v-if="siteUrl">,
              <a :href="siteUrl" target="_blank" rel="noopener">{{ siteUrl }}</a
              >,</template
            >
            on your phone and check it.
          </li>
          <li>
            Keep the file. It is also your backup: <strong>Open… → Import a file</strong> opens it in this editor again,
            on any device.
          </li>
        </ol>
        <p class="field__hint">Everything in the file is public once it is online, like the menu itself.</p>
      </div>
    </section>

    <section class="card">
      <h2>QR code</h2>
      <p class="card__intro">
        The QR code holds your menu's address. Decide on the final address before printing: if you plan to use your own
        domain, set it up first.
      </p>
      <template v-if="siteUrl">
        <p>Address in the code: <a :href="siteUrl" target="_blank" rel="noopener">{{ siteUrl }}</a></p>
        <p class="field__hint">This is exactly what guests' phones will open. Open it yourself before you print the code.</p>
        <img class="qr" :src="svgSrc" :alt="`QR code for ${siteUrl}`" width="200" height="200" />
        <p class="inline">
          <button type="button" class="btn" @click="downloadSvg">Download SVG (for print)</button>
          <button type="button" class="btn" @click="downloadPng">Download PNG</button>
        </p>
        <p class="field__hint">Print it at least 2.5 cm (1 inch) wide, and scan the printed copy with two phones before using it.</p>
        <p class="field__hint">
          Want a styled code, with your colours, a logo or a frame? Try
          <a :href="STYLED_QR_URL" target="_blank" rel="noopener">Browser QR Code Generator</a>, a free open-source tool
          that also runs entirely in your browser. Paste the address shown above into it.
        </p>
      </template>
      <p v-else class="notice">
        {{ addressProblem ? "Correct your menu's address above to get its QR code." : "Type your menu's address above to get its QR code." }}
      </p>
    </section>
  </div>
</template>
