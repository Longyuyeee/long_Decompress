import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useTauriCommands } from '@/composables/useTauriCommands'
import { useAppStore } from '@/stores/app'
import { useTaskStore } from '@/stores/task'

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  open: vi.fn(),
  save: vi.fn(),
  message: vi.fn(),
  ask: vi.fn(),
}))

vi.mock('@tauri-apps/api/tauri', () => ({ invoke: mocks.invoke }))
vi.mock('@tauri-apps/api/dialog', () => ({
  open: mocks.open,
  save: mocks.save,
  message: mocks.message,
  ask: mocks.ask,
}))

const decompressionOptions = {
  outputPath: 'C:/output',
  keepStructure: true,
  overwrite: false,
  deleteAfter: false,
} as const

describe('useTauriCommands', () => {
  it('keeps a ZIP filename choice separate from passwords and from the next operation', async () => {
    mocks.invoke.mockImplementation(async cmd => cmd === 'extract_file' ? 'C:/output' : undefined)
    const api = useTauriCommands()
    const choice = { encoding: 'cp932' as const, revision: 'directory' }
    await api.browseArchive('C:/old.zip', undefined, 'browse', 'cp936', undefined, choice)
    expect(mocks.invoke).toHaveBeenCalledWith('browse_archive', expect.objectContaining({
      zipNameChoice: choice, zipPasswordEncoding: 'cp936',
    }))
    await api.decompressFile('C:/old.zip', {
      ...decompressionOptions, selectedEntries: ['表.jpg'], zipNameChoice: choice, zipPasswordEncoding: 'cp936',
    })
    expect(mocks.invoke).toHaveBeenCalledWith('extract_file', expect.objectContaining({
      options: expect.objectContaining({
        zip_name_choice: choice, selected_entries: ['表.jpg'], zip_password_encoding: 'cp936',
      }),
    }))
    await api.decompressFile('C:/other.zip', decompressionOptions)
    const calls = mocks.invoke.mock.calls.filter(([cmd]) => cmd === 'extract_file')
    expect(calls.at(-1)?.[1].options).not.toHaveProperty('zip_name_choice')
  })

  it('sends the selected folder separately from its archive entries only for file pane copies', async () => {
    mocks.invoke.mockImplementation(async cmd => cmd === 'extract_file' ? 'C:/output' : undefined)
    const api = useTauriCommands()
    await api.decompressFile('C:/photos.zip', {
      ...decompressionOptions, selectedEntries:['docs/photos/cover.jpg'], paneRoots:['docs/photos/'],
    })
    expect(mocks.invoke).toHaveBeenCalledWith('extract_file', expect.objectContaining({
      options: expect.objectContaining({selected_entries:['docs/photos/cover.jpg'],pane_roots:['docs/photos/'],preserve_paths:true}),
    }))
    await api.decompressFile('C:/other.zip', decompressionOptions)
    const calls = mocks.invoke.mock.calls.filter(([cmd]) => cmd === 'extract_file')
    expect(calls.at(-1)?.[1].options).not.toHaveProperty('pane_roots')
  })
  it('only continues inside full archives on request and preserves the outer result', async () => {
    mocks.invoke.mockImplementation(async cmd => cmd === 'extract_nested'
      ? { path:'D:/outer', bytes: 32, completed:1, skipped:0 } : 'D:/part')
    const api = useTauriCommands()
    expect(await api.decompressFile('D:/outer.zip', { ...decompressionOptions, nestedDepth: 1 })).toBe('D:/outer')
    expect(mocks.invoke).toHaveBeenCalledWith('extract_nested', expect.objectContaining({depth:1, recycleNested:false}))
    expect(await api.decompressFile('D:/part.zip', {
      ...decompressionOptions, selectedEntries:['only.zip'], nestedDepth:3,
    })).toBe('D:/part')
    expect(mocks.invoke).toHaveBeenCalledWith('extract_file', expect.objectContaining({filePath:'D:/part.zip'}))
  })
  it('nested1723 binds materialization to the browsed source and cancellable request',async()=>{
    await useTauriCommands().materializeNestedArchive('C:/outer.tar.lzo.001','links/copy.zip','',2,[],undefined,undefined,'source-revision','nested-request')
    expect(mocks.invoke).toHaveBeenCalledWith('materialize_nested_archive',{filePath:'C:/outer.tar.lzo.001',entryPath:'links/copy.zip',password:null,targetDepth:2,ancestorHashes:[],sourceRevision:'source-revision',requestId:'nested-request'})
  })
  it.each(['C:/complete.tar.lzo','C:/complete.tar.lzo.001'])('full1721 keeps whole-archive extraction and history distinct from a subset: %s', async path => {
    mocks.invoke.mockImplementation(async cmd => cmd === 'extract_file' ? 'D:/whole' : undefined)
    await useTauriCommands().decompressFile(path,{...decompressionOptions,outputPath:'D:/whole',sourceFormat:'TAR.LZO'})
    expect(mocks.invoke).toHaveBeenCalledWith('extract_file',expect.objectContaining({filePath:path,options:expect.objectContaining({selected_entries:[],preserve_paths:true})}))
    const task=useTaskStore().tasks[0]
    expect(task).toMatchObject({status:'completed',format:'TAR.LZO',outputPath:'D:/whole'})
    expect(task.executionConfig).not.toHaveProperty('tarSelection')
  })
  it('selected1720 retains exact TAR.LZO selection and publication options for history retry', async () => {
    mocks.invoke.mockImplementation(async cmd => cmd === 'extract_file' ? 'D:/out' : undefined)
    await useTauriCommands().decompressFile('C:/source.tar.lzo.001', {...decompressionOptions,keepStructure:false,conflictPolicy:'skip',selectedEntries:['alias.txt'],password:'private1720'})
    const task = useTaskStore().tasks[0]
    expect(task.executionConfig).toMatchObject({tarSelection:{paths:['alias.txt'],keepStructure:false,conflictPolicy:'skip'}})
    expect(JSON.stringify(task.executionConfig)).not.toContain('private1720')
    expect(mocks.invoke).toHaveBeenCalledWith('extract_file',expect.objectContaining({options:expect.objectContaining({selected_entries:['alias.txt'],preserve_paths:false,conflict_policy:'skip'})}))
  })
  it('zpaq164 sends subset intent through extraction and retains it in the final execution record',async()=>{
    const selection={snapshot:{version:3,date:20261020150000},revision:'a'.repeat(64),paths:['docs/good.txt']}
    mocks.invoke.mockImplementation(async cmd=>cmd==='extract_file'?'D:/out/ZPAQ-partial':undefined)
    await useTauriCommands().decompressFile('C:/backup.zpaq',{...decompressionOptions,zpaqRetrieval:selection,zpaqSnapshot:selection.snapshot,selectedEntries:selection.paths,password:'private-164'})
    expect(mocks.invoke).toHaveBeenCalledWith('extract_file',expect.objectContaining({options:expect.objectContaining({zpaq_retrieval:selection,zpaq_snapshot:selection.snapshot,selected_entries:selection.paths})}))
    expect(useTaskStore().tasks[0]).toMatchObject({status:'completed',zpaqRetrieval:selection,executionConfig:{zpaqRetrieval:selection}})
    expect(JSON.stringify(useTaskStore().tasks[0].executionConfig)).not.toContain('private-164')
  })

  it('comparison1555 invokes scoped password retrieval with explicit input encoding, without broad extraction fallback',async()=>{
    mocks.invoke.mockImplementation(async command=>command==='comparison_retrieve'?{path:'D:/out',outputBytes:4}:undefined);const comparisonSelection={source:{path:'C:/group.zip',kind:'zip' as const,revision:'a'.repeat(64),encrypted:true},paths:['one.txt'],keepStructure:true,conflictPolicy:'rename' as const};await useTauriCommands().decompressFile('C:/group.zip',{...decompressionOptions,comparisonSelection,password:'session-1555',zipPasswordEncoding:'cp936'});expect(mocks.invoke).toHaveBeenCalledWith('comparison_retrieve',expect.objectContaining({password:'session-1555',request:expect.objectContaining({zipPasswordEncoding:'cp936',paths:['one.txt']})}));expect(JSON.stringify(useTaskStore().tasks[0].executionConfig)).not.toContain('session-1555');expect(mocks.invoke.mock.calls.some(([command])=>command==='extract_file')).toBe(false)
  })

  it.each([0, 25])('comparison1554 keeps measured final publication bytes including skipped output: %s', async outputBytes => {
    const comparisonSelection = {source:{kind:'directory' as const,path:'C:/source',revision:'a'.repeat(64)},paths:['selected.txt'],keepStructure:true,conflictPolicy:'skip' as const}
    mocks.invoke.mockImplementation(async command => command === 'comparison_retrieve' ? {path:'D:/actual',outputBytes} : undefined)
    const result = await useTauriCommands().decompressFile('C:/source',{...decompressionOptions,comparisonSelection})
    expect(result).toBe('D:/actual')
    expect(useTaskStore().tasks[0]).toMatchObject({status:'completed',outputPath:'D:/actual',outputBytes,outputBytesEstimated:false})
    expect(mocks.invoke.mock.calls.some(([command]) => command === 'extract_file')).toBe(false)
  })

  it('library1549 passes live library identity and exact paths to extraction and records only that range',async()=>{
    mocks.invoke.mockImplementation(async command=>command==='extract_file'?'D:/out':undefined)
    await useTauriCommands().decompressFile('C:/source.zip',{...decompressionOptions,outputPath:'D:/out',password:'secret-1549',librarySourceId:'source',libraryRevision:'revision',libraryKeepStructure:false,libraryConflictPolicy:'skip',selectedEntries:['docs/合同.txt'],keepStructure:false,conflictPolicy:'skip'})
    expect(mocks.invoke).toHaveBeenCalledWith('extract_file',expect.objectContaining({options:expect.objectContaining({library_source_id:'source',library_revision:'revision',selected_entries:['docs/合同.txt'],preserve_paths:false,conflict_policy:'skip'})}))
    expect(useTaskStore().tasks[0].executionConfig).toMatchObject({librarySourceId:'source',libraryRevision:'revision',selectedEntries:['docs/合同.txt'],libraryKeepStructure:false,libraryConflictPolicy:'skip'});expect(JSON.stringify(useTaskStore().tasks[0].executionConfig)).not.toContain('secret-1549')
  })

  it('zpaq1530 binds all read commands and task history to the selected transaction', async () => {
    const snapshot = { version: 1, date: 20261020130000 }, api = useTauriCommands()
    await api.browseArchive('C:/old.zpaq','key','browse',undefined,snapshot)
    await api.previewArchiveText('C:/old.zpaq','资料/说明.txt','key',undefined,snapshot)
    await api.previewArchiveImage('C:/old.zpaq','资料/图标.png','key',undefined,snapshot)
    await api.openArchiveEntry('C:/old.zpaq','资料/说明.txt','key',false,undefined,snapshot)
    await api.materializeNestedArchive('C:/old.zpaq','old.zip','key',2,[],undefined,snapshot)
    await api.testArchiveIntegrity('C:/old.zpaq','key',undefined,snapshot)
    await api.diagnoseArchive('diagnosis','C:/old.zpaq','key',undefined,snapshot)
    for(const name of ['browse_archive','preview_archive_text','preview_archive_image','open_archive_entry','materialize_nested_archive','test_archive_integrity','diagnose_archive']) expect(mocks.invoke).toHaveBeenCalledWith(name,expect.objectContaining({zpaqSnapshot:snapshot}))
    await api.decompressFile('C:/old.zpaq',{...decompressionOptions,zpaqSnapshot:snapshot,password:'key',selectedEntries:['资料/后来删除.txt']})
    expect(mocks.invoke).toHaveBeenCalledWith('extract_file',expect.objectContaining({options:expect.objectContaining({zpaq_snapshot:snapshot})}))
    const task=useTaskStore().tasks[0];expect(task.zpaqSnapshot).toEqual(snapshot);expect(task.executionConfig).toMatchObject({zpaqSnapshot:snapshot});expect(JSON.stringify(task.executionConfig)).not.toContain('"key"')
  })
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    vi.clearAllMocks()
    Object.values(mocks).forEach(mock => mock.mockReset())
    mocks.invoke.mockResolvedValue(undefined)
    mocks.message.mockResolvedValue(undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.spyOn(window, 'prompt').mockReturnValue(null)
  })
  it('retains ALZ source format and reusable codepage after selected extraction, without passwords or selection replay', async () => {
    await useTauriCommands().decompressFile('C:/原卷.a01',{...decompressionOptions,sourceFormat:'ALZ',zipPasswordEncoding:'cp936',password:'private-key',selectedEntries:['说明.txt']})
    const task=useTaskStore().tasks[0]
    expect(task.format).toBe('ALZ')
    expect(task.executionConfig).toEqual({schemaVersion:1,kind:'archive-extraction',outputDirectory:'C:/output',extractToSubfolder:false,zipPasswordEncoding:'cp936'})
    expect(task.selectedEntries).toEqual(['说明.txt'])
    expect(JSON.stringify(task.executionConfig)).not.toContain('private-key')
    expect(JSON.stringify(task.executionConfig)).not.toContain('selectedEntries')
  })

  it.each([false, true])('passes the explicit parallel ZIP setting when a new extraction starts: %s', async enabled => {
    useAppStore().settings.parallelZipExtraction = enabled
    await useTauriCommands().decompressFile('C:/test.zip', decompressionOptions)
    expect(mocks.invoke).toHaveBeenCalledWith('extract_file', expect.objectContaining({ options: expect.objectContaining({ parallel_zip: enabled }) }))
  })

  it.each(['cp932', 'cp936', 'cp950'] as const)('keeps %s input across extraction and archive command wrappers', async encoding => {
    mocks.invoke.mockImplementation(async command => command === 'extract_file' ? 'C:/output' : undefined)
    const api = useTauriCommands()
    await api.decompressFile('C:/old.zip', { ...decompressionOptions, password: 'not-persisted', zipPasswordEncoding: encoding })
    expect(mocks.invoke).toHaveBeenCalledWith('extract_file', expect.objectContaining({ options: expect.objectContaining({ zip_password_encoding: encoding }) }))
    expect(useTaskStore().tasks[0].executionConfig).toMatchObject({ zipPasswordEncoding: encoding })
    expect(JSON.stringify(useTaskStore().tasks[0].executionConfig)).not.toContain('not-persisted')
    await api.browseArchive('C:/old.zip', 'secret', 'browse', encoding)
    await api.previewArchiveImage('C:/old.zip', 'image.png', 'secret', encoding)
    await api.previewArchiveText('C:/old.zip', 'readme.txt', 'secret', encoding)
    await api.openArchiveEntry('C:/old.zip', 'readme.txt', 'secret', false, encoding)
    await api.materializeNestedArchive('C:/old.zip', 'nested.zip', 'secret', 1, [], encoding)
    await api.testArchiveIntegrity('C:/old.zip', 'secret', encoding)
    await api.diagnoseArchive('diagnostic', 'C:/old.zip', 'secret', encoding)
    await api.repairZip('repair', 'C:/old.zip', 'C:/new.zip', 'secret', encoding)
    await api.repairArchiveBatchItem('batch-repair', 'C:/old.zip', 'C:/output', 'ZIP', 'secret', encoding)
    for (const name of ['browse_archive', 'preview_archive_image', 'preview_archive_text', 'open_archive_entry', 'materialize_nested_archive', 'test_archive_integrity', 'diagnose_archive', 'repair_zip', 'repair_archive_batch_item']) {
      expect(mocks.invoke).toHaveBeenCalledWith(name, expect.objectContaining({ zipPasswordEncoding: encoding }))
    }
  })

  it('selects files while skipping metadata entries that cannot be read', async () => {
    mocks.open.mockResolvedValue(['C:/archives/good.zip', 'C:/archives/blocked.zip'])
    mocks.invoke.mockImplementation(async (command: string, payload: { path?: string }) => {
      if (command === 'get_file_info' && payload.path?.endsWith('good.zip')) {
        return { name: 'good.zip', size: 42, is_dir: false, modified: '2026-07-27T00:00:00Z' }
      }
      if (command === 'get_file_info') throw new Error('Access denied')
      return undefined
    })

    const result = await useTauriCommands().selectFiles()

    expect(result).toEqual([{
      path: 'C:/archives/good.zip',
      name: 'good.zip',
      size: 42,
      isDir: false,
      modified: Date.parse('2026-07-27T00:00:00Z'),
    }])
    expect(mocks.open).toHaveBeenCalledWith(expect.objectContaining({
      multiple: true,
      filters: expect.arrayContaining([
        expect.objectContaining({ extensions: expect.arrayContaining(['zip', '7z', 'rar']) }),
      ]),
    }))
    expect(mocks.message).not.toHaveBeenCalled()
  })

  it('reports file and directory picker failures without leaking exceptions', async () => {
    mocks.open.mockRejectedValueOnce(new Error('picker unavailable'))
    const commands = useTauriCommands()

    await expect(commands.selectFiles(false)).resolves.toEqual([])
    expect(mocks.message).toHaveBeenLastCalledWith(
      expect.stringContaining('picker unavailable'),
      { type: 'error' },
    )

    mocks.open.mockRejectedValueOnce('directory permission denied')
    await expect(commands.selectDirectory('C:/start')).resolves.toBeNull()
    expect(mocks.message).toHaveBeenLastCalledWith(
      expect.stringContaining('directory permission denied'),
      { type: 'error' },
    )
  })

  it('returns selected directories and save paths, including cancellation', async () => {
    const commands = useTauriCommands()
    mocks.open.mockResolvedValueOnce('C:/chosen')
    await expect(commands.selectDirectory('C:/start')).resolves.toBe('C:/chosen')
    expect(mocks.open).toHaveBeenLastCalledWith({
      directory: true,
      multiple: false,
      defaultPath: 'C:/start',
    })

    mocks.save.mockResolvedValueOnce('C:/chosen/report.json')
    await expect(commands.saveFile('report.json')).resolves.toBe('C:/chosen/report.json')
    mocks.save.mockResolvedValueOnce(null)
    await expect(commands.saveFile()).resolves.toBeNull()
  })

  it('stores the committed output separately from the original extraction settings', async () => {
    mocks.invoke.mockImplementation(async (command: string) => command === 'extract_file' ? 'C:/output/demo' : undefined)
    const commands = useTauriCommands()
    const tasks = useTaskStore()
    await commands.decompressFile('C:/archives/demo.zip', { ...decompressionOptions, createSubdirectory: true })
    expect(tasks.tasks[0]).toMatchObject({ status: 'completed', outputPath: 'C:/output/demo',
      executionConfig: { outputDirectory: 'C:/output', extractToSubfolder: true } })
    await tasks.waitForHistoryPersistence(tasks.tasks[0].id)
    expect(mocks.invoke).toHaveBeenCalledWith('save_task_history', {
      record: expect.objectContaining({ outputPath: 'C:/output/demo', executionConfig: expect.objectContaining({ outputDirectory: 'C:/output' }) }),
    })
  })

  it('marks a decompression task failed when the backend reports a disk error', async () => {
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === 'extract_file') throw new Error('disk full')
      return undefined
    })
    const appStore = useAppStore()
    appStore.settings.enableBruteForce = true
    appStore.settings.bruteForceWordlists = ['C:/words.txt']
    const commands = useTauriCommands()
    const tasks = useTaskStore()

    await expect(commands.decompressFile(
      'C:/archives/demo.zip',
      decompressionOptions,
    )).rejects.toThrow('disk full')

    expect(tasks.tasks[0]).toMatchObject({
      name: 'demo.zip',
      status: 'failed',
      progress: 0,
      error: 'disk full',
      executionConfig: { schemaVersion: 1, kind: 'archive-extraction', outputDirectory: 'C:/output', extractToSubfolder: false },
    })
    expect(tasks.tasks[0].logs.at(-1)).toMatchObject({
      message: '最终失败原因：disk full',
      severity: 'error',
    })
    expect(mocks.invoke).toHaveBeenCalledWith('extract_file', expect.objectContaining({
      filePath: 'C:/archives/demo.zip',
      password: null,
      options: {
        parallel_zip: false,
        preserve_paths: true,
        overwrite_existing: false,
        delete_after: false,
        preserve_timestamps: true,
        skip_corrupted: false,
        extract_only_newer: false,
        create_subdirectory: false,
        preserve_mark_of_web: true,
        file_filter: null,
        selected_entries: [],
        conflict_policy: 'rename',
        enable_bruteforce: true,
        bruteforce_wordlists: ['C:/words.txt'],
      },
    }))
  })

  it('does not persist a failed history row while a user is deciding a file conflict', async () => {
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === 'extract_file') throw '解压失败: File conflict requires resolution'
      return undefined
    })
    await expect(useTauriCommands().decompressFile('C:/archives/demo.zip', decompressionOptions))
      .rejects.toBe('解压失败: File conflict requires resolution')
    const task = useTaskStore().tasks[0]
    expect(task.status).toBe('pending')
    expect(task.error).toBeUndefined()
    expect(task.logs.some(log => log.message.includes('最终失败原因'))).toBe(false)
    expect(mocks.invoke.mock.calls.some(([command]) => command === 'save_task_history')).toBe(false)
  })

  it('does not overwrite a cancelled task when a late extraction error arrives', async () => {
    const tasks = useTaskStore()
    tasks.addTask({
      id: 'cancelled-task',
      name: 'large.zip',
      type: 'decompression',
      sourceFiles: ['C:/large.zip'],
      outputPath: 'C:/output',
    })
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === 'extract_file') {
        tasks.updateTaskStatus('cancelled-task', 'cancelled')
        throw new Error('operation cancelled')
      }
      return undefined
    })

    await expect(useTauriCommands().decompressFile(
      'C:/large.zip',
      decompressionOptions,
      'cancelled-task',
    )).rejects.toThrow('operation cancelled')
    expect(tasks.tasks[0].status).toBe('cancelled')
  })

  it('returns per-file results when a decompression batch partially fails', async () => {
    mocks.invoke.mockImplementation(async (command: string, payload: { filePath?: string }) => {
      if (command !== 'extract_file') return undefined
      if (payload.filePath?.endsWith('denied.zip')) throw new Error('permission denied')
      if (payload.filePath?.endsWith('broken.zip')) throw 'corrupt archive'
      return `out:${payload.filePath}`
    })

    const result = await useTauriCommands().decompressFiles([
      { path: 'C:/ok.zip', options: decompressionOptions },
      { path: 'C:/denied.zip', options: decompressionOptions },
      { path: 'C:/broken.zip', options: decompressionOptions },
    ])

    expect(result).toEqual([
      { file: 'C:/ok.zip', success: true, result: 'out:C:/ok.zip' },
      { file: 'C:/denied.zip', success: false, error: 'permission denied' },
      { file: 'C:/broken.zip', success: false, error: 'corrupt archive' },
    ])
  })

  it('sorts directory listings and degrades safely when listing fails', async () => {
    mocks.invoke.mockImplementation(async (command: string, payload: { path?: string }) => {
      if (command !== 'list_files') return undefined
      if (payload.path === 'C:/protected') throw new Error('access denied')
      return [
        { path: 'C:/z.txt', name: 'z.txt', size: 1, isDir: false, modified: 0 },
        { path: 'C:/b', name: 'b', size: 0, isDir: true, modified: 0 },
        { path: 'C:/a', name: 'a', size: 0, isDir: true, modified: 0 },
        { path: 'C:/a.txt', name: 'a.txt', size: 1, isDir: false, modified: 0 },
      ]
    })
    const commands = useTauriCommands()

    await expect(commands.listDirectory('C:/')).resolves.toEqual([
      expect.objectContaining({ name: 'a', isDir: true }),
      expect.objectContaining({ name: 'b', isDir: true }),
      expect.objectContaining({ name: 'a.txt', isDir: false }),
      expect.objectContaining({ name: 'z.txt', isDir: false }),
    ])

    await expect(commands.listDirectory('C:/protected')).resolves.toEqual([])
  })

  it('classifies supported, encrypted, and unreadable archive formats', async () => {
    const commands = useTauriCommands()
    mocks.invoke.mockImplementation(async (command: string, payload: { filePath?: string }) => {
      if (command !== 'list_archive_contents') return undefined
      if (payload.filePath?.endsWith('secure.7z')) {
        throw new Error('Password required for encrypted archive')
      }
      if (payload.filePath?.endsWith('plain.bin')) throw 'unsupported header'
      return ['payload.txt']
    })
    await expect(commands.checkFileFormat('C:/archive.TAR.GZ')).resolves.toEqual({
      supported: true,
      format: 'gz',
      encrypted: false,
    })

    await expect(commands.checkFileFormat('C:/secure.7z')).resolves.toEqual({
      supported: false,
      encrypted: true,
      error: 'Password required for encrypted archive',
    })

    await expect(commands.checkFileFormat('C:/plain.bin')).resolves.toEqual({
      supported: false,
      encrypted: false,
      error: 'unsupported header',
    })
  })

  it('filters duplicate and invalid password wordlists with one warning', async () => {
    mocks.open.mockResolvedValue([
      'C:/words/good.txt',
      'C:/words/good.txt',
      'C:/words/empty.txt',
    ])
    mocks.invoke.mockImplementation(async (command: string) => command === 'validate_wordlists'
      ? [
          { path: 'C:/words/good.txt', valid: true, valid_password_count: 3 },
          { path: 'C:/words/empty.txt', valid: false, valid_password_count: 0, error: 'No passwords' },
        ]
      : undefined)

    await expect(useTauriCommands().selectWordlists()).resolves.toEqual(['C:/words/good.txt'])
    expect(mocks.invoke).toHaveBeenCalledWith('validate_wordlists', {
      paths: ['C:/words/good.txt', 'C:/words/empty.txt'],
    })
    expect(mocks.message).toHaveBeenCalledWith(
      expect.stringContaining('empty.txt: No passwords'),
      expect.objectContaining({ type: 'warning' }),
    )
  })

  it('reports password wordlist validation failures', async () => {
    mocks.open.mockResolvedValue(['C:/words/blocked.txt'])
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === 'validate_wordlists') throw new Error('Access denied')
      return undefined
    })

    await expect(useTauriCommands().selectWordlists()).resolves.toEqual([])
    expect(mocks.message).toHaveBeenCalledWith(
      'Failed to validate wordlists: Error: Access denied',
      { title: 'Wordlist validation', type: 'error' },
    )
  })

  it('exports an unencrypted password vault with explicit backend options', async () => {
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === 'list_encrypted_passwords') return [{ id: 'one' }, { id: 'two' }]
      if (command === 'export_passwords_command') return true
      return undefined
    })
    mocks.ask.mockResolvedValue(false)
    mocks.save.mockResolvedValue('C:/backup/passwords.json')

    await useTauriCommands().exportPasswords()

    expect(mocks.invoke).toHaveBeenCalledWith('export_passwords_command', {
      filePath: 'C:/backup/passwords.json',
      exportPassword: null,
      encrypt: false,
      includePasswords: true,
      includeMetadata: true,
      format: 'Json',
    })
    expect(mocks.message).toHaveBeenLastCalledWith(
      expect.stringContaining('2'),
      expect.objectContaining({ type: 'info' }),
    )
  })

  it('stops encrypted export when the password prompt is cancelled', async () => {
    mocks.invoke.mockImplementation(async (command: string) =>
      command === 'list_encrypted_passwords' ? [{ id: 'one' }] : undefined)
    mocks.ask.mockResolvedValue(true)
    vi.spyOn(window, 'prompt').mockReturnValue(null)

    await useTauriCommands().exportPasswords()

    expect(mocks.save).not.toHaveBeenCalled()
    expect(mocks.invoke).not.toHaveBeenCalledWith('export_passwords_command', expect.anything())
    expect(mocks.message).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ type: 'info' }),
    )
  })

  it('imports encrypted password data and reports backend failures', async () => {
    mocks.open.mockResolvedValue('C:/backup/passwords.json')
    mocks.ask.mockResolvedValue(true)
    vi.spyOn(window, 'prompt').mockReturnValue('import-secret')
    mocks.invoke.mockImplementation(async (command: string) =>
      command === 'import_passwords_command' ? 4 : undefined)
    const commands = useTauriCommands()

    await commands.importPasswords()
    expect(mocks.invoke).toHaveBeenCalledWith('import_passwords_command', {
      filePath: 'C:/backup/passwords.json',
      importPassword: 'import-secret',
      encrypt: true,
      format: 'Json',
    })
    expect(mocks.message).toHaveBeenLastCalledWith(
      expect.stringContaining('4'),
      expect.objectContaining({ type: 'info' }),
    )

    mocks.open.mockRejectedValueOnce({ message: 'permission denied' })
    await commands.importPasswords()
    expect(mocks.message).toHaveBeenLastCalledWith(
      expect.stringContaining('permission denied'),
      { type: 'error' },
    )
  })

  it('keeps task state truthful for successful and failed cancellation requests', async () => {
    const tasks = useTaskStore()
    tasks.addTask({
      id: 'task-ok',
      name: 'ok.zip',
      type: 'decompression',
      sourceFiles: ['ok.zip'],
      outputPath: 'output',
    })
    tasks.addTask({
      id: 'task-failed',
      name: 'failed.zip',
      type: 'decompression',
      sourceFiles: ['failed.zip'],
      outputPath: 'output',
    })
    const commands = useTauriCommands()

    await commands.cancelCompression('task-ok')
    expect(tasks.tasks[0].status).toBe('cancelled')

    mocks.invoke.mockImplementation(async (command: string, payload: { taskId?: string }) => {
      if (command === 'cancel_compression' && payload.taskId === 'task-failed') {
        throw new Error('backend unavailable')
      }
      return undefined
    })
    await commands.cancelCompression('task-failed')
    expect(tasks.tasks[1].status).toBe('pending')
  })

  it('shows cancelling until the backend confirms cleanup', async () => {
    let finishCancellation!: () => void
    mocks.invoke.mockImplementation((command: string) => {
      if (command === 'cancel_compression') {
        return new Promise<void>(resolve => { finishCancellation = resolve })
      }
      return Promise.resolve(undefined)
    })
    const tasks = useTaskStore()
    tasks.addTask({
      id: 'slow-cancel',
      name: 'large.7z',
      type: 'compression',
      sourceFiles: ['large.bin'],
      outputPath: 'large.7z',
    })
    tasks.updateTaskStatus('slow-cancel', 'compressing')

    const pending = useTauriCommands().cancelCompression('slow-cancel')
    await Promise.resolve()
    expect(tasks.tasks[0].status).toBe('cancelling')

    finishCancellation()
    await pending
    expect(tasks.tasks[0].status).toBe('cancelled')
  })

  it('forwards archive and desktop integration commands without changing payloads', async () => {
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === 'check_rar_compression_support') {
        return { available: false, message: 'WinRAR missing' }
      }
      if (command === 'get_archive_engine_capabilities') {
        return { available: true, fullEngine: true, formats: [], message: 'ready' }
      }
      return command
    })
    const commands = useTauriCommands()

    await commands.openVideoOutputWithDefaultApplication('C:/output/video.mp4')
    expect(mocks.invoke).toHaveBeenCalledWith('open_video_output_with_default_application', {
      path: 'C:/output/video.mp4',
    })

    await commands.openPdfOutputWithDefaultApplication('C:/output/result.pdf')
    expect(mocks.invoke).toHaveBeenCalledWith('open_pdf_output_with_default_application', {
      path: 'C:/output/result.pdf',
    })

    await commands.planPdfOptimizationDestination(
      'C:/input/source.pdf',
      'lossless-organization',
      'C:/output',
      ['C:/output/source.organized.pdf'],
    )
    expect(mocks.invoke).toHaveBeenCalledWith('plan_pdf_optimization_destination', {
      source: 'C:/input/source.pdf', mode: 'lossless-organization', outputDirectory: 'C:/output',
      reservedDestinations: ['C:/output/source.organized.pdf'],
    })

    await commands.compressPdfFile('pdf-task', {
      source: 'C:/input/source.pdf', destination: 'C:/output/source.organized (1).pdf',
      mode: 'lossless-organization', confirmedLossyImageChanges: false,
      preserveMarkOfWeb: true, allowLargerOutput: false,
    })
    expect(mocks.invoke).toHaveBeenCalledWith('compress_pdf_file', {
      taskId: 'pdf-task',
      request: expect.objectContaining({ destination: 'C:/output/source.organized (1).pdf' }),
    })

    await expect(commands.compressFiles('task', ['a.txt'], 'a.zip', { level: 6 })).resolves.toBe('compress_files')
    await commands.planImageCompressionDestination({
      source: 'C:/images/photo.webp',
      outputDirectory: 'C:/output',
      targetFormat: 'webp',
      conflictPolicy: 'rename',
      reservedDestinations: ['C:/output/photo.compressed.webp'],
    })
    await commands.compressImageFile('image-task', {
      source: 'C:/images/photo.webp',
      destination: 'C:/output/photo.compressed (1).webp',
      mode: 'lossy',
      quality: 82,
      targetFormat: 'webp',
      maxDimensions: null,
      preserveMetadata: true,
      onlyIfSmaller: false,
    })
    await expect(commands.preflightOperationResources({
      operation: 'compression',
      outputPath: 'a.zip',
      sourcePaths: ['a.txt'],
      estimatedOutputBytes: 42,
    })).resolves.toBe('preflight_operation_resources')
    await expect(commands.checkRarCompressionSupport()).resolves.toEqual({
      available: false,
      message: 'WinRAR missing',
    })
    await expect(commands.getArchiveEngineCapabilities()).resolves.toEqual(
      expect.objectContaining({ available: true, fullEngine: true }),
    )
    await commands.installWinRarWithWinget()
    await commands.openRarDownloadPage()
    await commands.listArchiveContents('a.zip', 'secret')
    await commands.browseArchive('a.zip', 'secret', 'browse-1')
    await commands.cancelArchiveBrowse('browse-1')
    await commands.previewArchiveImage('a.zip', 'images/cover.png', 'secret')
    await commands.previewArchiveText('a.zip', 'docs/readme.txt', 'secret')
    await commands.materializeNestedArchive('a.zip', 'nested/child.7z', 'outer-secret', 2, ['parent-hash'])
    await commands.testArchiveIntegrity('a.zip')
    await commands.diagnoseArchive('diagnostic-1', 'a.zip', 'secret')
    await commands.cancelArchiveDiagnosis('diagnostic-1')
    await commands.analyzeCompressionSources('analysis-1', ['a.txt'], 'zip', 6)
    await commands.cancelCompressionAnalysis('analysis-1')
    await commands.repairZip('repair-1', 'a.zip', 'a.repaired.zip')
    await commands.cancelZipRepair('repair-1')
    await commands.registerContextMenu()
    await commands.unregisterContextMenu()
    await commands.isContextMenuRegistered()

    expect(mocks.invoke).toHaveBeenCalledWith('list_archive_contents', {
      filePath: 'a.zip',
      password: 'secret',
    })
    expect(mocks.invoke).toHaveBeenCalledWith('preflight_operation_resources', {
      operation: 'compression',
      outputPath: 'a.zip',
      sourcePaths: ['a.txt'],
      password: null,
      estimatedOutputBytes: 42,
      estimateReliable: false,
    })
    expect(mocks.invoke).toHaveBeenCalledWith('browse_archive', {
      filePath: 'a.zip',
      password: 'secret',
      browseId: 'browse-1',
    })
    expect(mocks.invoke).toHaveBeenCalledWith('plan_image_compression_destination', {
      source: 'C:/images/photo.webp',
      outputDirectory: 'C:/output',
      targetFormat: 'webp',
      conflictPolicy: 'rename',
      reservedDestinations: ['C:/output/photo.compressed.webp'],
    })
    expect(mocks.invoke).toHaveBeenCalledWith('compress_image_file', expect.objectContaining({
      taskId: 'image-task',
      request: expect.objectContaining({ destination: 'C:/output/photo.compressed (1).webp' }),
    }))
    expect(mocks.invoke).toHaveBeenCalledWith('cancel_archive_browse', { browseId: 'browse-1' })
    expect(mocks.invoke).toHaveBeenCalledWith('preview_archive_image', {
      filePath: 'a.zip', entryPath: 'images/cover.png', password: 'secret',
    })
    expect(mocks.invoke).toHaveBeenCalledWith('preview_archive_text', {
      filePath: 'a.zip', entryPath: 'docs/readme.txt', password: 'secret',
    })
    expect(mocks.invoke).toHaveBeenCalledWith('materialize_nested_archive', {
      filePath: 'a.zip', entryPath: 'nested/child.7z', password: 'outer-secret',
      targetDepth: 2, ancestorHashes: ['parent-hash'],
    })
    expect(mocks.invoke).toHaveBeenCalledWith('test_archive_integrity', {
      filePath: 'a.zip',
      password: null,
    })
    expect(mocks.invoke).toHaveBeenCalledWith('diagnose_archive', {
      diagnosticId: 'diagnostic-1', filePath: 'a.zip', password: 'secret',
    })
    expect(mocks.invoke).toHaveBeenCalledWith('cancel_archive_diagnosis', {
      diagnosticId: 'diagnostic-1',
    })
    expect(mocks.invoke).toHaveBeenCalledWith('repair_zip', {
      repairId: 'repair-1', filePath: 'a.zip', outputPath: 'a.repaired.zip', password: null,
    })
    expect(mocks.invoke).toHaveBeenCalledWith('cancel_zip_repair', { repairId: 'repair-1' })
    expect(mocks.invoke).toHaveBeenCalledWith('analyze_compression_sources', {
      analysisId: 'analysis-1',
      paths: ['a.txt'],
      format: 'zip',
      level: 6,
    })
    expect(mocks.invoke).toHaveBeenCalledWith('cancel_compression_analysis', {
      analysisId: 'analysis-1',
    })
  })

  it.each([0, 1])('keeps the nested result after conflict resolution, with %i unopened packages', async skipped => {
    const tasks = useTaskStore()
    tasks.addTask({
      id: 'nested', name: 'outer.zip', type: 'decompression',
      sourceFiles: ['C:/outer.zip'], outputPath: 'C:/out',
    })
    const notify = vi.spyOn(useAppStore(), 'setError')
    mocks.invoke.mockResolvedValue({ path: 'C:/out/outer', completed: 2, skipped, bytes: 1024 })
    await expect(useTauriCommands().resolveExtractionConflict('nested', [], 'rename')).resolves.toBe('C:/out/outer')
    expect(tasks.tasks[0]).toMatchObject({ outputPath: 'C:/out/outer', status: 'completed', progress: 100 })
    if (skipped) expect(notify).toHaveBeenCalledWith(expect.stringContaining('内层完成 2 项，另有 1 项未展开'))
    else expect(notify).not.toHaveBeenCalled()
    await tasks.waitForHistoryPersistence('nested')
  })

  it('commits saved extraction staging when conflicts are resolved', async () => {
    mocks.invoke.mockResolvedValue('C:/output')
    const tasks = useTaskStore()
    tasks.addTask({
      id: 'conflict-task',
      name: 'archive.zip',
      type: 'decompression',
      sourceFiles: ['C:/archive.zip'],
      outputPath: 'C:/output',
    })
    const commands = useTauriCommands()

    const warning = '解压输出已提交，但临时目录未能清理；无需重新解压。'
    tasks.tasks[0].logs.push({ timestamp: new Date().toISOString(), message: warning, severity: 'warning' })

    await expect(commands.resolveExtractionConflict(
      'conflict-task',
      [{ destPath: 'C:/output/same.txt', action: 'overwrite' }],
      'rename',
    )).resolves.toBe('C:/output')

    expect(mocks.invoke).toHaveBeenCalledWith('resolve_extraction_conflict', {
      taskId: 'conflict-task',
      resolutions: [{ destPath: 'C:/output/same.txt', action: 'overwrite' }],
      fallbackAction: 'rename',
    })
    expect(tasks.tasks[0]).toMatchObject({ status: 'completed', progress: 100 })
    await tasks.waitForHistoryPersistence('conflict-task')
    expect(mocks.invoke).toHaveBeenCalledWith('save_task_history', {
      record: expect.objectContaining({ status: 'completed', failure: null,
        logs: expect.arrayContaining([expect.objectContaining({ message: warning, severity: 'warning' })]),
      }),
    })
  })

  it('retains recovery details instead of retrying an incomplete rollback', async () => {
    const tasks = useTaskStore()
    tasks.addTask({ id: 'incomplete', name: 'archive.zip', type: 'decompression', sourceFiles: ['C:/archive.zip'], outputPath: 'C:/output' })
    const reason = '[archive-output:Publishing:rollback-incomplete] 恢复目录：C:/recovery'
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === 'resolve_extraction_conflict') throw new Error(reason)
      return undefined
    })
    const commands = useTauriCommands()
    await expect(commands.resolveExtractionConflict('incomplete', [], 'overwrite')).rejects.toThrow(reason)
    await tasks.waitForHistoryPersistence('incomplete')
    await expect(commands.resolveExtractionConflict('incomplete', [], 'overwrite')).rejects.toThrow(reason)
    expect(mocks.invoke.mock.calls.filter(([command]) => command === 'resolve_extraction_conflict')).toHaveLength(1)
    expect(tasks.tasks[0]).toMatchObject({ status: 'failed', error: reason })
  })

  it('keeps changed conflicts pending with fresh details and does not save a failed history', async () => {
    const tasks = useTaskStore()
    tasks.addTask({ id: 'changed-target', name: 'archive.zip', type: 'decompression', sourceFiles: ['C:/archive.zip'], outputPath: 'C:/output' })
    const oldConflict = { taskId: 'changed-target', fileName: 'same.txt', sourcePath: 'C:/archive.zip', destPath: 'C:/output/same.txt', sourceSize: 10, destSize: 2, sourceModified: 0, destModified: 1 }
    tasks.tasks[0].conflicts = [oldConflict]
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === 'resolve_extraction_conflict') {
        expect(tasks.tasks[0].conflicts).toEqual([])
        tasks.tasks[0].conflicts.push({ ...oldConflict, destSize: 100, destModified: 2 })
        throw 'File conflict requires resolution：目标文件在确认期间发生变化，请重新比较并选择；尚未覆盖任何文件。'
      }
      return undefined
    })
    await expect(useTauriCommands().resolveExtractionConflict('changed-target', [], 'overwrite')).rejects.toContain('目标文件')
    expect(tasks.tasks[0].status).toBe('pending')
    expect(tasks.tasks[0].error).toBeUndefined()
    expect(tasks.tasks[0].conflicts).toHaveLength(1)
    expect(tasks.tasks[0].conflicts[0].destSize).toBe(100)
    expect(mocks.invoke.mock.calls.some(([command]) => command === 'save_task_history')).toBe(false)
  })

  it('degrades optional system UI commands safely when native APIs reject', async () => {
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === 'get_system_info') throw new Error('system info unavailable')
      if (command === 'open_in_explorer') throw new Error('Explorer unavailable')
      return undefined
    })
    const commands = useTauriCommands()
    await expect(commands.getSystemInfo()).resolves.toBeNull()

    mocks.message.mockRejectedValueOnce(new Error('dialog unavailable'))
    await expect(commands.showMessage('Title', 'Body', 'warning')).resolves.toBeUndefined()

    mocks.save.mockRejectedValueOnce(new Error('save permission denied'))
    await expect(commands.saveFile()).resolves.toBeNull()

    await expect(commands.openInExplorer('C:/output')).resolves.toBeUndefined()
  })
})
