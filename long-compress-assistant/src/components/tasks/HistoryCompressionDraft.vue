<script setup lang="ts">
import { open } from '@tauri-apps/api/dialog'
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { invoke } from '@tauri-apps/api/tauri'
import { useCompressionStore, type CompressionOptions, type FileObject } from '@/stores/compression'
import { useTaskStore } from '@/stores/task'
import type { TaskHistoryRecord } from '@/types/taskHistory'
import { copyExecutionConfig } from '@/types/executionConfig'
import CompressionSettingsPanel from '@/components/compression/CompressionSettingsPanel.vue'
import { COMPRESSIBLE_FORMATS, extensionForFormat } from '@/utils/compressionFormat'
import { standardSizeError } from '@/utils/archiveSizeUnits'

const props = defineProps<{ record: TaskHistoryRecord }>()
const store = useCompressionStore()
const tasks = useTaskStore()
const form = ref<HTMLFieldSetElement>()
const sources = ref('')
const sourceInput = ref<HTMLTextAreaElement>()
const missingSource = ref('')
async function replaceSource(directory: boolean) {
  const request = generation
  const missing = missingSource.value
  try {
    const replacement = await open({ directory, multiple: false })
    if (!replacement || typeof replacement !== 'string' || request !== generation || disposed || missingSource.value !== missing) return
    const rows = sources.value.split(/\r?\n/)
    if (rows.some(line => line.trim() === replacement && replacement !== missing)) {
      error.value = '这项来源已在列表中，请选择其他文件或文件夹。'
      return
    }
    sources.value = rows.map(line => line.trim() === missing ? replacement : line).join('\n')
    missingSource.value = error.value = ''
  } catch (cause) {
    if (!disposed && generation === request) error.value = '无法选择来源：' + String(cause)
  }
}
const output = ref('')
const settings = ref<CompressionOptions>({ ...store.globalSettings, password: '', deleteAfter: false })
const suggestion = ref<{ stem: string; file: string }>()
watch([output, () => settings.value.filename, () => settings.value.format, () => settings.value.splitArchive,
  () => !!settings.value.password, () => props.record.id], () => {
  if (suggestion.value) error.value = ''
  suggestion.value = undefined
})
async function outputAvailable(dir: string, options: CompressionOptions, fallback: string, request: number) {
  const suffix = '.' + extensionForFormat(options.format, options.password)
  const base = options.filename.trim() || fallback
  const stem = base.endsWith(suffix) ? base.slice(0, -suffix.length) : base
  const prefix = dir.replace(/[\\/]+$/, '') + (dir.includes('\\') ? '\\' : '/')
  const exists = async (name: string) => {
    const path = prefix + name + suffix
    if (await invoke<boolean>('path_exists', { path }) === true) return true
    if (!options.splitArchive) return false
    const first = suffix === '.rar' ? prefix + name + '.part1.rar' : path + '.001'
    return await invoke<boolean>('path_exists', { path: first }) === true
  }
  if (!await exists(stem)) return true
  for (let i = 1; i <= 50 && !disposed && request === generation; i++) {
    const next = stem + ' (' + i + ')'
    if (await exists(next)) continue
    if (!disposed && request === generation) suggestion.value = { stem: next, file: next + suffix }
    return false
  }
  if (!disposed && request === generation) error.value = '已有同名压缩包，请更改名称或输出目录。'
  return false
}
const busy = ref(false)
const error = ref('')
let disposed = false
let generation = 0
onUnmounted(() => { disposed = true; generation++; settings.value.password = '' })
const restored = computed(() => {
  const config = props.record.executionConfig
  if (config?.schemaVersion !== 1 || config.kind !== 'archive-compression' || !config.settings) return null
  const s = config.settings
  if (s.encryptFilenames !== undefined && (typeof s.encryptFilenames !== 'boolean'
    || (s.encryptFilenames && (!['7z', 'rar'].includes(s.format) || !config.passwordRequired)))) return null
  if (!COMPRESSIBLE_FORMATS.some(format => format.value === s.format)
    || !Number.isInteger(s.level) || s.level < 0 || s.level > 9
    || typeof config.outputDirectory !== 'string' || typeof config.passwordRequired !== 'boolean'
    || typeof s.filename !== 'string' || typeof s.splitSize !== 'string'
    || [s.splitArchive, s.keepStructure, s.verifyAfter, s.createSolidArchive].some(v => typeof v !== 'boolean')) return null
  return config
})
const created = computed(() => store.groups.some(group => group.retryOfTaskId === props.record.id)
  || tasks.tasks.some(task => task.retryOfTaskId === props.record.id))
const signature = () => JSON.stringify([sources.value, output.value, settings.value])
const baseline = ref('')
const dirty = computed(() => !created.value && signature() !== baseline.value)
watch(() => props.record.id, () => {
  generation++
  missingSource.value = ''
  sources.value = props.record.sourcePaths.join('\n')
  output.value = restored.value?.outputDirectory || ''
  const config = restored.value && copyExecutionConfig(restored.value)
  settings.value = { ...(config?.kind === 'archive-compression' ? config.settings : store.globalSettings), password: '', deleteAfter: false }
  error.value = ''
  baseline.value = signature()
}, { immediate: true })

async function createDraft() {
  if (busy.value || created.value) return
  missingSource.value = ''
  error.value = ''
  suggestion.value = undefined
  const paths = [...new Set(sources.value.split(/\r?\n/).map(path => path.trim()).filter(Boolean))]
  const destination = output.value.trim()
  const confirmed = { ...settings.value }
  const splitError = standardSizeError(confirmed)
  if (splitError) { error.value = splitError; return }
  const id = props.record.id
  const name = props.record.name
  const request = generation
  if (!paths.length || !destination) { error.value = '请确认来源文件并选择本次输出目录'; return }
  const requireEncryption = !!restored.value?.passwordRequired
  if (requireEncryption && !confirmed.password) {
    error.value = '上次任务使用了加密，请重新填写本次密码。'
    form.value?.querySelector<HTMLInputElement>('[data-testid="compression-password-input"]')?.focus()
    return
  }
  busy.value = true
  let checking = ''
  try {
    const files: FileObject[] = []
    for (const path of paths) {
      checking = path
      const info = await invoke<{ name: string; size: number; is_dir: boolean }>('get_file_info', { path })
      if (disposed || generation !== request) return
      files.push({ path, name: info.name, size: info.size, isDirectory: info.is_dir, type: info.is_dir ? 'directory' : 'file' })
    }
    checking = ''
    const directory = await invoke<{ is_dir: boolean }>('get_file_info', { path: destination })
    if (!directory.is_dir) throw new Error('输出位置不是目录，请重新选择')
    if (disposed || generation !== request) return
    if (!await outputAvailable(destination, confirmed, name, request) || disposed || generation !== request) return
    store.addHistoryDraft(files, name, confirmed, destination, id, requireEncryption)
    settings.value.password = ''
  } catch (cause) {
    if (disposed || generation !== request) return
    missingSource.value = checking
    error.value = checking ? '无法读取 ' + checking + '：' + String(cause).replace(/^Error: /,'') : '无法创建草稿：' + String(cause)
  } finally {
    busy.value = false
    if (!disposed && generation === request && missingSource.value) {
      await nextTick()
      const field = sourceInput.value
      if (field && generation === request) {
        const line = field.value.split('\n').findIndex(item => item.trim() === checking)
        const start = field.value.split('\n',line).reduce((offset, item) => offset + item.length + 1, 0)
        field.focus()
        field.setSelectionRange(start, field.value.indexOf(checking,start) + checking.length)
        field.scrollIntoView?.({ block:'nearest' })
      }
    }
  }
}
defineExpose({ createDraft, created, error, dirty, busy })
</script>

<template>
  <section class="detail-section" data-testid="history-compression-draft">
    <h3>再次压缩</h3>
    <p class="text-xs text-muted my-3" data-testid="compression-restore-notice">{{ restored ? '已带入上次执行参数，请确认后创建新草稿。' : '这条历史没有完整的可恢复配置，请重新设置；下方是当前默认参数，不是上次配置。' }}</p>
    <p class="text-xs text-muted mb-3">不会自动启动，不改写原记录；密码需重新填写，删除来源默认关闭。</p>
    <fieldset ref="form" :disabled="busy || created" class="min-w-0 space-y-3">
      <label class="block text-sm">来源文件或目录（每行一个）<textarea ref="sourceInput" v-model="sources" @input="missingSource = error = ''" data-testid="compression-retry-sources" class="retry-path w-full" rows="3" /></label>
      <div v-if="missingSource" class="space-y-2" data-testid="retry-replace-source">
        <p role="alert" class="text-sm font-semibold break-all">{{ error }}</p>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="sheet-secondary" @click="replaceSource(false)">另选文件</button>
          <button type="button" class="sheet-secondary" @click="replaceSource(true)">另选文件夹</button>
        </div>
      </div>
      <label class="block text-sm">本次输出目录<input v-model="output" data-testid="compression-retry-output" class="retry-path w-full" /></label>
      <CompressionSettingsPanel :require-encryption="!!restored?.passwordRequired" lock-encryption v-model="settings" v-model:output-path="output" :compact="true" :show-output-path="false" />
      <div v-if="suggestion" class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-subtle p-3 text-sm" role="status">
        <span>已有同名压缩包</span>
        <button type="button" data-testid="compression-retry-use-name" class="retry-path max-w-full break-all font-bold text-primary"
          @click="settings.filename = suggestion.stem">使用 {{ suggestion.file }}</button>
      </div>
      <button class="retry-path w-full" data-testid="compression-retry-create" @click="createDraft">{{ busy ? '正在检查来源…' : '创建待执行压缩草稿' }}</button>
    </fieldset>
    <p v-if="error && !missingSource" role="alert" class="text-sm text-red-500 mt-2 break-words">{{ error }}</p>
    <p v-if="created" role="status" class="text-sm mt-3">草稿已创建。<a href="#/compress" class="text-primary underline">前往压缩中心确认并启动</a></p>
  </section>
</template>

<style scoped>
.retry-path { min-width: 0; border: 1px solid var(--border-subtle); border-radius: .75rem; padding: .6rem .8rem; color: var(--text-base); background: var(--bg-card); }
fieldset:disabled { opacity: .65; }
</style>
