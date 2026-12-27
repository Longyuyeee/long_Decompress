import { afterEach, beforeEach, it, expect, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { invoke } from '@tauri-apps/api/tauri'
import { useTaskStore } from '@/stores/task'
import { useWaitingVolumes } from '../waitingVolumes'
vi.mock('@tauri-apps/api/tauri', () => ({ invoke: vi.fn() }))

const first = 'D:/资料.7z.001'
const tail = 'D:/资料.7z.003'
const partial = { is_split: true, parts: [tail], first_part: first, is_complete: false, missing_parts: [first] }
const complete = { ...partial, parts: [first,'D:/资料.7z.002',tail], is_complete: true, missing_parts: [] }
const settings = { outputPath: 'E:/old', extractToSubfolder: true, recycleSourceAfterExtract: false }
let changed = false
beforeEach(() => {
  setActivePinia(createPinia())
  vi.useFakeTimers()
  changed = false
  vi.mocked(invoke).mockReset().mockImplementation(async cmd =>
    (cmd === 'detect_split_archive' ? complete : {size: 100, modified: changed ? 11 : 10}) as any)
})
afterEach(() => vi.useRealTimers())
it.each([
  ['SevenZipSplit','D:/资料.7z.001','7Z'],
  ['GenericNumeric','D:/资料.001','7Z'],
  ['ZipSplit','D:/资料.zipx','ZIPX'],
] as const)('names the unconfirmed %s tail without inventing a filename', async (format,path,label) => {
  const store = useWaitingVolumes()
  const group = { ...partial, format, archive_format:label.toLowerCase(), first_part:path, parts:[path],
    missing_parts:[], unconfirmed_tail:true, total_parts:1 }
  store.remember(path, group, settings)
  const row = store.groups[0]
  expect(row.error).toContain('无法确认 '+label+' 末卷')
  vi.mocked(invoke).mockResolvedValueOnce(group)
  expect(await store.check(row.key)).toBeUndefined()
  expect(row.error).toContain('无法确认 '+label+' 末卷')
  expect(row.missing).toEqual([])
  expect(useTaskStore().tasks).toHaveLength(0)
})
it('waits without inventing a missing ZIP number and rechecks the original destination', async () => {
  const store = useWaitingVolumes()
  const path = 'D:/交付.zip.001'
  const group = { ...partial, first_part:path, parts:[path], missing_parts:[], unconfirmed_tail:true, total_parts:1 }
  store.remember(path, group, { ...settings, recycleSourceAfterExtract:true })
  const row = store.groups[0]
  expect(row.error).toContain('无法确认 ZIP 末卷')
  expect(row.missing).toEqual([])
  vi.mocked(invoke).mockResolvedValueOnce(group)
  expect(await store.check(row.key)).toBeUndefined()
  expect(useTaskStore().tasks).toHaveLength(0)
  const restored = { ...group, parts:[path,'D:/交付.zip.002'], is_complete:true, unconfirmed_tail:false, total_parts:2 }
  vi.mocked(invoke).mockImplementation(async cmd => cmd === 'detect_split_archive' ? restored : {size:10,modified:123})
  const checked = store.check(row.key)
  await vi.advanceTimersByTimeAsync(1200)
  expect(await checked).toMatchObject({start:false,existing:false})
  expect(useTaskStore().tasks[0]).toMatchObject({sourceFiles:[path],status:'pending',...settings})
})
it('keeps original settings, waits for stable volumes, and adds only one pending task', async () => {
  const store = useWaitingVolumes()
  store.remember(tail, partial, settings)
  store.remember(tail, partial, { ...settings, outputPath: 'E:/new' })
  expect(store.groups).toHaveLength(1)
  const key = store.groups[0].key
  const reading = store.check(key)
  expect(await store.check(key)).toBeUndefined()
  await vi.advanceTimersByTimeAsync(1200)
  expect(await reading).toMatchObject({start:false, existing:false})
  expect(store.groups).toHaveLength(0)
  expect(useTaskStore().tasks[0]).toMatchObject({ sourceFiles:[first], status:'pending', ...settings })
  store.remember(tail, partial, settings)
  store.groups[0].autoStart = true
  const again = store.check(key)
  await vi.advanceTimersByTimeAsync(1200)
  expect(await again).toMatchObject({start:false, existing:true})
  expect(useTaskStore().tasks).toHaveLength(1)
})
it('retains a changing group and never queues removed items', async () => {
  const store = useWaitingVolumes()
  store.remember(tail, partial, settings)
  const key = store.groups[0].key
  const reading = store.check(key)
  await vi.advanceTimersByTimeAsync(300)
  changed = true
  await vi.advanceTimersByTimeAsync(900)
  expect(await reading).toBeUndefined()
  expect(store.groups[0].error).toContain('变化')
  const removed = store.check(key)
  await vi.advanceTimersByTimeAsync(100)
  store.remove(key)
  await vi.advanceTimersByTimeAsync(1100)
  expect(await removed).toBeUndefined()
  expect(useTaskStore().tasks).toHaveLength(0)
})

it('requires a fresh choice to recycle after a missing-volume interruption', async () => {
  const store = useWaitingVolumes()
  const recycle = { ...settings, recycleSourceAfterExtract: true }
  store.remember(tail, partial, recycle)
  const row = store.groups[0]
  expect(row.recycleSourceAfterExtract).toBe(false)
  row.autoStart = row.recycleSourceAfterExtract = true
  store.remember(tail, partial, settings)
  expect(row).toMatchObject({ autoStart: false, recycleSourceAfterExtract: false })
  row.outputPath = 'D:/delivery'
  row.autoStart = true
  const checked = store.check(row.key)
  await vi.advanceTimersByTimeAsync(1200)
  expect(await checked).toMatchObject({ start: true })
  expect(useTaskStore().tasks[0]).toMatchObject({ outputPath: 'D:/delivery', recycleSourceAfterExtract: false })
})
