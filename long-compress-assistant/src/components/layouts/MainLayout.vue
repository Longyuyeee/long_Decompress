<script setup lang="ts">
import { ref, nextTick, watch, onMounted, onUnmounted, provide } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getVersion } from '@tauri-apps/api/app'
import { invoke } from '@tauri-apps/api/tauri'
import { appWindow } from '@tauri-apps/api/window'
import WindowTitleBar from '@/components/layouts/WindowTitleBar.vue'
import GlobalProgressBar from '@/components/ui/GlobalProgressBar.vue'
import { useAppStore } from '@/stores/app'
import brandIcon from '@/assets/long-jieya-icon.png'
import { APP_NAVIGATION } from '@/utils/navigation'
import { progressMotionKey } from '@/utils/progress'

const route = useRoute()
const router = useRouter()
const appStore = useAppStore()
const isFocused = ref(document.hasFocus() && !document.hidden)
provide(progressMotionKey, isFocused)
const appVersion = ref('')
const routeContent = ref<HTMLElement>()
let routeAnimation: Animation | undefined
// Animate one stable element: several workspaces have multiple root nodes,
// while the extraction component must remain mounted when navigating away.
watch(()=>route.fullPath,async()=>{
  await nextTick();routeAnimation?.cancel()
  if(!isFocused.value || document.hidden || appStore.settings.accessibility?.reduceMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches)return
  routeAnimation=routeContent.value?.animate?.([{opacity:.68,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}],{duration:180,easing:'cubic-bezier(.4,0,.2,1)'})
})
let unlistenFocus: any = null
let isUnmounted = false

function setFocused(focused: boolean) {
  isFocused.value = focused && !document.hidden
  if (!isFocused.value) routeAnimation?.cancel()
}
const syncFocus = () => setFocused(document.hasFocus())
const blur = () => setFocused(false)

onMounted(async () => {
  window.addEventListener('focus', syncFocus)
  window.addEventListener('blur', blur)
  document.addEventListener('visibilitychange', syncFocus)
  try {
    appVersion.value = await getVersion()
  } catch {
    // 浏览器预览没有原生应用信息；不展示容易误导的硬编码版本。
  }
  try {
    const unlisten = await appWindow.onFocusChanged(({ payload: focused }) => {
      setFocused(focused)
    })
    if (isUnmounted) unlisten()
    else unlistenFocus = unlisten
  } catch (error) {
    console.warn('Window focus listener is unavailable:', error)
  }
})

onUnmounted(() => {
  window.removeEventListener('focus', syncFocus)
  window.removeEventListener('blur', blur)
  document.removeEventListener('visibilitychange', syncFocus)
  routeAnimation?.cancel()
  isUnmounted = true
  if (unlistenFocus) unlistenFocus()
})

type ResizeEdge = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw'
const resizeEdges: ResizeEdge[] = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']
const startResize = (edge: ResizeEdge, event: PointerEvent) => {
  if (event.button !== 0) return
  event.preventDefault()
  void invoke('start_native_window_resize', { direction: edge }).catch(error => {
    console.warn('Native window resize is unavailable:', error)
  })
}

const navItems = APP_NAVIGATION
const isActive = (name: string) => route.matched.some(record => record.name === name)

const navigateTo = (name: string) => {
  if (name === 'ToolsCenter' && isActive(name)) return
  router.push({ name })
}
</script>

<template>
  <!-- 无系统装饰窗口直接贴合 WebView 边界，避免透明缓冲带露出白边。 -->
  <div 
    class="main-container flex flex-col h-screen w-screen bg-base overflow-hidden"
    :data-window-focused="isFocused"
    style="box-sizing: border-box;"
  >
    <div v-for="edge in resizeEdges" :key="edge" class="window-resize-handle" :class="`resize-${edge}`" :data-resize-edge="edge" @pointerdown="startResize(edge, $event)"></div>
    <div class="flex-1 flex flex-col overflow-hidden bg-base text-content relative">

      <WindowTitleBar class="shrink-0" />

      <div class="main-layout flex flex-1 overflow-hidden relative">
        <!-- 侧边栏 - 华丽扁平版 -->
        <aside class="app-sidebar h-full flex flex-col border-r border-subtle/60 bg-card/75 z-50 shrink-0 relative">
          <div class="sidebar-brand flex items-center gap-3 px-4 h-20 border-b border-subtle/50 shrink-0">
            <div class="w-10 h-10 flex items-center justify-center shrink-0">
              <img :src="brandIcon" alt="" class="w-10 h-10 object-contain" aria-hidden="true">
            </div>
            <div class="sidebar-copy min-w-0">
              <div class="text-base font-bold text-content tracking-tight">Long解压</div>
            </div>
          </div>
          <nav class="flex-1 min-h-0 flex flex-col gap-2 w-full p-3 overflow-y-auto overflow-x-hidden custom-scrollbar">
            <button v-for="item in navItems" :key="item.name"
                  type="button"
                  @click="navigateTo(item.name)"
                  :data-testid="`nav-${item.name}`"
                  :aria-label="item.shortcut ? `${appStore.t(item.label)} (${item.shortcut})` : appStore.t(item.label)"
                 :title="`${appStore.t(item.label)} (${item.shortcut})`"
                 :aria-current="isActive(item.name) ? 'page' : undefined"
                 class="nav-entry group relative w-full h-12 flex items-center gap-3 px-3 rounded-xl cursor-pointer transition-colors duration-150 text-left"
                 :class="isActive(item.name) ? 'bg-primary/10 text-primary' : 'text-muted hover:bg-primary/8 hover:text-content'">

              <span class="nav-indicator" aria-hidden="true"></span>
              <div class="sidebar-nav-icon flex items-center justify-center shrink-0">
                <i :class="[item.icon, 'text-base transition-all duration-200', isActive(item.name) ? 'text-primary' : 'text-muted group-hover:text-content']"></i>
              </div>
              <div class="sidebar-copy flex-1 min-w-0">
                <div class="sidebar-nav-label text-sm font-semibold truncate">{{ appStore.t(item.label) }}</div>
                <div v-if="item.shortcut" class="sidebar-shortcut text-xs text-dim font-mono mt-0.5">{{ item.shortcut }}</div>
              </div>
            </button>
          </nav>
          <div class="sidebar-task-area mx-3 mb-2 min-h-[4.1rem] shrink-0 flex items-end">
            <GlobalProgressBar />
          </div>
          <div
            v-if="appVersion"
            class="sidebar-version-row mx-3 mb-3 flex justify-center text-dim"
            :title="`Long解压 v${appVersion}`"
          >
            <span data-testid="sidebar-version-badge" class="sidebar-version-badge text-xs tabular-nums">v{{ appVersion }}</span>
          </div>
        </aside>

        <!-- 主内容区 -->
        <main
          :data-header-art="appStore.settings.headerMode === 'hidden' ? 'hidden' : appStore.settings.headerMode === 'custom' && appStore.headerImage ? 'custom' : 'theme'"
          :style="appStore.settings.headerMode === 'custom' && appStore.headerImage ? {
            '--user-art': 'url(' + appStore.headerImage + ')',
            '--art-y': (appStore.settings.headerPosition ?? 50) + '%'
          } : undefined"
          class="app-main flex flex-col flex-1 relative h-full overflow-hidden min-w-0 z-10 bg-base">
          <router-view v-slot="{ Component }">
            <div ref="routeContent" class="min-h-0 flex-1 w-full overflow-hidden">
              <KeepAlive include="DecompressView"><component :is="Component" :key="route.matched[0]?.path || route.path" /></KeepAlive>
            </div>
          </router-view>

        </main>
      </div>
    </div>
  </div>
</template>

<style>
/* Keep background job state live without interpolating between progress events. */
[data-window-focused="false"] :is(.working-progress-fill, .progress-ring, .progress-bar-fill) {
  transition: none !important;
}
[data-window-focused="false"] :is(.pi-spin, .animate-pulse) {
  animation: none !important;
}

html, body, #app {
  background-color: transparent !important;
  margin: 0;
  padding: 0;
  overflow: hidden;
  height: 100vh;
  width: 100vw;
}

.aero-page-enter-active {
  transition: opacity 0.18s cubic-bezier(0.4, 0, 0.2, 1), transform 0.18s cubic-bezier(0.4, 0, 0.2, 1);
}

.aero-page-leave-active {
  transition: opacity 0.12s cubic-bezier(0.4, 0, 1, 1), transform 0.12s cubic-bezier(0.4, 0, 1, 1);
}

.aero-page-enter-from {
  opacity: 0;
  transform: translateY(6px) scale(0.99);
}

.aero-page-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(1.005);
}

.custom-scrollbar::-webkit-scrollbar {
  width: 5px;
  height: 5px;
  background: transparent;
}

.custom-scrollbar {
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--text-muted) 38%, transparent) transparent;
}

.custom-scrollbar::-webkit-scrollbar-track,
.custom-scrollbar::-webkit-scrollbar-corner {
  background: transparent;
}

.custom-scrollbar::-webkit-scrollbar-button {
  display: none;
  width: 0;
  height: 0;
}

.custom-scrollbar::-webkit-scrollbar-button {
  display: none;
  width: 0;
  height: 0;
}

.custom-scrollbar::-webkit-scrollbar-thumb {
  background: color-mix(in srgb, var(--text-muted) 38%, transparent);
  border-radius: 10px;
  transition: background 0.3s ease;
}

.custom-scrollbar::-webkit-scrollbar-thumb:hover {
  background: color-mix(in srgb, var(--dynamic-accent) 72%, transparent);
}
</style>

<style scoped>
.app-sidebar {
  width: clamp(184px, 13rem, 244px);
}

.nav-entry { flex-shrink: 0; height: 100%; min-height: 0; }
.sidebar-nav-icon { width: 1.35rem; }
.sidebar-nav-icon i { font-size: 1.1rem; }
.sidebar-shortcut { font-size: .6875rem; line-height: 1.25; }
.nav-indicator {
  position: absolute;
  left: 0;
  width: 3px;
  height: min(52%, 25px);
  background: currentColor;
  border-radius: 4px;
  opacity: 0;
  transform: scaleY(.3);
  transition: transform 185ms var(--workspace-ease), opacity 150ms;
}
.nav-entry[aria-current] .nav-indicator { opacity: 1; transform: scaleY(1); }
.nav-entry:focus-visible { outline: 2px solid var(--dynamic-accent); outline-offset: -2px; }

.app-sidebar > nav { display: grid; grid-auto-rows: minmax(0, 3rem); align-content: start; scrollbar-width: none; -ms-overflow-style: none; }
.app-sidebar > nav::-webkit-scrollbar,
.app-sidebar > nav::-webkit-scrollbar-thumb,
.app-sidebar > nav::-webkit-scrollbar-button { display: none; width: 0; height: 0; }

.window-resize-handle{position:fixed;z-index:1000;touch-action:none}
.resize-n,.resize-s{left:6px;right:6px;height:6px}.resize-n{top:0;cursor:n-resize}.resize-s{bottom:0;cursor:s-resize}
.resize-e,.resize-w{top:6px;bottom:6px;width:6px}.resize-e{right:0;cursor:e-resize}.resize-w{left:0;cursor:w-resize}
.resize-ne,.resize-nw,.resize-se,.resize-sw{width:10px;height:10px}
.resize-ne{right:0;top:0;cursor:ne-resize}.resize-nw{left:0;top:0;cursor:nw-resize}.resize-se{right:0;bottom:0;cursor:se-resize}.resize-sw{left:0;bottom:0;cursor:sw-resize}

.app-main::before {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    radial-gradient(circle at 88% 8%, color-mix(in srgb, var(--dynamic-accent) 9%, transparent), transparent 34%),
    radial-gradient(circle at 5% 92%, color-mix(in srgb, var(--dynamic-accent) 5%, transparent), transparent 28%);
  z-index: -1;
}

@media (max-width: 980px), (max-height: 640px) {
  .app-sidebar { width: clamp(118px, 7.6rem, 164px); }
  .sidebar-brand { justify-content:center; padding-inline:4px; gap:6px; }
  .sidebar-brand .sidebar-copy > div { font-size: clamp(12px, .8rem, 17px); }
  .sidebar-task-area, .sidebar-version-row { margin-inline: 5px; }
}
@media (min-width: 841px) and (min-height: 641px) and (max-height: 720px) {
  .app-sidebar > nav { gap: .25rem; }
  .app-sidebar .nav-entry { height: 2.75rem; }
}

/* Reserve a row for each destination even with enlarged interface text. */
@media (max-height: 740px), (max-width: 980px) {
  .app-sidebar > nav { grid-auto-rows: minmax(0, 48px); gap: 2px; padding-block: 6px; }
  .app-sidebar .nav-entry { height: 100%; min-height: 0; max-height: 48px; }
  .app-sidebar .sidebar-brand { height: 44px; }
  .app-sidebar .sidebar-brand img, .app-sidebar .sidebar-brand > div:first-child { width: 28px; height: 28px; }
  .app-sidebar .sidebar-task-area { min-height: 0; margin-bottom: 4px; }
  .app-sidebar .sidebar-version-row { margin-block: 0 6px; padding-block: 2px; }
}
@media (max-height: 640px), (max-width: 980px) {
  .app-sidebar > nav { padding-inline: 5px; }
  .app-sidebar .nav-entry { gap: 7px; padding: 2px 7px; }
  .app-sidebar .sidebar-shortcut { display: none; }
  .app-sidebar .sidebar-nav-icon { width: 17px; }
  .app-sidebar .sidebar-nav-icon i { font-size: 15px; }
  .app-sidebar .sidebar-nav-label { font-size: clamp(12px, .75rem, 17px); line-height: 1.35; }
}
</style>
