import { beforeEach,afterEach,describe,expect,it,vi } from 'vitest'
import { createPinia,setActivePinia } from 'pinia'
import { mount,flushPromises } from '@vue/test-utils'
import { useArchiveLibraryStore } from '../archiveLibrary'
import { useLibraryRetrievalStore } from '../libraryRetrieval'
import { useTaskStore } from '../task'
import ArchiveLibraryView from '@/views/ArchiveLibraryView.vue'
import LibraryRetrievalDialog from '@/components/archive/LibraryRetrievalDialog.vue'
import { createTaskHistoryRecord } from '@/types/taskHistory'
import { copyExecutionConfig } from '@/types/executionConfig'
const mocks=vi.hoisted(()=>({invoke:vi.fn(),navigate:vi.fn(),open:vi.fn()}))
vi.mock('@tauri-apps/api/tauri',()=>({invoke:mocks.invoke}))
vi.mock('@tauri-apps/api/event',()=>({listen:vi.fn(async()=>()=>{})}))
vi.mock('@tauri-apps/api/dialog',()=>({open:mocks.open}))
vi.mock('vue-router',()=>({useRouter:()=>({push:mocks.navigate})}))
vi.mock('@/stores/app',()=>({useAppStore:()=>({settings:{},openArchiveInBrowser:vi.fn()})}))
const source=(id='a')=>({id,path:`C:/${id}.zip`,name:`${id}.zip`,format:'ZIP',status:'ready',note:'',revision:`rev-${id}`,indexedAt:'2026-10-21',entryCount:2,availability:'available',encrypted:false})
const hit=(id='a',path='docs/合同.txt')=>({sourceId:id,sourcePath:`C:/${id}.zip`,sourceName:`${id}.zip`,format:'ZIP',path,name:path.split('/').pop()!,extension:'txt',size:4,modified:null,revision:`rev-${id}`})
let organization:any,rows:any[],blocked:Set<string>
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());vi.clearAllMocks();organization={sources:[],searches:[]};rows=[source('a'),source('b')];blocked=new Set();mocks.invoke.mockImplementation(async(command,args)=>{
 if(command==='library_sources')return structuredClone(rows)
 if(command==='library_search')return {items:[hit()],total:1,page:args.request.page}
 if(command==='library_organization')return structuredClone(organization)
 if(command==='library_selection'){if(blocked.has(args.sourceId))throw Error('来源离线，请重新定位');if(args.revision!==`rev-${args.sourceId}`)throw Error('索引已更新，请重新搜索');return structuredClone(rows.find(row=>row.id===args.sourceId))}
 if(command==='library_organize'){organization.sources=[args.value];return structuredClone(organization)}
 if(command==='library_save_search'){organization.searches=[{id:'saved',name:args.name,filters:args.filters}];return structuredClone(organization)}
 if(command==='library_delete_search'){organization.searches=[];return structuredClone(organization)}
 if(command==='get_archive_engine_capabilities')return {browseExtensions:['zip','7z'],formats:[],nestedExtensions:[],boundedPreviewFormats:['ZIP'],imagePreviewExtensions:[],textPreviewExtensions:['txt']}
})})
afterEach(()=>{document.body.innerHTML='';localStorage.clear()})

describe('library selection review', () => {
  function sameNames() {
    rows = ['a', 'b'].map(id => ({ ...source(id), path: 'C:/' + id + '/资料.zip', name: '资料.zip' }))
    return rows.map(row => ({ ...hit(row.id, '清单.txt'), sourcePath: row.path, sourceName: row.name }))
  }

  it('invalidates the old page and outstanding search before the debounce finishes', async () => {
    const library = useArchiveLibraryStore()
    await library.initialize()
    const batch = useLibraryRetrievalStore()
    batch.toggle(hit('b'))
    let resolve!: (data: unknown) => void
    mocks.invoke.mockImplementationOnce(() => new Promise(done => { resolve = done }))
    const pending = library.search()
    library.query = '修改关键词'
    expect(library.searching).toBe(true)
    expect(library.hits).toHaveLength(0)
    resolve({ items:[hit('a')], total:1, page:1 })
    await pending
    batch.togglePage(library.hits)
    expect(library.hits).toHaveLength(0)
    expect(batch.items.map(item => item.sourceId)).toEqual(['b'])
    await library.search()
    expect(library.searching).toBe(false)
    expect(library.hits).toHaveLength(1)
  })

  it('starts only one search when several filters are applied together', async () => {
    const library = useArchiveLibraryStore()
    await library.initialize()
    vi.useFakeTimers()
    try {
      library.page = 5
      library.query = '最新'
      library.category = 'document'
      library.favoritesOnly = true
      expect(library.page).toBe(1)
      await vi.advanceTimersByTimeAsync(220)
      expect(mocks.invoke.mock.calls.filter(([c]) => c === 'library_search')).toHaveLength(2)
      expect(library.searching).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps duplicate package names distinct in the basket and queue', async () => {
    const hits = sameNames()
    await useArchiveLibraryStore().initialize()
    const batch = useLibraryRetrievalStore()
    batch.options.outputDirectory = 'D:/saved'
    batch.togglePage(hits)
    expect(batch.groups.map(group => group.label)).toEqual(['a / 资料.zip', 'b / 资料.zip'])
    await batch.queue()
    expect(useTaskStore().tasks.map(t => t.name)).toEqual(['a / 资料.zip · 所选 1 个文件', 'b / 资料.zip · 所选 1 个文件'])
    expect(useTaskStore().tasks.map(t => t.sourceFiles[0])).toEqual(hits.map(h => h.sourcePath))
  })

  it('does not claim a queue operation when the last file was manually removed', async () => {
    const view = mount(ArchiveLibraryView, {global:{stubs:{Teleport:true}}})
    await flushPromises()
    await view.get('[data-testid="library-select-hit"]').setValue(true)
    await view.get('[data-testid="library-batch-retrieval"]').trigger('click')
    await flushPromises()
    await view.get('.retrieval-path button').trigger('click')
    expect(view.get('[data-testid=library-retrieval]').text()).toContain('未添加解压任务')
    expect(view.find('[data-testid=library-retrieval-confirm]').exists()).toBe(false)
    expect(view.find('[data-testid=library-retrieval-go-queue]').exists()).toBe(false)
    expect(useTaskStore().tasks).toHaveLength(0)
    view.unmount()
  })

  it('keeps choices until removal succeeds and drops only the removed source', async () => {
    const hits = sameNames()
    const view = mount(ArchiveLibraryView, {global:{stubs:{Teleport:true}}})
    await flushPromises()
    const batch = useLibraryRetrievalStore()
    batch.togglePage(hits)
    batch.toggle(hit('a','other.txt'))
    await view.get('[data-testid=library-sources-tab]').trigger('click')
    await view.get('.source-summary').trigger('click')
    await view.get('[data-testid=library-remove-source]').trigger('click')
    expect(view.get('.library-removal').text()).toContain('2 个文件')
    mocks.invoke.mockRejectedValueOnce(Error('occupied'))
    await view.get('[data-testid=library-confirm-remove]').trigger('click')
    await flushPromises()
    expect(batch.items).toHaveLength(3)
    await view.get('[data-testid=library-confirm-remove]').trigger('click')
    await flushPromises()
    expect(batch.items.map(item=>item.sourceId)).toEqual(['b'])
    expect(useArchiveLibraryStore().sources.map(row => row.id)).toEqual(['b'])
    view.unmount()
  })

  it('cleans up a blocked source without losing the admitted queue result', async () => {
    const hits = sameNames()
    await useArchiveLibraryStore().initialize()
    const batch = useLibraryRetrievalStore()
    blocked.add('a')
    batch.togglePage(hits)
    batch.options.outputDirectory = 'D:/output'
    await batch.queue()
    expect(batch.admitted).toBe(1)
    expect(batch.issues.a).toBeTruthy()
    batch.removeSource('a')
    expect(batch.issues).toEqual({})
    expect(batch.items).toHaveLength(0)
    expect(batch.notice).toBe('新增 1 个任务')
    batch.toggle(hit('b'))
    expect(batch.notice).toBe('')
    expect(batch.admitted).toBe(0)
  })
})

it('queues both destinations, counts only new tasks and preserves the first policy until confirmed', async () => {
  await useArchiveLibraryStore().initialize()
  const batch = useLibraryRetrievalStore()
  batch.options.separateSources = false
  const queue = async (path:string) => {
    batch.options.outputDirectory = path
    batch.toggle(hit())
    await batch.queue()
  }
  await queue('D:/甲')
  expect(batch.admitted).toBe(1)
  await queue('d:\\甲\\')
  expect(batch.admitted).toBe(0)
  expect(batch.notice).toContain('已在队列')
  await queue('D:/乙')
  expect(useTaskStore().tasks.map(t=>t.outputPath)).toEqual(['D:/甲','D:/乙'])
  batch.options.conflictPolicy = 'skip'
  await queue('D:/乙')
  expect(batch.admitted).toBe(0)
  expect(batch.items).toHaveLength(1)
  expect(useTaskStore().tasks[1].libraryConflictPolicy).toBe('rename')
  await batch.queue({key:batch.changes.a.key, update:false})
  expect(useTaskStore().tasks[1].libraryConflictPolicy).toBe('rename')
  await queue('D:/乙')
  await batch.queue({key:batch.changes.a.key, update:true})
  expect(batch.revised).toBe(1)
  expect(useTaskStore().tasks.map(t=>t.libraryConflictPolicy)).toEqual(['rename','skip'])
})
it('keeps cross-page choices and page select toggles only visible hits',()=>{const batch=useLibraryRetrievalStore();batch.toggle(hit());batch.togglePage([hit('b'),hit('b','next.txt')]);expect(batch.items).toHaveLength(3);batch.togglePage([hit('b'),hit('b','next.txt')]);expect(batch.items.map(row=>row.sourceId)).toEqual(['a'])})
it('admits only usable sources, keeps blocked choices, and resumes only remaining work',async()=>{const library=useArchiveLibraryStore();await library.initialize();const batch=useLibraryRetrievalStore();batch.options.outputDirectory='D:/out';batch.toggle(hit());batch.toggle(hit('b'));blocked.add('b');await batch.queue();expect(useTaskStore().tasks).toHaveLength(1);expect(batch.items.map(row=>row.sourceId)).toEqual(['b']);expect(batch.issues.b).toContain('离线');blocked.clear();await batch.queue();expect(useTaskStore().tasks.map(row=>row.librarySourceId)).toEqual(['a','b']);expect(batch.items).toHaveLength(0);expect(mocks.invoke.mock.calls.some(call=>call[0]==='extract_file')).toBe(false)})
it('keeps exact selection, output structure and conflict policy on pending tasks',async()=>{const library=useArchiveLibraryStore();await library.initialize();const batch=useLibraryRetrievalStore();batch.options={outputDirectory:'D:/out',keepStructure:false,separateSources:false,conflictPolicy:'skip'};batch.toggle(hit());await batch.queue();expect(useTaskStore().tasks[0]).toMatchObject({status:'pending',sourceFiles:['C:/a.zip'],outputPath:'D:/out',selectedEntries:['docs/合同.txt'],librarySourceId:'a',libraryRevision:'rev-a',libraryKeepStructure:false,libraryConflictPolicy:'skip',configurationMode:'individual',recycleSourceAfterExtract:false})})
it('password source waits for session credentials while other source can enter queue',async()=>{rows[0].encrypted=true;const library=useArchiveLibraryStore();await library.initialize();const batch=useLibraryRetrievalStore();batch.options.outputDirectory='D:/out';batch.toggle(hit());batch.toggle(hit('b'));await batch.queue();expect(batch.issues.a).toContain('密码');expect(useTaskStore().tasks.map(row=>row.librarySourceId)).toEqual(['b']);library.setCredentials('a',{password:'session-only',encoding:'cp936'});await batch.queue();expect(useTaskStore().tasks[1]).toMatchObject({password:'session-only',zipPasswordEncoding:'cp936'});expect(JSON.stringify([...Array(localStorage.length)].map((_,i)=>localStorage.getItem(localStorage.key(i)!)))).not.toContain('session-only')})
it('a refreshed index cannot silently change the selected source scope',async()=>{const library=useArchiveLibraryStore();await library.initialize();const batch=useLibraryRetrievalStore();batch.options.outputDirectory='D:/out';batch.toggle({...hit(),revision:'old'});batch.toggle(hit('b'));await batch.queue();expect(batch.issues.a).toContain('索引已更新');expect(batch.items[0].revision).toBe('old');expect(useTaskStore().tasks).toHaveLength(1)})
it('an identical pending selection is not dispatched twice when reselected',async()=>{const library=useArchiveLibraryStore();await library.initialize();const batch=useLibraryRetrievalStore();batch.options.outputDirectory='D:/out';batch.toggle(hit());await batch.queue();batch.toggle(hit());await batch.queue();expect(useTaskStore().tasks).toHaveLength(1);expect(batch.items).toHaveLength(0)})
it('empty output keeps choices and creates no task',async()=>{const batch=useLibraryRetrievalStore();batch.toggle(hit());await batch.queue();expect(batch.error).toContain('保存位置');expect(batch.items).toHaveLength(1);expect(useTaskStore().tasks).toHaveLength(0)})
it('saves and applies explicit search filters and labels without indexing',async()=>{const library=useArchiveLibraryStore();await library.initialize();await library.organize('a',{favorite:true,tags:['项目']});library.query='合同';library.tag='项目';library.favoritesOnly=true;await library.saveSearch('常用合同');library.query='other';library.applySearch('saved');await flushPromises();expect(library.query).toBe('合同');expect(mocks.invoke).toHaveBeenCalledWith('library_search',{request:expect.objectContaining({query:'合同',tag:'项目',favoritesOnly:true})});expect(library.labels('a')).toMatchObject({favorite:true,tags:['项目']});expect(mocks.invoke.mock.calls.some(call=>call[0]==='library_index')).toBe(false)})
it('a saved condition with a removed source explains instead of widening its search',async()=>{organization.searches=[{id:'s',name:'old',filters:{sourceId:'removed',query:'合同'}}];const library=useArchiveLibraryStore();await library.initialize();library.query='kept';library.applySearch('s');expect(library.query).toBe('kept');expect(library.error).toContain('已移出')})
it('batch settings open only in the multi-select modal and original source expands inline',async()=>{const view=mount(ArchiveLibraryView,{global:{stubs:{Teleport:true}}});await flushPromises();expect(view.find('[data-testid="library-retrieval"]').exists()).toBe(false);expect(view.find('.source-summary').exists()).toBe(false);await view.get('[data-testid="library-select-hit"]').setValue(true);await view.get('[data-testid="library-sources-tab"]').trigger('click');await view.get('.source-summary').trigger('click');expect(view.find('.source-details').exists()).toBe(true);await view.get('[data-testid="library-search-tab"]').trigger('click');expect((view.get('[data-testid="library-select-hit"]').element as HTMLInputElement).checked).toBe(true);await view.get('[data-testid="library-batch-retrieval"]').trigger('click');await flushPromises();expect(view.get('[data-testid="library-retrieval"]').exists()).toBe(true);expect(view.get('[data-testid="library-retrieval-output"]').exists()).toBe(true);view.unmount()})
it('view preferences restore query, filters, page and source expansion without credentials',async()=>{const library=useArchiveLibraryStore();library.query='合同';library.tag='项目';library.page=3;library.workspace={view:'sources',expanded:'a',sourcePage:2,sourceSearch:'zip',scrollTop:250};library.setCredentials('a',{password:'do-not-store'});await flushPromises();setActivePinia(createPinia());const restored=useArchiveLibraryStore();expect(restored.query).toBe('合同');expect(restored.page).toBe(3);expect(restored.workspace).toMatchObject({view:'sources',expanded:'a',scrollTop:250});expect(restored.credentials).toEqual({})})
it('legacy library positions start at the new search header while retaining the query and source details',()=>{localStorage.setItem('long-decompress-library-search-v1',JSON.stringify({query:'合同',workspace:{expanded:'a',sourcePage:2,sourceSearch:'zip',scrollTop:1800}}));const library=useArchiveLibraryStore();expect(library.query).toBe('合同');expect(library.workspace).toMatchObject({view:'search',expanded:'a',sourcePage:2,scrollTop:0})})
it('history copy preserves selected scope and rejects incomplete library identity',()=>{const config={schemaVersion:1 as const,kind:'archive-extraction' as const,outputDirectory:'D:/out',extractToSubfolder:false,librarySourceId:'a',libraryRevision:'rev-a',libraryKeepStructure:false,libraryConflictPolicy:'skip' as const,selectedEntries:['docs/合同.txt']};const copied=copyExecutionConfig(config);config.selectedEntries.push('other.txt');expect(copied).toMatchObject({selectedEntries:['docs/合同.txt'],libraryConflictPolicy:'skip'});expect(copyExecutionConfig({...config,selectedEntries:[]})).toBeNull();expect(copyExecutionConfig({...config,libraryRevision:''})).toBeNull()})

it('library1549 a task cancelled before it starts still records its exact library range',()=>{const tasks=useTaskStore();tasks.addTask({id:'cancelled',name:'source.zip',type:'decompression',sourceFiles:['C:/source.zip'],outputPath:'D:/out',librarySourceId:'source',libraryRevision:'revision',libraryKeepStructure:false,libraryConflictPolicy:'skip',selectedEntries:['docs/合同.txt'],password:'not-in-history'});const task=tasks.tasks[0];task.status='cancelled';const record=createTaskHistoryRecord(task);expect(record.executionConfig).toMatchObject({selectedEntries:['docs/合同.txt'],librarySourceId:'source',libraryRevision:'revision',libraryConflictPolicy:'skip'});expect(JSON.stringify(record)).not.toContain('not-in-history')})
