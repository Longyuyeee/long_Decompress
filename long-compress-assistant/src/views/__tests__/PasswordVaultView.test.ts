import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { usePasswordStore } from '@/stores/password'
import PasswordVaultView from '../PasswordVaultView.vue'

const mocks = vi.hoisted(() => ({ invoke: vi.fn() }))
const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})

vi.mock('@tauri-apps/api/tauri', () => ({ invoke: mocks.invoke }))
vi.mock('@/composables/useTauriCommands', () => ({
  useTauriCommands: () => ({ exportPasswords: vi.fn(), importPasswords: vi.fn() }),
}))

const mountView = () => mount(PasswordVaultView, {
  global: {
    plugins: [createPinia()],
    stubs: { PasswordEntryModal: true, Transition: true },
  },
})

describe('PasswordVaultView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === 'load_app_settings') return '{}'
      if (command === 'is_encrypted_password_service_unlocked') return false
      if (command === 'ensure_encrypted_password_service') throw new Error('not initialized')
      if (command === 'list_encrypted_passwords' || command === 'list_password_groups') return []
      return undefined
    })
  })

  it('shows the entire confirmed set and sends it only once even during a second click', async () => {
    const entries = ['甲', '乙', '丙'].map((name, i) => ({
      id: 'id' + i, name, password: 'private-fixture', tags: [], updated_at: 'v' + i, use_count: 0,
    }))
    let finish!: () => void
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === 'is_encrypted_password_service_unlocked') return true
      if (command === 'list_encrypted_passwords') return entries
      if (command === 'clear_encrypted_passwords') return new Promise<void>(resolve => { finish = resolve })
    })
    const w = mountView()
    try {
      await flushPromises()
      await w.get('.vault-search input').setValue('甲')
      await w.get('.vault-operation:last-child').trigger('click')
      await flushPromises()
      const copy = document.querySelector('[data-testid=vault-confirm]')!
      expect(copy.textContent).toContain('全部 3 条')
      expect(copy.textContent).toContain('另外 2 条')
      expect(copy.textContent).not.toContain('private-fixture')
      const confirm = document.querySelector<HTMLButtonElement>('[role=dialog] .sheet-danger')!
      confirm.click()
      confirm.click()
      await flushPromises()
      expect(confirm.disabled).toBe(true)
      expect(mocks.invoke.mock.calls.filter(([cmd]) => cmd === 'clear_encrypted_passwords')).toEqual([
        ['clear_encrypted_passwords', { expected: { id0: 'v0', id1: 'v1', id2: 'v2' } }],
      ])
      finish()
      await flushPromises()
      expect(w.findAll('tbody tr')).toHaveLength(0)
      expect((w.get('.vault-search input').element as HTMLInputElement).value).toBe('')
    } finally {
      w.unmount()
    }
  })

  it('identifies a row by name and position without revealing a password and cancels harmlessly', async () => {
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === 'is_encrypted_password_service_unlocked') return true
      if (command === 'list_encrypted_passwords') return [1, 2].map(n => ({
        id: String(n), name: '同名条目', password: 'private-fixture-' + n, tags: [], use_count: 0,
      }))
    })
    const w = mountView()
    try {
      await flushPromises()
      await w.get('#vault-row-2 .vault-more').trigger('click')
      await flushPromises()
      document.querySelector<HTMLButtonElement>('.vault-actions-panel button:last-child')!.click()
      await flushPromises()
      const copy = document.querySelector('[data-testid=vault-confirm]')!
      expect(copy.textContent).toContain('同名条目')
      expect(copy.textContent).toContain('第 2 条')
      expect(copy.textContent).not.toContain('private-fixture')
      document.querySelector<HTMLButtonElement>('[role=dialog] .sheet-cancel')!.click()
      await flushPromises()
      expect(w.findAll('tbody tr')).toHaveLength(2)
      expect(mocks.invoke.mock.calls.some(([cmd]) => cmd === 'delete_encrypted_password')).toBe(false)
    } finally {
      w.unmount()
    }
  })

  it('shows a stable skeleton until the first vault check finishes', async () => {
    let resolveStatus: ((value: boolean) => void) | undefined
    mocks.invoke.mockImplementation((command: string) => {
      if (command === 'load_app_settings') return Promise.resolve('{}')
      if (command === 'is_encrypted_password_service_unlocked') {
        return new Promise<boolean>(resolve => { resolveStatus = resolve })
      }
      if (command === 'list_encrypted_passwords' || command === 'list_password_groups') return Promise.resolve([])
      if (command === 'ensure_encrypted_password_service') return Promise.reject(new Error('not initialized'))
      return Promise.resolve(undefined)
    })
    const wrapper = mountView()

    expect(wrapper.find('[aria-busy="true"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('保险箱为空')
    resolveStatus?.(true)
    await flushPromises()

    expect(wrapper.find('[aria-busy="true"]').exists()).toBe(false)
  })

  it('does not expose manual lock or master-password controls when initialization fails', async () => {
    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.find('input[type="text"]').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('密码保险箱暂时不可用')
    expect(wrapper.text()).toContain('重新加载')
    expect(wrapper.text()).not.toContain('锁定保险箱')
    expect(wrapper.text()).not.toContain('解锁保险箱')
    expect(wrapper.find('input[autocomplete="current-password"]').exists()).toBe(false)
  })

  it('retries automatic initialization without exposing the installation key', async () => {
    const wrapper = mountView()
    await flushPromises()

    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === 'is_encrypted_password_service_unlocked') return false
      if (command === 'ensure_encrypted_password_service') return true
      if (command === 'list_encrypted_passwords' || command === 'list_password_groups') return []
      return undefined
    })
    await wrapper.findAll('button').find(button => button.text().includes('重新加载'))!.trigger('click')
    await flushPromises()

    expect(mocks.invoke).toHaveBeenCalledWith('ensure_encrypted_password_service')
    expect(mocks.invoke).not.toHaveBeenCalledWith('unlock_encrypted_password_service', expect.anything())
    expect(wrapper.text()).not.toContain('密码保险箱暂时不可用')
  })

  it('masks passwords by default and reveals only the requested entry', async () => {
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === 'load_app_settings') return '{}'
      if (command === 'is_encrypted_password_service_unlocked') return true
      if (command === 'list_encrypted_passwords') {
        return [{
          id: 'entry-1',
          name: '测试密码',
          password: 'Secret!123',
          notes: '测试备注',
          tags: [],
          category: 'Other',
          strength: 'Medium',
          created_at: '2026-01-01T00:00:00.000Z',
          updated_at: '2026-01-01T00:00:00.000Z',
          favorite: false,
          use_count: 0,
          custom_fields: [],
        }]
      }
      if (command === 'list_password_groups') return []
      return undefined
    })
    const wrapper = mountView()
    await flushPromises()

    const columns = wrapper.findAll('colgroup').at(0)!.findAll('col')
    expect(columns.map(column => column.classes()[0])).toEqual([
      'vault-col-name',
      'vault-col-password',
      'vault-col-notes',
      'vault-col-usage',
      'vault-col-actions',
    ])
    expect(wrapper.get('[data-testid="vault-usage-header"]').classes()).toContain('whitespace-nowrap')
    expect(wrapper.text()).not.toContain('Secret!123')
    await wrapper.find('[aria-label="显示密码"]').trigger('click')
    expect(wrapper.text()).toContain('Secret!123')
    expect(wrapper.find('[aria-label="复制密码"]').exists()).toBe(true)
    expect(wrapper.find('[aria-label="隐藏密码"]').exists()).toBe(true)
    await wrapper.find('[aria-label="隐藏密码"]').trigger('click')
    expect(wrapper.text()).not.toContain('Secret!123')
    expect(wrapper.text()).toContain('**********')
    expect(wrapper.find('[aria-label="显示密码"]').exists()).toBe(true)

    await wrapper.find('[aria-label="显示密码"]').trigger('click')
    expect(wrapper.text()).toContain('Secret!123')

    await wrapper.get('[data-testid="vault-toggle-all-passwords"]').trigger('click')
    expect(wrapper.text()).not.toContain('Secret!123')
    expect(wrapper.get('[data-testid="vault-toggle-all-passwords"]').attributes('aria-label')).toBe('显示全部密码')
    await wrapper.get('[data-testid="vault-toggle-all-passwords"]').trigger('click')
    expect(wrapper.text()).toContain('Secret!123')
  })

  it('does not reveal added or replaced secrets during a temporary reveal', async () => {
    const entry = {id:'photo',name:'作品集',password:'old-fixture',tags:[],use_count:1}
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === 'load_app_settings') return '{}'
      if (command === 'is_encrypted_password_service_unlocked') return true
      if (command === 'list_encrypted_passwords') return [entry]
      if (command === 'update_encrypted_password') return {
        ...entry, password:'changed-fixture', previous:{...entry,id:'backup',name:'作品集旧版'},
      }
    })
    const wrapper = mountView()
    await flushPromises()
    const vault = usePasswordStore()
    const all = wrapper.get('[data-testid="vault-toggle-all-passwords"]')
    await wrapper.get('[aria-label="显示密码"]').trigger('click')
    await vault.updatePassword('photo', {password:'changed-fixture'}, true)
    await flushPromises()
    expect(wrapper.findAll('tbody tr')).toHaveLength(2)
    expect(wrapper.text()).not.toContain('old-fixture')
    expect(wrapper.text()).not.toContain('changed-fixture')
    expect(all.attributes('aria-label')).toBe('显示全部密码')
    await all.trigger('click')
    expect(wrapper.text()).toContain('changed-fixture')
    vault.entries.unshift({...vault.entries[0],id:'another',name:'文档',password:'other-fixture'})
    await flushPromises()
    expect(wrapper.text()).not.toContain('other-fixture')
    window.dispatchEvent(new Event('blur'))
    await flushPromises()
    expect(wrapper.text()).not.toContain('changed-fixture')
    wrapper.unmount()
  })

  it('refreshes backend usage and assigns it to the current local day before opening analytics', async () => {
    const now = new Date()
    const localDay = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    let listCalls = 0
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === 'load_app_settings') return '{}'
      if (command === 'is_encrypted_password_service_unlocked') return true
      if (command === 'list_encrypted_passwords') {
        const fresh = listCalls++ > 0
        return [{
          id: 'entry-live-usage',
          name: '实时使用密码',
          password: 'Secret!123',
          notes: '',
          tags: [],
          category: 'Other',
          strength: 'Strong',
          created_at: '2026-01-01T00:00:00.000Z',
          updated_at: new Date().toISOString(),
          last_used: fresh ? new Date().toISOString() : null,
          favorite: false,
          use_count: fresh ? 1 : 0,
          usage_history: fresh ? { [localDay]: 1 } : {},
          custom_fields: [],
        }]
      }
      if (command === 'list_password_groups') return []
      return undefined
    })
    const wrapper = mountView()
    await flushPromises()

    await wrapper.get('[data-testid="vault-analytics-trigger"]').trigger('click')
    await flushPromises()
    const modal = document.querySelector('[data-testid="vault-analytics-modal"]')
    const sevenDayButton = modal?.querySelector('[data-testid="vault-range-7d"]') as HTMLButtonElement
    sevenDayButton.click()
    await flushPromises()
    const usageCounts = Array.from(modal?.querySelectorAll('[data-testid="vault-usage-day-count"]') || [])

    expect(listCalls).toBeGreaterThanOrEqual(2)
    expect(usageCounts.at(-1)?.textContent).toBe('1')
    expect(modal?.querySelector('[data-testid="vault-range-usage-total"]')?.textContent).toContain('1')
    wrapper.unmount()
  })

  it('opens the vault panorama and switches to entry lifecycle analytics', async () => {
    const today = new Date().toISOString()
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === 'load_app_settings') return '{}'
      if (command === 'is_encrypted_password_service_unlocked') return true
      if (command === 'list_encrypted_passwords') {
        return [
          {
            id: 'entry-analytics-1',
            name: '生产环境密码',
            password: 'Secure!Password123',
            notes: '核心服务',
            tags: ['production'],
            category: 'Work',
            strength: 'Strong',
            created_at: '2025-01-01T00:00:00.000Z',
            updated_at: '2026-07-01T00:00:00.000Z',
            last_used: '2026-07-28T00:00:00.000Z',
            favorite: true,
            use_count: 12,
            custom_fields: [],
            usage_history: { '2026-07-28': 3 },
          },
          {
            id: 'entry-analytics-2',
            name: '备用密码',
            password: 'short',
            notes: '',
            tags: [],
            category: 'Other',
            strength: 'Weak',
            created_at: '2024-01-01T00:00:00.000Z',
            updated_at: '2024-01-01T00:00:00.000Z',
            last_used: null,
            favorite: false,
            use_count: 0,
            custom_fields: [],
          },
          {
            id: 'entry-analytics-3',
            name: '旧历史兼容密码',
            password: 'Legacy!Password123',
            notes: '',
            tags: [],
            category: 'Personal',
            strength: 'Strong',
            created_at: '2026-01-01T00:00:00.000Z',
            updated_at: today,
            last_used: today,
            favorite: false,
            use_count: 3,
            usage_history: {},
            custom_fields: [],
          },
        ]
      }
      if (command === 'list_password_groups') return []
      return undefined
    })
    const wrapper = mountView()
    await flushPromises()

    await wrapper.get('[data-testid="vault-analytics-trigger"]').trigger('click')
    await flushPromises()

    let modal = document.querySelector('[data-testid="vault-analytics-modal"]')
    expect(modal?.textContent).toContain('密码使用统计')
    expect(modal?.textContent).toContain('使用频率分布')
    expect(modal?.textContent).toContain('使用次数趋势')
    expect(modal?.textContent).toContain('密码整理情况')
    expect(modal?.textContent).toContain('近 35 天使用情况')
    expect(modal?.textContent).toContain('上次使用时间')
    expect(modal?.textContent).toContain('密码概况')
    expect(modal?.textContent).not.toContain('密码强度分布')
    expect(modal?.textContent).not.toContain('风险雷达')
    expect(modal?.querySelector('[data-testid="vault-activity-heatmap"]')).toBeTruthy()
    expect(modal?.querySelector('[data-testid="vault-hit-recency-breakdown"]')).toBeTruthy()
    expect(modal?.querySelector('[data-testid="vault-action-insights"]')?.textContent).toContain('尚未使用')
    expect(modal?.textContent).toContain('历史统计')
    expect(modal?.textContent).toContain('距首次保存')
    expect(modal?.textContent).toContain('平均每月使用次数')
    expect(modal?.querySelector('[data-testid="vault-range-7d"]')).toBeTruthy()
    expect(modal?.querySelector('[data-testid="vault-range-30d"]')).toBeTruthy()
    expect(modal?.querySelector('[data-testid="vault-range-90d"]')).toBeTruthy()
    const sevenDayButton = modal?.querySelector('[data-testid="vault-range-7d"]') as HTMLButtonElement
    sevenDayButton.click()
    await flushPromises()
    modal = document.querySelector('[data-testid="vault-analytics-modal"]')
    const usageCounts = Array.from(modal?.querySelectorAll('[data-testid="vault-usage-day-count"]') || [])
    expect(usageCounts[usageCounts.length - 1]?.textContent).toBe('1')
    const allRangeButton = modal?.querySelector('[data-testid="vault-range-all"]') as HTMLButtonElement
    allRangeButton.click()
    await flushPromises()
    modal = document.querySelector('[data-testid="vault-analytics-modal"]')
    expect(modal?.querySelector('[data-testid="vault-range-usage-total"]')?.textContent).toContain('4')
    expect(modal?.querySelector('[data-testid="vault-unverified-count"]')?.textContent).toBe('1')

    ;(modal?.querySelector('[aria-label="关闭"]') as HTMLButtonElement)?.click()
    await flushPromises()
    await wrapper.get('[data-testid="vault-entry-usage"]').trigger('click')
    await flushPromises()

    modal = document.querySelector('[data-testid="vault-analytics-modal"]')
    expect(modal?.textContent).toContain('生产环境密码')
    expect(modal?.querySelector('[data-testid="vault-entry-profile"]')).toBeTruthy()
    expect(modal?.querySelector('[data-testid="vault-entry-hit-timeline"]')).toBeTruthy()
    expect(modal?.textContent).toContain('近 14 天使用次数')
    expect(modal?.textContent).toContain('密码详情')
    expect(modal?.textContent).toContain('核心服务')
    expect(modal?.textContent).not.toContain('使用频率分布')
    expect(modal?.textContent).not.toContain('密码分类')
    expect(modal?.textContent).not.toContain('密码长度')
  }, 12_000)
})

void consoleError
