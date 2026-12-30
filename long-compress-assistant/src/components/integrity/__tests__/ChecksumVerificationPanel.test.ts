import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { useTaskStore } from '@/stores/task'
import { useUIStore } from '@/stores/ui'
import Panel from '../ChecksumVerificationPanel.vue'
import type { ChecksumEntryStatus, ChecksumVerificationReport } from '@/types/checksum'
const mocks=vi.hoisted(()=>({open:vi.fn(),invoke:vi.fn(),copy:vi.fn(),listen:vi.fn()}))
vi.mock('@tauri-apps/api/event',()=>({listen:mocks.listen}))
vi.mock('@tauri-apps/api/dialog',()=>({open:mocks.open}))
vi.mock('@/composables/useTauriCommands',()=>({useTauriCommands:()=>({invoke:mocks.invoke})}))
const result=(statuses:ChecksumEntryStatus[],id='fixed'):ChecksumVerificationReport=>({
  checksumPath:'C:/校验.sha256',manifestId:id,valid:statuses.length>0&&statuses.every(s=>s==='matched'),message:'本次结果',
  entries:statuses.map((status,i)=>({line:i+1,fileName:`资料.zip.00${i+1}`,path:`C:/资料.zip.00${i+1}`,status,algorithm:'sha256',expectedChecksum:'a'.repeat(64),actualChecksum:status==='matched'?'a'.repeat(64):null,reason:`真实原因 ${status}`,checkedAt:status==='not_checked'?null:1000})),
})
const start=async(statuses:ChecksumEntryStatus[])=>{
  mocks.open.mockResolvedValue('C:/校验.sha256');mocks.invoke.mockResolvedValueOnce(result(statuses))
  const wrapper=mount(Panel,{global:{plugins:[createPinia()]}})
  await wrapper.get('[data-testid="checksum-choose"]').trigger('click');await flushPromises();return wrapper
}
beforeEach(()=>{vi.clearAllMocks();mocks.listen.mockResolvedValue(vi.fn());Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:mocks.copy}});mocks.copy.mockResolvedValue(undefined)})
describe('per-file checksum workspace',()=>{
  it('shows distinct causes and opens one inline row with equal digest columns',async()=>{
    const w=await start(['matched','missing','mismatch','unreadable'])
    expect(w.get('[data-testid="checksum-counts"]').text()).toContain('3 待处理')
    await w.findAll('[data-testid="checksum-row"]')[1].trigger('click')
    expect(w.get('[data-testid="checksum-details"]').text()).toContain('C:/资料.zip.002')
    expect(w.findAll('.checksum-digests>div')).toHaveLength(2)
    expect(w.find('[role="dialog"]').exists()).toBe(false);w.unmount()
  })
  it('requests only problem rows and preserves the earlier matched timestamp',async()=>{
    const w=await start(['matched','missing','unreadable'])
    mocks.invoke.mockResolvedValueOnce(result(['not_checked','matched','matched']))
    await w.get('[data-testid="checksum-recheck-problems"]').trigger('click');await flushPromises()
    expect(mocks.invoke).toHaveBeenLastCalledWith('verify_checksum_file',expect.objectContaining({checksumPath:'C:/校验.sha256',entryLines:[2,3],expectedManifestId:'fixed',operationId:expect.any(String)}))
    expect(w.get('[data-testid="checksum-heading"]').text()).toBe('清单项目均匹配')
    expect(useUIStore().notifications[0]?.message).toContain('未重复读取');w.unmount()
  })
  it('uses only checked selections and never promotes other unknown rows',async()=>{
    const w=await start(['missing','missing'])
    await w.findAll('input[type="checkbox"]')[1].setValue(true)
    mocks.invoke.mockResolvedValueOnce(result(['not_checked','matched']))
    await w.get('[data-testid="checksum-recheck-selected"]').trigger('click');await flushPromises()
    expect(mocks.invoke).toHaveBeenLastCalledWith('verify_checksum_file',expect.objectContaining({checksumPath:'C:/校验.sha256',entryLines:[2],expectedManifestId:'fixed',operationId:expect.any(String)}))
    expect(w.get('[data-testid="checksum-heading"]').text()).toBe('还有文件需要处理');w.unmount()
  })
  it('invalidates old matches when a manifest changes instead of merging unchecked rows',async()=>{
    const w=await start(['matched','missing'])
    mocks.invoke.mockResolvedValueOnce(result(['not_checked','matched'],'new manifest'))
    await w.get('[data-testid="checksum-recheck-problems"]').trigger('click');await flushPromises()
    expect(w.get('[data-testid="checksum-heading"]').text()).toBe('还有项目未检查')
    expect(useUIStore().notifications[0]?.message).toContain('旧结果已作废');w.unmount()
  })
  it('invalidates the previous report when switching lists and keeps the workspace on return', async () => {
    const pinia = createPinia()
    const w = mount(Panel, { global: { plugins: [pinia] } })
    w.vm.stage(['C:/校验.sha256', 'D:/校验.sha256'])
    mocks.invoke.mockResolvedValueOnce(result(['matched']))
    await w.vm.verify('C:/校验.sha256')
    expect(w.get('[data-testid="checksum-heading"]').text()).toContain('均匹配')
    await w.get('[data-testid="checksum-staged-path"]').setValue('D:/校验.sha256')
    expect(w.find('[data-testid="checksum-recheck-all"]').exists()).toBe(false)
    mocks.invoke.mockResolvedValueOnce({ ...result(['mismatch']), checksumPath:'D:/校验.sha256' })
    await w.get('[data-testid="checksum-staged-start"]').trigger('click')
    await flushPromises()
    w.unmount()
    const back = mount(Panel, { global: { plugins: [pinia] } })
    expect(back.get('[data-testid="checksum-heading"]').text()).toContain('需要处理')
    expect(back.findAll('option')).toHaveLength(2)
    expect(mocks.invoke).toHaveBeenCalledTimes(2)
    back.unmount()
  })
  it('keeps a manually opened report selectable when Explorer adds a list', async () => {
    const w = await start(['matched'])
    w.vm.stage(['D:/下一份.md5'])
    await w.vm.$nextTick()
    expect(w.findAll('option')).toHaveLength(2)
    expect(w.get<HTMLSelectElement>('[data-testid="checksum-staged-path"]').element.value).toBe('C:/校验.sha256')
    expect(w.get('[data-testid="checksum-heading"]').text()).toContain('均匹配')
    w.unmount()
  })
  it('copies only downloadable problems and hands off diagnosis/queue without starting tasks',async()=>{
    const w=await start(['missing','mismatch','unreadable'])
    await w.get('[data-testid="checksum-copy-pending"]').trigger('click');await flushPromises()
    expect(mocks.copy).toHaveBeenCalledWith('资料.zip.001\n资料.zip.002')
    await w.findAll('[data-testid="checksum-row"]')[1].trigger('click');await w.get('[data-testid="checksum-diagnose"]').trigger('click')
    expect(w.emitted('diagnose')).toEqual([['C:/资料.zip.002']])
    expect(w.find('[data-testid="checksum-go-tasks"]').exists()).toBe(false)
    const tasks = useTaskStore()
    tasks.addTask({ id:'failed', type:'decompression', name:'资料', sourceFiles:['C:/资料.zip.002'], outputPath:'C:/out' })
    tasks.tasks[0].status = 'failed'
    await w.vm.$nextTick()
    await w.get('[data-testid="checksum-go-tasks"]').trigger('click');expect(w.emitted('tasks')).toHaveLength(1)
    expect(mocks.invoke).toHaveBeenCalledTimes(1);w.unmount()
  })
  it('retains old observations after an API failure but never shows a new success',async()=>{
    const w=await start(['matched'])
    mocks.invoke.mockRejectedValueOnce(Error('清单已移动'))
    await w.get('[data-testid="checksum-recheck-all"]').trigger('click');await flushPromises()
    expect(w.get('[data-testid="checksum-heading"]').text()).toBe('本次检查未完成')
    expect(useUIStore().notifications[0]?.message).toContain('上次结果')
    expect(w.get('.checksum-summary').attributes('data-valid')).toBe('false');w.unmount()
  })
})

describe('checksum1522 continuation',()=>{
  it('continues interrupted and unchecked rows only, preserving finished observations',async()=>{
    const w=await start(['matched','interrupted','not_checked','missing'])
    mocks.invoke.mockResolvedValueOnce(result(['not_checked','matched','matched','not_checked']))
    await w.get('[data-testid="checksum-continue"]').trigger('click');await flushPromises()
    expect(mocks.invoke).toHaveBeenLastCalledWith('verify_checksum_file',expect.objectContaining({entryLines:[2,3],expectedManifestId:'fixed'}))
    expect(w.findAll('[data-testid="checksum-entry"]').map(e=>e.attributes('data-status'))).toEqual(['matched','matched','matched','missing']);w.unmount()
  })
  it('does not restore an old match after interrupting a selected recheck',async()=>{
    const w=await start(['matched','matched'])
    await w.findAll('input[type="checkbox"]')[0].setValue(true)
    mocks.invoke.mockResolvedValueOnce({...result(['interrupted','not_checked']),cancelled:true})
    await w.get('[data-testid="checksum-recheck-selected"]').trigger('click');await flushPromises()
    expect(w.findAll('[data-testid="checksum-entry"]').map(e=>e.attributes('data-status'))).toEqual(['interrupted','matched'])
    expect(useUIStore().notifications[0]?.message).toContain('从头读取');w.unmount()
  })
})
