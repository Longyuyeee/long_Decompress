import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/tauri'
import { useAppStore } from '@/stores/app'
import ArchivePasswordLink from '../ArchivePasswordLink.vue'
import { identifyArchive, linkArchive, linkedEntryId } from '@/utils/linkedArchive'
import { usePasswordStore } from '@/stores/password'

vi.mock('@tauri-apps/api/tauri', () => ({ invoke: vi.fn() }))
const item = { id: 'abc123', name: '相册', password: 'fixture-secret', tags: [] }
const paths: Record<string, string> = { 'A.zip': 'a', '更名.zip': 'a', 'B.zip': 'b' }
let group: any, valid: boolean, modified: number
beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  group = null
  valid = true
  modified = 1
  vi.mocked(invoke).mockReset().mockImplementation(async (cmd, options: any): Promise<any> => {
    switch (cmd) {
      case 'get_file_info': return { size: 7, is_dir: false, modified }
      case 'detect_split_archive': return group
      case 'calculate_checksum': return paths[options.path].repeat(64)
      case 'verify_archive_password': return valid
      case 'is_encrypted_password_service_unlocked': return true
      case 'list_encrypted_passwords': return [item]
      case 'update_encrypted_password': return { ...item, ...options.entry }
      case 'delete_encrypted_password': return
      default: throw Error(cmd)
    }
  })
})
async function display() {
  useAppStore()
  await flushPromises()
  vi.mocked(invoke).mockClear()
  const wrapper = mount(ArchivePasswordLink, {
    props: { path: 'A.zip', canApply: true },
    global: { stubs: { Modal: { template: '<div><slot/><slot name="footer"/></div>' } } },
  })
  expect(invoke).not.toHaveBeenCalled()
  await wrapper.get('button').trigger('click')
  await flushPromises()
  return wrapper
}
it('requires explicit verified association and never stores a path or secret', async () => {
  const wrapper = await display()
  await wrapper.get('select').setValue(item.id)
  valid = false
  const save = wrapper.findAll('button').find(b => b.text() === '使用并记住此包')!
  await save.trigger('click')
  await flushPromises()
  expect(linkedEntryId('a'.repeat(64))).toBeUndefined()
  expect(wrapper.emitted('apply')).toBeUndefined()
  valid = true
  await save.trigger('click')
  await flushPromises()
  expect(wrapper.emitted('apply')).toEqual([[item.password]])
  await wrapper.get('button').trigger('click')
  await flushPromises()
  expect(wrapper.text()).toContain('已关联 · 相册')
  expect(wrapper.html()).not.toContain(item.password)
  expect(JSON.stringify(localStorage)).not.toMatch(/fixture-secret|A\.zip/)
  expect(linkedEntryId((await identifyArchive('更名.zip')).identity)).toBe(item.id)
  paths['A.zip'] = 'b'
  expect(linkedEntryId((await identifyArchive('A.zip')).identity)).toBeUndefined()
  paths['A.zip'] = 'a'
  await wrapper.findAll('button').find(b => b.text() === '取消关联')!.trigger('click')
  await flushPromises()
  expect(linkedEntryId('a'.repeat(64))).toBeUndefined()
  wrapper.unmount()
})
it('links history to the exact vault entry without passing the secret', async () => {
  const wrapper = await display()
  await wrapper.setProps({nested:true, canApply:false})
  await wrapper.get('select').setValue(item.id)
  await wrapper.findAll('button').find(b => b.text() === '记住此包')!.trigger('click')
  await flushPromises()
  await wrapper.get('[title="在保险箱查看条目"]').trigger('click')
  expect(wrapper.emitted('locate')).toEqual([[item.id]])
  expect(wrapper.emitted('apply')).toBeUndefined()
})
it('never changes manual inputs on lookup and only emits after a one-time choice', async () => {
  linkArchive('a'.repeat(64), item.id)
  const wrapper = await display()
  expect(wrapper.emitted('apply')).toBeUndefined()
  await wrapper.findAll('button').find(b => b.text() === '仅本次使用')!.trigger('click')
  await flushPromises()
  expect(wrapper.emitted('apply')).toEqual([[item.password]])
  wrapper.unmount()
})
it('rejects a missing volume or changed file and includes every volume', async () => {
  group = { is_split: true, is_complete: false, parts: ['A.zip'] }
  await expect(identifyArchive('A.zip')).rejects.toThrow('补齐')
  group = { ...group, is_complete: true, parts: ['A.zip', 'B.zip'] }
  const file = await identifyArchive('B.zip')
  expect(file.identity).toBe('a'.repeat(64) + '.' + 'b'.repeat(64))
  modified++
  await expect(file.assertUnchanged()).rejects.toThrow('变化')
})
it('keeps the reference on rename and clears it after changing a secret or deleting an entry', async () => {
  const store = usePasswordStore()
  await store.checkUnlockStatus()
  linkArchive('archive', item.id)
  await store.updateEntry(item.id, { name: '新名称' })
  expect(linkedEntryId('archive')).toBe(item.id)
  await store.updateEntry(item.id, { password: 'different' })
  expect(linkedEntryId('archive')).toBeUndefined()
  linkArchive('archive', item.id)
  await store.deleteEntry(item.id)
  expect(linkedEntryId('archive')).toBeUndefined()
})
