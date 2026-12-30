import {beforeEach,it,expect,vi} from 'vitest'
import {createPinia,setActivePinia} from 'pinia'
import {flushPromises,mount} from '@vue/test-utils'
import {useSourceComparisonStore} from '../sourceComparison'
import {useTaskStore} from '../task'
import {compareEntries,copyComparisonSelection,type ComparisonSource,type ComparisonEntry} from '@/types/sourceComparison'
import {copyExecutionConfig} from '@/types/executionConfig'
import {createTaskHistoryRecord} from '@/types/taskHistory'
import SourceComparisonView from '@/views/SourceComparisonView.vue'
const mocks=vi.hoisted(()=>({invoke:vi.fn(),push:vi.fn()}))
vi.mock('@tauri-apps/api/tauri',()=>({invoke:mocks.invoke}))
vi.mock('@tauri-apps/api/event',()=>({listen:vi.fn(async()=>vi.fn())}))
vi.mock('@tauri-apps/api/dialog',()=>({open:vi.fn()}))
vi.mock('vue-router',()=>({useRouter:()=>({push:mocks.push})}))
const entry=(path:string,size=4):ComparisonEntry=>({path,size,directory:false,selectable:true,modified:'2026-10-21 12:00:00'})
const source=(kind:'directory'|'zip',path:string,entries=[entry('docs/report.txt'),entry('same.txt')]):ComparisonSource=>({source:{kind,path,revision:'a'.repeat(64)},name:path.split('/').pop()!,entries})
let store:ReturnType<typeof useSourceComparisonStore>
it('counts only new comparison destinations and recognizes equivalent Windows paths', async () => {
  store.options.separateSides=false
  for(const path of ['D:/out','d:\\OUT\\','E:/out']){
    store.options.outputDirectory=path
    store.toggle('left','same.txt')
    await store.queue()
    expect(store.admitted).toBe(path.startsWith('d')?0:1)
  }
  expect(useTaskStore().tasks.map(task=>task.outputPath)).toEqual(['D:/out','E:/out'])
  store.options.keepStructure=false
  store.toggle('left','same.txt')
  await store.queue()
  expect(store.changes.left).toBeTruthy()
  await store.queue({key:store.changes.left.key, update:true})
  expect(useTaskStore().tasks.map(t=>t.comparisonSelection?.keepStructure)).toEqual([true,false])
  expect(store.revised).toBe(1)
})
beforeEach(()=>{setActivePinia(createPinia());vi.clearAllMocks();mocks.invoke.mockResolvedValue(undefined);store=useSourceComparisonStore();store.sides.left.source=source('directory','C:/left');store.sides.right.source=source('zip','C:/right.zip');store.options.outputDirectory='D:/out'})
it('1554 metadata candidates never claim identical content and distinguish types and missing sides',()=>{
 const rows=compareEntries([entry('same'),entry('size'),entry('time'),{...entry('type'),directory:true},entry('left')],[entry('same'),entry('size',8),{...entry('time'),modified:'2026-10-22 12:00:00'},entry('type'),entry('right')]);expect(Object.fromEntries(rows.map(row=>[row.path,row.kind]))).toEqual({same:'candidate',size:'size',time:'time',type:'type',left:'left_only',right:'right_only'});expect(rows.find(row=>row.path==='same')!.reason).toContain('尚未核对')
})
it('1554 an obsolete cancelled read cannot replace a newer source',async()=>{
 let resolve!:(s:ComparisonSource)=>void;mocks.invoke.mockImplementation((command,args)=>command==='comparison_read'&&args.path==='C:/slow'?new Promise(r=>resolve=r):command==='comparison_read'?Promise.resolve(source('zip',args.path)):Promise.resolve());const old=store.read('left','C:/slow');await flushPromises();await store.read('left','C:/new.zip');resolve(source('directory','C:/slow'));await old;expect(store.sides.left.source!.source.path).toBe('C:/new.zip');expect(mocks.invoke).toHaveBeenCalledWith('library_cancel',expect.anything())
})
it('1554 failed first reads keep an explanatory error instead of a partial comparison',async()=>{
 store.sides.right.source=undefined
 mocks.invoke.mockRejectedValueOnce(Error('密码 ZIP 请返回原浏览器'));await store.read('right','C:/locked.zip');expect(store.sides.right.source).toBeUndefined();expect(store.ready).toBe(false);expect(store.sides.right.error).toContain('密码');expect(store.sides.left.source).toBeDefined()})
it('retains the last readable source and selection when replacing it fails',async()=>{
 store.sides.right.path='C:/right.zip'
 store.toggle('right','same.txt')
 const previous=store.sides.right.source
 mocks.invoke.mockRejectedValueOnce(Error('来源不存在'))
 await store.read('right','C:/gone.zip')
 expect(store.sides.right.source).toBe(previous)
 expect(store.sides.right.path).toBe('C:/right.zip')
 expect(store.sides.right.error).toContain('来源不存在')
 expect(store.selected.right.has('same.txt')).toBe(true)
})
it('1554 editing a path invalidates that side and its selection before a new read',()=>{store.toggle('left','same.txt');store.editPath('left');expect(store.selectedCount).toBe(0);expect(store.ready).toBe(false);expect(store.sides.left.source).toBeUndefined()})
it('1554 selections persist across filters and pages while directories with children cannot be selected',()=>{store.sides.left.source!.entries=[...Array.from({length:65},(_,i)=>entry(`file-${i}.txt`)),{...entry('directory'),directory:true,selectable:false}];store.toggle('left','file-0.txt');store.page=2;store.togglePage('left');store.filter='left_only';expect(store.selected.left.has('file-0.txt')).toBe(true);expect(store.selectedCount).toBeGreaterThan(1);store.toggle('left','directory');expect(store.selected.left.has('directory')).toBe(false)})
it('1554 queues only selected paths with separate side identity and never starts extraction during configuration',async()=>{store.toggle('left','docs/report.txt');store.toggle('right','same.txt');store.options.keepStructure=false;store.options.conflictPolicy='skip';await store.queue();const tasks=useTaskStore().tasks;expect(tasks).toHaveLength(2);expect(tasks.map(task=>task.comparisonSelection?.source.kind)).toEqual(['directory','zip']);expect(tasks[0].comparisonSelection).toMatchObject({paths:['docs/report.txt'],keepStructure:false,conflictPolicy:'skip'});expect(tasks.every(task=>task.status==='pending')).toBe(true);expect(new Set(tasks.map(task=>task.outputPath)).size).toBe(2);expect(mocks.invoke.mock.calls.some(([cmd])=>['extract_file','comparison_retrieve'].includes(cmd))).toBe(false);expect(store.selectedCount).toBe(0)})
it('1554 a changed source stays selected while the other usable side enters the queue',async()=>{mocks.invoke.mockImplementation((command,args)=>command==='comparison_validate'&&args.request.source.kind==='zip'?Promise.reject(Error('来源已变化')):Promise.resolve());store.toggle('left','same.txt');store.toggle('right','same.txt');await store.queue();expect(useTaskStore().tasks).toHaveLength(1);expect(store.selected.right.has('same.txt')).toBe(true);expect(store.issues.right).toContain('来源已变化');expect(store.selected.left.size).toBe(0)})
it('1554 output rejection never admits a task and repeated identical selection does not duplicate pending tasks',async()=>{store.toggle('left','same.txt');mocks.invoke.mockRejectedValueOnce(Error('请选择独立目录'));await store.queue();expect(useTaskStore().tasks).toHaveLength(0);expect(store.error).toContain('独立目录');await store.queue();store.toggle('left','same.txt');await store.queue();expect(useTaskStore().tasks).toHaveLength(1)})
it('1554 execution and history copies preserve exact scope without transient extra fields',()=>{const selection={source:store.sides.left.source!.source,paths:['same.txt'],keepStructure:true,conflictPolicy:'rename' as const,password:'must-not-save'};const copied=copyComparisonSelection(selection)!;expect(JSON.stringify(copied)).not.toContain('must-not-save');const config=copyExecutionConfig({schemaVersion:1,kind:'archive-extraction',outputDirectory:'D:/out',extractToSubfolder:false,comparisonSelection:copied})!;selection.paths.push('new.txt');expect(config.kind==='archive-extraction'&&config.comparisonSelection?.paths).toEqual(['same.txt']);expect(copyComparisonSelection({...copied,paths:['../bad']})).toBeNull();const tasks=useTaskStore();tasks.addTask({id:'history',name:'selected',type:'decompression',sourceFiles:['C:/left'],outputPath:'D:/out',selectedEntries:['same.txt'],comparisonSelection:copied,executionConfig:config});const task=tasks.tasks[0];task.comparisonSelection={...copied,keepStructure:false,conflictPolicy:'skip'};task.status='cancelled';expect(createTaskHistoryRecord(task).executionConfig).toMatchObject({comparisonSelection:{paths:['same.txt'],keepStructure:false,conflictPolicy:'skip'}})})
it('1554 rows expand inline and multiple selections open a configuration dialog',async()=>{const view=mount(SourceComparisonView,{global:{stubs:{ComparisonRetrievalDialog:{template:'<div data-dialog />'}}}});await view.get('[data-comparison-expand="same.txt"]').trigger('click');expect(view.find('[data-comparison-details="same.txt"]').exists()).toBe(true);await view.get('[data-comparison-select="left:same.txt"]').setValue(true);await view.get('[data-comparison-select="right:same.txt"]').setValue(true);await view.get('[data-testid="comparison-retrieve-open"]').trigger('click');expect(view.find('[data-dialog]').exists()).toBe(true);expect(useTaskStore().tasks).toHaveLength(0);view.unmount()})
