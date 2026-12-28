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
  localStorage.clear()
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

const restart = async () => {
  await vi.advanceTimersByTimeAsync(1)
  setActivePinia(createPinia())
  vi.mocked(invoke).mockClear()
  return useWaitingVolumes()
}
it('restores a waiting volume after relaunch without touching drives or inheriting any consent', async () => {
  const old = useWaitingVolumes()
  old.remember(tail, partial, settings)
  const row = old.groups[0]
  row.outputPath = 'D:/新位置'
  row.autoStart = row.recycleSourceAfterExtract = true
  row.extractToSubfolder = false
  const current = await restart()
  expect(current.groups).toHaveLength(1)
  expect(current.groups[0]).toMatchObject({ source:tail, outputPath:'D:/新位置', extractToSubfolder:false,
    autoStart:false, recycleSourceAfterExtract:false, busy:false, missing:[first] })
  expect(vi.mocked(invoke).mock.calls.map(([command]) => command)).not.toContain('get_file_info')
  expect(vi.mocked(invoke).mock.calls.map(([command]) => command)).not.toContain('detect_split_archive')
  const raw = localStorage.getItem('waiting-volumes-v1')!
  expect(raw).not.toMatch(/autoStart|recycleSourceAfterExtract|password|busy/)
  expect(current.requestedStarts).toEqual([])
  const checking = current.check(row.key)
  await vi.advanceTimersByTimeAsync(1250)
  expect(await checking).toMatchObject({ start:false, existing:false })
  expect(useTaskStore().tasks[0]).toMatchObject({outputPath:'D:/新位置', recycleSourceAfterExtract:false, extractToSubfolder:false})
  expect((await restart()).groups).toHaveLength(0)
})
it('blocks a replaced volume with the same name after restart and allows an explicit re-import', async () => {
  useWaitingVolumes().remember(tail,partial,settings)
  const current = await restart()
  const row = current.groups[0]
  changed = true
  row.autoStart = row.recycleSourceAfterExtract = true
  expect(await current.check(row.key)).toBeUndefined()
  expect(row.error).toContain('重新添加')
  expect(row.autoStart || row.recycleSourceAfterExtract).toBe(false)
  expect(useTaskStore().tasks).toHaveLength(0)
  current.remember(tail,partial,settings)
  const checking = current.check(row.key)
  await vi.advanceTimersByTimeAsync(1250)
  expect(await checking).toMatchObject({ start:false })
})
it('ignores invalid saved rows and injected authorizations, removes forgotten groups permanently', async () => {
  const key = 'waiting-volumes-v1'
  localStorage.setItem(key, 'bad json')
  const old = useWaitingVolumes()
  expect(old.groups).toHaveLength(0)
  old.remember(tail,partial,settings)
  await vi.advanceTimersByTimeAsync(1)
  const row = JSON.parse(localStorage.getItem(key)!)[0]
  localStorage.setItem(key, JSON.stringify([null,{}, { ...row, key:'missing-drive', parts:[1] },
    { ...row, busy:true, autoStart:true, recycleSourceAfterExtract:true, password:'never' }]))
  const current = await restart()
  expect(current.groups).toHaveLength(1)
  expect(current.groups[0]).toMatchObject({busy:false,autoStart:false,recycleSourceAfterExtract:false})
  expect(current.groups[0]).not.toHaveProperty('password')
  current.remove(current.groups[0].key)
  expect((await restart()).groups).toEqual([])
})

it('retains a missing destination and refreshes the tail hint across restarts', async () => {
  useWaitingVolumes().remember(tail, partial, { ...settings, outputPath: '' })
  const current = await restart()
  const row = current.groups[0]
  expect(await current.check(row.key)).toBeUndefined()
  expect(row.error).toContain('输出目录')
  row.outputPath = settings.outputPath
  vi.mocked(invoke).mockImplementation(async cmd =>
    cmd === 'detect_split_archive' ? { ...partial, missing_parts: [], unconfirmed_tail: true, archive_format: '7z' }
      : { size: 100, modified: 10 })
  expect(await current.check(row.key)).toBeUndefined()
  const next = await restart()
  expect(next.groups[0].error).toContain('无法确认 7Z 末卷')
  expect(next.groups[0].missing).toEqual([])
})
