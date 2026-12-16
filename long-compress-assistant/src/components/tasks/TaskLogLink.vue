<script setup lang="ts">
import { nextTick } from 'vue'
const emit = defineEmits<{ expand: [] }>()

async function reveal(event: MouseEvent) {
  const trigger = event.currentTarget as HTMLButtonElement
  const owner = trigger.closest('[data-log-owner]')
  emit('expand')
  await nextTick()
  const log = owner?.querySelector<HTMLElement>('[data-task-log]')
  if (!log) return
  // An opening drawer animates its height; positioning earlier can leave the log clipped.
  const animations = log.closest('.details-drawer')?.getAnimations?.() || []
  await Promise.allSettled(animations.map(animation => animation.finished))
  if (!log.isConnected || document.activeElement !== trigger) return
  log.focus({ preventScroll: true })
  log.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
}
</script>

<template>
  <button type="button" class="log-shortcut" title="查看日志" @click.stop="reveal" @keydown.enter.stop @keydown.space.stop><i class="pi pi-list" aria-hidden="true"></i><span>查看日志</span></button>
</template>

<style scoped>
.log-shortcut { flex: none; padding: 2px 3px; border-radius: 4px; color: var(--dynamic-accent); font-size: .68rem; font-weight: 700; white-space: nowrap; }
.log-shortcut .pi { display: none; }
.log-shortcut:hover { text-decoration: underline; text-underline-offset: .2em; }
.log-shortcut:focus-visible { outline: 2px solid currentColor; }
</style>
