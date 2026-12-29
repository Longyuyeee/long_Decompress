import { beforeEach, describe, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/tauri'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ConflictResolutionModal from '../ConflictResolutionModal.vue'
import { useTaskStore } from '@/stores/task'
import { useAppStore } from '@/stores/app'

vi.mock('@tauri-apps/api/tauri', () => ({ invoke: vi.fn(async () => undefined) }))
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn(async () => vi.fn()) }))

describe('ConflictResolutionModal user choices', () => {
  beforeEach(() => { vi.clearAllMocks(); setActivePinia(createPinia()) })

  it('keeps overwrite available only for ordinary targets', async () => {
    const { wrapper, store } = setup()
    store.tasks[0].conflicts[0].protectedInput = true
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="conflict-overwrite"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="conflict-content"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="conflict-skip"]').exists()).toBe(true)
    await wrapper.get('[data-testid="conflict-rename"]').trigger('click')
    expect(wrapper.emitted('resolve')).toEqual([['rename', false]])
  })

  const setup = () => {
    const store = useTaskStore()
    store.addTask({ id: 'one', name: '照片.zip', type: 'decompression', sourceFiles: ['C:/照片.zip'], outputPath: 'C:/out' })
    store.tasks[0].conflicts.push({ taskId: 'one', fileName: '照片.jpg', sourcePath: 'C:/照片.zip', destPath: 'C:/out/照片.jpg', sourceSize: 2048, destSize: 1024, sourceModified: 0, destModified: 1700000000000 })
    const wrapper = mount(ConflictResolutionModal, {
      props: { taskId: 'one', visible: true },
      global: { stubs: { Modal: { template: '<div><slot /><slot name="footer" /></div>' } } },
    })
    return { wrapper, store }
  }

  const check = '[data-testid="conflict-compare"]'
  const comparison = '[data-testid="conflict-content"]'
  it('never reads different sizes and checks only the requested file, without choosing an action', async () => {
    const { wrapper, store } = setup()
    expect(wrapper.get(comparison).text()).toContain('文件大小不同')
    expect(wrapper.find(check).exists()).toBe(false)
    store.tasks[0].conflicts[0].destSize = 2048
    await wrapper.vm.$nextTick()
    expect(invoke).not.toHaveBeenCalledWith('compare_extraction_conflict', expect.anything())
    vi.mocked(invoke).mockResolvedValueOnce(true)
    await wrapper.get(check).trigger('click')
    await flushPromises()
    expect(invoke).toHaveBeenCalledWith('compare_extraction_conflict', {
      taskId: 'one', destPath: 'C:/out/照片.jpg', requestId: expect.any(String),
    })
    expect(wrapper.get(comparison).text()).toContain('文件内容相同')
    vi.mocked(invoke).mockResolvedValueOnce(false)
    await wrapper.get(check).trigger('click')
    await flushPromises()
    expect(wrapper.get(comparison).text()).toContain('文件内容不同')
    vi.mocked(invoke).mockRejectedValueOnce('changed')
    await wrapper.get(check).trigger('click')
    await flushPromises()
    expect(wrapper.get(comparison).text()).toContain('文件已变化，选择操作后将再次检查')
    expect(wrapper.find(check).exists()).toBe(false)
    expect(wrapper.emitted('resolve')).toBeUndefined()
    wrapper.unmount()
  })

  it.each(['cancel', 'next', 'close'] as const)('discards a late match after %s', async reason => {
    const { wrapper, store } = setup()
    const conflicts = store.tasks[0].conflicts
    conflicts[0].destSize = 2048
    await wrapper.vm.$nextTick()
    let finish!: (result: boolean) => void
    vi.mocked(invoke).mockReturnValueOnce(new Promise<boolean>(resolve => { finish = resolve }))
    await wrapper.get(check).trigger('click')
    const request = vi.mocked(invoke).mock.calls.find(([cmd]) => cmd === 'compare_extraction_conflict')![1]
    if (reason === 'cancel') await wrapper.get(check).trigger('click')
    if (reason === 'next') conflicts[0] = { ...conflicts[0] }
    if (reason === 'close') await wrapper.setProps({ visible: false })
    await wrapper.vm.$nextTick()
    expect(invoke).toHaveBeenCalledWith('cancel_conflict_comparison', { taskId:'one', requestId:request?.requestId })
    finish(true)
    await flushPromises()
    expect(wrapper.text()).not.toContain('文件内容相同')
    expect(wrapper.emitted('resolve')).toBeUndefined()
    wrapper.unmount()
  })

  it.each(['overwrite', 'skip', 'rename'] as const)('lets me apply %s to this task without silently choosing rename', async action => {
    const { wrapper, store } = setup()
    await wrapper.get('[data-testid="conflict-apply-remaining"]').setValue(true)
    expect(wrapper.emitted('resolve')).toBeUndefined()
    await wrapper.get(`[data-testid="conflict-${action}"]`).trigger('click')
    expect(wrapper.emitted('resolve')).toEqual([[action, true]])
    expect(store.tasks[0].conflicts).toHaveLength(1)
    expect(wrapper.emitted('update:visible')).toBeUndefined()
    wrapper.unmount()
  })

  it('defaults to one file, shows unknown timestamps honestly and blocks repeat clicks while saving', async () => {
    const { wrapper } = setup()
    expect(wrapper.text()).toContain(useAppStore().t('conflict.time_unknown'))
    expect(wrapper.text()).not.toContain('1970')
    await wrapper.get('[data-testid="conflict-skip"]').trigger('click')
    expect(wrapper.emitted('resolve')).toEqual([['skip', false]])
    await wrapper.setProps({ busy: true })
    await wrapper.get('[data-testid="conflict-overwrite"]').trigger('click')
    expect(wrapper.emitted('resolve')).toHaveLength(1)
    expect(wrapper.get('[role="status"]').text()).toContain(useAppStore().t('conflict.publishing'))
    wrapper.unmount()
  })

  it('does not carry the apply-to-remaining choice into another task or a reopened dialog', async () => {
    const { wrapper } = setup()
    await wrapper.get('[data-testid="conflict-apply-remaining"]').setValue(true)
    await wrapper.setProps({ visible: false })
    await wrapper.setProps({ visible: true })
    expect((wrapper.get('input').element as HTMLInputElement).checked).toBe(false)
    await wrapper.get('input').setValue(true)
    await wrapper.setProps({ taskId: 'other' })
    await wrapper.setProps({ taskId: 'one' })
    expect((wrapper.get('input').element as HTMLInputElement).checked).toBe(false)
    wrapper.unmount()
  })
})
