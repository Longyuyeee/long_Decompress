<script setup lang="ts">
import { computed, nextTick, shallowReactive, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { invoke } from '@tauri-apps/api/tauri'
import DiscardEditsDialog from '@/components/ui/DiscardEditsDialog.vue'
import Modal from '@/components/ui/Modal.vue'
import { useAppStore } from '@/stores/app'
import type { Task } from '@/stores/task'
import type { FileConflictResolution } from '@/composables/useTauriCommands'
import { previouslyChecked, reviewRows, checkable, canChoose, groupOf, type Decision, type ReviewFilter, type ReviewRow } from '@/utils/conflictReview'

const props = defineProps<{ task: Task; busy: boolean }>()
const emit = defineEmits<{ close: []; confirm: [decisions: FileConflictResolution[]] }>()
const app = useAppStore()
const label = (key: string, count = 0) => app.t('conflict.review_' + key).replace('{0}', String(count))
const actions: Decision[] = ['rename', 'skip', 'overwrite']
const actionText = (action: Decision) => app.t('conflict.' + action + '_action')
const tabs = ['all', 'same', 'different', 'unknown'] as const
const rows = reviewRows(props.task).map(row => shallowReactive(row))
const initialActions = rows.map(row => row.action)
const discardPrompt = ref(false)
const expandedPath = ref<number>()
function nameParts(name: string) {
  const chars = Array.from(name)
  const extension = name.lastIndexOf('.')
  const tail = extension < 0 ? 10 : Math.max(10, Math.min(16, name.length - extension + 5))
  return [chars.slice(0, -tail).join(''), chars.slice(-tail).join('')]
}
const filter = ref<ReviewFilter>('all')
const page = ref(0)
const pageSize = 80
const list = ref<HTMLElement>()
const visible = shallowRef(rows)
const activePage = computed(() => visible.value.slice(page.value * pageSize, (page.value + 1) * pageSize))
const pages = computed(() => Math.ceil(visible.value.length / pageSize))
const tally = ref({ all: rows.length, same: 0, different: 0, unknown: 0, rename: 0, skip: 0, overwrite: 0 })
const remaining = ref(0)
const invalid = ref(0)
for (const row of rows) {
  tally.value[groupOf(row)]++
  tally.value[row.action]++
  if (checkable(row)) remaining.value++
}

const icons = { same:'pi-check-circle', different:'pi-arrow-right-arrow-left', unknown:'pi-circle',
  failed:'pi-exclamation-circle', changed:'pi-exclamation-triangle', protected:'pi-lock', directory:'pi-folder', duplicate:'pi-copy' }
function fileIcon(name: string) {
  if (/\.pdf$/i.test(name)) return 'pi-file-pdf pdf'
  if (/\.(xlsx?|csv|ods)$/i.test(name)) return 'pi-file-excel excel'
  if (/\.(jpe?g|webp|png|gif|bmp)$/i.test(name)) return 'pi-image image'
  return 'pi-file'
}

function resetPosition() {
  page.value = 0
  if (list.value) list.value.scrollTop = 0
}
function changePage(delta: number) {
  page.value += delta
  if (list.value) list.value.scrollTop = 0
}
function selectFilter(value: ReviewFilter, reset = true) {
  filter.value = value
  visible.value = value === 'all' ? rows : rows.filter(row =>
    value === 'overwrite' ? row.action === value : groupOf(row) === value)
  if (reset) resetPosition()
  else if (page.value >= pages.value) page.value = Math.max(0, pages.value - 1)
}
// Freeze the filtered list during a run to keep controls under the pointer.
const checking = ref(-1)
const allowedGroup = computed(() => checking.value >= 0 ? [] : actions.filter(action =>
  visible.value.length && visible.value.every(row => canChoose(row, action))))

function setChoice(row: ReviewRow, choice: Decision) {
  if (props.busy || !canChoose(row, choice)) return
  if (!canChoose(row, row.action)) invalid.value--
  tally.value[row.action]--
  row.action = choice
  tally.value[choice]++
}
function updateChoice(event: Event, row?: ReviewRow) {
  const select = event.target as HTMLSelectElement
  const choice = select.value as Decision
  if (row) setChoice(row, choice)
  else {
    select.value = ''
    if (!allowedGroup.value.includes(choice)) return
    for (const item of visible.value) setChoice(item, choice)
  }
  if (filter.value === 'overwrite') selectFilter('overwrite', false)
}

let request: { taskId: string; requestId: string } | undefined
let generation = 0
function stop() {
  generation++
  const pending = request
  request = undefined
  checking.value = -1
  if (pending) void invoke('cancel_conflict_comparison', pending).catch(() => {})
}
function close() {
  if (props.busy) return
  if (rows.some((row, index) => row.action !== initialActions[index])) discardPrompt.value = true
  else discard()
}
function discard() {
  if (props.busy) return
  stop()
  emit('close')
}
onBeforeUnmount(stop)
watch(() => props.busy, busy => { if (busy) stop() })

function showResult(row: ReviewRow, result: ReviewRow['result']) {
  tally.value[groupOf(row)]--
  row.result = result
  tally.value[groupOf(row)]++
  if (!canChoose(row, row.action)) invalid.value++
  if (!checkable(row)) remaining.value--
}

async function restoreChecks() {
  const cached = rows.filter(row => checkable(row) && previouslyChecked.has(row.conflict))
  const run = generation
  for (let offset = 0; offset < cached.length; offset += 128) {
    const chunk = cached.slice(offset, offset + 128)
    try {
      const results = await invoke<(boolean | null)[]>('restore_conflict_comparisons', {
        taskId: props.task.id, paths: chunk.map(row => row.conflict.destPath),
      })
      if (run !== generation || !Array.isArray(results) || results.length !== chunk.length) return
      chunk.forEach((row, index) => {
        const value = results[index]
        if (value === true || value === false) showResult(row, value ? 'same' : 'different')
        else if (value === null) showResult(row, 'changed')
      })
      selectFilter(filter.value, false)
    } catch { return } // User may still run a fresh comparison.
  }
}
void restoreChecks()

async function checkRemaining() {
  if (props.busy) return
  if (checking.value >= 0) {
    stop()
    selectFilter(filter.value, false)
    return
  }
  const run = ++generation
  for (const row of rows) {
    if (!checkable(row)) continue
    checking.value = row.index
    request = { taskId: props.task.id, requestId: crypto.randomUUID() }
    let result: ReviewRow['result']
    try {
      const equal = await invoke<boolean>('compare_extraction_conflict', { ...request, destPath: row.conflict.destPath })
      result = equal === true ? 'same' : equal === false ? 'different' : 'failed'
    } catch (error) {
      result = error === 'changed' ? 'changed' : 'failed'
    }
    if (run !== generation) return
    request = undefined
    if (result === 'same' || result === 'different') previouslyChecked.add(row.conflict)
    showResult(row, result)
  }
  checking.value = -1
  selectFilter(filter.value, false)
}

async function locateInvalid() {
  const index = rows.findIndex(row => !canChoose(row, row.action))
  if (index < 0) return
  selectFilter('all')
  page.value = Math.floor(index / pageSize)
  await nextTick()
  const select = list.value?.querySelectorAll('select')[index % pageSize]
  select?.scrollIntoView?.({ block: 'nearest' })
  select?.focus({ preventScroll: true })
}
function confirm() {
  if (checking.value >= 0 || props.busy || invalid.value) return
  emit('confirm', rows.map(row => ({ destPath: row.conflict.destPath, action: row.action })))
}
</script>

<template>
  <Modal :visible="true" size="xl" :title="label('title')" icon="pi pi-clone"
    :close-on-backdrop="false" :close-on-escape="!busy" :show-close-button="!busy" @close="close">
    <section class="review" data-testid="conflict-review">
      <div class="review-tools">
        <div class="tabs" role="group" :aria-label="label('filter')">
          <button v-for="tab in tabs" :key="tab" type="button" :data-testid="'review-tab-'+tab"
            :aria-pressed="filter === tab" @click="selectFilter(tab)">{{ label(tab) }} {{ tally[tab] }}</button>
        </div>
        <select v-model="filter" class="compact-filter" :aria-label="label('filter')" data-testid="review-filter" @change="selectFilter(filter)">
          <option v-for="tab in tabs" :key="tab" :value="tab">{{ label(tab) }} {{ tally[tab] }}</option>
          <option value="overwrite">{{ actionText('overwrite') }} {{ tally.overwrite }}</option>
        </select>
        <button type="button" class="check-button" data-testid="review-check" :disabled="busy || (!remaining && checking < 0)" @click="checkRemaining">
          <i class="pi" :class="checking >= 0 ? 'pi-stop-circle' : 'pi-sync'" aria-hidden="true" />
          {{ checking >= 0 ? label('stop') : label('check') }}
          <span v-if="checking >= 0" aria-live="polite">{{ remaining }}</span>
        </button>
      </div>
      <div class="grid-frame">
        <div class="review-grid column-head">
          <span>{{ label('name') }}</span><span>{{ label('result') }}</span>
          <div class="group-choice">
            <select data-testid="review-group" :aria-label="label('group', visible.length)" :title="label('group', visible.length)"
              :disabled="busy || !visible.length || checking >= 0" @change="updateChoice($event)">
              <option value="" disabled selected>{{ label('action') }}</option>
              <optgroup :label="label('apply', visible.length)">
                <option v-for="action in allowedGroup" :key="action" :value="action">{{ actionText(action) }}</option>
              </optgroup>
            </select>
          </div>
        </div>
        <div ref="list" class="rows custom-scrollbar" data-testid="review-list" tabindex="0">
          <div v-if="!activePage.length" class="empty">{{ label('empty') }}</div>
          <div v-for="row in activePage" :key="row.index" class="review-grid entry" :class="{ 'needs-choice': !canChoose(row, row.action) }" :data-testid="'review-row-'+row.index">
            <button type="button" class="file-info" :title="row.conflict.destPath"
              :aria-label="row.conflict.destPath" :aria-expanded="expandedPath === row.index"
              @click="expandedPath = expandedPath === row.index ? undefined : row.index">
              <i class="pi" :class="fileIcon(row.conflict.fileName)" aria-hidden="true" />
              <span>
                <bdi v-if="expandedPath === row.index" class="full-path">{{ row.conflict.destPath }}</bdi>
                <template v-else>
                  <bdi class="split-name"><span v-for="(part,i) of nameParts(row.conflict.fileName)" :key="i">{{ part }}</span></bdi>
                  <small>{{ row.directory || label('root') }}</small>
                </template>
              </span>
            </button>
            <div class="result" :class="row.result">
              <i class="pi" :class="checking === row.index ? 'pi-spinner pi-spin' : icons[row.result]" aria-hidden="true" />
              {{ label(checking === row.index ? 'checking' : row.result) }}
            </div>
            <div class="choice" :class="{ danger: row.action === 'overwrite' }">
              <i v-if="row.action === 'overwrite'" class="pi pi-exclamation-triangle" aria-hidden="true" />
              <select :aria-label="row.conflict.destPath" :value="row.action" :disabled="busy || row.result === 'duplicate'"
                @change="updateChoice($event, row)">
                <option v-for="action in actions" :key="action" :disabled="!canChoose(row,action)" :value="action">{{ actionText(action) }}</option>
              </select>
            </div>
          </div>
        </div>
      </div>
      <div v-if="pages > 1" class="pages">
        <button type="button" :aria-label="label('prev')" :disabled="page === 0" @click="changePage(-1)"><i class="pi pi-chevron-left" /></button>
        {{ page + 1 }} / {{ pages }}
        <button type="button" :aria-label="label('next')" :disabled="page + 1 >= pages" @click="changePage(1)"><i class="pi pi-chevron-right" /></button>
      </div>
    </section>
    <template #footer>
      <div class="review-footer">
        <div class="summary" data-testid="review-summary">
          <span>{{ label('keep') }} {{ tally.rename }}</span>
          <span>{{ actionText('skip') }} {{ tally.skip }}</span>
          <button type="button" data-testid="review-overwrites" :aria-pressed="filter === 'overwrite'"
            :class="{ marked: tally.overwrite }" @click="selectFilter(filter === 'overwrite' ? 'all' : 'overwrite')">
            {{ actionText('overwrite') }} {{ tally.overwrite }}
          </button>
        </div>
        <div class="decisions">
          <button type="button" data-testid="review-cancel" :disabled="busy" @click="close">{{ app.t('common.cancel') }}</button>
          <button type="button" data-testid="review-confirm" :disabled="busy || checking >= 0 || !!invalid" @click="confirm">
            {{ busy ? app.t('conflict.publishing') : label('confirm',rows.length) }}
          </button>
        </div>
      </div>
      <div v-if="invalid" class="invalid flex flex-wrap items-center justify-end gap-2" role="alert">
        <span>{{ label('invalid') }}（{{ invalid }}）</span>
        <button data-testid="review-locate" type="button" class="rounded-lg border border-current px-2 py-1" @click="locateInvalid">{{ app.language === 'en-US' ? 'Show file' : '查看文件' }}</button>
      </div>
    </template>
  </Modal>
  <DiscardEditsDialog v-if="discardPrompt" @resume="discardPrompt = false" @discard="discard">
    关闭后需要重新选择跳过、覆盖或重命名。
  </DiscardEditsDialog>
</template>


<style scoped>
:global(.dialog-overlay .app-dialog:has(.review[data-testid="conflict-review"]) .dialog-body) {
  display: flex; flex-direction: column; overflow: hidden; padding-block: 0;
}
html.mode-twilight .review, html.mode-twilight .review-footer { --work-danger: #ff9d9d; }
.review, .grid-frame { display: flex; min-height: 0; flex-direction: column; }
.review, .review-footer { font-size: var(--sheet-text); line-height: 1.4; color: var(--text-content); }
.review { padding-bottom: var(--sheet-y); }
.review-tools, .tabs, .review-footer, .summary, .decisions, .check-button, .result, .file-info, .pages {
  display: flex; align-items: center; gap: 10px; min-width: 0;
}
.review-tools, .review-footer { flex: none; justify-content: space-between; width: 100%; }
.review-tools { padding: 12px 0; }
.tabs { gap: clamp(5px,1.2vw,18px); }
.tabs button { border-bottom: 3px solid transparent; padding: 7px 6px; color: var(--text-muted); }
.tabs button[aria-pressed=true], .tabs button:hover { color: var(--text-content); border-color: var(--dynamic-accent); font-weight: 650; }
.review button, .review-footer button, .review select { white-space: nowrap; cursor: pointer; transition: border-color .16s, background-color .16s; }
.review :disabled, .review-footer :disabled { opacity: .62; cursor: default; }
.review select, .check-button, .decisions button {
  border-radius: var(--field-radius); padding: 7px 11px; background: var(--bg-input);
  font: inherit; font-weight: 600; color: var(--text-content); border: 1px solid var(--sheet-edge);
}
.review select { display: block; width: 100%; font-size: var(--sheet-small); }
.review select option, .review select optgroup { color: var(--text-content); background: var(--bg-input); }
.review select:enabled:hover, .check-button:enabled:hover, .decisions button:enabled:hover {
  border-color: var(--dynamic-accent); background-color: var(--sheet-accent);
}
.review select.compact-filter { display: none; }
.check-button { font-size: var(--sheet-small); flex: none; border-radius: var(--panel-radius); }
.grid-frame { border: 1px solid var(--border-subtle); border-radius: var(--field-radius); overflow: hidden; }
.rows { overflow-y: auto; min-height: 0; overscroll-behavior: contain; scrollbar-width: thin; }
.rows:focus-visible { outline: 2px solid var(--dynamic-accent); outline-offset: -2px; }
.review-grid {
  display: grid; grid-template-columns: minmax(0,1.65fr) minmax(0,1fr) clamp(164px,25%,235px);
  align-items: center; gap: 12px; padding-inline: 16px; min-width: 0;
}
.column-head { flex: none; padding-block: 5px; font-size: var(--sheet-small); font-weight: 700; color: var(--text-muted); background: var(--sheet-accent); }
.column-head select { color: inherit; background: transparent; border-color: transparent; padding-block: 4px; }
.entry { padding-block: 11px; border-top: 1px solid var(--border-subtle); }
.entry:hover, .entry:focus-within { background: var(--sheet-accent); }
.file-info { gap: 13px; }
.file-info i { font-size: clamp(18px,1.25rem,24px); color: var(--text-muted); }
.file-info .pdf { color: var(--work-danger); }
.file-info .excel, .result.same { color: var(--work-success); }
.file-info .image { color: var(--work-violet); }
.review button.file-info { min-width: 0; width: 100%; height: auto; padding: 0; justify-content: start; text-align: start; color: inherit; border: 0; background: none; font-size: inherit; }
.file-info > span { min-width: 0; }
.file-info bdi.full-path { white-space: normal; overflow-wrap: anywhere; user-select: text; }
.file-info bdi.split-name { display: flex; }
.split-name > span { overflow: hidden; text-overflow: ellipsis; }
.split-name > span:last-child { flex-shrink: 0; max-width: 100%; direction: rtl; unicode-bidi: plaintext; }
.file-info bdi, .file-info small { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.file-info bdi { font-weight: 650; }
.file-info small { color: var(--text-muted); font-size: var(--sheet-small); direction: rtl; text-align: left; unicode-bidi: plaintext; }
.result { font-size: var(--sheet-small); font-weight: 600; }
.result.unknown, .empty { color: var(--text-muted); }
.result.unknown i { border-radius: 50%; border: 1.5px dashed currentColor; height: 1em; width: 1em; }
.result.unknown i:not(.pi-spin)::before { content: none; }
.result.changed, .result.failed { color: var(--work-warning); }
.choice { position: relative; }
.choice.danger select { color: var(--work-danger); border-color: color-mix(in srgb, var(--work-danger) 65%, transparent); padding-left: 34px; }
.choice.danger i { position: absolute; left: 11px; top: 50%; transform: translateY(-50%); color: var(--work-danger); pointer-events: none; font-size: 15px; }
.empty { text-align: center; padding: 20px; }
.summary { flex-wrap: wrap; gap: 5px 16px; font-size: var(--sheet-small); font-variant-numeric: tabular-nums; }
.summary button { padding: 3px 6px; border: 1px solid transparent; border-radius: var(--field-radius); }
.summary .marked, .invalid { color: var(--work-danger); font-weight: 650; }
.summary button[aria-pressed=true], .summary button:hover { border-color: currentColor; }
.invalid { font-size: var(--sheet-small); }
.entry.needs-choice { box-shadow: inset 3px 0 var(--work-danger); background: color-mix(in srgb, var(--work-danger) 8%, transparent); }
.decisions { flex: none; }
.decisions button { padding: 8px 17px; font-size: var(--sheet-small); }
.decisions button:last-child { color: var(--accent-ink,white); background: var(--dynamic-accent); font-weight: 750; }
.decisions button:last-child:hover:enabled { filter: brightness(1.05); }
.pages { flex: none; justify-content: center; font-size: var(--sheet-small); margin-top: 4px; }
.pages button { padding: 3px 12px; border-radius: var(--field-radius); }
.pages button:hover:enabled { background: var(--sheet-accent); }
@container sheet (max-width: 47rem) {
  .tabs { display: none; }
  .review select.compact-filter { display: block; width: auto; }
}
@media (max-width: 820px), (max-height: 580px) {
  .review, .review-footer { --sheet-small: clamp(12px,.8rem,15px); --sheet-text: clamp(14px,.92rem,17px); }
  .review-tools { padding-block: 7px; }
  .review-grid { grid-template-columns: minmax(0,1fr) minmax(0,.6fr) clamp(128px,27%,175px); gap: 8px; padding-inline: 9px; }
  .entry { padding-block: 6px; }
  .column-head { padding-block: 2px; }
  .review select, .check-button, .decisions button { padding: 5px 8px; }
  .file-info, .result, .summary, .decisions { gap: 6px; }
  .result i { font-size: 14px; }
  .file-info small { font-size: 12px; }
  .choice.danger select { padding-left: 28px; }
  .choice.danger i { left: 8px; }
}
@media (max-width: 650px) {
  .tabs, .file-info i { display: none; }
  .review select.compact-filter { display: block; width: auto; }
  .summary { gap: 2px 8px; }
  .review-footer { flex-wrap: wrap; gap: 4px; }
  .decisions { margin-left: auto; }
}
@media (max-width: 460px) {
  .review-grid { grid-template-columns: minmax(0,1fr) 126px; }
  .column-head span:nth-child(2) { display: none; }
  .entry { gap: 3px 6px; }
  .result { grid-column: 1; }
  .choice { grid-column: 2; grid-row: 1 / span 2; }
}
</style>
