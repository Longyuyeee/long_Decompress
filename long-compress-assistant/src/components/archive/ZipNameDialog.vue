<script setup lang="ts">
import { computed, onDeactivated, ref, watch } from 'vue'
import { useAppStore } from '@/stores/app'
import { useZipNamePreview } from '@/composables/useZipNamePreview'
import { zipNameEncodings, type ZipNameChoice, type ZipNameEncoding } from '@/types/zipNames'
import Modal from '@/components/ui/Modal.vue'

const props = defineProps<{
  source: string
  revision?: string
  applied?: ZipNameChoice
  task?: boolean
  apply: (choice?: ZipNameChoice) => Promise<void>
}>()
const emit = defineEmits<{ close: [] }>()
const app = useAppStore()
const label = (zh: string, en: string) => app.language === 'en-US' ? en : zh
const file = computed(() => props.source.split(/[\\/]/).pop())
const { preview, result, error, busy, choice, clear } = useZipNamePreview(() => props.source, () => props.revision)
const encoding = ref<ZipNameEncoding>(props.applied?.encoding ?? 'cp936')
const saving = ref(false)
const feedback = ref('')
const title = computed(() => label('修正文件名乱码', 'Fix garbled filenames'))
const problem = computed(() => {
  const data = result.value
  if (feedback.value) return feedback.value
  if (error.value) {
    if (/分卷|缺卷|incomplete/i.test(error.value)) return label('请补齐所有分卷后重试。', 'Complete the volume set and try again.')
    if (/已变化|changed/i.test(error.value)) return label('压缩包已变化，请刷新后重试。', 'The archive changed. Refresh and try again.')
    if (/过多|超出/.test(error.value)) return label('文件名或数量超出预览限制。', 'Too many or oversized filenames to preview.')
    return label('无法读取文件名，请确认压缩包完整且可以访问。', 'Check that the archive is accessible and complete.')
  }
  if (data?.conflicts) return label('修正后有重名或路径冲突，无法应用。', 'Conflicting paths. Choose another encoding.')
  if (data?.invalidPath) return label('部分名称无法在 Windows 下使用，请换一种编码。', 'Some filenames are invalid on Windows. Try another encoding.')
  if (data?.undecodable) return label('有 ' + data.undecodable + ' 个名称无法识别，请换一种编码。', 'Some names cannot be decoded. Try another encoding.')
  return ''
})

watch(encoding, value => { feedback.value = ''; void preview(value) }, { immediate: true })
function close() {
  if (saving.value) return
  clear()
  emit('close')
}
onDeactivated(close)
async function submit(next?: ZipNameChoice) {
  if (saving.value) return
  saving.value = true
  feedback.value = ''
  try {
    await props.apply(next)
    emit('close')
  } catch {
    feedback.value = label('无法应用。请刷新压缩包后重新预览。', 'Refresh the archive and preview again.')
  } finally { saving.value = false }
}
</script>

<template>
  <Modal visible size="md" icon="pi pi-language" :title="title" :cancel-text="label('取消','Cancel')"
    :show-close-button="!saving" layer="nested" @close="close">
    <div class="name-fix" data-testid="zip-name-dialog">
      <div class="name-file" :title="source"><i class="pi pi-box" aria-hidden="true" /><strong>{{ file }}</strong></div>
      <label class="name-control">
        <span>{{ label('文件名编码','Filename encoding') }}</span>
        <select v-model="encoding" autofocus data-testid="zip-name-encoding" :disabled="saving">
          <option v-for="[id, zh, en] in zipNameEncodings" :key="id" :value="id">{{ label(zh,en) }}</option>
        </select>
      </label>
      <div aria-live="polite" class="name-status">
        <span v-if="problem" class="issue" role="alert"><i class="pi pi-exclamation-circle"/> {{ problem }}</span>
        <span v-else-if="busy">{{ label('正在读取文件名…','Reading filenames…') }}</span>
        <span v-else-if="result && !result.changed">{{ label('文件名没有变化。','No names would change.') }}</span>
        <span v-else-if="result && result.changed > result.samples.length">{{ label('将修正 ' + result.changed + ' 项，预览 ' + result.samples.length + ' 项', result.changed + ' changes, showing ' + result.samples.length) }}</span>
      </div>
      <div v-if="result?.samples.length" :key="encoding" class="name-table">
        <div class="name-head"><span>{{ label(applied ? '原始名称' : '当前名称','Original name') }}</span><span>{{ label('修正后','Corrected name') }}</span></div>
        <div v-for="row in result.samples" :key="row.index" class="name-row" data-testid="zip-name-sample">
          <bdi>{{ row.current }}</bdi><i class="pi pi-arrow-right" aria-hidden="true"/><bdi>{{ row.candidate }}</bdi>
        </div>
      </div>
    </div>
    <template #footer>
      <span v-if="!applied" class="name-scope">{{ task ? label('仅对此任务生效','This task only') : label('仅对当前压缩包生效','This archive only') }}</span>
      <button v-else type="button" class="name-reset" data-testid="zip-name-reset" :disabled="saving" @click="submit()">{{ label('恢复原名','Reset names') }}</button>
      <button type="button" class="bg-input border border-subtle text-content" :disabled="saving" @click="close">{{ label('取消','Cancel') }}</button>
      <button type="button" class="bg-primary" data-testid="zip-name-apply" :disabled="!choice || !result?.samples.length || saving || !!feedback || applied?.revision === choice.revision" @click="choice && submit(choice)">{{ saving ? label('应用中…','Applying…') : label('应用','Apply') }}</button>
    </template>
  </Modal>
</template>

<style scoped>
.name-fix { container-type:inline-size; display:grid; gap:.85rem; font-size:var(--sheet-text); }
.name-file, .name-control { display:flex; min-width:0; align-items:center; gap:.75rem; font-weight:650 }
.name-file strong { overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.name-file i, .name-reset, .name-row i { color:var(--work-ink-accent,var(--text-content)) }
.name-control select { flex:1; width:0; border:1px solid var(--border-subtle); padding:.52rem .75rem; background:var(--bg-input); color:inherit; font:inherit }
.name-status:empty { display:none }
.name-status,.name-scope { font-size:var(--sheet-small); color:var(--text-muted) }
.issue { color:var(--text-content); font-weight:600 }
.name-table { border:1px solid var(--border-subtle); border-radius:var(--field-radius); overflow:hidden }
.name-row,.name-head { display:grid; grid-template-columns:minmax(0,1fr) 1rem minmax(0,1fr); align-items:center; padding:.64rem .85rem; column-gap:.85rem; overflow-wrap:anywhere }
.name-head { background:color-mix(in srgb,var(--dynamic-accent) 10%,var(--bg-input)); font-size:var(--sheet-small); font-weight:650 }
.name-head span:last-child { grid-column:3 }
.name-row { border-top:1px solid var(--border-subtle); line-height:1.45 }
.name-row bdi:first-child { color:var(--text-muted) }
.name-row bdi:last-child { font-weight:650 }
.name-row i { font-size:.78rem }
.name-scope,.name-reset { margin-inline-end:auto }
.name-reset { padding-inline:0!important }
@container (max-width: 350px) {
  .name-control { align-items:stretch; flex-direction:column; gap:.4rem }
  .name-control select { width:100% }
  .name-head { display:none }
  .name-row { grid-template-columns:1rem minmax(0,1fr); row-gap:.28rem; padding:.55rem .65rem; column-gap:.4rem }
  .name-row:first-of-type { border:0 }
  .name-row bdi:first-child { grid-column:1/-1 }
}
@media(max-height:520px) {
  .name-fix { gap:.45rem }
  .name-row,.name-head { padding-block:.32rem }
  .name-control select { padding-block:.3rem }
}
@media(max-width:420px),(max-height:390px) {
  .name-scope { display:none }
  .name-fix { gap:.55rem }
}
@media(prefers-reduced-motion:no-preference) {
  html:not(.reduce-motion) .name-table { animation:name-reveal .16s ease-out }
  @keyframes name-reveal { from { opacity:0; transform:translateY(2px) } }
}
</style>
