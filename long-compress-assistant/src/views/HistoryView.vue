<script setup lang="ts">
import HistoryClearDialog from '@/components/tasks/HistoryClearDialog.vue'
import DiscardEditsDialog from '@/components/ui/DiscardEditsDialog.vue'
import { deliverySummary } from '@/types/taskMetrics'
import OptionsDisclosure from '@/components/ui/OptionsDisclosure.vue'
import ArchivePasswordLink from '@/components/passwords/ArchivePasswordLink.vue'
import {recoveryTimeDescription} from '@/types/lzopRecovery'
import CompletedExtractionOutput from '@/components/tasks/CompletedExtractionOutput.vue'
import ArchiveOutputSummary from '@/components/compression/ArchiveOutputSummary.vue'
import ResultActions from '@/components/tasks/ResultActions.vue'
import { resultLocation } from '@/utils/resultLocation'
import Modal from '@/components/ui/Modal.vue'
import { cycleDialogFocus, topDialog } from '@/utils/dialogFocus'
import HelpHint from '@/components/ui/HelpHint.vue'
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { usePasswordStore } from '@/stores/password'
import { useHistoryStore } from '@/stores/history'
import { useAppStore } from '@/stores/app'
import type { TaskHistoryRecord, TaskHistoryStatus } from '@/types/taskHistory'
import HistoryExtractionDraft from '@/components/tasks/HistoryExtractionDraft.vue'
import HistoryCompressionDraft from '@/components/tasks/HistoryCompressionDraft.vue'
import { useArchiveConversionStore } from '@/stores/archiveConversion'
const conversion = useArchiveConversionStore()
const isRecovery = (record:TaskHistoryRecord) => record.executionConfig?.kind === 'archive-recovery'
const inspectRecovery = (record:TaskHistoryRecord) => {selectedRecord.value=null; appStore.openArchiveForDiagnosis({path:record.sourcePaths[0]})}
const isEdit = (record: TaskHistoryRecord) => record.executionConfig?.kind === 'archive-edit'
const openEditSource = (record: TaskHistoryRecord) => { selectedRecord.value = null; appStore.openArchiveInBrowser(record.sourcePaths[0]); window.location.hash = '#/browser' }
const isConversion = (record: TaskHistoryRecord) => record.executionConfig?.kind === 'archive-conversion'
const retryConversion = (record: TaskHistoryRecord) => { selectedRecord.value = null; conversion.restore(record) }
import HistoryMediaDraft from '@/components/tasks/HistoryMediaDraft.vue'
import { distinctPaths } from '@/utils/distinctPaths'
import { save } from '@tauri-apps/api/dialog'
import { getVersion } from '@tauri-apps/api/app'
import { invoke } from '@tauri-apps/api/tauri'
import { archiveInspectionMessageForDisplay, createTaskDiagnosticReport, describeTaskFailure, failureCategories, getTaskRecoveryGuidance, type FailureCategory } from '@/utils/taskFailure'

type TypeFilter = 'all' | 'compression' | 'decompression'
type StatusFilter = 'all' | TaskHistoryStatus
type RangeFilter = '7d' | '30d' | '90d' | 'all'

const historyStore = useHistoryStore()
const appStore = useAppStore()
function locateVaultEntry(id: string) {
  usePasswordStore().pendingProfileId = id
  selectedRecord.value = null
  window.location.hash = '#/vault'
}
const query = ref('')
const typeFilter = ref<TypeFilter>('all')
const statusFilter = ref<StatusFilter>('all')
const rangeFilter = ref<RangeFilter>('all')
const selectedRecord = ref<TaskHistoryRecord | null>(null)
const drawer = ref<HTMLElement | null>(null)
const retryDraft = ref<InstanceType<typeof HistoryCompressionDraft>>()
const pendingClose = ref<'close' | 'delete'>()
function requestClose(action: 'close' | 'delete' = 'close') {
  if (retryDraft.value?.busy) return
  if (retryDraft.value?.dirty) pendingClose.value = action
  else closeDetail(action)
}
function closeDetail(action = pendingClose.value) {
  pendingClose.value = undefined
  if (action === 'delete' && selectedRecord.value) scheduleRemoval(selectedRecord.value.id)
  selectedRecord.value = null
}
// Hidden WebViews can suspend animation frames before a transition finishes.
function canAnimateDrawer() {
  return !document.hidden && document.hasFocus() && !appStore.settings.accessibility?.reduceMotion
    && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}
let trigger: HTMLElement | null = null
function handleDrawerKey(event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing || !drawer.value || !selectedRecord.value ||
    !['Escape', 'Tab'].includes(event.key) || topDialog() !== drawer.value) return
  if (event.key === 'Tab') return cycleDialogFocus(drawer.value, event)
  event.preventDefault()
  requestClose()
}
watch(() => !!selectedRecord.value, visible => {
  if (visible) window.addEventListener('keydown', handleDrawerKey)
  else window.removeEventListener('keydown', handleDrawerKey)
})
function restoreDrawerTrigger() {
  if (selectedRecord.value) return
  const target = trigger
  trigger = null
  if (!target || topDialog()) return
  const focus = target.isConnected ? target : document.querySelector<HTMLElement>('[data-testid="history-record-row"]')
    ?? document.querySelector<HTMLElement>('[data-testid="history-open-statistics"]')
  focus?.focus({ preventScroll: true })
}
onUnmounted(() => window.removeEventListener('keydown', handleDrawerKey))
const detailLoading = ref(false)
const detailError = ref('')
let detailGeneration = 0
const loadSelectedLogs = async () => {
  const record = selectedRecord.value
  const request = ++detailGeneration
  detailError.value = ''
  detailLoading.value = false
  if (!record || record.logsLoaded !== false) return
  detailLoading.value = true
  try {
    const logs = await invoke<TaskHistoryRecord['logs']>('get_task_history_logs', { id: record.id })
    if (request !== detailGeneration || selectedRecord.value?.id !== record.id) return
    if (!Array.isArray(logs)) throw new Error('任务日志响应无效')
    // Keep details out of the paginated store; closing releases this log list.
    selectedRecord.value = { ...record, logs, logsLoaded: true }
  } catch (error) {
    if (request === detailGeneration) detailError.value = String(error)
  } finally {
    if (request === detailGeneration) detailLoading.value = false
  }
}
watch(() => selectedRecord.value?.id, () => { void loadSelectedLogs() })
onUnmounted(() => { detailGeneration++ })
const showClearConfirm = ref(false)
const showStatistics = ref(false)
const failureFilter = ref<'all' | FailureCategory>('all')
const advancedFilterCount = computed(() => [typeFilter.value, rangeFilter.value, failureFilter.value].filter(value => value !== 'all').length)
const exporting = ref(false)
const hasFilters = computed(() => !!query.value.trim() || typeFilter.value !== 'all' || statusFilter.value !== 'all' || failureFilter.value !== 'all' || rangeFilter.value !== 'all')
const openDetail = async (record: TaskHistoryRecord, event: Event, retry = false) => {
  trigger = event.currentTarget as HTMLElement
  selectedRecord.value = record
  await nextTick()
  const panel = drawer.value
  if (!panel || selectedRecord.value?.id !== record.id) return
  const heading = panel.querySelector<HTMLElement>('header')!
  const offset = heading.offsetHeight + 12
  panel.style.scrollPaddingTop = offset + 'px'
  heading.querySelector('button')?.focus({ preventScroll: true })
  if (!retry) return
  const draft = panel.querySelector<HTMLElement>('[data-testid="history-extraction-draft"], [data-testid="history-compression-draft"], [data-testid="history-media-draft"]')
  if (!draft) return
  draft.tabIndex = -1
  draft.focus({ preventScroll: true })
  panel.scrollTop += draft.getBoundingClientRect().top - panel.getBoundingClientRect().top - offset
}
const selectedFailure = computed(() => selectedRecord.value ? describeTaskFailure(selectedRecord.value) : null)
const resetFilters = () => {
  query.value = ''
  typeFilter.value = 'all'
  statusFilter.value = 'all'
  failureFilter.value = 'all'
  rangeFilter.value = 'all'
}
const recoveryGuidance = computed(() => selectedRecord.value ? getTaskRecoveryGuidance(selectedRecord.value) : null)

const exportDiagnostic = async () => {
  const record = selectedRecord.value
  if (!record || record.logsLoaded === false || exporting.value || detailLoading.value || detailError.value) return
  exporting.value = true
  try {
    const content = createTaskDiagnosticReport(record, await getVersion())
    const path = await save({ title: '导出任务诊断报告', defaultPath: 'task-diagnostic.json', filters: [{ name: 'JSON', extensions: ['json'] }] })
    if (!path) return
    await invoke('write_text_file', { path, content })
    appStore.setSuccess('诊断报告已导出')
  } catch (error) {
    appStore.setError(`诊断报告导出失败：${String(error)}`)
  } finally {
    exporting.value = false
  }
}

const DAY_MS = 86_400_000
const terminalColor: Record<TaskHistoryStatus, string> = {
  completed: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20',
  failed: 'text-red-500 bg-red-500/10 border-red-500/20',
  cancelled: 'text-amber-500 bg-amber-500/10 border-amber-500/20',
}

const safeTime = (value?: string | null) => {
  const time = value ? new Date(value).getTime() : Number.NaN
  return Number.isNaN(time) ? 0 : time
}

const pendingRemovals = ref(new Set<string>())
const committing = ref(new Set<string>())
const filteredRecords = computed(() => historyStore.sortedRecords.filter(record =>
  !pendingRemovals.value.has(record.id) && !committing.value.has(record.id)))
const recordPath = (record: TaskHistoryRecord) => record.outputPath || record.sourcePaths[0] || ''
const historyLabels = computed(() => distinctPaths(filteredRecords.value.map(recordPath)))

const stats = computed(() => {
  const records = filteredRecords.value
  const success = records.filter(record => record.status === 'completed').length
  const durations = records.filter(record => record.durationMs > 0).map(record => record.durationMs)
  return {
    total: records.length,
    successRate: records.length ? Math.round((success / records.length) * 100) : 0,
    processed: records.reduce((sum, record) => sum + Math.max(record.processedBytes, record.totalBytes), 0),
    averageDuration: durations.length ? durations.reduce((sum, value) => sum + value, 0) / durations.length : 0,
  }
})

const trend = computed(() => {
  const today = new Date()
  const dayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
  const buckets = Array.from({ length: 14 }, (_, index) => {
    const start = dayStart - (13 - index) * DAY_MS
    const end = start + DAY_MS
    const dayRecords = filteredRecords.value.filter(record => {
      const time = safeTime(record.completedAt)
      return time >= start && time < end
    })
    return {
      label: new Intl.DateTimeFormat(appStore.language || 'zh-CN', { month: 'numeric', day: 'numeric' }).format(start),
      total: dayRecords.length,
      success: dayRecords.filter(record => record.status === 'completed').length,
      failed: dayRecords.filter(record => record.status === 'failed').length,
    }
  })
  const max = Math.max(...buckets.map(bucket => bucket.total), 1)
  return buckets.map(bucket => ({ ...bucket, height: Math.max(4, (bucket.total / max) * 100) }))
})

const groupedRecords = computed(() => {
  const groups = new Map<string, TaskHistoryRecord[]>()
  filteredRecords.value.forEach(record => {
    const time = safeTime(record.completedAt)
    const key = time
      ? new Intl.DateTimeFormat(appStore.language || 'zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }).format(time)
      : appStore.t('history.unknown_date')
    groups.set(key, [...(groups.get(key) || []), record])
  })
  return Array.from(groups.entries()).map(([label, records]) => ({ label, records }))
})

const formatBytes = (bytes: number) => {
  if (!bytes) return '—'
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB']
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  return `${(bytes / 1024 ** index).toFixed(index > 1 ? 1 : 0)} ${units[index]}`
}

const formatDuration = (ms: number) => {
  if (!ms) return '—'
  if (ms < 1_000) return `${ms} ms`
  if (ms < 60_000) return `${(ms / 1_000).toFixed(1)} s`
  const minutes = Math.floor(ms / 60_000)
  return `${minutes}m ${Math.round((ms % 60_000) / 1_000)}s`
}

const formatDateTime = (value?: string | null) => {
  const time = safeTime(value)
  return time ? new Intl.DateTimeFormat(appStore.language || 'zh-CN', {
    month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).format(time) : '—'
}

const typeLabel = (record: TaskHistoryRecord) => isRecovery(record) ? `${record.format||'LZOP'} 部分提取` : isEdit(record) ? 'ZIP 编辑另存' : isConversion(record) ? (record.executionConfig?.kind === 'archive-conversion' && record.executionConfig.operation === 'zpaq-update' ? 'ZPAQ 增量更新' : '归档转换') : appStore.t(`history.type.${record.taskType}`)
const deliveredBytes = (record: TaskHistoryRecord) => record.metrics?.delivery
  ? record.metrics.outputBytes === 0 ? '0 B' : formatBytes(record.metrics.outputBytes)
  : formatBytes(Math.max(record.processedBytes, record.totalBytes))
const statusLabel = (record: TaskHistoryRecord) => isRecovery(record) && record.status==='completed' ? '已提取' : appStore.t(`history.status.${record.status}`)

const refresh = async () => {
  clearTimeout(searchTimer)
  try { await historyStore.fetchHistory() } catch { /* rendered by error state */ }
}
let searchTimer: ReturnType<typeof setTimeout> | undefined
watch([query, typeFilter, statusFilter, rangeFilter, failureFilter], () => {
  clearTimeout(searchTimer)
  selectedRecord.value = null
  historyStore.prepareQuery({
    text: query.value.trim(),
    taskType: typeFilter.value === 'all' ? undefined : typeFilter.value,
    status: statusFilter.value === 'all' ? undefined : statusFilter.value,
    failureCategory: failureFilter.value === 'all' ? undefined : failureFilter.value,
    since: rangeFilter.value === 'all' ? undefined : new Date(Date.now() - parseInt(rangeFilter.value, 10) * DAY_MS).toISOString(),
  })
  searchTimer = setTimeout(refresh, 250)
})
onUnmounted(() => clearTimeout(searchTimer))
const loadMore = async () => {
  try { await historyStore.loadMore() } catch { /* keep loaded rows and allow retry */ }
}
const loadNewer = async () => {
  try { await historyStore.loadNewer() } catch { /* keep this window available for retry */ }
}

function historyCleared(count: number) {
  showClearConfirm.value = false
  selectedRecord.value = null
  appStore.setSuccess(appStore.language === 'en-US' ? `Deleted ${count} history records` : `已删除 ${count} 条历史记录`)
  // Reveal the records that were kept. The filter watcher starts the new query.
  if (hasFilters.value) resetFilters()
  else void refresh()
}

// Keep the full record in the database until undo expires. The list omits logs.
let removalTimer: ReturnType<typeof setTimeout> | undefined
function undoRemoval() {
  clearTimeout(removalTimer)
  pendingRemovals.value.clear()
}
async function commitRemoval() {
  const ids = [...pendingRemovals.value]
  for (const id of ids) committing.value.add(id)
  undoRemoval()
  for (const id of ids) {
    try { await historyStore.deleteRecord(id) }
    catch (error) { appStore.setError(String(error)) }
    finally { committing.value.delete(id) }
  }
}
function scheduleRemoval(id: string) {
  clearTimeout(removalTimer)
  pendingRemovals.value.add(id)
  removalTimer = setTimeout(commitRemoval, 6500)
}
onUnmounted(() => { void commitRemoval() })

watch(filteredRecords, records => {
  if (selectedRecord.value && !records.some(record => record.id === selectedRecord.value?.id)) {
    selectedRecord.value = null
  }
})

onMounted(() => { historyStore.prepareQuery({ text: '' }); void refresh() })
</script>

<template>
  <div class="history-view h-full min-w-0 overflow-y-auto overflow-x-hidden custom-scrollbar p-responsive p-6 lg:p-8">
    <div class="history-content mx-auto w-full max-w-[1500px]">
      <header class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div class="flex items-center gap-3">
            <h1 class="text-2xl font-black text-content tracking-tight">{{ appStore.t('nav.history') }}</h1>
            <HelpHint label="历史记录说明"><span data-testid="history-retention-policy">搜索和筛选覆盖全部已保存历史。页面最多显示 500 条，更早和更新记录均可继续浏览，不会删除历史。新完成的任务请刷新；统计仅针对当前显示记录。</span></HelpHint>
          </div>
        </div>
        <div class="flex gap-2">
          <button type="button" data-testid="history-open-statistics" class="history-ghost-button" @click="showStatistics = true"><i class="pi pi-chart-bar"></i>统计</button>
          <button type="button" class="history-ghost-button" :disabled="historyStore.isLoading" @click="refresh">
            <i class="pi pi-refresh" :class="{ 'pi-spin': historyStore.isLoading }"></i>
            {{ appStore.t('history.refresh') }}
          </button>
          <button type="button" class="history-ghost-button text-red-500" data-testid="history-clear-open"
            :disabled="historyStore.isLoading || !filteredRecords.length || !!pendingRemovals.size || !!committing.size"
            :title="pendingRemovals.size || committing.size ? '请先撤销删除或等待删除完成' : undefined" @click="showClearConfirm = true">
            <i class="pi pi-trash"></i>{{ appStore.t('history.clear') }}
          </button>
        </div>
      </header>

      <div class="workspace-panel history-feed custom-scrollbar">
      <button v-if="historyStore.hasNewer" class="history-control" data-testid="history-load-newer" type="button" :disabled="historyStore.isLoading" @click="loadNewer">查看较新的记录</button>

      <Modal v-model:visible="showStatistics" title="统计与趋势" size="lg" cancel-text="关闭统计" :show-footer="false">
      <div class="space-y-4" data-testid="history-statistics-content">
      <p class="text-sm text-muted">统计范围为已加载的 {{ filteredRecords.length }} 条记录</p>
      <section class="grid grid-cols-2 xl:grid-cols-4 gap-3" data-testid="history-kpis">
        <article class="history-kpi history-kpi-primary">
          <div><span>{{ appStore.t('history.total_tasks') }}</span><i class="pi pi-inbox"></i></div>
          <strong>{{ stats.total }}</strong>
        </article>
        <article class="history-kpi">
          <div><span>{{ appStore.t('history.success_rate') }}</span><i class="pi pi-check-circle text-emerald-500"></i></div>
          <strong>{{ stats.successRate }}<em>%</em></strong>
        </article>
        <article class="history-kpi">
          <div><span>{{ appStore.t('history.processed_volume') }}</span><i class="pi pi-database text-sky-500"></i></div>
          <strong class="text-[clamp(1.2rem,2vw,2rem)]">{{ formatBytes(stats.processed) }}</strong>
        </article>
        <article class="history-kpi">
          <div><span>{{ appStore.t('history.average_duration') }}</span><i class="pi pi-stopwatch text-amber-500"></i></div>
          <strong class="text-[clamp(1.2rem,2vw,2rem)]">{{ formatDuration(stats.averageDuration) }}</strong>
        </article>
      </section>

      <section class="history-panel p-4 sm:p-5">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
          <div>
            <h2 class="font-black text-content mt-1">{{ appStore.t('history.trend_title') }}</h2>
          </div>
          <div class="flex flex-wrap gap-3 text-xs font-bold text-muted">
            <span class="flex items-center gap-1.5"><i class="w-2 h-2 rounded-full bg-primary"></i>{{ appStore.t('history.legend.total') }}</span>
            <span class="flex items-center gap-1.5"><i class="w-2 h-2 rounded-full bg-emerald-500"></i>{{ appStore.t('history.legend.completed') }}</span>
            <span class="flex items-center gap-1.5"><i class="w-2 h-2 rounded-full bg-red-500"></i>{{ appStore.t('history.legend.failed') }}</span>
          </div>
        </div>
        <div class="history-chart h-32 flex items-end gap-1.5 sm:gap-2" data-testid="history-trend">
          <div v-for="bucket in trend" :key="bucket.label" class="group flex-1 h-full flex flex-col justify-end items-center min-w-0">
            <div class="relative w-full max-w-8 flex-1 flex items-end">
              <div class="w-full rounded-t-lg bg-gradient-to-t from-primary to-primary/50 transition-all duration-700 group-hover:brightness-110" :style="{ height: `${bucket.height}%` }">
                <div v-if="bucket.success" class="absolute bottom-0 left-0 w-1/2 bg-emerald-400/80 rounded-tl-lg" :style="{ height: `${Math.max(8, bucket.success / Math.max(bucket.total, 1) * bucket.height)}%` }"></div>
                <div v-if="bucket.failed" class="absolute bottom-0 right-0 w-1/2 bg-red-400/80 rounded-tr-lg" :style="{ height: `${Math.max(8, bucket.failed / Math.max(bucket.total, 1) * bucket.height)}%` }"></div>
              </div>
            </div>
            <span class="mt-2 text-[9px] text-dim truncate w-full text-center">{{ bucket.label }}</span>
          </div>
        </div>
      </section>

      </div>
      </Modal>

      <section class="history-panel history-filters p-3 flex flex-wrap items-center gap-2" aria-label="History filters">
        <label class="relative flex-1 min-w-[180px]">
          <i class="pi pi-search absolute left-4 top-1/2 -translate-y-1/2 text-dim"></i>
          <input v-model="query" @keydown.esc="!$event.isComposing && (query = '')" data-testid="history-search" class="history-control w-full" style="padding-left: 2.75rem" placeholder="搜索历史" aria-label="搜索全部历史：文件名、路径或失败原因">
        </label>
        <select v-model="statusFilter" class="history-control min-w-0" data-testid="history-status-filter" aria-label="任务状态">
          <option value="all">{{ appStore.t('history.status.all') }}</option><option value="completed">{{ appStore.t('history.status.completed') }}</option><option value="failed">{{ appStore.t('history.status.failed') }}</option><option value="cancelled">{{ appStore.t('history.status.cancelled') }}</option>
        </select>
        <OptionsDisclosure label="更多筛选" icon="pi pi-filter" :count="advancedFilterCount">
          <label class="history-filter-field">失败类别
            <select v-model="failureFilter" class="history-control min-w-0 xl:max-w-48" data-testid="history-failure-filter" aria-label="失败类别">
              <option value="all">全部失败类别</option>
              <option v-for="(label, value) in failureCategories" :key="value" :value="value">{{ label }}</option>
            </select>
          </label>
          <label class="history-filter-field">任务类型
            <select v-model="typeFilter" class="history-control min-w-0" data-testid="history-type-filter">
              <option value="all">{{ appStore.t('history.type.all') }}</option><option value="compression">{{ appStore.t('history.type.compression') }}</option><option value="decompression">{{ appStore.t('history.type.decompression') }}</option>
            </select>
          </label>
          <label class="history-filter-field">时间范围
            <select v-model="rangeFilter" class="history-control min-w-0" data-testid="history-range-filter">
              <option value="7d">{{ appStore.t('history.range.7d') }}</option><option value="30d">{{ appStore.t('history.range.30d') }}</option><option value="90d">{{ appStore.t('history.range.90d') }}</option><option value="all">{{ appStore.t('history.range.all') }}</option>
            </select>
          </label>
        </OptionsDisclosure>
      </section>

      <div v-if="hasFilters" class="history-filter-info flex items-center justify-between gap-3 text-sm text-muted">
        <span role="status">{{ historyStore.isLoading ? '正在查找…' : `已显示 ${filteredRecords.length} 条${historyStore.hasMore || historyStore.hasNewer ? '，还有更多' : ''}` }}</span>
        <button class="history-control shrink-0" data-testid="history-reset-filters" @click="resetFilters">清除筛选</button>
      </div>

      <div v-if="historyStore.error" class="history-panel p-8 text-center">
        <i class="pi pi-exclamation-triangle text-red-500 text-2xl"></i><p class="font-black mt-3">{{ appStore.t('history.load_failed') }}</p><p class="text-xs text-muted mt-1 break-all">{{ historyStore.error }}</p>
      </div>
      <div v-if="historyStore.isLoading && !historyStore.isInitialized" class="history-panel p-5 space-y-3" aria-busy="true">
        <div v-for="index in 5" :key="index" class="h-16 rounded-2xl bg-input/70 animate-pulse"></div>
      </div>
      <div v-else-if="!filteredRecords.length && !historyStore.error" class="history-panel min-h-72 flex flex-col items-center justify-center text-center p-8" data-testid="history-empty">
        <div class="w-16 h-16 rounded-3xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary"><i class="pi pi-history text-2xl"></i></div>
        <h2 class="font-black text-lg mt-5">{{ hasFilters ? appStore.t('history.no_matches') : appStore.t('history.empty_title') }}</h2>
        <p class="text-sm text-muted mt-2 max-w-md">{{ hasFilters ? '已查找全部保存的历史。试试缩短关键词，或清除筛选条件。' : appStore.t('history.empty_hint') }}</p>
      </div>

      <section v-else-if="filteredRecords.length" class="space-y-5" data-testid="history-list">
        <div v-for="group in groupedRecords" :key="group.label">
          <div class="history-day flex items-center gap-3"><h2 class="text-xs font-black uppercase tracking-[0.16em] text-muted">{{ group.label }}</h2><span class="h-px bg-subtle flex-1"></span><span class="text-xs text-muted">{{ group.records.length }}</span></div>
          <div class="history-panel divide-y divide-subtle/60 overflow-hidden">
            <article v-for="record in group.records" :key="record.id" class="history-row grid gap-3 p-4 cursor-pointer hover:bg-primary/5 transition-colors" tabindex="0" data-testid="history-record-row" @click="openDetail(record, $event)" @keydown.enter.self.prevent="openDetail(record, $event)">
              <div class="flex items-center gap-3 min-w-0">
                <div class="w-10 h-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0"><i :class="record.taskType === 'compression' ? 'pi pi-box' : 'pi pi-folder-open'"></i></div>
                <div class="min-w-0"><h3 class="font-black text-content truncate">{{ record.name }}</h3>
                <p class="text-xs text-muted truncate mt-0.5" :title="recordPath(record)">{{ historyLabels.get(recordPath(record)) || recordPath(record) }}</p>
                <p v-if="record.status === 'completed' && deliverySummary(record.metrics?.delivery)" class="text-xs text-content font-bold mt-1">{{ deliverySummary(record.metrics?.delivery, appStore.language === 'en-US') }}</p>
                </div>
              </div>
              <div class="history-type flex items-center gap-2 text-xs text-muted"><span class="history-chip">{{ typeLabel(record) }}</span><span v-if="record.format" class="history-chip uppercase">{{ record.format }}</span></div>
              <div class="history-size text-xs text-muted"><strong class="block text-content">{{ record.metrics?.delivery ? (appStore.language === 'en-US' ? 'Written ' : '写入 ') : '' }}{{ deliveredBytes(record) }}</strong><span>{{ formatDuration(record.durationMs) }}</span></div>
              <div class="history-status-cluster">
                <span data-testid="history-status-badge" class="history-status-badge px-2.5 py-1 rounded-full border text-xs font-black" :class="isRecovery(record) && record.status==='completed' ? 'text-amber-600 border-amber-500/30 bg-amber-500/10' : terminalColor[record.status]">{{ statusLabel(record) }}</span>
                <time class="history-completed-at text-xs text-dim hidden sm:block">{{ formatDateTime(record.completedAt) }}</time>
                <i class="pi pi-chevron-right text-dim shrink-0"></i>
              </div>
              <ResultActions compact class="history-record-actions" :available="!!resultLocation(record)" :path="record.archiveOutput?.primaryPath || record.outputPath" :directory="record.taskType === 'decompression'" :split="record.archiveOutput?.split" :retrieval="record.executionConfig?.kind==='archive-extraction'?record.executionConfig.zpaqRetrieval:undefined" :output="record.archiveOutput" @keydown.enter.stop>
                <template #primary>
                  <button v-if="isRecovery(record)" class="history-repeat-action" data-testid="history-recovery-inspect" @click.stop="inspectRecovery(record)">重新检查原包</button>
                  <button v-if="!isRecovery(record) && record.taskType === 'decompression' && (!record.workloadKind || record.workloadKind === 'archive')" class="history-repeat-action" data-testid="history-retry" @click.stop="openDetail(record, $event, true)">再次解压</button>
                  <button v-if="isEdit(record)" class="history-repeat-action" data-testid="history-edit-source" @click.stop="openEditSource(record)">打开原包编辑</button>
                  <button v-else-if="isConversion(record)" :disabled="conversion.busy" class="history-repeat-action" data-testid="history-conversion-retry" @click.stop="retryConversion(record)">{{ record.executionConfig?.kind === 'archive-conversion' && record.executionConfig.operation === 'zpaq-update' ? '再次更新' : '再次转换' }}</button>
                  <button v-else-if="record.taskType === 'compression' && (!record.workloadKind || record.workloadKind === 'archive')" class="history-repeat-action" data-testid="history-compression-retry" @click.stop="openDetail(record, $event, true)">再次压缩</button>
                  <button v-if="record.taskType === 'compression' && ['image', 'video', 'pdf'].includes(record.workloadKind)" class="history-repeat-action" data-testid="history-media-retry" @click.stop="openDetail(record, $event, true)">再次处理</button>
                </template>
              </ResultActions>
            </article>
          </div>
        </div>
      </section>

    <div v-if="historyStore.hasMore" class="px-6 pb-6 text-center">
      <p class="text-sm text-muted mb-3">还有符合当前条件的记录。</p>
      <button class="history-control" data-testid="history-load-more" :disabled="historyStore.isLoading" @click="loadMore">{{ historyStore.isLoading ? '正在加载…' : '加载更多结果' }}</button>
    </div>

    </div>
      <div v-if="pendingRemovals.size && !selectedRecord" role="status" class="undo-history">
        <span>已删除 {{ pendingRemovals.size }} 条历史记录</span>
        <button type="button" class="undo-history-action" data-testid="history-undo-remove" @click="undoRemoval">{{ pendingRemovals.size > 1 ? '撤销全部' : '撤销' }}</button>
      </div>
    </div>

    <Teleport to="body">
      <transition name="history-drawer" :css="canAnimateDrawer()" @after-leave="restoreDrawerTrigger">
        <div v-if="selectedRecord" class="history-overlay fixed inset-0 z-[360] bg-slate-950/35 backdrop-blur-sm flex justify-end" @click.self="requestClose()">
          <aside ref="drawer" role="dialog" aria-modal="true" :aria-label="selectedRecord.name" class="history-detail history-detail-solid h-full w-full max-w-[520px] overflow-y-auto overflow-x-hidden custom-scrollbar p-5 sm:p-7" data-testid="history-detail">
            <header class="history-detail-heading flex items-start justify-between gap-4 mb-6"><div class="min-w-0"><h2 class="text-2xl font-black text-content truncate mt-2">{{ selectedRecord.name }}</h2><p class="text-sm text-muted mt-1">{{ typeLabel(selectedRecord) }} · {{ selectedRecord.format?.toUpperCase() || '—' }}</p></div><button class="history-icon-button" :aria-label="appStore.t('common.close')" @click="requestClose()"><i class="pi pi-times"></i></button></header>
            <section v-if="selectedFailure" class="detail-section border-red-500/20 bg-red-500/5 mb-5" data-testid="history-final-failure" aria-label="最终失败原因">
              <h3 class="text-red-500">最终失败原因</h3>
              <p class="text-sm text-red-500 font-bold mt-2">{{ selectedFailure.categoryLabel }} · {{ selectedFailure.stageLabel }}</p>
              <p class="text-sm text-red-500/90 break-words mt-3">{{ archiveInspectionMessageForDisplay(selectedFailure.message) }}</p>
            </section>
            <div class="grid grid-cols-2 gap-3 mb-5"><div class="detail-metric"><span>{{ appStore.t('history.detail.status') }}</span><strong :class="isRecovery(selectedRecord) && selectedRecord.status==='completed' ? 'text-amber-600' : terminalColor[selectedRecord.status].split(' ')[0]">{{ statusLabel(selectedRecord) }}</strong></div><div class="detail-metric"><span>{{ appStore.t('history.detail.duration') }}</span><strong>{{ formatDuration(selectedRecord.durationMs) }}</strong></div><div class="detail-metric"><span>{{ selectedRecord.metrics?.delivery ? (appStore.language === 'en-US' ? 'Written' : '实际写入') : appStore.t('history.detail.volume') }}</span><strong>{{ deliveredBytes(selectedRecord) }}</strong></div><div class="detail-metric"><span>{{ appStore.t('history.detail.completed_at') }}</span><strong>{{ formatDateTime(selectedRecord.completedAt) }}</strong></div></div>
            <section class="detail-section"><h3><i class="pi pi-sign-in"></i>{{ appStore.t('history.detail.sources') }}</h3><div class="space-y-2 mt-3"><code v-for="source in selectedRecord.sourcePaths" :key="source" class="detail-path">{{ source }}</code><p v-if="!selectedRecord.sourcePaths.length" class="text-sm text-dim">—</p></div></section>
            <section v-if="selectedRecord.executionConfig?.kind==='archive-recovery'" class="detail-section" data-testid="history-recovery-details"><h3 class="text-amber-600">部分提取记录</h3><p class="mt-2 text-sm">已提取 {{selectedRecord.executionConfig.recoveredFiles}} 个完整文件<template v-if="selectedRecord.executionConfig.recoveredDirectories">、{{selectedRecord.executionConfig.recoveredDirectories}} 个目录</template>；后续内容未确认。</p><p v-if="selectedRecord.executionConfig.timePreservation&&(selectedRecord.executionConfig.recoveredFiles||selectedRecord.executionConfig.recoveredDirectories)" class="mt-2 text-xs text-muted" data-testid="history-recovery-time">{{recoveryTimeDescription(selectedRecord.executionConfig.timePreservation)}}</p><p class="mt-2 break-words text-xs text-muted">{{archiveInspectionMessageForDisplay(selectedRecord.executionConfig.stopReason)}}</p><button class="history-chip text-primary mt-3" @click="inspectRecovery(selectedRecord)">重新检查原包</button></section>
            <p v-if="selectedRecord.status === 'completed' && deliverySummary(selectedRecord.metrics?.delivery)" class="text-sm font-semibold mb-3">{{ deliverySummary(selectedRecord.metrics?.delivery, appStore.language === 'en-US') }}</p>
            <section v-if="selectedRecord.retryOfTaskId" class="detail-section" data-testid="history-retry-origin"><h3>从失败任务重新创建</h3><p class="text-xs text-muted mt-2">这是独立的新任务，原失败记录保持不变。原任务编号：</p><code class="detail-path mt-2">{{ selectedRecord.retryOfTaskId }}</code></section>
            <section v-if="!isRecovery(selectedRecord) && selectedRecord.status === 'completed' && selectedRecord.taskType === 'decompression' && (!selectedRecord.workloadKind || selectedRecord.workloadKind === 'archive')" class="detail-section"><CompletedExtractionOutput :path="selectedRecord.outputPath" :retrieval="selectedRecord.executionConfig?.kind==='archive-extraction'?selectedRecord.executionConfig.zpaqRetrieval:undefined" /></section>
            <section v-else class="detail-section"><h3><i class="pi pi-sign-out"></i>{{ appStore.t('history.detail.output') }}</h3><code class="detail-path mt-3">{{ selectedRecord.outputPath || '—' }}</code><ArchiveOutputSummary v-if="selectedRecord.status === 'completed' && selectedRecord.archiveOutput" :output="selectedRecord.archiveOutput" /><ResultActions v-else-if="resultLocation(selectedRecord)" class="mt-3" :path="selectedRecord.outputPath" /></section>
            <section v-if="recoveryGuidance" class="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4" data-testid="history-recovery-guidance" :aria-label="recoveryGuidance.title">
              <h3 class="font-bold">{{ recoveryGuidance.title }}</h3>
              <ol class="mt-2 list-decimal pl-5 space-y-2 text-sm leading-relaxed">
                <li v-for="step in recoveryGuidance.steps" :key="step">{{ step }}</li>
              </ol>
            </section>
            <section class="detail-section">
              <button class="history-control" data-testid="history-export" :disabled="exporting || detailLoading || !!detailError" @click="exportDiagnostic">{{ exporting ? '正在导出…' : '导出诊断报告' }}</button>
              <p class="text-xs text-muted mt-2">报告包含此任务已保存的文件路径、错误和日志；旧记录缺失的信息不会补写。</p>
            </section>
            <ArchivePasswordLink v-if="!isRecovery(selectedRecord) && selectedRecord.status === 'completed' && (!selectedRecord.workloadKind || selectedRecord.workloadKind === 'archive') && (selectedRecord.taskType === 'decompression' ? selectedRecord.sourcePaths[0] : selectedRecord.outputPath)"
              nested @locate="locateVaultEntry" :path="selectedRecord.taskType === 'decompression' ? selectedRecord.sourcePaths[0] : (selectedRecord.archiveOutput?.primaryPath || selectedRecord.outputPath || '')" />
            <HistoryExtractionDraft v-if="!isRecovery(selectedRecord) && selectedRecord.taskType === 'decompression' && (!selectedRecord.workloadKind || selectedRecord.workloadKind === 'archive')" :record="selectedRecord" />
            <section v-if="isEdit(selectedRecord)" class="detail-section"><p class="text-xs leading-relaxed text-muted">本条为 ZIP 编辑另存的结果记录。未完成的修改可从“编辑草稿”恢复；密码需重新填写，已完成的记录不会自动重复执行。</p><button class="history-chip text-primary mt-2" data-testid="history-edit-source" @click="openEditSource(selectedRecord)">打开原包编辑</button></section>
            <button v-else-if="isConversion(selectedRecord)" :disabled="conversion.busy" class="history-chip text-primary" @click="retryConversion(selectedRecord)">{{ selectedRecord.executionConfig?.kind === 'archive-conversion' && selectedRecord.executionConfig.operation === 'zpaq-update' ? '再次更新' : '再次转换' }}</button>
            <HistoryCompressionDraft ref="retryDraft" v-else-if="selectedRecord.taskType === 'compression' && (!selectedRecord.workloadKind || selectedRecord.workloadKind === 'archive')" :record="selectedRecord" />
            <HistoryMediaDraft v-if="selectedRecord.taskType === 'compression' && ['image', 'video', 'pdf'].includes(selectedRecord.workloadKind)" :record="selectedRecord" />
            <section class="detail-section" data-testid="history-logs">
              <h3><i class="pi pi-list"></i>{{ appStore.t('history.detail.logs') }}</h3>
              <p v-if="detailLoading" role="status">正在读取此任务的日志…</p>
              <div v-else-if="detailError" role="alert"><p>{{ detailError }}</p><button class="history-control" @click="loadSelectedLogs">重试读取日志</button></div>
              <div v-else-if="selectedRecord.logs.length" class="space-y-2 mt-3"><div v-for="(log, index) in selectedRecord.logs" :key="`${log.timestamp}-${index}`" class="detail-log"><time>{{ formatDateTime(log.timestamp) }}</time><span :class="log.severity === 'error' ? 'text-red-500' : log.severity === 'success' ? 'text-emerald-500' : 'text-content'">{{ log.message }}</span></div></div>
              <p v-else class="text-sm text-dim mt-3">{{ appStore.t('history.detail.no_logs') }}</p>
            </section>
            <button type="button" class="w-full mt-5 py-3 rounded-xl border border-red-500/20 text-red-500 font-black hover:bg-red-500/10 transition-colors" :disabled="retryDraft?.busy" @click="requestClose('delete')"><i class="pi pi-trash mr-2"></i>{{ appStore.t('history.delete_record') }}</button>
          </aside>
        </div>
      </transition>
    </Teleport>
    <DiscardEditsDialog v-if="pendingClose" @resume="pendingClose = undefined" @discard="closeDetail()">
      {{ pendingClose === 'delete' ? '放弃再次压缩的修改，并删除这条历史记录？' : '再次压缩的修改尚未保存。' }}
    </DiscardEditsDialog>
    <HistoryClearDialog v-if="showClearConfirm" :filtered="hasFilters" :shown="filteredRecords.length"
      @close="showClearConfirm = false" @cleared="historyCleared" />
  </div>
</template>

<style scoped>
.undo-history {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 12px;
  margin-top: 5px;
  padding: 4px var(--work-padding, 12px);
  color: var(--text-base);
  background: var(--bg-card);
  font-size: clamp(13px, .82rem, 17px);
  border: 1px solid var(--border-subtle);
  border-radius: .65rem;
}
.undo-history-action {
  min-height: 32px;
  padding: 3px 12px;
  border-radius: .5rem;
  background: var(--dynamic-accent);
  color: var(--accent-ink, white);
  font-weight: 650;
}
.undo-history-action:hover { filter: brightness(1.08); }
.history-view{padding:16px}.history-filters { position:relative; z-index:1; }
.history-filters>label { min-width:min(9rem,100%); flex:1 1 9rem; }
.history-filter-field { display:grid; grid-template-columns:auto minmax(7rem,1fr); align-items:center; gap:.65rem; color:var(--text-muted); font-size:.72rem; }
.history-filter-field select { width:100%; }.history-filters .history-control{height:34px;min-height:34px;padding-top:5px;padding-bottom:5px}

.history-panel,.history-detail{background:color-mix(in srgb,var(--bg-card) 92%,transparent);border:1px solid var(--border-subtle);box-shadow:0 18px 45px rgba(22,30,55,.08);backdrop-filter:blur(24px)}
.history-panel{border-radius:1.5rem}.history-detail{background:var(--bg-modal);backdrop-filter:none}.history-detail-solid{box-shadow:-18px 0 48px rgba(15,23,42,.2)}
.history-kpi{min-width:0;padding:1.05rem;border-radius:1.35rem;border:1px solid var(--border-subtle);background:linear-gradient(145deg,color-mix(in srgb,var(--bg-card) 94%,transparent),color-mix(in srgb,var(--dynamic-accent) 4%,var(--bg-card)));box-shadow:0 12px 28px rgba(20,30,60,.06)}
.history-kpi-primary{background:linear-gradient(145deg,color-mix(in srgb,var(--dynamic-accent) 16%,var(--bg-card)),var(--bg-card))}.history-kpi>div{display:flex;justify-content:space-between;gap:.5rem;color:var(--text-muted);font-size:.7rem;font-weight:900;text-transform:uppercase;letter-spacing:.1em}.history-kpi strong{display:block;font-size:2rem;line-height:1.05;margin-top:.75rem;color:var(--text-base);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.history-kpi em{font-size:.85rem;font-style:normal;color:var(--text-muted);margin-left:.15rem}.history-kpi small{display:block;color:var(--text-dim);font-size:.65rem;margin-top:.4rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.history-ghost-button{min-height:2.6rem;padding:.65rem .9rem;border:1px solid var(--border-subtle);border-radius:.85rem;background:var(--bg-input);display:flex;align-items:center;gap:.5rem;font-size:.75rem;font-weight:900;transition:.2s}.history-ghost-button:hover:not(:disabled){border-color:color-mix(in srgb,var(--dynamic-accent) 45%,var(--border-subtle));color:var(--work-ink-accent, var(--dynamic-accent))}.history-ghost-button:disabled{opacity:.45}
.history-control{height:2.75rem;min-width:0;border:1px solid var(--border-subtle);border-radius:.9rem;background:var(--bg-input);color:var(--text-base);font-size:.75rem;font-weight:800;padding:.65rem .85rem;outline:none}.history-control:focus{border-color:var(--dynamic-accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--dynamic-accent) 12%,transparent)}
.history-chart{background:repeating-linear-gradient(to bottom,transparent 0,transparent calc(33.33% - 1px),var(--border-subtle) 33.33%);border-radius:1rem;padding:.5rem .2rem 0}.history-chip{padding:.3rem .55rem;border-radius:.55rem;background:var(--bg-input);border:1px solid var(--border-subtle);font-weight:800}.history-status-cluster{display:grid;grid-template-columns:auto minmax(7.6rem,auto) auto;align-items:center;justify-content:end;gap:.75rem;min-width:0}.history-status-badge{display:inline-flex;align-items:center;justify-content:center;line-height:1;white-space:nowrap;word-break:keep-all;flex:none}.history-completed-at{white-space:nowrap;font-variant-numeric:tabular-nums;text-align:right}
.history-icon-button{width:2.6rem;height:2.6rem;flex:none;border-radius:.9rem;border:1px solid var(--border-subtle);background:var(--bg-input);color:var(--text-muted)}.detail-metric,.detail-section{border:1px solid var(--border-subtle);background:var(--bg-input);border-radius:1.1rem;padding:1rem;min-width:0}.detail-metric span{display:block;color:var(--text-muted);font-size:.68rem;font-weight:900;text-transform:uppercase;letter-spacing:.08em}.detail-metric strong{display:block;margin-top:.45rem;font-size:.9rem;overflow:hidden;text-overflow:ellipsis}.detail-section{margin-top:.75rem}.detail-section h3{font-size:.75rem;font-weight:900;display:flex;align-items:center;gap:.55rem}.detail-path{display:block;width:100%;font-size:.72rem;color:var(--text-muted);white-space:pre-wrap;overflow-wrap:anywhere;background:color-mix(in srgb,var(--bg-card) 70%,transparent);border-radius:.65rem;padding:.65rem}.detail-log{display:grid;grid-template-columns:5.5rem minmax(0,1fr);gap:.7rem;font-size:.7rem}.detail-log time{color:var(--text-dim)}.detail-log span{overflow-wrap:anywhere}
.history-drawer-enter-active,.history-drawer-leave-active{transition:opacity .22s}.history-drawer-enter-active .history-detail,.history-drawer-leave-active .history-detail{transition:transform .3s cubic-bezier(.2,.8,.2,1)}.history-drawer-enter-from,.history-drawer-leave-to{opacity:0}.history-drawer-enter-from .history-detail,.history-drawer-leave-to .history-detail{transform:translateX(100%)}
@media(max-width:700px){.history-kpi{padding:.85rem}.history-kpi strong{font-size:1.45rem}.history-kpi small{display:none}}
@media(prefers-reduced-motion:reduce){.history-drawer-enter-active,.history-drawer-leave-active,.history-chart *,.history-drawer-enter-active .history-detail,.history-drawer-leave-active .history-detail{transition:none!important}}

[data-testid="history-list"] { container: history-list / inline-size; }
.history-row {
  grid-template-columns: minmax(0, 1fr) auto auto auto auto;
  align-items: center;
  gap: 1rem;
  padding: .85rem 1rem;
}
.history-row > div:first-child > div.min-w-0 { flex: 1; }
.history-row h3 { font-size: .92rem; font-weight: 650; }
.history-type { flex-wrap: wrap; max-width: 9rem; }
.history-status-cluster { gap: .5rem; grid-template-columns: auto auto auto; }
.history-record-actions { max-width: 21rem; }
.history-record-actions :deep(.result-toolbar) { flex-wrap: wrap; gap: .4rem; }
.history-record-actions :deep(.result-button) { padding-inline: .6rem; }
.history-record-actions:empty { display: none; }
@container history-list (max-width: 57rem) {
  .history-row { gap: .55rem 1rem; grid-template-columns: minmax(0, 1fr) auto auto auto; }
  .history-record-actions { grid-column: 1 / -1; max-width: none; padding-left: 3.25rem; }
  .history-record-actions:not(:has(button)) { display: none; }
}
@container history-list (max-width: 47rem) {
  .history-row { grid-template-columns: minmax(0, 1fr) auto auto; padding: .65rem; gap: .5rem; }
  .history-type, .history-completed-at { display: none; }
  .history-status-cluster { grid-template-columns: auto auto; }
}
@container history-list (max-width: 25rem) {
  .history-row { grid-template-columns: minmax(0, 1fr) auto; }
  .history-size { display: none; }
  .history-record-actions { padding-left: 0; }
}
.history-repeat-action{display:inline-flex;flex-shrink:0;align-items:center;height:2rem;padding:0 .7rem;border:1px solid var(--border-subtle);border-radius:.6rem;color:var(--work-ink-accent, var(--dynamic-accent));font-size:.75rem;font-weight:700;white-space:nowrap;transition:background .15s}
.history-repeat-action:hover:not(:disabled){background:color-mix(in srgb,var(--dynamic-accent) 10%,var(--bg-input))}.history-repeat-action:focus-visible{outline:2px solid var(--dynamic-accent);outline-offset:2px}.history-repeat-action:disabled{opacity:.5}

.history-content { container: history / inline-size; }
.history-filter-info { padding-inline: var(--work-padding, 12px); font-size: clamp(13px, .77rem, 16px); min-height: 32px; }
.history-filter-info .history-control {
  background: transparent;
  color: var(--work-ink-accent, var(--dynamic-accent));
  border: 0;
  min-height: 30px;
  height: auto;
  padding: 4px 2px;
  font: inherit;
  font-weight: 650;
}
@container history (max-width: 680px) {
  .history-content > header { gap: 6px; }
  .history-content > header > div:last-child { gap: 5px; flex-wrap: wrap; }
  .history-content > header .history-ghost-button {
    padding: 5px 8px;
    min-height: 32px;
    gap: 4px;
    font-size: 13px;
    border-radius: 8px;
  }
  .history-content > header h1 { font-size: 21px; }
  .history-content .history-feed > .history-filters {
    display: grid;
    grid-template-columns: minmax(0,1fr) auto auto;
    align-items: center;
    gap: 6px;
    padding: 8px;
  }
  .history-feed .history-filters > label:first-child { min-width: 0; }
  .history-filters .history-control,.history-filters :deep(summary) { font-size: 14px; padding-inline: 6px; min-height: 32px; height: 32px; }
  .history-filters :deep(summary) { gap: 4px; }
  .history-filters :deep(.options-panel) { max-width: min(88cqw, 320px); padding: 10px; }
  .history-filter-field { font-size: 14px; grid-template-columns: auto minmax(0,1fr); gap: 8px; }
  .history-filters input.history-control { padding-left: 31px !important; }
  .history-filters .pi-search { left: 9px; font-size: 14px; }
  .history-feed .history-day { padding-block: 5px; }
  .history-feed .history-day h2,.history-day > span { font-size: 13px; }
  .history-filter-info { font-size: 14px; }
  .history-filter-info .history-control { height: auto; }
}
@container history (max-width: 480px) {
  .history-content > header .history-ghost-button i,.history-filters :deep(summary > .pi-filter) { display: none; }
  .history-content > header > div:first-child > div { gap: 5px; }
  .history-feed .history-row { padding-block: 8px; gap: 6px; }
  .history-row h3 { font-size: clamp(14px,.84rem,17px); }
  .history-row p,.history-row .history-status-badge { font-size: 13px; }
  .history-row > div:first-child { gap: 6px; }
  .history-row > div:first-child > div:first-child { width: 28px; height: 32px; }
  .history-row .history-record-actions { padding-left: 0; }
  .history-row .history-record-actions :deep(.result-toolbar) { gap: 5px; }
  .history-row .history-record-actions :deep(.result-button),.history-row .history-repeat-action {
    font-size: 13px; padding: 5px 8px; min-height: 30px; height: auto;
  }
}
@container history (max-width: 345px) {
  .history-content .history-feed > .history-filters { grid-template-columns: 1fr auto; }
  .history-feed .history-filters > label:first-child { grid-column: 1 / -1; }
}
</style>
