<script setup lang="ts">
import { invoke } from '@tauri-apps/api/tauri'
import HelpHint from '@/components/ui/HelpHint.vue'
import {archiveSourceDirectory} from '@/utils/zpaqMultipart'
import TaskScopeBar from '@/components/tasks/TaskScopeBar.vue'
import BatchResultActions from '@/components/tasks/BatchResultActions.vue'
import { queueActionLabel, matchesTaskScope, type TaskScope } from '@/utils/taskScope'
import { resultLocation } from '@/utils/resultLocation'

import OptionsDisclosure from '@/components/ui/OptionsDisclosure.vue'
import SavedLocationPicker from '@/components/ui/SavedLocationPicker.vue'
import { useSavedLocations } from '@/composables/useSavedLocations'
import { ref, onMounted, onUnmounted, computed, watch } from 'vue'
import { canConfigureTask, useTaskStore, type Task } from '@/stores/task'
import { useAppStore } from '@/stores/app'
import { usePasswordStore } from '@/stores/password'
import { validateReview } from '@/utils/conflictReview'
import { useTauriCommands, type FileConflictResolution } from '@/composables/useTauriCommands'
import { extractErrorMessage, generateId, isPasswordRelatedError } from '@/utils'
import { open } from '@tauri-apps/api/dialog'
import AeroTable from '@/components/tasks/AeroTable.vue'
import ConflictResolutionModal from '@/components/tasks/ConflictResolutionModal.vue'
import EnhancedFileDropzone from '@/components/ui/EnhancedFileDropzone.vue'
import { DECOMPRESS_ARCHIVE_ACCEPT, DECOMPRESS_ARCHIVE_HINT, isDecompressArchivePath, isPotentialSplitArchivePath, isPotentialSfxPath } from '@/utils/compressionFormat'
import { archiveGroupKey, detectArchiveGroup } from '@/utils/archiveSource'
import { useWaitingVolumes } from '@/stores/waitingVolumes'
import { uncertainVolumeTail } from '@/utils/archiveSource'
import BatchExtractionPreview from '@/components/tasks/BatchExtractionPreview.vue'
import { appendResourcePreflightFallback, attachResourcePreflight } from '@/utils/resourcePreflight'
import { runArchiveTasks } from '@/utils/taskConcurrency'
import { sortTasksByName } from '@/utils/taskOrdering'
import { archiveInspectionMessageForDisplay, taskErrorToastForDisplay } from '@/utils/taskFailure'
import { useDecompressionBatchStore } from '@/stores/decompressionBatch'
import DecompressionBatchSummary from '@/components/tasks/DecompressionBatchSummary.vue'
import { extractionRetryPolicy, validateExtractionRetry } from '@/utils/extractionRetry'
import FailedExtractionRetry from '@/components/tasks/FailedExtractionRetry.vue'
import { inferExtractionSubfolder } from '@/utils/smartExtraction'
import BatchConfigBar from '@/components/tasks/BatchConfigBar.vue'
import type { BatchConfigPatch } from '@/types/batchConfig'
import { parentDirectory, uniqueResultDirectories } from '@/utils/resultLocation'
import { storeToRefs } from 'pinia'
import { useDecompressionPreferences } from '@/stores/decompressionPreferences'
import { zipPasswordEncodingForSource } from '@/utils/zipPasswordSource'

const taskStore = useTaskStore()
const batchStore = useDecompressionBatchStore()
const waitingVolumes = useWaitingVolumes()
const showBatchPreview = ref(false)
const nestedDepth = ref(0)
const recycleNested = ref(false)
watch(nestedDepth, value => { if (!value) recycleNested.value = false })
const appStore = useAppStore()
const passwordStore = usePasswordStore()
const tauriCommands = useTauriCommands()

const selectedConflictTaskId = ref<string | null>(null)
const retryTaskIds = ref<string[] | null>(null)
const retrySuppliedPassword = ref('')
watch(() => batchStore.requestedRetries, ids => {
  if (!ids?.length) return
  retrySuppliedPassword.value = ''
  retryTaskIds.value = [...ids]
  batchStore.requestedRetries = []
}, { immediate: true })
const retryTargets = computed(() => batchStore.showingFailures
  ? batchStore.visibleFailureIds.filter(id => batchStore.retryableIds.includes(id))
  : batchStore.retryableIds)
const openBatchRetry = () => {
  retrySuppliedPassword.value = ''
  retryTaskIds.value = [...retryTargets.value]
}
const closeRetry = () => {
  retryTaskIds.value = null
  retrySuppliedPassword.value = ''
}
const selectRetryDrafts = (ids: string[]) => {
  scope.value = 'pending'
  batchStore.showingFailures = false
  selectedTaskIds.value = new Set(ids)
  appStore.setSuccess(`已创建 ${ids.length} 个新任务，请核对后点击开始；原失败记录保留。`)
}
const showConflictModal = ref(false)
const resolvingConflictTaskId = computed(() => taskStore.tasks.find(task => task.conflictResolutionPending)?.id || null)
let disposed = false
const selectedTaskIds = ref<Set<string>>(new Set())
const scope = ref<TaskScope>('all')
function changeScope(value: TaskScope) { scope.value = value }

const supportedArchiveAccept = DECOMPRESS_ARCHIVE_ACCEPT
const supportedArchiveHint = DECOMPRESS_ARCHIVE_HINT
const decompressionTasks = computed(() => taskStore.tasksFor('decompression'))
const visibleTasks = computed(() => decompressionTasks.value.filter(task => matchesTaskScope(scope.value, task.status)))
const completedLocations = computed(() => decompressionTasks.value.flatMap(task => { const location = resultLocation(task); return location ? [location] : [] }))
const selectedPendingTasks = computed(() => decompressionTasks.value.filter(task => canConfigureTask(task) && selectedTaskIds.value.has(task.id)))
watch(() => decompressionTasks.value.filter(task => canConfigureTask(task)).map(task => task.id), (ids, previous) => {
  if (scope.value !== 'all' && ids.some(id => !previous.includes(id))) { scope.value = 'pending'; batchStore.showingFailures = false }
  const valid = new Set(ids)
  if (!valid.size) keepBatchSubfolder = false
  for (const id of smartListings.keys()) if (!valid.has(id)) smartListings.delete(id)
  selectedTaskIds.value = new Set([...selectedTaskIds.value].filter(id => valid.has(id)))
})
async function applySelectedConfiguration(patch: BatchConfigPatch, complete?: (error?: string) => void) {
  const encodingChanged = patch.zipPasswordEncoding !== undefined
  if (patch.outputDirectory === undefined && patch.extractToSubfolder === undefined && !encodingChanged) return
  const selected = selectedPendingTasks.value.map(task => ({ task, source: task.sourceFiles[0] }))
  let skipped = 0, updated = 0
  for (const { task, source } of selected) {
    let changed = false
    if (encodingChanged && !task.zstdDictionaryRequired && !task.comparisonSelection) {
      // Read the actual input format, not its possibly renamed extension.
      try {
        const group = await detectArchiveGroup(source)
        if (disposed || !taskStore.tasks.includes(task) || !canConfigureTask(task) || task.sourceFiles[0] !== source) continue
        if (group?.archive_format) task.format = group.archive_format
        const encoding = patch.zipPasswordEncoding === 'auto' ? undefined : patch.zipPasswordEncoding
        if (group?.archive_format && ['zip', 'zipx', 'alz', 'egg'].includes(group.archive_format.toLowerCase())) {
          task.zipPasswordEncoding = encoding
          changed = true
        } else skipped++
      } catch { skipped++ }
    }
    if (disposed || !taskStore.tasks.includes(task) || !canConfigureTask(task) || task.sourceFiles[0] !== source) continue
    if (patch.outputDirectory !== undefined) {
      let directory:string
      try{directory=patch.outputDirectory||await archiveSourceDirectory(source||'')}catch(error){complete?.(String(error));return}
      if(disposed||!canConfigureTask(task)||task.sourceFiles[0]!==source)continue
      task.outputPath = directory
      changed = true
    }
    if (patch.extractToSubfolder !== undefined && !task.comparisonSelection && !task.zpaqRetrieval) { task.extractToSubfolder = patch.extractToSubfolder; changed = true }
    if (changed) {
      // Encoding is task-local; changing only it must not detach output defaults.
      if (patch.outputDirectory !== undefined || patch.extractToSubfolder !== undefined) task.configurationMode = 'individual'
      updated++
    }
  }
  if (updated) appStore.setSuccess(`已更新 ${updated} 项配置，其他设置保持不变。${skipped ? ` ${skipped} 项不适用原包读取编码或格式未确认，未修改。` : ''}`)
  if (!updated && skipped) { complete?.('未找到已确认的 ZIP/ZIPX、ALZ 或 EGG 来源，未修改读取编码。'); return }
  complete?.()
}

// 全局配置状态
const { outputPath: globalOutputPath, sameDirectory: isGlobalSameDir,
  extractToSubfolder: globalExtractToSubfolder, recycleSource: globalRecycleSourceAfterExtract } = storeToRefs(useDecompressionPreferences())
const outputLabel = computed(() => {
  if (isGlobalSameDir.value) return appStore.t('decompress.config.output_same')
  const path = globalOutputPath.value || ''
  return path.replaceAll('\\', '/').split('/').filter(Boolean).at(-1) || appStore.t('decompress.config.output_select')
})
const outputTitle = computed(() => appStore.t('decompress.config.output_select') + ' · ' + (globalOutputPath.value || outputLabel.value))
// Keep listing work out of persisted tasks. Only the current request can
// change its task, and an entire batch shares one grace period on start.
const smartListings = new Map<string, Promise<void>>()
let keepBatchSubfolder = false
watch(() => appStore.settings.smartExtractionDirectory, () => {
  keepBatchSubfolder = false
  smartListings.clear()
}, { flush: 'sync' })

watch(
  () => appStore.settings.autoDeleteSource,
  enabled => { globalRecycleSourceAfterExtract.value = enabled }
)

let contextActionDrain: Promise<void> | null = null
const automaticTaskIds = new Set<string>(), revealTaskIds = new Set<string>()
let automaticDrain: Promise<void> | null = null
function startAutomaticTasks() {
  if (automaticDrain || isProcessing.value || disposed || !automaticTaskIds.size) return automaticDrain
  automaticDrain = (async () => {
    while (automaticTaskIds.size && !disposed) {
      if (isProcessing.value) return
      const ids=[...automaticTaskIds];automaticTaskIds.clear()
      await startDecompression(ids)
      const locations=decompressionTasks.value.filter(task=>ids.includes(task.id)&&revealTaskIds.has(task.id)&&task.status==='completed').map(task=>({path:task.outputPath,directory:true}))
      ids.forEach(id=>revealTaskIds.delete(id))
      const directories=uniqueResultDirectories(locations)
      if(directories.length===1){try{await invoke('open_in_explorer',{path:directories[0]})}catch{appStore.setError('解压已完成，无法自动打开文件夹，可从结果入口重新打开。')}}
      else if(directories.length>1)appStore.setSuccess(`已完成 ${locations.length} 项解压，可在解压中心统一查看结果。`)
    }
  })().finally(()=>{automaticDrain=null})
  return automaticDrain
}

const drainPendingContextActions = () => {
  if (contextActionDrain) return contextActionDrain
  contextActionDrain = (async () => {
    while (appStore.pendingContextActions.length > 0) {
      const requests = appStore.takeContextActions()
      for (const request of requests) {
        const files = request.files.filter(file => file && !file.startsWith('%'))
        if (files.length === 0) continue

        if (request.action === 'context-test-archive') {
          for (const path of files) {
            try {
              const result = await tauriCommands.testArchiveIntegrity(path)
              appStore.setSuccess(appStore.t('decompress.integrity_passed').replace('{0}', result))
            } catch (e: any) {
              appStore.setError(appStore.t('decompress.integrity_failed').replace('{0}', String(e)))
            }
          }
          continue
        }

        const extractToSubfolder = request.extractToSubfolder ?? request.action !== 'context-extract-here'
        const createdTaskIds = await onFilesSelected(files.map(path => ({ path })), true,
          request.action === 'context-open' ? undefined : { output: request.outputPath, extractToSubfolder })
        if (request.action === 'context-open') continue

        const createdTasks = decompressionTasks.value.filter(
          task => createdTaskIds.includes(task.id) && canConfigureTask(task)
        )
        let queuedCount = 0
        for (const task of createdTasks) {
          try {
            const directory = request.outputPath || await archiveSourceDirectory(task.sourceFiles[0])
            if (!canConfigureTask(task)) continue
            task.outputPath = directory
          }
          catch(cause){appStore.setError(String(cause));continue}
          smartListings.delete(task.id)
          task.recycleSourceAfterExtract = appStore.settings.autoDeleteSource
          task.extractToSubfolder = extractToSubfolder
          task.configurationMode = 'individual'
          automaticTaskIds.add(task.id)
          queuedCount++
          if(request.openResultFolder ?? appStore.settings.archiveAfterExtract==='open-folder')revealTaskIds.add(task.id)
        }
        if (queuedCount > 0) {
          appStore.setSuccess(isProcessing.value ? `已将 ${queuedCount} 个压缩包加入队列，当前任务结束后继续解压。` : `正在解压 ${queuedCount} 个压缩包`)
          void startAutomaticTasks()
        }
      }
    }
  })().finally(() => {
    contextActionDrain = null
    if (appStore.pendingContextActions.length > 0) void drainPendingContextActions()
  })
  return contextActionDrain
}

watch(
  () => appStore.pendingContextActions.length,
  count => { if (count > 0) void drainPendingContextActions() }
)

onMounted(() => {
  void drainPendingContextActions()
})

onUnmounted(() => {
  disposed = true
  smartListings.clear()
  unsubConflict()
})

// A whole-archive shell action must not start a waiting selection or a dictionary retry.
const hasSpecificScope = (task: Task) => !!(task.selectedEntries?.length || task.fileFilter ||
  task.readerSelection || task.comparisonSelection || task.librarySourceId || task.zpaqSnapshot ||
  task.zpaqRetrieval || task.zstdDictionaryRequired || task.draftPasswordRequired ||
  task.executionConfig?.kind === 'archive-extraction' && task.executionConfig.tarSelection)

const onFilesSelected = async (files: any[], reusePending = false, requested?: {output?: string, extractToSubfolder: boolean}) => {
  batchStore.showingFailures = false
  const createdTaskIds: string[] = []
  const errors: string[] = []
  let groupedSplitCount = 0
  const normalizePath = (path: string) => path.replace(/\\/g, '/').toLowerCase()
  const uniqueFiles = new Map<string, any>()
  let unsupportedCount = 0
  for (const file of files) {
    if (typeof file?.path !== 'string' || !file.path.trim()) {
      unsupportedCount++
      continue
    }
    if (!isDecompressArchivePath(file.path) && !isPotentialSplitArchivePath(file.path) && !isPotentialSfxPath(file.path)) {
      unsupportedCount++
      continue
    }
    uniqueFiles.set(normalizePath(file.path), file)
  }

  const handledPaths = new Set<string>()
  // A quick command has its own destination. Never borrow a configured
  // pending row or its explicit permission to recycle the source archive.
  const eligibleForRequest = (task: Task) => !requested || (!hasSpecificScope(task) && (
    !canConfigureTask(task) || (task.configurationMode === 'global' && !task.password && !task.recycleSourceAfterExtract)
  ))
  const existingSources = new Set(
    decompressionTasks.value.filter(task => !['completed','failed','cancelled'].includes(task.status)
      && eligibleForRequest(task)).flatMap(task => task.sourceFiles.map(normalizePath))
  )
  const reuseExisting = (path:string) => {
    const task = decompressionTasks.value.find(task => canConfigureTask(task) && !hasSpecificScope(task) && eligibleForRequest(task)
      && task.sourceFiles.some(source => normalizePath(source) === path))
    if(reusePending&&task&&!createdTaskIds.includes(task.id))createdTaskIds.push(task.id)
  }

  const createTask = (sourcePath: string, name: string, splitCount?: number, actualFormat?: string | null, originPath?:string) => {
    const location=originPath||sourcePath
    const parentDir = parentDirectory(location)
    const taskId = taskStore.addTask({
      id: generateId(),
      name: splitCount ? `${name} (${splitCount} 个分卷)` : name,
      type: 'decompression',
      sourceFiles: [sourcePath],
      outputPath: requested ? requested.output || parentDir : isGlobalSameDir.value ? parentDir : globalOutputPath.value,
      extractToSubfolder: requested?.extractToSubfolder ?? globalExtractToSubfolder.value,
      recycleSourceAfterExtract: requested ? appStore.settings.autoDeleteSource : globalRecycleSourceAfterExtract.value,
      configurationMode: requested ? 'individual' : 'global',
      format: actualFormat || undefined,
    })
    createdTaskIds.push(taskId)
    appStore.addRecentFile(sourcePath)
    if (requested || keepBatchSubfolder || appStore.settings.smartExtractionDirectory !== true) return
    const listing = tauriCommands.listArchiveContents(sourcePath).then((contents: string[]) => {
      if (smartListings.get(taskId) !== listing) return
      const task = taskStore.tasks.find(task => task.id === taskId)
      if (appStore.settings.smartExtractionDirectory !== true || !task || !canConfigureTask(task) || task.configurationMode !== 'global'
        || task.sourceFiles[0] !== sourcePath) return
      const subfolder = inferExtractionSubfolder(contents)
      if (subfolder !== undefined) task.extractToSubfolder = subfolder
    }).catch(error => console.debug('Smart extract skipped (unable to list contents):', sourcePath, error))
      .finally(() => { if (smartListings.get(taskId) === listing) smartListings.delete(taskId) })
    smartListings.set(taskId, listing)
  }

  for (const file of uniqueFiles.values()) {
    const sourcePath = file.path as string
    const normalizedSource = normalizePath(sourcePath)
    if (handledPaths.has(normalizedSource)) continue
    if (existingSources.has(normalizedSource)) { reuseExisting(normalizedSource);continue }
    handledPaths.add(normalizedSource)

    let detectedFormat: string | null | undefined
    try {
      const splitInfo = await detectArchiveGroup(sourcePath,true)
      detectedFormat = splitInfo?.archive_format
      if (isPotentialSfxPath(sourcePath) && !splitInfo?.archive_format) {
        throw new Error('不是可读取的 ZIP、7Z 或 RAR 自解压归档；不会执行此程序')
      }
      if (splitInfo && splitInfo.is_split) {
        const groupPaths = Array.isArray(splitInfo.parts) ? splitInfo.parts : []
        groupPaths.forEach((part: string) => handledPaths.add(normalizePath(part)))
        const firstPart = typeof splitInfo.first_part === 'string' ? splitInfo.first_part : ''
        if (!firstPart || splitInfo.is_complete === false || splitInfo.missing_parts?.length) {
          waitingVolumes.remember(sourcePath, splitInfo, {
            outputPath: requested ? requested.output || parentDirectory(sourcePath) : isGlobalSameDir.value ? parentDirectory(sourcePath) : globalOutputPath.value,
            extractToSubfolder: requested?.extractToSubfolder ?? globalExtractToSubfolder.value,
            recycleSourceAfterExtract: requested ? appStore.settings.autoDeleteSource : globalRecycleSourceAfterExtract.value,
          })
        }
        if (!firstPart) {
          errors.push(appStore.t('decompress.split.first_missing').replace('{0}', file.name || sourcePath))
          continue
        }
        const missingParts = Array.isArray(splitInfo.missing_parts) ? splitInfo.missing_parts : []
        if (splitInfo.is_complete === false || missingParts.length > 0) {
          if (splitInfo.unconfirmed_tail) {
            errors.push(`${file.name || sourcePath} · ${uncertainVolumeTail(splitInfo, appStore.language === 'en-US')}`)
            continue
          }
          const missingNames = missingParts.slice(0, 5).map((part: string) => part.split(/[\\/]/).pop()).join('、')
          errors.push(appStore.t('decompress.split.incomplete')
            .replace('{0}', file.name || sourcePath)
            .replace('{1}', missingNames || appStore.t('decompress.split.required_part'))
            + (splitInfo.format === 'RarSplit' && missingParts.includes(firstPart) ? appStore.t('decompress.split.rar_first_alternative') : ''))
          continue
        }
        const waiting = waitingVolumes.groups.find(row => row.key === archiveGroupKey(firstPart))
        if (waiting) {
          const recovered = await waitingVolumes.check(waiting.key)
          if (recovered && !recovered.existing) {
            createdTaskIds.push(recovered.id)
            existingSources.add(normalizePath(firstPart))
            if (recovered.start) waitingVolumes.requestedStarts = [...waitingVolumes.requestedStarts, recovered.id]
          } else if (waiting.error) errors.push(waiting.error)
          continue
        }
        const normalizedFirst = normalizePath(firstPart)
        if (existingSources.has(normalizedFirst)) { reuseExisting(normalizedFirst);continue }
        const displayName = splitInfo.base_name || firstPart.split(/[\\/]/).pop() || file.name || 'Unknown'
        createTask(firstPart, displayName, Number(splitInfo.total_parts || groupPaths.length || 1), detectedFormat, splitInfo.format==='ZpaqNativeSplit'?groupPaths[0]:undefined)
        groupedSplitCount++
        existingSources.add(normalizedFirst)
        continue
      }
    } catch (error) {
      if (isPotentialSfxPath(sourcePath)||/\.zpaq$/i.test(sourcePath)) {
        const detail = archiveInspectionMessageForDisplay(extractErrorMessage(error))
        errors.push(`${file.name || sourcePath}：${detail}`)
        continue
      }
      if (isPotentialSplitArchivePath(sourcePath) || /\[archive-inspection:(incomplete|damaged)\]/.test(extractErrorMessage(error))) {
        const detail = archiveInspectionMessageForDisplay(extractErrorMessage(error))
        errors.push(appStore.t('decompress.split.detection_failed')
          .replace('{0}', file.name || sourcePath)
          .replace('{1}', detail))
        continue
      }
      console.debug('Split archive detection skipped:', error)
    }
    if (isPotentialSplitArchivePath(sourcePath)) {
      errors.push(appStore.t('decompress.split.group_not_found').replace('{0}', file.name || sourcePath))
      continue
    }
    createTask(sourcePath, file.name || sourcePath.split(/[\\/]/).pop() || 'Unknown', undefined, detectedFormat)
  }

  if (unsupportedCount > 0) errors.push(appStore.t('decompress.unsupported_files').replace('{0}', String(unsupportedCount)))
  if (groupedSplitCount > 0) {
    appStore.setSuccess(appStore.t('decompress.split.grouped').replace('{0}', String(groupedSplitCount)))
  }
  if (errors.length > 0) appStore.setError(errors.slice(0, 3).join('；'))
  return createdTaskIds
}

const setGlobalOutput = (selected: string) => {
  globalOutputPath.value = selected
  isGlobalSameDir.value = false
  decompressionTasks.value.forEach(t => {
    if (canConfigureTask(t) && t.configurationMode === 'global') t.outputPath = selected
  })
}
const handleGlobalSelectDir = async () => {
  try {
    const queued = import.meta.env.VITE_DESKTOP_E2E === '1'
      ? window.__LONG_DECOMPRESS_DESKTOP_E2E__?.takeDesktopDialogSelection() : undefined
    const selected = queued !== undefined ? queued : await open({
      directory: true,
      multiple: false,
      title: appStore.t('decompress.config.output_select')
    })
    if (selected && typeof selected === 'string') {
      setGlobalOutput(selected)
      useSavedLocations().remember(selected)
    }
  } catch (err) {
    console.error('Failed to select global dir:', err)
  }
}

const handleGlobalSetSameDir = async () => {
  isGlobalSameDir.value = true;globalOutputPath.value = ''
  await Promise.all(decompressionTasks.value.filter(t=>canConfigureTask(t)&&t.configurationMode==='global').map(async task=>{
    const source=task.sourceFiles[0];if(!source)return
    try{const directory=await archiveSourceDirectory(source)
      if(!disposed&&canConfigureTask(task)&&task.configurationMode==='global'&&task.sourceFiles[0]===source&&isGlobalSameDir.value)task.outputPath=directory
    }catch(error){appStore.setError(String(error))}
  }))
}

const toggleGlobalSubfolder = () => {
  keepBatchSubfolder = true
  smartListings.clear()
  globalExtractToSubfolder.value = !globalExtractToSubfolder.value
  decompressionTasks.value.forEach(t => {
    if (canConfigureTask(t) && t.configurationMode === 'global') t.extractToSubfolder = globalExtractToSubfolder.value
  })
}

const toggleGlobalRecycleSource = () => {
  globalRecycleSourceAfterExtract.value = !globalRecycleSourceAfterExtract.value
  appStore.updateSettings({ autoDeleteSource: globalRecycleSourceAfterExtract.value })
  decompressionTasks.value.forEach(t => {
    if (canConfigureTask(t) && t.configurationMode === 'global') t.recycleSourceAfterExtract = globalRecycleSourceAfterExtract.value
  })
}

const applyGlobalConfiguration = async (task: Task) => {
  const source = task.sourceFiles[0]
  try {
    const directory = isGlobalSameDir.value ? await archiveSourceDirectory(source) : globalOutputPath.value
    if (!canConfigureTask(task) || task.sourceFiles[0] !== source || !taskStore.tasks.includes(task)) return false
    // The chooser can finish while the source of a multipart archive is resolving.
    if (task.configurationMode !== 'global') return true
    task.outputPath = isGlobalSameDir.value ? directory : globalOutputPath.value
    task.recycleSourceAfterExtract = globalRecycleSourceAfterExtract.value
    return true
  } catch (error) {
    appStore.setError(String(error))
    return false
  }
}

const toggleTaskSelection = (taskId: string) => {
  if (selectedTaskIds.value.has(taskId)) {
    selectedTaskIds.value.delete(taskId)
  } else {
    selectedTaskIds.value.add(taskId)
  }
  // trigger reactivity
  selectedTaskIds.value = new Set(selectedTaskIds.value)
}

const selectAllPending = () => {
  const ids = decompressionTasks.value.filter(t => canConfigureTask(t)).map(t => t.id)
  selectedTaskIds.value = new Set(ids)
}

const deselectAll = () => {
  selectedTaskIds.value = new Set()
}

const isProcessing = ref(false)
function consumeRecoveredStarts() {
  const ids = waitingVolumes.requestedStarts
  if (!ids.length) return
  ids.forEach(id => automaticTaskIds.add(id))
  waitingVolumes.requestedStarts = []
  void startAutomaticTasks()
}
// A lazy route can mount after EventCenter has already queued the start request.
onMounted(consumeRecoveredStarts)
watch(() => waitingVolumes.requestedStarts, consumeRecoveredStarts, { flush: 'post' })
watch(isProcessing, processing=>{if(!processing)void startAutomaticTasks()})

const runDecompressionResourcePreflight = async (task: Task) => {
  if(task.zpaqRetrieval){task.executionConfig={schemaVersion:1,kind:'archive-extraction',outputDirectory:task.outputPath,extractToSubfolder:false,zpaqSnapshot:task.zpaqRetrieval.snapshot,zpaqRetrieval:task.zpaqRetrieval};return task.status!=='cancelled'&&task.status!=='cancelling'}
  if(task.comparisonSelection){
    task.executionConfig={schemaVersion:1,kind:'archive-extraction',outputDirectory:task.outputPath,extractToSubfolder:false,comparisonSelection:task.comparisonSelection}
    return task.status!=='cancelled'&&task.status!=='cancelling'
  }

  if(task.readerSelection) task.executionConfig={schemaVersion:1,kind:'archive-extraction',outputDirectory:task.outputPath,extractToSubfolder:task.extractToSubfolder??false,readerSelection:task.readerSelection,zpaqSnapshot:task.zpaqSnapshot,zipPasswordEncoding:task.zipPasswordEncoding}
  if(task.librarySourceId) task.executionConfig={schemaVersion:1,kind:'archive-extraction',outputDirectory:task.outputPath,extractToSubfolder:task.extractToSubfolder??false,librarySourceId:task.librarySourceId,libraryRevision:task.libraryRevision,libraryKeepStructure:task.libraryKeepStructure??true,libraryConflictPolicy:task.libraryConflictPolicy??'rename',selectedEntries:[...(task.selectedEntries||[])],zipPasswordEncoding:task.zipPasswordEncoding}
  if (task.zpaqCatalogId && task.zpaqSnapshot) task.executionConfig = {
    schemaVersion: 1, kind: 'archive-extraction', outputDirectory: task.outputPath,
    extractToSubfolder: task.extractToSubfolder ?? false, zpaqSnapshot: {...task.zpaqSnapshot},
    zpaqCatalogId: task.zpaqCatalogId, selectedEntries: [...(task.selectedEntries || [])],
  }
  taskStore.updateTaskStatus(task.id, 'preparing')
  const stopped = () => task.status === 'cancelled' || task.status === 'cancelling'
  // Old/reopened drafts may have an explicit ZIP encoding but no detected
  // format. A renamed ZIP must not lose that choice because of its suffix.
  if (task.zipPasswordEncoding !== undefined && !task.format) {
    try { task.format = (await detectArchiveGroup(task.sourceFiles[0]))?.archive_format || undefined }
    catch { /* The actual extraction owns source errors; do not change the chosen encoding. */ }
  }
  if (stopped()) return false
  try {
    const report = await tauriCommands.preflightOperationResources({
      operation: 'decompression',
      outputPath: task.outputPath,
      sourcePaths: task.sourceFiles,
      zpaqSnapshot: task.zpaqSnapshot,
      password: task.password,
    })
    if (stopped()) return false
    attachResourcePreflight(task, report)
    if (!report.canStart) {
      taskStore.failTask(task.id, report.summary)
      appStore.setError(`${appStore.t('common.error')}: ${report.summary}`)
      return false
    }
  } catch (error) {
    appendResourcePreflightFallback(task, error)
  }
  return !stopped()
}

const needsDictionary = (task: Task) => !!task.zstdDictionaryRequired && !task.zstdDictionaryPath
const startDecompression = async (onlyTaskIds?: string[]) => {
  // 防止重复点击
  if (isProcessing.value) return
  // 如果有选中的任务，优先处理选中的；否则处理所有 pending 任务
  const candidates = sortTasksByName(onlyTaskIds
    ? decompressionTasks.value.filter(t => onlyTaskIds.includes(t.id) && t.status === 'pending')
    : selectedTaskIds.value.size > 0
    ? decompressionTasks.value.filter(t => selectedTaskIds.value.has(t.id) && t.status === 'pending')
    : decompressionTasks.value.filter(t => t.status === 'pending')).filter(task => !task.conflicts.length && !task.conflictResolutionPending)
  const blockedDraft = candidates.find(task => task.sourceIssue || task.draftPasswordRequired)
  const pendingTasks = candidates.filter(task => !needsDictionary(task) && !task.sourceIssue && !task.draftPasswordRequired)
  if (blockedDraft) {
    taskStore.recoveryTaskId = blockedDraft.id
    // 常规草稿已在行内提示并提供修复入口，避免浮层遮住小窗口中的路径。
    if (onlyTaskIds || blockedDraft.comparisonSelection) {
      appStore.setError(blockedDraft.sourceIssue || '此任务的密码未保存在草稿中，请展开条目重新填写。')
    }
  } else if (candidates.some(needsDictionary)) {
    appStore.setError('需要字典的任务已留在队列中，请展开任务选择字典。')
  }
  if (pendingTasks.length === 0) return
  scope.value = 'all'

  const nested = onlyTaskIds || !nestedDepth.value ? {} : {
    nestedDepth: nestedDepth.value, recycleNested: recycleNested.value,
  }
  if (!onlyTaskIds) nestedDepth.value = 0
  isProcessing.value = true
  batchStore.begin(pendingTasks.map(task => task.id))
  const listingDeadline = Date.now() + 1200

  // 未能启动的条目保留勾选，补齐来源或密码后重试仍限于原来的范围。
  for (const task of pendingTasks) selectedTaskIds.value.delete(task.id)

  try {
    await runArchiveTasks(
      pendingTasks,
      appStore.settings.maxConcurrentTasks,
      async task => {
    // The batch keeps a snapshot of queued tasks. A task cancelled while it is
    // waiting for a concurrency slot must never start afterwards.
    if (task.status === 'cancelled') return
    if (task.sourceIssue || task.draftPasswordRequired) {
      appStore.setError(task.sourceIssue || '此任务的密码未保存在草稿中，请展开条目重新填写。')
      return
    }
    const listing = smartListings.get(task.id)
    if (listing) {
      const remaining = listingDeadline - Date.now()
      if (remaining > 0 && appStore.settings.smartExtractionDirectory && task.configurationMode === 'global') {
        let timeout: ReturnType<typeof setTimeout> | undefined
        try {
          await Promise.race([listing, new Promise<void>(resolve => { timeout = setTimeout(resolve, remaining) })])
        } finally {
          clearTimeout(timeout)
        }
      }
      // Any later result must not change the destination shown for this run.
      smartListings.delete(task.id)
      if (!canConfigureTask(task) || !taskStore.tasks.includes(task)) return
    }
    if (task.configurationMode === 'global' && !await applyGlobalConfiguration(task)) return
    if (!canConfigureTask(task)) return
    // 不预先添加密码，先尝试解压，只有明确要求密码时才使用保险箱
    const options = {
      ...nested,
      zstdDictionaryPath: task.zstdDictionaryPath,
      zstdAdditionalDictionaries: task.zstdAdditionalDictionaries,
      outputPath: task.outputPath,
      zpaqRetrieval:task.zpaqRetrieval,
      readerSelection:task.readerSelection,
      comparisonSelection:task.comparisonSelection?{...task.comparisonSelection,zipPasswordEncoding:task.zipPasswordEncoding??task.comparisonSelection.zipPasswordEncoding}:undefined,
      keepStructure: task.readerSelection?.keepStructure ?? task.libraryKeepStructure ?? (task.executionConfig?.kind === 'archive-extraction' ? task.executionConfig.tarSelection?.keepStructure : undefined) ?? true,
      overwrite: false,
      deleteAfter: task.zpaqRetrieval || task.zstdDictionaryPath ? false : task.recycleSourceAfterExtract ?? false,
      createSubdirectory: task.zpaqRetrieval?false:task.extractToSubfolder ?? false,
      password: task.password || undefined, // 只使用用户手动输入的密码
      ...(task.zipNameChoice ? { zipNameChoice: task.zipNameChoice } : {}),
      zipPasswordEncoding: zipPasswordEncodingForSource(task.sourceFiles[0], task.zipPasswordEncoding, task.format),
      zpaqSnapshot: task.zpaqSnapshot, zpaqCatalogId: task.zpaqCatalogId, selectedEntries: task.selectedEntries,
      librarySourceId:task.librarySourceId,libraryRevision:task.libraryRevision,libraryKeepStructure:task.libraryKeepStructure,libraryConflictPolicy:task.libraryConflictPolicy,
      fileFilter: task.zpaqRetrieval?null:task.fileFilter || null
      ,conflictPolicy: task.zstdDictionaryPath ? 'rename' as const : task.readerSelection?.conflictPolicy || task.libraryConflictPolicy || (task.executionConfig?.kind === 'archive-extraction' ? task.executionConfig.tarSelection?.conflictPolicy : undefined) || appStore.settings.conflictPolicy
    }

    try {
      if (!await runDecompressionResourcePreflight(task)) return
      options.zipPasswordEncoding = task.format
        ? zipPasswordEncodingForSource(task.sourceFiles[0], task.zipPasswordEncoding, task.format)
        : task.zipPasswordEncoding
      task.passwordRequired = false
      await tauriCommands.decompressFile(task.sourceFiles[0], options, task.id)

      // 解压成功，递增保险箱中匹配密码的 use_count
      if (task.password) {
        const matchedEntry = passwordStore.entries.find(e => e.password === task.password)
        if (matchedEntry) {
          try {
            await passwordStore.usePassword(matchedEntry.id)
          } catch { /* 非关键操作 */ }
        }
      }
      task.password = undefined
      task.currentPassword = undefined
    } catch (error) {
      // The command owner is waiting for native cancellation/cleanup. Its
      // rejected extraction promise is not a new failure or password prompt.
      if (['cancelled', 'cancelling'].includes(task.status)) return
      // 只在后端明确返回密码相关错误时才尝试密码破解
      const errorMsg = extractErrorMessage(error) || String(error)
      const isPasswordError = !task.comparisonSelection && isPasswordRelatedError(error)
      const isConflictResolutionRequired = /File conflict requires resolution/i.test(errorMsg)

      if (isConflictResolutionRequired) {
        // The backend has staged the extraction and emitted file-conflict.
        // Keep the task resumable while the modal collects the user's policy.
        taskStore.updateTaskStatus(task.id, 'pending')
        task.error = undefined
        task.logs.push({
          task_id: task.id,
          message: appStore.t('decompress.conflict_waiting'),
          severity: 'warning',
          timestamp: new Date().toISOString()
        })
      } else if (isPasswordError) {
        // Password discovery and optional dictionary attempts are owned by the
        // backend state machine. The frontend only exposes the manual retry
        // state, preventing duplicate vault/dictionary attempts and logs.
        task.passwordRequired = true
        task.currentPassword = undefined
        // The command owner has already persisted its final error. Expose the
        // retry UI without rewriting that record with a generic localized hint.
        if (task.status !== 'failed' || !task.error) {
          const finalReason = task.password
            ? appStore.t('tasks.password.wrong')
            : appStore.t('tasks.password.required')
          taskStore.failTask(task.id, finalReason)
        }
      } else {
        // 非密码错误，直接失败
        if (task.status !== 'failed' || !task.error) taskStore.failTask(task.id, errorMsg)
        appStore.setError(`${task.name || appStore.t('common.error')}：${taskErrorToastForDisplay(errorMsg)}`)
      }
    }
      },
      task => task.outputPath.replace(/\\/g, '/').replace(/\/$/, '').toLocaleLowerCase(),
    )
  } finally {
    isProcessing.value = false
  }
}

const pendingCount = computed(() => decompressionTasks.value.filter(canConfigureTask).length)
const waitingForDictionary = computed(() => {
  const candidates = selectedPendingTasks.value.length ? selectedPendingTasks.value : decompressionTasks.value.filter(canConfigureTask)
  return candidates.length > 0 && candidates.every(needsDictionary)
})
const hasPendingTasks = computed(() => pendingCount.value > 0)
const awaitingConfirmation = computed(() => decompressionTasks.value.some(task =>
  task.status === 'pending' && task.conflicts.length > 0))
const reviewingResults = computed(() => !matchesTaskScope(scope.value, 'pending'))
const showBatchFailures = () => {
  selectedTaskIds.value = new Set()
  scope.value = 'all'
  batchStore.showingFailures = true
}
const pausableTasks = computed(() => decompressionTasks.value.filter(t => ['running', 'extracting', 'preparing', 'finalizing'].includes(t.status)))
const pausedTasks = computed(() => decompressionTasks.value.filter(t => t.status === 'paused'))
const isRunning = computed(() => decompressionTasks.value.some(t => ['running', 'extracting', 'preparing', 'finalizing', 'paused', 'cancelling'].includes(t.status)))

const pauseAllTasks = async () => {
  await Promise.all(pausableTasks.value.map(task => taskStore.pauseTask(task.id)))
}

const resumeAllTasks = async () => {
  await Promise.all(pausedTasks.value.map(task => taskStore.resumeTask(task.id)))
}

const retryWithPassword = async (taskId: string) => {
  const task = taskStore.tasks.find(item => item.id === taskId)
  if (!task?.password) {
    appStore.setError(appStore.t('tasks.password.required'))
    return
  }
  if (task.passwordRetryBusy || task.retryDraftId || !task.passwordRequired) return
  if (isProcessing.value) {
    appStore.setError(appStore.t('tasks.password.wait'))
    return
  }
  if (canConfigureTask(task)) {
    task.configurationMode = 'individual'
    return startDecompression([task.id])
  }
  if (task.status !== 'failed') return
  const policy = extractionRetryPolicy(task)
  if (hasSpecificScope(task) || policy.blocked || policy.requireIntegrity || task.sourceIssue) {
    retrySuppliedPassword.value = task.password
    retryTaskIds.value = [task.id]
    return
  }

  // Keep the old attempt in history. Only run this archive, even if other
  // drafts are selected, and don't reapply global settings on retry.
  task.passwordRetryBusy = true
  const stale = () => disposed || task.status !== 'failed' || !!task.retryDraftId || !taskStore.tasks.includes(task)
  try {
    const saved = task.historySaveError ? await taskStore.retryHistoryPersistence(task.id)
      : await taskStore.waitForHistoryPersistence(task.id)
    if (!saved) throw new Error(appStore.t('tasks.password.save_failed'))
    const input = { source: task.sourceFiles[0], output: task.outputPath, password: task.password,
      extractToSubfolder: task.extractToSubfolder ?? false, zipPasswordEncoding: task.zipPasswordEncoding }
    const result = await validateExtractionRetry(input, false, generateId(), stale)
    if (stale()) return
    if (isProcessing.value) throw new Error(appStore.t('tasks.password.wait'))
    const id = taskStore.addTask({
      id: generateId(), retryOfTaskId: task.id, name: result.name, type: 'decompression', workloadKind: 'archive',
      sourceFiles: [result.path], outputPath: result.outputPath, configurationMode: 'individual',
      password: input.password, extractToSubfolder: input.extractToSubfolder, recycleSourceAfterExtract: false,
      zipNameChoice: task.zipNameChoice, zipPasswordEncoding: result.zipPasswordEncoding, format: result.format || task.format,
    })
    task.password = undefined
    task.passwordRequired = false
    task.retryDraftId = id
    // The history write already succeeded. Replace this row, including on a
    // second wrong password, without accumulating failed rows or credentials.
    taskStore.removeTask(task.id)
    await startDecompression([id])
  } catch (error) {
    if (!stale()) appStore.setError(extractErrorMessage(error) || String(error))
  } finally {
    task.passwordRetryBusy = false
  }
}

const cancelAllTasks = async () => {
  const cancellable = decompressionTasks.value.filter(t =>
    ['pending', 'running', 'extracting', 'preparing', 'finalizing', 'paused'].includes(t.status)
  )
  // Signal every backend process at once. Waiting for each cleanup in sequence
  // made the global stop appear unresponsive and left later tasks running.
  const results = await Promise.all(cancellable.map(task => taskStore.cancelTask(task.id)))
  const cancelled = results.filter(Boolean).length
  const failed = results.length - cancelled
  if (failed > 0) {
    appStore.setError(appStore.t('decompress.cancel_status').replace('{0}', String(cancelled)).replace('{1}', String(failed)))
  }
}

const handleConflict = (taskId: string) => {
  selectedConflictTaskId.value = taskId
  showConflictModal.value = true
}

// 处理冲突解决：收集逐项策略，并直接提交后端保留的暂存结果。
const handleConflictResolve = async (action: 'overwrite' | 'skip' | 'rename', applyToAll: boolean) => {
  if (resolvingConflictTaskId.value) return
  const taskId = selectedConflictTaskId.value
  if (!taskId) return
  const task = taskStore.tasks.find(t => t.id === taskId)
  if (!task) return

  if (['failed', 'cancelled', 'cancelling', 'completed', 'finalizing'].includes(task.status)) return

  const currentConflict = task.conflicts[0]
  if (!currentConflict || (action === 'overwrite' && (currentConflict.destIsDir || currentConflict.protectedInput))) return
  // Blanket overwrite must not include an existing directory.
  if (applyToAll && action === 'overwrite' && task.conflicts.some(item => item.destIsDir)) {
    applyToAll = false
    const previous = task.conflictSelections ??= []
    for (const item of task.conflicts.slice(1)) {
      if (!item.destIsDir && !item.protectedInput) {
        previous.push({ destPath: item.destPath, action, conflict: item })
      }
    }
    task.conflicts = task.conflicts.filter(item => item === currentConflict || item.destIsDir || item.protectedInput)
  }
  const selections = task.conflictSelections || []
  selections.push({ destPath: currentConflict.destPath, action, conflict: currentConflict })
  task.conflictSelections = selections

  // 未选择“应用全部”时，让弹窗继续处理剩余冲突，最后一次再提交。
  if (!applyToAll && task.conflicts.length > 1) {
    task.conflicts.shift()
    return
  }

  await commitConflictChoices(task, selections.map(({destPath, action}) => ({destPath, action})), applyToAll ? action : undefined)
}

const handleConflictReview = async (decisions: FileConflictResolution[]) => {
  const task = taskStore.tasks.find(t => t.id === selectedConflictTaskId.value)
  if (!task || resolvingConflictTaskId.value || task.status !== 'pending') return
  // A batch is explicit. Never apply a blanket fallback to late arrivals.
  if (!validateReview(task, decisions)) {
    appStore.setError(appStore.t('conflict.review_stale'))
    return
  }
  await commitConflictChoices(task, decisions)
}

const conflictWarnings = ref<Record<string, string>>({})
const commitConflictChoices = async (task: Task, selections: FileConflictResolution[], fallback?: FileConflictResolution['action']) => {
  const taskId = task.id
  task.conflictResolutionPending = true
  delete conflictWarnings.value[taskId]

  try {
    task.error = undefined
    await tauriCommands.resolveExtractionConflict(
      taskId,
      selections,
      fallback,
    )
    task.conflicts = []
    task.conflictSelections = undefined
    task.password = undefined
    task.currentPassword = undefined
  } catch (e: any) {
    task.conflictSelections = undefined
    const reason = extractErrorMessage(e) || String(e)
    if (/File conflict requires resolution/i.test(reason)) {
      task.error = undefined
      const message = reason.replace(/.*File conflict requires resolution[:：]?\s*/i, '') || '目标文件发生变化，请重新确认冲突。'
      conflictWarnings.value[taskId] = message
    } else {
      task.error = reason
      appStore.setError(appStore.t('decompress.extract_failed').replace('{0}', archiveInspectionMessageForDisplay(reason)))
    }
  } finally {
    task.conflictResolutionPending = false
    showConflictModal.value = false
    selectedConflictTaskId.value = null
    if (!disposed) openNextConflict()
  }
}

// 监听冲突事件（仅当无弹窗显示时才打开，避免重复）
const openNextConflict = () => {
  if (resolvingConflictTaskId.value) return
  const taskWithConflict = taskStore.tasks.find(t => t.type === 'decompression' && t.conflicts.length > 0
    && !['failed', 'cancelled', 'cancelling', 'completed', 'finalizing'].includes(t.status))
  if (taskWithConflict && !showConflictModal.value) {
    handleConflict(taskWithConflict.id)
  }
}
const unsubConflict = taskStore.$subscribe(openNextConflict)
onMounted(openNextConflict)
watch(() => taskStore.recoveryTaskId, id => {
  if (id && decompressionTasks.value.some(task => task.id === id)) { changeScope('all'); batchStore.showingFailures = false }
}, { immediate: true })
</script>

<template>
  <div class="decompress-view p-3 sm:p-4 h-full flex flex-col gap-2.5 transition-colors duration-700 relative overflow-hidden">
    <header data-testid="decompression-header" class="compact-workspace-header flex flex-wrap justify-between items-center gap-2 shrink-0">
      <div>
        <div class="flex items-center gap-2"><h1 class="text-xl md:text-2xl font-black text-content tracking-tight">{{ appStore.t('nav.decompress') }}</h1><HelpHint label="使用说明">{{ appStore.t('decompress.subtitle') }}</HelpHint></div>
      </div>
      <div class="ml-auto flex max-w-full flex-wrap justify-end gap-2">
        <button
          v-if="!batchStore.showingFailures && !isRunning && decompressionTasks.some(t => t.status === 'completed' && !t.historySaving && !t.historySaveError)"
          @click="taskStore.clearFinishedTasks('decompression', true)"
          class="h-9 px-5 rounded-lg bg-input border border-subtle text-muted text-xs font-bold uppercase tracking-wider hover:text-red-500 hover:border-red-500/30 transition-all flex items-center gap-2"
        >
          <i class="pi pi-trash text-xs"></i>
          {{ appStore.t('decompress.clear_finished') }}
        </button>
        <button
          v-if="pausableTasks.length > 0 && !batchStore.showingFailures"
          @click="pauseAllTasks"
          data-testid="pause-all-archive-tasks"
          class="h-9 px-4 rounded-lg bg-amber-500/10 text-amber-500 border border-amber-500/30 text-xs font-bold uppercase tracking-wider hover:bg-amber-500 hover:text-white transition-all flex items-center gap-2"
        >
          <i class="pi pi-pause text-xs"></i>
          {{ appStore.t('tasks.pause_all') }}
        </button>
        <button
          v-if="pausedTasks.length > 0 && !batchStore.showingFailures"
          @click="resumeAllTasks"
          data-testid="resume-all-archive-tasks"
          class="h-9 px-4 rounded-lg bg-green-500/10 text-green-500 border border-green-500/30 text-xs font-bold uppercase tracking-wider hover:bg-green-500 hover:text-white transition-all flex items-center gap-2"
        >
          <i class="pi pi-play text-xs"></i>
          {{ appStore.t('tasks.resume_all') }}
        </button>
        <button
          v-if="isRunning && !batchStore.showingFailures"
          @click="cancelAllTasks"
          class="h-9 px-5 rounded-lg bg-red-500/10 text-red-500 border border-red-500/30 text-xs font-bold uppercase tracking-wider hover:bg-red-500 hover:text-white transition-all flex items-center gap-2"
        >
          <i class="pi pi-stop-circle text-xs"></i>
          {{ appStore.t('decompress.stop_all') }}
        </button>
        <button
          v-if="(hasPendingTasks || awaitingConfirmation) && !isRunning && !batchStore.showingFailures"
          data-testid="start-decompression-queue"
          :disabled="waitingForDictionary && !reviewingResults && !awaitingConfirmation"
          @click="!hasPendingTasks || (waitingForDictionary && awaitingConfirmation) ? openNextConflict() : reviewingResults ? changeScope('pending') : startDecompression()"
          class="h-9 px-6 rounded-lg bg-primary text-white text-xs font-bold uppercase tracking-wider hover:brightness-110 active:scale-[0.98] transition-all shadow-lg shadow-primary/25 flex items-center gap-2"
        >
          <i class="pi text-xs" :class="reviewingResults ? 'pi-list' : 'pi-play-circle'"></i>
          {{ waitingForDictionary && !reviewingResults && !awaitingConfirmation ? '请先选择字典'
            : hasPendingTasks && !(waitingForDictionary && awaitingConfirmation) ? queueActionLabel('decompress', pendingCount, selectedPendingTasks.length, reviewingResults, appStore.language)
            : appStore.language === 'en-US' ? 'Review conflicts' : '处理同名文件' }}
        </button>
      </div>
    </header>

    <div data-testid="decompression-workspace-shell" class="flex-1 min-h-0 aero-card overflow-hidden flex flex-col relative border border-subtle bg-card/40 shadow-2xl">
      <div v-if="decompressionTasks.length || batchStore.showingFailures || (scope === 'all' && batchStore.visibleFailureIds.length)" class="queue-switches">
        <TaskScopeBar v-if="decompressionTasks.length && !batchStore.showingFailures" :model-value="scope" :statuses="decompressionTasks.map(task => task.status)" @update:model-value="changeScope" />
        <DecompressionBatchSummary v-if="scope === 'all' || scope === 'attention' || batchStore.showingFailures"
          :retry-count="retryTargets.length" :attention="scope === 'attention'" @show-failures="showBatchFailures" @show-all="batchStore.showingFailures = false"
          @retry-failures="openBatchRetry" />
      </div>
      <div class="flex-1 min-h-0 overflow-hidden flex flex-col relative">
        <div v-if="batchStore.showingFailures && !batchStore.visibleFailureIds.length" class="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-sm text-muted" data-testid="batch-failures-cleared">
          <p>{{ appStore.t('decompress.batch.no_visible_failures') }}</p>
          <RouterLink to="/history" class="text-primary underline">{{ appStore.t('nav.history') }}</RouterLink>
        </div>
        <div v-else-if="decompressionTasks.length && !batchStore.showingFailures && !visibleTasks.length" data-testid="task-scope-empty" class="flex-1 min-h-0 overflow-y-auto p-6 text-center text-sm text-muted"><p>当前分类没有任务。</p><button type="button" class="mt-3 text-primary" @click="changeScope('all')">返回全部任务</button></div>
        <!-- 保留原行内详情，筛选只控制可见任务 -->
        <div v-else-if="decompressionTasks.length > 0" class="flex-1 min-h-0">
          <AeroTable
          :selectedTaskIds="selectedTaskIds"
          statusFilter="all"
          taskType="decompression"
          :taskIds="batchStore.showingFailures ? batchStore.visibleFailureIds : visibleTasks.map(task => task.id)"
          @toggle-task="toggleTaskSelection"
          @select-all-pending="selectAllPending"
          @deselect-all="deselectAll"
          @retry-with-password="retryWithPassword"
          @retry-created="selectRetryDrafts"
          @cancel-task="taskStore.cancelTask"
          @review-conflict="handleConflict"
          @pause-task="taskStore.pauseTask"
          @resume-task="taskStore.resumeTask"
          >
            <template #before-tasks>
              <BatchResultActions v-if="scope === 'completed'" :locations="completedLocations" class="mb-3" />
              <BatchConfigBar v-if="selectedPendingTasks.length && !reviewingResults && !batchStore.showingFailures" class="mb-3" :hint="selectedPendingTasks.some(task=>task.comparisonSelection)?'提取对比结果任务仅在此批量调整输出位置；精确范围、结构与同名策略保留，可在单条展开中调整。':undefined" :count="selectedPendingTasks.length" :subjects="selectedPendingTasks.map(task => ({ name: task.name, path: task.sourceFiles[0] }))" mode="decompression" @apply="applySelectedConfiguration" @clear="deselectAll" />
            </template>
          </AeroTable>
        </div>

        <!-- 空状态 -->
        <div v-else class="flex-1 min-h-0 flex flex-col items-center justify-center p-3">
          <EnhancedFileDropzone
            @files-selected="onFilesSelected"
            :accept="supportedArchiveAccept"
            :hint="appStore.t('decompress.drop_hint')"
            sub-hint="ZIP、7Z、RAR 等常见格式，支持分卷和密码包"
            picker-title="选择压缩包"
            class="w-full max-w-lg shadow-sm"
          />
        </div>
      </div>

      <!-- 底部操作区 -->
      <div v-if="decompressionTasks.length > 0 && !batchStore.showingFailures" class="output-toolbar border-t border-subtle bg-input/10 px-3 py-2 flex items-center gap-3 flex-wrap shrink-0">
          <div v-if="scope === 'all' || scope === 'pending'" class="global-config-controls" aria-label="全局解压设置">
            <SavedLocationPicker :current="globalOutputPath" @select="setGlobalOutput" />
            <span class="output-caption text-xs font-black text-primary uppercase tracking-widest opacity-80 shrink-0">{{ appStore.t('decompress.config.output') }}</span>

            <button @click="handleGlobalSelectDir" :title="outputTitle" :aria-label="outputTitle" data-testid="output-directory"
                    class="output-directory h-6 px-2.5 rounded-lg bg-primary text-white hover:brightness-110 active:scale-95 transition-all text-xs font-black flex items-center gap-1 shadow-sm shadow-primary/20">
              <i class="pi pi-folder-open text-xs"></i>
              <span class="flex min-w-0" dir="ltr">
                <span class="truncate">{{ outputLabel.length > 10 ? outputLabel.slice(0, -6) : outputLabel }}</span>
                <span v-if="outputLabel.length > 10" class="shrink-0">{{ outputLabel.slice(-6) }}</span>
              </span>
              <span v-if="!isGlobalSameDir" aria-hidden="true" class="output-path-hint">{{ globalOutputPath }}</span>
            </button>

            <OptionsDisclosure data-testid="output-options" :label="appStore.language === 'en-US' ? 'Options' : '输出选项'" icon="pi pi-sliders-h" :count="nestedDepth ? 1 : 0" above>
              <button v-if="hasPendingTasks" type="button" class="flex items-center gap-2 text-xs font-bold text-primary"
                @click="showBatchPreview = true; ($event.currentTarget as HTMLElement).closest('details')?.removeAttribute('open')">
                <i class="pi pi-list" />{{ appStore.language === 'en-US' ? (selectedPendingTasks.length ? 'Preview selected' : 'Preview all') : (selectedPendingTasks.length ? '预览勾选项' : '整批解压预览') }}
              </button>
              <button type="button" :aria-pressed="isGlobalSameDir" @click="handleGlobalSetSameDir"
                      :class="isGlobalSameDir ? 'bg-primary/10 text-primary border-primary/20 shadow-inner' : 'bg-input/30 text-muted border-subtle/50'"
                      class="h-6 px-2.5 rounded-lg border text-xs font-bold transition-all hover:bg-primary/5 shrink-0">
                <span class="hidden sm:inline">{{ appStore.t('decompress.config.output_same') }}</span>
                <span class="sm:hidden">同目录</span>
              </button>
              <div class="grid min-w-0 gap-1 text-xs font-bold text-content">
                <div class="flex items-center gap-1">
                  <label for="nested-depth">{{ appStore.language === 'en-US' ? 'Nested archives' : '嵌套解压' }}</label>
                  <HelpHint :label="appStore.language === 'en-US' ? 'Nested extraction limits' : '嵌套解压限制'">{{ appStore.language === 'en-US' ? 'New single-volume ZIP, ZIPX, 7Z, RAR, TAR, TGZ, TBZ2 or TXZ archives only. Up to 32 archives and 2 GiB per task.' : '仅处理新解压出的单卷 ZIP、ZIPX、7Z、RAR、TAR、TGZ、TBZ2、TXZ。每个任务最多 32 个内包，解压后合计不超过 2 GiB。' }}</HelpHint>
                </div>
                <select id="nested-depth" class="max-w-full rounded-lg border border-subtle bg-input p-2" v-model.number="nestedDepth" :disabled="isProcessing">
                  <option :value="0">{{ appStore.language === 'en-US' ? 'Current archive only' : '只解压当前层' }}</option>
                  <option :value="1">{{ appStore.language === 'en-US' ? 'One more level' : '继续解压一层' }}</option>
                  <option :value="3">{{ appStore.language === 'en-US' ? 'Up to three more levels' : '连续解压，最多三层' }}</option>
                </select>
              </div>
              <div v-if="nestedDepth" class="grid gap-1 text-xs text-muted">
                <label class="flex items-center gap-1"><input type="checkbox" v-model="recycleNested">{{ appStore.language === 'en-US' ? 'Recycle extracted inner archives' : '回收已解压的内层压缩包' }}</label>
              </div>
              <button type="button" role="switch" :aria-checked="globalExtractToSubfolder" data-testid="global-subfolder" class="flex items-center gap-2 shrink-0" @click="toggleGlobalSubfolder">
                <span class="w-3 h-3 rounded border border-primary/30 flex items-center justify-center"
                     :class="globalExtractToSubfolder ? 'bg-primary border-primary' : 'bg-transparent'">
                  <i v-if="globalExtractToSubfolder" class="pi pi-check text-[0.375rem] text-white"></i>
                </span>
                <span class="text-xs font-black text-muted uppercase tracking-widest whitespace-nowrap">{{ appStore.t('decompress.config.output_sub') }}</span>
              </button>

              <button
                type="button"
                role="switch"
                data-testid="global-recycle-source-switch"
                :aria-checked="globalRecycleSourceAfterExtract"
                :title="appStore.t('decompress.config.recycle_source.desc')"
                class="flex items-center gap-2 shrink-0 text-left"
                @click="toggleGlobalRecycleSource"
              >
                <span class="w-3 h-3 rounded border border-primary/30 flex items-center justify-center"
                      :class="globalRecycleSourceAfterExtract ? 'bg-primary border-primary' : 'bg-transparent'">
                  <i v-if="globalRecycleSourceAfterExtract" class="pi pi-check text-[0.375rem] text-white"></i>
                </span>
                <span class="text-xs font-black text-muted">{{ nestedDepth ? (appStore.language === 'en-US' ? 'Recycle the outer archive after extraction' : '回收已解压的最外层压缩包') : appStore.t('decompress.config.recycle_source') }}</span>
              </button>
            </OptionsDisclosure>
          </div>
        <div v-if="scope === 'all' || scope === 'pending'" class="w-px h-5 bg-subtle/20 mx-1 hidden md:block"></div>

        <EnhancedFileDropzone
          @files-selected="onFilesSelected"
          :compact="true"
          :accept="supportedArchiveAccept"
          :hint="appStore.t('compress.add_files')"
          sub-hint="ZIP、7Z、RAR 等常见格式，支持分卷和密码包"
          picker-title="选择压缩包"
          class="flex-1 min-w-[8rem] h-9"
        />
      </div>
    </div>

    <ConflictResolutionModal
      v-if="selectedConflictTaskId"
      v-model:visible="showConflictModal"
      :taskId="selectedConflictTaskId"
      :warning="conflictWarnings[selectedConflictTaskId]"
      :busy="resolvingConflictTaskId !== null"
      @resolve="handleConflictResolve"
      @review="handleConflictReview"
    />
  </div>
    <BatchExtractionPreview v-if="showBatchPreview"
      :tasks="selectedPendingTasks.length ? selectedPendingTasks : decompressionTasks.filter(canConfigureTask)"
      @close="showBatchPreview = false" />
    <FailedExtractionRetry v-if="retryTaskIds" :task-ids="retryTaskIds" :supplied-password="retrySuppliedPassword" @created="selectRetryDrafts" @close="closeRetry" />
</template>

<style scoped>
.global-config-controls {
  display: flex;
  min-width: 0;
  flex: 1 1 auto;
  flex-wrap: wrap;
  align-items: center;
  gap: .4rem;
}
.output-directory { position: relative; }
.output-path-hint { display:none; position:absolute; z-index:15; bottom:calc(100% + 5px); left:50%; transform:translateX(-50%); padding:8px 12px; border-radius:9px; background:var(--bg-modal); color:var(--text-content); border:1px solid var(--border-subtle); width:max-content; max-width:min(38vw,400px); overflow-wrap:anywhere; text-align:left; white-space:normal; text-transform:none; letter-spacing:normal; box-shadow:0 5px 15px #0002; }
.output-directory:focus-visible .output-path-hint { display:block; }
.output-directory { min-width: min(7em, 100%); max-width: min(23em,100%); flex: 0 1 auto; }
.global-config-controls :deep(.options-panel button) { min-height: 32px; padding: .25rem .4rem; }
@media (max-width: 980px) {
  .output-toolbar { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .4rem; padding: .35rem .45rem; }
  .global-config-controls { gap: .3rem; }
  .output-caption, .output-toolbar > .global-config-controls + div { display: none; }
  .global-config-controls :deep(.location-trigger) { min-width: 0; min-height: 30px; padding: 4px 6px; }
  .global-config-controls :deep(.location-trigger span) { display: none; }
  .output-toolbar > :last-child { min-width: 0; height: 32px; }
}
@media (max-width: 620px) {
  .output-toolbar { grid-template-columns: minmax(0, 1fr); }
}

.decompress-view {
  min-width: 0;
  overflow-x: hidden;
  background: radial-gradient(circle at 0% 0%, color-mix(in srgb, var(--dynamic-accent) 4%, transparent) 0%, transparent 40%);
}

.fade-morph-enter-active, .fade-morph-leave-active { transition: all 0.6s cubic-bezier(0.34, 1.56, 0.64, 1); }
.fade-morph-enter-from { opacity: 0; transform: scale(0.98); }
.fade-morph-leave-to { opacity: 0; transform: scale(1.02); }
</style>
