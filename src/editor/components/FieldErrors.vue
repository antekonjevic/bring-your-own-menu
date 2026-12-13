<script setup lang="ts">
defineProps<{ id: string; errors: string[] }>();
</script>

<template>
  <p v-if="errors.length" :id="id" class="field__error" role="alert">
    {{ errors.map((e) => e.charAt(0).toUpperCase() + e.slice(1)).join('. ') }}.
  </p>
</template>
