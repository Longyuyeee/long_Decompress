import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { useAppStore } from '../app'

const mocks = vi.hoisted(() => ({ invoke: vi.fn() }))

vi.mock('@tauri-apps/api/tauri', () => ({ invoke: mocks.invoke }))

describe('App Store Explorer context menu synchronization', () => {
  it('consumes archive input credentials once and does not carry them into an unrelated open', () => {
    const store=useAppStore()
    store.openArchiveInBrowser('C:/repaired.zip',{password:'session-only-secret',zipPasswordEncoding:'cp932'})
    expect(store.takeArchiveBrowserOptions()).toEqual({password:'session-only-secret',zipPasswordEncoding:'cp932'})
    expect(store.takeArchiveBrowserPath()).toBe('C:/repaired.zip')
    store.openArchiveInBrowser('C:/other.zip')
    expect(store.takeArchiveBrowserOptions()).toEqual({})
    expect(localStorage.getItem('app-settings') || '').not.toContain('session-only-secret')
  })
  it('keeps successive browse selections until the file browser mounts', () => {
    const store = useAppStore()
    store.openArchiveInBrowser('D:/第一 包.zip', {}, ['D:/第二.zipx'])
    store.openArchiveInBrowser('d:\\第二.zipx', {}, ['D:/第三.7z', 'D:/第一 包.zip'])
    expect(store.pendingArchiveBrowserPath).toBe('D:/第一 包.zip')
    expect(store.takeAdditionalArchivePaths()).toEqual(['D:/第二.zipx', 'D:/第三.7z'])
    expect(store.takeArchiveBrowserPath()).toBe('D:/第一 包.zip')
    store.openArchiveInBrowser('D:/new.rar')
    expect(store.takeAdditionalArchivePaths()).toEqual([])
    expect(store.takeArchiveBrowserPath()).toBe('D:/new.rar')
  })

  it('never merges plain selections with a pending password or focused entry', () => {
    const store = useAppStore()
    store.openArchiveInBrowser('D:/secret.zip', { password: 'session-only' })
    store.openArchiveInBrowser('D:/public.zip')
    expect(store.takeArchiveBrowserOptions()).toEqual({})
    expect(store.takeAdditionalArchivePaths()).toEqual([])
    expect(store.pendingArchiveBrowserPath).toBe('D:/public.zip')
    store.openArchiveInBrowser('D:/book.zip', { focusEntryPath: '001.jpg' })
    expect(store.takeArchiveBrowserOptions()).toEqual({ focusEntryPath: '001.jpg' })
    expect(store.takeAdditionalArchivePaths()).toEqual([])
    expect(store.takeArchiveBrowserPath()).toBe('D:/book.zip')
  })

  let registered = false

  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    registered = false
    mocks.invoke.mockReset()
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === 'is_context_menu_registered') return registered
      if (command === 'register_context_menu') registered = true
      if (command === 'unregister_context_menu') registered = false
      if (command === 'load_app_settings') return '{}'
      return undefined
    })
  })

  it('uses the persisted preference as startup source of truth', async () => {
    registered = true
    localStorage.setItem('app-settings', JSON.stringify({ contextMenuEnabled: false }))

    const store = useAppStore()
    await store.synchronizeContextMenu()

    expect(store.settings.contextMenuEnabled).toBe(false)
    expect(mocks.invoke).not.toHaveBeenCalledWith('register_context_menu')
    expect(mocks.invoke).toHaveBeenCalledWith('unregister_context_menu')
  })

  it('changes registration once and persists only after success', async () => {
    const store = useAppStore()
    await store.synchronizeContextMenu()
    mocks.invoke.mockClear()

    await store.setContextMenuEnabled(false)

    expect(store.settings.contextMenuEnabled).toBe(false)
    expect(mocks.invoke.mock.calls.filter(([command]) => command === 'unregister_context_menu')).toHaveLength(1)
    expect(mocks.invoke.mock.calls.filter(([command]) => command === 'register_context_menu')).toHaveLength(0)
  })

  it('removes incomplete old menus when Windows integration is disabled', async () => {
    localStorage.setItem('app-settings', JSON.stringify({ contextMenuEnabled: false }))
    let stale = true
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === 'is_context_menu_registered') return false
      if (command === 'context_menu_location') return stale ? 'stale' : 'missing'
      if (command === 'unregister_context_menu') stale = false
      if (command === 'load_app_settings') return '{}'
    })
    const store = useAppStore()
    await store.synchronizeContextMenu()
    expect(stale).toBe(false)
    expect(store.settings.contextMenuEnabled).toBe(false)
    expect(mocks.invoke.mock.calls.filter(([command]) => command === 'unregister_context_menu')).toHaveLength(1)
    expect(mocks.invoke).not.toHaveBeenCalledWith('register_context_menu')
  })

  it('keeps the saved preference when registration changes fail', async () => {
    const store = useAppStore()
    await store.synchronizeContextMenu()
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === 'is_context_menu_registered') return true
      if (command === 'unregister_context_menu') throw new Error('registry denied')
      return undefined
    })

    await expect(store.setContextMenuEnabled(false)).rejects.toThrow('registry denied')

    expect(store.settings.contextMenuEnabled).toBe(true)
  })

  it('enables Mark-of-the-Web propagation for new and existing settings', async () => {
    localStorage.setItem('app-settings', JSON.stringify({ language: 'en-US' }))

    const store = useAppStore()

    expect(store.settings.preserveMarkOfWeb).toBe(true)
    store.settings.preserveMarkOfWeb = false
    await store.resetSettings()
    expect(store.settings.preserveMarkOfWeb).toBe(true)
  })

  it('keeps legacy installations serial until concurrency is explicitly changed', () => {
    localStorage.setItem('app-settings', JSON.stringify({ maxConcurrentTasks: 4 }))

    const store = useAppStore()

    expect(store.settings.maxConcurrentTasks).toBe(1)
    expect(store.settings.archiveTaskConcurrencyVersion).toBe(1)
  })

  it('preserves an explicitly configured concurrency-v1 value', () => {
    localStorage.setItem('app-settings', JSON.stringify({
      maxConcurrentTasks: 3,
      archiveTaskConcurrencyVersion: 1,
    }))

    const store = useAppStore()

    expect(store.settings.maxConcurrentTasks).toBe(3)
  })

  it('persists validated archive task defaults across computers', () => {
    localStorage.setItem('app-settings', JSON.stringify({
      archiveTaskConcurrencyVersion: 1,
      defaultCompressionFormat: '7z',
      defaultCompressionLevel: 8,
      defaultExtractToSubfolder: true,
    }))

    const store = useAppStore()
    expect(store.settings).toMatchObject({
      defaultCompressionFormat: '7z',
      defaultCompressionLevel: 8,
      defaultExtractToSubfolder: true,
    })
  })

  it('keeps structural directory selection opt-in for old settings and after reset', async () => {
    localStorage.setItem('app-settings', JSON.stringify({ defaultExtractToSubfolder: true }))
    const store = useAppStore()
    expect(store.settings.smartExtractionDirectory).toBe(false)
    store.updateSettings({ smartExtractionDirectory: true })
    setActivePinia(createPinia())
    const restored = useAppStore()
    expect(restored.settings.smartExtractionDirectory).toBe(true)
    await restored.resetSettings()
    expect(restored.settings.smartExtractionDirectory).toBe(false)
  })

  it('keeps ZIP parallelism opt-in on old settings, reload and reset', async () => {
    localStorage.setItem('app-settings', JSON.stringify({ parallelZipExtraction: 'true' }))
    const store = useAppStore()
    expect(store.settings.parallelZipExtraction).toBe(false)
    store.updateSettings({ parallelZipExtraction: true })
    setActivePinia(createPinia())
    const restored = useAppStore()
    expect(restored.settings.parallelZipExtraction).toBe(true)
    await restored.resetSettings()
    expect(restored.settings.parallelZipExtraction).toBe(false)
  })

  it('loads auto-start display state without touching Windows persistence', () => {
    localStorage.setItem('app-settings', JSON.stringify({ autoStart: true }))

    const store = useAppStore()

    expect(store.settings.autoStart).toBe(true)
    expect(mocks.invoke).not.toHaveBeenCalledWith('set_auto_start', expect.anything())
    expect(mocks.invoke).not.toHaveBeenCalledWith('check_auto_start')
    expect(JSON.parse(localStorage.getItem('app-settings') || '{}').autoStart).toBe(true)
  })

  it('restores a signature theme from portable settings and switches without leftover classes', async () => {
    localStorage.setItem('app-settings', JSON.stringify({ theme: 'forest', accentColor: '#6bd4a1' }))
    const store = useAppStore()
    await nextTick()
    expect(store.theme).toBe('forest')
    expect(document.documentElement.classList.contains('mode-forest')).toBe(true)
    store.theme = 'glacier'
    await nextTick()
    expect(document.documentElement.classList.contains('mode-forest')).toBe(false)
    expect(document.documentElement.dataset.colorScheme).toBe('light')
    store.saveSettingsToStorage()
    expect(JSON.parse(localStorage.getItem('app-settings')!).theme).toBe('glacier')
    await store.resetSettings()
    expect(store.theme).toBe('auto')
    expect(store.accentColor).toBe('#0ea5e9')
  })

  it('restores theme and accent when only backend settings survive an update', async () => {
    const fallback = mocks.invoke.getMockImplementation()!
    mocks.invoke.mockImplementation((command: string) => command === 'load_app_settings'
      ? Promise.resolve(JSON.stringify({ theme: 'obsidian', accentColor: '#d9b76f' })) : fallback(command))
    const store = useAppStore()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(store.theme).toBe('obsidian')
    expect(store.accentColor).toBe('#d9b76f')
    expect(localStorage.getItem('app-theme')).toBe('obsidian')
  })

  it.each(['{', 'null', '[]', '{}'])('recovers a bad preference snapshot (%s) from disk before syncing Explorer', async raw => {
    localStorage.setItem('app-settings', raw)
    localStorage.setItem('app-theme', 'dark')
    const fallback = mocks.invoke.getMockImplementation()!
    mocks.invoke.mockImplementation((cmd: string) => cmd === 'load_app_settings'
      ? Promise.resolve(JSON.stringify({ archiveTaskConcurrencyVersion: 1, contextMenuEnabled: false,
          defaultCompressionFormat: '7z', theme: 'forest', uiScale: 125 }))
      : fallback(cmd))
    const store = useAppStore()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(store.settingsLoaded).toBe(true)
    expect(store.theme).toBe('forest')
    expect(store.settings.uiScale).toBe(125)
    expect(JSON.parse(localStorage.getItem('app-settings')!).defaultCompressionFormat).toBe('7z')
    expect(mocks.invoke).not.toHaveBeenCalledWith('register_context_menu')
    expect(mocks.invoke).not.toHaveBeenCalledWith('save_app_settings', expect.anything())
  })

  it('does not overwrite user changes with a delayed settings read', async () => {
    let finish!: (json: string) => void
    const fallback = mocks.invoke.getMockImplementation()!
    mocks.invoke.mockImplementation((cmd: string) => cmd === 'load_app_settings'
      ? new Promise<string>(resolve => { finish = resolve }) : fallback(cmd))
    const store = useAppStore()
    store.updateSettings({ uiScale: 135 })
    finish('{"uiScale":65}')
    await store.flushSettings()
    expect(store.settingsLoaded).toBe(true)
    expect(store.settings.uiScale).toBe(135)
  })

  it('serializes native writes, ignores a superseded error and drains the last change before exit', async () => {
    localStorage.setItem('app-settings', '{"archiveTaskConcurrencyVersion":1}')
    const fallback = mocks.invoke.getMockImplementation()!
    const scales: number[] = []
    let fail!: () => void
    mocks.invoke.mockImplementation((cmd: string, args: { settingsJson: string }) => {
      if (cmd !== 'save_app_settings') return fallback(cmd)
      scales.push(JSON.parse(args.settingsJson).uiScale)
      if (scales.length === 1) return new Promise<void>((_, reject) => { fail = () => reject(Error('busy')) })
      return Promise.resolve()
    })
    const store = useAppStore()
    store.updateSettings({ uiScale: 110 })
    store.updateSettings({ uiScale: 120 })
    await nextTick()
    expect(scales).toEqual([110])
    const draining = store.flushSettings()
    store.updateSettings({ uiScale: 130 })
    fail()
    await draining
    expect(scales).toEqual([110, 120, 130])
    expect(store.settingsSaving).toBe(false)
    expect(store.settingsSaveError).toBe('')
    expect(store.error).toBeNull()
  })

  it('keeps the previous preferences and artwork until the reset is committed', async () => {
    localStorage.setItem('app-settings', '{"autoStart":true,"theme":"forest","archiveTaskConcurrencyVersion":1}')
    const store = useAppStore()
    const image = 'data:image/webp;base64,YWJj'
    store.replaceHeaderArt(image)
    await store.flushSettings()
    const original = localStorage.getItem('app-settings')
    const fallback = mocks.invoke.getMockImplementation()!
    mocks.invoke.mockImplementation((cmd: string) => cmd === 'save_app_settings'
      ? Promise.reject(Error('busy')) : fallback(cmd))
    expect(await store.resetSettings()).toBe(false)
    expect(store.theme).toBe('forest')
    expect(store.headerImage).toBe(image)
    expect(localStorage.getItem('app-settings')).toBe(original)
    mocks.invoke.mockImplementation(fallback)
    expect(await store.resetSettings()).toBe(true)
    expect(store.theme).toBe('auto')
    expect(store.headerImage).toBe('')
    expect(store.settings.autoStart).toBe(true)
    expect(mocks.invoke).not.toHaveBeenCalledWith('set_auto_start', expect.anything())
  })

  it('keeps retry available across reload and clears the previous error after a successful save', async () => {
    localStorage.setItem('app-settings', '{"archiveTaskConcurrencyVersion":1}')
    const fallback = mocks.invoke.getMockImplementation()!
    mocks.invoke.mockImplementation((cmd: string) => cmd === 'save_app_settings'
      ? Promise.reject(Error('busy')) : fallback(cmd))
    const store = useAppStore()
    store.updateSettings({ uiScale: 125 })
    await store.flushSettings()
    expect(store.settingsSaveError).toBeTruthy()
    setActivePinia(createPinia())
    const restarted = useAppStore()
    expect(restarted.settings.uiScale).toBe(125)
    expect(restarted.settingsSaveError).toBeTruthy()
    mocks.invoke.mockImplementation(fallback)
    expect(await restarted.saveSettingsToStorage()).toBe(true)
    expect(restarted.settingsSaveError).toBe('')
    expect(localStorage.getItem('app-settings-pending')).toBeNull()
  })
})
