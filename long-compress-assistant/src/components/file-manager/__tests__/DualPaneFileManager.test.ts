import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { open } from '@tauri-apps/api/dialog'
import { createPinia, setActivePinia } from 'pinia'
import { useUIStore } from '@/stores/ui'
import DualPaneFileManager from '../DualPaneFileManager.vue'
import type { FilePanePosition } from '@/types/fileBrowser'

const invoke = vi.fn()
vi.mock('@tauri-apps/api/tauri', () => ({ invoke: (...args: any[]) => invoke(...args) }))
vi.mock('@tauri-apps/api/dialog', () => ({ open: vi.fn() }))
vi.mock('@/views/ArchiveBrowserView.vue', () => ({ default: { props: ['source', 'destination', 'active'], emits: ['leave'], template: `<div data-testid="pane-archive-stub"><strong>{{ source.path }}</strong><button data-testid="pane-leave-stub" @click="$emit('leave')">返回文件夹</button></div>` } }))

const leftEntries = [
  { path: 'C:\\left\\Folder', name: 'Folder', size: 0, is_dir: true, extension: null },
  { path: 'C:\\left\\photos.zip', name: 'photos.zip', size: 2048, is_dir: false, extension: 'zip' },
  { path: 'C:\\left\\notes.txt', name: 'notes.txt', size: 128, is_dir: false, extension: 'txt' },
]
const rightEntries = [
  { path: 'D:\\Target', name: 'Target', size: 0, is_dir: true, extension: null },
]

describe('DualPaneFileManager', () => {
  it.each(['ARJ', 'Z', 'UDF', 'ZX02', 'ZX100', 'R02', '001'])('opens %s by double click and exposes cross-pane extraction', async extension => {
    const original = invoke.getMockImplementation()!
    const path = 'C:\\left\\资料.' + extension
    invoke.mockImplementation((command, payload) => command === 'list_files' && payload.path === 'C:\\left'
      ? Promise.resolve([{ path, name: '资料.' + extension, size: 128, is_dir: false }]) : original(command, payload))
    const wrapper = mount(DualPaneFileManager, { attachTo: document.body })
    await flushPromises()
    const row = wrapper.findAll('.file-row').find(row => row.text().includes('资料.'))!
    await row.trigger('contextmenu', { clientX: 20, clientY: 20 }); await flushPromises()
    const extract = Array.from(document.body.querySelectorAll('.file-context button')).find(button => button.textContent?.includes('解压到另一栏')) as HTMLButtonElement
    expect(extract).toBeTruthy(); extract.click(); await flushPromises()
    expect(wrapper.emitted('extract')?.[0]).toEqual([[path], 'D:\\'])
    await row.trigger('dblclick'); expect(wrapper.emitted('openArchive')?.[0]).toEqual([path])
    wrapper.unmount()
  })

  it('keeps the initial package and reuses lazy tabs when Explorer sends the same paths again', async () => {
    const archiveRequest = { id: 1, path: 'C:/left/photos.zip', additionalPaths: [
      'D:/Other.zip', 'C:\\LEFT\\PHOTOS.ZIP', 'D:/other.zip', 'D:/third.zip',
    ] }
    const wrapper = mount(DualPaneFileManager, { props: { archiveRequest } })
    await flushPromises()
    const tabButtons = () => wrapper.findAll('[data-file-pane="left"] .pane-tabs button[aria-pressed]')
    expect(tabButtons().map(tab => tab.attributes('title'))).toEqual(['C:/left/photos.zip', 'D:/Other.zip', 'D:/third.zip'])
    expect(wrapper.findAll('[data-testid="pane-archive-stub"]')).toHaveLength(1)
    await wrapper.setProps({ archiveRequest: { id: 2, path: 'd:/OTHER.ZIP', additionalPaths: ['D:/third.zip'] } })
    await flushPromises()
    expect(tabButtons()).toHaveLength(3)
    expect(tabButtons()[1].attributes('aria-pressed')).toBe('true')
    expect(wrapper.findAll('[data-testid="pane-archive-stub"]')).toHaveLength(2)
    wrapper.unmount()
  })

  it('uses the shared archive filters when choosing a package from disk', async () => {
    vi.mocked(open).mockResolvedValueOnce('C:/资料.udf')
    const wrapper = mount(DualPaneFileManager); await flushPromises()
    await wrapper.get('[data-testid="file-manager-open-archive"]').trigger('click'); await flushPromises()
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ filters: [expect.objectContaining({
      extensions: expect.arrayContaining(['arj', 'z', 'udf']),
    })] }))
    expect(wrapper.emitted('openArchive')?.[0]).toEqual(['C:/资料.udf'])
    wrapper.unmount()
  })

  it('keeps a bookmarked folder after reopening and opens it in the chosen pane only', async () => {
    let wrapper = mount(DualPaneFileManager)
    await flushPromises()
    await wrapper.get('[data-testid="bookmark-current-left"]').trigger('click')
    expect(wrapper.get('[data-testid="bookmark-current-left"]').attributes('aria-pressed')).toBe('true')
    wrapper.unmount()
    wrapper = mount(DualPaneFileManager)
    await flushPromises()
    await wrapper.get('[data-testid="file-manager-path-input-right"]').trigger('focus')
    await wrapper.get('[data-testid="saved-location-right"]').trigger('click')
    await flushPromises()
    expect((wrapper.get('[data-testid="file-manager-path-input-right"]').element as HTMLInputElement).value).toBe('C:\\left')
    expect((wrapper.get('[data-testid="file-manager-path-input-left"]').element as HTMLInputElement).value).toBe('C:\\left')
    wrapper.unmount()
  })

  it('ignores an old directory response after I navigate to another location', async () => {
    const original = invoke.getMockImplementation()!
    let finish!: (entries: unknown[]) => void
    invoke.mockImplementation((command, payload) => command === 'list_files' && payload.path === 'C:/slow'
      ? new Promise(resolve => { finish = resolve }) : original(command, payload))
    const wrapper = mount(DualPaneFileManager)
    await flushPromises()
    const input = wrapper.get('[data-testid="file-manager-path-input-left"]')
    await input.setValue('C:/slow')
    await input.trigger('keydown', { key: 'Enter' })
    await input.setValue('C:/new')
    await input.trigger('keydown', { key: 'Enter' })
    await flushPromises()
    finish([{ path: 'C:/slow/old.txt', name: 'old.txt', is_dir: false, size: 1 }])
    await flushPromises()
    expect((input.element as HTMLInputElement).value).toBe('C:/new')
    expect(wrapper.text()).not.toContain('old.txt')
    wrapper.unmount()
  })

  it('blocks both directions during failed navigation and clears only the failed selection', async () => {
    const original = invoke.getMockImplementation()!
    invoke.mockImplementation((cmd, args) => cmd === 'list_files' && args.path === 'Z:/missing'
      ? Promise.reject(new Error('离线')) : original(cmd, args))
    const w = mount(DualPaneFileManager)
    await flushPromises()
    const fail = async (side: string) => {
      const input = w.get('[data-testid=file-manager-path-input-' + side + ']')
      await input.setValue('Z:/missing')
      await input.trigger('keydown', { key: 'Enter' })
      await flushPromises()
      expect(w.findAll('[data-file-pane=' + side + '] .file-row')).toHaveLength(0)
      expect(w.findAll('.transfer-bar button:enabled')).toHaveLength(0)
    }
    await w.get('[data-file-pane=left] .file-row').trigger('click')
    await fail('right')
    await w.get('[data-testid=pane-return-right]').trigger('click')
    await flushPromises()
    expect(w.findAll('[data-file-pane=left] .file-row.selected')).toHaveLength(1)
    await fail('left')
    await w.get('[data-testid=pane-return-left]').trigger('click')
    await flushPromises()
    expect(w.findAll('.file-row.selected')).toHaveLength(0)
    w.unmount()
  })

  it('lets me remove an unavailable bookmark without deleting files or changing the other pane', async () => {
    localStorage.setItem('long-saved-locations-v1', JSON.stringify({ bookmarks: ['Z:/missing'], recent: [] }))
    const original = invoke.getMockImplementation()!
    invoke.mockImplementation((command, payload) => command === 'list_files' && payload.path === 'Z:/missing'
      ? Promise.reject(new Error('目录不存在')) : original(command, payload))
    const wrapper = mount(DualPaneFileManager)
    await flushPromises()
    await wrapper.get('[data-testid="file-manager-path-input-left"]').trigger('focus')
    await wrapper.get('[data-testid="saved-location-left"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('.file-pane')[0].text()).toContain('目录不存在')
    expect((wrapper.get('[data-testid="file-manager-path-input-right"]').element as HTMLInputElement).value).toBe('D:\\')
    await wrapper.get('[data-testid="remove-unavailable-bookmark-left"]').trigger('click')
    expect(JSON.parse(localStorage.getItem('long-saved-locations-v1')!).bookmarks).toEqual([])
    expect(invoke.mock.calls.some(([command]) => /delete|recycle/.test(command))).toBe(false)
    wrapper.unmount()
  })

  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    invoke.mockReset()
    invoke.mockImplementation((command: string, payload?: any) => {
      if (command === 'file_manager_locations') return Promise.resolve([
        { name: '主目录', path: 'C:\\left', kind: 'home' },
        { name: 'D 盘', path: 'D:\\', kind: 'drive' },
      ])
      if (command === 'list_files') return Promise.resolve(payload.path === 'C:\\left' ? leftEntries : payload.path === 'D:\\' ? rightEntries : [])
      if (command === 'file_manager_copy') return Promise.resolve({ processed: 1, bytes: 2048 })
      return Promise.resolve(null)
    })
  })

  it('keeps existing numeric ordering, directory priority and collation ties', async () => {
    const original = invoke.getMockImplementation()!
    const entries = [
      { name: 'report-10.txt', is_dir: false },
      { name: '目录10', is_dir: true },
      { name: 'Café-2.txt', is_dir: false },
      { name: 'Cafe-2.txt', is_dir: false },
      { name: '目录2', is_dir: true },
      { name: 'report-2.txt', is_dir: false },
    ].map(entry => ({ ...entry, path: 'C:\\left\\' + entry.name, size: 1 }))
    invoke.mockImplementation((command, args) =>
      command === 'list_files' && args.path === 'C:\\left'
        ? Promise.resolve(entries)
        : original(command, args),
    )

    const wrapper = mount(DualPaneFileManager)
    await flushPromises()
    const rows = wrapper.findAll('[data-file-pane="left"] .file-row strong')
    expect(rows.map(row => row.text())).toEqual([
      '目录2', '目录10', 'Café-2.txt', 'Cafe-2.txt', 'report-2.txt', 'report-10.txt',
    ])
    wrapper.unmount()
  })

  it('opens as a real dual-pane disk browser instead of an archive dropzone', async () => {
    const wrapper = mount(DualPaneFileManager, { attachTo: document.body })
    await flushPromises()
    expect(wrapper.findAll('.file-pane')).toHaveLength(2)
    expect((wrapper.get('[data-testid="file-manager-path-input-left"]').element as HTMLInputElement).value).toBe('C:\\left')
    expect((wrapper.get('[data-testid="file-manager-path-input-right"]').element as HTMLInputElement).value).toBe('D:\\')
    expect(wrapper.text()).toContain('photos.zip')
    expect(wrapper.text()).not.toContain('把压缩包拖到这里')
    wrapper.unmount()
  })

  it('restores the source selection and explains a missing published archive', async () => {
    const position = (path: string, selectedPaths: string[] = []): FilePanePosition => ({
      path, selectedPaths, history: [path], historyIndex: 0, scrollTop: 0, selectionMode: false,
    })
    const wrapper = mount(DualPaneFileManager, { props: {
      returnRequest: {
        origin: { source: 'left', left: position('C:\\left', ['C:\\left\\notes.txt']), right: position('D:\\') },
        outputPath: 'D:/gone.zip',
      },
    } })
    await flushPromises()
    expect(wrapper.get('[data-entry-path="C:\\\\left\\\\notes.txt"]').classes()).toContain('selected')
    expect(useUIStore().notifications[0]?.message).toContain('找不到压缩结果')
    expect(wrapper.find('[data-entry-path="D:/gone.zip"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it.each(['escape', 'cancel', 'blur', 'change-source', 'drop'])('handles a cross-pane drag ending with %s', async ending => {
    const wrapper = mount(DualPaneFileManager, { attachTo: document.body })
    try {
      await flushPromises()
      const from = wrapper.findAll('.file-row').find(row => row.text().includes('notes.txt'))!
      const to = wrapper.get('[data-file-pane="right"]')
      const pointer = (type: string, x: number) => {
        const event = new MouseEvent(type, { bubbles: true, button: 0, clientX: x, clientY: 8 })
        Object.defineProperty(event, 'pointerId', { value: 1 })
        return event
      }
      from.element.dispatchEvent(pointer('pointerdown', 5))
      to.element.dispatchEvent(pointer('pointermove', 105))
      await flushPromises()
      expect(to.classes()).toContain('receiving')
      if (ending === 'escape') window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))
      if (ending === 'cancel') window.dispatchEvent(pointer('pointercancel', 105))
      if (ending === 'blur') window.dispatchEvent(new Event('blur'))
      if (ending === 'change-source') {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F5' }))
        await flushPromises()
      }
      to.element.dispatchEvent(pointer('pointerup', 106))
      await flushPromises()
      expect(to.classes()).not.toContain('receiving')
      const copies = invoke.mock.calls.filter(([cmd]) => cmd === 'file_manager_copy')
      if (ending === 'drop') {
        expect(copies).toEqual([['file_manager_copy', { sources: ['C:\\left\\notes.txt'], destination: 'D:\\' }]])
      } else expect(copies).toHaveLength(0)
    } finally { wrapper.unmount() }
  })

  it('does not copy into the underlying folder when the target archive is read-only', async () => {
    const wrapper = mount(DualPaneFileManager, { attachTo: document.body })
    try {
      await flushPromises()
      await wrapper.get('[data-file-pane="right"]').trigger('pointerdown')
      await wrapper.setProps({ archiveRequest: { id: 1, path: 'D:/read-only.rar' } })
      await flushPromises()
      const source = wrapper.findAll('.file-row').find(row => row.text().includes('notes.txt'))!
      await source.trigger('pointerdown')
      await source.trigger('click')
      const transfer = wrapper.get('.transfer-bar button')
      expect(transfer.text()).toContain('加入另一栏并另存')
      await transfer.trigger('click')
      await flushPromises()
      expect(useUIStore().notifications[0]?.message).toContain('可编辑的 ZIP 或 ZIPX')
      expect(invoke.mock.calls.some(([cmd]) => ['file_manager_copy', 'file_manager_move'].includes(cmd))).toBe(false)
      expect(source.classes()).toContain('selected')
    } finally { wrapper.unmount() }
  })

  it('retries just the unfinished paths and refreshes a filtered destination after a partial copy', async () => {
    const original = invoke.getMockImplementation()!
    const copied = { ...leftEntries[2], path: 'D:\\notes.txt' }
    let attempts = 0
    invoke.mockImplementation((command, payload) => {
      if (command === 'file_manager_copy' && !attempts++) return Promise.reject({
        processed: 1, failedName: 'photos.zip', message: '文件正在使用中', canRetry: true,
      })
      if (command === 'list_files' && payload.path === 'D:\\' && attempts) return Promise.resolve([...rightEntries, copied])
      return original(command, payload)
    })
    const wrapper = mount(DualPaneFileManager, { attachTo: document.body })
    try {
      await flushPromises()
      const right = wrapper.get('[data-file-pane="right"]')
      await right.get('.file-row').trigger('focusin')
      await right.get('.file-row').trigger('keydown', { key: 'f', ctrlKey: true })
      await wrapper.get('[data-find="right"]').setValue('Target')
      const left = wrapper.get('[data-file-pane="left"]')
      const [notes, zip] = left.findAll('.file-row').slice(1)
      await notes.trigger('click')
      await zip.trigger('click', { ctrlKey: true })
      await wrapper.get('.transfer-bar button').trigger('click')
      await flushPromises()
      expect(right.text()).toContain('notes.txt')
      expect(left.get('.file-row.selected').text()).toContain('photos.zip')
      expect(wrapper.get('.transfer-bar b').text()).toBe('1')
      const button = document.querySelector<HTMLButtonElement>('[data-testid="transfer-retry"]')!
      expect(button.textContent).toContain('继续复制 1 项')
      button.click()
      await flushPromises()
      expect(invoke.mock.calls.filter(([cmd]) => cmd === 'file_manager_copy').map(([, args]) => args.sources))
        .toEqual([['C:\\left\\notes.txt', 'C:\\left\\photos.zip'], ['C:\\left\\photos.zip']])
      // Modal teleports to body and remains mounted during its leave animation.
      await vi.waitFor(() => expect(document.querySelector('[data-testid="transfer-error"]')).toBeNull())
    } finally { wrapper.unmount() }
  })

  it('refreshes an inactive tab only when revisited, dropping a moved path from its selection', async () => {
    const original = invoke.getMockImplementation()!
    let moved = false
    invoke.mockImplementation((command, payload) => {
      if (command === 'file_manager_move') {
        moved = true
        return Promise.resolve({ processed: 1, bytes: 128 })
      }
      if (moved && command === 'list_files' && payload.path === 'C:\\left') return Promise.resolve(leftEntries.slice(0, 2))
      return original(command, payload)
    })
    const wrapper = mount(DualPaneFileManager, { attachTo: document.body })
    try {
      await flushPromises()
      const pane = wrapper.get('[data-file-pane="left"]')
      await pane.findAll('.file-row')[1].trigger('click')
      await pane.get('[data-testid="file-pane-tools-left"]').trigger('click')
      const add = Array.from(document.querySelectorAll<HTMLButtonElement>('.file-context button'))
        .find(button => button.textContent?.includes('新建标签'))!
      add.click()
      await flushPromises()
      expect(pane.findAll('.pane-tabs > div')).toHaveLength(2)
      await pane.findAll('.file-row')[1].trigger('click')
      invoke.mockClear()
      await wrapper.findAll('.transfer-bar button')[1].trigger('click')
      await flushPromises()
      const reads = () => invoke.mock.calls.filter(([cmd, args]) => cmd === 'list_files' && args.path === 'C:\\left')
      expect(reads()).toHaveLength(1)
      await pane.get('.pane-tabs button').trigger('click')
      await flushPromises()
      expect(reads()).toHaveLength(2)
      expect(pane.text()).not.toContain('notes.txt')
      expect(pane.findAll('.file-row.selected')).toHaveLength(0)
    } finally { wrapper.unmount() }
  })

  it('does not offer to move an item again after its output was already published', async () => {
    const original = invoke.getMockImplementation()!
    invoke.mockImplementation((command, payload) => command === 'file_manager_move'
      ? Promise.reject({ processed: 0, failedName: 'notes.txt', message: '源删除失败', canRetry: false })
      : original(command, payload))
    const wrapper = mount(DualPaneFileManager, { attachTo: document.body })
    try {
      await flushPromises()
      await wrapper.findAll('[data-file-pane="left"] .file-row')[1].trigger('click')
      await wrapper.findAll('.transfer-bar button')[1].trigger('click')
      await flushPromises()
      expect(document.querySelector('[data-testid="transfer-error"]')?.textContent).toContain('源删除失败')
      expect(document.querySelector('[data-testid="transfer-retry"]')).toBeNull()
    } finally { wrapper.unmount() }
  })

  it('distinguishes no matches from an empty folder, then clears the filter without changing directory', async () => {
    const wrapper = mount(DualPaneFileManager, { attachTo: document.body })
    try {
      await flushPromises()
      const pane = wrapper.get('[data-file-pane="left"]')
      await pane.get('.file-row').trigger('keydown', { key: 'f', ctrlKey: true })
      await pane.get('[data-find]').setValue('404')
      expect(pane.text()).toContain('没有匹配的文件或文件夹')
      expect(pane.text()).not.toContain('此文件夹为空')
      await pane.get('.clear-search').trigger('click')
      await flushPromises()
      expect(pane.findAll('.file-row')).toHaveLength(3)
      expect(document.activeElement).toBe(pane.get('.file-row').element)
    } finally { wrapper.unmount() }
  })

  it.each([
    ['示例.tar.gz', false, '示例'],
    ['.notes', false, '.notes'],
    ['v1.2', true, 'v1.2'],
  ])('selects the editable part of %s on rename', async (name, isDir, stem) => {
    const original = invoke.getMockImplementation()!
    invoke.mockImplementation((command, payload) => command === 'list_files' && payload.path === 'C:\\left'
      ? Promise.resolve([{ name, is_dir: isDir, path: 'C:\\left\\' + name }]) : original(command, payload))
    const wrapper = mount(DualPaneFileManager, { attachTo: document.body })
    try {
      await flushPromises()
      await wrapper.get('[data-file-pane="left"] .file-row').trigger('contextmenu')
      const action = Array.from(document.querySelectorAll<HTMLButtonElement>('.file-context button'))
        .find(button => button.textContent?.includes('重命名'))!
      action.click()
      await flushPromises()
      const input = document.querySelector<HTMLInputElement>('input[aria-label="名称"]')!
      expect(input.value.slice(input.selectionStart!, input.selectionEnd!)).toBe(stem)
    } finally { wrapper.unmount() }
  })

  it('copies the selected real path to the opposite pane and reports actual bytes', async () => {
    const wrapper = mount(DualPaneFileManager)
    await flushPromises()
    const archive = wrapper.findAll('.file-row').find(row => row.text().includes('photos.zip'))!
    await archive.trigger('click')
    await wrapper.findAll('.transfer-bar button')[0].trigger('click')
    await flushPromises()
    expect(invoke).toHaveBeenCalledWith('file_manager_copy', { sources: ['C:\\left\\photos.zip'], destination: 'D:\\' })
    expect(useUIStore().notifications[0]?.message).toContain('2.0 KB')
  })

  it('routes archive browsing and cross-pane extraction from the context menu', async () => {
    const wrapper = mount(DualPaneFileManager)
    await flushPromises()
    const archive = wrapper.findAll('.file-row').find(row => row.text().includes('photos.zip'))!
    await archive.trigger('contextmenu', { clientX: 20, clientY: 20 })
    await flushPromises()
    const extractButton = Array.from(document.body.querySelectorAll('.file-context button')).find(button => button.textContent?.includes('解压到另一栏')) as HTMLButtonElement
    extractButton.click()
    await flushPromises()
    expect(wrapper.emitted('extract')?.[0]).toEqual([['C:\\left\\photos.zip'], 'D:\\'])
    await archive.trigger('dblclick'); expect(wrapper.emitted('openArchive')?.[0]).toEqual(['C:\\left\\photos.zip'])
  })

  it('offers an explicit selection mode and clears it when exiting', async () => {
    const wrapper = mount(DualPaneFileManager)
    await flushPromises()
    await wrapper.get('[data-testid="file-manager-selection-mode-left"]').trigger('click')
    const leftRows = wrapper.findAll('.file-pane')[0].findAll('.file-row')
    await leftRows[0].trigger('click')
    await leftRows[1].trigger('click')
    expect(wrapper.findAll('.file-pane')[0].text()).toContain('已选择 2 项')
    await wrapper.get('[data-testid="file-manager-selection-mode-left"]').trigger('click')
    expect(wrapper.findAll('.file-pane')[0].text()).toContain('单击选择')
  })

  it('navigates with path breadcrumbs and opens the current folder in the other pane from blank space', async () => {
    const wrapper = mount(DualPaneFileManager, { attachTo: document.body })
    await flushPromises()
    const crumbs = wrapper.get('[data-testid="file-manager-breadcrumbs-left"]').findAll('button')
    expect(crumbs.map(crumb => crumb.text())).toEqual(['C:', 'left'])
    await crumbs[0].trigger('click')
    expect(invoke).toHaveBeenCalledWith('list_files', { path: 'C:\\' })

    await wrapper.findAll('.file-list')[1].trigger('contextmenu', { clientX: 30, clientY: 30 })
    await flushPromises()
    const sameFolder = document.body.querySelector('[data-testid="file-manager-open-same-other"]') as HTMLButtonElement
    expect(sameFolder).toBeTruthy()
    sameFolder.click()
    await flushPromises()
    expect(invoke).toHaveBeenCalledWith('list_files', { path: 'D:\\' })
    wrapper.unmount()
  })

  it('uses a styled editable location picker and navigates pasted paths with Enter', async () => {
    const wrapper = mount(DualPaneFileManager)
    await flushPromises()
    const input = wrapper.get('[data-testid="file-manager-path-input-left"]')
    expect(input.attributes('title')).toContain('粘贴路径')

    await input.trigger('focus')
    expect(wrapper.findAll('.location-menu')).toHaveLength(1)
    expect(wrapper.get('.location-menu').text()).toContain('主目录')
    expect(wrapper.get('.location-menu').text()).toContain('D 盘')

    await input.setValue('"E:\\Copied Path"')
    await input.trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(invoke).toHaveBeenCalledWith('list_files', { path: 'E:\\Copied Path' })
    expect((input.element as HTMLInputElement).value).toBe('E:\\Copied Path')
    expect(wrapper.find('.location-menu').exists()).toBe(false)
  })

  it('uses directional move icons for left and right context menus', async () => {
    const wrapper = mount(DualPaneFileManager, { attachTo: document.body })
    await flushPromises()
    await wrapper.findAll('.file-pane')[0].findAll('.file-row')[0].trigger('contextmenu', { clientX: 30, clientY: 30 })
    let move = Array.from(document.body.querySelectorAll('.file-context button')).find(button => button.textContent?.includes('移动到另一栏'))!
    expect(move.querySelector('i')?.classList.contains('pi-arrow-right')).toBe(true)
    await wrapper.findAll('.file-pane')[1].findAll('.file-row')[0].trigger('contextmenu', { clientX: 30, clientY: 30 })
    move = Array.from(document.body.querySelectorAll('.file-context button')).find(button => button.textContent?.includes('移动到另一栏'))!
    expect(move.querySelector('i')?.classList.contains('pi-arrow-left')).toBe(true)
    wrapper.unmount()
  })

  it.each([
    ['folder', 'Folder', 'C:\\left\\Folder'],
    ['archive', 'photos.zip', 'C:\\left\\photos.zip'],
    ['file', 'notes.txt', 'C:\\left\\notes.txt'],
  ])('opens a %s exact path in the Windows file manager from the context menu', async (_kind, name, path) => {
    const wrapper = mount(DualPaneFileManager, { attachTo: document.body })
    await flushPromises()
    const row = wrapper.findAll('.file-pane')[0].findAll('.file-row').find(candidate => candidate.text().includes(name))!
    await row.trigger('contextmenu', { clientX: 30, clientY: 30 })
    const systemOpen = document.body.querySelector('[data-testid="file-manager-open-system"]') as HTMLButtonElement
    expect(systemOpen).toBeTruthy()
    expect(systemOpen.textContent).toContain(name === 'Folder' ? '在文件管理器中打开' : '在文件管理器中定位')
    systemOpen.click()
    await flushPromises()
    expect(invoke).toHaveBeenCalledWith('open_in_explorer', { path })
    wrapper.unmount()
  })

  it('turns protected-folder property failures into a stable friendly prompt', async () => {
    let propertyAttempts = 0
    invoke.mockImplementation((command: string, payload?: any) => {
      if (command === 'file_manager_locations') return Promise.resolve([
        { name: '主目录', path: 'C:\\left', kind: 'home' },
        { name: 'D 盘', path: 'D:\\', kind: 'drive' },
      ])
      if (command === 'list_files') return Promise.resolve(payload.path === 'C:\\left' ? leftEntries : rightEntries)
      if (command === 'file_manager_properties') {
        propertyAttempts += 1
        if (propertyAttempts === 1) return Promise.reject(new Error('REPARSE_POINT_DENIED: raw internal backend detail'))
        return Promise.resolve({
          path: payload.path, name: 'notes.txt', isDir: false, bytes: 128,
          files: 1, directories: 0, modifiedUnixMs: 1,
        })
      }
      return Promise.resolve(null)
    })
    const wrapper = mount(DualPaneFileManager, { attachTo: document.body })
    await flushPromises()
    const folder = wrapper.findAll('.file-pane')[0].findAll('.file-row').find(candidate => candidate.text().includes('Folder'))!
    await folder.trigger('contextmenu', { clientX: 30, clientY: 30 })
    const properties = Array.from(document.body.querySelectorAll('.file-context button')).find(button => button.textContent?.includes('属性')) as HTMLButtonElement
    properties.click()
    await flushPromises()
    const notice = useUIStore().notifications[0]?.message
    expect(notice).toContain('系统保护或特殊文件夹')
    expect(notice).toContain('Windows 文件管理器')
    expect(notice).not.toContain('REPARSE_POINT_DENIED')
    expect(notice).not.toContain('raw internal backend detail')

    const file = wrapper.findAll('.file-pane')[0].findAll('.file-row').find(candidate => candidate.text().includes('notes.txt'))!
    await file.trigger('contextmenu', { clientX: 30, clientY: 30 })
    const nextProperties = Array.from(document.body.querySelectorAll('.file-context button')).find(button => button.textContent?.includes('属性')) as HTMLButtonElement
    nextProperties.click()
    await flushPromises()
    expect(document.body.querySelector('.properties-dialog')).toBeTruthy()
    expect(wrapper.find('[data-testid="file-manager-notice"]').exists()).toBe(false)
    expect(useUIStore().notifications[0]?.message).toBe(notice)
    wrapper.unmount()
  })
  it('keeps all shell paths in independent tabs, reading additional packages only on focus', async () => {
    const wrapper = mount(DualPaneFileManager, { props: {
      archiveRequest: { id: 1, path: 'C:\\left\\photos.zip', additionalPaths: ['D:\\books.zip', 'D:\\more.zip'] },
    } })
    await flushPromises()
    const pane = wrapper.get('[data-file-pane="left"]')
    expect(pane.findAll('.pane-tabs [aria-pressed]')).toHaveLength(3)
    expect(pane.findAll('[data-testid="pane-archive-stub"]')).toHaveLength(1)
    await pane.get('[title="D:\\\\books.zip"]').trigger('click')
    await flushPromises()
    expect(pane.findAll('[data-testid="pane-archive-stub"]').filter(row => row.isVisible()).map(row => row.text())).toEqual(['D:\\books.zip返回文件夹'])
    await pane.get('[aria-label="关闭 books.zip"]').trigger('click')
    expect(pane.findAll('.pane-tabs [aria-pressed]')).toHaveLength(2)
    expect(wrapper.get('[data-file-pane="right"]').text()).toContain('Target')
    wrapper.unmount()
  })

  it('round8 moves focus from search without opening files and restores the list with Escape', async () => {
    const wrapper = mount(DualPaneFileManager, { attachTo: document.body })
    await flushPromises()
    const pane = wrapper.get('[data-file-pane="left"]')
    await pane.get('.file-row').trigger('keydown', { key: 'f', ctrlKey: true })
    const field = pane.get('[data-find="left"]')
    await field.setValue('NOTES')
    await field.trigger('keydown', { key: 'Enter', isComposing: true })
    expect(document.activeElement).toBe(field.element)
    await field.trigger('keydown', { key: 'Enter' })
    await flushPromises()
    const match = pane.get('.file-row')
    expect(document.activeElement).toBe(match.element)
    await match.trigger('keydown', { key: 'Escape' })
    await flushPromises()
    expect(pane.find('[data-find="left"]').exists()).toBe(false)
    expect(pane.findAll('.file-row')).toHaveLength(3)
    expect(wrapper.get('[data-file-pane="right"]').text()).toContain('Target')
    wrapper.unmount()
  })

  it('limits select-all to visible search results and keeps the other pane intact', async () => {
    const wrapper = mount(DualPaneFileManager, { attachTo: document.body })
    await flushPromises()
    await wrapper.get('[data-file-pane="left"] .file-row').trigger('keydown', { key: 'f', ctrlKey: true })
    await wrapper.get('[data-find="left"]').setValue('NOTES')
    expect(wrapper.findAll('[data-file-pane="left"] .file-row')).toHaveLength(1)
    await wrapper.get('[data-file-pane="left"] .file-row').trigger('keydown', { key: 'a', ctrlKey: true })
    expect(wrapper.get('.transfer-bar b').text()).toBe('1')
    await wrapper.get('[data-find="left"]').trigger('keydown', { key: 'Escape' })
    expect(wrapper.findAll('[data-file-pane="left"] .file-row')).toHaveLength(3)
    expect(wrapper.get('[data-file-pane="right"]').text()).toContain('Target')
    wrapper.unmount()
  })

  it('keeps both panes and the opposite location/selection when entering and leaving an archive', async () => {
    const wrapper=mount(DualPaneFileManager); await flushPromises()
    await wrapper.get('[data-file-pane="right"] .file-row').trigger('click')
    wrapper.get('[data-file-pane="left"] > .file-pane-content .file-list').element.scrollTop=120
    const row=wrapper.findAll('[data-file-pane="left"] .file-row').find(row=>row.text().includes('photos.zip'))!
    await row.trigger('click'); await row.trigger('dblclick'); await flushPromises()
    expect(wrapper.findAll('.file-pane')).toHaveLength(2)
    expect(wrapper.get('[data-file-pane="left"] [data-testid="pane-archive-stub"]').text()).toContain('photos.zip')
    expect((wrapper.get('[data-testid="file-manager-path-input-right"]').element as HTMLInputElement).value).toBe('D:\\')
    expect(wrapper.get('[data-file-pane="right"] .file-row').classes()).toContain('selected')
    await wrapper.get('[data-testid="pane-leave-stub"]').trigger('click'); await flushPromises()
    expect(wrapper.get('[data-testid="pane-archive-stub"]').isVisible()).toBe(false)
    expect(wrapper.get('[data-file-pane="left"] > .file-pane-content .file-list').element.scrollTop).toBe(120)
    expect(wrapper.findAll('[data-file-pane="left"] .file-row').find(row=>row.text().includes('photos.zip'))!.classes()).toContain('selected')
    wrapper.unmount()
  })
  it('targets an external request to the active pane without replacing the other archive', async () => {
    const wrapper=mount(DualPaneFileManager,{props:{archiveRequest:{id:1,path:'C:\\left\\photos.zip'}}});await flushPromises()
    await wrapper.get('[data-file-pane="right"]').trigger('pointerdown')
    await wrapper.setProps({archiveRequest:{id:2,path:'D:\\second.zip',options:{focusEntryPath:'docs/a.txt',entryAction:'preview'}}});await flushPromises()
    expect(wrapper.findAll('[data-testid="pane-archive-stub"]')).toHaveLength(2)
    expect(wrapper.get('[data-file-pane="left"]').text()).toContain('photos.zip')
    expect(wrapper.get('[data-file-pane="right"]').text()).toContain('second.zip')
    wrapper.unmount()
  })
  it('opens common local text in a preview while keeping the file panes mounted', async () => {
    const original=invoke.getMockImplementation()!
    invoke.mockImplementation((command,args)=>command==='file_manager_preview_text'?Promise.resolve({content:'说明内容',encoding:'UTF-8',lineCount:1,totalSize:12,byteSize:12,truncated:false}):original(command,args))
    const wrapper=mount(DualPaneFileManager,{global:{stubs:{Teleport:true}}});await flushPromises()
    const row=wrapper.findAll('.file-row').find(row=>row.text().includes('notes.txt'))!
    await row.trigger('dblclick');await flushPromises()
    expect(wrapper.get('[data-testid="local-text-preview"]').text()).toBe('说明内容')
    expect(wrapper.findAll('.file-pane')).toHaveLength(2)
    expect(invoke).toHaveBeenCalledWith('file_manager_preview_text',{path:'C:\\left\\notes.txt'})
    expect(invoke.mock.calls.some(([command])=>command==='open_in_explorer')).toBe(false)
    await wrapper.get('[data-testid="local-preview-close"]').trigger('click');await flushPromises()
    expect(wrapper.find('[data-testid="local-file-preview"]').exists()).toBe(false)
    wrapper.unmount()
  })

})
