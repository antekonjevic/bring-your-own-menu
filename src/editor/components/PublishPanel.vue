<script setup lang="ts">
import { computed, ref } from 'vue';
import { LIMITS } from '../../core/bundle';
import { SETUP_GUIDE } from '../../core/project';
import type { Menu } from '../../core/schema';
import { draft, fileSize, referencedPaths, validation } from '../draft';
import { ask, tell } from '../dialog';
import { formatBytes } from '../lib/images';
import { buildExport, download } from '../lib/io';
import { qrPng, qrSvg } from '../lib/qr';
import { normalizeSiteAddress, publishLinks, repositoryOfSite, siteOfEditor } from '../lib/site';

const doc = computed(() => draft.doc as Menu);
const problems = computed(() => (validation.value && !validation.value.ok ? validation.value.problems : []));
const size = computed(() => {
  void draft.filesVersion;
  let bytes = JSON.stringify(doc.value).length;
  for (const path of referencedPaths(doc.value)) bytes += fileSize(path);
  return bytes;
});
const tooBig = computed(() => size.value > LIMITS.bundleBytes);
const exported = ref(false);

// The owner's site. On their own site (one that publishes a menu) the editor
// knows it; on the project's site, or before the first publish, the owner types it.
const ownSite = computed(() => (draft.publishedAvailable ? siteOfEditor(location.href) : null));
const address = ref('');
const siteUrl = computed(() => normalizeSiteAddress(address.value) || ownSite.value || '');
const addressInvalid = computed(() => address.value.trim() !== '' && !normalizeSiteAddress(address.value));
// A custom domain says nothing about the repository, but this site's own address does.
const links = computed(() => {
  const repo = repositoryOfSite(siteUrl.value) ?? (ownSite.value ? repositoryOfSite(ownSite.value) : null);
  return repo ? publishLinks(repo) : null;
});

async function exportMenu() {
  const wifi = doc.value.venue.info?.wifi?.password;
  const answer = await ask(
    'Everything in the menu will be public',
    [
      'Your menu file goes into your public repository on GitHub, and everything in it is shown on your website: the texts, the photos' +
        (wifi ? ', and the Wi-Fi password' : '') +
        '.',
      'Earlier versions stay visible in the repository history, even after you upload a new one.',
    ],
    [
      { label: 'Cancel', value: 'cancel' },
      { label: 'Export menu.zip', value: 'export', primary: true },
    ],
  );
  if (answer !== 'export') return;
  const { bytes } = await buildExport(doc.value);
  if (bytes.byteLength > LIMITS.bundleBytes) {
    await tell('The menu is too large', `The bundle is ${formatBytes(bytes.byteLength)}; the limit is ${formatBytes(LIMITS.bundleBytes)}. Remove some photos and try again.`);
    return;
  }
  download(bytes, 'menu.zip', 'application/zip');
  exported.value = true;
}

// ── QR code ──────────────────────────────────────────────────────────────
// A sister project for owners who want a styled code; the plain one above is enough to print.
const STYLED_QR_URL = 'https://antekonjevic.github.io/browser-qr-code-generator/';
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
      <h2>Export</h2>
      <div v-if="problems.length" class="notice notice--error" role="status">
        <strong>Fix {{ problems.length === 1 ? 'this problem' : `these ${problems.length} problems` }} before exporting:</strong>
        <ul>
          <li v-for="p in problems.slice(0, 20)" :key="p.key + p.message">{{ p.where }}: {{ p.message }}.</li>
        </ul>
        <p v-if="problems.length > 20">…and {{ problems.length - 20 }} more.</p>
      </div>
      <p>
        Bundle size about <strong>{{ formatBytes(size) }}</strong> of {{ formatBytes(LIMITS.bundleBytes) }}.
        <span v-if="tooBig" class="field__error">Too large: remove some photos.</span>
      </p>
      <button type="button" class="btn btn--primary" :disabled="problems.length > 0 || tooBig" @click="exportMenu">Export menu.zip</button>

      <div v-if="exported" class="notice notice--ok" role="status">
        <strong>Saved menu.zip to your downloads. Now publish it:</strong>
        <ol>
          <li v-if="!ownSite">
            No copy of the project on GitHub yet? <a :href="SETUP_GUIDE" target="_blank" rel="noopener">Follow the setup guide</a>
            to fork it and turn on GitHub Pages first. It takes about 15 minutes.
          </li>
          <li>
            In your repository on GitHub, open the <code>menu</code> folder, choose <strong>Add file → Upload files</strong>, drop
            in <code>menu.zip</code> and click <strong>Commit changes</strong>.
            <a v-if="links" :href="links.upload" target="_blank" rel="noopener">Open the upload page</a>
          </li>
          <li>
            Open the <strong>Actions</strong> tab, click <strong>Publish menu</strong>, then <strong>Run workflow</strong>.
            <a v-if="links" :href="links.workflow" target="_blank" rel="noopener">Open the workflow</a>
          </li>
          <li>
            About two minutes later the run has a green tick and your menu is live<template v-if="siteUrl">
              at <a :href="siteUrl" target="_blank" rel="noopener">{{ siteUrl }}</a></template
            >. Guests who visited recently may see the old menu for up to 10 more minutes.
          </li>
        </ol>
        <p v-if="!links" class="field__hint">
          Type your site's address under <strong>Your menu's address</strong> below to get direct links to these pages.
        </p>
      </div>
    </section>

    <section class="card">
      <h2>QR code</h2>
      <p class="card__intro">
        The QR code holds your menu's address. Decide on the final address before printing: if you plan to use your own
        domain, set it up first and type it here.
      </p>
      <div class="field">
        <label class="field__label" for="site-address">Your menu's address</label>
        <input
          id="site-address"
          v-model="address"
          :placeholder="ownSite ?? 'your-user-name.github.io/your-repository'"
          autocomplete="off"
          inputmode="url"
          :aria-invalid="addressInvalid || undefined"
          aria-describedby="site-address-hint"
        />
        <p id="site-address-hint" class="field__hint">
          <template v-if="ownSite">Leave it empty to use this site's address. If you set up your own domain, type it here.</template>
          <template v-else>
            Where your menu is published: <code>your-user-name.github.io/your-repository</code>, or your own domain such as
            <code>menu.your-venue.com</code>.
          </template>
        </p>
        <p v-if="addressInvalid" class="field__error">This is not a web address. Type it like menu.your-venue.com.</p>
      </div>
      <template v-if="siteUrl">
        <p>Address in the code: <a :href="siteUrl" target="_blank" rel="noopener">{{ siteUrl }}</a></p>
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
      <p v-else class="notice">Type your menu's address above to get its QR code.</p>
    </section>
  </div>
</template>
