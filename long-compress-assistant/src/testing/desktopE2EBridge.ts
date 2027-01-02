import {useAppStore} from '@/stores/app'
import { appWindow } from '@tauri-apps/api/window'
import { invoke } from '@tauri-apps/api/tauri'
import { listen, emit, TauriEvent } from '@tauri-apps/api/event'
import type { UpdateManifest } from '@tauri-apps/api/updater'
import { useTaskStore, type TaskStatus, type TaskType } from '@/stores/task'
import { useCompressionStore } from '@/stores/compression'
import { useUpdateStore } from '@/stores/update'
import type { WatchFolderDraftBatch, WatchFolderRegistration } from '@/types/profile'
import type { ResourcePreflightReport } from '@/types/resourcePreflight'
import type { CompressionAnalysisResult } from '@/composables/useTauriCommands'
import { attachResourcePreflight } from '@/utils/resourcePreflight'
import { runArchiveTasks } from '@/utils/taskConcurrency'
import type { TaskHistoryRecord } from '@/types/taskHistory'

const TEST_TASK_ID = 'desktop-e2e-lifecycle-task'

export interface DesktopE2EBridge {
  armLzopRecoveryCancellation: () => Promise<void>
  lzopRecoveryCancellation: () => {bytes:number;total:number}|null
  openRecoveryDiagnosis: (path:string) => Promise<void>
  convertArchive: (sourcePath: string, sourcePassword: string | null, outputPath: string,
    options: Record<string, unknown>, sourceEncoding?: string) => Promise<unknown>
  startCancellableTask: (outputPath: string) => Promise<string>
  seedActiveTask: () => Promise<string>
  cancelTask: (taskId: string) => Promise<boolean>
  pauseTask: (taskId: string) => Promise<boolean>
  resumeTask: (taskId: string) => Promise<boolean>
  clearTasks: () => Promise<void>
  extractionRecoveryTasks: () => Array<{ id: string; status: TaskStatus; source: string; output: string; extractToSubfolder: boolean; outputBytes?: number; retryOfTaskId?: string; hasPassword: boolean }>
  clearTaskHistory: () => Promise<void>
  taskHistory: () => Promise<TaskHistoryRecord[]>
  seedHistoryRecords: (records: TaskHistoryRecord[]) => Promise<void>
  seedVaultPassword: (name: string, password: string) => Promise<string>
  reset: () => Promise<void>
  fileManagerCopyMove: (sourcePath: string, copyDestination: string, moveDestination: string) => Promise<{
    copy: { processed: number; files: number; directories: number; bytes: number }
    move: { processed: number; files: number; directories: number; bytes: number }
    finalPath: string
    properties: { bytes: number; files: number; directories: number }
  }>
  taskStatus: (taskId: string) => TaskStatus | null
  taskProgress: (taskId: string) => number | null
  taskStage: (taskId: string) => string | null
  taskSplitCancellation: (taskId: string) => { processedBytes: number; totalBytes: number } | null
  runSevenZipRoundTrip: (
    sourcePath: string,
    archivePath: string,
    outputPath: string,
  ) => Promise<{ compressionProgress: number[]; extractionProgress: number[]; extractedPath: string }>
  runArchiveRoundTrip: (
    sourcePath: string,
    archivePath: string,
    outputPath: string,
    format: string,
    password?: string | null,
  ) => Promise<string>
  extractArchive: (
    archivePath: string,
    outputPath: string,
    password?: string | null,
    options?: Record<string, unknown>,
  ) => Promise<string>
  diagnoseArchive: (filePath: string, password?: string) => Promise<{
    actualFormat: string
    status: string
    totalFiles: number
    integrityTested: boolean
    canRepair: boolean
  }>
  repairRar: (filePath: string, outputDirectory: string, password?: string) => Promise<{outputPath:string;outputFiles:string[];verified:boolean;outputEncrypted:boolean;recoveredFiles:number}>
  repairZip: (filePath: string, outputPath: string, password?: string) => Promise<{
    outputPath: string
    recoveredFiles: number
    recoveredDirectories: number
    skippedEntries: string[]
    verified: boolean
    outputEncrypted: boolean
  }>
  previewArchiveImage: (filePath: string, entryPath: string) => Promise<{
    entryPath: string
    mimeType: string
    dataUrl: string
    byteSize: number
    width: number
    height: number
  }>
  previewArchiveText: (filePath: string, entryPath: string) => Promise<{
    entryPath: string
    content: string
    encoding: string
    byteSize: number
    totalSize: number
    truncated: boolean
    lineCount: number
  }>
  seedCompressionAnalysisWorkspace: (entries: Array<{
    name: string
    path: string
    size: number
    isDirectory: boolean
  }>) => string
  seedImageCompressionWorkspace: (entries: Array<{
    name: string
    path: string
    size: number
    isDirectory: boolean
  }>) => { accepted: number; rejected: Array<{ name: string; reason: string }> }
  configureImageCompressionWorkspace: (outputDirectory: string) => void
  imageCompressionAuditState: () => Array<{
    name: string
    status: string
    width: number | null
    height: number | null
    inputSize: number
  }>
  imageCompressionResultAuditState: () => Array<{
    name: string
    taskStatus: TaskStatus | null
    outputPath: string | null
    inputBytes: number | null
    outputBytes: number | null
    outputFormat: string | null
    outputWidth: number | null
    outputHeight: number | null
    hasResultPreview: boolean
  }>
  compressionAnalysisAuditState: (jobId: string) => {
    analysis: CompressionAnalysisResult | null
    status: string | null
    settings: { format: string; level: number; createSolidArchive: boolean } | null
  }
  archiveBrowserTaskState: () => Array<{
    status: TaskStatus
    error: string | null
    selectedEntries: string[]
    outputPath: string
    logs: string[]
  }>
  compressionVerificationTaskState: () => Array<{
    status: TaskStatus
    error: string | null
    outputPath: string
    deleteAfter: boolean
    verifyAfter: boolean
    logs: string[]
  }>
  startSevenZipCompression: (sourcePath: string | string[], archivePath: string, format?: '7z' | 'lzo' | 'tar.lzo', splitSize?: number, cancelDuringSplit?: boolean) => Promise<string>
  startArchiveCompressionBatch: (
    jobs: Array<{ sourcePath: string; archivePath: string }>,
  ) => Promise<string[]>
  startZipTelemetryCompression: (
    sourcePath: string | string[],
    archivePath: string,
    password?: string,
    format?: string,
  ) => Promise<string>
  startSharedOutputExtraction: (archivePaths: string[], outputPath: string) => Promise<string[]>
  archiveFlowAuditState: () => {
    compressionMaxActive: number
    compressionDone: boolean
    extractionMaxActive: number
    extractionDone: boolean
    telemetry: Array<{
      taskId: string
      speed?: string
      etaSeconds?: number
      processedBytes: number
      totalBytes: number
      outputBytes?: number
    }>
    zipDone: boolean
    zipTaskId: string | null
    zipTelemetry: Array<{
      taskId: string
      speed?: string
      etaSeconds?: number
      processedBytes: number
      totalBytes: number
      outputBytes?: number
    }>
    errors: string[]
  }
  runEncryptedSolidSevenZipRoundTrip: (
    sourcePath: string,
    archivePath: string,
    outputPath: string,
    password: string,
  ) => Promise<string>
  queueDesktopConfirmations: (choices: boolean[]) => void
  takeDesktopConfirmation: () => boolean | undefined
  seedPasswordFallbackWorkspace: (sourcePath: string, outputPath: string) => string
  seedRarRecoveryDraft: (sourcePath:string, outputPath:string, settings?:Partial<import('@/stores/compression').CompressionOptions>) => Promise<void>
  compressionWorkspaceAuditState: () => {
    taskCount: number
    pendingGroupCount: number
    groupFormats: string[]
    outputPaths: string[]
  }
  showAvailableUpdate: () => void
  exerciseUpdater: (action:string) => Promise<unknown>
  previewUpdateDownload: (chunkLength: number, contentLength: number | null, reset?: boolean) => Promise<void>
  previewUpdateStatus: (status: 'DOWNLOADED' | 'DONE' | 'ERROR' | 'RESET') => Promise<void>
  seedResponsiveWorkspace: (type: 'compression' | 'decompression', state?: 'running' | 'completed', typical?: boolean) => string
  setCloseToTray: (enabled: boolean) => Promise<void>
  setAutoStart: (enabled: boolean) => Promise<boolean>
  checkAutoStart: () => Promise<boolean>
  requestAppExit: () => void
  hideWindow: (markerPath: string) => Promise<void>
  isWindowVisible: () => Promise<boolean>
  desktopBehaviorState: () => Promise<{ close_to_tray: boolean; has_active_tasks: boolean }>
  requestExitConfirmation: () => Promise<boolean>
  createTaskTemplateAuditProfile: () => Promise<{ id: string; name: string }>
  taskTemplateAuditState: (
    sourceProfileId: string,
    profileName: string,
  ) => Promise<{
    importedProfiles: Array<{
      password: string | null
      deleteAfter: boolean
      autoApplyEnabled: boolean
      passwordStrategy: unknown
      extraParams: Record<string, string>
    }>
    draftGroups: Array<{
      fileCount: number
      password: string
      deleteAfter: boolean
      taskId: string | null
    }>
    taskCount: number
    activeTaskCount: number
    autoStartRequested: boolean
  }>
  clearCompressionWorkspace: () => void
  queueTaskTemplateDialogSelections: (selections: Array<string | string[] | null>) => void
  takeTaskTemplateDialogSelection: () => string | string[] | null | undefined
  taskTemplateDialogQueueLength: () => number
  queueDesktopDialogSelections: (selections: Array<string | string[] | null>) => void
  takeDesktopDialogSelection: () => string | string[] | null | undefined
  watchFolderAuditState: (profileId: string) => Promise<{
    registrations: WatchFolderRegistration[]
    pendingBatches: WatchFolderDraftBatch[]
    draftGroups: Array<{
      files: string[]
      password: string
      deleteAfter: boolean
      taskId: string | null
    }>
    taskCount: number
    activeTaskCount: number
    autoStartRequested: boolean
  }>
  resourcePreflightAuditState: (type: 'compression' | 'decompression') => {
    tasks: Array<{
      id: string
      status: TaskStatus
      outputPath: string
      report: ResourcePreflightReport | null
      logMessages: string[]
    }>
  }
  seedBlockedResourcePreflight: (
    archivePath: string,
    outputPath: string,
  ) => Promise<{ taskId: string; report: ResourcePreflightReport }>
}

declare global {
  interface Window {
    __LONG_DECOMPRESS_DESKTOP_E2E__?: DesktopE2EBridge
  }
}

export const installDesktopE2EBridge = () => {
  let lzopCancellation:{bytes:number;total:number}|null=null
  const splitCancellations = new Map<string, { processedBytes: number; totalBytes: number }>()
  const taskStore = useTaskStore()
  const compressionStore = useCompressionStore()
  const updateStore = useUpdateStore()
  const taskTemplateDialogSelections: Array<string | string[] | null> = []
  const desktopConfirmations: boolean[] = []
  const archiveFlowAudit = {
    compressionMaxActive: 0,
    compressionDone: false,
    extractionMaxActive: 0,
    extractionDone: false,
    telemetry: [] as Array<{
      taskId: string
      speed?: string
      etaSeconds?: number
      processedBytes: number
      totalBytes: number
      outputBytes?: number
    }>,
    zipDone: false,
    zipTaskId: null as string | null,
    zipTelemetry: [] as Array<{
      taskId: string
      speed?: string
      etaSeconds?: number
      processedBytes: number
      totalBytes: number
      outputBytes?: number
    }>,
    errors: [] as string[],
  }

  const addActiveTask = (type: TaskType = 'compression') => {
    taskStore.removeTask(TEST_TASK_ID)
    taskStore.addTask({
      id: TEST_TASK_ID,
      name: 'Desktop E2E lifecycle task',
      type,
      sourceFiles: [],
      outputPath: '',
      format: 'zip',
    })
    taskStore.updateTaskStatus(TEST_TASK_ID, type === 'decompression' ? 'extracting' : 'compressing')
    return TEST_TASK_ID
  }

  const syncActiveState = () =>
    invoke('set_has_active_tasks', { active: taskStore.activeTaskCount > 0 })

  const addArchiveTask = (
    taskId: string,
    type: 'compression' | 'decompression',
    sourcePath: string,
    outputPath: string,
  ) => {
    taskStore.addTask({
      id: taskId,
      name: sourcePath.split(/[\\/]/).pop() || taskId,
      type,
      sourceFiles: [sourcePath],
      outputPath,
      format: '7z',
    })
  }

  const sevenZipOptions = {
    format: '7z',
    level: 3,
    password: null,
    split_size: null,
    preserve_paths: true,
    delete_after: false,
    allow_insecure_password_cli: false,
  }

  const extractionOptions = {
    preserve_paths: true,
    overwrite_existing: false,
    delete_after: false,
    preserve_timestamps: true,
    skip_corrupted: false,
    extract_only_newer: false,
    create_subdirectory: false,
    file_filter: null,
    conflict_policy: 'rename',
    enable_bruteforce: false,
    bruteforce_wordlists: [],
  }

  const bridge: DesktopE2EBridge = {
    async convertArchive(sourcePath, sourcePassword, outputPath, options, sourceEncoding) {
      return invoke('convert_archive', {
        taskId: `desktop-e2e-conversion-${Date.now()}`,
        sourcePath, sourcePassword, outputPath, sourceZipPasswordEncoding: sourceEncoding || null,
        options: { ...sevenZipOptions, verify_after: true, ...options },
      })
    },
    async seedVaultPassword(name, password) {
      const isUnlocked = await invoke<boolean>('is_encrypted_password_service_unlocked')
      if (!isUnlocked) {
        await invoke<boolean>('ensure_encrypted_password_service')
      }
      const entry = await invoke<{ id: string }>('add_encrypted_password', {
        entry: {
          name,
          username: null,
          password,
          url: null,
          notes: 'desktop-e2e local-day usage audit',
          category: 'Other',
          tags: ['desktop-e2e'],
          strength: 'Strong',
          custom_fields: [],
        },
      })
      return entry.id
    },

    async startCancellableTask(outputPath) {
      const taskId = addActiveTask('decompression')
      const task = taskStore.tasks.find(item => item.id === taskId)
      if (task) task.outputPath = outputPath
      await syncActiveState()
      void invoke('desktop_e2e_run_cancellable_task', { taskId, outputPath })
        .then(() => {
          if (!['cancelled', 'cancelling'].includes(taskStore.tasks.find(item => item.id === taskId)?.status || '')) {
            taskStore.updateTaskStatus(taskId, 'completed')
          }
        })
        .catch(error => {
          const current = taskStore.tasks.find(item => item.id === taskId)
          if (current && !['cancelled', 'cancelling'].includes(current.status)) {
            current.error = String(error)
            taskStore.updateTaskStatus(taskId, 'failed')
          }
        })
      return taskId
    },

    async seedActiveTask() {
      const taskId = addActiveTask()
      await syncActiveState()
      return taskId
    },

    async cancelTask(taskId) {
      return taskStore.cancelTask(taskId)
    },

    async pauseTask(taskId) {
      return taskStore.pauseTask(taskId)
    },

    async resumeTask(taskId) {
      return taskStore.resumeTask(taskId)
    },

    async clearTasks() {
      taskStore.tasks.splice(0)
      await syncActiveState()
    },
    extractionRecoveryTasks: () => taskStore.tasks.filter(task => task.type === 'decompression').map(task => ({
      id: task.id, status: task.status, source: task.sourceFiles[0] || '', output: task.outputPath,
      extractToSubfolder: task.extractToSubfolder ?? true, outputBytes:task.outputBytes, retryOfTaskId: task.retryOfTaskId, hasPassword: Boolean(task.password),
    })),

    async reset() {
      taskStore.tasks.splice(0)
      compressionStore.clearImageDrafts()
      compressionStore.clearVideoDrafts()
      await syncActiveState()
      updateStore.$patch({
        status: 'idle',
        manifest: null,
        errorMessage: '',
        dialogVisible: false,
      })
    },

    taskStatus(taskId) {
      return taskStore.tasks.find(item => item.id === taskId)?.status ?? null
    },

    taskProgress(taskId) {
      return taskStore.tasks.find(item => item.id === taskId)?.progress ?? null
    },
    async openRecoveryDiagnosis(path) { useAppStore().openArchiveForDiagnosis({path}) },
    lzopRecoveryCancellation() {return lzopCancellation},
    async armLzopRecoveryCancellation() {
      lzopCancellation=null;let requested=false;
      const stop=await listen<{operationId:string;phase:string;bytes:number;total:number}>('lzop-recovery-progress',event=>{
        if(!requested&&event.payload.phase==='recovering'&&event.payload.bytes>0){requested=true;lzopCancellation={bytes:event.payload.bytes,total:event.payload.total};void invoke('cancel_zip_repair',{repairId:event.payload.operationId}).catch(()=>{});stop();}
      });
    },
    taskStage(taskId) {
      return taskStore.tasks.find(item => item.id === taskId)?.stage ?? null
    },
    taskSplitCancellation(taskId) {
      return splitCancellations.get(taskId) ?? null
    },

    async fileManagerCopyMove(sourcePath, copyDestination, moveDestination) {
      const name = sourcePath.split(/[\\/]/).pop()!
      const separator = copyDestination.includes('\\') ? '\\' : '/'
      const copiedPath = `${copyDestination.replace(/[\\/]+$/, '')}${separator}${name}`
      const finalSeparator = moveDestination.includes('\\') ? '\\' : '/'
      const finalPath = `${moveDestination.replace(/[\\/]+$/, '')}${finalSeparator}${name}`
      const copy = await invoke<any>('file_manager_copy', { sources: [sourcePath], destination: copyDestination })
      const move = await invoke<any>('file_manager_move', { sources: [copiedPath], destination: moveDestination })
      const properties = await invoke<any>('file_manager_properties', { path: finalPath })
      return { copy, move, finalPath, properties }
    },

    async runSevenZipRoundTrip(sourcePath, archivePath, outputPath) {
      const compressionTaskId = `desktop-e2e-7z-compress-${Date.now()}`
      const extractionTaskId = `desktop-e2e-7z-extract-${Date.now()}`
      const compressionProgress: number[] = []
      const extractionProgress: number[] = []
      const unlisten = await listen<{ task_id: string; progress: number }>('task-progress', event => {
        const percentage = Math.round(event.payload.progress * 100)
        if (event.payload.task_id === compressionTaskId) compressionProgress.push(percentage)
        if (event.payload.task_id === extractionTaskId) extractionProgress.push(percentage)
      })

      try {
        addArchiveTask(compressionTaskId, 'compression', sourcePath, archivePath)
        taskStore.updateTaskStatus(compressionTaskId, 'compressing')
        await syncActiveState()
        await invoke('compress_files', {
          taskId: compressionTaskId,
          files: [sourcePath],
          outputPath: archivePath,
          options: sevenZipOptions,
        })
        taskStore.updateTaskStatus(compressionTaskId, 'completed')

        addArchiveTask(extractionTaskId, 'decompression', archivePath, outputPath)
        taskStore.updateTaskStatus(extractionTaskId, 'extracting')
        await syncActiveState()
        const extractedPath = await invoke<string>('extract_file', {
          taskId: extractionTaskId,
          filePath: archivePath,
          outputPath,
          password: null,
          options: extractionOptions,
        })
        taskStore.updateTaskStatus(extractionTaskId, 'completed')
        return { compressionProgress, extractionProgress, extractedPath }
      } finally {
        unlisten()
        await syncActiveState()
      }
    },

    async runArchiveRoundTrip(sourcePath, archivePath, outputPath, format, password = null) {
      const nonce = `${format.replaceAll('.', '-')}-${Date.now()}-${Math.random().toString(16).slice(2)}`
      const compressionTaskId = `desktop-e2e-matrix-compress-${nonce}`
      const extractionTaskId = `desktop-e2e-matrix-extract-${nonce}`
      addArchiveTask(compressionTaskId, 'compression', sourcePath, archivePath)
      const compressionTask = taskStore.tasks.find(item => item.id === compressionTaskId)
      if (compressionTask) compressionTask.format = format
      taskStore.updateTaskStatus(compressionTaskId, 'compressing')
      await syncActiveState()
      await invoke('compress_files', {
        taskId: compressionTaskId,
        files: [sourcePath],
        outputPath: archivePath,
        options: {
          ...sevenZipOptions,
          format,
          password,
        },
      })
      taskStore.updateTaskStatus(compressionTaskId, 'completed')

      addArchiveTask(extractionTaskId, 'decompression', archivePath, outputPath)
      const extractionTask = taskStore.tasks.find(item => item.id === extractionTaskId)
      if (extractionTask) extractionTask.format = format
      taskStore.updateTaskStatus(extractionTaskId, 'extracting')
      await syncActiveState()
      const extractedPath = await invoke<string>('extract_file', {
        taskId: extractionTaskId,
        filePath: archivePath,
        outputPath,
        password,
        options: extractionOptions,
      })
      taskStore.updateTaskStatus(extractionTaskId, 'completed')
      await syncActiveState()
      return extractedPath
    },

    async extractArchive(archivePath, outputPath, password = null, options = {}) {
      const nonce = `${Date.now()}-${Math.random().toString(16).slice(2)}`
      const taskId = `desktop-e2e-extract-only-${nonce}`
      addArchiveTask(taskId, 'decompression', archivePath, outputPath)
      taskStore.updateTaskStatus(taskId, 'extracting')
      await syncActiveState()
      try {
        const extractedPath = await invoke<string>('extract_file', {
          taskId,
          filePath: archivePath,
          outputPath,
          password,
          options: { ...extractionOptions, ...options },
        })
        taskStore.updateTaskStatus(taskId, 'completed')
        return extractedPath
      } catch (error) {
        const task = taskStore.tasks.find(item => item.id === taskId)
        if (task) task.error = String(error)
        taskStore.updateTaskStatus(taskId, 'failed')
        throw error
      } finally {
        await syncActiveState()
      }
    },

    diagnoseArchive: (filePath, password) => invoke('diagnose_archive', {
      diagnosticId: `desktop-e2e-diagnosis-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      filePath,
      password: password || null,
    }),

    repairRar: (filePath, outputDirectory, password) => invoke('repair_rar', {
      repairId: `desktop-e2e-rar-${Date.now()}`, filePath, outputDirectory, password: password || null,
    }),

    repairZip: (filePath, outputPath, password) => invoke('repair_zip', {
      repairId: `desktop-e2e-repair-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      filePath,
      outputPath,
      password: password || null,
    }),

    previewArchiveImage: (filePath, entryPath) => invoke('preview_archive_image', {
      filePath,
      entryPath,
      password: null,
    }),

    previewArchiveText: (filePath, entryPath) => invoke('preview_archive_text', {
      filePath,
      entryPath,
      password: null,
    }),

    seedCompressionAnalysisWorkspace(entries) {
      compressionStore.prepareQuickPacks()
      const draft = compressionStore.addTemplateDraft(
        entries.map(entry => ({
          ...entry,
          type: entry.isDirectory ? 'directory' : 'file',
        })),
        'Desktop E2E 智能分析',
        { ...compressionStore.globalSettings, format: 'zip', level: 6 },
      )
      if (!draft) throw new Error('Unable to seed the smart-compression workspace')
      const group = compressionStore.groups.find(item => item.id === draft.id)
      if (group) group.expanded = true
      return draft.id
    },

    seedImageCompressionWorkspace(entries) {
      compressionStore.clearImageDrafts()
      const result = compressionStore.addImageCandidates(entries.map(entry => ({
        ...entry,
        type: entry.isDirectory ? 'directory' : 'file',
      })))
      return {
        accepted: result.accepted.length,
        rejected: result.rejected.map(item => ({ name: item.name, reason: item.reason })),
      }
    },

    configureImageCompressionWorkspace(outputDirectory) {
      compressionStore.imageGlobalSettings = {
        ...compressionStore.imageGlobalSettings,
        outputDirectory,
        conflictPolicy: 'rename',
      }
    },

    imageCompressionAuditState() {
      return compressionStore.imageItems.map(item => ({
        name: item.name,
        status: item.status,
        width: item.width ?? null,
        height: item.height ?? null,
        inputSize: item.inputSize,
      }))
    },

    imageCompressionResultAuditState() {
      return compressionStore.imageItems.map(item => {
        const task = item.taskId ? taskStore.tasks.find(candidate => candidate.id === item.taskId) : undefined
        const output = task?.metrics?.media?.image?.output
        return {
          name: item.name,
          taskStatus: task?.status ?? null,
          outputPath: task?.outputPath || null,
          inputBytes: task?.metrics?.inputBytes ?? null,
          outputBytes: task?.metrics?.outputBytes ?? null,
          outputFormat: output?.format ?? null,
          outputWidth: output?.visibleWidth ?? null,
          outputHeight: output?.visibleHeight ?? null,
          hasResultPreview: Boolean(item.resultPreviewUrl),
        }
      })
    },

    compressionAnalysisAuditState(jobId) {
      const state = compressionStore.compressionAnalysis[jobId]
      const group = compressionStore.groups.find(item => item.id === jobId)
      const settings = group ? compressionStore.getEffectiveSettings(group.settings) : null
      return {
        analysis: state?.result ?? null,
        status: state?.status ?? null,
        settings: settings
          ? {
              format: settings.format,
              level: settings.level,
              createSolidArchive: settings.createSolidArchive,
            }
          : null,
      }
    },

    archiveBrowserTaskState() {
      return taskStore.tasksFor('decompression').map(task => ({
        status: task.status,
        error: task.error ?? null,
        selectedEntries: task.selectedEntries ? [...task.selectedEntries] : [],
        outputPath: task.outputPath,
        logs: task.logs.map(log => log.message),
      }))
    },

    compressionVerificationTaskState() {
      return taskStore.tasksFor('compression').map(task => ({
        status: task.status,
        error: task.error ?? null,
        outputPath: task.outputPath,
        deleteAfter: task.compressionOptions?.delete_after ?? false,
        verifyAfter: task.compressionOptions?.verify_after ?? true,
        logs: task.logs.map(log => log.message),
      }))
    },

    async startSevenZipCompression(sourcePath, archivePath, format = '7z', splitSize, cancelDuringSplit = false) {
      const taskId = `desktop-e2e-7z-cancel-${Date.now()}`
      const sources = Array.isArray(sourcePath) ? sourcePath : [sourcePath]
      addArchiveTask(taskId, 'compression', sources[0], archivePath)
      const active = taskStore.tasks.find(task => task.id === taskId); if(active) active.format = format
      taskStore.updateTaskStatus(taskId, 'compressing')
      await syncActiveState()
      let splitCancelRequested = false
      const unlistenSplit = cancelDuringSplit ? await listen<{ task_id: string; stage?: string; processed_bytes: number; total_bytes: number }>('task-progress', event => {
        if (event.payload.task_id === taskId && event.payload.stage === 'Splitting' && event.payload.processed_bytes > 0 && !splitCancelRequested) {
          splitCancelRequested = true
          splitCancellations.set(taskId, { processedBytes: event.payload.processed_bytes, totalBytes: event.payload.total_bytes })
          void taskStore.cancelTask(taskId)
        }
      }) : undefined
      void invoke('compress_files', {
        taskId,
        files: sources,
        outputPath: archivePath,
        options: { ...sevenZipOptions, format, level: 1, split_size: splitSize || null },
      })
        .then(() => {
          const task = taskStore.tasks.find(item => item.id === taskId)
          if (task && !['cancelled', 'cancelling'].includes(task.status)) {
            taskStore.updateTaskStatus(taskId, 'completed')
          }
        })
        .catch(error => {
          const task = taskStore.tasks.find(item => item.id === taskId)
          if (task && !['cancelled', 'cancelling'].includes(task.status)) {
            task.error = String(error)
            taskStore.updateTaskStatus(taskId, 'failed')
          }
        })
        .finally(() => { unlistenSplit?.(); void syncActiveState() })
      return taskId
    },

    async startArchiveCompressionBatch(jobs) {
      archiveFlowAudit.compressionMaxActive = 0
      archiveFlowAudit.compressionDone = false
      archiveFlowAudit.telemetry = []
      archiveFlowAudit.errors = []
      let active = 0
      const taskIds = jobs.map((job, index) => {
        const taskId = `desktop-e2e-concurrent-compress-${Date.now()}-${index}`
        addArchiveTask(taskId, 'compression', job.sourcePath, job.archivePath)
        return taskId
      })
      const unlisten = await listen<{
        task_id: string
        speed?: string
        eta_seconds?: number
        processed_bytes: number
        total_bytes: number
        output_bytes?: number
      }>('task-progress', event => {
        if (!taskIds.includes(event.payload.task_id)) return
        archiveFlowAudit.telemetry.push({
          taskId: event.payload.task_id,
          speed: event.payload.speed,
          etaSeconds: event.payload.eta_seconds,
          processedBytes: event.payload.processed_bytes,
          totalBytes: event.payload.total_bytes,
          outputBytes: event.payload.output_bytes,
        })
      })
      await syncActiveState()
      void runArchiveTasks(jobs, 2, async (job, index) => {
        const taskId = taskIds[index]
        active++
        archiveFlowAudit.compressionMaxActive = Math.max(
          archiveFlowAudit.compressionMaxActive,
          active,
        )
        taskStore.updateTaskStatus(taskId, 'compressing')
        try {
          await invoke('compress_files', {
            taskId,
            files: [job.sourcePath],
            outputPath: job.archivePath,
            options: { ...sevenZipOptions, level: 1 },
          })
          taskStore.updateTaskStatus(taskId, 'completed')
        } catch (error) {
          archiveFlowAudit.errors.push(String(error))
          taskStore.updateTaskStatus(taskId, 'failed')
        } finally {
          active--
        }
      }).finally(() => {
        archiveFlowAudit.compressionDone = true
        unlisten()
        void syncActiveState()
      })
      return taskIds
    },

    async clearTaskHistory() {
      const query = { text: '' }
      const { all } = await invoke<{ all: { count: number; revision: string } }>('preview_task_history_clear', { query })
      if (all.count && await invoke('clear_task_history', { query, all: true, expected: all })) {
        throw new Error('测试历史记录有变化，请重新准备数据')
      }
    },

    async taskHistory() {
      return invoke<TaskHistoryRecord[]>('list_task_history', { limit: 500 })
    },

    async seedHistoryRecords(records) {
      for (const record of records) await taskStore.saveHistoryRecord(record)
    },

    async startZipTelemetryCompression(sourcePath, archivePath, password, format = 'zip') {
      archiveFlowAudit.zipDone = false
      archiveFlowAudit.zipTelemetry = []
      const taskId = `desktop-e2e-${format.replaceAll('.', '-')}-telemetry-${Date.now()}`
      archiveFlowAudit.zipTaskId = taskId
      const sourcePaths = Array.isArray(sourcePath) ? sourcePath : [sourcePath]
      addArchiveTask(taskId, 'compression', sourcePaths[0], archivePath)
      const task = taskStore.tasks.find(item => item.id === taskId)
      if (task) task.format = format
      const unlisten = await listen<{
        task_id: string
        speed?: string
        eta_seconds?: number
        processed_bytes: number
        total_bytes: number
        output_bytes?: number
      }>('task-progress', event => {
        if (event.payload.task_id !== taskId) return
        archiveFlowAudit.zipTelemetry.push({
          taskId,
          speed: event.payload.speed,
          etaSeconds: event.payload.eta_seconds,
          processedBytes: event.payload.processed_bytes,
          totalBytes: event.payload.total_bytes,
          outputBytes: event.payload.output_bytes,
        })
      })
      taskStore.updateTaskStatus(taskId, 'compressing')
      await syncActiveState()
      void invoke('compress_files', {
        taskId,
        files: sourcePaths,
        outputPath: archivePath,
        options: {
          ...sevenZipOptions,
          format,
          level: format === 'zip' ? 9 : 3,
          password: password || null,
        },
      })
        .then(() => taskStore.updateTaskStatus(taskId, 'completed'))
        .catch(error => {
          archiveFlowAudit.errors.push(String(error))
          taskStore.updateTaskStatus(taskId, 'failed')
        })
        .finally(() => {
          archiveFlowAudit.zipDone = true
          unlisten()
          void syncActiveState()
        })
      return taskId
    },

    async startSharedOutputExtraction(archivePaths, outputPath) {
      archiveFlowAudit.extractionMaxActive = 0
      archiveFlowAudit.extractionDone = false
      let active = 0
      const taskIds = archivePaths.map((archivePath, index) => {
        const taskId = `desktop-e2e-serial-extract-${Date.now()}-${index}`
        addArchiveTask(taskId, 'decompression', archivePath, outputPath)
        return taskId
      })
      await syncActiveState()
      void runArchiveTasks(archivePaths, 2, async (archivePath, index) => {
        const taskId = taskIds[index]
        active++
        archiveFlowAudit.extractionMaxActive = Math.max(
          archiveFlowAudit.extractionMaxActive,
          active,
        )
        taskStore.updateTaskStatus(taskId, 'extracting')
        try {
          await invoke('extract_file', {
            taskId,
            filePath: archivePath,
            outputPath,
            password: null,
            options: extractionOptions,
          })
          taskStore.updateTaskStatus(taskId, 'completed')
        } catch (error) {
          archiveFlowAudit.errors.push(String(error))
          taskStore.updateTaskStatus(taskId, 'failed')
        } finally {
          active--
        }
      }, () => outputPath.replace(/\\/g, '/').replace(/\/$/, '').toLocaleLowerCase())
        .finally(() => {
          archiveFlowAudit.extractionDone = true
          void syncActiveState()
        })
      return taskIds
    },

    archiveFlowAuditState() {
      return {
        ...archiveFlowAudit,
        telemetry: archiveFlowAudit.telemetry.map(item => ({ ...item })),
        zipTelemetry: archiveFlowAudit.zipTelemetry.map(item => ({ ...item })),
        errors: [...archiveFlowAudit.errors],
      }
    },

    async runEncryptedSolidSevenZipRoundTrip(sourcePath, archivePath, outputPath, password) {
      const nonce = `${Date.now()}-${Math.random().toString(16).slice(2)}`
      const compressionTaskId = `desktop-e2e-solid-compress-${nonce}`
      const extractionTaskId = `desktop-e2e-solid-extract-${nonce}`
      addArchiveTask(compressionTaskId, 'compression', sourcePath, archivePath)
      taskStore.updateTaskStatus(compressionTaskId, 'compressing')
      await syncActiveState()
      await invoke('compress_files', {
        taskId: compressionTaskId,
        files: [sourcePath],
        outputPath: archivePath,
        options: {
          ...sevenZipOptions,
          level: 5,
          password,
          create_solid_archive: true,
        },
      })
      taskStore.updateTaskStatus(compressionTaskId, 'completed')

      addArchiveTask(extractionTaskId, 'decompression', archivePath, outputPath)
      taskStore.updateTaskStatus(extractionTaskId, 'extracting')
      const extractedPath = await invoke<string>('extract_file', {
        taskId: extractionTaskId,
        filePath: archivePath,
        outputPath,
        password,
        options: extractionOptions,
      })
      taskStore.updateTaskStatus(extractionTaskId, 'completed')
      await syncActiveState()
      return extractedPath
    },

    queueDesktopConfirmations(choices) {
      desktopConfirmations.splice(0, desktopConfirmations.length, ...choices)
    },

    takeDesktopConfirmation() {
      return desktopConfirmations.shift()
    },

    seedPasswordFallbackWorkspace(sourcePath, outputPath) {
      compressionStore.prepareQuickPacks()
      taskStore.tasks.splice(0)
      const draft = compressionStore.addTemplateDraft(
        [{
          name: sourcePath.split(/[\\/]/).pop() || 'password-fallback.txt',
          path: sourcePath,
          size: 1,
          type: 'file',
          isDirectory: false,
        }],
        'Desktop E2E 密码格式回退',
        {
          ...compressionStore.globalSettings,
          format: 'tar',
          password: 'desktop-e2e-password',
          filename: 'password-fallback',
        },
      )
      if (!draft) throw new Error('Unable to seed the password fallback workspace')
      const group = compressionStore.groups.find(item => item.id === draft.id)
      if (!group) throw new Error('Password fallback draft group was not created')
      group.outputPath = outputPath
      return draft.id
    },

    async seedRarRecoveryDraft(sourcePath, outputPath, settings) {
      const info = await invoke<{size:number}>('get_file_info', {path:sourcePath})
      compressionStore.groups = []
      compressionStore.selectedFiles = [{path:sourcePath,name:sourcePath.split(/[\\/]/).pop() || sourcePath,size:info.size,type:'file',isDirectory:false,expanded:true,outputPath,
        settings:{...compressionStore.globalSettings,format:'rar',rarRecoveryPercent:5,password:'',...settings}}]
    },
    compressionWorkspaceAuditState() {
      const pendingGroups = compressionStore.groups.filter(group => !group.taskId)
      return {
        taskCount: taskStore.tasks.length,
        pendingGroupCount: pendingGroups.length,
        groupFormats: pendingGroups.map(group =>
          compressionStore.getEffectiveSettings(group.settings).format,
        ),
        outputPaths: pendingGroups.map(group => group.outputPath || ''),
      }
    },

    showAvailableUpdate() {
      updateStore.$patch({
        status: 'available',
        manifest: {
          version: '99.0.0-e2e',
          date: '2026-07-27',
          body: 'Desktop lifecycle update blocking fixture.',
        } as UpdateManifest,
        errorMessage: '',
        dialogVisible: true,
      })
    },

    async exerciseUpdater(action) {
      if(action==='gold-theme'){useAppStore().theme='obsidian';return}
      if(action==='legacy-check')return invoke('desktop_e2e_legacy_update_check')
      if(action==='legacy-start'){await updateStore.initialize();updateStore.$patch({status:'installing',manifest:{version:'99.0.0',date:'',body:''},dialogVisible:true,downloadedBytes:0,totalBytes:null,installPhase:'preparing',errorMessage:''});return emit(TauriEvent.INSTALL_UPDATE)}
      if(action==='check')return updateStore.checkForUpdates(true)
      if(action==='start'){void updateStore.install(0);return}
      if(action==='duplicate-install'||action==='native-check'){try{await invoke(action==='native-check'?'check_app_update':'install_app_update',{expectedVersion:'99.0.0'});return{accepted:true}}catch(e){return{error:String(e)}}}
      return{status:updateStore.status,phase:updateStore.installPhase,bytes:updateStore.downloadedBytes,total:updateStore.totalBytes,percent:updateStore.downloadPercent,error:updateStore.errorMessage}
    },

    // UI fixtures use the real Tauri event transport without starting an installer.
    async previewUpdateDownload(chunkLength, contentLength, reset = false) {
      await updateStore.initialize()
      if (reset) updateStore.$patch({ status: 'installing', manifest: { version: '99.0.0-e2e', date: '', body: '' }, dialogVisible: true, downloadedBytes: 0, totalBytes: null, installPhase: 'preparing', errorMessage: '' })
      await emit(TauriEvent.DOWNLOAD_PROGRESS, { chunkLength, contentLength })
    },
    async previewUpdateStatus(status) {
      if (status === 'RESET') { updateStore.$patch({ status: 'idle', manifest: null, dialogVisible: false }); return }
      await emit(TauriEvent.STATUS_UPDATE, { status, error: status === 'ERROR' ? '下载中断，请重试' : undefined })
    },

    seedResponsiveWorkspace(type, state, typical = false) {
      const taskId = `responsive-${type}`
      const longSourcePath = typical ? `C:\\用户资料\\项目资料${type === 'decompression' ? '.zip' : ''}` : `C:\\Users\\ResponsiveFixture\\Documents\\${'deep-folder\\'.repeat(8)}source-file-with-a-very-long-name.bin`
      const longOutputPath = typical ? `C:\\用户资料\\输出\\项目资料${type === 'compression' ? '.zip' : ''}` : `C:\\Users\\ResponsiveFixture\\Archives\\${'nested-output\\'.repeat(6)}responsive-output.${type === 'compression' ? 'zip' : 'folder'}`

      taskStore.tasks = []
      compressionStore.prepareQuickPacks()
      taskStore.addTask({
        id: taskId,
        name: typical ? '项目资料.zip' : type === 'compression' ? 'responsive-output.zip' : 'responsive-input.7z',
        type,
        sourceFiles: [longSourcePath],
        outputPath: longOutputPath,
        format: typical || type === 'compression' ? 'zip' : '7z',
        compressionOptions: type === 'compression'
          ? { format: 'zip', level: 6, preserve_paths: true }
          : undefined,
      })
      const task = taskStore.tasks.find(item => item.id === taskId)!
      taskStore.updateTaskStatus(taskId, 'completed')
      task.progress = 100
      task.stage = 'Finalizing'
      task.currentFile = typical ? 'C:\\用户资料\\项目资料\\设计稿\\首页.png' : longSourcePath
      task.resourcePreflight = {
        operation: type,
        outputPath: longOutputPath,
        probePath: 'C:\\',
        mountPoint: 'C:\\',
        fileSystem: 'NTFS',
        location: 'local',
        medium: 'ssd',
        totalBytes: 512 * 1024 * 1024 * 1024,
        availableBytes: 106 * 1024 * 1024 * 1024,
        estimatedOutputBytes: 780 * 1024 * 1024,
        requiredBytes: 908 * 1024 * 1024,
        reserveBytes: 128 * 1024 * 1024,
        estimateSource: type === 'compression' ? 'provided_estimate' : 'archive_metadata',
        estimateReliable: true,
        status: 'ready',
        canStart: true,
        summary: '目标盘空间满足当前估算；运行时仍会持续执行事务与容量检查。',
        warnings: [],
      }
      task.logs = Array.from({ length: 18 }, (_, index) => ({
        task_id: taskId,
        timestamp: new Date(Date.now() + index * 1000).toISOString(),
        message: typical ? ['已读取项目资料，开始处理文件。', `正在${type === 'compression' ? '压缩' : '解压'}：设计稿/首页.png`, '已处理：项目说明.md', `当前输出：${longOutputPath}`, `已写入 453 MB，${state === 'completed' ? '任务已完成。' : '任务继续进行中。'}`][index % 5] : `${index + 1}: ${longSourcePath} -> ${longOutputPath}`,
        severity: index === 17 && (!typical || state === 'completed') ? 'success' as const : 'info' as const,
      }))

      if (state) {
        task.status = state === 'completed' ? 'completed' : type === 'compression' ? 'compressing' : 'extracting'
        task.stage = state === 'completed' ? 'Finalizing' : type === 'compression' ? undefined : 'Extracting'
        task.progress = state === 'completed' ? 100 : 46
        task.processedBytes = 480 * 1024 * 1024
        task.totalBytes = 1024 * 1024 * 1024
        task.outputBytes = 453 * 1024 * 1024
        if (type === 'compression' && state === 'completed') {
          task.archiveOutput = {
            primaryPath: longOutputPath,
            totalBytes: task.outputBytes,
            split: false,
            files: [{ path: longOutputPath, bytes: task.outputBytes }],
          }
        }
        if (type === 'decompression' && state === 'running' && !typical) {
          task.currentPassword = '正在尝试的长密码'.repeat(12)
          task.passwordAttemptCurrent = 4
          task.passwordAttemptTotal = 20
        }
      }

      if (type === 'compression') {
        compressionStore.addFile({
          name: typical ? '项目资料' : 'source-file-with-a-very-long-name.bin',
          path: longSourcePath,
          size: 4096,
          type: 'file',
          isDirectory: typical,
        })
        const file = compressionStore.selectedFiles[0]
        file.expanded = true
        compressionStore.bindJobTask(
          longSourcePath,
          taskId,
          { ...compressionStore.globalSettings, filename: typical ? '项目资料' : 'responsive-output' },
          longOutputPath,
        )
      }

      return taskId
    },

    async setCloseToTray(enabled) {
      await invoke('set_close_to_tray', { enabled })
    },

    setAutoStart: (enable) => invoke<boolean>('set_auto_start', { enable }),
    checkAutoStart: () => invoke<boolean>('check_auto_start'),

    requestAppExit() {
      void invoke('exit_app')
    },

    hideWindow: (markerPath) => invoke('desktop_e2e_hide_window', { markerPath }),
    isWindowVisible: () => appWindow.isVisible(),
    desktopBehaviorState: () => invoke('desktop_e2e_get_behavior_state'),
    requestExitConfirmation: () => invoke('desktop_e2e_request_exit_confirmation'),

    async createTaskTemplateAuditProfile() {
      compressionStore.prepareQuickPacks()
      taskStore.tasks.splice(0)
      await syncActiveState()
      const name = `Desktop E2E 任务模板 ${Date.now()}`
      const id = await invoke<string>('create_compression_profile', {
        profile: {
          name,
          icon: '📦',
          description: '真实桌面任务模板安全门禁',
          config: {
            format: '7z',
            level: 7,
            password: 'desktop-e2e-secret-must-not-export',
            splitArchive: false,
            splitSize: null,
            keepStructure: true,
            deleteAfter: true,
            verifyAfter: true,
            createSolidArchive: true,
            filenameTemplate: '{name}-{date}',
            extraParams: { unsafe: 'must-not-export' },
          },
          autoApply: {
            enabled: false,
            mode: 'pattern',
            file_patterns: ['*.log'],
            exclude_patterns: ['*.tmp'],
            size_range: null,
          },
        },
      })
      return { id, name }
    },

    async taskTemplateAuditState(sourceProfileId, profileName) {
      const profiles = await invoke<any[]>('get_compression_profiles')
      const importedProfiles = profiles
        .filter(profile => profile.id !== sourceProfileId && profile.name === profileName)
        .map(profile => ({
          password: profile.config.password ?? null,
          deleteAfter: profile.config.delete_after ?? false,
          autoApplyEnabled: profile.auto_apply?.enabled ?? false,
          passwordStrategy: profile.password_strategy,
          extraParams: profile.config.extra_params ?? {},
        }))
      const draftGroups = compressionStore.groups
        .filter(group => group.id.startsWith('template-draft-'))
        .map(group => ({
          fileCount: group.files.length,
          password: group.settings?.password ?? '',
          deleteAfter: group.settings?.deleteAfter ?? false,
          taskId: group.taskId ?? null,
        }))
      return {
        importedProfiles,
        draftGroups,
        taskCount: taskStore.tasks.length,
        activeTaskCount: taskStore.activeTaskCount,
        autoStartRequested: compressionStore.autoStartRequested,
      }
    },

    clearCompressionWorkspace() {
      compressionStore.prepareQuickPacks()
    },

    queueTaskTemplateDialogSelections(selections) {
      taskTemplateDialogSelections.splice(0, taskTemplateDialogSelections.length, ...selections)
    },

    takeTaskTemplateDialogSelection() {
      return taskTemplateDialogSelections.shift()
    },

    taskTemplateDialogQueueLength() {
      return taskTemplateDialogSelections.length
    },

    queueDesktopDialogSelections(selections) {
      taskTemplateDialogSelections.splice(0, taskTemplateDialogSelections.length, ...selections)
    },

    takeDesktopDialogSelection() {
      return taskTemplateDialogSelections.shift()
    },

    async watchFolderAuditState(profileId) {
      const [registrations, pendingBatches] = await Promise.all([
        invoke<WatchFolderRegistration[]>('list_task_template_watch_folders'),
        invoke<WatchFolderDraftBatch[]>('list_pending_task_template_watch_batches'),
      ])
      const draftGroups = compressionStore.groups
        .filter(group => group.name.endsWith('· 监控草稿'))
        .map(group => ({
          files: group.files.map(file => file.path),
          password: group.settings?.password ?? '',
          deleteAfter: group.settings?.deleteAfter ?? false,
          taskId: group.taskId ?? null,
        }))
      return {
        registrations: registrations.filter(item => item.profileId === profileId),
        pendingBatches: pendingBatches.filter(item => item.profileId === profileId),
        draftGroups,
        taskCount: taskStore.tasks.length,
        activeTaskCount: taskStore.activeTaskCount,
        autoStartRequested: compressionStore.autoStartRequested,
      }
    },

    resourcePreflightAuditState(type) {
      return {
        tasks: taskStore.tasksFor(type).map(task => ({
          id: task.id,
          status: task.status,
          outputPath: task.outputPath,
          report: task.resourcePreflight
            ? { ...task.resourcePreflight, warnings: [...task.resourcePreflight.warnings] }
            : null,
          logMessages: task.logs.map(log => log.message),
        })),
      }
    },

    async seedBlockedResourcePreflight(archivePath, outputPath) {
      const report = await invoke<ResourcePreflightReport>('preflight_operation_resources', {
        operation: 'decompression',
        outputPath,
        sourcePaths: [archivePath],
        password: null,
        estimatedOutputBytes: Number.MAX_SAFE_INTEGER,
        estimateReliable: true,
      })
      if (report.canStart || report.status !== 'blocked') {
        throw new Error(`Reliable oversized estimate was not blocked: ${JSON.stringify(report)}`)
      }

      const taskId = `desktop-e2e-resource-blocked-${Date.now()}`
      addArchiveTask(taskId, 'decompression', archivePath, outputPath)
      const task = taskStore.tasks.find(item => item.id === taskId)!
      attachResourcePreflight(task, report)
      task.error = report.summary
      taskStore.updateTaskStatus(taskId, 'failed')
      await syncActiveState()
      return { taskId, report }
    },
  }

  window.__LONG_DECOMPRESS_DESKTOP_E2E__ = bridge
  return () => {
    delete window.__LONG_DECOMPRESS_DESKTOP_E2E__
  }
}
