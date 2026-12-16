<script setup lang="ts">
import { computed } from 'vue'
import { formatFileSize } from '@/utils'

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
      {{ difference > 0 ? '超出目标 ' + formatFileSize(difference) : '已达标' }} · 目标 {{ modelValue }} MiB
    </strong>
    <span v-if="difference > 0" class="text-muted">{{ kind === 'video' ? '可尝试降低分辨率或缩短时长。' : '结构优化未达标，可先压缩文档中的大图再导出。' }}</span>
  </div>
  <div v-else-if="!result" class="grid min-w-0 gap-2 text-sm text-content">
    <label class="flex items-center gap-2">
      <input type="checkbox" :disabled="disabled" :checked="!!modelValue"
        @change="emit('update:modelValue', ($event.target as HTMLInputElement).checked ? (kind === 'video' ? 20 : 5) : undefined)">
      {{ kind === 'video' ? '按目标体积估算码率' : '核对 PDF 目标体积' }}
    </label>
    <template v-if="modelValue">
      <label class="flex flex-wrap items-center gap-2 text-xs">
        每份目标
        <input type="number" min="1" max="1048576" :disabled="disabled" :value="modelValue" @change="update"
          class="w-24 rounded-lg border border-subtle bg-input px-2 py-1.5">
        MiB
      </label>
      <p class="text-xs leading-relaxed text-muted">{{ kind === 'video' ?
        '按时长扣除主音轨，预留 3% 封装空间。目标越小，运动画面越容易丢失细节。最终以实测为准。' :
        '仅核对结果，不改变文档结构优化策略。扫描件和已优化文档可能无法达标。' }}</p>
    </template>
  </div>
</template>
