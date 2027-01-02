<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Modal from '@/components/ui/Modal.vue'
import { useZipEditStore } from '@/stores/zipEdit'
import { pathKey } from '@/utils/resultLocation'

const props = defineProps<{ sourcePath: string }>()
const emit = defineEmits<{ close: [] }>()
const store = useZipEditStore()
const pending = ref(false)
const failed = ref(false)
const draft = computed(() => props.sourcePath
  ? store.allDrafts.find(row => pathKey(row.sourcePath) === pathKey(props.sourcePath))
  : undefined)
watch(() => props.sourcePath, () => { failed.value = false })
async function confirm() {
  if (pending.value || !draft.value) return
  const path = props.sourcePath
  pending.value = true
  try {
    const done = await store.discardDraft(path)
    if (props.sourcePath !== path) return
    if (done) emit('close')
    else failed.value = true
  } finally { pending.value = false }
}
</script>

<template>
  <Modal :visible="!!sourcePath" title="放弃这份编辑草稿？" size="sm" layer="nested"
    :close-on-backdrop="!pending" :show-close-button="!pending" :close-on-escape="!pending"
    @update:visible="!pending && emit('close')">
    <strong class="block truncate text-sm" :title="sourcePath">{{ sourcePath.split(/[\\/]/).pop() }}</strong>
    <p class="mt-2 text-xs leading-relaxed text-muted">
      {{ draft?.changes ? '将放弃 ' + draft.changes + ' 项修改' + (draft.encryptionChanged ? '和加密设置' : '') : '将放弃本次加密设置' }}，原包和已保存的新包不变。
    </p>
    <p v-if="failed" role="alert" class="mt-2 text-xs leading-relaxed text-[var(--work-warning)]">未能更新草稿文件，修改仍保留。请重试。</p>
    <template #footer>
      <button type="button" class="sheet-cancel" data-testid="zip-edit-keep" autofocus
        :disabled="pending" @click="emit('close')">继续保留</button>
      <button type="button" class="sheet-danger" data-testid="zip-edit-discard-confirm"
        :disabled="pending || !draft || store.recoveryBusy || store.preparing || store.sessionFor(sourcePath)?.busy" @click="confirm">
        {{ pending ? '正在处理…' : failed ? '重试放弃' : '放弃草稿' }}
      </button>
    </template>
  </Modal>
</template>
