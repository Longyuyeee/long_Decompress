import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { reactive } from 'vue'
import { useTaskStore } from '@/stores/task'
import { useDecompressionBatchStore } from '@/stores/decompressionBatch'
import EventCenter from '../EventCenter.vue'
import { useUIStore } from '@/stores/ui'

const state = vi.hoisted(() => ({
  pending: { count: 12, saveError: '', feedback: '', busy: false, discard: vi.fn(), restore: vi.fn() },
  zip: { draftCount: 1, saveError: '', recoveryVisible: false, allDrafts: [] },
  archive: { recoveryCount: 2, saveError: '', busy: false, preparing: false, restoreRequested: false, discardPrevious: vi.fn() },
}))
vi.mock('@/stores/pendingDrafts', () => ({ usePendingDraftStore: () => reactive(state.pending) }))
vi.mock('@/stores/zipEdit', () => ({ useZipEditStore: () => reactive(state.zip) }))
vi.mock('@/composables/useArchiveRecoveryBatch', () => ({ useArchiveRecoveryStore: () => reactive(state.archive) }))

const find = (id: string) => `[data-testid="${id}"]`

async function setup() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/decompress', name: 'Decompress', component: { template: '<div/>' } },
      { path: '/', component: { template: '<div/>' } },
      { path: '/tools/integrity', name: 'FileIntegrity', component: { template: '<div/>' } },
    ],
  })
  await router.push('/')
  const wrapper = mount(EventCenter, {
    attachTo: document.body,
    global: {
      plugins: [pinia, router],
      stubs: {
        Modal: {
          props: ['visible', 'title'],
          template: '<div v-if="visible" role="dialog" :aria-label="title"><button @click="$emit(\'update:visible\', false)">关闭</button><slot/><slot name="footer"/></div>',
        },
      },
    },
  })
  return { wrapper, router, ui: useUIStore() }
}

describe('EventCenter', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    state.pending.count = 12
    state.zip.recoveryVisible = false
    state.archive.restoreRequested = false
  })

  it('shows recoverable work only after opening, with a separate discard confirmation', async () => {
    const { wrapper } = await setup()
    expect(wrapper.find(find('event-center-popover')).exists()).toBe(false)
    expect(wrapper.get(find('event-center-count')).text()).toBe('3')
    await wrapper.get(find('event-center-open')).trigger('click')
    expect(wrapper.get(find('event-center-popover')).attributes('aria-modal')).toBeUndefined()
    expect(wrapper.get(find('event-center-pending-tab')).attributes('aria-selected')).toBe('true')
    expect(wrapper.get(find('pending-draft-recovery-open')).text()).toContain('12 项')
    expect(wrapper.get(find('zip-edit-recovery-open')).text()).toContain('1 份')
    await wrapper.get(find('pending-draft-recovery-open')).trigger('click')
    expect(wrapper.find(find('event-center-popover')).exists()).toBe(false)
    await wrapper.get(find('pending-draft-discard')).trigger('click')
    expect(state.pending.discard).not.toHaveBeenCalled()
    await wrapper.get(find('pending-draft-discard-confirm')).trigger('click')
    expect(state.pending.discard).toHaveBeenCalledOnce()
    await wrapper.get(find('event-center-open')).trigger('click')
    await wrapper.get(find('zip-edit-recovery-open')).trigger('click')
    expect(state.zip.recoveryVisible).toBe(true)
    expect(wrapper.get('[aria-label="ZIP 编辑草稿"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('opens the integrity workspace from another page only after confirming restoration', async () => {
    const { wrapper, router } = await setup()
    await wrapper.get(find('event-center-open')).trigger('click')
    await wrapper.get(find('archive-recovery-open')).trigger('click')
    expect(state.archive.restoreRequested).toBe(false)
    await wrapper.get(find('archive-recovery-restore')).trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('FileIntegrity')
    expect(state.archive.restoreRequested).toBe(true)
    wrapper.unmount()
  })

  it('keeps messages after toast dismissal and reveals details inside the dropdown', async () => {
    const { wrapper, ui } = await setup()
    const retry = vi.fn()
    ui.recordEvent('error', '工作流自动化', '观察目录时出错', { label: '重新观察', run: retry })
    const toast = ui.showToast('success', '已复制文件')
    ui.removeToast(toast)
    await wrapper.get(find('event-center-open')).trigger('click')
    expect(wrapper.get(find('event-center-count')).text()).toBe('5')
    await wrapper.get(find('event-center-messages-tab')).trigger('click')
    expect(wrapper.get(find('event-center-list')).text()).not.toContain('重新观察')
    const row = wrapper.findAll(find('event-center-message')).find(button => button.text().includes('工作流自动化'))!
    await row.trigger('click')
    const detail = wrapper.get(find('event-center-detail'))
    expect(detail.text()).toContain('观察目录时出错')
    expect(wrapper.get(find('event-center-popover')).element.contains(detail.element)).toBe(true)
    expect(retry).not.toHaveBeenCalled()
    expect(wrapper.get(find('event-center-count')).text()).toBe('4')
    await detail.get('button.event-primary').trigger('click')
    expect(retry).toHaveBeenCalledOnce()
    expect(localStorage.getItem('notifications')).toBeNull()
    wrapper.unmount()
  })

  it('supports tab navigation, escape, and clicking outside without intercepting the page action', async () => {
    const { wrapper } = await setup()
    const trigger = wrapper.get(find('event-center-open'))
    await trigger.trigger('click')
    const pending = wrapper.get(find('event-center-pending-tab'))
    const messages = wrapper.get(find('event-center-messages-tab'))
    expect(document.activeElement).toBe(pending.element)
    await pending.trigger('keydown', { key: 'ArrowRight' })
    expect(messages.attributes('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(messages.element)
    await messages.trigger('keydown', { key: 'Escape' })
    expect(trigger.attributes('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(trigger.element)

    const outside = document.createElement('button')
    const pageAction = vi.fn()
    outside.addEventListener('click', pageAction)
    document.body.append(outside)
    trigger.element.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    await flushPromises()
    outside.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    outside.click()
    await flushPromises()
    expect(pageAction).toHaveBeenCalledOnce()
    expect(trigger.attributes('aria-expanded')).toBe('false')
    outside.remove()
    wrapper.unmount()
  })

  it('routes only unresolved archive failures to the existing retry dialog', async () => {
    const { wrapper, router } = await setup()
    const tasks = useTaskStore()
    for (const id of ['first', 'second']) {
      tasks.addTask({ id, type: 'decompression', name: id, sourceFiles: ['D:/test.zip'], outputPath: 'D:/output' })
      tasks.tasks.find(t => t.id === id)!.status = 'failed'
    }
    tasks.tasks.find(t => t.id === 'first')!.retryDraftId = 'already-retried'
    await wrapper.get(find('event-center-open')).trigger('click')
    expect(wrapper.get(find('event-retry-extractions')).text()).toContain('1 项')
    await wrapper.get(find('event-retry-extractions')).trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('Decompress')
    expect(useDecompressionBatchStore().requestedRetries).toEqual(['second'])
    tasks.tasks.length = 0
    await wrapper.get(find('event-center-open')).trigger('click')
    expect(wrapper.find(find('event-retry-extractions')).exists()).toBe(false)
    wrapper.unmount()
  })
})
