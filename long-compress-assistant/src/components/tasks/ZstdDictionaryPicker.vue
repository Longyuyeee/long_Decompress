<script setup lang="ts">
import { onUnmounted, ref } from 'vue'
import { open } from '@tauri-apps/api/dialog'
import { extractErrorMessage } from '@/utils'

defineProps<{ modelValue?: string; additional?: string[]; disabled?: boolean; testId?: string }>()
const emit = defineEmits<{
  'update:modelValue': [path: string]
  'update:additional': [paths: string[]]
  choosing: [busy: boolean]
}>()
const choosing = ref(false)
const error = ref('')
let disposed = false
onUnmounted(() => { disposed = true })

async function selectDictionary() {
  if (choosing.value) return
  choosing.value = true
  emit('choosing', true)
  error.value = ''
  try {
    const queued = import.meta.env.VITE_DESKTOP_E2E === '1'
      ? window.__LONG_DECOMPRESS_DESKTOP_E2E__?.takeDesktopDialogSelection()
      : undefined
    const selected = queued !== undefined ? queued : await open({ multiple: true, title: '选择 Zstandard 字典文件（可多选）' })
    const paths = Array.isArray(selected) ? selected : selected ? [selected] : []
    if (disposed || !paths.length) return
    if (paths.length > 8) {
      error.value = '每次最多选择 8 份字典。本次选择未应用。'
      return
    }
    emit('update:additional', paths.slice(1))
    emit('update:modelValue', paths[0])
  } catch (cause) { error.value = extractErrorMessage(cause) }
  finally {
    choosing.value = false
    emit('choosing', false)
  }
}
</script>

<template>
  <div class="min-w-0 text-xs text-muted space-y-1.5" data-testid="task-zstd-dictionary">
    <div class="flex flex-wrap items-center gap-2">
      <button type="button" class="rounded-lg border border-subtle bg-card px-3 py-2 font-bold text-primary hover:border-primary"
        :disabled="choosing || disabled" :data-testid="testId || 'select-zstd-dictionary'" @click.stop="selectDictionary">
        <i class="pi pi-folder-open mr-1" aria-hidden="true" />{{ modelValue ? '更换字典' : '选择字典' }}
      </button>
      <span v-if="modelValue" role="status" class="text-content font-bold">本次字典 · {{ 1 + (additional?.length || 0) }} 份</span>
      <span v-else class="text-content">选择这份 ZIP 对应的 Zstandard 字典，可多选</span>
    </div>
    <ul v-if="modelValue" class="min-w-0 space-y-1">
      <li v-for="(file, i) in [modelValue, ...(additional || [])]" :key="i" :title="file" class="break-all">{{ file.split(/[\\/]/).pop() }}</li>
    </ul>
    <p>保留原包，同名文件自动改名。重启后需要重新选择字典。</p>
    <p v-if="error" role="alert" class="text-red-500 break-all">{{ error }}</p>
  </div>
</template>
