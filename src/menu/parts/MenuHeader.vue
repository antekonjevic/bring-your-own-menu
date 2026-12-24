<script setup lang="ts">
import type { MenuView } from '../view';
import InfoPanel from './InfoPanel.vue';
import LanguageSwitch from './LanguageSwitch.vue';

defineProps<{ view: MenuView }>();
</script>

<template>
  <header class="head">
    <LanguageSwitch v-if="view.languages.length" :view="view" />
    <h1 class="head__title" v-bind="view.venue.nameAttrs">
      <img v-if="view.venue.logo" class="logo" :src="view.venue.logo" :alt="view.venue.name" />
      <template v-else>{{ view.venue.name }}</template>
    </h1>
    <p v-if="view.venue.tagline" class="tagline" v-bind="view.venue.taglineAttrs">{{ view.venue.tagline }}</p>
    <InfoPanel :view="view" />
  </header>
</template>
