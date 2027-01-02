<script setup lang="ts">
import { TOOL_DESCRIPTIONS } from '@/utils/navigation'
import HelpHint from '@/components/ui/HelpHint.vue'
import { computed,  onMounted,onUnmounted, ref,watch,toRef } from 'vue'
import { useWorkflowStore } from '@/stores/workflows'
import { workflowKinds, workflowStatuses, type WorkflowKind, type WorkflowRunRequest,type WorkflowRun,type WorkflowPlan } from '@/types/workflow'
import { workflowStep } from '@/utils/workflow'
import type { CompressionOptions } from '@/stores/compression'
import CompressionSettingsPanel from '@/components/compression/CompressionSettingsPanel.vue'
import WorkflowRecoveryDialog from '@/components/workflows/WorkflowRecoveryDialog.vue'
import { useAppStore } from '@/stores/app'
import { workflowParentDirectory } from '@/utils/workflow'
import WorkflowRunDialog from '@/components/workflows/WorkflowRunDialog.vue'
import WorkflowRunDetails from '@/components/workflows/WorkflowRunDetails.vue'
import Modal from '@/components/ui/Modal.vue'
import WorkspaceHeader from '@/components/ui/WorkspaceHeader.vue'
import WorkflowAutomationPanel from '@/components/workflows/WorkflowAutomationPanel.vue'
import { useWorkflowAutomationStore } from '@/stores/workflowAutomation'
const workflow = useWorkflowStore(),automation=useWorkflowAutomationStore()
const tab=toRef(workflow,'workspace'), expanded=ref(''), nextKind=ref<WorkflowKind>('compress'), runVisible=ref(false), deleteId=ref('')
const templatesVisible=ref(false),plansVisible=ref(false)
const recovery=ref<{run:WorkflowRun;from?:number}>(),initialRun=ref<Partial<WorkflowRunRequest>>()
onMounted(()=>workflow.initialize())
watch([runVisible,recovery],()=>automation.hold('workflow-review',runVisible.value||!!recovery.value),{immediate:true})
onUnmounted(()=>automation.hold('workflow-review',false))
async function openQueuedRun(id:string){await workflow.openRun(id);tab.value='runs'}
watch(()=>workflow.selectedRunId,id=>{
  // A failed attempt to create the output folder has no run. Keep the dialog and all input.
  if (id && runVisible.value && workflow.busy) {runVisible.value=false;tab.value='runs'}
  if (recovery.value && id!==recovery.value.run.id) {recovery.value=undefined;tab.value='runs'}
})
function openRecovery(from?:number){if(!workflow.selectedRun||workflow.busy)return;workflow.error='';workflow.resumeIssue=undefined;recovery.value={run:workflow.selectedRun,from}}
function freshLegacy(){const run=workflow.selectedRun,plan=workflow.plans.find(plan=>plan.id===run?.planId);if(!run||!plan||workflow.busy)return;requestSwitch(()=>{workflow.choosePlan(plan.id);initialRun.value={paths:[...run.inputs],outputDirectory:workflowParentDirectory(run.directory)};runVisible.value=true})}
async function resume(plan:WorkflowPlan,request:WorkflowRunRequest,from:number){if(recovery.value)await workflow.resume(recovery.value.run.id,plan,request,from)}
const app = useAppStore()
watch(() => app.language, value => workflow.setTemplateLanguage(value === 'en-US'), { immediate: true })
const tr = (zh:string,en:string) => app.language === 'en-US' ? en : zh
const missingName = computed(() => !workflow.draft.name.trim())
const deletingPlan = computed(() => workflow.plans.find(plan => plan.id === deleteId.value))
function planLabel(plan: WorkflowPlan) {
  const date = new Date(plan.updatedAt)
  const stamp = Number.isFinite(date.getTime()) ? date.toLocaleString(app.language) : ''
  const duplicate = workflow.plans.some(other => other.id !== plan.id && other.name === plan.name)
  return [stamp, duplicate ? '#' + plan.id.slice(-6) : ''].filter(Boolean).join(' · ')
}
const englishSteps = {
  extract: { label: 'Extract', description: 'Extract each archive and pass its output folder to the next step.' },
  filter: { label: 'Filter', description: 'Choose files by extension. Extract archives first.' },
  compress: { label: 'Compress', description: 'Pack the files from the previous step into an archive.' },
  convert: { label: 'Convert', description: 'Convert each archive and pass it to the next step.' },
}
const stepLabel = (kind: WorkflowKind) => app.language === 'en-US' ? englishSteps[kind] : workflowKinds[kind]
const pendingSwitch = ref<() => void>()
const switchFailed = ref(false)
function requestSwitch(action: () => void) {
  if (workflow.busy || workflow.saving || workflow.loading) return
  templatesVisible.value = plansVisible.value = false
  if (!workflow.dirty && !workflow.hasTemporaryPassword) return action()
  switchFailed.value = false
  pendingSwitch.value = action
}
async function finishSwitch(save: boolean) {
  if (workflow.saving || !pendingSwitch.value) return
  if (save && (!await workflow.savePlan() || workflow.dirty)) {
    switchFailed.value = true
    return
  }
  pendingSwitch.value?.()
  pendingSwitch.value = undefined
}
function template(kind:'repack'|'dated'|'empty') {
  requestSwitch(() => { workflow.newPlan(kind); expanded.value=''; tab.value='edit' })
}
function choose(id:string) {
  requestSwitch(() => { workflow.choosePlan(id); expanded.value=''; tab.value='edit' })
}
function addStep(){if(workflow.draft.steps.length>=8)return;const step=workflowStep(nextKind.value, app.language === 'en-US');workflow.draft.steps.push(step);expanded.value=step.id}
function move(index:number,delta:number){const steps=workflow.draft.steps;[steps[index],steps[index+delta]]=[steps[index+delta],steps[index]]}
function updateSettings(index:number,value:CompressionOptions){const step=workflow.draft.steps[index];step.settings={...value,deleteAfter:false,fastPack:false};if(value.password)step.passwordRequired=true}
function run(request:WorkflowRunRequest){return workflow.start(request)}
function startReview(){
  workflow.error=''
  initialRun.value=undefined
  runVisible.value=true
}
</script>
<template>
  <div class="module-page workflow-page custom-scrollbar" data-testid="workflow-page">
    <WorkspaceHeader :title="tr('工作流中心','Workflows')" :description="TOOL_DESCRIPTIONS.Workflows" icon="pi pi-sitemap">
      <button class="control" data-testid="workflow-plans-open" @click="plansVisible=true"><i class="pi pi-folder-open"/>{{ tr('我的方案','My plans') }}<span class="module-count">{{ workflow.plans.length }}</span></button>
      <button class="control primary" data-testid="workflow-new-open" :disabled="workflow.busy" @click="templatesVisible=true"><i class="pi pi-plus"/>{{ tr('新建方案','New plan') }}</button>
    <template #navigation><nav class="module-tabs" :aria-label="tr('工作流视图','Workflow views')">
      <button :class="{active:tab==='edit'}" :aria-pressed="tab==='edit'" data-testid="workflow-edit-tab" @click="tab='edit'"><i class="pi pi-sitemap"/>{{ tr('方案步骤','Steps') }}</button>
      <button :class="{active:tab==='runs'}" :aria-pressed="tab==='runs'" data-testid="workflow-runs-tab" @click="tab='runs'"><i class="pi pi-history"/>{{ tr('运行与结果','Results') }}<span v-if="workflow.runs.length" class="module-count">{{ workflow.runs.length }}</span></button>
      <button :class="{active:tab==='directory'}" :aria-pressed="tab==='directory'" data-testid="workflow-directory-tab" @click="tab='directory'"><i class="pi pi-bolt"/>{{ tr('自动化与队列','Automation & queue') }}</button>
    </nav></template></WorkspaceHeader>

    <div v-if="workflow.busy" class="running-banner"><div class="min-w-0"><strong><i class="pi pi-spin pi-spinner mr-2"/>{{ workflow.stopRequested?tr('正在停止当前处理…','Stopping…'):workflow.phase||tr('工作流正在运行','Workflow running') }}</strong><p class="muted">{{ tr('切换页面会继续处理，结果和日志保留在这里。','Work continues when you switch pages.') }}<span v-if="workflow.proofProgress"> {{ tr('已读取','Read') }} {{ Math.round(workflow.proofProgress.bytes/1048576*10)/10 }} MiB · {{ workflow.proofProgress.files }} {{ tr('个文件','files') }}</span></p></div><button class="control" data-testid="workflow-stop" :disabled="workflow.stopRequested" @click="workflow.stop()">{{ tr('停止本次运行','Stop run') }}</button></div>
    <WorkflowAutomationPanel v-if="tab==='directory'" @open="openQueuedRun"/>
    <div v-else class="workspace"><main class="panel min-w-0">
        <div v-if="tab==='edit'" class="space-y-5"><div class="editor-heading"><label class="field flex-1 min-w-0">{{ tr('方案名称','Plan name') }}<input v-model="workflow.draft.name" maxlength="60" class="control w-full mt-2" data-testid="workflow-plan-name" :aria-invalid="missingName" :aria-describedby="missingName ? 'plan-name-error' : undefined" :disabled="workflow.busy" :placeholder="tr('给这套流程起个名字','Name this plan')"><small v-if="missingName" id="plan-name-error" role="alert" class="block mt-1 text-red-600 dark:text-red-400">{{ tr('请输入方案名称','Enter a plan name') }}</small></label><div class="actions"><button class="control" data-testid="workflow-copy" :disabled="workflow.busy" @click="workflow.copyPlan()">{{ tr('复制','Copy') }}</button><button class="control" data-testid="workflow-save" :disabled="missingName || workflow.busy || workflow.saving" @click="workflow.savePlan()"><i class="pi pi-save"/>{{ workflow.saving?tr('保存中…','Saving…'):tr('保存方案','Save plan') }}</button><button class="control primary" data-testid="workflow-run-open" :disabled="missingName || workflow.busy || !workflow.draft.steps.length" @click="startReview"><i class="pi pi-play"/>{{ tr('运行','Run') }}</button></div></div>
        <article v-for="(step,index) in workflow.draft.steps" :key="step.id" class="editor-step"><div class="step-top"><button class="step-toggle" :data-workflow-step="index" :aria-expanded="expanded===step.id" @click="expanded=expanded===step.id?'':step.id"><span class="step-number">{{ index+1 }}</span><i :class="['pi',workflowKinds[step.kind].icon]"/><span class="min-w-0 text-left flex-1"><strong>{{ step.name }}</strong><small v-if="step.kind==='filter'">{{ step.extensions.trim() ? tr('仅保留 ','Only ')+step.extensions : tr('全部文件','All files') }}</small>
          <small v-else-if="step.kind==='compress'||step.kind==='convert'">{{ stepLabel(step.kind).label }} · {{ step.settings.format.toUpperCase() }}{{ step.passwordRequired ? tr(' · 加密',' · Encrypted') : '' }}</small>
          <small v-else>{{ stepLabel(step.kind).label }} · {{ index?tr('使用上一步的文件','Previous output'):tr('使用本次选择的文件','Selected files') }}</small></span><i :class="expanded===step.id?'pi pi-chevron-up':'pi pi-chevron-down'"/></button><div class="step-tools"><button class="icon-button" :disabled="workflow.busy || index===0" :aria-label="tr('上移步骤','Move up')" @click="move(index,-1)"><i class="pi pi-arrow-up"/></button><button class="icon-button" :disabled="workflow.busy || index===workflow.draft.steps.length-1" :aria-label="tr('下移步骤','Move down')" @click="move(index,1)"><i class="pi pi-arrow-down"/></button><button class="icon-button" :disabled="workflow.busy" :aria-label="tr('移除步骤','Remove step')" @click="workflow.draft.steps.splice(index,1)"><i class="pi pi-times"/></button></div></div>
          <fieldset v-if="expanded===step.id" class="step-content space-y-4" :disabled="workflow.busy"><label class="field">{{ tr('步骤名称','Step name') }}<input v-model="step.name" maxlength="60" class="control w-full mt-2" :data-workflow-step-name="index"></label><HelpHint :label="stepLabel(step.kind).label+tr('说明',' help')">{{ stepLabel(step.kind).description }}</HelpHint><label v-if="step.kind==='filter'" class="field">{{ tr('保留的扩展名','Keep extensions') }}<input v-model="step.extensions" class="control w-full mt-2" data-testid="workflow-extensions" :placeholder="tr('例如 txt,md,pdf；留空选择全部文件','txt,md,pdf or leave blank for all')"><span class="muted block mt-2">{{ tr('读取目录及子目录，筛选后直接交给下一步，不移动原文件。','Filter files in this folder and subfolders without moving originals.') }}</span></label><p v-else-if="step.kind==='extract'" class="muted callout">{{ tr('来源密码和编码在运行时统一填写。每份归档解压到本次独立目录；后续打包会使用实际解压内容。','Enter passwords and encoding at run time. Each archive gets its own output folder.') }}</p><template v-else><label class="password-choice"><input v-model="step.passwordRequired" type="checkbox" :data-workflow-require-password="index" @change="!step.passwordRequired && (step.settings.password='')">{{ tr('每次运行时提供输出密码','Ask for output password on each run') }}</label><p class="muted">{{ tr('文件名变量','Name variables') }}　<code>{name}</code> {{ tr('来源名','source') }}　<code>{date}</code> {{ tr('日期','date') }}　<code>{time}</code> {{ tr('时间','time') }}　<code>{step}</code> {{ tr('步骤序号','step') }}</p><CompressionSettingsPanel :model-value="step.settings" :show-output-path="false" :allow-delete-after="false" :allow-single-file-formats="false" :allow-regular-file-formats="false" compact @update:model-value="updateSettings(index,$event)" /></template></fieldset>
        </article><div class="add-step"><select v-model="nextKind" class="control" :disabled="workflow.busy"><option v-for="(kind,key) in workflowKinds" :key="key" :value="key">{{ stepLabel(key).label }}</option></select><button class="control" data-testid="workflow-add-step" :disabled="workflow.busy || workflow.draft.steps.length>=8" @click="addStep"><i class="pi pi-plus"/>{{ tr('添加步骤','Add step') }}</button><span class="muted">{{ workflow.draft.steps.length }} / 8</span></div></div>
        <div v-else class="space-y-5"><label v-if="workflow.runs.length" class="field">{{ tr('选择运行记录','Run history') }}<select v-model="workflow.selectedRunId" class="control w-full mt-2" data-testid="workflow-run-selector"><option v-for="record in workflow.runs" :key="record.id" :value="record.id">{{ record.name }} · {{ new Date(record.startedAt).toLocaleString() }} · {{ app.language === 'en-US' ? record.status : workflowStatuses[record.status] }}</option></select></label><WorkflowRunDetails v-if="workflow.selectedRun" :key="workflow.selectedRun.id" :run="workflow.selectedRun" :busy="workflow.busy" :can-restart="workflow.plans.some(plan=>plan.id===workflow.selectedRun?.planId)" @resume="openRecovery" @fresh="freshLegacy" @origin="workflow.openRun($event)"/><div v-else class="empty-state"><i class="pi pi-sitemap"/><h3>{{ tr('从一套小流程开始','No runs yet') }}</h3><p class="muted">{{ tr('选择模板、调整参数后点击运行。','Choose a template, adjust settings and run.') }}</p><button class="control mt-4" @click="tab='edit'">{{ tr('编辑方案','Edit plan') }}</button></div></div>
      </main>
    </div>
    <Modal :visible="!!pendingSwitch" :title="tr('切换工作流前保存修改？','Save changes before switching?')" icon="pi pi-file-edit" size="sm"
      :show-footer="true" :show-close-button="!workflow.saving" :close-on-escape="!workflow.saving" :close-on-backdrop="!workflow.saving"
      @update:visible="pendingSwitch=undefined">
      <p class="break-all text-sm">{{ workflow.draft.name || tr('未命名方案','Untitled workflow') }}</p>
      <p v-if="workflow.hasTemporaryPassword" class="text-sm text-muted">{{ tr('方案不保存密码，切换后需重新输入。','Passwords must be re-entered after switching.') }}</p>
      <p v-if="switchFailed" class="text-sm break-all text-red-600" role="alert">{{ workflow.error || tr('修改尚未保存，请重试。','Changes were not saved. Please retry.') }}</p>
      <template #footer>
        <div class="flex w-full flex-wrap items-center gap-2 text-sm">
          <button data-testid="workflow-discard" class="mr-auto text-red-600" :disabled="workflow.saving" @click="finishSwitch(false)">{{ tr('放弃修改','Discard') }}</button>
          <button data-testid="workflow-stay" class="control" :disabled="workflow.saving" @click="pendingSwitch=undefined">{{ tr('取消','Cancel') }}</button>
          <button data-testid="workflow-save-switch" class="control primary" :disabled="workflow.saving" @click="finishSwitch(true)">{{ tr('保存并继续','Save and continue') }}</button>
        </div>
      </template>
    </Modal>
    <Modal v-model:visible="templatesVisible" :title="tr('新建工作流方案','New workflow')" icon="pi pi-sitemap" size="md">
      <div class="template-list" data-testid="workflow-templates"><button class="template-choice" data-testid="workflow-template-repack" :disabled="workflow.busy" @click="template('repack')"><i class="pi pi-sync"/><span><strong>{{ tr('解压后重新打包','Extract and repack') }}</strong><small>{{ tr('解压 → 压缩，整理下载资料','Unpack downloads and create a new archive') }}</small></span><i class="pi pi-angle-right"/></button><button class="template-choice" data-testid="workflow-template-dated" :disabled="workflow.busy" @click="template('dated')"><i class="pi pi-calendar"/><span><strong>{{ tr('按日期归档','Archive by date') }}</strong><small>{{ tr('默认保留全部文件，可按扩展名筛选','Include all files or filter by extension') }}</small></span><i class="pi pi-angle-right"/></button><button class="template-choice" data-testid="workflow-template-new" :disabled="workflow.busy" @click="template('empty')"><i class="pi pi-plus"/><span><strong>{{ tr('从空白方案开始','Blank plan') }}</strong><small>{{ tr('自己组合步骤，最多 8 个顺序步骤','Combine up to eight steps') }}</small></span><i class="pi pi-angle-right"/></button></div>
    </Modal>
    <Modal v-model:visible="plansVisible" :title="tr('我的工作流方案','My plans')" icon="pi pi-folder-open" size="md">
      <p v-if="workflow.loading" class="muted">{{ tr('正在读取…','Loading…') }}</p><div v-else-if="!workflow.plans.length" class="plans-empty"><i class="pi pi-sitemap"/><p>{{ tr('保存一套方案，下次直接使用。','Save a plan to reuse it later.') }}</p><button class="control primary" :disabled="workflow.busy" @click="plansVisible=false;templatesVisible=true">{{ tr('新建方案','New plan') }}</button></div>
      <ul v-else class="saved-plans" data-testid="workflow-plan-list"><li v-for="plan in workflow.plans" :key="plan.id"><button class="list-item" :class="{selected:workflow.draft.id===plan.id}" :disabled="workflow.busy" :data-workflow-plan="plan.name" @click="choose(plan.id)"><strong>{{ plan.name }}</strong><span>{{ plan.steps.map(step=>stepLabel(step.kind).label).join(' → ') }}</span><span class="muted">{{ planLabel(plan) }}</span></button><button class="icon-button" :disabled="workflow.busy" :aria-label="tr('删除方案 ','Delete plan ')+plan.name+' '+planLabel(plan)" @click="deleteId=plan.id;plansVisible=false"><i class="pi pi-trash"/></button></li></ul>
    </Modal>
    <WorkflowRunDialog v-if="runVisible" :plan="workflow.draft" :initial="initialRun" :error="workflow.error" :busy="workflow.busy" @stop="workflow.stop()" @close="!workflow.busy && (runVisible=false)" @run="run"/>
    <WorkflowRecoveryDialog v-if="recovery" :key="recovery.run.id+String(recovery.from)" :run="recovery.run" :from="recovery.from" :busy="workflow.busy" :phase="workflow.phase" :progress="workflow.proofProgress" :error="workflow.error" :issue="workflow.resumeIssue" @run="resume" @close="!workflow.busy&&(recovery=undefined)" @stop="workflow.stop()"/>
    <Modal :visible="!!deleteId" :title="tr('删除这套方案？','Delete this plan?')" size="sm" :show-footer="true" @update:visible="deleteId=''"><div v-if="deletingPlan" class="break-all mb-3"><strong>{{ deletingPlan.name }}</strong><p class="muted">{{ planLabel(deletingPlan) }} · {{ deletingPlan.steps.length }} {{ tr('步','steps') }}</p></div><p class="muted">{{ deleteId===workflow.draft.id && (workflow.dirty || workflow.hasTemporaryPassword) ? tr('当前方案及未保存的修改都将删除。','The current plan and unsaved changes will be deleted.') : tr('已有运行记录和文件仍然保留。','Run history and files will be kept.') }}</p><template #footer><button class="control" @click="deleteId=''">{{ tr('返回','Back') }}</button><button class="control" @click="workflow.deletePlan(deleteId);deleteId=''">{{ tr('删除方案','Delete plan') }}</button></template></Modal>
  </div>
</template>
<style scoped>
.workflow-page{height:100%;overflow-y:auto;overflow-x:hidden;width:100%;margin:0 auto;padding:20px 24px;min-width:0;color:var(--text-content)}h2{font-size:13px;font-weight:900}.muted{font-size:clamp(12px,.76rem,18px);line-height:1.9;color:var(--text-muted);overflow-wrap:anywhere}.actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.control{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-width:0;border:1px solid var(--border-subtle);border-radius:10px;padding:9px 12px;font-size:12px;background:var(--bg-input);color:var(--text-content);transition:background .15s}.control:hover{border-color:var(--dynamic-accent)}.control.primary{background:var(--dynamic-accent);color:var(--accent-ink, white)}.control:disabled,.icon-button:disabled,.quiet:disabled{opacity:.4;cursor:default}.workspace{min-width:0}.panel{border:1px solid var(--border-subtle);border-radius:16px;padding:20px;background:var(--bg-card)}.list-item{display:block;width:100%;text-align:left;padding:13px 12px;border-radius:11px;border:1px solid transparent;min-width:0}.list-item.selected{border-color:color-mix(in srgb,var(--dynamic-accent) 45%,transparent);background:color-mix(in srgb,var(--dynamic-accent) 7%,transparent)}.list-item:hover{background:var(--bg-input)}.list-item strong{display:block;font-size:12px;font-weight:800;overflow-wrap:anywhere}.list-item span{display:block;font-size:clamp(12px,.74rem,17px);color:var(--text-muted);line-height:1.8;margin-top:4px;overflow-wrap:anywhere}.editor-heading{display:flex;gap:16px;align-items:flex-end;flex-wrap:wrap}.field{display:block;font-size:12px;font-weight:700}.editor-step{border:1px solid var(--border-subtle);border-radius:14px;background:var(--bg-input);min-width:0}.step-top{display:flex;align-items:center;gap:8px;padding-right:10px}.step-toggle{display:flex;align-items:center;gap:12px;min-width:0;flex:1;padding:16px}.step-toggle strong{display:block;font-size:13px;overflow-wrap:anywhere}.step-toggle small{display:block;color:var(--text-muted);font-size:clamp(12px,.74rem,17px);margin-top:5px}.step-number{display:grid;place-items:center;width:30px;height:30px;border-radius:10px;background:var(--bg-card);color:var(--work-ink-accent, var(--dynamic-accent));font-weight:900;flex-shrink:0}.step-tools{display:flex;flex-shrink:0}.icon-button{width:28px;height:32px;border-radius:8px;color:var(--text-muted);font-size:clamp(12px,.76rem,18px)}.icon-button:hover{background:var(--bg-card)}.step-content{padding:0 18px 18px;min-width:0}.password-choice{display:flex;align-items:center;gap:8px;font-size:12px}.callout{padding:12px;border-radius:10px;border:1px solid var(--border-subtle)}.add-step{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.running-banner{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 20px;border:1px solid var(--dynamic-accent);border-radius:16px;background:var(--bg-card);margin-bottom:20px;font-size:13px}.failure{color:#ef4444}.empty-state{text-align:center;padding:70px 20px}.empty-state>i{font-size:34px;color:var(--work-ink-accent, var(--dynamic-accent))}.empty-state h3{font-size:18px;font-weight:900;margin:20px 0 10px}.control:focus-visible,.icon-button:focus-visible,.step-toggle:focus-visible,.list-item:focus-visible{outline:2px solid var(--dynamic-accent);outline-offset:2px} .template-list{display:grid;gap:10px}.template-choice{display:flex;align-items:center;gap:14px;min-width:0;width:100%;padding:16px;border:1px solid var(--border-subtle);border-radius:13px;background:var(--bg-input);text-align:left;transition:border-color .16s,background .16s}.template-choice:hover:enabled{border-color:var(--dynamic-accent);background:color-mix(in srgb,var(--dynamic-accent) 5%,var(--bg-input))}.template-choice>i:first-child{display:grid;place-items:center;width:36px;height:36px;border-radius:11px;color:var(--work-ink-accent, var(--dynamic-accent));background:var(--bg-card);flex-shrink:0}.template-choice>i:last-child{margin-left:auto;color:var(--text-muted)}.template-choice strong{display:block;font-size:13px;font-weight:800}.template-choice small{display:block;font-size:clamp(12px,.76rem,18px);color:var(--text-muted);line-height:1.8;margin-top:5px}.template-choice:disabled{opacity:.4}.saved-plans{display:grid;gap:8px}.saved-plans li{display:flex;align-items:center;gap:6px}.saved-plans .list-item{flex:1}.saved-plans .icon-button{flex-shrink:0}.plans-empty{text-align:center;display:grid;justify-items:center;gap:16px;padding:20px;font-size:12px;color:var(--text-muted)}.plans-empty>i{font-size:28px;color:var(--work-ink-accent, var(--dynamic-accent))}
@container module (max-width:640px){.panel{padding:14px}.step-top{flex-wrap:wrap;padding-right:0}.step-tools{padding:0 10px 10px;margin-left:auto}.step-toggle{padding:12px;gap:8px}.step-content{padding:0 12px 14px}.running-banner{flex-wrap:wrap}}
@container module (max-width:520px){.editor-heading{display:block}.editor-heading>.actions{margin-top:12px}}
@media(max-width:800px){.workflow-page{padding:16px}.panel{border-radius:14px}.control{font-size:clamp(12px,.76rem,18px)}}

.step-toggle small { overflow-wrap:anywhere }
@media(max-width:800px) {
 .workflow-page :deep(.workspace-heading) { gap:5px; margin-bottom:6px }
 .workflow-page :deep(.workspace-heading-actions) { gap:6px }
 .workflow-page :deep(.workspace-heading-actions .control),.workflow-page .editor-heading .control {
   min-height:32px; height:auto; padding:5px 8px; font-size:12px; gap:5px
 }
 .workflow-page .panel { padding:9px }
 .workflow-page .editor-heading { display:flex; flex-wrap:wrap; gap:6px; align-items:flex-end }
 .workflow-page .editor-heading>.field { min-width:104px; font-size:12px }
 .workflow-page .editor-heading>.field input { margin-top:4px; width:100% }
 .workflow-page .editor-heading>.actions { margin:0; gap:5px }
 .workflow-page .editor-heading .actions i { display:none }
 .workflow-page .editor-step,.workflow-page .add-step { margin-top:7px }
 .workflow-page .step-top { flex-wrap:nowrap; gap:4px }
 .workflow-page .step-toggle { padding:7px 8px; gap:6px }
 .workflow-page .step-toggle small { margin-top:1px; font-size:12px }
 .workflow-page .step-toggle>i:first-of-type { display:none }
 .workflow-page .step-tools { padding:0 5px 0 0 }
 .workflow-page .step-number { width:24px; height:24px; font-size:12px }
 .workflow-page .step-tools button { width:26px; font-size:13px }
}
</style>
