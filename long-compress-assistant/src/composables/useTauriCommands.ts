import type { ZipNameChoice } from '@/types/zipNames'
import { snapshotArguments, type ZpaqSnapshot, type ZpaqHistory } from '@/types/zpaqSnapshot'
import { invoke } from '@tauri-apps/api/tauri'
import type { PublishedArchiveOutput } from '@/types/archiveOutput'
import type { ZipPasswordEncoding } from '@/types/zipPassword'
import { message, open, save, ask } from '@tauri-apps/api/dialog'
import { useAppStore } from '@/stores/app'
import { useTaskStore } from '@/stores/task'
import { extractErrorMessage } from '@/utils'
import { DECOMPRESS_ARCHIVE_PICKER_EXTENSIONS } from '@/utils/compressionFormat'
import { archiveSourceFormat } from '@/utils/archiveSource'
import type { ResourcePreflightReport, ResourcePreflightRequest } from '@/types/resourcePreflight'
import type {
  PublishedVideoOutput,
  VideoCompressionDestinationPlan,
  VideoCompressionExecutionRequest,
  VideoCompressionPlan,
  VideoCompressionPlanRequest,
  VideoProbeReport,
} from '@/types/video'
import type {
  PdfCompressionExecutionRequest,
  PdfInputAnalysisReport,
  PdfInputCandidate,
  PdfOptimizationDestinationPlan,
  PublishedPdfOutput,
} from '@/types/pdf'
import type {
  ImageCompressionOutcome,
  ImageCompressionRequest,
  ImageDestinationPlan,
  ImageDestinationPlanRequest,
} from '@/utils/imageCompressionWorkspace'

const zipPasswordArguments = (encoding?: ZipPasswordEncoding) => encoding === undefined ? {} : { zipPasswordEncoding: encoding }

type ExtractionResult = string | { path: string; completed: number; skipped: number; bytes: number }

export interface DecompressOptions {
  nestedDepth?: number
  recycleNested?: boolean
  readerSelection?: import('@/types/archiveReading').ReaderSelection
  comparisonSelection?: import('@/types/sourceComparison').ComparisonSelection
  librarySourceId?: string
  libraryRevision?: string
  libraryKeepStructure?: boolean
  libraryConflictPolicy?: 'rename' | 'skip'

  zpaqSnapshot?: ZpaqSnapshot
  zpaqCatalogId?: string
  zpaqRetrieval?: import('@/types/zpaqRetrieval').ZpaqRetrievalSelection
  /** Actual browse format for task/history presentation, not a backend override. */
  sourceFormat?: string
  /** ZIP automatic compatibility; ALZ CP949 default for names and password. */
  zipPasswordEncoding?: ZipPasswordEncoding
  zipNameChoice?: ZipNameChoice
  zstdDictionaryPath?: string
  zstdAdditionalDictionaries?: string[]
  outputPath: string
  password?: string
  keepStructure: boolean
  overwrite: boolean
  deleteAfter: boolean
  preserveTimestamps?: boolean
  skipCorrupted?: boolean
  extractOnlyNewer?: boolean
  createSubdirectory?: boolean
  fileFilter?: string | null
  selectedEntries?: string[]
  paneRoots?: string[]
  browseRevision?: string
  conflictPolicy?: 'ask' | 'overwrite' | 'skip' | 'rename'
}

export interface FileConflictResolution {
  destPath: string
  action: 'overwrite' | 'skip' | 'rename'
}

export interface FileInfo {
  path: string
  name: string
  size: number
  isDir: boolean
  modified: number
}

export interface CompressOptions {
  fast_pack?: boolean
  zip_password_encoding?: ZipPasswordEncoding
  wim_method?: 'store' | 'xpress' | 'lzx' | 'lzms' | 'solid'
  seven_zip_filter?: 'none' | 'delta' | 'bcj_x86' | 'bcj_arm32' | 'bcj_arm_thumb' | 'bcj_arm64' | 'bcj_riscv'; seven_zip_delta_distance?: number; seven_zip_method?: 'lzma2' | 'lzma' | 'bzip2' | 'deflate' | 'ppmd' | 'copy'
  zip_method?: 'deflate' | 'zstd' | 'bzip2' | 'ppmd' | 'lzma' | 'store'
  zip_encryption?: 'aes256' | 'zipcrypto'
  zip_split_mode?: 'numeric' | 'standard'
  format?: string
  level: number
  password?: string
  split_size?: number | null
  create_solid_archive?: boolean
  encrypt_filenames?: boolean
  rar_recovery_percent?: number
  rar_recovery_volumes?: number
  preserve_paths?: boolean
  delete_after?: boolean
  verify_after?: boolean
  allow_insecure_password_cli?: boolean
}

export interface RarCompressionSupport {
  available: boolean
  encoder_path?: string | null
  message: string
}

export interface ArchiveEngineFormatCapability {
  name: string
  extensions: string[]
  canCreate: boolean
}

export interface ArchiveEngineCapabilities {
  available: boolean
  command?: string | null
  version?: string | null
  fullEngine: boolean
  formats: ArchiveEngineFormatCapability[]
  browseExtensions: string[]
  nestedExtensions: string[]
  boundedPreviewFormats: string[]
  boundedTextPreviewFormats?: string[]
  imagePreviewExtensions: string[]
  textPreviewExtensions: string[]
  message: string
}

export interface CompressionAnalysisResult {
  totalSize: number
  fileCount: number
  sampledFiles: number
  sampledBytes: number
  estimatedSize: number
  estimatedRatio: number
  estimatedSecondsLow: number
  estimatedSecondsHigh: number
  confidence: 'low' | 'medium' | 'high'
  recommendedFormat: string
  recommendedLevel: number
  recommendedSevenZipMethod?: 'copy'
  recommendedZipMethod?: 'store'
  recommendedSolid: boolean
  lowValueBytes: number
  lowValueFileCount: number
  reasons: string[]
}

export interface ArchiveEntryInfo {
  linkTarget?: string
  path: string
  name: string
  size: number
  sizeKnown?: boolean
  compressedSize: number | null
  modified: string | null
  crc: string | null
  encrypted: boolean
  isDir: boolean
}

export interface ArchiveBrowseResult {
  sourcePath?: string
  revision?: string
  zpaqHistory?: ZpaqHistory
  format: string
  entries: ArchiveEntryInfo[]
  totalFiles: number
  totalDirectories: number
  totalUncompressedSize: number
  totalCompressedSize: number
  encrypted: boolean
}

export interface ArchiveImagePreview {
  entryPath: string
  mimeType: string
  dataUrl: string
  byteSize: number
  width: number
  height: number
}

export interface ArchiveTextPreview {
  entryPath: string
  content: string
  encoding: string
  byteSize: number
  totalSize: number
  truncated: boolean
  lineCount: number
}

export interface ArchiveEntryOpenResult {
  status: 'opened' | 'confirmationRequired'
  entryPath: string
  cachePath: string | null
  dangerous: boolean
}

export interface NestedArchiveMaterializeResult {
  entryPath: string
  cachePath: string
  parentSha256: string
  contentSha256: string
  depth: number
}

export interface ArchiveDiagnosticIssue {
  code: string
  severity: 'info' | 'warning' | 'error'
  title: string
  detail: string
}

export interface ArchiveDiagnosticReport {
  lzopPrefix?: import('@/types/lzopRecovery').LzopRecoveryReport
  zpaqBlocks?: import('@/types/zpaqBlocks').ZpaqBlockReport
  filePath: string
  fileSize: number
  actualFormat: string
  status: string
  encrypted: boolean
  splitArchive: boolean
  volumesFound: number
  missingVolumes: string[]
  totalFiles: number
  totalDirectories: number
  totalUncompressedSize: number
  totalUncompressedSizeKnown?: boolean
  integrityTested: boolean
  canRepair: boolean
  recoverability: string
  issues: ArchiveDiagnosticIssue[]
  evidence: string[]
}

export interface ArchiveRecoveryEntryResult {
  name: string | null
  status: 'recovered' | 'missing' | 'checksum_failed' | 'unknown'
  reason: string
}

export interface ZipRepairResult {
  entryResults?: ArchiveRecoveryEntryResult[]
  recoveredEntries?: string[]
  format?: string
  outputFiles?: string[]
  outputPath: string
  recoveredFiles: number
  recoveredDirectories: number
  skippedEntries: string[]
  verified: boolean
  partial: boolean
  directoryRebuilt: boolean
  outputEncrypted: boolean
}

interface WordlistValidationResult {
  path: string
  valid: boolean
  valid_password_count: number
  error?: string | null
}

export const useTauriCommands = () => {
  const appStore = useAppStore()
  const extractionPath = (response: ExtractionResult) => {
    if (!response || typeof response === 'string') return response
    if (response.skipped) {
      appStore.setError('外层已解压。内层完成 ' + response.completed + ' 项，另有 ' + response.skipped + ' 项未展开，请查看执行日志。')
    }
    return response.path
  }
  const taskStore = useTaskStore()

  /**
   * 选择文件
   */
  const selectFiles = async (multiple = true, filters?: { name: string, extensions: string[] }[]) => {
    try {
      const selected = await open({
        multiple,
        filters: filters || [
          {
            name: appStore.t('dialog.compress_files'),
            extensions: DECOMPRESS_ARCHIVE_PICKER_EXTENSIONS
          },
          {
            name: appStore.t('dialog.all_files'),
            extensions: ['*']
          }
        ]
      })

      if (!selected) return []

      const files = Array.isArray(selected) ? selected : [selected]
      const fileInfos: FileInfo[] = []
      const metadataBatchSize = 16
      for (let start = 0; start < files.length; start += metadataBatchSize) {
        const batch = await Promise.all(
          files.slice(start, start + metadataBatchSize).map(filePath => getFileInfo(filePath))
        )
        fileInfos.push(...batch.filter((info): info is FileInfo => info !== null))
      }
      return fileInfos
    } catch (error) {
      console.error('Failed to select files:', error)
      await message(appStore.t('dialog.select_file_error').replace('{0}', String(error)), { type: 'error' })
      return []
    }
  }

  /**
   * 选择目录
   */
  const selectDirectory = async (defaultPath?: string) => {
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        defaultPath
      })

      return selected || null
    } catch (error) {
      console.error('Failed to select directory:', error)
      await message(appStore.t('dialog.select_dir_error').replace('{0}', String(error)), { type: 'error' })
      return null
    }
  }

  /**
   * 智能解压文件 (严密五级密码尝试逻辑)
   */
  const decompressFile = async (
    filePath: string,
    options: DecompressOptions,
    existingTaskId?: string
  ) => {
    const fileName = filePath.split(/[\\/]/).pop() || 'unknown'
    const taskId = existingTaskId || taskStore.addTask({
      id: Date.now().toString(),
      name: options.zpaqSnapshot ? `${fileName}（快照 ${options.zpaqSnapshot.version}）` : fileName,
      type: 'decompression',
      sourceFiles: [filePath],
      outputPath: options.outputPath,
      format: options.sourceFormat || archiveSourceFormat(filePath) || filePath.split('.').pop() || 'zip'
    })
    const trackedTask = taskStore.tasks.find(item => item.id === taskId)
    const zipNameChoice = options.zipNameChoice ?? trackedTask?.zipNameChoice
    if (trackedTask) {
      if (options.zpaqSnapshot && !trackedTask.name.includes(`（快照 ${options.zpaqSnapshot.version}）`)) trackedTask.name += `（快照 ${options.zpaqSnapshot.version}）`
      trackedTask.zpaqRetrieval = options.zpaqRetrieval
      trackedTask.zpaqCatalogId = options.zpaqCatalogId
      trackedTask.zpaqSnapshot = options.zpaqSnapshot ? { ...options.zpaqSnapshot } : undefined
      trackedTask.readerSelection = options.readerSelection
      trackedTask.comparisonSelection = options.comparisonSelection
      trackedTask.librarySourceId = options.librarySourceId
      trackedTask.libraryRevision = options.libraryRevision
      trackedTask.libraryKeepStructure = options.libraryKeepStructure
      trackedTask.libraryConflictPolicy = options.libraryConflictPolicy
      trackedTask.selectedEntries = options.selectedEntries ? [...options.selectedEntries] : undefined
      trackedTask.zipPasswordEncoding = options.zipPasswordEncoding
      trackedTask.zipNameChoice = zipNameChoice
      // Comparison selections retain their exact range and catalog identity.
      // Older unguarded selections keep the existing whole-archive history policy.
      trackedTask.executionConfig = {
        schemaVersion: 1, kind: 'archive-extraction', outputDirectory: options.outputPath,
        ...(/\.tar\.lzo(?:\.\d+)?$/i.test(filePath) && options.selectedEntries?.length
          && !options.readerSelection && !options.comparisonSelection && !options.librarySourceId && !options.zpaqCatalogId && !options.zpaqRetrieval
          ? {tarSelection:{paths:[...options.selectedEntries],keepStructure:options.keepStructure,conflictPolicy:options.conflictPolicy || 'rename'}} : {}),
        ...(options.zpaqRetrieval?{zpaqRetrieval:options.zpaqRetrieval}:{}),
        ...(options.readerSelection?{readerSelection:options.readerSelection}:{}),
        ...(options.comparisonSelection?{comparisonSelection:options.comparisonSelection}:{}),
        ...(options.zpaqCatalogId ? { zpaqCatalogId: options.zpaqCatalogId, selectedEntries: [...(options.selectedEntries || [])] } : {}),
        ...(options.librarySourceId ? {librarySourceId:options.librarySourceId,libraryRevision:options.libraryRevision,libraryKeepStructure:options.libraryKeepStructure??true,libraryConflictPolicy:options.libraryConflictPolicy??'rename',selectedEntries:[...(options.selectedEntries||[])]} : {}),
        ...(options.zpaqSnapshot ? { zpaqSnapshot: { ...options.zpaqSnapshot } } : {}),
        extractToSubfolder: options.createSubdirectory ?? false,
        ...(options.zipPasswordEncoding ? { zipPasswordEncoding: options.zipPasswordEncoding } : {}),
        ...(options.zstdDictionaryPath ? { zstdDictionaryRequired: true } : {}),
      }
    }

    try {
      taskStore.updateTaskStatus(taskId, 'preparing')
      const queued = await taskStore.queuedInputs(taskId)
      if (trackedTask && (!taskStore.tasks.includes(trackedTask) || ['cancelled', 'cancelling'].includes(trackedTask.status))) {
        throw new Error('任务已取消')
      }
      taskStore.updateTaskStatus(taskId, 'extracting')

      let comparisonResult: {path:string;outputBytes:number} | undefined
      const nested = !!options.nestedDepth && !options.zstdDictionaryPath && !options.comparisonSelection && !options.readerSelection &&
        !options.librarySourceId && !options.zpaqRetrieval && !options.zpaqSnapshot && !options.zpaqCatalogId &&
        !options.selectedEntries?.length && !options.fileFilter
      const response = options.comparisonSelection
        ? (comparisonResult = await invoke<{path:string;outputBytes:number}>('comparison_retrieve', {taskId,request:{...options.comparisonSelection,...(options.zipPasswordEncoding?{zipPasswordEncoding:options.zipPasswordEncoding}:{})},output:options.outputPath,password:options.password||null})).path
          : await invoke<ExtractionResult>(nested ? 'extract_nested' : 'extract_file', {
        ...(nested ? { depth:options.nestedDepth, recycleNested:options.recycleNested === true } : {}),
        taskId,
        filePath,
        outputPath: options.outputPath,
        password: options.password || null,
        options: {
          ...(queued.revision ? { queued_revision: queued.revision } : {}),
          ...(queued.paths.length ? { queued_inputs: queued.paths } : {}),
          ...(options.readerSelection?{reader_selection:options.readerSelection}:{}),
          ...(options.librarySourceId ? {library_source_id:options.librarySourceId,library_revision:options.libraryRevision} : {}),
          ...(options.zpaqRetrieval?{zpaq_retrieval:options.zpaqRetrieval}:{}),
          ...(options.zpaqCatalogId ? { zpaq_catalog_id: options.zpaqCatalogId } : {}),
          ...(options.zpaqSnapshot ? { zpaq_snapshot: options.zpaqSnapshot } : {}),
          ...(zipNameChoice ? { zip_name_choice: zipNameChoice } : {}),
          ...(options.zipPasswordEncoding === undefined ? {} : { zip_password_encoding: options.zipPasswordEncoding }),
          preserve_paths: options.keepStructure,
          parallel_zip: appStore.settings.parallelZipExtraction === true,
          ...(options.zstdDictionaryPath ? {
            zstd_dictionary_path: options.zstdDictionaryPath,
            ...(options.zstdAdditionalDictionaries?.length
              ? { zstd_additional_dictionaries: options.zstdAdditionalDictionaries } : {}),
          } : {}),
          overwrite_existing: options.overwrite,
          delete_after: options.deleteAfter,
          preserve_timestamps: options.preserveTimestamps ?? true,
          skip_corrupted: options.skipCorrupted ?? false,
          extract_only_newer: options.extractOnlyNewer ?? false,
          create_subdirectory: options.createSubdirectory ?? false,
          preserve_mark_of_web: appStore.settings.preserveMarkOfWeb,
          file_filter: options.fileFilter || null,
          selected_entries: options.selectedEntries || [],
          ...(options.browseRevision ? { browse_revision: options.browseRevision } : {}),
          ...(options.paneRoots?.length ? { pane_roots: options.paneRoots } : {}),
          conflict_policy: options.conflictPolicy || 'rename',
          enable_bruteforce: appStore.settings.enableBruteForce,
          bruteforce_wordlists: appStore.settings.bruteForceWordlists
        }
      })
      const result = extractionPath(response)
      const task = taskStore.tasks.find(item => item.id === taskId)
      if (task) {
        task.progress = 100
        task.outputPath = result
        if (comparisonResult) {
          // The final receipt measures published files after rename/skip. Staged
          // bytes or late progress events must not stand in for actual output.
          task.outputBytes = comparisonResult.outputBytes
          task.outputBytesEstimated = false
        }
      }
      taskStore.updateTaskStatus(taskId, 'completed')
      return result
    } catch (error: any) {
      const task = taskStore.tasks.find(item => item.id === taskId)
      if (task && !['cancelled', 'cancelling'].includes(task.status)) {
        const reason = extractErrorMessage(error)
        if (/File conflict requires resolution/i.test(reason)) {
          // Awaiting a choice is not terminal. Do not enqueue a failed history
          // write before the view has a chance to display the conflict dialog.
          taskStore.updateTaskStatus(taskId, 'pending')
          task.error = undefined
        } else {
          taskStore.failTask(taskId, reason)
        }
      }
      throw error
    }
  }

  /**
   * 批量解压文件
   */
  const decompressFiles = async (
    files: Array<{ path: string, options: DecompressOptions }>
  ) => {
    const results = []
    for (const file of files) {
      try {
        const result = await decompressFile(file.path, file.options)
        results.push({ file: file.path, success: true, result })
      } catch (error) {
        results.push({ 
          file: file.path, 
          success: false, 
          error: error instanceof Error ? error.message : String(error) 
        })
      }
    }
    return results
  }

  const resolveExtractionConflict = async (
    taskId: string,
    resolutions: FileConflictResolution[],
    fallbackAction?: 'overwrite' | 'skip' | 'rename',
  ) => {
    const task = taskStore.tasks.find(item => item.id === taskId)
    if (task?.error?.includes('[archive-output:Publishing:rollback-incomplete]')) {
      throw new Error(task.error)
    }
    const previousConflicts = task?.conflicts
    try {
      taskStore.updateTaskStatus(taskId, 'finalizing')
      // Revalidation may emit a fresh conflict list. Do not append it to the
      // stale choices; the backend retains staging until the user confirms.
      if (task) task.conflicts = []
      const response = await invoke<ExtractionResult>('resolve_extraction_conflict', {
        taskId,
        resolutions,
        fallbackAction: fallbackAction || null,
      })
      const result = extractionPath(response)
      if (task) {
        task.progress = 100
        task.outputPath = result
      }
      taskStore.updateTaskStatus(taskId, 'completed')
      return result
    } catch (error) {
      if (task && !['cancelled', 'cancelling'].includes(task.status)) {
        const reason = extractErrorMessage(error)
        if (/File conflict requires resolution/i.test(reason)) {
          taskStore.updateTaskStatus(taskId, 'pending')
          task.error = undefined
        } else {
          if (!task.conflicts.length && previousConflicts) task.conflicts = previousConflicts
          taskStore.failTask(taskId, reason)
        }
      }
      throw error
    }
  }

  const compressFiles = async (
    taskId: string,
    files: string[],
    outputPath: string,
    options: CompressOptions
  ) => {
    return await invoke<PublishedArchiveOutput>('compress_files', {
      taskId,
      files,
      outputPath,
      options
    })
  }

  const checkRarCompressionSupport = async (): Promise<RarCompressionSupport> => {
    return await invoke<RarCompressionSupport>('check_rar_compression_support')
  }

  const installWinRarWithWinget = async (): Promise<RarCompressionSupport> => {
    return await invoke<RarCompressionSupport>('install_winrar_with_winget')
  }

  const getArchiveEngineCapabilities = async (): Promise<ArchiveEngineCapabilities> => {
    return await invoke<ArchiveEngineCapabilities>('get_archive_engine_capabilities')
  }

  const openRarDownloadPage = async (): Promise<void> => {
    await invoke<void>('open_rar_download_page')
  }

  /**
   * 获取文件信息
   */
  const getFileInfo = async (filePath: string): Promise<FileInfo | null> => {
    try {
      const metadata = await invoke<any>('get_file_info', { path: filePath })
      return {
        path: filePath,
        name: metadata.name,
        size: metadata.size,
        isDir: metadata.is_dir,
        modified: metadata.modified ? new Date(metadata.modified).getTime() : Date.now()
      }
    } catch (error) {
      console.error('Failed to get file info:', error)
      return null
    }
  }

  /**
   * 列出目录内容
   */
  const listDirectory = async (dirPath: string): Promise<FileInfo[]> => {
    try {
      const fileInfos = await invoke<FileInfo[]>('list_files', { path: dirPath })

      return fileInfos.sort((a, b) => {
        if (a.isDir && !b.isDir) return -1
        if (!a.isDir && b.isDir) return 1
        return a.name.localeCompare(b.name)
      })
    } catch (error) {
      console.error('Failed to list directory:', error)
      return []
    }
  }

  /**
   * 检查文件是否可解压
   */
  const checkFileFormat = async (filePath: string): Promise<{
    supported: boolean
    format?: string
    encrypted: boolean
    error?: string
  }> => {
    // 通过后端 list_archive_contents 检测格式是否可解压
    try {
      await invoke<string[]>('list_archive_contents', { filePath, password: null })
      const ext = filePath.split('.').pop()?.toLowerCase() || 'unknown'
      return { supported: true, format: ext, encrypted: false }
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error)
      return {
        supported: false,
        encrypted: errMsg.toLowerCase().includes('password') || errMsg.toLowerCase().includes('encrypted'),
        error: errMsg
      }
    }
  }

  /**
   * 获取系统信息
   */
  const getSystemInfo = async () => {
    try {
      const result = await invoke('get_system_info')
      return result
    } catch (error) {
      console.error('Failed to get system info:', error)
      return null
    }
  }

  /**
   * 显示消息对话框
   */
  const showMessage = async (title: string, messageText: string, type: 'info' | 'warning' | 'error' = 'info') => {
    try {
      await message(messageText, { title, type })
    } catch (error) {
      console.error('Failed to show message:', error)
    }
  }

  /**
   * 保存文件
   */
  const saveFile = async (defaultPath?: string, filters?: { name: string, extensions: string[] }[]) => {
    try {
      const path = await save({
        defaultPath,
        filters: filters || [
          {
            name: appStore.t('dialog.text_files'),
            extensions: ['txt', 'md', 'json']
          }
        ]
      })
      return path
    } catch (error) {
      console.error('Failed to save file:', error)
      return null
    }
  }

  /**
   * 选择密码本 (TXT文件)
   */
  const selectWordlists = async () => {
    try {
      const selected = await open({
        multiple: true,
        filters: [
          {
            name: appStore.t('dialog.wordlist'),
            extensions: ['txt']
          }
        ]
      })

      if (!selected) return []
      const selectedPaths = Array.from(new Set(Array.isArray(selected) ? selected : [selected]))
      const validation = await invoke<WordlistValidationResult[]>('validate_wordlists', {
        paths: selectedPaths
      })

      const validPaths = validation
        .filter(result => result.valid)
        .map(result => result.path)
      const invalidResults = validation.filter(result => !result.valid)

      if (invalidResults.length > 0) {
        const details = invalidResults
          .slice(0, 5)
          .map(result => `${result.path.split(/[\\/]/).pop() || result.path}: ${result.error || 'Invalid wordlist'}`)
          .join('\n')
        const suffix = invalidResults.length > 5 ? `\n...and ${invalidResults.length - 5} more` : ''
        await message(
          appStore.t('dialog.wordlist_skipped').replace('{0}', String(invalidResults.length)) + '\n' + details + suffix,
          { title: appStore.t('dialog.wordlist_validation'), type: 'warning' }
        )
      }

      return validPaths
    } catch (error) {
      console.error('Failed to select wordlists:', error)
      await message(`Failed to validate wordlists: ${error}`, {
        title: 'Wordlist validation',
        type: 'error'
      })
      return []
    }
  }

  /**
   * 取消压缩/解压任务
   */
  /**
   * 在系统文件管理器中打开路径
   */
  /**
   * 导出密码到JSON文件
   */
  const exportPasswords = async () => {
    try {
      const encrypted = await invoke<any[]>('list_encrypted_passwords', {})
      if (!encrypted || encrypted.length === 0) {
        await message(appStore.t('dialog.no_passwords_export'), { title: appStore.t('vault.export'), type: 'info' })
        return
      }

      // 询问是否加密导出
      const shouldEncrypt = await ask(
        appStore.t('dialog.export_encrypt_prompt') || '是否使用密码加密导出文件？\n\n选择"是"将需要输入密码来加密导出；\n选择"否"将导出为未加密的JSON文件。',
        { title: appStore.t('vault.export'), type: 'info' }
      )

      let exportPassword: string | undefined
      if (shouldEncrypt) {
        // 使用浏览器原生 prompt 作为临时方案
        exportPassword = window.prompt(appStore.t('dialog.export_password_prompt') || '请输入导出密码：') || undefined
        if (!exportPassword) {
          await message(appStore.t('dialog.export_cancelled') || '已取消导出', { type: 'info' })
          return
        }
      }

      const savePath = await save({
        defaultPath: 'password_vault_export.json',
        filters: [{ name: appStore.t('dialog.json_files'), extensions: ['json'] }]
      })
      if (!savePath) return

      // 调用后端的导出命令
      const success = await invoke<boolean>('export_passwords_command', {
        filePath: savePath,
        exportPassword: exportPassword || null,
        encrypt: shouldEncrypt,
        includePasswords: true,
        includeMetadata: true,
        format: 'Json'
      })

      if (success) {
        await message(
          appStore.t('dialog.export_success').replace('{0}', String(encrypted.length)),
          { title: appStore.t('vault.export'), type: 'info' }
        )
      }
    } catch (error) {
      await message(appStore.t('dialog.export_failed').replace('{0}', extractErrorMessage(error)), { type: 'error' })
    }
  }

  /**
   * 从JSON文件导入密码
   */
  const importPasswords = async () => {
    try {
      const selectedPath = await open({
        multiple: false,
        filters: [{ name: appStore.t('dialog.json_files'), extensions: ['json'] }]
      })
      if (!selectedPath) return
      const filePath = Array.isArray(selectedPath) ? selectedPath[0] : selectedPath

      // 询问是否加密文件
      const isEncrypted = await ask(
        appStore.t('dialog.import_encrypted_prompt') || '导入文件是否使用密码加密？\n\n选择"是"将需要输入解密密码；\n选择"否"将作为未加密JSON文件导入。',
        { title: appStore.t('vault.import'), type: 'info' }
      )

      let importPassword: string | undefined
      if (isEncrypted) {
        importPassword = window.prompt(appStore.t('dialog.import_password_prompt') || '请输入导入密码：') || undefined
        if (!importPassword) {
          await message(appStore.t('dialog.import_cancelled') || '已取消导入', { type: 'info' })
          return
        }
      }

      // 调用后端的导入命令
      const imported = await invoke<number>('import_passwords_command', {
        filePath: filePath,
        importPassword: importPassword || null,
        encrypt: isEncrypted,
        format: 'Json'
      })

      await message(appStore.t('dialog.import_success').replace('{0}', String(imported)), { title: appStore.t('vault.import'), type: 'info' })
      return imported
    } catch (error) {
      await message(appStore.t('dialog.import_failed').replace('{0}', extractErrorMessage(error)), { type: 'error' })
    }
  }

  const openInExplorer = async (path: string) => {
    try {
      await invoke('open_in_explorer', { path })
    } catch (error) {
      console.error('Failed to open in explorer:', error)
    }
  }

  const listArchiveContents = async (filePath: string, password?: string) => {
    return await invoke<string[]>('list_archive_contents', { filePath, password: password || null })
  }

  const preflightOperationResources = async (
    request: ResourcePreflightRequest
  ): Promise<ResourcePreflightReport> => {
    return await invoke<ResourcePreflightReport>('preflight_operation_resources', {
      ...snapshotArguments(request.zpaqSnapshot),
      operation: request.operation,
      outputPath: request.outputPath,
      sourcePaths: request.sourcePaths,
      password: request.password || null,
      estimatedOutputBytes: request.estimatedOutputBytes ?? null,
      estimateReliable: request.estimateReliable ?? false,
    })
  }

  const openVideoOutputWithDefaultApplication = async (path: string) => {
    await invoke('open_video_output_with_default_application', { path })
  }

  const probeVideoInput = async (path: string): Promise<VideoProbeReport> => {
    return await invoke<VideoProbeReport>('probe_video_input', { path })
  }

  const analyzePdfInput = async (
    request: PdfInputCandidate,
  ): Promise<PdfInputAnalysisReport> => {
    return await invoke<PdfInputAnalysisReport>('analyze_pdf_input', { request })
  }

  const planPdfOptimizationDestination = async (
    source: string,
    mode: PdfCompressionExecutionRequest['mode'],
    outputDirectory: string | null,
    reservedDestinations: string[],
  ): Promise<PdfOptimizationDestinationPlan> => invoke<PdfOptimizationDestinationPlan>(
    'plan_pdf_optimization_destination',
    { source, mode, outputDirectory, reservedDestinations },
  )

  const compressPdfFile = async (
    taskId: string,
    request: PdfCompressionExecutionRequest,
  ): Promise<PublishedPdfOutput> => invoke<PublishedPdfOutput>('compress_pdf_file', { taskId, request })

  const openPdfOutputWithDefaultApplication = async (path: string) => {
    await invoke('open_pdf_output_with_default_application', { path })
  }

  const planVideoCompression = async (
    request: VideoCompressionPlanRequest,
  ): Promise<VideoCompressionPlan> => {
    return await invoke<VideoCompressionPlan>('plan_video_compression', { request })
  }

  const compressVideoFile = async (
    taskId: string,
    request: VideoCompressionExecutionRequest,
  ): Promise<PublishedVideoOutput> => {
    return await invoke<PublishedVideoOutput>('compress_video_file', { taskId, request })
  }

  const planVideoCompressionDestination = async (
    source: string,
    outputDirectory: string | null,
    reservedDestinations: string[],
  ): Promise<VideoCompressionDestinationPlan> => {
    return await invoke<VideoCompressionDestinationPlan>('plan_video_compression_destination', {
      source,
      outputDirectory,
      reservedDestinations,
    })
  }

  const analyzeCompressionSources = async (
    analysisId: string,
    paths: string[],
    format: string,
    level: number,
  ) => invoke<CompressionAnalysisResult>('analyze_compression_sources', {
    analysisId, paths, format, level,
  })

  const cancelCompressionAnalysis = async (analysisId: string) => {
    await invoke('cancel_compression_analysis', { analysisId })
  }

  const browseArchive = async (filePath: string, password?: string, browseId?: string, zipPasswordEncoding?: ZipPasswordEncoding, zpaqSnapshot?: ZpaqSnapshot, zipNameChoice?: ZipNameChoice) => {
    return await invoke<ArchiveBrowseResult>('browse_archive', {
      filePath,
      password: password || null,
      browseId: browseId || null,
      ...zipPasswordArguments(zipPasswordEncoding), ...snapshotArguments(zpaqSnapshot), ...(zipNameChoice ? { zipNameChoice } : {}),
    })
  }

  const planImageCompressionDestination = async (
    request: ImageDestinationPlanRequest,
  ): Promise<ImageDestinationPlan> => invoke<ImageDestinationPlan>('plan_image_compression_destination', { ...request })

  const compressImageFile = async (
    taskId: string,
    request: ImageCompressionRequest,
    expectedRevision?: string,
  ): Promise<ImageCompressionOutcome> => invoke<ImageCompressionOutcome>('compress_image_file', { taskId, request, expectedRevision })

  const cancelArchiveBrowse = async (browseId: string) => {
    await invoke('cancel_archive_browse', { browseId })
  }

  const previewArchiveImage = async (filePath: string, entryPath: string, password?: string, zipPasswordEncoding?: ZipPasswordEncoding, zpaqSnapshot?: ZpaqSnapshot, context?: { previewId: string; sourceRevision?: string; zipNameChoice?: ZipNameChoice }) => {
    return await invoke<ArchiveImagePreview>('preview_archive_image', {
      filePath, entryPath, password: password || null, ...zipPasswordArguments(zipPasswordEncoding), ...snapshotArguments(zpaqSnapshot), ...(context ?? {}),
    })
  }

  const previewArchiveText = async (filePath: string, entryPath: string, password?: string, zipPasswordEncoding?: ZipPasswordEncoding, zpaqSnapshot?: ZpaqSnapshot, context?: { previewId: string; sourceRevision?: string; zipNameChoice?: ZipNameChoice }) => {
    return await invoke<ArchiveTextPreview>('preview_archive_text', {
      filePath, entryPath, password: password || null, ...zipPasswordArguments(zipPasswordEncoding), ...snapshotArguments(zpaqSnapshot), ...(context ?? {}),
    })
  }

  const openArchiveEntry = async (filePath: string, entryPath: string, password?: string, allowDangerous = false, zipPasswordEncoding?: ZipPasswordEncoding, zpaqSnapshot?: ZpaqSnapshot, zipNameChoice?: ZipNameChoice, sourceRevision?: string) => {
    return await invoke<ArchiveEntryOpenResult>('open_archive_entry', {
      ...(sourceRevision ? { sourceRevision } : {}),
      filePath, entryPath, password: password || null, allowDangerous, ...zipPasswordArguments(zipPasswordEncoding), ...snapshotArguments(zpaqSnapshot), ...(zipNameChoice ? { zipNameChoice } : {}),
    })
  }

  const materializeNestedArchive = async (
    filePath: string,
    entryPath: string,
    password: string | undefined,
    targetDepth: number,
    ancestorHashes: string[],
    zipPasswordEncoding?: ZipPasswordEncoding,
    zpaqSnapshot?: ZpaqSnapshot,
    sourceRevision?: string,
    requestId?: string,
    zipNameChoice?: ZipNameChoice,
  ) => invoke<NestedArchiveMaterializeResult>('materialize_nested_archive', {
    filePath,
    entryPath,
    password: password || null,
    targetDepth,
    ancestorHashes,
    ...(sourceRevision ? { sourceRevision } : {}),
    ...(requestId ? { requestId } : {}),
    ...zipPasswordArguments(zipPasswordEncoding), ...snapshotArguments(zpaqSnapshot), ...(zipNameChoice ? { zipNameChoice } : {}),
  })

  const testArchiveIntegrity = async (filePath: string, password?: string, zipPasswordEncoding?: ZipPasswordEncoding, zpaqSnapshot?: ZpaqSnapshot) => {
    return await invoke<string>('test_archive_integrity', { filePath, password: password || null, ...zipPasswordArguments(zipPasswordEncoding), ...snapshotArguments(zpaqSnapshot) })
  }

  const diagnoseArchive = async (diagnosticId: string, filePath: string, password?: string, zipPasswordEncoding?: ZipPasswordEncoding, zpaqSnapshot?: ZpaqSnapshot) => {
    return await invoke<ArchiveDiagnosticReport>('diagnose_archive', {
      diagnosticId, filePath, password: password || null, ...zipPasswordArguments(zipPasswordEncoding), ...snapshotArguments(zpaqSnapshot),
    })
  }

  const cancelArchiveDiagnosis = async (diagnosticId: string) => {
    await invoke('cancel_archive_diagnosis', { diagnosticId })
  }

  const repairZip = async (repairId: string, filePath: string, outputPath: string, password?: string, zipPasswordEncoding?: ZipPasswordEncoding) => {
    return await invoke<ZipRepairResult>('repair_zip', { repairId, filePath, outputPath, password: password || null, ...zipPasswordArguments(zipPasswordEncoding) })
  }
  const repairRar = async (repairId: string, filePath: string, outputDirectory: string, password?: string) => {
    return invoke<ZipRepairResult>('repair_rar', { repairId, filePath, outputDirectory, password: password || null })
  }
  const groupArchiveDiagnosisSources = (paths: string[]) => invoke<Array<{path: string; selectedMembers: number}>>('group_archive_diagnosis_sources', {paths})
  const repairArchiveBatchItem = (operationId: string, filePath: string, outputDirectory: string, format: string, password?: string, zipPasswordEncoding?: ZipPasswordEncoding) => invoke<ZipRepairResult>('repair_archive_batch_item', {operationId, filePath, outputDirectory, format, password: password || null, ...zipPasswordArguments(zipPasswordEncoding)})
  const createRarRecoveryVolumes = (operationId: string, filePath: string, outputDirectory: string, count: number, password?: string) => invoke<{outputFiles: string[]; totalBytes: number; dataVolumes: number}>('create_rar_recovery_volumes', {operationId, filePath, outputDirectory, count, password: password || null})

  const cancelZipRepair = async (repairId: string) => {
    await invoke('cancel_zip_repair', { repairId })
  }

  const cancelCompression = async (taskId: string) => {
    const task = taskStore.tasks.find(item => item.id === taskId)
    if (!task || ['completed', 'failed', 'cancelled', 'cancelling'].includes(task.status)) return
    const previousStatus = task.status
    taskStore.updateTaskStatus(taskId, 'cancelling')
    try {
      await invoke('cancel_compression', { taskId })
      taskStore.updateTaskStatus(taskId, 'cancelled')
    } catch (error) {
      taskStore.updateTaskStatus(taskId, previousStatus)
      console.error('Failed to cancel task:', error)
    }
  }

  return {
    invoke, // Export raw invoke for custom commands
    selectFiles,
    selectDirectory,
    selectWordlists,
    decompressFile,
    decompressFiles,
    resolveExtractionConflict,
    compressFiles,
    planImageCompressionDestination,
    compressImageFile,
    preflightOperationResources,
    analyzePdfInput,
    planPdfOptimizationDestination,
    compressPdfFile,
    openPdfOutputWithDefaultApplication,
    probeVideoInput,
    planVideoCompression,
    compressVideoFile,
    planVideoCompressionDestination,
    analyzeCompressionSources,
    cancelCompressionAnalysis,
    checkRarCompressionSupport,
    installWinRarWithWinget,
    getArchiveEngineCapabilities,
    openRarDownloadPage,
    getFileInfo,
    listDirectory,
    checkFileFormat,
    getSystemInfo,
    showMessage,
    saveFile,
    exportPasswords,
    importPasswords,
    openInExplorer,
    openVideoOutputWithDefaultApplication,
    listArchiveContents,
    browseArchive,
    cancelArchiveBrowse,
    previewArchiveImage,
    previewArchiveText,
    openArchiveEntry,
    materializeNestedArchive,
    testArchiveIntegrity,
    diagnoseArchive,
    cancelArchiveDiagnosis,
    repairZip,
    repairRar,
    groupArchiveDiagnosisSources,
    repairArchiveBatchItem,
    createRarRecoveryVolumes,
    cancelZipRepair,
    cancelCompression,
    registerContextMenu: () => invoke<boolean>('register_context_menu'),
    unregisterContextMenu: () => invoke<boolean>('unregister_context_menu'),
    isContextMenuRegistered: () => invoke<boolean>('is_context_menu_registered')
  }
}
