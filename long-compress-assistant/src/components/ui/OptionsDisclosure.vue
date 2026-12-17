<script setup lang="ts">
import { onBeforeUnmount, onDeactivated, ref } from 'vue'

const props = defineProps<{ label: string; icon: string; above?: boolean; count?: number; closeOnSelect?: boolean }>()
const root = ref<HTMLDetailsElement>()
const trigger = ref<HTMLElement>()
const panel = ref<HTMLElement>()
let observer: ResizeObserver | undefined
function placePanel() {
  if (!root.value?.open || !panel.value) return
  const anchor = root.value.getBoundingClientRect()
  const boundary = root.value.closest('.output-toolbar, .history-filters')?.getBoundingClientRect()
  const left = Math.max(6, (boundary?.left ?? 0) + 6)
  const right = Math.min(window.innerWidth - 6, (boundary?.right ?? window.innerWidth) - 6)
  panel.value.style.maxWidth = 'min(22rem, ' + Math.max(0, right - left) + 'px)'
  const width = panel.value.offsetWidth
  const start = Math.max(left, Math.min(anchor.right - width, right - width))
  const below = window.innerHeight - anchor.bottom - 12
  const above = anchor.top - 12
  const needed = Math.min(panel.value.scrollHeight + 2, window.innerHeight * .55)
  const up = props.above ? above >= needed || above > below : below < needed && above > below
  Object.assign(panel.value.style, {
    left: (start - anchor.left) + 'px', right: 'auto',
    top: up ? 'auto' : 'calc(100% + 5px)', bottom: up ? 'calc(100% + 5px)' : 'auto',
    maxHeight: Math.max(40, Math.min(window.innerHeight * .55, up ? above : below)) + 'px',
  })
}

function dismiss(restoreFocus = false) {
  if (!root.value?.open) return
  root.value.open = false
  if (restoreFocus) trigger.value?.focus()
}
function outside(event: PointerEvent) {
  if (event.target instanceof Node && !root.value?.contains(event.target)) dismiss()
}
function onToggle() {
  if (root.value?.open) {
    placePanel()
    if (typeof ResizeObserver !== 'undefined' && panel.value) {
      observer?.disconnect()
      observer = new ResizeObserver(placePanel)
      observer.observe(root.value)
      observer.observe(panel.value)
      if (root.value.parentElement) observer.observe(root.value.parentElement)
    }
    document.addEventListener('pointerdown', outside, true)
    window.addEventListener('resize', placePanel)
  } else detach()
}
function detach() {
  observer?.disconnect()
  observer = undefined
  document.removeEventListener('pointerdown', outside, true)
  window.removeEventListener('resize', placePanel)
}
function closeOnBlur(event: FocusEvent) {
  if (event.relatedTarget instanceof Node && !root.value?.contains(event.relatedTarget)) dismiss()
}
onDeactivated(() => dismiss())
onBeforeUnmount(detach)
</script>

<template>
  <details ref="root" class="options-disclosure" :class="{ above }" @toggle="onToggle"
    @keydown.esc.stop.prevent="dismiss(true)" @focusout="closeOnBlur">
    <summary ref="trigger"><i :class="icon" aria-hidden="true" />{{ label }}
      <span v-if="count" class="options-count">{{ count }}</span>
      <i class="pi pi-angle-down options-caret" aria-hidden="true" />
    </summary>
    <div ref="panel" class="options-panel" @click="closeOnSelect && dismiss()" role="group" :aria-label="label"><slot /></div>
  </details>
</template>

<style scoped>
.options-disclosure { position: relative; flex: none; }
summary { display: flex; align-items: center; gap: .35rem; min-height: 32px; padding: .28rem .52rem; border: 1px solid var(--border-subtle); border-radius: .55rem; background: var(--bg-input); color: var(--text-content); font-size: .72rem; font-weight: 700; cursor: pointer; list-style: none; white-space: nowrap; }
summary::-webkit-details-marker { display: none; }
summary:focus-visible { outline: 2px solid var(--dynamic-accent); outline-offset: 2px; }
details[open] summary { color: var(--work-ink-accent, var(--dynamic-accent)); border-color: var(--dynamic-accent); }
.options-caret { font-size: .62rem; transition: transform .16s; }
details[open] .options-caret, .above:not([open]) .options-caret { transform: rotate(180deg); }
.options-count { background: var(--bg-card); padding: 0 .25em; border-radius: .3em; font-variant-numeric: tabular-nums; }
.options-panel { position: absolute; z-index: 20; inset-inline-end: 0; top: calc(100% + 5px); width: max-content; max-width: min(20rem, 85vw); max-height: 55vh; overflow: auto; padding: .6rem; display: grid; gap: .45rem; border: 1px solid var(--border-subtle); border-radius: .75rem; background: var(--bg-modal); color: var(--text-content); box-shadow: 0 8px 24px rgb(0 0 0 / .22); }
.above .options-panel { top: auto; bottom: calc(100% + 5px); }
@media (prefers-reduced-motion: no-preference) {
  html:not(.reduce-motion) details[open] .options-panel { animation: reveal-options .16s ease-out; }
}
@keyframes reveal-options { from { opacity: 0; translate: 0 var(--entry-offset, -3px); } to { opacity: 1; translate: 0 0; } }
.above { --entry-offset: 3px; }
</style>
