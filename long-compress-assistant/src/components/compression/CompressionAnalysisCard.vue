<script setup lang="ts">
import { compressionAnalysisFormat } from '@/utils/sevenZipMethod'
import HelpHint from '@/components/ui/HelpHint.vue'
import { computed } from 'vue'
import { useCompressionStore, type CompressionOptions } from '@/stores/compression'
import { useTauriCommands } from '@/composables/useTauriCommands'
import { extractErrorMessage } from '@/utils'

const props = defineProps<{
  jobId: string
  paths: string[]
  modelValue: CompressionOptions
  disabled?: boolean
  compact?: boolean
}>()
const emit = defineEmits<{ (event: 'update:modelValue', value: CompressionOptions): void }>()
const store = useCompressionStore()
const commands = useTauriCommands()
const state = computed(() => store.compressionAnalysis[props.jobId])
const result = computed(() => state.value?.result)
const isCopy = computed(() => props.modelValue.format === '7z' && props.modelValue.sevenZipMethod === 'copy')
const copyAdvice = computed(() => props.modelValue.format === '7z' && !isCopy.value && result.value?.recommendedSevenZipMethod === 'copy')
const isStore = computed(() => props.modelValue.format === 'zip' && (props.modelValue.zipMethod === 'store' || (props.modelValue.zipMethod ?? 'deflate') === 'deflate' && props.modelValue.level === 0))
const storeAdvice = computed(() => props.modelValue.format === 'zip' && !isStore.value && result.value?.recommendedZipMethod === 'store')
const packingAdvice = computed(() => copyAdvice.value || storeAdvice.value)
const stale = computed(() => state.value?.status === 'completed' && (
  state.value.format !== props.modelValue.format || state.value.level !== props.modelValue.level ||
  (props.modelValue.format === '7z' && ((state.value.sevenZipMethod ?? 'lzma2') !== (props.modelValue.sevenZipMethod ?? 'lzma2') || (state.value.sevenZipFilter ?? 'none') !== (props.modelValue.sevenZipFilter ?? 'none') || (state.value.sevenZipDeltaDistance ?? 1) !== (props.modelValue.sevenZipDeltaDistance ?? 1))) ||
  (props.modelValue.format === 'zip' && (state.value.zipMethod ?? 'deflate') !== (props.modelValue.zipMethod ?? 'deflate'))
))

const formatBytes = (value: number) => {
  if (value < 1024) return `${value} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let size = value / 1024
  let index = 0
  while (size >= 1024 && index < units.length - 1) { size /= 1024; index++ }
  return `${size.toFixed(size >= 100 ? 0 : size >= 10 ? 1 : 2)} ${units[index]}`
}

const confidenceLabel = (confidence?: string) => ({ low: '初步', medium: '中等', high: '较高' }[confidence || 'low'])

const analyze = async () => {
  if (props.disabled || state.value?.status === 'running') return
  const settings = { ...props.modelValue }
  const analysisFormat = compressionAnalysisFormat(settings)
  const analysisId = `analysis-${Date.now()}-${Math.random().toString(36).slice(2)}`
  store.setAnalysisState(props.jobId, {
    status: 'running', analysisId, format: settings.format, level: settings.level, sevenZipFilter: settings.sevenZipFilter, sevenZipDeltaDistance: settings.sevenZipDeltaDistance, sevenZipMethod: settings.sevenZipMethod, zipMethod: settings.zipMethod,
  })
  try {
    const analysis = await commands.analyzeCompressionSources(
      analysisId, props.paths, analysisFormat, settings.level,
    )
    if (store.compressionAnalysis[props.jobId]?.analysisId !== analysisId) return
    store.setAnalysisState(props.jobId, {
      status: 'completed', analysisId, format: settings.format, sevenZipFilter: settings.sevenZipFilter, sevenZipDeltaDistance: settings.sevenZipDeltaDistance, sevenZipMethod: settings.sevenZipMethod, zipMethod: settings.zipMethod,
      level: settings.level, result: analysis,
    })
  } catch (error) {
    if (store.compressionAnalysis[props.jobId]?.analysisId !== analysisId) return
    if (store.compressionAnalysis[props.jobId]?.status === 'cancelled') return
    store.setAnalysisState(props.jobId, {
      status: 'failed', analysisId, format: settings.format, sevenZipFilter: settings.sevenZipFilter, sevenZipDeltaDistance: settings.sevenZipDeltaDistance, sevenZipMethod: settings.sevenZipMethod, zipMethod: settings.zipMethod,
      level: settings.level, error: extractErrorMessage(error),
    })
  }
}

const cancel = async () => {
  const settings = { ...props.modelValue }
  const analysisFormat = compressionAnalysisFormat(settings)
  const analysisId = state.value?.analysisId
  if (!analysisId || state.value?.status !== 'running') return
  store.setAnalysisState(props.jobId, { ...state.value, status: 'cancelled' })
  try { await commands.cancelCompressionAnalysis(analysisId) } catch { /* analysis may have just completed */ }
}

const applyRecommendation = () => {
  if (!result.value || props.disabled || stale.value) return
  if (storeAdvice.value) {
    emit('update:modelValue', { ...props.modelValue, zipMethod: 'store' })
    return
  }
  if (copyAdvice.value) {
    emit('update:modelValue', { ...props.modelValue, sevenZipMethod: 'copy' })
    return
  }
  emit('update:modelValue', {
    ...props.modelValue,
    format: result.value.recommendedFormat as CompressionOptions['format'],
    level: result.value.recommendedLevel,
    ...(result.value.recommendedFormat === '7z' ? { sevenZipMethod: 'lzma2' as const } : {}),
    ...(result.value.recommendedFormat === 'zip' ? { zipMethod: 'deflate' as const } : {}),
    createSolidArchive: result.value.recommendedFormat === '7z' && result.value.recommendedSolid,
  })
}
</script>

<template>
  <section v-if="!(modelValue.format === 'swm' || modelValue.format === 'esd' || (modelValue.format === 'wim' && ['xpress', 'lzx', 'lzms', 'solid'].includes(modelValue.wimMethod || '')))" data-testid="compression-analysis" class="analysis-card" :class="{ 'is-compact': compact }">
    <div class="analysis-header flex flex-wrap items-center justify-between gap-3">
      <div class="min-w-0">
        <div class="analysis-title flex items-center gap-2 text-sm font-black text-content"><i class="pi pi-sparkles text-primary"></i>智能压缩分析<HelpHint label="智能压缩分析说明">仅读取最多 2 MiB 内容样本；结果不会自动修改设置。</HelpHint></div>
      </div>
      <button v-if="state?.status === 'running'" type="button" class="analysis-button is-cancel" @click="cancel"><i class="pi pi-stop-circle"></i>取消分析</button>
      <button v-else type="button" class="analysis-button" :disabled="disabled" @click="analyze"><i class="pi pi-chart-line"></i>{{ result ? '重新分析' : '分析预计体积' }}</button>
    </div>

    <div v-if="state?.status === 'running'" class="analysis-loading"><i class="pi pi-spin pi-spinner"></i><span>正在统计文件并抽样分析…</span></div>
    <div v-else-if="state?.status === 'failed'" class="analysis-error"><i class="pi pi-exclamation-triangle"></i><span>{{ state.error }}</span></div>
    <div v-else-if="state?.status === 'cancelled'" class="mt-3 text-xs font-bold text-muted">分析已取消，不会影响压缩任务。</div>

    <div v-if="result" class="mt-4 space-y-3" :class="{ 'opacity-60': stale }">
      <div v-if="stale" class="analysis-stale"><i class="pi pi-info-circle"></i>格式、方法或等级已经改变，请重新分析后再参考结果。</div>
      <div class="analysis-metrics">
        <div><span>源数据</span><strong>{{ formatBytes(result.totalSize) }}</strong></div>
        <div><span>预计体积</span><strong>{{ formatBytes(result.estimatedSize) }}</strong></div>
        <div><span>预计节省</span><strong>{{ Math.max(0, Math.round((1 - result.estimatedRatio) * 100)) }}%</strong></div>
        <div><span>典型耗时</span><strong>{{ result.estimatedSecondsLow }}–{{ result.estimatedSecondsHigh }} 秒</strong></div>
        <div v-if="state?.actualSize !== undefined"><span>实际体积</span><strong>{{ formatBytes(state.actualSize) }}</strong></div>
        <div v-if="state?.predictionErrorPercent !== undefined"><span>预测误差</span><strong>{{ state.predictionErrorPercent }}%</strong></div>
      </div>
      <div v-if="!isCopy && !isStore" class="analysis-recommendation" :data-testid="copyAdvice ? 'sevenz-copy-advice' : storeAdvice ? 'zip-store-advice' : undefined">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <strong class="text-sm text-content">{{ copyAdvice ? '建议仅归档 · Copy' : storeAdvice ? '建议仅存储 · Store' : `建议 ${result.recommendedFormat.toUpperCase()} · L${result.recommendedLevel}` }}</strong>
            <span class="analysis-badge">{{ confidenceLabel(result.confidence) }}置信度</span>
            <span v-if="!packingAdvice && result.recommendedSolid" class="analysis-badge">固实压缩</span>
          </div>
          <p v-if="storeAdvice" class="mt-2 text-xs text-muted leading-5">样本压缩收益不足 2%，可快速打包。<HelpHint label="仅存储建议说明">仅改当前任务的 ZIP 方法，保留原强度、密码、加密方式和分卷设置；不会自动执行。仅存储不缩小数据，实际大小还包含目录信息和加密开销。</HelpHint></p>
          <p v-else-if="copyAdvice" class="mt-2 text-xs text-muted leading-5">样本压缩收益不足 2%，可快速打包。<HelpHint label="仅归档建议说明">仅改当前任务的方法，保留原强度、密码、固实和分卷设置；不会自动执行。仅归档不缩小数据，实际大小还包含目录信息和加密开销。</HelpHint></p>
          <ul v-else class="mt-2 space-y-1 text-xs text-muted leading-5"><li v-for="reason in result.reasons" :key="reason">· {{ reason }}</li></ul>
          <p class="mt-2 text-xs text-dim">已抽样 {{ formatBytes(result.sampledBytes) }} / {{ result.sampledFiles }} 个文件<template v-if="!packingAdvice">；常见压缩类型 {{ result.lowValueFileCount }} 个</template>。</p>
        </div>
        <button type="button" class="analysis-apply" :disabled="disabled || stale" @click="applyRecommendation">{{ copyAdvice ? '改用仅归档' : storeAdvice ? '改用仅存储' : '采用建议' }}</button>
      </div>
      <p v-else class="text-xs text-muted leading-5">{{ isStore ? '仅存储' : '仅归档' }}不压缩数据，预计体积包含打包开销；实际结果以生成的文件为准。</p>
    </div>
  </section>
</template>

<style scoped>
.analysis-card { min-width: 0; border: 1px solid color-mix(in srgb, var(--dynamic-accent) 24%, var(--border-subtle)); border-radius: 1rem; padding: .9rem; background: linear-gradient(145deg, color-mix(in srgb, var(--dynamic-accent) 7%, var(--bg-card)), color-mix(in srgb, var(--bg-input) 55%, transparent)); overflow: hidden; }
.analysis-card.is-compact { padding: .65rem; border-radius: .75rem; }
.analysis-card.is-compact > .flex { flex-wrap: nowrap; gap: .5rem; }
.analysis-title { white-space: nowrap; }
.analysis-card.is-compact .analysis-description { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.analysis-card.is-compact .analysis-button { min-height: 2rem; padding-inline: .6rem; white-space: nowrap; }
.analysis-button, .analysis-apply { min-height: 2.25rem; padding: 0 .8rem; display: inline-flex; align-items: center; justify-content: center; gap: .4rem; border-radius: .7rem; background: var(--dynamic-accent); color: var(--accent-ink, white); font-size: .7rem; font-weight: 900; }
.analysis-button:disabled, .analysis-apply:disabled { opacity: .45; cursor: not-allowed; }
.analysis-button.is-cancel { background: color-mix(in srgb, #ef4444 75%, var(--bg-card)); }
.analysis-loading, .analysis-error, .analysis-stale { margin-top: .75rem; display: flex; align-items: center; gap: .5rem; border-radius: .7rem; padding: .65rem .75rem; font-size: .72rem; font-weight: 800; }
.analysis-loading { color: var(--dynamic-accent); background: color-mix(in srgb, var(--dynamic-accent) 9%, transparent); }
.analysis-error { color: #f87171; background: color-mix(in srgb, #ef4444 10%, transparent); }
.analysis-stale { color: #f59e0b; background: color-mix(in srgb, #f59e0b 10%, transparent); }
.analysis-metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .5rem; }
.analysis-metrics > div { min-width: 0; border-radius: .7rem; padding: .65rem; background: color-mix(in srgb, var(--bg-input) 62%, transparent); }
.analysis-metrics span, .analysis-metrics strong { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.analysis-metrics span { font-size: .62rem; color: var(--text-muted); font-weight: 800; }
.analysis-metrics strong { margin-top: .2rem; color: var(--text-content); font-size: .8rem; }
.analysis-recommendation { display: flex; align-items: flex-start; justify-content: space-between; gap: .8rem; border-top: 1px solid var(--border-subtle); padding-top: .75rem; }
.analysis-badge { border-radius: 999px; padding: .18rem .45rem; background: color-mix(in srgb, var(--dynamic-accent) 12%, transparent); color: var(--dynamic-accent); font-size: .6rem; font-weight: 900; }
.analysis-apply { flex-shrink: 0; }
@media (max-width: 850px) { .analysis-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); } .analysis-recommendation { flex-direction: column; } .analysis-apply { width: 100%; } }
</style>
