<script setup lang="ts">
import { computed, onBeforeUnmount, onDeactivated, onMounted, ref } from 'vue'
import { invoke } from '@tauri-apps/api/tauri'
import { useTauriCommands } from '@/composables/useTauriCommands'
import Modal from '@/components/ui/Modal.vue'
import { useWaitingVolumes } from '@/stores/waitingVolumes'
import type { Task } from '@/stores/task'
import type { ResourcePreflightReport } from '@/types/resourcePreflight'
import { formatFileSize } from '@/utils'

const props = defineProps<{ tasks: Task[] }>()
const emit = defineEmits<{ close: [] }>()
const api = useTauriCommands()
const waiting = useWaitingVolumes()
interface Row {
  id: string; name: string; path: string; state: string; password: string
  report?: ResourcePreflightReport; partial: boolean
}
const rows = ref<Row[]>(props.tasks.map(task => ({
  id: task.id, name: task.name, path: '', state: '检查中…',
  password: task.comparisonSelection?.source.kind === 'directory' ? '从文件夹复制'
    : task.password ? '已填写密码' : task.passwordRequired || task.draftPasswordRequired ? '需填写密码' : '加密状态未知',
  partial: !!(task.selectedEntries?.length || task.readerSelection || task.comparisonSelection || task.zpaqRetrieval || task.fileFilter),
})))
const key = (path: string) => path.replaceAll('\\','/').toLowerCase().replace(/\/+$/, '')
const stats = computed(() => {
  const paths = new Map<string, number>()
  const disks = new Map<string, { free:number; total:number }>()
  let bytes = 0, unknown = 0
  for (const row of rows.value) {
    if (row.path) paths.set(key(row.path), (paths.get(key(row.path)) || 0) + 1)
    const report = row.report
    if (report?.estimatedOutputBytes == null || row.partial || !report.estimateReliable) { unknown++; continue }
    bytes += report.estimatedOutputBytes
    if (report.mountPoint && report.availableBytes != null) {
      const disk = disks.get(report.mountPoint) || { free: report.availableBytes, total: 0 }
      disk.total += report.estimatedOutputBytes
      disk.free = Math.min(disk.free, report.availableBytes)
      disks.set(report.mountPoint, disk)
    }
  }
  return { bytes, unknown, paths, disks: [...disks] }
})
let stopped = false
function close() { stopped = true; emit('close') }
onBeforeUnmount(() => { stopped = true })
onDeactivated(close)
onMounted(async () => {
  for (const row of rows.value) {
    if (stopped) return
    const task = props.tasks.find(item => item.id === row.id)
    if (!task || task.status !== 'pending') { row.state = '已离开待处理队列'; continue }
    try {
      row.path = await invoke<string>('preview_extraction_output', {
        filePath: task.sourceFiles[0], outputPath: task.outputPath, createSubdirectory: !!task.extractToSubfolder,
      })
      if (stopped) return
      const state = await invoke<string>('inspect_extraction_destination', {path: row.path})
      row.state = new Map([['file','同名文件占用'], ['occupied','目录已有内容'], ['empty','空目录'], ['missing','新目录']]).get(state) || '目录状态未知'
    } catch { row.state = '输出位置未知' }
    if (stopped) return
    // A directory selection has no archive header or encrypted archive size.
    if (task.comparisonSelection?.source.kind === 'directory') continue
    try {
      const report = await api.preflightOperationResources({ operation: 'decompression', outputPath: task.outputPath,
        sourcePaths: task.sourceFiles, password: task.password, zpaqSnapshot:task.zpaqSnapshot })
      if (stopped) return
      row.report = report
      if (row.password === '加密状态未知' && report.archiveEncrypted != null) {
        row.password = report.archiveEncrypted ? '加密包 · 需密码' : '未加密'
      }
    } catch { /* Keep the path and mark this estimate unknown. */ }
  }
})
</script>
<template>
  <Modal :visible="true" title="解压预览" icon="pi pi-list" size="lg" :show-footer="true" @update:visible="close">
    <div class="grid gap-3 text-sm text-content">
      <strong>{{ rows.length }} 项<span v-if="stats.unknown < rows.length"> · 已知展开量 {{ formatFileSize(stats.bytes) }}</span><span v-if="stats.unknown && stats.unknown < rows.length"> · {{ stats.unknown }} 项未知</span></strong>
      <div v-for="[name, disk] in stats.disks" :key="name" class="break-all text-xs" :class="disk.total > disk.free ? 'text-red-500' : 'text-muted'">
        {{ name }} 可用 {{ formatFileSize(disk.free) }} · 已知需要 {{ formatFileSize(disk.total) }} {{ disk.total > disk.free ? '· 空间不足' : '' }}
      </div>
      <article v-for="row in rows" :key="row.id" class="grid min-w-0 gap-1 rounded-xl border border-subtle p-3">
        <strong class="break-all">{{ row.name }}</strong>
        <span class="break-all text-xs text-muted">{{ row.path || '—' }}</span>
        <span class="text-xs">{{ row.state }} · {{ row.password }} · {{ !row.partial && row.report?.estimateReliable && row.report.estimatedOutputBytes != null ? formatFileSize(row.report.estimatedOutputBytes) : '展开量未知' }}</span>
        <span v-if="(stats.paths.get(key(row.path)) || 0) > 1" class="text-xs text-amber-500">多项共用此目录，请留意同名文件。</span>
        <span v-if="row.report?.status === 'blocked'" class="text-xs text-red-500">{{ row.report.summary }}</span>
      </article>
      <details v-if="waiting.groups.length" class="rounded-lg bg-input p-3">
        <summary class="cursor-pointer">另有 {{ waiting.groups.length }} 组等待补卷，未计入本批</summary>
        <div v-for="row in waiting.groups" :key="row.key" class="mt-2 break-all text-xs">{{ row.name }} · {{ row.missing.join('、') }}</div>
      </details>
    </div>
    <template #footer><button class="rounded-lg bg-primary px-3 py-2 text-sm font-bold text-white" @click="close">返回队列</button></template>
  </Modal>
</template>
