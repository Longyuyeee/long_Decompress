import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { usePdfOptimizationBatch, type PdfBatchSource } from '../usePdfOptimizationBatch'
import { useVideoCompressionBatch, type VideoBatchSource } from '../useVideoCompressionBatch'
import { useTaskStore } from '@/stores/task'
import { useMediaBatchSession } from '../useMediaBatchSession'
import { usePdfWorkspaceStore } from '@/stores/pdfWorkspace'
import { shallowMount } from '@vue/test-utils'
import PdfCompressionWorkspace from '@/components/compression/PdfCompressionWorkspace.vue'

const mocks = vi.hoisted(() => ({ invoke: vi.fn() }))
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn(async () => vi.fn()) }))
vi.mock('@tauri-apps/api/tauri', () => ({ invoke: mocks.invoke }))
vi.mock('@tauri-apps/api/dialog', () => ({ open: vi.fn(), save: vi.fn(), message: vi.fn(), ask: vi.fn() }))

const source = { id: 'one', name: 'one.pdf', path: 'C:/one.pdf', mode: 'lossless-organization', confirmedLossyImageChanges: false, allowLargerOutput: false } satisfies PdfBatchSource
const video = { id: 'one', name: 'one.mp4', path: 'C:/one.mp4', settings: {}, plan: { streamChanges: [] } } as VideoBatchSource
const cases = [
  { kind: 'pdf', plan: 'plan_pdf_optimization_destination', compress: 'compress_pdf_file', open: () => {
    const batch = usePdfOptimizationBatch()
    return { run: () => batch.runPdfBatch([source, { ...source, id: 'two' }], null, true), cancel: batch.cancelPdfBatch }
  } },
  { kind: 'video', plan: 'plan_video_compression_destination', compress: 'compress_video_file', open: () => {
    const batch = useVideoCompressionBatch()
    return { run: () => batch.runVideoBatch([video, { ...video, id: 'two' }], null, true), cancel: batch.cancelVideoBatch }
  } },
]

describe.each(cases)('$kind：离开页面再回来仍控制原批次', ({ open, plan, compress, kind }) => {
  beforeEach(() => { setActivePinia(createPinia()); mocks.invoke.mockReset() })

  it('历史草稿的独立目录和原任务关联进入实际执行载荷，不继承其他任务全局目录', async () => {
    mocks.invoke.mockImplementation(async command => {
      if (command === plan) throw new Error('test planning failure')
    })
    if (kind === 'pdf') await usePdfOptimizationBatch().runPdfBatch([{ ...source, retryOfTaskId: 'old-pdf', outputDirectory: 'E:/restored' }], 'D:/global', true)
    else await useVideoCompressionBatch().runVideoBatch([{ ...video, retryOfTaskId: 'old-video', outputDirectory: 'E:/restored' }], 'D:/global', true)
    expect(mocks.invoke).toHaveBeenCalledWith(plan, expect.objectContaining({ outputDirectory: 'E:/restored' }))
    expect(useTaskStore().tasks[0]).toMatchObject({ retryOfTaskId: `old-${kind}`, executionConfig: { outputDirectory: 'E:/restored' } })
    expect(mocks.invoke).toHaveBeenCalledWith('save_task_history', expect.objectContaining({ record: expect.objectContaining({ retryOfTaskId: `old-${kind}`, status: 'failed' }) }))
  })

  it('我还在等输出路径规划，回来不能再次启动，并且取消后不应开始编码', async () => {
    let resolvePlan!: (value: unknown) => void
    mocks.invoke.mockImplementation((command: string) => command === plan
      ? new Promise(resolve => { resolvePlan = resolve }) : Promise.resolve())
    const first = open()
    const pending = first.run()
    await vi.waitFor(() => expect(resolvePlan).toBeTypeOf('function'))
    const reopened = open()
    await expect(reopened.run()).rejects.toThrow('正在运行')
    await reopened.cancel()
    resolvePlan({ destination: 'C:/out/result' })
    const results = await pending
    expect(results.map(result => result.status)).toEqual(['cancelled'])
    expect(mocks.invoke.mock.calls.filter(([command]) => command === compress)).toHaveLength(0)
    expect(useTaskStore().tasks).toHaveLength(1)
  })

  it('我切页回来取消，必须取消正在编码的原任务，且不要启动下一项', async () => {
    let rejectCompression!: (reason: unknown) => void
    mocks.invoke.mockImplementation((command: string) => {
      if (command === plan) return Promise.resolve({ destination: 'C:/out/result' })
      if (command === compress) return new Promise((_resolve, reject) => { rejectCompression = reject })
      if (command === 'cancel_compression') rejectCompression(new Error('CANCELLED'))
      return Promise.resolve()
    })
    const pending = open().run()
    await vi.waitFor(() => expect(rejectCompression).toBeTypeOf('function'))
    const reopened = open()
    await reopened.cancel()
    expect(mocks.invoke.mock.calls.filter(([command]) => command === 'cancel_compression')).toHaveLength(1)
    const results = await pending
    expect(results.map(result => result.status)).toEqual(['cancelled'])
    expect(useTaskStore().tasks).toHaveLength(1)
    expect(useTaskStore().tasks[0]).toMatchObject({ status: 'cancelled', workloadKind: kind })
    expect(useMediaBatchSession(kind as 'pdf' | 'video').isRunning.value).toBe(false)
  })

  it('取消后的历史还在保存时，不允许新批次覆盖控制器；保存结束后可以重试', async () => {
    let finishHistory!: (saved: boolean) => void
    vi.spyOn(useTaskStore(), 'waitForHistoryPersistence').mockImplementation(() => new Promise(resolve => { finishHistory = resolve }))
    mocks.invoke.mockImplementation((command: string) => {
      if (command === plan) return Promise.reject(new Error('destination unavailable'))
      return Promise.resolve()
    })
    const pending = open().run()
    await vi.waitFor(() => expect(finishHistory).toBeTypeOf('function'))
    await expect(open().run()).rejects.toThrow('正在运行')
    await open().cancel()
    finishHistory(false)
    await expect(pending).resolves.toMatchObject([{ status: 'failed', error: expect.stringContaining('destination unavailable') }])
    expect(useMediaBatchSession(kind as 'pdf' | 'video').isRunning.value).toBe(false)
  })

  it('取消命令先返回时，仍以原压缩命令的发布结果为准', async () => {
    const path = 'D:/published'
    let finish!: (output: unknown) => void
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === plan) return { destination: path }
      if (command === compress) return new Promise(resolve => { finish = resolve })
    })
    const pending = open().run()
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'))
    await open().cancel()
    expect(useTaskStore().tasks[0].status).toBe('cancelling')
    finish({ path, inputBytes: 100, outputBytes: 80, verified: {
      outputFacts: { pageCount: 1 }, container: 'mp4', visibleWidth: 640, visibleHeight: 360, durationMs: 1000, videoCodec: 'h264',
    } })
    expect(await pending).toMatchObject([{ status: 'published', destination: path }])
    expect(useTaskStore().tasks[0]).toMatchObject({ status: 'completed', outputPath: path, outputBytes: 80 })
    expect(mocks.invoke).toHaveBeenCalledWith('save_task_history', expect.objectContaining({ record: expect.objectContaining({ status: 'completed' }) }))
  })
})

it('不同工作区和应用实例互不取消，也不共享 PDF 草稿', () => {
  setActivePinia(createPinia())
  const pdf = useMediaBatchSession('pdf')
  pdf.isRunning.value = true
  expect(useMediaBatchSession('video').isRunning.value).toBe(false)
  const workspace = usePdfWorkspaceStore()
  workspace.outputDirectory = 'C:/chosen'
  expect(usePdfWorkspaceStore().outputDirectory).toBe('C:/chosen')
  setActivePinia(createPinia())
  expect(useMediaBatchSession('pdf').isRunning.value).toBe(false)
  expect(usePdfWorkspaceStore().outputDirectory).toBe('')
})

it('PDF 页面销毁重建后仍显示原文件与取消操作，但不保留未提交的密码输入', () => {
  const pinia = createPinia()
  setActivePinia(pinia)
  const workspace = usePdfWorkspaceStore()
  workspace.items.push({ id: 'draft', path: 'C:/report.pdf', name: '报告.pdf', status: 'ready', report: null,
    mode: 'lossless-organization', password: 'not-submitted', riskConfirmed: false, frozen: true,
    allowLargerOutput: false, taskId: 'original-task', error: '' })
  workspace.outputDirectory = 'C:/chosen'
  useMediaBatchSession('pdf').isRunning.value = true
  const first = shallowMount(PdfCompressionWorkspace, { global: { plugins: [pinia], stubs: { Teleport: false } } })
  first.unmount()
  expect(workspace.items[0].password).toBe('')
  const reopened = shallowMount(PdfCompressionWorkspace, { global: { plugins: [pinia], stubs: { Teleport: false } } })
  expect(reopened.text()).toContain('报告.pdf')
  expect(reopened.find('[data-testid="pdf-cancel-batch"]').exists()).toBe(true)
  expect(reopened.find('[data-testid="pdf-start-batch"]').exists()).toBe(false)
  expect(workspace.outputDirectory).toBe('C:/chosen')
  expect(workspace.items[0].taskId).toBe('original-task')
  reopened.unmount()
})

it('同一份 PDF 的分析尚未返回时，切页回来不会重复启动分析', async () => {
  const pinia = createPinia()
  setActivePinia(pinia)
  mocks.invoke.mockReset()
  let finish!: (report: unknown) => void
  mocks.invoke.mockImplementation(async command => {
    if (command === 'analyze_pdf_input') return new Promise(resolve => { finish = resolve })
  })
  const workspace = usePdfWorkspaceStore()
  workspace.items.push({ id: 'reading', path: 'C:/report.pdf', name: '报告.pdf', status: 'analyzing', report: null,
    mode: 'lossless-organization', password: '', riskConfirmed: false, frozen: false,
    allowLargerOutput: false, taskId: null, error: '' })
  const first = shallowMount(PdfCompressionWorkspace, { global: { plugins: [pinia] } })
  first.unmount()
  const reopened = shallowMount(PdfCompressionWorkspace, { global: { plugins: [pinia] } })
  const calls = mocks.invoke.mock.calls.filter(([command]) => command === 'analyze_pdf_input')
  finish({ passwordState: 'required', analysisComplete: false, blockingReasons: [] })
  await vi.waitFor(() => expect(workspace.items[0].status).toBe('password-required'))
  reopened.unmount()
  expect(calls).toHaveLength(1)
})
