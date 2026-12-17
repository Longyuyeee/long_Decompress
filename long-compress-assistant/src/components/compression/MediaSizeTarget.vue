<script setup lang="ts">
import { computed } from 'vue'
import { useAppStore } from '@/stores/app'
import { formatFileSize } from '@/utils'

const app = useAppStore()
const tr = (zh:string, en:string) => app.language === 'en-US' ? en : zh

const props = defineProps<{
  modelValue?: number
  kind: 'video' | 'pdf'
  actual?: number
  disabled?: boolean
  result?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [value: number | undefined] }>()
const difference = computed(() => (props.actual || 0) - (props.modelValue || 0) * 1_048_576)
function update(event: Event) {
  const input = event.target as HTMLInputElement
  const value = Math.max(1, Math.min(1048576, Math.round(input.valueAsNumber || 1)))
  input.value = String(value)
  emit('update:modelValue', value)
}
</script>

<template>
  <div v-if="result && modelValue && actual != null" class="grid gap-1 text-xs">
    <strong :class="difference > 0 ? 'text-amber-500' : 'text-primary'">
      {{ difference > 0 ? tr('超出目标 ','Over by ') + formatFileSize(difference) : tr('已达标','Within target') }} · {{ tr('目标','Target') }} {{ modelValue }} MiB
    </strong>
    <span v-if="difference > 0" class="text-muted">{{ kind === 'video' ? tr('可尝试降低分辨率或缩短时长。','Try reducing the resolution or duration.') : tr('结构优化未达标，可先压缩文档中的大图再导出。','Try compressing large images in the original document.') }}</span>
  </div>
  <div v-else-if="!result" class="grid min-w-0 gap-2 text-sm text-content">
    <label class="flex items-center gap-2">
      <input type="checkbox" :disabled="disabled" :checked="!!modelValue"
        @change="emit('update:modelValue', ($event.target as HTMLInputElement).checked ? (kind === 'video' ? 20 : 5) : undefined)">
      {{ kind === 'video' ? tr('视频尽量压到','Approximate video size') : tr('压缩后检查 PDF 是否超出','Check PDF size after compression') }}
    </label>
    <template v-if="modelValue">
      <label class="flex flex-wrap items-center gap-2 text-xs">
        {{ kind === 'video' ? tr('每个视频','Per video') : tr('每份 PDF','Per PDF') }}
        <input type="number" min="1" max="1048576" :disabled="disabled" :value="modelValue" @change="update"
          class="w-24 rounded-lg border border-subtle bg-input px-2 py-1.5">
        MiB
      </label>
      <p class="text-xs leading-relaxed text-muted">{{ kind === 'video' ?
        tr('按时长估算，实际大小可能略有差异。目标越小，画面越容易模糊。','Estimated from duration. A smaller target may reduce quality.') :
        tr('只检查结果，超过目标会提示。不会为此降低图片画质。','Only checks the result. Image quality is unchanged.') }}</p>
    </template>
  </div>
</template>
