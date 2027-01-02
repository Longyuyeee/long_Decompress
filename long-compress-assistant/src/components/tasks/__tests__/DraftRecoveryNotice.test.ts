import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import DraftRecoveryNotice from '../DraftRecoveryNotice.vue'

const native = vi.hoisted(() => ({ invoke: vi.fn(), open: vi.fn() }))
vi.mock('@tauri-apps/api/tauri', () => ({ invoke: native.invoke }))
vi.mock('@tauri-apps/api/dialog', () => ({ open: native.open }))

const file = { name: 'a.txt', size: 7, is_dir: false }
const source = { path: 'D:/old/a.txt', issue: 'missing' }
const check = '[data-testid="draft-recheck"]'
describe('draft source recovery', () => {
  beforeEach(() => { native.invoke.mockReset(); native.open.mockReset() })

  it('only rechecks the missing paths and refuses to treat a file as a restored directory', async () => {
    const sources = [{ path: 'C:/ok' }, source, { path: 'D:/folder', isDirectory: true, issue: 'missing' }]
    native.invoke.mockResolvedValue(file)
    const view = mount(DraftRecoveryNotice, { props: { sources } })
    await view.get(check).trigger('click')
    await flushPromises()
    expect(native.invoke.mock.calls.map(call => call[1].path)).toEqual(['D:/old/a.txt', 'D:/folder'])
    expect(view.emitted('replace')).toEqual([[1, source.path, file]])
    expect(view.get('[role="alert"]').text()).toContain('1 项')
    expect(native.open).not.toHaveBeenCalled()
    view.unmount()
  })

  it('ignores late results for a draft row that was replaced while waiting', async () => {
    let finish!: (value: typeof file) => void
    native.invoke.mockImplementation(() => new Promise(resolve => { finish = resolve }))
    const view = mount(DraftRecoveryNotice, { props: { sources: [source] } })
    await view.get(check).trigger('click')
    expect(view.get(check).attributes('disabled')).toBeDefined()
    await view.setProps({ sources: [{ ...source, path: 'D:/new/b.txt' }] })
    finish(file)
    await flushPromises()
    expect(view.emitted('replace')).toBeUndefined()
    expect(view.get('summary').text()).toBe('b.txt')
    view.unmount()
  })

  it('keeps manual folder selection available after a failed check and picker cancellation', async () => {
    const folder = { name: 'new', size: 0, is_dir: true }
    native.invoke.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(folder)
    native.open.mockResolvedValueOnce(null).mockResolvedValueOnce('D:/new')
    const view = mount(DraftRecoveryNotice, { props: { sources: [{ ...source, isDirectory: true }] } })
    await view.get(check).trigger('click')
    await flushPromises()
    const choose = view.get('button[aria-label]')
    await choose.trigger('click')
    await flushPromises()
    expect(native.open).toHaveBeenCalledWith(expect.objectContaining({ directory: true, multiple: false }))
    expect(view.emitted('replace')).toBeUndefined()
    await choose.trigger('click')
    await flushPromises()
    expect(view.emitted('replace')).toEqual([[0, 'D:/new', folder]])
    view.unmount()
  })
})
