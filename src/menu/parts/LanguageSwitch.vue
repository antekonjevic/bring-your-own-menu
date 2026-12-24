<script setup lang="ts">
// Up to a few languages: a row of pills with the codes. More than that: a
// dropdown with the full names, built on <details> so it works without
// JavaScript and the links are still plain links. The referrerpolicy makes the
// browser tell the next page it was opened from this site even when the host
// turns that off: it is how guest.js knows the language was chosen.
import { computed } from 'vue';
import type { MenuView } from '../view';

const PILLS_MAX = 4;

const props = defineProps<{ view: MenuView }>();
const many = computed(() => props.view.languages.length > PILLS_MAX);
const current = computed(() => props.view.languages.find((l) => l.current));
</script>

<template>
  <nav class="langs" :class="{ 'langs--many': many }" :aria-label="view.labels.languageNav">
    <details v-if="many" class="langs__menu">
      <summary>
        <span class="vh">{{ view.labels.languageNav }}: </span>{{ current?.name ?? view.lang.toUpperCase() }}
        <svg class="langs__chevron" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
          <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </summary>
      <ul>
        <li v-for="language in view.languages" :key="language.code">
          <a
            :href="language.href"
            referrerpolicy="same-origin"
            :hreflang="language.code"
            :lang="language.code"
            :aria-current="language.current ? 'page' : undefined"
          >{{ language.name }}</a>
        </li>
      </ul>
    </details>
    <ul v-else>
      <li v-for="language in view.languages" :key="language.code">
        <a
          :href="language.href"
          referrerpolicy="same-origin"
          :hreflang="language.code"
          :lang="language.code"
          :aria-current="language.current ? 'page' : undefined"
        ><span>{{ language.code.toUpperCase() }}</span><span class="vh">{{ ` ${language.name}` }}</span></a>
      </li>
    </ul>
  </nav>
</template>
