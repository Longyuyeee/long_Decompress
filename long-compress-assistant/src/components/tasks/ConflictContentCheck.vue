<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { invoke } from '@tauri-apps/api/tauri'
import { useAppStore } from '@/stores/app'
import type { ConflictInfo } from '@/stores/task'

const props = defineProps<{ conflict: ConflictInfo; ready: boolean }>()
const app = useAppStore()
type State = 'size_same' | 'checking' | 'check_same' | 'check_different' | 'check_error' | 'check_changed'
const state = ref<State>('size_same')
const sameSize = computed(() => props.conflict.sourceSize === props.conflict.destSize)
const action = computed(() => state.value === 'checking' ? 'check_cancel'
  : state.value === 'size_same' ? 'check' : 'check_again')
const icon = computed(() => {
  if (state.value === 'checking') return 'pi-spin pi-spinner'
  if (state.value === 'check_same') return 'pi-check-circle'
  if (state.value === 'check_error' || state.value === 'check_changed') return 'pi-exclamation-circle'
  return 'pi-arrows-h'
})
let active: { taskId: string; requestId: string } | undefined

function reset() {
  const pending = active
  active = undefined
  state.value = 'size_same'
  if (pending) void invoke('cancel_conflict_comparison', pending).catch(() => {})
}

// A replacement conflict can have the same path as the previous one.
watch([() => props.conflict, () => props.conflict.destPath, sameSize, () => props.ready], reset, { flush: 'sync' })
onBeforeUnmount(reset)

async function check() {
  if (active) return reset()
  if (!sameSize.value || !props.ready || props.conflict.protectedInput) return
  const request = { taskId: props.conflict.taskId, requestId: crypto.randomUUID() }
  active = request
  state.value = 'checking'
  try {
    const result = await invoke<boolean>('compare_extraction_conflict', { ...request, destPath: props.conflict.destPath })
    if (active === request) state.value = result === true ? 'check_same' : result === false ? 'check_different' : 'check_error'
  } catch (error) {
    if (active === request) state.value = error === 'changed' ? 'check_changed' : 'check_error'
  } finally {
    if (active === request) active = undefined
  }
}
</script>

<template>
  <div class="content-check" :class="state" data-testid="conflict-content">
    <i class="pi" :class="icon" aria-hidden="true" />
    <span aria-live="polite">{{ app.t('conflict.' + (sameSize ? state : 'size_different')) }}</span>
    <!-- The observed target is stale. Only a fresh conflict can replace it. -->
    <button v-if="sameSize && state !== 'check_changed'" type="button" :disabled="!ready" @click="check" data-testid="conflict-compare">
      <i class="pi" :class="action === 'check_cancel' ? 'pi-times' : action === 'check' ? 'pi-search' : 'pi-refresh'" aria-hidden="true" />
      {{ app.t('conflict.' + action) }}
    </button>
  </div>
</template>

<style scoped>
.content-check {
  display: flex; align-items: center; gap: 9px; margin-top: 9px; min-height: 40px;
  padding: 5px 9px 5px 14px; border: 1px solid var(--sheet-edge);
  border-radius: var(--field-radius); background: var(--sheet-accent);
  font-size: var(--sheet-small); color: var(--text-content); line-height: 1.35;
}
.content-check > i { color: var(--dynamic-accent); }
.check_same > i { color: var(--work-success, var(--dynamic-accent)); }
.check_changed > i, .check_error > i { color: var(--work-danger, var(--text-content)); }
.content-check button {
  flex: none; margin-left: auto; display: inline-flex; align-items: center; gap: 6px;
  padding: 5px 12px; border-radius: var(--control-radius, 8px); border: 1px solid var(--sheet-edge);
  background: var(--bg-input); color: var(--text-content); font-size: inherit; font-weight: 600;
  transition: border-color .16s, background-color .16s;
}
.content-check button:is(:hover, :focus-visible):enabled { border-color: var(--dynamic-accent); background: var(--bg-card); }
.content-check button:disabled { opacity: .6; }
@media (max-height: 520px), (max-width: 540px) {
  .content-check { margin-top: 5px; padding: 3px 6px 3px 9px; min-height: 34px; font-size: clamp(12px, .8125rem, 15px); gap: 6px; }
  .content-check button { padding: 3px 8px; }
}
@media (prefers-reduced-motion: reduce) { .pi-spin { animation: none; } }
</style>
