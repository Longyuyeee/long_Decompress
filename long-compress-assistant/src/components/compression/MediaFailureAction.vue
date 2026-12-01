<script setup lang="ts">
import { computed, ref } from 'vue'
import { open } from '@tauri-apps/api/dialog'
import Modal from '@/components/ui/Modal.vue'
import { describeMediaFailure } from '@/utils/mediaFailure'
import { extractErrorMessage } from '@/utils'

const props = defineProps<{ name: string; message?: string; stage?: string; outputDirectory?: string; disabled?: boolean }>()
const emit = defineEmits<{ retry: [directory?: string] }>()
const visible = ref(false)
const directory = ref('')
const choosing = ref(false)
const pickerError = ref('')
const inspecting = computed(() => props.outputDirectory === undefined)
const details = computed(() => describeMediaFailure(props.message || '', props.stage, inspecting.value))

function show() {
  directory.value = props.outputDirectory || ''
  pickerError.value = ''
  visible.value = true
}

async function chooseDirectory() {
  if (choosing.value || props.disabled) return
  choosing.value = true
  pickerError.value = ''
  try {
    const queued = import.meta.env.VITE_DESKTOP_E2E === '1'
      ? window.__LONG_DECOMPRESS_DESKTOP_E2E__?.takeDesktopDialogSelection() : undefined
    const selected = queued === undefined ? await open({ directory: true, multiple: false, title: '选择本项的输出目录' }) : queued
    if (typeof selected === 'string' && selected) directory.value = selected
  } catch (error) {
    pickerError.value = `无法选择输出目录：${extractErrorMessage(error)}`
  } finally {
    choosing.value = false
  }
}

function retry() {
  if (props.disabled || choosing.value) return
  visible.value = false
  emit('retry', directory.value === props.outputDirectory || inspecting.value ? undefined : directory.value)
}
</script>

<template>
  <button type="button" class="media-failure-link" data-testid="media-failure-open" @click="show">
    <i class="pi pi-info-circle" aria-hidden="true"></i> 查看失败原因
  </button>
  <Modal v-if="visible" v-model:visible="visible" size="sm" title="处理失败项" icon="pi pi-exclamation-circle" cancel-text="关闭"
    :close-on-backdrop="!choosing" :close-on-escape="!choosing" :show-close-button="!choosing">
    <div class="space-y-3 text-xs" data-testid="media-failure-detail">
      <div class="rounded-xl border border-subtle bg-input p-3">
        <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
          <strong class="text-sm">{{ details.title }}</strong>
          <span class="text-muted">{{ details.stage }}</span>
        </div>
        <p class="mt-1 break-all text-muted">{{ name }}</p>
        <p class="mt-2 leading-relaxed">{{ details.advice }}</p>
      </div>
      <div v-if="!inspecting" class="space-y-2">
        <p class="break-all"><span class="mr-2 text-muted">本项输出目录</span>{{ directory || '源文件所在目录' }}</p>
        <div class="flex flex-wrap gap-x-3 gap-y-1">
          <button type="button" class="media-failure-link" :disabled="disabled || choosing" data-testid="media-retry-directory" @click="chooseDirectory">选择目录</button>
          <button v-if="directory" type="button" class="media-failure-link" :disabled="disabled || choosing" @click="directory = ''">使用源目录</button>
        </div>
        <p v-if="pickerError" class="break-all text-red-500" role="alert">{{ pickerError }}</p>
      </div>
      <details v-if="message">
        <summary class="cursor-pointer text-primary">查看原始错误</summary>
        <pre class="mt-2 max-h-28 overflow-auto whitespace-pre-wrap text-muted [overflow-wrap:anywhere]">{{ message }}</pre>
      </details>
    </div>
    <template #footer>
      <button type="button" class="rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50"
        :disabled="disabled || choosing" data-testid="media-retry-commit" @click="retry">{{ inspecting ? '重新分析' : '仅重试此项' }}</button>
    </template>
  </Modal>
</template>

<style scoped>
.media-failure-link { display:inline-flex;align-items:center;gap:.35rem;color:var(--dynamic-accent);font-size:.72rem;font-weight:750; }
.media-failure-link:not(:disabled):hover { text-decoration:underline; }
.media-failure-link:disabled { opacity:.5; }
</style>
