import { expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, KeepAlive, nextTick, ref } from 'vue'
import { createPinia } from 'pinia'
import EnhancedFileDropzone from '../EnhancedFileDropzone.vue'

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(async (command: string) => command === 'load_app_settings' ? '{}' : { size: 20, is_dir: false }),
  listeners: new Map<string, (event: {payload: string[]}) => void>(),
}))
vi.mock('@tauri-apps/api/tauri', () => ({ invoke: mocks.invoke }))
vi.mock('@tauri-apps/api/event', () => ({
  listen: vi.fn(async (name, callback) => {
    mocks.listeners.set(name, callback)
    return () => mocks.listeners.delete(name)
  }),
}))

it('only the active page handles native drops and returning does not double import', async () => {
  const files = vi.fn()
  const visible = ref(true)
  const Extract = defineComponent({ render: () => h(EnhancedFileDropzone, { onFilesSelected: files }) })
  const Other = defineComponent({ render: () => h('div') })
  const Host = defineComponent({ render: () => h(KeepAlive, null, {default: () => h(visible.value ? Extract : Other)}) })
  const wrapper = mount(Host, { global: { plugins: [createPinia()] } })
  await flushPromises()
  const drop = (path: string) => mocks.listeners.get('tauri://file-drop')!({payload: [path]})
  const hover = () => mocks.listeners.get('tauri://file-drop-hover')!({payload: []})
  hover()
  await nextTick()
  expect(wrapper.get('.drop-area').classes()).toContain('is-dragging')
  visible.value = false
  await nextTick()
  hover()
  drop('C:/图稿.pdf')
  await flushPromises()
  expect(mocks.invoke).not.toHaveBeenCalledWith('get_file_info', {path: 'C:/图稿.pdf'})
  expect(files).not.toHaveBeenCalled()
  visible.value = true
  await nextTick()
  expect(wrapper.get('.drop-area').classes()).not.toContain('is-dragging')
  drop('C:/交付.zip')
  await flushPromises()
  expect(files).toHaveBeenCalledTimes(1)
  expect(files).toHaveBeenCalledWith([expect.objectContaining({name: '交付.zip', size: 20})])
  wrapper.unmount()
  expect(mocks.listeners.size).toBe(0)
})
