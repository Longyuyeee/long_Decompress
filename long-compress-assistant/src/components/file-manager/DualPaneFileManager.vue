<script setup lang="ts">
import Modal from '@/components/ui/Modal.vue'

import { usePageEvent } from '@/composables/usePageEvent'
import HelpHint from '@/components/ui/HelpHint.vue'
import { computed, markRaw, nextTick, onBeforeUnmount, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { invoke } from '@tauri-apps/api/tauri'
import { open } from '@tauri-apps/api/dialog'
import { listen } from '@tauri-apps/api/event'
import type { ArchiveReadOptions } from '@/stores/app'
import { useBrowserSession } from '@/stores/browserSession'
import type { BrowserTabPosition, ArchivePaneSource, BrowserCompressionOrigin, BrowserReturnRequest, FilePanePosition } from '@/types/fileBrowser'
import ArchiveBrowserView from '@/views/ArchiveBrowserView.vue'
import LocalFilePreview from './LocalFilePreview.vue'
import FilePaneNavigation from './FilePaneNavigation.vue'
import FilePaneList from './FilePaneList.vue'
import { extendFileSelection } from '@/utils/filePaneSelection'
import { browserBreadcrumbs } from '@/utils/browserPath'
import { archiveSourceDirectory } from '@/utils/zpaqMultipart'
import { localPreviewKind } from '@/utils/filePreview'
import { useSavedLocations } from '@/composables/useSavedLocations'
import { DECOMPRESS_ARCHIVE_EXTENSIONS, DECOMPRESS_ARCHIVE_PICKER_EXTENSIONS, isDecompressArchivePath, isPotentialSfxPath, isPotentialSplitArchivePath } from '@/utils/compressionFormat'

export interface LocalFileEntry {
  path: string
  name: string
  size: number
  isDir: boolean
  extension?: string | null
  modified?: string | number | { secs_since_epoch: number; nanos_since_epoch?: number } | null
}

interface Location { name: string; path: string; kind: string }
interface PaneState {
  uid: number
  request: number
  search: string
  searching: boolean
  id: 'left' | 'right'
  path: string
  pathDraft: string
  locationMenuOpen: boolean
  entries: LocalFileEntry[]
  selected: Set<string>
  selectionAnchor: string
  directoryScroll: Map<string, number>
  history: string[]
  historyIndex: number
  selectionMode: boolean
  loading: boolean
  error: string
  archive: ArchivePaneSource | null
  archiveCache?: ArchivePaneSource
  deferred?: BrowserTabPosition
  archiveBusy: boolean
  archiveSelected: number
  scrollTop: number
}

const props = defineProps<{ archiveRequest?: ArchivePaneSource; returnRequest?: BrowserReturnRequest }>()
const session = useBrowserSession()
const managerRoot = ref<HTMLElement | null>(null)
const previewEntry = ref<LocalFileEntry | null>(null)
let archiveId = 0, unmounted = false, unlistenDrop: (() => void) | undefined
const emit = defineEmits<{
  openArchive: [path: string]
  compress: [entries: LocalFileEntry[], destination: string, origin: BrowserCompressionOrigin]
  extract: [paths: string[], destination: string]
}>()

const locations = ref<Location[]>([])
const savedLocations = useSavedLocations()
let sequence = 0
const linked = ref(false)
const activePane = ref<'left' | 'right'>('left')
const busy = ref(false)
const notice = ref('')
const transferFailure = ref<{ title: string; message: string; failedName?: string; retry?: TransferRetry }>()
const editorError = ref('')
const editorInput = ref<HTMLInputElement>()
usePageEvent(notice, 'info', '文件浏览器')
usePageEvent(savedLocations.error, 'error', '保存的位置')
const context = ref<{ pane: PaneState; entry: LocalFileEntry | null; x: number; y: number } | null>(null)
const contextPanel = ref<HTMLElement>()
watch(context, (menu, _, onCleanup) => {
  const panel = contextPanel.value
  if (!panel || !menu) return
  const anchor = { x: menu.x, y: menu.y }
  function position() {
    if (!panel || !menu) return
    const { width, height } = panel.getBoundingClientRect()
    menu.x = Math.max(8, Math.min(anchor.x, window.innerWidth - width - 8))
    menu.y = Math.max(8, Math.min(anchor.y, window.innerHeight - height - 8))
  }
  position()
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(position) : undefined
  observer?.observe(panel)
  window.addEventListener('resize', position)
  onCleanup(() => { observer?.disconnect(); window.removeEventListener('resize', position) })
}, { flush: 'post' })
const properties = ref<any | null>(null)
const editor = reactive<{ type: '' | 'rename' | 'mkdir' | 'delete'; pane: PaneState | null; entry: LocalFileEntry | null; value: string }>({ type: '', pane: null, entry: null, value: '' })
const recycleItems = ref<LocalFileEntry[]>([])

const createPane = (id: 'left' | 'right'): PaneState => reactive({ id, uid: ++sequence, request: 0, search: '', searching: false, path: '', pathDraft: '', locationMenuOpen: false, entries: [], selected: new Set<string>(), selectionAnchor: '', directoryScroll: new Map(), history: [], historyIndex: -1, selectionMode: false, loading: false, error: '', archive: null, archiveBusy: false, archiveSelected: 0, scrollTop: 0 })
const current = reactive({ left: createPane('left'), right: createPane('right') })
const tabs = reactive({ left: [current.left], right: [current.right] })
const left = computed(() => current.left)
const right = computed(() => current.right)
const diskLists = new Map<PaneState['id'], InstanceType<typeof FilePaneList>>()
function bindDiskList(id: PaneState['id'], component: unknown) {
  if (component) diskLists.set(id, component as InstanceType<typeof FilePaneList>)
  else diskLists.delete(id)
}
const archiveApis = new Map<number, InstanceType<typeof ArchiveBrowserView>>()
const bindArchiveApi = (id:number, component:unknown) => { if(component) archiveApis.set(id,component as InstanceType<typeof ArchiveBrowserView>);else archiveApis.delete(id) }
const canResumeArchive = (pane:PaneState) => !!pane.archiveCache && parentPath(pane.archiveCache.path).replace(/\\/g,'/').toLowerCase()===pane.path.replace(/\\/g,'/').toLowerCase()
const otherPane = (pane: PaneState) => pane.id === 'left' ? current.right : current.left
const isArchive = (entry: LocalFileEntry) => !entry.isDir && (isDecompressArchivePath(entry.path) || isPotentialSfxPath(entry.path) || isPotentialSplitArchivePath(entry.path))
const selectedEntries = (pane: PaneState) => pane.entries.filter(entry => pane.selected.has(entry.path))
const operationEntries = (pane: PaneState, entry?: LocalFileEntry | null) => {
  const selected = selectedEntries(pane)
  return entry && !pane.selected.has(entry.path) ? [entry] : selected.length ? selected : entry ? [entry] : []
}

const normalizeEntry = (raw: any): LocalFileEntry => ({
  path: raw.path,
  name: raw.name,
  size: Number(raw.size || 0),
  isDir: Boolean(raw.isDir ?? raw.is_dir),
  extension: raw.extension,
  modified: raw.modified,
})

const sortEntries = (entries: LocalFileEntry[]) => {
  if (entries.length < 2) return entries
  const compareNames = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' }).compare
  return entries.sort((a, b) => a.isDir === b.isDir
    ? compareNames(a.name, b.name)
    : a.isDir ? -1 : 1)
}

const syncRoot = { left: 0, right: 0 }
let pairedSteps = 0
function stopSync() {
  if (!linked.value) return
  linked.value = false
  notice.value = '已停止同步浏览。'
}
function toggleSync() {
  context.value = null
  if (linked.value) { linked.value = false; return }
  if (!canPair.value) return
  for (const pane of [current.left, current.right]) syncRoot[pane.id] = pane.historyIndex
  pairedSteps = 0
  linked.value = true
}
const loadPane = async (pane: PaneState, path: string, pushHistory = true, paired = false) => {
  if (!paired && current[pane.id] === pane && path !== pane.path) stopSync()
  if (current[pane.id] === pane) cancelDrag()
  if (context.value?.pane === pane) context.value = null
  pane.pathDraft = path
  const request = ++pane.request
  pane.loading = true
  pane.error = ''
  try {
    const raw = await invoke<any[]>('list_files', { path })
    if (request !== pane.request) return false
    // Directory reads replace the entire snapshot, so the entries need no deep proxies.
    const oldPath = pane.path
    if (oldPath && oldPath !== path) {
      const oldScroll = current[pane.id] === pane ? diskList(pane)?.scrollTop : pane.scrollTop
      if (oldScroll !== undefined) pane.directoryScroll.set(oldPath, oldScroll)
    }
    staleTabs.delete(pane)
    pane.entries = markRaw(sortEntries(raw.map(normalizeEntry)))
    if (oldPath !== path) { pane.search = ''; pane.searching = false; pane.scrollTop = pane.directoryScroll.get(path) ?? 0 }
    pane.path = path
    pane.pathDraft = path
    pane.locationMenuOpen = false
    pane.selected = new Set()
    pane.selectionAnchor = ''
    if (pushHistory && pane.history[pane.historyIndex] !== path) {
      pane.history = pane.history.slice(0, pane.historyIndex + 1)
      pane.history.push(path)
      pane.historyIndex = pane.history.length - 1
    }
    savedLocations.remember(path)
    if (oldPath !== path && current[pane.id] === pane && !pane.archive) await diskLists.get(pane.id)?.setScrollPosition(pane.directoryScroll.get(path) ?? 0)
    return true
  } catch (error) {
    if (request !== pane.request) return false
    pane.selected = new Set()
    pane.selectionAnchor = ''
    pane.entries = []
    pane.error = String(error).replace(/^Error: /, '')
    return false
  } finally { if (request === pane.request) pane.loading = false }
}

// The last successful path is only a recovery target while navigation is pending or failed.
const diskReady = (pane: PaneState) => !!pane.path && !pane.loading && !pane.error && !pane.archive
const canPair = computed(() => !busy.value && [current.left, current.right].every(pane =>
  diskReady(pane) && pane.pathDraft === pane.path))
const paneReady = (pane: PaneState) => pane.archive ? !pane.archiveBusy : diskReady(pane)
const transferReady = computed(() => !busy.value && paneReady(left.value) && paneReady(right.value))
const reloadPane = (pane: PaneState) => pane.error ? submitPath(pane) : loadPane(pane, pane.path, false)

const cleanPathInput = (value: string) => value.trim().replace(/^['"]|['"]$/g, '')
const submitPath = async (pane: PaneState) => {
  const path = cleanPathInput(pane.pathDraft)
  if (!path) {
    if (pane.error && pane.path) return loadPane(pane, pane.path, false)
    pane.pathDraft = pane.path
    pane.locationMenuOpen = false
    return
  }
  await loadPane(pane, path)
}
const selectLocation = async (pane: PaneState, path: string) => {
  pane.pathDraft = path
  await loadPane(pane, path)
}
const toggleLocationMenu = (pane: PaneState) => {
  otherPane(pane).locationMenuOpen = false
  pane.locationMenuOpen = !pane.locationMenuOpen
}
const cancelPathEditing = (pane: PaneState) => {
  pane.pathDraft = pane.path
  pane.locationMenuOpen = false
}
const locationIcon = (location: Location) => location.kind === 'drive'
  ? 'pi pi-database'
  : location.kind === 'home' ? 'pi pi-home' : 'pi pi-folder'

const navigateHistory = (pane: PaneState, delta: number) => {
  if (delta < 0 && pane.error && pane.path && pane.path !== pane.pathDraft) {
    void loadPane(pane, pane.path, false)
    return
  }
  const index = pane.historyIndex + delta
  if (delta > 0 && index === pane.history.length && canResumeArchive(pane)) { stopSync(); pane.archive = pane.archiveCache!; return }
  if (index < 0 || index >= pane.history.length) return
  const peer = otherPane(pane)
  const offset = index - syncRoot[pane.id]
  const peerIndex = syncRoot[peer.id] + offset
  if (linked.value && canPair.value && offset >= 0 && offset <= pairedSteps && peerIndex === peer.historyIndex + delta) {
    const follow = async (target: PaneState, next: number) => {
      if (await loadPane(target, target.history[next], false, true)) target.historyIndex = next
      else stopSync()
    }
    void Promise.all([follow(pane, index), follow(peer, peerIndex)])
    return
  }
  stopSync()
  void loadPane(pane, pane.history[index], false).then(ok => { if (ok) pane.historyIndex = index })
}

const parentPath = (path: string) => {
  const normalized = path.replace(/[\\/]+$/, '')
  const index = Math.max(normalized.lastIndexOf('\\'), normalized.lastIndexOf('/'))
  if (index < 0) return path
  const parent = normalized.slice(0, index)
  return /^[A-Za-z]:$/.test(parent) ? `${parent}\\` : parent || '/'
}

const diskList = (pane: PaneState) => managerRoot.value?.querySelector<HTMLElement>(`[data-file-pane="${pane.id}"] > .file-pane-content .file-list`)
const pathKey = (path: string) => path.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()

function rememberPanePosition(pane: PaneState): FilePanePosition {
  return {
    path: pane.path,
    selectedPaths: [...pane.selected],
    history: [...pane.history],
    historyIndex: pane.historyIndex,
    scrollTop: current[pane.id] === pane ? diskList(pane)?.scrollTop ?? pane.scrollTop : pane.scrollTop,
    selectionMode: pane.selectionMode,
  }
}

async function restorePanePosition(pane: PaneState, position: FilePanePosition & Partial<BrowserTabPosition>) {
  if (!await loadPane(pane, position.path, false)) return false
  if (unmounted) return false
  pane.search = position.search || ''
  pane.searching = !!position.searching
  pane.scrollTop = position.scrollTop
  const selected = new Set(position.selectedPaths.map(pathKey))
  pane.selected = new Set(pane.entries.filter(entry => selected.has(pathKey(entry.path))).map(entry => entry.path))
  pane.history = [...position.history]
  pane.historyIndex = position.historyIndex
  pane.selectionMode = position.selectionMode
  await nextTick()
  const list = diskList(pane)
  if (list && current[pane.id] === pane && !pane.archive) await diskLists.get(pane.id)?.setScrollPosition(position.scrollTop)
  return true
}

async function restoreCompressionOrigin({ origin, outputPath }: BrowserReturnRequest) {
  activePane.value = origin.source
  const restored = await Promise.all([restorePanePosition(current.left, origin.left), restorePanePosition(current.right, origin.right)])
  if (unmounted) return
  if (!outputPath) {
    if (restored.includes(false)) notice.value = '发起位置有目录无法访问，请检查磁盘或网络连接。'
    return
  }
  const destination = origin.source === 'left' ? current.right : current.left
  const directory = parentPath(outputPath)
  if (pathKey(destination.path) !== pathKey(directory) && !await loadPane(destination, directory)) {
    if (!unmounted) notice.value = '无法打开结果所在目录，请检查磁盘或网络连接。'
    return
  }
  if (unmounted) return
  const output = destination.entries.find(entry => pathKey(entry.path) === pathKey(outputPath))
  if (!output) {
    notice.value = '找不到压缩结果，文件可能已被移动或删除。'
    return
  }
  destination.selected = new Set([output.path])
  activePane.value = destination.id
  notice.value = `已定位 ${output.name}`
  await diskLists.get(destination.id)?.focusPath(output.path)
}

const breadcrumbs = (path: string) => {
  const windowsDrive = path.match(/^([A-Za-z]:)[\\/]*(.*)$/)
  if (windowsDrive) {
    const root = `${windowsDrive[1]}\\`
    const result = [{ name: windowsDrive[1], path: root }]
    let current = root.replace(/[\\/]+$/, '')
    for (const name of windowsDrive[2].split(/[\\/]+/).filter(Boolean)) {
      current = `${current}\\${name}`
      result.push({ name, path: current })
    }
    return result
  }
  if (/^[\\/]{2}/.test(path)) {
    const parts = path.replace(/^[\\/]+/, '').split(/[\\/]+/).filter(Boolean)
    const result: Array<{ name: string; path: string }> = []
    let current = '\\\\'
    for (const name of parts) {
      current = `${current}${current.endsWith('\\') ? '' : '\\'}${name}`
      result.push({ name, path: current })
    }
    return result
  }
  const result = [{ name: '/', path: '/' }]
  let current = ''
  for (const name of path.split('/').filter(Boolean)) {
    current += `/${name}`
    result.push({ name, path: current })
  }
  return result
}

function scrollTabs(event: WheelEvent) {
  const strip = event.currentTarget as HTMLElement
  if (strip.scrollWidth <= strip.clientWidth || event.deltaX || event.ctrlKey) return
  event.preventDefault()
  strip.scrollLeft += event.deltaY
}
function tabLabel(tab: PaneState) {
  const path = tab.archive?.path || tab.path
  return path.split(/[\\/]/).filter(Boolean).at(-1) || path || '新标签'
}
function activateTab(tab: PaneState) {
  const old = current[tab.id]
  if (busy.value || old.archiveBusy || previewEntry.value) return
  activePane.value = tab.id
  if (old === tab) return
  cancelDrag()
  context.value = null
  linked.value = false
  if (!old.archive) old.scrollTop = diskList(old)?.scrollTop || 0
  current[tab.id] = tab
  void nextTick(() => {
    const active = managerRoot.value?.querySelector('[data-file-pane="' + tab.id + '"] .pane-tabs .current')
    active?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' })
  })
  if (tab.deferred) {
    void restoreTab(tab)
    return
  }
  if (tab.archive) {
    tab.archiveCache = tab.archive
    if (!tab.path) loadSourceDirectory(tab, tab.archive)
  } else if (staleTabs.has(tab)) {
    void refreshListing(tab)
  } else {
    void nextTick(() => {
      if (current[tab.id] === tab) void diskLists.get(tab.id)?.setScrollPosition(tab.scrollTop)
    })
  }
}
function addTab(pane: PaneState) {
  if (busy.value || pane.archiveBusy || previewEntry.value || !pane.path) return
  const tab = createPane(pane.id)
  tabs[pane.id].push(tab)
  activateTab(tab)
  void loadPane(tab, pane.path)
}
function closeTab(tab: PaneState) {
  const group = tabs[tab.id]
  if (busy.value || tab.archiveBusy || current[tab.id].archiveBusy || previewEntry.value || group.length === 1) return
  const index = group.indexOf(tab)
  if (index < 0) return
  if (current[tab.id] === tab) activateTab(group[index+1] ?? group[index-1])
  tab.request++
  group.splice(index, 1)
}
function loadSourceDirectory(tab: PaneState, source: ArchivePaneSource) {
  void archiveSourceDirectory(source.path).then(directory => {
    if (!unmounted && tabs[tab.id].includes(tab) && tab.archive?.id === source.id && directory && directory !== tab.path)
      return loadPane(tab, directory)
  }).catch(() => { /* The archive pane reports an unavailable source itself. */ })
}
function openPackages(pane: PaneState, paths: string[], options?: ArchiveReadOptions, preserveTab = false) {
  const group = tabs[pane.id]
  // Index the already open tabs once, including those which have not loaded yet.
  const existing = new Map<string, PaneState>()
  for (const tab of group) {
    if (!tab.archive) continue
    const key = pathKey(tab.archive.path)
    if (!existing.has(key)) existing.set(key, tab)
  }
  const seen = new Set<string>()
  let first: PaneState | undefined
  for (const path of paths) {
    if (!path) continue
    const key = pathKey(path)
    if (seen.has(key)) continue
    seen.add(key)
    const requestedOptions = first ? undefined : options
    let tab = requestedOptions && Object.keys(requestedOptions).length ? undefined : existing.get(key)
    if (!tab) {
      if (!preserveTab && !first && !pane.archiveCache && !pane.archive && !pane.archiveBusy && !busy.value) {
        openInPane(pane, path, requestedOptions)
        tab = pane
      } else {
        tab = createPane(pane.id)
        tab.archive = { id: ++archiveId, path, options: requestedOptions }
        group.push(tab)
      }
    }
    first ??= tab
  }
  // Other tabs do no IO until first focus, even when opened from an Explorer selection.
  if (first) activateTab(first)
}

function filterPane(pane: PaneState, text: string) {
  pane.search = text
  pane.selected = new Set()
  pane.selectionAnchor = ''
  void diskLists.get(pane.id)?.setScrollPosition(0)
}
function showSearch(pane: PaneState) {
  context.value = null
  pane.searching = true
  void nextTick(() => {
    const field = managerRoot.value?.querySelector<HTMLInputElement>('input[data-find="' + pane.id + '"]')
    field?.focus()
    field?.select()
  })
}

function focusFirstMatch(pane: PaneState) {
  const first = listings[pane.id].value.entries[0]
  if (first && !pane.loading) void diskLists.get(pane.id)?.focusPath(first.path)
}

function closeSearch(pane: PaneState) {
  const focused = document.activeElement?.closest<HTMLElement>('[data-entry-path]')?.dataset.entryPath
  pane.searching = false
  filterPane(pane, '')
  void nextTick(() => {
    if (current[pane.id] !== pane || activePane.value !== pane.id) return
    if (focused && pane.entries.some(entry => entry.path === focused)) void diskLists.get(pane.id)?.focusPath(focused)
    else focusFirstMatch(pane)
  })
}

function searchKeydown(event: KeyboardEvent, pane: PaneState) {
  if (event.isComposing || event.keyCode === 229 || event.ctrlKey || event.altKey || event.metaKey) return
  if (!['Escape', 'Enter', 'ArrowDown'].includes(event.key)) return
  event.preventDefault()
  event.stopPropagation()
  if (event.key === 'Escape') closeSearch(pane)
  else focusFirstMatch(pane)
}
async function navigateFolder(pane: PaneState, path: string, up = false) {
  const peer = otherPane(pane)
  if (!linked.value || peer.archive) return loadPane(pane, path)
  const name = path.split(/[\\/]/).filter(Boolean).at(-1)
  const target = up ? parentPath(peer.path) : peer.entries.find(e => e.isDir && e.name === name)?.path
  if (!target || target === peer.path) {
    linked.value = false
    notice.value = '另一栏没有对应目录，已停止同步。'
    return loadPane(pane, path)
  }
  const ok = await Promise.all([loadPane(pane, path, true, true), loadPane(peer, target, true, true)])
  pairedSteps = pane.historyIndex - syncRoot[pane.id]
  if (pairedSteps !== peer.historyIndex - syncRoot[peer.id]) stopSync()
  if (ok.includes(false)) {
    linked.value = false
    notice.value = '有目录无法打开，已停止同步。'
  }
  return ok[0]
}

const openInPane = (pane: PaneState, path: string, options?: ArchiveReadOptions) => {
  if (pane.archiveBusy) { notice.value = '此栏仍在处理，请完成或停止后再打开其他压缩包。'; return }
  context.value = null; pane.locationMenuOpen = false
  cancelDrag()
  pane.history = pane.history.slice(0,pane.historyIndex+1)
  pane.scrollTop = managerRoot.value?.querySelector(`[data-file-pane="${pane.id}"] > .file-pane-content .file-list`)?.scrollTop || 0
  activePane.value = pane.id
  linked.value = false
  pane.archive = { id: ++archiveId, path, options }
  pane.archiveCache = pane.archive
  emit('openArchive', path)
  loadSourceDirectory(pane, pane.archive)
}
const leaveArchive = async (pane: PaneState) => {
  cancelDrag()
  pane.archive = null; pane.archiveBusy = false; pane.archiveSelected = 0
  if (staleTabs.has(pane)) await refreshListing(pane)
  await nextTick()
  const list = managerRoot.value?.querySelector(`[data-file-pane="${pane.id}"] > .file-pane-content .file-list`)
  if (list) list.scrollTop = pane.scrollTop
}
const navigateDisk = async (pane:PaneState,path:string) => {
  if (pane.archiveBusy) return
  if (isDecompressArchivePath(path) || isPotentialSplitArchivePath(path)) { openInPane(pane,path); return }
  pane.pathDraft = path
  if (await loadPane(pane,path)) { pane.scrollTop=0; await leaveArchive(pane) }
}
const dragTarget = ref<PaneState['id']>()
let drag: { pane: PaneState; path: string; x: number; y: number; id: number } | undefined
function startDrag(pane: PaneState, event: PointerEvent) {
  if (event.button !== 0 || event.pointerType === 'touch' || !transferReady.value) return
  const target = event.target as Element
  const path = target.closest<HTMLElement>('.file-row')?.dataset.path
  if (!path || target.closest('button, input')) return
  drag = { pane, path, x: event.clientX, y: event.clientY, id: event.pointerId }
}
function dragOver(event: PointerEvent) {
  if (!drag || event.pointerId !== drag.id) return
  const peer = otherPane(drag.pane)
  const target = event.target
  const over = target instanceof Element && !target.closest('.pane-tabs')
    ? target.closest('[data-file-pane]')?.getAttribute('data-file-pane') : null
  dragTarget.value = transferReady.value && over === peer.id && Math.hypot(drag.x - event.clientX, drag.y - event.clientY) > 8 ? peer.id : undefined
}
function cancelDrag() {
  drag = undefined
  dragTarget.value = undefined
}
function cancelDragOnEscape(event: KeyboardEvent) {
  if (!drag || event.key !== 'Escape') return
  cancelDrag()
  event.preventDefault()
  event.stopPropagation()
}
function finishDrag(event: PointerEvent) {
  if (!drag || event.pointerId !== drag.id) return
  dragOver(event)
  const { pane, path } = drag
  const target = dragTarget.value
  cancelDrag()
  if (!target || pane !== current[pane.id] || busy.value || pane.archiveBusy) return
  if (pane.archive) archiveApis.get(pane.uid)?.selectDragged(path)
  else if (!pane.selected.has(path)) pane.selected = new Set([path])
  activePane.value = pane.id
  void copyAcross(pane)
}
const copyLabel = computed(() => {
  const pane = activePaneState()
  if (otherPane(pane).archive) return '加入另一栏并另存'
  return pane.archive ? '解压到另一栏' : '复制到另一栏'
})
async function copyAcross(pane: PaneState) {
  const peer = otherPane(pane)
  if (!transferReady.value) return
  if (!peer.archive) {
    if (pane.archive) transferArchiveSelection(pane)
    else await runTransfer('copy', pane)
    return
  }
  busy.value = true
  try {
    const target = archiveApis.get(peer.uid)
    if (!target?.canEditZip) throw Error('另一栏仅支持加入可编辑的 ZIP 或 ZIPX。')
    const selection = pane.archive ? archiveApis.get(pane.uid)?.packageSelection() : selectedEntries(pane).map(e => e.path)
    if (!selection || Array.isArray(selection) && !selection.length) return
    await target.receiveFiles(selection)
    activePane.value = peer.id
  } catch (err) { notice.value = String(err) }
  finally { busy.value = false }
}

const transferArchiveSelection = (pane:PaneState) => {
  if (requireDiskDestination(pane)) void archiveApis.get(pane.uid)?.extractToDestination(otherPane(pane).path)
}
const refreshDestination = async (pane: PaneState, destination: string) => {
  const other = otherPane(pane)
  if (diskReady(other) && other.path.replace(/\\/g,'/').toLowerCase() === destination.replace(/\\/g,'/').toLowerCase()) await loadPane(other, other.path, false)
}
const requireDiskDestination = (pane: PaneState) => {
  if (!transferReady.value || current[pane.id] !== pane) return false
  if (diskReady(otherPane(pane))) return true
  notice.value = '另一栏正在浏览压缩包，请先返回目标文件夹，再放入文件。'
  return false
}
let previewOrigin: { pane: PaneState['id']; path: string; button: boolean } | undefined
const previewLocal = (entry: LocalFileEntry) => {
  previewOrigin = {
    pane: activePane.value,
    path: entry.path,
    button: !!document.activeElement?.matches('.file-preview-trigger'),
  }
  context.value = null
  previewEntry.value = entry
}
async function closeLocalPreview() {
  previewEntry.value = null
  const origin = previewOrigin
  previewOrigin = undefined
  if (!origin) return
  await nextTick()
  await diskLists.get(origin.pane)?.focusPath(origin.path, origin.button)
}
let browserReady = false
function openRequestedArchive(request: ArchivePaneSource, preserveTab: boolean) {
  const pane = current[activePane.value]
  const extras = request.additionalPaths || []
  if (!extras.length && !Object.keys(request.options || {}).length) {
    const existing = [...tabs[pane.id], ...tabs[pane.id === 'left' ? 'right' : 'left']]
      .find(tab => tab.archive && pathKey(tab.archive.path) === pathKey(request.path))
    if (existing) {
      activePane.value = existing.id
      activateTab(existing)
      return
    }
  }
  openPackages(pane, [request.path, ...extras], request.options, preserveTab)
}
watch(() => props.archiveRequest, request => {
  if (browserReady && request?.path) openRequestedArchive(request, true)
})

const activate = (pane: PaneState, entry: LocalFileEntry) => {
  activePane.value = pane.id
  if (entry.isDir) void navigateFolder(pane, entry.path)
  else if (isArchive(entry)) openInPane(pane, entry.path)
  else if (localPreviewKind(entry.name)) previewLocal(entry)
  else void openInSystemManager(entry)
}

const openInSystemManager = async (entry: LocalFileEntry) => {
  context.value = null
  notice.value = ''
  try {
    await invoke('open_in_explorer', { path: entry.path })
  } catch {
    notice.value = entry.isDir
      ? '无法在 Windows 文件管理器中打开此文件夹，请确认该位置仍然存在且有权访问。'
      : '无法在 Windows 文件管理器中定位此文件，请确认该文件仍然存在且有权访问。'
  }
}

const toggle = (pane: PaneState, entry: LocalFileEntry, event: MouseEvent | KeyboardEvent) => {
  activePane.value = pane.id
  const selection = extendFileSelection(listings[pane.id].value.entries, pane.selected, pane.selectionAnchor, entry.path, event, pane.selectionMode)
  pane.selected = selection.paths
  pane.selectionAnchor = selection.anchor
}

const toggleSelectionMode = (pane: PaneState) => {
  activePane.value = pane.id
  pane.selectionMode = !pane.selectionMode
  if (!pane.selectionMode) {
    pane.selected = new Set()
    pane.selectionAnchor = ''
  }
  context.value = null
}

const selectAll = (pane: PaneState) => {
  activePane.value = pane.id
  pane.selectionMode = true
  pane.selected = new Set(listings[pane.id].value.entries.map(entry => entry.path))
  context.value = null
}

const openContext = (pane: PaneState, entry: LocalFileEntry, event: MouseEvent) => {
  if (!diskReady(pane)) return
  event.preventDefault()
  activePane.value = pane.id
  if (!pane.selected.has(entry.path)) pane.selected = new Set([entry.path])
  context.value = { pane, entry, x: event.clientX, y: event.clientY }
}

const openBlankContext = (pane: PaneState, event: MouseEvent) => {
  if (!diskReady(pane)) return
  event.preventDefault()
  activePane.value = pane.id
  context.value = { pane, entry: null, x: event.clientX, y: event.clientY }
}

const openInOtherPane = async (pane: PaneState, path = pane.path) => {
  context.value = null
  if (otherPane(pane).archiveBusy) return
  otherPane(pane).archive = null
  await loadPane(otherPane(pane), path)
  activePane.value = otherPane(pane).id
}

const swapPaneLocations = async () => {
  if (!canPair.value) return
  const leftPath = current.left.path
  const rightPath = current.right.path
  context.value = null
  await Promise.all([loadPane(current.left, rightPath), loadPane(current.right, leftPath)])
}

const transferIcon = (pane: PaneState) => pane.id === 'left' ? 'pi pi-arrow-right' : 'pi pi-arrow-left'
const transferDirection = (pane: PaneState) => pane.id === 'left' ? '→' : '←'

// Refresh only directories changed by this operation. Inactive tabs are
// refreshed on next use so a write does not fan out into background reads.
const staleTabs = new WeakSet<PaneState>()
async function refreshListing(pane: PaneState, selection = pane.selected) {
  const scrollTop = diskList(pane)?.scrollTop ?? pane.scrollTop
  if (!await loadPane(pane, pane.path, false) || unmounted || current[pane.id] !== pane || pane.archive) return false
  const visible = listings[pane.id].value.entries
  pane.selected = new Set(visible.filter(item => selection.has(item.path)).map(item => item.path))
  await diskLists.get(pane.id)?.setScrollPosition(scrollTop)
  return true
}

// Clearing a filter here must not move keyboard focus to the other pane.
function revealNames(pane: PaneState, names: string[]) {
  const query = pane.search.trim().toLowerCase()
  if (!query || names.every(name => name.toLowerCase().includes(query))) return
  pane.search = ''
  pane.searching = false
  pane.scrollTop = 0
  void diskLists.get(pane.id)?.setScrollPosition(0)
}

async function refreshChangedFolders(paths: string[], source: PaneState, selection: Set<string>) {
  if (unmounted) return
  const changed = new Set(paths.map(pathKey))
  const reads: Promise<boolean>[] = []
  for (const group of [tabs.left, tabs.right]) {
    for (const tab of group) {
      if (!changed.has(pathKey(tab.path)) || tab.deferred || tab.error || tab.loading) continue
      if (tab !== current[tab.id] || tab.archive) staleTabs.add(tab)
      else reads.push(refreshListing(tab, tab === source ? selection : tab.selected))
    }
  }
  await Promise.all(reads)
}

type TransferOperation = 'copy' | 'move'
type TransferError = { processed: number; failedName?: string; message: string; canRetry: boolean }
interface TransferRetry {
  operation: TransferOperation
  pane: PaneState
  destination: string
  paths: string[]
}

const retryAvailable = computed(() => {
  const retry = transferFailure.value?.retry
  if (!retry || !transferReady.value || current[retry.pane.id] !== retry.pane) return false
  const peer = otherPane(retry.pane)
  return diskReady(retry.pane) && diskReady(peer) && peer.path === retry.destination
    && retry.pane.selected.size === retry.paths.length && retry.paths.every(path => retry.pane.selected.has(path))
})

function retryTransfer() {
  const retry = transferFailure.value?.retry
  if (!retry || !retryAvailable.value) return
  transferFailure.value = undefined
  void runTransfer(retry.operation, retry.pane)
}

const runTransfer = async (operation: TransferOperation, pane: PaneState, entry?: LocalFileEntry) => {
  const entries = operationEntries(pane, entry)
  if (!entries.length || busy.value || !requireDiskDestination(pane)) return
  const sources = entries.map(item => item.path)
  const target = otherPane(pane)
  const destination = target.path
  const folders = [pane.path, destination]
  const refresh = (processed: number) => {
    if (processed && !unmounted && diskReady(target) && target.path === destination) {
      revealNames(target, entries.slice(0, processed).map(item => item.name))
    }
    return refreshChangedFolders(folders, pane, new Set(sources.slice(processed)))
  }
  const verb = operation === 'copy' ? '复制' : '移动'
  busy.value = true; context.value = null; notice.value = ''
  try {
    const report = await invoke<{processed: number; bytes: number}>(`file_manager_${operation}`, { sources, destination })
    notice.value = `${verb}完成：${report.processed} 项，${formatBytes(report.bytes)}`
    await refresh(sources.length)
  } catch (error) {
    const detail = error as Partial<TransferError> | null
    const message = detail?.message || String(error).replace(/^Error: /, '')
    const processed = detail?.processed ?? 0
    const remaining = sources.slice(processed)
    const title = processed > 0 ? `${verb}中断 · 已完成 ${processed}/${sources.length} 项` : `${verb}未完成（已选 ${sources.length} 项）`
    if (unmounted) return
    await refresh(processed)
    const retry = detail?.canRetry && remaining.length ? { operation, pane, destination, paths: remaining } : undefined
    transferFailure.value = { title, message, failedName: detail?.failedName, retry }
    notice.value = [title, detail?.failedName, message].filter(Boolean).join(' · ')
  } finally { busy.value = false }
}

function selectEditableName(input: HTMLInputElement) {
  const entry = editor.entry
  const lower = input.value.toLowerCase()
  let end = lower.length
  if (editor.type === 'rename' && entry && !entry.isDir) {
    // Keep the entire suffix of an archive such as "项目.tar.gz".
    const suffix = DECOMPRESS_ARCHIVE_EXTENSIONS.reduce((size, ext) =>
      lower.endsWith('.' + ext) ? Math.max(size, ext.length + 1) : size, 0)
    const dot = suffix ? lower.length - suffix : lower.lastIndexOf('.')
    if (dot > 0) end = dot
  }
  input.focus()
  input.setSelectionRange(0, end)
}
watch(editorInput, input => { if (input) selectEditableName(input) }, { flush: 'post' })

const beginEditor = (type: 'rename' | 'mkdir' | 'delete', pane: PaneState, entry?: LocalFileEntry) => {
  if (!diskReady(pane)) return
  context.value = null
  editorError.value = ''
  recycleItems.value = type === 'delete' ? operationEntries(pane, entry) : []
  editor.type = type; editor.pane = pane; editor.entry = entry || null
  editor.value = type === 'rename' ? entry?.name || '' : type === 'mkdir' ? '新建文件夹' : ''
}

const submitEditor = async () => {
  const pane = editor.pane
  if (!pane || busy.value || !diskReady(pane)) return
  editorError.value = ''
  busy.value = true
  try {
    const folder = pane.path
    let output: string | undefined
    if (editor.type === 'rename' && editor.entry) {
      output = editor.value === editor.entry.name ? editor.entry.path
        : await invoke<string>('file_manager_rename', { source: editor.entry.path, newName: editor.value })
    }
    if (editor.type === 'mkdir') output = await invoke<string>('file_manager_create_directory', { parent: folder, name: editor.value })
    if (editor.type === 'delete') {
      const entries = recycleItems.value
      await invoke('file_manager_recycle', { paths: entries.map(item => item.path) })
      notice.value = `已将 ${entries.length} 项移入系统回收站`
    }
    editor.type = ''
    if (output && pane.path === folder) revealNames(pane, [output.split(/[\\/]/).pop() || ''])
    await refreshChangedFolders([folder], pane, new Set(output ? [output] : []))
    if (output && !unmounted && current[pane.id] === pane && pane.selected.has(output)) {
      await diskLists.get(pane.id)?.focusPath(output)
    }
  } catch (error) {
    const reason = String(error).replace(/^Error: /, '')
    editorError.value = editor.type !== 'delete' && /已存在|同名|already exists|os error 183/i.test(reason)
      ? '此名称已被使用，请换一个名称。' : reason
    await nextTick()
    if (editorInput.value) selectEditableName(editorInput.value)
  } finally { busy.value = false }
}

const showProperties = async (pane: PaneState, entry: LocalFileEntry) => {
  context.value = null; properties.value = null; notice.value = ''; busy.value = true
  try { properties.value = await invoke('file_manager_properties', { path: entry.path }) }
  catch {
    notice.value = '无法读取此项目的属性。它可能是系统保护或特殊文件夹，可尝试在 Windows 文件管理器中查看。'
  }
  finally { busy.value = false }
}

const compressToOther = (pane: PaneState, entry?: LocalFileEntry) => {
  if (!requireDiskDestination(pane)) return
  context.value = null
  const destination = otherPane(pane)
  const entries = operationEntries(pane, entry)
  if (!entries.length || !pane.path || !destination.path || pane.loading || destination.loading) return
  emit('compress', entries, destination.path, { source: pane.id, left: rememberPanePosition(current.left), right: rememberPanePosition(current.right) })
}

const extractToOther = (pane: PaneState, entry?: LocalFileEntry) => {
  if (!requireDiskDestination(pane)) return
  const entries = operationEntries(pane, entry).filter(isArchive)
  if (entries.length) emit('extract', entries.map(item => item.path), otherPane(pane).path)
  context.value = null
}

const formatBytes = (bytes: number) => {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']; const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  return `${(bytes / 1024 ** index).toFixed(index ? 1 : 0)} ${units[index]}`
}
const formatDate = (value: any) => {
  if (!value) return '—'
  const date = typeof value === 'number' ? new Date(value) : typeof value === 'string' ? new Date(value) : value.secs_since_epoch ? new Date(value.secs_since_epoch * 1000) : new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString()
}
const icon = (entry: LocalFileEntry) => entry.isDir ? 'pi pi-folder' : isArchive(entry) ? 'pi pi-box' : /\.(jpg|jpeg|png|webp|gif)$/i.test(entry.name) ? 'pi pi-image' : /\.pdf$/i.test(entry.name) ? 'pi pi-file-pdf' : 'pi pi-file'
const chooseArchive = async () => {
  const queued = import.meta.env.VITE_DESKTOP_E2E ? window.__LONG_DECOMPRESS_DESKTOP_E2E__?.takeDesktopDialogSelection() : undefined
  const selected = queued === undefined
    ? await open({ multiple: true, filters: [{ name: '压缩包', extensions: DECOMPRESS_ARCHIVE_PICKER_EXTENSIONS }] })
    : queued
  if (selected) openPackages(activePaneState(), Array.isArray(selected) ? selected : [selected])
}

const activePaneState = () => activePane.value === 'left' ? current.left : current.right
const handleGlobalPointer = () => {
  context.value = null
  for (const pane of [current.left, current.right]) {
    if (pane.locationMenuOpen) cancelPathEditing(pane)
  }
}
const handleKeydown = (event: KeyboardEvent) => {
  const target = event.target
  if (target instanceof Element && target !== document.body && !managerRoot.value?.contains(target)) return
  const isEditable = target instanceof Element && target.matches('input, textarea, select, [contenteditable="true"]')
  if (event.defaultPrevented || isEditable || previewEntry.value || document.querySelector('[role="dialog"], [role="alertdialog"]')) return
  const pane = activePaneState()
  if (pane.archive) return
  if (event.isComposing || event.keyCode === 229) return
  if (!busy.value && !pane.loading && !context.value) {
    const backward = event.altKey && event.key === 'ArrowLeft'
    const forward = event.altKey && event.key === 'ArrowRight'
    const up = !event.altKey && event.key === 'Backspace'
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey && (backward || forward || up)) {
      event.preventDefault()
      if (pane.searching && !forward) closeSearch(pane)
      else if (up) {
        const parent = parentPath(pane.path)
        if (parent && parent !== pane.path) void navigateFolder(pane, parent, true)
      } else navigateHistory(pane, backward ? -1 : 1)
      return
    }
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
    event.preventDefault()
    showSearch(pane)
    return
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
    event.preventDefault()
    selectAll(pane)
  } else if (event.key === 'F5') {
    event.preventDefault()
    void reloadPane(pane)
  } else if (event.key === 'Escape' && context.value) {
    event.preventDefault()
    context.value = null
  } else if (event.key === 'Escape' && pane.searching) {
    event.preventDefault()
    closeSearch(pane)
  } else if (event.key === 'Escape' && pane.selectionMode) {
    event.preventDefault()
    toggleSelectionMode(pane)
  }
}
// Preserve positions only. Directory contents and archive credentials are never cached here.
function snapshotTab(pane: PaneState): BrowserTabPosition {
  if (pane.deferred) return pane.deferred
  const archive = pane.archive
  return {
    ...rememberPanePosition(pane), search: pane.search, searching: pane.searching,
    archive: archive ? {
      path: archive.path,
      options: { zipPasswordEncoding: archive.options?.zipPasswordEncoding, zpaqSnapshot: archive.options?.zpaqSnapshot },
      position: archiveApis.get(pane.uid)?.snapshotPosition?.() ?? archive.position,
    } : undefined,
  }
}
onBeforeUnmount(() => {
  if (unmounted || !current.left.path && !current.left.archive && !current.right.path && !current.right.archive) return
  session.remember({
    active: activePane.value,
    left: tabs.left.map(snapshotTab), right: tabs.right.map(snapshotTab),
    leftIndex: tabs.left.indexOf(current.left), rightIndex: tabs.right.indexOf(current.right),
  })
})
async function restoreTab(tab: PaneState) {
  const saved = tab.deferred
  if (!saved) return
  tab.deferred = undefined
  if (tab.archive) {
    tab.archiveCache = tab.archive
    if (!saved.path) return loadSourceDirectory(tab, tab.archive)
  }
  if (saved.path && await restorePanePosition(tab, saved)) {
    if (saved.selectedPaths.length !== tab.selected.size) notice.value = '部分文件已移动或删除，已取消对应选择。'
  } else if (!unmounted && tab.error) notice.value = '无法重新打开目录，请检查磁盘或网络连接。'
}
function restoreTabs(side: PaneState['id'], positions: BrowserTabPosition[], index: number) {
  tabs[side] = positions.map(saved => {
    const tab = createPane(side)
    tab.path = tab.pathDraft = saved.path
    tab.deferred = saved
    if (saved.archive) tab.archive = { ...saved.archive, id: ++archiveId }
    return tab
  })
  current[side] = tabs[side][index] || tabs[side][0]
  return restoreTab(current[side])
}

onMounted(async () => {
  window.addEventListener('pointerdown', handleGlobalPointer)
  window.addEventListener('keydown', handleKeydown)
  window.addEventListener('keydown', cancelDragOnEscape, true)
  window.addEventListener('pointermove', dragOver)
  window.addEventListener('pointerup', finishDrag)
  window.addEventListener('pointercancel', cancelDrag)
  window.addEventListener('blur', cancelDrag)
  locations.value = await invoke<Location[]>('file_manager_locations').catch(() => [])
  if (unmounted) return
  const defaults = locations.value.filter(item => item.kind === 'drive')
  const first = locations.value.find(item => item.kind === 'home') || defaults[0] || locations.value[0]
  const second = defaults.find(item => item.path !== first?.path) || locations.value.find(item => item.kind === 'known') || first
  const previous = session.take()
  if (previous && (!props.returnRequest || props.archiveRequest)) {
    activePane.value = previous.active
    await Promise.all([restoreTabs('left', previous.left, previous.leftIndex), restoreTabs('right', previous.right, previous.rightIndex)])
  } else if (props.returnRequest && !props.archiveRequest) {
    await restoreCompressionOrigin(props.returnRequest)
  } else {
    if (first && !current.left.archive && !current.left.path) await loadPane(current.left, first.path)
    if (second && !current.right.archive && !current.right.path) await loadPane(current.right, second.path)
  }
  if (unmounted) return
  browserReady = true
  if (props.archiveRequest?.path) openRequestedArchive(props.archiveRequest, !!previous)
  if (import.meta.env.MODE !== 'test') {
    const unlisten = await listen<string[]>('tauri://file-drop', event => { const pane=activePaneState(); if (!pane.archive && event.payload[0]) openPackages(pane,event.payload) })
    if (unmounted) unlisten(); else unlistenDrop=unlisten
  }
})
onUnmounted(() => {
  unmounted = true; unlistenDrop?.()
  for (const pane of [...tabs.left, ...tabs.right]) pane.request++
  window.removeEventListener('pointerdown', handleGlobalPointer)
  window.removeEventListener('keydown', handleKeydown)
  window.removeEventListener('keydown', cancelDragOnEscape, true)
  window.removeEventListener('pointermove', dragOver)
  window.removeEventListener('pointerup', finishDrag)
  window.removeEventListener('pointercancel', cancelDrag)
  window.removeEventListener('blur', cancelDrag)
})

function paneListing(pane: PaneState) {
  const query = pane.search.trim().toLowerCase()
  const entries = query ? pane.entries.filter(entry => entry.name.toLowerCase().includes(query)) : pane.entries
  const folders = entries.filter(entry => entry.isDir).length
  return {
    folders,
    files: entries.length - folders,
    entries: entries.map(entry => ({
      ...entry,
      icon: icon(entry),
      preview: !entry.isDir && !!localPreviewKind(entry.name),
    })),
  }
}
const listings = {
  left: computed(() => paneListing(current.left)),
  right: computed(() => paneListing(current.right)),
}
const activeSelectionCount = computed(() => {const pane=activePane.value==='left'?current.left : current.right;return pane.archive?pane.archiveSelected:pane.selected.size})
</script>

<template>
  <div ref="managerRoot" class="file-manager h-full min-w-0 flex flex-col gap-3 p-responsive p-6" data-testid="dual-pane-file-manager">
    <header class="manager-header shrink-0 flex items-center justify-between gap-4">
      <div><div class="flex items-center gap-2"><h1 class="text-2xl font-black tracking-tight text-content"><span class="wide-title">双栏</span>文件浏览器</h1><HelpHint label="双栏操作说明">在一栏选择，在另一栏复制、移动、压缩或解压。双击打开文件夹或压缩包，点击眼睛预览文件。不覆盖同名文件，删除的文件进入回收站。</HelpHint></div></div>
      <div class="manager-actions"><button v-if="linked" type="button" title="停止同步浏览" @click="linked = false"><i class="pi pi-link"/><span>同步浏览中</span></button><slot name="header-actions"/><button title="打开压缩包" aria-label="打开压缩包" data-testid="file-manager-open-archive" :disabled="activePaneState().archiveBusy" @click="chooseArchive"><i class="pi pi-box"></i><span>打开压缩包</span></button></div>
    </header>
    <main class="pane-grid flex-1 min-h-0">
      <section v-for="pane in [left, right]" :key="pane.id" class="file-pane" :data-file-pane="pane.id" :class="{ active: activePane === pane.id, receiving: dragTarget === pane.id }" @pointerdown="activePane = pane.id; startDrag(pane, $event)" @focusin="activePane = pane.id">
        <div v-if="tabs.left.length > 1 || tabs.right.length > 1" class="pane-tabs" @wheel="scrollTabs">
          <div v-for="tab in tabs[pane.id]" :key="tab.uid" :class="{ current: tab === pane }">
            <button type="button" :title="tab.archive?.path || tab.path" :aria-pressed="tab === pane" @click="activateTab(tab)">
              <i :class="tab.archive ? 'pi pi-box' : 'pi pi-folder'" /><span>{{ tabLabel(tab) }}</span>
            </button>
            <button v-if="tabs[pane.id].length > 1" type="button" :aria-label="'关闭 ' + tabLabel(tab)" :disabled="tab.archiveBusy || pane.archiveBusy || busy" @click="closeTab(tab)"><i class="pi pi-times" /></button>
          </div>
        </div>
        <template v-for="tab in tabs[pane.id]" :key="tab.uid">
          <ArchiveBrowserView v-if="tab.archiveCache" v-show="tab === pane && !!tab.archive" :ref="component=>bindArchiveApi(tab.uid,component)"
            :key="tab.archiveCache.id" embedded :pane-id="tab.id" :locations="locations" :saved-locations="savedLocations"
            :source="tab.archiveCache" :destination="diskReady(otherPane(tab)) ? otherPane(tab).path : ''"
            :active="activePane===tab.id && tab === pane && !!tab.archive" @packages="paths => openPackages(tab, paths)" @leave="leaveArchive(tab)" @navigate-disk="navigateDisk(tab,$event)"
            @pane-state="state=>{tab.archiveBusy=state.busy;tab.archiveSelected=state.selected}" @extracted="refreshDestination(tab,$event)"/>
        </template>
        <template v-if="!pane.archive">
        <FilePaneNavigation :pane-id="pane.id" :path="pane.error || pane.loading ? pane.pathDraft : pane.path" :crumbs="pane.error ? [] : browserBreadcrumbs(pane.path)" :folders="listings[pane.id].value.folders" :files="listings[pane.id].value.files" :locations="locations" :saved="savedLocations" :loading="pane.loading" :selection-mode="pane.selectionMode" :unavailable="!!pane.error" :can-back="pane.historyIndex>0 || !!(pane.error && pane.path && pane.pathDraft !== pane.path)" :can-forward="pane.historyIndex<pane.history.length-1 || canResumeArchive(pane)" :can-up="parentPath(pane.path)!==pane.path" @back="navigateHistory(pane,-1)" @forward="navigateHistory(pane,1)" @up="navigateFolder(pane,parentPath(pane.path),true)" @refresh="reloadPane(pane)" @create="beginEditor('mkdir',pane)" @selection="toggleSelectionMode(pane)" @tools="openBlankContext(pane,$event)" @navigate="path=>{pane.pathDraft=path;submitPath(pane)}" @breadcrumb="index=>loadPane(pane,browserBreadcrumbs(pane.path)[index].path)"/>
        <div v-if="pane.searching" class="pane-search">
          <i class="pi pi-search" />
          <input :data-find="pane.id" placeholder="在当前目录查找" aria-label="在当前目录查找" :value="pane.search"
            @input="filterPane(pane, ($event.target as HTMLInputElement).value)" @keydown="searchKeydown($event, pane)">
          <button type="button" aria-label="定位第一项" title="定位第一项（Enter 或 ↓）" :disabled="pane.loading || !listings[pane.id].value.entries.length" @click="focusFirstMatch(pane)"><i class="pi pi-arrow-down" /></button>
          <button type="button" aria-label="关闭查找" title="关闭查找（Esc）" @click="closeSearch(pane)"><i class="pi pi-times" /></button>
        </div>
        <FilePaneList :key="pane.uid" :ref="component => bindDiskList(pane.id, component)" :entries="pane.loading ? [] : listings[pane.id].value.entries" :filtered="!!pane.search.trim()" @clear-filter="closeSearch(pane)" :selected="pane.selected" :selection-mode="pane.selectionMode" :loading="pane.loading" :error="pane.error ? '无法打开此目录' : ''" @select="(entry,event)=>toggle(pane,entry,event)" @activate="entry=>activate(pane,entry)" @preview="previewLocal" @context="(entry,event)=>entry ? openContext(pane,entry,event) : openBlankContext(pane,event)">
          <template #error>
            <small class="break-all text-muted" :title="pane.pathDraft">{{ pane.error }}</small>
            <div class="flex flex-wrap justify-center gap-2">
              <button v-if="pane.path && pane.path !== pane.pathDraft" type="button" class="rounded-lg border border-subtle px-3 py-2 text-content" :data-testid="'pane-return-'+pane.id" @click="loadPane(pane,pane.path,false)">返回上个目录</button>
              <button type="button" class="rounded-lg bg-primary px-3 py-2 text-white" :data-testid="'pane-retry-'+pane.id" @click="reloadPane(pane)">重试</button>
            </div>
            <button v-if="savedLocations.isBookmarked(pane.pathDraft)" :data-testid="`remove-unavailable-bookmark-${pane.id}`" @click="savedLocations.toggleBookmark(pane.pathDraft)">移除此位置的书签（不删除文件）</button></template>
        </FilePaneList>
        <footer :class="{ hints: !pane.selected.size && !pane.selectionMode }"><span>{{ pane.selected.size ? `已选择 ${pane.selected.size} 项` : pane.selectionMode ? '多选模式 · 单击切换选择 · Esc 退出' : '单击选择 · Ctrl 多选 · 双击打开 · 右键操作' }}</span><button v-if="pane.selectionMode" @click="toggleSelectionMode(pane)">退出多选</button></footer>
        </template>
      </section>
    </main>
    <footer class="transfer-bar shrink-0">
      <span class="active-count">{{ activePane === 'left' ? '左栏' : '右栏' }}已选 <b>{{ activeSelectionCount }}</b> 项</span>
      <button :title="copyLabel" :disabled="!activeSelectionCount || !transferReady"
        @click="copyAcross(activePaneState())"><i class="pi pi-copy"></i><span>{{ copyLabel }}</span></button>
      <button :title="`移动到另一栏 ${transferDirection(activePaneState())}`" :disabled="!activeSelectionCount || !transferReady || !!activePaneState().archive || !!otherPane(activePaneState()).archive" @click="runTransfer('move', activePaneState())"><i :class="transferIcon(activePaneState())"></i><span>移动到另一栏 {{ transferDirection(activePaneState()) }}</span></button>
      <button title="压缩到另一栏" :disabled="!activeSelectionCount || !transferReady || !!activePaneState().archive || !!otherPane(activePaneState()).archive" @click="compressToOther(activePane === 'left' ? left : right)"><i class="pi pi-box"></i><span>压缩到另一栏</span></button>
    </footer>

    <LocalFilePreview v-if="previewEntry" :entry="previewEntry" @close="closeLocalPreview"/>
    <Teleport to="body">
      <section v-if="context" ref="contextPanel" class="file-context" :style="{ left: `${context.x}px`, top: `${context.y}px` }" @pointerdown.stop @contextmenu.prevent>
        <header><i :class="context.entry ? icon(context.entry) : 'pi pi-folder-open'"></i><strong class="truncate">{{ context.entry?.name || context.pane.path }}</strong></header>
        <template v-if="context.entry">
          <button v-if="context.entry.isDir || isArchive(context.entry)" @click="activate(context.pane, context.entry); context = null"><i class="pi pi-folder-open"></i><span>{{ context.entry.isDir ? '在当前栏打开文件夹' : '浏览压缩包' }}</span></button>
          <button v-if="!context.entry.isDir && localPreviewKind(context.entry.name)" data-testid="file-manager-context-preview" @click="previewLocal(context.entry)"><i class="pi pi-eye"/><span>预览文件</span></button>
          <button data-testid="file-manager-open-system" @click="openInSystemManager(context.entry)"><i class="pi pi-external-link"></i><span>{{ context.entry.isDir ? '在文件管理器中打开' : '在文件管理器中定位' }}</span></button>
          <button v-if="context.entry.isDir" data-testid="file-manager-open-folder-other" @click="openInOtherPane(context.pane, context.entry.path)"><i :class="transferIcon(context.pane)"></i><span>在另一栏打开此文件夹 {{ transferDirection(context.pane) }}</span></button>
          <button :disabled="!transferReady || !!otherPane(context.pane).archive" @click="runTransfer('copy', context.pane, context.entry)"><i class="pi pi-copy"></i><span>复制到另一栏 {{ transferDirection(context.pane) }}</span></button>
          <button :disabled="!transferReady || !!otherPane(context.pane).archive" @click="runTransfer('move', context.pane, context.entry)"><i :class="transferIcon(context.pane)"></i><span>移动到另一栏 {{ transferDirection(context.pane) }}</span></button>
          <button :disabled="!transferReady || !!otherPane(context.pane).archive" @click="compressToOther(context.pane, context.entry)"><i class="pi pi-box"></i><span>压缩到另一栏</span></button>
          <button v-if="isArchive(context.entry)" :disabled="!transferReady || !!otherPane(context.pane).archive" @click="extractToOther(context.pane, context.entry)"><i class="pi pi-download"></i><span>解压到另一栏</span></button>
          <div></div>
          <button @click="beginEditor('rename', context.pane, context.entry)"><i class="pi pi-pencil"></i><span>重命名</span></button>
          <button class="danger" @click="beginEditor('delete', context.pane, context.entry)"><i class="pi pi-trash"></i><span>移到回收站</span></button>
          <button @click="showProperties(context.pane, context.entry)"><i class="pi pi-info-circle"></i><span>属性</span></button>
        </template>
        <template v-else>
          <button @click="addTab(context.pane)"><i class="pi pi-plus" />新建标签</button>
          <button @click="showSearch(context.pane)"><i class="pi pi-search" />在当前目录查找<kbd>Ctrl+F</kbd></button>
          <button v-if="!left.archive && !right.archive" :disabled="!linked && !canPair" @click="toggleSync"><i class="pi pi-link" />{{ linked ? '停止同步浏览' : '同步进入同名文件夹' }}</button>
          <button data-testid="file-manager-open-same-other" @click="openInOtherPane(context.pane)"><i :class="transferIcon(context.pane)"></i><span>另一栏打开相同文件夹 {{ transferDirection(context.pane) }}</span></button>
          <button v-if="!left.archive && !right.archive" :disabled="!canPair" title="两个文件夹均可用时才能交换" @click="swapPaneLocations"><i class="pi pi-arrow-right-arrow-left"></i><span>交换左右栏位置</span></button>
          <button @click="loadPane(context.pane, context.pane.path, false); context = null"><i class="pi pi-refresh"></i><span>刷新当前文件夹</span><kbd>F5</kbd></button>
          <button @click="beginEditor('mkdir', context.pane)"><i class="pi pi-plus"></i><span>新建文件夹</span></button>
          <div></div>
          <button @click="selectAll(context.pane)"><i class="pi pi-check-square"></i><span>全选</span><kbd>Ctrl+A</kbd></button>
          <button @click="toggleSelectionMode(context.pane)"><i :class="context.pane.selectionMode ? 'pi pi-times' : 'pi pi-check-square'"></i><span>{{ context.pane.selectionMode ? '退出多选模式' : '进入多选模式' }}</span></button>
        </template>
      </section>

    </Teleport>
    <Modal :visible="!!transferFailure" :title="transferFailure?.title || ''" icon="pi pi-exclamation-triangle" size="sm" @close="transferFailure = undefined">
      <p v-if="transferFailure?.failedName" class="mb-2 break-all font-bold">{{ transferFailure.failedName }}</p>
      <p role="alert" data-testid="transfer-error" class="sheet-confirm-copy break-all">{{ transferFailure?.message }}</p>
      <p v-if="transferFailure && /已存在|同名|already exists|os error 183/i.test(transferFailure.message)" class="text-sm mt-2">请更改文件名，或换一个目标文件夹。</p>
      <template #footer>
        <button :class="retryAvailable ? 'sheet-cancel' : 'sheet-primary'" @click="transferFailure = undefined">返回文件列表</button>
        <button v-if="retryAvailable && transferFailure?.retry" class="sheet-primary" data-testid="transfer-retry" @click="retryTransfer">
          继续{{ transferFailure.retry.operation === 'copy' ? '复制' : '移动' }} {{ transferFailure.retry.paths.length }} 项
        </button>
      </template>
    </Modal>
    <Modal :visible="!!editor.type" @close="!busy && (editor.type = '')" size="sm" :show-close-button="!busy"
      :icon="editor.type === 'rename' ? 'pi pi-pencil' : editor.type === 'mkdir' ? 'pi pi-folder-plus' : 'pi pi-trash'"
      :title="editor.type === 'rename' ? '重命名' : editor.type === 'mkdir' ? '新建文件夹' : `将 ${recycleItems.length} 项移到回收站？`">
      <div v-if="editor.type === 'delete'" class="sheet-confirm-copy">
        <ul class="rounded-lg border border-subtle p-3 mb-3">
          <li v-for="item in recycleItems.slice(0, 4)" :key="item.path" class="break-all" :title="item.path">{{ item.name }}</li>
          <li v-if="recycleItems.length > 4" class="text-muted">另有 {{ recycleItems.length - 4 }} 项</li>
        </ul>
        可以从 Windows 回收站恢复。
      </div>
      <input v-else ref="editorInput" class="sheet-input" aria-label="名称" v-model="editor.value" :readonly="busy"
        :aria-invalid="!!editorError" aria-describedby="file-name-error" autofocus @input="editorError = ''"
        @keydown.enter="!$event.isComposing && $event.keyCode !== 229 && submitEditor()">
      <p v-if="editorError" id="file-name-error" role="alert" class="text-sm mt-2 break-all font-semibold">{{ editorError }}</p>
      <template #footer>
        <button class="sheet-cancel" :disabled="busy" @click="editor.type = ''">取消</button>
        <button :class="editor.type === 'delete' ? 'sheet-danger' : 'sheet-primary'" :disabled="busy" @click="submitEditor">{{ editor.type === 'delete' ? '移到回收站' : '确认' }}</button>
      </template>
    </Modal>
    <Modal :visible="!!properties" @close="properties = null" title="属性" icon="pi pi-info-circle" size="sm">
      <section v-if="properties" class="properties-dialog"><dl><div><dt>名称</dt><dd>{{ properties.name }}</dd></div><div><dt>位置</dt><dd>{{ properties.path }}</dd></div><div><dt>类型</dt><dd>{{ properties.isDir ? '文件夹' : '文件' }}</dd></div><div><dt>大小</dt><dd>{{ formatBytes(properties.bytes) }}（{{ properties.bytes }} 字节）</dd></div><div><dt>内容</dt><dd>{{ properties.files }} 个文件，{{ properties.directories }} 个文件夹</dd></div><div><dt>修改时间</dt><dd>{{ formatDate(Number(properties.modifiedUnixMs)) }}</dd></div></dl></section>
      <template #footer><button class="sheet-primary" @click="properties = null">关闭</button></template>
    </Modal>
  </div>
</template>

<style scoped>
@media(max-height:650px) {
  .file-manager .file-pane>.pane-tabs{padding:2px 6px;gap:4px}
  .file-manager .file-pane>.pane-tabs button{padding:3px 4px;min-height:28px;font-size:.7rem}
  .file-manager .file-pane>.pane-search{padding:1px 8px}
  .file-manager .file-pane>.pane-search input{font-size:.75rem;padding:4px}
  /* A first click must not push the last row under a new footer before the second click. */
  .file-manager .file-pane>footer:not(:has(button)){display:none}
  .file-manager .transfer-bar > .active-count{display:inline;white-space:nowrap;font-size:clamp(12px,.66rem,16px)}
  .file-manager .file-pane>footer:not(.hints){min-height:32px;padding:4px 10px;font-size:clamp(12px,.62rem,16px)}
  .file-manager .file-pane :deep(.file-head){padding-top:.22rem;padding-bottom:.22rem}
}
.file-pane.receiving{outline:2px dashed var(--dynamic-accent);outline-offset:-4px}
.file-context{max-height:calc(100vh - 16px);max-width:calc(100vw - 16px);overflow-y:auto}
.file-context button:disabled { opacity:.5; cursor:not-allowed }
@media(max-width:760px){
  .manager-header .wide-title{display:none}
  .manager-header h1{white-space:nowrap}
  .manager-actions>button{width:2.2rem;padding:0;justify-content:center}
  .manager-actions>button span{display:none}
}
.file-pane :deep(.file-row){user-select:none}
.pane-tabs,.pane-tabs>div,.pane-tabs button,.pane-search{display:flex;align-items:center;gap:.4rem;min-width:0}
.pane-tabs,.pane-search{flex:none;padding:.3rem .55rem;border-bottom:1px solid var(--border-subtle)}
.pane-tabs{overflow-x:auto;scrollbar-width:none}
.pane-tabs::-webkit-scrollbar{display:none}
.pane-tabs button { min-height: 28px }
.pane-tabs>div:only-child { max-width: 100% }
.pane-tabs>div{flex:0 0 auto;max-width:45%;border-radius:.6rem;padding:0 .35rem}
.pane-tabs>div.current{background:color-mix(in srgb,var(--dynamic-accent) 12%,transparent);color:var(--work-ink-accent, var(--dynamic-accent))}
.pane-tabs button,.pane-search button{padding:.35rem .2rem;font-size:.78rem}
.pane-search button { flex: none; min-width: 1.65rem; min-height: 1.65rem; border-radius: .45rem; color: var(--work-ink-accent, var(--text-base)); }
.pane-search button:hover:not(:disabled) { background: var(--work-selected, var(--bg-input)); }
.pane-search button:disabled { opacity: .42; }
@media (max-height: 540px) {
  @container file-pane (max-width: 320px) {
    .file-manager .file-pane > .pane-search { gap:3px; padding:2px 5px; }
    .file-manager .file-pane > .pane-search input { font-size:14px; padding:3px; }
    .pane-search button { padding:0; min-width:28px; min-height:28px; }
    .pane-search i { font-size:15px; }
  }
}
.pane-tabs button+button{flex-shrink:0}
@container file-pane (max-width: 360px) {
  .file-pane > .pane-tabs > div { padding-inline: 3px; gap: 2px; max-width: 47% }
  .file-pane > .pane-tabs > div:only-child { max-width: 100% }
  .file-pane > .pane-tabs > div > button:first-child {min-width: 0}
  .file-pane > .pane-tabs > div:not(:only-child) > button:first-child i {display:none}
  .file-pane > .pane-tabs > div > button { gap: 4px; font-size: clamp(13px,.7rem,16px); padding-inline: 3px }
  .pane-tabs button:first-child > i {font-size:14px}
  .pane-tabs button+button { min-width:24px; justify-content:center }
  .pane-tabs button+button > i {font-size:13px}
}
.pane-tabs span{white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
.pane-search input{flex:1;min-width:0;padding:.3rem;background:transparent;font-size:.85rem}

.manager-header h1 { line-height: 1; }
.file-manager{overflow:hidden}
.status-pill { display:flex; align-items:center; gap:.45rem; padding:.55rem .8rem; border:1px solid var(--border-subtle); border-radius:999px; color:var(--text-muted); background:var(--bg-input); font-size:.66rem; font-weight:800; }
.status-pill i { color:var(--work-ink-accent, var(--dynamic-accent)); }
.manager-actions{display:flex;align-items:center;gap:.55rem}.manager-actions>button{height:2.35rem;padding:0 .75rem;display:flex;align-items:center;gap:.4rem;border-radius:.72rem;background:var(--dynamic-accent);color:var(--accent-ink, white);font-size:.68rem;font-weight:850}
.pane-grid { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); gap:.65rem; }
.file-pane { min-width:0; min-height:0; overflow:hidden; display:flex; flex-direction:column; border:1px solid var(--border-subtle); border-radius:1rem; background:color-mix(in srgb,var(--bg-card) 92%,transparent); box-shadow:0 12px 32px rgb(0 0 0 / .08); }
.file-pane.active { border-color:color-mix(in srgb,var(--dynamic-accent) 58%,var(--border-subtle)); box-shadow:0 0 0 1px color-mix(in srgb,var(--dynamic-accent) 18%,transparent),0 12px 32px rgb(0 0 0 / .1); }
.pane-nav { position:relative;display:flex; align-items:center; gap:.3rem; padding:.55rem; border-bottom:1px solid var(--border-subtle); }.pane-nav>button{width:2.1rem;height:2.1rem;border-radius:.6rem;color:var(--text-muted)}.pane-nav>button:hover:not(:disabled){background:var(--bg-input);color:var(--work-ink-accent, var(--dynamic-accent))}.pane-nav>button:disabled{opacity:.28}.pane-nav>button.selection-mode-button.active{background:color-mix(in srgb,var(--dynamic-accent) 14%,transparent);color:var(--work-ink-accent, var(--dynamic-accent));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--dynamic-accent) 38%,transparent)}
.path-combobox{position:relative;display:flex;min-width:5.5rem;height:2.1rem;flex:1;align-items:center;border:1px solid var(--border-subtle);border-radius:.65rem;background:var(--bg-input);transition:border-color .18s ease,box-shadow .18s ease,background-color .18s ease}.path-combobox:focus-within,.path-combobox.open{border-color:color-mix(in srgb,var(--dynamic-accent) 65%,var(--border-subtle));background:color-mix(in srgb,var(--dynamic-accent) 5%,var(--bg-input));box-shadow:0 0 0 3px color-mix(in srgb,var(--dynamic-accent) 10%,transparent)}.path-combobox-icon{flex:0 0 auto;margin-left:.65rem;color:var(--work-ink-accent, var(--dynamic-accent));font-size:.7rem}.path-combobox input{min-width:0;height:100%;flex:1;border:0;background:transparent;padding:0 .45rem;color:var(--text-content);font-size:.67rem;font-weight:780;outline:none;text-overflow:ellipsis}.path-combobox input::selection{background:color-mix(in srgb,var(--dynamic-accent) 28%,transparent)}.path-combobox .path-combobox-toggle{display:grid;width:2rem;height:100%;flex:0 0 2rem;place-items:center;border-left:1px solid transparent;border-radius:0 .6rem .6rem 0;color:var(--text-muted);font-size:.55rem;transition:color .18s ease,background-color .18s ease}.path-combobox .path-combobox-toggle:hover,.path-combobox .path-combobox-toggle.open{background:color-mix(in srgb,var(--dynamic-accent) 10%,transparent);color:var(--work-ink-accent, var(--dynamic-accent))}.path-combobox .path-combobox-toggle i{transition:transform .18s ease}.path-combobox .path-combobox-toggle.open i{transform:rotate(180deg)}
.location-menu{position:absolute;z-index:30;top:calc(100% + .45rem);left:0;display:grid;width:max(100%,16rem);max-width:min(23rem,calc(100vw - 5rem));max-height:18rem;gap:.18rem;overflow-x:hidden;overflow-y:auto;border:1px solid color-mix(in srgb,var(--dynamic-accent) 25%,var(--border-subtle));border-radius:.8rem;background:color-mix(in srgb,var(--bg-card) 96%,transparent);padding:.4rem;box-shadow:0 18px 45px rgb(0 0 0 / .28);backdrop-filter:blur(18px)}.location-menu-heading{display:flex;align-items:center;justify-content:space-between;gap:.7rem;padding:.4rem .5rem .5rem;color:var(--text-content);font-size:.6rem;font-weight:900}.location-menu-heading small{color:var(--text-muted);font-size:.52rem;font-weight:700}.location-menu>button{display:grid;width:100%;min-height:2.45rem;grid-template-columns:1.5rem minmax(0,1fr) 1rem;align-items:center;gap:.45rem;border-radius:.58rem;padding:.35rem .45rem;color:var(--text-muted);text-align:left;transition:background-color .15s ease,color .15s ease}.location-menu>button:hover,.location-menu>button.selected{background:color-mix(in srgb,var(--dynamic-accent) 10%,transparent);color:var(--work-ink-accent, var(--dynamic-accent))}.location-menu>button>i:first-child{display:grid;width:1.5rem;height:1.5rem;place-items:center;border-radius:.45rem;background:color-mix(in srgb,var(--dynamic-accent) 9%,transparent);color:var(--work-ink-accent, var(--dynamic-accent));font-size:.67rem}.location-menu>button span{display:block;min-width:0}.location-menu strong,.location-menu small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.location-menu strong{color:var(--text-content);font-size:.65rem}.location-menu small{margin-top:.08rem;color:var(--text-muted);font-size:.54rem;font-weight:650}.location-menu .selected-mark{color:var(--work-ink-accent, var(--dynamic-accent));font-size:.58rem}
.path-strip { display:grid; grid-template-columns:auto minmax(0,1fr) auto; align-items:center; gap:.45rem; padding:.42rem .75rem; color:var(--text-muted); font-size:.64rem; border-bottom:1px solid color-mix(in srgb,var(--border-subtle) 70%,transparent); }.path-strip>i{color:var(--work-ink-accent, var(--dynamic-accent))}.path-breadcrumbs{display:flex;min-width:0;align-items:center;gap:.1rem;overflow-x:auto;overflow-y:hidden;scrollbar-width:none}.path-breadcrumbs::-webkit-scrollbar{display:none}.path-breadcrumbs>i{flex:0 0 auto;color:var(--text-muted);font-size:.5rem}.path-breadcrumbs button{flex:0 0 auto;max-width:9rem;overflow:hidden;border-radius:.45rem;padding:.28rem .38rem;color:var(--text-muted);font-size:.63rem;font-weight:800;text-overflow:ellipsis;white-space:nowrap}.path-breadcrumbs button:hover,.path-breadcrumbs button.current{background:color-mix(in srgb,var(--dynamic-accent) 9%,transparent);color:var(--work-ink-accent, var(--dynamic-accent))}
.file-head,.file-row { box-sizing:border-box;display:grid;grid-template-columns:minmax(9rem,1fr) 5rem 8rem;gap:.5rem;align-items:center; }.file-head{padding:.5rem .75rem;border-bottom:1px solid var(--border-subtle);color:var(--text-muted);font-size:.62rem;font-weight:900}.file-list{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden}.file-row{width:100%;padding:.52rem .75rem;border-bottom:1px solid color-mix(in srgb,var(--border-subtle) 55%,transparent);color:var(--text-muted);font-size:.64rem;text-align:left}.file-row>span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.file-row:hover{background:color-mix(in srgb,var(--dynamic-accent) 6%,transparent)}.file-row.selected{background:color-mix(in srgb,var(--dynamic-accent) 13%,transparent);outline:1px solid color-mix(in srgb,var(--dynamic-accent) 48%,transparent);outline-offset:-1px}.file-name{min-width:0;display:flex;align-items:center;gap:.6rem}.file-name>i{width:1.2rem;color:var(--work-ink-accent, var(--dynamic-accent));font-size:1rem}.file-name strong,.file-name small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.file-name strong{color:var(--text-content);font-size:.72rem}.file-name small{margin-top:.12rem;color:var(--text-muted);font-size:.54rem}.pane-empty{height:100%;display:grid;place-items:center;align-content:center;gap:.6rem;color:var(--text-muted);font-size:.7rem}.pane-empty i{font-size:1.6rem;color:var(--work-ink-accent, var(--dynamic-accent))}.pane-empty.error{padding:2rem;text-align:center;color:#ef4444}.file-pane>footer{display:flex;min-height:2rem;align-items:center;justify-content:space-between;gap:.5rem;padding:.4rem .7rem;border-top:1px solid var(--border-subtle);color:var(--text-muted);font-size:.6rem;font-weight:700}.file-pane>footer button{flex:0 0 auto;border-radius:.45rem;background:color-mix(in srgb,var(--dynamic-accent) 10%,transparent);padding:.25rem .45rem;color:var(--work-ink-accent, var(--dynamic-accent));font-weight:850}
.transfer-bar{display:flex;align-items:center;justify-content:flex-end;gap:.5rem}.transfer-bar>span{margin-right:auto;color:var(--text-muted);font-size:.7rem}.transfer-bar b{color:var(--work-ink-accent, var(--dynamic-accent))}.transfer-bar button{height:2.45rem;padding:0 .8rem;border:1px solid var(--border-subtle);border-radius:.72rem;background:var(--bg-input);color:var(--text-content);font-size:.68rem;font-weight:850}.transfer-bar button:hover:not(:disabled){border-color:var(--dynamic-accent);color:var(--work-ink-accent, var(--dynamic-accent))}.transfer-bar button:disabled{opacity:.35}
@media(max-width:900px){.file-manager{overflow:hidden;padding:.65rem;gap:.55rem}.manager-header{gap:.65rem}.manager-header h1{font-size:1.15rem}.manager-header p{margin-top:.2rem;font-size:.6rem}.status-pill{display:none}.pane-grid{grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:minmax(0,1fr);gap:.45rem}.pane-nav{overflow:visible}.pane-nav>button{flex:0 0 1.85rem;width:1.85rem;height:1.85rem}.path-combobox{height:1.85rem}.file-head,.file-row{grid-template-columns:minmax(0,1fr) 3.9rem}.file-head span:last-child,.file-row>span:last-child{display:none}.file-pane>footer span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.transfer-bar{gap:.35rem}.transfer-bar button{height:2.15rem;padding:0 .55rem}}
@media(max-width:620px){.manager-actions>button{width:2.2rem;padding:0;justify-content:center}.manager-actions>button span{display:none}.file-head,.file-row{grid-template-columns:minmax(0,1fr)}.file-head span:nth-child(n+2),.file-row>span:nth-child(n+2){display:none}.path-strip{grid-template-columns:auto minmax(0,1fr)}.path-strip>span{display:none}.transfer-bar>span{display:none}.transfer-bar button{width:2.15rem;padding:0;justify-content:center}.transfer-bar button span{display:none}.transfer-bar button i{font-size:.8rem}.file-pane>footer{padding:.35rem .45rem}.file-pane>footer button{display:none}}
@media(max-width:1100px){.pane-nav{flex-wrap:wrap}.pane-nav>.path-combobox{order:2;flex:1 0 100%;min-width:0}.pane-nav>button{flex-shrink:0}}
@media(min-width:901px) and (max-width:1100px){.file-head,.file-row{grid-template-columns:minmax(0,1fr) 4rem 6rem}}
.file-pane{container:file-pane / inline-size}.file-pane>.archive-pane-browser{flex:1;min-height:0}.file-row{cursor:pointer}.file-row:focus-visible{outline:2px solid var(--dynamic-accent);outline-offset:-2px}.file-preview-trigger{display:grid;place-items:center;flex-shrink:0;width:25px;height:28px;margin-left:auto;border-radius:7px;color:var(--work-ink-accent, var(--dynamic-accent));background:color-mix(in srgb,var(--dynamic-accent) 9%,transparent)}.file-preview-trigger:hover{background:color-mix(in srgb,var(--dynamic-accent) 18%,transparent)}.file-name>.truncate{min-width:0;flex:1}.file-context button:disabled{opacity:.4;cursor:default}
</style>

<style>
.file-context { position:fixed;z-index:1000;width:15rem;padding:.45rem;border:1px solid var(--border-subtle);border-radius:.9rem;background:var(--bg-card);box-shadow:0 18px 55px rgb(0 0 0 / .25); }.file-context header{display:flex;align-items:center;gap:.55rem;padding:.65rem;color:var(--text-content)}.file-context header i{color:var(--work-ink-accent, var(--dynamic-accent))}.file-context button{width:100%;display:flex;align-items:center;gap:.65rem;padding:.62rem .7rem;border-radius:.58rem;color:var(--text-content);font-size:.7rem;font-weight:750;text-align:left}.file-context button:hover{background:color-mix(in srgb,var(--dynamic-accent) 10%,transparent);color:var(--work-ink-accent, var(--dynamic-accent))}.file-context button i{width:1rem}.file-context button span{min-width:0;flex:1}.file-context button kbd{margin-left:auto;color:var(--text-muted);font-size:.56rem}.file-context button.danger{color:#ef4444}.file-context>div{height:1px;margin:.35rem;background:var(--border-subtle)}
.properties-dialog dl{margin-top:.8rem}.properties-dialog dl div{display:grid;grid-template-columns:5rem minmax(0,1fr);gap:.7rem;padding:.5rem 0;border-bottom:1px solid var(--border-subtle);font-size:.7rem}.properties-dialog dt{color:var(--text-muted)}.properties-dialog dd{color:var(--text-content);overflow-wrap:anywhere}
</style>
