import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { PdfInputAnalysisReport, PdfOptimizationMode } from '@/types/pdf'
import { useTauriCommands } from '@/composables/useTauriCommands'
import { extractErrorMessage } from '@/utils'

export interface PdfWorkspaceItem {
  targetMiB?: number | null
  measuredGoal?: number
  id: string
  retryOfTaskId?: string
  outputDirectory?: string
  path: string
  name: string
  status: 'analyzing' | 'password-required' | 'ready' | 'blocked' | 'failed'
  report: PdfInputAnalysisReport | null
  mode: PdfOptimizationMode
  password: string
  riskConfirmed: boolean
  frozen: boolean
  allowLargerOutput: boolean
  taskId: string | null
  error: string
}

// In-memory draft only: switching tabs must not discard the task card.
// No password or running task is serialized across application restarts.
export const usePdfWorkspaceStore = defineStore('pdf-workspace', () => {
  const items = ref<PdfWorkspaceItem[]>([])
  const outputDirectory = ref('')
  const analyzingIds = new Set<string>()

  async function analyze(item: PdfWorkspaceItem, password?: string) {
    if (analyzingIds.has(item.id)) return
    analyzingIds.add(item.id)
    item.status = 'analyzing'
    item.error = ''
    item.frozen = false
    try {
      const report = await useTauriCommands().analyzePdfInput({ path: item.path, password: password || null })
      item.report = report
      if (report.passwordState === 'required') item.status = 'password-required'
      else item.status = report.analysisComplete && report.blockingReasons.length === 0 && report.hasDigitalSignature !== true && !report.encrypted
        ? 'ready'
        : 'blocked'
    } catch (error) {
      item.status = item.report?.passwordState === 'required' ? 'password-required' : 'failed'
      item.error = extractErrorMessage(error)
    } finally {
      item.password = ''
      analyzingIds.delete(item.id)
    }
  }

  return { items, outputDirectory, analyze }
})
