import type { FileConflictResolution } from '@/composables/useTauriCommands'
import type { ConflictInfo, Task } from '@/stores/task'

export type Decision = FileConflictResolution['action']
export type ReviewResult = 'same' | 'different' | 'unknown' | 'failed' | 'changed' | 'protected' | 'directory' | 'duplicate'
export type ReviewFilter = 'all' | 'same' | 'different' | 'unknown' | 'overwrite'
export interface ReviewRow {
  conflict: ConflictInfo
  index: number
  directory: string
  action: Decision
  result: ReviewResult
}

// Avoid a restore request on first open. Only the backend holds actual
// results, scoped to one pending extraction and both observed file identities.
export const previouslyChecked = new WeakSet<ConflictInfo>()

type ReviewTask = Pick<Task, 'id' | 'conflicts' | 'conflictSelections'>
const pathKey = (path: string) => path.replace(/\\/g, '/').toLowerCase()
function parentOf(conflict: ConflictInfo) {
  const dir = conflict.destPath.replace(/[\\/][^\\/]+$/, '')
  const root = conflict.outputDirectory?.replace(/[\\/]+$/, '')
  if (!root) return dir
  if (pathKey(dir) === pathKey(root)) return ''
  return pathKey(dir).startsWith(pathKey(root) + '/') ? dir.slice(root.length + 1) : dir
}

export function reviewRows(task: ReviewTask): ReviewRow[] {
  const previous = task.conflictSelections ?? []
  const entries = [...previous.map(item => item.conflict), ...task.conflicts]
  const seen = new Set<string>()
  const repeated = new Set<string>()
  for (const file of entries) {
    const key = pathKey(file.destPath)
    if (seen.has(key)) repeated.add(key)
    seen.add(key)
  }
  return entries.map((conflict, index) => {
    // The extraction engine resolves by destination. Multiple sources with
    // one destination must never inherit an overwrite meant for just one.
    const result = repeated.has(pathKey(conflict.destPath)) ? 'duplicate'
      : conflict.destIsDir ? 'directory'
      : conflict.protectedInput ? 'protected'
      : conflict.sourceSize !== conflict.destSize ? 'different' : 'unknown'
    const prior = previous[index]?.action
    const action = !prior || result === 'duplicate' || (prior === 'overwrite' && (conflict.protectedInput || conflict.destIsDir))
      ? 'rename' : prior
    return { conflict, directory: parentOf(conflict), index, result, action }
  })
}

export const checkable = (row: ReviewRow) => row.result === 'unknown' || row.result === 'failed'
export const groupOf = (row: ReviewRow) =>
  row.result === 'same' || row.result === 'different' ? row.result : 'unknown'

export function canChoose(row: ReviewRow, action: Decision) {
  if (action === 'rename') return true
  if (row.result === 'duplicate') return false
  return action === 'skip' || (action === 'overwrite' && !row.conflict.protectedInput && !row.conflict.destIsDir && row.result !== 'changed')
}

export function validateReview(task: ReviewTask, decisions: FileConflictResolution[]) {
  const rows = reviewRows(task)
  return !!rows.length && rows.length === decisions.length && rows.every((row, index) => {
    const decision = decisions[index]
    return row.conflict.taskId === task.id && row.conflict.destPath === decision?.destPath &&
      canChoose(row, decision.action)
  })
}
