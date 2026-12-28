<script setup lang="ts">
import type { PolicyChange } from '@/utils/retrievalQueue'
defineProps<{ changes: Record<string, PolicyChange>, busy: boolean }>()
defineEmits<{ decide: [decision: { key:string, update:boolean }] }>()
</script>

<template>
  <section v-for="change in changes" :key="change.taskId" class="policy-choice" data-testid="policy-choice">
    <p role="status">{{ change.description }}</p>
    <div>
      <button type="button" data-testid="policy-keep" :disabled="busy" @click="$emit('decide',{key:change.key, update:false})">保留原设置</button>
      <button type="button" data-testid="policy-update" :disabled="busy" @click="$emit('decide',{key:change.key, update:true})">更新原任务</button>
    </div>
  </section>
</template>

<style scoped>
.policy-choice { margin-top: .75rem; padding: .75rem; border: 1px solid var(--border-subtle); border-radius: .75rem; background: var(--bg-input); font-size: .82rem; overflow-wrap: anywhere; }
.policy-choice div { display: flex; gap: .5rem; flex-wrap: wrap; margin-top: .5rem; }
.policy-choice button { border: 1px solid var(--border-subtle); background: var(--bg-card); padding: .4rem .65rem; border-radius: .5rem; }
.policy-choice button:last-child { color: var(--dynamic-accent); }
.policy-choice button:focus-visible { outline: 2px solid var(--dynamic-accent); }
</style>
