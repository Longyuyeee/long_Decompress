import { effectScope, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useZipNamePreview } from '../useZipNamePreview'
import type { ZipNamePreview } from '@/types/zipNames'

const invoke = vi.hoisted(() => vi.fn())
vi.mock('@tauri-apps/api/tauri', () => ({ invoke }))

const report: ZipNamePreview = {
  total: 1, changed: 1, conflicts: 0, undecodable: 0, invalidPath: 0,
  choice: { encoding: 'cp932', revision: 'dir-1' }, samples: [],
}

function start() {
  const path = ref('C:/legacy.zip')
  const revision = ref('v1')
  const scope = effectScope()
  const state = scope.run(() => useZipNamePreview(() => path.value, () => revision.value))!
  return { path, revision, scope, state }
}

describe('ZIP filename choice', () => {
  beforeEach(() => invoke.mockReset())
  it('ignores a late result after switching encoding or source', async () => {
    let finish!: (data: ZipNamePreview) => void
    invoke.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
      .mockResolvedValueOnce(undefined).mockResolvedValueOnce(report)
    const { state, scope, revision } = start()
    const first = state.preview('utf8')
    const browseId = invoke.mock.calls[0][1].browseId
    await state.preview('cp932')
    expect(invoke).toHaveBeenCalledWith('cancel_archive_browse', { browseId })
    finish({ ...report, choice: null })
    await first
    expect(state.choice.value).toEqual(report.choice)
    revision.value = 'v2'
    expect(state.result.value).toBeUndefined()
    expect(state.choice.value).toBeUndefined()
    scope.stop()
  })
  it.each(['conflicts', 'invalidPath', 'undecodable'])('blocks applying a result with %s', async problem => {
    invoke.mockResolvedValueOnce({ ...report, [problem]: 1 })
    const { state, scope } = start()
    await state.preview('cp932')
    expect(state.choice.value).toBeUndefined()
    scope.stop()
  })
  it('cancels work on close without surfacing stale read errors', async () => {
    let reject!: (reason: Error) => void
    invoke.mockImplementationOnce(() => new Promise((_, fail) => { reject = fail }))
      .mockResolvedValueOnce(undefined)
    const { state, scope } = start()
    const pending = state.preview('cp932')
    expect(state.busy.value).toBe(true)
    scope.stop()
    reject(new Error('late'))
    await pending
    expect(state.busy.value).toBe(false)
    expect(state.error.value).toBe('')
    expect(invoke).toHaveBeenCalledWith('cancel_archive_browse', expect.any(Object))
  })
})
