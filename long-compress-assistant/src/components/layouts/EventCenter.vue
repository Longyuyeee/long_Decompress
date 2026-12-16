<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, useId, watch } from 'vue'
import { useRouter } from 'vue-router'
import Modal from '@/components/ui/Modal.vue'
import PendingDraftRecovery from '@/components/tasks/PendingDraftRecovery.vue'
import ZipEditRecoveryNotice from '@/components/archive/ZipEditRecoveryNotice.vue'
import { useDecompressionBatchStore } from '@/stores/decompressionBatch'
import { useWaitingVolumes } from '@/stores/waitingVolumes'
import { invoke } from '@tauri-apps/api/tauri'
import { parentDirectory } from '@/utils/resultLocation'
import { usePendingDraftStore } from '@/stores/pendingDrafts'
import { useZipEditStore } from '@/stores/zipEdit'
import { useArchiveRecoveryStore } from '@/composables/useArchiveRecoveryBatch'
import { useUIStore, type Notification } from '@/stores/ui'

const ui = useUIStore()
const batch = useDecompressionBatchStore()
const waiting = useWaitingVolumes()
const waitingVisible = ref(false)
const pending = usePendingDraftStore()
const zipEdit = useZipEditStore()
const archive = useArchiveRecoveryStore()
const router = useRouter()
const visible = ref(false)
const trigger = ref<HTMLButtonElement>()
const popover = ref<HTMLElement>()
const pendingTab = ref<HTMLButtonElement>()
const messagesTab = ref<HTMLButtonElement>()
const detailBack = ref<HTMLButtonElement>()
const popoverId = useId()
const tab = ref<'pending' | 'messages'>('pending')
const pendingVisible = ref(false)
const archiveVisible = ref(false)
const archiveDiscard = ref(false)
const selectedId = ref('')

async function openFailures() {
  const ids = new Set(batch.retryableIds)
  await router.push({ name: 'Decompress' })
  if (router.currentRoute.value.name === 'Decompress') {
    batch.requestedRetries = batch.retryableIds.filter(id => ids.has(id))
  }
}

async function recheck(key: string) {
  const result = await waiting.check(key)
  if (!result) return
  if (!waiting.groups.length) waitingVisible.value = false
  ui.recordEvent('success', '分卷已补齐', result.existing ? '原任务已在队列中。' : '已加入解压队列。')
  if (result.start) {
    await router.push({ name: 'Decompress' })
    if (router.currentRoute.value.name === 'Decompress') waiting.requestedStarts = [...waiting.requestedStarts, result.id]
  }
}
async function openVolumeFolder(source: string) {
  try { await invoke('open_folder_in_explorer', { path: parentDirectory(source) }) }
  catch { ui.recordEvent('warning', '等待补卷', '无法打开来源目录。') }
}
const recoveryEntries = computed(() => [
  {
    id: 'event-waiting-volumes',
    title: '等待补卷',
    description: waiting.groups.length ? waiting.groups.length + ' 组 · 补齐后重新检查' : '',
    icon: 'pi-folder-open',
    open: () => { waitingVisible.value = true }
  },
  {
    id: 'event-retry-extractions',
    title: '解压失败',
    description: batch.retryableIds.length ? batch.retryableIds.length + ' 项可重新处理' : '',
    icon: 'pi-replay',
    open: openFailures
  },
  {
    id: 'pending-draft-recovery-open',
    title: '待处理任务',
    description: pending.count ? `${pending.count} 项待恢复` : pending.saveError,
    icon: 'pi-history',
    open: () => { pendingVisible.value = true }
  },
  {
    id: 'zip-edit-recovery-open',
    title: 'ZIP 编辑草稿',
    description: zipEdit.draftCount ? `${zipEdit.draftCount} 份待另存` : zipEdit.saveError,
    icon: 'pi-file-edit',
    open: () => { zipEdit.recoveryVisible = true }
  },
  {
    id: 'archive-recovery-open',
    title: '检查修复工作区',
    description: archive.recoveryCount ? `${archive.recoveryCount} 组待恢复` : archive.saveError,
    icon: 'pi-shield',
    open: () => { archiveDiscard.value = false; archiveVisible.value = true }
  }
].filter(entry => entry.description))
const count = computed(() => ui.unreadNotifications + recoveryEntries.value.length)
const selected = computed(() => ui.notifications.find(event => event.id === selectedId.value))
const icons: Record<Notification['type'], string> = {
  info: 'pi-info-circle', success: 'pi-check-circle', warning: 'pi-exclamation-triangle', error: 'pi-times-circle'
}
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' })

function closeCenter(restoreFocus = false) {
  visible.value = false
  if (restoreFocus) trigger.value?.focus({ preventScroll: true })
}

function focusTab() {
  const active = tab.value === 'pending' ? pendingTab.value : messagesTab.value
  active?.focus({ preventScroll: true })
}

async function toggleCenter(event: MouseEvent) {
  if (visible.value) {
    closeCenter(true)
    return
  }
  selectedId.value = ''
  tab.value = !recoveryEntries.value.length && ui.notifications.length ? 'messages' : 'pending'
  visible.value = true
  if (event.detail === 0) {
    await nextTick()
    if (visible.value) focusTab()
  }
}

async function selectEvent(event: Notification) {
  selectedId.value = event.id
  ui.markNotificationAsRead(event.id)
  await nextTick()
  detailBack.value?.focus({ preventScroll: true })
}

async function backToMessages() {
  selectedId.value = ''
  await nextTick()
  focusTab()
}

function onTabKey(event: KeyboardEvent) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  event.preventDefault()
  if (event.key === 'Home') tab.value = 'pending'
  else if (event.key === 'End') tab.value = 'messages'
  else tab.value = tab.value === 'pending' ? 'messages' : 'pending'
  focusTab()
}

function onOutside(event: Event) {
  if (!visible.value) return
  const target = event.target as Node | null
  if (!trigger.value?.contains(target) && !popover.value?.contains(target)) closeCenter()
}

function onEscape(event: KeyboardEvent) {
  if (!visible.value || event.defaultPrevented || event.key !== 'Escape') return
  event.preventDefault()
  closeCenter(true)
}

onMounted(() => {
  document.addEventListener('pointerdown', onOutside, true)
  document.addEventListener('focusin', onOutside)
  document.addEventListener('keydown', onEscape)
})
onUnmounted(() => {
  document.removeEventListener('pointerdown', onOutside, true)
  document.removeEventListener('focusin', onOutside)
  document.removeEventListener('keydown', onEscape)
})
watch(() => router.currentRoute.value.fullPath, () => closeCenter())

async function openRecovery(open: () => void) {
  if (!visible.value) return
  closeCenter(true)
  await nextTick()
  open()
}

async function runEventAction() {
  const event = selected.value
  if (!visible.value || !event?.action) return
  closeCenter(true)
  await nextTick()
  try { await event.action.run() }
  catch (error) { ui.recordEvent('error', event.title, String(error)) }
}

async function restoreArchive() {
  if (!archive.recoveryCount || archive.busy || archive.preparing) return
  archiveVisible.value = false
  await router.push({ name: 'FileIntegrity' })
  archive.restoreRequested = true
}

function discardArchive() {
  archive.discardPrevious()
  archiveVisible.value = false
}
</script>

<template>
  <button
    ref="trigger"
    type="button"
    class="event-trigger"
    :aria-label="count ? `事件中心（${count} 条待处理或未读）` : '事件中心'"
    title="事件中心"
    aria-haspopup="dialog"
    :aria-expanded="visible"
    :aria-controls="visible ? popoverId : undefined"
    data-testid="event-center-open"
    @mousedown.stop
    @click="toggleCenter"
  >
    <i class="pi pi-bell text-xs" aria-hidden="true"></i>
    <span class="event-trigger-label">事件中心</span>
    <span v-if="count" class="event-count" aria-hidden="true" data-testid="event-center-count">{{ count }}</span>
  </button>

  <Transition name="event-drop">
    <section
      v-if="visible"
      :id="popoverId"
      ref="popover"
      class="event-popover"
      role="dialog"
      :aria-labelledby="`${popoverId}-title`"
      data-testid="event-center-popover"
      @mousedown.stop
    >
      <header class="event-header">
        <h2 :id="`${popoverId}-title`">事件中心</h2>
      </header>

      <div v-if="selected" class="event-detail" data-testid="event-center-detail">
        <button ref="detailBack" type="button" class="event-link" @click="backToMessages"><i class="pi pi-arrow-left" aria-hidden="true"></i> 返回消息</button>
        <h3 class="flex items-center gap-2 text-sm font-bold"><i :class="['pi', icons[selected.type], 'text-primary']" aria-hidden="true"></i>{{ selected.title }}</h3>
        <p class="whitespace-pre-wrap text-xs leading-relaxed text-muted [overflow-wrap:anywhere]">{{ selected.message }}</p>
        <button v-if="selected.action" type="button" class="event-primary" @click="runEventAction">{{ selected.action.label }}</button>
      </div>

      <div v-else class="event-list" data-testid="event-center-list">
        <div class="event-tabs" role="tablist" aria-label="事件分类" @keydown="onTabKey">
          <button
            :id="`${popoverId}-pending-tab`"
            ref="pendingTab"
            type="button"
            role="tab"
            :aria-selected="tab === 'pending'"
            :aria-controls="`${popoverId}-pending`"
            :tabindex="tab === 'pending' ? 0 : -1"
            data-testid="event-center-pending-tab"
            @click="tab = 'pending'"
          >
            待处理 <span v-if="recoveryEntries.length" class="event-count">{{ recoveryEntries.length }}</span>
          </button>
          <button
            :id="`${popoverId}-messages-tab`"
            ref="messagesTab"
            type="button"
            role="tab"
            :aria-selected="tab === 'messages'"
            :aria-controls="`${popoverId}-messages`"
            :tabindex="tab === 'messages' ? 0 : -1"
            data-testid="event-center-messages-tab"
            @click="tab = 'messages'"
          >
            消息 <span v-if="ui.unreadNotifications" class="event-count" :aria-label="`${ui.unreadNotifications} 条未读`">{{ ui.unreadNotifications }}</span>
          </button>
        </div>
        <div v-show="tab === 'pending'" :id="`${popoverId}-pending`" class="event-list-body" role="tabpanel" :aria-labelledby="`${popoverId}-pending-tab`">
          <ul v-if="recoveryEntries.length">
            <li v-for="entry in recoveryEntries" :key="entry.id">
              <button type="button" class="event-row" :data-testid="entry.id" @click="openRecovery(entry.open)">
                <i :class="['event-icon pi', entry.icon]" aria-hidden="true"></i>
                <span class="min-w-0 flex-1">
                  <strong class="event-row-title">{{ entry.title }}</strong>
                  <span class="event-row-caption">{{ entry.description }}</span>
                </span>
                <i class="pi pi-chevron-right event-chevron" aria-hidden="true"></i>
              </button>
            </li>
          </ul>
          <p v-else class="event-empty">暂无待处理事项</p>
        </div>
        <div v-show="tab === 'messages'" :id="`${popoverId}-messages`" class="event-list-body" role="tabpanel" :aria-labelledby="`${popoverId}-messages-tab`">
          <div v-if="ui.unreadNotifications" class="event-read-all">
            <button class="event-link" type="button" @click="ui.markAllNotificationsAsRead(); focusTab()">全部标为已读</button>
          </div>
          <ul v-if="ui.notifications.length && tab === 'messages'">
            <li v-for="event in ui.notifications" :key="event.id">
              <button type="button" class="event-row" data-testid="event-center-message" @click="selectEvent(event)">
                <i :class="['event-icon pi', icons[event.type]]" aria-hidden="true"></i>
                <span class="min-w-0 flex-1">
                  <strong class="event-row-title">
                    {{ event.title }}
                    <span v-if="!event.read" class="event-unread" aria-label="未读"></span>
                  </strong>
                  <span class="event-row-caption truncate">{{ event.message }}</span>
                </span>
                <time v-if="Number.isFinite(event.timestamp.getTime())" class="shrink-0 text-[10px] text-muted tabular-nums">{{ timeFormat.format(event.timestamp) }}</time>
              </button>
            </li>
          </ul>
          <p v-else-if="!ui.notifications.length" class="event-empty">暂无消息</p>
        </div>
      </div>
    </section>
  </Transition>

  <PendingDraftRecovery v-model:visible="pendingVisible" />
  <Modal v-if="waitingVisible" v-model:visible="waitingVisible" title="等待补卷" icon="pi pi-folder-open" size="md" :show-footer="false">
    <div class="grid gap-3 text-sm text-content">
      <article v-for="row in waiting.groups" :key="row.key" class="grid min-w-0 gap-2 rounded-xl border border-subtle p-3">
        <strong class="break-all">{{ row.name }}</strong>
        <span class="break-all text-xs text-muted">输出到 {{ row.outputPath }}</span>
        <div v-if="row.missing.length" class="max-h-24 overflow-y-auto break-all text-xs text-amber-500">
          <div v-for="part in row.missing" :key="part">缺少 {{ part }}</div>
        </div>
        <label class="text-xs"><input type="checkbox" v-model="row.autoStart" :disabled="row.busy"> 检查通过后直接开始解压</label>
        <p v-if="row.error" role="alert" class="text-xs text-red-500">{{ row.error }}</p>
        <div class="flex flex-wrap items-center gap-3 text-xs font-bold">
          <button type="button" class="text-muted" @click="waiting.remove(row.key); if (!waiting.groups.length) waitingVisible = false">移除</button>
          <button type="button" class="ml-auto text-primary" @click="openVolumeFolder(row.source)">打开目录</button>
          <button type="button" class="rounded-lg bg-primary px-3 py-2 text-white" :disabled="row.busy" @click="recheck(row.key)">
            {{ row.busy ? '检查中…' : '重新检查' }}
          </button>
        </div>
      </article>
    </div>
  </Modal>
  <ZipEditRecoveryNotice />
  <Modal
    v-model:visible="archiveVisible"
    :title="archiveDiscard ? '丢弃上次检查修复记录？' : '检查修复工作区'"
    icon="pi pi-shield"
    cancel-text="关闭检查修复记录"
    :close-on-backdrop="!archiveDiscard"
  >
    <div class="space-y-2 text-sm text-muted" data-testid="archive-recovery-resume">
      <p v-if="archiveDiscard">已生成的文件和原压缩包会保留。</p>
      <p v-else-if="archive.recoveryCount">上次还有 {{ archive.recoveryCount }} 组检查修复记录。</p>
      <p v-if="archive.saveError" class="text-red-500" role="alert">{{ archive.saveError }}</p>
    </div>
    <template #footer>
      <template v-if="archiveDiscard">
        <button type="button" class="event-secondary" @click="archiveDiscard = false">返回</button>
        <button type="button" class="event-secondary text-red-500" :disabled="archive.busy || archive.preparing" @click="discardArchive">确认丢弃</button>
      </template>
      <template v-else>
        <button type="button" class="event-secondary" :disabled="archive.busy || archive.preparing" data-testid="archive-recovery-discard" @click="archiveDiscard = true">丢弃上次记录</button>
        <button v-if="archive.recoveryCount" type="button" class="event-primary" :disabled="archive.busy || archive.preparing" data-testid="archive-recovery-restore" @click="restoreArchive">恢复工作区</button>
      </template>
    </template>
  </Modal>
</template>

<style scoped>
.event-trigger {
  @apply relative inline-flex h-full shrink-0 items-center gap-1.5 px-3 text-muted;
  transition: background-color .15s ease, color .15s ease;
}
.event-trigger:hover,
.event-trigger[aria-expanded='true'] {
  color: var(--dynamic-accent);
  background: color-mix(in srgb, var(--dynamic-accent) 8%, transparent);
}
.event-trigger-label { font-size: .6875rem; font-weight: 700; white-space: nowrap; }
.event-count {
  display: inline-grid;
  place-items: center;
  min-width: 1rem;
  padding: 0 .28rem;
  border-radius: 999px;
  background: color-mix(in srgb, var(--dynamic-accent) 16%, transparent);
  color: var(--dynamic-accent);
  font-size: .625rem;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  line-height: 1rem;
}
.event-popover,
.event-trigger[aria-expanded='true']::after {
  --event-border: color-mix(in srgb, var(--dynamic-accent) 26%, var(--border-subtle));
  background: var(--bg-modal);
  border: 1px solid var(--event-border);
}
.event-trigger[aria-expanded='true']::after {
  content: '';
  position: absolute;
  z-index: 2;
  inset-inline-start: 1.1rem;
  inset-block-end: -.62rem;
  width: .52rem;
  height: .52rem;
  border-width: 1px 0 0 1px;
  transform: rotate(45deg);
  pointer-events: none;
}
.event-popover {
  --event-width: 21rem;
  transform-origin: top right;
  position: absolute;
  z-index: 1;
  inset-block-start: calc(100% + .35rem);
  inset-inline-end: clamp(.75rem, 100% - var(--event-width) - .75rem, var(--event-controls-width, 9rem));
  width: min(var(--event-width), calc(100% - 1.5rem));
  max-height: min(26rem, calc(100vh - 3rem));
  max-height: min(26rem, calc(100dvh - 3rem));
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: .85rem;
  box-shadow: 0 12px 30px rgb(0 0 0 / .28), 0 3px 9px rgb(0 0 0 / .12);
  color: var(--text-content);
  user-select: text;
}
.event-header {
  flex: 0 0 auto;
  padding: .85rem .95rem .35rem;
}
.event-header h2 { font-size: .9rem; font-weight: 800; line-height: 1.35; }
.event-list { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; }
.event-tabs {
  display: flex;
  flex: 0 0 auto;
  gap: .65rem;
  padding-inline: .9rem;
  border-bottom: 1px solid var(--border-subtle);
}
.event-tabs > button {
  display: inline-flex;
  align-items: center;
  gap: .35rem;
  padding: .45rem .3rem .4rem;
  margin-bottom: -1px;
  border-bottom: 2px solid transparent;
  color: var(--text-muted);
  font-size: .75rem;
  font-weight: 700;
}
.event-tabs > button:hover,
.event-tabs > button[aria-selected='true'] { color: var(--dynamic-accent); }
.event-tabs > button[aria-selected='true'] { border-color: var(--dynamic-accent); }
.event-list-body,
.event-detail {
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--text-muted) 45%, transparent) transparent;
}
.event-list-body { padding: .3rem .65rem; }
.event-list-body li + li { border-top: 1px solid var(--border-subtle); }
.event-row {
  @apply flex w-full min-w-0 items-center gap-2.5 text-left text-content transition-colors;
  min-height: 3.25rem;
  padding: .55rem .35rem;
  border-radius: .4rem;
}
.event-row:hover { background: color-mix(in srgb, var(--dynamic-accent) 8%, transparent); }
.event-row-title { display: flex; align-items: center; gap: .4rem; font-size: .75rem; font-weight: 750; overflow-wrap: anywhere; }
.event-row-caption { display: block; margin-top: .15rem; color: var(--text-muted); font-size: .69rem; line-height: 1.35; }
.event-row-caption:not(.truncate) { overflow-wrap: anywhere; }
.event-icon {
  @apply grid h-7 w-7 shrink-0 place-items-center rounded-md text-sm text-primary;
}
.event-unread { width: .35rem; height: .35rem; flex: 0 0 auto; border-radius: 100%; background: var(--dynamic-accent); }
.event-chevron { flex-shrink: 0; color: var(--text-muted); font-size: .6rem; }
.event-read-all { display: flex; justify-content: flex-end; padding: .1rem .3rem; }
.event-empty { padding: 1.3rem .5rem; color: var(--text-muted); text-align: center; font-size: .75rem; }
.event-detail { display: grid; gap: .65rem; justify-items: start; padding: .4rem .95rem .95rem; }
.event-detail h3 { overflow-wrap: anywhere; }
.event-link {
  @apply rounded-md py-1 text-xs font-semibold text-primary hover:underline;
}
.event-primary,
.event-secondary {
  @apply rounded-xl px-4 py-2.5 text-xs font-bold disabled:opacity-50;
}
.event-primary { @apply bg-primary text-white; }
.event-secondary { @apply border border-subtle bg-input text-muted hover:text-content; }
.event-drop-enter-active { transition: opacity 155ms, transform 185ms var(--workspace-ease); }
.event-drop-leave-active { transition: opacity 140ms, transform 140ms ease-in; }
.event-drop-leave-active { pointer-events: none; }
.event-drop-enter-from,
.event-drop-leave-to { opacity: 0; transform: translateY(-5px); }
:global(body:has(.event-trigger[aria-expanded='true']) .toast-stack) { visibility: hidden; }
@media (prefers-reduced-motion: reduce) {
  .event-drop-enter-active, .event-drop-leave-active { transition: none; }
}
@media (max-width: 520px) {
  .event-trigger-label { display: none; }
  .event-popover { --event-width: 18rem; }
}
</style>
