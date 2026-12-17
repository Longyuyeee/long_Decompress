import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import MediaSizeTarget from '../MediaSizeTarget.vue'

vi.mock('@/stores/app', () => ({ useAppStore: () => ({ language: 'zh-CN' }) }))

describe('media goals', () => {
  it.each([['pdf', 5], ['video', 20]] as const)('opts in and out of %s without changing the other settings', async (kind, goal) => {
    const wrapper = mount(MediaSizeTarget, { props: { kind } })
    await wrapper.get('input[type=checkbox]').setValue(true)
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([goal])
    await wrapper.setProps({ modelValue: goal })
    await wrapper.get('input[type=number]').setValue('0')
    await wrapper.get('input[type=checkbox]').setValue(false)
    expect(wrapper.emitted('update:modelValue')?.slice(-2)).toEqual([[1], [undefined]])
  })

  it('checks the real size including a single extra byte and never announces success before output', async () => {
    const wrapper = mount(MediaSizeTarget, { props: { kind: 'pdf', modelValue: 1, result: true } })
    expect(wrapper.text()).toBe('')
    await wrapper.setProps({ actual: 1048576 })
    expect(wrapper.text()).toContain('已达标')
    await wrapper.setProps({ actual: 1048577 })
    expect(wrapper.text()).toContain('超出目标')
    expect(wrapper.text()).toContain('结构优化')
    await wrapper.setProps({ kind: 'video' })
    expect(wrapper.text()).toContain('分辨率')
  })
})
