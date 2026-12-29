import { invoke } from '@tauri-apps/api/tauri'
import { computed, onScopeDispose, shallowRef, watch } from 'vue'
import type { ZipNameEncoding, ZipNamePreview } from '@/types/zipNames'
import { extractErrorMessage, generateId } from '@/utils'

export function useZipNamePreview(source: () => string, revision: () => string | undefined) {
  const result = shallowRef<ZipNamePreview>()
  const error = shallowRef('')
  const active = shallowRef<string>()
  const busy = computed(() => active.value !== undefined)
  const choice = computed(() => {
    const data = result.value
    if (busy.value || !data?.changed || data.invalidPath || data.undecodable || data.conflicts) return
    return data.choice ?? undefined
  })

  function clear() {
    const browseId = active.value
    active.value = undefined
    result.value = undefined
    error.value = ''
    if (browseId) void invoke('cancel_archive_browse', { browseId }).catch(() => {})
  }

  async function preview(encoding: ZipNameEncoding) {
    clear()
    const filePath = source()
    if (!filePath) return
    const browseId = generateId()
    active.value = browseId
    try {
      const data = await invoke<ZipNamePreview>('preview_zip_names', {
        browseId, filePath, encoding, sourceRevision: revision() ?? null,
      })
      if (active.value === browseId) result.value = data
    } catch (cause) {
      if (active.value === browseId) error.value = extractErrorMessage(cause)
    } finally {
      if (active.value === browseId) active.value = undefined
    }
  }

  watch([source, revision], clear, { flush: 'sync' })
  onScopeDispose(clear)
  return { busy, result, choice, error, preview, clear }
}
