import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import { progressMotionKey } from '@/utils/progress'
import SmoothProgressValue from '../SmoothProgressValue.vue'

describe('SmoothProgressValue', () => {
  it('settles a pending animation immediately when the task becomes terminal', async () => {
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1))
    const cancel = vi.fn()
    vi.stubGlobal('cancelAnimationFrame', cancel)
    const wrapper = mount(SmoothProgressValue, { props: { value: 66, decimals: 0 } })
    await wrapper.setProps({ value: 100 })
    expect(wrapper.text()).toBe('66%')
    await wrapper.setProps({ immediate: true })
    expect(wrapper.text()).toBe('100%')
    expect(cancel).toHaveBeenCalledWith(1)
    wrapper.unmount()
  })
  afterEach(() => vi.unstubAllGlobals())

  it('stops the current frame on blur, keeps live values, and only eases new updates after focus', async () => {
    const focused = ref(true)
    const request = vi.fn(() => 42)
    const cancel = vi.fn()
    vi.stubGlobal('requestAnimationFrame', request)
    vi.stubGlobal('cancelAnimationFrame', cancel)
    const wrapper = mount(SmoothProgressValue, {
      props: { value: 10, decimals: 0 },
      global: { provide: { [progressMotionKey]: focused } },
    })
    await wrapper.setProps({ value: 20 })
    expect(request).toHaveBeenCalledTimes(1)
    focused.value = false
    await nextTick()
    expect(cancel).toHaveBeenCalledWith(42)
    expect(wrapper.text()).toBe('20%')
    await wrapper.setProps({ value: 45 })
    expect(wrapper.text()).toBe('45%')
    focused.value = true
    await nextTick()
    expect(request).toHaveBeenCalledTimes(1)
    await wrapper.setProps({ value: 60 })
    expect(request).toHaveBeenCalledTimes(2)
    wrapper.unmount()
  })

  it('eases a forward jump instead of replacing the visible number immediately', async () => {
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.push(callback)
      return frames.length
    })
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    vi.spyOn(performance, 'now').mockReturnValue(0)

    const wrapper = mount(SmoothProgressValue, { props: { value: 20.22 } })
    await wrapper.setProps({ value: 33.55 })
    await nextTick()

    expect(wrapper.text()).toBe('20.22%')
    frames.shift()?.(180)
    await nextTick()
    const intermediate = Number.parseFloat(wrapper.text())
    expect(intermediate).toBeGreaterThan(20.22)
    expect(intermediate).toBeLessThan(33.55)
    frames.shift()?.(360)
    await nextTick()
    expect(wrapper.text()).toBe('33.55%')
  })
})
