import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import App from '../App.vue'
import { useCompressionProfiles } from '@/composables/useCompressionProfiles'
import { useWorkflowStore } from '@/stores/workflows'
import { useWorkflowAutomationStore } from '@/stores/workflowAutomation'
import { useAppStore } from '@/stores/app'
import { useCompressionStore } from '@/stores/compression'
import { useTaskStore } from '@/stores/task'
import { useUpdateStore } from '@/stores/update'
import { useWaitingVolumes } from '@/stores/waitingVolumes'
import { useUIStore } from '@/stores/ui'

const mocks = vi.hoisted(() => {
  const listeners = new Map<string, (event: any) => void>()
  return {
    listeners,
    invoke: vi.fn(),
    listen: vi.fn(async (event: string, callback: (payload: any) => void) => {
      listeners.set(event, callback)
      return vi.fn()
    }),
    routerPush: vi.fn(),
    setPosition: vi.fn(),
    setSize: vi.fn(),
    outerPosition: vi.fn(async () => ({ x: 20, y: 30 })),
    outerSize: vi.fn(async () => ({ width: 920, height: 620 })),
    onResized: vi.fn(async () => vi.fn()),
    initAccessibility: vi.fn(),
    setupWatchers: vi.fn(),
    cleanupSystemWatcher: vi.fn(),
    updaterCleanup: vi.fn(),
    contextActions: [] as Array<{ action: string; files: string[] }>,
  }
})

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mocks.routerPush, currentRoute: { value: { path: '/decompress' } } }),
}))

vi.mock('@tauri-apps/api/event', () => ({ listen: mocks.listen }))
vi.mock('@tauri-apps/api/tauri', () => ({ invoke: mocks.invoke }))
vi.mock('@tauri-apps/api/window', () => ({
  appWindow: {
    setPosition: mocks.setPosition,
    setSize: mocks.setSize,
    outerPosition: mocks.outerPosition,
    outerSize: mocks.outerSize,
    onResized: mocks.onResized,
  },
  LogicalPosition: class {
    constructor(public x: number, public y: number) {}
  },
  LogicalSize: class {
    constructor(public width: number, public height: number) {}
  },
}))

vi.mock('@tauri-apps/api/updater', () => ({
  checkUpdate: vi.fn(),
  installUpdate: vi.fn(),
  onUpdaterEvent: vi.fn(),
}))

vi.mock('@/composables/useAccessibility', () => ({
  useAccessibility: () => ({
    initAccessibility: mocks.initAccessibility,
    setupWatchers: mocks.setupWatchers,
    watchSystemPreferences: () => mocks.cleanupSystemWatcher,
  }),
}))

const modalStub = {
  props: ['visible', 'title', 'description'],
  template: `
    <section v-if="visible" class="exit-modal">
      <h2>{{ title }}</h2>
      <p>{{ description }}</p>
      <slot />
      <footer><slot name="footer" /></footer>
    </section>
  `,
}

describe('App orchestration', () => {
  it('adds a single Explorer image to the queue without covering its preview', async () => {
    mocks.contextActions = [{ action:'context-image-webp', files:['C:/封面.png'] }]
    const pinia = createPinia()
    setActivePinia(pinia)
    const wrapper = mount(App,{global:{plugins:[pinia],stubs:{MainLayout:true,ToastContainer:true,UpdateDialog:true,Modal:true}}})
    try {
      await flushPromises()
      expect(useCompressionStore().imageItems[0].settings?.outputFormat).toBe('webp')
      expect(useUIStore().toasts).toHaveLength(0)
      expect(useUIStore().notifications.some(n => n.message.includes('已带入图片'))).toBe(true)
      expect(useTaskStore().tasks).toHaveLength(0)
    } finally { wrapper.unmount() }
  })
  it.each(['compress','webp','resize'])('explorer1740 routes image %s to the existing image workspace without auto starting',async mode=>{
    mocks.contextActions=[{action:`context-image-${mode}`,files:['C:/照片 A.PNG','C:/照片 B.webp','C:/普通.txt']}]
    const pinia=createPinia();setActivePinia(pinia);const store=useCompressionStore();store.globalSettings.format='tar'
    const w=mount(App,{global:{plugins:[pinia],stubs:{MainLayout:true,ToastContainer:true,UpdateDialog:true,Modal:true}}});await flushPromises()
    expect(store.imageItems).toHaveLength(2);expect(mocks.routerPush).toHaveBeenCalledWith({path:'/special-compression',query:{mode:'image'}})
    expect(store.imageItems.every(i=>i.status==='inspecting')).toBe(true)
    if(mode==='webp')expect(store.imageItems.every(i=>i.settings?.outputFormat==='webp')).toBe(true)
    if(mode==='resize')expect(store.imageItems.every(i=>i.settings?.resizeMode==='limit')).toBe(true)
    expect(store.globalSettings.format).toBe('tar');expect(store.autoStartRequested).toBe(false);w.unmount()
  })
  it.each(['encrypted','split'])('explorer1740 opens a %s draft and retains other waiting settings',async mode=>{
    mocks.contextActions=[{action:`context-compress-${mode}`,files:['C:/新文件.txt']}]
    const pinia=createPinia();setActivePinia(pinia);const store=useCompressionStore();store.addFile({name:'原任务',path:'C:/old.txt',size:1,type:'file',isDirectory:false});store.globalSettings.format='zip'
    const w=mount(App,{global:{plugins:[pinia],stubs:{MainLayout:true,ToastContainer:true,UpdateDialog:true,Modal:true}}});await flushPromises()
    const file=store.groups[0];expect(file.files.map(f=>f.path)).toEqual(['C:/新文件.txt']);expect(file.settings).toMatchObject({format:'7z',splitArchive:mode==='split',password:'',deleteAfter:false});expect(file.expanded).toBe(true)
    expect(file.requireEncryption).toBe(mode==='encrypted');expect(file.draftPasswordRequired).toBe(false);expect(store.selectedFiles[0].settings).toBeUndefined();expect(store.autoStartRequested).toBe(false);w.unmount()
  })

  it('explorer checksum 1528 routes and groups multiple create/verify requests without starting work', async () => {
    mocks.contextActions = [
      {action:'context-checksum-create',files:['C:/中文 空格/甲.bin','C:/中文 空格/乙.bin']},
      {action:'context-checksum-create',files:['c:\\中文 空格\\甲.bin']},
      {action:'context-checksum-verify',files:['C:/清单.SHA256','D:/清单.md5']},
    ]
    const pinia=createPinia();setActivePinia(pinia)
    const w=mount(App,{global:{plugins:[pinia],stubs:{MainLayout:true,ToastContainer:true,UpdateDialog:true,Modal:true}}});await flushPromises()
    const queue=useAppStore().pendingExplorerChecksums
    expect(queue).toHaveLength(2);expect(queue[0].kind).toBe('calculate');expect(queue[0].paths).toHaveLength(2)
    expect(queue[1]).toEqual({kind:'verify',paths:['C:/清单.SHA256','D:/清单.md5']})
    expect(mocks.routerPush).toHaveBeenCalledWith('/integrity')
    expect(mocks.invoke.mock.calls.some(([cmd])=>['calculate_checksum_batch','verify_checksum_file'].includes(cmd))).toBe(false);w.unmount()
  })
  it('explorer checksum 1528 ignores directories and unrelated manifest inputs explicitly', async () => {
    mocks.contextActions=[{action:'context-checksum-verify',files:['C:/目录.sha256','C:/说明.txt','C:/有效.sfv']}]
    const previous=mocks.invoke.getMockImplementation()!
    mocks.invoke.mockImplementation(async(cmd:string,args:any)=>cmd==='get_file_info'?{is_dir:args.path==='C:/目录.sha256'}:previous(cmd,args))
    const pinia=createPinia();setActivePinia(pinia)
    const w=mount(App,{global:{plugins:[pinia],stubs:{MainLayout:true,ToastContainer:true,UpdateDialog:true,Modal:true}}});await flushPromises()
    expect(useAppStore().pendingExplorerChecksums).toEqual([{kind:'verify',paths:['C:/有效.sfv']}])
    expect(useAppStore().error).toContain('目录不会递归');w.unmount()
  })

  it('routes a recovered archive handoff to the browser without consuming its credentials', async () => {
    const pinia=createPinia(); setActivePinia(pinia)
    const wrapper=mount(App,{global:{plugins:[pinia],stubs:{MainLayout:true,ToastContainer:true,UpdateDialog:true,Modal:true}}})
    await flushPromises(); mocks.routerPush.mockClear()
    const app=useAppStore()
    app.openArchiveInBrowser('D:/recovered.zip',{password:'session password',zipPasswordEncoding:'cp950'})
    await nextTick()
    expect(mocks.routerPush).toHaveBeenCalledWith('/browser')
    expect(app.takeArchiveBrowserOptions()).toEqual({password:'session password',zipPasswordEncoding:'cp950'})
    wrapper.unmount()
  })
  beforeEach(() => {
    localStorage.clear()
    mocks.listeners.clear()
    mocks.invoke.mockReset()
    mocks.listen.mockClear()
    mocks.routerPush.mockReset()
    mocks.setPosition.mockReset()
    mocks.setSize.mockReset()
    mocks.outerPosition.mockClear()
    mocks.outerSize.mockClear()
    mocks.onResized.mockClear()
    mocks.initAccessibility.mockReset()
    mocks.setupWatchers.mockReset()
    mocks.cleanupSystemWatcher.mockReset()

    mocks.contextActions = [{
      action: 'context-quick-pack',
      files: ['C:\\input\\alpha.txt', 'C:\\input\\beta.txt'],
    }]
    let contextActionsRead = false
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === 'load_app_settings') return '{}'
      if (command === 'take_pending_context_actions') {
        if (contextActionsRead) return []
        contextActionsRead = true
        return mocks.contextActions
      }
      if (command === 'get_file_info') return { size: 10, is_dir: false }
      if (command === 'path_exists') return false
      return undefined
    })
  })

  it('removes the resolved app error toast without discarding other notifications', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const wrapper = mount(App, { global: { plugins: [pinia], stubs: { MainLayout: true, ToastContainer: true, UpdateDialog: true, Modal: true } } })
    await flushPromises()
    const app = useAppStore()
    const ui = useUIStore()
    ui.showToast('error', '另一个任务失败')
    app.setError('请填写密码')
    await nextTick()
    expect(ui.toasts.some(toast => toast.message === '请填写密码')).toBe(true)
    app.clearError()
    await nextTick()
    expect(ui.toasts.some(toast => toast.message === '请填写密码')).toBe(false)
    expect(ui.toasts.some(toast => toast.message === '另一个任务失败')).toBe(true)
    wrapper.unmount()
  })

  it('arms tray sleep only after startup, cancelling for tasks, updates, schedules, watches and visibility', async () => {
    mocks.contextActions = []
    const normal = mocks.invoke.getMockImplementation()!
    mocks.invoke.mockImplementation(async (cmd: string) => cmd === 'list_task_template_watch_folders' ? [] : normal(cmd))
    const pinia = createPinia()
    setActivePinia(pinia)
    const wrapper = mount(App, { global: { plugins: [pinia], stubs: { MainLayout: true, ToastContainer: true, UpdateDialog: true, Modal: true } } })
    const hidden = vi.spyOn(document, 'hidden', 'get')
    const idle = () => mocks.invoke.mock.calls.filter(([cmd]) => cmd === 'set_tray_idle').at(-1)?.[1].idle
    try {
      await flushPromises()
      expect(idle()).toBeUndefined()
      hidden.mockReturnValue(true)
      document.dispatchEvent(new Event('visibilitychange'))
      await nextTick()
      expect(idle()).toBe(true)
      const tasks = useTaskStore()
      const id = tasks.addTask({ id: 'tray', name: 'tray.zip', type: 'decompression', sourceFiles: ['tray.zip'], outputPath: 'C:/out' })
      for (const status of ['pending', 'extracting', 'paused', 'completed'] as const) {
        tasks.updateTaskStatus(id, status)
        await flushPromises()
        expect(idle()).toBe(status === 'completed')
      }
      const automation = useWorkflowAutomationStore()
      automation.schedules.push({ enabled: true, kind: 'once', nextAt: new Date(Date.now()+60000).toISOString() } as any)
      await nextTick()
      expect(idle()).toBe(false)
      automation.schedules = []
      await nextTick()
      expect(idle()).toBe(true)
      automation.rules.push({ enabled: true } as any)
      await nextTick()
      expect(idle()).toBe(false)
      automation.rules = []
      await nextTick()
      expect(idle()).toBe(true)
      const updates = useUpdateStore()
      updates.status = 'installing'
      await nextTick()
      expect(idle()).toBe(false)
      updates.status = 'idle'
      await nextTick()
      expect(idle()).toBe(true)
      useWaitingVolumes().requestedStarts.push('waiting')
      await nextTick()
      expect(idle()).toBe(false)
      useWaitingVolumes().requestedStarts = []
      await nextTick()
      expect(idle()).toBe(true)
      hidden.mockReturnValue(false)
      document.dispatchEvent(new Event('visibilitychange'))
      await nextTick()
      expect(idle()).toBe(false)
    } finally {
      hidden.mockRestore()
      wrapper.unmount()
    }
  })

  it('does not sleep until template monitoring is known to be inactive', async () => {
    mocks.contextActions = []
    const normal = mocks.invoke.getMockImplementation()!
    let status: string | undefined
    mocks.invoke.mockImplementation(async (cmd: string, ...args) => {
      if (cmd === 'list_task_template_watch_folders') return status && [{ status }]
      if (cmd === 'set_task_template_watch_folder_status') status = args[0].status
      return normal(cmd, ...args)
    })
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    const wrapper = mount(App, { global: { plugins: [createPinia()], stubs: { MainLayout: true, ToastContainer: true, UpdateDialog: true, Modal: true } } })
    try {
      await flushPromises()
      const commands = () => mocks.invoke.mock.calls.filter(([cmd]) => cmd === 'set_tray_idle').map(([,args])=>args.idle)
      expect(commands()).toEqual([])
      const profiles = useCompressionProfiles()
      for (const state of ['active', 'paused', 'active'] as const) {
        await profiles.setTaskTemplateWatchFolderStatus('folder', state)
        await flushPromises()
      }
      expect(commands()).toEqual([true, false])
    } finally {
      wrapper.unmount()
      hidden.mockRestore()
    }
  })

  it('keeps draft exit protection independent from background rendering', async () => {
    mocks.contextActions = []
    const pinia = createPinia()
    setActivePinia(pinia)
    const wrapper = mount(App, { global: { plugins: [pinia], stubs: { MainLayout: true, ToastContainer: true, UpdateDialog: true, Modal: true } } })
    await flushPromises()
    const tasks = useTaskStore()
    const id = tasks.addTask({ id: 'queued', name: 'draft.zip', type: 'decompression', sourceFiles: ['draft.zip'], outputPath: 'C:/out' })
    await nextTick()
    const rendering = () => mocks.invoke.mock.calls.filter(([cmd]) => cmd === 'set_background_activity').at(-1)?.[1].active
    expect(mocks.invoke).toHaveBeenCalledWith('set_has_active_tasks', { active: true })
    expect(rendering()).toBe(false)
    for (const [status, active] of [['preparing',true],['paused',false],['extracting',true],['completed',false]] as const) {
      tasks.updateTaskStatus(id, status)
      await nextTick()
      expect(rendering()).toBe(active)
    }
    wrapper.unmount()
  })

  it('drains context actions, handles shortcuts, and safely resolves exit requests', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const appStore = useAppStore()
    const taskStore = useTaskStore()
    taskStore.addTask({
      id: 'active-task',
      name: 'active.zip',
      type: 'decompression',
      sourceFiles: ['active.zip'],
      outputPath: 'C:\\output',
    })

    const wrapper = mount(App, {
      attachTo: document.body,
      global: {
        plugins: [pinia],
        stubs: {
          MainLayout: true,
          ToastContainer: true,
          UpdateDialog: true,
          Modal: modalStub,
        },
      },
    })
    await flushPromises()

    expect(mocks.initAccessibility).toHaveBeenCalledOnce()
    expect(mocks.setupWatchers).toHaveBeenCalledOnce()
    expect(mocks.routerPush).toHaveBeenCalledWith('/compress')
    expect(appStore.successMessage).toBeNull()
    expect(useCompressionStore().groups[0].files).toHaveLength(2)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'o', ctrlKey: true }))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', ctrlKey: true }))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, shiftKey: true }))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'i', ctrlKey: true }))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', ctrlKey: true }))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ',', ctrlKey: true }))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'D', ctrlKey: true, shiftKey: true }))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'L', ctrlKey: true, shiftKey: true }))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'W', ctrlKey: true, shiftKey: true }))
    expect(mocks.routerPush).toHaveBeenCalledWith('/tools/compare')
    expect(mocks.routerPush).toHaveBeenCalledWith('/tools/library')
    expect(mocks.routerPush).toHaveBeenCalledWith('/tools/workflows')
    expect(mocks.routerPush).toHaveBeenCalledWith('/decompress')
    expect(mocks.routerPush).toHaveBeenCalledWith('/special-compression')
    expect(mocks.routerPush).toHaveBeenCalledWith('/tools/integrity')
    expect(mocks.routerPush).toHaveBeenCalledWith('/history')
    expect(mocks.routerPush).toHaveBeenCalledWith('/settings')

    mocks.listeners.get('exit-confirmation-requested')?.({ payload: null })
    await nextTick()
    expect(wrapper.find('.exit-modal').exists()).toBe(true)
    const backgroundButton = wrapper.findAll('button').find(
      button => button.text() === appStore.t('exit.confirm.background'),
    )
    await backgroundButton?.trigger('click')
    await flushPromises()
    expect(mocks.invoke.mock.calls.filter(([command]) => command === 'hide_to_tray')).toHaveLength(1)
    expect(mocks.invoke).not.toHaveBeenCalledWith('exit_app')
    expect(taskStore.tasks.map(task => task.id)).toContain('active-task')

    mocks.listeners.get('exit-confirmation-requested')?.({ payload: null })
    await nextTick()
    const exitButton = wrapper.findAll('button').find(
      button => button.text() === appStore.t('exit.confirm.stop_and_exit'),
    )
    await exitButton?.trigger('click')
    await flushPromises()

    expect(mocks.invoke).toHaveBeenCalledWith('cancel_tasks_and_wait', {
      taskIds: ['active-task'],
    })
    expect(mocks.invoke).toHaveBeenCalledWith('exit_app')
    expect(taskStore.tasks[0].status).toBe('cancelled')

    wrapper.unmount()
    expect(mocks.cleanupSystemWatcher).toHaveBeenCalledOnce()
  })

  it('keeps completed tasks and queues a scoped new pack when Explorer requests another format', async () => {
    mocks.contextActions = [{
      action: 'context-compress-7z',
      files: ['C:\\input\\alpha.txt'],
    }]
    const pinia = createPinia()
    setActivePinia(pinia)
    const compressionStore = useCompressionStore()
    const taskStore = useTaskStore()
    compressionStore.addFile({
      name: 'alpha.txt',
      path: 'C:\\input\\alpha.txt',
      size: 10,
      type: 'file',
      isDirectory: false,
    })
    compressionStore.bindJobTask(
      'C:\\input\\alpha.txt',
      'finished-zip',
      { ...compressionStore.globalSettings, format: 'zip' },
      'C:\\input\\alpha.zip',
    )
    taskStore.addTask({
      id: 'finished-zip',
      name: 'alpha.txt',
      type: 'compression',
      sourceFiles: ['C:\\input\\alpha.txt'],
      outputPath: 'C:\\input\\alpha.zip',
      format: 'zip',
    })
    taskStore.updateTaskStatus('finished-zip', 'completed')

    const wrapper = mount(App, {
      global: {
        plugins: [pinia],
        stubs: {
          MainLayout: true,
          ToastContainer: true,
          UpdateDialog: true,
          Modal: modalStub,
        },
      },
    })
    await flushPromises()

    expect(taskStore.tasks).toHaveLength(1)
    expect(compressionStore.selectedFiles[0].taskId).toBe('finished-zip')
    expect(compressionStore.groups).toHaveLength(1)
    expect(compressionStore.groups[0].settings?.format).toBe('7z')
    expect(compressionStore.groups[0].files.map(file=>file.path)).toEqual(['C:\\input\\alpha.txt'])
    expect(compressionStore.takeAutoStartJobIds()).toEqual([compressionStore.groups[0].id])
    expect(compressionStore.globalSettings.format).toBe('zip')
    expect(compressionStore.autoStartRequested).toBe(true)
    expect(mocks.routerPush).toHaveBeenCalledWith('/compress')

    wrapper.unmount()
  })

  it('routes the Explorer browse action directly into Archive Browser', async () => {
    mocks.contextActions = [{
      action: 'context-browse-archive',
      files: ['C:\\archives\\photos.zip'],
    }]
    const pinia = createPinia()
    setActivePinia(pinia)
    const appStore = useAppStore()

    const wrapper = mount(App, {
      global: {
        plugins: [pinia],
        stubs: {
          MainLayout: true,
          ToastContainer: true,
          UpdateDialog: true,
          Modal: modalStub,
        },
      },
    })
    await flushPromises()

    expect(mocks.routerPush).toHaveBeenCalledWith('/browser')
    expect(appStore.pendingArchiveBrowserPath).toBe('C:\\archives\\photos.zip')
    expect(appStore.pendingContextActions).toHaveLength(0)
    wrapper.unmount()
  })

  it('reads drafts once without watches, reconciles active folders and stops after pause or removal', async () => {
    vi.useFakeTimers()
    mocks.contextActions = []
    const original = mocks.invoke.getMockImplementation()!
    let status = ''
    mocks.invoke.mockImplementation(async (command, ...args) => {
      if (command === 'list_task_template_watch_folders') return status ? [{ status }] : []
      if (command === 'create_task_template_watch_folder') status = 'active'
      if (command === 'set_task_template_watch_folder_status') status = args[0].status
      if (command === 'delete_task_template_watch_folder') status = ''
      return original(command, ...args)
    })
    const wrapper = mount(App, {
      global: { plugins: [createPinia()], stubs: { MainLayout: true, ToastContainer: true, UpdateDialog: true, Modal: true } },
    })
    try {
      const api = useCompressionProfiles()
      const reads = () => mocks.invoke.mock.calls.filter(([cmd]) => cmd === 'list_pending_task_template_watch_batches').length
      await flushPromises()
      await vi.advanceTimersByTimeAsync(120_000)
      expect(reads()).toBe(1)
      await api.createTaskTemplateWatchFolder('profile', 'C:/test')
      await flushPromises()
      await vi.advanceTimersByTimeAsync(60_000)
      expect(reads()).toBe(3)
      await api.setTaskTemplateWatchFolderStatus('folder','paused')
      await flushPromises()
      await vi.advanceTimersByTimeAsync(120_000)
      expect(reads()).toBe(4)
      await api.setTaskTemplateWatchFolderStatus('folder','active')
      await flushPromises()
      await api.deleteTaskTemplateWatchFolder('folder')
      await flushPromises()
      await vi.advanceTimersByTimeAsync(120_000)
      expect(reads()).toBe(6)
    } finally {
      wrapper.unmount()
      vi.useRealTimers()
    }
  })

  it('keeps reconciling drafts when registration status is unavailable', async () => {
    vi.useFakeTimers()
    mocks.contextActions = []
    const wrapper = mount(App, {
      global: { plugins: [createPinia()], stubs: { MainLayout: true, ToastContainer: true, UpdateDialog: true, Modal: true } },
    })
    try {
      await flushPromises()
      const reads = () => mocks.invoke.mock.calls.filter(([command]) => command === 'list_pending_task_template_watch_batches').length
      expect(reads()).toBe(1)
      await vi.advanceTimersByTimeAsync(120_000)
      expect(reads()).toBe(3)
    } finally {
      wrapper.unmount()
      vi.useRealTimers()
    }
  })

  it('drains batches signalled during a read and retries a transient error', async () => {
    vi.useFakeTimers()
    mocks.contextActions = []
    const original = mocks.invoke.getMockImplementation()!
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    let reads = 0
    let finishRead!: (value: unknown[]) => void
    mocks.invoke.mockImplementation(async (command, ...args) => {
      if (command !== 'list_pending_task_template_watch_batches') return original(command, ...args)
      reads++
      if (reads === 2) return new Promise<unknown[]>(resolve => { finishRead = resolve })
      if (reads === 3) throw Error('Database temporarily unavailable')
      return []
    })
    const wrapper = mount(App, {
      global: { plugins: [createPinia()], stubs: { MainLayout: true, ToastContainer: true, UpdateDialog: true, Modal: true } },
    })
    try {
      await flushPromises()
      const ready = mocks.listeners.get('watch-folder-batches-ready')!
      ready({ payload: null })
      ready({ payload: null })
      expect(reads).toBe(2)
      finishRead([])
      await flushPromises()
      expect(reads).toBe(3)
      await vi.advanceTimersByTimeAsync(1_500)
      expect(reads).toBe(4)
    } finally {
      wrapper.unmount()
      warn.mockRestore()
      vi.useRealTimers()
    }
  })

  it.each(['startup', 'notification'])('turns persistent watch batches into inert drafts before acknowledging them (%s)', async (trigger) => {
    mocks.contextActions = []
    let batchRead = false
    let batchReady = trigger === 'startup'
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === 'load_app_settings') return '{}'
      if (command === 'take_pending_context_actions') return []
      if (command === 'list_pending_task_template_watch_batches') {
        if (!batchReady || batchRead) return []
        batchRead = true
        return [{
          id: 'batch-1',
          watchFolderId: 'watch-1',
          profileId: 'profile-1',
          profileName: '日志归档',
          rootPath: 'C:\\logs',
          candidates: [{
            path: 'C:\\logs\\stable.log',
            name: 'stable.log',
            size: 128,
            isDirectory: false,
          }],
          createdAt: '2026-08-10T00:00:00Z',
        }]
      }
      if (command === 'get_compression_profile') {
        return {
          id: 'profile-1',
          name: '日志归档',
          icon: '📦',
          description: '监控测试',
          config: {
            format: '7z',
            level: 8,
            password: 'must-not-propagate',
            splitArchive: false,
            splitSize: null,
            keepStructure: true,
            deleteAfter: true,
            verifyAfter: true,
            createSolidArchive: true,
            filenameTemplate: '{name}-{date}',
            extraParams: { unsafe: 'must-not-propagate' },
          },
          autoApply: {
            enabled: true,
            mode: 'pattern',
            filePatterns: ['*.log'],
            excludePatterns: [],
            sizeRange: null,
          },
          passwordStrategy: { type: 'fixed' },
          stats: {
            useCount: 0,
            successCount: 0,
            failureCount: 0,
            totalFilesProcessed: 0,
            totalBytesProcessed: 0,
          },
          createdAt: 0,
          lastUsedAt: null,
        }
      }
      return undefined
    })

    const pinia = createPinia()
    setActivePinia(pinia)
    const compressionStore = useCompressionStore()
    const wrapper = mount(App, {
      global: {
        plugins: [pinia],
        stubs: {
          MainLayout: true,
          ToastContainer: true,
          UpdateDialog: true,
          Modal: modalStub,
        },
      },
    })

    if (trigger === 'notification') {
      await flushPromises()
      expect(compressionStore.groups).toHaveLength(0)
      batchReady = true
      mocks.listeners.get('watch-folder-batches-ready')!({ payload: null })
    }
    await vi.waitFor(() => expect(compressionStore.groups).toHaveLength(1))
    const draft = compressionStore.groups[0]
    expect(draft.name).toBe('日志归档 · 监控草稿')
    expect(draft.files).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: 'C:\\logs\\stable.log' }),
    ]))
    expect(draft.settings).toMatchObject({
      format: '7z',
      level: 8,
      password: '',
      deleteAfter: false,
    })
    expect(draft.taskId).toBeUndefined()
    expect(compressionStore.autoStartRequested).toBe(false)
    expect(mocks.invoke).not.toHaveBeenCalledWith('compress_files', expect.anything())
    expect(mocks.invoke).toHaveBeenCalledWith('acknowledge_task_template_watch_batch', {
      id: 'batch-1',
    })

    wrapper.unmount()
  })
it('waits for a pending settings write before exiting', async () => {
  const pinia = createPinia()
  setActivePinia(pinia)
  const view = mount(App, { global: { plugins: [pinia], stubs: {
    MainLayout: true, ToastContainer: true, UpdateDialog: true, Modal: true,
  } } })
  await flushPromises()
  const fallback = mocks.invoke.getMockImplementation()!
  let finish!: () => void
  const writing = new Promise<void>(resolve => { finish = resolve })
  mocks.invoke.mockImplementation((command: string, args?: unknown) =>
    command === 'save_app_settings' ? writing : fallback(command, args))
  try {
    useAppStore().updateSettings({ uiScale: 120 })
    const exiting = mocks.listeners.get('exit-drafts-requested')!({ payload: null })
    await flushPromises()
    expect(mocks.invoke).toHaveBeenCalledWith('save_app_settings', expect.anything())
    expect(mocks.invoke).not.toHaveBeenCalledWith('exit_app')
    finish()
    await exiting
    expect(mocks.invoke).toHaveBeenCalledWith('exit_app')
  } finally {
    finish()
    mocks.invoke.mockImplementation(fallback)
    view.unmount()
  }
})
it('workflow1551 normal exit awaits workflow receipt before closing',async()=>{
 const pinia=createPinia();setActivePinia(pinia);const workflows=useWorkflowStore();let finish!:(value:boolean)=>void;vi.spyOn(workflows,'flush').mockImplementation(()=>new Promise(resolve=>finish=resolve));
 const view=mount(App,{global:{plugins:[pinia],stubs:{MainLayout:true,ToastContainer:true,UpdateDialog:true,Modal:true}}});await flushPromises();mocks.invoke.mockClear();
 const exiting=mocks.listeners.get('exit-drafts-requested')!({payload:null});await flushPromises();expect(mocks.invoke.mock.calls.some(c=>c[0]==='exit_app')).toBe(false);finish(true);await exiting;expect(mocks.invoke).toHaveBeenCalledWith('exit_app');view.unmount();
})
it('workflow1551 failed workflow persistence preserves the open application',async()=>{
 const pinia=createPinia();setActivePinia(pinia);const workflows=useWorkflowStore();workflows.saveError='记录暂未保存';vi.spyOn(workflows,'flush').mockResolvedValue(false);
 const view=mount(App,{global:{plugins:[pinia],stubs:{MainLayout:true,ToastContainer:true,UpdateDialog:true,Modal:true}}});await flushPromises();mocks.invoke.mockClear();await mocks.listeners.get('exit-drafts-requested')!({payload:null});expect(mocks.invoke.mock.calls.some(c=>c[0]==='exit_app')).toBe(false);expect(useAppStore().error).toBe('记录暂未保存');view.unmount();
})

it('keeps unsaved workflow edits when saving on exit fails and allows a deliberate discard', async () => {
  const pinia = createPinia()
  setActivePinia(pinia)
  const workflows = useWorkflowStore()
  const view = mount(App, {global:{plugins:[pinia],stubs:{
    MainLayout:true, ToastContainer:true, UpdateDialog:true,
    Modal:{props:['visible'], template:'<section v-if="visible"><slot/><slot name="footer"/></section>'},
  }}})
  await flushPromises()
  workflows.draft.name = '新修改的备份'
  vi.spyOn(workflows, 'savePlan').mockImplementation(async () => {
    workflows.error = '保存失败'
    return false
  })
  const close = () => mocks.listeners.get('exit-drafts-requested')!({ payload:null })
  mocks.invoke.mockClear()
  const first = close()
  await flushPromises()
  await view.get('[data-testid="exit-workflow-save"]').trigger('click')
  await flushPromises()
  expect(view.get('[role="alert"]').text()).toContain('保存失败')
  await view.get('[data-testid="exit-workflow-cancel"]').trigger('click')
  await first
  expect(workflows.draft.name).toBe('新修改的备份')
  expect(mocks.invoke).not.toHaveBeenCalledWith('exit_app')
  const second = close()
  await flushPromises()
  await view.get('[data-testid="exit-workflow-discard"]').trigger('click')
  await second
  expect(mocks.invoke).toHaveBeenCalledWith('exit_app')
  view.unmount()
})

it('workflow1552 exit stops future dispatch and awaits the queue receipt',async()=>{
 const pinia=createPinia();setActivePinia(pinia);const automation=useWorkflowAutomationStore();let finish!:(value:boolean)=>void;vi.spyOn(automation,'flush').mockImplementation(()=>new Promise(resolve=>finish=resolve));
 const view=mount(App,{global:{plugins:[pinia],stubs:{MainLayout:true,ToastContainer:true,UpdateDialog:true,Modal:true}}});await flushPromises();mocks.invoke.mockClear();const exiting=mocks.listeners.get('exit-drafts-requested')!({payload:null});await flushPromises();expect(automation.closing).toBe(true);expect(mocks.invoke.mock.calls.some(c=>c[0]==='exit_app')).toBe(false);finish(true);await exiting;expect(mocks.invoke).toHaveBeenCalledWith('exit_app');view.unmount()
})
it('workflow1552 a failed queue receipt keeps the app open and restores dispatch controls',async()=>{
 const pinia=createPinia();setActivePinia(pinia);const automation=useWorkflowAutomationStore();vi.spyOn(automation,'flush').mockImplementation(async()=>{automation.error='队列暂未保存';return false});const view=mount(App,{global:{plugins:[pinia],stubs:{MainLayout:true,ToastContainer:true,UpdateDialog:true,Modal:true}}});await flushPromises();mocks.invoke.mockClear();await mocks.listeners.get('exit-drafts-requested')!({payload:null});expect(mocks.invoke.mock.calls.some(c=>c[0]==='exit_app')).toBe(false);expect(automation.closing).toBe(false);expect(useAppStore().error).toBe('队列暂未保存');view.unmount()
})

})
