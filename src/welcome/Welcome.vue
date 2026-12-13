<script setup lang="ts">
import { PROJECT_REPOSITORY, SETUP_GUIDE } from '../core/project';
import type { DemoLink } from './types';

defineProps<{
  demos: DemoLink[];
  editorHref: string;
  repositoryUrl: string | undefined;
}>();
</script>

<template>
  <main class="welcome">
    <p class="welcome__eyebrow">Bring Your Own Menu</p>
    <h1>A free QR menu website for your bar or restaurant</h1>
    <p class="welcome__lead">
      No menu is published on this site yet. Build yours in the editor, right here in your browser, then put it on your
      own free GitHub Pages site. No server, no monthly fee, no code.
    </p>

    <ol class="steps">
      <li>
        <strong>Build your menu</strong> in the editor: venue details, sections, items, photos and a look.
        Your work is saved in this browser as you go.
      </li>
      <li><strong>Export</strong> it. You get one file, <code>menu.zip</code>.</li>
      <li>
        <strong>Fork</strong> the project on GitHub and <strong>upload</strong> <code>menu.zip</code> into the
        <code>menu</code> folder of your copy.
      </li>
      <li>
        <strong>Turn on GitHub Pages</strong> and run the <strong>Publish menu</strong> workflow. Two minutes later your
        menu is live at your own address, ready for a QR code.
      </li>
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
      <template v-if="repositoryUrl && repositoryUrl !== PROJECT_REPOSITORY"> <a :href="repositoryUrl">This site's repository</a>.</template>
    </footer>
  </main>
</template>
