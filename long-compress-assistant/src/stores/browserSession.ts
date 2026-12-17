import { defineStore } from 'pinia'
import type { BrowserTabPosition } from '@/types/fileBrowser'

interface BrowserSession {
  left: BrowserTabPosition[]
  right: BrowserTabPosition[]
  leftIndex: number
  rightIndex: number
  active: 'left' | 'right'
}

export const useBrowserSession = defineStore('browser-session', () => {
  let last: BrowserSession | undefined
  function remember(position: BrowserSession) { last = position }
  function take() {
    const position = last
    last = undefined
    return position
  }
  return { remember, take }
})
