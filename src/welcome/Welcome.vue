<script setup lang="ts">
import { PROJECT_REPOSITORY, SETUP_GUIDE } from '../core/project';
import type { DemoLink } from './types';

defineProps<{
  demos: DemoLink[];
  editorHref: string;
}>();
</script>

<template>
  <main class="welcome">
    <p class="welcome__eyebrow">Bring Your Own Menu</p>
    <h1>A free QR menu website for your bar or restaurant</h1>
    <p class="welcome__lead">
      Build your menu in the editor, right here in your browser, and export it as a finished website. Put it on any web
      hosting you like. No account, no monthly fee, no code.
    </p>

    <ol class="steps">
      <li>
        <strong>Build your menu</strong> in the editor: venue details, sections, items, photos and a look.
        Your work is saved in this browser as you go.
      </li>
      <li><strong>Export</strong> it. You get one file, <code>menu-site.zip</code>: your whole menu as a website.</li>
      <li>
        <strong>Put it online</strong>: upload the file to your own web hosting, or to any service that hosts plain
        websites.
      </li>
      <li><strong>Print the QR code</strong> for your menu's address and put it on your tables.</li>
    </ol>

    <p class="actions">
      <a class="button" :href="editorHref">Open the editor</a>
      <a class="button button--quiet" :href="SETUP_GUIDE">Read the setup guide</a>
    </p>

    <section v-if="demos.length" aria-labelledby="demos-title" class="demos">
      <h2 id="demos-title">See what a menu looks like</h2>
      <p class="demos__note">These are imaginary venues, made up to show the layouts and styles.</p>
      <ul>
        <li v-for="demo in demos" :key="demo.name">
          <a :href="demo.href">
            <span class="demos__title">{{ demo.title }}</span>
            <span class="demos__desc">{{ demo.description }}</span>
          </a>
        </li>
      </ul>
    </section>

    <footer class="welcome__foot">
      Free and open source: <a :href="PROJECT_REPOSITORY">the project on GitHub</a>.
    </footer>
  </main>
</template>
