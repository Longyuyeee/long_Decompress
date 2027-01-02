<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { open } from '@tauri-apps/api/dialog'
import { invoke } from '@tauri-apps/api/tauri'
interface Source { path: string; issue?: string; isDirectory?: boolean }
interface Metadata { name: string; size: number; is_dir: boolean }
const props = defineProps<{ sources: Source[]; needsPassword?: boolean }>()
const emit = defineEmits<{ replace: [index: number, path: string, metadata: Metadata]; password: [value: string] }>()
const password = ref(''), error = ref(''), busy = ref(false)
const missing = computed(() => props.sources.flatMap((source, index) => source.issue ? [{ source, index }] : []))
const fileName = (path: string) => path.split(/[\\/]/).pop() || path
let disposed = false
onBeforeUnmount(() => { disposed = true })

async function inspect(index: number, source: Source, path: string) {
  const info = await invoke<Metadata>('get_file_info', { path })
  if (!info || info.is_dir !== !!source.isDirectory) return false
  const current = props.sources[index]
  if (!disposed && current?.issue && current.path === source.path) emit('replace', index, path, info)
  return true
}

async function recheck() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  const items = missing.value
  let next = 0
  let failed = 0
  try {
    await Promise.all(Array.from({ length: Math.min(4, items.length) }, async () => {
      while (!disposed && next < items.length) {
        const { index, source } = items[next++]
        try { if (!await inspect(index, source, source.path)) failed++ }
        catch { failed++ }
      }
    }))
    if (failed) error.value = '仍有 ' + failed + ' 项无法读取，请检查原路径或重新选择。'
  } finally { busy.value = false }
}

async function replace(index: number, source: Source) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const path = await open({ multiple: false, directory: !!source.isDirectory, title: '重新选择来源' })
    if (typeof path === 'string' && !await inspect(index, source, path)) {
      error.value = source.isDirectory ? '请选择文件夹。' : '请选择文件。'
    }
  } catch { error.value = '无法读取所选来源，请重新选择。' }
  finally { busy.value = false }
}
</script>
<template>
  <div v-if="missing.length || needsPassword" class="draft-notice space-y-2 rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-xs" data-testid="draft-recovery-notice">
    <template v-if="missing.length">
      <div class="draft-source-row">
        <strong>{{ missing.length }} 项来源不可用</strong>
        <button type="button" class="rounded-lg border border-subtle px-2.5 py-1.5" data-testid="draft-recheck" :disabled="busy" @click="recheck">{{ busy ? '正在检查…' : '重新检查' }}</button>
      </div>
      <div v-for="{ source, index } in missing" :key="index + source.path" class="draft-source-row border-t border-subtle pt-2">
        <details>
          <summary :title="source.path">{{ fileName(source.path) }}</summary>
          <p class="mt-1 break-all text-muted select-text">{{ source.path }}</p>
        </details>
        <button type="button" :aria-label="'重新选择来源 ' + fileName(source.path)" :disabled="busy" @click="replace(index, source)">重新选择来源</button>
      </div>
    </template>
    <div v-if="needsPassword" class="space-y-2">
      <p class="text-muted">此任务使用过密码，恢复后请重新填写。</p>
      <div class="flex min-w-0 flex-wrap gap-2"><input v-model="password" type="password" autocomplete="off" class="min-w-0 flex-1 rounded-lg border border-subtle bg-input px-2.5 py-2" placeholder="输入密码；留空表示不再使用" /><button type="button" class="rounded-lg bg-primary px-3 py-2 text-white" @click="emit('password', password); password = ''">确认密码设置</button></div>
    </div>
    <p v-if="missing.length && error" role="alert" class="text-[var(--work-warning)]">{{ error }}</p>
  </div>
</template>
<style scoped>
.draft-notice { container: draft-notice / inline-size; color: var(--work-warning, var(--text-base)); }
.draft-source-row { display: flex; align-items: baseline; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
.draft-source-row details { flex: 1 1 7rem; min-width: 0; max-width: 100%; }
.draft-source-row summary { cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text-base); }
.draft-source-row button { color: var(--work-ink-accent, var(--text-base)); font-weight: 600; min-height: 30px; }
.draft-source-row button:hover { text-decoration: underline; }
@container draft-notice (max-width: 230px) {
  .draft-source-row details { flex-basis: 100%; }
  .draft-source-row button { margin-left: auto; }
}
</style>
