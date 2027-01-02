<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import Modal from '@/components/ui/Modal.vue'
import { useAppStore } from '@/stores/app'
import { useHistoryStore, type HistoryClearReview } from '@/stores/history'

const props = defineProps<{ filtered: boolean; shown: number }>()
const emit = defineEmits<{ close: []; cleared: [count: number] }>()
const history = useHistoryStore()
const app = useAppStore()
const label = (zh: string, en: string) => app.language === 'en-US' ? en : zh
const preview = ref<HistoryClearReview>()
const all = ref(!props.filtered)
const pending = ref(false)
const submitting = ref(false)
const message = ref('')
const cancel = ref<HTMLButtonElement>()
const count = computed(() => (all.value ? preview.value?.all : preview.value?.matching)?.count ?? 0)
const outside = computed(() => preview.value ? preview.value.all.count - preview.value.matching.count : 0)
const unseen = computed(() => Math.max(0, (preview.value?.matching.count ?? 0) - props.shown))
const amount = (n: number) => label(`${n} 条`, `${n} ${n === 1 ? 'record' : 'records'}`)
const action = computed(() => all.value
  ? label(`删除全部 ${count.value} 条`, `Delete all ${count.value}`)
  : label(`删除 ${count.value} 条`, `Delete ${count.value}`))

async function prepare() {
  if (pending.value) return
  pending.value = true
  message.value = ''
  try {
    preview.value = await history.previewClear()
  } catch (cause) {
    message.value = String(cause)
  } finally {
    pending.value = false
  }
}
onMounted(prepare)

async function confirm(event: MouseEvent) {
  if (!preview.value || submitting.value || !count.value || event.detail > 1) return
  submitting.value = true
  const confirmed = count.value
  message.value = ''
  try {
    const changed = await history.clearHistory(preview.value, all.value)
    if (!changed) {
      emit('cleared', confirmed)
      return
    }
    preview.value = changed
    message.value = label('记录已变化，本次未删除。请重新核对范围和数量。', 'History changed. Nothing was deleted. Review the scope and count again.')
  } catch (cause) {
    message.value = String(cause)
  } finally {
    submitting.value = false
  }
  await nextTick()
  cancel.value?.focus()
}
</script>

<template>
  <Modal :visible="true" :title="app.t('history.clear_confirm_title')" icon="pi pi-trash" size="sm" layer="nested"
    :close-on-backdrop="!submitting" :close-on-escape="!submitting" :show-close-button="!submitting"
    :cancel-text="app.t('common.cancel')" @close="!submitting && emit('close')">
    <div class="clear-review" data-testid="history-clear-review">
      <p v-if="message" role="alert">{{ message }}</p>
      <p v-if="pending" role="status">{{ label('正在核对记录…', 'Checking records…') }}</p>
      <template v-if="preview">
        <label v-if="filtered" class="scope" :class="{ chosen: !all }">
          <input v-model="all" type="radio" name="cleanup" :value="false" :disabled="submitting" data-testid="history-clear-matching">
          <span>{{ label('当前筛选结果', 'Current filter') }}</span>
          <strong>{{ amount(preview.matching.count) }}</strong>
        </label>
        <label class="scope" :class="{ chosen: all }">
          <input v-if="filtered" v-model="all" type="radio" name="cleanup" :value="true" :disabled="submitting" data-testid="history-clear-all">
          <span>{{ label('全部历史记录', 'All history') }}</span>
          <strong>{{ amount(preview.all.count) }}</strong>
        </label>
        <div class="scope-hint">
          <p v-if="filtered && outside">{{ all
            ? label(`含筛选之外的 ${outside} 条记录。`, `Includes ${outside} outside this filter.`)
            : label(`将保留其余 ${outside} 条记录。`, `Keeps the other ${outside} records.`) }}</p>
          <p v-if="unseen">{{ label(`含列表中未显示的 ${unseen} 条记录。`, `Includes ${unseen} records beyond the loaded list.`) }}</p>
          <p>{{ app.t('history.clear_confirm_hint') }}</p>
        </div>
      </template>
    </div>
    <template #footer>
      <button ref="cancel" type="button" autofocus class="sheet-cancel" :disabled="submitting"
        data-testid="history-clear-cancel" @click="emit('close')">{{ app.t('common.cancel') }}</button>
      <button v-if="preview" type="button" class="sheet-danger" data-testid="history-clear-confirm"
        :disabled="submitting || !count" @click="confirm">{{ submitting ? label('正在删除…', 'Deleting…') : action }}</button>
      <button v-else-if="!pending" type="button" class="sheet-cancel" @click="prepare">{{ label('重试', 'Retry') }}</button>
    </template>
  </Modal>
</template>

<style scoped>
.clear-review {
  display: grid;
  gap: 8px;
  min-width: 0;
  font-size: clamp(14px, .85rem, 17px);
  color: var(--text-content);
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.clear-review [role=alert] { color: var(--work-warning); }
.scope {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--border-subtle);
  border-radius: 9px;
  cursor: pointer;
}
.scope:not(:has(input)) { cursor: default; }
.scope span { flex: 1; }
.scope input { accent-color: var(--dynamic-accent); width: 16px; height: 16px; flex: none; }
.scope strong { font-variant-numeric: tabular-nums; }
.scope.chosen { border-color: var(--dynamic-accent); background: color-mix(in srgb,var(--dynamic-accent) 9%,var(--bg-input)); }
.scope.chosen strong { color: var(--work-ink-accent, var(--dynamic-accent)); }
.scope-hint { color: var(--text-muted); }
.sheet-cancel:focus-visible,.scope:focus-within { outline: 2px solid var(--dynamic-accent); outline-offset: 2px; }
.sheet-danger:disabled { opacity: .5; }
@media (max-height: 480px) {
  .scope { padding: 6px 10px; }
  .clear-review { font-size: 14px; gap: 6px; }
}
</style>
