<script setup lang="ts">
import { isFixedLzopFormat } from '@/utils/compressionFormat'
import SevenZipPreprocessField from '@/components/compression/SevenZipPreprocessField.vue'
import BatchConfigImpact from './BatchConfigImpact.vue'
import { batchConfigSummary, type BatchSubject } from '@/utils/batchConfigSummary'
import CompressionPurposePicker from '@/components/compression/CompressionPurposePicker.vue'
import type { PurposePatch } from '@/utils/compressionPurpose'
import { computed, ref, watch } from 'vue'
import { open } from '@tauri-apps/api/dialog'
import HelpHint from '@/components/ui/HelpHint.vue'
import Modal from '@/components/ui/Modal.vue'
import ThemedSelect from '@/components/ui/ThemedSelect.vue'
import SavedLocationPicker from '@/components/ui/SavedLocationPicker.vue'
import { useSavedLocations } from '@/composables/useSavedLocations'
import { useAppStore } from '@/stores/app'
import type { BatchConfigPatch } from '@/types/batchConfig'
import { isZipPasswordEncoding, ZIP_PASSWORD_ENCODING_OPTIONS } from '@/types/zipPassword'

defineOptions({ inheritAttrs: false })
const props = defineProps<{ hint?:string; count: number; mode: 'compression' | 'decompression'; subjects?: BatchSubject[] }>()
const emit = defineEmits<{ apply: [patch: BatchConfigPatch, complete?: (error?: string) => void]; clear: [] }>()
const app = useAppStore()
const tr = (zh:string, en:string) => app.language === 'en-US' ? en : zh
const visible = ref(false)
const applyError = ref('')
const advancedOpen = ref(false)
const purposePickerKey = ref(0)
const purposeReady = ref(true)
let editingSession = 0
const format = ref('keep')
const volumeMode = ref<'keep' | 'off' | 'size'>('keep')
const volumeMiB = ref('1024')
const canEditLzopVolumes = computed(() => props.mode === 'compression' && (isFixedLzopFormat(format.value) ||
  format.value === 'keep' && !!props.subjects?.length && props.subjects.every(subject => isFixedLzopFormat(subject.format || ''))))
const level = ref('keep')
const zipMethod = ref('keep')
const sevenZipMethod = ref('keep')
const sevenZipFilter = ref<'keep'|'none'|'delta'|'bcj_x86'|'bcj_arm32'|'bcj_arm_thumb'|'bcj_arm64' | 'bcj_riscv'>('keep')
const sevenZipDeltaDistance = ref<number>()
const wimMethod = ref('keep')
const purposeExtras = ref<BatchConfigPatch>({})
function previewPurpose(patch?: PurposePatch) {
  const { format: nextFormat, level: nextLevel, zipMethod: method, sevenZipMethod: seven, ...extras } = patch ?? {}
  format.value = nextFormat ?? 'keep'
  level.value = nextLevel === undefined ? 'keep' : String(nextLevel)
  zipMethod.value = method ?? 'keep'
  sevenZipMethod.value = seven ?? 'keep'
  purposeExtras.value = extras
  purposeReady.value = !!patch
  applyError.value = ''
}
function changeFormat(value: string) {
  if (value === format.value && purposeReady.value) return
  format.value = value
  purposeExtras.value = {}
  purposeReady.value = true
  purposePickerKey.value++
  applyError.value = ''
}

watch(format, () => { if (format.value === 'swm' && !['keep','store','xpress','lzx'].includes(wimMethod.value)) wimMethod.value = 'keep' })
const recovery = ref('keep')
const recoveryVolumes = ref('keep')
const subfolder = ref('keep')
const zipPasswordEncoding = ref('keep')
const applying = ref(false)
const destination = ref<'keep' | 'source' | 'custom'>('keep')
const outputDirectory = ref('')
const targetFormats = computed(() => format.value === 'keep' ? props.subjects?.flatMap(subject => subject.format ? [subject.format] : []) : [format.value])
const hasTargetFormat = (...values: string[]) => !targetFormats.value?.length || targetFormats.value.some(value => values.includes(value))
const showLevel = computed(() => !canEditLzopVolumes.value && (!targetFormats.value?.length || targetFormats.value.some(value => !['lzo','tar.lzo','wim','esd','swm'].includes(value))) &&
  !(format.value === '7z' && sevenZipMethod.value === 'copy') && !(format.value === 'zip' && zipMethod.value === 'store'))
const rarTargetsOnly = computed(() => !targetFormats.value?.length || targetFormats.value.every(value => value === 'rar'))
const showRarVolumes = computed(() => rarTargetsOnly.value && (!props.subjects?.length || props.subjects.some(subject => subject.split !== false)))
const showPasswordEncoding = computed(() => hasTargetFormat('zip', 'zipx') && (!props.subjects?.length ||
  props.subjects.some(subject => subject.encrypted !== false && (format.value !== 'keep' || ['zip','zipx'].includes(subject.format || '')))))
const keep = { value: 'keep', get label() { return tr('保持各自设置','Keep current settings') } }
const formats = computed(() => [keep, { value: 'tar.lzo', label: tr('TAR.LZO（目录，无加密）','TAR.LZO (folders, no encryption)') }, { value: 'lzo', label: tr('LZOP（多文件，无加密）','LZOP (multiple files, no encryption)') }, { value: 'swm', label: tr('SWM · 原生分包（无加密）','SWM · split (no encryption)') }, { value: 'wim', label: tr('WIM（无加密）','WIM (no encryption)') }, { value: 'esd', label: tr('ESD · 固实（无加密）','ESD · solid (no encryption)') }, { value: 'zpaq', label: 'ZPAQ' }, { value: 'zip', label: 'ZIP' }, { value: 'zipx', label: 'ZIPX（XZ）' }, { value: '7z', label: '7Z' }, { value: 'rar', label: tr('RAR（需要 WinRAR）','RAR (requires WinRAR)') }, { value: 'tar.lz', label: tr('TAR.LZIP（无加密）','TAR.LZIP (no encryption)') }, { value: 'lzma', label: tr('LZMA（单文件，无加密）','LZMA (one file, no encryption)') }, { value: 'tar.lzma', label: tr('TAR.LZMA（多文件，无加密）','TAR.LZMA (multiple files, no encryption)') }, { value: 'lzma.aes', label: tr('LZMA.AES（单文件加密）','LZMA.AES (one encrypted file)') }, { value: 'tar.lzma.aes', label: tr('TAR.LZMA.AES（多文件加密）','TAR.LZMA.AES (encrypted files)') }])
const levels = computed(() => [keep, ...Array.from({ length: 10 }, (_, value) => ({ value: String(value), label: `${value}${value === 0 ? tr(' · 最低强度（兼容 ZIP 仅存储）',' · lowest (ZIP Store)') : value === 9 ? tr(' · 最小体积',' · smallest') : value === 1 ? tr(' · 更快',' · faster') : ''}` }))])
const subfolders = computed(() => [keep, { value: 'yes', label: tr('创建同名子文件夹','Create a folder per archive') }, { value: 'no', label: tr('直接放入输出目录','Extract directly to destination') }])
function openConfiguration() {
  editingSession++
  advancedOpen.value = false
  purposePickerKey.value++
  purposeReady.value = true
  purposeExtras.value = {}
  volumeMode.value = 'keep'; volumeMiB.value = '1024'
  format.value = level.value = subfolder.value = recovery.value = 'keep'
  recoveryVolumes.value = zipMethod.value = 'keep'
  wimMethod.value = sevenZipMethod.value = 'keep'
  sevenZipFilter.value='keep'; sevenZipDeltaDistance.value=undefined
  zipPasswordEncoding.value = 'keep'
  destination.value = 'keep'
  outputDirectory.value = applyError.value = ''
  visible.value = true
}
watch(visible, value => { if (!value) purposeExtras.value = {} })
watch(() => props.count, count => { if (!count) visible.value = false })
function setOutput(path: string) { outputDirectory.value = path; destination.value = 'custom' }
async function chooseOutput() {
  const session = editingSession
  try {
    const path = await open({ directory: true, multiple: false, title: tr('选择所选任务的输出目录','Choose output folder') })
    if (!visible.value || session !== editingSession) return
    if (typeof path === 'string') { setOutput(path); useSavedLocations().remember(path) }
  } catch { app.setError(tr('无法选择输出目录，请重试。','Could not choose a folder. Try again.')) }
}
const stagedPatch = computed(() => {
  const patch: BatchConfigPatch = { ...purposeExtras.value }
  if (destination.value !== 'keep') patch.outputDirectory = destination.value === 'source' ? '' : outputDirectory.value.trim()
  if (props.mode === 'compression') {
    if (canEditLzopVolumes.value && volumeMode.value !== 'keep') {
      patch.splitArchive = volumeMode.value === 'size'
      if (volumeMode.value === 'size') patch.splitSize = String(volumeMiB.value)
    }
    if (formats.value.some(option => option.value === format.value) && format.value !== 'keep') patch.format = format.value as BatchConfigPatch['format']
    if (hasTargetFormat('7z')) {
      if (sevenZipFilter.value !== 'keep') patch.sevenZipFilter = sevenZipFilter.value
      if (sevenZipDeltaDistance.value !== undefined) patch.sevenZipDeltaDistance = sevenZipDeltaDistance.value
      if (sevenZipMethod.value !== 'keep') patch.sevenZipMethod = sevenZipMethod.value as BatchConfigPatch['sevenZipMethod']
    }
    if (hasTargetFormat('zip') && zipMethod.value !== 'keep') patch.zipMethod = zipMethod.value as BatchConfigPatch['zipMethod']
    if (hasTargetFormat('wim', 'swm') && wimMethod.value !== 'keep') patch.wimMethod = wimMethod.value as BatchConfigPatch['wimMethod']
    if (showLevel.value && level.value !== 'keep') patch.level = Number(level.value)
    if (rarTargetsOnly.value && recovery.value !== 'keep') patch.rarRecoveryPercent = Number(recovery.value)
    if (showRarVolumes.value && recoveryVolumes.value !== 'keep') patch.rarRecoveryVolumes = Number(recoveryVolumes.value)
    if (showPasswordEncoding.value && isZipPasswordEncoding(zipPasswordEncoding.value)) patch.zipPasswordEncoding = zipPasswordEncoding.value
  } else {
    if (subfolder.value !== 'keep') patch.extractToSubfolder = subfolder.value === 'yes'
    if (zipPasswordEncoding.value === 'auto' || isZipPasswordEncoding(zipPasswordEncoding.value)) patch.zipPasswordEncoding = zipPasswordEncoding.value
  }
  return patch
})
const changes = computed(() => {
  const summary = batchConfigSummary(stagedPatch.value, app.language === 'en-US')
  if (['lzo', 'tar.lzo', 'tar.lz', 'lzma', 'tar.lzma'].includes(format.value) && props.subjects?.some(subject => subject.encrypted)) {
    summary.push(tr('所选加密任务改用此格式后将关闭新包密码','This format will remove output encryption.'))
  }
  return summary
})
const canApply = computed(() => purposeReady.value && Object.keys(stagedPatch.value).length > 0 &&
  (destination.value !== 'custom' || !!outputDirectory.value.trim()) &&
  (!canEditLzopVolumes.value || volumeMode.value !== 'size' || Number.isSafeInteger(Number(volumeMiB.value)) && Number.isSafeInteger(Number(volumeMiB.value) * 1048576) && Number(volumeMiB.value) >= 1))
function apply() {
  if (!canApply.value || applying.value) return
  applyError.value = ''
  applying.value = true
  emit('apply', stagedPatch.value, error => {
    applying.value = false
    if (error) applyError.value = error
    else { visible.value = false; purposeExtras.value = {} }
  })
}
</script>

<template>
  <section v-if="count" v-bind="$attrs" class="batch-config-bar min-w-0 rounded-xl border border-primary/25 bg-primary/5 px-3 py-2" data-testid="batch-config-bar">
    <div class="flex flex-wrap items-center gap-2">
      <span class="mr-auto text-sm font-semibold text-content">{{ app.language === 'en-US' ? count + ' selected' : '已选 ' + count + ' 项' }}</span>
      <slot name="selection-actions" />
      <button type="button" class="batch-button bg-primary text-white" :disabled="applying" aria-haspopup="dialog" @click="openConfiguration">
        <i class="pi pi-sliders-h" aria-hidden="true"></i>{{ tr('修改所选配置','Edit selection') }}
      </button>
      <button type="button" class="batch-button text-muted hover:bg-input" @click="emit('clear')">{{ tr('取消选择','Clear selection') }}</button>
    </div>
  </section>
  <Modal v-model:visible="visible" :title="mode === 'compression' ? tr('修改所选压缩配置','Edit compression settings') : tr('修改所选解压配置','Edit extraction settings')" :description="app.language === 'en-US' ? count + ' selected' : '已选 ' + count + ' 项任务'" icon="pi pi-sliders-h" size="md" :cancel-text="tr('关闭批量配置','Close settings')" :show-close-button="!applying" :close-on-backdrop="!applying" :close-on-escape="!applying">
    <fieldset :disabled="applying" class="space-y-4 min-w-0" data-testid="batch-config-fields">
      <p v-if="hint" class="text-xs leading-relaxed text-muted">{{ hint }}</p>
      <CompressionPurposePicker v-if="mode === 'compression'" :key="purposePickerKey" staged live-preview :disabled="applying" @preview="previewPurpose" />
      <p v-if="format === 'esd'" class="text-xs text-muted" data-testid="batch-esd-hint">{{ tr('ESD 使用 LZMS 固实归档，不支持原生密码，编码更耗内存和时间；保留各条分卷大小。','ESD uses solid LZMS without native passwords. Requires more time and memory. Volume sizes are kept.') }}</p>
      <p v-if="format === 'wim'" class="text-xs text-muted" data-testid="batch-wim-hint">{{ tr('WIM 可选仅存储、XPRESS、LZX、LZMS 或固实压缩，不使用压缩强度；保留各条分卷大小。带密码的任务需先明确处理密码，应用失败时原配置保持。','WIM uses a method instead of a level. Keeps volume sizes. Resolve password settings first.') }}</p>
      <p v-if="format === 'tar.lz'" class="text-xs text-muted">{{ tr('TAR.LZIP 无密码加密；保留各自的数字分卷设置，接收方需集齐全部卷。','TAR.LZIP has no encryption. Keep all numbered volumes together.') }}</p>
      <p v-if="format === 'lzma'" class="text-xs text-muted" data-testid="batch-lzma-hint">{{ tr('每条任务需是一个普通文件；保留各自分卷，关闭不适用的密码和文件名加密。目录或多文件请选择 TAR 组合。','One file per task. Keeps volume sizes and disables encryption. Choose a TAR format for folders.') }}</p>
      <p v-if="['tar.lzma', 'lzma.aes', 'tar.lzma.aes'].includes(format)" class="text-xs leading-relaxed text-muted" data-testid="batch-lzma-combination-hint">{{ format === 'tar.lzma' ? tr('适合目录和多个文件；保留各自分卷，关闭不适用的加密。需要密码请选择 TAR.LZMA.AES。','For folders and multiple files. Keeps volume sizes and disables encryption. For passwords choose TAR.LZMA.AES.') : `${format === 'lzma.aes' ? tr('每条任务需是一个普通文件。','One regular file per task.') : tr('适合目录和多个文件。','For folders and multiple files.')}${tr('保留各自密码和分卷；未设置密码的任务请展开后填写。接收方需使用 Long解压 v1.5.24 或更新版本。',' Keeps passwords and volume sizes. Set missing passwords per task. Requires Long解压 v1.5.24 or newer.')}` }}</p>
      <div class="grid min-w-0 gap-3" :class="{ 'sm:grid-cols-2': canEditLzopVolumes }">
        <label v-if="mode === 'compression'" class="min-w-0 space-y-1.5 text-xs text-muted">{{ tr('压缩格式 ','Format') }}<HelpHint v-if="format === 'zipx'" :label="tr('ZIPX 分卷说明','ZIPX volumes')">{{ tr('ZIPX 使用 XZ，支持数字卷和 .zx01/…/.zipx 标准卷；卷型沿用各自设置。','ZIPX uses XZ. Each task keeps its numbered or .zx01/…/.zipx volumes.') }}</HelpHint>
          <ThemedSelect :model-value="format" :options="formats" :aria-label="tr('批量压缩格式','Format')" test-id="batch-format" floating @update:model-value="changeFormat" />
        </label>
        <label v-else class="min-w-0 space-y-1.5 text-xs text-muted">{{ tr('文件放置方式','Folder layout') }}
          <ThemedSelect v-model="subfolder" :options="subfolders" :aria-label="tr('批量解压子文件夹','Folder layout')" test-id="batch-subfolder" floating />
        </label>
        <div v-if="canEditLzopVolumes" class="min-w-0 space-y-1.5 text-xs text-muted" data-testid="batch-lzop-volume-settings">
          <label class="inline-flex items-center gap-1">{{ tr('数字分卷','Numbered volumes') }}<HelpHint :label="tr('批量 LZOP 分卷说明','LZOP volumes')">{{ tr('只修改选中的任务，其他配置保持各自原值。分卷需集齐整组，可从任意卷打开；其他软件需先按序合并。','Keep all volumes together. Other apps may require joining them in order first.') }}</HelpHint></label>
          <ThemedSelect v-model="volumeMode" :options="[keep, {value:'off',label:tr('不分卷','No split')}, {value:'size',label:tr('统一每卷大小','Set volume size')}]" test-id="batch-lzop-volume-mode" floating />
          <label v-if="volumeMode === 'size'" class="flex items-center gap-2"><input v-model="volumeMiB" data-testid="batch-lzop-volume-size" type="number" min="1" step="1" class="min-w-0 w-full rounded-lg border border-subtle bg-input p-2 text-content" /><span>MiB</span></label>
        </div>
      </div>
      <div v-if="mode === 'decompression'" class="min-w-0 space-y-1.5 text-xs text-muted">{{ tr('原包读取编码','Source encoding') }}
        <HelpHint :label="tr('批量 ZIP 密码编码说明','Password encoding')">{{ tr('仅修改已检测为 ZIP/ZIPX、ALZ 或 EGG 的来源。ZIP/EGG 只影响密码；ALZ 同时影响文件名和密码。清除后回到各格式默认值，EGG 默认 UTF-8、ALZ 默认 CP949。其他格式保持原值。','Applies to ZIP, ZIPX and EGG passwords and to ALZ names and passwords. Defaults are UTF-8 for EGG and CP949 for ALZ.') }}</HelpHint>
        <ThemedSelect v-model="zipPasswordEncoding" :disabled="applying" :options="[keep, {value:'auto',label:tr('自动兼容（默认）','Automatic (default)')}, ...ZIP_PASSWORD_ENCODING_OPTIONS]" :aria-label="tr('批量 ZIP 密码编码','Password encoding')" test-id="batch-zip-password-encoding" floating />
      </div>
      <div class="min-w-0 space-y-2">
        <p class="text-xs text-muted">{{ tr('输出目录','Output folder') }}</p>
        <div class="flex flex-wrap items-center gap-2">
          <button v-for="option in [{ value: 'keep', label: tr('保持各自目录','Keep current folders') }, { value: 'source', label: tr('各自源文件目录','Next to each source') }]" :key="option.value" type="button" class="batch-button border" :class="destination === option.value ? 'border-primary/40 bg-primary/10 text-primary' : 'border-subtle text-muted hover:bg-input'" :aria-pressed="destination === option.value" @click="destination = option.value as 'keep' | 'source'">{{ option.label }}</button>
          <button type="button" class="batch-button border border-subtle text-content hover:bg-input" @click="chooseOutput"><i class="pi pi-folder-open" aria-hidden="true"></i>{{ tr('选择目录','Choose folder') }}</button>
          <SavedLocationPicker :current="destination === 'custom' ? outputDirectory : ''" @select="setOutput" />
        </div>
        <p v-if="destination === 'custom'" class="select-text break-words rounded-lg bg-input/60 px-3 py-2 text-xs text-content [overflow-wrap:anywhere]" :title="outputDirectory">{{ outputDirectory }}</p>
      </div>
      <template v-if="mode === 'compression' && !canEditLzopVolumes">
        <button type="button" class="advanced-toggle" data-testid="batch-advanced-toggle" :aria-expanded="advancedOpen" @click="advancedOpen = !advancedOpen">
          <i :class="advancedOpen ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" aria-hidden="true"></i>
          {{ tr('高级设置','Advanced settings') }}
        </button>
        <div v-if="advancedOpen" class="min-w-0 space-y-3">
          <label v-if="showLevel" class="block min-w-0 space-y-1.5 text-xs text-muted">{{ tr('压缩等级','Level') }}
            <ThemedSelect v-model="level" :options="levels" :aria-label="tr('批量压缩等级','Compression level')" test-id="batch-level" floating />
          </label>
          <div v-if="showPasswordEncoding" class="min-w-0 space-y-1.5 text-xs text-muted">{{ tr('新包 ZIP 密码编码','New ZIP password encoding') }}
            <HelpHint :label="tr('批量新包密码编码说明','Output encoding')">{{ tr('只修改目标为 ZIP/ZIPX 的任务，其他任务保持各自设置。新包默认 UTF-8；代码页不改变文件名。','ZIP and ZIPX only. Default UTF-8. File names are unchanged.') }}</HelpHint>
            <ThemedSelect v-model="zipPasswordEncoding" :disabled="applying" :options="[keep, ...ZIP_PASSWORD_ENCODING_OPTIONS]" :aria-label="tr('批量新包 ZIP 密码编码','New ZIP password encoding')" test-id="batch-zip-password-encoding" floating />
          </div>
          <label v-if="hasTargetFormat('wim', 'swm')" class="block min-w-0 space-y-1.5 text-xs text-muted">{{ tr('WIM / SWM 压缩方法','WIM / SWM method') }}
            <ThemedSelect v-model="wimMethod" :options="[keep,{value:'store',label:tr('仅存储 · 去重','Store · deduplicate')},{value:'xpress',label:tr('XPRESS · 快速压缩','XPRESS · fast')},{value:'lzx',label:tr('LZX · 体积优先','LZX · smaller')},{value:'lzms',label:tr('LZMS · 高压缩','LZMS · high')},{value:'solid',label:tr('LZMS · 固实归档','LZMS · solid')}].filter(option => format !== 'swm' || ['keep','store','xpress','lzx'].includes(option.value))" test-id="batch-wim-method" floating />
            <span class="block leading-relaxed">{{ tr('仅修改适用的 WIM / SWM 任务，其余格式保持各自设置。','Only compatible WIM and SWM tasks change.') }}</span>
          </label>
          <SevenZipPreprocessField v-if="hasTargetFormat('7z')" v-model="sevenZipFilter" v-model:distance="sevenZipDeltaDistance" :format="format" :method="sevenZipMethod" batch test-id="batch-sevenz-preprocess" />
          <label v-if="hasTargetFormat('7z')" class="block min-w-0 space-y-1.5 text-xs text-muted">{{ tr('7Z 压缩方法','7Z method') }}<HelpHint :label="tr('批量 7Z 方法说明','7Z methods')">{{ tr('只修改所选 7Z 任务，其他格式保持各自设置。','Changes only 7Z tasks.') }}</HelpHint><ThemedSelect v-model="sevenZipMethod" :options="[keep,{value:'lzma2',label:tr('LZMA2 · 默认','LZMA2 · default')},{value:'lzma',label:'LZMA'},{value:'bzip2',label:'Bzip2'},{value:'deflate',label:'Deflate'},{value:'ppmd',label:'PPMd'},{value:'copy',label:tr('仅归档（Copy）','Copy')}]" test-id="batch-sevenz-method" floating /></label>
          <label v-if="hasTargetFormat('zip')" class="block min-w-0 space-y-1.5 text-xs text-muted">{{ tr('ZIP 压缩方法','ZIP method') }}
            <ThemedSelect v-model="zipMethod" :options="[keep, { value: 'deflate', label: tr('兼容 ZIP · Deflate','Deflate · compatible') }, { value: 'store', label: tr('仅存储（Store）','Store') }, { value: 'zstd', label: 'Zstandard' }, { value: 'bzip2', label: 'BZip2' }, { value: 'ppmd', label: tr('PPMd · 文本归档','PPMd · text') }, { value: 'lzma', label: 'LZMA' }]" test-id="batch-zip-method" floating />
            <span class="block leading-relaxed">{{ tr('只修改所选 ZIP 任务的方法；ZIPX 始终使用 XZ。','Changes only ZIP tasks. ZIPX always uses XZ.') }}</span>
          </label>
          <label v-if="showRarVolumes" class="block min-w-0 space-y-1.5 text-xs text-muted">{{ tr('RAR 分包恢复卷','RAR recovery volumes') }}
            <ThemedSelect v-model="recoveryVolumes" :options="[keep, ...[0,1,2,3,5,10].map(value => ({value:String(value),label:value ? value + tr(' 个 .rev 恢复卷',' .rev files') : tr('不生成恢复卷','No recovery volumes')}))]" test-id="batch-rar-recovery-volumes" floating />
            <span class="block leading-relaxed">{{ tr('仅实际生成多个 RAR 分包时生效，分卷设置保持各自原值。','Only for multi-volume RAR archives. Keeps existing volume sizes.') }}</span>
          </label>
          <label v-if="rarTargetsOnly" class="block min-w-0 space-y-1.5 text-xs text-muted">{{ tr('RAR 恢复保护','RAR recovery record') }}
            <ThemedSelect v-model="recovery" :options="[keep, {value:'0',label:tr('关闭','Off')}, {value:'3',label:'3%'}, {value:'5',label:'5%'}, {value:'10',label:'10%'}]" test-id="batch-rar-recovery" floating />
            <span class="block text-xs leading-relaxed">{{ tr('启用时所选任务需为 RAR；其他配置保持原值。','Requires RAR tasks. Keeps other settings.') }}</span>
          </label>
        </div>
      </template>
      <BatchConfigImpact :count="count" :subjects="subjects" :changes="changes" />
      <p v-if="applyError" class="rounded-lg border border-danger/20 bg-danger/5 px-3 py-2 text-xs leading-relaxed text-danger" role="alert">{{ applyError }}</p>
    </fieldset>
    <template #footer>
      <button type="button" class="batch-button border border-subtle text-muted hover:bg-input" data-testid="batch-config-cancel" :disabled="applying" @click="visible = false">{{ tr('取消','Cancel') }}</button>
      <button type="button" class="batch-button bg-primary font-semibold text-white disabled:opacity-40" data-testid="batch-config-apply" :disabled="!canApply || applying" @click="apply">{{ applying ? tr('正在应用…','Applying…') : (app.language === 'en-US' ? 'Apply to ' + count : '应用到 ' + count + ' 项') }}</button>
    </template>
  </Modal>
</template>

<style scoped>
.batch-button { display:inline-flex; min-height:2rem; align-items:center; justify-content:center; gap:.5rem; border-radius:.6rem; padding:.4rem .7rem; font-size:.75rem; transition:background .15s,opacity .15s; }
.batch-button:focus-visible { outline:2px solid var(--dynamic-accent); outline-offset:2px; }
.batch-button i { font-size:.75rem; }
.advanced-toggle { display:flex; width:100%; align-items:center; gap:.5rem; border:1px solid var(--border-subtle); border-radius:.7rem; padding:.55rem .7rem; color:var(--text-content); background:var(--bg-input); font-size:.75rem; font-weight:600; }
.advanced-toggle:hover { border-color:var(--dynamic-accent); }
.advanced-toggle:focus-visible { outline:2px solid var(--dynamic-accent); outline-offset:2px; }
</style>
