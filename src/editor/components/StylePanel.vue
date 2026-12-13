<script setup lang="ts">
// Styling in three levels: pick a style, make it yours, fine-tune.
import { computed, watchEffect } from 'vue';
import { type ColorRole, COLOR_ROLES, fonts, layouts, presets } from '../../core/catalog';
import { localize } from '../../core/format';
import type { Menu, Theme } from '../../core/schema';
import { checkContrast, resolveTheme } from '../../core/theme';
import { draft } from '../draft';
import ImageField from './ImageField.vue';

const doc = computed(() => draft.doc as Menu);
watchEffect(() => {
  if (draft.doc && !draft.doc.theme) draft.doc.theme = {};
});
const theme = computed<Theme>(() => doc.value.theme ?? {});
const resolved = computed(() => resolveTheme(doc.value.theme));
const def = computed(() => doc.value.settings.defaultLanguage);

const ROLE_LABELS: Record<ColorRole, string> = {
  accent: 'Accent: section titles, active section, tags, icons',
  background: 'Background: the page',
  surface: 'Surface: cards, section bar, info panel',
  text: 'Text: names, prices, body text',
  muted: 'Muted text: descriptions, sizes, footer',
};
const ROLE_SHORT: Record<ColorRole, string> = { accent: 'accent', background: 'background', surface: 'surface', text: 'text', muted: 'muted text' };

function set<K extends keyof Theme>(key: K, value: Theme[K] | undefined) {
  if (value === undefined || value === '') delete theme.value[key];
  else theme.value[key] = value;
}
function setColor(role: ColorRole, value: string | undefined) {
  const colors = { ...(theme.value.colors ?? {}) };
  if (value && value.toUpperCase() !== presets[resolved.value.preset]!.colors[role].toUpperCase()) colors[role] = value.toUpperCase();
  else delete colors[role];
  set('colors', Object.keys(colors).length ? colors : undefined);
}
function setFont(role: 'heading' | 'body', value: string) {
  const next = { ...(theme.value.fonts ?? {}) };
  if (value) next[role] = value;
  else delete next[role];
  set('fonts', Object.keys(next).length ? next : undefined);
}
function pickPreset(id: string) {
  set('preset', id);
}

const contrast = computed(() => checkContrast(resolved.value.colors).filter((c) => !c.ok));
const extraColors = computed(() => COLOR_ROLES.filter((r) => r !== 'accent'));
const usesPhotoLayout = computed(() =>
  [resolved.value.layout, ...doc.value.sections.map((s) => s.layout)].some((l) => l && layouts[l]?.photos),
);
const headingFonts = Object.entries(fonts).filter(([, f]) => f.roles.includes('heading'));
const bodyFonts = Object.entries(fonts).filter(([, f]) => f.roles.includes('body'));
const logo = computed({
  get: () => doc.value.venue.logo,
  set: (v: string | undefined) => {
    if (v) doc.value.venue.logo = v;
    else delete doc.value.venue.logo;
  },
});
</script>

<template>
  <div class="panel">
    <section class="card">
      <h2><span class="step">1</span> Pick a style</h2>
      <h3 class="subhead">Preset</h3>
      <div class="gallery" role="radiogroup" aria-label="Preset">
        <button
          v-for="(p, id) in presets"
          :key="id"
          type="button"
          role="radio"
          class="swatch-card"
          :aria-checked="resolved.preset === id"
          @click="pickPreset(String(id))"
        >
          <span class="swatch-card__sample" :style="{ background: p.colors.background, color: p.colors.text }">
            <span class="swatch-card__aa" :style="{ color: p.colors.accent, fontFamily: `'${fonts[p.fonts.heading]?.family}'` }">Aa</span>
            <span class="swatch-card__dots">
              <i v-for="r in COLOR_ROLES" :key="r" :style="{ background: p.colors[r] }" />
            </span>
          </span>
          <span class="swatch-card__name">{{ p.label }}</span>
          <span class="swatch-card__desc">{{ p.description }}</span>
        </button>
      </div>

      <h3 class="subhead">Layout</h3>
      <div class="gallery" role="radiogroup" aria-label="Layout">
        <button
          v-for="(l, id) in layouts"
          :key="id"
          type="button"
          role="radio"
          class="layout-card"
          :aria-checked="resolved.layout === id"
          @click="set('layout', String(id))"
        >
          <span class="layout-card__sketch" :data-layout="id" aria-hidden="true"><i /><i /><i /></span>
          <span class="swatch-card__name">{{ l.label }}</span>
          <span class="swatch-card__desc">{{ l.description }}</span>
        </button>
      </div>
    </section>

    <section class="card">
      <h2><span class="step">2</span> Make it yours</h2>
      <ImageField v-model="logo" label="Logo" kind="logo" name="logo" path="venue.logo" />
      <div class="field">
        <label class="field__label" for="accent">Brand colour</label>
        <div class="inline">
          <input id="accent" type="color" :value="resolved.colors.accent.toLowerCase()" @input="setColor('accent', ($event.target as HTMLInputElement).value)" />
          <code>{{ resolved.colors.accent }}</code>
          <button v-if="theme.colors?.accent" type="button" class="btn btn--small btn--quiet" @click="setColor('accent', undefined)">Use the preset's</button>
        </div>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field__label" for="font-heading">Heading font</label>
          <select id="font-heading" :value="theme.fonts?.heading ?? ''" @change="setFont('heading', ($event.target as HTMLSelectElement).value)">
            <option value="">Preset's choice ({{ fonts[presets[resolved.preset]!.fonts.heading]?.label }})</option>
            <option v-for="[id, f] in headingFonts" :key="id" :value="id">{{ f.label }} — {{ f.character }}</option>
          </select>
        </div>
        <div class="field">
          <label class="field__label" for="font-body">Body font</label>
          <select id="font-body" :value="theme.fonts?.body ?? ''" @change="setFont('body', ($event.target as HTMLSelectElement).value)">
            <option value="">Preset's choice ({{ fonts[presets[resolved.preset]!.fonts.body]?.label }})</option>
            <option v-for="[id, f] in bodyFonts" :key="id" :value="id">{{ f.label }} — {{ f.character }}</option>
          </select>
        </div>
      </div>
    </section>

    <section class="card">
      <h2><span class="step">3</span> Fine-tune</h2>
      <details class="more">
        <summary>More colours</summary>
        <div v-for="role in extraColors" :key="role" class="field">
          <label class="field__label" :for="`color-${role}`">{{ ROLE_LABELS[role] }}</label>
          <div class="inline">
            <input :id="`color-${role}`" type="color" :value="resolved.colors[role].toLowerCase()" @input="setColor(role, ($event.target as HTMLInputElement).value)" />
            <code>{{ resolved.colors[role] }}</code>
            <button v-if="theme.colors?.[role]" type="button" class="btn btn--small btn--quiet" @click="setColor(role, undefined)">Use the preset's</button>
          </div>
        </div>
      </details>
      <div v-if="contrast.length" class="notice notice--warn" role="status">
        <strong>Some colours are hard to read together.</strong>
        <ul>
          <li v-for="c in contrast" :key="`${c.foreground}-${c.background}`">
            {{ ROLE_SHORT[c.foreground] }} on {{ ROLE_SHORT[c.background] }}: contrast {{ c.ratio.toFixed(1) }}:1, needs at least {{ c.required }}:1
          </li>
        </ul>
        You can still export, but some guests will struggle to read the menu.
      </div>

      <div class="field-row">
        <div class="field">
          <label class="field__label" for="corners">Corners</label>
          <select id="corners" :value="resolved.corners" @change="set('corners', ($event.target as HTMLSelectElement).value as Theme['corners'])">
            <option value="sharp">Sharp</option>
            <option value="soft">Soft</option>
            <option value="round">Round</option>
          </select>
        </div>
        <div class="field">
          <label class="field__label" for="currency-display">Prices</label>
          <select id="currency-display" :value="resolved.currencyDisplay" @change="set('currencyDisplay', ($event.target as HTMLSelectElement).value as Theme['currencyDisplay'])">
            <option value="symbol">With symbol (6.50 €)</option>
            <option value="code">With code (6.50 {{ doc.settings.currency }})</option>
            <option value="none">Number only (6.50)</option>
          </select>
        </div>
      </div>
      <div class="field-row">
        <div v-if="usesPhotoLayout" class="field">
          <label class="field__label" for="missing-photo">Items without a photo</label>
          <select id="missing-photo" :value="resolved.missingPhoto" @change="set('missingPhoto', ($event.target as HTMLSelectElement).value as Theme['missingPhoto'])">
            <option value="placeholder">Show a plain placeholder</option>
            <option value="none">Show text only</option>
          </select>
        </div>
        <div class="field">
          <label class="field__label" for="unavailable">Unavailable items</label>
          <select id="unavailable" :value="resolved.unavailable" @change="set('unavailable', ($event.target as HTMLSelectElement).value as Theme['unavailable'])">
            <option value="sold-out">Show as sold out</option>
            <option value="hide">Hide</option>
          </select>
        </div>
      </div>

      <h3 class="subhead">A different layout for one section</h3>
      <div v-for="section in doc.sections" :key="section.id" class="field field--inline">
        <label class="field__label" :for="`sl-${section.id}`">{{ localize(section.title, def, def) || 'Untitled section' }}</label>
        <select
          :id="`sl-${section.id}`"
          :value="section.layout ?? ''"
          @change="(e) => { const v = (e.target as HTMLSelectElement).value; if (v) section.layout = v; else delete section.layout; }"
        >
          <option value="">Same as the menu ({{ layouts[resolved.layout]?.label }})</option>
          <option v-for="(l, id) in layouts" :key="id" :value="id">{{ l.label }}</option>
        </select>
      </div>
    </section>
  </div>
</template>
