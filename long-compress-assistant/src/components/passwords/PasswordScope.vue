<script setup lang="ts">
import { computed, ref } from 'vue'
import { open } from '@tauri-apps/api/dialog'
import { invoke } from '@tauri-apps/api/tauri'
import ThemedSelect from '@/components/ui/ThemedSelect.vue'
import HelpHint from '@/components/ui/HelpHint.vue'
import { useAppStore } from '@/stores/app'
import type { emptyScope } from '@/utils/vaultScope'

type Scope = ReturnType<typeof emptyScope>
const props = defineProps<{ modelValue: Scope }>()
const emit = defineEmits<{ 'update:modelValue': [value: Scope] }>()
const app = useAppStore()
const count = computed(() => Object.values(props.modelValue).filter(Boolean).length)
function change(patch: Partial<Scope>) {
  emit('update:modelValue', { ...props.modelValue, ...patch })
}

const names = ref<string[]>([])
const loading = ref(false)
const failed = ref(false)
const workflowOptions = computed(() => {
  const saved = props.modelValue.workflow
  const options = names.value.map(value => ({ value, label: value }))
  if (saved && !names.value.includes(saved)) {
    const suffix = loading.value || failed.value ? '' : app.t('scope.missing')
    options.unshift({ value: saved, label: saved + suffix })
  }
  const label = loading.value ? app.t('scope.loading') : failed.value ? app.t('scope.any') : names.value.length ? app.t('scope.any') : app.t('scope.empty')
  return [{ value: '', label }, ...options]
})
async function loadWorkflows() {
  if (loading.value) return
  loading.value = true
  failed.value = false
  try {
    const state = await invoke<{ plans: {name: string}[] }>('workflow_state')
    names.value = [...new Set(state.plans.map(plan => plan.name.trim()).filter(Boolean))]
  } catch { failed.value = true }
  finally { loading.value = false }
}
async function pick(folder: boolean) {
  try {
    const path = await open({
      directory: folder, multiple: false,
      title: folder ? app.t('scope.folder_title') : app.t('scope.archive'),
      defaultPath: props.modelValue.folder || undefined,
    })
    if (typeof path === 'string' && path) {
      change(folder ? { folder: path } : { name: path.split(/[\\/]/).pop() || '' })
    }
  } catch {
    app.setError(folder ? app.t('scope.folder_error') : app.t('scope.file_error'))
  }
}
</script>
<template>
  <details class="scope-box" @toggle="($event.target as HTMLDetailsElement).open && loadWorkflows()">
    <summary>{{ app.t('scope.title') }}<small v-if="count">{{ app.t('scope.count').replace('{0}', String(count)) }}</small></summary>
    <div class="scope-fields">
      <div>
        <div class="scope-caption">{{ app.t('scope.folder') }}</div>
        <div class="scope-row">
          <button type="button" class="folder" data-testid="scope-folder" :title="modelValue.folder" @click="pick(true)">
            <i class="pi pi-folder-open" aria-hidden="true"/><span>{{ modelValue.folder || app.t('scope.choose') }}</span>
          </button>
          <button v-if="modelValue.folder" type="button" :aria-label="app.t('scope.reset')" @click="change({ folder: '' })">{{ app.t('scope.clear') }}</button>
        </div>
      </div>
      <div>
        <label for="scope-name" class="scope-caption">{{ app.t('scope.match') }}</label>
        <div class="scope-row">
          <input id="scope-name" type="search" :placeholder="app.t('scope.keyword')" :value="modelValue.name"
            @input="change({name: ($event.target as HTMLInputElement).value})">
          <button type="button" @click="pick(false)">{{ app.t('scope.file') }}</button>
        </div>
      </div>
      <div>
        <div class="scope-caption">{{ app.t('scope.workflow') }}</div>
        <ThemedSelect test-id="scope-workflow" :aria-label="app.t('scope.workflow')" floating
          :model-value="modelValue.workflow" :options="workflowOptions" :disabled="loading || (!names.length && !modelValue.workflow)"
          @update:model-value="change({workflow: $event})" />
        <button v-if="failed" type="button" class="retry" @click="loadWorkflows">{{ app.t('scope.retry') }}</button>
      </div>
      <div class="scope-row">
        <label><input type="checkbox" :checked="modelValue.batch" @change="change({batch: ($event.target as HTMLInputElement).checked})"> {{ app.t('scope.batch') }}</label>
        <HelpHint :label="app.t('scope.help')">{{ app.t('scope.explain') }}</HelpHint>
      </div>
    </div>
  </details>
</template>
<style scoped>
.scope-box { font-size: .875rem; border: 1px solid var(--border-subtle); padding: .7rem .8rem; border-radius: .75rem; min-width: 0; }
summary { cursor: pointer; font-weight: 700; }
summary small { float: right; color: var(--text-muted); font-weight: 500; }
.scope-fields { display:grid; grid-template-columns:minmax(0,1fr); gap:.8rem; margin-top:.75rem; padding-top:.75rem; border-top:1px solid var(--border-subtle); }
.scope-caption { display:block; color:var(--text-muted); margin-bottom:.3rem; font-size:.8125rem; font-weight:600; }
.scope-row { display:flex; align-items:center; gap:.5rem; flex-wrap:wrap; }
.scope-row :is(button,input[type=search]) {
  display:flex; align-items:center; gap:.5rem; padding:.56rem .65rem;
  color:var(--text-base); border-radius:.55rem; border:1px solid var(--border-subtle); background:var(--bg-input);
}
.scope-row :is(button:hover,input:focus) { border-color:var(--dynamic-accent); }
.scope-row :is(input[type=search],.folder) { min-width: min(100%, 7rem); flex:1; }
.folder span { overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }
.retry { color:var(--text-base); text-decoration:underline; margin-top:.35rem; }
</style>
