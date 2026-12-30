import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import GlobalProgressBar from '../GlobalProgressBar.vue'
import { useAppStore } from '@/stores/app'
import { useCompressionStore } from '@/stores/compression'
import { useTaskStore } from '@/stores/task'
import { useArchiveConversionStore } from '@/stores/archiveConversion'
import { usePdfWorkspaceStore } from '@/stores/pdfWorkspace'

const commandMocks = vi.hoisted(() => ({
  openInExplorer: vi.fn(),
  decompressFile: vi.fn(),
  compressFiles: vi.fn(),
}))
const tauriMocks = vi.hoisted(() => ({
  invoke: vi.fn(async (command: string) => command === 'load_app_settings' ? '{}' : undefined),
}))

vi.mock('@/composables/useTauriCommands', () => ({
  useTauriCommands: () => commandMocks,
}))
vi.mock('@tauri-apps/api/tauri', () => tauriMocks)

describe('GlobalProgressBar', () => {
  it('clears only the rows actually removed from the monitor, including on inactive pages', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const tasks = useTaskStore()
    const compression = useCompressionStore()
    const conversion = useArchiveConversionStore()
    const pdf = usePdfWorkspaceStore()
    for (const id of ['packed', 'converted', 'unsaved', 'failed', 'photo', 'video', 'pdf']) {
      tasks.addTask({ id, name: id, type: 'compression', sourceFiles: [], outputPath: '' })
      tasks.tasks.at(-1)!.status = id === 'failed' ? 'failed' : 'completed'
    }
    tasks.tasks.find(t => t.id === 'unsaved')!.historySaveError = '保存失败'
    for (const id of ['converted', 'failed', 'draft']) {
      conversion.items.push({ id, sourcePath: id + '.zip', intent: 'convert', selected: id === 'draft',
        expanded: true, taskId: id === 'draft' ? undefined : id })
    }
    conversion.activeId = 'converted'
    conversion.defaults.password = 'pending-only'
    for (const id of ['packed', 'unsaved']) {
      compression.groups.push({ id, name: id, files: [], themeColor: '', expanded: false, taskId: id })
    }
    const { accepted } = compression.addImageCandidates(['done.png', 'new.png'].map(name => ({ name, path: 'C:/' + name, size: 10 })))
    compression.bindImageItemTask(accepted[0].id, 'photo')
    compression.selectedImageIds = accepted.map(item => item.id)
    const video = compression.addVideoCandidates([{ name: 'clip.mp4', path: 'C:/clip.mp4', size: 100 }]).accepted[0]
    compression.bindVideoItemTask(video.id, 'video')
    pdf.items.push({ id: 'doc', name: 'doc.pdf', path: 'doc.pdf', status: 'ready', report: null,
      mode: 'lossless-organization', password: '', riskConfirmed: false, frozen: true, allowLargerOutput: false, taskId: 'pdf', error: '' })
    const wrapper = mount(GlobalProgressBar, { global: { plugins: [pinia] } })
    await wrapper.get('.progress-summary').trigger('click')
    await wrapper.findAll('button').find(button => button.text() === '清理已完成')!.trigger('click')
    expect(tasks.tasks.map(t => t.id)).toEqual(['unsaved', 'failed'])
    expect(conversion.items.map(item => item.id)).toEqual(['failed', 'draft'])
    expect(conversion.activeId).toBe('failed')
    expect(conversion.selected.map(item => item.id)).toEqual(['draft'])
    expect(conversion.defaults.password).toBe('pending-only')
    expect(compression.groups.map(group => group.id)).toEqual(['unsaved'])
    expect(compression.imageItems.map(item => item.name)).toEqual(['new.png'])
    expect(compression.selectedImageIds).toEqual([accepted[1].id])
    expect(compression.videoItems).toHaveLength(0)
    expect(pdf.items).toHaveLength(0)
    wrapper.unmount()
  })

  it('counts unreadable images only in a batch with live tasks', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const jobs = useTaskStore()
    const images = useCompressionStore()
    const { accepted } = images.addImageCandidates(['ok.png','broken.png'].map(name => ({ name, path: 'C:/' + name, size: 20 })))
    jobs.addTask({ id: 'photo', type: 'compression', name: 'ok.png', sourceFiles: ['C:/ok.png'], outputPath: 'C:/ok.webp' })
    jobs.tasks[0].status = 'completed'
    images.bindImageItemTask(accepted[0].id, 'photo')
    images.failImageInspection(accepted[1].id, '无法读取')
    const w = mount(GlobalProgressBar, { global: { plugins: [pinia] } })
    expect(w.get('[data-testid=task-summary-label]').text()).toBe('1 张无法读取')
    expect(w.find('[data-testid=summary-failed-icon]').exists()).toBe(true)
    images.removeImageItem(accepted[1].id)
    await nextTick()
    expect(w.get('[data-testid=task-summary-label]').text()).toBe('全部完成')
    w.unmount()
  })
  it('restores a conversion draft instead of compressing the old archive as a file', async () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const tasks = useTaskStore()
    tasks.addTask({ id: 'conversion', name: '归档转换', type: 'compression', workloadKind: 'archive', sourceFiles: ['C:\\old.zip'], outputPath: 'C:\\new.7z',
      executionConfig: { schemaVersion: 1, kind: 'archive-conversion', outputPath: 'C:\\new.7z', format: '7z', level: 6, splitSize: 0, encryptFilenames: true, passwordRequired: true } })
    tasks.tasks[0].status = 'cancelled'
    const wrapper = mount(GlobalProgressBar, { global: { plugins: [pinia] } })
    await wrapper.find('.progress-summary').trigger('click')
    await wrapper.get('[data-testid="global-task-prepare-retry"]').trigger('click')
    const conversion = useArchiveConversionStore()
    expect(conversion.visible).toBe(true)
    expect(conversion.sourcePath).toBe('C:\\old.zip')
    expect(conversion.outputPath).toBe('C:/old_转换.7z')
    expect(conversion.encryptFilenames).toBe(true)
    expect(tasks.tasks[0].status).toBe('cancelled')
    expect(commandMocks.compressFiles).not.toHaveBeenCalled()
    wrapper.unmount()
  })
  it.each([
    ['failed', '1 项失败'], ['cancelled', '1 项取消'], ['completed', '全部完成'],
    ['pending', '1'], ['paused', '1'],
  ] as const)('does not report %s tasks as all successful', async (status, expected) => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useTaskStore()
    store.addTask({ id: 'summary', name: 'archive.zip', type: 'decompression', sourceFiles: [], outputPath: '' })
    store.tasks[0].status = status
    const wrapper = mount(GlobalProgressBar, { global: { plugins: [pinia] } })
    expect(wrapper.get('[data-testid="task-summary-label"]').text()).toContain(expected)
    if (status !== 'completed') expect(wrapper.get('[data-testid="task-summary-label"]').text()).not.toContain('全部完成')
    if (status === 'failed') expect(wrapper.find('[data-testid="summary-failed-icon"]').exists()).toBe(true)
    if (status === 'cancelled') expect(wrapper.find('[data-testid="summary-cancelled-icon"]').exists()).toBe(true)
    wrapper.unmount()
  })
  it('separates waiting, paused and executing tasks in the compact summary', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useTaskStore()
    for (const id of ['paused', 'busy', ...Array.from({length: 8}, (_, i) => 'waiting-' + i)]) {
      store.addTask({ id, name: id + '.zip', type: 'decompression', sourceFiles: [], outputPath: '' })
    }
    store.tasks[0].status = 'paused'
    store.tasks[1].status = 'extracting'
    const wrapper = mount(GlobalProgressBar, {global: { plugins: [pinia] }})
    const label = () => wrapper.get('[data-testid="task-summary-label"]').text()
    expect(label()).toBe('1 个进行中')
    expect(wrapper.get('.progress-summary').text()).toContain('busy.zip')
    store.tasks[1].status = 'paused'
    await nextTick()
    expect(label()).toBe('2 已暂停')
    store.tasks[0].status = 'completed'
    store.tasks[1].status = 'completed'
    await nextTick()
    expect(label()).toBe('8 等待中')
    wrapper.unmount()
  })

  it('shows unsaved history in the summary and retries saving without rerunning the task', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useTaskStore()
    store.addTask({ id: 'unsaved', name: 'test.rar', type: 'decompression', sourceFiles: [], outputPath: '' })
    store.failTask('unsaved', 'damaged archive')
    await store.waitForHistoryPersistence('unsaved')
    store.tasks[0].historySaveError = '历史记录保存失败'
    const retry = vi.spyOn(store, 'retryHistoryPersistence')
    const wrapper = mount(GlobalProgressBar, { global: { plugins: [pinia] } })
    expect(wrapper.text()).toContain('1 条历史未保存')
    await wrapper.find('.progress-summary').trigger('click')
    await wrapper.get('[data-testid="retry-history-save"]').trigger('click')
    await store.waitForHistoryPersistence('unsaved')
    await nextTick()
    expect(retry).toHaveBeenCalledWith('unsaved')
    expect(wrapper.find('[data-testid="retry-history-save"]').exists()).toBe(false)
    expect(commandMocks.decompressFile).not.toHaveBeenCalled()
    expect(store.tasks[0].error).toBe('damaged archive')
  })

  beforeEach(() => {
    commandMocks.openInExplorer.mockReset()
    commandMocks.decompressFile.mockReset()
    commandMocks.compressFiles.mockReset()
    tauriMocks.invoke.mockClear()
  })

  it('summarizes, expands, sorts, opens output, and clears completed tasks', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const appStore = useAppStore()
    const taskStore = useTaskStore()
    taskStore.addTask({
      id: 'running',
      name: 'running.7z',
      type: 'decompression',
      sourceFiles: ['running.7z'],
      outputPath: 'C:\\output\\running',
    })
    taskStore.addTask({
      id: 'done',
      name: 'done.zip',
      type: 'compression',
      sourceFiles: ['done.txt'],
      outputPath: 'C:\\output\\done.zip',
    })
    taskStore.updateTaskStatus('running', 'extracting')
    taskStore.updateTaskStatus('done', 'completed')
    const running = taskStore.tasks.find(task => task.id === 'running')!
    const done = taskStore.tasks.find(task => task.id === 'done')!
    running.progress = 25
    running.stage = 'Extracting'
    running.currentFile = 'C:\\input\\payload.txt'
    running.speed = '12 MB/s'
    done.progress = 100

    const wrapper = mount(GlobalProgressBar, {
      global: { plugins: [pinia] },
    })

    expect(wrapper.text()).toContain('63%')
    expect(wrapper.text()).toContain(`1 ${appStore.t('tasks.active')}`)
    expect(wrapper.text()).toContain('payload.txt')

    await wrapper.find('.progress-summary').trigger('click')
    expect(wrapper.text()).toContain('running.7z')
    expect(wrapper.text()).toContain('done.zip')
    expect(wrapper.text()).toContain('1/2')

    const results = wrapper.findAll('[data-testid="result-actions"]')
    expect(results).toHaveLength(1)
    await results[0].get('button').trigger('click')
    expect(tauriMocks.invoke).toHaveBeenCalledWith('open_in_explorer', { path: 'C:\\output\\done.zip' })
    expect(tauriMocks.invoke).not.toHaveBeenCalledWith('open_in_explorer', { path: 'C:\\output\\running' })

    const clearButton = wrapper.findAll('button').find(
      button => button.text() === appStore.t('tasks.clear_done'),
    )
    await clearButton?.trigger('click')
    expect(taskStore.tasks.map(task => task.id)).toEqual(['running'])
  })

  it('minimizes to a status dot and restores the summary', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const appStore = useAppStore()
    const taskStore = useTaskStore()
    taskStore.addTask({
      id: 'pending',
      name: 'pending.zip',
      type: 'decompression',
      sourceFiles: ['pending.zip'],
      outputPath: '',
    })

    const wrapper = mount(GlobalProgressBar, {
      global: { plugins: [pinia] },
    })
    const minimize = wrapper.findAll('button').find(
      button => button.attributes('title') === appStore.t('common.minimize'),
    )
    await minimize?.trigger('click')
    await nextTick()

    expect(wrapper.find('.progress-summary').exists()).toBe(false)
    const restore = wrapper.find(
      `button[title="${appStore.t('tasks.show_progress')}"]`,
    )
    expect(restore.exists()).toBe(true)
    await restore.trigger('click')
    expect(wrapper.find('.progress-summary').exists()).toBe(true)
  })

  it('renders password verification at exactly zero extraction progress', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const taskStore = useTaskStore()
    taskStore.addTask({
      id: 'password-check',
      name: 'encrypted.rar',
      type: 'decompression',
      sourceFiles: ['encrypted.rar'],
      outputPath: 'C:\\output\\encrypted',
    })
    taskStore.updateTaskStatus('password-check', 'extracting')
    const task = taskStore.tasks[0]
    task.stage = 'password-attempt'
    task.progress = 0
    task.currentPassword = '保险箱候选'
    task.passwordAttemptCurrent = 2
    task.passwordAttemptTotal = 2

    const wrapper = mount(GlobalProgressBar, {
      global: { plugins: [pinia] },
    })
    await wrapper.find('.progress-summary').trigger('click')

    expect(wrapper.text()).toContain('验证解压密码')
    expect(wrapper.text()).toContain('0%')
    expect(wrapper.text()).toContain('2/2')
    expect(wrapper.find('.progress-bar-fill').attributes('style')).toContain('width: 0%')
  })

  it('identifies special-compression workload kinds in the shared task panel', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const taskStore = useTaskStore()
    for (const [id, workloadKind] of [['image', 'image'], ['video', 'video'], ['pdf', 'pdf']] as const) {
      taskStore.addTask({ id, name: `${id}.fixture`, type: 'compression', workloadKind, sourceFiles: [`${id}.fixture`], outputPath: '' })
    }
    const wrapper = mount(GlobalProgressBar, { global: { plugins: [pinia] } })
    await wrapper.get('[data-testid="global-progress-summary"]').trigger('click')
    expect(wrapper.findAll('[data-testid="global-task-kind"]').map(item => item.text())).toEqual(['图片压缩', '视频压缩', 'PDF 优化'])
  })

  it('exposes real pause and resume controls without showing a running spinner while paused', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const taskStore = useTaskStore()
    taskStore.addTask({
      id: 'pause-control',
      name: 'large.rar',
      type: 'decompression',
      sourceFiles: ['large.rar'],
      outputPath: 'C:\\output\\large',
    })
    taskStore.updateTaskStatus('pause-control', 'extracting')

    const wrapper = mount(GlobalProgressBar, { global: { plugins: [pinia] } })
    await wrapper.get('[data-testid="global-progress-summary"]').trigger('click')
    await wrapper.get('[data-testid="pause-task"]').trigger('click')

    expect(tauriMocks.invoke).toHaveBeenCalledWith('pause_archive_task', { taskId: 'pause-control' })
    expect(taskStore.tasks[0].status).toBe('paused')
    expect(wrapper.find('[data-testid="global-progress-summary"] .pi-pause-circle').exists()).toBe(true)
    expect(wrapper.find('[data-testid="global-progress-summary"] .pi-spinner').exists()).toBe(false)

    await wrapper.get('[data-testid="resume-task"]').trigger('click')
    expect(tauriMocks.invoke).toHaveBeenCalledWith('resume_archive_task', { taskId: 'pause-control' })
    expect(taskStore.tasks[0].status).toBe('extracting')
  })
})

it('1542 opens the failed extraction correction without executing or overwriting the original task',async()=>{
 const pinia=createPinia();setActivePinia(pinia);const tasks=useTaskStore()
 tasks.addTask({id:'failed-extraction',name:'a.zip',type:'decompression',sourceFiles:['C:/a.zip'],outputPath:'D:/out'})
 tasks.failTask('failed-extraction','[archive-inspection:missing-volume] 缺少 a.z02');await tasks.waitForHistoryPersistence('failed-extraction')
 const original=JSON.stringify(tasks.tasks[0]);const wrapper=mount(GlobalProgressBar,{global:{plugins:[pinia]}})
 await wrapper.get('.progress-summary').trigger('click');await wrapper.get('[data-testid="global-task-prepare-retry"]').trigger('click')
 expect(tasks.recoveryTaskId).toBe('failed-extraction');expect(window.location.hash).toBe('#/decompress')
 expect(JSON.stringify(tasks.tasks[0])).toBe(original);expect(commandMocks.decompressFile).not.toHaveBeenCalled();wrapper.unmount()
})
