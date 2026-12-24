<script setup lang="ts">
import type { MenuView } from '../view';
import InfoPanel from './InfoPanel.vue';
import LanguageSwitch from './LanguageSwitch.vue';

defineProps<{ view: MenuView }>();
</script>

<template>
  <main class="paused">
    <LanguageSwitch v-if="view.languages.length" :view="view" />
    <p class="paused__venue" v-bind="view.venue.nameAttrs">
      <img v-if="view.venue.logo" class="logo" :src="view.venue.logo" :alt="view.venue.name" />
      <template v-else>{{ view.venue.name }}</template>
    </p>
    <h1 class="paused__title" v-bind="view.labelAttrs">{{ view.labels.pausedTitle }}</h1>
    <p class="paused__text" v-bind="view.labelAttrs">{{ view.labels.pausedText }}</p>
    <InfoPanel :view="view" />
  </main>
</template>
