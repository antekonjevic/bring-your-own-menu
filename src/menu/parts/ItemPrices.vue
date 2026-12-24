<script setup lang="ts">
import type { ItemView, MenuView } from '../view';

defineProps<{ item: ItemView; view: MenuView }>();
</script>

<template>
  <ul v-if="item.prices.length" class="prices" :aria-label="view.labels.price">
    <li v-for="(price, i) in item.prices" :key="i" class="price">
      <span v-if="price.label" class="price__label" v-bind="price.labelAttrs">{{ price.label }}</span>
      <span class="price__amount">{{ price.amount }}</span>
    </li>
  </ul>
</template>
