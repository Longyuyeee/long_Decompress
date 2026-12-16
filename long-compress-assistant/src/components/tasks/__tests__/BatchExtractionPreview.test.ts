import { expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import type { Task } from '@/stores/task'
import BatchExtractionPreview from '../BatchExtractionPreview.vue'

const api = vi.hoisted(() => ({ preflightOperationResources: vi.fn() }))
vi.mock('@/composables/useTauriCommands', () => ({ useTauriCommands: () => api }))
vi.mock('@tauri-apps/api/tauri', () => ({
  invoke: async (cmd: string) => cmd === 'preview_extraction_output' ? 'D:/out' : 'occupied',
}))
it('counts shared space only once and does not report a partial extraction as the entire archive', async () => {
  api.preflightOperationResources.mockResolvedValue({ archiveEncrypted:true, estimatedOutputBytes:100,
    estimateReliable:true, availableBytes:150, mountPoint:'D:/', status:'ready' })
  const tasks = ['a','b','c'].map((id,index) => ({
    id, name:id, sourceFiles:[id+'.zip'], status:'pending', outputPath:'D:/out',
    selectedEntries:index===2 ? ['file.txt'] : [], password:index===1 ? 'sample-only' : undefined,
  })) as Task[]
  const wrapper = mount(BatchExtractionPreview, {props:{tasks},global:{plugins:[createPinia()],stubs:{
    Modal:{template:'<div><slot/><slot name="footer"/></div>'},
  }}})
  await flushPromises()
  expect(wrapper.text()).toContain('空间不足')
  expect(wrapper.text()).toContain('1 项未知')
  expect(wrapper.text()).toContain('需密码')
  expect(wrapper.text()).toContain('已填写密码')
  expect(wrapper.text()).not.toContain('sample-only')
  expect(wrapper.text()).toContain('多项共用')
  expect(wrapper.text()).toContain('目录已有内容')
  wrapper.unmount()
})
