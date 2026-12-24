<script setup lang="ts">
import { localize } from '../../core/format';
import { presets } from '../../core/catalog';
import { draft } from '../draft';
import { examples } from '../lib/io';

defineEmits<{ example: [name: string]; empty: []; import: [] }>();
</script>

<template>
  <main class="start">
    <h1>Build your menu</h1>
    <p class="start__lead">
      Everything you do here stays in this browser. When the menu is ready, you export it as a finished website and
      put it on your own web hosting. Nothing is online until you do.
    </p>
    <p v-if="draft.unreadable" class="notice notice--warn">
      <strong>Your saved draft cannot be opened here.</strong> {{ draft.unreadable }} The draft was not changed or
      deleted. It is replaced only if you start another menu below.
    </p>
    <div class="start__options">
      <button type="button" class="start-card" @click="$emit('empty')">
        <strong>Start from scratch</strong>
        <span>An empty menu with one section.</span>
      </button>
      <button type="button" class="start-card" @click="$emit('import')">
        <strong>Import a file</strong>
        <span>A website you exported before (menu-site.zip), a menu.json, or a spreadsheet saved as CSV.</span>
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
