import { defineStore } from 'pinia'
import type { ZipPasswordEncoding } from '@/types/zipPassword'
import { ref, computed } from 'vue'
import { listen } from '@tauri-apps/api/event'
import { invoke } from '@tauri-apps/api/tauri'
import type { ResourcePreflightReport } from '@/types/resourcePreflight'
import { createMeasuredTaskMetricsV1, type DeliveryCounts, type TaskMetrics, type WorkloadKind } from '@/types/taskMetrics'
import { createTaskHistoryRecord, type TaskHistoryRecord } from '@/types/taskHistory'
import type { ExecutionConfigV1 } from '@/types/executionConfig'
import { normalizeProgressPercent } from '@/utils/progress'

export type TaskStatus = 'pending' | 'preparing' | 'running' | 'compressing' | 'extracting' | 'finalizing' | 'paused' | 'cancelling' | 'completed' | 'failed' | 'cancelled'
export type LogSeverity = 'info' | 'warning' | 'error' | 'success'
export type TaskType = 'compression' | 'decompression'

export interface TaskLog {
  task_id: string
  timestamp: string
  message: string
  severity: LogSeverity
}

export interface ConflictInfo {
  outputDirectory?: string
  protectedInput?: boolean
  destIsDir?: boolean
  taskId: string
  fileName: string
  sourcePath: string
  destPath: string
  sourceSize: number
  destSize: number
  sourceModified: number
  destModified: number
}

export const canConfigureTask = (task: Task) =>
  task.status === 'pending' && !task.conflicts.length && !task.conflictResolutionPending

export interface Task {
  id: string
  /** Stable recovery identity. History always uses the current execution id. */
  draftId?: string
  name: string
  sourceIssue?: string
  missingSourceIndexes?: number[]
  draftPasswordRequired?: boolean
  /** Original failed task; persisted on the new task only. */
  retryOfTaskId?: string
  executionConfig?: ExecutionConfigV1
  /** Session-only duplicate submission guard on the original task. */
  retryDraftId?: string
  supersededByTaskId?: string
  passwordRetryBusy?: boolean
  type: TaskType
  /** Missing on pre-B00 tasks and interpreted as archive for compatibility. */
  workloadKind?: WorkloadKind
  /** Only measured values are persisted; never synthesize progress or quality. */
  metrics?: TaskMetrics
  status: TaskStatus
  progress: number
  startTime?: Date
  endTime?: Date
  pausedAt?: Date
  pausedDurationMs?: number
  error?: string
  logs: TaskLog[]
  sourceFiles: string[]
  outputPath: string
  archiveOutput?: import('@/types/archiveOutput').PublishedArchiveOutput
  /** Command owner settles conversion only after final publication. */
  conversionPublishing?: boolean
  format?: string
  conflicts: ConflictInfo[]
  /** Session-only staged publication choices; not persisted in task history. */
  conflictSelections?: Array<{ destPath: string; action: 'overwrite' | 'skip' | 'rename'; conflict: ConflictInfo }>
  conflictResolutionPending?: boolean
  extractToSubfolder?: boolean
  recycleSourceAfterExtract?: boolean
  configurationMode?: 'global' | 'individual'
  pausedFromStatus?: TaskStatus
  fileFilter?: string
  zpaqSnapshot?: import('@/types/zpaqSnapshot').ZpaqSnapshot
  zpaqCatalogId?: string
  zpaqRetrieval?: import('@/types/zpaqRetrieval').ZpaqRetrievalSelection
  readerSelection?: import('@/types/archiveReading').ReaderSelection
  comparisonSelection?: import('@/types/sourceComparison').ComparisonSelection
  selectedEntries?: string[]
  librarySourceId?: string
  libraryRevision?: string
  libraryKeepStructure?: boolean
  libraryConflictPolicy?: 'rename' | 'skip'
  // 增强字段 [FE-INT-001]
  stage?: 'Pre-checking' | 'Extracting' | 'Splitting' | 'Verifying' | 'Finalizing' | 'password-attempt' | 'Probing' | 'Encoding' | 'Transforming' | 'Validating' | 'Publishing' | 'still-encoding'
  currentFile?: string
  currentPassword?: string
  passwordAttemptCurrent?: number
  passwordAttemptTotal?: number
  speed?: string
  processedBytes?: number
  totalBytes?: number
  /** Source transfer facts retained when live progress switches to volume copying. */
  compressionSourceProgress?: { processedBytes: number; totalBytes: number }
  outputBytes?: number
  outputBytesEstimated?: boolean
  etaSeconds?: number
  currentTimeMs?: number
  speedMultiple?: number
  outputToInputRatio?: number
  heartbeatSecondsSinceProgress?: number
  heartbeatAt?: string
  // 密码相关
  zipPasswordEncoding?: ZipPasswordEncoding
  zipNameChoice?: import('@/types/zipNames').ZipNameChoice
  zstdDictionaryPath?: string
  zstdAdditionalDictionaries?: string[]
  zstdDictionaryRequired?: boolean
  password?: string
  passwordRequired?: boolean
  retryPasswordEdited?: boolean
  compressionOptions?: {
    fast_pack?: boolean
    zip_password_encoding?: ZipPasswordEncoding
    seven_zip_filter?: 'none' | 'delta' | 'bcj_x86' | 'bcj_arm32' | 'bcj_arm_thumb' | 'bcj_arm64' | 'bcj_riscv'; seven_zip_delta_distance?: number; seven_zip_method?: 'lzma2' | 'lzma' | 'bzip2' | 'deflate' | 'ppmd' | 'copy'
    zip_method?: 'deflate' | 'zstd' | 'bzip2' | 'ppmd' | 'lzma' | 'store'
    zip_encryption?: 'aes256' | 'zipcrypto'
    zip_split_mode?: 'numeric' | 'standard'
    format?: string
    level: number
    password?: string
    split_size?: number | null
    create_solid_archive?: boolean
    encrypt_filenames?: boolean
    rar_recovery_percent?: number
    rar_recovery_volumes?: number
    preserve_paths?: boolean
    delete_after?: boolean
    verify_after?: boolean
    allow_insecure_password_cli?: boolean
  }
  resourcePreflight?: ResourcePreflightReport
  historySaving?: boolean
  historySaveError?: string
}

export const useTaskStore = defineStore('task', () => {
  const tasks = ref<Task[]>([])
  const recoveryTaskId = ref<string | null>(null)
  const activeTaskCount = computed(() => tasks.value.filter(t => !['completed', 'failed', 'cancelled'].includes(t.status)).length)
  const tasksFor = (type: TaskType) => tasks.value.filter(task => task.type === type)
  let listenerInitialization: Promise<void> | null = null
  const historyPersistence = new Map<string, Promise<boolean>>()
  // Session-only, deliberately absent from history, drafts and IPC logs.
  type Observation = { revision: string; parts: string[] }
  const observations = new Map<string, Promise<Observation | { error: string } | undefined>>()
  const queuedInputs = async (taskId: string) => {
    const pending = tasks.value.filter(t => !['failed', 'cancelled', 'completed'].includes(t.status))
    const snapshots = await Promise.all(pending.map(t => observations.get(t.id)))
    const own = snapshots[pending.findIndex(t => t.id === taskId)]
    if (own && 'error' in own) throw new Error(own.error)
    const paths = new Set<string>()
    pending.forEach((task, index) => {
      if (task.id === taskId) return
      const entry = snapshots[index]
      for (const path of entry && 'parts' in entry ? entry.parts : task.sourceFiles) paths.add(path)
    })
    return { revision: own?.revision, paths: [...paths] }
  }
  const missingFailureReason = '任务失败：执行流程未返回具体错误原因'

  // Recovery operations also have terminal records, without a live queue task.
  // Let the caller retain the same record on failure for a write-only retry.
  const saveHistoryRecord = (record: TaskHistoryRecord) => invoke('save_task_history', { record })

  const persistTerminalHistory = (task: Task) => {
    const historyRecord = createTaskHistoryRecord(task)
    const previous = historyPersistence.get(task.id)
    task.historySaving = true
    const save = () => saveHistoryRecord(historyRecord)
    const pending = (previous ? previous.then(save) : save())
      .then(() => {
        if (historyPersistence.get(task.id) === pending) task.historySaveError = undefined
        return true
      })
      .catch((error) => {
        console.warn('Failed to persist task history:', error)
        if (historyPersistence.get(task.id) === pending) {
          task.historySaveError = '历史记录保存失败，请重试保存；任务执行结果不受影响。'
        }
        return false
      })
      .finally(() => {
        if (historyPersistence.get(task.id) === pending) task.historySaving = false
      })
    historyPersistence.set(task.id, pending)
  }

  const setFinalFailureReason = (task: Task, reason?: unknown) => {
    const normalized = String(reason ?? '').trim() || missingFailureReason
    task.error = normalized
    task.logs = task.logs.filter(log => !log.message.startsWith('最终失败原因：'))
    task.logs.push({
      task_id: task.id,
      message: `最终失败原因：${normalized}`,
      severity: 'error',
      timestamp: new Date().toISOString(),
    })
  }

  // 初始化监听器
  const initListeners = () => {
    if (listenerInitialization) return listenerInitialization

    listenerInitialization = (async () => {
    await listen<TaskLog>('task-log', (event) => {
      const { task_id, message, severity, timestamp } = event.payload
      const task = tasks.value.find(t => t.id === task_id)
      if (task) {
        task.logs.push({
          task_id,
          message,
          severity: severity.toLowerCase() as LogSeverity,
          timestamp
        })
      }
    })

    await listen<{ 
      task_id: string, 
      progress: number,
      stage?: string,
      current_file?: string,
      current_password?: string,
      speed?: string | null,
      processed_bytes?: number,
      total_bytes?: number,
      eta_seconds?: number | null,
      output_bytes?: number,
      output_bytes_estimated?: boolean,
      password_attempt_current?: number,
      password_attempt_total?: number,
      current_time_ms?: number,
      speed_multiple?: number,
      output_to_input_ratio?: number,
      heartbeat_seconds_since_progress?: number,
      heartbeat_at?: string,
    }>('task-progress', (event) => {
      const {
        task_id, progress, stage, current_file, current_password, speed,
        processed_bytes, total_bytes, eta_seconds,
        output_bytes, output_bytes_estimated,
        password_attempt_current, password_attempt_total,
        current_time_ms, speed_multiple, output_to_input_ratio,
        heartbeat_seconds_since_progress, heartbeat_at,
      } = event.payload
      const task = tasks.value.find(t => t.id === task_id)
      if (task) {
        // Terminal results and their persisted metrics must not be rewritten by
        // progress events queued before completion, failure or cancellation.
        if (['completed', 'failed', 'cancelled'].includes(task.status)) return
        const isPasswordAttempt = stage === 'password-attempt'
        if (!task.conversionPublishing && stage === 'Splitting' && task.stage !== 'Splitting') {
          if (task.type === 'compression' && !task.compressionSourceProgress) {
            task.compressionSourceProgress = {
              processedBytes: task.processedBytes ?? 0,
              totalBytes: task.totalBytes ?? task.processedBytes ?? 0,
            }
          }
          task.processedBytes = 0
          task.totalBytes = 0
          task.outputBytes = 0
          task.speed = undefined
          task.etaSeconds = undefined
        }
        // Candidate count is not decompression progress. Keep this defensive
        // frontend guard even though the backend also emits zero for this stage.
        task.progress = task.conversionPublishing ? 99 : isPasswordAttempt ? 0 : normalizeProgressPercent(progress)
        task.stage = task.conversionPublishing ? 'Finalizing' : stage !== undefined
          ? stage as any
          : task.status === 'extracting'
            ? 'Extracting'
            : task.stage
        task.currentFile = task.conversionPublishing ? task.outputPath : current_file
        task.currentPassword = current_password
        task.passwordAttemptCurrent = password_attempt_current
        task.passwordAttemptTotal = password_attempt_total
        if (isPasswordAttempt) {
          task.currentFile = undefined
          task.speed = undefined
          task.etaSeconds = undefined
          task.processedBytes = 0
          task.totalBytes = 0
        }
        if (speed !== undefined) task.speed = task.status === 'paused' ? undefined : speed ?? undefined
        // Stage-only completion events use zero byte fields. Do not let those
        // erase real transfer totals already emitted by the archive engine.
        if (processed_bytes !== undefined && (processed_bytes > 0 || !task.processedBytes)) {
          task.processedBytes = processed_bytes
        }
        if (total_bytes !== undefined && (total_bytes > 0 || !task.totalBytes)) {
          task.totalBytes = total_bytes
        }
        if (output_bytes !== undefined && (output_bytes > 0 || task.outputBytes === undefined)) {
          task.outputBytes = output_bytes
        }
        if (output_bytes_estimated !== undefined) {
          task.outputBytesEstimated = output_bytes_estimated
        }
        if (eta_seconds !== undefined) task.etaSeconds = task.status === 'paused' ? undefined : eta_seconds ?? undefined
        if (current_time_ms !== undefined) task.currentTimeMs = current_time_ms
        if (speed_multiple !== undefined) task.speedMultiple = speed_multiple
        if (output_to_input_ratio !== undefined) task.outputToInputRatio = output_to_input_ratio
        if (heartbeat_seconds_since_progress !== undefined) {
          task.heartbeatSecondsSinceProgress = heartbeat_seconds_since_progress
          task.heartbeatAt = heartbeat_at
        } else if (stage !== 'still-encoding') {
          task.heartbeatSecondsSinceProgress = undefined
          task.heartbeatAt = undefined
        }

        // Progress reaching 100% only means the engine finished transferring data.
        // Final rename, integrity checks and optional cleanup may still fail, so the
        // command owner is the only place allowed to mark a task completed.
      }
    })

    await listen<{ taskId: string, format: string }>('archive-format-detected', (event) => {
      const task = tasks.value.find(item => item.id === event.payload.taskId)
      if (task) task.format = event.payload.format
    })

    // 监听密码需求事件 - 后端检测到加密文件但密码为空时发送
    await listen<{
      task_id: string
      file_path: string
      file_name: string
      format: string
    }>('password-required', (event) => {
      const { task_id, file_path, file_name, format } = event.payload
      const task = tasks.value.find(t => t.id === task_id)
      if (task) {
        task.passwordRequired = true
        task.status = 'pending'
        task.logs.push({
          task_id,
          message: `需要密码: ${file_name} (${format})`,
          severity: 'warning',
          timestamp: new Date().toISOString()
        })
      }
    })

    await listen<{taskId: string; inputBytes: number; outputBytes: number; delivery: DeliveryCounts}>('extraction-delivered', ({payload}) => {
      const task = tasks.value.find(item => item.id === payload.taskId)
      if (!task || task.type !== 'decompression' || ['failed','cancelled'].includes(task.status)) return
      task.metrics = { ...createMeasuredTaskMetricsV1(payload.inputBytes, payload.outputBytes), delivery: payload.delivery }
      if (task.status === 'completed') persistTerminalHistory(task)
    })

    // 监听冲突事件
    await listen<ConflictInfo>('file-conflict', (event) => {
      const conflict = event.payload
      const task = tasks.value.find(t => t.id === conflict.taskId)
      if (task && !['completed', 'cancelled', 'failed', 'cancelling'].includes(task.status)) {
        task.conflicts.push(conflict)
      }
    })

    await listen('shortcut_pause_resume_task', () => {
      const paused = tasks.value.find(task =>
        task.status === 'paused' && (!task.workloadKind || task.workloadKind === 'archive')
      )
      if (paused) {
        void resumeTask(paused.id)
        return
      }
      const active = tasks.value.find(task =>
        (!task.workloadKind || task.workloadKind === 'archive')
          && ['preparing', 'running', 'compressing', 'extracting', 'finalizing'].includes(task.status)
      )
      if (active) void pauseTask(active.id)
    })

    await listen('shortcut_cancel_task', () => {
      const active = tasks.value.find(task =>
        ['preparing', 'running', 'compressing', 'extracting', 'finalizing', 'paused'].includes(task.status)
      )
      if (active) void cancelTask(active.id)
    })
    })().catch((error) => {
      listenerInitialization = null
      throw error
    })

    return listenerInitialization
  }

  const observeSource = (task: Task) => {
    observations.delete(task.id)
    // Comparison folders are copied by comparison_retrieve. It rechecks the
    // folder revision before staging and publishing. The archive observer
    // requires a regular file and would reject every valid folder here.
    if (task.comparisonSelection?.source.kind === 'directory') return
    if (task.type === 'decompression' && task.sourceFiles[0] && '__TAURI_IPC__' in window) {
      observations.set(task.id, invoke<Observation>('observe_queued_archive', { filePath: task.sourceFiles[0] })
        .catch(error => ({ error: String(error) })))
    }
  }

  const replaceExtractionSource = (task: Task, index: number, path: string) => {
    if (task.type !== 'decompression' || !canConfigureTask(task) || !task.sourceFiles[index]) return
    if (task.sourceFiles[index] !== path) {
      delete task.zstdDictionaryPath
      delete task.zstdAdditionalDictionaries
      delete task.zstdDictionaryRequired
      if (task.executionConfig?.kind === 'archive-extraction') delete task.executionConfig.zstdDictionaryRequired
    }
    task.sourceFiles[index] = path
    const remaining = task.missingSourceIndexes?.filter(missing => missing !== index)
    task.missingSourceIndexes = remaining?.length ? remaining : undefined
    if (!task.missingSourceIndexes) task.sourceIssue = undefined
    if (index === 0) {
      task.name = path.split(/[\\/]/).pop() || path
      task.format = undefined
      observeSource(task)
    }
  }

  const addTask = (task: Omit<Task, 'logs' | 'progress' | 'status' | 'conflicts'>) => {
    const newTask: Task = {
      ...task,
      status: 'pending',
      progress: 0,
      logs: [],
      conflicts: []
    }
    if (task.zstdDictionaryPath) newTask.zstdDictionaryRequired = true
    tasks.value.push(newTask)
    observeSource(newTask)
    return newTask.id
  }

  // Conversion, ZIP editing and compression rows still reference their original
  // task. Only extraction owns replaceable queue rows. Media keeps attempt details.
  const retireFailures = async (task: Task) => {
    if (task.type === 'compression' && (!task.workloadKind || task.workloadKind === 'archive')) return
    let parentId = task.retryOfTaskId
    while (parentId) {
      const previous = tasks.value.find(item => item.id === parentId)
      if (!previous || previous.status !== 'failed' || previous.type !== task.type ||
          (task.status === 'failed' && previous.retryDraftId !== task.id) ||
          (previous.workloadKind || 'archive') !== (task.workloadKind || 'archive')) return
      if (!await waitForHistoryPersistence(previous.id) || previous.historySaveError || previous.historySaving) return
      if (!tasks.value.includes(previous) || previous.status !== 'failed' || previous.conflictResolutionPending) return
      parentId = previous.retryOfTaskId
      previous.password = undefined
      previous.currentPassword = undefined
      if (previous.workloadKind && previous.workloadKind !== 'archive') {
        // Media workspaces retain the original attempt for details.
        previous.supersededByTaskId = task.id
      } else {
        removeTask(previous.id)
      }
    }
  }

  const updateTaskStatus = (taskId: string, status: TaskStatus) => {
    const task = tasks.value.find(t => t.id === taskId)
    if (task) {
      const terminalStatuses: TaskStatus[] = ['completed', 'failed', 'cancelled']
      if (task.status === status
        || (terminalStatuses.includes(task.status) && terminalStatuses.includes(status))) return
      if (status === 'failed') setFinalFailureReason(task, task.error)
      if (task.pausedAt && status !== 'paused') {
        task.pausedDurationMs = (task.pausedDurationMs || 0) + Math.max(0, Date.now() - task.pausedAt.getTime())
        task.pausedAt = undefined
      }
      task.status = status
      if (status === 'completed') task.progress = 100
      if (['preparing', 'running', 'compressing', 'extracting', 'finalizing'].includes(status) && !task.startTime) {
        task.startTime = new Date()
      }
      if (terminalStatuses.includes(status)) {
        if (status !== 'failed') task.conflicts = []
        task.conflictSelections = undefined
        observations.delete(taskId)
        delete task.zstdDictionaryPath
        delete task.zstdAdditionalDictionaries
        task.pausedFromStatus = undefined
        task.endTime = new Date()
        task.speed = undefined
        task.etaSeconds = undefined
        persistTerminalHistory(task)
        task.retryPasswordEdited = false
        if (task.retryOfTaskId && (status === 'completed' ||
          (status === 'failed' && task.type === 'decompression' && (!task.workloadKind || task.workloadKind === 'archive')))) {
          void retireFailures(task)
        }
      }
    }
  }

  const failTask = (taskId: string, reason?: unknown) => {
    const task = tasks.value.find(item => item.id === taskId)
    if (!task || ['completed', 'cancelled'].includes(task.status)) return
    setFinalFailureReason(task, reason)
    if (task.status === 'failed') {
      task.endTime ||= new Date()
      persistTerminalHistory(task)
      return
    }
    updateTaskStatus(taskId, 'failed')
  }

  const waitForHistoryPersistence = (taskId: string) => historyPersistence.get(taskId) || Promise.resolve(true)

  const retryHistoryPersistence = (taskId: string) => {
    const task = tasks.value.find(item => item.id === taskId)
    if (!task || !['completed', 'failed', 'cancelled'].includes(task.status)) return Promise.resolve(false)
    if (!task.historySaving) persistTerminalHistory(task)
    return waitForHistoryPersistence(taskId)
  }

  const removeTask = (taskId: string) => {
    const index = tasks.value.findIndex(t => t.id === taskId)
    if (index !== -1 && (tasks.value[index].historySaving || tasks.value[index].historySaveError
      || (tasks.value[index].status === 'pending' && tasks.value[index].conflicts.length)
      || tasks.value[index].conflictResolutionPending)) return
    if (index !== -1) {
      const parentId = tasks.value[index].retryOfTaskId
      const parent = parentId && tasks.value.find(task => task.id === parentId)
      if (parent && parent.retryDraftId === taskId) parent.retryDraftId = undefined
      tasks.value.splice(index, 1)
      observations.delete(taskId)
      historyPersistence.delete(taskId)
    }
  }

  const cancelTask = async (taskId: string) => {
    const task = tasks.value.find(item => item.id === taskId)
    if (!task || ['completed', 'failed', 'cancelled', 'cancelling'].includes(task.status)) {
      return false
    }
    if (task.conflictResolutionPending) return false
    // A waiting extraction still owns unpublished files, even after its
    // worker exited. Only a genuinely unstarted task can stop locally.
    if (task.status === 'pending' && !task.conflicts.length) {
      updateTaskStatus(taskId, 'cancelled')
      return true
    }
    const previousStatus = task.status
    updateTaskStatus(taskId, 'cancelling')
    try {
      if (task.conflicts.length) {
        await invoke('cancel_tasks_and_wait', { taskIds: [taskId] })
        task.error = undefined
      } else await invoke('cancel_compression', { taskId })
      // These owners settle from the original command: cancellation can reach
      // the backend after an output was already published.
      if (!['archive-conversion', 'archive-edit', 'image-compression', 'video-compression', 'pdf-optimization'].includes(task.executionConfig?.kind || '')) {
        updateTaskStatus(taskId, 'cancelled')
      }
      return true
    } catch (e) {
      console.error('Failed to cancel task:', e)
      if (!['completed', 'failed', 'cancelled'].includes(task.status)) updateTaskStatus(taskId, previousStatus)
      if (task.conflicts.length) task.error = String(e)
      // 将错误信息记录到任务的日志中
      if (task) {
        task.logs.push({
          task_id: taskId,
          message: `Cancel failed: ${e}`,
          severity: 'error',
          timestamp: new Date().toISOString()
        })
      }
      return false
    }
  }

  const pauseTask = async (taskId: string) => {
    const task = tasks.value.find(item => item.id === taskId)
    if (!task || (task.workloadKind && task.workloadKind !== 'archive') || task.status === 'paused'
      || !['preparing', 'running', 'compressing', 'extracting', 'finalizing'].includes(task.status)) {
      return false
    }
    const previousStatus = task.status
    try {
      const paused = await invoke<boolean>('pause_archive_task', { taskId })
      if (paused === false) return false
      if (['completed', 'failed', 'cancelled', 'cancelling'].includes(task.status)) return false
      task.pausedFromStatus = previousStatus
      task.status = 'paused'
      task.pausedAt = new Date()
      task.speed = undefined
      task.etaSeconds = undefined
      return true
    } catch (error) {
      task.logs.push({ task_id: taskId, message: `Pause failed: ${error}`, severity: 'error', timestamp: new Date().toISOString() })
      return false
    }
  }

  const resumeTask = async (taskId: string) => {
    const task = tasks.value.find(item => item.id === taskId)
    if (!task || (task.workloadKind && task.workloadKind !== 'archive') || task.status !== 'paused') return false
    try {
      const resumed = await invoke<boolean>('resume_archive_task', { taskId })
      if (resumed === false) return false
      if (task.status !== 'paused') return false
      const fallback: TaskStatus = task.type === 'compression' ? 'compressing' : 'extracting'
      const status = task.pausedFromStatus && task.pausedFromStatus !== 'paused'
        ? task.pausedFromStatus
        : fallback
      updateTaskStatus(taskId, status)
      task.pausedFromStatus = undefined
      return true
    } catch (error) {
      task.logs.push({ task_id: taskId, message: `Resume failed: ${error}`, severity: 'error', timestamp: new Date().toISOString() })
      return false
    }
  }

  const clearFinishedTasks = (type?: TaskType, completedOnly = false) => {
    const removed = new Set<string>()
    const retainedTasks = tasks.value.filter(task => {
      const isFinished = task.status === 'completed' || !!task.supersededByTaskId || (!completedOnly && ['failed', 'cancelled'].includes(task.status))
      if (!isFinished || task.historySaving || task.historySaveError || (type !== undefined && task.type !== type)) return true
      removed.add(task.id)
      return false
    })
    const retainedTaskIds = new Set(retainedTasks.map(task => task.id))
    for (const task of retainedTasks) {
      if (task.retryDraftId && !retainedTaskIds.has(task.retryDraftId)) task.retryDraftId = undefined
    }
    for (const taskId of historyPersistence.keys()) {
      if (!retainedTaskIds.has(taskId)) historyPersistence.delete(taskId)
    }
    tasks.value = retainedTasks
    return removed
  }

  return {
    tasks, recoveryTaskId,
    activeTaskCount,
    tasksFor,
    initListeners,
    queuedInputs,
    addTask,
    replaceExtractionSource,
    updateTaskStatus,
    failTask,
    saveHistoryRecord,
    waitForHistoryPersistence,
    retryHistoryPersistence,
    removeTask,
    clearFinishedTasks,
    cancelTask,
    pauseTask,
    resumeTask
  }
})
