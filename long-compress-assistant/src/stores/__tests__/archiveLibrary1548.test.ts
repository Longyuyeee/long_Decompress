import { useUIStore } from '@/stores/ui'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { useArchiveLibraryStore } from '../archiveLibrary'
import ArchiveLibraryView from '@/views/ArchiveLibraryView.vue'
import LibraryCredentialsDialog from '@/components/archive/LibraryCredentialsDialog.vue'
const mocks=vi.hoisted(()=>({invoke:vi.fn(),open:vi.fn(),browse:vi.fn(),navigate:vi.fn(),vault:vi.fn()}))
vi.mock('@tauri-apps/api/tauri',()=>({invoke:mocks.invoke}))
vi.mock('@tauri-apps/api/dialog',()=>({open:mocks.open}))
vi.mock('vue-router',()=>({useRouter:()=>({push:mocks.navigate})}))
vi.mock('@/stores/app',()=>({useAppStore:()=>({openArchiveInBrowser:mocks.browse})}))
vi.mock('@/stores/password',()=>({usePasswordStore:()=>({entries:[{id:'vault-a',name:'资料密码',password:'fallback',tags:[],favorite:true}],checkUnlockStatus:vi.fn(),isUnlocked:true,isLoading:false,usePassword:mocks.vault})}))
const source=(id='a',status='ready')=>({id,path:`C:/${id}.zip`,name:`${id}.zip`,format:'ZIP',status,note:'',revision:'rev',indexedAt:'2026-10-21T00:00:00Z',entryCount:1,availability:'available',availabilityNote:'',encrypted:false,sourceEncoding:null,memberCount:1})
const hit={sourceId:'a',sourcePath:'C:/a.zip',sourceName:'a.zip',format:'ZIP',path:'docs/说明.txt',name:'说明.txt',extension:'txt',size:8,modified:null,availability:'available',indexedAt:'2026-10-21T00:00:00Z'}
let rows:any[]=[]
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());vi.clearAllMocks();rows=[source(),source('b')];mocks.vault.mockResolvedValue('中文密码');mocks.invoke.mockImplementation(async(command,args)=>{
 if(command==='get_archive_engine_capabilities')return {browseExtensions:['zip','tar','7z'],formats:[],nestedExtensions:[],boundedPreviewFormats:['ZIP'],imagePreviewExtensions:[],textPreviewExtensions:['txt']}
 if(command==='library_sources')return structuredClone(rows)
 if(command==='library_search')return {items:[{...hit,encrypted:rows[0].encrypted,sourceStatus:rows[0].status,availability:rows[0].availability}],total:1,page:1}
 if(command==='library_index'){rows=rows.map(row=>row.id===args.sourceId?{...row,status:'ready',note:''}:row);return {skipped:true}}
 if(command==='library_check')return structuredClone(rows[0])
 if(command==='library_audit')return {...rows.find(row=>row.id===args.sourceId),availability:'missing',availabilityNote:'原包离线'}
 if(command==='library_relocate'){rows[0]={...rows[0],path:args.path,availability:'changed'};return structuredClone(rows[0])}
})})
afterEach(()=>{document.body.innerHTML=''})
it('pausing waits for the active source and resumes only remaining sources',async()=>{const library=useArchiveLibraryStore();await library.initialize();const original=mocks.invoke.getMockImplementation()!;let finish!:(value:unknown)=>void;let calls=0;mocks.invoke.mockImplementation((command,args)=>command==='library_index'&&calls++===0?new Promise(resolve=>{finish=resolve}):original(command,args));const running=library.index(['a','b']);await flushPromises();library.pause();finish({skipped:true});await flushPromises();expect(library.paused).toBe(true);expect(mocks.invoke.mock.calls.filter(call=>call[0]==='library_index')).toHaveLength(1);library.resume();await running;expect(mocks.invoke.mock.calls.filter(call=>call[0]==='library_index').map(call=>call[1].sourceId)).toEqual(['a','b'])})
it('stopping a paused batch releases the wait and does not dispatch later sources',async()=>{const library=useArchiveLibraryStore();await library.initialize();const original=mocks.invoke.getMockImplementation()!;let finish!:(value:unknown)=>void;mocks.invoke.mockImplementation((command,args)=>command==='library_index'?new Promise(resolve=>{finish=resolve}):original(command,args));const running=library.index(['a','b']);await flushPromises();library.pause();finish({skipped:false});await flushPromises();await library.stop();await running;expect(library.indexing).toBe(false);expect(mocks.invoke.mock.calls.filter(call=>call[0]==='library_index')).toHaveLength(1)})
it('source audit updates availability without dispatching index or extraction',async()=>{const library=useArchiveLibraryStore();await library.initialize();await library.audit(['a']);expect(library.sources[0].availability).toBe('missing');expect(library.ready).toHaveLength(2);expect(mocks.invoke.mock.calls.some(call=>['library_index','extract_file'].includes(call[0]))).toBe(false)})
it('incremental refresh reports skipped sources and passes only session credentials',async()=>{const library=useArchiveLibraryStore();await library.initialize();library.setCredentials('a',{password:'session-only',encoding:'cp936'});await library.index(['a']);expect(library.skipped).toBe(1);expect(mocks.invoke).toHaveBeenCalledWith('library_index',{sourceId:'a',credentials:{password:'session-only',encoding:'cp936'},force:false});expect(localStorage.length).toBe(0)})
it('relocation keeps source identity and cached hits, clears credentials, and requires explicit refresh',async()=>{const library=useArchiveLibraryStore();await library.initialize();library.setCredentials('a',{password:'session-only'});await library.relocate('a','C:/moved.zip');expect(library.sources[0]).toMatchObject({id:'a',path:'C:/moved.zip',availability:'changed'});expect(library.hits).toHaveLength(1);expect(library.credentials.a).toBeUndefined();expect(mocks.invoke.mock.calls.some(call=>call[0]==='library_index')).toBe(false)})
it('offline cached hits remain visible with status and blocked action refreshes source state',async()=>{rows[0]={...rows[0],availability:'missing',status:'failed'};const view=mount(ArchiveLibraryView);await flushPromises();expect(view.get('[data-testid="library-hit-availability"]').text()).toContain('来源离线');expect(view.get('[data-testid="library-source-filter"]').text()).toContain('a.zip');const original=mocks.invoke.getMockImplementation()!;mocks.invoke.mockImplementation((command,args)=>command==='library_check'?Promise.reject(Error('原包离线，请重新定位')):original(command,args));await view.get('[data-testid="library-extract-hit"]').trigger('click');await flushPromises();expect(mocks.navigate).not.toHaveBeenCalled();expect(useUIStore().notifications[0]?.message).toContain('重新定位');view.unmount()})
it('a password hit after restart asks for credentials before navigating and reuses vault encoding',async()=>{rows[0]={...rows[0],encrypted:true,sourceEncoding:'cp936'};const view=mount(ArchiveLibraryView,{global:{stubs:{Teleport:true}}});await flushPromises();await view.get('[data-testid="library-preview-hit"]').trigger('click');await flushPromises();expect(mocks.navigate).not.toHaveBeenCalled();expect(view.get('[data-testid="library-credentials"]').exists()).toBe(true);expect(view.find('[data-testid="library-query"]').exists()).toBe(true);expect(view.find('.source-summary').exists()).toBe(false);await view.get('[data-testid="library-vault"]').trigger('click');await flushPromises();await view.get('[data-vault-entry="资料密码"]').trigger('click');await flushPromises();await view.get('[data-testid="library-credential-apply"]').trigger('click');await flushPromises();expect(mocks.browse).toHaveBeenCalledWith('C:/a.zip',expect.objectContaining({password:'中文密码',zipPasswordEncoding:'cp936',focusEntryPath:'docs/说明.txt'}));expect(mocks.navigate).toHaveBeenCalledWith('/browser');view.unmount()})
it('password dialog always offers a stop control during long password reads',async()=>{const view=mount(LibraryCredentialsDialog,{props:{source:{...source(),status:'locked'} as any,busy:true},global:{stubs:{Teleport:true}}});await view.get('[data-testid="library-credential-stop"]').trigger('click');expect(view.emitted('stop')).toHaveLength(1);expect(view.get('[data-testid="library-credential-apply"]').attributes('disabled')).toBeDefined();view.unmount()})
it('an unreadable password source keeps its prior cached index in source filters',async()=>{rows[0]={...rows[0],status:'locked',encrypted:true,note:'密码需要重新填写'};const library=useArchiveLibraryStore();await library.initialize();expect(library.ready.map(row=>row.id)).toContain('a');expect(library.pending.map(row=>row.id)).toContain('a')})

it.each([['ALZ','ALZ 文件名与密码编码','CP949'],['EGG','EGG 密码编码','UTF-8']])('password dialog shows the existing %s encoding defaults',async(format,label,option)=>{const view=mount(LibraryCredentialsDialog,{props:{source:{...source(),path:`C:/source.${format.toLowerCase()}`,format} as any,busy:false},global:{stubs:{Teleport:true}}});expect(view.text()).toContain(label);expect(view.text()).toContain(option);view.unmount()})

it('explicit source refresh reads the archive even if incremental metadata would match',async()=>{
 const view=mount(ArchiveLibraryView)
 await flushPromises()
 await view.get('[data-testid="library-sources-tab"]').trigger('click')
 await view.findAll('.source-summary')[0].trigger('click')
 await view.get('[data-testid="library-index-source"]').trigger('click')
 await flushPromises()
 expect(mocks.invoke).toHaveBeenCalledWith('library_index',expect.objectContaining({sourceId:'a',force:true}))
 await view.get('.source-tools input').setValue('b.zip')
 await view.get('[data-testid="library-rebuild-filtered"]').trigger('click')
 await flushPromises()
 expect(mocks.invoke.mock.calls.filter(([name])=>name==='library_index').map(([,args])=>[args.sourceId,args.force])).toEqual([['a',true],['b',true]])
 view.unmount()
})
