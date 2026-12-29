import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { invoke } from '@tauri-apps/api/tauri'
import { useTaskStore, type ConflictInfo } from '@/stores/task'
import { reviewRows, validateReview } from '@/utils/conflictReview'
import ConflictResolutionModal from '../ConflictResolutionModal.vue'

vi.mock('@tauri-apps/api/tauri', () => ({ invoke: vi.fn(async () => undefined) }))
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn(async () => vi.fn()) }))
const comparisons = () => vi.mocked(invoke).mock.calls.filter(([cmd]) => cmd === 'compare_extraction_conflict')
const conflict = (path: string, extra: Partial<ConflictInfo> = {}): ConflictInfo => ({
  taskId:'a', fileName:path.split('/').pop()!, sourcePath:'C:/project.zip',
  destPath:'D:/out/' + path, outputDirectory:'D:/out', sourceSize:3, destSize:3,
  sourceModified:0, destModified:0, ...extra,
})
function setup(...files: ConflictInfo[]) {
  const store = useTaskStore()
  store.addTask({ id:'a', name:'project.zip',type:'decompression',sourceFiles:['C:/project.zip'],outputPath:'D:/out' })
  const task = store.tasks[0]
  task.conflicts = files
  const wrapper = mount(ConflictResolutionModal, {
    props:{ taskId:'a', visible:true },
    global:{ stubs:{ Modal:{ template:'<div><slot /><slot name="footer"/></div>' } } },
  })
  const get = (id:string) => wrapper.get('[data-testid="' + id + '"]')
  return {task,wrapper,get,open:()=>get('conflict-review-open').trigger('click')}
}

describe('review a task before committing', () => {
  beforeEach(() => { setActivePinia(createPinia()); vi.clearAllMocks() })
  it('shows a folder without comparing or replacing it and reveals long paths on demand', async () => {
    const folder = conflict('docs/合同', { destIsDir:true })
    const {wrapper,get,open,task} = setup(folder, conflict('报告/年度合作框架协议甲方已盖章.pdf'))
    expect(wrapper.text()).toContain('已有同名文件夹')
    expect(wrapper.find('[data-testid="conflict-overwrite"]').exists()).toBe(false)
    await open()
    expect(validateReview(task, task.conflicts.map(({destPath}) => ({destPath,action:'overwrite'})))).toBe(false)
    await get('review-row-1').get('.file-info').trigger('click')
    expect(get('review-row-1').text()).toContain(task.conflicts[1].destPath)
    await get('review-check').trigger('click')
    await flushPromises()
    expect(comparisons()).toHaveLength(1)
    wrapper.unmount()
  })
  it('restores only checked facts on reopen, never stale permissions', async () => {
    const {wrapper,get,open} = setup(conflict('a'),conflict('b'))
    await open()
    vi.mocked(invoke).mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    await get('review-check').trigger('click')
    await flushPromises()
    await get('review-group').setValue('overwrite')
    await get('review-cancel').trigger('click')
    vi.mocked(invoke).mockResolvedValueOnce([true,null])
    await open()
    await flushPromises()
    expect(get('review-row-0').text()).toContain('内容相同')
    expect(get('review-row-1').text()).toContain('文件已变化')
    expect(get('review-summary').text()).toContain('保留两份 2')
    expect(comparisons()).toHaveLength(2)
    wrapper.unmount()
  })
  it('retains the single conflict flow and restores it on cancel without sending decisions', async () => {
    const {task,wrapper,get,open} = setup(conflict('one'))
    expect(wrapper.find('[data-testid="conflict-review-open"]').exists()).toBe(false)
    task.conflicts.push(conflict('two'))
    await wrapper.vm.$nextTick()
    await open()
    await get('review-group').setValue('overwrite')
    await get('review-cancel').trigger('click')
    expect(get('conflict-rename').exists()).toBe(true)
    expect(task.conflictSelections).toBeUndefined()
    expect(wrapper.emitted('review')).toBeUndefined()
    expect(wrapper.emitted('resolve')).toBeUndefined()
    await open()
    expect(get('review-summary').text()).toContain('保留两份 2')
    wrapper.unmount()
  })
  it('groups only the filtered rows and confirms all explicit choices across paths', async () => {
    const {task,wrapper,get,open} = setup(conflict('a/report.txt'),conflict('b/report.txt'),conflict('new',{sourceSize:30}))
    await open()
    expect(comparisons()).toHaveLength(0)
    vi.mocked(invoke).mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    await get('review-check').trigger('click')
    await flushPromises()
    expect(comparisons()).toHaveLength(2)
    await get('review-tab-same').trigger('click')
    await get('review-group').setValue('skip')
    await get('review-filter').setValue('different')
    await get('review-row-1').get('select').setValue('overwrite')
    await get('review-overwrites').trigger('click')
    expect(wrapper.findAll('.entry')).toHaveLength(1)
    expect(get('review-row-1').text()).toContain('report.txt')
    expect(get('review-summary').text()).toContain('保留两份 1')
    await get('review-confirm').trigger('click')
    expect(wrapper.emitted('review')).toEqual([[
      task.conflicts.map((file,i)=>({destPath:file.destPath,action:['skip','overwrite','rename'][i]}))
    ]])
    wrapper.unmount()
  })
  it('pins the list while checking, cancels only the active pair and ignores late results', async () => {
    const {wrapper,get,open} = setup(conflict('a'), conflict('b'),conflict('c'))
    await open()
    let finish!: (value:boolean)=>void
    vi.mocked(invoke).mockResolvedValueOnce(true).mockReturnValueOnce(new Promise<boolean>(resolve => {finish=resolve}))
    await get('review-tab-unknown').trigger('click')
    await get('review-check').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('.entry')).toHaveLength(3)
    expect(get('review-confirm').attributes('disabled')).toBeDefined()
    await get('review-tab-same').trigger('click')
    expect(wrapper.findAll('.entry')).toHaveLength(1)
    await get('review-check').trigger('click')
    expect(invoke).toHaveBeenCalledWith('cancel_conflict_comparison',{taskId:'a', requestId:comparisons()[1][1]?.requestId})
    finish(true)
    await flushPromises()
    expect(get('review-tab-same').text()).toContain('1')
    expect(get('review-tab-unknown').text()).toContain('2')
    expect(get('review-confirm').attributes('disabled')).toBeUndefined()
    wrapper.unmount()
  })
  it('blocks overwrites when multiple entries share a destination or an input is protected', async () => {
    const {task,wrapper,get,open} = setup(conflict('a'),conflict('A'),conflict('archive',{protectedInput:true}))
    await open()
    expect(get('review-row-0').get('select').attributes('disabled')).toBeDefined()
    expect(get('review-row-2').get('option[value="overwrite"]').attributes('disabled')).toBeDefined()
    expect(get('review-check').attributes('disabled')).toBeDefined()
    const decisions = reviewRows(task).map(row=>({destPath:row.conflict.destPath, action:row.action}))
    expect(validateReview(task,decisions)).toBe(true)
    expect(validateReview(task,decisions.slice(1))).toBe(false)
    for (const i of [0,2]) {
      decisions[i].action = 'overwrite'
      expect(validateReview(task,decisions)).toBe(false)
      decisions[i].action = 'rename'
    }
    wrapper.unmount()
  })
  it('retains failed comparisons for retry and invalidates a stale overwrite without silently changing it', async () => {
    const {wrapper,get,open} = setup(conflict('a'),conflict('b'))
    await open()
    await get('review-row-0').get('select').setValue('overwrite')
    vi.mocked(invoke).mockRejectedValueOnce('changed').mockRejectedValueOnce('read error')
    await get('review-check').trigger('click')
    await flushPromises()
    expect(get('review-row-0').text()).toContain('文件已变化')
    expect(get('review-confirm').attributes('disabled')).toBeDefined()
    await get('review-row-0').get('select').setValue('rename')
    vi.mocked(invoke).mockResolvedValueOnce(false)
    await get('review-check').trigger('click')
    await flushPromises()
    expect(comparisons()).toHaveLength(3)
    expect(get('review-row-1').text()).toContain('内容不同')
    expect(get('review-confirm').attributes('disabled')).toBeUndefined()
    wrapper.unmount()
  })
  it('discards the old batch when the same task is prompted again after publishing', async () => {
    const { task, wrapper, open, get } = setup(conflict('a'),conflict('b'))
    await open()
    await get('review-group').setValue('overwrite')
    await get('review-confirm').trigger('click')
    await wrapper.setProps({ busy:true })
    task.conflicts = []
    await wrapper.vm.$nextTick()
    task.conflicts.push(conflict('a'),conflict('b'),conflict('late'))
    await wrapper.setProps({ busy:false })
    expect(wrapper.find('[data-testid="conflict-review-open"]').exists()).toBe(true)
    await open()
    expect(wrapper.findAll('.entry')).toHaveLength(3)
    expect(get('review-summary').text()).toContain('保留两份 3')
    wrapper.unmount()
  })

  it('counts items outside the current page, including earlier choices', async () => {
    const {wrapper,get,open,task} = setup(...Array.from({length:81},(_,i)=>conflict('file'+i)))
    const prior = conflict('first',{sourceSize:8})
    task.conflictSelections = [{ conflict:prior,destPath:prior.destPath,action:'skip' }]
    await open()
    expect(wrapper.findAll('.entry')).toHaveLength(80)
    await get('review-tab-unknown').trigger('click')
    await get('review-group').setValue('overwrite')
    expect(get('review-summary').text()).toContain('覆盖 81')
    expect(get('review-summary').text()).toContain('跳过 1')
    await wrapper.get('button[aria-label="下一页"]').trigger('click')
    expect(wrapper.findAll('.entry')).toHaveLength(1)
    expect((get('review-row-81').get('select').element as HTMLSelectElement).value).toBe('overwrite')
    wrapper.unmount()
  })
})
