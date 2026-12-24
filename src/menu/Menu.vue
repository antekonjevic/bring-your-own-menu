<script setup lang="ts">
import type { Component } from 'vue';
import { rootAttributes } from '../core/theme';
import Legend from './parts/Legend.vue';
import MenuHeader from './parts/MenuHeader.vue';
import PausedScreen from './parts/PausedScreen.vue';
import SectionNav from './parts/SectionNav.vue';
import type { MenuView } from './view';

defineProps<{ view: MenuView }>();

// One component per layout folder, found automatically (docs/extending.md).
const modules = import.meta.glob<Component>('../layouts/*/*.vue', { eager: true, import: 'default' });
const layoutComponents: Record<string, Component> = {};
for (const [path, component] of Object.entries(modules)) {
  const name = /\/layouts\/([^/]+)\//.exec(path)?.[1];
  if (name) layoutComponents[name] = component;
}
</script>

<template>
  <div class="menu" v-bind="rootAttributes(view.theme)">
    <svg class="sprite" aria-hidden="true" focusable="false" v-html="view.sprite" />
    <PausedScreen v-if="view.paused" :view="view" />
    <template v-else>
      <a class="skip" href="#main" v-bind="view.labelAttrs">{{ view.labels.skipToMenu }}</a>
      <MenuHeader :view="view" />
      <SectionNav v-if="view.sections.length > 1" :view="view" />
      <main id="main" class="main" tabindex="-1">
        <section
          v-for="section in view.sections"
          :id="section.anchor"
          :key="section.id"
          class="section"
          :data-layout="section.layout"
          :aria-labelledby="`${section.anchor}-title`"
        >
          <h2 :id="`${section.anchor}-title`" class="section__title" v-bind="section.titleAttrs">{{ section.title }}</h2>
          <p v-if="section.description" class="section__desc" v-bind="section.descriptionAttrs">{{ section.description }}</p>
          <component :is="layoutComponents[section.layout]" :section="section" :view="view" />
        </section>
      </main>
      <Legend v-if="view.legend.length" :view="view" />
      <footer v-if="view.footer" class="foot">
        <p v-bind="view.footerAttrs">{{ view.footer }}</p>
      </footer>
    </template>
  </div>
</template>
