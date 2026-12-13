<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import { closeDialog, dialog } from '../dialog';

const el = ref<HTMLDialogElement>();
watch(
  () => dialog.open,
  async (open) => {
    await nextTick();
    if (open && !el.value?.open) el.value?.showModal();
    if (!open && el.value?.open) el.value.close();
  },
);
</script>

<template>
  <dialog ref="el" class="dialog" aria-labelledby="dialog-title" @cancel.prevent="closeDialog('cancel')">
    <h2 id="dialog-title">{{ dialog.title }}</h2>
    <p v-for="(line, i) in dialog.body" :key="i">{{ line }}</p>
    <ul v-if="dialog.list.length" class="dialog__list">
      <li v-for="(line, i) in dialog.list" :key="i">{{ line }}</li>
    </ul>
    <div class="dialog__buttons">
      <button
        v-for="b in dialog.buttons"
        :key="b.value"
        type="button"
        :class="b.primary ? 'btn btn--primary' : 'btn'"
        @click="closeDialog(b.value)"
      >
        {{ b.label }}
      </button>
    </div>
  </dialog>
</template>
