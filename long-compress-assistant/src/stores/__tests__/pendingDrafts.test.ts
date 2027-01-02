import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useCompressionStore, type FileObject } from '../compression'
import { useTaskStore } from '../task'
import { useArchiveConversionStore } from '../archiveConversion'
import { PENDING_DRAFTS_KEY, usePendingDraftStore } from '../pendingDrafts'
import { useDecompressionPreferences } from '../decompressionPreferences'
const mocks = vi.hoisted(() => ({ invoke: vi.fn() }))
vi.mock('@tauri-apps/api/tauri', () => ({ invoke: mocks.invoke }))
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn(async () => vi.fn()) }))
let session: ReturnType<typeof usePendingDraftStore> | undefined
beforeEach(() => { localStorage.clear(); mocks.invoke.mockReset(); mocks.invoke.mockResolvedValue({ name: 'file', size: 20, is_dir: false }); setActivePinia(createPinia()) })
afterEach(() => { session?.dispose(); session = undefined })
function file(path: string) { return { path, name: path.split('/').pop()!, size: 20, type: 'file', isDirectory: false } }
function reopen() { session?.dispose(); setActivePinia(createPinia()); session = usePendingDraftStore(); session.initialize(); return session }
describe('pending archive draft recovery', () => {
  it('round8 tracks missing parts separately and accepts a directory as a comparison source', async () => {
    session = usePendingDraftStore()
    session.initialize()
    const parts = ['C:/a.zip.001', 'C:/a.zip.002', 'C:/a.zip.003']
    const comparisonSelection = {
      source: { path: 'C:/folder', kind: 'directory' as const, revision: 'a'.repeat(64) },
      paths: ['one.txt'], keepStructure: true, conflictPolicy: 'rename' as const,
    }
    useTaskStore().addTask({ id: 'folder', name: 'folder', type: 'decompression',
      sourceFiles: ['C:/folder'], outputPath: 'D:/out', selectedEntries: comparisonSelection.paths, comparisonSelection })
    useTaskStore().addTask({ id: 'parts', name: 'a.zip.001', type: 'decompression', sourceFiles: parts, outputPath: 'D:/out' })
    session.flush()
    mocks.invoke.mockImplementation(async (cmd, args) => {
      if (cmd !== 'get_file_info') return
      if (args.path === parts[1]) throw new Error('offline')
      return { name: 'sample', size: 10, is_dir: [parts[2], 'C:/folder'].includes(args.path) }
    })
    await reopen().restore()
    const store = useTaskStore()
    expect(store.tasks.find(item => item.name === 'folder')?.sourceIssue).toBeUndefined()
    const task = store.tasks.find(item => item.name === 'a.zip.001')!
    expect(task.missingSourceIndexes).toEqual([1, 2])
    store.replaceExtractionSource(task, 2, parts[2])
    expect(task.sourceIssue).toBeTruthy()
    expect(task.missingSourceIndexes).toEqual([1])
    store.replaceExtractionSource(task, 1, 'D:/a.zip.002')
    expect(task.sourceIssue).toBeUndefined()
    expect(task.name).toBe('a.zip.001')
    expect(task.sourceFiles).toEqual([parts[0], 'D:/a.zip.002', parts[2]])
  })

  it('keeps Explorer encryption required after a restart without storing its password', async () => {
    session = usePendingDraftStore()
    session.initialize()
    const store = useCompressionStore()
    store.addExplorerDraft([file('C:/source.txt')], 'private', 'D:/out', 'encrypted')
    const group = store.groups[0]
    store.updateGroupSettings(group.id, { ...group.settings!, password: 'test-only-secret' })
    session.prepareExit()
    expect(localStorage.getItem(PENDING_DRAFTS_KEY)).not.toContain('test-only-secret')
    await reopen().restore()
    const [restored] = useCompressionStore().groups
    expect(restored.requireEncryption).toBe(true)
    expect(restored.settings?.password).toBeFalsy()
  })

  it('retains a ZIP dictionary requirement across two restarts without persisting its path', async () => {
    session = usePendingDraftStore()
    session.initialize()
    useTaskStore().addTask({ id: 'dict', name: '订单.zip', type: 'decompression',
      sourceFiles: ['C:/订单.zip'], outputPath: 'D:/结果', zstdDictionaryPath: 'C:/货运.dict',
      zstdAdditionalDictionaries: ['C:/补充.dict'] })
    for (let i = 0; i < 2; i++) {
      session.prepareExit()
      expect(localStorage.getItem(PENDING_DRAFTS_KEY)).not.toContain('货运.dict')
      expect(localStorage.getItem(PENDING_DRAFTS_KEY)).not.toContain('补充.dict')
      await reopen().restore()
      const [task] = useTaskStore().tasks
      expect(task.zstdDictionaryRequired).toBe(true)
      expect(task.zstdDictionaryPath).toBeUndefined()
      expect(task.zstdAdditionalDictionaries).toBeUndefined()
    }
    const store = useTaskStore()
    const [task] = store.tasks
    task.zstdDictionaryPath = 'C:/货运.dict'
    task.zstdAdditionalDictionaries = ['C:/补充.dict']
    store.replaceExtractionSource(task, 0, 'C:/替换.zip')
    expect(task.zstdDictionaryRequired).toBeUndefined()
    expect(task.zstdDictionaryPath).toBeUndefined()
    expect(task.zstdAdditionalDictionaries).toBeUndefined()
  })
  it('keeps the cancelled run and gives its restored draft a separate history identity', async () => {
    session = usePendingDraftStore()
    session.initialize()
    const store = useTaskStore()
    store.addTask({ id: 'cancelled-order', name: 'order.zip', type: 'decompression',
      sourceFiles: ['C:/order.zip'], outputPath: 'D:/交付材料' })
    store.updateTaskStatus('cancelled-order', 'extracting')
    store.updateTaskStatus('cancelled-order', 'pending')
    session.prepareExit()
    store.updateTaskStatus('cancelled-order', 'cancelled')
    await store.waitForHistoryPersistence('cancelled-order')
    await reopen().restore()
    const [task] = useTaskStore().tasks
    expect(task.id).not.toBe('cancelled-order')
    expect(task.retryOfTaskId).toBe('cancelled-order')
    session.flush()
    const saved = JSON.parse(localStorage.getItem(PENDING_DRAFTS_KEY)!)
    expect(saved.extraction.items[0].id).toBe('cancelled-order')
    useTaskStore().updateTaskStatus(task.id, 'completed')
    await useTaskStore().waitForHistoryPersistence(task.id)
    const records = mocks.invoke.mock.calls.filter(([cmd]) => cmd === 'save_task_history').map(([, args]) => args.record)
    expect(records.map(row => [row.id, row.status])).toEqual([['cancelled-order', 'cancelled'], [task.id, 'completed']])
  })

  it('keeps separate conversion orders from two sessions for the same archive', async () => {
    session = usePendingDraftStore()
    session.initialize()
    const old = useArchiveConversionStore()
    old.addSources(['C:/order.zip'])
    old.updateItem(old.pending[0].id, { format: '7z', outputDirectory: 'D:/财务' })
    const restored = reopen()
    const current = useArchiveConversionStore()
    current.addSources(['C:/order.zip'])
    current.updateItem(current.pending[0].id, { format: 'zip', outputDirectory: 'E:/寄送' })
    await restored.restore()
    expect(current.pending.map(item => [item.settings?.format, item.settings?.outputDirectory]))
      .toEqual([['zip', 'E:/寄送'], ['7z', 'D:/财务']])
    restored.flush()
    expect(JSON.parse(localStorage.getItem(PENDING_DRAFTS_KEY)!).conversion.items).toHaveLength(2)
  })

  it('keeps two formats and destinations even with identical group names and input paths', async () => {
    session = usePendingDraftStore()
    session.initialize()
    const compression = useCompressionStore()
    for (const format of ['7z', 'zip'] as const) {
      compression.addExplorerDraft([file('C:/报价.txt') as FileObject], '发货', 'D:/' + format, 'custom')
      compression.groups.at(-1)!.settings!.format = format
    }
    const original = compression.groups.map(group => [group.id, group.outputPath, group.settings?.format])
    expect(original).toHaveLength(2)
    await reopen().restore()
    expect(useCompressionStore().groups.map(group => [group.id, group.outputPath, group.settings?.format])).toEqual(original)
  })

  it.each([['D:/交付','E:/交付'], ['E:/交付','D:/交付']])('restores both destinations in order %s then %s', async (first, second) => {
    session = usePendingDraftStore()
    session.initialize()
    for (const outputPath of [first, second]) useTaskStore().addTask({
      id: crypto.randomUUID(), name:'展览.zip', type:'decompression',sourceFiles:['C:/展览.zip'],outputPath,
      selectedEntries:['资料.txt'],librarySourceId:'source',libraryRevision:'rev',libraryKeepStructure:true,
      libraryConflictPolicy:'rename',configurationMode:'individual'
    })
    session.flush()
    const recovery = reopen()
    expect(recovery.count).toBe(2)
    await recovery.restore()
    expect(useTaskStore().tasks.map(t => t.outputPath)).toEqual([first,second])
    expect(recovery.feedback).toContain('已恢复 2')
  })
  it('selected1720 keeps exact TAR paths and output policy across draft restart without starting', async () => {
    session=usePendingDraftStore();session.initialize()
    const tarSelection={paths:['alias.txt'],keepStructure:false,conflictPolicy:'skip' as const}
    useTaskStore().addTask({id:'tar',name:'source.tar.lzo',type:'decompression',sourceFiles:['C:/source.tar.lzo'],outputPath:'D:/out',configurationMode:'individual',selectedEntries:tarSelection.paths,executionConfig:{schemaVersion:1,kind:'archive-extraction',outputDirectory:'D:/out',extractToSubfolder:false,tarSelection}})
    session.flush();await reopen().restore()
    expect(useTaskStore().tasks[0]).toMatchObject({status:'pending',selectedEntries:tarSelection.paths,executionConfig:{tarSelection}})
    expect(mocks.invoke.mock.calls.some(([cmd])=>cmd==='extract_file')).toBe(false)
  })
  it('zpaq164 restores partial retrieval identity and requires the session password without auto-start',async()=>{
    session=usePendingDraftStore();session.initialize();const selection={snapshot:{version:3,date:20261020150000},revision:'a'.repeat(64),paths:['docs/good.txt']}
    useTaskStore().addTask({id:'partial',name:'部分取回',type:'decompression',sourceFiles:['C:/backup.zpaq'],outputPath:'D:/out',configurationMode:'individual',zpaqRetrieval:selection,zpaqSnapshot:selection.snapshot,selectedEntries:selection.paths,password:'private-164'})
    session.flush();expect(localStorage.getItem(PENDING_DRAFTS_KEY)).not.toContain('private-164');await reopen().restore();expect(useTaskStore().tasks[0]).toMatchObject({zpaqRetrieval:selection,zpaqSnapshot:selection.snapshot,selectedEntries:selection.paths,status:'pending',draftPasswordRequired:true});expect(mocks.invoke.mock.calls.some(([cmd])=>cmd==='extract_file')).toBe(false)
  })

  it('zpaq161 restores native output mode before editing while asking again for the original password',async()=>{
    const reference='C:/profile/zpaq-sources/id/journal01.zpaq',parts=['D:/received/journal01.zpaq','D:/received/journal02.zpaq','D:/received/journal03.zpaq']
    mocks.invoke.mockImplementation(async cmd=>cmd==='suggest_zpaq_multipart'?null:cmd==='detect_split_archive'?{is_split:true,format:'ZpaqNativeSplit',archive_format:'ZPAQ',first_part:reference,parts,total_size:400000,is_complete:true,missing_parts:[]}:{name:'file',size:20,is_dir:false})
    session=usePendingDraftStore();session.initialize();const store=useArchiveConversionStore();store.defaults.splitMiB=16;store.showUpdate(['C:/saved.zpaq']);await store.refreshPendingSources()
    store.updateItem(store.pending[0].id,{updateSources:['C:/new.txt'],sourcePassword:'native-session-161'});session.flush()
    expect(localStorage.getItem(PENDING_DRAFTS_KEY)).not.toContain('native-session-161');await reopen().restore();const restored=useArchiveConversionStore(),item=restored.pending[0]
    expect(item.sourceNativeParts).toBe(3);expect(restored.effectiveSettings(item)).toMatchObject({splitMiB:0,updateSources:['C:/new.txt'],sourcePassword:''});expect(restored.passwordRequirements(item).source).toBe(true)
    expect(mocks.invoke.mock.calls.some(([cmd])=>cmd==='update_zpaq_archive')).toBe(false)
  })
  it('comparison1555 restores encrypted scope and encoding but asks again for the session password',async()=>{
    session=usePendingDraftStore();session.initialize();const comparisonSelection={source:{path:'C:/group.zip',kind:'zip' as const,revision:'a'.repeat(64),encrypted:true},paths:['one.txt'],keepStructure:true,conflictPolicy:'rename' as const,zipPasswordEncoding:'cp936' as const};useTaskStore().addTask({id:'protected',name:'protected',type:'decompression',sourceFiles:['C:/group.zip'],outputPath:'D:/out',password:'private-1555',zipPasswordEncoding:'cp936',comparisonSelection,selectedEntries:comparisonSelection.paths});session.flush();expect(localStorage.getItem(PENDING_DRAFTS_KEY)).not.toContain('private-1555');const recovery=reopen();await recovery.restore();const task=useTaskStore().tasks[0];expect(task).toMatchObject({comparisonSelection,draftPasswordRequired:true,zipPasswordEncoding:'cp936',status:'pending'});expect(task.password).toBeUndefined()
  })

  it('comparison1554 does not merge two pending source revisions into one range',async()=>{
    session=usePendingDraftStore();session.initialize();const selection={source:{path:'C:/folder',kind:'directory' as const,revision:'a'.repeat(64)},paths:['one.txt'],keepStructure:true,conflictPolicy:'rename' as const};useTaskStore().addTask({id:'old',name:'old',type:'decompression',sourceFiles:['C:/folder'],outputPath:'D:/out',selectedEntries:selection.paths,comparisonSelection:selection});session.flush();session.dispose();setActivePinia(createPinia());useTaskStore().addTask({id:'current',name:'current',type:'decompression',sourceFiles:['C:/folder'],outputPath:'D:/out',selectedEntries:selection.paths,comparisonSelection:{...selection,source:{...selection.source,revision:'b'.repeat(64)}}});session=usePendingDraftStore();session.initialize();await session.restore();expect(useTaskStore().tasks).toHaveLength(2);expect(new Set(useTaskStore().tasks.map(t=>t.comparisonSelection?.source.revision))).toEqual(new Set(['a'.repeat(64),'b'.repeat(64)]))
  })
  it('comparison1554 restores selected comparison paths and policies without widening the source',async()=>{
    session=usePendingDraftStore();session.initialize();const selection={source:{path:'C:/folder',kind:'directory' as const,revision:'a'.repeat(64)},paths:['docs/合同.txt'],keepStructure:false,conflictPolicy:'skip' as const};useTaskStore().addTask({id:'comparison',name:'comparison',type:'decompression',sourceFiles:['C:/folder'],outputPath:'D:/out',selectedEntries:selection.paths,comparisonSelection:selection,configurationMode:'individual'});session.flush();await reopen().restore();expect(useTaskStore().tasks[0]).toMatchObject({comparisonSelection:selection,selectedEntries:['docs/合同.txt'],status:'pending'});expect(mocks.invoke.mock.calls.some(call=>call[0]==='extract_file')).toBe(false)
  })
  it('library1549 restores exact library ranges and output policy without the session password',async()=>{
    session=usePendingDraftStore();session.initialize();useTaskStore().addTask({id:'lib',name:'资料.zip',type:'decompression',sourceFiles:['C:/资料.zip'],outputPath:'D:/out',configurationMode:'individual',librarySourceId:'source-a',libraryRevision:'revision-a',libraryKeepStructure:false,libraryConflictPolicy:'skip',selectedEntries:['docs/合同.txt'],password:'secret-1549'})
    session.flush();expect(localStorage.getItem(PENDING_DRAFTS_KEY)).not.toContain('secret-1549');await reopen().restore();expect(useTaskStore().tasks[0]).toMatchObject({status:'pending',librarySourceId:'source-a',libraryRevision:'revision-a',libraryKeepStructure:false,libraryConflictPolicy:'skip',selectedEntries:['docs/合同.txt'],draftPasswordRequired:true});expect(mocks.invoke.mock.calls.some(call=>call[0]==='extract_file')).toBe(false)
  })

  it('zpaq1537 recovers guarded selections without passwords or merging different ranges of one snapshot',async()=>{
    session=usePendingDraftStore();session.initialize();const tasks=useTaskStore(),snapshot={version:1,date:20261020130000}
    for(const path of ['old.txt','other.txt'])tasks.addTask({id:path,name:path,type:'decompression',sourceFiles:['C:/old.zpaq'],outputPath:'D:/out',zpaqSnapshot:snapshot,zpaqCatalogId:'a'.repeat(64),selectedEntries:[path],password:'secret-1537',configurationMode:'individual'})
    session.flush();expect(localStorage.getItem(PENDING_DRAFTS_KEY)).not.toContain('secret-1537');await reopen().restore();expect(useTaskStore().tasks).toHaveLength(2);expect(useTaskStore().tasks.map(t=>t.selectedEntries)).toEqual([['old.txt'],['other.txt']]);expect(useTaskStore().tasks.every(t=>t.zpaqCatalogId==='a'.repeat(64)&&t.draftPasswordRequired&&t.status==='pending')).toBe(true);expect(mocks.invoke.mock.calls.some(([cmd])=>cmd==='extract_file')).toBe(false)
  })
  it('zpaq1536 restores update mapping alongside conversion, excludes passwords and flags missing additional sources without starting',async()=>{
    mocks.invoke.mockImplementation(async(cmd,args)=>{if(cmd==='detect_split_archive')return{is_split:false,archive_format:'zpaq'};if(cmd==='get_file_info'&&args.path==='C:/missing.txt')throw Error('missing');return{name:'file',size:20,is_dir:false}})
    session=usePendingDraftStore();session.initialize();const store=useArchiveConversionStore()
    store.showUpdate(['C:/old.zpaq']);store.updateItem(store.pending[0].id,{updateSources:['C:/missing.txt'],archivePrefix:'资料',sourcePassword:'native-secret-1536',splitMiB:1});store.show();store.addSources(['C:/old.zpaq']);session.flush()
    expect(localStorage.getItem(PENDING_DRAFTS_KEY)).not.toContain('native-secret-1536')
    await reopen().restore();const restored=useArchiveConversionStore();expect(restored.pending).toHaveLength(2)
    const update=restored.pending.find(i=>i.intent==='zpaq-update')!;expect(restored.effectiveSettings(update)).toMatchObject({format:'zpaq',updateSources:['C:/missing.txt'],archivePrefix:'资料',splitMiB:1,sourcePassword:'',password:''});expect(update.sourceIssue).toContain('missing.txt');expect(restored.passwordRequirements(update)).toEqual({source:true,target:false})
    expect(mocks.invoke.mock.calls.some(([cmd])=>['convert_archive','update_zpaq_archive'].includes(cmd))).toBe(false)
  })
  it('zpaq1530 restores two snapshots of one archive as separate drafts without starting them', async () => {
    session=usePendingDraftStore();session.initialize()
    const one={version:1,date:20261020130000},two={version:2,date:20261020140000}
    for(const snapshot of [one,two])useTaskStore().addTask({id:'snapshot-'+snapshot.version,name:'old.zpaq',type:'decompression',sourceFiles:['C:/old.zpaq'],outputPath:'D:/out',zpaqSnapshot:snapshot})
    const conversion=useArchiveConversionStore();conversion.openSnapshot('C:/old.zpaq',one,'secret');conversion.openSnapshot('C:/old.zpaq',two,'secret');session.flush()
    await reopen().restore()
    expect(useTaskStore().tasks.map(t=>t.zpaqSnapshot)).toEqual([one,two])
    const reopened=useArchiveConversionStore();expect(reopened.pending.map(item=>reopened.effectiveSettings(item).sourceZpaqSnapshot)).toEqual([one,two])
    expect(mocks.invoke.mock.calls.some(([command])=>['extract_file','convert_archive'].includes(command))).toBe(false)
  })
  it('keeps extraction, compression and separate conversion encodings after reopening without secrets', async () => {
    session = usePendingDraftStore(); session.initialize()
    const compression = useCompressionStore(), tasks = useTaskStore(), conversion = useArchiveConversionStore()
    compression.globalSettings.zipPasswordEncoding = 'cp950'
    compression.addFile(file('C:/source.txt'))
    tasks.addTask({ id: 'encoded-input', name: 'old.zip', type: 'decompression', sourceFiles: ['C:/old.zip'],
      outputPath: 'D:/out', zipPasswordEncoding: 'cp932', password: 'input-secret' })
    conversion.addSources(['C:/convert.zip'])
    conversion.updateItem(conversion.pending[0].id, { sourceZipPasswordEncoding: 'cp936', zipPasswordEncoding: 'cp950',
      sourcePassword: 'source-secret', password: 'target-secret' })
    session.flush()
    const saved = JSON.parse(localStorage.getItem(PENDING_DRAFTS_KEY)!)
    expect(saved.extraction.items[0].zipPasswordEncoding).toBe('cp932')
    expect(saved.compression.defaults.zipPasswordEncoding).toBe('cp950')
    expect(saved.conversion.items[0].settings).toMatchObject({ sourceZipPasswordEncoding: 'cp936', zipPasswordEncoding: 'cp950' })
    expect(JSON.stringify(saved)).not.toMatch(/input-secret|source-secret|target-secret/)
    await reopen().restore()
    expect(useTaskStore().tasks[0].zipPasswordEncoding).toBe('cp932')
    expect(useCompressionStore().globalSettings.zipPasswordEncoding).toBe('cp950')
    expect(useArchiveConversionStore().effectiveSettings(useArchiveConversionStore().pending[0])).toMatchObject({ sourceZipPasswordEncoding: 'cp936', zipPasswordEncoding: 'cp950', sourcePassword: '', password: '' })
    expect(mocks.invoke.mock.calls.some(([command]) => ['extract_file', 'compress_files', 'convert_archive'].includes(command))).toBe(false)
  })
  it('retains the new package password requirement after only the source password was reentered', async () => {
    session = usePendingDraftStore(); session.initialize()
    const conversion = useArchiveConversionStore()
    conversion.addSources(['C:/encrypted.zip'])
    conversion.sourcePassword = 'source-secret'; conversion.password = 'target-secret'
    session.flush()
    const restored = reopen(); await restored.restore()
    const recoveredConversion = useArchiveConversionStore(), item = recoveredConversion.pending[0]
    expect(recoveredConversion.passwordRequirements(item)).toEqual({ source: true, target: true })
    recoveredConversion.updateItem(item.id, { sourcePassword: 'source-again' })
    restored.flush()
    const stored = JSON.parse(localStorage.getItem(PENDING_DRAFTS_KEY)!).conversion.items[0]
    expect(stored).toMatchObject({ sourcePasswordRequired: true, targetPasswordRequired: true, passwordRequired: true })
    expect(stored.settings).toMatchObject({ sourcePassword: '', password: '' })
    expect(recoveredConversion.passwordRequirements(item)).toEqual({ source: false, target: true })
    await recoveredConversion.start()
    expect(item.error).toContain('新包密码')
  })
  it('recovers files, groups, extraction and conversion without passwords or automatic execution', async () => {
    session = usePendingDraftStore(); session.initialize()
    const compression = useCompressionStore(), tasks = useTaskStore(), conversion = useArchiveConversionStore()
    compression.globalSettings.level = 3; compression.globalOutputPath = 'D:/默认'
    compression.globalSettings.password = 'global-secret'
    compression.globalSettings.zipSplitMode = 'standard'
    compression.globalSettings.zipMethod = 'zstd'
    compression.addFile(file('C:/first.txt')); compression.addFile(file('C:/group.txt'))
    const group = compression.createGroup(['C:/group.txt'])
    compression.updateGroupSettings(group, { ...compression.globalSettings, format: '7z', password: 'group-secret' })
    tasks.addTask({ id: 'old-extract', name: '解压.zip', type: 'decompression', sourceFiles: ['C:/解压.zip'], outputPath: 'E:/结果', password: 'extract-secret', extractToSubfolder: true, configurationMode: 'individual' })
    conversion.openFromExplorer(['C:/convert.zip'], 'convert'); conversion.password = 'new-secret'; conversion.sourcePassword = 'old-secret'
    session.flush()
    expect(localStorage.getItem(PENDING_DRAFTS_KEY)).not.toMatch(/global-secret|group-secret|extract-secret|new-secret|old-secret/)
    const restored = reopen()
    expect(restored.count).toBe(4)
    expect(useCompressionStore().selectedFiles).toHaveLength(0)
    await restored.restore()
    expect(useCompressionStore().selectedFiles[0]).toMatchObject({ path: 'C:/first.txt', draftPasswordRequired: true })
    expect(useCompressionStore().groups[0].settings).toMatchObject({ format: '7z', password: '' })
    useCompressionStore().initializeArchiveDefaults('zip', 9, 'X:/其他')
    expect(useCompressionStore().globalSettings.level).toBe(3)
    expect(useCompressionStore().globalSettings.zipSplitMode).toBe('standard')
    expect(useCompressionStore().globalSettings.zipMethod).toBe('zstd')
    expect(useTaskStore().tasks[0]).toMatchObject({ status: 'pending', outputPath: 'E:/结果', draftPasswordRequired: true })
    expect(useArchiveConversionStore().pending[0].passwordRequired).toBe(true)
    expect(useCompressionStore().autoStartRequested).toBe(false)
    expect(mocks.invoke.mock.calls.every(([cmd]) => cmd !== 'convert_archive' && cmd !== 'compress_files' && cmd !== 'extract_archive')).toBe(true)
  })
  it('saves only unstarted drafts and marks missing sources in the recovered item', async () => {
    session = usePendingDraftStore(); session.initialize()
    const compression = useCompressionStore(), tasks = useTaskStore(), conversion = useArchiveConversionStore()
    compression.addFile(file('C:/missing.txt')); compression.addFile({ ...file('C:/started.txt'), taskId: 'running' })
    tasks.addTask({ id: 'running-extract', name: 'x', type: 'decompression', sourceFiles: ['C:/x.zip'], outputPath: 'D:/' }); tasks.tasks[0].status = 'running'
    conversion.addSources(['C:/finished.zip']); conversion.items[0].taskId = 'completed'
    session.flush()
    const restored = reopen(); expect(restored.count).toBe(1)
    mocks.invoke.mockRejectedValue('找不到来源')
    await restored.restore()
    expect(useCompressionStore().selectedFiles[0].sourceIssue).toContain('不存在')
    expect(useCompressionStore().selectedFiles[0].taskId).toBeUndefined()
    expect(useTaskStore().tasks).toHaveLength(0)
  })
  it('keeps unopened old work while saving new work and discard only drops the recovery offer', async () => {
    session = usePendingDraftStore(); session.initialize()
    useCompressionStore().addFile(file('C:/old.txt')); session.flush()
    const current = reopen()
    useCompressionStore().addFile(file('C:/new.txt')); current.flush()
    expect(JSON.parse(localStorage.getItem(PENDING_DRAFTS_KEY)!).compression.files).toHaveLength(2)
    current.discard()
    expect(JSON.parse(localStorage.getItem(PENDING_DRAFTS_KEY)!).compression.files.map((item: FileObject) => item.path)).toEqual(['C:/new.txt'])
  })
  it('preserves extraction defaults and avoids adding duplicate sources on recovery', async () => {
    session = usePendingDraftStore(); session.initialize()
    Object.assign(useDecompressionPreferences(), { outputPath: 'D:/我的目录', sameDirectory: false, extractToSubfolder: false })
    useTaskStore().addTask({ id: 'old', name: 'x.zip', type: 'decompression', sourceFiles: ['C:/x.zip'], outputPath: 'D:/我的目录', configurationMode: 'global' })
    session.flush(); const restored = reopen(); await restored.restore()
    expect(useDecompressionPreferences().outputPath).toBe('D:/我的目录')
    expect(useTaskStore().tasks[0].configurationMode).toBe('global')
    restored.flush(); expect(restored.count).toBe(0)
  })
})

it('wim1531 reopens mixed stored/XPRESS drafts without silently changing the method or starting',async()=>{
  session=usePendingDraftStore();session.initialize();const compression=useCompressionStore(),conversion=useArchiveConversionStore()
  compression.globalSettings.format='wim';compression.globalSettings.wimMethod='xpress';compression.addFile(file('C:/folder.txt'));compression.addFile(file('C:/other.txt'));compression.updateFileSettings('C:/other.txt',{...compression.globalSettings,wimMethod:'store'})
  conversion.addSources(['C:/archive.zip']);conversion.updateItem(conversion.pending[0].id,{format:'wim',wimMethod:'xpress',sourcePassword:'never-persist'});session.flush()
  expect(localStorage.getItem(PENDING_DRAFTS_KEY)).not.toContain('never-persist');await reopen().restore()
  const restored=useCompressionStore();expect(restored.getEffectiveSettings(restored.selectedFiles[0].settings).wimMethod).toBe('xpress');expect(restored.selectedFiles[1].settings?.wimMethod).toBe('store')
  const converted=useArchiveConversionStore();expect(converted.effectiveSettings(converted.pending[0]).wimMethod).toBe('xpress');expect(mocks.invoke.mock.calls.some(([cmd])=>['compress_files','convert_archive'].includes(cmd))).toBe(false)
})

it('wim1532 reopens mixed stored/LZX drafts without silently changing the method or starting',async()=>{
  session=usePendingDraftStore();session.initialize();const compression=useCompressionStore(),conversion=useArchiveConversionStore()
  compression.globalSettings.format='wim';compression.globalSettings.wimMethod='lzx';compression.addFile(file('C:/folder.txt'));compression.addFile(file('C:/other.txt'));compression.updateFileSettings('C:/other.txt',{...compression.globalSettings,wimMethod:'store'})
  conversion.addSources(['C:/archive.zip']);conversion.updateItem(conversion.pending[0].id,{format:'wim',wimMethod:'lzx',sourcePassword:'never-persist'});session.flush()
  expect(localStorage.getItem(PENDING_DRAFTS_KEY)).not.toContain('never-persist');await reopen().restore()
  const restored=useCompressionStore();expect(restored.getEffectiveSettings(restored.selectedFiles[0].settings).wimMethod).toBe('lzx');expect(restored.selectedFiles[1].settings?.wimMethod).toBe('store')
  const converted=useArchiveConversionStore();expect(converted.effectiveSettings(converted.pending[0]).wimMethod).toBe('lzx');expect(mocks.invoke.mock.calls.some(([cmd])=>['compress_files','convert_archive'].includes(cmd))).toBe(false)
})

it('wim1533 reopens old Store, XPRESS, LZX and new LZMS without changing methods or starting',async()=>{
  session=usePendingDraftStore();session.initialize();const compression=useCompressionStore(),conversion=useArchiveConversionStore()
  compression.globalSettings.format='wim';compression.globalSettings.wimMethod='lzms'
  const names=['C:/new.txt','C:/old-store.txt','C:/old-xpress.txt','C:/old-lzx.txt'];names.forEach(name=>compression.addFile(file(name)))
  compression.updateFileSettings(names[1],{...compression.globalSettings,wimMethod:undefined})
  compression.updateFileSettings(names[2],{...compression.globalSettings,wimMethod:'xpress'})
  compression.updateFileSettings(names[3],{...compression.globalSettings,wimMethod:'lzx'})
  conversion.addSources(['C:/archive.zip']);conversion.updateItem(conversion.pending[0].id,{format:'wim',wimMethod:'lzms',sourcePassword:'never-persist'});session.flush()
  expect(localStorage.getItem(PENDING_DRAFTS_KEY)).not.toContain('never-persist');await reopen().restore()
  const restored=useCompressionStore();expect(restored.selectedFiles.map(item=>restored.getEffectiveSettings(item.settings).wimMethod??'store')).toEqual(['lzms','store','xpress','lzx'])
  expect(useArchiveConversionStore().effectiveSettings(useArchiveConversionStore().pending[0]).wimMethod).toBe('lzms');expect(mocks.invoke.mock.calls.some(([cmd])=>['compress_files','convert_archive'].includes(cmd))).toBe(false)
})

it('zip1535 restores old Deflate, Zstandard, new PPMd and ZIPX without automatic execution',async()=>{
  session=usePendingDraftStore();session.initialize();const compression=useCompressionStore(),conversion=useArchiveConversionStore();compression.globalSettings.format='zip';compression.globalSettings.zipMethod='ppmd'
  const names=['C:/new.txt','C:/old.txt','C:/zstd.txt','C:/zipx.txt'];names.forEach(n=>compression.addFile(file(n)))
  compression.updateFileSettings(names[1],{...compression.globalSettings,zipMethod:undefined});compression.updateFileSettings(names[2],{...compression.globalSettings,zipMethod:'zstd'});compression.updateFileSettings(names[3],{...compression.globalSettings,format:'zipx',zipMethod:undefined})
  conversion.addSources(['C:/source.7z']);conversion.updateItem(conversion.pending[0].id,{format:'zip',zipMethod:'ppmd',sourcePassword:'never-persist'});session.flush();expect(localStorage.getItem(PENDING_DRAFTS_KEY)).not.toContain('never-persist');await reopen().restore()
  const restored=useCompressionStore();expect(restored.selectedFiles.map(f=>restored.getEffectiveSettings(f.settings).zipMethod??'deflate')).toEqual(['ppmd','deflate','zstd','deflate']);expect(restored.selectedFiles[3].settings?.format).toBe('zipx');expect(useArchiveConversionStore().effectiveSettings(useArchiveConversionStore().pending[0]).zipMethod).toBe('ppmd');expect(mocks.invoke.mock.calls.some(([cmd])=>['compress_files','convert_archive'].includes(cmd))).toBe(false)
})

it('zip1534 restores old Deflate, Zstandard, new BZip2 and ZIPX without automatic execution',async()=>{
  session=usePendingDraftStore();session.initialize();const compression=useCompressionStore(),conversion=useArchiveConversionStore();compression.globalSettings.format='zip';compression.globalSettings.zipMethod='bzip2'
  const names=['C:/new.txt','C:/old.txt','C:/zstd.txt','C:/zipx.txt'];names.forEach(n=>compression.addFile(file(n)))
  compression.updateFileSettings(names[1],{...compression.globalSettings,zipMethod:undefined});compression.updateFileSettings(names[2],{...compression.globalSettings,zipMethod:'zstd'});compression.updateFileSettings(names[3],{...compression.globalSettings,format:'zipx',zipMethod:undefined})
  conversion.addSources(['C:/source.7z']);conversion.updateItem(conversion.pending[0].id,{format:'zip',zipMethod:'bzip2',sourcePassword:'never-persist'});session.flush();expect(localStorage.getItem(PENDING_DRAFTS_KEY)).not.toContain('never-persist');await reopen().restore()
  const restored=useCompressionStore();expect(restored.selectedFiles.map(f=>restored.getEffectiveSettings(f.settings).zipMethod??'deflate')).toEqual(['bzip2','deflate','zstd','deflate']);expect(restored.selectedFiles[3].settings?.format).toBe('zipx');expect(useArchiveConversionStore().effectiveSettings(useArchiveConversionStore().pending[0]).zipMethod).toBe('bzip2');expect(mocks.invoke.mock.calls.some(([cmd])=>['compress_files','convert_archive'].includes(cmd))).toBe(false)
})

it('zip1538 restores old Deflate, Zstandard, new LZMA and ZIPX without automatic execution',async()=>{
  session=usePendingDraftStore();session.initialize();const compression=useCompressionStore(),conversion=useArchiveConversionStore();compression.globalSettings.format='zip';compression.globalSettings.zipMethod='lzma'
  const names=['C:/new.txt','C:/old.txt','C:/zstd.txt','C:/zipx.txt'];names.forEach(n=>compression.addFile(file(n)))
  compression.updateFileSettings(names[1],{...compression.globalSettings,zipMethod:undefined});compression.updateFileSettings(names[2],{...compression.globalSettings,zipMethod:'zstd'});compression.updateFileSettings(names[3],{...compression.globalSettings,format:'zipx',zipMethod:undefined})
  conversion.addSources(['C:/source.7z']);conversion.updateItem(conversion.pending[0].id,{format:'zip',zipMethod:'lzma',sourcePassword:'never-persist'});session.flush();expect(localStorage.getItem(PENDING_DRAFTS_KEY)).not.toContain('never-persist');await reopen().restore()
  const restored=useCompressionStore();expect(restored.selectedFiles.map(f=>restored.getEffectiveSettings(f.settings).zipMethod??'deflate')).toEqual(['lzma','deflate','zstd','deflate']);expect(restored.selectedFiles[3].settings?.format).toBe('zipx');expect(useArchiveConversionStore().effectiveSettings(useArchiveConversionStore().pending[0]).zipMethod).toBe('lzma');expect(mocks.invoke.mock.calls.some(([cmd])=>['compress_files','convert_archive'].includes(cmd))).toBe(false)
})

it('wim1539 restores solid WIM and fixed ESD without a password or automatic execution',async()=>{
 session=usePendingDraftStore();session.initialize();const compression=useCompressionStore(),conversion=useArchiveConversionStore();compression.globalSettings.format='wim';compression.globalSettings.wimMethod='solid';compression.addFile(file('C:/wim.txt'));compression.addFile(file('C:/esd.txt'));compression.updateFileSettings('C:/esd.txt',{...compression.globalSettings,format:'esd',wimMethod:'store'})
 conversion.addSources(['C:/archive.zip']);conversion.updateItem(conversion.pending[0].id,{format:'esd',sourcePassword:'never-persist'});session.flush();expect(localStorage.getItem(PENDING_DRAFTS_KEY)).not.toContain('never-persist');await reopen().restore()
 const restored=useCompressionStore();expect(restored.selectedFiles.map(item=>restored.getEffectiveSettings(item.settings).wimMethod)).toEqual(['solid','solid']);expect(useArchiveConversionStore().effectiveSettings(useArchiveConversionStore().pending[0])).toMatchObject({format:'esd',wimMethod:'solid',sourcePassword:''});expect(mocks.invoke.mock.calls.some(([cmd])=>['compress_files','convert_archive'].includes(cmd))).toBe(false)
})
