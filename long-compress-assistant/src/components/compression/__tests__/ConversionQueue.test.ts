import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import ArchiveConversionModal from '../ArchiveConversionModal.vue'
import { useArchiveConversionStore } from '@/stores/archiveConversion'
import { usePendingDraftStore, PENDING_DRAFTS_KEY } from '@/stores/pendingDrafts'

const mocks = vi.hoisted(() => ({ invoke: vi.fn() }))
vi.mock('@tauri-apps/api/tauri', () => ({ invoke: mocks.invoke }))
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn(async () => vi.fn()) }))
vi.mock('@tauri-apps/api/dialog', () => ({ open: vi.fn(), save: vi.fn(), ask: vi.fn() }))

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  mocks.invoke.mockReset().mockImplementation(async command => {
    if (command === 'detect_split_archive') return { is_split: false, archive_format: 'zip' }
    if (command === 'load_app_settings') return '{}'
    if (command === 'convert_archive') return { totalBytes: 100, files: [] }
  })
})

async function openQueue() {
  const pinia = createPinia()
  const store = useArchiveConversionStore(pinia)
  store.openFromExplorer(['C:/a.zip', 'C:/b.zip'], 'convert')
  const view = mount(ArchiveConversionModal, {
    global: { plugins: [pinia], stubs: { Transition: false, Teleport: true, RouterLink: true } },
  })
  await flushPromises()
  return { view, store }
}

describe('conversion queue', () => {
  it('keeps credentials for pending defaults, strips saved drafts and clears defaults after the last run', async () => {
    const store = useArchiveConversionStore()
    const session = usePendingDraftStore()
    session.initialize()
    try {
      store.addSources(['C:/a.zip', 'C:/b.zip'])
      store.updateDefaults({ sourcePassword: 'original-secret', password: 'delivery-secret', encryptFilenames: true })
      store.items[1].selected = false
      await store.start()
      expect(store.items[0].selected).toBe(false)
      expect(store.items[0].settings).toMatchObject({ sourcePassword: '', password: '' })
      expect(store.effectiveSettings(store.items[1])).toMatchObject({ sourcePassword: 'original-secret', password: 'delivery-secret' })
      session.flush()
      const saved = localStorage.getItem(PENDING_DRAFTS_KEY)!
      expect(saved).not.toContain('-secret')
      expect(JSON.parse(saved).conversion.items[0]).toMatchObject({ sourcePasswordRequired: true, targetPasswordRequired: true })
      store.updateDefaults({ level: 3 })
      store.items[1].selected = true
      await store.start()
      const calls = mocks.invoke.mock.calls.filter(([command]) => command === 'convert_archive')
      expect(calls).toHaveLength(2)
      expect(calls[1][1]).toMatchObject({ sourcePassword: 'original-secret', options: { password: 'delivery-secret', level: 3 } })
      expect(store.defaults).toMatchObject({ password: '', sourcePassword: '', encryptFilenames: false })
    } finally { session.dispose() }
  })

  it('releases inherited credentials if the last waiting source is removed', async () => {
    const store = useArchiveConversionStore()
    store.addSources(['C:/a.zip','C:/b.zip'])
    store.updateDefaults({ password: 'target' })
    store.items[1].selected = false
    await store.start()
    store.remove(store.items[1].id)
    store.addSources(['C:/new.zip'])
    expect(store.effectiveSettings(store.pending[0]).password).toBe('')
  })

  it('rejects a mixed password edit atomically and requires explicit removal on downgrade', async () => {
    const store = useArchiveConversionStore()
    store.addSources(['C:/a.zip','C:/b.zip'])
    store.updateItem(store.items[0].id, { password: 'keep' })
    store.updateItem(store.items[1].id, { format: 'tar' })
    await flushPromises() // Let split detection attach sourceFormat before taking the snapshot.
    const before = JSON.stringify(store.items)
    expect(await store.applySelected({ password: 'new', level: 1 })).toContain('b.zip')
    expect(await store.applySelected({ format: 'tar' })).toContain('a.zip')
    expect(JSON.stringify(store.items)).toBe(before)
    expect(await store.applySelected({ format: 'tar', password: '' })).toBe('')
    expect(store.items.map(item => item.settings?.password)).toEqual(['', ''])
  })

  it('preserves partial selections on return but never starts hidden rows', async () => {
    const { view, store } = await openQueue()
    await view.findAll('[data-testid=conversion-checkbox]')[1].setValue(false)
    await view.get('[data-testid=task-scope-pending]').trigger('click')
    expect(store.selected.map(item => item.sourcePath)).toEqual(['C:/a.zip'])
    await view.get('[data-testid=task-scope-completed]').trigger('click')
    expect(store.selected).toHaveLength(0)
    expect(view.get('[data-testid=conversion-start]').attributes('disabled')).toBeDefined()
    await view.get('[data-testid=task-scope-all]').trigger('click')
    expect(store.selected.map(item => item.sourcePath)).toEqual(['C:/a.zip'])
    expect(view.get<HTMLInputElement>('[aria-label="选择全部待转换任务"]').element.indeterminate).toBe(true)
    view.unmount()
  })

  it('keeps the configured format when cancelling removal in the defaults dialog', async () => {
    const { view, store } = await openQueue()
    store.updateDefaults({ password: 'delivery' })
    await view.findAll('button').find(b => b.text() === '默认配置')!.trigger('click')
    await flushPromises()
    await view.get('[data-testid=conversion-format]').trigger('click')
    await view.findAll('[role=option]').find(o => o.get('strong').text() === 'TAR')!.trigger('click')
    await flushPromises()
    expect(view.get('[data-testid=conversion-batch-apply]').attributes('disabled')).toBeDefined()
    await view.get('[data-testid=conversion-drop-password] button').trigger('click')
    await flushPromises()
    await view.get('[data-testid=conversion-batch-apply]').trigger('click')
    expect(store.defaults).toMatchObject({ format: '7z', password: 'delivery' })
    view.unmount()
  })

  it('fixes just the last suffix, clears the obsolete batch error and never starts on validation failure', async () => {
    const { view, store } = await openQueue()
    store.updateItem(store.items[1].id, { outputPath: 'D:/v2.1/backup.v3.tar.gz' })
    await view.get('[data-testid=conversion-start]').trigger('click')
    await flushPromises()
    expect(mocks.invoke.mock.calls.some(([cmd]) => cmd === 'convert_archive')).toBe(false)
    expect(view.findAll('[role=alert]')).toHaveLength(1)
    await view.get('[data-testid=conversion-fix-suffix]').trigger('click')
    expect(store.outputFor(store.items[1])).toBe('D:/v2.1/backup.v3.7z')
    expect(view.findAll('[role=alert]')).toHaveLength(0)
    view.unmount()
  })
})
