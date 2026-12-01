import { useMediaBatchSession, useMediaHistoryWarning } from './useMediaBatchSession'
import { useTauriCommands } from '@/composables/useTauriCommands'
import { useTaskStore, type Task, type TaskLog } from '@/stores/task'
import { createMeasuredTaskMetricsV1 } from '@/types/taskMetrics'
import { extractErrorMessage } from '@/utils'
import type {
  PublishedVideoOutput,
  VideoCompressionPlan,
  VideoCompressionSettings,
} from '@/types/video'

export interface VideoBatchSource {
  id: string
  retryOfTaskId?: string
  outputDirectory?: string
  name: string
  path: string
  plan: VideoCompressionPlan
  settings: VideoCompressionSettings
}

export interface VideoBatchResult {
  itemId: string
  taskId: string
  status: 'published' | 'failed' | 'cancelled'
  destination: string
  outcome?: PublishedVideoOutput
  error?: string
}

const terminalStatuses = new Set(['completed', 'failed', 'cancelled'])

const appendTaskLog = (task: Task, message: string, severity: TaskLog['severity']) => {
  task.logs.push({ task_id: task.id, timestamp: new Date().toISOString(), message, severity })
}

export const applyPublishedVideoToTask = (
  taskStore: ReturnType<typeof useTaskStore>,
  taskId: string,
  outcome: PublishedVideoOutput,
) => {
  const task = taskStore.tasks.find(candidate => candidate.id === taskId)
  if (!task || terminalStatuses.has(task.status)) return
  task.outputPath = outcome.path
  task.format = outcome.verified.container
  task.processedBytes = outcome.inputBytes
  task.totalBytes = outcome.inputBytes
  task.outputBytes = outcome.outputBytes
  task.outputBytesEstimated = false
  task.outputToInputRatio = outcome.inputBytes > 0 ? outcome.outputBytes / outcome.inputBytes : undefined
  task.metrics = createMeasuredTaskMetricsV1(outcome.inputBytes, outcome.outputBytes, {
    width: outcome.verified.visibleWidth,
    height: outcome.verified.visibleHeight,
    durationMs: outcome.verified.durationMs,
    videoCodec: outcome.verified.videoCodec,
    ...(outcome.verified.audioCodec ? { audioCodec: outcome.verified.audioCodec } : {}),
    container: outcome.verified.container,
  })
  task.progress = 100
  task.stage = undefined
  task.heartbeatSecondsSinceProgress = undefined
  task.heartbeatAt = undefined
  appendTaskLog(task, '视频输出已完整验证并原子发布', 'success')
  taskStore.updateTaskStatus(task.id, 'completed')
}

export const useVideoCompressionBatch = () => {
  const taskStore = useTaskStore()
  const commands = useTauriCommands()
  const session = useMediaBatchSession('video')
  const reportHistoryWarning = useMediaHistoryWarning('视频压缩')

  const runVideoBatch = async (
    sources: VideoBatchSource[],
    outputDirectory: string | null,
    preserveMarkOfWeb: boolean,
    onTaskRegistered?: (itemId: string, taskId: string) => void,
  ): Promise<VideoBatchResult[]> => {
    if (session.isRunning.value) throw new Error('已有视频任务正在运行')
    session.stopRequested = false
    session.isRunning.value = true
    try {
      const batchId = globalThis.crypto?.randomUUID?.() || `video-batch-${Date.now()}`
      const reservedDestinations: string[] = []
      const results: VideoBatchResult[] = []
      let historyFailures = 0

      for (const [index, source] of sources.entries()) {
        if (session.stopRequested) break
        const taskId = `video-${batchId}-${index}`
        taskStore.addTask({
          id: taskId,
          name: source.name,
          type: 'compression',
          workloadKind: 'video',
          retryOfTaskId: source.retryOfTaskId,
          executionConfig: { schemaVersion: 1, kind: 'video-compression', outputDirectory: source.outputDirectory ?? outputDirectory ?? '', settings: { ...source.settings } },
          sourceFiles: [source.path],
          outputPath: '',
          format: 'mp4',
        })
        taskStore.updateTaskStatus(taskId, 'preparing')
        onTaskRegistered?.(source.id, taskId)
        let destination = ''

        try {
          const destinationPlan = await commands.planVideoCompressionDestination(
            source.path,
            source.outputDirectory ?? outputDirectory,
            [...reservedDestinations],
          )
          destination = destinationPlan.destination
          reservedDestinations.push(destination)
          const task = taskStore.tasks.find(candidate => candidate.id === taskId)
          if (task) task.outputPath = destination
          if (session.stopRequested) {
            taskStore.updateTaskStatus(taskId, 'cancelled')
            results.push({ itemId: source.id, taskId, status: 'cancelled', destination })
            continue
          }
          session.activeTaskId = taskId
          taskStore.updateTaskStatus(taskId, 'compressing')
          const outcome = await commands.compressVideoFile(taskId, {
            plan: { path: source.path, ...source.settings },
            destination,
            confirmedStreamChanges: [...source.plan.streamChanges],
            preserveMarkOfWeb,
          })
          applyPublishedVideoToTask(taskStore, taskId, outcome)
          results.push({ itemId: source.id, taskId, status: 'published', destination, outcome })
        } catch (error) {
          const message = String(error)
          const task = taskStore.tasks.find(candidate => candidate.id === taskId)
          const cancelledDuringPlanning = session.stopRequested && session.activeTaskId !== taskId
          if (task?.status === 'cancelled' || cancelledDuringPlanning || /^(?:VIDEO_[A-Z_]+_)?CANCELLED(?:$|:)/.test(extractErrorMessage(error))) {
            if (task && task.status !== 'cancelled') taskStore.updateTaskStatus(taskId, 'cancelled')
            results.push({ itemId: source.id, taskId, status: 'cancelled', destination, error: message })
          } else {
            if (task) {
              task.error = message
              appendTaskLog(task, message, 'error')
            }
            taskStore.updateTaskStatus(taskId, 'failed')
            results.push({ itemId: source.id, taskId, status: 'failed', destination, error: message })
          }
        } finally {
          session.activeTaskId = null
          const persisted = await taskStore.waitForHistoryPersistence(taskId)
          if (!persisted) historyFailures++
        }
      }
      reportHistoryWarning(historyFailures)
      return results
    } finally {
      session.activeTaskId = null
      session.isRunning.value = false
    }
  }

  const cancelVideoBatch = async () => {
    session.stopRequested = true
    if (session.activeTaskId) await taskStore.cancelTask(session.activeTaskId)
  }

  return { runVideoBatch, cancelVideoBatch, isRunning: session.isRunning }
}
