import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { invoke } from '@tauri-apps/api/tauri'
import { archiveGroupKey, detectArchiveGroup, uncertainVolumeFormat, uncertainVolumeTail, type ArchiveVolumeGroup } from '@/utils/archiveSource'
import { useAppStore } from './app'
import { useTaskStore } from './task'
import { generateId } from '@/utils'

interface VolumeSettings {
  outputPath: string
  extractToSubfolder: boolean
  recycleSourceAfterExtract: boolean
}
interface Waiting extends VolumeSettings {
  key: string
  source: string
  name: string
  missing: string[]
  parts: string[]
  busy: boolean
  error: string
  autoStart: boolean
  restored?: boolean
  sourceStamp?: string
  uncertain?: '7z' | 'zip' | 'zipx'
}
const normalize = (path: string) => path.replaceAll('\\', '/').toLowerCase()
const leaf = (path: string) => path.split(/[\\/]/).pop() || path
const STORAGE = 'waiting-volumes-v1'
const safePath = (path: unknown): path is string => typeof path === 'string' && path.length <= 32767
  && /^(?:[a-z]:[\\/]|[\\/]{2}|\/)/i.test(path) && !path.includes('\0')
const pathList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every(item => typeof item === 'string' && item.length <= 32767 && !item.includes('\0'))

// Only retain the selection and the review context. Never persist task
// options wholesale: a restart requires fresh consent to run or recycle.
const savedGroup = (row: Waiting) => ({
  key: row.key, source: row.source, sourceStamp: row.sourceStamp, name: row.name,
  missing: row.missing, parts: row.parts, uncertain: row.uncertain,
  outputPath: row.outputPath, extractToSubfolder: row.extractToSubfolder,
})
function restoreGroups(english: boolean): Waiting[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE) || '[]')
    if (!Array.isArray(parsed)) return []
    const unique = new Map<string, Waiting>()
    for (const item of parsed) {
      if (!item || !safePath(item.source) || !safePath(item.key) || (item.outputPath !== '' && !safePath(item.outputPath))
        || !pathList(item.parts) || !pathList(item.missing) || !item.parts.every(safePath)
        || typeof item.name !== 'string' || typeof item.extractToSubfolder !== 'boolean') continue
      const key = archiveGroupKey(item.key)
      const uncertain = ['7z', 'zip', 'zipx'].includes(item.uncertain) ? item.uncertain : undefined
      unique.set(key, {
        key, source: item.source, name: item.name, parts: item.parts, missing: item.missing, uncertain,
        outputPath: item.outputPath, extractToSubfolder: item.extractToSubfolder,
        sourceStamp: typeof item.sourceStamp === 'string' ? item.sourceStamp : undefined,
        error: uncertain ? uncertainVolumeTail({ archive_format: uncertain }, english) : '',
        restored: true, busy: false, autoStart: false, recycleSourceAfterExtract: false,
      })
    }
    return [...unique.values()]
  } catch {
    return []
  }
}

const fileStamp = async (path: string) => {
  const file = await invoke<{ size:number; modified:unknown; is_dir:boolean }>('get_file_info', { path })
  if (!file?.size || file.is_dir || !file.modified) throw Error()
  return JSON.stringify([file.size, file.modified])
}
const metadata = async (paths: string[]) => {
  const stamps = []
  for (const path of paths) {
    stamps.push([normalize(path), await fileStamp(path)])
  }
  return JSON.stringify(stamps)
}

export const useWaitingVolumes = defineStore('waitingVolumes', () => {
  const tasks = useTaskStore()
  const app = useAppStore()
  const tr = (zh:string, en:string) => app.language === 'en-US' ? en : zh
  // Reading local state must not wake an offline drive or inspect any files.
  const groups = ref<Waiting[]>(restoreGroups(app.language === 'en-US'))
  let warned = false
  watch(() => groups.value.map(savedGroup), rows => {
    try {
      if (rows.length) localStorage.setItem(STORAGE, JSON.stringify(rows))
      else localStorage.removeItem(STORAGE)
      warned = false
    } catch {
      // Don't leave a removed or outdated group available on next launch.
      try { localStorage.removeItem(STORAGE) } catch { /* storage unavailable */ }
      if (!warned) app.setError(tr('待补卷记录只能保留到本次退出。','Waiting volumes will only be kept for this session.'))
      warned = true
    }
  })
  const captures = new Map<string, symbol>()
  const requestedStarts = ref<string[]>([])

  function remember(source: string, group: ArchiveVolumeGroup, settings: VolumeSettings) {
    const key = archiveGroupKey(group.first_part || source)
    const existing = groups.value.find(row => row.key === key)
    if (existing?.busy) return
    const uncertain = group.unconfirmed_tail ? uncertainVolumeFormat(group) : undefined
    const info = { source, uncertain, restored: false, sourceStamp: undefined, name: group.base_name || leaf(group.first_part || source),
      missing: group.missing_parts || [], parts: group.parts || [] }
    // Never carry a destructive preference over a missing-volume interruption.
    // A new import also invalidates any previous consent to start automatically.
    const review = { ...info, error: group.unconfirmed_tail ? uncertainVolumeTail(group, app.language === 'en-US') : '', autoStart: false, recycleSourceAfterExtract: false }
    if (!existing) groups.value.push({ ...settings, ...review, key, busy: false })
    else Object.assign(existing, review)
    // One metadata lookup for the volume the user actually selected. Ignore
    // responses for removed groups or superseded imports of the same archive.
    const token = Symbol()
    captures.set(key, token)
    void fileStamp(source).then(stamp => {
      if (captures.get(key) !== token) return
      const row = groups.value.find(item => item.key === key)
      if (row) row.sourceStamp = stamp
    }).catch(() => { /* re-import is required after restart without a baseline */ })
      .finally(() => { if (captures.get(key) === token) captures.delete(key) })
  }
  function remove(key: string) {
    captures.delete(key)
    groups.value = groups.value.filter(group => group.key !== key)
  }
  async function check(key: string) {
    const row = groups.value.find(item => item.key === key)
    if (!row || row.busy) return
    if (!row.outputPath.trim()) {
      row.error = tr('请选择输出目录。','Choose an output folder.')
      return
    }
    row.busy = true
    row.error = ''
    try {
      if (row.restored && (!row.sourceStamp || await fileStamp(row.source) !== row.sourceStamp)) {
        row.autoStart = row.recycleSourceAfterExtract = false
        row.error = tr('无法确认是上次的分卷，请重新添加。','The original volume could not be verified. Add it again.')
        return
      }
      if (!groups.value.includes(row)) return
      const group = await detectArchiveGroup(row.source)
      if (!group?.is_split || !group.first_part || archiveGroupKey(group.first_part) !== key) {
        row.error = tr('未找到原分卷组，请检查位置或重新添加。','Check the original volumes or add them again.')
        return
      }
      row.missing = group.missing_parts || []
      row.uncertain = group.unconfirmed_tail ? uncertainVolumeFormat(group) : undefined
      if (!group.is_complete || row.missing.length) {
        row.error = group.unconfirmed_tail ? uncertainVolumeTail(group, app.language === 'en-US') : tr('分卷还未补齐。','Some volumes are still missing.')
        return
      }
      const paths = group.parts || []
      const present = new Set(paths.map(normalize))
      if (!present.size || row.parts.some(path => !present.has(normalize(path)))) {
        row.error = tr('原分卷已移走，请重新检查。','Original volumes moved. Check again.')
        return
      }
      const before = await metadata(paths)
      await new Promise(resolve => setTimeout(resolve, 1200))
      if (!groups.value.includes(row)) return
      const after = await detectArchiveGroup(row.source)
      if (!after?.is_split || !after.is_complete || after.missing_parts?.length || after.first_part !== group.first_part ||
          (row.restored && await fileStamp(row.source) !== row.sourceStamp) ||
          before !== await metadata(after.parts)) {
        row.error = tr('文件仍在变化，请等待写入结束后重试。','Wait for the files to finish writing and retry.')
        return
      }
      if (!groups.value.includes(row)) return
      const existing = tasks.tasks.find(t => t.type === 'decompression' &&
        !['completed','cancelled','failed'].includes(t.status) &&
        t.sourceFiles.some(path => archiveGroupKey(path) === key))
      if (existing) {
        remove(key)
        return { id: existing.id, start: false, existing: true }
      }
      const id = tasks.addTask({
        id: generateId(), type: 'decompression', name: row.name + ' (' + paths.length + tr(' 个分卷)', ' volumes)'),
        sourceFiles: [group.first_part], outputPath: row.outputPath,
        format: group.archive_format || undefined, extractToSubfolder: row.extractToSubfolder,
        recycleSourceAfterExtract: row.recycleSourceAfterExtract, configurationMode: 'individual',
      })
      remove(key)
      return { id, start: row.autoStart, existing: false }
    } catch {
      row.error = tr('读取分卷失败，请检查文件位置和写入状态。','Cannot read volumes. Check their location and retry.')
    } finally { row.busy = false }
  }
  return { groups, requestedStarts, remember, remove, check }
})
