import { beforeEach, describe, expect, it, vi } from 'vitest'
import { linkArchive, linkedEntryId } from '@/utils/linkedArchive'
import { createPinia, setActivePinia } from 'pinia'
import {
  PasswordCategory,
  usePasswordStore,
  type PasswordEntry,
} from '../password'

const mocks = vi.hoisted(() => ({ invoke: vi.fn() }))

vi.mock('@tauri-apps/api/tauri', () => ({ invoke: mocks.invoke }))

const entry = (overrides: Partial<PasswordEntry> = {}): PasswordEntry => ({
  id: 'entry-1',
  name: 'Work archive',
  password: 'Secret!123',
  notes: null,
  tags: ['backup'],
  category: PasswordCategory.Work,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
  last_used: null,
  favorite: false,
  use_count: 0,
  usage_history: {},
  ...overrides,
})

describe('Password Store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    mocks.invoke.mockReset()
    mocks.invoke.mockImplementation(async (command: string, args?: Record<string, any>) => {
      if (command === 'update_encrypted_password') return entry({ id: args?.id, ...args?.entry })
      if (command === 'increment_encrypted_password_use_count') {
        return entry({
          favorite: true,
          use_count: 1,
          last_used: new Date().toISOString(),
          usage_history: { '2026-08-21': 1 },
        })
      }
      return undefined
    })
  })

  it('loads vault entries and groups after a successful unlock check', async () => {
    const loaded = entry()
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === 'is_encrypted_password_service_unlocked') return true
      if (command === 'list_encrypted_passwords') return [loaded]
      if (command === 'list_password_groups') return []
    })
    const store = usePasswordStore()

    await store.checkUnlockStatus()

    expect(store.isUnlocked).toBe(true)
    expect(store.entries).toEqual([loaded])
    expect(store.isLoading).toBe(false)
    expect(store.isInitialized).toBe(true)
  })

  it('filters, sorts, paginates, and clears local search state without mutating entries', () => {
    const store = usePasswordStore()
    store.entries = [
      entry({ id: 'b', name: 'Beta', favorite: true, use_count: 2 }),
      entry({ id: 'a', name: 'Alpha', favorite: false, use_count: 8 }),
    ]

    store.setSearchFilters({ favoritesOnly: true })
    expect(store.filteredEntries.map(item => item.id)).toEqual(['b'])

    store.clearSearchFilters()
    store.setSort('name', false)
    expect(store.filteredEntries.map(item => item.name)).toEqual(['Alpha', 'Beta'])
    expect(store.entries.map(item => item.name)).toEqual(['Beta', 'Alpha'])
    expect(store.totalPages).toBe(1)
  })

  it('persists favorite and usage changes through the encrypted vault command', async () => {
    const store = usePasswordStore()
    store.entries = [entry()]

    await store.toggleFavorite('entry-1')
    const password = await store.usePassword('entry-1')

    expect(password).toBe('Secret!123')
    expect(store.entries[0].favorite).toBe(true)
    expect(store.entries[0].use_count).toBe(1)
    expect(store.entries[0].last_used).toBeTruthy()
    expect(store.entries[0].usage_history).toEqual({ '2026-08-21': 1 })
    expect(mocks.invoke).toHaveBeenCalledWith('update_encrypted_password', expect.objectContaining({ id: 'entry-1' }))
    expect(mocks.invoke).toHaveBeenCalledWith('increment_encrypted_password_use_count', { id: 'entry-1' })
  })

  it('refreshes file-backed usage after the store was already initialized', async () => {
    const stale = entry()
    const fresh = entry({ use_count: 1, usage_history: { '2026-08-21': 1 } })
    let listCalls = 0
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === 'is_encrypted_password_service_unlocked') return true
      if (command === 'list_encrypted_passwords') return [listCalls++ ? fresh : stale]
      if (command === 'list_password_groups') return []
      return undefined
    })
    const store = usePasswordStore()

    await store.checkUnlockStatus()
    expect(store.entries[0].use_count).toBe(0)
    await store.checkUnlockStatus()

    expect(store.entries[0].use_count).toBe(1)
    expect(store.entries[0].usage_history).toEqual({ '2026-08-21': 1 })
  })

  it('deletes all selected entries and clears the selection', async () => {
    const store = usePasswordStore()
    store.entries = [entry({ id: 'one' }), entry({ id: 'two' }), entry({ id: 'three' })]
    store.selectedPasswords = ['one', 'three']

    await store.deleteSelectedPasswords()

    expect(store.entries.map(item => item.id)).toEqual(['two'])
    expect(store.selectedPasswords).toEqual([])
    expect(mocks.invoke).toHaveBeenCalledWith('delete_encrypted_password', { id: 'one' })
    expect(mocks.invoke).toHaveBeenCalledWith('delete_encrypted_password', { id: 'three' })
  })

  it('prioritizes filename matches and removes duplicate candidate passwords', () => {
    const store = usePasswordStore()
    store.entries = [
      entry({ id: 'other', name: 'General', password: 'same', last_used: '2026-02-01T00:00:00.000Z' }),
      entry({ id: 'match', name: 'project backup', password: 'project-pass', use_count: 5 }),
      entry({ id: 'duplicate', name: 'Old', password: 'same' }),
    ]

    expect(store.findCandidatePasswords('project.zip')).toEqual(['project-pass', 'same'])
  })

  it('moves archive links only after the vault confirms the old version was saved', async () => {
    const store = usePasswordStore()
    store.entries = [entry()]
    const previous = entry({ id: 'previous', name: 'Work archive · 旧版' })
    linkArchive('fixture', 'entry-1')
    mocks.invoke.mockRejectedValueOnce(new Error('write failed'))
    await expect(store.updateEntry('entry-1', { password: 'replacement' }, true)).rejects.toThrow('write failed')
    expect(store.entries).toEqual([entry()])
    expect(linkedEntryId('fixture')).toBe('entry-1')
    const changed = entry({ password: 'replacement' })
    mocks.invoke.mockResolvedValueOnce({ ...changed, previous })
    await store.updateEntry('entry-1', { password: 'replacement' }, true)
    expect(store.entries).toEqual([previous, changed])
    expect(linkedEntryId('fixture')).toBe('previous')
    expect(mocks.invoke.mock.calls.map(call => call[0])).toEqual(['update_encrypted_password', 'update_encrypted_password'])
    expect(mocks.invoke.mock.calls[1][1]).toMatchObject({ keepPrevious: true })
  })

  it('keeps references on a rename and detaches them when replacing without a copy', async () => {
    const store = usePasswordStore()
    store.entries = [entry()]
    linkArchive('fixture', 'entry-1')
    await store.updateEntry('entry-1', { name: 'New name' }, true)
    expect(linkedEntryId('fixture')).toBe('entry-1')
    await store.updateEntry('entry-1', { password: 'replacement' })
    expect(store.entries).toHaveLength(1)
    expect(linkedEntryId('fixture')).toBeUndefined()
  })

  it('does not send lifecycle or traditional password-manager fields when editing', async () => {
    const store = usePasswordStore()
    store.entries = [entry({ use_count: 7, usage_history: { '2026-08-21': 2 } })]

    await store.updateEntry('entry-1', { notes: 'RAR source' })

    const payload = mocks.invoke.mock.calls.find(([command]) => command === 'update_encrypted_password')?.[1]?.entry
    expect(payload).toEqual({
      name: 'Work archive',
      password: 'Secret!123',
      notes: 'RAR source',
      tags: ['backup'],
      category: undefined,
      favorite: false,
    })
    expect(payload).not.toHaveProperty('use_count')
    expect(payload).not.toHaveProperty('usage_history')
  })
})
