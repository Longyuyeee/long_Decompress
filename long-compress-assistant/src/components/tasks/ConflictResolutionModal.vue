<script setup lang="ts">
import { computed, ref, watch, nextTick, onDeactivated } from 'vue'
import type { FileConflictResolution } from '@/composables/useTauriCommands'
import ConflictReviewModal from './ConflictReviewModal.vue'
import ConflictContentCheck from './ConflictContentCheck.vue'
import Modal from '@/components/ui/Modal.vue'
import { useTaskStore } from '@/stores/task'
import { useAppStore } from '@/stores/app'

const props = defineProps<{
  taskId: string
  visible: boolean
  busy?: boolean
  warning?: string
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'review', decisions: FileConflictResolution[]): void
  (e: 'resolve', action: 'overwrite' | 'skip' | 'rename', applyToAll: boolean): void
}>()

const taskStore = useTaskStore()
const appStore = useAppStore()
const task = computed(() => taskStore.tasks.find(t => t.id === props.taskId))
const currentConflict = computed(() => task.value?.conflicts[0])
const applyToRemaining = ref(false)
const reviewOpen = ref(false)
const reviewTrigger = ref<HTMLButtonElement>()
const canReview = computed(() => (task.value?.conflicts.length ?? 0) + (task.value?.conflictSelections?.length ?? 0) > 1)
watch(() => [props.taskId, props.visible], () => { applyToRemaining.value = false; reviewOpen.value = false })
// A changed destination can reopen the same task with a new conflict list.
watch(() => props.busy, (busy, wasBusy) => {
  if (wasBusy && !busy) {
    reviewOpen.value = false
    applyToRemaining.value = false
  }
})
onDeactivated(() => { reviewOpen.value = false })
function closeReview() {
  reviewOpen.value = false
  nextTick(() => reviewTrigger.value?.focus({ preventScroll: true }))
}

const formatSize = (bytes: number) => {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
}

const formatDate = (timestamp: number) => {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return appStore.t('conflict.time_unknown')
  return new Date(timestamp).toLocaleString()
}

const resolve = (action: 'overwrite' | 'skip' | 'rename') => {
  if (props.busy || !currentConflict.value) return
  if (action === 'overwrite' && (currentConflict.value.protectedInput || currentConflict.value.destIsDir)) return
  // The owner advances the queue and waits for the backend before closing.
  emit('resolve', action, applyToRemaining.value)
}
const choices = [
  { action: 'rename', icon: 'pi-copy' },
  { action: 'skip', icon: 'pi-step-forward' },
  { action: 'overwrite', icon: 'pi-exclamation-triangle' },
] as const
</script>

<template>
  <ConflictReviewModal v-if="reviewOpen && visible && task" :task="task" :busy="!!busy"
    @close="closeReview" @confirm="emit('review', $event)" />
  <Modal v-else
    :visible="visible"
    @update:visible="val => emit('update:visible', val)"
    :title="appStore.t(currentConflict?.protectedInput ? 'conflict.protected_input' : 'common.conflict_title')"
    icon="pi pi-clone"
    size="lg"
    :closeOnBackdrop="false"
    :closeOnEscape="false"
    :showCloseButton="!busy"
  >
    <section v-if="currentConflict" class="conflict-container">
      <p v-if="warning" data-testid="conflict-warning" role="alert" class="text-sm break-all font-semibold">{{ warning }}</p>
      <div class="conflict-heading">
      <div class="conflict-path" :title="currentConflict.destPath">
        <span class="sr-only">{{ appStore.t('conflict.target_path') }}</span>
        <bdi>{{ currentConflict.destPath }}</bdi>
      </div>
      <button v-if="canReview" ref="reviewTrigger" class="batch-open" type="button"
        :disabled="busy || task?.status !== 'pending'" data-testid="conflict-review-open" @click="reviewOpen = true">
        <i class="pi pi-list" aria-hidden="true" />{{ appStore.t('conflict.review_open') }}
        <span>{{ (task?.conflicts.length ?? 0) + (task?.conflictSelections?.length ?? 0) }}</span>
      </button>
      </div>
      <div class="conflict-comparison">
        <div>
          <i class="pi" :class="currentConflict.destIsDir ? 'pi-folder' : 'pi-file'" aria-hidden="true"></i>
          <strong>{{ appStore.t(currentConflict.destIsDir ? 'conflict.review_directory' : 'conflict.existing_file') }}</strong>
          <span v-if="!currentConflict.destIsDir" :title="appStore.t('conflict.physical_size')">{{ formatSize(currentConflict.destSize) }}</span>
          <span :title="appStore.t('conflict.last_modified')">{{ formatDate(currentConflict.destModified) }}</span>
        </div>
        <div>
          <i class="pi pi-box" aria-hidden="true"></i>
          <strong>{{ appStore.t('conflict.new_file') }}</strong>
          <span :class="{ newer: currentConflict.sourceSize > currentConflict.destSize }" :title="appStore.t('conflict.physical_size')">{{ formatSize(currentConflict.sourceSize) }}</span>
          <span :class="{ newer: currentConflict.sourceModified > currentConflict.destModified }" :title="appStore.t('conflict.source_modified')">{{ formatDate(currentConflict.sourceModified) }}</span>
        </div>
      </div>
      <ConflictContentCheck v-if="visible && !busy && !currentConflict.protectedInput && !currentConflict.destIsDir"
        :conflict="currentConflict" :ready="task?.status === 'pending'" />
    </section>
    <div v-else class="py-4 text-center text-muted">{{ appStore.t('conflict.all_resolved') }}</div>
    <template #footer>
      <div v-if="currentConflict" data-testid="conflict-actions" class="conflict-actions">
        <button v-for="{ action, icon } in (currentConflict.protectedInput || currentConflict.destIsDir ? choices.slice(0, 2) : choices)" :key="action" type="button" :class="action"
          @click="resolve(action)" :disabled="busy" :data-testid="'conflict-' + action">
          <i class="pi" :class="icon" aria-hidden="true"></i>
          <strong>{{ appStore.t('conflict.' + action + '_action') }}</strong>
          <span>{{ appStore.t('conflict.' + action + '_hint') }}</span>
          <i class="pi pi-angle-right" aria-hidden="true"></i>
        </button>
        <label>
          <input v-model="applyToRemaining" type="checkbox" :disabled="busy" data-testid="conflict-apply-remaining" />
          {{ appStore.t('conflict.apply_all') }}
        </label>
        <p v-if="busy" role="status">{{ appStore.t('conflict.publishing') }}</p>
      </div>
    </template>
  </Modal>
</template>

<style scoped>
.conflict-heading { display: flex; align-items: center; gap: 10px; justify-content: space-between; }
.batch-open { display: inline-flex; flex: none; align-items: center; gap: 6px; padding: 4px 10px; font-size: var(--sheet-small); font-weight: 650; border: 1px solid var(--sheet-edge); border-radius: var(--field-radius); color: var(--text-content); background: var(--sheet-accent); }
.batch-open:enabled:hover { border-color: var(--dynamic-accent); }
.batch-open:disabled { opacity: .65; }
.conflict-path { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; direction: rtl; text-align: left; font-weight: 650; }
.conflict-comparison, .conflict-actions { display: grid; width: 100%; gap: 8px; }
.conflict-comparison { grid-template-columns: repeat(2,minmax(0,1fr)); margin-top: 10px; }
.conflict-comparison > div, .conflict-actions button {
  display: flex; min-width: 0; padding: 10px 14px; border: 1px solid var(--border-subtle);
  border-radius: var(--field-radius); background: var(--bg-input); font-size: var(--sheet-small);
  color: var(--text-muted); line-height: 1.35; overflow-wrap: anywhere;
}
.conflict-comparison > div { flex-direction: column; gap: 2px; font-variant-numeric: tabular-nums; }
.conflict-comparison .newer { color: var(--work-success, var(--dynamic-accent)); }
.conflict-comparison strong, .conflict-actions strong { color: var(--text-content); font-size: var(--sheet-text); }
.conflict-actions button { align-items: center; gap: 9px; text-align: left; transition: background .16s, border-color .16s; }
.conflict-actions button:hover:enabled, .conflict-actions button:focus-visible { border-color: var(--dynamic-accent); background: var(--sheet-accent); }
.conflict-actions button:disabled { opacity: .65; }
.conflict-actions i:first-child { color: var(--dynamic-accent); }
.conflict-actions i:last-child { margin-left: auto; font-size: 13px; }
.conflict-actions .overwrite strong, .conflict-actions .overwrite i:first-child { color: var(--work-danger, #be354a); }
.conflict-actions label { display: flex; align-items: center; gap: 8px; padding-top: 5px; cursor: pointer; }
.conflict-actions label input { flex: none; }
html.mode-twilight .conflict-actions, html.dark .conflict-actions { --work-danger: #ff9d9d; }
.conflict-comparison i { display: none; }
/* Full comparison at desktop sizes. Collapse the supporting lines first in short windows. */
@media (min-width: 760px) and (min-height: 730px) {
  .conflict-comparison { margin-top: 14px; gap: 12px; }
  .conflict-comparison > div { display: grid; grid-template-columns: auto minmax(0,1fr); align-items: center; column-gap: 12px; padding-block: 14px; }
  .conflict-comparison i, .conflict-actions i:first-child {
    display: grid; place-items: center; width: 34px; height: 34px; border-radius: var(--symbol-radius);
    color: var(--dynamic-accent); background: var(--sheet-accent); grid-row: 1 / -1;
  }
  .conflict-comparison i { grid-row: 1 / span 3; }
  .conflict-actions button { display: grid; grid-template-columns: auto minmax(0,1fr) auto; gap: 2px 12px; }
  .conflict-actions i:first-child, .conflict-actions i:last-child { grid-row: 1 / span 2; }
  .conflict-actions i:last-child { grid-column: 3; }
  .conflict-actions .overwrite i:first-child { background: color-mix(in srgb,var(--work-danger,#ea5366) 11%,transparent); }
  .conflict-actions .overwrite:hover:enabled { border-color: var(--work-danger,#ea5366); }
}
@media (max-height: 620px), (max-width: 540px) {
  .conflict-comparison, .conflict-actions { gap: 5px; }
  .conflict-comparison { margin-top: 6px; }
  .conflict-comparison > div, .conflict-actions button { padding: 5px 9px; }
  .conflict-actions label { padding-top: 2px; }
}
@media (max-width: 460px), (max-height: 420px) {
  .conflict-comparison > div, .conflict-actions button, .conflict-actions label { font-size: clamp(12px, .75rem, 14px); }
  .conflict-comparison strong, .conflict-actions strong { font-size: clamp(14px, .875rem, 16px); }
  .conflict-actions button { gap: 6px; }
}
@media (max-height: 520px) {
  .conflict-path { font-size: clamp(13px, .8rem, 16px); line-height: 1.35; }
  .conflict-comparison > div { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: baseline; column-gap: 5px; }
  .conflict-comparison > div > span:last-child { grid-column: 1 / -1; }
  .conflict-actions label { line-height: 1.3; }
}
@media (max-height: 420px) {
  .conflict-actions button { padding-block: 4px; }
  .conflict-comparison > div { padding-block: 4px; }
}
</style>
