import { watch, type WatchSource } from 'vue'
import { useUIStore, type EventAction, type Notification } from '@/stores/ui'

export function usePageEvent(
  source: WatchSource<string>,
  type: Notification['type'],
  title: string,
  action?: () => EventAction | undefined
) {
  const ui = useUIStore()
  watch(source, message => {
    if (message) ui.recordEvent(type, title, message, action?.())
  }, { immediate: true })
}
