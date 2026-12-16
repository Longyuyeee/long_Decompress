<script setup lang="ts">
import { computed, onBeforeUnmount, onDeactivated, ref, watch } from 'vue'
import { usePasswordStore } from '@/stores/password'
import type { Task } from '@/stores/task'

const props = defineProps<{ task: Task }>()
const vault = usePasswordStore()
watch(() => props.task.currentPassword?.startsWith('vault:'), active => {
  if (active && !vault.isInitialized && !vault.isLoading && !vault.isUnlocked) void vault.checkUnlockStatus()
}, { immediate: true })
const entry = computed(() => {
  const source = props.task.currentPassword
  if (!vault.isUnlocked || !source?.startsWith('vault:')) return
  return vault.entries.find(item => item.id === source.slice(6))
})
const sourceName = computed(() => {
  const source = props.task.currentPassword
  if (source?.startsWith('vault:')) return '密码保险箱'
  if (source === '内置字典' || source === '导入词表') return source
  return '解压密码'
})
const revealed = ref(false)
let timeout: ReturnType<typeof setTimeout> | undefined
function hide() {
  clearTimeout(timeout)
  window.removeEventListener('blur', hide)
  document.removeEventListener('visibilitychange', hide)
  revealed.value = false
}
function toggle() {
  if (revealed.value || !entry.value) return hide()
  revealed.value = true
  timeout = setTimeout(hide, 10000)
  window.addEventListener('blur', hide)
  document.addEventListener('visibilitychange', hide)
}
watch([entry, () => props.task.status, () => props.task.passwordAttemptCurrent], hide, { flush: 'sync' })
onDeactivated(hide)
onBeforeUnmount(hide)
</script>

<template>
  <div class="border-l-2 border-primary pl-3 py-1 text-xs">
    <div class="flex items-center justify-between gap-2">
      <span class="text-muted">正在验证 · {{ sourceName }}</span>
      <span v-if="task.passwordAttemptCurrent" class="shrink-0 font-mono font-bold text-primary">
        {{ task.passwordAttemptCurrent }}<template v-if="task.passwordAttemptTotal"> / {{ task.passwordAttemptTotal }}</template>
      </span>
    </div>
    <div v-if="entry" class="mt-1 flex items-center justify-between gap-2">
      <span class="min-w-0 break-all font-mono">{{ revealed ? entry.password : '••••••••' }}</span>
      <button type="button" class="p-1 text-primary" :aria-label="revealed ? '隐藏密码' : '查看保险箱密码 10 秒'"
        :aria-pressed="revealed" @click.stop="toggle" @blur="hide" @keydown.esc.stop="hide">
        <i :class="revealed ? 'pi pi-eye-slash' : 'pi pi-eye'" />
      </button>
    </div>
  </div>
</template>
