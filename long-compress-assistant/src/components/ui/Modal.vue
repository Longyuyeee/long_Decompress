<template>
  <Teleport to="body">
  <Transition name="fade" :css="active">
    <div v-if="visible && active" class="dialog-overlay fixed inset-0 overflow-hidden" :class="layerClass" role="dialog" aria-modal="true" :aria-labelledby="title ? modalTitleId : undefined">
      <div class="dialog-backdrop fixed inset-0" @click="handleBackdropClick"></div>

      <div class="dialog-viewport flex h-full items-center justify-center text-center">
          <div
            ref="modalContent"
            class="app-dialog modal-no-glass relative flex w-full flex-col overflow-hidden text-left outline-none"
            :data-size="size"
            :style="{ '--dialog-width': sizeWidth }"
            tabindex="-1"
          >
            <button
              v-if="showCloseButton"
              @click="handleClose"
              :aria-label="cancelText || 'Close dialog'"
              type="button" :data-testid="closeTestId" class="dialog-close absolute z-10 rounded-full hover:bg-input"
            >
              <i class="pi pi-times text-muted hover:text-content text-xs"></i>
            </button>

            <div v-if="title || $slots.title" class="dialog-header shrink-0">
              <div class="dialog-heading flex items-center">
                <div v-if="icon" class="dialog-icon flex items-center justify-center" aria-hidden="true">
                   <i :class="[icon, 'text-primary']"></i>
                </div>
                <div class="min-w-0 flex-1"><div class="dialog-title-copy">
                  <h3 :id="modalTitleId" :title="title" class="text-content">
                    <slot name="title">{{ title }}</slot>
                  </h3>
                  <HelpHint v-if="description && descriptionAsHelp" :label="(title || '弹窗') + '说明'">
                    {{ description }}
                  </HelpHint>
                </div><p v-if="description && !descriptionAsHelp" class="mt-1 text-xs text-muted leading-relaxed">{{description}}</p></div>
              </div>
            </div>

            <div class="dialog-body min-h-0 text-content custom-scrollbar">
              <slot></slot>
            </div>

            <div v-if="showFooter || $slots.footer" class="dialog-footer shrink-0">
              <div class="dialog-actions flex items-center justify-end">
                <slot name="footer">
                  <button v-if="cancelText" @click="handleCancel" class="px-6 py-2.5 rounded-xl bg-input border border-subtle text-muted text-xs font-bold hover:text-content transition-all">
                    {{ cancelText }}
                  </button>
                   <button v-if="confirmText" @click="handleConfirm" :disabled="loading" class="px-6 py-2.5 rounded-xl bg-primary text-white text-xs font-black shadow-lg shadow-primary/20 hover:scale-105 active:scale-95 transition-all flex items-center gap-2 disabled:opacity-60 disabled:cursor-wait">
                    <i v-if="loading" class="pi pi-spin pi-spinner"></i>
                    {{ confirmText }}
                  </button>
                </slot>
              </div>
            </div>
          </div>
      </div>
    </div>
  </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import HelpHint from './HelpHint.vue'
import { computed, nextTick, onBeforeUnmount, onActivated, onDeactivated, ref, useId, watch } from 'vue'

export interface Props {
  visible: boolean
  title?: string
  description?: string
  descriptionAsHelp?: boolean
  icon?: string
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'full'
  closeTestId?: string
  showCloseButton?: boolean
  showFooter?: boolean
  cancelText?: string
  confirmText?: string
  loading?: boolean
  closeOnBackdrop?: boolean
  closeOnEscape?: boolean
  layer?: 'default' | 'nested'
}

const props = withDefaults(defineProps<Props>(), {
  visible: false,
  size: 'md',
  showCloseButton: true,
  showFooter: false, 
  closeOnBackdrop: true,
  closeOnEscape: true,
  layer: 'default',
  loading: false
})

const emit = defineEmits(['update:visible', 'close', 'cancel', 'confirm'])
const modalContent = ref<HTMLElement | null>(null)
const modalTitleId = `modal-title-${useId()}`
const active = ref(true)
onActivated(() => { active.value = true })
onDeactivated(() => { active.value = false })
let previouslyFocused: HTMLElement | null = null

// Keep a nested picker from returning focus to the underlying workspace.
function restoreTrigger() {
  const target = previouslyFocused
  previouslyFocused = null
  if (!active.value || !target) return
  void nextTick(() => {
    const top = topDialog()
    if (target.isConnected && (!top || top.contains(target)) &&
        (!top || !top.contains(document.activeElement) || top.querySelector('.app-dialog') === document.activeElement)) {
      target.focus({ preventScroll: true })
    }
  })
}

const sizeWidth = computed(() => {
  const widths: Record<string, string> = {
    xs: 'clamp(320px, 20rem, 440px)',
    sm: 'clamp(440px, 27.5rem, 624px)',
    md: 'clamp(524px, 32.75rem, 674px)',
    lg: 'clamp(726px, 46rem, 940px)',
    xl: 'clamp(928px, 58rem, 1180px)',
    full: '100%'
  }
  return widths[props.size]
})

const layerClass = computed(() => props.layer === 'nested' ? 'z-[400]' : 'z-[300]')

const handleClose = () => { emit('update:visible', false); emit('close'); }
const handleCancel = () => { emit('cancel'); handleClose(); }
const handleConfirm = () => { emit('confirm'); }
const handleBackdropClick = () => { if (props.closeOnBackdrop) handleClose(); }

function topDialog() {
  const dialogs = document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]:not(.fade-leave-active)')
  // Avoid forcing a style/layout pass when the first sheet is still mounting.
  if (dialogs.length <= 1) return dialogs[0]
  let top: HTMLElement | undefined
  let highest = -Infinity
  for (const dialog of Array.from(dialogs)) {
    if (dialog.checkVisibility?.() === false) continue
    const z = Number.parseInt(getComputedStyle(dialog).zIndex) || 0
    if (z >= highest) { top = dialog; highest = z }
  }
  return top
}
function handleKeydown(e: KeyboardEvent) {
  if ((e.key !== 'Escape' && e.key !== 'Tab') || e.defaultPrevented || e.isComposing ||
      !props.visible || !active.value || !modalContent.value) return
  const top = topDialog()
  if (top && top !== modalContent.value.closest('[role="dialog"]')) return
  if (e.key === 'Escape') {
    e.preventDefault()
    if (props.closeOnEscape) handleClose()
    return
  }
  const focusable = Array.from(modalContent.value.querySelectorAll<HTMLElement>(
    'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [href], [tabindex]:not([tabindex="-1"])'
  )).filter(element => !element.closest('[inert], [aria-hidden="true"]') &&
    element.checkVisibility?.() !== false && getComputedStyle(element).visibility !== 'hidden')
  if (focusable.length === 0) {
    e.preventDefault()
    modalContent.value.focus()
    return
  }

  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  if (!modalContent.value.contains(document.activeElement)) {
    e.preventDefault()
    const target = e.shiftKey ? last : first
    target.focus()
  } else if (e.shiftKey && (document.activeElement === first || document.activeElement === modalContent.value)) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault()
    first.focus()
  }
}

watch(() => props.visible && active.value, visible => {
  if (!visible) {
    window.removeEventListener('keydown', handleKeydown)
    restoreTrigger()
    return
  }
  previouslyFocused = document.activeElement as HTMLElement | null
  window.addEventListener('keydown', handleKeydown)
  void nextTick(() => {
    const panel = modalContent.value
    if (!panel || !props.visible || !active.value || panel.contains(document.activeElement)) return
    const top = topDialog()
    if (!top || top === panel.closest('[role="dialog"]')) {
      const initial = panel.querySelector<HTMLElement>('[autofocus]:not(:disabled)')
      const focusTarget = initial ?? panel
      focusTarget.focus({ preventScroll: true })
    }
  })
}, { immediate: true })
onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
  restoreTrigger()
})

defineExpose({ close: handleClose, open: () => emit('update:visible', true) })
</script>

<style scoped>
.dialog-overlay { --dialog-gutter: clamp(8px, 2vmin, 16px); }
.dialog-viewport { min-width: 0; padding: var(--dialog-gutter); }
.app-dialog {
  min-width: 0;
  min-height: 0;
  transition-property: transform, opacity;
  max-width: min(var(--dialog-width), 100%);
  max-height: min(88vh, 48rem, calc(100vh - 2 * var(--dialog-gutter)));
  max-height: min(88dvh, 48rem, calc(100dvh - 2 * var(--dialog-gutter)));
}
.dialog-viewport { pointer-events: none; }
.app-dialog { pointer-events: auto; }
.dialog-body > :deep(*) { min-width: 0; max-width: 100%; }

/* Keep glyphs at their final size and release the temporary layers after each transition. */
@media (prefers-reduced-motion: no-preference) {
  .fade-enter-active, .fade-leave-active { will-change: opacity; }
  .fade-enter-active .app-dialog, .fade-leave-active .app-dialog { will-change: transform; }
  .fade-enter-active { transition: opacity 204ms var(--workspace-ease); }
  .fade-leave-active { transition: opacity 160ms ease-in; }
  .fade-enter-from, .fade-leave-to { opacity: 0; }
  .fade-enter-active .app-dialog { transition: transform 204ms var(--workspace-ease); }
  .fade-leave-active .app-dialog { transition: transform 160ms cubic-bezier(.4,0,.75,.55); }
  .fade-enter-from .app-dialog { transform: translateY(6px); }
  .fade-leave-to .app-dialog { transform: translateY(4px); }
}
</style>
