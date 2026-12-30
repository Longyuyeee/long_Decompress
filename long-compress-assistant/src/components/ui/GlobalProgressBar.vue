<script setup lang="ts">
import { computed, ref } from 'vue'
import { useCompressionStore } from '@/stores/compression'
import { useTaskStore, type Task } from '@/stores/task'
import { useAppStore } from '@/stores/app'
import { useTauriCommands } from '@/composables/useTauriCommands'
import { extractErrorMessage } from '@/utils'
import { formatProgressPercent } from '@/utils/progress'
import SmoothProgressValue from '@/components/ui/SmoothProgressValue.vue'
import { useArchiveConversionStore } from '@/stores/archiveConversion'
import { usePdfWorkspaceStore } from '@/stores/pdfWorkspace'
import { prepareCompressionRetryDraft } from '@/utils/compressionRetry'
import { createTaskHistoryRecord } from '@/types/taskHistory'
import ResultActions from '@/components/tasks/ResultActions.vue'
import BatchResultActions from '@/components/tasks/BatchResultActions.vue'
import { resultLocation } from '@/utils/resultLocation'

const taskStore = useTaskStore()
const appStore = useAppStore()
const tauriCommands = useTauriCommands()
const isExpanded = ref(false)
const isMinimized = ref(false)
const retryingTaskId = ref<string | null>(null)
const currentTasks = computed(() => taskStore.tasks.filter(task => !task.supersededByTaskId))
const unsavedHistoryCount = computed(() => taskStore.tasks.filter(task => task.historySaveError).length)
const completedLocations = computed(() => taskStore.tasks.flatMap(task => {
  const location = resultLocation(task)
  return location ? [location] : []
}))

const ACTIVE_STATUSES = new Set(['preparing', 'running', 'extracting', 'compressing', 'finalizing', 'paused', 'cancelling'])
const STATUS_ORDER: Record<string, number> = {
  preparing: 0, running: 0, extracting: 0, compressing: 0, finalizing: 0, paused: 0, cancelling: 0,
  pending: 1, failed: 2, completed: 3, cancelled: 4
}

const taskStats = computed(() => {
  let runningCount = 0
  let pausedCount = 0
  let pendingCount = 0
  let completedCount = 0
  let failedCount = 0
  let cancelledCount = 0
  let progressTotal = 0
  let waitingForChoice = false
  let runningTask: Task | undefined
  let pausedTask: Task | undefined

  for (const task of currentTasks.value) {
    progressTotal += task.status === 'completed' ? 100 : task.progress
    if (task.status === 'pending' && task.conflicts?.length) waitingForChoice = true
    switch (task.status) {
      case 'pending': pendingCount++; break
      case 'completed': completedCount++; break
      case 'failed': failedCount++; break
      case 'cancelled': cancelledCount++; break
      case 'paused':
        pausedCount++
        pausedTask ??= task
        break
      default:
        runningCount++
        runningTask ??= task
    }
  }

  const totalCount = currentTasks.value.length
  return {
    runningCount, pausedCount, pendingCount, failedCount, cancelledCount,
    completedCount,
    totalCount,
    overallProgress: totalCount === 0 ? 0 : Math.round(progressTotal / totalCount),
    waitingForChoice, runningTask: runningTask ?? pausedTask
  }
})

const hasRunningTasks = computed(() => taskStats.value.runningCount > 0)
const hasPausedTasks = computed(() => taskStats.value.pausedCount > 0)
const hasActiveTasks = computed(() => hasRunningTasks.value || hasPausedTasks.value || taskStats.value.pendingCount > 0)
const failedCount = computed(() => taskStats.value.failedCount)
const cancelledCount = computed(() => taskStats.value.cancelledCount)
const compression = useCompressionStore()
function clearCompleted() {
  // A missing task is interpreted as a new job by workspace filters and batch start.
  // Only discard rows whose history was saved and whose task was actually cleared.
  const removed = taskStore.clearFinishedTasks(undefined, true)
  if (!removed.size) return
  compression.removeJobsByTaskIds([...removed])
  useArchiveConversionStore().removeResults(removed)
  const keep = (item: { taskId?: string | null }) => !item.taskId || !removed.has(item.taskId)
  compression.imageItems = compression.imageItems.filter(keep)
  const images = new Set(compression.imageItems.map(item => item.id))
  compression.selectedImageIds = compression.selectedImageIds.filter(id => images.has(id))
  compression.videoItems = compression.videoItems.filter(keep)
  const pdf = usePdfWorkspaceStore()
  pdf.items = pdf.items.filter(keep)
  if (!currentTasks.value.length) isExpanded.value = false
}
const unreadableImages = computed(() => {
  const items = compression.imageItems
  const unreadable = items.filter(item => item.status === 'rejected').length
  if (!unreadable) return 0
  const ids = new Set(currentTasks.value.map(task => task.id))
  return items.some(item => item.taskId && ids.has(item.taskId)) ? unreadable : 0
})
const hasFinalIssue = computed(() => !hasActiveTasks.value && (failedCount.value > 0 || cancelledCount.value > 0 || unreadableImages.value > 0))
const summaryLabel = computed(() => {
  const { runningCount, pausedCount, pendingCount } = taskStats.value
  if (runningCount) return runningCount + ' ' + appStore.t('tasks.active')
  if (pausedCount) return pausedCount + ' ' + appStore.t('tasks.status.paused')
  if (pendingCount) return pendingCount + ' ' + appStore.t('tasks.status.pending')
  if (failedCount.value) return appStore.t('tasks.finished_failed').replace('{count}', String(failedCount.value))
  if (cancelledCount.value) return appStore.t('tasks.finished_cancelled').replace('{count}', String(cancelledCount.value))
  if (unreadableImages.value) return appStore.t('tasks.images_unreadable').replace('{count}', String(unreadableImages.value))
  return appStore.t('tasks.all_done')
})
const completedCount = computed(() => taskStats.value.completedCount)
const totalCount = computed(() => taskStats.value.totalCount)
const needsChoice = computed(() => taskStats.value.waitingForChoice && !hasRunningTasks.value)
const overallProgress = computed(() => unreadableImages.value
  ? Math.round(taskStats.value.overallProgress * totalCount.value / (totalCount.value + unreadableImages.value))
  : taskStats.value.overallProgress)
const runningTask = computed(() => taskStats.value.runningTask)

const currentTaskName = computed(() => runningTask.value?.name || '')

const taskTypeLabel = (task: Task) => {
  if (task.executionConfig?.kind === 'archive-edit') return 'ZIP 编辑另存'
  if (task.executionConfig?.kind === 'archive-conversion') return task.executionConfig.operation === 'zpaq-update' ? 'ZPAQ 增量更新' : '压缩包转换'
  if (task.type === 'decompression') return appStore.t('tasks.type.decompress')
  if (task.workloadKind === 'image') return '图片压缩'
  if (task.workloadKind === 'video') return '视频压缩'
  if (task.workloadKind === 'pdf') return 'PDF 优化'
  return appStore.t('tasks.type.compress')
}

const taskTypeClass = (task: Task) => {
  if (task.type === 'decompression') return 'bg-blue-500/10 text-blue-400'
  if (task.workloadKind === 'image') return 'bg-cyan-500/10 text-cyan-400'
  if (task.workloadKind === 'video') return 'bg-violet-500/10 text-violet-400'
  if (task.workloadKind === 'pdf') return 'bg-rose-500/10 text-rose-400'
  return 'bg-purple-500/10 text-purple-400'
}

const isArchiveTask = (task: Task) => !task.workloadKind || task.workloadKind === 'archive'

const formatEta = (seconds?: number) => {
  if (seconds === undefined || !Number.isFinite(seconds)) return ''
  if (seconds < 60) return `${Math.max(1, Math.ceil(seconds))}s`
  const minutes = Math.ceil(seconds / 60)
  if (minutes < 60) return `${minutes}m`
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`
}

const isVisible = computed(() => currentTasks.value.length > 0)

const sortedTasks = computed(() =>
  [...currentTasks.value].sort((a, b) => {
    return (STATUS_ORDER[a.status] ?? 5) - (STATUS_ORDER[b.status] ?? 5)
  })
)

const statusIcon = (status: string) => {
  if (status === 'completed') return 'pi pi-check-circle text-green-400'
  if (status === 'failed') return 'pi pi-exclamation-circle text-red-400'
  if (status === 'cancelled') return 'pi pi-ban text-muted'
  if (status === 'paused') return 'pi pi-pause-circle text-amber-400'
  if (['preparing', 'running', 'extracting', 'compressing', 'finalizing', 'cancelling'].includes(status)) return 'pi pi-spin pi-spinner text-primary'
  return 'pi pi-clock text-muted'
}

const statusLabel = (status: string) => {
  switch (status) {
    case 'pending': return appStore.t('tasks.status.pending')
    case 'preparing': return appStore.t('tasks.status.preparing')
    case 'running': case 'extracting': case 'compressing': return appStore.t('tasks.status.running')
    case 'finalizing': return appStore.t('tasks.status.finalizing')
    case 'cancelling': return appStore.t('tasks.status.cancelling')
    case 'paused': return appStore.t('tasks.status.paused')
    case 'completed': return appStore.t('tasks.status.completed')
    case 'failed': return appStore.t('tasks.status.failed')
    case 'cancelled': return appStore.t('tasks.status.cancelled')
    default: return status
  }
}

// 阶段翻译映射
const stageLabel = (stage?: string) => {
  if (!stage) return ''
  switch (stage) {
    case 'Pre-checking': return appStore.t('tasks.status.preparing')
    case 'Extracting': return appStore.t('tasks.status.running')
    case 'Verifying': return '验证输出'
    case 'Splitting': return appStore.t('compress.status.splitting')
    case 'Transforming': return '处理内容'
    case 'Finalizing': return appStore.t('tasks.status.finalizing')
    case 'password-attempt': return '验证解压密码'
    case 'Probing': return '重新检查文件'
    case 'Encoding': return '视频编码'
    case 'Validating': return '完整验证'
    case 'Publishing': return '正在保存文件'
    case 'still-encoding': return '仍在编码'
    default: return stage
  }
}

const retryTask = async (task: Task) => {
  if (retryingTaskId.value) return
  retryingTaskId.value = task.id
  try {
    if (task.executionConfig?.kind === 'archive-edit') {
      appStore.openArchiveInBrowser(task.sourceFiles[0]); window.location.hash = '#/browser'
    } else if (task.executionConfig?.kind === 'archive-conversion') {
      const conversion=useArchiveConversionStore()
      const original=conversion.items.find(item=>item.taskId===task.id)
      if (original) { await conversion.prepareRetry(original.id); conversion.visible=true }
      else conversion.restore(createTaskHistoryRecord(task))
    } else if (task.type === 'decompression') {
      taskStore.recoveryTaskId = task.id
      window.location.hash = '#/decompress'
    } else {
      await prepareCompressionRetryDraft(task)
      window.location.hash = '#/compress'
    }
    isExpanded.value = false
  } catch(error) { appStore.setError(extractErrorMessage(error)) }
  finally { retryingTaskId.value = null }
}

const cancelTask = async (task: Task) => {
  await taskStore.cancelTask(task.id)
}

const pauseTask = async (task: Task) => {
  await taskStore.pauseTask(task.id)
}

const resumeTask = async (task: Task) => {
  await taskStore.resumeTask(task.id)
}

const copyToClipboard = async (text: string) => {
  try { await navigator.clipboard.writeText(text) } catch { /* ignore */ }
}
</script>

<template>
  <transition name="progress-slide">
    <div v-if="isVisible && !isMinimized"
         class="global-progress-bar relative z-[600] select-none w-full" data-testid="global-progress-bar">

      <!-- 紧凑指示器：点击展开 -->
      <div
           @click="isExpanded = !isExpanded"
           data-testid="global-progress-summary"
        tabindex="0" role="button" :aria-expanded="isExpanded"
        :aria-label="summaryLabel"
        :class="{ 'has-final-issue': hasFinalIssue }"
        @keydown.enter.self.prevent="isExpanded = !isExpanded"
        @keydown.space.self.prevent="isExpanded = !isExpanded"
           :title="summaryLabel"
           class="progress-summary flex items-center gap-2 px-3 py-2 rounded-xl bg-gradient-to-br from-card via-card/95 to-card/90 backdrop-blur-3xl border border-primary/40 shadow-lg cursor-pointer hover:border-primary/70 transition-all duration-300 w-full min-w-0">
        <!-- 环形进度 -->
        <div class="progress-ring-wrap relative w-10 h-10 shrink-0">
          <svg class="w-9 h-9 -rotate-90" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2.5" fill="none" class="text-input opacity-75"/>
            <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2.5" fill="none" stroke-dasharray="62.83"
                    :stroke-dashoffset="62.83 - (62.83 * overallProgress) / 100"
                    :style="{ transitionDuration: hasActiveTasks ? undefined : '0s' }"
                    data-testid="summary-progress-ring" class="text-primary transition-all duration-1000 progress-ring"/>
          </svg>
          <span class="absolute inset-0 flex items-center justify-center text-xs font-black font-mono text-content">
            <i v-if="needsChoice" class="pi pi-clock text-primary" :aria-label="summaryLabel" />
            <SmoothProgressValue v-else data-testid="summary-progress-value" :value="overallProgress" :decimals="0" :immediate="!hasActiveTasks" />
          </span>
        </div>

        <!-- 摘要信息 -->
        <div class="progress-copy flex min-w-0 flex-1 flex-col gap-1">
          <span v-if="unsavedHistoryCount" role="status" class="text-xs text-amber-500">
            {{ unsavedHistoryCount }} 条历史未保存，展开重试
          </span>
          <div class="summary-heading flex min-w-0 items-center gap-1 whitespace-nowrap">
            <i v-if="hasRunningTasks" class="pi pi-spin pi-spinner text-[0.75rem] text-primary"></i>
            <i v-else-if="hasPausedTasks" class="pi pi-pause-circle text-[0.75rem] text-amber-400"></i>
            <i v-else-if="hasActiveTasks" class="pi pi-clock text-[0.75rem] text-muted"></i>
            <i v-else-if="failedCount || unreadableImages" data-testid="summary-failed-icon" class="pi pi-exclamation-circle text-[0.75rem] text-red-400"></i>
            <i v-else-if="cancelledCount" data-testid="summary-cancelled-icon" class="pi pi-ban text-[0.75rem] text-muted"></i>
            <i v-else class="pi pi-check-circle text-[0.75rem] text-green-400"></i>
            <span data-testid="task-summary-label" class="truncate text-[0.75rem] font-bold text-content whitespace-nowrap">
              {{ summaryLabel }}
            </span>
          </div>
          <div v-if="runningTask" class="flex min-w-0 items-center gap-1.5 whitespace-nowrap text-xs">
            <span v-if="currentTaskName" class="min-w-0 flex-1 truncate text-muted" :title="currentTaskName">{{ currentTaskName }}</span>
            <span v-if="runningTask.stage" class="shrink-0 max-w-full truncate text-dim" :title="stageLabel(runningTask.stage)">· {{ stageLabel(runningTask.stage) }}</span>
            <i v-if="runningTask.password" class="pi pi-lock text-xs text-amber-400" :title="appStore.t('progress.password_used')"></i>
            <i v-if="runningTask.passwordRequired" class="pi pi-exclamation-triangle text-xs text-rose-400" :title="appStore.t('progress.password_needed')"></i>
          </div>
          <div v-if="runningTask" class="flex min-w-0 items-center gap-2 whitespace-nowrap text-xs font-mono">
            <SmoothProgressValue :value="runningTask.progress" class="font-black text-primary" />
            <span v-if="runningTask.speed" class="min-w-0 truncate text-primary/70" :title="runningTask.speed">{{ runningTask.speed }}</span>
            <span v-if="runningTask.currentFile" class="min-w-0 flex-1 truncate text-dim" :title="runningTask.currentFile">{{ runningTask.currentFile.split(/[\\/]/).pop() }}</span>
          </div>
        </div>

        <div class="progress-summary-actions absolute right-2 top-2 flex items-center gap-0.5">
          <span class="w-6 h-6 rounded-md flex items-center justify-center text-dim" :title="isExpanded ? '收起任务监控' : '展开任务监控'">
            <i :class="isExpanded ? 'pi pi-chevron-left' : 'pi pi-chevron-right'" class="progress-chevron text-xs"></i>
          </span>
          <button @click.stop="isMinimized = true" class="w-6 h-6 rounded-md flex items-center justify-center text-dim hover:text-content hover:bg-primary/10 transition-all" :title="appStore.t('common.minimize')">
            <i class="pi pi-minus text-xs"></i>
          </button>
        </div>
      </div>

      <!-- 展开的任务列表面板 -->
      <transition name="panel-slide">
        <div v-if="isExpanded"
              class="progress-panel absolute rounded-2xl bg-card border border-primary/40 shadow-2xl overflow-hidden flex flex-col">
          <!-- 面板头部 -->
          <div class="px-5 py-3.5 border-b border-subtle/20 shrink-0">
            <div class="flex items-center justify-between mb-2">
              <span class="text-sm font-black text-content uppercase tracking-widest">{{ appStore.t('tasks.monitor') }}</span>
              <div class="flex items-center gap-3">
                <span class="text-sm font-mono text-primary font-black">{{ completedCount }}/{{ totalCount }}</span>
                <button
                  v-if="currentTasks.some(t => t.status === 'completed' && !t.historySaving && !t.historySaveError)"
                  @click.stop="clearCompleted"
                  class="text-sm text-dim hover:text-red-400 transition-colors font-bold uppercase tracking-wider">
                  {{ appStore.t('tasks.clear_done') }}
                </button>
              </div>
            </div>
            <!-- 总进度条 -->
            <div class="h-2 bg-input rounded-full overflow-hidden relative">
              <div class="h-full bg-primary rounded-full transition-all duration-1000 progress-bar-fill"
                   :style="{ width: `${overallProgress}%`, transitionDuration: hasActiveTasks ? undefined : '0s' }">
                <div v-if="hasRunningTasks" class="absolute inset-0 shimmer-overlay"></div>
              </div>
            </div>
            <!-- 实时信息摘要栏 -->
            <div v-if="runningTask" class="flex items-center gap-4 mt-2 text-xs text-dim">
              <span v-if="runningTask.stage">{{ appStore.t('progress.stage') }}: {{ stageLabel(runningTask.stage) }}</span>
              <span v-if="runningTask.speed">{{ appStore.t('progress.speed') }}: {{ runningTask.speed }}</span>
              <span v-if="runningTask.etaSeconds !== undefined">{{ appStore.t('progress.remaining') }}: {{ formatEta(runningTask.etaSeconds) }}</span>
              <span v-if="runningTask.currentFile" class="truncate flex-1" :title="runningTask.currentFile">
                {{ appStore.t('progress.current_file') }}: {{ runningTask.currentFile.split(/[\\/]/).pop() }}
              </span>
            </div>
          </div>

          <!-- 任务列表 -->
          <div class="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-1.5">
            <BatchResultActions :locations="completedLocations" class="mb-2" />
            <div v-for="task in sortedTasks" :key="task.id"
                 class="rounded-xl border transition-all"
                 :class="[
                   task.status === 'failed' ? 'bg-red-500/5 border-red-500/20' :
                   task.status === 'completed' ? 'bg-green-500/5 border-green-500/20' :
                   task.status === 'cancelled' ? 'bg-muted/5 border-subtle/20' :
                   'bg-primary/5 border-primary/20'
                 ]">
              <!-- 任务行 -->
              <div class="flex items-center gap-2.5 px-3.5 py-3">
                <i :class="[statusIcon(task.status), 'text-[0.75rem] shrink-0']"></i>

                <div class="flex-1 min-w-0">
                  <!-- 名称 + 类型标签 -->
                  <div class="flex items-center gap-2">
                    <span class="text-sm font-bold text-content truncate">{{ task.name }}</span>
                    <span class="text-xs font-black uppercase tracking-wider px-2 py-0.5 rounded-md shrink-0"
                          data-testid="global-task-kind"
                          :class="taskTypeClass(task)">
                      {{ taskTypeLabel(task) }}
                    </span>
                    <!-- 密码/锁图标 -->
                    <i v-if="task.password" class="pi pi-lock text-xs text-amber-400 shrink-0" :title="appStore.t('progress.password_used')"></i>
                    <i v-if="task.passwordRequired" class="pi pi-exclamation-triangle text-sm text-rose-400 shrink-0" :title="appStore.t('progress.password_needed')"></i>
                  </div>
                  <!-- 状态 + 进度 -->
                  <div class="flex items-center gap-2 mt-1">
                    <span class="text-sm text-dim uppercase tracking-tight">{{ statusLabel(task.status) }}</span>
                    <SmoothProgressValue v-if="['preparing', 'running', 'extracting', 'compressing', 'finalizing', 'paused', 'cancelling'].includes(task.status)" :value="task.progress" class="text-sm font-mono text-primary font-bold" />
                    <span v-if="task.speed && ACTIVE_STATUSES.has(task.status)" class="text-xs font-mono text-dim ml-1">{{ task.speed }}</span>
                    <span v-if="task.etaSeconds !== undefined" class="text-xs font-mono text-dim ml-1">ETA {{ formatEta(task.etaSeconds) }}</span>
                  </div>
                  <!-- 进度条 -->
                  <div v-if="['preparing', 'running', 'extracting', 'compressing', 'finalizing', 'paused', 'cancelling'].includes(task.status)"
                       class="h-1 bg-input rounded-full mt-1.5 overflow-hidden relative">
                    <div class="h-full bg-primary rounded-full transition-all duration-700 progress-bar-fill"
                         :style="{ width: `${task.progress}%` }">
                      <div v-if="task.status !== 'paused'" class="absolute inset-0 shimmer-overlay"></div>
                    </div>
                  </div>
                  <!-- 当前处理文件 + 阶段 -->
                  <div v-if="task.currentFile" class="text-xs text-dim font-mono mt-1 truncate opacity-90" :title="task.currentFile">
                    {{ task.currentFile.split(/[\\/]/).pop() }}
                  </div>
                  <div v-if="task.currentPassword" class="text-xs text-primary font-mono mt-1 truncate opacity-90">
                    正在验证解压密码
                    <template v-if="task.passwordAttemptCurrent">
                      · {{ task.passwordAttemptCurrent }}<template v-if="task.passwordAttemptTotal">/{{ task.passwordAttemptTotal }}</template>
                    </template>
                  </div>
                  <!-- 输出路径 -->
                  <div class="text-xs text-dim font-mono mt-1 truncate opacity-85" :title="task.outputPath">
                    → {{ task.outputPath || appStore.t('decompress.config.output_auto') }}
                  </div>
                  <ResultActions v-if="resultLocation(task)" class="mt-2" :path="task.archiveOutput?.primaryPath || task.outputPath" :directory="task.type === 'decompression'" :split="task.archiveOutput?.split" :output="task.archiveOutput" :retrieval="task.zpaqRetrieval" @checksum="isExpanded = false" />
                </div>

                <!-- 操作按钮组 -->
                <div class="flex items-center gap-1.5 shrink-0">
                  <button
                    v-if="['failed', 'cancelled'].includes(task.status) && (!task.workloadKind || task.workloadKind === 'archive')"
                    @click.stop="retryTask(task)"
                    :disabled="retryingTaskId === task.id"
                    class="w-7 h-7 rounded-lg flex items-center justify-center text-dim hover:text-primary hover:bg-primary/10 transition-all disabled:opacity-85"
                    :data-retry-task-id="task.id" data-testid="global-task-prepare-retry" title="调整配置后创建新任务，不会立即重跑">
                    <i :class="retryingTaskId === task.id ? 'pi pi-spin pi-spinner' : 'pi pi-refresh'" class="text-[0.75rem]"></i>
                  </button>

                  <button
                    v-if="isArchiveTask(task) && ['preparing', 'running', 'extracting', 'compressing', 'finalizing'].includes(task.status)"
                    @click.stop="pauseTask(task)"
                    data-testid="pause-task"
                    class="w-7 h-7 rounded-lg flex items-center justify-center text-dim hover:text-amber-400 hover:bg-amber-500/10 transition-all"
                    :title="appStore.t('tasks.pause_one')"
                    :aria-label="appStore.t('tasks.pause_one')">
                    <i class="pi pi-pause text-[0.75rem]"></i>
                  </button>

                  <button
                    v-if="isArchiveTask(task) && task.status === 'paused'"
                    @click.stop="resumeTask(task)"
                    data-testid="resume-task"
                    class="w-7 h-7 rounded-lg flex items-center justify-center text-dim hover:text-green-400 hover:bg-green-500/10 transition-all"
                    :title="appStore.t('tasks.resume_one')"
                    :aria-label="appStore.t('tasks.resume_one')">
                    <i class="pi pi-play text-[0.75rem]"></i>
                  </button>

                  <button
                    v-if="['preparing', 'running', 'extracting', 'compressing', 'finalizing', 'paused', 'cancelling'].includes(task.status)"
                    @click.stop="cancelTask(task)"
                    data-testid="cancel-task"
                    class="w-7 h-7 rounded-lg flex items-center justify-center text-dim hover:text-red-400 hover:bg-red-500/10 transition-all"
                    :title="appStore.t('tasks.cancel')"
                    :aria-label="appStore.t('tasks.cancel')">
                    <i class="pi pi-stop-circle text-[0.75rem]"></i>
                  </button>
                </div>
              </div>

              <!-- 失败详情 -->
              <div v-if="task.historySaveError" role="alert"
                   class="px-3.5 pb-2.5 text-sm text-amber-500 flex items-center gap-2">
                <span class="flex-1">{{ task.historySaveError }}</span>
                <button data-testid="retry-history-save" :disabled="task.historySaving"
                        class="shrink-0 underline disabled:opacity-50"
                        @click.stop="taskStore.retryHistoryPersistence(task.id)">
                  {{ task.historySaving ? '正在保存…' : '重试保存' }}
                </button>
              </div>
              <div v-if="task.status === 'failed' && task.error"
                   class="px-3.5 pb-2.5 text-sm text-content break-words [overflow-wrap:anywhere]">
                <div class="flex items-start gap-2">
                  <span class="min-w-0 flex-1 select-text">{{ task.error }}</span>
                  <button
                    @click.stop="copyToClipboard(task.error || '')"
                    class="w-6 h-6 rounded flex items-center justify-center text-dim hover:text-content hover:bg-red-500/10 transition-colors shrink-0"
                    :title="appStore.t('common.copy')">
                    <i class="pi pi-copy text-sm"></i>
                  </button>
                </div>
              </div>
            </div>

            <div v-if="sortedTasks.length === 0" class="py-8 text-center text-sm text-dim">
              {{ appStore.t('tasks.empty') }}
            </div>
          </div>
        </div>
      </transition>
    </div>
  </transition>

  <!-- 最小化状态：显示一个小圆点指示器 -->
  <transition name="dot-fade">
    <button
      v-if="isVisible && isMinimized"
      @click="isMinimized = false"
      class="relative z-[600] mx-auto block w-3 h-3 rounded-full bg-primary shadow-[0_0_12px_rgba(14,165,233,0.6)] hover:scale-125 hover:shadow-[0_0_20px_rgba(14,165,233,0.8)] transition-all duration-300 cursor-pointer"
      :class="{ 'animate-pulse': hasRunningTasks }"
      :title="appStore.t('tasks.show_progress')">
    </button>
  </transition>
</template>

<style scoped>
.global-progress-bar {
  transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.progress-summary {
  position: relative;
  min-height: 4.5rem;
  padding: 10px;
  gap: 8px;
  box-shadow: 0 2px 10px rgb(0 0 0 / .05);
}
.progress-ring-wrap { display: grid; place-items: center; width: 38px; height: 38px; }
.progress-ring-wrap svg { width: 38px; height: 38px; }
.progress-ring-wrap > span { font-size: 11px; }
.progress-summary-actions { top: 6px; right: 5px; gap: 0; }
.progress-summary-actions > * { width: 21px; height: 24px; }
.summary-heading { padding-right: 39px; }
.progress-copy > div, .progress-copy span { font-size: clamp(11px, .72rem, 14px); }
.progress-copy > div { gap: 4px; }
.progress-summary-actions i, .summary-heading > i { font-size: 11px; }
.progress-summary:focus-visible { outline: 2px solid var(--dynamic-accent); }


.progress-panel {
  left: calc(100% + 0.75rem);
  bottom: 0;
  width: min(30rem, calc(100vw - 16rem));
  min-width: 20rem;
  max-height: min(65vh, 32rem);
}

@media (max-width: 980px), (max-height: 640px) {
  .progress-summary {
    justify-content: center;
    min-height: 48px;
    padding: 3px 24px 3px 3px;
  }
  .progress-copy,
  .progress-summary-actions > span {
    display: none;
  }
  /* A partial percentage after the queue stops hides the reason it stopped. */
  .has-final-issue .progress-ring-wrap { display: none; }
  .has-final-issue .progress-copy { display: flex; }
  .has-final-issue .summary-heading {
    padding-right: 0;
    justify-content: center;
  }
  .has-final-issue .summary-heading span {
    white-space: normal;
    overflow-wrap: anywhere;
    line-height: 1.2;
    text-align: center;
  }
  .progress-panel {
    width: min(30rem, calc(100vw - clamp(118px, 7.6rem, 164px) - 2rem));
    min-width: 0;
  }
}

.progress-slide-enter-active,
.progress-slide-leave-active {
  transition: opacity 160ms, transform 185ms var(--workspace-ease);
}

.progress-slide-enter-from,
.progress-slide-leave-to {
  opacity: 0;
  transform: translateY(20px);
}

.panel-slide-enter-active,
.panel-slide-leave-active {
  transition: opacity 160ms, transform 185ms var(--workspace-ease);
}

.panel-slide-enter-from,
.panel-slide-leave-to {
  opacity: 0;
  transform: translateY(5px);
}

/* The overlay exists only while work is in flight. */
.progress-bar-fill { position: relative; overflow: hidden; }
.shimmer-overlay { overflow: hidden; pointer-events: none; }
@media (prefers-reduced-motion: no-preference) {
  html:not(.reduce-motion) [data-window-focused="true"] .shimmer-overlay::after {
    content: ''; position: absolute; inset: 0;
    background: linear-gradient(90deg, transparent 25%, rgb(255 255 255 / .35), transparent 75%);
    animation: summary-flow 3.2s ease-in-out infinite;
  }
}
@keyframes summary-flow { 0% { transform: translateX(-100%); } 65%, 100% { transform: translateX(100%); } }

/* 最小化圆点淡入淡出 */
.dot-fade-enter-active,
.dot-fade-leave-active {
  transition: all 0.3s ease;
}

.dot-fade-enter-from,
.dot-fade-leave-to {
  opacity: 0;
  transform: scale(0.5);
}
</style>
