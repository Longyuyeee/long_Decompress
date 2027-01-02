<script setup lang="ts">
import HelpHint from '@/components/ui/HelpHint.vue'
import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAppStore } from '@/stores/app'
import ImageCompressionWorkspace from '@/components/compression/ImageCompressionWorkspace.vue'
import VideoCompressionWorkspace from '@/components/compression/VideoCompressionWorkspace.vue'
import PdfCompressionWorkspace from '@/components/compression/PdfCompressionWorkspace.vue'

type SpecialCompressionMode = 'image' | 'video' | 'pdf'

const appStore = useAppStore()
const activeMode = ref<SpecialCompressionMode>('image')
const route = useRoute()
watch(() => [route?.query.mode, route?.query.focus], ([mode]) => {
  if (mode === 'image' || mode === 'video' || mode === 'pdf') activeMode.value = mode
}, { immediate: true })
const modes: Array<{ id: SpecialCompressionMode, label: string, icon: string }> = [
  { id: 'image', label: '图片压缩', icon: 'pi pi-images' },
  { id: 'video', label: '视频压缩', icon: 'pi pi-video' },
  { id: 'pdf', label: 'PDF 压缩', icon: 'pi pi-file-pdf' },
]
</script>

<template>
  <div class="special-compression-view p-3 sm:p-4 h-full flex flex-col gap-2.5 transition-colors duration-700 overflow-hidden relative" data-testid="special-compression-center">
    <header data-testid="special-compression-header" class="special-compression-header shrink-0 min-w-0">
      <div class="special-compression-heading">
        <div class="flex items-center gap-2"><h1 class="text-xl md:text-2xl font-black text-content tracking-tight">{{ appStore.t('nav.special_compression') }}</h1><HelpHint label="使用说明">{{ appStore.t('special_compression.subtitle') }}</HelpHint></div>
      </div>
      <div id="special-workspace-actions" class="special-workspace-actions"/>
    </header>

    <main class="special-compression-shell workspace-panel aero-card">
      <nav class="special-compression-mode-switch" aria-label="特殊压缩类型" data-testid="special-compression-mode-switch">
        <button
          v-for="mode in modes"
          :key="mode.id"
          type="button"
          :data-testid="`compression-mode-${mode.id}`"
          :aria-current="activeMode === mode.id ? 'page' : undefined"
          :class="{ active: activeMode === mode.id }"
          @click="activeMode = mode.id"
        >
          <i :class="mode.icon"></i>
          <span>{{ mode.label }}</span>
        </button>
      </nav>
      <div :key="activeMode" class="special-compression-stage">
        <ImageCompressionWorkspace toolbar-target="#special-workspace-actions" v-if="activeMode === 'image'" />
        <VideoCompressionWorkspace toolbar-target="#special-workspace-actions" v-else-if="activeMode === 'video'" />
        <PdfCompressionWorkspace toolbar-target="#special-workspace-actions" v-else />
      </div>
    </main>
  </div>
</template>

<style scoped>
.special-compression-view {
  min-width: 0;
  overflow-x: hidden;
  background: radial-gradient(circle at 100% 100%, color-mix(in srgb, var(--dynamic-accent) 4%, transparent) 0%, transparent 40%);
}

.special-compression-header {
  display: grid;
  grid-template-columns: minmax(13rem, auto) minmax(25rem, 1fr);
  align-items: center;
  gap: 1rem;
}

.special-compression-heading { min-width: 0; }

.special-compression-shell {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex: 1;
  overflow: hidden;
  border: 1px solid var(--border-subtle);
  background: color-mix(in srgb, var(--bg-card) 40%, transparent);
  box-shadow: 0 20px 45px -32px rgb(0 0 0 / .35);
  padding: 0;
}

.special-compression-stage {
  display: flex;
  width: 100%;
  min-width: 0;
  min-height: 0;
  flex: 1;
  overflow: hidden;
  animation: workspace-enter 180ms var(--workspace-ease) both;
}

.special-compression-stage :deep(.workspace-scroll-region) {
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
  scroll-padding-block: .5rem;
}

@keyframes workspace-enter {
  from { opacity: .55; transform: translateY(4px); }
  to { opacity: 1; transform: none; }
}

.special-compression-mode-switch {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.5rem;
  flex-shrink: 0;
  min-width: 0;
  padding: 0.28rem;
  border: 1px solid var(--border-subtle);
  border-radius: 1rem;
  background: color-mix(in srgb, var(--bg-card) 72%, transparent);
}

.special-compression-mode-switch button {
  display: flex;
  min-width: 0;
  height: 2.2rem;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  border: 1px solid transparent;
  border-radius: 0.75rem;
  color: var(--text-muted);
  font-size: 0.72rem;
  font-weight: 850;
  transition: 0.2s ease;
}

.special-compression-mode-switch button:hover {
  color: var(--text-content);
  background: color-mix(in srgb, var(--dynamic-accent) 7%, transparent);
}

.special-compression-mode-switch button.active {
  border-color: color-mix(in srgb, var(--dynamic-accent) 24%, transparent);
  background: color-mix(in srgb, var(--dynamic-accent) 13%, transparent);
  color: var(--dynamic-accent);
  box-shadow: 0 8px 20px -15px var(--dynamic-accent);
}

@media (max-width: 960px) {
  .special-compression-header { grid-template-columns: minmax(11rem, auto) minmax(18rem, 1fr); }
}

@media (max-width: 640px) {
  .special-compression-header { grid-template-columns: minmax(0, 1fr) auto; gap: .65rem; }
  .special-compression-mode-switch { grid-template-columns: repeat(3, 2.4rem); }
  .special-compression-mode-switch button i { display: none; }
  .special-compression-mode-switch button i { font-size: 1rem; }
}

@media (prefers-reduced-motion: reduce) {
  .special-compression-mode-switch button { transition: none; }
  .special-compression-stage { animation: none; }
}

.special-compression-header{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px}.special-compression-mode-switch{display:flex;gap:3px;padding:3px;border-radius:10px}.special-compression-mode-switch button{height:32px;padding:0 10px;font-size:11px}.special-workspace-actions{margin-left:auto;min-width:0;max-width:100%}.special-workspace-actions:deep(.workspace-toolbar){margin:0;gap:8px}.special-workspace-actions:deep(.toolbar-actions),.special-workspace-actions:deep(.header-actions){display:flex;flex-direction:row;gap:6px;flex-wrap:wrap;width:auto}.special-workspace-actions:deep(button){width:auto!important;height:34px;min-height:34px;padding:0 12px;white-space:nowrap}@media(max-width:900px){.special-workspace-actions{margin-left:auto}.special-compression-mode-switch{min-width:0;width:auto}}
</style>
