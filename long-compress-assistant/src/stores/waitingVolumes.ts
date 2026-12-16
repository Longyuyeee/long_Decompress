import { defineStore } from 'pinia'
import { ref } from 'vue'
import { invoke } from '@tauri-apps/api/tauri'
import { archiveGroupKey, detectArchiveGroup, type ArchiveVolumeGroup } from '@/utils/archiveSource'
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
  const groups = ref<Waiting[]>([])
  const requestedStarts = ref<string[]>([])

  function remember(source: string, group: ArchiveVolumeGroup, settings: VolumeSettings) {
    const key = archiveGroupKey(group.first_part || source)
    const existing = groups.value.find(row => row.key === key)
    const info = { source, name: group.base_name || leaf(group.first_part || source),
      missing: group.missing_parts || [], parts: group.parts || [] }
    if (!existing) groups.value.push({ ...settings, ...info, key, busy: false, error: '', autoStart: false })
    else if (!existing.busy) Object.assign(existing, info, { error: '' })
  }
  function remove(key: string) {
    groups.value = groups.value.filter(group => group.key !== key)
  }
  async function check(key: string) {
    const row = groups.value.find(item => item.key === key)
    if (!row || row.busy) return
    row.busy = true
    row.error = ''
    try {
      const group = await detectArchiveGroup(row.source)
      if (!group?.is_split || !group.first_part || archiveGroupKey(group.first_part) !== key) {
        row.error = '未找到原分卷组，请检查位置或重新添加。'
        return
      }
      row.missing = group.missing_parts || []
      if (!group.is_complete || row.missing.length) {
        row.error = '分卷还未补齐。'
        return
      }
      const paths = group.parts || []
      if (!paths.length || row.parts.some(path => !paths.some(part => normalize(part) === normalize(path)))) {
        row.error = '原分卷已移走，请重新检查。'
        return
      }
      const before = await metadata(paths)
      await new Promise(resolve => setTimeout(resolve, 1200))
      if (!groups.value.includes(row)) return
      const after = await detectArchiveGroup(row.source)
      if (!after?.is_complete || after.missing_parts?.length || after.first_part !== group.first_part ||
          before !== await metadata(after.parts)) {
        row.error = '文件仍在变化，请等待写入结束后重试。'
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
        id: generateId(), type: 'decompression', name: row.name + ' (' + paths.length + ' 个分卷)',
        sourceFiles: [group.first_part], outputPath: row.outputPath,
        format: group.archive_format || undefined, extractToSubfolder: row.extractToSubfolder,
        recycleSourceAfterExtract: row.recycleSourceAfterExtract, configurationMode: 'individual',
      })
      remove(key)
      return { id, start: row.autoStart, existing: false }
    } catch {
      row.error = '读取分卷失败，请检查文件位置和写入状态。'
    } finally { row.busy = false }
  }
  return { groups, requestedStarts, remember, remove, check }
})
