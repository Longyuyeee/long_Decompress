<script setup lang="ts">
import PasswordAttemptStatus from './PasswordAttemptStatus.vue'
import { deliverySummary } from '@/types/taskMetrics'
import ArchivePasswordLink from '@/components/passwords/ArchivePasswordLink.vue'
import TaskLogLink from '@/components/tasks/TaskLogLink.vue'
import {archiveSourceDirectory} from '@/utils/zpaqMultipart'
import SavedLocationPicker from '@/components/ui/SavedLocationPicker.vue'
import { useSavedLocations } from '@/composables/useSavedLocations'
import OptionsDisclosure from '@/components/ui/OptionsDisclosure.vue'
import ZipNameDialog from '@/components/archive/ZipNameDialog.vue'
import { archiveSourceFormat } from '@/utils/archiveSource'
import type { ZipNameChoice } from '@/types/zipNames'
import { ref, computed, watch, nextTick } from 'vue'
import { canConfigureTask, useTaskStore, type Task, type TaskType } from '@/stores/task'
import { useAppStore } from '@/stores/app'
import { usePasswordStore } from '@/stores/password'
import { useTauriCommands } from '@/composables/useTauriCommands'
import Modal from '@/components/ui/Modal.vue'
import ResourcePreflightCard from '@/components/tasks/ResourcePreflightCard.vue'
import ExtractionOutputPreview from './ExtractionOutputPreview.vue'
import { useDrawerTransition } from '@/composables/useDrawerTransition'
import SmoothProgressValue from '@/components/ui/SmoothProgressValue.vue'
import TaskExecutionOverview from './TaskExecutionOverview.vue'
import OverflowTooltip from '@/components/ui/OverflowTooltip.vue'
import { invoke } from '@tauri-apps/api/tauri'
import ComparisonPasswordField from '@/components/archive/ComparisonPasswordField.vue'
import CompletedExtractionOutput from './CompletedExtractionOutput.vue'
import DraftRecoveryNotice from './DraftRecoveryNotice.vue'
import FailedExtractionRetry from './FailedExtractionRetry.vue'
import { open } from '@tauri-apps/api/dialog'
import { formatProgressPercent } from '@/utils/progress'
import { formatFileSize } from '@/utils'
import { sortTasksByName } from '@/utils/taskOrdering'
import { archiveInspectionMessageForDisplay, describeTaskFailure } from '@/utils/taskFailure'
import ZstdDictionaryPicker from './ZstdDictionaryPicker.vue'
import ZipPasswordEncodingField from '@/components/ui/ZipPasswordEncodingField.vue'
import { supportsZipPasswordEncoding, zipPasswordEncodingForSource } from '@/utils/zipPasswordSource'

const props = defineProps<{
  selectedTaskIds?: Set<string>
  statusFilter?: string | string[]
  taskType?: TaskType
  taskIds?: string[]
}>()

const emit = defineEmits<{
  'toggle-task': [taskId: string]
  'select-all-pending': []
  'deselect-all': []
  'retry-with-password': [taskId: string]
  'cancel-task': [taskId: string]
  'review-conflict': [taskId: string]
  'pause-task': [taskId: string]
  'resume-task': [taskId: string]
  'retry-created': [taskIds: string[]]
}>()

import { distinctPaths } from '@/utils/distinctPaths'
const taskStore = useTaskStore()
const sourceLabels = computed(() => distinctPaths(taskStore.tasks
  .filter(task => task.type === 'decompression' && !!task.sourceFiles[0])
  .map(task => task.sourceFiles[0]!)))
function queueName(task: Task) {
  const source = task.sourceFiles[0]
  return source && task.name === source.split(/[\\/]/).pop() ? sourceLabels.value.get(source) || task.name : task.name
}
const appStore = useAppStore()
const passwordStore = usePasswordStore()
const displayTasks = computed(() => {
  const typedTasks = props.taskType
    ? taskStore.tasks.filter(task => task.type === props.taskType)
    : taskStore.tasks
  const filteredTasks = !props.statusFilter || props.statusFilter === 'all'
    ? typedTasks
    : typedTasks.filter(task => {
        const filters = Array.isArray(props.statusFilter) ? props.statusFilter : [props.statusFilter]
        return filters.includes(task.status)
      })
  const ids = props.taskIds ? new Set(props.taskIds) : null
  return sortTasksByName(ids ? filteredTasks.filter(task => ids.has(task.id)) : filteredTasks)
})
const pendingDisplayTasks = computed(() => displayTasks.value.filter(canConfigureTask))
const awaitingChoice = (task: Task) => task.status === 'pending' && !!task.conflicts.length
const previewPaths = ref<Record<string, string>>({})
const sharedDestinations = computed(() => {
  const groups = new Map<string, string[]>()
  for (const task of pendingDisplayTasks.value) {
    if (task.type !== 'decompression' || (task.workloadKind && task.workloadKind !== 'archive')) continue
    if (props.selectedTaskIds?.size && !props.selectedTaskIds.has(task.id)) continue
    const path = previewPaths.value[task.id]
    if (!path) continue
    const key = path.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase()
    groups.set(key, [...(groups.get(key) || []), task.id])
  }
  return new Map([...groups.values()].flatMap(ids => ids.map(id => [id, ids.length] as const)))
})
const tauriCommands = useTauriCommands()
const nameTarget = ref<{id:string; path:string}>()
function canFixNames(task: Task) {
  return task.type === 'decompression' && canConfigureTask(task) && !!task.sourceFiles[0]
    && !task.selectedEntries?.length && !task.comparisonSelection && !task.readerSelection && !task.librarySourceId
    && !task.zpaqRetrieval && (!task.workloadKind || task.workloadKind === 'archive')
    && /^zipx?$/i.test(task.format || archiveSourceFormat(task.sourceFiles[0]) || '')
}
const nameTask = computed(() => nameTarget.value && taskStore.tasks.find(task =>
  task.id === nameTarget.value?.id && task.sourceFiles[0] === nameTarget.value.path && canFixNames(task)))
watch(nameTask, value => { if (!value) nameTarget.value = undefined })
async function applyTaskNames(choice?: ZipNameChoice) {
  const task = nameTask.value
  if (!task) throw new Error('Task changed')
  task.zipNameChoice = choice
}

const expandedTasks = ref<Set<string>>(new Set())
const drawerTransition = useDrawerTransition()
const showPasswordInput = ref<string | null>(null)
const showContentsModal = ref(false)
const contentsList = ref<string[]>([])
const contentsFile = ref('')
// contentsLoading now computed above
const taskToRemove = ref<string | null>(null)
const loadingCounter = ref(0)
const contentsLoading = computed(() => loadingCounter.value > 0)

const isSelected = (taskId: string) => props.selectedTaskIds?.has(taskId) ?? false

const previewContents = async (task: Task) => {
  loadingCounter.value++
  contentsFile.value = task.name || task.sourceFiles[0] || 'Archive'
  try {
    contentsList.value = await tauriCommands.listArchiveContents(
      task.sourceFiles[0],
      task.password || undefined
    )
    showContentsModal.value = true
  } catch (e) {
    contentsList.value = []
    showContentsModal.value = true
  } finally {
    loadingCounter.value--
  }
}

const testIntegrity = async (task: Task) => {
  loadingCounter.value++
  try {
    const result = await tauriCommands.testArchiveIntegrity(
      task.sourceFiles[0],
      task.password || undefined,
      zipPasswordEncodingForSource(task.sourceFiles[0], task.zipPasswordEncoding, task.format)
    )
    appStore.setSuccess(result)
  } catch (e: any) {
    appStore.setError(`Integrity check failed: ${e}`)
  } finally {
    loadingCounter.value--
  }
}

const handleRemoveTask = (taskId: string) => {
  taskToRemove.value = taskId
}
const confirmRemoveTask = async () => {
  const id = taskToRemove.value
  if (!id) return
  const task = taskStore.tasks.find(item => item.id === id)
  if (task?.conflicts.length) {
    if (!await taskStore.cancelTask(id)) {
      if (task.error) appStore.setError(task.error)
      return
    }
    if (!await taskStore.waitForHistoryPersistence(id)) {
      if (task.historySaveError) appStore.setError(task.historySaveError)
      taskToRemove.value = null
      return
    }
  }
  taskStore.removeTask(id)
  if (taskToRemove.value === id) taskToRemove.value = null
}

const toggleExpand = (taskId: string) => {
  if (expandedTasks.value.has(taskId)) {
    expandedTasks.value.delete(taskId)
  } else {
    expandedTasks.value.add(taskId)
  }
}

const handleSelectOutputDir = async (task: Task) => {
  try {
    const selected = await open({
      directory: true,
      multiple: false,
      title: appStore.t('decompress.config.output_select')
    })
    if (canConfigureTask(task) && selected && typeof selected === 'string') {
      task.outputPath = selected
      task.configurationMode = 'individual'
      useSavedLocations().remember(selected)
    }
  } catch (err) {
    appStore.setError(`${appStore.t('common.error')}: ${err}`)
  }
}

const handleSetSameDir = async (task: Task) => {
  const source=task.sourceFiles[0]
  if(!source)return
  try{const directory=await archiveSourceDirectory(source)
    if(!canConfigureTask(task)||task.sourceFiles[0]!==source)return
    task.outputPath=directory;task.configurationMode='individual'
  }catch(error){appStore.setError(String(error))}
}

const statusIcons: Record<string, string> = {
  pending: 'pi-clock', preparing: 'pi-cog', running: 'pi-play-circle',
  extracting: 'pi-folder-open', compressing: 'pi-box', finalizing: 'pi-save',
  cancelling: 'pi-hourglass', paused: 'pi-pause-circle', completed: 'pi-check-circle',
  failed: 'pi-exclamation-circle', cancelled: 'pi-ban',
}

const getStatusColor = (status: string) => {
  switch (status) {
    case 'pending': return 'text-muted'
    case 'preparing':
    case 'running':
    case 'extracting':
    case 'compressing':
    case 'finalizing': return 'text-primary'
    case 'cancelling': return 'text-orange-400'
    case 'paused': return 'text-amber-400'
    case 'completed': return 'text-green-500'
    case 'failed': return 'text-red-500'
    case 'cancelled': return 'text-orange-500'
    default: return 'text-muted'
  }
}

const getStatusText = (status: string) => {
  return appStore.t(`decompress.status.${status}`) || status
}

function fillRetryPassword(task: Task) {
  const password = passwordStore.findCandidatePasswords(task.name || task.sourceFiles[0] || '')[0]
  if (password) { task.password = password; task.retryPasswordEdited = true }
  else appStore.setError(appStore.t('tasks.password.no_candidate'))
}
function submitPassword(task: Task) {
  if (!task.password || task.passwordRetryBusy || task.retryDraftId) return
  emit('retry-with-password', task.id)
}
function rowStatus(task: Task) {
  if (task.status === 'completed' && task.metrics?.delivery) {
    const summary = deliverySummary(task.metrics.delivery, appStore.language === 'en-US')
    if (summary) return summary
  }
  if (awaitingChoice(task)) return appStore.language === 'en-US' ? 'Review conflicts' : '待处理同名文件'
  if (task.status === 'pending' && task.zstdDictionaryRequired && !task.zstdDictionaryPath) return '请展开选择字典'
  if (task.sourceIssue || task.draftPasswordRequired) return '需要调整'
  if (task.passwordRequired && (task.status === 'pending' || task.status === 'failed')) {
    return appStore.language === 'zh-CN' ? '需要密码' : 'Password required'
  }
  if (task.status === 'failed' && appStore.language === 'zh-CN') {
    const reason = describeTaskFailure({ status: 'failed', errorMessage: task.error })
    if (reason && reason.category !== 'unknown') return reason.categoryLabel
  }
  return getStatusText(task.status)
}

const getStageText = (task: Task) => {
  if (task.zpaqRetrieval && task.status === 'completed') return '已恢复部分文件'
  if (task.comparisonSelection && task.status === 'completed') return '提取完成'
  if (task.status === 'paused') return getStatusText(task.status)
  switch (task.stage) {
    case 'password-attempt': return '验证解压密码'
    case 'Pre-checking': return '执行预检'
    case 'Extracting': return '正在解压'
    case 'Verifying': return '验证输出'
    case 'Splitting': return '正在分卷'
    case 'Finalizing': return '正在保存结果'
    case 'Probing': return '重新检查文件'
    case 'Encoding': return '视频编码'
    case 'Validating': return '完整验证'
    case 'Publishing': return '正在保存文件'
    case 'still-encoding': return '仍在编码'
    default: return getStatusText(task.status)
  }
}

const getFormatBadgeColor = (format?: string) => {
  switch (format?.toLowerCase()) {
    case 'zip': return `bg-primary/20 text-primary border-primary/30 shadow-[0_0_10px_rgba(var(--color-primary-rgb),0.15)]`
    case '7z': return 'bg-purple-500/20 text-purple-400 border-purple-500/30 shadow-[0_0_10px_rgba(168,85,247,0.15)]'
    case 'rar': return 'bg-red-500/20 text-red-400 border-red-500/30 shadow-[0_0_10px_rgba(239,68,68,0.15)]'
    default: return 'bg-input text-muted border-subtle'
  }
}

const getSeverityClass = (severity: string) => {
  switch (severity) {
    case 'error': return 'text-red-400'
    case 'warning': return 'text-yellow-400'
    case 'success': return 'text-green-400'
    default: return 'text-muted'
  }
}

watch([() => taskStore.recoveryTaskId, displayTasks], async ([id]) => {
  if (!id || !displayTasks.value.some(task=>task.id===id)) return
  expandedTasks.value.add(id); taskStore.recoveryTaskId = null
  await nextTick()
  const row=Array.from(document.querySelectorAll<HTMLElement>('[data-task-id]')).find(element=>element.dataset.taskId===id)
  const recovery = row?.closest('.task-row-container')?.querySelector<HTMLElement>('.draft-notice')
  const target = recovery?.querySelector<HTMLElement>('button, input') ?? row
  // The collapsed drawer has no scroll range yet. Only wait for its own
  // opening animation, never for looping indicators inside the task.
  const animations = recovery?.closest('.details-drawer')?.getAnimations?.() ?? []
  if (animations.length) {
    try { await Promise.all(animations.map(animation => animation.finished)) }
    catch { return } // The user closed the drawer while it was opening.
    if (!target?.isConnected || !expandedTasks.value.has(id)) return
  }
  target?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
}, {immediate:true})

// Resolve batch destinations only while task details are expanded; no directory scans per row.
watch(() => expandedTasks.value.size ? pendingDisplayTasks.value
  .filter(task => task.type === 'decompression' && (!task.workloadKind || task.workloadKind === 'archive'))
  .filter(task => !props.selectedTaskIds?.size || props.selectedTaskIds.has(task.id))
  .map(task => ({ id: task.id, source: task.sourceFiles[0], output: task.outputPath, subfolder: task.extractToSubfolder ?? false })) : [],
async (tasks, _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  previewPaths.value = {}
  const paths = await Promise.all(tasks.map(async task => {
    try {
      const path = await invoke<string>('preview_extraction_output', {
        filePath: task.source, outputPath: task.output, createSubdirectory: task.subfolder,
      })
      return [task.id, path] as const
    } catch { return [task.id, ''] as const }
  }))
  if (current) previewPaths.value = Object.fromEntries(paths)
})
</script>

<template>
  <div class="aero-table-container w-full h-full min-w-0 max-w-full overflow-x-hidden flex flex-col">
    <!-- 智慧表格 (重构为极简列表模式) -->
    <div class="glass-table w-full max-w-full flex-1 flex flex-col min-h-0 min-w-0 overflow-x-hidden">
      <!-- 表头 (高度压缩，字体减小) -->
      <div class="table-header sticky top-0 z-20 grid min-w-0 max-w-full items-center px-4 py-2.5 border-b border-subtle bg-card/95 backdrop-blur-xl text-dim text-xs font-bold tracking-[0.1em] uppercase shrink-0">
        <!-- 复选框列 -->
        <div class="w-8 shrink-0 flex items-center justify-center">
          <button
            v-if="props.selectedTaskIds && pendingDisplayTasks.length > 0"
            class="w-4 h-4 rounded border border-subtle/50 flex items-center justify-center hover:border-primary transition-colors"
            :class="pendingDisplayTasks.every(t => isSelected(t.id)) ? 'bg-primary border-primary' : 'bg-input/50'"
            @click.stop="pendingDisplayTasks.every(t => isSelected(t.id)) ? emit('deselect-all') : emit('select-all-pending')"
            :title="appStore.t('tasks.toggle_all')"
          >
            <i v-if="pendingDisplayTasks.every(t => isSelected(t.id))" class="pi pi-check text-sm text-white"></i>
          </button>
        </div>
        <div class="task-name-header min-w-0">{{ appStore.t('decompress.column.name') }}<span>{{ appStore.language === 'zh-CN' ? '格式' : 'Format' }}</span></div>
        <div class="min-w-0 text-center"><span class="hidden lg:inline">{{ appStore.t('decompress.column.status') }}</span><span class="lg:hidden">{{ appStore.language === 'en-US' ? 'Status' : '状态' }}</span></div>
        <div class="actions-caption">{{ appStore.language === 'zh-CN' ? '操作' : 'Actions' }}</div>
      </div>

      <!-- 表格内容 (高密度布局 + 物理隔断) -->
      <div class="table-body flex-1 min-w-0 max-w-full overflow-y-auto overflow-x-hidden custom-scrollbar p-3">
        <slot name="before-tasks"></slot>
        <TransitionGroup name="task-depart">
        <div v-for="task in displayTasks" :key="task.id" data-log-owner class="task-row-container mb-1.5 last:mb-0 group/row">
          <div
            class="task-row grid min-w-0 max-w-full items-center px-4 py-2 bg-card/40 border border-subtle/40 rounded-lg hover:border-primary/30 hover:bg-card/60 transition-all duration-200 cursor-pointer relative overflow-hidden shadow-sm"
            :class="{ 'has-password-input': task.passwordRequired }"
            data-testid="task-row"
            :data-task-id="task.id"
            @click="toggleExpand(task.id)"
            role="button"
            tabindex="0"
            :aria-expanded="expandedTasks.has(task.id)"
            @keydown.enter.self="toggleExpand(task.id)"
            @keydown.space.self.prevent="toggleExpand(task.id)"
          >
            <!-- 状态指示条 -->
            <div class="absolute left-0 top-0 bottom-0 w-1 bg-primary opacity-0 group-hover/row:opacity-100 transition-opacity duration-200"></div>

            <!-- 复选框 -->
            <div class="task-selection-cell w-8 shrink-0 flex items-center justify-center" @click.stop>
              <button
                v-if="props.selectedTaskIds && canConfigureTask(task)"
                type="button" role="checkbox" :aria-checked="isSelected(task.id)" :aria-label="`选择 ${queueName(task)}`" data-testid="task-select"
                class="w-4 h-4 rounded border flex items-center justify-center transition-all"
                :class="isSelected(task.id) ? 'bg-primary border-primary' : 'border-subtle/50 bg-input/50 hover:border-primary'"
                @click="emit('toggle-task', task.id)"
                @keydown.stop
              >
                <i v-if="isSelected(task.id)" class="pi pi-check text-sm text-white"></i>
              </button>
              <i v-else-if="task.status === 'completed'" class="pi pi-check-circle text-green-400/50 text-sm"></i>
              <i v-else-if="task.status === 'failed'" class="pi pi-exclamation-circle text-red-400/50 text-sm"></i>
              <i v-else-if="task.status === 'cancelled'" class="pi pi-ban text-muted/30 text-sm"></i>
              <i v-else-if="task.status === 'pending'" class="pi pi-clock text-muted/40 text-sm"></i>
              <div v-else class="w-4 h-4"></div>
            </div>

            <!-- 文件识别区 (极致紧凑) -->
            <div class="task-name-cell min-w-0 overflow-hidden flex flex-wrap items-center gap-x-3 gap-y-1">
              <span class="task-type-icon" :data-format="task.format?.toLowerCase()" aria-hidden="true"><i class="pi pi-file" /></span>
              <div class="task-title min-w-0 flex-1">
                <OverflowTooltip
                  :text="queueName(task)" :keep-end="8" :aria-label="queueName(task)"
                  class="min-w-0 flex-1 text-content font-bold text-sm tracking-tight group-hover/row:text-primary transition-colors leading-tight"
                >
                  {{ queueName(task) }}
                </OverflowTooltip>
                <small v-if="task.currentFile && ['running','preparing','extracting','compressing','finalizing','cancelling'].includes(task.status)"
                  class="task-current-file truncate" :title="task.currentFile">{{ task.currentFile.split(/[\\/]/).pop() }}</small>
              </div>
              <div class="task-name-meta">
                <span class="text-dim text-sm uppercase font-black tracking-widest bg-input/50 px-1 py-0 rounded border border-subtle/20 shrink-0">
                  {{ task.format?.toUpperCase() }}<template v-if="task.zpaqSnapshot"> · 快照 {{ task.zpaqSnapshot.version }}</template>
                </span>
              </div>
            </div>

            <!-- 状态与执行进度 -->
            <div
              class="task-status-cell min-w-0 grid items-center gap-2" :data-status="task.status"
              :data-password="task.passwordRequired || undefined"
              :class="{ 'is-terminal': !['running', 'extracting', 'compressing', 'preparing', 'finalizing', 'paused', 'cancelling'].includes(task.status) }"
            >
              <!-- 状态图标和文字 -->
              <div class="task-status-primary flex min-w-0 items-center justify-center gap-1.5">
                <i class="pi shrink-0 text-sm" :class="[task.passwordRequired ? 'pi-key' : statusIcons[task.status] || 'pi-question-circle', getStatusColor(task.status)]" aria-hidden="true"></i>
                <span
                  class="min-w-0 truncate text-xs font-black uppercase tracking-widest transition-all"
                  :class="[getStatusColor(task.status), { 'delivery-status': task.status === 'completed' && deliverySummary(task.metrics?.delivery) }]"
                  :title="rowStatus(task)"
                >
                  {{ rowStatus(task) }}
                </span>
              </div>

              <div v-if="['running', 'extracting', 'compressing', 'preparing', 'finalizing', 'cancelling'].includes(task.status)" class="task-status-runtime min-w-0">
                <div class="flex min-w-0 items-center gap-2 whitespace-nowrap text-xs">
                  <span class="task-runtime-stage font-bold text-muted"
                    :class="{ 'stage-repeats-status': task.stage === 'Extracting' && task.status === 'extracting' || getStageText(task) === getStatusText(task.status) }" :title="getStageText(task)">{{ getStageText(task) }}</span>
                  <span v-if="task.currentFile" class="runtime-file min-w-0 flex-1 truncate font-mono text-dim" :title="task.currentFile">{{ task.currentFile.split(/[\\/]/).pop() }}</span>
                  <span v-if="task.speed" class="runtime-speed shrink-0 font-mono text-dim">{{ task.speed }}</span>
                </div>

              <!-- 进度条（仅运行时显示） -->
              <div
                class="mt-1 h-1.5 bg-input/50 rounded-full overflow-hidden"
              >
                <div
                  class="archive-progress-fill working-progress-fill h-full bg-primary transition-all duration-300 rounded-full"
                  :style="{ width: `${task.progress || 0}%` }"
                ></div>
              </div>
              </div>

              <!-- 进度百分比 -->
              <span
                v-if="['running', 'extracting', 'compressing', 'preparing', 'finalizing', 'paused', 'cancelling'].includes(task.status)"
                class="task-status-percent shrink-0 text-xs font-mono text-primary font-bold"
              >
                <SmoothProgressValue :value="task.progress" />
              </span>
            </div>

            <!-- 密码内联输入 (自动破解失败时在行内显示) -->
            <div v-if="task.passwordRequired && !task.retryDraftId" class="task-password-cell flex items-center gap-1 shrink-0 px-2" @click.stop>
              <input
                :type="showPasswordInput === task.id ? 'text' : 'password'"
                :value="task.password || ''" autocomplete="off" :disabled="task.passwordRetryBusy"
                @keydown.enter.stop="!$event.isComposing && submitPassword(task)"
                @input="(e: Event) => { task.password = (e.target as HTMLInputElement).value; task.retryPasswordEdited = true }"
                :placeholder="appStore.t('tasks.password.placeholder')"
                class="h-7 w-36 rounded-lg bg-yellow-500/5 border border-yellow-500/50 text-xs px-2 font-mono outline-none focus:border-yellow-400 text-yellow-400 placeholder:text-yellow-500/50"
              />
              <button @click.stop="fillRetryPassword(task)" :disabled="task.passwordRetryBusy"
                class="h-7 w-7 rounded-lg border border-yellow-500/50 bg-yellow-500/10 flex items-center justify-center text-yellow-400 hover:bg-yellow-500/20 transition-colors shrink-0"
                :title="appStore.t('tasks.password.fill_vault')">
                <i class="pi pi-key text-xs"></i>
              </button>
              <button
                @click.stop="submitPassword(task)"
                :disabled="!task.password || task.passwordRetryBusy"
                class="h-7 w-7 rounded-lg bg-yellow-500 text-white flex items-center justify-center hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                :title="appStore.t('tasks.password.retry')"
              ><i class="pi pi-play text-xs"></i></button>
            </div>

            <!-- 行级操作保留日志快捷入口，展开和收起固定在最右侧 -->
            <div class="task-action-cell" data-testid="task-action-cell" @click.stop>
              <TaskLogLink v-if="task.status !== 'pending'" @expand="expandedTasks.add(task.id)" />
              <button
                v-if="task.status === 'pending' || (task.type === 'decompression' && ['failed','cancelled'].includes(task.status))"
                type="button"
                :disabled="task.historySaving || !!task.historySaveError || task.passwordRetryBusy"
                @click="task.type === 'compression' ? emit('cancel-task', task.id) : handleRemoveTask(task.id)"
                class="task-row-action text-dim hover:text-red-400 hover:bg-red-500/10"
                :data-testid="`remove-archive-task-${task.id}`"
                :title="task.type === 'compression' ? '取消排队任务' : appStore.t('tasks.remove')">
                <i :class="task.type === 'compression' ? 'pi pi-stop-circle' : 'pi pi-times'" class="text-xs"></i>
              </button>
              <button
                v-else-if="['preparing', 'running', 'compressing', 'extracting', 'finalizing'].includes(task.status)"
                type="button"
                @click="emit('pause-task', task.id)"
                :data-testid="`pause-archive-task-${task.id}`"
                class="task-row-action text-amber-400 hover:bg-amber-500/10"
                :title="appStore.t('tasks.pause_one')">
                <i class="pi pi-pause text-xs"></i>
              </button>
              <button
                v-else-if="task.status === 'paused'"
                type="button"
                @click="emit('resume-task', task.id)"
                :data-testid="`resume-archive-task-${task.id}`"
                class="task-row-action text-green-400 hover:bg-green-500/10"
                :title="appStore.t('tasks.resume_one')">
                <i class="pi pi-play text-xs"></i>
              </button>
              <button
                v-if="['preparing', 'running', 'compressing', 'extracting', 'finalizing', 'paused'].includes(task.status)"
                type="button"
                @click="emit('cancel-task', task.id)"
                class="task-row-action text-red-400 hover:bg-red-500/10"
                :data-testid="`stop-archive-task-${task.id}`"
                :title="appStore.t('tasks.stop_one')">
                <i class="pi pi-stop-circle text-xs"></i>
              </button>
              <span
                v-if="['pending', 'preparing', 'running', 'compressing', 'extracting', 'finalizing', 'paused'].includes(task.status)"
                class="task-action-divider"
                aria-hidden="true"
              ></span>
              <button
                type="button"
                class="task-row-action task-expand-action text-muted hover:text-primary hover:bg-primary/10"
                :data-testid="`toggle-archive-task-${task.id}`"
                :title="expandedTasks.has(task.id) ? '收起任务详情' : '展开任务详情'"
                :aria-label="expandedTasks.has(task.id) ? '收起任务详情' : '展开任务详情'"
                :aria-expanded="expandedTasks.has(task.id)"
                @click="toggleExpand(task.id)"
              >
                <i :class="['pi text-sm transition-transform duration-300',
                   'pi-chevron-down', { 'rotate-180 text-primary': expandedTasks.has(task.id) }] "></i>
              </button>
            </div>
          </div>

          <Transition :css="false" @enter="drawerTransition.enter" @leave="drawerTransition.leave"
            @enter-cancelled="drawerTransition.cancel" @leave-cancelled="drawerTransition.cancel">
            <div v-if="expandedTasks.has(task.id)" class="details-drawer relative min-w-0 max-w-full px-2 md:px-3 pb-4 pt-2">
              <div data-testid="decompression-task-details" class="task-detail-card rounded-2xl bg-card border border-dashed border-primary/30 shadow-2xl overflow-hidden relative group/detail">

                <!-- 详情区内容布局：改为弹性分配，防止溢出 -->
                <div class="task-detail-layout w-full min-w-0 relative z-10">
                  <!-- 左侧：核心配置 -->
                  <div data-testid="decompression-config-panel" class="task-config-panel min-w-0 p-4 border-r border-subtle/20 flex flex-col space-y-3 transition-colors group-hover/detail:bg-primary/[0.01] overflow-y-auto overflow-x-hidden custom-scrollbar">
                    <div class="flex flex-wrap gap-1 min-w-0 items-center justify-between">
                      <h4 class="task-config-heading min-w-0 text-primary text-xs font-black uppercase tracking-[0.2em] flex items-center gap-2 break-words">
                        <i class="pi pi-cog text-sm"></i>
                        {{ appStore.t('decompress.column.config') }}
                      </h4>
                      <ArchivePasswordLink v-if="!awaitingChoice(task) && !task.zstdDictionaryRequired && task.type === 'decompression' && task.sourceFiles[0] && ['pending', 'completed'].includes(task.status)"
                        :path="task.sourceFiles[0]" :batch="isSelected(task.id) && (props.selectedTaskIds?.size || 0) > 1"
                        :encoding="task.zipPasswordEncoding" :can-apply="task.status === 'pending' && !task.password"
                        @apply="value => { if (task.status === 'pending' && !task.password) { task.password = value; task.draftPasswordRequired = false } }" />
                      <OptionsDisclosure v-if="canFixNames(task)" class="task-zip-more" data-testid="task-zip-more"
                        :label="appStore.language === 'en-US' ? 'More' : '更多'" icon="pi pi-ellipsis-h" close-on-select>
                        <button type="button" class="name-trigger" data-testid="task-zip-names"
                          @click="nameTarget={id:task.id,path:task.sourceFiles[0]}">
                          <i class="pi pi-language" aria-hidden="true"/>
                          {{ appStore.language === 'en-US' ? 'Fix garbled filenames' : '修正文件名乱码' }}
                          <i v-if="task.zipNameChoice" class="pi pi-check" aria-hidden="true"/>
                        </button>
                      </OptionsDisclosure>
                    </div>

                    <div v-if="awaitingChoice(task) || task.conflictResolutionPending" data-testid="waiting-output" class="min-w-0 space-y-3 text-sm">
                      <p class="text-muted">{{ appStore.language === 'en-US' ? 'Review conflicts before saving to this folder.' : '确认同名文件的处理方式后，再写入此目录。' }}</p>
                      <p class="break-all rounded-xl border border-subtle bg-input/50 px-3 py-2 font-mono text-xs text-content">{{ task.conflicts[0]?.outputDirectory || task.outputPath }}</p>
                      <button type="button" :disabled="task.conflictResolutionPending" data-testid="review-conflict"
                        class="rounded-lg bg-primary px-3 py-2 text-xs font-bold text-white disabled:opacity-50" @click.stop="emit('review-conflict', task.id)">
                        {{ appStore.language === 'en-US' ? 'Review conflicts' : '处理同名文件' }}
                      </button>
                    </div>
                    <div v-else-if="task.type === 'decompression'" class="space-y-3.5">
                      <div v-if="task.comparisonSelection" data-testid="decompression-comparison-selection" class="rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs leading-relaxed"><strong class="text-primary">提取对比结果 · 所选 {{ task.comparisonSelection.paths.length }} 项</strong><p class="text-muted mt-1">精确范围与来源版本保留，原件保留；来源变化时请返回重新读取。</p><div v-if="task.status==='pending'" class="grid grid-cols-1 gap-2 mt-3"><label>文件夹结构<select v-model="task.comparisonSelection.keepStructure" class="w-full mt-1 p-2 rounded-lg bg-input border border-subtle"><option :value="true">保留相对路径</option><option :value="false">放在同一层</option></select></label><label>同名文件<select v-model="task.comparisonSelection.conflictPolicy" class="w-full mt-1 p-2 rounded-lg bg-input border border-subtle"><option value="rename">自动改名，保留两份</option><option value="skip">跳过已存在项</option></select></label></div><div v-if="task.status==='pending'&&task.comparisonSelection.source.encrypted" class="mt-3"><ComparisonPasswordField :password="task.password" :encoding="task.comparisonSelection.zipPasswordEncoding" :test-id="'comparison-task-password-'+task.id" @update:password="task.password=$event;task.draftPasswordRequired=false" @update:encoding="task.comparisonSelection.zipPasswordEncoding=$event;task.zipPasswordEncoding=$event"/></div><details class="mt-2"><summary class="cursor-pointer text-muted">查看所选范围</summary><p v-for="path in task.comparisonSelection.paths" :key="path" class="break-all mt-1">{{ path }}</p></details><a href="#/compare" class="inline-block mt-2 text-primary underline">返回资料对比处理来源或重新选择</a></div>
                      <div v-if="task.zpaqRetrieval" data-testid="decompression-zpaq-retrieval" class="rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs"><strong class="text-primary">快照 {{task.zpaqRetrieval.snapshot.version}} · 部分提取 {{task.zpaqRetrieval.paths.length}} 个文件</strong><p class="mt-1 text-muted">保留相对路径与原包，每次另存独立结果；受影响及未检查文件不包含在内。</p><details class="mt-2"><summary class="cursor-pointer text-muted">查看所选文件</summary><ul class="max-h-36 overflow-auto mt-2 space-y-1"><li v-for="path in task.zpaqRetrieval.paths" :key="path" class="break-all">{{path}}</li></ul></details></div>
                      <div v-if="task.readerSelection" data-testid="decompression-reader-selection" class="rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs leading-relaxed"><strong class="text-primary">提取图片 · 所选 {{ task.readerSelection.paths.length }} 张图片</strong><p class="text-muted mt-1">精确路径与来源版本保留；来源变化请返回浏览中心重新选择。</p><div v-if="task.status==='pending'" class="grid grid-cols-1 gap-2 mt-3"><label>文件夹结构<select v-model="task.readerSelection.keepStructure" class="w-full mt-1 p-2 rounded-lg bg-input border border-subtle"><option :value="true">保留包内路径</option><option :value="false">放在同一层</option></select></label><label>同名文件<select v-model="task.readerSelection.conflictPolicy" class="w-full mt-1 p-2 rounded-lg bg-input border border-subtle"><option value="rename">自动改名，保留两份</option><option value="skip">跳过已存在项</option></select></label></div><details class="mt-2"><summary class="cursor-pointer text-muted">查看所选路径{{ task.readerSelection.paths.length>40?'（前 40 张）':'' }}</summary><p v-for="path in task.readerSelection.paths.slice(0,40)" :key="path" class="break-all mt-1">{{ path }}</p></details><a href="#/browser" class="inline-block mt-2 text-primary underline" @click="appStore.openArchiveInBrowser(task.sourceFiles[0])">返回浏览中心处理来源或重新选择</a></div>
                      <div v-if="task.librarySourceId" data-testid="decompression-library-selection" class="rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs leading-relaxed"><strong class="text-primary">资料库所选 {{ task.selectedEntries?.length }} 个文件</strong><p class="text-muted mt-1">{{ task.libraryKeepStructure === false ? '平铺文件' : '保留包内目录' }} · {{ task.libraryConflictPolicy === 'skip' ? '同名跳过' : '同名自动改名' }}</p><details class="mt-2"><summary class="cursor-pointer text-muted">查看所选范围</summary><p v-for="path in task.selectedEntries" :key="path" class="break-all mt-1">{{ path }}</p></details><a href="#/library" class="inline-block mt-2 text-primary underline">返回资料库处理来源或重新选择</a></div>
                      <DraftRecoveryNotice v-if="!task.comparisonSelection && task.status === 'pending'" :sources="task.sourceFiles.map((path, index) => ({ path, issue: !task.missingSourceIndexes || task.missingSourceIndexes.includes(index) ? task.sourceIssue : undefined }))" :needs-password="task.draftPasswordRequired"
                        @replace="(index, path) => taskStore.replaceExtractionSource(task, index, path)"
                        @password="task.password = $event; task.draftPasswordRequired = false" />
                      <!-- 路径行：增加 flex-wrap 兜底，但在大多数状态下保持并排 -->
                      <div v-if="task.status === 'pending'" class="inherited-config-control space-y-2">
                        <SavedLocationPicker :current="task.outputPath" @select="task.outputPath = $event; task.configurationMode = 'individual'" />
                        <div class="task-output-row flex min-w-0 items-center justify-between gap-3">
                          <span class="task-output-label text-muted text-xs uppercase font-black tracking-widest opacity-90 shrink-0">{{ appStore.t('decompress.config.output') }}</span>
                          <div class="task-output-actions flex min-w-0 flex-wrap justify-end gap-1.5">
                            <button v-if="!task.comparisonSelection" @click.stop="handleSetSameDir(task)"
                                    class="h-6 px-2.5 rounded-md bg-primary/10 text-primary hover:bg-primary hover:text-white transition-all text-xs font-black whitespace-nowrap">
                              {{ appStore.t('decompress.config.output_same') }}
                            </button>
                            <button @click.stop="handleSelectOutputDir(task)"
                                    class="h-7 px-3 rounded-lg bg-primary text-white hover:brightness-110 active:scale-95 transition-all text-xs font-black whitespace-nowrap flex items-center gap-1.5 shadow-sm">
                              <i class="pi pi-folder-open text-xs"></i>
                              {{ appStore.t('decompress.config.output_select') }}
                            </button>
                          </div>
                        </div>
                        <div class="min-w-0 truncate px-3 py-2 rounded-xl bg-input/50 border border-subtle/50 font-mono text-sm text-content/80 shadow-inner" :title="task.outputPath || appStore.t('decompress.config.output_auto')">
                          {{ task.outputPath || appStore.t('decompress.config.output_auto') }}
                        </div>
                      </div>

                      <ZstdDictionaryPicker v-if="task.zstdDictionaryRequired && canConfigureTask(task)"
                        :key="task.id + task.sourceFiles[0]" v-model="task.zstdDictionaryPath"
                        v-model:additional="task.zstdAdditionalDictionaries" />
                      <ExtractionOutputPreview v-if="!task.zpaqRetrieval && task.status === 'pending' && (!task.workloadKind || task.workloadKind === 'archive')"
                        :source="task.sourceFiles[0] || ''" :output="task.outputPath" :subfolder="task.comparisonSelection?false:task.extractToSubfolder ?? false"
                        :conflict-policy="task.zstdDictionaryRequired ? 'rename' : undefined" :shared-count="sharedDestinations.get(task.id) || 0" @change-output="handleSelectOutputDir(task)" />
                      <p v-if="task.status === 'completed' && deliverySummary(task.metrics?.delivery)" class="text-sm font-semibold text-content">{{ rowStatus(task) }}</p>
                      <CompletedExtractionOutput v-if="task.status === 'completed' && (!task.workloadKind || task.workloadKind === 'archive')" :path="task.outputPath" :retrieval="task.zpaqRetrieval" />
                      <ZipPasswordEncodingField v-if="!task.zstdDictionaryRequired && !task.comparisonSelection && task.status === 'pending' && (supportsZipPasswordEncoding(task.sourceFiles[0] || '', task.format) || (!task.format && task.zipPasswordEncoding !== undefined))"
                        v-model="task.zipPasswordEncoding" :source-path="task.sourceFiles[0]" :source-format="task.format" test-id="task-zip-password-encoding" />
                      <ResourcePreflightCard :report="task.resourcePreflight" compact />
                      <FailedExtractionRetry v-if="!task.comparisonSelection && ['failed','cancelled'].includes(task.status) && (!task.workloadKind || task.workloadKind === 'archive')" :task-ids="[task.id]" inline @created="emit('retry-created', $event)" />

                      <div v-if="!task.comparisonSelection && !task.zpaqRetrieval && task.status === 'pending'" class="inherited-config-control flex min-w-0 flex-wrap items-center gap-x-5 gap-y-3">
                        <button type="button" role="switch" :aria-checked="task.extractToSubfolder" :disabled="task.status !== 'pending'" class="task-subfolder-option flex min-w-0 items-center gap-3 cursor-pointer group/check text-left disabled:cursor-not-allowed disabled:opacity-60" @click.stop="task.extractToSubfolder = !task.extractToSubfolder; task.configurationMode = 'individual'">
                          <span class="w-4 h-4 shrink-0 rounded border border-subtle flex items-center justify-center transition-all group-hover/check:border-primary"
                                :class="task.extractToSubfolder ? 'bg-primary border-primary' : 'bg-input'">
                            <i v-if="task.extractToSubfolder" class="pi pi-check text-xs text-white"></i>
                          </span>
                          <span class="min-w-0 whitespace-nowrap text-sm font-bold text-muted group-hover/check:text-content transition-colors tracking-tight">{{ appStore.t('decompress.config.output_sub') }}</span>
                        </button>
                        <button v-if="!task.zstdDictionaryRequired" type="button" role="switch" data-testid="task-recycle-source-switch" :aria-checked="task.recycleSourceAfterExtract" :disabled="task.status !== 'pending'" :title="appStore.t('decompress.config.recycle_source.desc')" class="flex min-w-0 items-center gap-3 cursor-pointer group/recycle text-left disabled:cursor-not-allowed disabled:opacity-60" @click.stop="task.recycleSourceAfterExtract = !task.recycleSourceAfterExtract; task.configurationMode = 'individual'">
                          <span class="w-4 h-4 shrink-0 rounded border border-subtle flex items-center justify-center transition-all group-hover/recycle:border-primary"
                                :class="task.recycleSourceAfterExtract ? 'bg-primary border-primary' : 'bg-input'">
                            <i v-if="task.recycleSourceAfterExtract" class="pi pi-check text-xs text-white"></i>
                          </span>
                          <span class="min-w-0 whitespace-nowrap text-sm font-bold text-muted group-hover/recycle:text-content transition-colors tracking-tight">{{ appStore.t('decompress.config.recycle_source') }}</span>
                        </button>
                      </div>

                      <!-- 密码输入区 (仅在自动破解失败时显示) -->
                      <div v-if="task.passwordRequired && task.status !== 'failed'" class="space-y-1.5 p-3 rounded-xl border border-yellow-500/30 bg-yellow-500/5">
                        <div class="flex items-center gap-2">
                          <i class="pi pi-lock text-sm text-yellow-400"></i>
                          <span class="text-yellow-400 text-xs font-black uppercase tracking-widest">{{ appStore.t('tasks.password.crack_failed') }}</span>
                        </div>
                        <div class="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-2">
                          <input
                            :type="showPasswordInput === task.id ? 'text' : 'password'"
                            :value="task.password || ''" autocomplete="off" :disabled="task.passwordRetryBusy"
                @keydown.enter.stop="!$event.isComposing && submitPassword(task)"
                            @input="(e: Event) => { task.password = (e.target as HTMLInputElement).value }"
                            @click.stop
                            :placeholder="appStore.t('tasks.password.placeholder')"
                            class="col-span-2 h-7 w-full min-w-0 rounded-lg bg-input/50 border border-yellow-500/50 text-sm px-3 font-mono outline-none focus:border-yellow-400 text-yellow-400 placeholder:text-yellow-500/50"
                          />
                          <button
                            @click.stop="fillRetryPassword(task)" :disabled="task.passwordRetryBusy"
                            class="h-7 w-7 justify-self-start rounded-lg border border-yellow-500/50 bg-yellow-500/10 flex items-center justify-center text-yellow-400 hover:bg-yellow-500/20 transition-colors shrink-0"
                            :title="appStore.t('tasks.password.fill_vault')">
                            <i class="pi pi-key text-xs"></i>
                          </button>
                          <button
                            @click.stop="submitPassword(task)"
                            :disabled="!task.password || task.passwordRetryBusy"
                            class="h-7 px-3 rounded-lg bg-yellow-500 text-white text-xs font-bold hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                          >{{ appStore.t('tasks.password.retry') }}</button>
                        </div>
                      </div>

                    </div>

                    <div v-else class="space-y-3 text-xs">
                      <div class="grid min-w-0 grid-cols-[minmax(0,90px)_minmax(0,1fr)] gap-x-3 gap-y-2">
                        <span class="text-muted font-black uppercase">输出文件</span>
                        <span class="min-w-0 break-words [overflow-wrap:anywhere] font-mono text-content" :title="task.outputPath">{{ task.outputPath }}</span>
                        <span class="text-muted font-black uppercase">压缩格式</span>
                        <span class="font-mono text-primary font-black">{{ task.format?.toUpperCase() }}</span>
                        <span class="text-muted font-black uppercase">压缩等级</span>
                        <span class="font-mono text-content">{{ task.compressionOptions?.level ?? '—' }}</span>
                        <span class="text-muted font-black uppercase">源文件</span>
                        <span class="font-mono text-content">{{ task.sourceFiles.length }} 项</span>
                        <span class="text-muted font-black uppercase">保留路径</span>
                        <span class="text-content">{{ task.compressionOptions?.preserve_paths ? '是' : '否' }}</span>
                        <span class="text-muted font-black uppercase">分卷</span>
                        <span class="text-content">{{ task.compressionOptions?.split_size ? `${task.compressionOptions.split_size} MB` : '关闭' }}</span>
                        <span class="text-muted font-black uppercase">加密</span>
                        <span class="text-content">{{ task.compressionOptions?.password ? '已启用' : '关闭' }}</span>
                      </div>
                    </div>
                    <ResourcePreflightCard v-if="task.type !== 'decompression'" :report="task.resourcePreflight" compact />
                  </div>

                  <!-- 右侧：执行日志 -->
                  <div data-testid="decompression-execution-panel" class="task-execution-panel min-w-0 p-4 flex flex-col overflow-y-auto overflow-x-hidden custom-scrollbar">
                    <p v-if="awaitingChoice(task)" class="mb-3 rounded-lg bg-primary/5 p-3 text-xs text-primary">
                      {{ appStore.language === 'en-US' ? 'Waiting for your choice' : '正在等待确认，尚未提交' }}
                    </p>
                    <TaskExecutionOverview v-else
                      :stage="getStageText(task)" :status="task.status" :progress="task.progress"
                      :speed="!['completed', 'failed', 'cancelled'].includes(task.status) ? task.speed : undefined"
                      :current-file="task.currentFile"
                    >
                      <template #progress><SmoothProgressValue data-testid="decompression-detail-progress" :value="task.progress" :immediate="['completed', 'failed', 'cancelled'].includes(task.status)" /></template>
                      <dl v-if="task.type === 'decompression' && (task.outputBytes !== undefined || task.totalBytes)" class="execution-metrics">
                        <div v-if="task.status !== 'completed' || task.outputBytes !== undefined" class="execution-metric"><dt>已解压</dt><dd class="text-primary" :title="(task.outputBytes || 0) + ' B'">{{ task.outputBytesEstimated ? '约 ' : '' }}{{ formatFileSize(task.outputBytes || 0) }}</dd></div>
                        <div v-if="task.status !== 'completed' || task.outputBytes === undefined" class="execution-metric"><dt>预计大小</dt><dd :title="(task.totalBytes || 0) + ' B'">{{ task.totalBytes ? formatFileSize(task.totalBytes) : '计算中' }}</dd></div>
                      </dl>
                      <template #extra>
                        <PasswordAttemptStatus v-if="task.currentPassword" :task="task" />
                      </template>
                    </TaskExecutionOverview>
                    <h4 class="task-log-heading text-xs font-bold mb-3 flex items-center justify-between">
                      <span class="flex items-center gap-2">
                        <i class="pi pi-align-left text-xs"></i>
                        {{ appStore.t('decompress.config.logs_title') }}
                      </span>
                    </h4>
                    <div tabindex="-1" data-task-log role="region" aria-label="解压执行日志" data-testid="decompression-log-viewport" class="log-viewport flex-1 min-w-0 overflow-y-auto overflow-x-hidden pr-2 space-y-1.5 custom-scrollbar">
                      <div v-for="(log, idx) in task.logs" :key="idx" class="task-log-entry flex min-w-0 gap-3 items-start group/log border-l-2 border-subtle/20 pl-3 py-0.5">
                        <span class="task-log-time text-muted font-mono text-xs mt-0.5 shrink-0">{{ new Date(log.timestamp).toLocaleTimeString([], {hour12: false}) }}</span>
                        <div class="task-log-message min-w-0 flex-1 truncate whitespace-nowrap text-sm leading-relaxed font-mono" :class="getSeverityClass(log.severity)" :title="archiveInspectionMessageForDisplay(log.message)">
                          {{ archiveInspectionMessageForDisplay(log.message) }}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Transition>

        </div>
        </TransitionGroup>
      </div>
    </div>
  </div>

  <ZipNameDialog v-if="nameTask" task :source="nameTask.sourceFiles[0]" :applied="nameTask.zipNameChoice"
    :apply="applyTaskNames" @close="nameTarget=undefined" />

  <!-- 归档内容预览弹窗 -->
  <Modal :visible="showContentsModal" :title="contentsFile" icon="pi pi-list" @update:visible="showContentsModal = $event">
    <div v-if="contentsLoading" class="flex items-center justify-center py-8">
      <i class="pi pi-spin pi-spinner text-primary text-lg"></i>
    </div>
    <div v-else-if="contentsList.length === 0" class="text-center py-8 text-muted text-xs">
      <i class="pi pi-info-circle text-2xl mb-2 block opacity-75"></i>
      {{ appStore.t('tasks.contents.unable') }}
    </div>
    <div v-else class="space-y-1 max-h-64 overflow-y-auto custom-scrollbar">
      <div class="text-xs font-bold text-muted mb-2 uppercase tracking-widest">
        {{ contentsList.length }} {{ appStore.t('tasks.contents.files') }}
      </div>
      <div v-for="(item, idx) in contentsList" :key="idx"
           class="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-input/30 text-sm font-mono text-content/80 hover:bg-primary/10 transition-colors">
        <i :class="item.endsWith('/') ? 'pi pi-folder text-yellow-400/70' : 'pi pi-file text-muted/50'" class="text-xs shrink-0"></i>
        <span class="truncate">{{ item }}</span>
      </div>
    </div>
  </Modal>

  <!-- 删除确认弹窗 -->
  <Modal :visible="!!taskToRemove" :title="appStore.t('tasks.confirm_delete')" size="xs"
    icon="pi pi-trash" @close="taskToRemove = null">
    <p class="sheet-confirm-copy">{{ taskStore.tasks.find(t => t.id === taskToRemove)?.name }}</p>
    <template #footer>
      <button type="button" class="sheet-cancel" @click="taskToRemove = null">{{ appStore.t('vault.confirm.cancel') }}</button>
      <button type="button" class="sheet-danger" @click="confirmRemoveTask">{{ appStore.t('vault.confirm.delete_btn') }}</button>
    </template>
  </Modal>
</template>

<style scoped>
.task-zip-more { margin-inline-start:auto; }
.task-zip-more :deep(.options-panel) { left:auto !important; right:0 !important; padding:.3rem; }
.name-trigger { display:flex; align-items:center; gap:.48rem; padding:.5rem; border-radius:var(--field-radius); font-size:.78rem; font-weight:650; }
.name-trigger:hover,.name-trigger:focus-visible { background:var(--bg-input); }

.aero-table-container {
  /* 解决展开时滚动条出现导致的布局跳动 */
  min-width: 0;
  max-width: 100%;
  overflow-x: hidden;
  scrollbar-gutter: stable;
}

/* 任务离开动画 - 向左下角斜飞消失 */
.task-depart-leave-active {
  transition: all 0.4s cubic-bezier(0.55, 0, 1, 0.45);
  overflow: hidden;
}

.task-depart-leave-to {
  opacity: 0;
  transform: translateX(-40px) translateY(10px) scale(0.9);
  max-height: 0;
  padding-top: 0;
  padding-bottom: 0;
  margin-bottom: 0;
}

.task-depart-move {
  transition: all 0.35s cubic-bezier(0.4, 0, 0.2, 1);
}

.table-body {
  /* 确保主体区域也有稳定的间隙 */
  min-width: 0;
  max-width: 100%;
  overflow-x: hidden;
  scrollbar-gutter: stable;
}

.details-drawer {
  /* 增加更有深度的内阴影和背景色差，与主行区分 */
  background-color: transparent;
  container-type: inline-size;
}

.task-detail-card {
  width: 100%;
  box-sizing: border-box;
  min-width: 0;
  max-width: 100%;
  background-image: linear-gradient(to bottom, rgba(var(--color-card-rgb), 0.92), rgba(var(--color-card-rgb), 0.98));
  transition: border-color 0.3s ease, box-shadow 0.3s ease;
  border: 1px solid color-mix(in srgb, var(--dynamic-accent) 24%, var(--border-subtle));
  box-shadow: none;
}

.task-detail-layout {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: stretch;
  /* Leave room for the page header, task row and fixed queue toolbar. */
  height: clamp(20rem, calc(100vh - 18rem), 40rem);
  min-height: 0;
  overflow-x: hidden;
}

.task-config-panel,
.task-execution-panel,
.log-viewport {
  min-width: 0;
  max-width: 100%;
  overflow-x: hidden;
}

.task-config-panel,
.task-execution-panel {
  height: 100%;
  min-height: 0;
  max-height: none;
}

.task-config-panel > * {
  flex-shrink: 0;
}

.task-config-panel { container: extraction-settings / inline-size; }

.task-execution-panel {
  container: task-execution / inline-size;
  overflow-y: auto;
  scrollbar-gutter: stable;
  overscroll-behavior: auto;
}

.task-execution-panel > * {
  flex-shrink: 0;
}

.log-viewport {
  /* Scroll the whole pane before allowing the log viewport to collapse. */
  flex: 1 0 12rem;
  min-height: 12rem;
  padding: .75rem;
  border: 1px solid color-mix(in srgb, var(--border-subtle) 55%, transparent);
  border-radius: .875rem;
  background: color-mix(in srgb, var(--bg-input) 35%, transparent);
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
}

.task-log-entry,
.task-log-message {
  max-width: 100%;
}



.task-current-file {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.task-log-message {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: .8125rem;
  line-height: 1.65;
  overflow: visible;
}

.task-log-heading {
  position: sticky;
  top: 0;
  z-index: 1;
  margin: .875rem 0 .625rem;
  padding: .375rem 0;
  color: var(--text-base);
  background: var(--bg-card);
}


@container extraction-settings (max-width: 24rem) {
  .task-output-row { flex-direction: column; align-items: stretch; }
  .task-output-actions { justify-content: flex-start; }
}

@container task-execution (max-width: 20rem) {
  .task-log-entry {
    align-items: stretch;
    flex-direction: column;
    gap: 0.25rem;
  }

  .task-log-message {
    white-space: normal;
    overflow-wrap: anywhere;
  }
}

.task-detail-card:focus-within {
  border-color: color-mix(in srgb, var(--dynamic-accent) 58%, var(--border-subtle));
}

.aero-drawer-enter-active, .aero-drawer-leave-active {
  transition: height 0.35s cubic-bezier(0.4, 0, 0.2, 1), 
              opacity 0.25s linear,
              margin 0.35s cubic-bezier(0.4, 0, 0.2, 1);
  overflow: hidden; /* 动画期间必须裁剪 */
}
.aero-drawer-enter-from, .aero-drawer-leave-to {
  height: 0 !important;
  opacity: 0 !important;
  margin-top: 0 !important;
  margin-bottom: 0 !important;
}

.task-row {
  height: auto;
  min-height: 52px;
}

.table-header,
.task-row {
  grid-template-columns: 2rem minmax(0, 1.15fr) minmax(0, 1fr) 5.75rem;
  column-gap: 0.75rem;
}

.task-action-cell {
  grid-column: 4;
  display: flex;
  min-width: 5.75rem;
  align-items: center;
  justify-content: flex-end;
  gap: 0.25rem;
  white-space: nowrap;
}

.task-row-action {
  display: inline-flex;
  width: 1.5rem;
  height: 1.5rem;
  flex: 0 0 1.5rem;
  align-items: center;
  justify-content: center;
  border-radius: 0.4rem;
  transition: color 180ms ease, background-color 180ms ease, transform 180ms ease;
}

.task-row-action:hover {
  transform: translateY(-1px);
}

.task-row-action:focus-visible {
  outline: 2px solid var(--dynamic-accent);
  outline-offset: 2px;
}

.task-action-divider {
  width: 1px;
  height: 1rem;
  flex: 0 0 1px;
  margin-inline: 0.125rem;
  background: var(--border-subtle);
  opacity: 0.75;
}

.task-password-cell {
  grid-column: 2 / 4;
  grid-row: 2;
  justify-self: end;
  max-width: 100%;
}

.task-row.has-password-input {
  height: auto;
  min-height: 52px;
  row-gap: 0.5rem;
}


.task-status-cell {
  grid-template-columns: minmax(0, 1fr) auto;
  row-gap: 0.25rem;
}

.task-status-primary {
  grid-column: 1;
  grid-row: 1;
  justify-content: flex-start;
}

.task-status-runtime {
  grid-column: 1 / -1;
  grid-row: 2;
}

.task-status-percent {
  grid-column: 2;
  grid-row: 1;
}

.delivery-status { white-space: normal; overflow-wrap: anywhere; letter-spacing: normal; }
.task-runtime-stage {
  min-width: 0;
  flex: 0 1 auto;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.task-status-cell.is-terminal {
  grid-template-columns: minmax(0, 1fr);
}

.task-status-cell.is-terminal .task-status-primary {
  justify-self: start;
}
@media (max-width: 980px) {
  .task-status-cell.is-terminal .task-status-primary { justify-self: center; }
}

.task-name-meta { display: flex; flex-wrap: wrap; align-items: center; gap: .3rem; min-width: 0; }
@media (max-width: 980px) {
  .task-name-cell { display: grid; grid-template-columns: minmax(0, 1fr); gap: 2px; }
  .task-detail-layout { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .table-header,
  .task-row { grid-template-columns: 2rem minmax(0, .9fr) minmax(0, 1.1fr) 5.75rem; }
}

.details-drawer {
  /* 移除静态 margin，由动画钩子精准控制 */
  background-color: transparent;
}

.pop-enter-active, .pop-leave-active { transition: all 0.4s cubic-bezier(0.34, 1.56, 0.64, 1); }
.pop-enter-from, .pop-leave-to { opacity: 0; transform: scale(0.95) translateY(10px); }

@container (max-width: 32rem) {
  .task-detail-layout { grid-template-columns: minmax(0, 1fr); height: auto; }
  .task-config-panel { height: auto; overflow: visible; border-right: 0; border-bottom: 1px solid var(--border-subtle); }
  .task-execution-panel { height: 26rem; }
}

@media (max-width: 760px) {
  .task-config-panel {
    padding: 1rem;
  }

  .task-execution-panel {
    padding: 1rem;
  }

  .table-header,
  .task-row {
    column-gap: 0.5rem;
    padding-inline: 0.75rem;
  }

  .task-row {
    height: auto;
    min-height: 42px;
  }

  .details-drawer {
    padding-inline: 0.25rem;
  }
}

@media (max-width: 520px) {
  .task-config-panel {
    padding: 0.75rem;
  }

  .task-config-heading {
    gap: 0.375rem;
    letter-spacing: 0.08em;
  }

  .task-output-row {
    align-items: flex-start;
    flex-direction: column;
    gap: 0.5rem;
  }

  .task-output-label,
  .task-output-actions {
    width: 100%;
  }

  .task-output-actions {
    justify-content: flex-start;
  }

  .task-output-actions button {
    max-width: 100%;
    height: auto;
    min-height: 1.75rem;
    white-space: normal;
  }

  .task-subfolder-option {
    align-items: flex-start;
  }

  .task-log-heading {
    letter-spacing: 0.08em;
  }

  .log-viewport {
    padding-right: 0;
  }

  .task-log-entry {
    align-items: stretch;
    flex-direction: column;
    gap: 0.25rem;
    padding-left: 0.5rem;
  }

  .task-log-time,
  .task-log-message {
    max-width: 100%;
  }

  .table-header {
    padding-inline: 0.5rem;
    letter-spacing: 0.04em;
  }

  .task-row {
    grid-template-columns: 2rem minmax(0, 1fr) minmax(0, 1fr) 5.75rem;
    padding-inline: 0.5rem;
  }

  .task-status-cell {
    gap: 0.375rem;
  }

  .task-status-runtime,
  .task-status-percent {
    display: none;
  }
}


</style>
