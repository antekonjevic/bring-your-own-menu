<script setup lang="ts">
import type { ItemView, MenuView } from '../view';
import Icon from './Icon.vue';

defineProps<{ item: ItemView; view: MenuView }>();
</script>

<template>
  <div v-if="item.soldOut || item.tags.length || item.allergens.length" class="marks">
    <span v-if="item.soldOut" class="badge" v-bind="view.labelAttrs">{{ view.labels.soldOut }}</span>
    <ul v-if="item.tags.length" class="tags">
      <li v-for="tag in item.tags" :key="tag.id" class="tag"><Icon :name="tag.id" /><span v-bind="tag.attrs">{{ tag.label }}</span></li>
    </ul>
    <ul v-if="item.allergens.length" class="allergens" :aria-label="view.labels.contains">
      <li v-for="allergen in item.allergens" :key="allergen.id" class="allergen" :title="allergen.label">
        <Icon :name="allergen.id" /><span class="vh" v-bind="allergen.attrs">{{ allergen.label }}</span>
      </li>
    </ul>
  </div>
</template>
