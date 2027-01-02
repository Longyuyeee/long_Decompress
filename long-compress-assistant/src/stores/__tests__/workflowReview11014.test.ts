import { beforeEach, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { reactive } from 'vue'
import { workflowTemplate, normalizeWorkflowPlan, validateWorkflow } from '@/utils/workflow'
import WorkflowRunDialog from '@/components/workflows/WorkflowRunDialog.vue'
import WorkflowView from '@/views/WorkflowView.vue'
import { useWorkflowStore } from '../workflows'

const mocks = vi.hoisted(() => ({ open:vi.fn(), invoke:vi.fn() }))
vi.mock('@tauri-apps/api/event',()=>({listen:vi.fn(async()=>()=>{})}))
vi.mock('@tauri-apps/api/tauri',()=>({invoke:mocks.invoke}))
vi.mock('@tauri-apps/api/dialog',()=>({open:mocks.open}))
vi.mock('@/composables/useTauriCommands',()=>({useTauriCommands:()=>({})}))
vi.mock('@/stores/password',()=>({usePasswordStore:()=>({entries:[],isUnlocked:false})}))
const initial={paths:['C:/input'], outputDirectory:'D:/out'}
const stubs={
  Modal:{props:['visible'],template:'<div v-if="visible"><slot/><slot name="footer"/></div>'},
  HelpHint:true,ZipPasswordEncodingField:true,CompressionSettingsPanel:true,
}
const confirm='[data-testid="workflow-run-confirm"]'
beforeEach(()=>{
  setActivePinia(createPinia())
  vi.clearAllMocks()
  mocks.invoke.mockImplementation(async cmd=>{
    if(cmd==='workflow_state')return {plans:[],runs:[]}
    if(cmd==='workflow_begin_directory')throw Error('请选择已存在的输出目录')
  })
})

it('the date template starts unfiltered and reopening an older plan keeps its explicit extensions',()=>{
  const plan=workflowTemplate('dated')
  expect(plan.steps[0].extensions).toBe('')
  plan.steps[0].extensions='txt,md,pdf,docx,xlsx'
  expect(normalizeWorkflowPlan(plan).steps[0].extensions).toBe('txt,md,pdf,docx,xlsx')
})

it('an explicit empty password cannot fall back to the editor value or dispatch work',async()=>{
  const store=useWorkflowStore()
  store.newPlan('empty')
  const step=store.draft.steps[0]
  step.settings.password='temporary'
  step.passwordRequired=true
  expect(()=>validateWorkflow(store.draft,initial.paths,initial.outputDirectory,{})).not.toThrow()
  expect(await store.start({...initial,sourcePassword:'',passwords:{[step.id]:''}})).toBe(false)
  expect(store.error).toContain('输出密码')
  expect(mocks.invoke).not.toHaveBeenCalled()
  expect(store.runs).toHaveLength(0)
})

it('keeps inputs and the edit tab when creation fails, clearing the warning on a new destination',async()=>{
  const view=mount(WorkflowView,{global:{stubs}})
  await flushPromises()
  await view.get('[data-testid="workflow-run-open"]').trigger('click')
  mocks.open.mockResolvedValueOnce(['C:/data.zip'])
  await view.get('[data-testid="workflow-choose-files"]').trigger('click')
  await flushPromises()
  const dest=view.get('[data-testid="workflow-output"]')
  await dest.setValue('D:/missing')
  await view.get(confirm).trigger('click')
  await flushPromises()
  expect(view.get('#workflow-output-error').text()).toContain('已存在的输出目录')
  expect(view.get('.source-list').text()).toContain('C:/data.zip')
  expect(useWorkflowStore().workspace).toBe('edit')
  await dest.setValue('D:/new')
  expect(view.find('#workflow-output-error').exists()).toBe(false)
  view.unmount()
})

it('honours a changed password and never reuses a hidden recovery password after turning off encryption',async()=>{
  const plan=reactive(workflowTemplate('empty'))
  const step=plan.steps[0]
  step.passwordRequired=true
  step.settings.password='initial'
  const view=mount(WorkflowRunDialog,{props:{plan,initial,recovery:true},global:{stubs}})
  await view.get('[data-step-password]').setValue('')
  await view.get(confirm).trigger('click')
  expect(view.emitted('run')).toBeUndefined()
  await view.get('[data-step-password]').setValue('new-value')
  await view.get(confirm).trigger('click')
  expect(view.emitted('run')?.[0][0]).toMatchObject({passwords:{[step.id]:'new-value'}})
  step.settings.password=''
  step.passwordRequired=false
  await flushPromises()
  expect(view.find('[data-step-password]').exists()).toBe(false)
  await view.get(confirm).trigger('click')
  expect(view.emitted('run')?.[1][0]).toMatchObject({passwords:{}})
  step.passwordRequired=true
  await flushPromises()
  expect(view.get<HTMLInputElement>('[data-step-password]').element.value).toBe('')
  view.unmount()
})

it('deduplicates repeated Windows picks, keeps the first spelling, and recovers after a picker failure',async()=>{
  const view=mount(WorkflowRunDialog,{props:{plan:workflowTemplate('empty'),initial},global:{stubs}})
  const choose=view.get('[data-testid="workflow-choose-files"]')
  mocks.open.mockRejectedValueOnce(Error('unavailable'))
  await choose.trigger('click')
  await flushPromises()
  expect(view.get('[role=alert]').text()).toContain('已保留')
  mocks.open.mockResolvedValueOnce(['c:\\INPUT','D:/second','d:/second'])
  await choose.trigger('click')
  await flushPromises()
  expect(view.find('[role=alert]').exists()).toBe(false)
  await view.get(confirm).trigger('click')
  expect(view.emitted('run')?.[0][0]).toMatchObject({paths:['C:/input','D:/second']})
  view.unmount()
})

it('requires the password for a reused input independently of a new output password',async()=>{
  const view=mount(WorkflowRunDialog,{props:{plan:workflowTemplate('repack'),initial,recovery:true,
    inputCredential:{visible:true,required:true,label:'上一步密码'}},global:{stubs}})
  await view.get(confirm).trigger('click')
  expect(view.emitted('run')).toBeUndefined()
  await view.get('[data-testid="workflow-source-password"]').setValue('input')
  await view.get(confirm).trigger('click')
  expect(view.emitted('run')?.[0][0]).toMatchObject({sourcePassword:'input'})
  view.unmount()
})
