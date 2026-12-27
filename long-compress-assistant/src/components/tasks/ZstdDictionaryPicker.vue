<script setup lang="ts">
import { onUnmounted, ref } from 'vue'
import { open } from '@tauri-apps/api/dialog'
import { extractErrorMessage } from '@/utils'

defineProps<{ modelValue?: string; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [path: string] }>()
const choosing = ref(false)
const error = ref('')
let disposed = false
onUnmounted(() => { disposed = true })

async function selectDictionary() {
  if (choosing.value) return
  choosing.value = true
  error.value = ''
  try {
    const queued = import.meta.env.VITE_DESKTOP_E2E === '1'
      ? window.__LONG_DECOMPRESS_DESKTOP_E2E__?.takeDesktopDialogSelection()
      : undefined
    const path = queued !== undefined ? queued : await open({ multiple: false, title: '选择 Zstandard 字典文件' })
    if (!disposed && typeof path === 'string' && path) emit('update:modelValue', path)
  } catch (cause) { error.value = extractErrorMessage(cause) }
  finally { choosing.value = false }
}
</script>

<template>
  <div class="min-w-0 text-xs text-muted space-y-1.5" data-testid="task-zstd-dictionary">
    <div class="flex flex-wrap items-center gap-2">
      <button type="button" class="rounded-lg border border-subtle bg-card px-3 py-2 font-bold text-primary hover:border-primary"
        :disabled="choosing || disabled" data-testid="select-zstd-dictionary" @click.stop="selectDictionary">
        <i class="pi pi-folder-open mr-1" aria-hidden="true" />{{ modelValue ? '更换字典' : '选择字典' }}
      </button>
      <span v-if="modelValue" class="break-all" :title="modelValue"><strong class="text-content">本次字典</strong> {{ modelValue.split(/[\\/]/).pop() }}</span>
      <span v-else class="text-content">需要这份 ZIP 对应的 Zstandard 字典</span>
    </div>
    <p>保留原包，同名文件自动改名。重启后需要重新选择字典。</p>
    <p v-if="error" role="alert" class="text-red-500 break-all">{{ error }}</p>
  </div>
</template>
