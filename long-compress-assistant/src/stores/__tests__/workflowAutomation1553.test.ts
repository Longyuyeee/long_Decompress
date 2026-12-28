import { beforeEach,afterEach,it,expect,vi } from 'vitest'
import { reactive } from 'vue'
import { flushPromises,mount } from '@vue/test-utils'
import { createPinia,setActivePinia } from 'pinia'
import { useWorkflowAutomationStore } from '../workflowAutomation'
import { workflowTemplate,cleanWorkflowPlan } from '@/utils/workflow'
import WorkflowAutomationPanel from '@/components/workflows/WorkflowAutomationPanel.vue'
import WorkflowScheduleDialog from '@/components/workflows/WorkflowScheduleDialog.vue'
import type { WorkflowQueueItem } from '@/types/workflowTrigger'
const mocks=vi.hoisted(()=>({invoke:vi.fn(),workflow:null as any}))
vi.mock('@tauri-apps/api/tauri',()=>({invoke:mocks.invoke}))
vi.mock('@/stores/workflows',()=>({useWorkflowStore:()=>mocks.workflow}))
let state:any,entry:WorkflowQueueItem,store:ReturnType<typeof useWorkflowAutomationStore>
beforeEach(()=>{
 setActivePinia(createPinia());vi.clearAllMocks();const plan=cleanWorkflowPlan(workflowTemplate('empty'))
 entry={trigger:'schedule',explicit:false,id:'item',ruleId:'rule',ruleName:'来件',sourceKey:'C:/in/source.txt',paths:['C:/in/source.txt'],revision:'v1',plan,outputDirectory:'D:/out',state:'queued',reason:'已稳定',createdAt:'2026-10-21'}
 state={rules:[],schedules:[{id:'rule',name:'每日交付',planId:plan.id,paths:entry.paths,outputDirectory:entry.outputDirectory,kind:'daily',time:'18:00',date:'2026-10-21',weekdays:[1,3,5],busyPolicy:'queue',enabled:true,checkedAt:0,note:'',nextAt:'2026-10-22T10:00:00Z'}],items:[entry],paused:false}
 mocks.workflow=reactive({busy:false,runs:[] as any[],plans:[plan],initialize:vi.fn(),stop:vi.fn(),startQueued:vi.fn(async prepare=>{mocks.workflow.busy=true;try{const ready=await prepare();mocks.workflow.runs.push({id:ready.id,status:'completed'});return true}finally{mocks.workflow.busy=false}})})
 mocks.invoke.mockImplementation(async(command,args)=>{if(command==='workflow_trigger_claim'){entry.state='running';entry.runId=args.runId;return structuredClone(entry)}if(command==='workflow_trigger_finish'){entry.state='completed'}if(command==='workflow_trigger_pause')state.paused=args.paused;if(command==='workflow_trigger_enabled')state.rules[0].enabled=args.enabled;return structuredClone(state)})
 store=useWorkflowAutomationStore()
})
afterEach(()=>{store.dispose();vi.useRealTimers()})
it('keeps old and retried deliveries separate from current session credentials',async()=>{
 entry.plan.steps[0].passwordRequired=true
 state.paused=true
 await store.initialize()
 store.remember('rule',{sourcePassword:'current',passwords:{[entry.plan.steps[0].id]:'current'}})
 await flushPromises()
 expect(store.missingCredentials(entry)).toBe(false)
 expect(store.missingCredentials({...entry,sourceKey:'retry:item'})).toBe(true)
 const old={...entry,paths:['C:/in/old.zip']}
 expect(store.missingCredentials(old)).toBe(true)
 store.remember(store.credentialKey(old),{sourcePassword:'old',passwords:{[entry.plan.steps[0].id]:'old'}})
 expect(store.missingCredentials(old)).toBe(false)
 expect(store.sessionFor('rule').sourcePassword).toBe('current')
 mocks.workflow.plans[0].steps[0].settings.level=3
 expect(store.sessionFor('rule').sourcePassword).toBe('')
})
it('sleeps without rules, wakes on enable and stops on disable or exit',async()=>{
 vi.useFakeTimers()
 state.schedules=[];state.items=[]
 store.begin()
 await vi.advanceTimersByTimeAsync(12000)
 expect(store.needsPolling).toBe(false)
 expect(vi.getTimerCount()).toBe(0)
 expect(mocks.invoke).toHaveBeenCalledTimes(1)
 state.rules=[{id:'new',enabled:true}]
 await store.enable('new',true)
 await vi.advanceTimersByTimeAsync(2000)
 expect(mocks.invoke).toHaveBeenCalledWith('workflow_trigger_poll',{busy:false})
 expect(vi.getTimerCount()).toBe(1)
 store.prepareExit()
 await vi.advanceTimersByTimeAsync(0)
 expect(vi.getTimerCount()).toBe(0)
 store.resumeAfterExitFailure()
 await vi.advanceTimersByTimeAsync(0)
 expect(vi.getTimerCount()).toBe(1)
 await store.enable('new',false)
 await vi.advanceTimersByTimeAsync(12000)
 expect(vi.getTimerCount()).toBe(0)
 expect(mocks.invoke.mock.calls.filter(([cmd])=>cmd==='workflow_trigger_poll')).toHaveLength(1)
})
it('keeps explicit work on a paused schedule alive until the executor is free',async()=>{
 vi.useFakeTimers()
 state.schedules[0].enabled=false
 store.begin()
 await vi.advanceTimersByTimeAsync(0)
 expect(vi.getTimerCount()).toBe(0)
 mocks.workflow.busy=true;entry.explicit=true
 await store.scheduleAction('rule','run')
 await vi.advanceTimersByTimeAsync(2000)
 expect(mocks.workflow.startQueued).not.toHaveBeenCalled()
 mocks.workflow.busy=false
 await vi.advanceTimersByTimeAsync(2000)
 expect(mocks.workflow.startQueued).toHaveBeenCalledTimes(1)
 expect(vi.getTimerCount()).toBe(0)
})
it('retries a failed initial snapshot and then goes idle',async()=>{
 vi.useFakeTimers()
 state.schedules=[];state.items=[]
 mocks.invoke.mockRejectedValueOnce(Error('not ready'))
 store.begin()
 await vi.advanceTimersByTimeAsync(2000)
 expect(mocks.invoke).toHaveBeenCalledTimes(2)
 expect(store.error).toBe('')
 expect(vi.getTimerCount()).toBe(0)
})
it('1553 schedules alone initialize and dispatch in the shared executor away from the view',async()=>{
 store.begin();await flushPromises();expect(mocks.workflow.initialize).toHaveBeenCalled();expect(mocks.workflow.startQueued).toHaveBeenCalledTimes(1);expect(mocks.invoke).toHaveBeenCalledWith('workflow_trigger_poll',{busy:false});expect(store.schedules[0].name).toBe('每日交付')
})
it('1553 missed occurrences never start until explicitly prepared and enabled rules still obey the global pause',async()=>{
 entry.state='missed';await store.tick();expect(mocks.workflow.startQueued).not.toHaveBeenCalled();entry.state='queued';state.paused=true;await store.tick();expect(mocks.workflow.startQueued).not.toHaveBeenCalled();state.paused=false;await store.tick();await flushPromises();expect(mocks.workflow.startQueued).toHaveBeenCalledTimes(1)
})
it('1553 a paused schedule waits but an explicit run still uses the same claim',async()=>{
 state.schedules[0].enabled=false;await store.tick();expect(mocks.workflow.startQueued).not.toHaveBeenCalled();entry.explicit=true;await store.tick();await flushPromises();expect(mocks.workflow.startQueued).toHaveBeenCalledTimes(1)
})
it('1553 schedule credentials stay in session and exit drains schedules without directory rules',async()=>{
 entry.plan.steps[0].passwordRequired=true;entry.state='needs_input';await store.tick();expect(mocks.workflow.startQueued).not.toHaveBeenCalled();store.remember('rule',{sourcePassword:'private-source',passwords:{[entry.plan.steps[0].id]:'private-output'}});await flushPromises();expect(mocks.workflow.startQueued).toHaveBeenCalledTimes(1);store.prepareExit();expect(await store.flush()).toBe(true);expect(JSON.stringify(mocks.invoke.mock.calls)).not.toContain('private-');store.dispose();expect(store.sessionFor('rule').passwords).toEqual({})
})
it('1553 editing schedules holds dispatch and leaves the original directory editor available',async()=>{
 await store.initialize();const view=mount(WorkflowAutomationPanel,{global:{stubs:{WorkflowScheduleDialog:{template:'<div data-schedule-editor />'},WorkflowDirectoryRuleDialog:{template:'<div data-directory-editor />'},WorkflowRunDialog:true,Modal:true}}});await flushPromises();await view.get('[data-testid="workflow-schedules-tab"]').trigger('click');await view.get('[data-schedule-toggle="rule"]').trigger('click');expect(view.text()).toContain('最近记录');await view.get('[data-schedule-edit="rule"]').trigger('click');await store.tick();expect(mocks.workflow.startQueued).not.toHaveBeenCalled();expect(view.find('[data-schedule-editor]').exists()).toBe(true);view.unmount();expect(store.holds).toBeUndefined()
})
it('1553 missed run and skip controls use the existing queue receipt',async()=>{
 entry.state='missed';await store.initialize();const view=mount(WorkflowAutomationPanel,{global:{stubs:{WorkflowRunDialog:true,Modal:true}}});await flushPromises();await view.get('[data-queue-run-missed="item"]').trigger('click');expect(mocks.invoke).toHaveBeenCalledWith('workflow_trigger_action',{id:'item',action:'run_missed'});await view.get('[data-queue-skip="item"]').trigger('click');expect(mocks.invoke).toHaveBeenCalledWith('workflow_trigger_action',{id:'item',action:'skip'});expect(mocks.workflow.startQueued).not.toHaveBeenCalled();view.unmount()
})
it('1553 deleting a schedule clears its current session and uses the dedicated rule command',async()=>{
 await store.initialize();store.hold('review',true);store.remember('rule',{sourcePassword:'private-delete',passwords:{}});await store.scheduleAction('rule','delete');expect(mocks.invoke).toHaveBeenCalledWith('workflow_schedule_action',{id:'rule',action:'delete'});expect(store.sessionFor('rule').sourcePassword).toBe('')
})
it('1553 schedule editor has plain time and weekday controls and cannot save an empty weekly choice',async()=>{
 const view=mount(WorkflowScheduleDialog,{props:{rule:{...state.schedules[0],kind:'weekly',weekdays:[]},plans:mocks.workflow.plans,busy:false,error:''},global:{stubs:{Modal:{template:'<div><slot/><slot name="footer"/></div>'}}}});expect(view.get('[data-testid="workflow-schedule-save"]').attributes('disabled')).toBeDefined();await view.find('.weekdays input').setValue(true);expect(view.get('[data-testid="workflow-schedule-save"]').attributes('disabled')).toBeUndefined();await view.get('[data-testid="workflow-schedule-save"]').trigger('click');expect((view.emitted('save')![0][0] as any).weekdays).toEqual([1]);view.unmount()
})

it('sleeps after a one-off schedule completes and wakes when a paused delivery resumes',async()=>{
 vi.useFakeTimers()
 Object.assign(state.schedules[0],{kind:'once',nextAt:null})
 state.paused=true
 store.begin()
 await vi.advanceTimersByTimeAsync(0)
 expect(store.needsPolling).toBe(false)
 await store.pause(false)
 expect(store.needsPolling).toBe(true)
 await vi.advanceTimersByTimeAsync(4000)
 expect(mocks.workflow.startQueued).toHaveBeenCalledTimes(1)
 expect(store.needsPolling).toBe(false)
 expect(vi.getTimerCount()).toBe(0)
 await vi.advanceTimersByTimeAsync(30000)
 expect(mocks.workflow.startQueued).toHaveBeenCalledTimes(1)
})

it('keeps a waiting item password when the saved plans load just before dispatch',async()=>{
 Object.assign(state.schedules[0],{kind:'once',nextAt:null})
 entry.state='needs_input'
 entry.plan.steps[0].passwordRequired=true
 mocks.workflow.plans=[]
 await store.initialize()
 expect(store.needsPolling).toBe(false)
 expect(store.credentialKey(entry)).toBe('item:item')
 mocks.workflow.initialize.mockImplementationOnce(async()=>{mocks.workflow.plans=[entry.plan]})
 store.remember(store.credentialKey(entry),{sourcePassword:'',passwords:{[entry.plan.steps[0].id]:'one-item-only'}})
 await flushPromises()
 expect(entry.state).toBe('completed')
 expect(mocks.workflow.startQueued).toHaveBeenCalledTimes(1)
 expect(store.sessionFor('rule').passwords).toEqual({})
 expect(store.missingCredentials({...entry,id:'another'})).toBe(true)
})

it('wakes for the nearest deadline, keeps the heartbeat and stops on exit',async()=>{
 vi.useFakeTimers()
 state.items=[]
 const future=(ms:number)=>new Date(Date.now()+ms).toISOString()
 state.schedules[0].nextAt=future(240000)
 state.schedules.push({...state.schedules[0],id:'first',kind:'once',nextAt:future(65000)})
 const polls=()=>mocks.invoke.mock.calls.filter(([cmd])=>cmd==='workflow_trigger_poll').length
 store.begin()
 await vi.advanceTimersByTimeAsync(64999)
 expect(polls()).toBe(4) // initial + 20, 40 and 60 seconds
 state.schedules[1].nextAt=null
 await vi.advanceTimersByTimeAsync(1)
 expect(polls()).toBe(5)
 state.schedules[0].nextAt=future(900)
 await store.saveSchedule(state.schedules[0])
 await vi.advanceTimersByTimeAsync(900)
 expect(polls()).toBe(6)
 store.prepareExit()
 await vi.advanceTimersByTimeAsync(60000)
 expect(vi.getTimerCount()).toBe(0)
 expect(polls()).toBe(6)
})
it('keeps fast checks for watch folders, overdue schedules and invalid timestamps',async()=>{
 vi.useFakeTimers()
 state.items=[]
 state.schedules[0].nextAt=new Date(Date.now()+600000).toISOString()
 state.rules=[{id:'new',enabled:true}]
 store.begin()
 await vi.advanceTimersByTimeAsync(4000)
 const polls=()=>mocks.invoke.mock.calls.filter(([cmd])=>cmd==='workflow_trigger_poll').length
 expect(polls()).toBe(3)
 await store.enable('new',false)
 await vi.advanceTimersByTimeAsync(5000)
 expect(polls()).toBe(3)
 for(const stamp of ['invalid',new Date(Date.now()-1).toISOString()]){
  state.schedules[0].nextAt=stamp
  await store.saveSchedule(state.schedules[0])
  await vi.advanceTimersByTimeAsync(4000)
 }
 expect(polls()).toBe(7)
})

it('wakes a quiet watcher on change, coalesces bursts and reconciles missed events', async()=>{
 vi.useFakeTimers()
 state.items=[]; state.schedules=[]; state.rules=[{id:'inbox',enabled:true}]
 state.directoryRecheckMs=30000
 const polls=()=>mocks.invoke.mock.calls.filter(([cmd])=>cmd==='workflow_trigger_poll').length
 store.begin(true)
 await vi.advanceTimersByTimeAsync(29000)
 expect(polls()).toBe(1)
 await vi.advanceTimersByTimeAsync(1000)
 expect(polls()).toBe(2)
 store.directoryChanged()
 await vi.advanceTimersByTimeAsync(1500)
 store.directoryChanged()
 await vi.advanceTimersByTimeAsync(500)
 expect(polls()).toBe(3)
 await vi.advanceTimersByTimeAsync(5000)
 expect(polls()).toBe(3)
 await store.enable('inbox',false)
 expect(store.needsPolling).toBe(false)
})
it('keeps the short fallback without a listener or after changes during a scan', async()=>{
 vi.useFakeTimers()
 state.items=[]; state.schedules=[]; state.rules=[{id:'inbox',enabled:true}]
 state.directoryRecheckMs=30000
 const polls=()=>mocks.invoke.mock.calls.filter(([cmd])=>cmd==='workflow_trigger_poll').length
 store.begin(false)
 await vi.advanceTimersByTimeAsync(4000)
 expect(polls()).toBe(3)
 store.dispose()
 await flushPromises()
 const original=mocks.invoke.getMockImplementation()!
 mocks.invoke.mockImplementationOnce(async(...args)=>{store.directoryChanged();return original(...args)})
 store.begin(true)
 await vi.advanceTimersByTimeAsync(5000)
 expect(polls()).toBe(5)
})
it('honours a nearer schedule while the directory is quiet', async()=>{
 vi.useFakeTimers()
 state.items=[];state.rules=[{id:'inbox',enabled:true}]
 state.schedules[0].nextAt=new Date(Date.now()+3000).toISOString()
 state.directoryRecheckMs=30000
 store.begin(true)
 await vi.advanceTimersByTimeAsync(3000)
 expect(mocks.invoke.mock.calls.filter(([cmd])=>cmd==='workflow_trigger_poll')).toHaveLength(2)
})
