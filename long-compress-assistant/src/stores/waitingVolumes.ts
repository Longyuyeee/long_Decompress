import { defineStore } from 'pinia'
import { ref } from 'vue'
import { invoke } from '@tauri-apps/api/tauri'
import { archiveGroupKey, detectArchiveGroup, uncertainVolumeTail, type ArchiveVolumeGroup } from '@/utils/archiveSource'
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
}
const normalize = (path: string) => path.replaceAll('\\', '/').toLowerCase()
const leaf = (path: string) => path.split(/[\\/]/).pop() || path
const metadata = async (paths: string[]) => {
  const stamps = []
  for (const path of paths) {
    const file = await invoke<{ size:number; modified:unknown; is_dir:boolean }>('get_file_info', { path })
    if (!file?.size || file.is_dir || !file.modified) throw Error()
    stamps.push([normalize(path), file.size, file.modified])
  }
  return JSON.stringify(stamps)
}

export const useWaitingVolumes = defineStore('waitingVolumes', () => {
  const tasks = useTaskStore()
  const app = useAppStore()
  const tr = (zh:string, en:string) => app.language === 'en-US' ? en : zh
  const groups = ref<Waiting[]>([])
  const requestedStarts = ref<string[]>([])

  function remember(source: string, group: ArchiveVolumeGroup, settings: VolumeSettings) {
    const key = archiveGroupKey(group.first_part || source)
    const existing = groups.value.find(row => row.key === key)
    const info = { source, name: group.base_name || leaf(group.first_part || source),
      missing: group.missing_parts || [], parts: group.parts || [] }
    // Never carry a destructive preference over a missing-volume interruption.
    // A new import also invalidates any previous consent to start automatically.
    const review = { ...info, error: group.unconfirmed_tail ? uncertainVolumeTail(group, app.language === 'en-US') : '', autoStart: false, recycleSourceAfterExtract: false }
    if (!existing) groups.value.push({ ...settings, ...review, key, busy: false })
    else if (!existing.busy) Object.assign(existing, review)
  }
  function remove(key: string) {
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
      const group = await detectArchiveGroup(row.source)
      if (!group?.is_split || !group.first_part || archiveGroupKey(group.first_part) !== key) {
        row.error = tr('未找到原分卷组，请检查位置或重新添加。','Check the original volumes or add them again.')
        return
      }
      row.missing = group.missing_parts || []
      if (!group.is_complete || row.missing.length) {
        row.error = group.unconfirmed_tail ? uncertainVolumeTail(group, app.language === 'en-US') : tr('分卷还未补齐。','Some volumes are still missing.')
        return
      }
      const paths = group.parts || []
      if (!paths.length || row.parts.some(path => !paths.some(part => normalize(part) === normalize(path)))) {
        row.error = tr('原分卷已移走，请重新检查。','Original volumes moved. Check again.')
        return
      }
      const before = await metadata(paths)
      await new Promise(resolve => setTimeout(resolve, 1200))
      if (!groups.value.includes(row)) return
      const after = await detectArchiveGroup(row.source)
      if (!after?.is_complete || after.missing_parts?.length || after.first_part !== group.first_part ||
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
