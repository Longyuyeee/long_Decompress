import { transferInputs, type PackageSelection } from '@/utils/archiveTransfer'
import type { ComparisonSource, ComparisonSourceRef } from '@/types/sourceComparison'
import { defineStore } from 'pinia'
import { ref, computed, watch, markRaw, type WatchStopHandle } from 'vue'
import { savedZipEdit, parseZipEdits, type SavedZipEdit } from '@/utils/zipEditDrafts'
import type { ZipPasswordEncoding } from '@/types/zipPassword'
import type { ArchiveReadOptions } from './app'
import { invoke } from '@tauri-apps/api/tauri'
import { useTaskStore } from './task'
import { resolveZipWorkspace, previewZipStructure } from '@/utils/zipWorkspace'
import type { ZipEditCatalog, ZipEditDraft, ZipEditInput, ZipEditChoice, ZipStructureOperation, ZipEditCredentials } from '@/types/zipEdit'
import type { PublishedArchiveOutput } from '@/types/archiveOutput'
import { pathKey } from '@/utils/resultLocation'
export interface ZipEditSession extends ZipEditCredentials {
  comparisonPasswords?: Record<string,{password:string;encoding?:ZipEditCredentials['sourceEncoding']}>;
  sourcePath: string; catalog: ZipEditCatalog; drafts: ZipEditDraft[]; method: 'deflate' | 'store'; level: number
  outputPath: string; busy: boolean; editing: boolean; error: string; taskId?: string; saves: number; operations: ZipStructureOperation[]
  sourceIssue: string; inputIssues: Record<string,string>; retryOfTaskId?: string
}
const suggestion = (source: string, count: number, methods: string[]) => source.replace(/\.zipx?$/i, '') + `_已编辑${count > 1 ? count : ''}.${/\.zipx$/i.test(source)||methods.includes('Xz')?'zipx':'zip'}`
export const useZipEditStore = defineStore('zipEdit', () => {
  const tasks = useTaskStore(), sessions = ref<Record<string, ZipEditSession>>({})
  const opening = ref(false), preparing = ref(false), openingError = ref<{ source: string; message: string } | null>(null)
  const sessionFor = (source: string) => sessions.value[pathKey(source)]
  const taskFor = (session?: ZipEditSession) => tasks.tasks.find(task => task.id === session?.taskId)
  const plan = (session: ZipEditSession) => resolveZipWorkspace(session.catalog, session.drafts, session.operations)
  const recovery=ref<SavedZipEdit[]>([]), recoveryVisible=ref(false), recoveryBusy=ref(false), saveError=ref(''), recoveryFeedback=ref('')
  const hasDraft=(row:ZipEditSession)=>row.editing&&!!(row.drafts.length||row.operations.length||row.outputMode!=='keep')
  const allDrafts = computed(() => [
    ...recovery.value.filter(row => !sessionFor(row.sourcePath)).map(row => ({
      sourcePath: row.sourcePath, recovered: true, changes: row.drafts.length + row.operations.length,
      encryptionChanged: row.outputMode !== 'keep', savedAt: row.savedAt,
    })),
    ...Object.values(sessions.value).filter(hasDraft).map(row => ({
      sourcePath: row.sourcePath, recovered: false, changes: row.drafts.length + row.operations.length,
      encryptionChanged: row.outputMode !== 'keep', savedAt: '当前会话',
    })),
  ])
  const draftCount = computed(() => allDrafts.value.length)
  let initialized=false, initialization:Promise<void>|undefined, stop:WatchStopHandle|undefined,timer:ReturnType<typeof setTimeout>|undefined,writeQueue=Promise.resolve(true)
  function writeDrafts(discardKey?: string): Promise<boolean> {
    if (!initialized) return Promise.resolve(!discardKey)
    if (timer) clearTimeout(timer)
    timer = undefined
    // Take the snapshot when the write starts. A queued autosave must not
    // recreate a discarded draft or remove it again after a failed discard.
    writeQueue = writeQueue.then(async () => {
      try {
        const saved = [
          ...recovery.value.filter(row => pathKey(row.sourcePath) !== discardKey && !sessionFor(row.sourcePath)),
          ...Object.values(sessions.value).filter(row => pathKey(row.sourcePath) !== discardKey && hasDraft(row)).map(savedZipEdit),
        ]
        const data = saved.length ? JSON.stringify({ version: 1, savedAt: new Date().toISOString(), sessions: saved }) : null
        await invoke('save_zip_edit_drafts', { data })
        if (discardKey) {
          delete sessions.value[discardKey]
          recovery.value = recovery.value.filter(row => pathKey(row.sourcePath) !== discardKey)
        }
        saveError.value = ''
        return true
      } catch {
        if (!discardKey) saveError.value = 'ZIP 编辑草稿暂时无法保存，请保持软件打开并重试保存'
        return false
      }
    })
    return writeQueue
  }
  const flush = () => writeDrafts()
  function initialize(){
    if(initialization)return initialization
    initialization=(async()=>{
      try{recovery.value=parseZipEdits(await invoke<string|null>('load_zip_edit_drafts'))}catch(error){saveError.value=String(error);initialization=undefined;return}
      initialized=true;stop=watch(sessions,()=>{if(timer)clearTimeout(timer);timer=setTimeout(()=>{void flush()},300)},{deep:true})
      window.addEventListener('pagehide',onPageHide)
    })();return initialization
  }
  function onPageHide(){void flush()}
  function dispose(){if(timer)clearTimeout(timer);void flush();stop?.();window.removeEventListener('pagehide',onPageHide);initialized=false;initialization=undefined}
  const checks = new WeakMap<ZipEditSession, symbol>()
  const blockedMessage = '请先处理有变化的来源，或撤销对应修改'
  function activeInputIssues(session: ZipEditSession, resolved = plan(session)) {
    const ids = new Set<string>()
    for (const node of resolved.nodes) {
      if (!node.input) continue
      const id = node.id.slice('input:'.length)
      if (session.inputIssues[id]) ids.add(id)
    }
    return ids
  }
  async function checkSources(source: string) {
    const session = sessionFor(source)
    if (!session || session.busy) return
    const check = Symbol()
    checks.set(session, check)
    const current = () => checks.get(session) === check && sessionFor(source) === session && !session.busy
    let sourceIssue = ''
    try {
      const catalog = await invoke<ZipEditCatalog>('inspect_zip_edit', { sourcePath: source })
      if (catalog.revision !== session.catalog.revision) sourceIssue = '原包已变化，请读取当前原包并确认后继续'
    } catch { sourceIssue = '原包缺失或无法访问，请重新定位' }
    if (!current()) return
    session.sourceIssue = sourceIssue
    // Native results refer to positions in this request, not today's list.
    const drafts = session.drafts.slice()
    const inputs = drafts.map(({ sourcePath, targetPath, isDir, size, sourceRevision, comparison }) =>
      ({ sourcePath, targetPath, isDir, size, sourceRevision, comparison }))
    try {
      const issues = await invoke<Array<{index:number; issue:string}>>('check_zip_edit_inputs', { inputs })
      if (!current()) return
      const ids = new Set(session.drafts.map(row => row.id))
      const next: Record<string, string> = {}
      for (const { index, issue } of issues || []) {
        const row = drafts[index]
        if (row && ids.has(row.id) && row.sourceRevision === inputs[index].sourceRevision && row.sourcePath === inputs[index].sourcePath) {
          next[row.id] = issue
        }
      }
      session.inputIssues = next
      if (session.error === blockedMessage || session.error.startsWith('来源检查未完成')) session.error = ''
    } catch (error) {
      if (current()) session.error = '来源检查未完成：' + String(error)
    }
  }
  async function restoreDraft(source:string):Promise<{path?:string;published?:string}> {
    await initialize();const current=sessionFor(source)
    if(current?.editing){recoveryFeedback.value='已返回当前会话编辑，未覆盖现有修改';return{path:source}}
    const saved=recovery.value.find(row=>pathKey(row.sourcePath)===pathKey(source));if(!saved||recoveryBusy.value)return{}
    recoveryBusy.value=true;recoveryFeedback.value=''
    try{
      const receipt=saved.taskId?await invoke<{status:string;output?:PublishedArchiveOutput}|null>('zip_edit_task_receipt',{taskId:saved.taskId,sourcePath:saved.sourcePath}):null
      if(receipt?.status==='completed'){
        recovery.value=recovery.value.filter(row=>row!==saved);await flush();recoveryFeedback.value='此编辑已保存，已返回原结果，没有重新执行';return{published:receipt.output?.primaryPath||saved.outputPath}
      }
      const session:ZipEditSession={...saved,catalog:markRaw(saved.catalog),sourcePassword:'',outputPassword:'',busy:false,editing:true,error:'',sourceIssue:'',inputIssues:{},taskId:undefined,retryOfTaskId:receipt&&['failed','cancelled'].includes(receipt.status)?saved.taskId:undefined}
      sessions.value[pathKey(source)]=session;recovery.value=recovery.value.filter(row=>row!==saved)
      await checkSources(source);await flush();recoveryFeedback.value='已恢复编辑清单，请核对来源与密码后另存';return{path:source}
    }catch(error){recoveryFeedback.value='恢复未完成，上次草稿仍保留：'+String(error);return{}}finally{recoveryBusy.value=false}
  }
  async function discardDraft(source: string) {
    if (recoveryBusy.value || preparing.value || sessionFor(source)?.busy) return false
    recoveryBusy.value = true
    try {
      await initialize()
      if (!initialized || sessionFor(source)?.busy) return false
      return await writeDrafts(pathKey(source))
    } finally { recoveryBusy.value = false }
  }

  async function relocateSource(source: string, path: string) {
    await initialize()
    const key = pathKey(path)
    const checkTarget = () => {
      if (key !== pathKey(source) && (sessionFor(path) || recovery.value.some(row => pathKey(row.sourcePath) === key))) {
        throw new Error('这个压缩包已有编辑草稿，请选择其他文件。两份草稿均已保留。')
      }
    }
    if (recoveryBusy.value || preparing.value) return
    checkTarget()
    let session = sessionFor(source)
    if (!session) {
      await restoreDraft(source)
      session = sessionFor(source)
    }
    if (!session || session.busy) return
    await invoke<ZipEditCatalog>('inspect_zip_edit', { sourcePath: path })
    if (sessionFor(source) !== session || session.busy || recoveryBusy.value) return
    checkTarget()
    delete sessions.value[pathKey(source)]
    session.sourcePath = path
    sessions.value[key] = session
    await checkSources(path)
    await flush()
    return path
  }
  async function relinkInput(source:string,id:string,path?:string){
    const session=sessionFor(source),draft=session?.drafts.find(row=>row.id===id);if(!session||!draft||session.busy)return
    const oldRoot=draft.sourcePath.replace(/\\/g,'/').replace(/\/$/,''),target=path||draft.sourcePath
    const fresh=await invoke<ZipEditInput[]>('prepare_zip_edit_inputs',{sources:[target],directory:''}),root=fresh[0]
    if(!root||root.isDir!==draft.isDir)throw new Error('请选择相同类型的文件或目录')
    if(!draft.isDir)Object.assign(draft,{sourcePath:root.sourcePath,size:root.size,sourceRevision:root.sourceRevision})
    else{
      const newRoot=root.sourcePath.replace(/\\/g,'/').replace(/\/$/,'');const byRelative=new Map(fresh.map(row=>[pathKey(row.sourcePath.replace(/\\/g,'/').slice(newRoot.length)),row]))
      for(const row of session.drafts.filter(row=>row.id===id||(row.batch===draft.batch&&pathKey(row.sourcePath).startsWith(pathKey(oldRoot)+'/')))){
        const suffix=row.sourcePath.replace(/\\/g,'/').slice(oldRoot.length),replacement=byRelative.get(pathKey(suffix))
        if(replacement&&replacement.isDir===row.isDir)Object.assign(row,{sourcePath:replacement.sourcePath,size:replacement.size,sourceRevision:replacement.sourceRevision})
        else row.sourcePath=newRoot+suffix
      }
    }
    session.error='';await checkSources(source);await flush()
  }
  const credentialsFor=(session:ZipEditSession):ZipEditCredentials=>({sourcePassword:session.sourcePassword,sourceEncoding:session.sourceEncoding,outputMode:session.outputMode,outputPassword:session.outputPassword,outputEncoding:session.outputEncoding})
  function resultReadOptions(session:ZipEditSession):ArchiveReadOptions{
    const password=session.outputMode==='keep'?(session.catalog.encrypted?session.sourcePassword:''):session.outputMode==='none'?'':session.outputPassword
    return password?{password,zipPasswordEncoding:session.outputEncoding}:{}
  }

  async function begin(source: string, credentials?: {password?:string;encoding?:ZipPasswordEncoding}) {
    await initialize()
    if (!initialized || recoveryBusy.value) {
      openingError.value = { source, message: saveError.value || '正在处理编辑草稿，请稍后再试' }
      return
    }
    let current = sessionFor(source)
    if(!current&&recovery.value.some(row=>pathKey(row.sourcePath)===pathKey(source))){await restoreDraft(source);current=sessionFor(source)}
    if (!current && recovery.value.some(row => pathKey(row.sourcePath) === pathKey(source))) {
      openingError.value = { source, message: recoveryFeedback.value || '草稿尚未恢复，请在事件中心重试' }
      return
    }
    if (current?.editing || current?.busy) {if(credentials?.password&&!current.sourcePassword){current.sourcePassword=credentials.password;current.sourceEncoding=credentials.encoding}return current}
    if (opening.value) return
    opening.value = true; openingError.value = null
    try {
      const catalog = await invoke<ZipEditCatalog>('inspect_zip_edit', { sourcePath: source })
      const session: ZipEditSession = { sourcePath: source, catalog:markRaw(catalog), sourcePassword:credentials?.password||'', sourceEncoding:credentials?.encoding, outputMode:'keep',outputPassword:'',outputEncoding:'utf8',sourceIssue:'',inputIssues:{},drafts: [], method: 'deflate', level: 6,
        operations: [], outputPath: suggestion(source, (current?.saves || 0) + 1, catalog.methods), busy: false, editing: true, error: '', saves: current?.saves || 0 }
      sessions.value[pathKey(source)] = session
      return sessionFor(source)
    } catch (error) { openingError.value = { source, message: String(error) } }
    finally { opening.value = false }
  }
  async function beginComparison(parts:{source:ComparisonSourceRef;paths?:string[];encoding?:ZipEditCredentials['sourceEncoding']}[],passwords:NonNullable<ZipEditSession['comparisonPasswords']>) {
    await initialize();preparing.value=true
    try {
      const prepared=await invoke<{sourcePath:string;inputs:ZipEditInput[]}>('comparison_package_prepare',{parts,jobId:crypto.randomUUID()})
      const session=await begin(prepared.sourcePath);if(!session)throw Error(openingError.value?.message||'无法准备组包清单')
      session.comparisonPasswords=passwords
      session.drafts=prepared.inputs.map((input,index)=>({...input,id:crypto.randomUUID(),batch:input.comparison!.source.path,order:index+1,choice:'choose'}))
      session.outputMode=prepared.inputs.some(input=>input.comparison?.source.encrypted)?'aes256':'none'
      const base=parts[0]!.source.path.replace(/\\/g,'/'),slash=base.lastIndexOf('/')
      session.outputPath=base.slice(0,slash+1)+'所选资料_新包.zip'
      await flush();return session.sourcePath
    }finally{preparing.value=false}
  }
  async function acceptComparisonSource(source:string,origin:string,replacement?:string){
    const session=sessionFor(source);if(!session||session.busy)return
    const current=await invoke<ComparisonSource>('comparison_read',{path:replacement||origin,jobId:crypto.randomUUID()})
    const references=session.drafts.filter(row=>row.comparison?.source.path===origin)
    const updates=references.map(row=>{const entry=current.entries.find(entry=>entry.path===row.comparison!.path&&(entry.selectable||entry.directory)&&entry.directory===row.isDir);if(!entry)throw Error('原选路径已缺失或类型变化，请撤销该项后重新选择：'+row.comparison!.path);return{row,entry}})
    for(const {row,entry} of updates){row.comparison={source:{...current.source},path:entry.path,encoding:row.comparison!.encoding};row.sourcePath=current.source.path;row.sourceRevision=current.source.revision;row.size=entry.size}
    if(origin!==current.source.path&&session.comparisonPasswords?.[origin]){session.comparisonPasswords[current.source.path]=session.comparisonPasswords[origin]!;delete session.comparisonPasswords[origin]}
    await checkSources(source);await flush()
  }
  async function addFromArchive(source: string, selection: PackageSelection, directory: string) {
    const session = sessionFor(source)
    if (!session?.editing || session.busy || preparing.value) throw Error('请等待目标包操作完成。')
    if (pathKey(source) === pathKey(selection.path)) throw Error('请选择另一个压缩包。')
    preparing.value = true
    try {
      const catalog = await invoke<ComparisonSource>('comparison_read', {
        path: selection.path, expectedArchiveRevision: selection.revision, jobId: crypto.randomUUID(),
      })
      const original = selection.corrected
        ? await invoke<import('@/composables/useTauriCommands').ArchiveBrowseResult>('browse_archive', {filePath:selection.path})
        : undefined
      if (sessionFor(source) !== session || !session.editing) return
      if (directory && !plan(session).nodes.some(node => node.isDir && node.path === directory.replace(/\/$/, '') + '/')) {
        throw Error('目标目录已经变动，请返回根目录后重选。')
      }
      const inputs = transferInputs(catalog, selection, directory, original)
      if (session.drafts.length + inputs.length > 10000) throw Error('本次编辑最多添加 10000 项，请分批另存。')
      const batch = crypto.randomUUID()
      let order = nextOrder(session)
      session.error = ''
      if (selection.password) {
        session.comparisonPasswords ??= {}
        session.comparisonPasswords[catalog.source.path] = { password: selection.password, encoding: selection.encoding }
      }
      if (catalog.source.encrypted && session.outputMode === 'keep' && !session.catalog.encrypted) session.outputMode = 'aes256'
      for (const input of inputs) {
        session.drafts.push({ ...input, id: crypto.randomUUID(), batch, order: order++, choice: 'choose' })
      }
      await flush()
    } finally { preparing.value = false }
  }

  async function add(source: string, paths: string[], directory: string, replacement?: string, logicalDirectory = false) {
    const session = await begin(source); if (!session || session.busy || preparing.value || !paths.length) return
    preparing.value = true; session.error = ''
    try {
      const nodes=plan(session).nodes
      if (replacement) {
        const node=nodes.find(node=>node.originalPath===replacement||node.originalAlias===replacement)||nodes.find(node=>node.path===replacement)
        if (!node||node.isDir) throw new Error('此原条目已从新包移除，请先撤销对应删除，或在整理窗口选择当前内容')
        replacement=node.path
      }
      if (directory && !logicalDirectory) {
        const original=directory.replace(/\/$/,'')+'/'
        if (session.catalog.entries.some(entry=>entry.path===original&&entry.isDir)) {
          const current=nodes.find(node=>node.originalPath===original&&node.isDir)
          if (!current) throw new Error('此原目录已从新包移除，请先撤销删除，或在整理窗口选择新位置')
          directory=current.path
        }
      }
      const inputs = await invoke<ZipEditInput[]>('prepare_zip_edit_inputs', { sources: paths, directory })
      if (sessionFor(source) !== session || !session.editing) return
      if (replacement && (inputs.length !== 1 || inputs[0].isDir)) throw new Error('请选择一个普通文件替换此条目')
      if (session.drafts.length + inputs.length > 10_000) throw new Error('本次编辑最多添加 10000 项，请分批另存整理')
      const batch = crypto.randomUUID(); let order = nextOrder(session)
      for (const input of inputs) {
        const targetPath = replacement || input.targetPath
        if (!session.drafts.some(draft => pathKey(draft.sourcePath) === pathKey(input.sourcePath) && draft.targetPath === targetPath && draft.sourceRevision === input.sourceRevision)) {
          session.drafts.push({ ...input, targetPath, id: crypto.randomUUID(), batch, order: order++, choice: replacement ? 'replace' : 'choose' })
        }
      }
    } catch (error) { session.error = String(error) }
    finally { preparing.value = false;void flush() }
  }
  const nextOrder = (session: ZipEditSession) => Math.max(-1, ...session.drafts.map((draft,index) => draft.order ?? index), ...session.operations.map(operation => operation.order)) + 1
  function organize(source: string, kind: ZipStructureOperation['kind'], targets: ZipStructureOperation['targets']) {
    const session = sessionFor(source); if (!session || session.busy || preparing.value) return false
    if(session.operations.length>=10000){session.error='本次整理已达 10000 个操作，请先另存后继续';return false}
    const operation: ZipStructureOperation = { id: crypto.randomUUID(), order: nextOrder(session), kind, targets }
    const preview = previewZipStructure(plan(session).nodes, operation)
    if (preview.issue) { session.error = preview.issue; return false }
    session.error = ''; session.operations.push(operation);void flush(); return true
  }
  function undoOperation(source: string, id: string) { const session = sessionFor(source); if (session && !session.busy) session.operations = session.operations.filter(operation => operation.id !== id) }
  function remove(source: string, id: string) {
    const session = sessionFor(source); if (!session || session.busy) return
    const draft = session.drafts.find(row => row.id === id); if (!draft) return
    session.drafts = session.drafts.filter(row => {
      const removed = row.id === id || (draft.isDir && row.batch === draft.batch && row.targetPath.startsWith(draft.targetPath))
      if (removed) delete session.inputIssues[row.id]
      return !removed
    })
    if (session.error === blockedMessage) session.error = ''
  }
  function choose(source: string, id: string, choice: ZipEditChoice) {
    const session = sessionFor(source); if (!session || session.busy) return
    const draft = session.drafts.find(row => row.id === id); if (draft) draft.choice = choice
  }
  const discard = discardDraft
  async function refresh(source: string) {
    const session = sessionFor(source); if (!session || session.busy || opening.value) return
    opening.value = true; session.error = ''
    try { session.catalog = markRaw(await invoke<ZipEditCatalog>('inspect_zip_edit', { sourcePath: source })); session.sourceIssue='';await checkSources(source);await flush() }
    catch (error) { session.error = String(error) }
    finally { opening.value = false }
  }
  async function save(source: string) {
    const session = sessionFor(source); if (!session || session.busy || preparing.value || opening.value || recoveryBusy.value) return
    const resolved = plan(session); if (resolved.unresolved || !(resolved.hasChanges||session.outputMode!=='keep')) { session.error = '请先处理同名项，并确认至少一项有效修改'; return }
    if (!session.outputPath.trim()) { session.error = '请选择新 ZIP 保存位置'; return }
    if (session.sourceIssue || activeInputIssues(session, resolved).size) {
      session.error = blockedMessage
      return
    }
    if(session.catalog.encrypted&&!session.sourcePassword){session.error='请填写原包密码，或从保险箱选择';return}
    if(['aes256','zipcrypto'].includes(session.outputMode)&&!session.outputPassword){session.error='请填写新包密码，或明确选择新包不加密';return}

    session.busy = true; session.error = ''
    const previous = taskFor(session)
    const id = 'zip-edit-' + crypto.randomUUID()
    try {
      if (previous && ['failed','cancelled'].includes(previous.status) && !await tasks.waitForHistoryPersistence(previous.id)) throw new Error('原任务历史尚未保存成功，请先在任务面板重试保存；修改仍保留')
      await tasks.initListeners()
      tasks.addTask({ id, name: session.drafts.some(row=>row.comparison) ? '对比组包 · '+session.outputPath.split(/[\\/]/).pop() : '编辑另存 · '+(source.split(/[\\/]/).pop()||source), type: 'compression', workloadKind: 'archive', sourceFiles: [source], outputPath: session.outputPath.trim(), format: /\.zipx$/i.test(session.outputPath.trim())?'zipx':'zip',
        ...(previous && ['failed','cancelled'].includes(previous.status) ? { retryOfTaskId: previous.id } : session.retryOfTaskId ? {retryOfTaskId:session.retryOfTaskId} : {}),
        executionConfig: { schemaVersion: 1, kind: 'archive-edit', outputPath: session.outputPath.trim() } })
      session.taskId = id; tasks.updateTaskStatus(id, 'compressing');await flush()
      const output = await invoke<PublishedArchiveOutput>('save_zip_edit', { taskId: id, sourcePath: source, revision: session.catalog.revision,
        changes: resolved.changes, originalEdits: resolved.originalEdits, outputPath: session.outputPath.trim(), method: session.method, level: session.level,credentials:credentialsFor(session),comparisonCredentials:Object.entries(session.comparisonPasswords||{}).map(([path,value])=>({path,...value})) })
      const task = taskFor(session)!
      task.archiveOutput = output; task.outputPath = output.primaryPath; task.outputBytes = output.totalBytes
      session.drafts = []; session.operations = []; session.editing = false; session.saves++; tasks.updateTaskStatus(id, 'completed');await flush()
    } catch (error) {
      const task = tasks.tasks.find(task => task.id === id)
      if (task) {
        if (task.status === 'cancelling' || String(error).includes('ZIP_EDIT_CANCELLED')) tasks.updateTaskStatus(id, 'cancelled')
        else tasks.failTask(id, String(error))
      } else session.error = String(error)
    } finally { session.busy = false;if(session.editing){await checkSources(source);await flush()} }
  }
  async function cancel(source: string) { const session = sessionFor(source); if (session?.taskId && session.busy) await tasks.cancelTask(session.taskId) }
  return { recovery, recoveryVisible, recoveryBusy, recoveryFeedback, saveError, draftCount, allDrafts, initialize, flush, dispose, restoreDraft, discardDraft, relocateSource, relinkInput, checkSources, activeInputIssues, resultReadOptions, sessions, opening, preparing, openingError, sessionFor, taskFor, plan, begin, beginComparison, acceptComparisonSource, addFromArchive, add, remove, choose, organize, undoOperation, discard, refresh, save, cancel }
})
