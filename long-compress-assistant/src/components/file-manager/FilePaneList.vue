<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'

export type FilePaneModified = string | number | { secs_since_epoch:number; nanos_since_epoch?:number } | null
export interface FilePaneEntry { path:string; searchPath?:string; name:string; size:number; isDir:boolean; extension?:string|null; modified?:FilePaneModified; icon?:string; preview?:boolean; previewDisabled?:boolean; sizeKnown?:boolean; linkTarget?:string }
const props = withDefaults(defineProps<{ entries: FilePaneEntry[]; selected: Set<string>; selectionMode?:boolean; loading?:boolean; error?:string; filtered?:boolean }>(), { loading:false, error:'' })
const emit = defineEmits<{
  select: [entry: FilePaneEntry, event: MouseEvent | KeyboardEvent]
  activate: [entry: FilePaneEntry]
  preview: [entry: FilePaneEntry]
  context: [entry: FilePaneEntry | null, event: MouseEvent]
  focusEntry: [entry: FilePaneEntry]
  clearFilter: []
}>()

const LIST_THRESHOLD = 80
const OVERSCAN = 8
const ROW_BATCH = 4
const viewport = ref<HTMLElement>()
const standardProbe = ref<HTMLElement>()
const previewProbe = ref<HTMLElement>()
const height = ref(0)
const scrollTop = ref(0)
const standardHeight = ref(52)
const previewHeight = ref(52)
const focusedPath = ref('')
const virtual = computed(() => props.entries.length > LIST_THRESHOLD)
const indices = computed(() => new Map(props.entries.map((entry, index) => [entry.path, index])))

const offsets = computed(() => {
  if (!virtual.value) return []
  let position = 0
  const result = props.entries.map(entry => {
    const top = position
    position += entry.preview ? previewHeight.value : standardHeight.value
    return top
  })
  result.push(position)
  return result
})

function indexAt(position: number) {
  const positions = offsets.value
  let low = 0
  let high = props.entries.length
  while (low < high) {
    const middle = (low + high) >>> 1
    if (positions[middle + 1] <= position) low = middle + 1
    else high = middle
  }
  return low
}

const totalHeight = computed(() => offsets.value.at(-1) ?? 0)
// Change the rendered window only when a small block of rows crosses its edge.
const firstIndex = computed(() => Math.max(0, Math.floor(indexAt(scrollTop.value) / ROW_BATCH) * ROW_BATCH - OVERSCAN))
const endIndex = computed(() => Math.min(props.entries.length,
  Math.ceil((indexAt(scrollTop.value + height.value) + 1) / ROW_BATCH) * ROW_BATCH + OVERSCAN,
))
const visibleIndices = computed(() => {
  if (!virtual.value) return props.entries.map((_, index) => index)
  const first = firstIndex.value
  const end = endIndex.value
  const visible = Array.from({ length: Math.max(0, end - first) }, (_, index) => first + index)
  const focused = indices.value.get(focusedPath.value)
  if (focused !== undefined) {
    if (focused < first) visible.unshift(focused)
    else if (focused >= end) visible.push(focused)
  }
  return visible
})

function readScroll() {
  if (virtual.value && viewport.value) scrollTop.value = viewport.value.scrollTop
}

function readGeometry() {
  const list = viewport.value
  if (!virtual.value || !list) return
  const standard = standardProbe.value?.getBoundingClientRect().height
  const preview = previewProbe.value?.getBoundingClientRect().height
  if (standard) standardHeight.value = standard
  if (preview) previewHeight.value = preview
  height.value = list.clientHeight
  readScroll()
}

watch([viewport, standardProbe, previewProbe], ([list, standard, preview], _, onCleanup) => {
  if (!list || !standard || !preview) return
  readGeometry()
  if (typeof ResizeObserver === 'undefined') return
  const observer = new ResizeObserver(readGeometry)
  observer.observe(list)
  observer.observe(standard)
  observer.observe(preview)
  onCleanup(() => observer.disconnect())
}, { flush: 'post' })
watch(() => props.entries, readScroll, { flush: 'post' })

function rowElement(path: string) {
  return Array.from(viewport.value?.querySelectorAll<HTMLElement>('.file-row[data-entry-path]') ?? [])
    .find(row => row.dataset.entryPath === path)
}

async function setScrollPosition(position: number) {
  await nextTick()
  if (viewport.value) viewport.value.scrollTop = position
  readScroll()
}

async function focusPath(path: string, preferPreview = false) {
  const list = viewport.value
  if (!list) return
  if (virtual.value) {
    const index = indices.value.get(path)
    if (index === undefined) return
    const top = offsets.value[index]
    const bottom = offsets.value[index + 1]
    const visibleHeight = list.clientHeight
    if (top < list.scrollTop) list.scrollTop = top
    else if (bottom > list.scrollTop + visibleHeight) list.scrollTop = bottom - visibleHeight
    readScroll()
  }
  await nextTick()
  if (viewport.value !== list) return
  const row = rowElement(path)
  if (!row) return
  if (!virtual.value) row.scrollIntoView?.({ block: 'nearest' })
  const button = preferPreview ? row.querySelector<HTMLElement>('.file-preview-trigger:not(:disabled)') : null
  const target = button ?? row
  target.focus({ preventScroll: true })
}

function onFocus(entry: FilePaneEntry) {
  focusedPath.value = entry.path
  emit('focusEntry', entry)
}

function onFocusOut(event: FocusEvent) {
  if (!viewport.value?.contains(event.relatedTarget as Node | null)) focusedPath.value = ''
}

async function stepFocus(event: KeyboardEvent, index: number) {
  if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) return
  const row = event.currentTarget as HTMLElement
  let target: number
  switch (event.key) {
    case 'ArrowUp': target = index - 1; break
    case 'ArrowDown': target = index + 1; break
    case 'Home': target = 0; break
    case 'End': target = props.entries.length - 1; break
    case 'PageUp':
    case 'PageDown': {
      const rowHeight = row.offsetHeight || standardHeight.value
      const page = Math.max(1, Math.floor((viewport.value?.clientHeight ?? 0) / rowHeight))
      target = index + (event.key === 'PageUp' ? -page : page)
      break
    }
    case 'Tab': {
      // Preserve native Tab order, including preview buttons, across the edge of a virtual window.
      if (!virtual.value || (event.shiftKey && (event.target as Element).matches('.file-preview-trigger'))) return
      if (!event.shiftKey && event.target === row && row.querySelector('.file-preview-trigger:not(:disabled)')) return
      target = index + (event.shiftKey ? -1 : 1)
      const adjacent = props.entries[target]
      if (!adjacent || rowElement(adjacent.path)) return
      event.preventDefault()
      await focusPath(adjacent.path, event.shiftKey)
      return
    }
    default: return
  }
  const destination = props.entries[Math.min(props.entries.length - 1, Math.max(0, target))]
  if (!destination) return
  event.preventDefault()
  if (event.shiftKey) emit('select', destination, event)
  await focusPath(destination.path)
}

defineExpose({ focusPath, setScrollPosition })
function bytes(value:number){if(!value)return '0 B';const units=['B','KiB','MiB','GiB','TiB'],index=Math.min(Math.floor(Math.log(value)/Math.log(1024)),4);return `${(value/1024**index).toFixed(index>1?1:0)} ${units[index]}`}
let dateFormatter: Intl.DateTimeFormat | undefined
let dateTimeZone: string | undefined
let lastTimeZoneCheck = -Infinity
let dateLabels = new WeakMap<FilePaneEntry, { timestamp: number; label: string }>()

watch(() => [props.entries, props.selected, props.selectionMode], () => {
  lastTimeZoneCheck = -Infinity
})

function getDateFormatter() {
  const now = performance.now()
  // Scrolling can repaint dozens of windows each second. Reuse the locale formatter
  // while checking for time zone changes when the list data or selection changes.
  if (virtual.value && dateFormatter && now - lastTimeZoneCheck < 1000) return dateFormatter
  dateFormatter = new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', second: 'numeric', hour12: false,
  })
  lastTimeZoneCheck = now
  const timeZone = dateFormatter.resolvedOptions().timeZone
  if (timeZone !== dateTimeZone) {
    dateTimeZone = timeZone
    dateLabels = new WeakMap()
  }
  return dateFormatter
}

function rowsWithDates() {
  let formatter: Intl.DateTimeFormat | undefined
  return visibleIndices.value.map(index => {
    const entry = props.entries[index]
    const position = { entry, index, top: offsets.value[index] }
    const value = entry.modified
    if (value === null || value === undefined || value === '') return { ...position, modified: '—' }
    const timestamp = typeof value === 'object'
      ? value.secs_since_epoch * 1000 + (value.nanos_since_epoch || 0) / 1e6
      : typeof value === 'string' ? Date.parse(value)
      : value < 1e12 ? value * 1000 : value
    formatter ??= getDateFormatter()
    const previous = dateLabels.get(entry)
    if (previous && Object.is(previous.timestamp, timestamp)) return { ...position, modified: previous.label }
    const date = new Date(timestamp)
    const label = Number.isNaN(date.getTime()) ? '—' : formatter.format(date)
    dateLabels.set(entry, { timestamp, label })
    return { ...position, modified: label }
  })
}
</script>
<template>
  <div class="file-pane-content">
    <div class="file-head"><span>名称</span><span>大小</span><span>修改时间</span></div>
    <div ref="viewport" class="file-list custom-scrollbar" :data-entry-count="entries.length"
         @scroll.passive="readScroll" @focusout="onFocusOut" @contextmenu.prevent="emit('context',null,$event)">
      <div v-if="virtual" class="row-measure" aria-hidden="true">
        <div ref="standardProbe" class="row-height-probe"><span class="file-name"><span class="file-label"><strong>文件</strong><small>TXT</small></span></span><span>0 B</span><span>—</span></div>
        <div ref="previewProbe" class="row-height-probe"><span class="file-name"><span class="file-label"><strong>文件</strong><small>TXT</small></span><span class="file-preview-trigger"></span></span><span>0 B</span><span>—</span></div>
      </div>
      <div class="file-rows" :class="{ virtual }" role="grid" :aria-rowcount="entries.length"
           :style="virtual ? { height: totalHeight + 'px' } : undefined">
        <div v-for="{ entry, index, modified, top } in rowsWithDates()" :key="entry.path" v-memo="[entry, entry.searchPath, entry.name, entry.size, entry.isDir, entry.extension, entry.icon, entry.preview, entry.previewDisabled, entry.sizeKnown, entry.linkTarget, modified, top, index, virtual, selected.has(entry.path), selectionMode]" class="file-row" role="row" tabindex="0" :aria-rowindex="index + 1" :aria-selected="selected.has(entry.path)" :style="virtual ? { top: top + 'px' } : undefined" :class="{selected:selected.has(entry.path)}" :data-path="entry.path" :data-entry-path="entry.path" @click="emit('select',entry,$event)" @dblclick="emit('activate',entry)" @contextmenu.prevent.stop="emit('context',entry,$event)" @focusin="onFocus(entry)" @keydown="stepFocus($event, index)" @keydown.enter.exact.prevent="emit('activate',entry)" @keydown.space.self.exact.prevent="entry.preview && !entry.previewDisabled && !selectionMode ? emit('preview',entry) : emit('select',entry,$event)"
          @keydown.ctrl.space.self.prevent="emit('select',entry,$event)" @keydown.shift.space.self.prevent="emit('select',entry,$event)">
          <span class="file-name" role="gridcell"><input v-if="selectionMode" type="checkbox" tabindex="-1" :checked="selected.has(entry.path)" :aria-label="`选择 ${entry.name}`" @click.stop="emit('select',entry,$event)"/><i :class="entry.icon || (entry.isDir?'pi pi-folder':'pi pi-file')"/><span class="file-label" :title="entry.linkTarget?`${entry.name}\n内容来源：${entry.linkTarget}\n可预览或提取为独立文件`:(entry.searchPath || entry.name)"><strong>{{ entry.name }}</strong><small v-if="entry.searchPath" :title="entry.searchPath">{{ entry.searchPath }}</small><small v-else>{{ entry.isDir?'文件夹':(entry.extension || entry.name.split('.').pop() || '文件').toUpperCase() }}{{entry.linkTarget?' · 链接内容':''}}</small></span><button v-if="entry.preview" type="button" class="file-preview-trigger" data-testid="file-manager-preview" :aria-label="`预览 ${entry.name}`" title="预览" :disabled="entry.previewDisabled" @click.stop="emit('preview',entry)" @dblclick.stop @keydown.space.stop @keydown.enter.stop.prevent="emit('preview',entry)"><i class="pi pi-eye"/></button></span>
          <span role="gridcell" :title="entry.isDir?'文件夹':bytes(entry.size)">{{ entry.isDir?'—':entry.sizeKnown===false?'大小未知':bytes(entry.size) }}</span><span role="gridcell" :title="modified">{{ modified }}</span>
        </div>
      </div>
      <div v-if="loading" class="pane-empty"><i class="pi pi-spin pi-spinner"/><span>正在读取…</span></div>
      <div v-else-if="error" class="pane-empty error"><i class="pi pi-exclamation-triangle"/><span>{{ error }}</span><slot name="error"/></div>
      <div v-else-if="!entries.length" class="pane-empty" role="status">
        <template v-if="filtered">
          <i class="pi pi-search" aria-hidden="true"/>
          <span>没有匹配的文件或文件夹</span>
          <button type="button" class="clear-search" @click="emit('clearFilter')">清除筛选</button>
        </template>
        <template v-else><i class="pi pi-folder"/><span>此文件夹为空</span></template>
      </div>
    </div>
  </div>
</template>
<style scoped>
.pane-empty:has(.clear-search) { height: auto; min-height: 100%; gap: .35rem; padding: .5rem; }
.clear-search { color: var(--work-ink-accent, var(--dynamic-accent)); padding: .35rem .65rem; background: var(--bg-input); border: 1px solid var(--border-subtle); border-radius: .5rem; font-weight: 700; }
.clear-search:hover { border-color: currentColor; }
.file-pane-content{display:flex;flex:1;flex-direction:column;min-width:0;min-height:0}.file-head,:is(.file-row,.row-height-probe){box-sizing:border-box;display:grid;grid-template-columns:minmax(0,1fr) 5rem 8rem;gap:.5rem;align-items:center}.file-head{flex-shrink:0;padding:.5rem .75rem;border-bottom:1px solid var(--border-subtle);color:var(--text-muted);font-size:.62rem;font-weight:900}.file-list{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden}:is(.file-row,.row-height-probe){width:100%;padding:.52rem .75rem;border-bottom:1px solid color-mix(in srgb,var(--border-subtle) 55%,transparent);color:var(--text-muted);font-size:.64rem;text-align:left;cursor:pointer}:is(.file-row,.row-height-probe)>span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}:is(.file-row,.row-height-probe):hover{background:color-mix(in srgb,var(--dynamic-accent) 6%,transparent)}:is(.file-row,.row-height-probe).selected{background:color-mix(in srgb,var(--dynamic-accent) 13%,transparent);outline:1px solid color-mix(in srgb,var(--dynamic-accent) 48%,transparent);outline-offset:-1px}:is(.file-row,.row-height-probe):focus-visible{outline:2px solid var(--dynamic-accent);outline-offset:-2px}.file-name{display:flex;align-items:center;gap:.6rem}.file-name>i{width:1.2rem;flex-shrink:0;color:var(--dynamic-accent);font-size:1rem}.file-name>input{flex-shrink:0;width:14px;height:14px}.file-label{min-width:0;flex:1}.file-name strong,.file-name small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.file-name strong{color:var(--text-base);font-size:.72rem}.file-name small{margin-top:.12rem;color:var(--text-muted);font-size:.54rem}.file-preview-trigger{display:grid;place-items:center;flex-shrink:0;width:25px;height:28px;margin-left:auto;border-radius:7px;color:var(--dynamic-accent);background:color-mix(in srgb,var(--dynamic-accent) 9%,transparent)}.file-preview-trigger:hover{background:color-mix(in srgb,var(--dynamic-accent) 18%,transparent)}.file-preview-trigger:disabled{opacity:.4}.pane-empty{height:100%;min-height:90px;display:grid;place-items:center;align-content:center;gap:.6rem;padding:12px;color:var(--text-muted);font-size:.7rem;text-align:center}.pane-empty>i{font-size:1.6rem;color:var(--dynamic-accent)}.pane-empty.error{height:auto;min-height:100%;color:var(--work-danger,#bb3838);overflow-wrap:anywhere}
@media(max-width:1100px){.file-head,:is(.file-row,.row-height-probe){grid-template-columns:minmax(0,1fr) 4rem 6rem}}@media(max-width:900px){.file-head,:is(.file-row,.row-height-probe){grid-template-columns:minmax(0,1fr) 3.9rem}.file-head>span:last-child,:is(.file-row,.row-height-probe)>span:last-child{display:none}}@container file-pane (max-width:250px){.file-head,:is(.file-row,.row-height-probe){grid-template-columns:minmax(0,1fr)}.file-head>span:nth-child(n+2),:is(.file-row,.row-height-probe)>span:nth-child(n+2){display:none}}
.file-list { position: relative; overflow-anchor: none; }
.file-rows { position: relative; }
.file-rows.virtual > .file-row { position: absolute; inset-inline: 0; }
.row-measure { position: absolute; inset-inline: 0; top: 0; height: 0; overflow: hidden; visibility: hidden; pointer-events: none; }
/* Size the columns by the usable pane width and the chosen text scale. */
@container file-pane (max-width: 26rem) {
  .file-head,.file-row,.row-height-probe {
    grid-template-columns: minmax(0,1fr) clamp(62px, 4.3rem, 92px);
    gap: 5px;
    padding-inline: 9px;
  }
  .file-head>span:last-child,:is(.file-row,.row-height-probe)>span:last-child {display:none}
  .file-name {gap: 6px}
  .file-name>i {width: 1em}
}
@container file-pane (max-width: 17rem) {
  .file-head,.file-row,.row-height-probe { grid-template-columns: minmax(0,1fr) 64px; gap: 4px; padding: 6px 7px }
  .file-name>i {font-size: 16px}
  .file-name:has(input)>i {display:none}
  .file-name strong {font-size:clamp(14px,.72rem,18px)}
  .file-name small, .file-head,.file-row,.row-height-probe {font-size:clamp(12px,.62rem,14px)}
  .file-preview-trigger {width:24px}
}
@container file-pane (max-width: 250px) {
  .file-head,.file-row,.row-height-probe { grid-template-columns: minmax(0,1fr) }
}
@media (max-height: 540px) {
  @container file-pane (max-width: 250px) {
    .file-head { display:none; }
    .file-row,.row-height-probe { padding:5px 8px; }
    .pane-empty:has(.clear-search) { font-size:13px; padding:4px; gap:4px; }
    .pane-empty > i.pi-search { display:none; }
    .clear-search { padding:4px 9px; }
  }
}
</style>
