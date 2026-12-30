<script setup lang="ts">
import Modal from './Modal.vue'
defineEmits<{ resume: []; discard: [] }>()
</script>

<template>
  <Modal :visible="true" title="放弃修改？" size="sm" layer="nested" icon="pi pi-exclamation-circle"
    :close-on-backdrop="false" @close="$emit('resume')">
    <p class="text-sm text-content" data-testid="discard-edits"><slot /></p>
    <template #footer>
      <div class="flex flex-wrap justify-end gap-2">
        <button type="button" data-testid="discard-edits-confirm" class="sheet-secondary" @click="$emit('discard')">放弃修改</button>
        <button type="button" autofocus data-testid="discard-edits-resume" class="sheet-primary" @click="$emit('resume')">继续编辑</button>
      </div>
    </template>
  </Modal>
</template>
