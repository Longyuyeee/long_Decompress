<script setup lang="ts">
import RetrievalPolicyChoice from "./RetrievalPolicyChoice.vue"
import HelpHint from '@/components/ui/HelpHint.vue'
import {computed,ref} from 'vue'
import {useZipEditStore} from '@/stores/zipEdit'
import type {ComparisonSide} from '@/types/sourceComparison'
import {open} from '@tauri-apps/api/dialog'
import {archiveInspectionMessageForDisplay} from '@/utils/taskFailure'
import Modal from '@/components/ui/Modal.vue'
import {useSourceComparisonStore} from '@/stores/sourceComparison'
const emit=defineEmits<{close:[];queue:[];prepared:[source:string];source:[side:ComparisonSide]}>(),comparison=useSourceComparisonStore()
const mode=ref('retrieve'),base=ref<'left'|'right'|'selected'>('selected'),zip=useZipEditStore()
const queued = computed(()=>comparison.admitted+comparison.already+comparison.revised>0)
async function compose(){
 if(comparison.busy||!comparison.ready||!comparison.selectedCount)return
 comparison.busy=true;comparison.error=''
 try{
  const parts=[] as {source:NonNullable<typeof comparison.sides.left.source>['source'];paths?:string[];encoding?:typeof comparison.sides.left.encoding}[]
  if(base.value!=='selected')parts.push({source:comparison.sides[base.value].source!.source,encoding:comparison.sides[base.value].encoding})
  for(const side of ['left','right'] as ComparisonSide[])if(side!==base.value&&comparison.selected[side].size)parts.push({source:comparison.sides[side].source!.source,paths:[...comparison.selected[side]],encoding:comparison.sides[side].encoding})
  const passwords=Object.fromEntries((['left','right'] as ComparisonSide[]).filter(side=>side===base.value || comparison.selected[side].size).map(side=>[comparison.sides[side].source!.source.path,{password:comparison.sides[side].password,encoding:comparison.sides[side].encoding}]))
  const source=await zip.beginComparison(parts,passwords);emit('prepared',source)
 }catch(error){comparison.error=String(error)}finally{comparison.busy=false}
}
async function choose(){const queued=import.meta.env.VITE_DESKTOP_E2E==='1'?window.__LONG_DECOMPRESS_DESKTOP_E2E__?.takeDesktopDialogSelection():undefined;const path=queued===undefined?await open({directory:true,title:'选择保存位置'}):queued;if(typeof path==='string')comparison.options.outputDirectory=path}
</script>
<template>
 <Modal :visible="true" title="处理所选资料" icon="pi pi-download" :size="comparison.selectedCount?'xl':'sm'" :show-footer="true" :show-close-button="!comparison.busy" :close-on-backdrop="!comparison.busy" :close-on-escape="!comparison.busy" @update:visible="!comparison.busy && emit('close')">
  <div v-if="!comparison.selectedCount" class="result" role="status" data-testid="comparison-retrieval-dialog">
   <h3>{{ queued ? (comparison.admitted ? '已加入解压队列' : comparison.revised ? '已更新解压任务' : '任务已在解压队列') : '没有选中的文件' }}</h3>
   <p v-if="queued" class="note" data-testid="comparison-retrieval-notice">{{ comparison.notice }}，请到解压中心开始。</p>
   <p v-else class="note">未添加解压任务</p>
  </div>
  <template v-else>
   <div class="mode-tabs" role="group" aria-label="处理方式">
    <button class="button" :aria-pressed="mode==='retrieve'" :disabled="comparison.busy" data-testid="comparison-mode-retrieve" @click="mode='retrieve'">提取文件</button>
    <button class="button" :aria-pressed="mode==='package'" :disabled="comparison.busy" data-testid="comparison-mode-package" @click="mode='package'"><i class="pi pi-box"/> 生成新 ZIP</button>
   </div>
   <div v-if="mode==='package'" class="package-card" data-testid="comparison-package-options">
    <label class="package-label" for="compare-base">打包范围</label>
    <HelpHint label="打包范围说明">默认只打包勾选项。选择完整一侧时，该侧未勾选的文件也会加入。下一步可处理重名、调整路径，再另存为新 ZIP。最多 10000 项，草稿不保存密码。</HelpHint>
    <select id="compare-base" v-model="base" :disabled="comparison.busy" data-testid="comparison-package-base">
     <option value="selected">仅打包勾选项</option><option value="left">完整左侧 + 右侧所选</option><option value="right">完整右侧 + 左侧所选</option>
    </select>
    <p v-if="base!=='selected'" class="note" role="status">将包含{{ base==='left'?'左':'右' }}侧「{{ comparison.sourceLabels[base] }}」的全部内容，包括未勾选的文件。</p>
   </div>
   <div class="retrieval-grid" :class="{single:mode==='package'}" data-testid="comparison-retrieval-dialog">
    <section class="card">
     <h3>本次选择 <span>{{ comparison.selectedCount }} 项</span></h3>
     <div class="selection-list custom-scrollbar">
      <article v-for="side in (['left','right'] as const)" v-show="comparison.selected[side].size" :key="side">
       <div class="group-heading">
        <strong :title="comparison.sides[side].path">{{ side==='left'?'左侧':'右侧' }} · {{ comparison.sourceLabels[side] }}</strong>
        <span v-if="mode==='package' && side===base" class="note">整侧打包</span>
        <button v-else class="link" :data-remove-side="side" :disabled="comparison.busy" @click="comparison.removeSelection(side)">取消这组</button>
       </div>
       <p v-if="comparison.issues[side]" class="error" :data-comparison-issue="side">{{ archiveInspectionMessageForDisplay(comparison.issues[side] || '') }} <button class="link" :disabled="comparison.busy" @click="emit('source',side)">返回处理来源</button></p>
       <details>
        <summary>查看所选路径 · {{ comparison.selected[side].size }} 项</summary>
        <div v-for="path in comparison.selected[side]" :key="path" class="selected-path">
         <span>{{ path }}</span>
         <button v-if="mode!=='package'||side!==base" class="link" :disabled="comparison.busy" :aria-label="'移除'+(side==='left'?'左侧 ':'右侧 ')+path" @click="comparison.removeSelection(side,path)">移除</button>
        </div>
       </details>
      </article>
     </div>
    </section>
    <section v-if="mode==='retrieve'" class="card">
     <h3>保存方式 <HelpHint label="提取任务说明">压缩包内的文件会解压，文件夹中的文件会复制。未能加入队列的项目会保持选中。原文件不会被删除。</HelpHint></h3>
     <fieldset :disabled="comparison.busy" class="fields">
      <label for="compare-output">保存位置</label>
      <div class="path-input">
       <input id="compare-output" v-model="comparison.options.outputDirectory" data-testid="comparison-retrieval-output" placeholder="选择或输入保存位置">
       <button class="button" data-testid="comparison-retrieval-choose-output" @click="choose">选择</button>
      </div>
      <label>左右来源<select v-model="comparison.options.separateSides" data-testid="comparison-retrieval-separate"><option :value="true">左右分别放入子目录（推荐）</option><option :value="false">合并到同一个目录</option></select></label>
      <label>文件夹结构<select v-model="comparison.options.keepStructure" data-testid="comparison-retrieval-structure"><option :value="true">保留相对路径</option><option :value="false">放在同一层</option></select></label>
      <label>同名文件<select v-model="comparison.options.conflictPolicy" data-testid="comparison-retrieval-conflict"><option value="rename">自动改名，保留两份</option><option value="skip">跳过已存在项</option></select></label>
     </fieldset>
    </section>
   </div>
   <RetrievalPolicyChoice v-if="mode==='retrieve'" :changes="comparison.changes" :busy="comparison.busy" @decide="comparison.queue" />
   <p v-if="comparison.error" class="error mt-3" role="alert">{{ archiveInspectionMessageForDisplay(comparison.error) }}</p>
   <p v-if="comparison.notice" class="note mt-3" role="status" data-testid="comparison-retrieval-notice">{{ comparison.notice }}</p>
  </template>
  <template #footer>
   <button class="button" :class="{primary:!comparison.selectedCount && !queued}" :disabled="comparison.busy" @click="emit('close')">{{ !comparison.selectedCount && !queued ? '返回选择' : '返回' }}</button>
   <button v-if="queued" class="button" :class="{primary:!comparison.selectedCount}" :disabled="comparison.busy" data-testid="comparison-retrieval-go-queue" @click="emit('queue')">前往解压中心</button>
   <button v-if="comparison.selectedCount && mode==='package'" class="button primary" :disabled="comparison.busy" data-testid="comparison-package-prepare" @click="compose">{{ comparison.busy?'正在准备…':'预览新 ZIP' }}</button>
   <button v-else-if="comparison.selectedCount" class="button primary" :disabled="comparison.busy" data-testid="comparison-retrieval-confirm" @click="comparison.queue()">{{ comparison.busy?'正在准备…':'加入解压队列' }}</button>
  </template>
 </Modal>
</template>
<style scoped>
.mode-tabs,.path-input,.group-heading,.selected-path { display:flex; align-items:center; gap:10px }
.mode-tabs { flex-wrap:wrap; margin-bottom:12px }
.mode-tabs [aria-pressed="true"],.button.primary { background:var(--dynamic-accent); color:var(--accent-ink,white); border-color:transparent }
.package-card,.card { border:1px solid var(--border-subtle); background:var(--bg-card); border-radius:14px; padding:16px; min-width:0 }
.package-card { margin-bottom:12px }
.package-label,.fields label { font-size:13px; font-weight:650; margin-right:4px }
.package-card select,.fields input,.fields select { width:100%; min-width:0; border:1px solid var(--border-subtle); border-radius:10px; padding:9px 10px; background:var(--bg-input); font-size:13px; color:var(--text-content) }
.package-card select,.fields select { display:block; margin-top:6px }
.retrieval-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,285px),1fr)); gap:14px }
.retrieval-grid.single { grid-template-columns:minmax(0,1fr) }
h3 { font-size:14px; font-weight:800 }
h3 span,summary,.link { color:var(--work-ink-accent,var(--dynamic-accent)) }
.result { text-align:center; padding:18px 4px }
.note,.error { font-size:13px; line-height:1.6; overflow-wrap:anywhere; color:var(--text-muted); margin-top:8px }
.error { color:var(--text-content) }
.error .link { display:block; margin-top:5px; border:1px solid var(--border-subtle); padding:5px 9px; background:var(--bg-input); border-radius:8px }
.selection-list { max-height:min(330px,45vh); overflow:auto; margin-top:12px }
.selection-list article { border:1px solid var(--border-subtle); border-radius:10px; padding:12px; font-size:13px; overflow-wrap:anywhere }
.selection-list article+article { margin-top:10px }
.group-heading { justify-content:space-between }
summary { font-size:12px; cursor:pointer; margin-top:8px }
.selected-path { line-height:1.6; padding-top:8px }
.selected-path span { flex:1; min-width:0; overflow-wrap:anywhere }
.link { font-size:12px; flex-shrink:0; padding:3px 0 }
.fields { min-width:0; display:grid; gap:12px; margin-top:12px }
.path-input { margin-top:-6px }
.path-input input { flex:1; width:0 }
.button { padding:9px 12px; font-size:13px; border-radius:10px; border:1px solid var(--border-subtle); background:var(--bg-input); color:var(--text-content) }
.button:disabled,.link:disabled { opacity:.45 }
@media(max-height:510px) {
 .mode-tabs { margin-bottom:7px }
 .package-card,.card { padding:10px }
 .selection-list { max-height:none }
 .result { padding:4px }
 .button { padding:7px 9px }
}
</style>
