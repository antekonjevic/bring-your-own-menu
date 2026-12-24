<script setup lang="ts">
import ItemMarks from '../../menu/parts/ItemMarks.vue';
import ItemPrices from '../../menu/parts/ItemPrices.vue';
import type { MenuView, SectionView } from '../../menu/view';

defineProps<{ section: SectionView; view: MenuView }>();
</script>

<template>
  <ul class="items items--list">
    <li v-for="item in section.items" :key="item.id" class="item" :data-sold-out="item.soldOut || undefined">
      <div class="item__head">
        <h3 class="item__name" v-bind="item.nameAttrs">{{ item.name }}</h3>
        <ItemPrices :item="item" :view="view" />
      </div>
      <p v-if="item.description" class="item__desc" v-bind="item.descriptionAttrs">{{ item.description }}</p>
      <ItemMarks :item="item" :view="view" />
    </li>
  </ul>
</template>
