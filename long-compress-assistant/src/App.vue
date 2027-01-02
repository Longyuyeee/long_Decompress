<template>
  <div id="app">
    <MainLayout />
    <ToastContainer />
    <UpdateDialog v-if="!isPortable" />
    <ArchiveConversionModal />
    <ZpaqMultipartDialog />
    <ArchiveOpenDialog />
    <ArchiveOpeningReminder v-if="!isPortable" />
    <Modal
      :visible="showExitConfirmation"
      layer="exit"
      :title="appStore.t('exit.confirm.title')"
      :description="appStore.t('exit.confirm.desc').replace('{0}', String(taskStore.activeTaskCount))"
      icon="pi pi-exclamation-triangle"
      size="sm"
      :show-close-button="false"
      :show-footer="true"
      :close-on-backdrop="false"
      :close-on-escape="false"
    >
      <p class="text-sm text-muted leading-relaxed">{{ appStore.t('exit.confirm.warning') }}</p>
      <template #footer>
        <button type="button" class="px-4 py-2.5 rounded-xl bg-input border border-subtle text-muted text-xs font-bold hover:text-content transition-all" @click="showExitConfirmation = false">
          {{ appStore.t('common.cancel') }}
        </button>
        <button type="button" class="px-4 py-2.5 rounded-xl bg-primary/10 border border-primary/30 text-primary text-xs font-bold hover:bg-primary/20 transition-all" @click="continueInBackground">
          {{ appStore.t('exit.confirm.background') }}
        </button>
        <button type="button" :disabled="exitInProgress" class="px-4 py-2.5 rounded-xl bg-red-500 text-white text-xs font-bold hover:bg-red-600 disabled:opacity-60 transition-all flex items-center gap-2" @click="cancelTasksAndExit">
          <i v-if="exitInProgress" class="pi pi-spin pi-spinner"></i>
          {{ appStore.t('exit.confirm.stop_and_exit') }}
        </button>
      </template>
    </Modal>
    <Modal v-if="missingPack" :visible="true" size="sm" title="有文件无法打包"
      icon="pi pi-exclamation-triangle" :close-on-backdrop="false" :show-footer="true" @close="resolvePack('cancel')">
      <div data-testid="missing-pack" class="space-y-3 text-sm">
        <strong>已选 {{ missingPack.total }} 项，{{ missingPack.paths.length }} 项无法读取</strong>
        <ul class="max-h-[32vh] overflow-auto custom-scrollbar rounded-xl bg-input p-3 text-xs">
          <li v-for="path in missingPack.paths" :key="path" class="break-all py-1 select-text">{{ path }}</li>
        </ul>
        <p class="text-muted">请检查文件是否已移动，或所在磁盘是否可用。</p>
      </div>
      <template #footer>
        <div class="flex flex-wrap gap-2 justify-end text-xs font-bold">
          <button class="px-3 py-2" @click="resolvePack('cancel')">取消</button>
          <button v-if="missingPack.total > missingPack.paths.length" data-testid="pack-available"
            class="rounded-xl px-3 py-2 bg-input border border-subtle" @click="resolvePack('available')">只打包可用的 {{ missingPack.total - missingPack.paths.length }} 项</button>
          <button autofocus class="rounded-xl px-3 py-2 bg-primary text-white" data-testid="pack-retry" @click="resolvePack('retry')">重试</button>
        </div>
      </template>
    </Modal>
    <Modal :visible="workflowExitOpen" layer="exit" size="sm" :show-footer="true"
      :title="exitLabel('退出前保存工作流？', 'Save workflow before exiting?')"
      icon="pi pi-sitemap" :close-on-backdrop="false" @update:visible="finishWorkflowExit(false)">
      <p v-if="workflowExitOpen" class="break-all text-sm font-bold" data-testid="exit-workflow-name">{{ workflows.draft.name }}</p>
      <p v-if="workflows.hasTemporaryPassword" class="mt-2 text-xs text-muted">{{ exitLabel('临时密码不会保存。', 'Temporary passwords will not be saved.') }}</p>
      <p v-if="workflowExitError" class="mt-2 text-sm break-words" role="alert">{{ workflowExitError }}</p>
      <template #footer>
        <div class="flex w-full flex-wrap justify-end gap-2 text-xs font-bold">
          <button class="rounded-xl px-3 py-2 text-muted" data-testid="exit-workflow-discard" :disabled="workflows.saving" @click="finishWorkflowExit(true)">{{ exitLabel('放弃修改并退出', 'Discard and exit') }}</button>
          <button autofocus class="rounded-xl px-3 py-2 bg-input border border-subtle" data-testid="exit-workflow-cancel" :disabled="workflows.saving" @click="finishWorkflowExit(false)">{{ exitLabel('取消', 'Cancel') }}</button>
          <button class="rounded-xl px-3 py-2 bg-primary text-white disabled:opacity-60" data-testid="exit-workflow-save" :disabled="workflows.saving || workflows.busy" @click="saveWorkflowAndExit">{{ exitLabel('保存并退出', 'Save and exit') }}</button>
        </div>
      </template>
    </Modal>
  </div>
</template>

<script setup lang="ts">
import { isPortable } from '@/utils/edition'
import ArchiveOpeningReminder from '@/components/settings/ArchiveOpeningReminder.vue'
import ArchiveOpenDialog from '@/components/archive/ArchiveOpenDialog.vue'
import { open } from '@tauri-apps/api/dialog'
import { navigationPathForShortcut } from '@/utils/navigation'
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import MainLayout from '@/components/layouts/MainLayout.vue'
import ToastContainer from '@/components/ui/ToastContainer.vue'
import ZpaqMultipartDialog from '@/components/archive/ZpaqMultipartDialog.vue'
import ArchiveConversionModal from '@/components/compression/ArchiveConversionModal.vue'
import { useArchiveConversionStore } from '@/stores/archiveConversion'
import Modal from '@/components/ui/Modal.vue'
import UpdateDialog from '@/components/update/UpdateDialog.vue'
import { useTaskStore } from '@/stores/task'
import { useCompressionStore } from '@/stores/compression'
import { useWorkflowStore } from '@/stores/workflows'
import { useWorkflowAutomationStore } from '@/stores/workflowAutomation'
import { useZipEditStore } from '@/stores/zipEdit'
import { useWaitingVolumes } from '@/stores/waitingVolumes'
import { usePendingDraftStore } from '@/stores/pendingDrafts'
import { useAppStore } from '@/stores/app'
import { useUIStore } from '@/stores/ui'
import { useUpdateStore } from '@/stores/update'
import { useAccessibility } from '@/composables/useAccessibility'
import { usePageEvent } from '@/composables/usePageEvent'
import { useCompressionProfiles, watchFolderRevision } from '@/composables/useCompressionProfiles'
import { installDesktopE2EBridge } from '@/testing/desktopE2EBridge'
import { appWindow, LogicalPosition, LogicalSize } from '@tauri-apps/api/window'
import { listen } from '@tauri-apps/api/event'
import { invoke } from '@tauri-apps/api/tauri'
import { isChecksumManifest, createContextCompressionEntry, createQuickPackCandidate, createQuickPackPlan, groupContextActions, type ContextAction } from '@/utils/contextActions'
import { buildSafeTemplateDraftSettings, taskTemplateCandidatesToFiles } from '@/utils/taskTemplateDraft'

const router = useRouter()
const taskStore = useTaskStore()
const compressionStore = useCompressionStore()
const pendingDrafts = usePendingDraftStore()
pendingDrafts.initialize()
const workflows=useWorkflowStore()
const workflowAutomation=useWorkflowAutomationStore()
const zipEdit=useZipEditStore()
void zipEdit.initialize()
const appStore = useAppStore()
watch(() => appStore.pendingArchiveBrowserPath, path => {
  if (path) void router.push('/browser')
})
watch(() => appStore.pendingArchiveDiagnosis, request => {
  if (request) void router.push('/integrity')
})
const uiStore = useUIStore()
const updateStore = useUpdateStore()
usePageEvent(() => updateStore.status === 'error' ? updateStore.errorMessage : '', 'error', '软件更新', () => ({
  label: '重新检查', run: () => updateStore.checkForUpdates(true)
}))
usePageEvent(() => workflows.error, 'error', '工作流中心', () => !workflows.plans.length && !workflows.busy ? ({
  label: '重新读取', run: () => workflows.initialize()
}) : undefined)
usePageEvent(() => workflows.saveError, 'error', '工作流记录保存失败')
usePageEvent(() => workflows.notice, 'info', '工作流中心')
usePageEvent(() => workflowAutomation.error, 'error', '工作流自动化', () => ({
  label: '重新观察', run: () => { workflowAutomation.error = ''; return workflowAutomation.tick() }
}))
const taskTemplates = useCompressionProfiles()
const { initAccessibility, setupWatchers, watchSystemPreferences } = useAccessibility()

let saveWindowTimer: any = null
let unlistenResize: any = null
let cleanupSystemWatcher: (() => void) | null = null
let cleanupDesktopE2EBridge: (() => void) | null = null
let contextDrainTimer: ReturnType<typeof setTimeout> | null = null
let contextDrainPromise: Promise<void> | null = null
let contextDrainAgain = false
let watchBatchTimer: ReturnType<typeof setTimeout> | null = null
let watchBatchInterval = 60_000
let draftListenerReady = false
let watchReadGeneration = 0
const templateMonitorOff = ref(false)
const receivingDrafts = ref(false)
const receivingContext = ref(false)
const pageHidden = ref(false)
const trackVisibility = () => { pageHidden.value = document.hidden }

// Always drain persisted drafts at startup. Reconcile periodically only when
// a producer is active, or when the current registration state is unknown.
async function reconcileWatchFolders() {
  templateMonitorOff.value = false
  const generation = ++watchReadGeneration
  if (watchBatchTimer) clearTimeout(watchBatchTimer)
  watchBatchTimer = null
  let reconcile = true
  try {
    const folders = await taskTemplates.listTaskTemplateWatchFolders()
    reconcile = !Array.isArray(folders) || folders.some(folder => folder.status === 'active')
  } catch {
    // A transient startup/database error must not disable future checks.
  }
  if (isUnmounted || generation !== watchReadGeneration) return
  templateMonitorOff.value = !reconcile
  if (reconcile) watchBatchTimer = setTimeout(reconcileWatchFolders, watchBatchInterval)
  void drainWatchFolderBatches()
}
watch(watchFolderRevision, () => {
  if (draftListenerReady) void reconcileWatchFolders()
})
let watchBatchRetryTimer: ReturnType<typeof setTimeout> | null = null
let watchBatchDrainPromise: Promise<void> | null = null
let watchBatchDrainAgain = false
const appUnlisteners: Array<() => void> = []
let isUnmounted = false
const showExitConfirmation = ref(false)
const exitInProgress = ref(false)

type PackChoice = 'cancel' | 'available' | 'retry'
const missingPack = ref<{ total: number; paths: string[]; resolve: (choice: PackChoice) => void }>()
function resolvePack(choice: PackChoice) {
  missingPack.value?.resolve(choice)
  missingPack.value = undefined
}
const workflowExitOpen = ref(false)
const workflowExitError = ref('')
const exitLabel = (zh: string, en: string) => appStore.language === 'en-US' ? en : zh
let workflowExitDecision: ((proceed: boolean) => void) | undefined
function confirmWorkflowExit() {
  if (workflowExitDecision) return false
  if (!workflows.dirty && !workflows.hasTemporaryPassword) return true
  workflowExitError.value = ''
  workflowExitOpen.value = true
  return new Promise<boolean>(resolve => { workflowExitDecision = resolve })
}
function finishWorkflowExit(proceed: boolean) {
  if (workflows.saving) return
  workflowExitOpen.value = false
  workflowExitDecision?.(proceed)
  workflowExitDecision = undefined
}
async function saveWorkflowAndExit() {
  if (!await workflows.savePlan() || workflows.dirty) {
    workflowExitError.value = workflows.error || exitLabel('方案尚未保存，请检查后重试。', 'Check the workflow and try saving again.')
    return
  }
  finishWorkflowExit(true)
}

const continueInBackground = async () => {
  showExitConfirmation.value = false
  await invoke('hide_to_tray')
}

const cancelTasksAndExit = async () => {
  if (exitInProgress.value || !await confirmWorkflowExit()) return
  exitInProgress.value = true
  if(!await zipEdit.flush()){exitInProgress.value=false;appStore.setError(zipEdit.saveError);return}
  const unfinished = taskStore.tasks.filter(
    task => !['completed', 'failed', 'cancelled'].includes(task.status)
  )
  try {
    if (unfinished.some(task => task.conflictResolutionPending)) throw new Error('正在处理同名文件，请稍后再退出。')
    workflowAutomation.prepareExit()
    await workflows.stop()
    pendingDrafts.prepareExit()
    await invoke('cancel_tasks_and_wait', { taskIds: unfinished.map(task => task.id) })
    unfinished.forEach(task => taskStore.updateTaskStatus(task.id, 'cancelled'))
    const saved = await Promise.all(unfinished.map(task => taskStore.waitForHistoryPersistence(task.id)))
    if (saved.includes(false)) throw new Error('有任务历史尚未保存，请重试保存后退出。')
    if (!await workflowAutomation.flush()) throw new Error(workflowAutomation.error)
    if (!await workflows.flush()) throw new Error(workflows.saveError)
    await appStore.flushSettings()
    await invoke('exit_app')
  } catch (error) {
    exitInProgress.value = false
    workflowAutomation.resumeAfterExitFailure()
    pendingDrafts.resumeAfterExitFailure()
    appStore.setError(error instanceof Error ? error.message : String(error))
  }
}

let currentErrorToast: string | undefined
watch(() => appStore.error, message => {
  if (message) currentErrorToast = uiStore.showToast('error', message, 5000)
  else if (currentErrorToast) {
    uiStore.removeToast(currentErrorToast)
    currentErrorToast = undefined
  }
})

watch(() => appStore.successMessage, message => {
  if (message) uiStore.showToast('success', message)
})

watch(
  () => taskStore.activeTaskCount,
  count => { void invoke('set_has_active_tasks', { active: count > 0 }).catch(() => {}) },
  { immediate: true }
)

// A draft or paused task still needs exit confirmation, but neither needs
// a live rendering loop. Running work and automation keep their timers.
watch(
  () => workflows.busy || workflowAutomation.needsPolling || taskStore.tasks.some(
    task => !['pending', 'paused', 'completed', 'failed', 'cancelled'].includes(task.status)
  ),
  active => { void invoke('set_background_activity', { active }).catch(() => {}) },
  { immediate: true }
)

// The native host separately checks actual tray visibility. Keep unknown
// monitor states, workspaces with their own timers and unsaved work awake.
const waitingVolumes = useWaitingVolumes()
const conversion = useArchiveConversionStore()
watch(() => {
  if (!pageHidden.value || !templateMonitorOff.value || receivingContext.value || receivingDrafts.value) return false
  if (!['/decompress', '/compress'].includes(router.currentRoute.value.path)) return false
  return appStore.settingsLoaded && !exitInProgress.value && !showExitConfirmation.value && !workflowExitOpen.value
    && !appStore.pendingArchiveOpenFiles.length && !appStore.pendingContextActions.length
    && !updateStore.busy && !workflowAutomation.needsPolling && !workflowAutomation.polling
    && !workflowAutomation.saving && !workflowAutomation.closing && !workflowAutomation.error
    && !workflows.busy && !workflows.loading && !workflows.saving && !workflows.saveError
    && !taskStore.activeTaskCount && !taskStore.tasks.some(task => task.historySaving || task.historySaveError)
    && !waitingVolumes.groups.length && !waitingVolumes.requestedStarts.length
    && !compressionStore.isCompressing && !compressionStore.autoStartRequested
    && !compressionStore.selectedFiles.length && !compressionStore.groups.length
    && !compressionStore.imageItems.length && !compressionStore.videoItems.length
    && !conversion.busy && !conversion.preparing && !pendingDrafts.busy && !pendingDrafts.saveError
    && !zipEdit.draftCount && !zipEdit.opening && !zipEdit.preparing && !zipEdit.recoveryBusy && !zipEdit.saveError
}, idle => { void invoke('set_tray_idle', { idle }).catch(() => {}) })

watch(() => appStore.settings.autoCheckUpdates, enabled => {
  if (!isPortable) updateStore.scheduleAutoCheck(enabled)
})

const keepAppListener = (unlisten: () => void) => {
  if (isUnmounted) unlisten()
  else appUnlisteners.push(unlisten)
}

const drainWatchFolderBatches = () => {
  if (isUnmounted) return
  if (watchBatchDrainPromise) {
    watchBatchDrainAgain = true
    return watchBatchDrainPromise
  }
  if (watchBatchRetryTimer) {
    clearTimeout(watchBatchRetryTimer)
    watchBatchRetryTimer = null
  }
  receivingDrafts.value = true
  watchBatchDrainPromise = (async () => {
    try {
      const batches = await taskTemplates.listPendingTaskTemplateWatchBatches()
      if (!Array.isArray(batches) || batches.length === 0) return
      let addedFiles = 0
      for (const batch of batches) {
        const profile = await taskTemplates.getProfileById(batch.profileId)
        if (!profile) {
          await taskTemplates.acknowledgeTaskTemplateWatchBatch(batch.id)
          continue
        }
        const result = compressionStore.addTemplateDraft(
          taskTemplateCandidatesToFiles(batch.candidates),
          `${profile.name} · 监控草稿`,
          buildSafeTemplateDraftSettings(profile, batch.candidates),
        )
        await taskTemplates.acknowledgeTaskTemplateWatchBatch(batch.id)
        addedFiles += result?.addedCount || 0
      }
      if (addedFiles > 0) {
        appStore.setSuccess(`监控目录发现 ${addedFiles} 个稳定文件，已加入压缩中心待确认草稿`)
      }
    } catch (error) {
      console.warn('Unable to drain watch-folder draft batches:', error)
      if (!isUnmounted) {
        watchBatchRetryTimer = setTimeout(() => {
          watchBatchRetryTimer = null
          void drainWatchFolderBatches()
        }, 1_500)
      }
    }
  })().finally(() => {
    watchBatchDrainPromise = null
    receivingDrafts.value = watchBatchRetryTimer !== null
    if (watchBatchDrainAgain) {
      watchBatchDrainAgain = false
      void drainWatchFolderBatches()
    }
  })
  return watchBatchDrainPromise
}

// v2 intentionally resets the oversized window state saved by earlier releases.
const WINDOW_STATE_KEY = 'window-state-v2'

const saveWindowState = async () => {
  try {
    const pos = await appWindow.outerPosition()
    const size = await appWindow.outerSize()
    localStorage.setItem(WINDOW_STATE_KEY, JSON.stringify({
      x: pos.x, y: pos.y,
      width: size.width, height: size.height
    }))
  } catch { /* ignore if window not available */ }
}

const restoreWindowState = async () => {
  try {
    const saved = localStorage.getItem(WINDOW_STATE_KEY)
    if (!saved) return
    const { x, y, width, height } = JSON.parse(saved)

    // 严格的屏幕边界验证：确保窗口至少有 100px 可见区域在主屏幕内
    // 获取主屏幕尺寸（简化假设：1920x1080，实际可用 screen API）
    const screenWidth = window.screen.availWidth
    const screenHeight = window.screen.availHeight

    const isValid =
      x >= -100 && y >= -100 &&  // 左上角不能完全超出屏幕
      x < screenWidth && y < screenHeight &&  // 至少有部分可见
      width >= 760 && width <= screenWidth + 100 &&
      height >= 520 && height <= screenHeight + 100

    if (isValid) {
      await appWindow.setPosition(new LogicalPosition(x, y))
      await appWindow.setSize(new LogicalSize(width, height))
    } else {
      // 无效坐标时清除保存的状态，使用默认居中
      localStorage.removeItem(WINDOW_STATE_KEY)
    }
  } catch {
    // 出错时清除可能损坏的状态
    localStorage.removeItem(WINDOW_STATE_KEY)
  }
}

const handleKeydown = (event: KeyboardEvent) => {
  const path = navigationPathForShortcut(event)
  if (!path) return
  event.preventDefault()
  void router.push(path)
}

onMounted(async () => {
  keepAppListener(await listen('exit-drafts-requested',async()=>{
    if (exitInProgress.value || !await confirmWorkflowExit()) return
    pendingDrafts.flush()
    workflowAutomation.prepareExit()
    await workflows.stop()
    if(!await workflowAutomation.flush()){workflowAutomation.resumeAfterExitFailure();appStore.setError(workflowAutomation.error);return}
    if(!await workflows.flush()){workflowAutomation.resumeAfterExitFailure();appStore.setError(workflows.saveError);return}
    if(await zipEdit.flush()) {
      try {
        await appStore.flushSettings()
        await invoke('exit_app')
      }
      catch (error) { workflowAutomation.resumeAfterExitFailure(); appStore.setError(String(error)) }
    }
    else {workflowAutomation.resumeAfterExitFailure();appStore.setError(zipEdit.saveError)}
  }))
  // The portable window may already have received WM_CLOSE during startup.
  if (isPortable) await invoke('portable_close_ready').catch(error => {
    console.warn('Could not drain the startup close request:', error)
  })
  window.addEventListener('keydown', handleKeydown)
  // 初始化可访问性设置
  initAccessibility()
  setupWatchers()
  cleanupSystemWatcher = watchSystemPreferences()
  try {
    await taskStore.initListeners()
  } catch (error) {
    console.warn('Task listeners are unavailable:', error)
  }

  const handleContextAction = async (request: ContextAction) => {
    const files = request.files.filter(file => file && !file.startsWith('%'))
    if (files.length === 0) return
    if (request.action === 'context-system-open') { appStore.enqueueArchiveOpen(files); return }
    if (request.action === 'context-extract-choose') {
      const directory = await open({ directory: true, multiple: false, title: '选择解压文件夹' })
      if (typeof directory === 'string') { appStore.enqueueContextAction({ action: 'context-extract-to', files, outputPath: directory, extractToSubfolder: files.length > 1, openResultFolder: appStore.settings.archiveAfterExtract === 'open-folder' }); void router.push('/decompress') }
      return
    }

    if (request.action === 'context-checksum-create' || request.action === 'context-checksum-verify') {
      const kind = request.action === 'context-checksum-create' ? 'calculate' : 'verify'
      const metadata = await Promise.all(files.map(path => invoke<{ is_dir: boolean }>('get_file_info', { path }).catch(() => null)))
      const accepted = files.filter((path, index) => !metadata[index]?.is_dir && (kind === 'calculate' || isChecksumManifest(path)))
      if (accepted.length) {
        appStore.enqueueExplorerChecksums({ kind, paths: accepted })
        void router.push('/integrity')
      }
      if (accepted.length !== files.length) appStore.setError(kind === 'verify' ? '请选择 SFV、MD5 或 SHA256 清单文件；目录不会递归读取。' : '只带入所选文件；目录不会递归读取，请选择目录内的文件。')
      return
    }

    if (request.action === 'context-repair-archive') {
      appStore.openArchiveForDiagnosis({ path: files[0], paths: files })
      void router.push('/integrity')
      return
    }

    if (request.action === 'context-browse-archive') {
      appStore.openArchiveInBrowser(files[0], {}, files.slice(1))
      void router.push('/browser')
      return
    }

    if (request.action === 'context-convert-archive' || request.action === 'context-reconfigure-archive') {
      useArchiveConversionStore().openFromExplorer(files, request.action === 'context-reconfigure-archive' ? 'reconfigure' : 'convert')
      void router.push('/compress')
      return
    }

    if (request.action.startsWith('context-image-')) {
      const metadata = await Promise.all(files.map(path => invoke<{size:number;is_dir:boolean}>('get_file_info', {path}).catch(() => null)))
      const candidates = files.flatMap((path,index) => metadata[index] ? [createContextCompressionEntry(path,metadata[index])] : [])
      const result = compressionStore.addImageCandidates(candidates)
      if (request.action === 'context-image-webp') result.accepted.forEach(item => { item.settings = { ...compressionStore.imageGlobalSettings, outputFormat: 'webp' } })
      if (request.action === 'context-image-resize') result.accepted.forEach(item => { item.settings = { ...compressionStore.imageGlobalSettings, resizeMode: 'limit' } })
      void router.push({path:'/special-compression',query:{mode:'image'}})
      if (result.rejected.length || candidates.length !== files.length) appStore.setError('部分项目不是可读取的 JPG、PNG 或 WebP 图片，已跳过')
      else uiStore.recordEvent('info', '图片压缩', '已带入图片，确认压缩选项后开始')
      return
    }
    if (request.action === 'context-quick-pack' || request.action.startsWith('context-compress-')) {
      const readEntries = () => Promise.all(files.map(path =>
        invoke<{ size: number; is_dir: boolean }>('get_file_info', { path }).catch(() => null)
      ))
      let metadata = await readEntries()
      let missing = files.filter((_, i) => !metadata[i])
      while (missing.length) {
        if (isUnmounted) return
        const choice = await new Promise<PackChoice>(resolve => {
          missingPack.value = { total: files.length, paths: missing, resolve }
        })
        if (choice === 'cancel') return
        if (choice === 'available') break
        metadata = await readEntries()
        missing = files.filter((_, i) => !metadata[i])
      }
      const entries = files.flatMap((path,index) => metadata[index] ? [createContextCompressionEntry(path,metadata[index])] : [])
      const acceptedCount = entries.length
      if (!acceptedCount) return
      const acceptedPaths = entries.map(entry=>entry.path)
      if (['context-quick-pack','context-compress-zip','context-compress-7z'].includes(request.action)) {
        const plan = createQuickPackPlan(acceptedPaths)
        const format = request.action === 'context-compress-7z' ? '7z' : 'zip'
        let candidate = createQuickPackCandidate(plan, 0, format)
        let available = false
        for (let collisionIndex = 0; collisionIndex < 1000; collisionIndex++) {
          candidate = createQuickPackCandidate(plan, collisionIndex, format)
          if (!await invoke<boolean>('path_exists', { path: candidate.outputPath })) {
            available = true
            break
          }
        }
        if (!available) candidate = createQuickPackCandidate(plan, Date.now(), format)
        compressionStore.addQuickPack(entries, candidate.archiveName, plan.outputDirectory, request.action === 'context-compress-7z' ? '7z' : 'zip')
      } else {
        const plan = createQuickPackPlan(acceptedPaths)
        compressionStore.addExplorerDraft(entries, plan.archiveName, plan.outputDirectory,
          request.action === 'context-compress-encrypted' ? 'encrypted' : request.action === 'context-compress-split' ? 'split' : 'custom')
      }
      if (missing.length) {
        const group = compressionStore.groups[compressionStore.groups.length - 1]
        if (group) group.omittedSources = missing
        uiStore.recordEvent('warning', '压缩中心', '按选择只打包 ' + acceptedCount + ' 项，已跳过 ' + missing.length + ' 项：' + missing.join('、'))
      }
      void router.push('/compress')
      // Quick packs start immediately and report the final result once.
      if (!['context-quick-pack','context-compress-zip','context-compress-7z'].includes(request.action)) {
        uiStore.recordEvent('info', appStore.t('nav.compress'), request.action === 'context-compress-encrypted' ? `已添加 ${acceptedCount} 项，请填写密码后开始`
        : request.action === 'context-compress-split' ? `已添加 ${acceptedCount} 项，请确认分卷大小后开始`
        : appStore.t('compress.context_menu_custom').replace('{0}', String(acceptedCount)))
      }
      return
    }

    appStore.enqueueContextAction({ ...request, files })
    void router.push('/decompress')
  }
  if (!isPortable) {
    await updateStore.initialize()
    updateStore.scheduleAutoCheck(appStore.settings.autoCheckUpdates)
  }

  try {
    const unlisten = await listen('exit-confirmation-requested', () => {
      showExitConfirmation.value = true
    })
    keepAppListener(unlisten)
  } catch (error) {
    console.warn('Exit confirmation listener is unavailable:', error)
  }

  try {
    const unlisten = await listen<string>('tray-navigate', event => {
      if (event.payload === '/decompress' || event.payload === '/compress') {
        void router.push(event.payload)
      }
    })
    keepAppListener(unlisten)
  } catch (error) {
    console.warn('Tray navigation listener is unavailable:', error)
  }

  const drainContextActions = () => {
    if (contextDrainPromise) return contextDrainPromise
    receivingContext.value = true
    contextDrainPromise = (async () => {
      try {
        const actions = groupContextActions(await invoke<ContextAction[]>('take_pending_context_actions'))
        if (actions.some(action => action.action === 'context-quick-pack')) {
          compressionStore.prepareQuickPacks()
        }
        for (const action of actions) {
          await handleContextAction(action)
        }
      } catch (error) {
        console.warn('Unable to read context menu actions:', error)
      }
    })().finally(() => {
      contextDrainPromise = null
      receivingContext.value = contextDrainAgain
      if (contextDrainAgain) {
        contextDrainAgain = false
        scheduleContextDrain()
      }
    })
    return contextDrainPromise
  }

  const scheduleContextDrain = () => {
    receivingContext.value = true
    if (contextDrainPromise) {
      contextDrainAgain = true
      return
    }
    if (contextDrainTimer) clearTimeout(contextDrainTimer)
    contextDrainTimer = setTimeout(() => {
      contextDrainTimer = null
      void drainContextActions()
    }, 150)
  }

  try {
    const unlisten = await listen('context-actions-available', scheduleContextDrain)
    keepAppListener(unlisten)
    await drainContextActions()
  } catch (error) {
    console.warn('Context menu listener is unavailable:', error)
  }

  await restoreWindowState()
  // 请求浏览器通知权限（后台任务完成时通知用户）
  // 使用 Tauri 原生窗口 resize 事件（避免 zoom 触发的 resize 循环）
  try {
    const unlisten = await appWindow.onResized(() => {
      if (saveWindowTimer) clearTimeout(saveWindowTimer)
      saveWindowTimer = setTimeout(saveWindowState, 1000)
    })
    if (isUnmounted) unlisten()
    else unlistenResize = unlisten
  } catch (error) {
    console.warn('Window resize listener is unavailable:', error)
  }

  let listening = false
  try {
    keepAppListener(await listen('workflow-directory-changed', () => workflowAutomation.directoryChanged()))
    listening = true
  } catch (error) {
    console.warn('Workflow directory listener is unavailable:', error)
  }
  if (isUnmounted) return
  workflowAutomation.begin(listening)
  try {
    keepAppListener(await listen('watch-folder-batches-ready', () => {
      void drainWatchFolderBatches()
    }))
  } catch (error) {
    console.warn('Watch-folder draft listener is unavailable:', error)
    watchBatchInterval = 1_500
  }
  if (isUnmounted) return
  document.addEventListener('visibilitychange', trackVisibility)
  trackVisibility()
  draftListenerReady = true
  void reconcileWatchFolders()

  // Expose the desktop test bridge only after native event listeners are ready.
  // This is the application-readiness boundary for desktop lifecycle assertions.
  if (import.meta.env.VITE_DESKTOP_E2E === '1') {
    cleanupDesktopE2EBridge = installDesktopE2EBridge()
  }
})

onUnmounted(() => {
  document.removeEventListener('visibilitychange', trackVisibility)
  if (pageHidden.value) void invoke('set_tray_idle', { idle: false }).catch(() => {})
  pendingDrafts.dispose()
  workflowAutomation.dispose()
  zipEdit.dispose()
  resolvePack("cancel")
  isUnmounted = true
  window.removeEventListener('keydown', handleKeydown)
  if (saveWindowTimer) clearTimeout(saveWindowTimer)
  if (contextDrainTimer) clearTimeout(contextDrainTimer)
  if (watchBatchTimer) clearTimeout(watchBatchTimer)
  if (watchBatchRetryTimer) clearTimeout(watchBatchRetryTimer)
  if (unlistenResize) unlistenResize()
  if (cleanupSystemWatcher) cleanupSystemWatcher()
  cleanupDesktopE2EBridge?.()
  appUnlisteners.forEach(unlisten => unlisten())
  updateStore.cleanup()
  saveWindowState()
})
</script>

<style>
#app {
  font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
  -webkit-font-smoothing: antialiased;
  transform-origin: top left;
}
</style>
