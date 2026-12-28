<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { useRouter } from 'vue-router'
import Modal from '@/components/ui/Modal.vue'
import { usePendingDraftStore } from '@/stores/pendingDrafts'
import { useArchiveConversionStore } from '@/stores/archiveConversion'
import { useUIStore } from '@/stores/ui'

const visible = defineModel<boolean>('visible', { required: true })
const store = usePendingDraftStore(), router = useRouter(), ui = useUIStore()
const confirmingDiscard = ref(false)
const keepButton = ref<HTMLButtonElement>()
const discardButton = ref<HTMLButtonElement>()

async function setDiscardStep(confirm: boolean) {
  confirmingDiscard.value = confirm
  await nextTick()
  if (visible.value) (confirm ? keepButton : discardButton).value?.focus()
}

function close() {
  if (store.busy) return
  confirmingDiscard.value = false
  visible.value = false
}

function discard() {
  if (store.busy) return
  store.discard()
  close()
}

async function restore() {
  const saved = store.recovery
  await store.restore()
  if (store.recovery || !saved) return
  if (store.feedback) {
    ui.recordEvent('success', '待处理任务已恢复', store.feedback)
    store.feedback = ''
  }
  close()
  if (saved.compression.files.length || saved.compression.groups.length) void router.push('/compress')
  else if (saved.extraction.items.length) void router.push('/decompress')
  else {
    void router.push('/compress')
    const conversion = useArchiveConversionStore()
    if (conversion.pending.length && conversion.pending.every(item => item.intent === 'zpaq-update')) conversion.showUpdate()
    else conversion.show()
  }
}
</script>
<template>
  <Modal
    :visible="visible"
    :title="confirmingDiscard ? '丢弃上次的待处理任务？' : '待处理任务'"
    icon="pi pi-history"
    cancel-text="关闭待处理任务"
    :show-close-button="!store.busy"
    :close-on-backdrop="!store.busy && !confirmingDiscard"
    :close-on-escape="!store.busy"
    @update:visible="close"
  >
    <div class="space-y-2 text-sm leading-relaxed text-muted" data-testid="pending-draft-recovery">
      <p v-if="confirmingDiscard">将清除这 {{ store.count }} 项任务的草稿，原文件会保留。</p>
      <template v-else>
        <p v-if="store.count">上次还有 {{ store.count }} 项待处理任务。恢复后可以先核对配置，再开始运行。</p>
        <p v-if="store.feedback" role="status">{{ store.feedback }}</p>
        <p v-if="store.saveError" class="text-red-500" role="alert">{{ store.saveError }}</p>
      </template>
    </div>
    <template v-if="store.count" #footer>
      <button v-if="confirmingDiscard" ref="keepButton" type="button" class="recovery-secondary" @click="setDiscardStep(false)">继续保留</button>
      <button v-if="confirmingDiscard" type="button" class="recovery-secondary text-red-500" data-testid="pending-draft-discard-confirm" @click="discard">确认丢弃</button>
      <button v-if="!confirmingDiscard" ref="discardButton" type="button" class="recovery-secondary" :disabled="store.busy" data-testid="pending-draft-discard" @click="setDiscardStep(true)">丢弃上次草稿</button>
      <button v-if="!confirmingDiscard" type="button" class="rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50" :disabled="store.busy" data-testid="pending-draft-restore" @click="restore">{{ store.busy ? '正在恢复…' : '恢复任务' }}</button>
    </template>
  </Modal>
</template>

<style scoped>
.recovery-secondary { @apply rounded-xl border border-subtle bg-input px-4 py-2.5 text-xs font-bold disabled:opacity-50; }
.recovery-secondary:hover { border-color: var(--dynamic-accent); }
</style>
