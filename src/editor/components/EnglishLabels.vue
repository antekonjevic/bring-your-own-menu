<script setup lang="ts">
// Says which of the app's own words guests will see in English, so an owner
// can explain them in the menu instead of finding out from a guest.
import { computed } from 'vue';
import { englishLabels, labelsFor, languageName } from '../../core/format';
import type { Menu } from '../../core/schema';
import { draft } from '../draft';

const english = labelsFor('en');
const languages = computed(() => {
  const list = (draft.doc as Menu).settings.languages.map((code) => ({ code, name: languageName(code), labels: englishLabels(code) }));
  return {
    all: list.filter((l) => l.labels === 'all'),
    some: list.flatMap((l) =>
      l.labels === 'all' || !l.labels.length ? [] : [{ ...l, words: l.labels.map((id) => `“${english.allergen[id]}”`).join(', ') }],
    ),
  };
});
</script>

<template>
  <div v-if="languages.all.length || languages.some.length" class="notice notice--warn">
    <strong>Some words stay in English</strong>
    <ul>
      <li v-for="l in languages.all" :key="l.code">
        {{ l.name }} ({{ l.code }}): your own texts are shown as you translate them. The words this app adds are in
        English: allergen names, tags such as “{{ english.tag.spicy }}”, “{{ english.soldOut }}”, “{{ english.legend }}” and the
        “{{ english.pausedTitle }}” page.
      </li>
      <li v-for="l in languages.some" :key="l.code">
        {{ l.name }} ({{ l.code }}): the allergen {{ l.words }} is in English, because we could not confirm its official
        name. If you use it, explain it in the footer note.
      </li>
    </ul>
  </div>
</template>
