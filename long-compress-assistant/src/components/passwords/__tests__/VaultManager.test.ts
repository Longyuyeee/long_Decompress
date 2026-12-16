import { beforeEach, it, expect, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { mount, flushPromises } from '@vue/test-utils'
import { invoke } from '@tauri-apps/api/tauri'
import { usePasswordStore } from '@/stores/password'
import { applyScope, emptyScope, scopeMatches } from '@/utils/vaultScope'
import { activateBackup, backupBeforeChange, backupFolder, stopBackup } from '@/utils/vaultBackup'
import VaultManager from '../VaultManager.vue'

vi.mock('@tauri-apps/api/tauri', () => ({ invoke: vi.fn() }))
vi.mock('@tauri-apps/api/dialog', () => ({ open: async () => 'D:/saved.json', save: async () => null }))
vi.mock('@/stores/app', () => ({ useAppStore: () => ({ setSuccess: vi.fn() }) }))
beforeEach(() => {
  stopBackup()
  vi.mocked(invoke).mockReset()
  setActivePinia(createPinia())
})
it('matches only a complete scope, respects path component boundaries and preserves tags', () => {
  const rule = { folder: 'D:\\work', name: '设计', batch: true, workflow: '交付' }
  const tags = applyScope(['已有'], rule)
  expect(applyScope(tags, emptyScope())).toEqual(['已有'])
  expect(scopeMatches({tags}, ['d:/WORK/设计.zip'], true, '交付')).toBe(true)
  expect(scopeMatches({tags}, ['D:/works/设计.zip'], true, '交付')).toBe(false)
  expect(scopeMatches({tags}, ['D:/work/设计.zip'], false, '交付')).toBe(false)
  expect(scopeMatches({tags}, ['D:/work/设计.zip'], true)).toBe(false)
  expect(scopeMatches({tags}, ['D:/work/设计.zip', 'D:/work/其他.zip'], true, '交付')).toBe(false)
})
it('enables automatic encrypted backups only on success and pauses a destructive action on failure', async () => {
  vi.mocked(invoke).mockRejectedValueOnce(Error())
  await expect(activateBackup('D:/backup', 'sample')).rejects.toThrow()
  expect(backupFolder.value).toBe('')
  vi.mocked(invoke).mockResolvedValueOnce(true)
  await activateBackup('D:/backup', 'sample')
  expect(invoke).toHaveBeenCalledWith('export_passwords_command', expect.objectContaining({encrypt: true, exportPassword: 'sample'}))
  vi.mocked(invoke).mockRejectedValueOnce(Error())
  await expect(usePasswordStore().clearAll()).rejects.toThrow('备份失败')
  expect(invoke).not.toHaveBeenCalledWith('clear_encrypted_passwords')
  stopBackup()
  await backupBeforeChange()
  expect(invoke).toHaveBeenCalledTimes(3)
})
it('reviews first, selects only new rows, clears stale review on credential change and supports cancellation', async () => {
  const rows = ['new','duplicate','conflict','invalid'].map((status,index) => ({ index, status, name: '测试' + index }))
  vi.mocked(invoke).mockResolvedValue({rows, revision: 'r1', imported: 0})
  const wrapper = mount(VaultManager, { props: { mode:'import' }, global: { stubs:{
    Modal:{template:'<div><slot/><slot name="footer"/></div>'},
  } } })
  await wrapper.get('button').trigger('click')
  await flushPromises()
  await wrapper.get('input[type=password]').setValue('sample')
  await wrapper.findAll('button').at(-1)!.trigger('click')
  await flushPromises()
  expect(wrapper.text()).toContain('已选 1 / 4')
  expect(invoke).toHaveBeenCalledWith('review_password_backup', expect.objectContaining({selection:null, revision:null}))
  await wrapper.get('input[type=password]').setValue('changed')
  expect(wrapper.text()).not.toContain('已选')
  await wrapper.findAll('button').find(item=>item.text()==='取消')!.trigger('click')
  expect(wrapper.emitted('close')).toBeTruthy()
  expect(invoke).toHaveBeenCalledTimes(1)
})
