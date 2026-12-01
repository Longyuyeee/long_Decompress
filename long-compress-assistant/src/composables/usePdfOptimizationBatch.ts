import { useMediaBatchSession, useMediaHistoryWarning } from './useMediaBatchSession'
import { useTauriCommands } from '@/composables/useTauriCommands'
import { useTaskStore, type Task, type TaskLog } from '@/stores/task'
import { createMeasuredTaskMetricsV1 } from '@/types/taskMetrics'
import type { PdfOptimizationMode, PublishedPdfOutput } from '@/types/pdf'
import { extractErrorMessage } from '@/utils'

export interface PdfBatchSource {
  id: string
  retryOfTaskId?: string
  outputDirectory?: string
  name: string
  path: string
  mode: PdfOptimizationMode
  confirmedLossyImageChanges: boolean
  allowLargerOutput: boolean
}

export interface PdfBatchResult {
  itemId: string
  taskId: string
  status: 'published' | 'failed' | 'cancelled'
  destination: string
  outcome?: PublishedPdfOutput
  error?: string
}

const terminalStatuses = new Set(['completed', 'failed', 'cancelled'])

const appendTaskLog = (task: Task, message: string, severity: TaskLog['severity']) => {
  task.logs.push({ task_id: task.id, timestamp: new Date().toISOString(), message, severity })
}

export const applyPublishedPdfToTask = (
  taskStore: ReturnType<typeof useTaskStore>,
  taskId: string,
  outcome: PublishedPdfOutput,
) => {
  const task = taskStore.tasks.find(candidate => candidate.id === taskId)
  if (!task || terminalStatuses.has(task.status)) return
  task.outputPath = outcome.path
  task.format = 'pdf'
  task.processedBytes = outcome.inputBytes
  task.totalBytes = outcome.inputBytes
  task.outputBytes = outcome.outputBytes
  task.outputBytesEstimated = false
  task.outputToInputRatio = outcome.inputBytes > 0 ? outcome.outputBytes / outcome.inputBytes : undefined
  task.metrics = createMeasuredTaskMetricsV1(outcome.inputBytes, outcome.outputBytes, {
    pageCount: outcome.verified.outputFacts.pageCount,
  })
  task.progress = 100
  task.stage = undefined
  appendTaskLog(task, 'PDF 输出已完整验证并原子发布', 'success')
  taskStore.updateTaskStatus(task.id, 'completed')
}

export const usePdfOptimizationBatch = () => {
  const taskStore = useTaskStore()
  const commands = useTauriCommands()
  const session = useMediaBatchSession('pdf')
  const reportHistoryWarning = useMediaHistoryWarning('PDF 压缩')

  const runPdfBatch = async (
    sources: PdfBatchSource[],
    outputDirectory: string | null,
    preserveMarkOfWeb: boolean,
    onTaskRegistered?: (itemId: string, taskId: string) => void,
  ): Promise<PdfBatchResult[]> => {
    if (session.isRunning.value) throw new Error('已有 PDF 任务正在运行')
    session.stopRequested = false
    session.isRunning.value = true
    try {
      const batchId = globalThis.crypto?.randomUUID?.() || `pdf-batch-${Date.now()}`
      const reservedDestinations: string[] = []
      const results: PdfBatchResult[] = []
      let historyFailures = 0

      for (const [index, source] of sources.entries()) {
        if (session.stopRequested) break
        const taskId = `pdf-${batchId}-${index}`
        taskStore.addTask({
          id: taskId,
          name: source.name,
          type: 'compression',
          workloadKind: 'pdf',
          retryOfTaskId: source.retryOfTaskId,
          executionConfig: { schemaVersion: 1, kind: 'pdf-optimization', outputDirectory: source.outputDirectory ?? outputDirectory ?? '', mode: source.mode, allowLargerOutput: source.allowLargerOutput },
          sourceFiles: [source.path],
          outputPath: '',
          format: 'pdf',
        })
        taskStore.updateTaskStatus(taskId, 'preparing')
        onTaskRegistered?.(source.id, taskId)
        let destination = ''

        try {
          const plan = await commands.planPdfOptimizationDestination(
            source.path,
            source.mode,
            source.outputDirectory ?? outputDirectory,
            [...reservedDestinations],
          )
          destination = plan.destination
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
          const outcome = await commands.compressPdfFile(taskId, {
            source: source.path,
            destination,
            mode: source.mode,
            confirmedLossyImageChanges: source.confirmedLossyImageChanges,
            preserveMarkOfWeb,
            allowLargerOutput: source.allowLargerOutput,
          })
          applyPublishedPdfToTask(taskStore, taskId, outcome)
          results.push({ itemId: source.id, taskId, status: 'published', destination, outcome })
        } catch (error) {
          const message = String(error)
          const task = taskStore.tasks.find(candidate => candidate.id === taskId)
          const cancelledDuringPlanning = session.stopRequested && session.activeTaskId !== taskId
          if (task?.status === 'cancelled' || cancelledDuringPlanning || /^(?:PDF_[A-Z_]+_)?CANCELLED(?:$|:)/.test(extractErrorMessage(error))) {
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

  const cancelPdfBatch = async () => {
    session.stopRequested = true
    if (session.activeTaskId) await taskStore.cancelTask(session.activeTaskId)
  }

  return { runPdfBatch, cancelPdfBatch, isRunning: session.isRunning }
}
