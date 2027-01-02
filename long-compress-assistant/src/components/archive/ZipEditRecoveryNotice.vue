<script setup lang="ts">
import { ref, watch } from 'vue'
import { open } from '@tauri-apps/api/dialog'
import ZipEditDiscardDialog from './ZipEditDiscardDialog.vue'
import Modal from '@/components/ui/Modal.vue'
import { useZipEditStore } from '@/stores/zipEdit'
import { useAppStore } from '@/stores/app'
const store=useZipEditStore(),app=useAppStore(),discardTarget=ref(''),error=ref('')
async function openDraft(path:string){error.value='';const result=await store.restoreDraft(path);if(result.published){store.recoveryVisible=false;app.setSuccess(store.recoveryFeedback);app.openArchiveInBrowser(result.published)}else if(result.path){store.recoveryVisible=false;const session=store.sessionFor(result.path);app.openArchiveInBrowser(result.path,{password:session?.sourcePassword,zipPasswordEncoding:session?.sourceEncoding})}}
async function locate(source:string){error.value='';try{const queued=import.meta.env.VITE_DESKTOP_E2E==='1'?window.__LONG_DECOMPRESS_DESKTOP_E2E__?.takeDesktopDialogSelection():undefined,picked=queued===undefined?await open({title:'重新定位原压缩包',multiple:false,filters:[{name:'ZIP / ZIPX',extensions:['zip','zipx']}]}):queued,path=typeof picked==='string'?picked:Array.isArray(picked)?picked[0]:undefined;if(!path)return;const relocated=await store.relocateSource(source,path);if(relocated)await openDraft(relocated)}catch(value){error.value=String(value)}}
const fileName = (path:string) => path.split(/[\\/]/).pop()
const parentPath = (path:string) => path.slice(0, path.length - (fileName(path)?.length || 0))
const unavailable = (path:string) => store.recoveryBusy || store.preparing || store.sessionFor(path)?.busy
watch(() => store.recoveryVisible, () => {
  discardTarget.value = ''
  error.value = ''
  store.recoveryFeedback = ''
})
async function retrySave(){await store.initialize();await store.flush()}
</script>
<template>
  <Modal v-model:visible="store.recoveryVisible" title="ZIP 编辑草稿" icon="pi pi-history" size="lg"
    description="恢复后请核对来源并重新填写密码。点击另存才会生成新包。" description-as-help>
    <div v-if="store.saveError" class="mb-3 flex flex-wrap items-center gap-2">
      <p class="min-w-0 flex-1 break-words text-xs text-red-500 [overflow-wrap:anywhere]" role="alert">{{ store.saveError }}</p>
      <button type="button" class="recovery-button text-primary" @click="retrySave">重试保存草稿</button>
    </div>
    <p v-if="error || store.recoveryFeedback" role="alert" class="mb-2 break-words text-xs leading-relaxed text-[var(--work-warning)] [overflow-wrap:anywhere]" data-testid="zip-edit-recovery-feedback">{{ error || store.recoveryFeedback }}</p>
    <ul class="draft-list">
      <li v-for="draft in store.allDrafts" :key="draft.sourcePath" :data-draft-source="draft.sourcePath">
        <div class="flex min-w-0 flex-wrap items-center gap-1">
          <strong class="draft-name truncate" :title="draft.sourcePath">{{ fileName(draft.sourcePath) }}</strong>
          <span class="text-muted">
            {{ draft.changes ? draft.changes + ' 项修改' + (draft.encryptionChanged ? '与加密设置' : '') : '仅修改加密设置' }}
            · {{ store.sessionFor(draft.sourcePath)?.busy ? '正在保存' : draft.recovered ? '上次编辑' : '当前会话' }}
          </span>
        </div>
        <details>
          <summary class="flex cursor-pointer items-center gap-1 text-muted" :title="draft.sourcePath">
            <i class="pi pi-angle-right" aria-hidden="true"/>
            <span class="truncate" dir="rtl"><bdi dir="ltr">{{ parentPath(draft.sourcePath) }}</bdi></span>
          </summary>
          <p class="my-1 select-text [overflow-wrap:anywhere]">{{ draft.sourcePath }}</p>
        </details>
        <div class="draft-buttons">
          <button class="recovery-button bg-primary text-white" :disabled="unavailable(draft.sourcePath)" data-testid="zip-edit-recover-one" @click="openDraft(draft.sourcePath)">
            {{ draft.recovered ? '恢复并打开' : '继续编辑' }}
          </button>
          <button class="recovery-button text-primary" :disabled="unavailable(draft.sourcePath)" data-testid="zip-edit-recovery-locate" @click="locate(draft.sourcePath)">重新定位</button>
          <button class="recovery-button ml-auto text-muted" :disabled="unavailable(draft.sourcePath)" data-testid="zip-edit-recovery-discard" @click="discardTarget = draft.sourcePath">放弃草稿</button>
        </div>
      </li>
    </ul>
    <p v-if="!store.allDrafts.length" class="py-4 text-xs text-muted">没有未保存的 ZIP 编辑。</p>
  </Modal>
  <ZipEditDiscardDialog v-if="discardTarget" :source-path="discardTarget" @close="discardTarget = ''" />
</template>
<style scoped>
.draft-list { display: grid; grid-template-columns: minmax(0, 1fr); gap: .55rem; }
.draft-list li { border: 1px solid var(--border-subtle); border-radius: .7rem; padding: .7rem; font-size: .75rem; }
.draft-name { flex: 1 1 9rem; min-width: 0; font-size: .875rem; }
.draft-list details { margin: .25rem 0 .45rem; }
.draft-list details[open] i { transform: rotate(90deg); }
.draft-buttons { display: flex; flex-wrap: wrap; gap: .4rem; }
.recovery-button { border: 1px solid var(--border-subtle); border-radius: .55rem; padding: .42rem .65rem; font-size: .75rem; font-weight: 600; }
button:disabled { opacity: .45; cursor: default; }
@media (max-width: 700px), (max-height: 520px) {
  .draft-list li { padding: 9px; font-size: clamp(12px, .75rem, 15px); }
  .draft-name { flex-basis: 8rem; font-size: clamp(14px, .875rem, 18px); }
  .recovery-button { font-size: clamp(12px, .75rem, 15px); padding: 6px 9px; }
}
</style>
