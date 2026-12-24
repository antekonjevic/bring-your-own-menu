<script setup lang="ts">
import ItemMarks from '../../menu/parts/ItemMarks.vue';
import ItemPhoto from '../../menu/parts/ItemPhoto.vue';
import ItemPrices from '../../menu/parts/ItemPrices.vue';
import type { MenuView, SectionView } from '../../menu/view';

defineProps<{ section: SectionView; view: MenuView }>();
</script>

<template>
  <ul class="items items--rows">
    <li
      v-for="item in section.items"
      :key="item.id"
      class="item"
      :data-sold-out="item.soldOut || undefined"
      :data-photo="item.photo ? 'yes' : 'no'"
    >
      <div class="item__body">
        <h3 class="item__name" v-bind="item.nameAttrs">{{ item.name }}</h3>
        <p v-if="item.description" class="item__desc" v-bind="item.descriptionAttrs">{{ item.description }}</p>
        <ItemPrices :item="item" :view="view" />
        <ItemMarks :item="item" :view="view" />
      </div>
      <ItemPhoto :item="item" :view="view" />
    </li>
  </ul>
</template>
