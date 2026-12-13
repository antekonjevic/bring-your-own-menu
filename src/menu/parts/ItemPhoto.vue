<script setup lang="ts">
import type { ItemView, MenuView } from '../view';
import Icon from './Icon.vue';

defineProps<{ item: ItemView; view: MenuView }>();
</script>

<template>
  <div v-if="item.photo" class="photo">
    <img :src="item.photo" alt="" :loading="item.eager ? 'eager' : 'lazy'" :fetchpriority="item.eager ? 'high' : undefined" decoding="async" />
  </div>
  <div v-else-if="view.theme.missingPhoto === 'placeholder'" class="photo photo--placeholder" aria-hidden="true">
    <Icon name="ui-placeholder" />
  </div>
</template>
