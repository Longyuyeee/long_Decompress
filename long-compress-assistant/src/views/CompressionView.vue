<script setup lang="ts">
import TaskLogLink from '@/components/tasks/TaskLogLink.vue'
import HelpHint from '@/components/ui/HelpHint.vue'
import TaskScopeBar from '@/components/tasks/TaskScopeBar.vue'
import { matchesTaskScope, type TaskScope } from '@/utils/taskScope'

import { useDrawerTransition } from '@/composables/useDrawerTransition'
import { ref, computed, watch, onMounted, nextTick } from 'vue'
import { storeToRefs } from 'pinia'
import { useAppStore } from '@/stores/app'
import { useCompressionStore, type CompressionGroup, type FileObject } from '@/stores/compression'
import { useTauriCommands } from '@/composables/useTauriCommands'
import { useTaskStore } from '@/stores/task'
import { extractErrorMessage, generateId } from '@/utils'
import { appendResourcePreflightFallback, attachResourcePreflight } from '@/utils/resourcePreflight'
import { runArchiveTasks } from '@/utils/taskConcurrency'
import { splitSizeBytes, standardSizeError } from '@/utils/archiveSizeUnits'
import { supportsNativePassword, effectiveFormatForPassword, extensionForFormat, isPasswordSupportedFormat, isSingleFileStreamFormat, supportsFilenameEncryption, supportsSolidCompression } from '@/utils/compressionFormat'
import {
  compressionStatusClass,
  compressionStatusIcon,
  isActiveCompressionStatus,
  isFinishedCompressionStatus,
} from '@/utils/compressionTaskPresentation'
import CompressionExecutionPanel from '@/components/compression/CompressionExecutionPanel.vue'
import CompressionAnalysisCard from '@/components/compression/CompressionAnalysisCard.vue'
import CompressionSettingsPanel from '@/components/compression/CompressionSettingsPanel.vue'
import CompressionStatusCell from '@/components/compression/CompressionStatusCell.vue'
import ResourcePreflightCard from '@/components/tasks/ResourcePreflightCard.vue'
import DraftRecoveryNotice from '@/components/tasks/DraftRecoveryNotice.vue'
import CompressionToolbar from '@/components/compression/CompressionToolbar.vue'
import BatchConfigBar from '@/components/tasks/BatchConfigBar.vue'
import type { BatchConfigPatch } from '@/types/batchConfig'
import BatchResultActions from '@/components/tasks/BatchResultActions.vue'
import { resultLocation } from '@/utils/resultLocation'
import GlobalSettingsModal from '@/components/compression/GlobalSettingsModal.vue'
import EnhancedFileDropzone from '@/components/ui/EnhancedFileDropzone.vue'
import Modal from '@/components/ui/Modal.vue'
import { useUIStore } from '@/stores/ui'
import { ask } from '@tauri-apps/api/dialog'

const appStore = useAppStore()
const compressionStore = useCompressionStore()
const tauriCommands = useTauriCommands()
const taskStore = useTaskStore()

// Apply persisted defaults only once per store lifetime. Navigating away and
// back must not erase global settings the user already adjusted in this draft.
compressionStore.initializeArchiveDefaults(
  appStore.settings.defaultCompressionFormat,
  appStore.settings.defaultCompressionLevel,
  appStore.settings.defaultOutputPath,
)

const { selectedArchiveIds: selectedRows } = storeToRefs(compressionStore)
const selectableJobIds = computed(() => [...compressionStore.groups.filter(group => !group.taskId).map(group => group.id),
  ...compressionStore.selectedFiles.filter(file => !file.taskId).map(file => file.path)])
const selectedFileCount = computed(() => compressionStore.selectedFiles.filter(file => !file.taskId && selectedRows.value.has(file.path)).length)
watch(selectableJobIds, ids => {
  const valid = new Set(ids)
  selectedRows.value = new Set([...selectedRows.value].filter(id => valid.has(id)))
}, { immediate: true })
function selectAllDrafts() {
  selectedRows.value = selectedRows.value.size === selectableJobIds.value.length ? new Set() : new Set(selectableJobIds.value)
}
function applySelectedConfiguration(patch: BatchConfigPatch, complete?: (error?: string) => void) {
  try {
    const count = compressionStore.applyBatchConfiguration([...selectedRows.value], patch)
    if (count) appStore.setSuccess(`已更新 ${count} 项配置，其他设置保持不变。`)
    complete?.()
  } catch (error) {
    const message = extractErrorMessage(error)
    if (complete) complete(message)
    else appStore.setError(message)
  }
}
const showGlobalSettingsModal = ref(false)
const rarSupport = ref<{ available: boolean; encoder_path?: string | null; message: string } | null>(null)
const checkingRarSupport = ref(false)
const { isCompressing } = storeToRefs(compressionStore)
const showRarResolution = ref(false)
const installingWinRar = ref(false)
const rarResolutionMessage = ref('')
type RarResolution = 'retry' | 'use-7z' | 'cancel'
let resolveRarResolution: ((choice: RarResolution) => void) | null = null

// This page owns archive compression only; media tasks live in Special Compression.
// Legacy tasks without a workload kind are archives.
const compressionTasks = computed(() => taskStore.tasksFor('compression')
  .filter(task => (!task.workloadKind || task.workloadKind === 'archive') && !['archive-conversion', 'archive-edit'].includes(task.executionConfig?.kind || '')))
const completedLocations = computed(() => compressionTasks.value.flatMap(task => {
  const location = resultLocation(task)
  return location ? [location] : []
}))
const activeCompressionTasks = computed(() =>
  compressionTasks.value.filter(task => !['completed', 'failed', 'cancelled'].includes(task.status))
)
const pausableCompressionTasks = computed(() =>
  compressionTasks.value.filter(task =>
    (!task.workloadKind || task.workloadKind === 'archive')
      && ['preparing', 'running', 'compressing', 'finalizing'].includes(task.status)
  )
)
const pausedCompressionTasks = computed(() =>
  compressionTasks.value.filter(task =>
    (!task.workloadKind || task.workloadKind === 'archive') && task.status === 'paused'
  )
)
const hasFinishedCompressionTasks = computed(() =>
  compressionTasks.value.some(task => ['completed', 'failed', 'cancelled'].includes(task.status))
)
const compressionTaskById = computed(() =>
  new Map(compressionTasks.value.map(task => [task.id, task]))
)
const taskForJob = (taskId?: string) => taskId ? compressionTaskById.value.get(taskId) : undefined

const scope = ref<TaskScope>('all')
const jobStatuses = computed(() => [...compressionStore.groups, ...compressionStore.selectedFiles].map(job => taskForJob(job.taskId)?.status))
const visibleGroups = computed(() => compressionStore.groups.filter(job => matchesTaskScope(scope.value, taskForJob(job.taskId)?.status)))
const visibleFiles = computed(() => compressionStore.selectedFiles.filter(job => matchesTaskScope(scope.value, taskForJob(job.taskId)?.status)))
const selectedSubjects = computed(() => [
  ...compressionStore.groups.filter(job => !job.taskId && selectedRows.value.has(job.id)).map(job => ({ job, path: getGroupArchivePath(job) })),
  ...compressionStore.selectedFiles.filter(job => !job.taskId && selectedRows.value.has(job.path)).map(job => ({ job, path: job.path })),
].map(({ job, path }) => {
  const settings = compressionStore.getEffectiveSettings(job.settings)
  return { name: job.name, path, format: settings.format, encrypted: !!settings.password || !!job.draftPasswordRequired || ('requireEncryption' in job && !!job.requireEncryption), split: settings.splitArchive }
}))
function changeScope(value: TaskScope) { scope.value = value }
watch(selectableJobIds, (ids, previous) => { if (scope.value !== 'all' && ids.some(id => !previous.includes(id))) scope.value = 'pending' })

const requestConfirmation = async (message: string, options: Parameters<typeof ask>[1]) => {
  if (import.meta.env.VITE_DESKTOP_E2E === '1') {
    const selected = window.__LONG_DECOMPRESS_DESKTOP_E2E__?.takeDesktopConfirmation()
    if (selected !== undefined) return selected
  }
  return ask(message, options)
}

const onFilesSelected = (files: any[]) => {
  files.forEach(f => {
    // 检查是否已经存在
    compressionStore.addFile({
      name: f.name,
      path: f.path,
      size: f.size || 0,
      type: f.type || 'file',
      isDirectory: f.isDirectory || false
    })
  })
}

const toggleSelection = (path: string) => {
  if (selectedRows.value.has(path)) selectedRows.value.delete(path)
  else selectedRows.value.add(path)
}

const handleCreateGroup = () => {
  const selected = compressionStore.selectedFiles.filter(file => !file.taskId && selectedRows.value.has(file.path))
  if (selected.length) compressionStore.createGroup(selected.map(file => file.path))
}

const getParentDir = (path: string) => {
  const index = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
  if (index === 2 && path[1] === ':') return path.substring(0, 3)
  if (index === 0) return path.substring(0, 1)
  return index >= 0 ? path.substring(0, index) : '.'
}

const getBaseName = (path: string) => {
  const fileName = path.split(/[\\/]/).pop() || 'archive'
  return fileName.replace(/\.[^/.]+$/, '') || fileName
}

const defaultArchiveName = (path: string, format: string) => isSingleFileStreamFormat(format)
  ? path.split(/[\\/]/).pop() || 'archive' : getBaseName(path)

const joinPath = (dir: string, fileName: string) => {
  const separator = dir.includes('\\') ? '\\' : '/'
  return dir.endsWith('/') || dir.endsWith('\\') ? `${dir}${fileName}` : `${dir}${separator}${fileName}`
}

const normalizeOutputPath = (path: string) => path.replace(/\//g, '\\').toLocaleLowerCase()

const canUseSingleFileFormats = (files: Array<{ isDirectory: boolean }>) => {
  return files.length === 1 && !files[0]?.isDirectory
}

const canUseRegularFileFormats = (files: Array<{ isDirectory: boolean }>) => files.length > 0 && files.every(file => !file.isDirectory)
const canGlobalUseRegularFileFormats = computed(() =>
  compressionStore.groups.every(group => canUseRegularFileFormats(group.files)) &&
  compressionStore.selectedFiles.every(file => !file.isDirectory)
)

const canUseSplitArchive = (files: Array<{ isDirectory: boolean }>) => {
  return files.length > 0
}

const canGlobalUseSingleFileFormats = computed(() => {
  return compressionStore.groups.every(group => canUseSingleFileFormats(group.files)) &&
    compressionStore.selectedFiles.every(file => canUseSingleFileFormats([file]))
})

const canGlobalUseSplitArchive = computed(() =>
  compressionStore.groups.every(group => canUseSplitArchive(group.files)) &&
  compressionStore.selectedFiles.every(file => canUseSplitArchive([file]))
)

const usesRarFormat = computed(() => {
  return compressionStore.globalSettings.format === 'rar' ||
    compressionStore.groups.some(group => compressionStore.getEffectiveSettings(group.settings).format === 'rar') ||
    compressionStore.selectedFiles.some(file => compressionStore.getEffectiveSettings(file.settings).format === 'rar')
})

const ensureRarSupport = async () => {
  if (rarSupport.value || checkingRarSupport.value) return rarSupport.value
  checkingRarSupport.value = true
  try {
    rarSupport.value = await tauriCommands.checkRarCompressionSupport()
  } catch (error) {
    rarSupport.value = {
      available: false,
      message: `Unable to check RAR support: ${error}`
    }
  } finally {
    checkingRarSupport.value = false
  }
  return rarSupport.value
}

const refreshRarSupport = async () => {
  rarSupport.value = null
  await ensureRarSupport()
}

const openRarDownloadPage = async () => {
  try {
    await tauriCommands.openRarDownloadPage()
  } catch (error) {
    appStore.setError(`Unable to open RAR download page: ${error}`)
  }
}

watch(usesRarFormat, (usesRar) => {
  if (usesRar) {
    void ensureRarSupport()
  }
}, { immediate: true })

const buildOutputPath = (baseOutputPath: string, fallbackSourcePath: string, archiveName: string, format: string, password?: string) => {
  const outputDir = baseOutputPath || getParentDir(fallbackSourcePath)
  const extension = extensionForFormat(format, password)
  const cleanName = archiveName.trim() || defaultArchiveName(fallbackSourcePath, format)
  return joinPath(outputDir, cleanName.endsWith(`.${extension}`) ? cleanName : `${cleanName}.${extension}`)
}

const getFileNameFromPath = (path: string) => path.split(/[\\/]/).pop() || path

const getGroupArchivePath = (group: CompressionGroup) => {
  const task = taskForJob(group.taskId)
  if (task?.outputPath) return task.outputPath
  if (group.taskId && group.outputPath) return group.outputPath
  const settings = compressionStore.getEffectiveSettings(group.settings)
  return buildOutputPath(
    compressionStore.getEffectiveOutputPath(group.outputPath),
    group.files[0]?.path || group.name,
    settings.filename || group.name,
    settings.format,
    settings.password
  )
}

const fileOutput = (file: FileObject, name: string) => {
  const settings = compressionStore.getEffectiveSettings(file.settings)
  return buildOutputPath(compressionStore.getEffectiveOutputPath(file.outputPath), file.path,
    name, settings.format, settings.password)
}

// Reserve explicit names first. Planning the whole list keeps the preview,
// selected-only runs and history in sync even when stems differ only in case.
const automaticNames = computed(() => {
  const used = new Set<string>()
  const result = new Map<string, string>()
  const counters = new Map<string, number>()
  for (const group of compressionStore.groups) used.add(normalizeOutputPath(getGroupArchivePath(group)))
  for (const file of compressionStore.selectedFiles) {
    const settings = compressionStore.getEffectiveSettings(file.settings)
    used.add(normalizeOutputPath(file.path))
    if (file.taskId) used.add(normalizeOutputPath(taskForJob(file.taskId)?.outputPath || file.outputPath || ''))
    else if (settings.filename.trim()) used.add(normalizeOutputPath(fileOutput(file, settings.filename)))
  }
  for (const file of compressionStore.selectedFiles) {
    const settings = compressionStore.getEffectiveSettings(file.settings)
    if (file.taskId || settings.filename.trim()) continue
    const base = defaultArchiveName(file.path, settings.format)
    let name = base
    const key = normalizeOutputPath(fileOutput(file, base))
    let candidate = key
    let number = counters.get(key) ?? 1
    while (used.has(candidate)) {
      name = `${base} (${++number})`
      candidate = normalizeOutputPath(fileOutput(file, name))
    }
    counters.set(key, number)
    used.add(candidate)
    result.set(file.path, name)
  }
  return result
})

const suggestedName = (file: FileObject) => automaticNames.value.get(file.path)
  ?? defaultArchiveName(file.path, compressionStore.getEffectiveSettings(file.settings).format)
const getFileArchivePath = (file: FileObject) => {
  const task = taskForJob(file.taskId)
  if (task?.outputPath) return task.outputPath
  if (file.taskId && file.outputPath) return file.outputPath
  const settings = compressionStore.getEffectiveSettings(file.settings)
  return fileOutput(file, settings.filename.trim() || suggestedName(file))
}

const getCompressionEstimate = (
  jobId: string,
  files: FileObject[],
  format: string,
  level: number,
  zipMethod?: 'deflate' | 'zstd' | 'bzip2' | 'ppmd' | 'lzma' | 'store',
  sevenZipMethod?: 'lzma2' | 'lzma' | 'bzip2' | 'deflate' | 'ppmd' | 'copy', sevenZipFilter?: 'none' | 'delta' | 'bcj_x86' | 'bcj_arm32' | 'bcj_arm_thumb' | 'bcj_arm64' | 'bcj_riscv', sevenZipDeltaDistance?: number,
) => {
  const analysis = compressionStore.compressionAnalysis[jobId]
  if (
    analysis?.status === 'completed' &&
    analysis.result &&
    analysis.format === format &&
    analysis.level === level && (format !== 'zip' || (analysis.zipMethod ?? 'deflate') === (zipMethod ?? 'deflate')) && (format !== '7z' || (analysis.sevenZipMethod ?? 'lzma2') === (sevenZipMethod ?? 'lzma2') && (analysis.sevenZipFilter ?? 'none') === (sevenZipFilter ?? 'none') && (analysis.sevenZipDeltaDistance ?? 1) === (sevenZipDeltaDistance ?? 1))
  ) {
    return { estimatedOutputBytes: analysis.result.estimatedSize, estimateReliable: false }
  }

  if (files.every(file => !file.isDirectory)) {
    const sourceBytes = files.reduce((total, file) => total + Math.max(0, file.size || 0), 0)
    return { estimatedOutputBytes: Math.ceil(sourceBytes * 1.05), estimateReliable: true }
  }
  return { estimatedOutputBytes: undefined, estimateReliable: false }
}

const runCompressionResourcePreflight = async (
  taskId: string,
  job: { id: string, files: FileObject[], outputPath: string, settings: { format: string, level: number, sevenZipMethod?: 'lzma2' | 'lzma' | 'bzip2' | 'deflate' | 'ppmd' | 'copy', sevenZipFilter?: 'none' | 'delta' | 'bcj_x86' | 'bcj_arm32' | 'bcj_arm_thumb' | 'bcj_arm64' | 'bcj_riscv', sevenZipDeltaDistance?: number, zipMethod?: 'deflate' | 'zstd' | 'bzip2' | 'ppmd' | 'lzma' | 'store', wimMethod?: 'store' | 'xpress' | 'lzx' | 'lzms' | 'solid' } },
) => {
  const task = taskStore.tasks.find(item => item.id === taskId)
  if (!task) return false

  taskStore.updateTaskStatus(taskId, 'preparing')
  try {
    const estimate = (job.settings.format === 'swm' || job.settings.format === 'esd' || (job.settings.format === 'wim' && ['xpress', 'lzx', 'lzms', 'solid'].includes(job.settings.wimMethod || ''))) ? undefined : getCompressionEstimate(job.id, job.files, job.settings.format, job.settings.level, job.settings.zipMethod, job.settings.sevenZipMethod, job.settings.sevenZipFilter, job.settings.sevenZipDeltaDistance)
    const report = await tauriCommands.preflightOperationResources({
      operation: 'compression',
      outputPath: job.outputPath,
      sourcePaths: job.files.map(file => file.path),
      ...estimate,
    })
    attachResourcePreflight(task, report)
    if (!report.canStart) {
      taskStore.failTask(taskId, report.summary)
      appStore.setError(`${appStore.t('common.error')}: ${report.summary}`)
      return false
    }
  } catch (error) {
    appendResourcePreflightFallback(task, error)
  }
  return true
}

function disableEncryption(id: string) {
  const file = compressionStore.selectedFiles.find(item => item.path === id)
  const draft = file ?? compressionStore.groups.find(item => item.id === id)
  if (!draft?.requireEncryption || draft.taskId) return
  const settings = compressionStore.getEffectiveSettings(draft.settings)
  const update = file ? compressionStore.updateFileSettings : compressionStore.updateGroupSettings
  update(id, {
    ...settings, format: settings.format.endsWith('.aes') ? '7z' : settings.format, password: '', encryptFilenames: false,
  })
  draft.requireEncryption = false
  draft.draftPasswordRequired = false
  if (appStore.error === draft.name + ' · ' + appStore.t('compress.require_password')) appStore.clearError()
}

function replaceDraftSource(file: FileObject, path: string, metadata: { name: string; size: number; is_dir: boolean }, group?: CompressionGroup) {
  if (!file || file.taskId || group?.taskId) return
  const samePath = (entry: FileObject) => entry !== file && !entry.taskId && normalizeOutputPath(entry.path) === normalizeOutputPath(path)
  if ((group?.files ?? compressionStore.selectedFiles).some(samePath)) {
    appStore.setError('此文件已在当前任务列表中，请选择其他来源。')
    return
  }
  compressionStore.clearAnalysis(group?.id ?? file.path)
  if (!group && selectedRows.value.delete(file.path)) selectedRows.value.add(path)
  Object.assign(file, { path, name: metadata.name, size: metadata.size, isDirectory: metadata.is_dir, sourceIssue: undefined })
}

const splitId = ref('')
const splitGroup = computed(() => compressionStore.groups.find(group => group.id === splitId.value && !group.taskId))
function dissolveDraft(id: string) {
  const group = compressionStore.groups.find(item => item.id === id)
  if (!group || group.taskId) return
  if (group.requireEncryption || group.draftPasswordRequired || compressionStore.getEffectiveSettings(group.settings).password) {
    splitId.value = id
    return
  }
  compressionStore.dissolveGroup(id)
}
function confirmSplit() {
  if (splitGroup.value) compressionStore.dissolveGroup(splitGroup.value.id)
  splitId.value = ''
}

const draftPanel = (id: string) => Array.from(document.querySelectorAll<HTMLElement>('[data-draft-id]'))
  .find(panel => panel.dataset.draftId === id)

const runCompression = async (jobIds?: string[]) => {
  if (compressionStore.groups.length === 0 && compressionStore.selectedFiles.length === 0) return
  scope.value = 'all'

  const requested = jobIds && new Set(jobIds)
  let jobs = [
    ...compressionStore.groups.filter(group => !group.taskId && (!requested || requested.has(group.id))).map(group => {
      const settings = compressionStore.getEffectiveSettings(group.settings)
      return {
        id: group.id,
        retryOfTaskId: group.retryOfTaskId,
        requireEncryption: group.requireEncryption,
        draftPasswordRequired: group.draftPasswordRequired,
        name: group.name,
        files: group.files,
        settings,
        outputPath: getGroupArchivePath(group)
      }
    }),
    ...compressionStore.selectedFiles.filter(file => !file.taskId && (!requested || requested.has(file.path))).map(file => {
      const settings = compressionStore.getEffectiveSettings(file.settings)
      return {
        id: file.path,
        retryOfTaskId: undefined as string | undefined,
        requireEncryption: file.requireEncryption,
        draftPasswordRequired: file.draftPasswordRequired,
        name: file.name,
        files: [file],
        settings: { ...settings, filename: settings.filename.trim() || suggestedName(file) },
        outputPath: getFileArchivePath(file)
      }
    })
  ]

  if (jobs.length === 0) return
  for (const job of jobs) {
    if (job.requireEncryption && (!job.settings.password || !supportsNativePassword(job.settings.format) || !isPasswordSupportedFormat(job.settings.format))) {
      const group = compressionStore.groups.find(group => group.id === job.id)
        ?? compressionStore.selectedFiles.find(file => file.path === job.id)
      if (group) group.expanded = true
      await nextTick()
      const field = draftPanel(job.id)?.querySelector<HTMLInputElement>('[data-testid="compression-password-input"]')
      field?.focus({ preventScroll: true })
      field?.scrollIntoView?.({ block: 'nearest' })
      appStore.setError(job.name + ' · ' + appStore.t('compress.require_password'))
      return
    }
    if (appStore.error === job.name + ' · ' + appStore.t('compress.require_password')) appStore.clearError()
    const error = standardSizeError(job.settings, appStore.language === 'en-US')
    if (!error) continue
    const draft = compressionStore.groups.find(group => group.id === job.id)
      ?? compressionStore.selectedFiles.find(file => file.path === job.id)
    if (draft) draft.expanded = true
    await nextTick()
    const panel = draftPanel(job.id)
    const field = panel?.querySelector<HTMLInputElement>('[data-testid="compression-split-size"]')
    if (!field) appStore.setError(`${job.name} · ${error}`)
    else {
      field.focus({ preventScroll: true })
      field.closest('[data-testid="compression-split-settings"]')?.scrollIntoView({ block: 'center' })
    }
    return
  }
  const filenamePasswordError = '文件名加密仅支持 7Z/RAR，请先填写压缩密码。'
  if (jobs.some(job => job.settings.encryptFilenames && (!supportsFilenameEncryption(job.settings.format) || !job.settings.password))) {
    appStore.setError(filenamePasswordError)
    return
  }
  // Clear only this resolved validation error, not errors from concurrent tasks.
  if (appStore.error === filenamePasswordError) appStore.clearError()

  if (jobs.some(job => job.settings.format === 'rar')) {
    const support = await ensureRarSupport()
    if (!support?.available) {
      const resolution = await requestRarResolution(support?.message || appStore.t('compress.error.rar_requires'))
      if (resolution === 'cancel') return
      if (resolution === 'use-7z') {
        jobs = jobs.map(job => job.settings.format === 'rar' ? {
          ...job,
          settings: { ...job.settings, format: '7z' },
          outputPath: job.outputPath.replace(/\.rar$/i, '.7z'),
        } : job)
      }
    }
  }

  const convertedPasswordFormats = [...new Set(
    jobs
      .filter(job => Boolean(job.settings.password) && job.settings.format !== '7z' && effectiveFormatForPassword(job.settings.format, job.settings.password) === '7z')
      .map(job => job.settings.format.toUpperCase())
  )]
  if (convertedPasswordFormats.length > 0) {
    const confirmed = await requestConfirmation(
      appStore.t('compress.password_7z_confirm').replace('{0}', convertedPasswordFormats.join('、')),
      { title: appStore.t('compress.password_7z_title'), type: 'warning' }
    )
    if (!confirmed) return
  }

  let allowRarPasswordCli = false
  if (jobs.some(job => job.settings.format === 'rar' && Boolean(job.settings.password))) {
    allowRarPasswordCli = await requestConfirmation(
      'WinRAR 的命令行编码器没有安全的密码输入通道。继续创建加密 RAR 时，密码会在本机进程参数中短暂可见。建议改用加密 ZIP 或 7Z。是否仍要继续？',
      { title: '加密 RAR 安全提示', type: 'warning' }
    )
    if (!allowRarPasswordCli) return
  }

  // 第一阶段：预校验并添加所有任务到列表（status: pending）
  const validJobs: Array<{ job: typeof jobs[0], taskId: string, effectiveFormat: string }> = []
  let failed = 0
  const outputPaths = new Set<string>()
  for (const job of jobs) {
    const output = normalizeOutputPath(job.outputPath)
    if (outputPaths.has(output)) {
      const draft = compressionStore.groups.find(group => group.id === job.id)
        ?? compressionStore.selectedFiles.find(file => file.path === job.id)
      if (draft) draft.expanded = true
      appStore.setError(appStore.language === 'en-US'
        ? `Two tasks would create the same archive. Change its name or folder: ${job.outputPath}`
        : `两个任务将生成同一个压缩包，请修改名称或输出目录：${job.outputPath}`)
      return
    }
    outputPaths.add(output)
  }
  const activeOutputPaths = new Set(
    taskStore.tasks
      .filter(task =>
        task.type === 'compression' &&
        !['completed', 'failed', 'cancelled'].includes(task.status)
      )
      .map(task => normalizeOutputPath(task.outputPath))
  )

  for (const job of jobs) {
    if (job.files.some(file => file.sourceIssue) || job.draftPasswordRequired) {
      const draft = compressionStore.groups.find(group => group.id === job.id) || compressionStore.selectedFiles.find(file => file.path === job.id)
      if (draft) draft.expanded = true
      appStore.setError(job.files.find(file => file.sourceIssue)?.sourceIssue || '此任务的密码未保存在草稿中，请展开条目重新填写。')
      failed++
      continue
    }
    const effectiveFormat = effectiveFormatForPassword(job.settings.format, job.settings.password)
    const normalizedOutputPath = normalizeOutputPath(job.outputPath)
    if (activeOutputPaths.has(normalizedOutputPath)) {
      appStore.setError(appStore.language === 'en-US'
        ? `Another compression task is already writing this output: ${job.outputPath}`
        : `另一个任务正在写入此压缩包，请等待完成或修改名称：${job.outputPath}`)
      failed++
      continue
    }
    activeOutputPaths.add(normalizedOutputPath)

    // 校验失败：跳过当前任务
    if (job.settings.format === 'lzo' && !canUseRegularFileFormats(job.files)) {
      appStore.setError('LZOP 只接收普通文件；含文件夹的内容请选择 TAR.LZO，以保留目录和空文件夹。')
      failed++
      continue
    }
    if (isSingleFileStreamFormat(job.settings.format) && !canUseSingleFileFormats(job.files)) {
      appStore.setError(appStore.t('compress.error.single_file').replace('{0}', job.settings.format.toUpperCase()))
      failed++
      continue
    }

    if (job.settings.password && !isPasswordSupportedFormat(effectiveFormat)) {
      appStore.setError(appStore.t('compress.error.no_password').replace('{0}', job.settings.format.toUpperCase()))
      failed++
      continue
    }

    // 添加任务到列表（pending 状态）
    const taskId = taskStore.addTask({
      id: generateId(),
      name: job.name,
      type: 'compression',
      retryOfTaskId: job.retryOfTaskId,
      sourceFiles: job.files.map(file => file.path),
      outputPath: job.outputPath,
      format: effectiveFormat,
      password: job.settings.password || undefined,
      executionConfig: {
        schemaVersion: 1, kind: 'archive-compression',
        outputDirectory: getParentDir(job.outputPath),
        passwordRequired: !!job.settings.password,
        settings: {
          format: effectiveFormat as typeof job.settings.format,
          level: job.settings.level, filename: job.settings.filename || (compressionStore.groups.some(group => group.id === job.id) ? job.name : defaultArchiveName(job.files[0].path, job.settings.format)),
          splitArchive: job.settings.splitArchive, splitSize: job.settings.splitSize,
          keepStructure: job.settings.keepStructure, verifyAfter: job.settings.verifyAfter,
          createSolidArchive: supportsSolidCompression(effectiveFormat) && job.settings.createSolidArchive,
          encryptFilenames: job.settings.encryptFilenames ?? false,
          rarRecoveryPercent: job.settings.format === 'rar' ? (job.settings.rarRecoveryPercent ?? 0) : 0,
          rarRecoveryVolumes: job.settings.format === 'rar' ? (job.settings.rarRecoveryVolumes ?? 0) : 0,
          zipPasswordEncoding: ['zip', 'zipx'].includes(effectiveFormat) ? job.settings.zipPasswordEncoding ?? 'utf8' : 'utf8',
          ...(job.settings.wimMethod ? { wimMethod: job.settings.wimMethod } : {}),
          sevenZipFilter: job.settings.sevenZipFilter ?? 'none', sevenZipDeltaDistance: job.settings.sevenZipDeltaDistance ?? 1, sevenZipMethod: job.settings.sevenZipMethod ?? 'lzma2', zipMethod: job.settings.zipMethod ?? 'deflate',
          zipEncryption: job.settings.zipEncryption ?? 'aes256',
          zipSplitMode: job.settings.zipSplitMode ?? 'numeric',
          fastPack: false,
        },
      },
      compressionOptions: {
        fast_pack: false,
        zip_password_encoding: ['zip', 'zipx'].includes(effectiveFormat) ? (job.settings.zipPasswordEncoding ?? 'utf8') : 'utf8',
        ...(['wim','esd','swm'].includes(job.settings.format) ? { wim_method: job.settings.wimMethod ?? 'store' } : {}),
        seven_zip_filter: job.settings.sevenZipFilter ?? 'none', seven_zip_delta_distance: job.settings.sevenZipDeltaDistance ?? 1, seven_zip_method: job.settings.sevenZipMethod ?? 'lzma2', zip_method: job.settings.zipMethod ?? 'deflate',
        zip_encryption: ['zip', 'zipx'].includes(effectiveFormat) ? (job.settings.zipEncryption ?? 'aes256') : 'aes256',
        zip_split_mode: ['zip', 'zipx'].includes(effectiveFormat) ? (job.settings.zipSplitMode ?? 'numeric') : 'numeric',
        format: effectiveFormat,
        level: job.settings.level,
        password: job.settings.password || undefined,
        split_size: splitSizeBytes(job.settings.splitArchive, job.settings.splitSize),
        create_solid_archive: supportsSolidCompression(effectiveFormat) && job.settings.createSolidArchive,
        encrypt_filenames: job.settings.encryptFilenames ?? false,
        rar_recovery_percent: effectiveFormat === 'rar' ? (job.settings.rarRecoveryPercent ?? 0) : 0,
        rar_recovery_volumes: effectiveFormat === 'rar' && job.settings.splitArchive ? (job.settings.rarRecoveryVolumes ?? 0) : 0,
        preserve_paths: job.settings.keepStructure,
        delete_after: job.settings.deleteAfter,
        verify_after: job.settings.verifyAfter,
        allow_insecure_password_cli: effectiveFormat === 'rar' && allowRarPasswordCli
      }
    })

    const omitted = compressionStore.groups.find(group => group.id === job.id)?.omittedSources
    if (omitted?.length) {
      taskStore.tasks.find(task => task.id === taskId)?.logs.push({
        task_id: taskId, severity: 'warning', timestamp: new Date().toISOString(),
        message: '按选择跳过 ' + omitted.length + ' 项：' + omitted.join('、'),
      })
    }
    compressionStore.bindJobTask(job.id, taskId, job.settings, job.outputPath)
    validJobs.push({ job, taskId, effectiveFormat })
  }

  // A validated draft becomes a task exactly once while remaining in the same
  // visible row. The taskId binding prevents a second submission and drives the
  // row's real status, progress and logs for its entire lifecycle.
  validJobs.forEach(({ job }) => selectedRows.value.delete(job.id))

  // 第二阶段：按用户配置的并发上限执行。输出路径在上方已完成唯一性校验。
  let succeeded = 0

  await runArchiveTasks(validJobs, appStore.settings.maxConcurrentTasks, async ({ job, taskId, effectiveFormat }) => {
    const queuedTask = taskStore.tasks.find(task => task.id === taskId)
    if (!queuedTask || queuedTask.status === 'cancelled') {
      return
    }
    try {
      if (!await runCompressionResourcePreflight(taskId, job)) {
        failed++
        return
      }
      let deleteAfter = job.settings.deleteAfter
      if (deleteAfter) {
        const { paths } = await taskStore.queuedInputs(taskId)
        const others = paths.map(path => normalizeOutputPath(path).replace(/\\+$/, ''))
        if (job.files.some(file => {
          const source = normalizeOutputPath(file.path)
          return others.some(path => source === path || source.startsWith(path + '\\') || path.startsWith(source + '\\'))
        })) {
          deleteAfter = false
          queuedTask.logs.push({ task_id: taskId, message: '其他任务仍需使用这些来源，本次将保留全部源文件。', severity: 'warning', timestamp: new Date().toISOString() })
        }
      }
      if (['cancelled', 'cancelling'].includes(queuedTask.status)) return
      taskStore.updateTaskStatus(taskId, 'compressing')
      const publishedOutput = await tauriCommands.compressFiles(
        taskId,
        job.files.map(file => file.path),
        job.outputPath,
        {
          fast_pack: false,
          zip_password_encoding: ['zip', 'zipx'].includes(effectiveFormat) ? (job.settings.zipPasswordEncoding ?? 'utf8') : 'utf8',
          ...(['wim','esd','swm'].includes(job.settings.format) ? { wim_method: job.settings.wimMethod ?? 'store' } : {}),
        seven_zip_filter: job.settings.sevenZipFilter ?? 'none', seven_zip_delta_distance: job.settings.sevenZipDeltaDistance ?? 1, seven_zip_method: job.settings.sevenZipMethod ?? 'lzma2', zip_method: job.settings.zipMethod ?? 'deflate',
          zip_encryption: ['zip', 'zipx'].includes(effectiveFormat) ? (job.settings.zipEncryption ?? 'aes256') : 'aes256',
          zip_split_mode: ['zip', 'zipx'].includes(effectiveFormat) ? (job.settings.zipSplitMode ?? 'numeric') : 'numeric',
          format: effectiveFormat,
          level: job.settings.level,
          password: job.settings.password || undefined,
          split_size: splitSizeBytes(job.settings.splitArchive, job.settings.splitSize),
          create_solid_archive: supportsSolidCompression(effectiveFormat) && job.settings.createSolidArchive,
          encrypt_filenames: job.settings.encryptFilenames ?? false,
        rar_recovery_percent: effectiveFormat === 'rar' ? (job.settings.rarRecoveryPercent ?? 0) : 0,
        rar_recovery_volumes: effectiveFormat === 'rar' && job.settings.splitArchive ? (job.settings.rarRecoveryVolumes ?? 0) : 0,
          preserve_paths: job.settings.keepStructure,
          delete_after: deleteAfter,
          verify_after: job.settings.verifyAfter || job.settings.deleteAfter,
          allow_insecure_password_cli: effectiveFormat === 'rar' && allowRarPasswordCli
        }
      )
      const finishedTask = taskStore.tasks.find(task => task.id === taskId)
      if (finishedTask && !['cancelled', 'cancelling'].includes(finishedTask.status)) {
        finishedTask.archiveOutput = publishedOutput
        if (publishedOutput) {
          finishedTask.outputBytes = publishedOutput.totalBytes
          finishedTask.outputBytesEstimated = false
        }
        taskStore.updateTaskStatus(taskId, 'completed')
        if (!job.settings.splitArchive && compressionStore.compressionAnalysis[job.id]?.result) {
          const outputInfo = await tauriCommands.getFileInfo(job.outputPath)
          if (outputInfo) compressionStore.recordActualSize(job.id, outputInfo.size)
        }
        succeeded++
      }
    } catch (error) {
      const task = taskStore.tasks.find(t => t.id === taskId)
      if (task && !['cancelled', 'cancelling'].includes(task.status)) {
        const finalReason = extractErrorMessage(error)
        taskStore.failTask(taskId, finalReason)
        appStore.setError(`${appStore.t('common.error')}: ${finalReason}`)
        failed++
      }
      // 继续处理下一个任务，不中断整个批次
    }
  })

  if (succeeded > 0 && failed === 0) {
    useUIStore().recordEvent('success', appStore.t('nav.compress'), appStore.t('compress.status_success').replace('{0}', String(succeeded)).replace('{1}', ''))
  } else if (succeeded > 0) {
    useUIStore().recordEvent('warning', appStore.t('nav.compress'), appStore.t('compress.status_result').replace('{0}', String(succeeded)).replace('{1}', String(failed)))
  }
}

const handleCompress = async (jobIds?: string[]) => {
  if (isCompressing.value) return
  isCompressing.value = true
  try {
    await runCompression(jobIds)
  } finally {
    isCompressing.value = false
  }
}

const finishRarResolution = (choice: RarResolution) => {
  showRarResolution.value = false
  resolveRarResolution?.(choice)
  resolveRarResolution = null
}

const requestRarResolution = (message: string) => {
  rarResolutionMessage.value = message
  showRarResolution.value = true
  return new Promise<RarResolution>(resolve => {
    resolveRarResolution = resolve
  })
}

const installWinRar = async () => {
  if (installingWinRar.value) return
  installingWinRar.value = true
  try {
    rarSupport.value = await tauriCommands.installWinRarWithWinget()
    finishRarResolution('retry')
  } catch (error) {
    rarResolutionMessage.value = extractErrorMessage(error)
  } finally {
    installingWinRar.value = false
  }
}

const retryRarDetection = async () => {
  await refreshRarSupport()
  if (rarSupport.value?.available) finishRarResolution('retry')
  else rarResolutionMessage.value = rarSupport.value?.message || appStore.t('compress.error.rar_requires')
}

const consumePendingAutoStart = () => {
  if (!isCompressing.value && compressionStore.consumeAutoStart()) {
    const ids = compressionStore.takeAutoStartJobIds()
    // Legacy auto-start without explicit IDs runs the whole pending queue.
    void handleCompress(ids.length ? ids : undefined)
  }
}

onMounted(consumePendingAutoStart)

watch(
  [() => compressionStore.autoStartRequested, isCompressing],
  ([requested, compressing]) => {
    if (requested && !compressing) consumePendingAutoStart()
  }
)

const totalPayload = computed(() => {
  return compressionStore.selectedFiles.length + compressionStore.groups.reduce((acc, g) => acc + g.files.length, 0)
})

const reviewingResults = computed(() => !matchesTaskScope(scope.value, 'pending'))
function startVisibleJobs() {
  if (reviewingResults.value) return changeScope('pending')
  return handleCompress(selectedRows.value.size ? [...selectedRows.value] : [...selectableJobIds.value])
}

const cancelCompressionTask = async (taskId: string) => {
  const task = taskStore.tasks.find(item => item.id === taskId)
  if (task?.status === 'pending') {
    taskStore.updateTaskStatus(taskId, 'cancelled')
    return
  }
  const cancelled = await taskStore.cancelTask(taskId)
  if (!cancelled) {
    appStore.setError('取消压缩失败，请查看任务日志。')
  }
}

const cancelAllCompressionTasks = async () => {
  await Promise.all(activeCompressionTasks.value.map(task => cancelCompressionTask(task.id)))
}

const pauseAllCompressionTasks = async () => {
  await Promise.all(pausableCompressionTasks.value.map(task => taskStore.pauseTask(task.id)))
}

const resumeAllCompressionTasks = async () => {
  await Promise.all(pausedCompressionTasks.value.map(task => taskStore.resumeTask(task.id)))
}

// The task store owns removal eligibility (including unsaved-history protection).
// Only discard UI jobs after that store has actually removed their tasks.
const syncRemovedCompressionJobs = (taskIds: string[]) => {
  const remainingIds = new Set(taskStore.tasks.map(task => task.id))
  compressionStore.removeJobsByTaskIds(taskIds.filter(id => !remainingIds.has(id)))
  if (taskIds.some(id => remainingIds.has(id))) {
    appStore.setError('部分任务历史仍在保存或保存失败，任务和文件行已保留。请稍后再清除；保存失败时请在底部任务面板点击“重试保存”。')
  }
}

const clearFinishedCompressionTasks = () => {
  const finishedTaskIds = compressionTasks.value
    .filter(task => isFinishedCompressionStatus(task.status))
    .map(task => task.id)
  finishedTaskIds.forEach(taskId => taskStore.removeTask(taskId))
  syncRemovedCompressionJobs(finishedTaskIds)
}

const removeFinishedCompressionJob = (taskId: string) => {
  const task = compressionTaskById.value.get(taskId)
  if (!task || !isFinishedCompressionStatus(task.status)) return
  taskStore.removeTask(taskId)
  syncRemovedCompressionJobs([taskId])
}

const drawerTransition = useDrawerTransition()
</script>

<template>
  <div class="compression-view p-3 sm:p-4 h-full flex flex-col gap-2.5 transition-colors duration-700 overflow-hidden relative" data-testid="compression-center">
    <header data-testid="compression-header" class="compact-workspace-header flex flex-wrap justify-between items-center gap-3 shrink-0">
      <div class="min-w-0 shrink-0">
        <div class="flex items-center gap-2"><h1 class="text-xl md:text-2xl font-black text-content tracking-tight">{{ appStore.t('nav.compress') }}</h1><HelpHint label="使用说明">{{ appStore.t('compress.subtitle') }}</HelpHint></div>
      </div>
      <CompressionToolbar
        :has-finished="hasFinishedCompressionTasks"
        :active-count="activeCompressionTasks.length"
        :pausable-count="pausableCompressionTasks.length"
        :paused-count="pausedCompressionTasks.length"
        :pending-count="selectableJobIds.length"
        :selected-count="selectedRows.size"
        :reviewing-results="reviewingResults"
        :busy="isCompressing"
        @clear-finished="clearFinishedCompressionTasks"
        @cancel-active="cancelAllCompressionTasks"
        @pause-active="pauseAllCompressionTasks"
        @resume-paused="resumeAllCompressionTasks"
        @open-settings="showGlobalSettingsModal = true"
        @start="startVisibleJobs"
      />
    </header>

    <!-- 主工作区 -->
    <div data-testid="compression-workspace-shell" class="flex-1 min-h-0 aero-card overflow-hidden flex flex-col relative border border-subtle bg-card/40 shadow-2xl">
      <div v-if="totalPayload > 0" class="compression-task-region flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden">
        <TaskScopeBar :model-value="scope" :statuses="jobStatuses" @update:model-value="changeScope" />
        <div
          data-testid="compression-table-header"
          class="compression-table-header relative z-30 flex shrink-0 items-center px-4 py-2.5 border-b border-subtle bg-card/95 backdrop-blur-xl text-dim text-xs font-bold tracking-[0.1em] uppercase shadow-[0_8px_20px_-16px_rgba(0,0,0,0.75)]"
        >
          <button type="button" class="compression-leading-cell w-8 shrink-0 text-primary" aria-label="选择全部待压缩任务" :disabled="!selectableJobIds.length || !['all', 'pending'].includes(scope)" :aria-pressed="Boolean(selectableJobIds.length && selectedRows.size === selectableJobIds.length)" @click="selectAllDrafts"><i :class="selectableJobIds.length && selectedRows.size === selectableJobIds.length ? 'pi pi-check-square' : 'pi pi-stop'" aria-hidden="true"></i></button>
          <div data-testid="compression-name-header" class="flex-[1.25] min-w-0">{{ appStore.language === 'en-US' ? 'Archive name' : '压缩包名称' }}</div>
          <div data-testid="compression-source-header" class="flex-1 min-w-0 px-4 hidden md:block">{{ appStore.language === 'en-US' ? 'Source path' : '源文件路径' }}</div>
          <div data-testid="compression-status-header" class="flex-1 min-w-0">{{ appStore.language === 'en-US' ? 'Progress' : '压缩状态与进度' }}</div>
          <div class="compression-row-actions actions-caption w-20 shrink-0">{{ appStore.language === 'zh-CN' ? '操作' : 'Actions' }}</div>
        </div>

        <div class="compression-task-list flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden custom-scrollbar p-3 space-y-3">
        <BatchConfigBar v-if="selectedRows.size && !reviewingResults" :count="selectedRows.size" :subjects="selectedSubjects" mode="compression" @apply="applySelectedConfiguration" @clear="selectedRows = new Set()">
          <template #selection-actions>
            <div v-if="selectedFileCount" data-testid="compression-grouping-actions">
              <button type="button" @click="handleCreateGroup"
                class="flex items-center gap-2 rounded-lg border border-subtle bg-input px-3 py-2 text-xs font-bold text-content hover:border-primary">
                <i class="pi pi-box text-xs" aria-hidden="true"></i>
                <span>{{ appStore.t('compress.create_group') }}（{{ selectedFileCount }}）</span>
              </button>
            </div>
          </template>
        </BatchConfigBar>
        <BatchResultActions v-if="scope === 'completed'" :locations="completedLocations" />
        <div v-if="!visibleGroups.length && !visibleFiles.length" data-testid="task-scope-empty" class="rounded-xl border border-dashed border-subtle p-6 text-center text-sm text-muted"><p>当前分类没有任务。</p><button type="button" class="mt-3 text-primary" @click="changeScope('all')">返回全部任务</button></div>

        <!-- 1. 压缩组列表 -->
        <div v-for="group in visibleGroups" :key="group.id"
             data-log-owner data-testid="compression-group-row" :data-retry-of="group.retryOfTaskId"
             class="compression-job-card group-container rounded-lg border transition-all duration-200 overflow-hidden"
             :class="group.expanded ? 'bg-card/60 border-primary/30 shadow-lg' : 'bg-card/40 border-subtle/40 hover:border-primary/30 hover:bg-card/60'"
             :style="{ borderColor: group.expanded ? group.themeColor : '' }">
          
          <!-- 组头部 -->
          <div class="compression-job-row flex items-center px-4 py-2.5 cursor-pointer group/header relative"
               role="button" tabindex="0" :aria-expanded="group.expanded"
               @click="group.expanded = !group.expanded"
               @keydown.enter.self="group.expanded = !group.expanded"
               @keydown.space.self.prevent="group.expanded = !group.expanded">
            <div class="absolute left-0 top-0 bottom-0 w-1 bg-primary opacity-0 group-hover/header:opacity-100 transition-opacity duration-200"></div>

            <div class="compression-leading-cell w-8 shrink-0 flex items-center justify-center">
              <button v-if="!group.taskId" type="button" role="checkbox" :aria-checked="selectedRows.has(group.id)" :aria-label="`选择 ${group.name}`" class="flex h-7 w-7 items-center justify-center" data-testid="compression-draft-group-checkbox" @click.stop="toggleSelection(group.id)" @keydown.stop>
                <span class="flex h-4 w-4 items-center justify-center rounded border" :class="selectedRows.has(group.id) ? 'border-primary bg-primary text-white' : 'border-subtle bg-card'"><i v-if="selectedRows.has(group.id)" class="pi pi-check text-xs" aria-hidden="true"></i></span>
              </button>
              <div
                v-else
                class="w-7 h-7 rounded-lg flex items-center justify-center shadow-sm transition-transform group-hover/header:rotate-6"
                :style="{ backgroundColor: `${group.themeColor}20`, color: group.themeColor, border: `1px solid ${group.themeColor}40` }"
              >
                <i class="pi pi-briefcase text-xs"></i>
              </div>
            </div>

            <div data-testid="compression-archive-name" class="flex-[1.25] min-w-0 overflow-hidden flex items-center gap-3">
              <div class="min-w-0">
                <div
                  class="text-sm font-black text-content tracking-tight truncate group-hover/header:text-primary transition-colors"
                  :title="getGroupArchivePath(group)"
                >
                  {{ getFileNameFromPath(getGroupArchivePath(group)) }}
                </div>
                <div class="flex items-center gap-2 mt-0.5">
                  <span class="text-xs font-bold text-muted">{{ group.files.length }} {{ appStore.t('compress.group_count') }}</span>
                  <span class="text-xs font-mono text-primary font-black uppercase">{{ compressionStore.getEffectiveSettings(group.settings).format }}</span>
                  <small v-if="group.omittedSources?.length" class="text-[var(--work-warning)]" :title="group.omittedSources.join('、')">跳过 {{ group.omittedSources.length }} 项</small>
                  <TaskLogLink v-if="group.taskId" @expand="group.expanded = true" />
                </div>
              </div>
            </div>

            <div
              data-testid="compression-source-path"
              class="flex-1 min-w-0 px-4 hidden md:flex items-center gap-2 text-muted text-xs font-mono font-light opacity-75"
              :title="group.files.map(file => file.path).join('\n')"
            >
              <span class="truncate">{{ group.files[0]?.path }}</span>
              <span v-if="group.files.length > 1" class="shrink-0 text-primary font-bold">+{{ group.files.length - 1 }}</span>
            </div>

            <span v-if="group.files.some(file => file.sourceIssue) || group.draftPasswordRequired || (group.requireEncryption && !compressionStore.getEffectiveSettings(group.settings).password)" class="shrink-0 text-xs text-amber-600">需要调整</span>
            <CompressionStatusCell v-else :task="taskForJob(group.taskId)" />

            <div class="compression-row-actions min-w-20 shrink-0 flex items-center justify-end gap-2">
              <button
                v-if="!group.taskId"
                @click.stop="dissolveDraft(group.id)"
                class="text-muted hover:text-red-500 transition-colors"
                title="解散分组"
              >
                <i class="pi pi-sitemap text-xs"></i>
              </button>
              <button
                v-if="group.taskId && ['preparing', 'running', 'compressing', 'finalizing'].includes(taskForJob(group.taskId)?.status || '')"
                @click.stop="taskStore.pauseTask(group.taskId)"
                class="text-amber-400 hover:text-amber-500 transition-colors"
                :title="appStore.t('tasks.pause_one')"
              >
                <i class="pi pi-pause text-xs"></i>
              </button>
              <button
                v-if="group.taskId && taskForJob(group.taskId)?.status === 'paused'"
                @click.stop="taskStore.resumeTask(group.taskId)"
                class="text-green-400 hover:text-green-500 transition-colors"
                :title="appStore.t('tasks.resume_one')"
              >
                <i class="pi pi-play text-xs"></i>
              </button>
              <button
                v-if="group.taskId && isActiveCompressionStatus(taskForJob(group.taskId)?.status)"
                data-testid="compression-job-cancel"
                @click.stop="cancelCompressionTask(group.taskId)"
                class="text-red-400 hover:text-red-500 transition-colors"
                title="取消压缩"
              >
                <i class="pi pi-stop-circle text-xs"></i>
              </button>
              <button
                v-if="group.taskId && isFinishedCompressionStatus(taskForJob(group.taskId)?.status)"
                @click.stop="removeFinishedCompressionJob(group.taskId)"
                class="text-muted hover:text-red-500 transition-colors"
                title="清除任务"
              >
                <i class="pi pi-trash text-xs"></i>
              </button>
              <i class="pi transition-transform duration-500 text-muted text-sm" :class="group.expanded ? 'pi-chevron-up' : 'pi-chevron-down'"></i>
            </div>
          </div>

          <!-- 组展开：独立配置面板 -->
          <Transition
            :css="false"
            @enter="drawerTransition.enter" @leave="drawerTransition.leave"
            @enter-cancelled="drawerTransition.cancel" @leave-cancelled="drawerTransition.cancel"
          >
            <div v-if="group.expanded" class="details-drawer px-2 md:px-3 pb-4 pt-2">
              <div :data-draft-id="group.id" data-testid="compression-draft-details" class="compression-detail-card compression-detail-grid">
                <div
                  data-testid="compression-draft-config"
                  class="compression-config-panel custom-scrollbar min-w-0"
                  :class="{ 'is-submitted opacity-80': Boolean(group.taskId) }"
                >
                  <h4 class="detail-heading justify-between">
                    <span class="flex items-center gap-2">
                      <i class="pi pi-cog text-sm"></i>
                      {{ appStore.t('decompress.column.config') }}
                    </span>
                    <span v-if="group.taskId" class="text-xs font-bold text-muted tracking-normal">
                      {{ appStore.t('compress.config_submitted') }}
                    </span>
                  </h4>

                  <Transition name="aero-drawer">
                    <div :inert="!!group.taskId" class="compression-settings-stack">
                    <DraftRecoveryNotice :sources="group.files.map(file => ({ path: file.path, issue: file.sourceIssue, isDirectory: file.isDirectory }))" :needs-password="!group.requireEncryption && group.draftPasswordRequired"
                      @replace="(index, path, metadata) => replaceDraftSource(group.files[index], path, metadata, group)"
                      @password="compressionStore.updateGroupSettings(group.id, { ...compressionStore.getEffectiveSettings(group.settings), password: $event, encryptFilenames: $event ? compressionStore.getEffectiveSettings(group.settings).encryptFilenames : false }); group.draftPasswordRequired = false" />
                    <CompressionAnalysisCard
                      compact
                      :job-id="group.id"
                      :paths="group.files.map(file => file.path)"
                      :model-value="compressionStore.getEffectiveSettings(group.settings)"
                      :disabled="Boolean(group.taskId)"
                      @update:model-value="compressionStore.updateGroupSettings(group.id, $event)"
                    />
                    <CompressionSettingsPanel
                      compact
                      :require-encryption="group.requireEncryption"
                      @disable-encryption="disableEncryption(group.id)"
                      :modelValue="compressionStore.getEffectiveSettings(group.settings)"
                      :outputPath="compressionStore.getEffectiveOutputPath(group.outputPath)"
                      :allow-single-file-formats="canUseSingleFileFormats(group.files)"
                      :allow-regular-file-formats="canUseRegularFileFormats(group.files)"
                      :allow-split-archive="canUseSplitArchive(group.files)"
                      :suggested-filename="group.name"
                      @update:modelValue="compressionStore.updateGroupSettings(group.id, $event)"
                      @update:outputPath="compressionStore.updateGroupOutputPath(group.id, $event)"
                    />
                    <ResourcePreflightCard
                      :report="taskForJob(group.taskId)?.resourcePreflight"
                      class="compression-resource-preflight mt-3"
                      compact
                    />
                    </div>
                  </Transition>

                  <div class="compression-file-section">
                    <h4 class="compression-section-title"><i class="pi pi-list"></i>{{ appStore.t('compress.group_files') }}<span>{{ group.files.length }}</span></h4>
                    <div v-for="file in group.files" :key="file.path" class="text-sm text-muted font-mono py-1 px-3 bg-card/40 rounded-lg border border-subtle/50 flex min-w-0 items-center justify-between gap-2 group/file">
                      <div class="flex items-center gap-2 overflow-hidden min-w-0">
                        <i :class="file.isDirectory ? 'pi pi-folder text-primary/60' : 'pi pi-file text-muted/60'" class="text-xs shrink-0"></i>
                        <span class="truncate">{{ file.name }}</span>
                      </div>
                      <div class="flex max-w-[55%] items-center gap-2 min-w-0">
                        <span class="opacity-75 italic ml-2 truncate" :title="file.path">{{ file.path }}</span>
                        <button
                          v-if="!group.taskId"
                          @click.stop="compressionStore.removeFileFromGroup(group.id, file.path)"
                          class="w-5 h-5 rounded-md flex items-center justify-center text-dim hover:text-red-400 hover:bg-red-500/10 opacity-0 group-hover/file:opacity-100 transition-all shrink-0"
                          :title="appStore.t('compress.remove_from_group')"
                        >
                          <i class="pi pi-times text-xs"></i>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <CompressionExecutionPanel :task="taskForJob(group.taskId)" :browser-origin="group.browserOrigin" @retry-prepared="scope = 'pending'" />
              </div>
            </div>
          </Transition>
        </div>

        <!-- 2. 未分组文件列表 (待分配) -->
        <div v-if="visibleFiles.length > 0" class="compression-files">
          <div v-for="file in visibleFiles" :key="file.path"
               data-log-owner data-testid="compression-draft-row"
               :data-task-id="file.taskId || ''"
               :aria-expanded="file.expanded" role="button" tabindex="0"
               @keydown.enter.self="file.expanded = !file.expanded"
               @keydown.space.self.prevent="file.expanded = !file.expanded"
               @click="file.expanded = !file.expanded"
               :data-format="compressionStore.getEffectiveSettings(file.settings).format.toLowerCase()"
               class="compression-job-card compression-job-row flex flex-wrap items-center justify-between px-4 py-2.5 rounded-lg bg-card/40 border border-subtle/40 group/row hover:border-primary/30 hover:bg-card/60 transition-all duration-200 cursor-pointer relative overflow-hidden"
               :class="{ 'border-primary/30 bg-card/60 shadow-lg': file.expanded }">
            <div class="absolute left-0 top-0 bottom-0 w-1 bg-primary opacity-0 group-hover/row:opacity-100 transition-opacity duration-200"></div>
            
            <button
              v-if="!file.taskId"
              type="button"
              data-testid="compression-group-checkbox"
              class="compression-leading-cell w-8 flex shrink-0 items-center justify-center"
              role="checkbox" :aria-checked="selectedRows.has(file.path)"
              :aria-label="`选择 ${file.name}`"
              @click.stop="toggleSelection(file.path)"
            >
              <div class="w-4 h-4 rounded border border-subtle flex items-center justify-center transition-all"
                   :class="selectedRows.has(file.path) ? 'bg-primary border-primary' : 'bg-card'">
                <i v-if="selectedRows.has(file.path)" class="pi pi-check text-xs text-white"></i>
              </div>
            </button>
            <div v-else class="compression-leading-cell w-8 flex shrink-0 items-center justify-center">
              <i
                class="pi text-sm"
                :class="[compressionStatusIcon(taskForJob(file.taskId)?.status), compressionStatusClass(taskForJob(file.taskId)?.status)]"
              ></i>
            </div>

            <div data-testid="compression-archive-name" class="flex-[1.25] min-w-0 overflow-hidden flex items-center gap-3">
              <span class="task-type-icon" aria-hidden="true"><i class="pi pi-file" /></span>
              <div class="min-w-0">
                <div
                  class="text-content font-bold truncate text-sm tracking-tight group-hover/row:text-primary transition-colors"
                  :title="getFileArchivePath(file)"
                >
                  {{ getFileNameFromPath(getFileArchivePath(file)) }}
                </div>
                <div class="flex items-center gap-2 mt-0.5">
                  <span class="text-xs text-muted truncate">{{ file.isDirectory ? '文件夹' : '单个文件' }}</span>
                  <span class="text-xs font-mono text-primary font-black uppercase">
                    {{ compressionStore.getEffectiveSettings(file.settings).format }}
                  </span>
                </div>
              </div>
            </div>

            <div
              data-testid="compression-source-path"
              class="flex-1 min-w-0 px-4 hidden md:block text-muted text-xs truncate font-mono font-light opacity-75"
              :title="file.path"
            >
              {{ file.path }}
            </div>

            <span v-if="file.sourceIssue || file.draftPasswordRequired || (file.requireEncryption && !compressionStore.getEffectiveSettings(file.settings).password)" class="shrink-0 text-xs text-amber-600">需要调整</span>
            <CompressionStatusCell v-else :task="taskForJob(file.taskId)" />

            <div class="compression-row-actions min-w-20 shrink-0 flex items-center justify-end">
              <TaskLogLink v-if="file.taskId" @expand="file.expanded = true" />
              <button
                v-if="!file.taskId"
                @click.stop="compressionStore.removeFile(file.path)"
                class="w-8 h-8 rounded-lg flex items-center justify-center text-dim hover:text-red-500 transition-all"
                title="移除文件"
              >
                <i class="pi pi-times text-sm"></i>
              </button>
              <button
                v-if="file.taskId && ['preparing', 'running', 'compressing', 'finalizing'].includes(taskForJob(file.taskId)?.status || '')"
                @click.stop="taskStore.pauseTask(file.taskId)"
                class="w-8 h-8 rounded-lg flex items-center justify-center text-amber-400 hover:text-amber-500 transition-all"
                :title="appStore.t('tasks.pause_one')"
              >
                <i class="pi pi-pause text-sm"></i>
              </button>
              <button
                v-if="file.taskId && taskForJob(file.taskId)?.status === 'paused'"
                @click.stop="taskStore.resumeTask(file.taskId)"
                class="w-8 h-8 rounded-lg flex items-center justify-center text-green-400 hover:text-green-500 transition-all"
                :title="appStore.t('tasks.resume_one')"
              >
                <i class="pi pi-play text-sm"></i>
              </button>
              <button
                v-if="file.taskId && isActiveCompressionStatus(taskForJob(file.taskId)?.status)"
                data-testid="compression-job-cancel"
                @click.stop="cancelCompressionTask(file.taskId)"
                class="w-8 h-8 rounded-lg flex items-center justify-center text-red-400 hover:text-red-500 transition-all"
                title="取消压缩"
              >
                <i class="pi pi-stop-circle text-sm"></i>
              </button>
              <button
                v-if="file.taskId && isFinishedCompressionStatus(taskForJob(file.taskId)?.status)"
                @click.stop="removeFinishedCompressionJob(file.taskId)"
                class="w-8 h-8 rounded-lg flex items-center justify-center text-dim hover:text-red-500 transition-all"
                title="清除任务"
              >
                <i class="pi pi-trash text-sm"></i>
              </button>
              <button
                @click.stop="file.expanded = !file.expanded"
                class="w-8 h-8 rounded-lg flex items-center justify-center text-dim hover:text-primary transition-all"
                :aria-label="file.expanded ? '收起压缩详情' : '展开压缩详情'"
              >
                <i class="pi text-sm transition-transform" :class="file.expanded ? 'pi-chevron-up' : 'pi-chevron-down'"></i>
              </button>
            </div>

            <Transition
              :css="false"
              @enter="drawerTransition.enter" @leave="drawerTransition.leave"
              @enter-cancelled="drawerTransition.cancel" @leave-cancelled="drawerTransition.cancel"
            >
              <div v-if="file.expanded" class="details-drawer w-full px-2 md:px-3 pb-4 pt-2" @click.stop>
                <div :data-draft-id="file.path" data-testid="compression-draft-details" class="compression-detail-card compression-detail-grid">
                  <div
                    data-testid="compression-draft-config"
                    class="compression-config-panel custom-scrollbar min-w-0"
                    :class="{ 'is-submitted opacity-80': Boolean(file.taskId) }"
                  >
                    <h4 class="detail-heading justify-between">
                      <span class="flex items-center gap-2">
                        <i class="pi pi-cog text-sm"></i>
                        {{ appStore.t('decompress.column.config') }}
                      </span>
                      <span v-if="file.taskId" class="text-xs font-bold text-muted tracking-normal">
                        {{ appStore.t('compress.config_submitted') }}
                      </span>
                    </h4>
                    <Transition name="aero-drawer">
                    <div :inert="!!file.taskId" class="compression-settings-stack">
                    <DraftRecoveryNotice :sources="[{ path: file.path, issue: file.sourceIssue, isDirectory: file.isDirectory }]" :needs-password="!file.requireEncryption && file.draftPasswordRequired"
                      @replace="(_index, path, metadata) => replaceDraftSource(file, path, metadata)"
                      @password="compressionStore.updateFileSettings(file.path, { ...compressionStore.getEffectiveSettings(file.settings), password: $event, encryptFilenames: $event ? compressionStore.getEffectiveSettings(file.settings).encryptFilenames : false }); file.draftPasswordRequired = false" />
                    <CompressionAnalysisCard
                      compact
                      :job-id="file.path"
                      :paths="[file.path]"
                      :model-value="compressionStore.getEffectiveSettings(file.settings)"
                      :disabled="Boolean(file.taskId)"
                      @update:model-value="compressionStore.updateFileSettings(file.path, $event)"
                    />
                    <CompressionSettingsPanel
                      compact
                      :require-encryption="file.requireEncryption"
                      @disable-encryption="disableEncryption(file.path)"
                      :modelValue="compressionStore.getEffectiveSettings(file.settings)"
                      :outputPath="compressionStore.getEffectiveOutputPath(file.outputPath)"
                      :allow-single-file-formats="canUseSingleFileFormats([file])"
                      :allow-regular-file-formats="canUseRegularFileFormats([file])"
                      :allow-split-archive="canUseSplitArchive([file])"
                      :suggested-filename="suggestedName(file)"
                      @update:modelValue="compressionStore.updateFileSettings(file.path, $event)"
                      @update:outputPath="compressionStore.updateFileOutputPath(file.path, $event)"
                    />
                    <ResourcePreflightCard
                      :report="taskForJob(file.taskId)?.resourcePreflight"
                      class="compression-resource-preflight mt-3"
                      compact
                    />
                    </div>
                    </Transition>
                  </div>

                  <CompressionExecutionPanel :task="taskForJob(file.taskId)" @retry-prepared="scope = 'pending'" />
                </div>
              </div>
            </Transition>
          </div>
        </div>

        </div>
      </div>

      <!-- 3. 空状态 (引导式双列布局) -->
      <div v-else class="flex-1 min-h-0 flex flex-col items-center justify-center p-2 sm:p-3 gap-2 sm:gap-3">
        <div class="compression-intro text-center space-y-1 shrink-0">
          <h2 class="text-sm sm:text-base md:text-xl font-black text-content tracking-tight">{{ appStore.t('compress.start') }}</h2>
          <p class="text-xs md:text-sm text-muted font-bold uppercase tracking-widest">{{ appStore.t('compress.select_to_begin') }}</p>
        </div>
        <div class="flex-1 min-h-0 w-full max-w-4xl flex flex-col sm:flex-row gap-2 sm:gap-3 px-2">
          <EnhancedFileDropzone
            @files-selected="onFilesSelected"
            mode="folder"
            class="shadow-sm flex-1 min-h-[160px] sm:min-h-0"
          />
          <EnhancedFileDropzone
            @files-selected="onFilesSelected"
            mode="file"
            :hint="appStore.t('compress.drop_file_hint')"
            :nativeDrop="false"
            class="shadow-sm flex-1 min-h-[160px] sm:min-h-0"
          />
        </div>
      </div>

      <!-- 底部辅助区 -->
      <div v-if="totalPayload > 0" class="compression-add-files px-3 py-2 border-t border-subtle bg-input/10 grid grid-cols-1 sm:grid-cols-2 gap-2 shrink-0">
        <EnhancedFileDropzone
          @files-selected="onFilesSelected"
          :compact="true"
          mode="folder"
          class="w-full min-w-0 h-9"
        />
        <EnhancedFileDropzone
          @files-selected="onFilesSelected"
          :compact="true"
          mode="file"
          :hint="appStore.t('compress.drop_file_hint')"
          :nativeDrop="false"
          class="w-full min-w-0 h-9"
        />
      </div>
    </div>

    <Modal v-if="splitGroup" :visible="true" :title="appStore.t('compress.dissolve_encrypted')" size="sm" icon="pi pi-lock" @close="splitId = ''">
      <p class="sheet-confirm-copy break-all">{{ splitGroup.name }} · {{ splitGroup.files.length }} 个项目</p>
      <p class="text-sm text-muted mt-2">拆分后每个项目单独压缩，保留加密设置。{{ compressionStore.getEffectiveSettings(splitGroup.settings).password ? '' : '压缩前需要填写密码。' }}</p>
      <template #footer>
        <button class="sheet-cancel" @click="splitId = ''">取消</button>
        <button class="sheet-primary" data-testid="confirm-protected-split" @click="confirmSplit">解散并保留加密</button>
      </template>
    </Modal>
    <Modal
      :visible="showRarResolution"
      title="创建 RAR 需要编码器"
      size="md"
      @close="finishRarResolution('cancel')"
    >
      <div class="space-y-4">
        <div class="rounded-2xl border border-amber-500/25 bg-amber-500/10 p-4 text-sm text-content">
          <div class="mb-2 flex items-center gap-2 font-black">
            <i class="pi pi-info-circle text-amber-400"></i>
            RAR 是专有格式
          </div>
          <p class="text-xs leading-6 text-muted">{{ rarResolutionMessage }}</p>
        </div>

        <button type="button" class="w-full rounded-2xl border border-primary/30 bg-primary/10 p-4 text-left transition hover:border-primary" @click="finishRarResolution('use-7z')">
          <div class="font-black text-content"><i class="pi pi-star mr-2 text-primary"></i>改用 7Z（推荐）</div>
          <div class="mt-1 text-xs leading-5 text-muted">无需安装额外软件，支持 AES-256 密码与固实压缩。</div>
        </button>

        <button type="button" class="w-full rounded-2xl border border-subtle bg-input p-4 text-left transition hover:border-primary disabled:opacity-60" :disabled="installingWinRar" @click="installWinRar">
          <div class="font-black text-content"><i :class="installingWinRar ? 'pi pi-spin pi-spinner' : 'pi pi-download'" class="mr-2 text-primary"></i>使用 winget 安装 WinRAR</div>
          <div class="mt-1 text-xs leading-5 text-muted">从 RARLAB 官方地址安装专有试用软件（试用期最多 40 天）。点击即表示你同意查看并接受其许可条款。</div>
        </button>

        <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button type="button" class="h-10 rounded-xl border border-subtle bg-input text-xs font-bold text-content hover:border-primary" @click="openRarDownloadPage">打开官方下载页</button>
          <button type="button" class="h-10 rounded-xl border border-subtle bg-input text-xs font-bold text-content hover:border-primary" @click="retryRarDetection">已安装，重新检测</button>
        </div>
      </div>
      <template #footer>
        <button type="button" class="h-10 rounded-xl border border-subtle px-5 text-xs font-bold text-muted hover:text-content" @click="finishRarResolution('cancel')">取消本次压缩</button>
      </template>
    </Modal>

    <!-- 全局设置弹窗 -->
    <GlobalSettingsModal
      :visible="showGlobalSettingsModal"
      @update:visible="showGlobalSettingsModal = $event"
      :settings="compressionStore.globalSettings"
      @update:settings="compressionStore.globalSettings = $event"
      :outputPath="compressionStore.globalOutputPath"
      @update:outputPath="compressionStore.globalOutputPath = $event"
      :allow-single-file-formats="canGlobalUseSingleFileFormats"
      :allow-regular-file-formats="canGlobalUseRegularFileFormats"
      :allow-split-archive="canGlobalUseSplitArchive"
      @template-draft-created="showGlobalSettingsModal = false"
    />
  </div>
</template>

<style scoped>
.compression-view {
  min-width: 0;
  overflow-x: hidden;
  background: radial-gradient(circle at 100% 100%, color-mix(in srgb, var(--dynamic-accent) 4%, transparent) 0%, transparent 40%);
}

.planned-workspace {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex: 1;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  border: 1px dashed var(--border-subtle);
  border-radius: 1.25rem;
  background: color-mix(in srgb, var(--bg-card) 65%, transparent);
  padding: 2rem;
  text-align: left;
}

.planned-icon {
  display: flex;
  width: 4rem;
  height: 4rem;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border: 1px solid color-mix(in srgb, var(--dynamic-accent) 22%, transparent);
  border-radius: 1.25rem;
  background: color-mix(in srgb, var(--dynamic-accent) 8%, transparent);
  color: var(--dynamic-accent);
  font-size: 1.5rem;
}

.planned-workspace span { color: var(--dynamic-accent); font-size: 0.68rem; font-weight: 900; letter-spacing: 0.12em; }
.planned-workspace h2 { margin-top: 0.35rem; color: var(--text-content); font-size: 1.05rem; font-weight: 900; }
.planned-workspace p { margin-top: 0.35rem; max-width: 34rem; color: var(--text-muted); font-size: 0.72rem; font-weight: 650; line-height: 1.6; }
.planned-workspace button { flex-shrink: 0; border: 1px solid var(--border-subtle); border-radius: 0.8rem; background: var(--bg-input); padding: 0.7rem 0.9rem; color: var(--text-content); font-size: 0.7rem; font-weight: 850; }

.compression-task-list,
.compression-task-region,
.compression-table-header,
.compression-job-card,
.compression-job-row,
.details-drawer {
  min-width: 0;
  max-width: 100%;
}

.compression-task-region {
  isolation: isolate;
}

.compression-task-list {
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
}

.pop-enter-active, .pop-leave-active { transition: all 0.4s cubic-bezier(0.34, 1.56, 0.64, 1); }
.pop-enter-from, .pop-leave-to { opacity: 0; transform: scale(0.8) translateY(20px); }

.compression-job-card {
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.08);
}

.compression-job-row {
  min-height: 46px;
}

.details-drawer {
  background-color: transparent;
  container-type: inline-size;
}

.compression-detail-card {
  position: relative;
  width: 100%;
  box-sizing: border-box;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  border: 1px dashed color-mix(in srgb, var(--dynamic-accent) 24%, transparent);
  border-radius: 1rem;
  background: linear-gradient(
    to bottom,
    color-mix(in srgb, var(--bg-card) 92%, transparent),
    color-mix(in srgb, var(--bg-card) 98%, transparent)
  );
  box-shadow: 0 20px 45px -25px rgb(0 0 0 / 0.55);
  transition: border-color 0.3s ease, box-shadow 0.3s ease;
}

.compression-detail-card:hover {
  border-color: color-mix(in srgb, var(--dynamic-accent) 70%, transparent);
  box-shadow:
    0 24px 48px -24px rgb(0 0 0 / 0.55),
    0 0 18px color-mix(in srgb, var(--dynamic-accent) 12%, transparent);
}

.aero-drawer-enter-active,
.aero-drawer-leave-active {
  overflow: hidden;
  transition:
    height 0.35s cubic-bezier(0.4, 0, 0.2, 1),
    opacity 0.25s linear,
    margin 0.35s cubic-bezier(0.4, 0, 0.2, 1);
}

.aero-drawer-enter-from,
.aero-drawer-leave-to {
  height: 0 !important;
  opacity: 0 !important;
  margin-top: 0 !important;
  margin-bottom: 0 !important;
}

.compression-detail-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  height: clamp(20rem, calc(100vh - 18rem), 40rem);
  width: 100%;
  box-sizing: border-box;
  min-width: 0;
  max-width: 100%;
  overflow-x: hidden;
  gap: 0;
  align-items: stretch;
}

.compression-config-panel {
  container: compression-settings / inline-size;
  box-sizing: border-box;
  min-width: 0;
  max-width: 100%;
  height: 100%;
  min-height: 0;
  max-height: none;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 1rem;
  border-right: 1px solid color-mix(in srgb, var(--border-subtle) 55%, transparent);
  scrollbar-gutter: stable;
  overscroll-behavior: contain;
}

.compression-detail-grid :deep(.compression-execution-panel) {
  box-sizing: border-box;
  min-width: 0;
  max-width: 100%;
  height: 100%;
  min-height: 0;
  max-height: none;
  overflow-x: hidden;
  overflow-y: auto;
}

.compression-config-panel.is-submitted :deep(input),
.compression-config-panel.is-submitted :deep(select),
.compression-config-panel.is-submitted :deep(button),
.compression-config-panel.is-submitted :deep(label) {
  pointer-events: none;
}

.compression-config-panel :deep(.horizontal-settings) {
  gap: 0.875rem;
}

.compression-config-panel :deep(.settings-core-grid) {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
  align-items: stretch;
}

.compression-config-panel :deep(.settings-core-grid > div) {
  min-width: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
}

.compression-config-panel :deep(.archive-name-card),
.compression-config-panel :deep(.archive-password-card) { grid-column: 1 / -1; }

.compression-config-panel :deep(.settings-core-grid label),
.compression-config-panel :deep(.settings-core-grid button) {
  white-space: normal;
  overflow-wrap: anywhere;
}

.compression-config-panel :deep(.settings-core-grid > div > div:first-child) { flex-wrap: wrap; gap: 0.35rem; }

.compression-config-panel :deep(.horizontal-settings > .flex.flex-wrap) {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 6.5rem), 1fr));
  gap: 0.55rem;
}

.compression-config-panel :deep(.horizontal-settings > .flex.flex-wrap > button) {
  width: 100%;
  padding-inline: 0.65rem;
  white-space: normal;
  overflow-wrap: anywhere;
}

.compression-config-panel :deep(.advanced-option) {
  padding: 0.625rem;
}

.detail-heading {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.75rem;
  color: var(--dynamic-accent);
  font-size: 0.75rem;
  font-weight: 900;
  letter-spacing: 0.16em;
}

.compression-settings-stack {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}











.compression-file-section {
  margin-top: 1rem;
  padding-top: 1rem;
  border-top: 1px solid color-mix(in srgb, var(--border-subtle) 65%, transparent);
}

.compression-file-section > div + div {
  margin-top: 0.4rem;
}

.compression-section-title {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  margin-bottom: 0.65rem;
  color: var(--text-muted);
  font-size: 0.68rem;
  font-weight: 900;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.compression-section-title i {
  color: var(--dynamic-accent);
}

.compression-section-title span {
  margin-left: auto;
  padding: 0.15rem 0.4rem;
  border-radius: 999px;
  background: color-mix(in srgb, var(--dynamic-accent) 10%, transparent);
  color: var(--dynamic-accent);
  letter-spacing: 0;
}

@media (max-width: 760px) {
  .compression-config-panel {
    padding: 0.75rem;
  }

  .compression-config-panel :deep(.settings-core-grid) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.625rem;
  }

  .compression-config-panel :deep(.horizontal-settings) {
    gap: 0.625rem;
  }

  .compression-config-panel :deep(.horizontal-settings > .flex.flex-wrap) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.5rem;
  }

  .compression-config-panel :deep(.horizontal-settings > .flex.flex-wrap > button) {
    padding-inline: 0.625rem;
  }

  .compression-resource-preflight {
    margin-top: 0.625rem;
  }

  .compression-table-header,
  .compression-job-row {
    gap: 0.5rem;
    padding-inline: 0.75rem;
  }
}

@media (max-width: 520px) {
  .planned-workspace { align-items: flex-start; flex-direction: column; padding: 1.25rem; }
  .compression-leading-cell {
    width: 1.25rem;
  }

  .compression-row-actions {
    width: 2.5rem;
  }

  .details-drawer {
    padding-inline: 0;
  }

  .compression-config-panel {
    padding: 0.75rem;
  }

  .compression-config-panel :deep(.settings-core-grid) {
    grid-template-columns: minmax(0, 1fr);
  }
}

/* Respond to the available drawer width, including sidebar and UI scaling. */
@container compression-settings (max-width: 24rem) {
  .compression-config-panel :deep(.settings-core-grid) { grid-template-columns: minmax(0, 1fr); }
  .compression-config-panel :deep(.analysis-header) { flex-direction: column; align-items: stretch; gap: .75rem; }
  .compression-config-panel :deep(.analysis-button) { width: 100%; }
}
@container (max-width: 32rem) {
  .compression-detail-grid { grid-template-columns: minmax(0, 1fr); height: auto; }
  .compression-config-panel { height: auto; overflow: visible; border-right: 0; border-bottom: 1px solid var(--border-subtle); }
  .compression-detail-grid :deep(.compression-execution-panel) { height: 26rem; }
}
@container (max-width: 28.75rem) {
  .compression-config-panel :deep(.settings-core-grid) { grid-template-columns: minmax(0, 1fr); }
}


@media (max-height: 650px) {
  .compression-view .compression-table-header,
  .compression-view .compression-add-files { padding-block: 5px; }
  .compression-view .compression-add-files > * { height: 36px; }
  .compression-task-list .batch-config-bar { padding: 5px 8px; }
  .compression-task-list :deep(.batch-config-bar > div) { gap: 6px; }
  .compression-task-list :deep(.batch-config-bar > div > span),
  .compression-task-list :deep(.batch-config-bar button) { font-size: clamp(13px, .72rem, 16px); }
  .compression-task-list :deep(.batch-config-bar button) { min-height: 34px; padding: 4px 8px; gap: 5px; }
}
</style>
