<script setup lang="ts">
import { computed } from 'vue'
import { taskScopes, taskScopeCounts, type TaskScope } from '@/utils/taskScope'
import { useAppStore } from '@/stores/app'
const app = useAppStore()
const labels: Record<TaskScope,string> = { all:'All', pending:'Pending', active:'Running', completed:'Results', attention:'Failed / cancelled' }
const props = defineProps<{ modelValue: TaskScope; statuses: (string | undefined)[] }>()
const emit = defineEmits<{ 'update:modelValue': [value: TaskScope] }>()
const counts = computed(() => taskScopeCounts(props.statuses))
</script>
<template>
  <div class="task-scope-bar" role="group" :aria-label="app.language === 'en-US' ? 'Filter tasks' : '按任务状态查看'" data-testid="task-scope-bar">
    <button v-for="scope in taskScopes" :key="scope.id" type="button" :data-testid="`task-scope-${scope.id}`"
      :aria-pressed="modelValue === scope.id" :class="{ selected: modelValue === scope.id }"
      @click="emit('update:modelValue', scope.id)">
      <i :class="['pi', scope.icon]" aria-hidden="true"></i>{{ app.language === 'en-US' ? labels[scope.id] : scope.label }}<span>{{ counts[scope.id] }}</span>
    </button>
  </div>
</template>
<style scoped>
.task-scope-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  flex: none;
  max-width: 100%;
  gap: clamp(4px, 1.1vw, 18px);
  padding: 0 1rem;
  border-bottom: 1px solid var(--border-subtle);
}
button {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: .42rem;
  min-height: 2.95rem;
  padding-inline: .25rem;
  color: var(--text-muted);
  font-size: .8125rem;
  white-space: nowrap;
  transition: color 150ms;
}
button::after {
  content: '';
  position: absolute;
  inset: auto .25rem -1px;
  height: 2px;
  border-radius: 3px;
  background: currentColor;
  transform: scaleX(0);
  transition: transform 185ms var(--workspace-ease);
}
button:hover, button.selected { color: var(--work-ink-accent, var(--dynamic-accent)); }
button.selected::after { transform: scaleX(1); }
button span { font-variant-numeric: tabular-nums; background: var(--bg-input); border-radius: .42rem; padding: .04rem .32rem; }
button.selected span { background: color-mix(in srgb,var(--dynamic-accent) 11%,transparent); }
button:focus-visible { outline:2px solid var(--dynamic-accent); outline-offset:2px; }
@media (max-width: 1100px), (max-height: 640px) {
  .task-scope-bar { gap: 4px; padding: 0 8px; }
  button { min-height: 2rem; gap: 5px; padding: 0 6px; font-size: clamp(12px, .75rem, 16px); }
  button span { padding-inline: 5px; }
  button i { display: none; }
}
</style>
