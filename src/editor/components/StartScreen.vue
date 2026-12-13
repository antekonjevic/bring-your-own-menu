<script setup lang="ts">
import { localize } from '../../core/format';
import { presets } from '../../core/catalog';
import { draft } from '../draft';
import { examples } from '../lib/io';

defineEmits<{ example: [name: string]; empty: []; import: []; published: [] }>();
</script>

<template>
  <main class="start">
    <h1>Build your menu</h1>
    <p class="start__lead">
      Everything you do here stays in this browser until you export it. Nothing is published until you upload the
      exported file to your repository on GitHub.
    </p>
    <div class="start__options">
      <button v-if="draft.publishedAvailable" type="button" class="start-card start-card--primary" @click="$emit('published')">
        <strong>Edit the published menu</strong>
        <span>Open the menu that is live on this site.</span>
      </button>
      <button type="button" class="start-card" @click="$emit('empty')">
        <strong>Start from scratch</strong>
        <span>An empty menu with one section.</span>
      </button>
      <button type="button" class="start-card" @click="$emit('import')">
        <strong>Import a file</strong>
        <span>A menu.zip you exported before, a menu.json, or a spreadsheet saved as CSV.</span>
      </button>
    </div>
    <h2>Or start from an example</h2>
    <div class="start__options">
      <button v-for="e in examples" :key="e.name" type="button" class="start-card" @click="$emit('example', e.name)">
        <strong>{{ localize(e.doc.venue.name, e.doc.settings.defaultLanguage, e.doc.settings.defaultLanguage) }}</strong>
        <span>
          {{ localize(e.doc.venue.tagline, 'en', e.doc.settings.defaultLanguage) }} ·
          {{ presets[e.doc.theme?.preset ?? 'paper']?.label }}, {{ e.doc.theme?.layout ?? 'list' }} layout
        </span>
      </button>
    </div>
  </main>
</template>
