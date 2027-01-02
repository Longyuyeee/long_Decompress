import { useUIStore } from '@/stores/ui'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { statSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineComponent, nextTick } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import CompressionView from '../CompressionView.vue'
import SpecialCompressionView from '../SpecialCompressionView.vue'
import { useAppStore } from '@/stores/app'
import { useCompressionStore } from '@/stores/compression'
import { useTaskStore } from '@/stores/task'
import { open } from '@tauri-apps/api/dialog'

const mocks = vi.hoisted(() => ({
  compressFiles: vi.fn(),
  preflightOperationResources: vi.fn(),
  checkRarCompressionSupport: vi.fn(),
  openRarDownloadPage: vi.fn(),
  installWinRarWithWinget: vi.fn(),
  getFileInfo: vi.fn(),
  planImageCompressionDestination: vi.fn(),
  compressImageFile: vi.fn(),
  planVideoCompression: vi.fn(),
  planVideoCompressionDestination: vi.fn(),
  compressVideoFile: vi.fn(),
  openVideoOutputWithDefaultApplication: vi.fn(),
  analyzePdfInput: vi.fn(),
  planPdfOptimizationDestination: vi.fn(),
  compressPdfFile: vi.fn(),
  openPdfOutputWithDefaultApplication: vi.fn(),
  invoke: vi.fn(),
  ask: vi.fn(),
}))

vi.mock('@tauri-apps/api/tauri', () => ({
  invoke: mocks.invoke,
  convertFileSrc: (path: string) => `asset://localhost/${encodeURIComponent(path)}`,
}))
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn(async () => vi.fn()) }))
vi.mock('@tauri-apps/api/dialog', () => ({ ask: mocks.ask, open: vi.fn() }))
vi.mock('@/composables/useTauriCommands', () => ({
  useTauriCommands: () => ({
    compressFiles: mocks.compressFiles,
    preflightOperationResources: mocks.preflightOperationResources,
    checkRarCompressionSupport: mocks.checkRarCompressionSupport,
    openRarDownloadPage: mocks.openRarDownloadPage,
    installWinRarWithWinget: mocks.installWinRarWithWinget,
    getFileInfo: mocks.getFileInfo,
    planImageCompressionDestination: mocks.planImageCompressionDestination,
    compressImageFile: mocks.compressImageFile,
    planVideoCompression: mocks.planVideoCompression,
    planVideoCompressionDestination: mocks.planVideoCompressionDestination,
    compressVideoFile: mocks.compressVideoFile,
    openVideoOutputWithDefaultApplication: mocks.openVideoOutputWithDefaultApplication,
    analyzePdfInput: mocks.analyzePdfInput,
    planPdfOptimizationDestination: mocks.planPdfOptimizationDestination,
    compressPdfFile: mocks.compressPdfFile,
    openPdfOutputWithDefaultApplication: mocks.openPdfOutputWithDefaultApplication,
  }),
}))

const DropzoneStub = defineComponent({
  name: 'EnhancedFileDropzone',
  emits: ['files-selected'],
  template: '<button class="dropzone-stub" type="button">add source</button>',
})

const mountView = (pinia = createPinia()) => mount(CompressionView, {
  global: {
    plugins: [pinia],
    stubs: {
      EnhancedFileDropzone: DropzoneStub,
      CompressionSettingsPanel: true,
      GlobalSettingsModal: true,
      Transition: false,
      Teleport: true,
    },
  },
})

const mountSpecialView = (pinia = createPinia()) => mount(SpecialCompressionView, {
  global: {
    plugins: [pinia],
    stubs: {
      EnhancedFileDropzone: DropzoneStub,
      Transition: false,
      Teleport: true,
    },
  },
})

const source = (path = 'C:/input/sample.txt') => ({
  name: 'sample.txt',
  path,
  size: 12,
  type: 'text/plain',
  isDirectory: false,
})

const videoPlan = (preset: 'clear' | 'balanced' | 'small' = 'balanced') => ({
  probe: {
    source: 'C:/input/rotated.mp4',
    inputBytes: 22_769,
    container: 'mov,mp4,m4a,3gp,3g2,mj2',
    durationMs: 1_000,
    overallBitRate: 182_152,
    primaryVideo: {
      index: 0,
      codec: 'h264',
      profile: 'Main',
      encodedWidth: 640,
      encodedHeight: 360,
      visibleWidth: 360,
      visibleHeight: 640,
      rotationDegrees: 90,
      pixelFormat: 'yuv420p',
      colorTransfer: null,
      hdr: false,
      nominalFrameRate: '25/6',
      averageFrameRate: '25/8',
      averageFrameRateMilli: 3_125,
      frameRateMode: 'variable',
      bitRate: 80_000,
      default: true,
    },
    videoStreamCount: 1,
    audioStreams: [{ index: 1, codec: 'aac', channels: 1, sampleRate: 48_000, bitRate: 69_000, language: null, default: true }],
    subtitleStreams: [{ index: 2, codec: 'mov_text', language: null, default: true, forced: false }],
    chapterCount: 0,
    attachedPictureCount: 0,
    policy: {
      container: 'output-mp4', video: 'transcode-h264-mf-software', audio: 'preserve-primary-as-aac-when-present',
      additionalAudio: 'drop-with-explicit-warning', subtitles: 'drop-with-explicit-warning', chapters: 'drop-with-explicit-warning',
      attachedPictures: 'drop-with-explicit-warning', rotation: 'normalize-to-visible-pixel-orientation',
      variableFrameRate: 'preserve-input-timestamps', hdr: 'refuse-before-encoding',
    },
    warnings: ['VIDEO_PROBE_SUBTITLES_WILL_BE_DROPPED: explicit confirmation is required before encoding'],
    blockingReasons: [],
  },
  preset: {
    preset, label: preset, videoBitsPerPixelMilli: 75, minimumVideoBitRate: 800_000,
    maximumVideoBitRate: 8_000_000, audioBitRate: 128_000, defaultMaxWidth: 720, defaultMaxHeight: 1_280,
  },
  effectiveMaxWidth: 720,
  effectiveMaxHeight: 1_280,
  outputWidth: 360,
  outputHeight: 640,
  willResize: false,
  willUpscale: false,
  aspectRatioPolicy: 'preserve-within-even-dimension-rounding',
  targetVideoBitRate: 800_000,
  targetAudioBitRate: 128_000,
  estimatedOutput: {
    isEstimate: true,
    lowBytes: 92_800,
    highBytes: 145_000,
    basis: 'duration-output-pixels-average-frame-rate-and-quality-bitrate-envelope',
    disclaimer: 'estimate-only; source complexity, VFR timing and encoder behavior can change the final size',
  },
  streamChanges: [
    'VIDEO_PLAN_ROTATION_NORMALIZED: 90 degree metadata will be applied to visible pixels',
    'VIDEO_PROBE_SUBTITLES_WILL_BE_DROPPED: explicit confirmation is required before encoding',
  ],
  requiresExplicitConfirmation: true,
  canEncode: true,
})

const pdfReport = (overrides: Record<string, unknown> = {}) => ({
  source: 'C:/input/form.pdf', inputBytes: 4096, analysisComplete: true, pageCount: 1,
  encrypted: false, passwordState: 'not-required', hasDigitalSignature: false,
  signatureFieldNames: [], hasFormFields: true, formFieldNames: ['full_name'],
  hasAttachments: false, attachmentNames: [], outlineCount: 0, warnings: [], blockingReasons: [],
  ...overrides,
})

describe('CompressionView', () => {
  it('batch1543 filters real job rows, clears hidden selections and reveals new drafts', async () => {
    const wrapper=mountView();const store=useCompressionStore();[source('C:/one.txt'),source('D:/two.txt')].forEach(file=>store.addFile(file));await nextTick()
    const tasks=useTaskStore();tasks.addTask({id:'batch1543',name:'one.zip',type:'compression',sourceFiles:['C:/one.txt'],outputPath:'C:/one.zip'});tasks.tasks[0].status='completed';store.selectedFiles[0].taskId='batch1543';await nextTick()
    await wrapper.get('[data-testid="compression-group-checkbox"]').trigger('click');expect(wrapper.find('[data-testid="batch-config-bar"]').exists()).toBe(true)
    await wrapper.get('[data-testid="task-scope-completed"]').trigger('click');expect(wrapper.find('[data-testid="batch-config-bar"]').exists()).toBe(false);expect(wrapper.findAll('[data-testid="compression-draft-row"]')).toHaveLength(1)
    await wrapper.get('[data-testid="task-scope-attention"]').trigger('click');expect(wrapper.find('[data-testid="task-scope-empty"]').exists()).toBe(true)
    store.addFile(source('E:/new.txt'));await nextTick();expect(wrapper.get('[data-testid="task-scope-pending"]').attributes('aria-pressed')).toBe('true');expect(wrapper.findAll('[data-testid="compression-draft-row"]')).toHaveLength(2);expect(tasks.tasks[0].status).toBe('completed');wrapper.unmount()
  })

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    mocks.invoke.mockResolvedValue('{}')
    mocks.compressFiles.mockResolvedValue(undefined)
    mocks.planPdfOptimizationDestination.mockResolvedValue({ destination: 'C:/output/form.organized.pdf' })
    mocks.compressPdfFile.mockResolvedValue({
      path: 'C:/output/form.organized.pdf', inputBytes: 4096, outputBytes: 3072,
      savingsRatio: 0.25, outputSha256: 'a'.repeat(64), markOfTheWeb: 'not-present',
      verified: {
        outputBytes: 3072, outputSha256: 'a'.repeat(64),
        sourceFacts: { pageCount: 1, encrypted: false, pageMediaBoxes: [['0', '0', '612', '792']], formFields: [], annotations: [], outlines: [], attachments: [] },
        outputFacts: { pageCount: 1, encrypted: false, pageMediaBoxes: [['0', '0', '612', '792']], formFields: [], annotations: [], outlines: [], attachments: [] },
      },
    })
    mocks.preflightOperationResources.mockResolvedValue({
      operation: 'compression',
      outputPath: 'C:/input/sample.zip',
      probePath: 'C:/input/sample.zip',
      mountPoint: 'C:/',
      fileSystem: 'NTFS',
      location: 'local',
      medium: 'ssd',
      totalBytes: 1_000_000_000,
      availableBytes: 900_000_000,
      estimatedOutputBytes: 13,
      requiredBytes: 134_217_741,
      reserveBytes: 134_217_728,
      estimateSource: 'provided_estimate',
      estimateReliable: false,
      status: 'ready',
      canStart: true,
      summary: '空间充足',
      warnings: [],
    })
    mocks.checkRarCompressionSupport.mockResolvedValue({ available: true, message: 'ready' })
    mocks.installWinRarWithWinget.mockResolvedValue({ available: true, encoder_path: 'C:/Program Files/WinRAR/Rar.exe', message: 'ready' })
    mocks.getFileInfo.mockResolvedValue(null)
    mocks.planImageCompressionDestination.mockResolvedValue({
      status: 'ready',
      destination: 'C:/output/transparent.compressed.png',
    })
    mocks.compressImageFile.mockResolvedValue(undefined)
    mocks.planVideoCompression.mockImplementation(async request => videoPlan(request.preset))
    mocks.planVideoCompressionDestination.mockResolvedValue({ destination: 'C:/output/rotated.compressed.mp4' })
    mocks.compressVideoFile.mockResolvedValue({
      path: 'C:/output/rotated.compressed.mp4',
      inputBytes: 22_769,
      outputBytes: 12_000,
      savingsRatio: 0.4729,
      markOfTheWeb: 'not-present',
      verified: {
        encodedBytes: 12_000,
        container: 'mp4',
        durationMs: 1_000,
        durationDifferenceMs: 0,
        durationToleranceMs: 250,
        videoCodec: 'h264',
        audioCodec: 'aac',
        encodedWidth: 360,
        encodedHeight: 640,
        visibleWidth: 360,
        visibleHeight: 640,
        rotationDegrees: 0,
        decodedVideoFrames: 4,
      },
    })
    mocks.analyzePdfInput.mockResolvedValue(pdfReport())
    mocks.ask.mockResolvedValue(true)
  })

  it('accepts a selected file and runs a complete compression job', async () => {
    const wrapper = mountView()
    const dropzone = wrapper.findComponent(DropzoneStub)
    dropzone.vm.$emit('files-selected', [source()])
    await nextTick()

    const appStore = useAppStore()
    const compressionStore = useCompressionStore()
    const taskStore = useTaskStore()
    expect(compressionStore.selectedFiles).toHaveLength(1)

    const startButton = wrapper.findAll('button').find(button => button.attributes('data-testid') === 'start-compression')
    expect(startButton).toBeTruthy()
    await startButton!.trigger('click')
    await flushPromises()

    expect(mocks.compressFiles).toHaveBeenCalledWith(
      expect.any(String),
      ['C:/input/sample.txt'],
      'C:/input/sample.zip',
      expect.objectContaining({ format: 'zip', level: 6 }),
    )
    expect(mocks.preflightOperationResources).toHaveBeenCalledWith(expect.objectContaining({
      operation: 'compression',
      outputPath: 'C:/input/sample.zip',
      sourcePaths: ['C:/input/sample.txt'],
      estimatedOutputBytes: 13,
      estimateReliable: true,
    }))
    expect(taskStore.tasks).toHaveLength(1)
    expect(taskStore.tasks[0].status).toBe('completed')
    expect(compressionStore.selectedFiles).toHaveLength(1)
    expect(compressionStore.selectedFiles[0].taskId).toBe(taskStore.tasks[0].id)
    expect(wrapper.text()).toContain('sample.txt')
    expect(wrapper.text()).toContain(appStore.t('tasks.status.completed'))
    expect(useUIStore().notifications[0].type).toBe('success')
    expect(appStore.successMessage).toBeNull()

    const clear = wrapper.findAll('button').find(button => button.text().includes('清除已结束'))
    expect(clear).toBeTruthy()
    await clear!.trigger('click')
    expect(compressionStore.selectedFiles).toHaveLength(0)
    expect(taskStore.tasks).toHaveLength(0)
  })

  it('round7 reserves typed names and resolves automatic collisions consistently through history', async () => {
    const view = mountView()
    try {
      const store = useCompressionStore()
      store.globalSettings.format = 'tar.gz'
      store.addFile(source('C:/input/sample.txt'))
      store.addFile(source('C:/input/Sample.md'))
      store.addFile({ ...source('C:/input/notes.txt'), settings: { ...store.globalSettings, filename: 'sample (2)' } })
      store.addFile(source('D:/other/sample.csv'))
      await nextTick()
      const rows = view.findAll('[data-testid="compression-draft-row"]')
      expect(rows[1].text()).toContain('Sample (3).tar.gz')
      expect(rows[3].text()).toContain('sample.tar.gz')
      await view.get('[data-testid="start-compression"]').trigger('click')
      await flushPromises()
      const task = useTaskStore().tasks.find(item => item.outputPath === 'C:/input/Sample (3).tar.gz')
      expect(task?.executionConfig).toMatchObject({ settings: { filename: 'Sample (3)' } })
      expect(mocks.compressFiles).toHaveBeenCalledTimes(4)
    } finally { view.unmount() }
  })

  it('round7 stops before the first write on two explicitly identical archive names', async () => {
    const view = mountView()
    try {
      const store = useCompressionStore()
      for (const name of ['a.txt', 'b.md']) {
        store.addFile({ ...source('C:/input/' + name), settings: { ...store.globalSettings, filename: 'final' } })
      }
      await nextTick()
      await view.get('[data-testid="start-compression"]').trigger('click')
      await flushPromises()
      expect(mocks.compressFiles).not.toHaveBeenCalled()
      expect(useAppStore().error).toContain('final.zip')
      expect(store.selectedFiles[1].expanded).toBe(true)
    } finally { view.unmount() }
  })

  it.each(['gz', 'bz2', 'xz', 'zst', 'lz4', 'br'])('preserves the source suffix in default single-stream names: %s', async format => {
    const wrapper = mountView()
    useCompressionStore().globalSettings.format = format as any
    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [source()])
    await nextTick()
    const start = wrapper.findAll('button').find(button => button.attributes('data-testid') === 'start-compression')
    await start!.trigger('click'); await flushPromises()
    expect(mocks.compressFiles).toHaveBeenCalledWith(expect.any(String), ['C:/input/sample.txt'], `C:/input/sample.txt.${format}`, expect.objectContaining({ format }))
    expect(useTaskStore().tasks[0].executionConfig).toMatchObject({ settings: { filename: 'sample.txt' } })
    wrapper.unmount()
  })

  it.each([false, true])('ignores retired fast-packing settings in real task payloads: %s', async enabled => {
    const wrapper = mountView()
    useCompressionStore().globalSettings.fastPack = enabled
    useCompressionStore().globalSettings.zipPasswordEncoding = 'windows_local'
    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [source()])
    await nextTick()
    const start = wrapper.findAll('button').find(button => button.attributes('data-testid') === 'start-compression')
    await start!.trigger('click')
    await flushPromises()
    expect(mocks.compressFiles).toHaveBeenCalledWith(expect.any(String), ['C:/input/sample.txt'], 'C:/input/sample.zip', expect.objectContaining({ fast_pack: false }))
    expect(useTaskStore().tasks[0].compressionOptions?.fast_pack).toBe(false)
    expect(useTaskStore().tasks[0].compressionOptions?.zip_password_encoding).toBe('windows_local')
    expect(mocks.compressFiles).toHaveBeenCalledWith(expect.any(String), expect.any(Array), expect.any(String), expect.objectContaining({ zip_password_encoding: 'windows_local' }))
    expect(useTaskStore().tasks[0].executionConfig).toMatchObject({
      schemaVersion: 1, kind: 'archive-compression', outputDirectory: 'C:/input', passwordRequired: false,
      settings: { filename: 'sample', format: 'zip', fastPack: false },
    })
    wrapper.unmount()
  })

  it('starts a history draft only on my click and preserves the original task link', async () => {
    const wrapper = mountView()
    const store = useCompressionStore()
    store.addHistoryDraft([source()], '重试照片', { ...store.globalSettings, filename: '再次打包', fastPack: true }, 'D:/output', 'original-task')
    await nextTick()
    expect(mocks.compressFiles).not.toHaveBeenCalled()
    const start = wrapper.findAll('button').find(button => button.attributes('data-testid') === 'start-compression')
    await start!.trigger('click')
    await flushPromises()
    expect(mocks.compressFiles).toHaveBeenCalledWith(expect.any(String), ['C:/input/sample.txt'], 'D:/output/再次打包.zip', expect.objectContaining({ fast_pack: false, delete_after: false }))
    expect(useTaskStore().tasks[0]).toMatchObject({ retryOfTaskId: 'original-task', executionConfig: { kind: 'archive-compression', settings: { filename: '再次打包', fastPack: false } } })
    wrapper.unmount()
  })

  it('passes the selected 7z solid mode to the native compression command', async () => {
    const wrapper = mountView()
    const compressionStore = useCompressionStore()
    compressionStore.globalSettings.format = '7z'
    compressionStore.globalSettings.createSolidArchive = true
    compressionStore.globalSettings.encryptFilenames = true
    compressionStore.globalSettings.password = 'header-password'
    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [source()])
    await nextTick()

    const startButton = wrapper.findAll('button').find(
      button => button.attributes('data-testid') === 'start-compression',
    )
    await startButton!.trigger('click')
    await flushPromises()

    expect(mocks.compressFiles).toHaveBeenCalledWith(
      expect.any(String),
      ['C:/input/sample.txt'],
      'C:/input/sample.7z',
      expect.objectContaining({ format: '7z', create_solid_archive: true, encrypt_filenames: true }),
    )
    expect(useTaskStore().tasks[0].executionConfig).toMatchObject({ settings: { encryptFilenames: true }, passwordRequired: true })
  })

  it('blocks an empty Explorer encryption draft even after clearing a password in batch settings', async () => {
    const wrapper = mountView()
    const store = useCompressionStore()
    store.addExplorerDraft([source()], 'private', 'C:/input', 'encrypted')
    const group = store.groups[0]
    const submit = async () => {
      await nextTick()
      await wrapper.get('[data-testid="start-compression"]').trigger('click')
      await flushPromises()
    }
    await submit()
    expect(mocks.compressFiles).not.toHaveBeenCalled()
    store.updateGroupSettings(group.id, { ...group.settings!, password: 'test-only-secret' })
    store.applyBatchConfiguration([group.id], { password: '' })
    await submit()
    expect(mocks.compressFiles).not.toHaveBeenCalled()
    expect(group.requireEncryption).toBe(true)
    expect(useAppStore().error).toContain('密码')
    store.updateGroupSettings(group.id, { ...group.settings!, password: 'test-only-secret' })
    await submit()
    expect(mocks.compressFiles).toHaveBeenCalledTimes(1)
    expect(mocks.compressFiles.mock.calls[0][3]).toMatchObject({ password:'test-only-secret' })
    expect(useAppStore().error).toBeNull()
    wrapper.unmount()
  })

  it('does not start filename-encrypted compression without a password', async () => {
    const wrapper = mountView()
    const store = useCompressionStore()
    store.globalSettings.format = '7z'
    store.globalSettings.encryptFilenames = true
    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [source()])
    await nextTick()
    await wrapper.get('[data-testid="start-compression"]').trigger('click')
    await flushPromises()
    expect(mocks.compressFiles).not.toHaveBeenCalled()
    expect(useTaskStore().tasks).toHaveLength(0)
    expect(useAppStore().error).toContain('请先填写压缩密码')
    store.globalSettings.password = 'new password'
    await wrapper.get('[data-testid="start-compression"]').trigger('click')
    await flushPromises()
    expect(mocks.compressFiles).toHaveBeenCalledTimes(1)
    expect(useAppStore().error).toBeNull()
    wrapper.unmount()
  })

  it('confirms non-native password formats before creating an encrypted 7z', async () => {
    const wrapper = mountView()
    const compressionStore = useCompressionStore()
    compressionStore.globalSettings.format = 'tar.gz'
    compressionStore.globalSettings.password = 'secret'
    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [source()])
    await nextTick()

    const startButton = wrapper.findAll('button').find(
      button => button.attributes('data-testid') === 'start-compression',
    )
    await startButton!.trigger('click')
    await flushPromises()

    expect(mocks.ask).toHaveBeenCalledWith(
      expect.stringContaining('TAR.GZ'),
      expect.objectContaining({ type: 'warning' }),
    )
    expect(mocks.compressFiles).toHaveBeenCalledWith(
      expect.any(String),
      ['C:/input/sample.txt'],
      'C:/input/sample.7z',
      expect.objectContaining({ format: '7z', password: 'secret' }),
    )
  })

  it('does not create a task when encrypted 7z conversion is declined', async () => {
    mocks.ask.mockResolvedValueOnce(false)
    const wrapper = mountView()
    const compressionStore = useCompressionStore()
    compressionStore.globalSettings.format = 'tar.gz'
    compressionStore.globalSettings.password = 'secret'
    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [source()])
    await nextTick()

    const startButton = wrapper.findAll('button').find(
      button => button.attributes('data-testid') === 'start-compression',
    )
    await startButton!.trigger('click')
    await flushPromises()

    expect(mocks.compressFiles).not.toHaveBeenCalled()
    expect(useTaskStore().tasks).toHaveLength(0)
  })

  it('aligns each draft row into archive name, source path, and status-progress columns', async () => {
    const wrapper = mountView()
    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [source()])
    await nextTick()

    const header = wrapper.get('[data-testid="compression-table-header"]')
    expect(header.get('[data-testid="compression-name-header"]').text()).toBe('压缩包名称')
    expect(header.get('[data-testid="compression-source-header"]').text()).toBe('源文件路径')
    expect(header.get('[data-testid="compression-status-header"]').text()).toBe('压缩状态与进度')
    expect(header.element.parentElement?.classList.contains('compression-task-region')).toBe(true)
    expect(header.element.nextElementSibling?.classList.contains('compression-task-list')).toBe(true)

    const row = wrapper.get('[data-testid="compression-draft-row"]')
    expect(row.get('[data-testid="compression-archive-name"]').text()).toContain('sample.zip')
    expect(row.get('[data-testid="compression-source-path"]').text()).toContain('C:/input/sample.txt')
    expect(row.get('[data-testid="compression-status-progress"]').text()).toContain(
      useAppStore().t('compress.status.pending'),
    )
  })

  it('blocks compression before the engine when resource capacity is insufficient', async () => {
    mocks.preflightOperationResources.mockResolvedValueOnce({
      operation: 'compression',
      outputPath: 'C:/input/sample.zip',
      probePath: 'C:/input/sample.zip',
      mountPoint: 'C:/',
      fileSystem: 'NTFS',
      location: 'local',
      medium: 'ssd',
      totalBytes: 1_000,
      availableBytes: 100,
      estimatedOutputBytes: 13,
      requiredBytes: 134_217_741,
      reserveBytes: 134_217_728,
      estimateSource: 'provided_estimate',
      estimateReliable: false,
      status: 'blocked',
      canStart: false,
      summary: '目标盘空间不足',
      warnings: [],
    })
    const wrapper = mountView()
    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [source()])
    await nextTick()
    const startButton = wrapper.findAll('button').find(
      button => button.attributes('data-testid') === 'start-compression',
    )
    await startButton!.trigger('click')
    await flushPromises()

    expect(mocks.compressFiles).not.toHaveBeenCalled()
    expect(useTaskStore().tasks[0]).toMatchObject({
      status: 'failed',
      error: '目标盘空间不足',
      resourcePreflight: { status: 'blocked', canStart: false },
    })
    expect(useTaskStore().tasks[0].logs.some(log => log.message.includes('资源预检'))).toBe(true)
    wrapper.unmount()
  })

  it('batch1543 keeps one row and updates real progress and logs in place for the full lifecycle', async () => {
    let resolveCompression!: () => void
    mocks.compressFiles.mockImplementationOnce(() => new Promise<void>(resolve => {
      resolveCompression = resolve
    }))
    const wrapper = mountView()
    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [source()])
    await nextTick()
    await wrapper.get('[data-testid="task-scope-pending"]').trigger('click')
    await wrapper.get('[data-testid="compression-draft-row"]').trigger('click')

    const startButton = wrapper.findAll('button').find(
      button => button.attributes('data-testid') === 'start-compression',
    )
    await startButton!.trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-testid="task-scope-all"]').attributes('aria-pressed')).toBe('true')
    const compressionStore = useCompressionStore()
    const taskStore = useTaskStore()
    expect(compressionStore.selectedFiles).toHaveLength(1)
    expect(wrapper.findAll('[data-testid="compression-draft-row"]')).toHaveLength(1)
    expect(wrapper.text()).not.toContain('压缩任务')
    expect(taskStore.tasks[0].status).toBe('compressing')

    taskStore.tasks[0].progress = 42
    taskStore.tasks[0].stage = 'Compressing' as any
    taskStore.tasks[0].logs.push({
      task_id: taskStore.tasks[0].id,
      timestamp: new Date().toISOString(),
      message: '正在写入压缩数据',
      severity: 'info',
    })
    await nextTick()

    const execution = wrapper.get('[data-testid="compression-draft-execution"]')
    expect(execution.text()).toContain('压缩中')
    expect(execution.text()).toContain('42.00%')
    expect(execution.text()).toContain('正在写入压缩数据')

    resolveCompression()
    await flushPromises()
    expect(taskStore.tasks[0].status).toBe('completed')
    expect(wrapper.get('[data-testid="compression-draft-row"]').text()).toContain('已完成')
  })

  it('opens file details from the row while the leading checkbox only selects grouping', async () => {
    const wrapper = mountView()
    const compressionStore = useCompressionStore()
    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [source()])
    await nextTick()

    expect(compressionStore.selectedFiles[0].expanded).toBe(false)
    await wrapper.get('[data-testid="compression-draft-row"]').trigger('click')
    expect(compressionStore.selectedFiles[0].expanded).toBe(true)

    await wrapper.get('[data-testid="compression-group-checkbox"]').trigger('click')
    expect(compressionStore.selectedFiles[0].expanded).toBe(true)
    expect(wrapper.get('[data-testid="compression-grouping-actions"]').text()).toContain('打成一个包（1）')
    expect(wrapper.get('[data-testid="compression-top-actions"]').text()).not.toContain('打成一个包')
    expect(wrapper.text()).not.toContain('Stacking')
  })

  it('shows configuration and waiting execution details side by side before compression starts', async () => {
    const wrapper = mountView()
    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [source()])
    await nextTick()

    await wrapper.get('[data-testid="compression-draft-row"]').trigger('click')

    const details = wrapper.get('[data-testid="compression-draft-details"]')
    expect(wrapper.get('[data-testid="compression-draft-row"]').classes()).toContain('compression-job-row')
    expect(details.classes()).toContain('compression-detail-card')
    expect(details.find('[data-testid="compression-draft-config"]').exists()).toBe(true)
    const execution = details.get('[data-testid="compression-draft-execution"]')
    expect(execution.get('.execution-stage').attributes('aria-label')).toBe('阶段')
    expect(execution.text()).toContain('等待中')
    expect(execution.get('.execution-progress').attributes('aria-label')).toBe('进度')
    expect(execution.text()).toContain('0%')
    expect(execution.text()).toContain('压缩日志')
    expect(execution.text()).toContain('等待开始压缩')
  })

  it('allows editing inline immediately and keeps edited settings when global defaults change', async () => {
    const wrapper = mountView()
    const store = useCompressionStore()
    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [source()])
    await nextTick()
    await wrapper.get('[data-testid="compression-draft-row"]').trigger('click')
    expect(wrapper.find('[data-testid="compression-batch-config-mode"]').exists()).toBe(false)
    expect(store.selectedFiles[0].settings).toBeUndefined()
    const panel = wrapper.findComponent({ name: 'CompressionSettingsPanel' })
    expect(panel.exists()).toBe(true)
    panel.vm.$emit('update:modelValue', { ...store.globalSettings, level: 8 })
    await nextTick()
    store.globalSettings.level = 2
    store.globalOutputPath = 'D:/later'
    expect(store.selectedFiles[0].settings?.level).toBe(8)
    expect(store.getEffectiveOutputPath(store.selectedFiles[0].outputPath)).toBe('')
    wrapper.unmount()
  })

  it('round8 remembers a partial selection across navigation but not after a file is removed and added again', async () => {
    const pinia = createPinia()
    const view = mountView(pinia)
    const files = [source('C:/one.txt'), source('C:/two.txt')]
    view.findComponent(DropzoneStub).vm.$emit('files-selected', files)
    await nextTick()
    await view.get('[data-testid="compression-group-checkbox"]').trigger('click')
    view.unmount()
    const reopened = mountView(pinia)
    await nextTick()
    expect(reopened.get('[data-testid="compression-group-checkbox"]').attributes('aria-checked')).toBe('true')
    expect(reopened.get('[data-testid="start-compression"]').text()).toContain('所选 1 项')
    reopened.unmount()
    const store = useCompressionStore(pinia)
    store.removeFile(files[0].path)
    store.addFile(files[0])
    expect(store.selectedArchiveIds.size).toBe(0)
  })

  it('keeps a magnetic group as one task row through compression and cleanup', async () => {
    const wrapper = mountView()
    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [
      source('C:/input/one.txt'),
      source('C:/input/two.txt'),
    ])
    await nextTick()

    const checkboxes = wrapper.findAll('[data-testid="compression-group-checkbox"]')
    expect(checkboxes).toHaveLength(2)
    await checkboxes[0].trigger('click')
    await checkboxes[1].trigger('click')
    const groupButton = wrapper.get('[data-testid="compression-grouping-actions"]').find('button')
    await groupButton.trigger('click')

    const compressionStore = useCompressionStore()
    expect(compressionStore.selectedFiles).toHaveLength(0)
    expect(compressionStore.groups).toHaveLength(1)
    expect(wrapper.findAll('[data-testid="compression-group-row"]')).toHaveLength(1)
    const groupRow = wrapper.get('[data-testid="compression-group-row"]')
    expect(groupRow.get('[data-testid="compression-archive-name"]').text()).toContain('.zip')
    expect(groupRow.get('[data-testid="compression-source-path"]').text()).toContain('C:/input/one.txt')
    expect(groupRow.get('[data-testid="compression-status-progress"]').text()).toContain(
      useAppStore().t('compress.status.pending'),
    )

    const startButton = wrapper.findAll('button').find(
      button => button.attributes('data-testid') === 'start-compression',
    )
    await startButton!.trigger('click')
    await flushPromises()

    expect(mocks.compressFiles).toHaveBeenCalledTimes(1)
    expect(mocks.compressFiles).toHaveBeenCalledWith(
      expect.any(String),
      ['C:/input/one.txt', 'C:/input/two.txt'],
      expect.stringMatching(/新建压缩组 1\.zip$/),
      expect.objectContaining({ format: 'zip' }),
    )
    expect(compressionStore.groups).toHaveLength(1)
    expect(compressionStore.groups[0].taskId).toBe(useTaskStore().tasks[0].id)
    expect(wrapper.get('[data-testid="compression-group-row"]').text()).toContain('已完成')

    const clear = wrapper.findAll('button').find(button => button.text().includes('清除已结束'))
    await clear!.trigger('click')
    expect(compressionStore.groups).toHaveLength(0)
    expect(useTaskStore().tasks).toHaveLength(0)
  })

  it('clears only finished compression tasks from the compression center', async () => {
    const wrapper = mountView()
    const taskStore = useTaskStore()
    taskStore.addTask({
      id: 'finished-compression',
      name: 'done.zip',
      type: 'compression',
      sourceFiles: ['C:/done.txt'],
      outputPath: 'C:/done.zip',
    })
    taskStore.updateTaskStatus('finished-compression', 'completed')
    taskStore.addTask({
      id: 'finished-decompression',
      name: 'other.zip',
      type: 'decompression',
      sourceFiles: ['C:/other.zip'],
      outputPath: 'C:/other',
    })
    taskStore.updateTaskStatus('finished-decompression', 'completed')
    // This case is for saved history. Pending/failed saves are exercised below.
    await taskStore.waitForHistoryPersistence('finished-compression')
    await taskStore.waitForHistoryPersistence('finished-decompression')
    await nextTick()

    const clear = wrapper.findAll('button').find(button => button.text().includes('清除已结束'))
    expect(clear).toBeTruthy()
    await clear!.trigger('click')

    expect(taskStore.tasks.map(task => task.id)).toEqual(['finished-decompression'])
  })

  it('我只清除归档任务，特殊压缩的图片、视频和 PDF 记录不能消失', async () => {
    const wrapper = mountView()
    const store = useTaskStore()
    for (const kind of [undefined, 'archive', 'image', 'video', 'pdf'] as const) {
      const id = kind || 'legacy'
      store.addTask({ id, name: id, type: 'compression', workloadKind: kind, sourceFiles: ['C:/source'], outputPath: 'C:/output' })
      store.updateTaskStatus(id, 'completed')
      await store.waitForHistoryPersistence(id)
    }
    await nextTick()
    await wrapper.findAll('button').find(button => button.text().includes('清除已结束'))!.trigger('click')
    expect(store.tasks.map(task => task.id)).toEqual(['image', 'video', 'pdf'])
  })

  it('我在压缩中心取消归档，后台图片、视频和 PDF 必须继续运行', async () => {
    const wrapper = mountView()
    const store = useTaskStore()
    for (const kind of [undefined, 'archive', 'image', 'video', 'pdf'] as const) {
      const id = kind || 'legacy'
      store.addTask({ id, name: id, type: 'compression', workloadKind: kind, sourceFiles: ['C:/source'], outputPath: 'C:/output' })
      store.updateTaskStatus(id, 'running')
    }
    await nextTick()
    await wrapper.findAll('button').find(button => button.text().includes('取消进行中'))!.trigger('click')
    await flushPromises()
    expect(mocks.invoke.mock.calls.filter(([command]) => command === 'cancel_compression').map(([, args]) => args.taskId)).toEqual(['legacy', 'archive'])
    for (const kind of ['image', 'video', 'pdf']) {
      expect(store.tasks.find(task => task.id === kind)?.status).toBe('running')
    }
    expect(store.tasks.filter(task => ['legacy', 'archive'].includes(task.id)).every(task => task.status === 'cancelled')).toBe(true)
  })

  it('只有特殊压缩任务时，归档页不要显示会误导我的批量取消和清除按钮', async () => {
    const wrapper = mountView()
    const store = useTaskStore()
    store.addTask({ id: 'video', name: 'video', type: 'compression', workloadKind: 'video', sourceFiles: ['C:/video.mp4'], outputPath: 'C:/out.mp4' })
    store.updateTaskStatus('video', 'running')
    store.addTask({ id: 'image', name: 'image', type: 'compression', workloadKind: 'image', sourceFiles: ['C:/image.png'], outputPath: 'C:/out.png' })
    store.updateTaskStatus('image', 'completed')
    await store.waitForHistoryPersistence('image')
    await nextTick()
    const actions = wrapper.get('[data-testid="compression-top-actions"]').text()
    expect(actions).not.toContain('取消进行中')
    expect(actions).not.toContain('清除已结束')
  })

  it.each(['bulk', 'single'])('我刚压缩完就点清除（%s），历史没存好时任务和文件行都要留下', async action => {
    let finishSave!: () => void
    mocks.invoke.mockImplementation(command => command === 'save_task_history'
      ? new Promise<void>(resolve => { finishSave = resolve }) : Promise.resolve('{}'))
    const wrapper = mountView()
    const taskStore = useTaskStore()
    const compressionStore = useCompressionStore()
    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [source()])
    await flushPromises()
    taskStore.addTask({ id: 'saving', name: 'sample.zip', type: 'compression', sourceFiles: ['C:/input/sample.txt'], outputPath: 'C:/sample.zip' })
    compressionStore.selectedFiles[0].taskId = 'saving'
    taskStore.updateTaskStatus('saving', 'completed')
    await nextTick()
    const clickClear = async () => {
      if (action === 'single') await wrapper.get('button[title="清除任务"]').trigger('click')
      else await wrapper.findAll('button').find(button => button.text().includes('清除已结束'))!.trigger('click')
    }
    await clickClear()
    expect(taskStore.tasks.map(task => task.id)).toContain('saving')
    expect(compressionStore.selectedFiles).toHaveLength(1)
    expect(useAppStore().error).toContain('历史仍在保存')
    finishSave()
    await taskStore.waitForHistoryPersistence('saving')
    await nextTick()
    await clickClear()
    expect(taskStore.tasks).toHaveLength(0)
    expect(compressionStore.selectedFiles).toHaveLength(0)
  })

  it('历史保存失败后清除不能吞掉文件行，重试保存也不能重跑压缩', async () => {
    mocks.invoke.mockImplementation(command => command === 'save_task_history'
      ? Promise.reject(new Error('disk unavailable')) : Promise.resolve('{}'))
    const wrapper = mountView()
    const taskStore = useTaskStore()
    const compressionStore = useCompressionStore()
    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [source()])
    await flushPromises()
    taskStore.addTask({ id: 'unsaved', name: 'sample.zip', type: 'compression', sourceFiles: ['C:/input/sample.txt'], outputPath: 'C:/sample.zip' })
    compressionStore.selectedFiles[0].taskId = 'unsaved'
    taskStore.updateTaskStatus('unsaved', 'completed')
    await taskStore.waitForHistoryPersistence('unsaved')
    await nextTick()
    await wrapper.get('button[title="清除任务"]').trigger('click')
    expect(compressionStore.selectedFiles).toHaveLength(1)
    expect(taskStore.tasks).toHaveLength(1)
    expect(useAppStore().error).toContain('重试保存')
    mocks.invoke.mockResolvedValue('{}')
    await taskStore.retryHistoryPersistence('unsaved')
    await wrapper.get('button[title="清除任务"]').trigger('click')
    expect(taskStore.tasks).toHaveLength(0)
    expect(compressionStore.selectedFiles).toHaveLength(0)
    expect(mocks.compressFiles).not.toHaveBeenCalled()
  })

  it('continues the batch after one compression fails', async () => {
    mocks.compressFiles
      .mockRejectedValueOnce(new Error('disk full'))
      .mockResolvedValueOnce(undefined)
    const wrapper = mountView()
    const dropzone = wrapper.findComponent(DropzoneStub)
    dropzone.vm.$emit('files-selected', [source('C:/one/sample.txt'), source('D:/two/sample.txt')])
    await nextTick()

    const appStore = useAppStore()
    const startButton = wrapper.findAll('button').find(button => button.attributes('data-testid') === 'start-compression')
    await startButton!.trigger('click')
    await flushPromises()

    expect(mocks.compressFiles).toHaveBeenCalledTimes(2)
    expect(useTaskStore().tasks.map(task => task.status)).toEqual(['failed', 'completed'])
    expect(appStore.error).toContain('disk full')
    expect(useUIStore().notifications[0].type).toBe('warning')
    expect(appStore.successMessage).toBeNull()
  })

  it('cancels the active job and queued jobs when concurrency is one', async () => {
    let rejectActive!: (error: Error) => void
    mocks.compressFiles.mockImplementationOnce(() => new Promise((_, reject) => {
      rejectActive = reject
    }))
    const wrapper = mountView()
    useAppStore().updateSettings({ maxConcurrentTasks: 1 })
    wrapper.findComponent(DropzoneStub).vm.$emit(
      'files-selected',
      [source('C:/one/first.txt'), source('C:/two/second.txt')],
    )
    await nextTick()

    const startButton = wrapper.findAll('button').find(
      button => button.attributes('data-testid') === 'start-compression',
    )
    await startButton!.trigger('click')
    await flushPromises()
    expect(useTaskStore().tasks.map(task => task.status)).toEqual(['compressing', 'pending'])

    const cancelAll = wrapper.findAll('button').find(button => button.text().includes('取消进行中'))
    expect(cancelAll).toBeTruthy()
    await cancelAll!.trigger('click')
    await flushPromises()
    rejectActive(new Error('compression cancelled'))
    await flushPromises()

    expect(mocks.compressFiles).toHaveBeenCalledTimes(1)
    expect(useTaskStore().tasks.map(task => task.status)).toEqual(['cancelled', 'cancelled'])
  })

  it('keeps a row cancelled when the compression command resolves during cancellation', async () => {
    let resolveCompression!: () => void
    mocks.compressFiles.mockImplementationOnce(() => new Promise<void>(resolve => {
      resolveCompression = resolve
    }))
    const wrapper = mountView()
    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [source()])
    await nextTick()

    const startButton = wrapper.findAll('button').find(
      button => button.attributes('data-testid') === 'start-compression',
    )
    await startButton!.trigger('click')
    await flushPromises()
    expect(useTaskStore().tasks[0].status).toBe('compressing')

    await wrapper.get('[data-testid="compression-job-cancel"]').trigger('click')
    await flushPromises()
    expect(useTaskStore().tasks[0].status).toBe('cancelled')

    resolveCompression()
    await flushPromises()
    expect(useTaskStore().tasks[0].status).toBe('cancelled')
    expect(wrapper.get('[data-testid="compression-draft-row"]').text()).toContain('已取消')
  })

  it('does not start another active compression for the same output path', async () => {
    const wrapper = mountView()
    const taskStore = useTaskStore()
    taskStore.addTask({
      id: 'existing-compression',
      name: 'sample.txt',
      type: 'compression',
      sourceFiles: ['C:/input/sample.txt'],
      outputPath: 'C:\\input\\sample.zip',
    })
    taskStore.updateTaskStatus('existing-compression', 'compressing')

    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [source()])
    await nextTick()
    const startButton = wrapper.findAll('button').find(
      button => button.attributes('data-testid') === 'start-compression',
    )
    await startButton!.trigger('click')

    expect(mocks.compressFiles).not.toHaveBeenCalled()
    expect(taskStore.tasks).toHaveLength(1)
    expect(useAppStore().error).toContain(useAppStore().language === 'en-US' ? 'already writing this output' : '另一个任务正在写入')
  })

  it('starts a compression request that arrives after the view is already mounted', async () => {
    vi.useFakeTimers()
    try {
      const wrapper = mountView()
      const compressionStore = useCompressionStore()
      wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [source()])
      await nextTick()

      compressionStore.requestAutoStart()
      await nextTick()
      await vi.runAllTimersAsync()

      expect(mocks.compressFiles).toHaveBeenCalledTimes(1)
      expect(compressionStore.autoStartRequested).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })

  it('packs a multi-selection into one ZIP in its current directory', async () => {
    vi.useFakeTimers()
    try {
      mountView()
      const compressionStore = useCompressionStore()
      compressionStore.replaceWithQuickPack(
        [source('C:/work/one.txt'), source('C:/work/two.txt')],
        'work',
        'C:/work',
      )
      await nextTick()
      await vi.runAllTimersAsync()

      expect(mocks.compressFiles).toHaveBeenCalledTimes(1)
      expect(mocks.compressFiles).toHaveBeenCalledWith(
        expect.any(String),
        ['C:/work/one.txt', 'C:/work/two.txt'],
        'C:/work/work.zip',
        expect.objectContaining({ format: 'zip' }),
      )
    } finally {
      vi.useRealTimers()
    }
  })

  it('explorer1740 auto starts only the requested quick pack and leaves waiting tasks unchanged', async () => {
    mountView();const store=useCompressionStore();store.addFile(source('D:/waiting/old.txt'));store.globalSettings.format='tar';store.globalSettings.password='old password';store.globalSettings.splitArchive=true
    store.addQuickPack([source('C:/new/a.txt'),source('C:/new/b.txt')], 'new', 'C:/new','7z')
    await flushPromises();expect(mocks.compressFiles).toHaveBeenCalledTimes(1);expect(mocks.compressFiles.mock.calls[0][2]).toBe('C:/new/new.7z')
    expect(mocks.compressFiles.mock.calls[0][1]).toEqual(['C:/new/a.txt','C:/new/b.txt']);expect(store.selectedFiles[0].taskId).toBeUndefined();expect(store.globalSettings).toMatchObject({format:'tar',password:'old password',splitArchive:true})
  })

  it('keeps quick packs from different Explorer directories as separate archives', async () => {
    vi.useFakeTimers()
    try {
      mountView()
      const compressionStore = useCompressionStore()
      compressionStore.prepareQuickPacks()
      compressionStore.addQuickPack([source('C:/work/one.txt')], 'one', 'C:/work')
      compressionStore.addQuickPack([source('D:/other/two.txt')], 'two', 'D:/other')
      await nextTick()
      await vi.runAllTimersAsync()

      expect(mocks.compressFiles).toHaveBeenCalledTimes(2)
      expect(mocks.compressFiles.mock.calls.map(call => call[2])).toEqual([
        'C:/work/one.zip',
        'D:/other/two.zip',
      ])
    } finally {
      vi.useRealTimers()
    }
  })

  it('pauses missing RAR creation and can resume the same job as 7Z', async () => {
    mocks.checkRarCompressionSupport.mockResolvedValue({ available: false, message: 'RAR encoder missing' })
    const wrapper = mountView()
    const compressionStore = useCompressionStore()
    compressionStore.globalSettings.format = 'rar'
    compressionStore.globalSettings.password = 'keep-this-password'
    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [source()])
    await nextTick()

    const startButton = wrapper.findAll('button').find(button => button.attributes('data-testid') === 'start-compression')
    const pendingStart = startButton!.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('创建 RAR 需要编码器')
    expect(wrapper.text()).toContain('RAR encoder missing')
    const use7z = wrapper.findAll('button').find(button => button.text().includes('改用 7Z'))
    expect(use7z).toBeTruthy()
    await use7z!.trigger('click')
    await pendingStart
    await flushPromises()

    expect(mocks.compressFiles).toHaveBeenCalledWith(
      expect.any(String),
      ['C:/input/sample.txt'],
      'C:/input/sample.7z',
      expect.objectContaining({ format: '7z', password: 'keep-this-password' }),
    )
  })

  it('keeps the compression center archive-only and exposes three media workspaces in special compression', async () => {
    const pinia = createPinia()
    const archiveWrapper = mountView(pinia)
    archiveWrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [source()])
    await nextTick()
    expect(archiveWrapper.findAll('[data-testid="compression-draft-row"]')).toHaveLength(1)
    expect(archiveWrapper.find('[data-testid="compression-mode-switch"]').exists()).toBe(false)
    expect(archiveWrapper.find('[data-testid="image-compression-workspace"]').exists()).toBe(false)

    const wrapper = mountSpecialView(pinia)
    expect(wrapper.get('[data-testid="image-compression-workspace"]').text()).not.toContain('图片压缩工作区')
    expect(wrapper.get('[data-testid="image-compression-workspace"]').text()).not.toContain('支持 JPG、PNG、WebP')
    expect(wrapper.get('[data-testid="image-compression-workspace"] [data-testid="image-toggle-global-settings"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="compression-mode-archive"]').exists()).toBe(false)
    await wrapper.get('[data-testid="compression-mode-image"]').trigger('click')
    expect(wrapper.get('[data-testid="image-compression-workspace"]').text()).not.toContain('真实执行')
    expect(wrapper.get('[data-testid="image-compression-workspace"] .primary-action').attributes('disabled')).toBeDefined()
    expect(useCompressionStore().imageItems).toHaveLength(0)
    expect(useCompressionStore().selectedFiles).toHaveLength(1)

    await wrapper.get('[data-testid="compression-mode-video"]').trigger('click')
    expect(wrapper.get('[data-testid="video-compression-workspace"]').text()).not.toContain('视频压缩工作区')
    expect(wrapper.get('[data-testid="video-compression-workspace"] .primary-action').attributes('disabled')).toBeDefined()
    expect(useTaskStore().tasks).toHaveLength(0)

    await wrapper.get('[data-testid="compression-mode-pdf"]').trigger('click')
    const pdfWorkspace = wrapper.get('[data-testid="pdf-compression-workspace"]')
    expect(pdfWorkspace.exists()).toBe(true)
    expect(pdfWorkspace.text()).not.toContain('PDF · D-04.2')
    expect(pdfWorkspace.text()).not.toContain('安全分析、批量优化与验证发布')
    expect(pdfWorkspace.text()).not.toContain('执行复用统一任务')
    expect(pdfWorkspace.text()).not.toContain('默认输出为新文件，禁止覆盖源文件')
    expect(pdfWorkspace.find('[data-testid="pdf-output-directory"]').exists()).toBe(false)
    await pdfWorkspace.get('[data-testid="pdf-toggle-batch-settings"]').trigger('click')
    expect(pdfWorkspace.get('[data-testid="pdf-output-directory"]').exists()).toBe(true)
    expect(pdfWorkspace.get('[role="dialog"]').text()).toContain('PDF 批量设置')
    await pdfWorkspace.get('.dialog-cancel').trigger('click')
    expect(useTaskStore().tasks).toHaveLength(0)

    expect(useCompressionStore().selectedFiles).toHaveLength(1)
  })

  it('analyzes PDF facts and requires explicit lossy confirmation before freezing a local draft', async () => {
    const wrapper = mountSpecialView()
    await wrapper.get('[data-testid="compression-mode-pdf"]').trigger('click')
    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [{
      name: 'form.pdf', path: 'C:/input/form.pdf', size: 4096, type: 'file', isDirectory: false,
    }])
    await flushPromises()

    await vi.waitFor(() => expect(wrapper.text()).toContain('表单字段'))

    expect(mocks.analyzePdfInput).toHaveBeenCalledWith({ path: 'C:/input/form.pdf', password: null })
    const workspace = wrapper.get('[data-testid="pdf-compression-workspace"]')
    expect(workspace.text()).toContain('表单字段')
    expect(workspace.text()).toContain('4.0 KB')
    expect(workspace.get('[data-testid="pdf-output-preview"]').text()).toContain('form.organized.pdf')

    await workspace.get('[data-testid="pdf-mode-image"]').trigger('click')
    expect(workspace.get('[data-testid="pdf-freeze-configuration"]').attributes('disabled')).toBeDefined()
    await workspace.get('[data-testid="pdf-risk-confirmation"]').setValue(true)
    expect(workspace.get('[data-testid="pdf-freeze-configuration"]').attributes('disabled')).toBeUndefined()
    await workspace.get('[data-testid="pdf-freeze-configuration"]').trigger('click')
    expect(workspace.text()).toContain('配置已锁定')
    expect(workspace.get('[data-testid="pdf-output-preview"]').text()).toContain('form.optimized.pdf')
    expect(useTaskStore().tasks).toHaveLength(0)
  })

  it('retries a failed PDF analysis on the same draft', async () => {
    mocks.analyzePdfInput.mockRejectedValueOnce(new Error('暂时无法读取文件'))
    const wrapper = mountSpecialView()
    await wrapper.get('[data-testid="compression-mode-pdf"]').trigger('click')
    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [source('C:/input/form.pdf')])
    await flushPromises()
    const card = wrapper.get('[data-testid="pdf-draft-card"]')
    expect(card.text()).toContain('暂时无法读取文件')
    await card.get('[data-testid="pdf-retry-analysis"]').trigger('click')
    await flushPromises()
    expect(mocks.analyzePdfInput).toHaveBeenCalledTimes(2)
    expect(card.find('[data-testid="pdf-retry-analysis"]').exists()).toBe(false)
    expect(card.get('[data-testid="pdf-freeze-configuration"]').attributes('disabled')).toBeUndefined()
    wrapper.unmount()
  })

  it('keeps signed PDFs analysis-only and unlocks encrypted facts only after password analysis', async () => {
    mocks.analyzePdfInput
      .mockResolvedValueOnce(pdfReport({
        source: 'C:/input/signed.pdf', hasDigitalSignature: true, signatureFieldNames: ['Signature1'],
        blockingReasons: ['PDF_DIGITAL_SIGNATURE_EXECUTION_BLOCKED'],
      }))
      .mockResolvedValueOnce(pdfReport({
        source: 'C:/input/encrypted.pdf', analysisComplete: false, pageCount: null, encrypted: true,
        passwordState: 'required', hasDigitalSignature: null, hasFormFields: null, hasAttachments: null,
        outlineCount: null, blockingReasons: ['PDF_PASSWORD_REQUIRED'],
      }))
      .mockResolvedValueOnce(pdfReport({
        source: 'C:/input/encrypted.pdf', encrypted: true, passwordState: 'accepted', hasFormFields: false,
        formFieldNames: [],
      }))
    const wrapper = mountSpecialView()
    await wrapper.get('[data-testid="compression-mode-pdf"]').trigger('click')
    const dropzone = wrapper.findComponent(DropzoneStub)
    dropzone.vm.$emit('files-selected', [
      { name: 'signed.pdf', path: 'C:/input/signed.pdf', size: 100, type: 'file', isDirectory: false },
      { name: 'encrypted.pdf', path: 'C:/input/encrypted.pdf', size: 100, type: 'file', isDirectory: false },
    ])
    await flushPromises()

    await vi.waitFor(() => expect(wrapper.findAll('[data-testid="pdf-draft-card"]')[1].find('[data-testid="pdf-password-input"]').exists()).toBe(true))

    const cards = wrapper.findAll('[data-testid="pdf-draft-card"]')
    expect(cards[0].text()).toContain('当前仅可分析')
    expect(cards[0].get('[data-testid="pdf-freeze-configuration"]').attributes('disabled')).toBeDefined()
    await cards[1].get('[data-testid="pdf-password-input"]').setValue('fixture-user')
    await cards[1].get('[data-testid="pdf-password-analyze"]').trigger('click')
    await flushPromises()
    expect(mocks.analyzePdfInput).toHaveBeenLastCalledWith({ path: 'C:/input/encrypted.pdf', password: 'fixture-user' })
    expect(cards[1].text()).toContain('密码已验证')
    expect(cards[1].find('[data-testid="pdf-password-input"]').exists()).toBe(false)
    expect(cards[1].text()).toContain('PDF_ENCRYPTED_EXECUTION_UNSUPPORTED')
    expect(cards[1].get('[data-testid="pdf-freeze-configuration"]').attributes('disabled')).toBeDefined()
    expect(useTaskStore().tasks).toHaveLength(0)
  })

  it('runs a frozen PDF through unified tasks, persists measured facts, and opens the published result', async () => {
    const wrapper = mountSpecialView()
    await wrapper.get('[data-testid="compression-mode-pdf"]').trigger('click')
    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [{
      name: 'form.pdf', path: 'C:/input/form.pdf', size: 4096, type: 'file', isDirectory: false,
    }])
    await flushPromises()

    const workspace = wrapper.get('[data-testid="pdf-compression-workspace"]')
    expect((workspace.get('[data-testid="pdf-allow-larger-output"]').element as HTMLInputElement).checked).toBe(false)
    await workspace.get('[data-testid="pdf-allow-larger-output"]').setValue(true)
    await workspace.get('[data-testid="pdf-freeze-configuration"]').trigger('click')
    await workspace.get('[data-testid="pdf-start-batch"]').trigger('click')
    await flushPromises()

    expect(mocks.planPdfOptimizationDestination).toHaveBeenCalledWith(
      'C:/input/form.pdf', 'lossless-organization', null, [],
    )
    expect(mocks.compressPdfFile).toHaveBeenCalledWith(expect.stringMatching(/^pdf-/), {
      source: 'C:/input/form.pdf', destination: 'C:/output/form.organized.pdf',
      mode: 'lossless-organization', confirmedLossyImageChanges: false,
      preserveMarkOfWeb: true, allowLargerOutput: true,
    })
    const task = useTaskStore().tasks[0]
    expect(task).toMatchObject({
      workloadKind: 'pdf', status: 'completed', outputPath: 'C:/output/form.organized.pdf',
      outputBytes: 3072, outputBytesEstimated: false,
    })
    expect(task.metrics?.media?.pageCount).toBe(1)
    expect(mocks.invoke).toHaveBeenCalledWith('save_task_history', expect.objectContaining({
      record: expect.objectContaining({ workloadKind: 'pdf', status: 'completed' }),
    }))

    expect(useAppStore().successMessage).toBeNull()
    expect(useUIStore().notifications.some(n => n.type === 'success' && n.message.includes('PDF 处理结束：1 个完成'))).toBe(true)
    await workspace.get('[data-testid="pdf-open-default-app"]').trigger('click')
    expect(mocks.openPdfOutputWithDefaultApplication).toHaveBeenCalledWith('C:/output/form.organized.pdf')
  })

  it('plans a real video candidate, labels estimates, and replans preset changes without creating tasks', async () => {
    const wrapper = mountSpecialView()
    await wrapper.get('[data-testid="compression-mode-video"]').trigger('click')
    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [{
      name: 'rotated.mp4',
      path: 'C:/input/rotated.mp4',
      size: 22_769,
      type: 'video/mp4',
      isDirectory: false,
    }])
    await flushPromises()

    expect(mocks.planVideoCompression).toHaveBeenCalledWith({
      path: 'C:/input/rotated.mp4',
      preset: 'balanced',
      quality: 76,
      maxWidth: null,
      maxHeight: null,
    })
    const workspace = wrapper.get('[data-testid="video-compression-workspace"]')
    expect(workspace.get('[data-testid="video-draft-card"]').text()).toContain('360×640')
    expect(workspace.get('[data-testid="video-size-warning"]').text()).toContain('预计比原片大')
    expect(workspace.text()).not.toContain('预计输出 · 估算')
    expect(workspace.text()).not.toContain('后续执行前必须显式确认')
    await workspace.get('.expand').trigger('click')
    expect(workspace.text()).toContain('预计输出 · 估算')
    expect(workspace.get('[data-testid="video-size-warning"]').text()).toContain('预计比原片大')
    expect(workspace.text()).toContain('后续执行前必须显式确认')
    expect(useTaskStore().tasks).toHaveLength(0)

    expect(workspace.find('[data-testid="video-quality-slider"]').exists()).toBe(false)
    await workspace.get('[data-testid="video-toggle-global-settings"]').trigger('click')
    await workspace.get('[data-testid="video-quality-slider"]').setValue(42)
    await flushPromises()
    expect(mocks.planVideoCompression).toHaveBeenLastCalledWith(expect.objectContaining({ preset: 'balanced', quality: 76 }))
    await workspace.get('[data-testid="video-save-global-settings"]').trigger('click')
    await flushPromises()
    expect(mocks.planVideoCompression).toHaveBeenLastCalledWith(expect.objectContaining({ preset: 'small', quality: 42 }))
    expect(useCompressionStore().selectedFiles).toHaveLength(0)
    expect(useCompressionStore().imageItems).toHaveLength(0)
    expect(useTaskStore().tasks).toHaveLength(0)
  })

  it('confirms exact video stream changes then persists only verified publication facts', async () => {
    const wrapper = mountSpecialView()
    await wrapper.get('[data-testid="compression-mode-video"]').trigger('click')
    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [{
      name: 'rotated.mp4',
      path: 'C:/input/rotated.mp4',
      size: 22_769,
      type: 'video/mp4',
      isDirectory: false,
    }])
    await flushPromises()

    const workspace = wrapper.get('[data-testid="video-compression-workspace"]')
    const start = workspace.get('.primary-action')
    expect(start.attributes('disabled')).toBeUndefined()
    await start.trigger('click')
    await flushPromises()

    expect(mocks.ask).toHaveBeenCalledWith(
      expect.stringContaining('字幕流将被移除'),
      expect.objectContaining({ type: 'warning' }),
    )
    expect(mocks.planVideoCompressionDestination).toHaveBeenCalledWith(
      'C:/input/rotated.mp4',
      null,
      [],
    )
    expect(mocks.compressVideoFile).toHaveBeenCalledWith(
      expect.stringContaining('video-'),
      expect.objectContaining({
        destination: 'C:/output/rotated.compressed.mp4',
        confirmedStreamChanges: videoPlan().streamChanges,
        preserveMarkOfWeb: true,
      }),
    )
    expect(useTaskStore().tasks[0]).toMatchObject({
      workloadKind: 'video',
      status: 'completed',
      stage: undefined,
      outputPath: 'C:/output/rotated.compressed.mp4',
      outputBytes: 12_000,
      outputBytesEstimated: false,
      metrics: {
        inputBytes: 22_769,
        outputBytes: 12_000,
        media: { durationMs: 1_000, videoCodec: 'h264', audioCodec: 'aac', container: 'mp4' },
      },
    })
    expect(workspace.text()).not.toContain('最终输出')
    const result = workspace.get('[data-testid="video-size-result"]')
    expect(result.text()).toContain('22.2 KiB → 11.7 KiB')
    expect(result.text()).toContain('节省 10.5 KiB')
    expect(workspace.text()).not.toContain('预计')
    await workspace.get('.expand').trigger('click')
    expect(workspace.text()).toContain('最终输出')
    expect(workspace.text()).not.toContain('预计')
    expect(workspace.find('.override-toggle').exists()).toBe(false)
    expect(workspace.text()).not.toContain('ETA')
    const planCalls = mocks.planVideoCompression.mock.calls.length
    await workspace.get('[data-testid="video-toggle-global-settings"]').trigger('click')
    await wrapper.get('[data-testid="video-save-global-settings"]').trigger('click')
    await flushPromises()
    expect(mocks.planVideoCompression).toHaveBeenCalledTimes(planCalls)
    expect(workspace.text()).toContain('11.7 KiB')
    await workspace.get('[data-testid="video-open-default-app"]').trigger('click')
    expect(mocks.openVideoOutputWithDefaultApplication).toHaveBeenCalledWith('C:/output/rotated.compressed.mp4')
  })

  it('warns only for a current video plan and never calls a temporary size a result', async () => {
    const wrapper = mountSpecialView()
    await wrapper.get('[data-testid="compression-mode-video"]').trigger('click')
    const store = useCompressionStore()
    store.addVideoCandidates([{name:'样片.mp4',path:'C:/input/样片.mp4',size:0,isDirectory:false}])
    await flushPromises()
    const card = wrapper.get('[data-testid="video-draft-card"]')
    const warning = '[data-testid="video-size-warning"]'
    const item = store.videoItems[0]
    expect(card.get('.file-identity').text()).toContain('22.2 KiB')
    item.plan!.estimatedOutput.nominalBytes = 20_000
    await nextTick()
    expect(card.get(warning).text()).toContain('可能比原片大')
    item.plan!.estimatedOutput.nominalBytes = 48_000
    await nextTick()
    expect(card.get(warning).text()).toContain('预计比原片大')
    item.plan!.estimatedOutput.lowBytes = 12_000
    await nextTick()
    expect(card.get(warning).text()).toContain('可能比原片大')
    item.plan!.estimatedOutput.highBytes = 22_769
    await nextTick()
    expect(card.find(warning).exists()).toBe(false)
    item.plan!.estimatedOutput.highBytes = 50_000
    item.plan!.canEncode = false
    await nextTick()
    expect(card.find(warning).exists()).toBe(false)
    item.plan!.canEncode = true
    item.status = 'rejected'
    await nextTick()
    expect(card.find(warning).exists()).toBe(false)
    item.status = 'ready'
    const tasks = useTaskStore()
    tasks.addTask({id:'video-sample',type:'compression',workloadKind:'video',name:item.name,sourceFiles:[item.path],outputPath:''})
    store.bindVideoItemTask(item.id, 'video-sample')
    const task = tasks.tasks.find(t => t.id === 'video-sample')!
    task.status = 'compressing'
    task.outputBytesEstimated = true
    task.outputBytes = 45_000
    await nextTick()
    expect(card.find('[data-testid="video-size-result"]').exists()).toBe(false)
    task.status = 'completed'
    task.outputBytesEstimated = false
    task.metrics = {schemaVersion:1,inputBytes:61_329,outputBytes:118_821,savingsRatio:-0.9375}
    await nextTick()
    expect(card.get('[data-testid="video-size-result"]').text()).toContain('增加 56.1 KiB')
    expect(card.text()).not.toContain('预计')
    task.metrics.outputBytes = 61_329
    await nextTick()
    expect(card.get('[data-testid="video-size-result"]').text()).toContain('体积不变')
    wrapper.unmount()
  })

  it('creates no video task or output plan when stream-change confirmation is declined', async () => {
    mocks.ask.mockResolvedValueOnce(false)
    const wrapper = mountSpecialView()
    await wrapper.get('[data-testid="compression-mode-video"]').trigger('click')
    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [{
      name: 'rotated.mp4', path: 'C:/input/rotated.mp4', size: 22_769,
      type: 'video/mp4', isDirectory: false,
    }])
    await flushPromises()

    await wrapper.get('[data-testid="video-compression-workspace"] .primary-action').trigger('click')
    await flushPromises()

    expect(mocks.planVideoCompressionDestination).not.toHaveBeenCalled()
    expect(mocks.compressVideoFile).not.toHaveBeenCalled()
    expect(useTaskStore().tasks).toHaveLength(0)
  })

  it('disables start on an item edit and replans the new settings after switching back immediately', async () => {
    const wrapper = mountSpecialView()
    await wrapper.get('[data-testid="compression-mode-video"]').trigger('click')
    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [source('C:/input/rotated.mp4')])
    await flushPromises()
    const workspace = wrapper.get('[data-testid="video-compression-workspace"]')
    expect(workspace.get('.primary-action').attributes('disabled')).toBeUndefined()
    await workspace.get('.expand').trigger('click')
    await workspace.get('.override-toggle input').setValue(true)
    await workspace.get('[data-testid="video-quality-slider"]').setValue(42)
    expect(workspace.get('.primary-action').attributes('disabled')).toBeDefined()
    expect(mocks.compressVideoFile).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="compression-mode-pdf"]').trigger('click')
    await wrapper.get('[data-testid="compression-mode-video"]').trigger('click')
    await flushPromises()
    expect(mocks.planVideoCompression).toHaveBeenLastCalledWith(expect.objectContaining({ quality: 42 }))
    expect(wrapper.get('[data-testid="video-compression-workspace"] .primary-action').attributes('disabled')).toBeUndefined()
    wrapper.unmount()
  })

  it('does not start encoding under an earlier stream confirmation when the plan changes', async () => {
    let accept!: (value: boolean) => void
    mocks.ask.mockImplementationOnce(() => new Promise(resolve => { accept = resolve }))
    const wrapper = mountSpecialView()
    await wrapper.get('[data-testid="compression-mode-video"]').trigger('click')
    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [source('C:/input/rotated.mp4')])
    await flushPromises()
    await wrapper.get('[data-testid="video-compression-workspace"] .primary-action').trigger('click')
    expect(accept).toBeTypeOf('function')
    useCompressionStore().updateVideoGlobalSettings({ preset: 'small', quality: 42, maxWidth: 480, maxHeight: 270 })
    await flushPromises()
    accept(true)
    await flushPromises()
    expect(useTaskStore().tasks).toHaveLength(0)
    expect(mocks.planVideoCompressionDestination).not.toHaveBeenCalled()
    expect(useAppStore().error).toContain('视频配置已更新')
    wrapper.unmount()
  })

  it('refreshes the video planning and confirmation before a single retry if streams changed', async () => {
    mocks.compressVideoFile.mockRejectedValueOnce('VIDEO_COMPRESSION_STREAM_CHANGES_CONFIRMATION_REQUIRED')
    const wrapper = mountSpecialView()
    await wrapper.get('[data-testid="compression-mode-video"]').trigger('click')
    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [source('C:/input/rotated.mp4')])
    await flushPromises()
    await wrapper.get('[data-testid="video-compression-workspace"] .primary-action').trigger('click')
    await flushPromises()
    const original = useTaskStore().tasks[0]
    expect(original.status).toBe('failed')

    await wrapper.get('[data-testid="media-failure-open"]').trigger('click')
    expect(wrapper.get('[data-testid="media-failure-detail"]').text()).toContain('视频的流变化需要重新确认')
    await wrapper.get('[data-testid="media-retry-commit"]').trigger('click')
    await flushPromises()
    expect(mocks.planVideoCompression).toHaveBeenCalledTimes(2)
    expect(mocks.ask).toHaveBeenCalledTimes(2)
    expect(useTaskStore().tasks[1]).toMatchObject({ status: 'completed', retryOfTaskId: original.id })
    wrapper.unmount()
  })

  it('cancels an active video through the unified task cancellation command', async () => {
    let rejectEncoding!: (error: Error) => void
    mocks.compressVideoFile.mockImplementationOnce(() => new Promise((_, reject) => {
      rejectEncoding = reject
    }))
    const wrapper = mountSpecialView()
    await wrapper.get('[data-testid="compression-mode-video"]').trigger('click')
    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [{
      name: 'rotated.mp4', path: 'C:/input/rotated.mp4', size: 22_769,
      type: 'video/mp4', isDirectory: false,
    }])
    await flushPromises()

    void wrapper.get('[data-testid="video-compression-workspace"] .primary-action').trigger('click')
    await flushPromises()
    expect(useTaskStore().tasks[0].status).toBe('compressing')
    const stop = wrapper.get('[data-testid="video-compression-workspace"] .danger-action')
    stop.element.dispatchEvent(new MouseEvent('click', { detail: 2, bubbles: true }))
    await flushPromises()
    expect(mocks.invoke).not.toHaveBeenCalledWith('cancel_compression', expect.anything())
    expect(useTaskStore().tasks[0].status).toBe('compressing')
    await stop.trigger('click')
    rejectEncoding(new Error('VIDEO_COMPRESSION_CANCELLED'))
    await flushPromises()

    expect(mocks.invoke).toHaveBeenCalledWith('cancel_compression', expect.objectContaining({ taskId: useTaskStore().tasks[0].id }))
    expect(useTaskStore().tasks[0].status).toBe('cancelled')
  })

  it('does not start video encoding when cancellation lands during destination planning', async () => {
    let resolveDestination!: (value: { destination: string }) => void
    mocks.planVideoCompressionDestination.mockImplementationOnce(() => new Promise(resolve => {
      resolveDestination = resolve
    }))
    const wrapper = mountSpecialView()
    await wrapper.get('[data-testid="compression-mode-video"]').trigger('click')
    wrapper.findComponent(DropzoneStub).vm.$emit('files-selected', [{
      name: 'rotated.mp4', path: 'C:/input/rotated.mp4', size: 22_769,
      type: 'video/mp4', isDirectory: false,
    }])
    await flushPromises()

    void wrapper.get('[data-testid="video-compression-workspace"] .primary-action').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="video-compression-workspace"] .danger-action').trigger('click')
    resolveDestination({ destination: 'C:/output/rotated.compressed.mp4' })
    await flushPromises()

    expect(mocks.compressVideoFile).not.toHaveBeenCalled()
    expect(useTaskStore().tasks[0].status).toBe('cancelled')
  })

  it('keeps the chosen images when remounting but forgets removed images while away', async () => {
    const pinia = createPinia()
    const view = mountSpecialView(pinia)
    await view.get('[data-testid="compression-mode-image"]').trigger('click')
    const store = useCompressionStore(pinia)
    const { accepted } = store.addImageCandidates(['a.png', 'b.png', 'c.png'].map(name => ({
      name, path: 'C:/pictures/' + name, size: 1200, isDirectory: false,
    })))
    for (const item of accepted) store.completeImageInspection(item.id, { width: 10, height: 20, previewUrl: 'asset://localhost/image' })
    await nextTick()
    await view.get('[aria-label="选择 a.png"]').setValue(true)
    await view.get('[aria-label="选择 b.png"]').setValue(true)
    view.unmount()
    store.removeImageItem(accepted[1].id)
    const reopened = mountSpecialView(pinia)
    await reopened.get('[data-testid="compression-mode-image"]').trigger('click')
    expect(reopened.get<HTMLInputElement>('[aria-label="选择 a.png"]').element.checked).toBe(true)
    expect(reopened.get<HTMLInputElement>('[aria-label="选择 c.png"]').element.checked).toBe(false)
    expect(reopened.get('[data-testid="image-start"]').text()).toContain('已选 1 张')
    reopened.unmount()
  })

  it('round7 editing one image limit keeps the exact selection and warns before merging different limits', async () => {
    const view = mountSpecialView()
    try {
      await view.get('[data-testid="compression-mode-image"]').trigger('click')
      const store = useCompressionStore()
      const { accepted } = store.addImageCandidates(['a.png', 'b.png'].map(name => ({
        name, path: 'C:/pictures/' + name, size: 1200, isDirectory: false,
      })))
      for (const item of accepted) store.completeImageInspection(item.id, { width: 10, height: 20, previewUrl: 'asset://localhost/image' })
      store.updateImageItemSettings(accepted[0].id, { ...store.imageGlobalSettings, targetKiB: 321, outputDirectory: 'D:/first' })
      await nextTick()
      await view.get('[aria-label="选择 a.png"]').setValue(true)
      const open = () => view.get('[data-testid="image-selection-settings"]').trigger('click')
      await open()
      await flushPromises()
      const target = view.get<HTMLInputElement>('[role="dialog"] input[type="number"]')
      expect(target.element.value).toBe('321')
      await target.setValue('217')
      await view.get('[data-testid="image-save-global-settings"]').trigger('click')
      await flushPromises()
      expect(view.get('[data-testid="image-start"]').text()).toContain('已选 1 张')
      expect(store.imageItems[0].settings).toMatchObject({ targetKiB: 217, outputDirectory: 'D:/first' })
      expect(store.imageItems[1].settings).toBeFalsy()
      await view.get('[aria-label="选择 b.png"]').setValue(true)
      await open()
      await flushPromises()
      expect(view.get('[data-testid="image-mixed-targets"]').text()).toContain('保存后将统一')
    } finally { view.unmount() }
  })

  it('runs a ready real-fixture image through the unified batch and renders verified result facts', async () => {
    const fixturePath = resolve(process.cwd(), 'test-results/media-fixture-audit/fixtures/images/transparent.png')
    const inputBytes = statSync(fixturePath).size
    const outputBytes = 1_000
    const imageFacts = (encodedBytes: number) => ({
      format: 'png' as const,
      encodedBytes,
      encodedWidth: 256,
      encodedHeight: 256,
      visibleWidth: 256,
      visibleHeight: 256,
      orientation: 1,
      frameCount: 1,
      hasAlpha: true,
    })
    mocks.compressImageFile.mockResolvedValue({
      status: 'published',
      input: imageFacts(inputBytes),
      output: imageFacts(outputBytes),
    })
    const wrapper = mountSpecialView()
    await wrapper.get('[data-testid="compression-mode-image"]').trigger('click')
    const compressionStore = useCompressionStore()
    const { accepted } = compressionStore.addImageCandidates([{
      name: 'transparent.png',
      path: fixturePath,
      size: inputBytes,
      isDirectory: false,
    }])
    compressionStore.completeImageInspection(accepted[0].id, {
      width: 256,
      height: 256,
      previewUrl: 'asset://localhost/source',
      revision: 'fixture-revision',
    })
    await nextTick()

    const start = wrapper.get('[data-testid="image-compression-workspace"] .primary-action')
    expect(start.attributes('disabled')).toBeUndefined()
    mocks.invoke.mockImplementation(command => command === 'changed_input_paths'
      ? Promise.resolve([]) : Promise.resolve('{}'))
    await start.trigger('click')
    await flushPromises()

    expect(mocks.planImageCompressionDestination).toHaveBeenCalledWith(expect.objectContaining({
      source: fixturePath,
      targetFormat: 'png',
    }))
    expect(mocks.invoke).toHaveBeenCalledWith('changed_input_paths', { revisions: { [fixturePath]: 'fixture-revision' } })
    expect(mocks.compressImageFile).toHaveBeenCalledWith(
      expect.stringContaining('image-'),
      expect.objectContaining({ source: fixturePath, destination: 'C:/output/transparent.compressed.png' }),
      'fixture-revision',
    )
    expect(useTaskStore().tasks[0]).toMatchObject({
      workloadKind: 'image',
      status: 'completed',
      outputPath: 'C:/output/transparent.compressed.png',
      metrics: { inputBytes, outputBytes },
    })
    const workspace = wrapper.get('[data-testid="image-compression-workspace"]')
    expect(workspace.text()).toContain('C:/output/transparent.compressed.png')
    expect(workspace.text()).toContain(`节省 ${inputBytes - outputBytes} B`)
    expect(workspace.text()).not.toContain('B-03')
    expect(compressionStore.imageItems[0].resultPreviewUrl).toContain('transparent.compressed.png')
    expect(useAppStore().successMessage).toBeNull()
    expect(useUIStore().notifications.some(n => n.type === 'success' && n.message.includes('图片处理完成：1 个结果'))).toBe(true)
    expect(workspace.find('.batch-progress').exists()).toBe(false)
    await workspace.get('.preview-card.result-ready img').trigger('error')
    expect(workspace.text()).toContain('暂无预览，可打开结果文件')
    expect(workspace.find('[data-testid="result-actions"]').exists()).toBe(true)
    expect(useTaskStore().tasks[0].status).toBe('completed')
  })

  it('reports a real image failure as incomplete instead of showing a success summary', async () => {
    const fixturePath = resolve(process.cwd(), 'test-results/media-fixture-audit/fixtures/images/transparent.png')
    mocks.compressImageFile.mockRejectedValueOnce(new Error('真实编码失败'))
    const wrapper = mountSpecialView()
    await wrapper.get('[data-testid="compression-mode-image"]').trigger('click')
    const compressionStore = useCompressionStore()
    const { accepted } = compressionStore.addImageCandidates([{
      name: 'transparent.png',
      path: fixturePath,
      size: statSync(fixturePath).size,
      isDirectory: false,
    }])
    compressionStore.completeImageInspection(accepted[0].id, {
      width: 256,
      height: 256,
      previewUrl: 'asset://localhost/source',
    })
    await nextTick()

    await wrapper.get('[data-testid="image-compression-workspace"] .primary-action').trigger('click')
    await flushPromises()

    expect(useTaskStore().tasks[0]).toMatchObject({ status: 'failed', error: 'Error: 真实编码失败' })
    expect(useAppStore().error).toContain('1 个失败')
    expect(useAppStore().successMessage).toBeNull()
  })

  it('keeps a partial image warning actionable without covering the preview or carrying it into a new batch', async () => {
    const workspace = mountSpecialView()
    const compression = useCompressionStore()
    const [good,broken] = compression.addImageCandidates(['good','broken'].map(id => ({
      name: id + '.png', path: 'C:/input/' + id + '.png', size: 1000, isDirectory: false,
    }))).accepted
    compression.completeImageInspection(good.id, { width: 256, height: 256, previewUrl: 'asset://localhost/source' })
    compression.failImageInspection(broken.id, '图片无法解码')
    const facts = { format: 'png', encodedBytes: 1000, encodedWidth: 256, encodedHeight: 256,
      visibleWidth: 256, visibleHeight: 256, orientation: 1, frameCount: 1, hasAlpha: true }
    mocks.compressImageFile.mockResolvedValueOnce({ status: 'published', input: facts, output: facts })
    await nextTick()
    await workspace.get('[data-testid="image-start"]').trigger('click')
    await flushPromises()
    const warning = workspace.get('button[data-testid="image-unreadable-count"]')
    expect(warning.text()).toContain('已完成 1/2，1 张无法读取')
    expect(useUIStore().toasts).toHaveLength(0)
    expect(useUIStore().notifications).toContainEqual(expect.objectContaining({type:'warning',message:warning.text()}))
    compression.removeImageItem(broken.id)
    await nextTick()
    expect(workspace.find('[data-testid="image-unreadable-count"]').exists()).toBe(false)
  })

  it('retries only the failed image with a new directory and retains the first attempt', async () => {
    const fixture = resolve(process.cwd(), 'test-results/media-fixture-audit/fixtures/images/transparent.png')
    const workspace = mountSpecialView()
    const compression = useCompressionStore()
    const inputs = compression.addImageCandidates(['failed', 'other'].map(id => ({
      name: id + '.png', path: 'C:/input/' + id + '.png', size: statSync(fixture).size, isDirectory: false,
    }))).accepted
    for (const item of inputs) compression.completeImageInspection(item.id, { width: 256, height: 256, previewUrl: 'asset://localhost/source' })
    const imageFacts = { format: 'png', encodedBytes: 1000, encodedWidth: 256, encodedHeight: 256,
      visibleWidth: 256, visibleHeight: 256, orientation: 1, frameCount: 1, hasAlpha: true }
    const plan = mocks.planImageCompressionDestination
    plan.mockRejectedValueOnce(new Error('image output directory is missing or is not a directory: D:/offline'))
    mocks.compressImageFile.mockResolvedValue({ status: 'published', input: imageFacts, output: imageFacts })
    await nextTick()
    await workspace.get('[data-testid="image-compression-workspace"] .primary-action').trigger('click')
    await flushPromises()
    const tasks = useTaskStore()
    const original = tasks.tasks.find(task => task.status === 'failed')!
    expect(tasks.tasks.map(task => task.status)).toEqual(['failed', 'completed'])
    await workspace.get('[data-testid="media-failure-open"]').trigger('click')
    expect(workspace.get('[data-testid="media-failure-detail"]').text()).toContain('输出位置暂不可用')
    vi.mocked(open).mockRejectedValueOnce(new Error('picker unavailable')).mockResolvedValueOnce('E:/retry')
    await workspace.get('[data-testid="media-retry-directory"]').trigger('click')
    await flushPromises()
    expect(workspace.get('[data-testid="media-failure-detail"]').text()).toContain('picker unavailable')
    await workspace.get('[data-testid="media-retry-directory"]').trigger('click')
    await flushPromises()
    await workspace.get('[data-testid="media-retry-commit"]').trigger('click')
    await flushPromises()
    expect(plan.mock.lastCall?.[0]).toMatchObject({ source: 'C:/input/failed.png', outputDirectory: 'E:/retry' })
    expect(plan).toHaveBeenCalledTimes(3)
    expect(tasks.tasks.map(task => task.status)).toEqual(['failed', 'completed', 'completed'])
    expect(tasks.tasks.at(-1)?.retryOfTaskId).toBe(original.id)
    expect(tasks.tasks[0].supersededByTaskId).toBe(tasks.tasks.at(-1)?.id)
    workspace.unmount()
  })
})
