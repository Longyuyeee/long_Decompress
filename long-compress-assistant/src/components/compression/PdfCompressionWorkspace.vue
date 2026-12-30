<script setup lang="ts">
import MediaSizeTarget from './MediaSizeTarget.vue'
defineProps<{ toolbarTarget?: string }>()
import ResultActions from '@/components/tasks/ResultActions.vue'
import SavedLocationPicker from '@/components/ui/SavedLocationPicker.vue'
import { useSavedLocations } from '@/composables/useSavedLocations'
import { computed, onUnmounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { usePdfWorkspaceStore, type PdfWorkspaceItem } from '@/stores/pdfWorkspace'
import { open } from '@tauri-apps/api/dialog'
import EnhancedFileDropzone from '@/components/ui/EnhancedFileDropzone.vue'
import Modal from '@/components/ui/Modal.vue'
import { useTauriCommands } from '@/composables/useTauriCommands'
import { usePdfOptimizationBatch } from '@/composables/usePdfOptimizationBatch'
import { useAppStore } from '@/stores/app'
import { useUIStore } from '@/stores/ui'
import { useTaskStore, type Task } from '@/stores/task'
import MediaFailureAction from './MediaFailureAction.vue'
import {
  buildPdfConfigurationDraft,
  isPdfCandidate,
  type PdfOptimizationMode,
} from '@/utils/pdfOptimizationWorkspace'

interface SelectedFile { name: string, path: string, size: number, isDirectory: boolean }

const appStore = useAppStore()
const ui = useUIStore()
const taskStore = useTaskStore()
const commands = useTauriCommands()
const pdfBatch = usePdfOptimizationBatch()
const workspace = usePdfWorkspaceStore()
const { items, outputDirectory } = storeToRefs(workspace)
const { analyze } = workspace
onUnmounted(() => items.value.forEach(item => { item.password = '' }))
const selectionError = ref('')
const pdfTarget = ref<number>()
const targetDraft = ref<number>()
const outputDirectoryDraft = ref('')
const showBatchSettings = ref(false)
const { isRunning } = pdfBatch

const formatBytes = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 ** 2).toFixed(2)} MB`
}

const fileName = (path: string) => path.split(/[\\/]/).filter(Boolean).pop() || path
const draftFor = (item: PdfWorkspaceItem) => {
  if (!item.report) return null
  const draft = buildPdfConfigurationDraft(item.report, item.mode, item.riskConfirmed)
  const directory = item.outputDirectory ?? outputDirectory.value
  if (directory.trim()) draft.proposedOutput = `${directory.replace(/[\\/]+$/, '')}/${fileName(draft.proposedOutput)}`
  return draft
}

watch(() => items.value.map(item => `${item.id}:${item.status}`).join('|'), () => {
  items.value.filter(item => item.status === 'analyzing' && !item.report).forEach(item => void analyze(item))
}, { immediate: true })

const onFilesSelected = async (files: SelectedFile[]) => {
  selectionError.value = ''
  const rejected = files.filter(file => !isPdfCandidate(file))
  if (rejected.length) selectionError.value = `已拒绝 ${rejected.length} 个非 PDF 或目录输入。`
  for (const file of files.filter(isPdfCandidate)) {
    if (items.value.some(item => item.path.toLowerCase() === file.path.toLowerCase())) continue
    const item: PdfWorkspaceItem = {
      id: globalThis.crypto?.randomUUID?.() || `pdf-item-${Date.now()}-${items.value.length}`,
      path: file.path, name: file.name || fileName(file.path), status: 'analyzing', report: null,
      mode: 'lossless-organization', password: '', riskConfirmed: false, frozen: false,
      allowLargerOutput: false, taskId: null, error: '',
    }
    items.value.push(item)
    await analyze(items.value[items.value.length - 1])
  }
}

const chooseMode = (item: PdfWorkspaceItem, mode: PdfOptimizationMode) => {
  if (item.frozen) return
  item.mode = mode
  item.riskConfirmed = false
}

const freeze = (item: PdfWorkspaceItem) => {
  if (draftFor(item)?.canFreeze) item.frozen = true
}

const readyCount = computed(() => items.value.filter(item => item.frozen).length)
const taskFor = (item: PdfWorkspaceItem): Task | undefined => item.taskId
  ? taskStore.tasks.find(task => task.id === item.taskId)
  : undefined
const canRetry = (item: PdfWorkspaceItem) => {
  const task = taskFor(item)
  return !task || task.status === 'failed' || task.status === 'cancelled'
}
const runnableItems = computed(() => items.value.filter(item => item.frozen && canRetry(item)))
const canStart = computed(() => !isRunning.value && runnableItems.value.length > 0)

const openBatchSettings = () => {
  outputDirectoryDraft.value = outputDirectory.value
  targetDraft.value = pdfTarget.value
  showBatchSettings.value = true
}
const cancelBatchSettings = () => {
  outputDirectoryDraft.value = outputDirectory.value
  showBatchSettings.value = false
}
const saveBatchSettings = () => {
  pdfTarget.value = targetDraft.value
  outputDirectory.value = outputDirectoryDraft.value
  showBatchSettings.value = false
}

const chooseOutputDirectory = async () => {
  try {
    const queued = import.meta.env.VITE_DESKTOP_E2E === '1'
      ? window.__LONG_DECOMPRESS_DESKTOP_E2E__?.takeDesktopDialogSelection()
      : undefined
    const selected = queued === undefined
      ? await open({ directory: true, multiple: false, title: '选择 PDF 输出目录' })
      : queued
    if (selected && !Array.isArray(selected)) {
      outputDirectoryDraft.value = selected
      useSavedLocations().remember(selected)
    }
  } catch (error) {
    appStore.setError(`无法选择 PDF 输出目录：${String(error)}`)
  }
}

const failedItems = computed(() => runnableItems.value.filter(item => taskFor(item)?.status === 'failed'))
const startPdfOptimization = async (selected?: PdfWorkspaceItem, directory?: string, failedOnly = false) => {
  const sources = selected ? runnableItems.value.filter(item => item.id === selected.id) : failedOnly ? failedItems.value : runnableItems.value
  if (!sources.length || isRunning.value) return
  for (const item of sources) item.measuredGoal = item.targetMiB === undefined ? pdfTarget.value : item.targetMiB ?? undefined
  if (selected && directory !== undefined) selected.outputDirectory = directory
  try {
    const results = await pdfBatch.runPdfBatch(
      sources.map(item => ({
        id: item.id,
        name: item.name,
        path: item.path,
        mode: item.mode,
        retryOfTaskId: taskFor(item)?.status === 'failed' ? taskFor(item)?.id : item.retryOfTaskId,
        outputDirectory: item.outputDirectory,
        confirmedLossyImageChanges: item.riskConfirmed,
        allowLargerOutput: item.allowLargerOutput,
      })),
      outputDirectory.value || null,
      appStore.settings.preserveMarkOfWeb,
      (itemId, taskId) => {
        const item = items.value.find(candidate => candidate.id === itemId)
        if (item) item.taskId = taskId
      },
    )
    const published = results.filter(result => result.status === 'published').length
    const failed = results.filter(result => result.status === 'failed').length
    const cancelled = results.filter(result => result.status === 'cancelled').length
    const summary = `PDF 处理结束：${published} 个完成，${failed} 个失败，${cancelled} 个取消`
    if (failed) appStore.setError(summary)
    else if (cancelled) ui.recordEvent('info', 'PDF 压缩', summary)
    else ui.recordEvent('success', 'PDF 压缩', summary)
  } catch (error) {
    appStore.setError(`PDF 批量处理失败：${String(error)}`)
  }
}

const openPublishedPdf = async (item: PdfWorkspaceItem) => {
  const path = taskFor(item)?.outputPath
  if (!path) return
  try {
    await commands.openPdfOutputWithDefaultApplication(path)
    appStore.setSuccess('已将 PDF 交给系统默认阅读器')
  } catch (error) {
    appStore.setError(`无法使用默认阅读器打开 PDF：${String(error)}`)
  }
}
</script>

<template>
  <section class="pdf-workspace" data-testid="pdf-compression-workspace">
    <Teleport defer :to="toolbarTarget || 'body'" :disabled="!toolbarTarget"><header class="workspace-toolbar">
      <div class="header-actions">
        <span v-if="items.length" class="ready-summary">{{ readyCount }} / {{ items.length }} 已锁定</span>
        <button type="button" class="secondary-action" :aria-expanded="showBatchSettings" data-testid="pdf-toggle-batch-settings" @click="openBatchSettings"><i class="pi pi-sliders-h"></i>批量设置</button>
        <button v-if="!isRunning && failedItems.length" type="button" class="secondary-action" :disabled="!canStart"
          @click="startPdfOptimization(undefined, undefined, true)"><i class="pi pi-replay"></i>仅重试失败项（{{ failedItems.length }}）</button>
        <button v-if="isRunning" type="button" class="danger-action" data-testid="pdf-cancel-batch" @click="$event.detail <= 1 && pdfBatch.cancelPdfBatch()"><i class="pi pi-stop-circle"></i>取消 PDF 压缩</button>
        <button v-else type="button" class="primary-action" data-testid="pdf-start-batch" :disabled="!canStart" @click="startPdfOptimization()"><i class="pi pi-play-circle"></i>开始 PDF 压缩</button>
      </div>
    </header></Teleport>

    <EnhancedFileDropzone
      :compact="items.length > 0"
      accept="pdf"
      hint="添加需要分析的 PDF"
      sub-hint="支持加密 PDF，添加后可填写密码"
      picker-title="选择 PDF"
      @files-selected="onFilesSelected"
    />
    <p v-if="selectionError" class="selection-error">{{ selectionError }}</p>

    <div v-if="items.length" class="draft-list workspace-scroll-region custom-scrollbar" data-testid="pdf-workspace-scroll-region">
      <article v-for="item in items" :key="item.path" class="draft-card" data-testid="pdf-draft-card">
        <div class="card-title">
          <div class="file-icon"><i class="pi pi-file-pdf"></i></div>
          <div class="file-heading"><h3>{{ item.name }}</h3><p :title="item.path">{{ item.path }}</p></div>
          <span class="status" :class="item.status">{{ item.frozen ? '配置已锁定' : item.status === 'analyzing' ? '分析中' : item.status === 'password-required' ? '需要密码' : item.status === 'ready' ? '可配置' : item.status === 'blocked' ? '仅可分析' : '分析失败' }}</span>
          <button type="button" class="icon-button" data-testid="pdf-remove" aria-label="移除 PDF" :disabled="isRunning" @click="items = items.filter(candidate => candidate !== item)"><i class="pi pi-times"></i></button>
        </div>

        <div v-if="item.status === 'analyzing'" class="loading"><i class="pi pi-spin pi-spinner"></i> 正在读取真实 PDF 结构…</div>
        <label v-if="item.outputDirectory !== undefined" class="block text-xs text-muted my-3">本次独立输出目录（留空使用源目录）<input v-model="item.outputDirectory" :disabled="isRunning || item.frozen" class="w-full min-w-0 mt-1 p-2 rounded-lg border border-subtle bg-card text-content" data-testid="pdf-retry-output" /></label>

        <template v-if="item.report">
          <div class="fact-grid">
            <div><span>页数</span><strong>{{ item.report.pageCount ?? '待解锁' }}</strong></div>
            <div><span>文件大小</span><strong>{{ formatBytes(item.report.inputBytes) }}</strong></div>
            <div><span>加密</span><strong>{{ item.report.encrypted ? (item.report.passwordState === 'accepted' ? '是 · 密码已验证' : '是 · 待验证') : '否' }}</strong></div>
            <div><span>数字签名</span><strong>{{ item.report.hasDigitalSignature == null ? '待解锁' : item.report.hasDigitalSignature ? `有（${item.report.signatureFieldNames.length}）` : '无' }}</strong></div>
            <div><span>表单字段</span><strong>{{ item.report.hasFormFields == null ? '待解锁' : item.report.hasFormFields ? item.report.formFieldNames.length : 0 }}</strong></div>
            <div><span>附件</span><strong>{{ item.report.hasAttachments == null ? '待解锁' : item.report.hasAttachments ? item.report.attachmentNames.length : 0 }}</strong></div>
            <div><span>书签/大纲</span><strong>{{ item.report.outlineCount ?? '待解锁' }}</strong></div>
          </div>

          <div v-if="item.status === 'password-required'" class="password-panel">
            <div><strong>需要正确密码才能完成结构分析</strong><p>填写密码后重新分析。</p></div>
            <input v-model="item.password" data-testid="pdf-password-input" type="password" autocomplete="off" placeholder="输入 PDF 密码" @keyup.enter="item.password && analyze(item, item.password)" />
            <button type="button" data-testid="pdf-password-analyze" :disabled="!item.password" @click="analyze(item, item.password)">验证并继续分析</button>
          </div>

          <template v-if="item.report.analysisComplete">
            <MediaSizeTarget v-if="!taskFor(item) || taskFor(item)?.status === 'failed'" kind="pdf" :disabled="isRunning"
              :model-value="item.targetMiB === undefined ? pdfTarget : item.targetMiB ?? undefined"
              @update:model-value="item.targetMiB = $event ?? null" />
            <button v-if="item.targetMiB !== undefined && taskFor(item)?.status !== 'completed'" type="button"
              class="text-xs text-primary" :disabled="isRunning" @click="item.targetMiB = undefined">恢复批量目标</button>
            <div class="mode-grid" :class="{ locked: item.frozen }">
              <button type="button" data-testid="pdf-mode-lossless" :class="{ selected: item.mode === 'lossless-organization' }" :disabled="item.frozen" @click="chooseMode(item, 'lossless-organization')">
                <span>推荐</span><strong>无损整理</strong><small>整理对象流与通用压缩，不改变可见页面内容。</small>
              </button>
              <button type="button" data-testid="pdf-mode-image" :class="{ selected: item.mode === 'compatible-image-optimization' }" :disabled="item.frozen" @click="chooseMode(item, 'compatible-image-optimization')">
                <span class="risk-label">有损</span><strong>兼容图片优化</strong><small>可能重新编码合格图片，像素和编码数据可能不可逆变化。</small>
              </button>
            </div>

            <label v-if="item.mode === 'compatible-image-optimization'" class="risk-confirmation">
              <input v-model="item.riskConfirmed" data-testid="pdf-risk-confirmation" type="checkbox" :disabled="item.frozen" />
              <span>我已了解：图片优化可能改变画质，无法还原。</span>
            </label>

            <label class="larger-output-confirmation">
              <input v-model="item.allowLargerOutput" data-testid="pdf-allow-larger-output" type="checkbox" :disabled="item.frozen || isRunning" />
              <span><strong>仍保留比原文件更大的结果</strong>（默认关闭）。开启后只有结构验证全部通过才会发布，但可能增加占用空间。</span>
            </label>

            <div v-if="draftFor(item)" class="output-preview" data-testid="pdf-output-preview">
              <span>建议的新文件</span><strong>{{ draftFor(item)?.proposedOutput }}</strong>
              <small>源文件不会被覆盖；输出大小不保证小于输入。</small>
            </div>

            <div v-if="item.report.hasDigitalSignature" class="signature-warning">
              <i class="pi pi-ban"></i><div><strong>含数字签名：当前仅可分析</strong><p>修改会使签名失效，因此仅显示分析结果。</p></div>
            </div>
            <ul v-if="draftFor(item)?.blockingReasons.length" class="blocking-list">
              <li v-for="reason in draftFor(item)?.blockingReasons" :key="reason">{{ reason }}</li>
            </ul>

            <div class="card-actions">
              <div v-if="taskFor(item)" class="execution-result">
                <span>{{ taskFor(item)!.status === 'failed' ? '处理失败' : taskFor(item)!.status === 'completed' ? '已完成' : taskFor(item)!.status === 'cancelled' ? '已取消' : '处理中' }}</span>
                <MediaSizeTarget v-if="taskFor(item)!.status === 'completed'" kind="pdf" result :model-value="item.measuredGoal" :actual="taskFor(item)!.outputBytes" />
                <strong v-if="taskFor(item)!.outputBytes">{{ formatBytes(taskFor(item)!.outputBytes || 0) }} · {{ taskFor(item)!.metrics?.media?.pageCount ?? item.report.pageCount }} 页</strong>
                <button v-if="taskFor(item)!.status === 'completed'" type="button" data-testid="pdf-open-default-app" @click="openPublishedPdf(item)">默认阅读器打开</button>
                <ResultActions v-if="taskFor(item)!.status === 'completed'" :path="taskFor(item)!.outputPath" />
              </div>
              <button v-if="item.frozen" type="button" class="secondary-action" :disabled="isRunning" @click="item.frozen = false">解除锁定</button>
              <button v-else type="button" class="primary-action" data-testid="pdf-freeze-configuration" :disabled="!draftFor(item)?.canFreeze || isRunning" @click="freeze(item)">锁定执行配置</button>
            </div>
          </template>
        </template>
        <div v-if="item.error" class="flex flex-wrap items-center gap-2">
          <p class="analysis-error min-w-0 break-words" role="alert">{{ item.error }}</p>
          <button v-if="item.status === 'failed'" type="button" class="secondary-action" data-testid="pdf-retry-analysis" @click="analyze(item)">重新分析</button>
        </div>
        <MediaFailureAction v-if="taskFor(item)?.status === 'failed'" :name="item.name" :message="taskFor(item)?.error" :stage="taskFor(item)?.stage"
          :output-directory="item.outputDirectory ?? outputDirectory" :disabled="isRunning || !item.frozen"
          @retry="startPdfOptimization(item, $event)" />
      </article>
    </div>

    <Modal :visible="showBatchSettings" size="md" title="PDF 批量设置" description="设置结果保存位置和每份 PDF 的体积目标" description-as-help icon="pi pi-sliders-h" @update:visible="showBatchSettings = $event" @close="cancelBatchSettings">
      <MediaSizeTarget v-model="targetDraft" kind="pdf" :disabled="isRunning" />
      <SavedLocationPicker :current="outputDirectoryDraft" :disabled="isRunning" @select="outputDirectoryDraft = $event" />
      <div class="output-directory dialog-directory">
        <div><span>输出目录</span><strong :title="outputDirectoryDraft">{{ outputDirectoryDraft || '与源文件同目录' }}</strong></div>
        <button type="button" :disabled="isRunning" data-testid="pdf-output-directory" @click="chooseOutputDirectory"><i class="pi pi-folder-open"></i>选择目录</button>
      </div>
      <template #footer>
        <button type="button" class="dialog-cancel" @click="cancelBatchSettings">取消</button>
        <button type="button" class="dialog-save" data-testid="pdf-save-batch-settings" :disabled="isRunning" @click="saveBatchSettings">保存设置</button>
      </template>
    </Modal>
  </section>
</template>

<style scoped>
.pdf-workspace { box-sizing: border-box; display:flex; width: 100%; max-width: 100%; min-width:0; min-height: 0; flex:1; flex-direction:column; overflow: hidden; padding: .1rem; color: var(--text-content); }
.pdf-workspace > *, .draft-list, .draft-card { box-sizing: border-box; max-width: 100%; min-width: 0; }
.workspace-toolbar { display: flex; align-items: center; justify-content: flex-end; gap: 1rem; margin-bottom: .65rem; }
.ready-summary{color:var(--text-muted);font-size:.62rem;font-weight:800;white-space:nowrap}
.header-actions { display: flex; flex-shrink: 0; align-items: center; gap: .5rem; }.header-actions button { display: flex; height: 2.75rem; align-items: center; justify-content: center; gap: .4rem; border-radius: .8rem; padding: 0 .9rem; font-size: .7rem; font-weight: 900; white-space: nowrap; }.header-actions .secondary-action { width: 7.25rem; }.header-actions .primary-action,.header-actions .danger-action { width: 9.5rem; }.header-actions button i { width: 1rem; flex: 0 0 1rem; text-align: center; }.danger-action { color: white; background: #ef4444; }
.header-actions button,.output-directory button,.mode-grid button,.card-actions button { transition: transform .18s ease, box-shadow .18s ease, border-color .18s ease, background-color .18s ease; }
.header-actions button:not(:disabled):hover,.output-directory button:not(:disabled):hover,.card-actions button:not(:disabled):hover { transform: translateY(-1px); box-shadow: 0 8px 18px -14px rgb(0 0 0 / .55); }
.header-actions button:not(:disabled):active,.output-directory button:not(:disabled):active,.card-actions button:not(:disabled):active { transform: scale(.98); }
.output-directory { display: flex; align-items: center; justify-content: space-between; gap: .75rem; border: 1px solid var(--border-subtle); border-radius: .75rem; padding: .75rem; background: var(--bg-input); }.output-directory div { min-width: 0; }.output-directory span,.output-directory strong { display: block; }.output-directory span { color: var(--text-muted); font-size: .58rem; }.output-directory strong { overflow: hidden; margin-top: .1rem; font-size: .65rem; text-overflow: ellipsis; white-space: nowrap; }.output-directory button,.execution-result button { flex: 0 0 auto; border: 1px solid var(--border-subtle); border-radius: .55rem; padding: .4rem .55rem; font-size: .6rem; font-weight: 800; }.dialog-directory{margin:0}.dialog-cancel,.dialog-save{border-radius:.7rem;padding:.58rem .9rem;font-size:.66rem;font-weight:900}.dialog-cancel{border:1px solid var(--border-subtle);background:var(--bg-input);color:var(--text-content)}.dialog-save{background:var(--dynamic-accent);color:var(--accent-ink, white)}.dialog-save:disabled{opacity:.45}
.selection-error,.analysis-error { margin-top: .5rem; color: #fb7185; font-size: .7rem; font-weight: 750; }
.draft-list { display: grid; min-height:0; flex:1; grid-auto-rows:max-content; align-content:start; gap: .8rem; margin-top: .9rem; overflow-x:hidden;overflow-y:auto;padding-right:.25rem }.draft-card { width: 100%; border: 1px solid var(--border-subtle); border-radius: 1.1rem; padding: .9rem; background: var(--bg-card); }
.card-title { display: flex; align-items: center; gap: .65rem; }.file-icon { display: grid; place-items: center; width: 2.2rem; height: 2.2rem; border-radius: .7rem; color: #fb7185; background: rgb(244 63 94 / .1); }
.file-heading { min-width: 0; flex: 1; }.file-heading h3 { font-size: .82rem; font-weight: 900; }.file-heading p { overflow: hidden; color: var(--text-muted); font-size: .62rem; text-overflow: ellipsis; white-space: nowrap; }
.status { border-radius: 99px; padding: .25rem .5rem; font-size: .62rem; font-weight: 850; background: var(--bg-input); }.status.ready { color: var(--work-success, #4ade80); }.status.blocked,.status.password-required { color: #fbbf24; }.status.failed { color: #fb7185; }
.icon-button { color: var(--text-muted); padding: .35rem; }.loading { padding: 1rem; color: var(--text-muted); font-size: .72rem; text-align: center; }
.fact-grid { display: grid; grid-template-columns: repeat(7,minmax(0,1fr)); gap: .45rem; margin-top: .8rem; }.fact-grid div { min-width: 0; border-radius: .7rem; padding: .55rem; background: var(--bg-input); }.fact-grid span,.output-preview span { display: block; color: var(--text-muted); font-size: .58rem; }.fact-grid strong { font-size: .67rem; overflow-wrap: anywhere; }
.password-panel { display: grid; grid-template-columns: 1fr minmax(9rem,16rem) auto; gap: .55rem; align-items: center; margin-top: .7rem; border: 1px solid rgb(245 158 11 / .3); border-radius: .8rem; padding: .7rem; background: rgb(245 158 11 / .08); }.password-panel strong { font-size: .7rem; }.password-panel p { color: var(--text-muted); font-size: .6rem; }.password-panel input { min-width: 0; border: 1px solid var(--border-subtle); border-radius: .6rem; padding: .55rem; background: var(--bg-input); font-size: .7rem; }.password-panel button,.primary-action,.secondary-action { border-radius: .65rem; padding: .55rem .75rem; font-size: .68rem; font-weight: 850; }.password-panel button,.primary-action { background: var(--dynamic-accent); color: var(--accent-ink, white); }.password-panel button:disabled,.primary-action:disabled { cursor: not-allowed; opacity: .4; }
.mode-grid { display: grid; grid-template-columns: 1fr 1fr; gap: .55rem; margin-top: .7rem; }.mode-grid button { display: grid; gap: .2rem; border: 1px solid var(--border-subtle); border-radius: .8rem; padding: .7rem; text-align: left; background: var(--bg-input); }.mode-grid button.selected { border-color: var(--dynamic-accent); box-shadow: inset 0 0 0 1px var(--dynamic-accent); }.mode-grid span { width: max-content; color: var(--dynamic-accent); font-size: .57rem; font-weight: 900; }.mode-grid .risk-label { color: #fb7185; }.mode-grid strong { font-size: .74rem; }.mode-grid small { color: var(--text-muted); font-size: .61rem; line-height: 1.45; }
.risk-confirmation { display: flex; gap: .5rem; align-items: flex-start; margin-top: .65rem; color: #fbbf24; font-size: .66rem; line-height: 1.5; }.risk-confirmation input { margin-top: .12rem; }
.larger-output-confirmation { display: flex; gap: .5rem; align-items: flex-start; margin-top: .65rem; border: 1px solid rgb(245 158 11 / .28); border-radius: .7rem; padding: .6rem; color: #fbbf24; background: rgb(245 158 11 / .07); font-size: .62rem; line-height: 1.45; }.larger-output-confirmation input { margin-top: .12rem; }.larger-output-confirmation strong { color: var(--text-content); }
.output-preview { margin-top: .65rem; border-radius: .75rem; padding: .65rem; background: var(--bg-input); }.output-preview strong { display: block; margin: .15rem 0; color: var(--text-content); font-size: .7rem; overflow-wrap: anywhere; }.output-preview small { color: var(--text-muted); font-size: .59rem; }
.signature-warning { display: flex; gap: .55rem; margin-top: .65rem; border: 1px solid rgb(244 63 94 / .3); border-radius: .75rem; padding: .65rem; color: #fb7185; background: rgb(244 63 94 / .08); }.signature-warning strong { font-size: .7rem; }.signature-warning p { margin-top: .1rem; font-size: .61rem; line-height: 1.4; }.blocking-list { margin: .45rem 0 0 1rem; color: #fb7185; font-size: .6rem; overflow-wrap: anywhere; }.card-actions { display: flex; align-items: center; justify-content: flex-end; gap: .5rem; margin-top: .7rem; }.secondary-action { border: 1px solid var(--border-subtle); background: var(--bg-input); }.execution-result { display: flex; min-width: 0; flex: 1; align-items: center; gap: .5rem; color: var(--text-muted); font-size: .6rem; }.execution-result strong { color: var(--text-content); }
@media (max-width: 900px) { .fact-grid { grid-template-columns: repeat(4,minmax(0,1fr)); }.password-panel { grid-template-columns: 1fr; } }
@media (max-width: 620px) { .pdf-workspace { padding: .1rem; }.workspace-toolbar { align-items: flex-start; margin-bottom: .45rem; }.header-actions { width: 100%; flex-direction: column; }.header-actions button { width: 100%; }.ready-summary{display:none}.fact-grid { grid-template-columns: repeat(2,minmax(0,1fr)); }.mode-grid { grid-template-columns: 1fr; }.status { display: none; }.card-actions { align-items: stretch; flex-direction: column; }.execution-result { flex-wrap: wrap; } }
@media (prefers-reduced-motion: reduce) { .header-actions button,.output-directory button,.mode-grid button,.card-actions button { transition: none; } }
</style>
