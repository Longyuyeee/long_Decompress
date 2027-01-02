<script setup lang="ts">
defineProps<{ toolbarTarget?: string }>()
import ResultActions from '@/components/tasks/ResultActions.vue'
import SavedLocationPicker from '@/components/ui/SavedLocationPicker.vue'
import { useSavedLocations } from '@/composables/useSavedLocations'
import { useRouter } from 'vue-router'
import { distinctPaths } from '@/utils/distinctPaths'
import { computed, nextTick, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { convertFileSrc, invoke } from '@tauri-apps/api/tauri'
import { open } from '@tauri-apps/api/dialog'
import { useAppStore } from '@/stores/app'
import { useUIStore } from '@/stores/ui'
import { extractErrorMessage } from '@/utils'
import { useCompressionStore, type ImageCompressionItem } from '@/stores/compression'
import { useTaskStore, type Task } from '@/stores/task'
import { useImageCompressionBatch } from '@/composables/useImageCompressionBatch'
import {
  estimateImageOutputRange,
  resolveImageCompressionMode,
  type ImageBatchItemResult,
  type ImageCandidate,
  type ImageCompressionSettings,
} from '@/utils/imageCompressionWorkspace'
import EnhancedFileDropzone from '@/components/ui/EnhancedFileDropzone.vue'
import Modal from '@/components/ui/Modal.vue'
import ImageCompressionSettingsPanel from './ImageCompressionSettingsPanel.vue'
import MediaFailureAction from './MediaFailureAction.vue'

const appStore = useAppStore()
const ui = useUIStore()
const router = useRouter()
const store = useCompressionStore()
const taskStore = useTaskStore()
const imageBatch = useImageCompressionBatch()
const showGlobalSettings = ref(false)
const imageSettingsDraft = ref<ImageCompressionSettings>({ ...store.imageGlobalSettings })
const compareAt = ref(50)
const sliding = ref('')
const { selectedImageIds: selectedImages } = storeToRefs(store)
const applySelection = ref(false)
const batchSummary = ref('')
const partialSummary = ref('')
watch(() => store.imageItems.map(item => item.id), ids => {
  batchSummary.value = ''
  partialSummary.value = ''
  if (!ids.length && !imageBatch.isRunning.value) {
    imageBatch.batchTotal.value = imageBatch.batchSettled.value = imageBatch.batchPercentage.value = 0
  }
  const valid = new Set(ids)
  selectedImages.value = selectedImages.value.filter(id => valid.has(id))
}, { immediate: true })
const { isRunning, batchSettled, batchTotal, batchPercentage } = imageBatch

const formatBytes = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KiB`
  return `${(bytes / 1024 ** 2).toFixed(1)} MiB`
}

const targetFormat = (item: ImageCompressionItem) => {
  const format = store.getEffectiveImageSettings(item).outputFormat
  return format === 'keep' ? item.inputFormat : format
}

const inspectImage = (item: ImageCompressionItem) => store.inspectImageCandidate(item.id, async path => {
  const metadata = await invoke<{ bytes: number; revision?: string }>('authorize_image_preview', { path })
  const previewUrl = convertFileSrc(path) + (metadata?.revision ? '?rev=' + metadata.revision : '')
  return new Promise((resolve, reject) => {
    const image = new Image()
    const clear = () => {
      clearTimeout(timer)
      image.onload = null
      image.onerror = null
    }
    const timer = setTimeout(() => {
      clear()
      image.removeAttribute('src')
      reject(new Error('图片读取超时，请确认文件仍可访问后重试'))
    }, 60_000)
    image.onload = () => {
      clear()
      resolve({ width: image.naturalWidth, height: image.naturalHeight, bytes: metadata?.bytes, revision: metadata?.revision, previewUrl })
    }
    image.onerror = () => {
      clear()
      reject(new Error('文件扩展名受支持，但实际图片无法解码'))
    }
    image.src = previewUrl
  })
})

watch(
  () => store.imageItems.map(item => `${item.id}:${item.status}`).join('|'),
  () => store.imageItems.filter(item => item.status === 'inspecting').forEach(item => void inspectImage(item)),
  { immediate: true },
)

const onFilesSelected = (candidates: ImageCandidate[]) => {
  const result = store.addImageCandidates(candidates)
  if (result.rejected.length > 0) {
    const sample = result.rejected.slice(0, 2).map(item => `${item.name}：${item.reason}`).join('；')
    appStore.setError(`已拒绝 ${result.rejected.length} 个文件。${sample}`)
  }
}

const mixedTargets = ref(false)
const openGlobalSettings = () => {
  applySelection.value = false
  imageSettingsDraft.value = { ...store.imageGlobalSettings }
  showGlobalSettings.value = true
}
const openSelectedSettings = () => {
  const items = selectedRunnable.value
  if (!items.length || isRunning.value || checkingInputs.value) return
  const first = store.getEffectiveImageSettings(items[0])
  mixedTargets.value = items.some(item => {
    const current = store.getEffectiveImageSettings(item)
    return current.targetKiB !== first.targetKiB ||
      current.minimumQuality !== first.minimumQuality || current.allowShrink !== first.allowShrink
  })
  applySelection.value = true
  imageSettingsDraft.value = { ...first, targetKiB: first.targetKiB || 500 }
  showGlobalSettings.value = true
}
const updateGlobalSettings = (settings: ImageCompressionSettings) => { imageSettingsDraft.value = settings }
const saveGlobalSettings = () => {
  if (isRunning.value || checkingInputs.value) return
  if (applySelection.value) {
    // Changing the size limit must never widen the next run to all images.
    const { targetKiB, minimumQuality, allowShrink } = imageSettingsDraft.value
    for (const item of selectedRunnable.value) {
      const current = store.getEffectiveImageSettings(item)
      store.updateImageItemSettings(item.id, { ...current, targetKiB, minimumQuality, allowShrink })
    }
  } else store.imageGlobalSettings = { ...imageSettingsDraft.value }
  applySelection.value = false
  showGlobalSettings.value = false
}
const cancelGlobalSettings = () => {
  applySelection.value = false
  imageSettingsDraft.value = { ...store.imageGlobalSettings }
  showGlobalSettings.value = false
}

const updateItemSettings = (item: ImageCompressionItem, settings: ImageCompressionSettings) => {
  store.updateImageItemSettings(item.id, settings)
}

const toggleOverride = (item: ImageCompressionItem, enabled: boolean) => {
  if (enabled) store.enableImageItemOverride(item.id)
  else store.disableImageItemOverride(item.id)
}

const chooseOutputDirectory = async (item?: ImageCompressionItem) => {
  try {
    const selected = await open({ directory: true, multiple: false, title: '选择图片输出目录' })
    if (!selected || Array.isArray(selected)) return
    useSavedLocations().remember(selected)
    if (item) {
      store.updateImageItemSettings(item.id, { ...store.getEffectiveImageSettings(item), outputDirectory: selected })
    } else {
      imageSettingsDraft.value = { ...imageSettingsDraft.value, outputDirectory: selected }
    }
  } catch (error) {
    appStore.setError(`无法选择输出目录：${String(error)}`)
  }
}

const estimateFor = (item: ImageCompressionItem) => {
  const settings = store.getEffectiveImageSettings(item)
  return estimateImageOutputRange(item.inputSize, {
    ...settings,
    mode: resolveImageCompressionMode(item.inputFormat, settings),
  })
}
const imageLabels = computed(() => distinctPaths(store.imageItems.map(item => item.path)))
const unreadable = computed(() => store.imageItems.filter(item => item.status === 'rejected'))
watch(() => unreadable.value.map(item => item.id).join('|'), () => { partialSummary.value = '' })
function locateUnreadable(item = unreadable.value[0]) {
  if (!item) return
  const row = document.getElementById(item.id)
  const action = row?.querySelector<HTMLButtonElement>('.media-failure-link')
  action?.focus({ preventScroll: true })
  const target = action ?? row
  target?.scrollIntoView({ block: 'center' })
}
const inspecting = computed(() => store.imageItems.some(item => item.status === 'inspecting'))
const readyItems = computed(() => store.imageItems.filter(item => item.status === 'ready'))
const taskForItem = (item: ImageCompressionItem): Task | undefined =>
  item.taskId ? taskStore.tasks.find(task => task.id === item.taskId) : undefined
const canRetryTask = (task?: Task) => !task
  || task.status === 'failed'
  || task.status === 'cancelled'
  || (task.status === 'completed' && !task.metrics)
const runnableItems = computed(() => readyItems.value.filter(item => canRetryTask(taskForItem(item))))
const runnableImageIds = computed(() => new Set(runnableItems.value.map(item => item.id)))
const checkingInputs = ref(false)
const updatedPictures = ref<string[]>([])
async function refreshChangedPictures(items: ImageCompressionItem[]) {
  const revisions = Object.fromEntries(items.flatMap(item => item.revision ? [[item.path, item.revision] as const] : []))
  if (!Object.keys(revisions).length) return false
  const changed = new Set(await invoke<string[]>('changed_input_paths', { revisions }))
  const affected = items.filter(item => changed.has(item.path))
  if (!affected.length) return false
  const messages: string[] = []
  for (const item of affected) {
    const before = item.width + ' × ' + item.height
    item.status = 'inspecting'
    item.width = item.height = item.revision = item.previewUrl = item.resultPreviewUrl = undefined
    await inspectImage(item)
    const after = item.width ? item.width + ' × ' + item.height : '无法读取'
    messages.push((imageLabels.value.get(item.path) || item.name) + '　' + before + ' → ' + after)
  }
  if (affected[0]) affected[0].expanded = true
  updatedPictures.value = messages
  return true
}
const canStart = computed(() => !checkingInputs.value && !isRunning.value && !inspecting.value && runnableItems.value.length > 0)

const imageStatus = (item: ImageCompressionItem) => {
  if (item.status === 'rejected') return '无法读取'
  if (item.status === 'inspecting') return '检查中'
  const task = taskForItem(item)
  if (!task) return '待处理'
  if (task.status === 'completed') return task.metrics ? '已完成' : '已跳过'
  const labels: Partial<Record<Task['status'], string>> = {
    pending: '等待中',
    preparing: '准备中',
    running: '处理中',
    compressing: '压缩中',
    finalizing: '正在收尾',
    cancelling: '正在取消',
    failed: '失败',
    cancelled: '已取消',
  }
  return labels[task.status] || task.status
}

const imageStatusClass = (item: ImageCompressionItem) => taskForItem(item)?.status || item.status
const resultFacts = (item: ImageCompressionItem) => taskForItem(item)?.metrics?.media?.image?.output
const actualSaving = (item: ImageCompressionItem) => {
  const metrics = taskForItem(item)?.metrics
  if (!metrics) return null
  return metrics.inputBytes - metrics.outputBytes
}
const savingLabel = (item: ImageCompressionItem) => {
  const saving = actualSaving(item)
  if (saving === null) return '—'
  if (saving < 0) return `增加 ${formatBytes(Math.abs(saving))}`
  return `节省 ${formatBytes(saving)}`
}

const authorizeResultPreview = async (result: ImageBatchItemResult) => {
  if (result.status !== 'published' && result.status !== 'kept-source-because-output-was-not-smaller') return
  const item = store.imageItems.find(candidate => candidate.id === result.itemId)
  const task = item ? taskForItem(item) : undefined
  if (!item || !task?.outputPath) return
  try {
    const output = await invoke<{revision?: string}>('authorize_image_preview', { path: task.outputPath })
    if (item.taskId === result.taskId) store.setImageResultPreview(item.id, convertFileSrc(task.outputPath) + (output?.revision ? '?rev=' + output.revision : ''))
  } catch (error) {
    if (item.taskId === result.taskId) ui.recordEvent('warning', '图片预览', `${item.name} 已生成，可打开结果文件。预览加载失败：${extractErrorMessage(error)}`)
  }
}

function onResultPreviewError(item: ImageCompressionItem, event: Event) {
  const preview = event.currentTarget as HTMLImageElement
  if (!item.resultPreviewUrl || preview.getAttribute('src') !== item.resultPreviewUrl) return
  store.setImageResultPreview(item.id, undefined)
  ui.recordEvent('warning', '图片预览', `${item.name} 的结果预览无法读取，可通过结果入口核对文件。`)
}

const failedItems = computed(() => runnableItems.value.filter(item => taskForItem(item)?.status === 'failed'))
const selectedRunnable = computed(() => {
  const ids = new Set(selectedImages.value)
  return runnableItems.value.filter(item => ids.has(item.id))
})
const startImageCompression = async (selected?: ImageCompressionItem, directory?: string, scope: 'checked' | 'all' | 'failed' = 'checked') => {
  const checkedOnly = scope === 'checked' && selectedImages.value.length > 0
  const items = selected ? runnableItems.value.filter(item => item.id === selected.id)
    : scope === 'failed' ? failedItems.value : checkedOnly ? selectedRunnable.value : runnableItems.value
  if (items.length === 0 || checkingInputs.value || isRunning.value || inspecting.value) return
  const rejected = selected || checkedOnly || scope === 'failed' ? [] : unreadable.value.map(item => item.id)
  if (selected && directory !== undefined) updateItemSettings(selected, { ...store.getEffectiveImageSettings(selected), outputDirectory: directory })
  const previews: Promise<void>[] = []
  try {
    checkingInputs.value = true
    if (await refreshChangedPictures(items)) return
    if (items.some(item => !runnableImageIds.value.has(item.id))) return
    checkingInputs.value = false
    batchSummary.value = ''
    partialSummary.value = ''
    const results = await imageBatch.runImageBatch(
      items.map(item => ({
        id: item.id,
        name: item.name,
        path: item.path,
        inputFormat: item.inputFormat,
        revision: item.revision,
        retryOfTaskId: taskForItem(item)?.status === 'failed' ? item.taskId : item.retryOfTaskId,
        settings: { ...store.getEffectiveImageSettings(item) },
      })),
      progress => {
        previews.push(authorizeResultPreview(progress.result))
      },
      undefined,
      (itemId, taskId) => store.bindImageItemTask(itemId, taskId),
    )
    await Promise.all(previews)
    const completed = results.filter(result => result.status === 'published'
      || result.status === 'kept-source-because-output-was-not-smaller').length
    const skipped = results.filter(result => result.status === 'skipped').length
    const failed = results.filter(result => result.status === 'failed').length
    const cancelled = results.filter(result => result.status === 'cancelled').length
    const saved = results.reduce((sum, result) => {
      if (result.status !== 'published' || result.outcome.status !== 'published') return sum
      return sum + result.outcome.input.encodedBytes - result.outcome.output.encodedBytes
    }, 0)
    selectedImages.value = selectedImages.value.filter(id => runnableImageIds.value.has(id))
    const summary = `图片处理完成：${completed} 个结果，${skipped} 个跳过，${failed} 个失败，${cancelled} 个取消`
      + (saved > 0 ? '，共节省 ' + formatBytes(saved) : saved < 0 ? '，增加 ' + formatBytes(-saved) : '')
    if (rejected.length) {
      const message = '已完成 ' + completed + '/' + (items.length + rejected.length) + '，' + rejected.length + ' 张无法读取'
        + (failed ? '，' + failed + ' 张失败' : '') + (skipped ? '，跳过 ' + skipped + ' 张' : '')
        + (cancelled ? '，已取消 ' + cancelled + ' 张' : '')
      partialSummary.value = message
      ui.recordEvent('warning', '图片压缩', message, {
        label: '查看未读取图片',
        run: async () => {
          const target = store.imageItems.find(item => item.status === 'rejected' && rejected.includes(item.id))
          if (!target) { ui.showToast('info', '这些图片已处理或已移除', 3000, false); return }
          await router.push({ name: 'SpecialCompression', query: { mode: 'image', focus: target.id } })
          await nextTick()
          locateUnreadable(target)
        },
      })
    } else if (failed > 0) appStore.setError(summary)
    else if (cancelled > 0) ui.recordEvent('info', '图片压缩', summary)
    else {
      ui.recordEvent('success', '图片压缩', summary)
      // A single row already shows the outcome beside its preview. Keep the
      // aggregate for multi-image runs until the list changes or a new run starts.
      if (items.length > 1) {
        const visibleTasks = new Set(store.imageItems.map(item => item.taskId))
        if (results.every(result => visibleTasks.has(result.taskId))) batchSummary.value = summary
      }
    }
  } catch (error) {
    appStore.setError(`图片批量处理失败：${String(error)}`)
  } finally { checkingInputs.value = false }
}

const cancelImageCompression = async () => {
  await imageBatch.cancelImageBatch()
}

</script>

<template>
  <section class="image-workspace" data-testid="image-compression-workspace">
    <Teleport defer :to="toolbarTarget || 'body'" :disabled="!toolbarTarget"><div class="workspace-toolbar">
      <div class="toolbar-actions">
        <button type="button" class="secondary-action" :disabled="isRunning || checkingInputs" :aria-expanded="showGlobalSettings" data-testid="image-toggle-global-settings" @click="openGlobalSettings"><i class="pi pi-sliders-h"></i>批量设置</button>
        <button v-if="!isRunning && failedItems.length" type="button" class="secondary-action" :disabled="!canStart"
          @click="startImageCompression(undefined, undefined, 'failed')"><i class="pi pi-replay"></i>仅重试失败项（{{ failedItems.length }}）</button>
        <button v-if="isRunning" type="button" class="danger-action" @click="$event.detail <= 1 && cancelImageCompression()"><i class="pi pi-stop-circle"></i>取消图片压缩</button>
        <button v-else type="button" class="primary-action" data-testid="image-start" :disabled="!canStart || (!!selectedImages.length && !selectedRunnable.length)" @click="startImageCompression()">
          <i class="pi pi-play-circle"></i>{{ selectedImages.length ? '压缩已选 ' + selectedRunnable.length + ' 张' : runnableItems.length ? '压缩全部 ' + runnableItems.length + ' 张' : '开始图片压缩' }}
        </button>
      </div>
    </div></Teleport>

    <div v-if="batchTotal && (isRunning || batchSummary)" class="batch-progress" role="status">
      <i :class="isRunning ? 'pi pi-spin pi-spinner' : 'pi pi-check-circle'" aria-hidden="true"></i>
      <span>已完成 {{ batchSettled }}/{{ batchTotal }}</span>
      <strong>{{ batchPercentage.toFixed(2) }}%</strong>
      <span v-if="batchSummary" class="batch-summary" :title="batchSummary">{{ batchSummary }}</span>
    </div>

    <div v-if="store.imageItems.length === 0" class="image-empty">
      <EnhancedFileDropzone
        mode="file"
        accept="jpg,jpeg,png,webp"
        picker-title="选择图片文件"
        unfiltered-picker
        hint="拖入需要压缩的图片"
        sub-hint="支持 JPG、PNG、WebP"
        @files-selected="onFilesSelected"
      />
    </div>

    <div v-else class="image-list-shell">
      <div class="image-list-summary"><span>图片任务 <strong>{{ store.imageItems.length }}</strong></span>
        <button v-if="selectedImages.length" type="button" data-testid="image-selection-settings" :disabled="isRunning || checkingInputs || !selectedRunnable.length" @click="openSelectedSettings">设置体积（{{ selectedRunnable.length }}）</button>
        <button v-else-if="unreadable.length" type="button" class="unreadable-link"
          data-testid="image-unreadable-count" title="定位到无法读取的图片" @click="locateUnreadable()">
          <span role="status">{{ partialSummary || unreadable.length + ' 张无法读取' }}</span>
          <i class="pi pi-arrow-down" aria-hidden="true"></i>
        </button>
        <span v-else>已读取 <strong>{{ readyItems.length }}</strong></span>
        <button v-if="selectedImages.length && runnableItems.length > selectedRunnable.length" type="button" data-testid="image-start-all" :disabled="!canStart" @click="startImageCompression(undefined, undefined, 'all')">压缩全部 {{ runnableItems.length }} 张</button>
        <button type="button" aria-label="清空图片任务" title="清空图片任务" :disabled="isRunning || checkingInputs" @click="store.clearImageDrafts"><i class="pi pi-trash"></i><span>清空</span></button></div>
      <div class="image-list workspace-scroll-region custom-scrollbar" data-testid="image-workspace-scroll-region">
        <article v-for="item in store.imageItems" :key="item.id" :id="item.id" class="image-task" :class="{ expanded: item.expanded, rejected: item.status === 'rejected' }">
          <div class="flex items-center pl-3">
          <input type="checkbox" :aria-label="'选择 ' + item.name" :disabled="isRunning || checkingInputs || !runnableImageIds.has(item.id)" v-model="selectedImages" :value="item.id">
          <button type="button" class="image-row min-w-0 flex-1" @click="item.expanded = !item.expanded" :aria-expanded="item.expanded">
            <span class="image-name">
              <img v-if="item.previewUrl" :src="item.previewUrl" class="image-thumbnail" alt="" loading="lazy" decoding="async">
              <i v-else class="pi pi-image"></i><span><strong :title="item.path">{{ item.name }}</strong><small :title="item.path">{{ imageLabels.get(item.path) || item.path }}</small></span></span>
            <span class="image-dimensions">{{ resultFacts(item) ? `${resultFacts(item)!.visibleWidth} × ${resultFacts(item)!.visibleHeight}` : item.width && item.height ? `${item.width} × ${item.height}` : item.status === 'rejected' ? '—' : '读取中…' }}</span>
            <span class="image-size">{{ taskForItem(item)?.metrics ? formatBytes(taskForItem(item)!.metrics!.outputBytes) : formatBytes(item.inputSize) }}</span>
            <span class="image-format">{{ (resultFacts(item)?.format || targetFormat(item)).toUpperCase() }}</span>
            <span class="image-status" :class="imageStatusClass(item)">
              <strong>{{ imageStatus(item) }}</strong>
              <small v-if="taskForItem(item)?.status === 'completed' && actualSaving(item) !== null" class="compact-saving">{{ savingLabel(item) }}</small>
              <small v-if="!item.error && taskForItem(item)?.status !== 'failed'">{{ taskForItem(item)?.logs.at(-1)?.message || (item.status === 'ready' ? '等待开始' : `${item.progress.toFixed(2)}%`) }}</small>
            </span>
            <span class="image-saving"><strong>{{ savingLabel(item) }}</strong><small>体积变化</small></span>
            <span class="row-actions"><i class="pi" :class="item.expanded ? 'pi-chevron-up' : 'pi-chevron-down'"></i></span>
          </button>

          </div>
          <div v-if="item.error || taskForItem(item)?.status === 'failed'" class="px-3 pb-2">
            <MediaFailureAction v-if="item.error" :name="item.name" :message="item.error" :disabled="isRunning" @retry="store.retryImageInspection(item.id)" />
            <MediaFailureAction v-else :name="item.name" :message="taskForItem(item)?.error" :stage="taskForItem(item)?.stage"
              :output-directory="store.getEffectiveImageSettings(item).outputDirectory" :disabled="isRunning || item.status !== 'ready'"
              @retry="startImageCompression(item, $event)" />
          </div>

          <div v-if="item.expanded" class="image-details">
            <fieldset class="item-config custom-scrollbar" :disabled="isRunning || checkingInputs || Boolean(taskForItem(item)?.metrics)">
              <div class="settings-heading"><span><i class="pi pi-cog"></i>单项配置</span><label><input type="checkbox" :checked="Boolean(item.settings)" @change="toggleOverride(item, ($event.target as HTMLInputElement).checked)">覆盖全局</label></div>
              <ImageCompressionSettingsPanel compact :model-value="store.getEffectiveImageSettings(item)" @update:model-value="updateItemSettings(item, $event)" />
              <SavedLocationPicker :current="store.getEffectiveImageSettings(item).outputDirectory" :disabled="isRunning || Boolean(taskForItem(item)?.metrics)"
                @select="store.updateImageItemSettings(item.id, { ...store.getEffectiveImageSettings(item), outputDirectory: $event })" />
              <div class="output-directory">
                <div class="min-w-0"><span>输出目录</span><strong :title="store.getEffectiveImageSettings(item).outputDirectory">{{ store.getEffectiveImageSettings(item).outputDirectory || '与源文件同目录' }}</strong></div>
                <button type="button" @click="chooseOutputDirectory(item)"><i class="pi pi-folder-open"></i>选择目录</button>
              </div>
            </fieldset>

            <div class="comparison-panel custom-scrollbar">
              <div class="settings-heading"><span><i class="pi pi-clone"></i>原图 / 结果图对比</span>
                <button v-if="item.previewUrl && item.resultPreviewUrl" type="button" class="text-xs text-primary" @click="sliding = sliding === item.id ? '' : item.id; compareAt = 50">{{ sliding === item.id ? '并排查看' : '滑动对比' }}</button>
              </div>
              <div v-if="sliding === item.id && item.previewUrl && item.resultPreviewUrl" class="relative h-48 overflow-hidden rounded-xl bg-input">
                <img class="absolute inset-0 h-full w-full object-contain" :src="item.resultPreviewUrl" alt="结果图">
                <div class="absolute inset-0 bg-input" :style="{clipPath: 'inset(0 ' + (100-compareAt) + '% 0 0)'}">
                  <img class="h-full w-full object-contain" :src="item.previewUrl" alt="原图">
                </div>
                <span class="absolute inset-y-0 w-0.5 bg-primary" :style="{left: compareAt+'%'}"></span>
                <input type="range" aria-label="左侧原图与右侧结果图的分界" class="absolute inset-x-0 bottom-2 w-full" v-model.number="compareAt">
              </div>
              <div v-else class="comparison-grid">
                <div class="preview-card">
                  <span>原图</span>
                  <img v-if="item.previewUrl" :src="item.previewUrl" :alt="item.name">
                  <div v-else-if="item.error" class="preview-placeholder">原图无法读取</div>
                  <div v-else class="preview-placeholder"><i class="pi pi-spin pi-spinner"></i>正在读取</div>
                  <small>{{ item.width || '—' }} × {{ item.height || '—' }} · {{ formatBytes(item.inputSize) }}</small>
                </div>
                <div class="preview-card" :class="item.resultPreviewUrl ? 'result-ready' : 'result-pending'">
                  <span>结果图</span>
                  <img v-if="item.resultPreviewUrl" :src="item.resultPreviewUrl" :alt="`${item.name} 压缩结果`" @error="onResultPreviewError(item, $event)">
                  <div v-else-if="item.error" class="preview-placeholder">未生成结果</div>
                  <div v-else class="preview-placeholder"><i class="pi" :class="taskForItem(item)?.status === 'failed' ? 'pi-exclamation-triangle' : taskForItem(item)?.status === 'cancelled' ? 'pi-ban' : 'pi-hourglass'"></i>{{ taskForItem(item)?.metrics ? '暂无预览，可打开结果文件' : taskForItem(item)?.status === 'failed' ? '未生成结果' : taskForItem(item)?.status === 'cancelled' ? '任务已取消，未生成结果' : taskForItem(item)?.status === 'completed' ? '已跳过，未生成结果' : '等待真实结果' }}</div>
                  <small v-if="taskForItem(item)?.metrics">{{ resultFacts(item)?.visibleWidth }} × {{ resultFacts(item)?.visibleHeight }} · {{ formatBytes(taskForItem(item)!.metrics!.outputBytes) }}</small>
                  <small v-else>处理完成后显示结果图</small>
                  <small v-if="taskForItem(item)?.metrics" class="result-path" :title="taskForItem(item)?.outputPath">{{ taskForItem(item)?.outputPath }}</small>
                  <ResultActions v-if="taskForItem(item)?.status === 'completed' && taskForItem(item)?.metrics" :path="taskForItem(item)!.outputPath" />
                </div>
              </div>
              <div v-if="estimateFor(item) && !taskForItem(item)?.metrics" class="estimate-card">
                <span><i class="pi pi-chart-bar"></i>前端参考区间（非实际结果）</span>
                <strong>{{ formatBytes(estimateFor(item)!.minimum) }} – {{ formatBytes(estimateFor(item)!.maximum) }}</strong>
                <small>预计大小仅供参考，处理后显示实际大小。</small>
              </div>
              <button type="button" class="remove-item" :disabled="isRunning" @click="store.removeImageItem(item.id)"><i class="pi pi-times"></i>移除此图片</button>
            </div>
          </div>
        </article>
      </div>
      <EnhancedFileDropzone compact mode="file" accept="jpg,jpeg,png,webp" picker-title="选择图片文件" unfiltered-picker hint="继续添加图片" :native-drop="false" @files-selected="onFilesSelected" />
    </div>

    <Modal v-if="updatedPictures.length" :visible="true" title="原图已更改" size="sm" :show-footer="true"
      icon="pi pi-image" @close="updatedPictures = []">
      <div data-testid="image-changed" class="space-y-2 text-sm">
        <p v-for="line in updatedPictures" :key="line" class="break-all font-bold">{{ line }}</p>
        <p class="text-muted">本次尚未压缩。请检查更新后的图片和尺寸设置。</p>
      </div>
      <template #footer><button class="sheet-primary" @click="updatedPictures = []">返回检查</button></template>
    </Modal>
    <Modal :visible="showGlobalSettings" size="lg" :title="applySelection ? '设置所选图片的体积' : '图片批量设置'" :description="applySelection ? '保留每张图的格式、目录与其他设置' : '应用到尚未单独覆盖的图片'" description-as-help icon="pi pi-sliders-h" @update:visible="showGlobalSettings = $event" @close="cancelGlobalSettings">
      <div class="special-settings-dialog" :class="{ locked: isRunning }">
        <p v-if="applySelection && mixedTargets" class="text-sm text-[var(--work-warning)]" data-testid="image-mixed-targets">所选图片的体积设置不同，保存后将统一。</p>
        <ImageCompressionSettingsPanel :goal-only="applySelection" :model-value="imageSettingsDraft" @update:model-value="updateGlobalSettings" />
        <div v-if="!applySelection" class="output-directory">
          <div class="min-w-0"><span>输出目录</span><strong :title="imageSettingsDraft.outputDirectory">{{ imageSettingsDraft.outputDirectory || '与源文件同目录' }}</strong></div>
          <button type="button" @click="chooseOutputDirectory()"><i class="pi pi-folder-open"></i>选择目录</button>
        </div>
        <SavedLocationPicker v-if="!applySelection" :current="imageSettingsDraft.outputDirectory" :disabled="isRunning" @select="imageSettingsDraft = { ...imageSettingsDraft, outputDirectory: $event }" />
      </div>
      <template #footer>
        <button type="button" class="dialog-cancel" @click="cancelGlobalSettings">取消</button>
        <button type="button" class="dialog-save" data-testid="image-save-global-settings" @click="saveGlobalSettings">保存设置</button>
      </template>
    </Modal>
  </section>
</template>

<style scoped>
.batch-progress { min-width:0; flex-shrink:0; }
.batch-progress > :not(.batch-summary) { flex-shrink:0; }
.batch-summary { margin-left:.35rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.image-workspace{display:flex;min-width:0;min-height:0;flex:1;flex-direction:column;gap:.75rem;overflow:hidden}
.workspace-toolbar{display:flex;align-items:center;justify-content:flex-end;gap:1rem}.toolbar-actions{display:flex;flex-shrink:0;align-items:center;gap:.5rem}.toolbar-actions button,.output-directory button{display:flex;align-items:center;justify-content:center;gap:.4rem;height:2.75rem;border-radius:.8rem;padding:0 .9rem;font-size:.7rem;font-weight:900;white-space:nowrap;transition:transform .18s ease,border-color .18s ease,box-shadow .18s ease}.toolbar-actions .secondary-action{width:7.25rem}.toolbar-actions .primary-action,.toolbar-actions .danger-action{width:9.5rem}.toolbar-actions button i{width:1rem;flex:0 0 1rem;text-align:center}.toolbar-actions button:hover:not(:disabled){transform:translateY(-1px);box-shadow:0 10px 22px -17px var(--dynamic-accent)}.toolbar-actions button:active:not(:disabled){transform:scale(.97)}.secondary-action,.output-directory button{border:1px solid var(--border-subtle);background:var(--bg-input);color:var(--text-content)}.primary-action{border:0;background:var(--dynamic-accent);color:var(--accent-ink, white)}.primary-action:disabled{cursor:not-allowed;filter:saturate(.25);opacity:.5}.batch-progress{display:flex;align-items:center;gap:.5rem;border-radius:.8rem;background:color-mix(in srgb,var(--dynamic-accent) 8%,transparent);padding:.55rem .75rem;color:var(--text-muted);font-size:.68rem;font-weight:800}.batch-progress i,.batch-progress strong{color:var(--dynamic-accent)}.batch-progress strong{margin-left:auto}
.special-settings-dialog{min-width:0}.settings-heading{display:flex;align-items:center;justify-content:space-between;gap:.75rem;margin-bottom:.7rem;color:var(--text-content);font-size:.73rem;font-weight:900}.settings-heading span{display:flex;align-items:center;gap:.45rem}.settings-heading i{color:var(--dynamic-accent)}.settings-heading small,.settings-heading label{color:var(--text-muted);font-size:.65rem;font-weight:750}.settings-heading label{display:flex;align-items:center;gap:.35rem}.settings-heading input{accent-color:var(--dynamic-accent)}.output-directory{display:flex;align-items:center;justify-content:space-between;gap:.75rem;margin-top:.7rem;border:1px solid var(--border-subtle);border-radius:.8rem;background:color-mix(in srgb,var(--bg-input) 65%,transparent);padding:.55rem .65rem}.output-directory>div{display:flex;min-width:0;flex-direction:column;gap:.15rem}.output-directory span{color:var(--text-muted);font-size:.62rem;font-weight:800}.output-directory strong{overflow:hidden;color:var(--text-content);font-size:.72rem;text-overflow:ellipsis;white-space:nowrap}.output-directory button{height:2.1rem;flex-shrink:0}.dialog-cancel,.dialog-save{border-radius:.75rem;padding:.65rem 1rem;font-size:.7rem;font-weight:900}.dialog-cancel{border:1px solid var(--border-subtle);background:var(--bg-input);color:var(--text-content)}.dialog-save{background:var(--dynamic-accent);color:var(--accent-ink, white);box-shadow:0 10px 24px -15px var(--dynamic-accent)}
.image-empty{display:flex;min-height:0;flex:1}.image-empty :deep(.drop-area){display:flex;min-height:15rem;width:100%;align-items:center;justify-content:center}.image-list-shell{display:flex;min-height:0;flex:1;flex-direction:column;gap:.55rem}.image-list-summary{display:flex;flex-wrap:wrap;align-items:center;gap:.4rem .75rem;color:var(--text-muted);font-size:.68rem;font-weight:750}.image-list-summary strong{color:var(--dynamic-accent)}.image-list-summary button{margin-left:auto;color:var(--text-muted)}.image-list{display:flex;min-height:0;flex:1;flex-direction:column;gap:.55rem;overflow-x:hidden;overflow-y:auto;padding-right:.25rem}.image-task{max-width:100%;min-width:0;flex:0 0 auto;overflow:hidden;border:1px solid var(--border-subtle);border-radius:1rem;background:color-mix(in srgb,var(--bg-card) 76%,transparent);transition:.2s ease}.image-task.expanded{border-color:color-mix(in srgb,var(--dynamic-accent) 38%,transparent);box-shadow:0 18px 34px -28px #000}.image-task.rejected{border-color:color-mix(in srgb,#ef4444 35%,transparent)}
.image-row{display:grid;width:100%;min-width:0;grid-template-columns:minmax(9rem,1.5fr) minmax(6rem,.62fr) minmax(5rem,.48fr) minmax(4.5rem,.42fr) minmax(5.2rem,.52fr) minmax(4.7rem,.46fr) 1.5rem;align-items:center;gap:.65rem;padding:.75rem;text-align:left}.image-name{display:flex;min-width:0;align-items:center;gap:.65rem}.image-name>i{display:flex;width:2rem;height:2rem;flex-shrink:0;align-items:center;justify-content:center;border:1px solid color-mix(in srgb,var(--dynamic-accent) 20%,transparent);border-radius:.65rem;background:color-mix(in srgb,var(--dynamic-accent) 8%,transparent);color:var(--dynamic-accent)}.image-name>span{display:flex;min-width:0;flex-direction:column}.image-name strong,.image-name small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.image-name strong{color:var(--text-content);font-size:.74rem}.image-name small,.image-status small,.image-saving small{color:var(--text-muted);font-size:.6rem}.image-dimensions,.image-size,.image-format{overflow:hidden;color:var(--text-muted);font-size:.68rem;font-weight:800;text-overflow:ellipsis;white-space:nowrap}.image-format{color:var(--dynamic-accent)}.image-status,.image-saving{display:flex;min-width:0;flex-direction:column;gap:.12rem;color:var(--text-content);font-size:.68rem}.image-status.ready strong{color:var(--dynamic-accent)}.image-status.rejected strong{color:#ef4444}.row-actions{color:var(--text-muted)}
.image-details{display:grid;min-width:0;height:clamp(20rem,48vh,29rem);grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr);overflow:hidden;border-top:1px solid var(--border-subtle)}.item-config,.comparison-panel{min-width:0;min-height:0;overflow-x:hidden;overflow-y:auto;padding:1rem}.item-config{border-right:1px solid var(--border-subtle)}.comparison-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.65rem}.preview-card{display:flex;min-width:0;flex-direction:column;gap:.45rem;border:1px solid var(--border-subtle);border-radius:.85rem;background:var(--bg-input);padding:.55rem}.preview-card>span{color:var(--text-content);font-size:.67rem;font-weight:900}.preview-card img,.preview-placeholder{width:100%;height:8rem;border-radius:.65rem;background:color-mix(in srgb,var(--bg-base) 65%,transparent);object-fit:contain}.preview-placeholder{display:flex;align-items:center;justify-content:center;gap:.4rem;color:var(--text-muted);font-size:.65rem;font-weight:750}.preview-card small{overflow:hidden;color:var(--text-muted);font-size:.6rem;text-overflow:ellipsis;white-space:nowrap}.result-pending{border-style:dashed}.estimate-card{display:flex;flex-direction:column;gap:.35rem;margin-top:.75rem;border:1px solid color-mix(in srgb,var(--dynamic-accent) 24%,transparent);border-radius:.85rem;background:color-mix(in srgb,var(--dynamic-accent) 6%,transparent);padding:.75rem}.estimate-card span{color:var(--text-content);font-size:.67rem;font-weight:900}.estimate-card strong{color:var(--dynamic-accent);font-size:1rem}.estimate-card small{color:var(--text-muted);font-size:.62rem;font-weight:650;line-height:1.5}.remove-item{margin-top:.7rem;color:#ef4444;font-size:.67rem;font-weight:850}.remove-item i{margin-right:.35rem}
.danger-action{border:1px solid color-mix(in srgb,#ef4444 45%,transparent);background:color-mix(in srgb,#ef4444 14%,var(--bg-input));color:#ef4444}.locked{pointer-events:none;opacity:.68}.image-status.completed strong{color:var(--dynamic-accent)}.image-status.failed strong{color:#ef4444}.image-status.cancelled strong{color:#f59e0b}.image-status small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.image-saving strong{font-size:.68rem}.result-ready{border-color:color-mix(in srgb,var(--dynamic-accent) 35%,transparent)}.result-path{direction:ltr;text-align:left}.open-result{display:flex;align-items:center;justify-content:center;gap:.35rem;border:1px solid var(--border-subtle);border-radius:.55rem;background:var(--bg-card);padding:.35rem;color:var(--text-content);font-size:.62rem;font-weight:850}
@media(max-width:900px){.image-row{grid-template-columns:minmax(8rem,1fr) minmax(5.5rem,.5fr) minmax(4.5rem,.4fr) minmax(5rem,.45fr) 1.5rem}.image-size,.image-format{display:none}}
@media(max-width:620px){.workspace-toolbar{align-items:flex-start;flex-direction:column}.toolbar-actions,.toolbar-actions button{width:100%}.image-dimensions,.image-saving{display:none}.image-details{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.comparison-grid{grid-template-columns:minmax(0,1fr)}.preview-card img,.preview-placeholder{height:6rem}.item-config,.comparison-panel{padding:.7rem}}
.image-list-shell { container: image-queue / inline-size; }
.image-list-summary button.unreadable-link:not(:last-child) {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: 0;
  font-size: clamp(12px, 3.3cqw, 15px);
  color: var(--work-warning);
  background: color-mix(in srgb, var(--work-warning) 9%, transparent);
}
.unreadable-link i { font-size: .8em; }
.compact-saving { display: none; }
@media (max-width: 620px) {
  .image-row { grid-template-columns: minmax(0,1fr) minmax(6.25rem,.52fr) 1.5rem; }
  .image-status .compact-saving { display: block; white-space: normal; }
  .compact-saving + small { display: none; }
}
.item-config:disabled { opacity: .7; }
@container image-queue (max-width: 560px) {
  .image-list-summary:has(.unreadable-link) { font-size: clamp(13px, 3.25cqw, 16px) !important; }
  .image-list-summary:has(.unreadable-link) button { padding: 5px 7px !important; }
  .image-list-summary:has([data-testid="image-selection-settings"]) { font-size: clamp(13px, 3.25cqw, 16px) !important; }
  .image-list-summary:has([data-testid="image-selection-settings"]) button { padding: 5px 7px !important; white-space: nowrap; }
  .image-list-summary:has([data-testid="image-selection-settings"]) button:last-child span { display: none; }
}
</style>
