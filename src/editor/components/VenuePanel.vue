<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue';
import { languageName } from '../../core/format';
import type { Menu } from '../../core/schema';
import { draft, errorsFor } from '../draft';
import { ask } from '../dialog';
import { collapseToSingleLanguage, countMissingDefault, countTexts, removeLanguage, setDefaultLanguage } from '../lib/slots';
import EnglishLabels from './EnglishLabels.vue';
import ImageField from './ImageField.vue';
import LocalField from './LocalField.vue';
import TextField from './TextField.vue';

const doc = computed(() => draft.doc as Menu);
watchEffect(() => {
  if (draft.doc && !draft.doc.venue.info) draft.doc.venue.info = {};
});
const info = computed(() => doc.value.venue.info ?? {});

const COMMON = ['en', 'hr', 'de', 'it', 'fr', 'es', 'sl', 'sr', 'bs', 'hu', 'cs', 'sk', 'pl', 'nl', 'pt', 'sv', 'da', 'nb', 'fi', 'el', 'tr', 'ru', 'uk'];
const CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF', 'BAM', 'RSD', 'HUF', 'CZK', 'PLN', 'RON', 'BGN', 'SEK', 'NOK', 'DKK', 'TRY', 'AUD', 'CAD'];
const newLang = ref('');
const otherLang = ref('');
const available = computed(() => COMMON.filter((l) => !doc.value.settings.languages.includes(l)));

function addLanguage(code: string) {
  const lang = code.trim().toLowerCase();
  if (!lang || doc.value.settings.languages.includes(lang)) return;
  doc.value.settings.languages.push(lang);
  newLang.value = '';
  otherLang.value = '';
}
function makeDefault(lang: string) {
  setDefaultLanguage(doc.value, lang);
  draft.editLang = lang;
}
const missingDefault = computed(() => countMissingDefault(doc.value));
async function dropLanguage(lang: string) {
  const count = countTexts(doc.value, lang);
  if (count) {
    const answer = await ask(
      `Remove ${languageName(lang)}?`,
      `${count} text${count === 1 ? '' : 's'} in ${languageName(lang)} will be deleted. This cannot be undone.`,
      [
        { label: 'Cancel', value: 'cancel' },
        { label: `Remove ${languageName(lang)}`, value: 'remove', primary: true },
      ],
    );
    if (answer !== 'remove') return;
  }
  removeLanguage(doc.value, lang);
  collapseToSingleLanguage(doc.value);
  if (draft.editLang === lang) draft.editLang = doc.value.settings.defaultLanguage;
}
const wifi = computed({
  get: () => info.value.wifi?.network,
  set: (network: string | undefined) => {
    if (network) info.value.wifi = { ...info.value.wifi, network };
    else delete info.value.wifi;
  },
});
const wifiPassword = computed({
  get: () => info.value.wifi?.password,
  set: (password: string | undefined) => {
    if (!info.value.wifi) return;
    if (password) info.value.wifi.password = password;
    else delete info.value.wifi.password;
  },
});
const currencyIsCustom = computed(() => !CURRENCIES.includes(doc.value.settings.currency));
</script>

<template>
  <div class="panel">
    <section class="card">
      <h2>Venue</h2>
      <LocalField v-model="doc.venue.name" label="Venue name" path="venue.name" required />
      <LocalField v-model="doc.venue.tagline" label="Tagline" path="venue.tagline" placeholder="Tapas & wine bar" />
      <ImageField
        v-model="doc.venue.logo"
        label="Logo"
        kind="logo"
        name="logo"
        path="venue.logo"
        hint="Optional. Shown instead of the name at the top. SVG or PNG; PNGs are resized for you."
      />
    </section>

    <section class="card">
      <h2>Venue information</h2>
      <p class="card__intro">Optional. Shown in a panel under the name.</p>
      <LocalField v-model="info.address" label="Address" path="venue.info.address" />
      <LocalField v-model="info.hours" label="Opening hours" path="venue.info.hours" multiline placeholder="Daily 08–24" />
      <TextField v-model="info.phone" label="Phone" path="venue.info.phone" type="tel" />
      <div class="field-row">
        <TextField v-model="wifi" label="Wi-Fi network" path="venue.info.wifi.network" />
        <TextField v-if="info.wifi" v-model="wifiPassword" label="Wi-Fi password" path="venue.info.wifi.password" />
      </div>
      <p v-if="info.wifi" class="notice notice--warn">
        The Wi-Fi password will be public: anyone who opens your menu's address can read it, not only guests at a table.
      </p>
    </section>

    <section class="card">
      <h2>Languages</h2>
      <p class="card__intro">
        Each language gets its own page. Guests are sent to their own language on their first visit, if you have it.
      </p>
      <ul class="lang-list">
        <li v-for="lang in doc.settings.languages" :key="lang">
          <label class="radio">
            <input type="radio" name="default-lang" :value="lang" :checked="lang === doc.settings.defaultLanguage" @change="makeDefault(lang)" />
            {{ languageName(lang) }} <span class="muted">({{ lang }})</span>
            <span v-if="lang === doc.settings.defaultLanguage" class="pill">Default</span>
          </label>
          <button
            v-if="lang !== doc.settings.defaultLanguage"
            type="button"
            class="btn btn--small btn--quiet"
            :aria-label="`Remove ${languageName(lang)}`"
            @click="dropLanguage(lang)"
          >
            Remove
          </button>
        </li>
      </ul>
      <EnglishLabels />
      <p class="field__hint">The default language is shown at the main address, and wherever a translation is missing.</p>
      <p v-if="missingDefault" class="notice notice--warn">
        {{ missingDefault }} text{{ missingDefault === 1 ? ' has' : 's have' }} no {{ languageName(doc.settings.defaultLanguage) }} version yet.
        Nothing was deleted: until you add one, guests see the text in another language. Names and titles are needed
        before you can export. You can fill them in here and under Translations.
      </p>
      <div class="field-row">
        <div class="field">
          <label for="add-lang" class="field__label">Add a language</label>
          <select id="add-lang" v-model="newLang" @change="addLanguage(newLang)">
            <option value="">Choose…</option>
            <option v-for="l in available" :key="l" :value="l">{{ languageName(l) }} ({{ l }})</option>
          </select>
        </div>
        <div class="field">
          <label for="other-lang" class="field__label">Other language code</label>
          <div class="inline">
            <input id="other-lang" v-model="otherLang" placeholder="e.g. ja" @keydown.enter.prevent="addLanguage(otherLang)" />
            <button type="button" class="btn btn--small" @click="addLanguage(otherLang)">Add</button>
          </div>
        </div>
      </div>
      <p v-for="e in errorsFor('settings.languages')" :key="e" class="field__error">{{ e }}</p>
    </section>

    <section class="card">
      <h2>Prices</h2>
      <div class="field-row">
        <div class="field">
          <label for="currency" class="field__label">Currency</label>
          <select id="currency" v-model="doc.settings.currency">
            <option v-for="c in CURRENCIES" :key="c" :value="c">{{ c }}</option>
            <option v-if="currencyIsCustom" :value="doc.settings.currency">{{ doc.settings.currency }}</option>
          </select>
        </div>
        <TextField
          :model-value="currencyIsCustom ? doc.settings.currency : ''"
          label="Other currency code"
          path="settings.currency"
          placeholder="e.g. JPY"
          @update:model-value="(v) => (doc.settings.currency = (v ?? 'EUR').toUpperCase())"
        />
      </div>
    </section>

    <section class="card">
      <h2>Footer</h2>
      <LocalField v-model="doc.footer" label="Footer note" path="footer" multiline placeholder="All prices include VAT." />
    </section>

    <section class="card">
      <h2>Status</h2>
      <label class="check">
        <input
          type="checkbox"
          :checked="doc.settings.status === 'paused'"
          @change="doc.settings.status = ($event.target as HTMLInputElement).checked ? 'paused' : 'live'"
        />
        Pause the menu
      </label>
      <p class="field__hint">
        For seasonal closures. Guests who scan the QR code see "The menu is temporarily unavailable", with your name and
        information. Your menu is kept; untick this and publish again to bring it back.
      </p>
    </section>
  </div>
</template>
