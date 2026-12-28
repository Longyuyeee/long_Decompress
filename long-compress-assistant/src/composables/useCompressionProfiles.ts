import { ref } from 'vue'
import { normalizeSevenZipMethod } from '@/utils/sevenZipMethod'
import { invoke } from '@tauri-apps/api/tauri'
import { extractErrorMessage } from '@/utils'
import { isZipPasswordEncoding } from '@/types/zipPassword'
import type { CompressionProfile, CreateProfileRequest, PasswordStrategy, TaskTemplate, TaskTemplateDraftPlan, TaskTemplatePreview, TaskTemplateWatchFolderPreview, WatchFolderDraftBatch, WatchFolderRegistration, WatchFolderStatus } from '@/types'

// All instances share one invalidation signal for the app's draft listener.
export const watchFolderRevision = ref(0)

interface ApplyProfileParams {
  profile_id: string
  success: boolean
  files_count: number
  bytes_processed: number
}

interface SuggestProfileParams {
  file_path: string
  file_size: number
}

const normalizePasswordStrategy = (raw: any): PasswordStrategy => {
  if (!raw || raw === 'none' || raw.type === 'none') return { type: 'none' }
  if (raw === 'fixed' || raw.type === 'fixed') return { type: 'fixed' }

  const fromVault = raw.from_vault ?? raw.fromVault
  if (fromVault || raw.type === 'from_vault') {
    return {
      type: 'from_vault',
      categoryId: fromVault?.category_id ?? fromVault?.categoryId ?? raw.categoryId ?? null,
    }
  }

  const autoGenerate = raw.auto_generate ?? raw.autoGenerate
  if (autoGenerate || raw.type === 'auto_generate') {
    return {
      type: 'auto_generate',
      length: autoGenerate?.length ?? raw.length ?? 16,
      saveToVault: autoGenerate?.save_to_vault ?? autoGenerate?.saveToVault ?? raw.saveToVault ?? false,
    }
  }

  return { type: 'none' }
}

const toBackendPasswordStrategy = (strategy: PasswordStrategy) => {
  switch (strategy.type) {
    case 'fixed':
      return 'fixed'
    case 'from_vault':
      return { from_vault: { category_id: strategy.categoryId } }
    case 'auto_generate':
      return {
        auto_generate: {
          length: strategy.length,
          save_to_vault: strategy.saveToVault,
        },
      }
    default:
      return 'none'
  }
}

const normalizeProfile = (raw: any): CompressionProfile => {
  const autoApply = raw.autoApply ?? raw.auto_apply ?? {}
  const zipEncoding = raw.config.zipPasswordEncoding ?? raw.config.extra_params?.zip_password_encoding ?? raw.config.extraParams?.zip_password_encoding
  const zipMethod = raw.config.zipMethod ?? raw.config.extra_params?.zip_method ?? raw.config.extraParams?.zip_method
  const wimMethod = raw.config.wimMethod ?? raw.config.extra_params?.wim_method ?? raw.config.extraParams?.wim_method
  return ({
  id: raw.id,
  name: raw.name,
  icon: raw.icon,
  description: raw.description,
  config: {
    format: raw.config.format,
    sevenZipFilter: raw.config.sevenZipFilter ?? raw.config.extra_params?.seven_zip_filter ?? raw.config.extraParams?.seven_zip_filter ?? 'none',
    sevenZipDeltaDistance: Number(raw.config.sevenZipDeltaDistance ?? raw.config.extra_params?.seven_zip_delta_distance ?? raw.config.extraParams?.seven_zip_delta_distance ?? 1),
    sevenZipMethod: normalizeSevenZipMethod(raw.config.sevenZipMethod ?? raw.config.extra_params?.seven_zip_method ?? raw.config.extraParams?.seven_zip_method),
    level: raw.config.level,
    password: raw.config.password ?? null,
    splitArchive: raw.config.splitArchive ?? raw.config.split_archive ?? false,
    splitSize: raw.config.splitSize ?? raw.config.split_size ?? null,
    keepStructure: raw.config.keepStructure ?? raw.config.keep_structure ?? true,
    deleteAfter: raw.config.deleteAfter ?? raw.config.delete_after ?? false,
    verifyAfter: raw.config.verifyAfter ?? raw.config.verify_after ?? true,
    createSolidArchive: raw.config.createSolidArchive ?? raw.config.create_solid_archive ?? false,
    encryptFilenames: raw.config.encryptFilenames ?? raw.config.encrypt_filenames ?? false,
    ...((raw.config.rarRecoveryPercent ?? raw.config.extra_params?.rar_recovery_percent ?? raw.config.extraParams?.rar_recovery_percent) ? { rarRecoveryPercent: Number(raw.config.rarRecoveryPercent ?? raw.config.extra_params?.rar_recovery_percent ?? raw.config.extraParams?.rar_recovery_percent) } : {}),
    ...((raw.config.rarRecoveryVolumes ?? raw.config.extra_params?.rar_recovery_volumes ?? raw.config.extraParams?.rar_recovery_volumes) ? { rarRecoveryVolumes: Number(raw.config.rarRecoveryVolumes ?? raw.config.extra_params?.rar_recovery_volumes ?? raw.config.extraParams?.rar_recovery_volumes) } : {}),
    ...(wimMethod === 'xpress' || wimMethod === 'lzx' || wimMethod === 'lzms' || wimMethod === 'solid' ? { wimMethod } : {}),
    ...(isZipPasswordEncoding(zipEncoding) ? { zipPasswordEncoding: zipEncoding } : {}),
    ...(zipMethod === 'store' || zipMethod === 'zstd' || zipMethod === 'bzip2' || zipMethod === 'ppmd' || zipMethod === 'lzma' ? { zipMethod } : {}),
    ...((raw.config.zipEncryption ?? raw.config.extra_params?.zip_encryption ?? raw.config.extraParams?.zip_encryption) === 'zipcrypto' ? { zipEncryption: 'zipcrypto' as const } : {}),
    ...((raw.config.zipSplitMode ?? raw.config.extra_params?.zip_split_mode ?? raw.config.extraParams?.zip_split_mode) === 'standard' ? { zipSplitMode: 'standard' as const } : {}),
    filenameTemplate: raw.config.filenameTemplate ?? raw.config.filename_template ?? null,
    extraParams: raw.config.extraParams ?? raw.config.extra_params ?? {},
  },
  autoApply: {
    enabled: autoApply.enabled ?? false,
    mode: autoApply.mode ?? 'none',
    filePatterns: autoApply.filePatterns ?? autoApply.file_patterns ?? [],
    excludePatterns: autoApply.excludePatterns ?? autoApply.exclude_patterns ?? [],
    sizeRange: autoApply.sizeRange ?? autoApply.size_range ?? null,
  },
  passwordStrategy: normalizePasswordStrategy(raw.passwordStrategy ?? raw.password_strategy),
  stats: {
    useCount: raw.stats?.useCount ?? raw.stats?.use_count ?? 0,
    successCount: raw.stats?.successCount ?? raw.stats?.success_count ?? 0,
    failureCount: raw.stats?.failureCount ?? raw.stats?.failure_count ?? 0,
    totalFilesProcessed: raw.stats?.totalFilesProcessed ?? raw.stats?.total_files_processed ?? 0,
    totalBytesProcessed: raw.stats?.totalBytesProcessed ?? raw.stats?.total_bytes_processed ?? 0,
  },
  createdAt: raw.createdAt ?? raw.created_at ?? 0,
  lastUsedAt: raw.lastUsedAt ?? raw.last_used_at ?? null,
  })
}

const toBackendProfile = (profile: CompressionProfile) => ({
  id: profile.id,
  name: profile.name,
  icon: profile.icon,
  description: profile.description,
  config: {
    format: profile.config.format,
    level: profile.config.level,
    password: profile.config.password,
    split_archive: profile.config.splitArchive,
    split_size: profile.config.splitSize,
    keep_structure: profile.config.keepStructure,
    delete_after: profile.config.deleteAfter,
    verify_after: profile.config.verifyAfter,
    create_solid_archive: profile.config.createSolidArchive,
    encrypt_filenames: profile.config.encryptFilenames ?? false,
    filename_template: profile.config.filenameTemplate,
    extra_params: { ...profile.config.extraParams, wim_method: profile.config.wimMethod ?? 'store', zip_password_encoding: profile.config.zipPasswordEncoding ?? 'utf8', seven_zip_filter: profile.config.sevenZipFilter ?? 'none', seven_zip_delta_distance: String(profile.config.sevenZipDeltaDistance ?? 1), seven_zip_method: profile.config.sevenZipMethod ?? 'lzma2', zip_method: profile.config.zipMethod ?? 'deflate', zip_encryption: profile.config.zipEncryption ?? 'aes256',
      ...(profile.config.zipSplitMode ? { zip_split_mode: profile.config.zipSplitMode } : {}),
      ...(profile.config.rarRecoveryPercent ? { rar_recovery_percent: String(profile.config.rarRecoveryPercent) } : {}),
      ...(profile.config.rarRecoveryVolumes ? { rar_recovery_volumes: String(profile.config.rarRecoveryVolumes) } : {}) },
  },
  auto_apply: {
    enabled: profile.autoApply.enabled,
    mode: profile.autoApply.mode,
    file_patterns: profile.autoApply.filePatterns,
    exclude_patterns: profile.autoApply.excludePatterns,
    size_range: profile.autoApply.sizeRange,
  },
  password_strategy: toBackendPasswordStrategy(profile.passwordStrategy),
  stats: {
    use_count: profile.stats.useCount,
    success_count: profile.stats.successCount,
    failure_count: profile.stats.failureCount,
    total_files_processed: profile.stats.totalFilesProcessed,
    total_bytes_processed: profile.stats.totalBytesProcessed,
  },
  created_at: profile.createdAt,
  last_used_at: profile.lastUsedAt,
})

/**
 * 压缩配置组 Composable
 * 封装所有与配置组相关的 Tauri 命令调用
 */
export const useCompressionProfiles = () => {
  /**
   * 获取所有配置组
   */
  const getAllProfiles = async (): Promise<CompressionProfile[]> => {
    try {
      const profiles = await invoke<any[]>('get_compression_profiles')
      return profiles.map(normalizeProfile)
    } catch (error) {
      console.error('[useCompressionProfiles] Failed to get all profiles:', error)
      throw new Error(extractErrorMessage(error))
    }
  }

  /**
   * 根据 ID 获取配置组
   */
  const getProfileById = async (id: string): Promise<CompressionProfile | null> => {
    try {
      const profile = await invoke<any | null>('get_compression_profile', { id })
      return profile ? normalizeProfile(profile) : null
    } catch (error) {
      console.error(`[useCompressionProfiles] Failed to get profile ${id}:`, error)
      throw new Error(extractErrorMessage(error))
    }
  }

  /**
   * 创建新配置组
   */
  const createProfile = async (input: CreateProfileRequest): Promise<string> => {
    try {
      const profile = input.autoApply ? {
        ...input,
        autoApply: {
          enabled: input.autoApply.enabled,
          mode: input.autoApply.mode,
          file_patterns: input.autoApply.filePatterns,
          exclude_patterns: input.autoApply.excludePatterns,
          size_range: input.autoApply.sizeRange,
        },
      } : input
      return await invoke<string>('create_compression_profile', { profile: { ...profile,
        config: { ...input.config, extraParams: { ...input.config.extraParams,
          wim_method: input.config.wimMethod ?? 'store', zip_password_encoding: input.config.zipPasswordEncoding ?? 'utf8', seven_zip_filter: input.config.sevenZipFilter ?? 'none', seven_zip_delta_distance: String(input.config.sevenZipDeltaDistance ?? 1), seven_zip_method: input.config.sevenZipMethod ?? 'lzma2', zip_method: input.config.zipMethod ?? 'deflate', zip_encryption: input.config.zipEncryption ?? 'aes256',
          ...(input.config.zipSplitMode ? { zip_split_mode: input.config.zipSplitMode } : {}), ...(input.config.rarRecoveryPercent ? { rar_recovery_percent: String(input.config.rarRecoveryPercent) } : {}), ...(input.config.rarRecoveryVolumes ? { rar_recovery_volumes: String(input.config.rarRecoveryVolumes) } : {}) } } } })
    } catch (error) {
      console.error('[useCompressionProfiles] Failed to create profile:', error)
      throw new Error(extractErrorMessage(error))
    }
  }

  /**
   * 更新配置组
   */
  const updateProfile = async (profile: CompressionProfile): Promise<void> => {
    try {
      await invoke<void>('update_compression_profile', { id: profile.id, profile: toBackendProfile(profile) })
    } catch (error) {
      console.error(`[useCompressionProfiles] Failed to update profile ${profile.id}:`, error)
      throw new Error(extractErrorMessage(error))
    }
  }

  /**
   * 删除配置组
   */
  const deleteProfile = async (id: string): Promise<void> => {
    try {
      await invoke<void>('delete_compression_profile', { id })
    } catch (error) {
      console.error(`[useCompressionProfiles] Failed to delete profile ${id}:`, error)
      throw new Error(extractErrorMessage(error))
    }
  }

  /**
   * 记录配置组应用（更新统计数据）
   */
  const recordProfileUsage = async (params: ApplyProfileParams): Promise<void> => {
    try {
      await invoke<void>('apply_compression_profile', {
        profileId: params.profile_id,
        success: params.success,
        filesCount: params.files_count,
        bytesProcessed: params.bytes_processed,
      })
    } catch (error) {
      console.error(
        `[useCompressionProfiles] Failed to record usage for profile ${params.profile_id}:`,
        error
      )
      throw new Error(extractErrorMessage(error))
    }
  }

  /**
   * 根据文件路径推荐配置组
   */
  const suggestProfile = async (
    params: SuggestProfileParams
  ): Promise<CompressionProfile | null> => {
    try {
      const profile = await invoke<any | null>('suggest_compression_profile', {
        filePath: params.file_path,
        fileSize: params.file_size,
      })
      return profile ? normalizeProfile(profile) : null
    } catch (error) {
      console.error(
        `[useCompressionProfiles] Failed to suggest profile for ${params.file_path}:`,
        error
      )
      throw new Error(extractErrorMessage(error))
    }
  }

  /**
   * 初始化默认配置组（应用启动时自动执行，无需手动调用）
   */
  const initializeDefaultProfiles = async (): Promise<void> => {
    // 后端在 main.rs 中自动初始化，前端无需调用
    // 保留此方法以兼容现有代码
    console.warn('[useCompressionProfiles] initializeDefaultProfiles is deprecated - profiles are auto-initialized on app startup')
  }

  const exportTaskTemplate = async (profileId: string, filePath: string): Promise<TaskTemplate> => {
    return await invoke<TaskTemplate>('export_task_template', { profileId, filePath })
  }

  const previewTaskTemplate = async (filePath: string): Promise<TaskTemplatePreview> => {
    return await invoke<TaskTemplatePreview>('preview_task_template', { filePath })
  }

  const importTaskTemplate = async (filePath: string, expectedSha256: string): Promise<string> => {
    return await invoke<string>('import_task_template', { filePath, expectedSha256 })
  }

  const planTaskTemplateDraft = async (profileId: string, filePaths: string[]): Promise<TaskTemplateDraftPlan> => {
    return await invoke<TaskTemplateDraftPlan>('plan_task_template_draft', { profileId, filePaths })
  }

  const previewTaskTemplateWatchFolder = async (
    profileId: string,
    folderPath: string,
  ): Promise<TaskTemplateWatchFolderPreview> => {
    return await invoke<TaskTemplateWatchFolderPreview>('preview_task_template_watch_folder', {
      profileId,
      folderPath,
    })
  }

  const listTaskTemplateWatchFolders = async (): Promise<WatchFolderRegistration[]> => {
    return await invoke<WatchFolderRegistration[]>('list_task_template_watch_folders')
  }

  const createTaskTemplateWatchFolder = async (
    profileId: string,
    folderPath: string,
  ): Promise<WatchFolderRegistration> => {
    const result = await invoke<WatchFolderRegistration>('create_task_template_watch_folder', {
      profileId,
      folderPath,
    })
    watchFolderRevision.value++
    return result
  }

  const setTaskTemplateWatchFolderStatus = async (
    id: string,
    status: WatchFolderStatus,
  ): Promise<WatchFolderRegistration> => {
    const result = await invoke<WatchFolderRegistration>('set_task_template_watch_folder_status', {
      id,
      status,
    })
    watchFolderRevision.value++
    return result
  }

  const deleteTaskTemplateWatchFolder = async (id: string): Promise<void> => {
    await invoke<void>('delete_task_template_watch_folder', { id })
    watchFolderRevision.value++
  }

  const listPendingTaskTemplateWatchBatches = async (): Promise<WatchFolderDraftBatch[]> => {
    return await invoke<WatchFolderDraftBatch[]>('list_pending_task_template_watch_batches')
  }

  const acknowledgeTaskTemplateWatchBatch = async (id: string): Promise<void> => {
    await invoke<void>('acknowledge_task_template_watch_batch', { id })
  }

  return {
    getAllProfiles,
    getProfileById,
    createProfile,
    updateProfile,
    deleteProfile,
    recordProfileUsage,
    suggestProfile,
    initializeDefaultProfiles,
    exportTaskTemplate,
    previewTaskTemplate,
    importTaskTemplate,
    planTaskTemplateDraft,
    previewTaskTemplateWatchFolder,
    listTaskTemplateWatchFolders,
    createTaskTemplateWatchFolder,
    setTaskTemplateWatchFolderStatus,
    deleteTaskTemplateWatchFolder,
    listPendingTaskTemplateWatchBatches,
    acknowledgeTaskTemplateWatchBatch,
  }
}
