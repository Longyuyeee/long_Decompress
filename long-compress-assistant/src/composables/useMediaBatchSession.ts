import { ref } from 'vue'
import { useTaskStore } from '@/stores/task'
import { useUIStore } from '@/stores/ui'

const createSession = () => ({ isRunning: ref(false), activeTaskId: null as string | null, stopRequested: false })
const sessions = new WeakMap<ReturnType<typeof useTaskStore>, Map<string, ReturnType<typeof createSession>>>()

// Native work outlives route components. Keep control per app and workload,
// including planning and history persistence, without persisting a running job.
export const useMediaBatchSession = (kind: 'video' | 'pdf') => {
  const store = useTaskStore()
  let appSessions = sessions.get(store)
  if (!appSessions) { appSessions = new Map(); sessions.set(store, appSessions) }
  let session = appSessions.get(kind)
  if (!session) { session = createSession(); appSessions.set(kind, session) }
  return session
}

export const useMediaHistoryWarning = (title: string) => {
  const ui = useUIStore()
  return (failed: number) => {
    if (failed) ui.recordEvent('warning', title, `${failed} 项任务的历史记录未能保存。已生成的文件仍可使用，请在任务进度中重试保存历史。`)
  }
}
