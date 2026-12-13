<script setup lang="ts">
import type { MenuView } from '../view';
import Icon from './Icon.vue';

defineProps<{ view: MenuView }>();
</script>

<template>
  <aside class="legend" aria-labelledby="legend-title">
    <h2 id="legend-title" class="legend__title">{{ view.labels.legend }}</h2>
    <ul>
      <li v-for="mark in view.legend" :key="mark.id"><span class="allergen"><Icon :name="mark.id" /></span>{{ mark.label }}</li>
    </ul>
  </aside>
</template>
