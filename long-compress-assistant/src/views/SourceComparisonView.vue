<script setup lang="ts">
import { TOOLS_CENTER_EMBEDDED, TOOL_DESCRIPTIONS } from '@/utils/navigation'
import OptionsDisclosure from '@/components/ui/OptionsDisclosure.vue'
import HelpHint from '@/components/ui/HelpHint.vue'
import ZipEditBar from '@/components/archive/ZipEditBar.vue'
import {useAppStore} from '@/stores/app'
import {computed,inject,nextTick} from 'vue'
import {onMounted,onUnmounted,ref,watch} from 'vue'
import {open} from '@tauri-apps/api/dialog'
import {useRouter} from 'vue-router'
import {useSourceComparisonStore} from '@/stores/sourceComparison'
import {comparisonLabels,hasPair,type ComparisonSide} from '@/types/sourceComparison'
import {libraryBytes} from '@/types/archiveLibrary'
import ComparisonRetrievalDialog from '@/components/archive/ComparisonRetrievalDialog.vue'
import {archiveInspectionMessageForDisplay} from '@/utils/taskFailure'
const displayError=(message:string)=>archiveInspectionMessageForDisplay(message.replace(/\[comparison:[^\]]+\]\s*/g,''))
import Modal from '@/components/ui/Modal.vue'
import WorkspaceHeader from '@/components/ui/WorkspaceHeader.vue'
import ComparisonPasswordField from '@/components/archive/ComparisonPasswordField.vue'
import { usePageEvent } from '@/composables/usePageEvent'
const credentialsSide=ref<ComparisonSide>(), verifyExpanded=ref(false)
const app = useAppStore()
const tr = (zh:string, en:string) => app.language === 'en-US' ? en : zh
const comparison=useSourceComparisonStore(),router=useRouter(),dialog=ref(false)
usePageEvent(() => comparison.error && displayError(comparison.error), 'error', '资料对比')
usePageEvent(() => comparison.notice, 'success', '提取文件', () => ({
  label: '前往解压中心', run: () => router.push('/decompress')
}))
watch(() => comparison.verifyJob, (job, previous) => {
  if (job) verifyExpanded.value = true
  else if (previous && comparison.verificationComplete) verifyExpanded.value = false
})
const workspace = ref<HTMLElement>()
const sources = ref<HTMLDetailsElement>()
const search = ref<HTMLInputElement>()
const locked = computed(()=>hasPendingPath.value || comparison.busy || !!comparison.verifyJob)
async function editSource(side:ComparisonSide){
  dialog.value=false
  await nextTick()
  if(!sources.value)return
  sources.value.open=true
  workspace.value?.scrollTo({top:0})
  sources.value.querySelector<HTMLInputElement>('[data-comparison-path="'+side+'"]')?.focus()
}
function resetSearch(){
  comparison.query=''
  comparison.filter='all'
  search.value?.focus()
}
async function changePage(by:number){
  comparison.page+=by
  comparison.expanded=''
  await nextTick()
  const el=workspace.value
  if(!el)return
  const first=el.querySelector<HTMLButtonElement>('.row-heading')
  const bar=el.querySelector<HTMLElement>('.selection-bar')
  if(!first||!bar)return
  first.focus({preventScroll:true})
  el.scrollTop+=first.getBoundingClientRect().top-el.getBoundingClientRect().top-bar.offsetHeight-8
}
const sides:ComparisonSide[]=['left','right']
onMounted(()=>void comparison.attach());onUnmounted(()=>comparison.detach())
watch(()=>[comparison.query,comparison.filter],()=>comparison.page=1)
watch(()=>comparison.pages,value=>{if(comparison.ready)comparison.page=Math.min(comparison.page,value)})
const drafts = ref<Partial<Record<ComparisonSide, string>>>({})
const draftPath = (side:ComparisonSide) => drafts.value[side] ?? comparison.sides[side].path
const pendingPath = (side:ComparisonSide) => draftPath(side) !== comparison.sides[side].path
const hasPendingPath = computed(() => sides.some(pendingPath))
function restore(side:ComparisonSide) {
  delete drafts.value[side]
  comparison.sides[side].error = ''
}
async function readDraft(side:ComparisonSide) {
  if (comparison.sides[side].jobId) return
  const path = draftPath(side).trim()
  if (path && await comparison.read(side,path)) restore(side)
}
async function choose(side:ComparisonSide,directory:boolean){try{const queued=import.meta.env.VITE_DESKTOP_E2E==='1'?window.__LONG_DECOMPRESS_DESKTOP_E2E__?.takeDesktopDialogSelection():undefined;const path=queued===undefined?await open({directory,multiple:false,title:`选择${side==='left'?'左侧':'右侧'}${directory?tr('文件夹','Folder'):'ZIP / ZIPX'}`,filters:undefined}):queued;if(typeof path==='string'){drafts.value[side]=path;await readDraft(side)}}catch(error){comparison.sides[side].error=String(error)}}
const embedded = inject(TOOLS_CENTER_EMBEDDED, false)
function goQueue(){dialog.value=false;void router.push('/decompress')}
const packageEditor=ref<InstanceType<typeof ZipEditBar>>()
async function preparedPackage(source:string){comparison.packageSource=source;dialog.value=false;await nextTick();packageEditor.value?.openReview()}
function browsePackage(path:string,options?:Parameters<ReturnType<typeof useAppStore>['openArchiveInBrowser']>[1]){useAppStore().openArchiveInBrowser(path,options);void router.push('/browser')}
</script>
<template>
 <div ref="workspace" class="module-page comparison-page custom-scrollbar" data-testid="source-comparison-page">
  <WorkspaceHeader v-if="!embedded" :title="tr('资料对比','Compare files')" :description="TOOL_DESCRIPTIONS.SourceComparison" icon="pi pi-arrows-h"><button class="button" @click="goQueue"><i class="pi pi-list"/>{{ tr('提取任务','Extraction tasks') }}</button></WorkspaceHeader>
  <details ref="sources" class="source-picker" data-testid="comparison-source-picker" :open="hasPendingPath || !comparison.ready || sides.some(side=>!!comparison.sides[side].error || !!comparison.sides[side].jobId)"><summary><i class="pi pi-folder-open"/><strong>{{ tr('对比来源','Sources') }}</strong><span class="source-picker-caption"><span :title="comparison.sides.left.path">{{ comparison.sourceLabels.left || tr('选择左侧资料','Select left') }}</span><span class="source-divider">↔</span><span :title="comparison.sides.right.path">{{ comparison.sourceLabels.right || tr('选择右侧资料','Select right') }}</span></span><i class="pi pi-chevron-down"/></summary>
  <div class="source-grid" data-testid="comparison-sources"><section v-for="side in sides" :key="side" class="source-card" :data-comparison-source="side"><div class="source-title"><h2><span>{{ side==='left'?'L':'R' }}</span>{{ side==='left'?tr('左侧来源','Left'):tr('右侧来源','Right') }}</h2><span class="tag">{{ comparison.sides[side].source?.source.kind==='zip'?'ZIP':comparison.sides[side].source?tr('文件夹','Folder'):tr('尚未选择','Not selected') }}</span></div><div class="path-field"><input :value="draftPath(side)" @input="drafts[side]=($event.target as HTMLInputElement).value"
    @keydown.esc.stop.prevent="restore(side)" @keydown.enter="!$event.isComposing && $event.keyCode!==229 && readDraft(side)" :data-comparison-path="side" :disabled="comparison.busy||!!comparison.verifyJob||!!comparison.sides[side].jobId" :placeholder="tr('选择或输入文件夹 / ZIP / ZIPX / 完整分卷路径','Folder, ZIP, ZIPX or complete volume path')"><button class="button" :data-comparison-read="side" :disabled="comparison.busy||!!comparison.verifyJob||!!comparison.sides[side].jobId||!draftPath(side).trim()" @click="readDraft(side)">{{ tr('读取','Read') }}</button></div><div class="source-actions">
    <button v-if="pendingPath(side) && !comparison.sides[side].jobId" class="link" :data-comparison-restore="side" @click="restore(side)">{{ tr('撤销输入','Revert') }} · Esc</button>
    <button class="button" :data-comparison-folder="side" :disabled="comparison.busy||!!comparison.verifyJob||!!comparison.sides[side].jobId" @click="choose(side,true)"><i class="pi pi-folder"/>{{ tr('文件夹','Folder') }}</button><button class="button" :data-comparison-zip="side" :disabled="comparison.busy||!!comparison.verifyJob||!!comparison.sides[side].jobId" @click="choose(side,false)"><i class="pi pi-box"/>ZIP / ZIPX</button><button v-if="comparison.sides[side].jobId" class="link" :data-comparison-stop="side" @click="comparison.cancel(side)">停止读取</button><span class="muted">{{ comparison.sides[side].jobId?'正在读取 · '+comparison.sides[side].readCount+' 项':comparison.sides[side].source?comparison.sides[side].source!.entries.length+' 项':'' }}</span></div><div v-if="comparison.sides[side].source?.source.kind==='zip'" class="source-actions"><button class="button" :data-comparison-password="side" :disabled="comparison.busy||!!comparison.verifyJob" @click="credentialsSide=side"><i class="pi pi-key"/>来源密码</button><span class="muted">{{ comparison.sides[side].source?.source.encrypted?'包含密码内容 · '+(comparison.sides[side].password?'本次已填写':'核对或提取前填写'):'没有密码内容' }}</span></div><p v-if="comparison.sides[side].error" class="error" :data-comparison-error="side" role="status">{{ displayError(comparison.sides[side].error) }}</p></section></div>
  </details>
  <ZipEditBar v-if="comparison.packageSource" ref="packageEditor" :source-path="comparison.packageSource" directory="" @open-result="browsePackage"/>

  <template v-if="comparison.ready">
   <div class="comparison-summary-controls">
    <OptionsDisclosure class="comparison-stats" label="差异统计" icon="pi pi-chart-bar" close-on-select>
     <div class="stats"><button @click="comparison.filter='left_only'"><strong>{{ comparison.counts.left_only||0 }}</strong><span>仅左侧</span></button><button @click="comparison.filter='right_only'"><strong>{{ comparison.counts.right_only||0 }}</strong><span>仅右侧</span></button><button data-testid="comparison-changed-stat" @click="comparison.filter='changes'"><strong>{{ comparison.changedCount }}</strong><span>两侧条目变化</span></button><button data-testid="comparison-unverified-stat" @click="comparison.filter='unverified'"><strong>{{ comparison.unverifiedCount }}</strong><span>待核对 / 未完成</span></button></div>
    </OptionsDisclosure>
   <details class="content-check" :class="{ 'has-results': comparison.counts.same || comparison.counts.metadata || comparison.counts.different }" data-testid="comparison-content-panel" :open="verifyExpanded" @toggle="verifyExpanded=($event.target as HTMLDetailsElement).open"><summary class="check-summary"><i class="pi pi-check-circle"/><strong>核对实际内容</strong><span class="muted">内容相同 {{ (comparison.counts.same || 0) + (comparison.counts.metadata || 0) }}<template v-if="comparison.counts.metadata">（仅时间变化 {{ comparison.counts.metadata }}）</template> · 内容不同 {{ comparison.counts.different || 0 }}</span><i class="pi pi-chevron-down"/></summary><div class="check-body">
    <div class="check-heading"><div><HelpHint label="实际内容核对说明">读取双方同路径的完整文件内容，确认后保留结论。每次最多 2000 项。</HelpHint></div><div class="actions"><button v-if="!comparison.verifyJob" class="button" :disabled="hasPendingPath||comparison.busy||!comparison.selectedCount" data-testid="comparison-verify-selected" @click="comparison.verifySelected">核对所选未完成项</button><button v-if="!comparison.verifyJob" class="button primary" :disabled="hasPendingPath||comparison.busy" data-testid="comparison-verify-filtered" @click="comparison.verifyFiltered">核对当前筛选</button><button v-else class="button" :disabled="comparison.stopping" data-testid="comparison-verify-stop" @click="comparison.stopVerification">{{ comparison.stopping?'正在停止…':'停止核对' }}</button></div></div>
    <div class="verified-counts"><button @click="comparison.filter='same'">内容和时间相同 <strong>{{ comparison.counts.same||0 }}</strong></button><button @click="comparison.filter='different'">内容不同 <strong>{{ comparison.counts.different||0 }}</strong></button><button @click="comparison.filter='metadata'">仅时间变化 <strong>{{ comparison.counts.metadata||0 }}</strong></button><button @click="comparison.filter='unverified'">查看待核对 / 未完成项</button></div>
    <div v-if="comparison.verifyNote" class="check-progress" role="status" data-testid="comparison-content-progress"><p>{{ comparison.verifyNote }}</p><template v-if="comparison.verifyJob && comparison.verifyProgress.total"><p>{{ comparison.verifyProgress.completed }} / {{ comparison.verifyProgress.total }} 项 · 已读取 {{ libraryBytes(comparison.verifyProgress.processedBytes) }} / {{ libraryBytes(comparison.verifyProgress.totalBytes) }}</p><progress :value="comparison.verifyProgress.totalBytes?comparison.verifyProgress.processedBytes:comparison.verifyProgress.completed" :max="comparison.verifyProgress.totalBytes||comparison.verifyProgress.total||1"/><p v-if="comparison.verifyJob&&comparison.verifyProgress.path" class="muted">{{ comparison.verifyProgress.side==='left'?'左侧':comparison.verifyProgress.side==='right'?'右侧':'' }} {{ comparison.verifyProgress.path }}</p></template></div>
   </div></details></div>
   <div class="toolbar"><input ref="search" v-model="comparison.query" type="search" data-testid="comparison-search" aria-label="搜索文件名或路径" placeholder="搜索文件名或路径" @keydown.esc.stop.prevent="!$event.isComposing && (comparison.query='')"><select v-model="comparison.filter" aria-label="按对比结果筛选" data-testid="comparison-filter"><option value="all">全部条目</option><option value="changes">两侧条目变化</option><option value="unverified">待核对 / 未完成</option><option v-for="(label,kind) in comparisonLabels" :key="kind" :value="kind">{{ label }}</option></select><span class="muted">{{ comparison.filtered.length }} 项 · 每页 50 项</span></div>
   <div class="selection-bar" data-testid="comparison-selection-bar"><div><strong :title="'左侧 '+comparison.selected.left.size+' 项，右侧 '+comparison.selected.right.size+' 项'">已选 {{ comparison.selectedCount }}<span> 项</span></strong><small>左 {{ comparison.selected.left.size }} · 右 {{ comparison.selected.right.size }}</small></div><div class="actions"><button v-for="side in sides" :key="side" class="button page-pick"
      :disabled="locked||!comparison.pageSelection[side].paths.length" :data-testid="'comparison-select-'+side+'-page'"
      :aria-pressed="comparison.pageSelection[side].all ? true : comparison.pageSelection[side].count ? 'mixed' : false"
      :title="(comparison.pageSelection[side].all?'取消本页':'全选本页')+(side==='left'?'左侧':'右侧')"
      @click="comparison.togglePage(side)">{{ comparison.pageSelection[side].all?'取消':'全选' }}<span>本页</span>{{ side==='left'?'左侧':'右侧' }}</button><button class="link" :disabled="comparison.busy||!!comparison.verifyJob||!comparison.selectedCount" @click="comparison.clear">清空</button><button class="button primary" :disabled="hasPendingPath||comparison.busy||!!comparison.verifyJob||!comparison.selectedCount" data-testid="comparison-retrieve-open" @click="comparison.resetFeedback();dialog=true"><i class="pi pi-download"/>处理所选</button></div></div>
   <div class="row-list" data-testid="comparison-results"><article v-for="row in comparison.visible" :key="row.path" class="comparison-row" :data-comparison-row="row.path"><button class="row-heading" :aria-expanded="comparison.expanded===row.path" :data-comparison-expand="row.path" @click="comparison.expanded=comparison.expanded===row.path?'':row.path"><strong>{{ row.path }}</strong><span class="tag" :class="{changed:!['candidate','directory','same'].includes(row.kind),confirmed:row.kind==='same',incomplete:row.kind==='unreadable'}">{{ comparisonLabels[row.kind] }}</span><i :class="comparison.expanded===row.path?'pi pi-chevron-up':'pi pi-chevron-down'"/></button><div class="pair"><div v-for="side in sides" :key="side" class="entry" :class="{missing:!row[side]}"><label v-if="row[side]" class="entry-choice"><input type="checkbox" :checked="comparison.selected[side].has(row.path)" :disabled="locked||!row[side]!.selectable" :data-comparison-select="side+':'+row.path" :aria-label="'选择'+(side==='left'?'左侧 ':'右侧 ')+row.path" @change="comparison.toggle(side,row.path)"><i :class="row[side]!.directory?'pi pi-folder':'pi pi-file'"/><span><strong>{{ side==='left'?'左侧':'右侧' }} · {{ row[side]!.directory?tr('文件夹','Folder'):libraryBytes(row[side]!.size) }}</strong><small>{{ row[side]!.directory?(row[side]!.selectable?'空目录，可提取':'请选择下层文件'):row[side]!.modified||'未记录时间' }}</small></span></label><p v-else>{{ side==='left'?'左侧':'右侧' }}没有这一项</p></div></div><div v-if="comparison.expanded===row.path" class="row-details" :data-comparison-details="row.path"><p>{{ row.reason }}</p><button v-if="hasPair(row)" class="button mt-2" :data-comparison-verify="row.path" :disabled="locked" @click="comparison.verify([row.path],true)">{{ comparison.verdicts[row.path]?'重新核对这一项':'核对这一项' }}</button><p v-for="side in sides" v-show="row[side]" :key="side" class="muted">{{ side==='left'?'左侧':'右侧' }}：{{ comparison.sides[side].source?.source.path }}{{ comparison.sides[side].source?.source.kind==='zip'?'!/':'/' }}{{ row.path }}</p></div></article><div v-if="!comparison.visible.length" class="empty"><i class="pi pi-search"/><h3>{{ comparison.rows.length?'没有符合筛选的条目':'两侧均为空' }}</h3><button v-if="comparison.rows.length" class="button" data-testid="comparison-reset-search" @click="resetSearch">清除搜索和筛选</button></div></div>
   <footer v-if="comparison.pages>1" class="pagination"><button class="button" :disabled="comparison.page<=1" data-testid="comparison-previous" @click="changePage(-1)">上一页</button><span>{{ comparison.page }} / {{ comparison.pages }}</span><button class="button" :disabled="comparison.page>=comparison.pages" data-testid="comparison-next" @click="changePage(1)">下一页</button></footer>
  </template>
  <section v-else class="empty"><i class="pi pi-arrows-h"/><h3>先选择左右两份资料</h3><p class="muted">文件夹与 ZIP 可以自由组合。读取完成后，按相对路径对齐查看，并分别勾选需要保留的内容。</p></section>

  <Modal v-if="credentialsSide" :visible="true" :title="(credentialsSide==='left'?'左侧':'右侧')+'来源密码'" icon="pi pi-key" size="md" @update:visible="credentialsSide=undefined"><p class="muted mb-4">{{ comparison.sourceLabels[credentialsSide] }}</p><ComparisonPasswordField v-model:password="comparison.sides[credentialsSide].password" v-model:encoding="comparison.sides[credentialsSide].encoding" :test-id="'comparison-password-'+credentialsSide"/><template #footer><button class="button primary" data-testid="comparison-password-done" @click="credentialsSide=undefined">完成，继续处理</button></template></Modal>
  <ComparisonRetrievalDialog v-if="dialog" @close="dialog=false" @queue="goQueue" @source="editSource" @prepared="preparedPackage"/>
 </div>
</template>
<style scoped>
.content-check{border:1px solid var(--border-subtle);border-radius:12px;background:var(--bg-card);margin:0 0 16px;min-width:0}.check-summary{display:flex;align-items:center;gap:10px;padding:12px 16px;list-style:none;cursor:pointer;font-size:12px}.check-summary::-webkit-details-marker{display:none}.check-summary>i:first-child{color:var(--work-ink-accent, var(--dynamic-accent))}.check-summary>i:last-child{margin-left:auto;font-size:9px;color:var(--text-muted)}.check-body{padding:0 16px 16px}.check-heading{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap}.check-heading h2{font-size:13px}.verified-counts{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.verified-counts button{border:1px solid var(--border-subtle);border-radius:8px;padding:7px 10px;font-size:11px;color:var(--text-muted)}.verified-counts strong{color:var(--work-ink-accent, var(--dynamic-accent));margin-left:6px}.check-progress{font-size:11px;line-height:1.8;margin-top:12px;overflow-wrap:anywhere}.check-progress progress{display:block;width:100%;height:5px;appearance:none;border:0;border-radius:6px;overflow:hidden;background:var(--bg-input);margin:6px 0}.check-progress progress::-webkit-progress-bar{background:var(--bg-input);border-radius:6px}.check-progress progress::-webkit-progress-value{background:var(--dynamic-accent);border-radius:6px}.tag.confirmed{color: var(--work-success, #16a34a);border-color:#16a34a55}.tag.incomplete{color:#d97706}.comparison-page{height:100%;overflow:auto;padding:20px 24px;min-width:0;overflow-x:hidden}h2{font-size:14px;font-weight:900;display:flex;align-items:center;gap:10px}h2 span{display:grid;place-items:center;width:28px;height:28px;border-radius:9px;background:color-mix(in srgb,var(--dynamic-accent) 10%,transparent);color:var(--work-ink-accent, var(--dynamic-accent))}.muted{font-size:11px;line-height:1.9;color:var(--text-muted);overflow-wrap:anywhere}.button{display:inline-flex;justify-content:center;align-items:center;gap:7px;font-size:11px;border:1px solid var(--border-subtle);border-radius:10px;padding:9px 12px;background:var(--bg-input);color:var(--text-content);min-width:0}.button.primary{background:var(--dynamic-accent);color:var(--accent-ink, white)}.button:disabled,.link:disabled{opacity:.45}.link{font-size:11px;color:var(--work-ink-accent, var(--dynamic-accent))}.source-grid,.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.source-grid{padding:0 16px 16px}.source-card{padding:16px;border:1px solid var(--border-subtle);border-radius:12px;background:var(--bg-input);min-width:0}.source-title{display:flex;align-items:center;justify-content:space-between;gap:10px}.tag{font-size:clamp(12px,.68rem,17px);padding:4px 8px;border:1px solid var(--border-subtle);border-radius:20px;color:var(--text-muted);white-space:nowrap;flex-shrink:0}.tag.changed{color:#d97706;border-color:color-mix(in srgb,#d97706 30%,transparent);background:color-mix(in srgb,#d97706 5%,transparent)}.path-field{display:flex;gap:8px;min-width:0;margin-top:16px}.path-field input,.toolbar input,.toolbar select{min-width:0;border:1px solid var(--border-subtle);border-radius:10px;background:var(--bg-input);font-size:11px;padding:10px 12px;color:var(--text-content)}.path-field input{flex:1;width:0}.path-field button{flex-shrink:0}.source-actions,.actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.source-actions{margin-top:12px}.error{font-size:11px;color:#d97706;line-height:1.9;overflow-wrap:anywhere;margin-top:12px}.stats{display:flex;flex-wrap:wrap;gap:6px;padding:5px;border:1px solid var(--border-subtle);border-radius:12px;background:var(--bg-card);margin:16px 0}.stats button{display:flex;align-items:center;justify-content:center;gap:8px;flex:1;padding:10px 12px;border-radius:8px;min-width:120px}.stats button:hover{background:var(--bg-input)}.stats strong{font-size:18px;font-weight:900;color:var(--work-ink-accent, var(--dynamic-accent))}.stats span{font-size:11px;color:var(--text-muted)}.toolbar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:14px}.toolbar input{flex:1;min-width:140px}.selection-bar{position:sticky;top:0;z-index:5;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 16px;border-radius:12px;border:1px solid var(--border-subtle);background:var(--bg-card);margin-bottom:14px}.selection-bar strong{font-size:12px}.selection-bar small{display:block;font-size:10px;color:var(--text-muted);margin-top:5px}.comparison-row{border:1px solid var(--border-subtle);border-radius:14px;background:var(--bg-card);overflow:hidden;margin-bottom:12px;min-width:0}.row-heading{width:100%;display:flex;align-items:center;gap:12px;padding:14px 16px;text-align:left;min-width:0}.row-heading strong{flex:1;min-width:0;font-size:12px;overflow-wrap:anywhere}.row-heading>i{font-size:10px;color:var(--text-muted)}.pair{gap:0;border-top:1px solid var(--border-subtle)}.entry{padding:12px 16px;min-width:0}.entry+.entry{border-left:1px solid var(--border-subtle)}.entry-choice{display:flex;align-items:center;gap:12px;font-size:11px;min-width:0}.entry-choice>input{flex-shrink:0}.entry-choice>i{color:var(--work-ink-accent, var(--dynamic-accent));flex-shrink:0}.entry-choice span{min-width:0}.entry-choice strong{display:block;font-size:11px;overflow-wrap:anywhere}.entry-choice small{display:block;font-size:10px;color:var(--text-muted);margin-top:6px;overflow-wrap:anywhere}.entry.missing{display:flex;align-items:center;color:var(--text-muted);font-size:11px;background:var(--bg-input)}.row-details{border-top:1px solid var(--border-subtle);padding:12px 16px;font-size:11px;line-height:1.9;overflow-wrap:anywhere}.row-details>.muted{margin-top:6px}.pagination{display:flex;gap:18px;justify-content:center;align-items:center;font-size:11px;margin:24px 0}.empty{text-align:center;padding:55px 20px}.empty>i{font-size:32px;color:var(--work-ink-accent, var(--dynamic-accent))}.empty h3{font-size:16px;font-weight:900;margin:18px 0 10px} .source-picker{background:var(--bg-card);border:1px solid var(--border-subtle);border-radius:16px;min-width:0;margin-bottom:16px}.source-picker>summary{display:flex;align-items:center;gap:10px;padding:14px 16px;font-size:12px;cursor:pointer;list-style:none}.source-picker>summary::-webkit-details-marker{display:none}.source-picker>summary>i:first-child{color:var(--work-ink-accent, var(--dynamic-accent))}.source-picker>summary>i:last-child{margin-left:auto;color:var(--text-muted);font-size:9px}.source-picker-caption{color:var(--text-muted);font-size:11px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}.source-divider{color:var(--work-ink-accent, var(--dynamic-accent));padding:0 5px}.source-picker[open]>summary>i:last-child,.content-check[open]>.check-summary>i:last-child{transform:rotate(180deg)}.comparison-help{margin-top:20px}.empty{padding:36px 20px}
@container module (max-width:650px){.source-grid,.pair{grid-template-columns:minmax(0,1fr)}.source-grid{padding:0 12px 12px;gap:10px}.source-card{padding:12px}.entry+.entry{border-left:0;border-top:1px solid var(--border-subtle)}.stats{gap:2px}.stats button{padding:8px 5px;min-width:0}.stats strong{font-size:16px}.stats span{font-size:10px}.row-heading{padding:12px;gap:8px}.entry,.row-details{padding:12px}.selection-bar{padding:10px}.selection-bar .actions{gap:6px}.selection-bar .button{padding:7px 9px}.check-summary{flex-wrap:wrap;padding:12px}.check-body{padding:0 12px 12px}.source-picker>summary{flex-wrap:wrap}.toolbar input{min-width:120px}}
@container module (max-width:440px){.stats button{flex-basis:40%}.check-summary>.muted{order:3;width:100%}.source-picker-caption{flex-basis:100%;order:3;white-space:normal;overflow-wrap:anywhere}}
@media(max-width:800px){.comparison-page{padding:16px}.source-picker{border-radius:14px}}

.comparison-summary-controls{display:flex;align-items:flex-start;gap:10px;flex-wrap:wrap}.comparison-summary-controls>.stats{flex:1 1 330px;padding:6px;margin:0}.comparison-summary-controls>.stats>button{padding:6px 8px;gap:6px}.comparison-summary-controls>.content-check{flex:1 1 190px;margin:0}.comparison-summary-controls>.content-check[open]{flex-basis:100%}.check-summary{padding:10px}.selection-bar{padding:8px 12px;margin-bottom:10px}.selection-bar>div:first-child{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.selection-bar small{margin:0}.source-picker>summary{padding:10px 12px}.toolbar{margin-top:10px}.comparison-summary-controls .stats button span{font-size:11px}

.source-picker-caption { display:flex; align-items:center; min-width:0 }
.source-picker-caption>span { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.source-picker-caption>.source-divider { flex:none }
.page-pick[aria-pressed="true"] { border-color:var(--dynamic-accent); color:var(--work-ink-accent,var(--dynamic-accent)) }
.comparison-page .toolbar select { max-width:50% }
.comparison-page .toolbar input { font-size:13px; min-width:0 }
.comparison-page .selection-bar { z-index:4 }
.comparison-page .comparison-summary-controls:has(.comparison-stats[open]) { position:relative; z-index:6 }
@media(max-width:900px) {
  .selection-bar .page-pick span { display:none }
}
@media(max-width:740px) {
  .comparison-page .source-picker>summary { flex-wrap:nowrap; padding:5px 9px; gap:6px; min-height:32px; font-size:13px }
  .comparison-page .source-picker .source-picker-caption { order:initial; flex:1; font-size:12px }
  .comparison-page .source-picker>summary>i:first-child { display:none }
  .comparison-page .comparison-summary-controls { gap:5px }
  .comparison-page .comparison-summary-controls :is(.check-summary,.comparison-stats>summary) { font-size:13px; padding:5px 8px; gap:6px; min-height:32px }
  .comparison-page .content-check:not([open]) .check-summary .muted { font-size:12px; line-height:1.3 }
  .comparison-page .toolbar { margin:6px 0 }
  .comparison-page .toolbar :is(input,select) { padding:5px 7px; min-height:32px; font-size:12px }
  .comparison-page .toolbar select { max-width:41% }
  .comparison-page .selection-bar { padding:3px 0; border-width:0 0 1px; border-radius:0; margin:0; background:var(--work-surface) }
  .selection-bar>div:first-child small,.selection-bar strong span,.selection-bar .primary i { display:none }
  .comparison-page .selection-bar :is(.button,.link) { min-height:30px; padding:5px 6px; font-size:12px }
  .comparison-page .comparison-row .row-heading { padding:5px 2px; gap:6px }
  .comparison-page .row-heading .tag { font-size:12px; padding:2px 6px }
  .comparison-page .row-heading strong { font-size:13px }
  .comparison-page .comparison-row .entry-choice { line-height:1.25 }
  .comparison-page .comparison-row .pair { grid-template-columns:repeat(2,minmax(0,1fr)) }
  .comparison-page .comparison-row .entry { padding:4px; border-top:none }
  .comparison-page .entry-choice { gap:6px }
  .comparison-page .entry-choice strong { font-size:12px }
  .comparison-page .entry-choice small { font-size:11px; margin-top:2px }
  .comparison-page .entry-choice>i { display:none }
  .comparison-page .comparison-row { margin-bottom:2px }
  .comparison-page .empty { padding:15px 6px }
  .comparison-page .empty h3 { font-size:14px; margin:5px 0 }
}
</style>
