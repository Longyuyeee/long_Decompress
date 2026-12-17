import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ZIP_PASSWORD_ENCODINGS } from '@/types/zipPassword'
import type { CompressionProfile, CreateProfileRequest, PasswordStrategy } from '@/types'
import { useCompressionProfiles } from '@/composables/useCompressionProfiles'

const mocks = vi.hoisted(() => ({ invoke: vi.fn() }))
vi.mock('@tauri-apps/api/tauri', () => ({ invoke: mocks.invoke }))

const rawProfile = (passwordStrategy: unknown = 'none') => ({
  id: 'profile-1',
  name: 'Daily ZIP',
  icon: '📦',
  description: 'daily archive',
  config: {
    format: 'zip',
    level: 7,
    password: null,
    split_archive: true,
    split_size: 128,
    keep_structure: false,
    delete_after: true,
    verify_after: true,
    create_solid_archive: true,
    filename_template: '{name}-{date}',
    extra_params: { threads: '4', zip_method: 'zstd' },
  },
  auto_apply: {
    enabled: true,
    mode: 'pattern',
    file_patterns: ['*.log'],
    exclude_patterns: ['*.tmp'],
    size_range: [1, 512],
  },
  password_strategy: passwordStrategy,
  stats: {
    use_count: 9,
    success_count: 8,
    failure_count: 1,
    total_files_processed: 42,
    total_bytes_processed: 4096,
  },
  created_at: 100,
  last_used_at: 200,
})

const profile = (passwordStrategy: PasswordStrategy = { type: 'none' }): CompressionProfile => ({
  id: 'profile-1',
  name: 'Daily ZIP',
  icon: '📦',
  description: 'daily archive',
  config: {
    format: 'zip',
    level: 7,
    sevenZipDeltaDistance: 1,
    sevenZipFilter: 'none',
    sevenZipMethod: 'lzma2',
    password: null,
    splitArchive: true,
    splitSize: 128,
    keepStructure: false,
    deleteAfter: true,
    verifyAfter: true,
    createSolidArchive: true,
    encryptFilenames: false,
    filenameTemplate: '{name}-{date}',
    zipMethod: 'zstd',
    extraParams: { threads: '4', zip_method: 'zstd' },
  },
  autoApply: {
    enabled: true,
    mode: 'pattern' as never,
    filePatterns: ['*.log'],
    excludePatterns: ['*.tmp'],
    sizeRange: [1, 512],
  },
  passwordStrategy,
  stats: {
    useCount: 9,
    successCount: 8,
    failureCount: 1,
    totalFilesProcessed: 42,
    totalBytesProcessed: 4096,
  },
  createdAt: 100,
  lastUsedAt: 200,
})

describe('useCompressionProfiles', () => {
  it.each(ZIP_PASSWORD_ENCODINGS)('keeps %s through camel/snake profile normalization and saving', async encoding => {
    const raw = rawProfile()
    for (const config of [
      { ...raw.config, zipPasswordEncoding: encoding },
      { ...raw.config, extra_params: { ...raw.config.extra_params, zip_password_encoding: encoding } },
      { ...raw.config, extraParams: { zip_password_encoding: encoding } },
    ]) {
      mocks.invoke.mockResolvedValueOnce({ ...raw, config })
      const api = useCompressionProfiles()
      const profile = await api.getProfileById(raw.id)
      expect(profile?.config.zipPasswordEncoding).toBe(encoding)
      mocks.invoke.mockResolvedValueOnce(undefined)
      await api.updateProfile(profile!)
      expect(mocks.invoke).toHaveBeenLastCalledWith('update_compression_profile', expect.objectContaining({
        profile: expect.objectContaining({ config: expect.objectContaining({ extra_params: expect.objectContaining({ zip_password_encoding: encoding }) }) }),
      }))
    }
  })
  it('retains RAR recovery-volume configuration across profile load and update', async () => {
    const raw=rawProfile(); raw.config.format='rar'; raw.config.extra_params={...raw.config.extra_params,rar_recovery_volumes:'2'} as typeof raw.config.extra_params
    mocks.invoke.mockResolvedValueOnce([raw])
    const api=useCompressionProfiles(), loaded=await api.getAllProfiles()
    expect(loaded[0].config.rarRecoveryVolumes).toBe(2)
    mocks.invoke.mockResolvedValueOnce(undefined)
    await api.updateProfile(loaded[0])
    expect(mocks.invoke).toHaveBeenLastCalledWith('update_compression_profile',expect.objectContaining({profile:expect.objectContaining({config:expect.objectContaining({extra_params:expect.objectContaining({rar_recovery_volumes:'2'})})})}))
  })
  it('preserves explicit filename encryption when reading and updating profiles', async () => {
    const raw = rawProfile()
    mocks.invoke.mockResolvedValueOnce({ ...raw, config: { ...raw.config, format: '7z', encrypt_filenames: true } })
    const api = useCompressionProfiles()
    const loaded = await api.getProfileById('profile-1')
    expect(loaded?.config.encryptFilenames).toBe(true)
    await api.updateProfile(loaded!)
    expect(mocks.invoke).toHaveBeenLastCalledWith('update_compression_profile', expect.objectContaining({
      profile: expect.objectContaining({ config: expect.objectContaining({ encrypt_filenames: true }) }),
    }))
  })
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('normalizes snake_case profiles and all password strategy variants', async () => {
    mocks.invoke.mockResolvedValueOnce([
      rawProfile('none'),
      rawProfile('fixed'),
      rawProfile({ from_vault: { category_id: 'private' } }),
      rawProfile({ auto_generate: { length: 24, save_to_vault: true } }),
    ])

    const result = await useCompressionProfiles().getAllProfiles()

    expect(mocks.invoke).toHaveBeenCalledWith('get_compression_profiles')
    expect(result[0]).toEqual(profile({ type: 'none' }))
    expect(result[1].passwordStrategy).toEqual({ type: 'fixed' })
    expect(result[2].passwordStrategy).toEqual({ type: 'from_vault', categoryId: 'private' })
    expect(result[3].passwordStrategy).toEqual({
      type: 'auto_generate',
      length: 24,
      saveToVault: true,
    })
  })

  it('applies safe defaults to partial camelCase profiles', async () => {
    mocks.invoke.mockResolvedValueOnce({
      id: 'profile-2',
      name: 'Minimal',
      icon: 'M',
      description: '',
      config: { format: '7z', level: 5 },
      autoApply: {},
      passwordStrategy: { type: 'auto_generate' },
    })

    const result = await useCompressionProfiles().getProfileById('profile-2')

    expect(mocks.invoke).toHaveBeenCalledWith('get_compression_profile', { id: 'profile-2' })
    expect(result).toMatchObject({
      config: {
        password: null,
        splitArchive: false,
        splitSize: null,
        keepStructure: true,
        deleteAfter: false,
        verifyAfter: true,
        createSolidArchive: false,
        filenameTemplate: null,
        extraParams: {},
      },
      autoApply: {
        enabled: false,
        mode: 'none',
        filePatterns: [],
        excludePatterns: [],
        sizeRange: null,
      },
      passwordStrategy: { type: 'auto_generate', length: 16, saveToVault: false },
      stats: {
        useCount: 0,
        successCount: 0,
        failureCount: 0,
        totalFilesProcessed: 0,
        totalBytesProcessed: 0,
      },
      createdAt: 0,
      lastUsedAt: null,
    })

    mocks.invoke.mockResolvedValueOnce(null)
    await expect(useCompressionProfiles().getProfileById('missing')).resolves.toBeNull()
  })

  it('retains ZIP encoding across persisted profile creation and reload', async () => {
    const api = useCompressionProfiles()
    const config = { ...profile().config, zipPasswordEncoding: 'windows_local' as const, zipEncryption: 'zipcrypto' as const }
    mocks.invoke.mockResolvedValueOnce('new-id')
    await api.createProfile({ name: '兼容', icon: 'Z', description: '', config })
    expect(mocks.invoke.mock.calls.at(-1)?.[1].profile.config.extraParams.zip_encryption).toBe('zipcrypto')
    expect(mocks.invoke).toHaveBeenLastCalledWith('create_compression_profile', { profile: expect.objectContaining({ config: expect.objectContaining({ extraParams: expect.objectContaining({ zip_password_encoding: 'windows_local' }) }) }) })
    const raw = rawProfile()
    raw.config.extra_params = { ...raw.config.extra_params, zip_password_encoding: 'windows_local', zip_encryption: 'zipcrypto' } as any
    mocks.invoke.mockResolvedValueOnce(raw)
    const loaded = await api.getProfileById('profile-1')
    expect(loaded?.config.zipPasswordEncoding).toBe('windows_local')
    expect(loaded?.config.zipEncryption).toBe('zipcrypto')
  })

  it('creates, updates, deletes, records, and suggests profiles with backend-safe payloads', async () => {
    const api = useCompressionProfiles()
    const createRequest: CreateProfileRequest = {
      name: 'New',
      icon: 'N',
      description: '',
      config: profile().config,
      autoApply: profile().autoApply,
    }

    mocks.invoke.mockResolvedValueOnce('new-id')
    await expect(api.createProfile(createRequest)).resolves.toBe('new-id')
    expect(mocks.invoke).toHaveBeenLastCalledWith('create_compression_profile', {
      profile: expect.objectContaining({
        autoApply: {
          enabled: true,
          mode: 'pattern',
          file_patterns: ['*.log'],
          exclude_patterns: ['*.tmp'],
          size_range: [1, 512],
        },
      }),
    })

    const strategies: Array<[PasswordStrategy, unknown]> = [
      [{ type: 'none' }, 'none'],
      [{ type: 'fixed' }, 'fixed'],
      [{ type: 'from_vault', categoryId: 'secure' }, { from_vault: { category_id: 'secure' } }],
      [
        { type: 'auto_generate', length: 20, saveToVault: true },
        { auto_generate: { length: 20, save_to_vault: true } },
      ],
    ]
    for (const [strategy, backendStrategy] of strategies) {
      mocks.invoke.mockResolvedValueOnce(undefined)
      await api.updateProfile(profile(strategy))
      expect(mocks.invoke).toHaveBeenLastCalledWith(
        'update_compression_profile',
        expect.objectContaining({
          id: 'profile-1',
          profile: expect.objectContaining({
            password_strategy: backendStrategy,
            config: expect.objectContaining({
              split_archive: true,
              keep_structure: false,
              delete_after: true,
              verify_after: true,
            }),
            auto_apply: expect.objectContaining({
              file_patterns: ['*.log'],
              exclude_patterns: ['*.tmp'],
              size_range: [1, 512],
            }),
          }),
        }),
      )
    }

    mocks.invoke.mockResolvedValueOnce(undefined)
    await api.deleteProfile('profile-1')
    expect(mocks.invoke).toHaveBeenLastCalledWith('delete_compression_profile', {
      id: 'profile-1',
    })

    mocks.invoke.mockResolvedValueOnce(undefined)
    await api.recordProfileUsage({
      profile_id: 'profile-1',
      success: true,
      files_count: 3,
      bytes_processed: 2048,
    })
    expect(mocks.invoke).toHaveBeenLastCalledWith('apply_compression_profile', {
      profileId: 'profile-1',
      success: true,
      filesCount: 3,
      bytesProcessed: 2048,
    })

    mocks.invoke.mockResolvedValueOnce(rawProfile({ from_vault: { category_id: 'suggested' } }))
    const suggestion = await api.suggestProfile({
      file_path: 'C:/input/sample.log',
      file_size: 2048,
    })
    expect(mocks.invoke).toHaveBeenLastCalledWith('suggest_compression_profile', {
      filePath: 'C:/input/sample.log',
      fileSize: 2048,
    })
    expect(suggestion?.passwordStrategy).toEqual({
      type: 'from_vault',
      categoryId: 'suggested',
    })

    mocks.invoke.mockResolvedValueOnce(null)
    await expect(api.suggestProfile({ file_path: 'C:/none', file_size: 0 })).resolves.toBeNull()
  })

  it('binds task-template export, preview, and import to explicit command payloads', async () => {
    const api = useCompressionProfiles()
    const template = {
      schema: 'long-decompress-task-template',
      version: 1,
      name: 'Daily ZIP',
    }
    const preview = {
      template,
      warnings: ['review first'],
      contentSha256: 'b'.repeat(64),
    }

    mocks.invoke.mockResolvedValueOnce(template)
    await expect(api.exportTaskTemplate('profile-1', 'C:/daily.longtask.json')).resolves.toEqual(template)
    expect(mocks.invoke).toHaveBeenLastCalledWith('export_task_template', {
      profileId: 'profile-1',
      filePath: 'C:/daily.longtask.json',
    })

    mocks.invoke.mockResolvedValueOnce(preview)
    await expect(api.previewTaskTemplate('C:/daily.longtask.json')).resolves.toEqual(preview)
    expect(mocks.invoke).toHaveBeenLastCalledWith('preview_task_template', {
      filePath: 'C:/daily.longtask.json',
    })

    mocks.invoke.mockResolvedValueOnce('imported-profile')
    await expect(api.importTaskTemplate('C:/daily.longtask.json', 'b'.repeat(64)))
      .resolves.toBe('imported-profile')
    expect(mocks.invoke).toHaveBeenLastCalledWith('import_task_template', {
      filePath: 'C:/daily.longtask.json',
      expectedSha256: 'b'.repeat(64),
    })

    mocks.invoke.mockResolvedValueOnce({ profileId: 'profile-1', accepted: [], excluded: [], warnings: [] })
    await api.planTaskTemplateDraft('profile-1', ['C:/input/a.log'])
    expect(mocks.invoke).toHaveBeenLastCalledWith('plan_task_template_draft', {
      profileId: 'profile-1',
      filePaths: ['C:/input/a.log'],
    })

    mocks.invoke.mockResolvedValueOnce({
      profileId: 'profile-1', rootPath: 'C:/input', scannedFiles: 0,
      accepted: [], excluded: [], truncated: false, stabilityWindowMs: 750, warnings: [],
    })
    await api.previewTaskTemplateWatchFolder('profile-1', 'C:/input')
    expect(mocks.invoke).toHaveBeenLastCalledWith('preview_task_template_watch_folder', {
      profileId: 'profile-1',
      folderPath: 'C:/input',
    })

    const registration = { id: 'watch-1', profileId: 'profile-1', folderPath: 'C:/input', status: 'active' }
    mocks.invoke.mockResolvedValueOnce([registration])
    await expect(api.listTaskTemplateWatchFolders()).resolves.toEqual([registration])
    expect(mocks.invoke).toHaveBeenLastCalledWith('list_task_template_watch_folders')

    mocks.invoke.mockResolvedValueOnce(registration)
    await api.createTaskTemplateWatchFolder('profile-1', 'C:/input')
    expect(mocks.invoke).toHaveBeenLastCalledWith('create_task_template_watch_folder', {
      profileId: 'profile-1', folderPath: 'C:/input',
    })

    mocks.invoke.mockResolvedValueOnce({ ...registration, status: 'paused' })
    await api.setTaskTemplateWatchFolderStatus('watch-1', 'paused')
    expect(mocks.invoke).toHaveBeenLastCalledWith('set_task_template_watch_folder_status', {
      id: 'watch-1', status: 'paused',
    })

    mocks.invoke.mockResolvedValueOnce(undefined)
    await api.deleteTaskTemplateWatchFolder('watch-1')
    expect(mocks.invoke).toHaveBeenLastCalledWith('delete_task_template_watch_folder', { id: 'watch-1' })

    const batch = { id: 'batch-1', profileId: 'profile-1', candidates: [] }
    mocks.invoke.mockResolvedValueOnce([batch])
    await expect(api.listPendingTaskTemplateWatchBatches()).resolves.toEqual([batch])
    expect(mocks.invoke).toHaveBeenLastCalledWith('list_pending_task_template_watch_batches')

    mocks.invoke.mockResolvedValueOnce(undefined)
    await api.acknowledgeTaskTemplateWatchBatch('batch-1')
    expect(mocks.invoke).toHaveBeenLastCalledWith('acknowledge_task_template_watch_batch', { id: 'batch-1' })
  })

  it('normalizes every command failure and keeps initialization backward compatible', async () => {
    const error = new Error('backend exploded')
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const api = useCompressionProfiles()
    const calls = [
      () => api.getAllProfiles(),
      () => api.getProfileById('profile-1'),
      () => api.createProfile({
        name: 'New',
        icon: 'N',
        description: '',
        config: profile().config,
      }),
      () => api.updateProfile(profile()),
      () => api.deleteProfile('profile-1'),
      () => api.recordProfileUsage({
        profile_id: 'profile-1',
        success: false,
        files_count: 1,
        bytes_processed: 0,
      }),
      () => api.suggestProfile({ file_path: 'C:/input', file_size: 1 }),
    ]

    for (const call of calls) {
      mocks.invoke.mockRejectedValueOnce(error)
      await expect(call()).rejects.toThrow('backend exploded')
    }
    expect(consoleError).toHaveBeenCalledTimes(calls.length)

    await expect(api.initializeDefaultProfiles()).resolves.toBeUndefined()
    expect(consoleWarn).toHaveBeenCalledOnce()
  })
})

it('wim1531 profile loading and saving preserve encoder method and old profile default',async()=>{
  const raw=rawProfile(),api=useCompressionProfiles();raw.config.format='wim';raw.config.extra_params={...raw.config.extra_params,wim_method:'xpress'} as typeof raw.config.extra_params
  mocks.invoke.mockResolvedValueOnce(raw);const loaded=await api.getProfileById(raw.id);expect(loaded?.config.wimMethod).toBe('xpress');mocks.invoke.mockResolvedValueOnce(undefined);await api.updateProfile(loaded!)
  expect(mocks.invoke).toHaveBeenLastCalledWith('update_compression_profile',expect.objectContaining({profile:expect.objectContaining({config:expect.objectContaining({extra_params:expect.objectContaining({wim_method:'xpress'})})})}))
  const old=rawProfile();old.config.format='wim';mocks.invoke.mockResolvedValueOnce(old);expect((await api.getProfileById(old.id))?.config.wimMethod).toBeUndefined()
})

it('wim1532 profile loading and saving preserve encoder method and old profile default',async()=>{
  const raw=rawProfile(),api=useCompressionProfiles();raw.config.format='wim';raw.config.extra_params={...raw.config.extra_params,wim_method:'lzx'} as typeof raw.config.extra_params
  mocks.invoke.mockResolvedValueOnce(raw);const loaded=await api.getProfileById(raw.id);expect(loaded?.config.wimMethod).toBe('lzx');mocks.invoke.mockResolvedValueOnce(undefined);await api.updateProfile(loaded!)
  expect(mocks.invoke).toHaveBeenLastCalledWith('update_compression_profile',expect.objectContaining({profile:expect.objectContaining({config:expect.objectContaining({extra_params:expect.objectContaining({wim_method:'lzx'})})})}))
  const old=rawProfile();old.config.format='wim';mocks.invoke.mockResolvedValueOnce(old);expect((await api.getProfileById(old.id))?.config.wimMethod).toBeUndefined()
})

it('wim1533 profile loading and saving preserve encoder method and old profile default',async()=>{
  const raw=rawProfile(),api=useCompressionProfiles();raw.config.format='wim';raw.config.extra_params={...raw.config.extra_params,wim_method:'lzms'} as typeof raw.config.extra_params
  mocks.invoke.mockResolvedValueOnce(raw);const loaded=await api.getProfileById(raw.id);expect(loaded?.config.wimMethod).toBe('lzms');mocks.invoke.mockResolvedValueOnce(undefined);await api.updateProfile(loaded!)
  expect(mocks.invoke).toHaveBeenLastCalledWith('update_compression_profile',expect.objectContaining({profile:expect.objectContaining({config:expect.objectContaining({extra_params:expect.objectContaining({wim_method:'lzms'})})})}))
  const old=rawProfile();old.config.format='wim';mocks.invoke.mockResolvedValueOnce(old);expect((await api.getProfileById(old.id))?.config.wimMethod).toBeUndefined()
})

it('zip1535 normalizes and saves the PPMd profile method',async()=>{
 const raw=rawProfile(),api=useCompressionProfiles();raw.config.format='zip';raw.config.extra_params={...raw.config.extra_params,zip_method:'ppmd'};mocks.invoke.mockResolvedValueOnce(raw);const loaded=await api.getProfileById(raw.id);expect(loaded?.config.zipMethod).toBe('ppmd');mocks.invoke.mockResolvedValueOnce(undefined);await api.updateProfile(loaded!);expect(mocks.invoke).toHaveBeenLastCalledWith('update_compression_profile',expect.objectContaining({profile:expect.objectContaining({config:expect.objectContaining({extra_params:expect.objectContaining({zip_method:'ppmd'})})})}))
})

it('zip1534 normalizes and saves the BZip2 profile method',async()=>{
 const raw=rawProfile(),api=useCompressionProfiles();raw.config.format='zip';raw.config.extra_params={...raw.config.extra_params,zip_method:'bzip2'};mocks.invoke.mockResolvedValueOnce(raw);const loaded=await api.getProfileById(raw.id);expect(loaded?.config.zipMethod).toBe('bzip2');mocks.invoke.mockResolvedValueOnce(undefined);await api.updateProfile(loaded!);expect(mocks.invoke).toHaveBeenLastCalledWith('update_compression_profile',expect.objectContaining({profile:expect.objectContaining({config:expect.objectContaining({extra_params:expect.objectContaining({zip_method:'bzip2'})})})}))
})

it('zip1538 normalizes and saves the LZMA profile method',async()=>{
 const raw=rawProfile(),api=useCompressionProfiles();raw.config.format='zip';raw.config.extra_params={...raw.config.extra_params,zip_method:'lzma'};mocks.invoke.mockResolvedValueOnce(raw);const loaded=await api.getProfileById(raw.id);expect(loaded?.config.zipMethod).toBe('lzma');mocks.invoke.mockResolvedValueOnce(undefined);await api.updateProfile(loaded!);expect(mocks.invoke).toHaveBeenLastCalledWith('update_compression_profile',expect.objectContaining({profile:expect.objectContaining({config:expect.objectContaining({extra_params:expect.objectContaining({zip_method:'lzma'})})})}))
})

it('wim1539 profile loading and saving preserve encoder method and old profile default',async()=>{
  const raw=rawProfile(),api=useCompressionProfiles();raw.config.format='wim';raw.config.extra_params={...raw.config.extra_params,wim_method:'solid'} as typeof raw.config.extra_params
  mocks.invoke.mockResolvedValueOnce(raw);const loaded=await api.getProfileById(raw.id);expect(loaded?.config.wimMethod).toBe('solid');mocks.invoke.mockResolvedValueOnce(undefined);await api.updateProfile(loaded!)
  expect(mocks.invoke).toHaveBeenLastCalledWith('update_compression_profile',expect.objectContaining({profile:expect.objectContaining({config:expect.objectContaining({extra_params:expect.objectContaining({wim_method:'solid'})})})}))
  const old=rawProfile();old.config.format='wim';mocks.invoke.mockResolvedValueOnce(old);expect((await api.getProfileById(old.id))?.config.wimMethod).toBeUndefined()
})
