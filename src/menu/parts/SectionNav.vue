<script setup lang="ts">
import type { MenuView } from '../view';

defineProps<{ view: MenuView }>();
</script>

<template>
  <nav class="nav" :aria-label="view.labels.sectionsNav">
    <ul>
      <li v-for="section in view.sections" :key="section.id">
        <a :href="`#${section.anchor}`" v-bind="section.titleAttrs">{{ section.title }}</a>
      </li>
    </ul>
  </nav>
</template>
