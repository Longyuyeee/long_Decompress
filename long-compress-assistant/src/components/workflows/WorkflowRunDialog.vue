<script setup lang="ts">
import { computed,nextTick,onUnmounted,ref,watch } from 'vue'
import { open } from '@tauri-apps/api/dialog'
import HelpHint from '@/components/ui/HelpHint.vue'
import Modal from '@/components/ui/Modal.vue'
import { scopeMatches } from '@/utils/vaultScope'
import ZipPasswordEncodingField from '@/components/ui/ZipPasswordEncodingField.vue'
import { usePasswordStore,type PasswordEntry } from '@/stores/password'
import { workflowKinds,type WorkflowPlan,type WorkflowRunRequest,type WorkflowProofProgress,type WorkflowReuseIssue } from '@/types/workflow'
import { effectiveFormatForPassword } from '@/utils/compressionFormat'
import { formatFileSize } from '@/utils'
import type { ZipPasswordEncoding } from '@/types/zipPassword'
const props=withDefaults(defineProps<{
  plan:WorkflowPlan;queued?:boolean;error?:string;initial?:Partial<WorkflowRunRequest>;startIndex?:number;recovery?:boolean;busy?:boolean;phase?:string;progress?:WorkflowProofProgress;issue?:WorkflowReuseIssue;
  inputCredential?:{visible:boolean;required:boolean;label:string;encoding?:ZipPasswordEncoding}
}>(),{startIndex:0})
const emit=defineEmits<{close:[];run:[request:WorkflowRunRequest];sources:[paths:string[]];stop:[];earlier:[index:number]}>()
const paths=ref<string[]>([...(props.initial?.paths||[])]),output=ref(props.initial?.outputDirectory||''),sourcePassword=ref(props.queued?props.initial?.sourcePassword||'':''),sourceEncoding=ref<ZipPasswordEncoding|undefined>(props.initial?.sourceEncoding)
const passwords=ref<Record<string,string>>(Object.fromEntries(props.plan.steps.map(step=>[step.id,(props.queued?props.initial?.passwords?.[step.id]:'')||step.settings.password||'']))),picker=ref(''),vaultQuery=ref(''),vaultError=ref(''),picking=ref(false)
const vault=usePasswordStore(),entries=computed(()=>vault.entries.filter(entry=>`${entry.name} ${entry.tags.join(' ')}`.includes(vaultQuery.value)))
const archiveFirst=computed(()=>['extract','convert'].includes(props.plan.steps[0]?.kind))
const showSourceCredential=computed(()=>props.inputCredential?props.inputCredential.visible:['extract','convert'].includes(props.plan.steps.find(step=>step.kind!=='filter')?.kind||''))
const credentialLabel=computed(()=>props.inputCredential?.label||'原始来源密码（可留空）')
const outputSteps=computed(()=>props.plan.steps.slice(props.startIndex).filter(step=>['compress','convert'].includes(step.kind)&&(step.passwordRequired||!!step.settings.password)))
watch(paths,value=>emit('sources',[...value]),{deep:true,immediate:true})
watch(()=>props.inputCredential?.encoding,value=>{sourceEncoding.value=value})
watch(()=>props.inputCredential?.label,()=>{sourcePassword.value=''})
const grid=ref<HTMLFieldSetElement>()
const destination=ref<HTMLInputElement>()
const pickerError=ref('')
const outputEdited=ref(false)
const destinationFailure=computed(()=>!props.queued && /输出目录|运行目录|保存位置/.test(props.error||''))
const outputError=computed(()=>destinationFailure.value && !outputEdited.value ? props.error : '')
const needsPassword=computed(()=>!!(props.inputCredential?.required&&!sourcePassword.value) ||
  outputSteps.value.some(step=>!passwords.value[step.id]))
watch(output,()=>{outputEdited.value=true})
watch(()=>props.error,()=>{outputEdited.value=false})
watch(()=>[props.busy,props.error],async()=>{
  if(props.busy||!props.error)return
  await nextTick()
  const target=outputError.value?destination.value:grid.value?.parentElement?.querySelector<HTMLElement>('[role=alert]')
  target?.focus({preventScroll:true})
  target?.scrollIntoView?.({block:'center'})
},{flush:'post'})
// Only the recovery editor and this dialog are open at the same time.
// Unchecking encryption discards any password previously typed for that step.
watch(()=>props.plan.steps.map(step=>[step.id,step.passwordRequired,step.settings.password] as const),(next,prev)=>{
  if(!props.recovery)return
  next.forEach(([id,required,password],i)=>{
    if(!required||prev[i]?.[2]!==password)passwords.value[id]=required?password||'':''
  })
})
const takeQueuedSelection=()=>import.meta.env.VITE_DESKTOP_E2E==='1'?window.__LONG_DECOMPRESS_DESKTOP_E2E__?.takeDesktopDialogSelection():undefined
async function choose(directory:boolean,isOutput=false){
  if(props.busy||picking.value)return
  picking.value=true
  pickerError.value=''
  try{
    const supplied=takeQueuedSelection()
    const value=supplied===undefined?await open({directory,multiple:!isOutput&&!directory,title:isOutput?'选择本次保存位置':'选择工作流来源'}):supplied
    if(!value)return
    if(isOutput&&typeof value==='string'){output.value=value;return}
    const all=[...paths.value,...(Array.isArray(value)?value:[value])]
    const distinct=new Map<string,string>()
    for(const path of all){
      const key=path.replaceAll('\\','/').replace(/[/]+$/,'').toLowerCase()
      if(!distinct.has(key))distinct.set(key,path)
    }
    paths.value=[...distinct.values()]
  }catch(cause){pickerError.value='无法打开选择窗口，当前选择已保留。'+String(cause)}
  finally{picking.value=false}
}
const recommended = computed(() => new Set(entries.value.filter(entry =>
  scopeMatches(entry, paths.value, paths.value.length > 1, props.plan.name)).map(entry => entry.id)))
async function openVault(target:string){picker.value=target;vaultError.value='';await vault.checkUnlockStatus()}
async function choosePassword(entry:PasswordEntry){try{const value=await vault.usePassword(entry.id)||entry.password;if(picker.value==='source')sourcePassword.value=value;else passwords.value[picker.value]=value;picker.value=''}catch(error){vaultError.value=String(error)}}
function submit(){
  if(props.busy||picking.value||!paths.value.length||!output.value.trim())return
  if(needsPassword.value){
    const field=grid.value?.querySelector<HTMLInputElement>('input[required]:invalid')
    field?.focus({preventScroll:true})
    field?.scrollIntoView?.({block:'center'})
    return
  }
  const activePasswords=Object.fromEntries(outputSteps.value.map(step=>[step.id,passwords.value[step.id]||'']))
  emit('run',{paths:[...paths.value],outputDirectory:output.value.trim(),
    sourcePassword:showSourceCredential.value?sourcePassword.value:'',sourceEncoding:showSourceCredential.value?sourceEncoding.value:undefined,passwords:activePasswords})
}
onUnmounted(()=>{sourcePassword.value='';passwords.value={}})
</script>
<template>
  <Modal :visible="true" :title="queued?'自动化规则的本次会话密码':recovery?'继续上次运行':'运行工作流'" icon="pi pi-play" size="xl" :show-footer="true" :show-close-button="!busy" :close-on-backdrop="!busy" :close-on-escape="!busy" @update:visible="!busy&&emit('close')">
    <slot name="before" />
    <fieldset ref="grid" :disabled="busy" class="workflow-run-grid" :class="{'one-column':recovery&&!showSourceCredential&&!outputSteps.length}" data-testid="workflow-run-dialog">
      <section class="run-card">
        <div class="actions">
          <h3>{{ queued?'队列来源':recovery?'原始来源':'来源' }} · {{ paths.length }}</h3>
          <HelpHint label="来源说明">{{ queued?'使用排队时的来源和保存位置。':archiveFirst?'选择压缩包或任意分卷，同组分卷只处理一次。':'选择文件或文件夹，保留原文件。' }}{{ recovery&&!queued?'更换来源后将从第 1 步重新处理。':'' }}</HelpHint>
          <template v-if="!queued">
            <button class="control" data-testid="workflow-choose-files" :disabled="picking||busy" @click="choose(false)">选文件</button>
            <button v-if="!archiveFirst" class="control" data-testid="workflow-choose-folder" :disabled="picking||busy" @click="choose(true)">选文件夹</button>
            <button v-if="paths.length" class="clear" data-testid="workflow-clear-sources" :disabled="picking||busy" @click="paths=[]">清空</button>
          </template>
        </div>
        <div v-if="paths.length" class="source-list custom-scrollbar">
          <div v-for="path in paths" :key="path" class="source-path">
            <span :title="path">{{ path }}</span>
            <button v-if="!queued" :aria-label="'移除 '+path" @click="paths=paths.filter(item=>item!==path)"><i class="pi pi-times"/></button>
          </div>
        </div>
        <p v-if="pickerError" role="alert" class="error">{{ pickerError }}</p>
        <div class="destination">
          <label class="field" for="workflow-destination">保存位置</label>
          <span v-if="!queued" class="note">每次新建文件夹</span>
        </div>
        <div class="target-path">
          <p v-if="queued" class="readonly-output" data-testid="workflow-queued-output">{{ output }}</p>
          <template v-else>
            <input id="workflow-destination" ref="destination" v-model="output" class="control flex-1 min-w-0" data-testid="workflow-output" placeholder="选择已有文件夹"
              :aria-invalid="!!outputError" :aria-describedby="outputError?'workflow-output-error':undefined">
            <button class="control shrink-0" data-testid="workflow-choose-output" :disabled="picking||busy" @click="choose(true,true)">选择</button>
          </template>
        </div>
        <p v-if="outputError" id="workflow-output-error" class="error" role="alert">{{ outputError }}</p>
      </section>
      <section v-if="!recovery||showSourceCredential||outputSteps.length" class="run-card">
        <h3 class="break-all">{{ recovery?'本次读取与输出密码':plan.name }}</h3>
        <ol v-if="!recovery" class="step-preview-list"><li v-for="(step,index) in plan.steps" :key="step.id" class="step-preview"><span class="step-number">{{ index+1 }}</span><div class="min-w-0"><strong class="break-all">{{ step.name }}</strong><p v-if="step.kind==='filter'" class="note">{{ step.extensions.trim()?'仅保留 '+step.extensions:'全部文件' }}</p><p v-else-if="['compress','convert'].includes(step.kind)" class="note break-all">{{ workflowKinds[step.kind].label }} · {{ step.settings.filename||'{name}-{date}' }}.{{ effectiveFormatForPassword(step.settings.format,passwords[step.id]||(step.passwordRequired?'required':'')) }}</p><p v-else class="note">{{ workflowKinds[step.kind].label }} · {{ index?'上一步的文件':'本次选择的来源' }}</p></div></li></ol>
        <div v-if="showSourceCredential" class="mt-4 space-y-3">
          <label class="field">{{ credentialLabel }}<span v-if="inputCredential?.required" class="text-primary ml-1">必填</span><div class="flex gap-2 mt-2 min-w-0"><input v-model="sourcePassword" :required="!!inputCredential?.required" type="password" autocomplete="off" class="control min-w-0 flex-1" data-testid="workflow-source-password"><button class="control shrink-0" data-testid="workflow-source-vault" @click="openVault('source')">保险箱</button></div></label>
          <ZipPasswordEncodingField v-model="sourceEncoding" label="ZIP / ALZ / EGG 读取编码" :source-path="paths[0]||''" test-id="workflow-source-encoding" />
        </div>
        <div v-for="step in outputSteps" :key="step.id" class="field mt-3">
          <label :for="'workflow-pwd-'+step.id">{{ step.name }} · 输出密码 <span class="required">必填</span></label>
          <div class="target-path">
            <input :id="'workflow-pwd-'+step.id" v-model="passwords[step.id]" type="password" autocomplete="off" required placeholder="输入本次密码" class="control flex-1 min-w-0" :data-step-password="step.id">
            <button class="control shrink-0" @click="openVault(step.id)">保险箱</button>
          </div>
          <p v-if="!passwords[step.id]" class="note">请填写输出密码后再运行。</p>
        </div>
        <p v-if="queued" class="note mt-3">会话密码在退出应用后清除。</p>
      </section>
    </fieldset>
    <div v-if="busy" class="check-progress mt-4" data-testid="workflow-reuse-progress" role="status"><strong><i class="pi pi-spin pi-spinner mr-2"/>{{ phase||(recovery?'正在核对上次结果':'正在准备运行') }}</strong><p v-if="progress" class="note">本次读取 {{ formatFileSize(progress.bytes) }} · {{ progress.files }} 个文件<span v-if="progress.path" class="block break-all">{{ progress.path }}</span></p></div>
    <p v-if="error && !destinationFailure" class="error mt-3" role="alert" tabindex="-1">{{ error }}</p>
    <button v-if="issue&&!busy" class="control mt-3" data-testid="workflow-reuse-earlier" @click="emit('earlier',issue.index)">从第 {{ issue.index+1 }} 步重新处理</button>
    <template #footer><button v-if="busy" class="control" data-testid="workflow-check-stop" @click="emit('stop')">{{ recovery?'停止核对':'停止' }}</button><template v-else><button class="control" @click="emit('close')">返回</button><button class="control primary" data-testid="workflow-run-confirm" :disabled="picking||!paths.length||!output.trim()" @click="submit"><i class="pi pi-play"/>{{ needsPassword?'填写密码':queued?'保存本次会话密码':recovery?'核对并继续':'开始运行' }}</button></template></template>
  </Modal>
  <Modal :visible="!!picker" title="从保险箱选择密码" size="sm" layer="nested" @update:visible="picker=''"><input v-model="vaultQuery" class="control w-full mb-3" placeholder="搜索密码名称或标签"><p v-if="!vault.isUnlocked" class="note">请先到密码保险箱页面解锁。</p><ul v-else class="space-y-2 max-h-64 overflow-auto"><li v-for="entry in entries" :key="entry.id"><button class="control w-full text-left" :data-workflow-vault="entry.name" @click="choosePassword(entry)">{{ recommended.has(entry.id) ? '推荐 · ' : '' }}{{ entry.name }}</button></li></ul><p v-if="vaultError" class="error">{{ vaultError }}</p></Modal>
</template>
<style scoped>
.readonly-output{min-width:0;flex:1;padding:10px 12px;border:1px solid var(--border-subtle);border-radius:10px;background:var(--bg-input);font-size:11px;font-weight:400;line-height:1.8;overflow-wrap:anywhere;user-select:text}.workflow-run-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;min-width:0}.workflow-run-grid.one-column{grid-template-columns:minmax(0,1fr)}.run-card{min-width:0;border:1px solid var(--border-subtle);border-radius:16px;background:var(--bg-card);padding:18px}h3{font-weight:900;font-size:15px}.note{font-size:11px;color:var(--text-muted);line-height:1.9;overflow-wrap:anywhere}.control{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-width:0;border:1px solid var(--border-subtle);border-radius:10px;padding:9px 12px;font-size:12px;background:var(--bg-input)}.control.primary{background:var(--dynamic-accent);color:var(--accent-ink, white)}.control:disabled{opacity:.45}.field{display:block;font-size:12px;font-weight:700}.source-list{max-height:190px;overflow:auto}.source-path{display:flex;gap:8px;padding:10px;border-bottom:1px solid var(--border-subtle);font-size:11px}.source-path span{min-width:0;flex:1;overflow-wrap:anywhere}.actions{display:flex;gap:8px;flex-wrap:wrap}.step-preview{display:flex;gap:10px;font-size:12px;border:1px solid var(--border-subtle);border-radius:12px;padding:12px}.step-number{display:grid;place-items:center;border-radius:9px;width:28px;height:28px;flex-shrink:0;background:var(--bg-input);color:var(--dynamic-accent);font-weight:900}.error{font-size:12px;color:#ef4444;line-height:1.8;overflow-wrap:anywhere}.check-progress{font-size:12px;padding:14px;border:1px solid var(--border-subtle);border-radius:12px;background:var(--bg-input)}@media(max-width:800px){.workflow-run-grid{grid-template-columns:minmax(0,1fr)}.run-card{padding:14px}.source-list{max-height:150px}}

.workflow-run-grid { gap:12px }
.run-card { padding:14px; align-self:start }
.actions { gap:6px }
.actions h3 { font-size:14px }
.actions .control:first-of-type { margin-left:auto }
.clear,.required { font-size:12px; color:var(--work-ink-accent,var(--dynamic-accent)) }
.source-list { margin-top:10px; background:var(--bg-input); border-radius:9px; max-height:min(190px,26vh) }
.source-path { padding:6px 10px; align-items:center; font-size:12px; line-height:1.5 }
.source-path:last-child { border-bottom:none }
.source-path button { min-width:26px; height:26px; flex-shrink:0 }
.control { padding:8px 10px; font-size:13px }
.destination,.target-path { display:flex; gap:8px; align-items:center; min-width:0 }
.destination { margin:14px 0 4px; flex-wrap:wrap }
.target-path input { width:0 }
.target-path input[aria-invalid="true"] { border-color:var(--work-ink-danger,#d97706) }
.note,.error { font-size:12px; line-height:1.55 }
.error { margin-top:6px; font-weight:600; color:var(--text-content) }
.step-preview-list { margin-top:10px; display:grid; gap:8px }
.step-preview { padding:9px; align-items:center; font-size:13px }
.step-number { color:var(--work-ink-accent,var(--dynamic-accent)) }
@media(max-width:800px),(max-height:510px) {
 .workflow-run-grid { gap:8px }
 .run-card { padding:10px }
 .source-list { margin-top:6px; max-height:20vh }
 .source-path { padding:4px 7px }
 .destination { margin-top:8px }
 .control { padding:6px 9px }
 .step-preview-list { margin-top:6px; gap:5px }
 .step-preview { padding:6px 8px }
}
</style>
