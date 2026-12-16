import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CompressionSettingsPanel from '../CompressionSettingsPanel.vue'
import type { CompressionOptions } from '@/stores/compression'

const invoke = vi.fn()
vi.mock('@tauri-apps/api/tauri', () => ({ invoke: (...args: unknown[]) => invoke(...args) }))

const vaultEntry = {
  id: 'vault-1',
  name: '常用归档密码',
  password: 'Archive!2026',
  notes: '项目文件',
  tags: ['archive'],
  category: 'Work',
  created_at: '2026-09-01T00:00:00Z',
  updated_at: '2026-09-01T00:00:00Z',
  last_used: null,
  favorite: true,
  use_count: 3,
  usage_history: {},
}

const settings = (overrides: Partial<CompressionOptions> = {}): CompressionOptions => ({
  format: 'zip',
  level: 6,
  password: '',
  filename: 'archive',
  splitArchive: false,
  splitSize: '1024',
  keepStructure: true,
  deleteAfter: false,
  verifyAfter: true,
  createSolidArchive: false,
  ...overrides,
})

const mountPanel = (modelValue: CompressionOptions, allowSplitArchive = true) => mount(CompressionSettingsPanel, {
  props: { modelValue, allowSplitArchive },
  global: {
    plugins: [createPinia()],
    stubs: {
      PasswordGeneratorDialog: true,
      ProfileSelector: true,
      ProfileManager: true,
      Teleport: true,
      Transition: false,
    },
  },
})

describe('CompressionSettingsPanel split archive settings', () => {
  it('allows LZOP numeric volumes while hiding strength and password controls', async () => {
    const wrapper=mountPanel(settings({format:'lzo'}));await flushPromises()
    expect(wrapper.find('[data-testid="compression-level-control"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="compression-password-input"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="compression-split-toggle"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.emitted('update:modelValue')).toBeUndefined();wrapper.unmount()
  })
  it('wim1527 keeps inherited numeric volumes and presents the no-password boundary without editing on open', async () => {
    const wrapper=mountPanel(settings({format:'wim',splitArchive:true,splitSize:'2'}));await flushPromises()
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    expect(wrapper.get('[data-testid="compression-split-toggle"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.get('[data-testid="compression-password-input"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="wim-volume-hint"]').text()).toContain('不是原生 SWM')
    expect(wrapper.get('input[type="range"]').attributes('disabled')).toBeDefined();expect(wrapper.text()).toContain('仅存储 · 去重')
    wrapper.unmount()
  })
  it('zpaq1526 keeps inherited volumes while engine capabilities are loading and does not emit an edit on open', async () => {
    const wrapper=mountPanel(settings({format:'zpaq',password:'原生密码',splitArchive:true,splitSize:'2'}))
    await flushPromises()
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    expect(wrapper.get('[data-testid="compression-split-toggle"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.get('[data-testid="zpaq-volume-hint"]').text()).toContain('任意一卷')
    wrapper.unmount()
  })
  it.each(['lz4.aes','br.aes','lz.aes','tar.lz4.aes','tar.br.aes','tar.lz.aes'])('keeps inherited %s password and volumes when opening a row', async format => {
    const wrapper = mountPanel(settings({ format, password: '中文 密码', splitArchive: true }))
    await flushPromises()
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    expect(wrapper.get('[data-testid="compression-split-toggle"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.get('[data-testid="compression-password-input"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.get('[data-testid="compression-filename-extension"]').text()).toBe('.' + format)
    wrapper.unmount()
  })
  it('keeps a native ZPAQ password while clearing unsupported inherited options', async () => {
    const wrapper = mountPanel(settings({ format: 'zpaq', password: '中文 密码', splitArchive: true, createSolidArchive: true, encryptFilenames: true }))
    await flushPromises()
    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toMatchObject({ format: 'zpaq', password: '中文 密码', splitArchive: true, createSolidArchive: false, encryptFilenames: false })
    expect(wrapper.get('[data-testid="compression-filename-extension"]').text()).toBe('.zpaq')
  })
  it.each(['cp932','cp936','cp950'] as const)('keeps %s through the real output encoding select without resetting password or split settings', async encoding => {
    const wrapper=mountPanel(settings({password:'test password',splitArchive:true}));await flushPromises()
    await wrapper.get('[data-testid="zip-password-encoding"]').trigger('click')
    const option=wrapper.findAll('[role="option"]').find(o=>o.text().includes(encoding.toUpperCase()))!
    expect(option).toBeDefined();await option.trigger('click');await flushPromises()
    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toMatchObject({zipPasswordEncoding:encoding,password:'test password',splitArchive:true})
    wrapper.unmount()
  })
  it('keeps inherited ZIP defaults until I change its method and preserves ZIPX password/split controls', async () => {
    const wrapper = mountPanel(settings({ splitArchive: true, password: 'secret' }))
    await flushPromises()
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    await wrapper.get('[data-testid="compression-zip-method"]').trigger('click')
    await wrapper.findAll('[role="option"]').find(option => option.text().includes('Zstandard'))!.trigger('click')
    await flushPromises()
    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toMatchObject({ format: 'zip', zipMethod: 'zstd', password: 'secret', splitArchive: true })
    await wrapper.setProps({ modelValue: settings({ format: 'zipx', password: 'secret', splitArchive: true, zipSplitMode: 'standard' }) })
    expect(wrapper.get('[data-testid="compression-zip-method"]').text()).toContain('XZ')
    expect(wrapper.get('[data-testid="compression-filename-extension"]').text()).toBe('.zipx')
    expect(wrapper.get('[data-testid="compression-zip-split-mode"]').text()).toContain('.zx01/.zipx')
    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).not.toMatchObject({ format: 'zipx', zipSplitMode: 'numeric' })
    expect(wrapper.find('[data-testid="zip-encryption"]').exists()).toBe(true)
    wrapper.unmount()
  })
  it('does not detach valid inherited settings merely by opening a LZIP row', async () => {
    const wrapper = mountPanel(settings({ format: 'tar.lz', splitArchive: true }))
    await flushPromises()
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    wrapper.unmount()
  })
  it.each(['lz', 'tar.lz'])('preserves numeric volumes while clearing unsupported encryption when opening %s', async format => {
    const wrapper = mountPanel(settings({ format, password: 'previous ZIP password', splitArchive: true, createSolidArchive: true, encryptFilenames: true }))
    await flushPromises()
    const changed = wrapper.emitted('update:modelValue')?.at(-1)?.[0]
    expect(changed).toMatchObject({ format, password: '', splitArchive: true, createSolidArchive: false, encryptFilenames: false })
    expect(wrapper.get('[data-testid="compression-split-toggle"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.get('[data-testid="compression-password-input"]').attributes('disabled')).toBeDefined()
    wrapper.unmount()
  })
  it('keeps RAR recovery protection collapsed until selected and emits it without changing other options', async () => {
    const wrapper=mountPanel(settings({format:'rar'})); await flushPromises()
    expect(wrapper.get('[data-testid="rar-recovery-settings"]').attributes('open')).toBeUndefined()
    await wrapper.get('[data-testid="rar-recovery-percent"]').trigger('click')
    await wrapper.findAll('[role="option"]').find(option=>option.text().includes('5%'))!.trigger('click'); await flushPromises()
    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toMatchObject({format:'rar',rarRecoveryPercent:5,password:'',keepStructure:true})
    await wrapper.get('[data-testid="rar-recovery-volumes"]').trigger('click')
    await wrapper.findAll('[role="option"]').find(option=>option.text()==='2 个恢复卷')!.trigger('click'); await flushPromises()
    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toMatchObject({format:'rar',rarRecoveryVolumes:2,password:'',keepStructure:true})
    await wrapper.setProps({modelValue:settings({format:'zip'})})
    expect(wrapper.find('[data-testid="rar-recovery-settings"]').exists()).toBe(false)
    wrapper.unmount()
  })
  it('keeps legacy numeric ZIP volumes by default and exposes standard disks as an explicit choice', async () => {
    const wrapper = mountPanel(settings({ splitArchive: true }))
    await flushPromises()
    const select = wrapper.get('[data-testid="compression-zip-split-mode"]')
    expect(select.text()).toContain('.zip.001')
    await select.trigger('click')
    await wrapper.findAll('[role="option"]').find(item => item.text().includes('标准 ZIP'))!.trigger('click')
    await flushPromises()
    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toMatchObject({ zipSplitMode: 'standard', splitArchive: true })
    await wrapper.setProps({ modelValue: settings({ format: '7z', splitArchive: true }) })
    expect(wrapper.find('[data-testid="compression-zip-split-mode"]').exists()).toBe(false)
    wrapper.unmount()
  })
  it('dismisses vault suggestions when the user types their own password', async () => {
    const wrapper = mountPanel(settings())
    await flushPromises()
    const input = wrapper.get('[data-testid="compression-password-input"]')
    await input.trigger('focus')
    expect(wrapper.find('.password-vault-menu').exists()).toBe(true)
    await input.setValue('my-password')
    await vi.waitFor(() => expect(wrapper.find('.password-vault-menu').exists()).toBe(false))
    wrapper.unmount()
  })
  it('defaults to AES and exposes weaker ZipCrypto only as an explicit selection', async () => {
    const wrapper = mountPanel(settings({ password: 'secret' }))
    await flushPromises()
    const select = wrapper.get('[data-testid="zip-encryption"]')
    expect(select.text()).toContain('AES-256')
    await select.trigger('click')
    const choice = wrapper.findAll('[role="option"]').find(item => item.text().includes('ZipCrypto'))
    expect(choice).toBeTruthy()
    await choice!.trigger('click'); await flushPromises()
    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toMatchObject({ zipEncryption: 'zipcrypto' })
    wrapper.unmount()
  })
  it('offers opt-in filename encryption only for 7Z and clears it on format change', async () => {
    const wrapper = mountPanel(settings({ format: '7z' }))
    await flushPromises()
    const toggle = wrapper.get('[data-testid="compression-encrypt-filenames"]')
    expect((toggle.element as HTMLInputElement).checked).toBe(false)
    await toggle.setValue(true)
    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toMatchObject({ encryptFilenames: true })
    await wrapper.setProps({ modelValue: settings({ format: 'zip', encryptFilenames: true }) })
    await flushPromises()
    expect(wrapper.find('[data-testid="compression-encrypt-filenames"]').exists()).toBe(false)
    wrapper.unmount()
  })
  beforeEach(() => {
    invoke.mockReset()
    invoke.mockImplementation(async (command: string) => {
      if (command === 'get_archive_engine_capabilities') {
        return {
          available: true,
          fullEngine: true,
          formats: [],
          browseExtensions: [],
          nestedExtensions: [],
          boundedPreviewFormats: [],
          imagePreviewExtensions: [],
          textPreviewExtensions: [],
          message: '',
        }
      }
      if (command === 'is_encrypted_password_service_unlocked') return true
      if (command === 'list_encrypted_passwords') return [vaultEntry]
      if (command === 'increment_encrypted_password_use_count') return { ...vaultEntry, use_count: 4 }
      return '{}'
    })
  })

  it('shows and edits split ZIP settings directly in each configuration panel', async () => {
    const wrapper = mountPanel(settings())
    await flushPromises()

    const section = wrapper.get('[data-testid="compression-split-settings"]')
    expect(section.text()).toContain('分卷压缩')
    expect(section.text()).toContain('关闭')

    await wrapper.get('[data-testid="compression-split-toggle"]').setValue(true)
    const size = wrapper.get('[data-testid="compression-split-size"]')
    expect((size.element as HTMLInputElement).value).toBe('1024')
    await size.setValue('512')

    const emitted = wrapper.emitted('update:modelValue')?.at(-1)?.[0] as CompressionOptions
    expect(emitted.splitArchive).toBe(true)
    expect(emitted.splitSize).toBe('512')
  })

  it('removes fast packing even when an old configuration enables it', async () => {
    const wrapper = mountPanel(settings({ fastPack: true }))
    expect(wrapper.find('[data-testid="compression-fast-pack"]').exists()).toBe(false)
    await wrapper.setProps({ modelValue: settings({ splitArchive: true, fastPack: true }) })
    expect(wrapper.text()).not.toContain('快速打包')
    wrapper.unmount()
  })

  it('keeps the setting visible and explains why it is unavailable', async () => {
    const wrapper = mountPanel(settings(), false)
    await flushPromises()

    const toggle = wrapper.get('[data-testid="compression-split-toggle"]')
    expect(toggle.attributes('disabled')).toBeDefined()
    await wrapper.get('button[aria-label="分卷压缩说明"]').trigger('click')
    expect(wrapper.get('[data-testid="compression-split-settings"]').text()).toContain('请先添加需要压缩的文件或文件夹')

    await wrapper.setProps({
      allowSplitArchive: true,
      modelValue: settings({ password: 'secret' }),
    })
    await flushPromises()
    expect(toggle.attributes('disabled')).toBeUndefined()
  })

  it.each(['zip', '7z', 'tar.aes', 'tar.gz.aes', 'tar.bz2.aes', 'tar.xz.aes', 'tar.zst.aes', 'gz.aes', 'bz2.aes', 'xz.aes', 'zst.aes'])('preserves %s split settings when entering, changing or clearing a password', async (format) => {
    const wrapper = mountPanel(settings({ format, splitArchive: true, splitSize: '128' }))
    await flushPromises()
    for (const password of ['中文密码 + !测试', 'second secret', '']) {
      await wrapper.get('[data-testid="compression-password-input"]').setValue(password)
      await flushPromises()
      const emitted = wrapper.emitted('update:modelValue')?.at(-1)?.[0] as CompressionOptions
      expect(emitted).toMatchObject({ password, splitArchive: true, splitSize: '128' })
      expect(wrapper.get('[data-testid="compression-split-toggle"]').attributes('disabled')).toBeUndefined()
    }
    await wrapper.setProps({ modelValue: settings({ format, password: 'template secret', splitArchive: true, splitSize: '256' }) })
    await flushPromises()
    expect((wrapper.get('[data-testid="compression-split-toggle"]').element as HTMLInputElement).checked).toBe(true)
    expect((wrapper.get('[data-testid="compression-split-size"]').element as HTMLInputElement).value).toBe('256')
  })

  it('opens the password vault list on focus and fills the selected password', async () => {
    const wrapper = mountPanel(settings())
    await flushPromises()

    await wrapper.get('[data-testid="compression-password-input"]').trigger('focus')
    const menu = wrapper.get('[data-testid="compression-password-vault-menu"]')
    expect(menu.text()).toContain('常用归档密码')
    expect(menu.text()).not.toContain('Archive!2026')
    const search = menu.get('input[type="search"]')
    await search.setValue('Archive!2026')
    expect(menu.text()).toContain('没有匹配')
    await search.setValue('项目文件')
    expect(menu.text()).toContain('常用归档密码')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()

    await wrapper.get('[data-testid="compression-vault-password-vault-1"]').trigger('click')
    await flushPromises()
    const emitted = wrapper.emitted('update:modelValue')?.at(-1)?.[0] as CompressionOptions
    expect(emitted.password).toBe('Archive!2026')
    expect(invoke).toHaveBeenCalledWith('increment_encrypted_password_use_count', { id: 'vault-1' })
    await new Promise(resolve => window.setTimeout(resolve, 180))
    expect(wrapper.find('[data-testid="compression-password-vault-menu"]').exists()).toBe(false)
  })
})

it('lzma1523 retains inherited numeric splitting and shows the sharing hint inline', async () => {
  const wrapper = mountPanel(settings({format:'lzma',splitArchive:true,splitSize:'64'}))
  await flushPromises()
  expect(wrapper.get('[data-testid="compression-split-toggle"]').attributes('disabled')).toBeUndefined()
  expect(wrapper.get('[data-testid="lzma-volume-hint"]').text()).toContain('.lzma.001')
  expect((wrapper.get('[data-testid="compression-split-size"]').element as HTMLInputElement).value).toBe('64')
  expect(wrapper.emitted('update:modelValue')).toBeUndefined()
})

it.each(['tar.lzma','lzma.aes','tar.lzma.aes'])('lzma1524 opens inherited %s in place without detaching settings',async format=>{
  invoke.mockImplementation(async (command: string) => command === 'get_archive_engine_capabilities' ? {available:true,fullEngine:true,formats:[],browseExtensions:[],nestedExtensions:[],boundedPreviewFormats:[],imagePreviewExtensions:[],textPreviewExtensions:[],message:''} : command === 'list_encrypted_passwords' ? [] : '{}')
  const wrapper=mountPanel(settings({format,password:format==='tar.lzma'?'':'secret',splitArchive:true,splitSize:'64'}))
  await flushPromises()
  expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  expect(wrapper.get('[data-testid="compression-split-toggle"]').attributes('disabled')).toBeUndefined()
  expect(wrapper.get('[data-testid="compression-filename-extension"]').text()).toBe('.'+format)
  if(format==='tar.lzma')expect(wrapper.get('[data-testid="lzma-volume-hint"]').text()).toContain('.tar.lzma.001')
  else expect(wrapper.get('[data-testid="aes-volume-hint"]').text()).toContain('Long解压')
  wrapper.unmount()
})

it('wim1531 selects an effective method while keeping volume configuration and disabling fake strength',async()=>{
  invoke.mockImplementation(async (command: string) => command === 'get_archive_engine_capabilities' ? {available:true,fullEngine:true,formats:[],browseExtensions:[],nestedExtensions:[],boundedPreviewFormats:[],imagePreviewExtensions:[],textPreviewExtensions:[],message:''} : ['list_encrypted_passwords','get_compression_profiles'].includes(command) ? [] : '{}')
  const wrapper=mountPanel(settings({format:'wim',splitArchive:true,splitSize:'2'}));await flushPromises();expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  await wrapper.get('[data-testid="compression-wim-method"]').trigger('click');const option=wrapper.findAll('[role="option"]').find(item=>item.text().includes('XPRESS'))!;await option.trigger('click');await flushPromises()
  expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toMatchObject({format:'wim',wimMethod:'xpress',splitArchive:true,splitSize:'2',password:''});expect(wrapper.get('input[type="range"]').attributes('disabled')).toBeDefined()
})

it('wim1532 selects an effective method while keeping volume configuration and disabling fake strength',async()=>{
  invoke.mockImplementation(async (command: string) => command === 'get_archive_engine_capabilities' ? {available:true,fullEngine:true,formats:[],browseExtensions:[],nestedExtensions:[],boundedPreviewFormats:[],imagePreviewExtensions:[],textPreviewExtensions:[],message:''} : ['list_encrypted_passwords','get_compression_profiles'].includes(command) ? [] : '{}')
  const wrapper=mountPanel(settings({format:'wim',splitArchive:true,splitSize:'2'}));await flushPromises();expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  await wrapper.get('[data-testid="compression-wim-method"]').trigger('click');const option=wrapper.findAll('[role="option"]').find(item=>item.text().includes('LZX'))!;await option.trigger('click');await flushPromises()
  expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toMatchObject({format:'wim',wimMethod:'lzx',splitArchive:true,splitSize:'2',password:''});expect(wrapper.get('input[type="range"]').attributes('disabled')).toBeDefined()
})

it('wim1533 selects an effective method while keeping volume configuration and disabling fake strength',async()=>{
  invoke.mockImplementation(async (command: string) => command === 'get_archive_engine_capabilities' ? {available:true,fullEngine:true,formats:[],browseExtensions:[],nestedExtensions:[],boundedPreviewFormats:[],imagePreviewExtensions:[],textPreviewExtensions:[],message:''} : ['list_encrypted_passwords','get_compression_profiles'].includes(command) ? [] : '{}')
  const wrapper=mountPanel(settings({format:'wim',splitArchive:true,splitSize:'2'}));await flushPromises();expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  await wrapper.get('[data-testid="compression-wim-method"]').trigger('click');const option=wrapper.findAll('[role="option"]').find(item=>item.text().includes('LZMS'))!;await option.trigger('click');await flushPromises()
  expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toMatchObject({format:'wim',wimMethod:'lzms',splitArchive:true,splitSize:'2',password:''});expect(wrapper.get('input[type="range"]').attributes('disabled')).toBeDefined()
})

it('zip1535 selects PPMd inline and displays the effective minimum strength without changing other settings',async()=>{
 invoke.mockImplementation(async (command:string)=>command==='get_archive_engine_capabilities'?{available:true,fullEngine:true,formats:[],browseExtensions:[],nestedExtensions:[],boundedPreviewFormats:[],imagePreviewExtensions:[],textPreviewExtensions:[],message:''}:['list_encrypted_passwords','get_compression_profiles'].includes(command)?[]:'{}')
 const wrapper=mountPanel(settings({format:'zip',level:0,splitArchive:true,splitSize:'2',password:'keep'}));await flushPromises();await wrapper.get('[data-testid="compression-zip-method"]').trigger('click');await wrapper.findAll('[role="option"]').find(o=>o.text().includes('PPMd'))!.trigger('click');await flushPromises();const update=wrapper.emitted('update:modelValue')?.at(-1)?.[0];expect(update).toMatchObject({zipMethod:'ppmd',level:0,password:'keep',splitSize:'2'});await wrapper.setProps({modelValue:update});expect(wrapper.text()).toContain('1 / 9');expect(wrapper.get('[data-testid="zip-ppmd-memory"]').text()).toContain('1 MiB');await wrapper.setProps({modelValue:{...update,level:9}});expect(wrapper.get('[data-testid="zip-ppmd-memory"]').text()).toContain('256 MiB')
})

it('zip1534 selects BZip2 inline and displays the effective minimum strength without changing other settings',async()=>{
 invoke.mockImplementation(async (command:string)=>command==='get_archive_engine_capabilities'?{available:true,fullEngine:true,formats:[],browseExtensions:[],nestedExtensions:[],boundedPreviewFormats:[],imagePreviewExtensions:[],textPreviewExtensions:[],message:''}:['list_encrypted_passwords','get_compression_profiles'].includes(command)?[]:'{}')
 const wrapper=mountPanel(settings({format:'zip',level:0,splitArchive:true,splitSize:'2',password:'keep'}));await flushPromises();await wrapper.get('[data-testid="compression-zip-method"]').trigger('click');await wrapper.findAll('[role="option"]').find(o=>o.text().includes('BZip2'))!.trigger('click');await flushPromises();const update=wrapper.emitted('update:modelValue')?.at(-1)?.[0];expect(update).toMatchObject({zipMethod:'bzip2',level:0,password:'keep',splitSize:'2'});await wrapper.setProps({modelValue:update});expect(wrapper.text()).toContain('1 / 9')
})

it('zip1538 selects LZMA inline and displays the effective minimum strength without changing other settings',async()=>{
 invoke.mockImplementation(async (command:string)=>command==='get_archive_engine_capabilities'?{available:true,fullEngine:true,formats:[],browseExtensions:[],nestedExtensions:[],boundedPreviewFormats:[],imagePreviewExtensions:[],textPreviewExtensions:[],message:''}:['list_encrypted_passwords','get_compression_profiles'].includes(command)?[]:'{}')
 const wrapper=mountPanel(settings({format:'zip',level:0,splitArchive:true,splitSize:'2',password:'keep'}));await flushPromises();await wrapper.get('[data-testid="compression-zip-method"]').trigger('click');await wrapper.findAll('[role="option"]').find(o=>o.text().includes('LZMA'))!.trigger('click');await flushPromises();const update=wrapper.emitted('update:modelValue')?.at(-1)?.[0];expect(update).toMatchObject({zipMethod:'lzma',level:0,password:'keep',splitSize:'2'});await wrapper.setProps({modelValue:update});expect(wrapper.text()).toContain('1 / 9');expect(wrapper.get('[data-testid="zip-lzma-memory"]').text()).toContain('1 MiB');await wrapper.setProps({modelValue:{...update,level:9}});expect(wrapper.get('[data-testid="zip-lzma-memory"]').text()).toContain('64 MiB')
})

it('wim1539 selects an effective method while keeping volume configuration and disabling fake strength',async()=>{
  invoke.mockImplementation(async (command: string) => command === 'get_archive_engine_capabilities' ? {available:true,fullEngine:true,formats:[],browseExtensions:[],nestedExtensions:[],boundedPreviewFormats:[],imagePreviewExtensions:[],textPreviewExtensions:[],message:''} : ['list_encrypted_passwords','get_compression_profiles'].includes(command) ? [] : '{}')
  const wrapper=mountPanel(settings({format:'wim',splitArchive:true,splitSize:'2'}));await flushPromises();expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  await wrapper.get('[data-testid="compression-wim-method"]').trigger('click');const option=wrapper.findAll('[role="option"]').find(item=>item.text().includes('固实归档'))!;await option.trigger('click');await flushPromises()
  expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toMatchObject({format:'wim',wimMethod:'solid',splitArchive:true,splitSize:'2',password:''});expect(wrapper.get('input[type="range"]').attributes('disabled')).toBeDefined()
})

it('wim1539 ESD displays its fixed solid method without detaching inherited settings',async()=>{
 invoke.mockImplementation(async (command:string)=>command==='get_archive_engine_capabilities'?{available:true,fullEngine:true,formats:[],browseExtensions:[],nestedExtensions:[],boundedPreviewFormats:[],imagePreviewExtensions:[],textPreviewExtensions:[],message:''}:['list_encrypted_passwords','get_compression_profiles'].includes(command)?[]:'{}')
 const wrapper=mountPanel(settings({format:'esd',wimMethod:'store',splitArchive:true,splitSize:'2'}));await flushPromises();expect(wrapper.get('[data-testid="compression-wim-method"]').text()).toContain('固实归档');expect(wrapper.get('[data-testid="wim-solid-hint"]').text()).toContain('640 MiB');expect(wrapper.get('[data-testid="compression-filename-extension"]').text()).toBe('.esd');expect(wrapper.get('[data-testid="compression-password-input"]').attributes('disabled')).toBeDefined();expect(wrapper.get('input[type="range"]').attributes('disabled')).toBeDefined();expect(wrapper.emitted('update:modelValue')).toBeUndefined();wrapper.unmount()
})
