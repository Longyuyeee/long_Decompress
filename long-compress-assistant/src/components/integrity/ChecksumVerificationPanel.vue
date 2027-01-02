<script setup lang="ts">
import HelpHint from '@/components/ui/HelpHint.vue'
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import ChecksumProgressCard from './ChecksumProgressCard.vue'
import { useChecksumOperation } from '@/composables/useChecksumOperation'
import { usePageEvent } from '@/composables/usePageEvent'
import { open } from '@tauri-apps/api/dialog'
import { useAppStore } from '@/stores/app'
import { useTauriCommands } from '@/composables/useTauriCommands'
import { parentDirectory } from '@/utils/resultLocation'
import { isDecompressArchivePath, isPotentialSplitArchivePath, isPotentialSfxPath } from '@/utils/compressionFormat'
import { checksumPendingList, checksumProblem, checksumUnfinished, checksumStatusLabels, mergeChecksumVerification } from '@/utils/checksumVerification'
import { uniqueContextPaths } from '@/utils/contextActions'
import type { ChecksumVerificationReport } from '@/types/checksum'

import { storeToRefs } from 'pinia'
import { useChecksumSession } from '@/stores/checksumSession'
import { useTaskStore } from '@/stores/task'

const tasks = useTaskStore()
const { stagedManifests, stagedPath, report, selected, expanded, filter, resultPage, error } = storeToRefs(useChecksumSession())
function stage(paths: string[]) {
  // A manually opened report must stay selectable when Explorer adds a list.
  const current = stagedPath.value && !stagedManifests.value.length ? [stagedPath.value] : []
  stagedManifests.value = uniqueContextPaths([...stagedManifests.value, ...current, ...paths])
  if (!stagedPath.value) stagedPath.value = stagedManifests.value[0] || ''
}
const emit = defineEmits<{ busy: [value: boolean]; diagnose: [path: string]; tasks: [] }>()
const app = useAppStore(), commands = useTauriCommands()
const { progress, stopping, run, stop } = useChecksumOperation()
const busy = ref(false), notice = ref('')
usePageEvent(notice, 'info', '校验清单')
usePageEvent(error, 'error', '校验清单')
watch(stagedPath, () => {
  report.value = null
  selected.value = []
  expanded.value = []
  filter.value = 'all'
  resultPage.value = 1
  pathOpen.value = false
  notice.value = error.value = ''
}, { flush: 'sync' })
let active = true
onUnmounted(() => { active = false })
const entries = computed(() => report.value?.entries || [])
const problems = computed(() => entries.value.filter(checksumProblem))
const pending = computed(() => checksumPendingList(entries.value))
const matched = computed(() => entries.value.filter(row => row.status === 'matched').length)
const unchecked = computed(() => entries.value.filter(row => checksumUnfinished(row)).length)
const pathOpen = ref(false)
const panel = ref<HTMLElement>()
const reportTop = ref<HTMLElement>()
const shortPath = computed(() => (report.value?.checksumPath || stagedPath.value).split(/[\\/]/).slice(-2).join(' / '))
const retained = computed(() => new Set(report.value?.retainedLines))
const heading = computed(() => {
  if (busy.value) return '正在检查文件…'
  if (error.value) return '本次检查未完成'
  if (report.value?.valid) return '清单项目均匹配'
  if (problems.value.length) return '还有文件需要处理'
  if (unchecked.value) return '还有项目未检查'
  if (!entries.value.length) return '清单中没有可检查的文件'
  const fresh = matched.value - retained.value.size
  return fresh > 0 ? `本次 ${fresh} 项${fresh > 1 ? '均' : ''}匹配，${retained.value.size} 项为上次结果` : '仅有上次检查结果'
})
const selection = computed(() => new Set(selected.value))
const visible = computed(() => {
  switch (filter.value) {
    case 'problems': return problems.value
    case 'matched': return entries.value.filter(row => row.status === 'matched')
    case 'unchecked': return entries.value.filter(checksumUnfinished)
    case 'selected': return entries.value.filter(row => selection.value.has(row.line))
    default: return entries.value
  }
})
const pageSize = 50
const pages = computed(() => Math.max(1, Math.ceil(visible.value.length / pageSize)))
const pageRows = computed(() => visible.value.slice((resultPage.value - 1) * pageSize, resultPage.value * pageSize))
const hiddenSelection = computed(() => filter.value !== 'selected' && selected.value.length > pageRows.value.filter(row => selection.value.has(row.line)).length)
function setFilter(value: typeof filter.value) {
  filter.value = value
  resultPage.value = 1
}
function clearSelection() {
  selected.value = []
  if (filter.value === 'selected') setFilter('all')
}
async function turnPage(page: number) {
  resultPage.value = page
  await nextTick()
  const first = panel.value?.querySelector<HTMLButtonElement>('.checksum-row')
  first?.focus({ preventScroll: true })
  first?.scrollIntoView?.({ block: 'nearest' })
}
function selectLine(line: number) {
  selected.value = toggle(selected.value, line)
  if (filter.value !== 'selected') return
  if (!selected.value.length) setFilter('all')
  else resultPage.value = Math.min(resultPage.value, pages.value)
}
const toggle = (list: number[], line: number) => list.includes(line) ? list.filter(value => value !== line) : [...list, line]
const archiveCandidate = (path: string) => isDecompressArchivePath(path) || isPotentialSplitArchivePath(path) || isPotentialSfxPath(path)

const pathKey = (path: string) => path.replace(/\\/g, '/').toLowerCase()
const relatedFailure = computed(() => {
  const paths = new Set(problems.value.flatMap(row => row.path && archiveCandidate(row.path) ? [pathKey(row.path)] : []))
  return paths.size > 0 && tasks.tasks.some(task => task.type === 'decompression' && task.status === 'failed'
    && task.sourceFiles.some(source => paths.has(pathKey(source))))
})

async function verify(path: string, lines?: number[]) {
  if (busy.value || (lines && !lines.length)) return
  if (!lines && stagedPath.value !== path) {
    if (stagedManifests.value.length) stage([path])
    path = stagedManifests.value.find(item => pathKey(item) === pathKey(path)) || path
    stagedPath.value = path
  }
  busy.value = true; emit('busy', true); error.value = ''; notice.value = ''
  try {
    const previous = report.value
    const requested = lines && new Set(lines)
    const baseline = requested && previous ? { ...previous, entries: previous.entries.filter(row => !requested.has(row.line)) } : null
    const accept = (next: ChecksumVerificationReport) => {
      if (!active) return
      const changed = previous && (previous.manifestId !== next.manifestId || previous.checksumPath !== next.checksumPath)
      if (changed || !lines) { selected.value = []; expanded.value = []; setFilter('all') }
      report.value = lines ? mergeChecksumVerification(baseline, next) : next
    }
    let rowByLine: Map<number, number> | undefined
    await nextTick()
    if (!active) return
    panel.value?.querySelector('[data-testid="checksum-progress"]')?.scrollIntoView?.({ block: 'nearest' })
    const next = await run<ChecksumVerificationReport>('verify_checksum_file', {
      checksumPath: path, ...(lines ? { entryLines: lines, expectedManifestId: previous?.manifestId } : {}),
    }, event => {
      if (event.report) {
        accept(event.report)
        rowByLine = new Map(event.report.entries.map((row, index) => [row.line, index]))
      }
      if (active && event.entry && report.value) {
        const index = rowByLine?.get(event.entry.line)
        if (index !== undefined) report.value.entries[index] = event.entry
      }
    })
    if (!active) return
    accept(next)
    const changed = !!lines && previous?.manifestId !== next.manifestId
    if (!visible.value.length) setFilter('all')
    resultPage.value = Math.min(resultPage.value, pages.value)
    if (changed) notice.value = '校验清单已变化，旧结果已作废。请按新清单重新检查。'
    else if (next.cancelled) notice.value = '已停止读取。已完成的结果会保留，继续时会从头读取中断的文件。'
    else if (lines && retained.value.size) notice.value = `已复查所选项目。另有 ${retained.value.size} 项保留上次结果，未重复读取。`
  } catch (cause) {
    if (active) {
      const retained = report.value ? '。下方保留的是上次结果。' : ''
      error.value = `本次未能完成检查：${String(cause)}${retained}`
    }
  } finally {
    if (active) {
      busy.value = false
      emit('busy', false)
      await nextTick()
      reportTop.value?.scrollIntoView?.({ block: 'nearest' })
    }
  }
}
async function choose() {
  try {
    const queued = import.meta.env.VITE_DESKTOP_E2E === '1'
      ? window.__LONG_DECOMPRESS_DESKTOP_E2E__?.takeDesktopDialogSelection() : undefined
    const file = queued !== undefined ? queued : await open({ multiple: false, title: '选择校验清单', filters: [{ name: '校验清单', extensions: ['md5', 'sha256', 'sfv'] }] })
    if (typeof file === 'string') await verify(file)
  } catch (cause) { app.setError(`无法选择清单，请重试。${String(cause)}`) }
}
async function copy(value: string) {
  try { await navigator.clipboard.writeText(value); app.setSuccess('已复制到剪贴板') }
  catch { app.setError('复制失败，请重试') }
}
async function locate(path: string) {
  try { await commands.invoke('open_in_explorer', { path: parentDirectory(path) }) }
  catch (cause) { app.setError(`打开目录失败：${String(cause)}`) }
}
defineExpose({ verify, stage, hasWorkspace: () => !!report.value || stagedManifests.value.length > 0 })
</script>

<template>
  <div ref="panel" class="checksum-verification" data-testid="checksum-verification" :aria-busy="busy">
    <section v-if="stagedManifests.length" class="checksum-panel staged" data-testid="checksum-explorer-manifests">
      <label class="checksum-staged-label">校验清单 · {{ stagedManifests.length }} 份
        <select v-model="stagedPath" :disabled="busy" data-testid="checksum-staged-path">
          <option v-for="path in stagedManifests" :key="path" :value="path">{{ path.split(/[\\/]/).pop() }} · {{ path }}</option>
        </select>
      </label>
      <button v-if="!report" :disabled="busy || !stagedPath" data-testid="checksum-staged-start" @click="verify(stagedPath)"><i class="pi pi-play"></i>开始核对这份清单</button>
      <p v-if="!report" class="checksum-note" :title="stagedPath" data-testid="checksum-staged-location">本次位置：{{ stagedPath }}</p>
    </section>
    <section class="checksum-panel" :data-testid="report ? 'checksum-report' : undefined">
      <button v-if="!report && !busy && !error && !stagedManifests.length" class="checksum-picker" data-testid="checksum-choose" @click="choose">
        <i class="pi pi-check-circle picker-icon"></i>
        <span><strong>选择校验清单</strong><small>SFV · MD5 · SHA256</small></span>
        <i class="pi pi-folder-open"></i>
      </button>
      <div v-else-if="!report && !error && !busy" class="checksum-actions">
        <span class="checksum-note">尚未核对</span>
        <button data-testid="checksum-choose" @click="choose">选择其他清单</button>
      </div>
      <ChecksumProgressCard v-if="busy" :progress="progress" :stopping="stopping" @stop="stop" />
      <div v-if="report || error" ref="reportTop" class="report-top">
        <header class="checksum-summary" :data-valid="!!report?.valid && !error && !busy">
          <h2 data-testid="checksum-heading" role="status">{{ heading }}</h2>
          <button v-if="report || !stagedManifests.length" :disabled="busy" data-testid="checksum-recheck-all" @click="verify(stagedPath)">{{ report ? '全部重查' : '重试' }}</button>
          <button :disabled="busy" data-testid="checksum-choose" @click="choose">更换清单</button>
        </header>
        <div class="checksum-location">
          <button class="checksum-path" :aria-expanded="pathOpen" :title="stagedPath" @click="pathOpen = !pathOpen">
            <span>{{ shortPath }}</span><i :class="pathOpen ? 'pi pi-chevron-up' : 'pi pi-chevron-down'"></i>
          </button>
          <HelpHint label="校验结果说明">“上次”表示本次没有重新读取该文件。如需确认全部文件的当前内容，请点“全部重查”。待补列表只包含缺失或内容不符的文件。</HelpHint>
        </div>
        <p v-show="pathOpen" class="checksum-full-path" data-testid="checksum-staged-location">{{ stagedPath }}</p>
        <p v-if="error" class="checksum-note status-note" role="alert" :title="error">{{ report ? '清单核对失败，以下为上次结果。请确认清单位置后重试。' : error }}</p>
        <p v-else-if="report && retained.size && (problems.length || unchecked) && !busy" class="checksum-note status-note">{{ retained.size }} 项为上次结果</p>
      </div>
      <template v-if="report">
        <div class="result-controls">
          <div class="checksum-filters" role="group" aria-label="筛选校验结果" data-testid="checksum-counts">
            <button :aria-pressed="filter === 'all'" @click="setFilter('all')">全部 {{ entries.length }}</button>
            <button :aria-pressed="filter === 'matched'" @click="setFilter('matched')">{{ matched }} 已匹配</button>
            <button :aria-pressed="filter === 'problems'" @click="setFilter('problems')">{{ problems.length }} 待处理</button>
            <button :aria-pressed="filter === 'unchecked'" @click="setFilter('unchecked')">{{ unchecked }} 未检查</button>
            <button v-if="selected.length" :aria-pressed="filter === 'selected'" data-testid="checksum-view-selected" @click="setFilter('selected')">{{ hiddenSelection ? '查看已选' : '已选' }} {{ selected.length }}</button>
          </div>
          <div v-if="!error && (unchecked || problems.length || selected.length)" class="checksum-actions">
            <button v-if="selected.length && !hiddenSelection" :disabled="busy" data-testid="checksum-recheck-selected" @click="verify(stagedPath, [...selected])">复查所选（{{ selected.length }}）</button>
            <button v-if="selected.length" :disabled="busy" data-testid="checksum-clear-selected" @click="clearSelection">清空勾选</button>
            <template v-if="filter !== 'selected'">
              <button v-if="unchecked" :disabled="busy" data-testid="checksum-continue" @click="verify(stagedPath, entries.filter(checksumUnfinished).map(row => row.line))">继续未完成项（{{ unchecked }}）</button>
              <button v-if="problems.length" :disabled="busy" data-testid="checksum-recheck-problems" @click="verify(stagedPath, problems.map(row => row.line))">复查问题项</button>
              <button v-if="pending" :disabled="busy" data-testid="checksum-copy-pending" @click="copy(pending)">复制待补列表</button>
            </template>
          </div>
        </div>
        <div v-if="!pageRows.length" class="checksum-empty">{{ entries.length ? '没有这类项目' : report.message }}
          <button v-if="filter !== 'all'" @click="setFilter('all')">查看全部</button>
        </div>
        <nav v-if="pages > 1" class="pager" aria-label="校验结果分页">
          <button :disabled="resultPage <= 1" data-testid="checksum-prev" @click="turnPage(resultPage - 1)">上一页</button>
          <span>{{ resultPage }} / {{ pages }}</span>
          <button :disabled="resultPage >= pages" data-testid="checksum-next" @click="turnPage(resultPage + 1)">下一页</button>
        </nav>
        <article v-for="row in pageRows" :key="row.line" class="checksum-entry" :data-status="row.status" :data-line="row.line" data-testid="checksum-entry">
          <div class="checksum-entry-heading">
            <input type="checkbox" :checked="selection.has(row.line)" :disabled="busy || !!error" :aria-label="`选择 ${row.fileName || `第 ${row.line} 行`}`" @change="selectLine(row.line)" />
            <button class="checksum-row" data-testid="checksum-row" :aria-expanded="expanded.includes(row.line)" :title="row.reason" @click="expanded = toggle(expanded, row.line)">
              <strong>{{ row.fileName || `清单第 ${row.line} 行` }}</strong>
              <span class="checksum-badge"><span v-if="error || retained.has(row.line)" class="prior">上次 </span>{{ checksumStatusLabels[row.status] }}</span>
              <i :class="expanded.includes(row.line) ? 'pi pi-chevron-up' : 'pi pi-chevron-down'"></i>
            </button>
          </div>
          <div v-if="expanded.includes(row.line)" class="checksum-details" data-testid="checksum-details">
            <p class="checksum-full-path">{{ row.path || '此清单行无法确定文件路径' }}</p>
            <p class="checksum-note checksum-reason">{{ row.reason }}</p>
            <p class="checksum-note">清单第 {{ row.line }} 行 · {{ row.algorithm?.toUpperCase() || '未知算法' }} · {{ row.checkedAt ? `检查于 ${new Date(row.checkedAt).toLocaleTimeString()}` : '尚未读取文件' }}</p>
            <div class="checksum-digests"><div><span>清单预期</span><code>{{ row.expectedChecksum || '无法识别' }}</code></div><div><span>实际摘要</span><code>{{ row.actualChecksum || '尚无可用摘要' }}</code></div></div>
            <div class="checksum-actions">
              <button :disabled="busy || !!error" :data-testid="`checksum-recheck-${row.line}`" @click="verify(report.checksumPath, [row.line])">仅复查此项</button>
              <button v-if="row.path" @click="copy(row.path)">复制路径</button>
              <button v-if="row.path" @click="locate(row.path)">打开所在目录</button>
              <button v-if="row.path && archiveCandidate(row.path) && row.status !== 'invalid_entry'" :disabled="busy" data-testid="checksum-diagnose" @click="emit('diagnose', row.path)">诊断此归档<i class="pi pi-arrow-right"></i></button>
            </div>
          </div>
        </article>
        <div v-if="pages > 1" class="pager">
          <button :disabled="resultPage <= 1" @click="turnPage(resultPage - 1)">上一页</button>
          <span>{{ resultPage }} / {{ pages }}</span>
          <button :disabled="resultPage >= pages" @click="turnPage(resultPage + 1)">下一页</button>
        </div>
        <footer v-if="relatedFailure" class="checksum-footer"><span>解压队列中有这份清单对应的失败任务。</span><button :disabled="busy" data-testid="checksum-go-tasks" @click="emit('tasks')">前往解压队列<i class="pi pi-arrow-right"></i></button></footer>
      </template>
    </section>
  </div>
</template>

<style scoped>
.checksum-verification {
  --tone: var(--work-ink-accent, var(--dynamic-accent));
  container: checks / inline-size;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  min-width: 0;
  gap: 8px;
  color: var(--text-content);
  font-size: clamp(13px, .82rem, 18px);
}
.checksum-panel { min-width: 0; border: 1px solid var(--border-subtle); border-radius: 12px; padding: 12px 15px; background: var(--bg-card); }
button { min-width: 0; transition: background-color .16s ease, border-color .16s ease; }
button:focus-visible,input:focus-visible { outline: 2px solid var(--dynamic-accent); outline-offset: -2px; }
button:disabled { opacity: .45; cursor: not-allowed; }
.staged,.checksum-summary,.checksum-location,.result-controls,.checksum-actions,.checksum-filters,.checksum-footer,.pager {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}
.staged { align-items: end; }
.staged p { flex-basis: 100%; }
.checksum-staged-label { flex: 1 1 240px; display: grid; min-width: 0; gap: 4px; color: var(--text-muted); }
.checksum-staged-label select { width: 100%; min-width: 0; padding: 6px; border: 1px solid var(--border-subtle); border-radius: 7px; color: var(--text-content); background: var(--bg-input); text-overflow: ellipsis; }
.checksum-picker,.checksum-path,.checksum-entry-heading { display: flex; min-width: 0; gap: 8px; align-items: center; text-align: left; }
.checksum-picker { width: 100%; padding: 12px; border: 1px dashed var(--tone); border-radius: 10px; background: var(--bg-input); }
.checksum-picker span { display: grid; flex: 1; gap: 3px; }
.picker-icon { color: var(--tone); font-size: 1.2em; }
.checksum-summary h2 { flex: 1 1 120px; font-size: 1.12em; font-weight: 800; line-height: 1.35; }
.checksum-summary[data-valid="true"] h2 { color: var(--work-success); }
.checksum-picker small,.checksum-path,.checksum-note,.checksum-footer,.prior,.pager,.checksum-row>i { color: var(--text-muted); }
.checksum-location { flex-wrap: nowrap; margin-block: 2px; }
.checksum-path { min-height: 24px; font-size: .96em; }
.checksum-path span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; }
.checksum-path i,.checksum-row>i { font-size: 10px; }
.checksum-path:hover { color: var(--tone); }
.checksum-note,.checksum-full-path,.checksum-row strong { overflow-wrap: anywhere; }
.status-note { color: var(--work-warning); }
.result-controls { justify-content: space-between; margin: 6px 0 8px; }
.checksum-summary button,.checksum-actions button,.staged button,.checksum-filters button,.pager button,.checksum-footer button,.checksum-empty button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  padding: 5px 9px;
  min-height: 30px;
  background: var(--bg-input);
  color: var(--text-content);
  line-height: 1.3;
  font-weight: 650;
}
.checksum-filters button { background: transparent; border-color: transparent; color: var(--text-muted); }
.checksum-filters [aria-pressed="true"] { color: var(--tone); background: color-mix(in srgb,var(--dynamic-accent) 12%,var(--bg-input)); }
:is(.checksum-summary,.checksum-actions,.staged,.checksum-filters,.pager,.checksum-footer,.checksum-empty) button:not(:disabled):hover { border-color: var(--dynamic-accent); color: var(--tone); }
.pager { justify-content: center; padding-bottom: 6px; }
.checksum-entry { border-top: 1px solid var(--border-subtle); }
.checksum-entry-heading { padding-inline: 4px; }
.checksum-entry-heading>input { flex: none; accent-color: var(--dynamic-accent); width: 15px; height: 15px; }
.checksum-row { display: grid; flex: 1; grid-template-columns: minmax(0,1fr) auto 12px; align-items: center; gap: 8px; padding: 10px 0; text-align: left; }
.checksum-row:hover strong { color: var(--tone); }
.checksum-badge { border-radius: 8px; padding: 3px 6px; color: var(--work-warning); font-weight: 700; white-space: nowrap; background: var(--bg-input); }
[data-status="matched"] .checksum-badge { color: var(--work-success); }
[data-status="not_checked"] .checksum-badge,[data-status="matched"] .checksum-badge:has(.prior) { color: var(--text-muted); }
:is([data-status="mismatch"],[data-status="unreadable"]) .checksum-badge { color: var(--work-danger); }
.checksum-details { padding: 10px; border-radius: 8px; background: var(--bg-input); }
.checksum-digests { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 8px; margin: 8px 0; }
.checksum-digests>div { min-width: 0; border: 1px solid var(--border-subtle); border-radius: 8px; padding: 8px; background: var(--bg-card); }
.checksum-digests span { color: var(--text-muted); }
.checksum-digests code { display: block; margin-top: 4px; overflow-wrap: anywhere; line-height: 1.6; }
.checksum-footer { justify-content: space-between; padding-top: 12px; }
.checksum-empty { padding: 12px; text-align: center; color: var(--text-muted); }
@container checks (max-width: 600px) {
  .checksum-panel { padding: 7px 8px; font-size: clamp(13px,.75rem,14px); }
  .checksum-actions,.checksum-summary,.checksum-filters { gap: 3px; }
  .checksum-summary h2 { font-size: 1em; }
  .checksum-summary button,.checksum-filters button,.checksum-actions button { padding: 4px 6px; min-height: 28px; }
  .result-controls { gap: 4px; margin: 3px 0 5px; }
  .checksum-row { padding: 7px 0; gap: 4px; }
  .checksum-entry-heading { gap: 6px; }
  .checksum-digests { grid-template-columns: minmax(0,1fr); }
}
@container checks (max-width: 390px) {
  .checksum-filters button { padding-inline: 3px; }
  .checksum-summary h2 { flex-basis: 105px; }
}
@media(prefers-reduced-motion:reduce) { button { transition:none; } }
</style>
