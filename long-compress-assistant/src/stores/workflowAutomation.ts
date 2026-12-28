import { defineStore } from 'pinia'
import { computed,ref,shallowReactive,watch } from 'vue'
import { invoke } from '@tauri-apps/api/tauri'
import { useWorkflowStore } from './workflows'
import { matchesSchedule, samePlanSteps } from '@/utils/workflowDelivery'
import { normalizeWorkflowPlan,validateWorkflow,workflowClone } from '@/utils/workflow'
import type { WorkflowRunRequest } from '@/types/workflow'
import { workflowQueueTerminal,type WorkflowDirectoryRule,type WorkflowQueueItem,type WorkflowTriggerState,type WorkflowScheduleRule,type WorkflowSessionCredentials } from '@/types/workflowTrigger'
export const useWorkflowAutomationStore=defineStore('workflow-automation',()=>{
 const workflow=useWorkflowStore(),rules=ref<WorkflowDirectoryRule[]>([]),schedules=ref<WorkflowScheduleRule[]>([]),items=ref<WorkflowQueueItem[]>([]),paused=ref(false),error=ref(''),saving=ref(false),polling=ref(false),closing=ref(false),holds=ref<string[]>([])
 const credentials=shallowReactive(new Map<string,{value:WorkflowSessionCredentials;scope:string}>())
 let initializing:Promise<void>|undefined,pending:Promise<void>|undefined,execution:Promise<void>|undefined
 const started=ref(false),initialized=ref(false)
 // A watch can sleep only after the native watcher is armed, all sources
 // have settled, and the listener was installed before that observation.
 const directoryDeadline=ref(0)
 let receivesChanges=false, notificationRevision=0
 function directoryChanged(){
  notificationRevision++
  directoryDeadline.value=0
 }
 const pollDeadline=computed(()=>{
  if(!initialized.value || items.value.some(item=>item.state==='running'||(!paused.value &&
      ['queued','needs_input'].includes(item.state)
      && (item.trigger==='schedule'
       ? item.explicit||schedules.value.some(rule=>rule.id===item.ruleId&&rule.enabled)
       : rules.value.some(rule=>rule.id===item.ruleId&&rule.enabled))
      && !missingCredentials(item))))return 0
  let next:number|null=rules.value.some(rule=>rule.enabled)?directoryDeadline.value:null
  for(const rule of schedules.value){
   if(!rule.enabled||(rule.kind==='once'&&!rule.nextAt))continue
   const due=Date.parse(rule.nextAt||'')
   if(!Number.isFinite(due))return 0
   next=next===null?due:Math.min(next,due)
  }
  return next
 })
 const needsPolling=computed(()=>pollDeadline.value!==null)
 watch(()=>started.value&&!closing.value?pollDeadline.value:null,(due,_,onCleanup)=>{
  if(due===null)return
  let timer:ReturnType<typeof setTimeout>
  function arm(){
   const wait=Number(due)-Date.now()
   // Preserve the existing scheduled-job heartbeat even alongside a watcher.
   const limit=schedules.value.some(rule=>rule.enabled && rule.nextAt)?20000:30000
   timer=setTimeout(()=>{void tick();arm()},wait>0?Math.min(wait,limit):2000)
  }
  arm()
  onCleanup(()=>clearTimeout(timer))
 })
 const waiting=computed(()=>items.value.filter(item=>!workflowQueueTerminal(item.state)&&item.state!=='running'))
 function accept(state:WorkflowTriggerState, observedRevision?:number){
  const delay=state?.directoryRecheckMs
  directoryDeadline.value=receivesChanges && observedRevision===notificationRevision &&
   typeof delay==='number' && Number.isFinite(delay) && delay>0 ? Date.now()+Math.min(delay,30000) : 0
  rules.value=state?.rules||[]
  schedules.value=state?.schedules||[]
  items.value=state?.items||[]
  paused.value=state?.paused||false
 }
 function hold(key:string,on:boolean){holds.value=[...holds.value.filter(value=>value!==key),...(on?[key]:[])]}
 async function initialize(){if(initialized.value)return;if(initializing)return initializing;initializing=(async()=>{try{accept(await invoke<WorkflowTriggerState>('workflow_trigger_state'));if(rules.value.length||schedules.value.length)await workflow.initialize();initialized.value=true;error.value=''}catch(cause){error.value=String(cause)}finally{initializing=undefined}})();return initializing}
 function credentialKey(item:WorkflowQueueItem){
  if(item.id==='session-'+item.ruleId)return item.ruleId
  // A password entered for this particular queued delivery must remain
  // item-scoped even if the plan list finishes loading before the claim.
  const itemKey='item:'+item.id
  if(credentials.has(itemKey))return itemKey
  if(item.trigger!=='schedule'){
   const rule=rules.value.find(rule=>rule.id===item.ruleId)
   const plan=workflow.plans.find(plan=>plan.id===rule?.planId)
   return rule && plan && plan.id===item.plan.id && rule.outputDirectory===item.outputDirectory && samePlanSteps(item.plan,plan) ? item.ruleId : 'item:'+item.id
  }
  const rule=schedules.value.find(rule=>rule.id===item.ruleId)
  const plan=workflow.plans.find(plan=>plan.id===rule?.planId)
  return rule && matchesSchedule(item,rule,plan) && !item.sourceKey.startsWith('retry:') ? item.ruleId : 'item:'+item.id
 }
 function scope(id:string){
  if(id.startsWith('item:'))return id
  const rule=schedules.value.find(r=>r.id===id) || rules.value.find(r=>r.id===id)
  const plan=workflow.plans.find(p=>p.id===rule?.planId)
  return JSON.stringify([rule?.planId,rule?.outputDirectory,rule&&('paths' in rule?rule.paths:[rule.root,rule.recursive,rule.extensions,rule.mode]),plan?.steps])
 }
 function session(id:string){
  const saved=credentials.get(id)
  if(saved&&saved.scope!==scope(id)){credentials.delete(id);return}
  return saved?.value
 }
 function missingCredentials(item:WorkflowQueueItem){const saved=session(credentialKey(item));return item.plan.steps.some(step=>step.passwordRequired&&!saved?.passwords[step.id])}
 function request(item:WorkflowQueueItem):WorkflowRunRequest{const saved=session(credentialKey(item));return {paths:[...item.paths],outputDirectory:item.outputDirectory,sourcePassword:saved?.sourcePassword||'',sourceEncoding:saved?.sourceEncoding,passwords:{...saved?.passwords}}}
 function sessionFor(ruleId:string){return workflowClone(session(ruleId)||{sourcePassword:'',passwords:{}})}
 function remember(ruleId:string,value:WorkflowSessionCredentials){credentials.set(ruleId,{scope:scope(ruleId),value:workflowClone(value)});error.value='';void tick()}
 function forget(ruleId:string){credentials.delete(ruleId)}
 async function change(command:string,args:Record<string,unknown>){saving.value=true;error.value='';try{accept(await invoke<WorkflowTriggerState>(command,args));initialized.value=true;return true}catch(cause){error.value=String(cause);return false}finally{saving.value=false}}
 const saveRule=(rule:WorkflowDirectoryRule)=>change('workflow_trigger_save',{rule})
 const saveSchedule=(rule:WorkflowScheduleRule)=>change('workflow_schedule_save',{rule})
 async function scheduleAction(id:string,action:string){const ok=await change('workflow_schedule_action',{id,action});if(ok&&action==='delete')credentials.delete(id);return ok}
 const enable=(id:string,enabled:boolean)=>change('workflow_trigger_enabled',{id,enabled})
 async function removeRule(id:string){if(await change('workflow_trigger_delete',{id}))credentials.delete(id)}
 const pause=(value:boolean)=>change('workflow_trigger_pause',{paused:value})
 const action=(id:string,action:string)=>change('workflow_trigger_action',{id,action})
 async function dispatch(item:WorkflowQueueItem){
  const id=crypto.randomUUID();let claimed=false
  try{
   await workflow.startQueued(async()=>{
    if(closing.value||paused.value||holds.value.length)throw Error('暂未派发，队列或确认界面已暂停启动')
    const entry=await invoke<WorkflowQueueItem>('workflow_trigger_claim',{id:item.id,runId:id});claimed=true
    const plan=normalizeWorkflowPlan(entry.plan),runRequest=request(entry)
    validateWorkflow(plan,runRequest.paths,runRequest.outputDirectory,runRequest.passwords)
    return {id,plan,request:runRequest}
   })
   if(claimed){if(workflow.runs.some(run=>run.id===id))accept(await invoke<WorkflowTriggerState>('workflow_trigger_finish'));else accept(await invoke<WorkflowTriggerState>('workflow_trigger_action',{id:item.id,action:'dispatch_failed'}))}
  }catch(cause){
   error.value=String(cause)
   if(claimed)try{accept(await invoke<WorkflowTriggerState>('workflow_trigger_action',{id:item.id,action:'dispatch_failed'}))}catch(errorCause){error.value+='；'+String(errorCause)}
  }
 }
 async function tick(){
  if(pending||closing.value)return pending
  pending=(async()=>{polling.value=true;try{
   await initialize();if(!initialized.value||closing.value||!rules.value.length&&!schedules.value.length)return
   const before=items.value, revision=notificationRevision
   const snapshot=await invoke<WorkflowTriggerState>('workflow_trigger_poll',{busy:workflow.busy})
   if(before!==items.value)return // A newer edit or completion already replaced the snapshot.
   accept(snapshot,revision)
   if(closing.value||execution||workflow.busy||paused.value||saving.value||holds.value.length)return
   const item=[...items.value].reverse().find(item=>['queued','needs_input'].includes(item.state)&&!missingCredentials(item)&&(item.trigger==='schedule'?schedules.value.some(rule=>rule.id===item.ruleId&&(rule.enabled||item.explicit)):rules.value.some(rule=>rule.id===item.ruleId&&rule.enabled)))
   if(item){await workflow.initialize();if(closing.value||holds.value.length||paused.value)return;execution=dispatch(item).finally(()=>{execution=undefined})}
  }catch(cause){directoryDeadline.value=0;error.value=String(cause)}finally{polling.value=false;pending=undefined}})();return pending
 }
 function begin(listening=false){
  if(started.value)return
  receivesChanges=listening
  directoryChanged()
  started.value=true;closing.value=false;void tick()
 }
 function prepareExit(){closing.value=true}
 function resumeAfterExitFailure(){closing.value=false}
 async function flush(){try{await pending;await execution;if(initialized.value&&(rules.value.length||schedules.value.length))accept(await invoke<WorkflowTriggerState>('workflow_trigger_finish'));return true}catch(cause){error.value='自动化队列暂未保存：'+String(cause);return false}}
 function dispose(){started.value=false;closing.value=true;credentials.clear();holds.value=[]}
 return {rules,schedules,saveSchedule,scheduleAction,items,waiting,needsPolling,paused,error,saving,polling,closing,initialize,tick,begin,directoryChanged,dispose,hold,saveRule,enable,removeRule,pause,action,missingCredentials,remember,forget,sessionFor,credentialKey,prepareExit,resumeAfterExitFailure,flush}
})
