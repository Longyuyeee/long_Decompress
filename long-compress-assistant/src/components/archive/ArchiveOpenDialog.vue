<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { open } from '@tauri-apps/api/dialog'
import { invoke } from '@tauri-apps/api/tauri'
import { useRouter } from 'vue-router'
import Modal from '@/components/ui/Modal.vue'
import HelpHint from '@/components/ui/HelpHint.vue'
import { useAppStore } from '@/stores/app'
import { archiveOpenOptions, type ArchiveOpenAction } from '@/utils/archiveOpening'
import { archiveSourceDirectory } from '@/utils/zpaqMultipart'

const app = useAppStore(), router = useRouter()
const busy = ref(false), remember = ref(false), error = ref('')
const destination = ref(''), subfolder = ref('')
let previewRevision = 0
const visible = computed(() => app.settingsLoaded && app.pendingArchiveOpenFiles.length > 0 && app.settings.archiveOpenBehavior === 'ask')
const name = computed(() => app.pendingArchiveOpenFiles[0]?.split(/[\\/]/).pop() || '')
watch(() => app.pendingArchiveOpenFiles[0], async path => {
  const revision = ++previewRevision
  destination.value = ''; subfolder.value = ''; remember.value = false; error.value = ''
  if (!path) return
  try {
    const parent = await archiveSourceDirectory(path)
    const target = await invoke<string>('preview_extraction_output', { filePath: path, outputPath: parent, createSubdirectory: true })
    if (revision === previewRevision) { destination.value = parent; subfolder.value = target }
  } catch { /* The task reports source errors; choosing a destination remains available. */ }
}, { immediate:true })
function cancel() { if (!busy.value) app.pendingArchiveOpenFiles = [] }
async function choose(action: ArchiveOpenAction) {
  if (busy.value || !app.pendingArchiveOpenFiles.length) return
  busy.value = true; error.value = ''
  const files = [...app.pendingArchiveOpenFiles]
  try {
    let outputPath: string | undefined
    if (action === 'choose-folder') {
      const selected = await open({ directory: true, multiple: false, title: '选择解压文件夹', defaultPath: destination.value || undefined })
      if (!selected || Array.isArray(selected)) {
        // A cancelled picker must not be reopened automatically by the saved action.
        if (app.settings.archiveOpenBehavior !== 'ask') app.pendingArchiveOpenFiles = app.pendingArchiveOpenFiles.filter(path => !files.includes(path))
        return
      }
      outputPath = selected
    }
    if (remember.value && app.settings.archiveOpenBehavior === 'ask') app.updateSettings({ archiveOpenBehavior: action })
    app.pendingArchiveOpenFiles = app.pendingArchiveOpenFiles.filter(path => !files.includes(path))
    if (action === 'browse') {
      app.openArchiveInBrowser(files[0], {}, files.slice(1))
      await router.push('/browser')
    } else {
      app.enqueueContextAction({
        action: action === 'here' ? 'context-extract-here' : 'context-extract-to', files, outputPath,
        extractToSubfolder: action === 'subfolder' || (action === 'choose-folder' && files.length > 1),
        openResultFolder: app.settings.archiveAfterExtract === 'open-folder',
      })
      await router.push('/decompress')
    }
  } catch (cause) {
    error.value = String(cause)
    if (app.settings.archiveOpenBehavior !== 'ask') { app.pendingArchiveOpenFiles = app.pendingArchiveOpenFiles.filter(path => !files.includes(path)); app.setError(error.value) }
  } finally { busy.value = false }
}
watch([() => app.pendingArchiveOpenFiles.length, () => app.settingsLoaded, () => app.settings.archiveOpenBehavior, busy], () => {
  if (!busy.value && app.settingsLoaded && app.pendingArchiveOpenFiles.length && app.settings.archiveOpenBehavior !== 'ask') void choose(app.settings.archiveOpenBehavior)
}, { immediate: true })
</script>

<template>
  <Modal :visible="visible" title="打开压缩包" icon="pi pi-box" size="md" :show-footer="false" :close-on-backdrop="!busy" :close-on-escape="!busy" :show-close-button="!busy" @close="cancel">
    <div class="archive-open-dialog" data-testid="archive-open-dialog" :aria-busy="busy">
      <div class="open-source"><strong :title="name"><bdi>{{ name }}</bdi></strong><span v-if="app.pendingArchiveOpenFiles.length > 1">等 {{ app.pendingArchiveOpenFiles.length }} 个压缩包</span></div>
      <button v-for="option in archiveOpenOptions" :key="option.value" type="button" class="open-choice" :disabled="busy" :data-testid="`archive-open-${option.value}`" @click="choose(option.value)">
        <i :class="option.icon" aria-hidden="true"/><span><strong>{{ option.label }}</strong>
          <small v-if="option.value === 'here' && destination" class="open-path" :title="destination"><bdi>{{ destination }}</bdi></small>
          <small v-if="option.value === 'subfolder' && subfolder" class="open-path" :title="subfolder"><bdi>{{ subfolder }}</bdi></small>
          <small v-if="option.value === 'choose-folder'" class="open-detail">选择其他保存位置</small>
          <small v-if="option.value === 'browse'" class="open-detail">先浏览内容，再选择要解压的文件</small>
        </span><i class="pi pi-angle-right" aria-hidden="true"/>
      </button>
      <p v-if="error" role="alert">{{ error }}</p>
    </div>
    <template #footer>
      <div class="remember-choice"><label><input v-model="remember" type="checkbox" :disabled="busy" data-testid="archive-open-remember"/>记住我的选择</label><HelpHint label="默认打开方式说明">仅用于从 Windows 打开压缩包。可在设置 → 行为中恢复“每次询问”；软件内双击仍在当前栏浏览。多包选择同一个输出目录时，各自放入同名文件夹。</HelpHint></div>
    </template>
  </Modal>
</template>

<style scoped>
.archive-open-dialog { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; min-width: 0; }
.open-source { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; min-width: 0; margin-bottom: 6px; font-size: clamp(12px, .75rem, 16px); color: var(--text-muted); }
.open-source strong { direction: rtl; text-align: left; min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text-base); }
.open-source > span { flex-shrink: 0; }
.open-choice { display: flex; width: 100%; min-width: 0; max-width: 100%; align-items: center; gap: 12px; padding: 11px 14px; border: 1px solid var(--border-subtle); border-radius: var(--field-radius); background: var(--bg-input); text-align: left; transition: background .15s, border-color .15s; }
.open-choice:hover:not(:disabled), .open-choice:focus-visible { border-color: var(--dynamic-accent); background: color-mix(in srgb, var(--dynamic-accent) 8%, var(--bg-input)); outline: none; }
.open-choice > i:first-child { display: grid; place-items: center; width: 34px; height: 34px; flex-shrink: 0; border-radius: var(--symbol-radius); background: color-mix(in srgb, var(--dynamic-accent) 10%, transparent); color: var(--dynamic-accent); font-size: clamp(16px, 1rem, 24px); }
.open-choice > i:last-child { flex-shrink: 0; color: var(--text-muted); font-size: clamp(12px, .75rem, 18px); }
.open-choice > span { flex: 1; min-width: 0; }
.open-choice strong { display: block; overflow-wrap: anywhere; font-size: var(--sheet-text); color: var(--text-base); }
.open-choice small { display: block; margin-top: 4px; line-height: 1.4; color: var(--text-muted); font-size: var(--sheet-small); }
.open-choice .open-path { direction: rtl; text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.open-choice:disabled { opacity: .55; }
.remember-choice { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; width: 100%; min-width: 0; font-size: clamp(12px, .75rem, 16px); color: var(--text-muted); }
.remember-choice label { display: flex; align-items: center; gap: 7px; }
.archive-open-dialog > p { overflow-wrap: anywhere; font-size: 12px; color: #ef4444; }
.open-choice:active:not(:disabled) { background: var(--sheet-accent); }
@media (max-height: 670px), (max-width: 540px) {
  .archive-open-dialog { gap: 5px; }
  .open-source { margin-bottom: 2px; }
  .open-choice { padding: 6px 10px; gap: 8px; }
  .open-choice small { margin-top: 1px; line-height: 1.25; }
  .open-choice .open-detail { display: none; }
  .open-choice > i:first-child { width: 29px; height: 29px; font-size: 16px; }
}
@media (max-height: 395px) {
  .archive-open-dialog { gap: 4px; }
  .open-source { margin: 0; line-height: 1.25; }
  .open-choice { padding: 4px 10px; }
  .open-choice strong { font-size: clamp(14px, .875rem, 18px); line-height: 1.25; }
  .open-choice small { font-size: clamp(12px, .75rem, 15px); }
  .open-choice > i:first-child { height: 26px; width: 26px; }
}
</style>
