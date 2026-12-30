<script setup lang="ts">
import {computed,onMounted,onUnmounted,ref} from 'vue'
import {invoke} from '@tauri-apps/api/tauri'
import {listen} from '@tauri-apps/api/event'
import {open} from '@tauri-apps/api/dialog'
import Modal from '@/components/ui/Modal.vue'
import HelpHint from '@/components/ui/HelpHint.vue'
import ResultActions from '@/components/tasks/ResultActions.vue'
import {parentDirectory} from '@/utils/resultLocation'
import {archiveInspectionMessageForDisplay} from '@/utils/taskFailure'
import type {ZipPasswordEncoding} from '@/types/zipPassword'
import { useTaskStore } from '@/stores/task'
import type {TaskHistoryRecord} from '@/types/taskHistory'
import {recoveryTimeDescription,type LzopRecoveryReport,type LzopRecoveryOutcome,type LzopRecoveryEntry} from '@/types/lzopRecovery'
const props=defineProps<{path:string;encoding?:ZipPasswordEncoding;initial?:LzopRecoveryReport;originTaskId?:string}>()
const emit=defineEmits<{close:[]}>()
const report=ref<LzopRecoveryReport|undefined>(props.initial),result=ref<LzopRecoveryOutcome>(),selected=ref(new Set<number>(props.initial?.entries.map(e=>e.id)||[]))
const query=ref(''),page=ref(0),output=ref(parentDirectory(props.path)),busy=ref(false),cancelling=ref(false),error=ref(''),operation=ref(''),phase=ref('checking'),bytes=ref(0),total=ref(0)
const taskStore = useTaskStore()
const historySaving = ref(false)
const history=ref<TaskHistoryRecord>(),historyError=ref('')
let unlisten:(()=>void)|undefined;let disposed=false
const filtered=computed(()=>report.value?.entries.filter(e=>e.name.toLowerCase().includes(query.value.trim().toLowerCase()))||[])
const pages=computed(()=>Math.max(1,Math.ceil(filtered.value.length/50)))
const visibleEntries=computed(()=>filtered.value.slice(Math.min(page.value,pages.value-1)*50,(Math.min(page.value,pages.value-1)+1)*50))
const filename=computed(()=>props.path.split(/[\\/]/).pop())
const family=computed(()=>report.value?.format||( /\.tar\.lzo(?:\.\d+)?$/i.test(props.path)?'TAR.LZO':'LZOP'))
const fileCount=computed(()=>report.value?.entries.filter(e=>!e.isDirectory).length||0)
const dirCount=computed(()=>report.value?.entries.filter(e=>e.isDirectory).length||0)
const readable=(s:string)=>archiveInspectionMessageForDisplay(s)
const originalTime=(entry:LzopRecoveryEntry)=>{if(!entry.modifiedTime)return '';const time=entry.modifiedTime;const date=new Date(time.seconds*1000);if(!Number.isFinite(date.getTime()))return '';return date.toISOString().replace('T',' ').replace(/\.\d{3}Z$/,`${time.nanoseconds?'.'+String(time.nanoseconds).padStart(9,'0').replace(/0+$/,''):''} UTC`)}
const leafName=(name:string)=>name.split('/').pop()||name
const parentName=(name:string)=>name.includes('/')?name.slice(0,name.lastIndexOf('/')):''
function toggle(id:number){const next=new Set(selected.value),entry=report.value?.entries.find(e=>e.id===id),remove=next.has(id);const affected=entry?.isDirectory?report.value!.entries.filter(e=>e.id===id||e.name.startsWith(`${entry.name}/`)):[{id}];for(const e of affected)remove?next.delete(e.id):next.add(e.id);selected.value=next}
function toggleAll(){const next=new Set(selected.value);const all=filtered.value.every(e=>next.has(e.id));for(const e of filtered.value)all?next.delete(e.id):next.add(e.id);selected.value=next}
function begin(){operation.value=`lzop-recovery-${crypto.randomUUID()}`;busy.value=true;cancelling.value=false;error.value='';bytes.value=total.value=0;phase.value='checking'}
async function scan(){begin();try{report.value=await invoke<LzopRecoveryReport>('scan_lzop_recovery',{operationId:operation.value,filePath:props.path,zipPasswordEncoding:props.encoding||null});selected.value=new Set(report.value.entries.map(e=>e.id));page.value=0}catch(e){if(!/cancel|已取消/i.test(String(e)))error.value=readable(String(e))}finally{busy.value=false;operation.value=''}}
async function chooseOutput(){const queued=import.meta.env.VITE_DESKTOP_E2E==='1'?window.__LONG_DECOMPRESS_DESKTOP_E2E__?.takeDesktopDialogSelection():undefined;const dir=queued===undefined?await open({directory:true,multiple:false,title:'选择部分提取保存目录'}):queued;if(typeof dir==='string')output.value=dir}
async function saveHistory() {
  if (!history.value || historySaving.value) return
  historySaving.value = true
  try {
    await taskStore.saveHistoryRecord(history.value)
    historyError.value = ''
  } catch {
    historyError.value = result.value ? '历史记录未能保存，提取结果仍保留。' : '历史记录未能保存。'
  } finally {
    historySaving.value = false
  }
}
async function recover(){if(!report.value||!selected.value.size||!output.value.trim()||busy.value||historySaving.value)return;const checked=report.value;begin();const started=new Date()
 let status:TaskHistoryRecord['status']='completed',failure=''
 try{result.value=await invoke<LzopRecoveryOutcome>('recover_lzop_members',{operationId:operation.value,filePath:props.path,outputDirectory:output.value.trim(),revision:checked.revision,selected:[...selected.value],zipPasswordEncoding:props.encoding||null})}
 catch(e){failure=readable(String(e));status=/cancel|已取消/i.test(failure)?'cancelled':'failed';error.value=status==='cancelled'?'已停止提取，本次暂存已清理。':failure}
 finally{const end=new Date();history.value={id:operation.value,name:`${family.value} 部分提取 · ${filename.value}`,taskType:'decompression',workloadKind:'archive',status,sourcePaths:[props.path],outputPath:result.value?.outputDirectory||output.value.trim(),format:family.value,retryOfTaskId:props.originTaskId||null,startedAt:started.toISOString(),completedAt:end.toISOString(),durationMs:end.getTime()-started.getTime(),processedBytes:result.value?.recoveredBytes||0,totalBytes:result.value?.recoveredBytes||0,errorMessage:failure||null,executionConfig:{schemaVersion:1,kind:'archive-recovery',outputDirectory:result.value?.outputDirectory||output.value.trim(),recoveredFiles:result.value?.recoveredFiles||0,...(result.value?.recoveredDirectories?{recoveredDirectories:result.value.recoveredDirectories}:{}),stopReason:checked.stopReason,revision:checked.revision,...(result.value?.timePreservation?{timePreservation:result.value.timePreservation}:{})},logs:[{timestamp:end.toISOString(),severity:status==='completed'?'warning':'info',message:result.value?`部分提取 ${result.value.recoveredFiles} 个完整文件${result.value.recoveredDirectories?`、${result.value.recoveredDirectories} 个目录`:''}，后续内容未确认。${checked.stopReason}`:failure}]};await saveHistory();busy.value=false;operation.value=''}
}
async function cancel(){if(!operation.value||cancelling.value)return;cancelling.value=true;try{await invoke('cancel_zip_repair',{repairId:operation.value})}catch{} }
onMounted(async()=>{const stop=await listen<{operationId:string;phase:string;bytes:number;total:number}>('lzop-recovery-progress',e=>{if(e.payload.operationId===operation.value){phase.value=e.payload.phase;bytes.value=e.payload.bytes;total.value=e.payload.total}});if(disposed){stop();return}unlisten=stop;if(!report.value)await scan()})
onUnmounted(()=>{disposed=true;unlisten?.();if(operation.value)void cancel()})
</script>
<template>
 <Modal :visible="true" :title="`${family} 部分提取`" icon="pi pi-folder-open" size="lg" :show-close-button="!busy" :close-on-backdrop="!busy" :close-on-escape="!busy" @close="emit('close')">
  <div class="lzop-recovery" data-testid="lzop-recovery-dialog">
   <div class="source-line"><i class="pi pi-box"/><strong :title="path">{{filename}}</strong><HelpHint :label="`${family} 部分提取范围`"><template v-if="family==='TAR.LZO'">只提取落在外层已校验数据块内、文件头、内容及填充均完整的 TAR 条目。指向前面已确认文件的硬链接可提取为独立文件，目标无需一并选中；普通头、局部 PAX 和 GNU 长目标名可用，链接链条暂不支持。支持旧 GNU 和 PAX 0.0 / 0.1 / 1.0 稀疏条目；完整大小包含空洞，包内数据是实际存储内容。提取稀疏文件时，保存位置须支持稀疏文件。首个缺卷、损坏或暂不支持的条目处停止，不跳过缺口。勾选目录同时选择其下已确认的条目，空目录也能提取。结果另存，原件保留。</template><template v-else>只提取从首卷起连续存在、完整结束且通过内容校验的成员。第一个损坏、截断或无校验成员处停止，后续清单未知；格式没有总成员数或总卷数。结果单独保存，原件保留。</template></HelpHint></div>
   <template v-if="result">
    <div class="partial-result" data-testid="lzop-recovery-result"><strong>已提取 {{result.recoveredFiles}} 个文件<template v-if="result.recoveredDirectories">、{{result.recoveredDirectories}} 个目录</template></strong><span>后续内容未确认</span></div>
    <ResultActions :path="result.outputDirectory" directory show-path />
    <details data-testid="recovery-time-details"><summary>查看已提取文件与时间</summary><p v-if="result.timePreservation&&(result.recoveredFiles||result.recoveredDirectories)" data-testid="recovery-time-summary">{{recoveryTimeDescription(result.timePreservation)}}</p><ul class="recovery-list"><li v-for="entry in result.entries" :key="entry.id"><span>{{entry.name}}</span><small v-if="entry.storedBytes!==undefined">稀疏文件 · 完整大小 {{entry.bytes.toLocaleString()}} B · 包内数据 {{entry.storedBytes.toLocaleString()}} B</small><small v-if="entry.linkTarget">内容来源：{{entry.linkTarget}}</small><small v-if="originalTime(entry)">原修改时间：{{originalTime(entry)}}</small><small v-if="entry.timeWarning" class="text-amber-600">{{entry.timeWarning}}</small></li></ul></details>
   </template>
   <template v-else-if="report">
    <div class="scope-line"><strong data-testid="lzop-recovery-count">{{fileCount}} 个完整文件<template v-if="dirCount"> · {{dirCount}} 个目录</template>可提取</strong><button class="recovery-button" :disabled="busy" data-testid="lzop-recovery-recheck" @click="scan">重新检查</button></div>
    <details class="stop-detail"><summary>查看停止原因<small v-if="report.ignoredVolumes"> · 后续 {{report.ignoredVolumes}} 卷未拼接</small></summary><p>{{readable(report.stopReason)}}</p><p v-if="report.stoppedMember">停止于：{{report.stoppedMember}}</p><p>{{family==='TAR.LZO'?'TAR 内部位置':'来源位置'}}：{{report.stoppedOffset}} 字节；后续清单未知。</p></details>
    <div v-if="report.entries.length&&!report.complete" class="members" data-testid="lzop-recovery-members">
     <div class="members-toolbar"><input v-model="query" class="recovery-input" placeholder="筛选文件名" aria-label="筛选可提取文件" @input="page=0"/><button class="recovery-button" :disabled="busy" @click="toggleAll">{{filtered.length&&filtered.every(e=>selected.has(e.id))?'取消所列':'选择所列'}}</button></div>
     <div class="member-list custom-scrollbar"><label v-for="entry in visibleEntries" :key="entry.id" class="member" :data-recovery-member="entry.id"><input type="checkbox" :checked="selected.has(entry.id)" :disabled="busy" @change="toggle(entry.id)"/><i :class="entry.isDirectory?'pi pi-folder':'pi pi-file'" aria-hidden="true"/><span class="member-copy" :title="entry.name"><strong>{{leafName(entry.name)}}</strong><small v-if="parentName(entry.name)">{{parentName(entry.name)}}</small><small v-if="entry.linkTarget" :title="entry.linkTarget">链接内容 · {{leafName(entry.linkTarget)}}</small><small v-if="entry.storedBytes!==undefined">稀疏文件 · 包内数据 {{entry.storedBytes.toLocaleString()}} B</small></span><small>{{entry.isDirectory?'目录':`${entry.bytes.toLocaleString()} B`}}</small></label></div>
     <div class="members-footer"><span>已选 {{selected.size}} 项</span><template v-if="pages>1"><button class="recovery-button" :disabled="page<=0||busy" @click="page--">上一页</button><span>{{page+1}} / {{pages}}</span><button class="recovery-button" :disabled="page>=pages-1||busy" @click="page++">下一页</button></template></div>
    </div>
    <p v-else class="empty-message">{{report.complete?'现有内容完整，请返回正常解压。':'没有可确认完好的完整条目，请补齐原包后重试。'}}</p>
    <label v-if="report.entries.length&&!report.complete" class="destination">保存到<HelpHint label="部分提取保存位置">在此目录中新建文件夹，所选文件直接保存其中。同名旧文件不会被覆盖。</HelpHint><div><input v-model="output" :disabled="busy" class="recovery-input" data-testid="lzop-recovery-output"/><button class="recovery-button" :disabled="busy" aria-label="选择部分提取目录" @click="chooseOutput"><i class="pi pi-folder-open"/></button></div></label>
   </template>
   <div v-if="busy" class="recovery-progress" data-testid="lzop-recovery-progress"><span>{{phase==='checking'?'正在核对可提取内容…':'正在提取所选文件…'}}</span><progress :value="total?bytes:undefined" :max="total||1"/><small v-if="total">{{Math.min(100,Math.round(bytes/total*100))}}%</small></div>
   <p v-if="error" role="alert" data-testid="lzop-recovery-error" class="text-red-500">{{error}}</p>
   <p v-if="historyError" class="text-amber-600">{{historyError}} <button class="text-primary" data-testid="lzop-recovery-save-history" :disabled="historySaving" @click="saveHistory">{{ historySaving ? '正在保存…' : '重试保存记录' }}</button></p>
  </div>
  <template #footer><button class="recovery-button" :disabled="busy" @click="emit('close')">关闭</button><button v-if="busy" class="recovery-button" :disabled="cancelling" data-testid="lzop-recovery-cancel" @click="cancel">{{cancelling?'正在停止…':'停止'}}</button><button v-else-if="!result" class="recovery-button primary" :disabled="historySaving||!report||report.complete||!selected.size||!output.trim()" data-testid="lzop-recovery-confirm" @click="recover">提取所选{{selected.size?`（${selected.size}）`:''}}</button></template>
 </Modal>
</template>
<style scoped>
.lzop-recovery{display:grid;gap:.85rem;min-width:0;font-size:.75rem}.source-line,.scope-line,.members-toolbar,.members-footer{display:flex;align-items:center;gap:.6rem;min-width:0}.source-line>strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.source-line>i{color:var(--dynamic-accent)}.scope-line{justify-content:space-between}.recovery-button{flex-shrink:0;border:1px solid var(--border-subtle);border-radius:.65rem;background:var(--bg-input);color:var(--text-content);font-size:.75rem;font-weight:700;padding:.55rem .75rem}.recovery-button.primary{background:var(--dynamic-accent);border-color:transparent;color:var(--accent-ink, white)}.recovery-button:disabled{opacity:.4;cursor:default}.recovery-input{width:100%;min-width:0;padding:.6rem .7rem;border:1px solid var(--border-subtle);border-radius:.65rem;background:var(--bg-input);color:var(--text-content)}.recovery-input:focus-visible,button:focus-visible{outline:2px solid var(--dynamic-accent);outline-offset:2px}.stop-detail{border:1px solid var(--border-subtle);border-radius:.7rem;padding:.65rem .8rem;color:var(--text-muted)}summary{cursor:pointer;color:var(--dynamic-accent);font-weight:700}details p{margin-top:.5rem;overflow-wrap:anywhere}details small{font-size:inherit}.members{border:1px solid var(--border-subtle);border-radius:.8rem;overflow:hidden;min-width:0}.members-toolbar,.members-footer{padding:.55rem .65rem;background:var(--bg-input)}.members-footer>span:first-child{margin-right:auto}.member-list{max-height:14rem;overflow:auto}.member{display:flex;align-items:center;gap:.65rem;padding:.65rem .8rem;border-top:1px solid var(--border-subtle);cursor:pointer;min-width:0}.member>span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;color:var(--text-content)}.member small{flex-shrink:0;color:var(--text-muted)}.destination{display:flex;flex-wrap:wrap;align-items:center;gap:.5rem;color:var(--text-muted)}.destination>div{display:flex;gap:.5rem;flex-basis:100%;min-width:0}.recovery-progress{display:flex;align-items:center;gap:.5rem;flex-wrap:wrap;color:var(--dynamic-accent)}progress{width:100%;accent-color:var(--dynamic-accent)}.partial-result{display:flex;flex-wrap:wrap;gap:.5rem;padding:.8rem;border:1px solid #d9770640;border-radius:.8rem;background:#d977060b;color:#b45309}.partial-result>span{margin-left:auto}.recovery-list{max-height:14rem;overflow:auto;line-height:1.8;padding:.6rem;overflow-wrap:anywhere}.empty-message{color:var(--text-muted)}.recovery-list li{display:grid;gap:2px;padding:.35rem 0;border-bottom:1px solid var(--border-subtle)}.recovery-list small{font-size:11px;color:var(--text-muted)}.recovery-list small.text-amber-600{color:#b45309}
</style>

<style scoped>
.member-copy{display:grid;gap:2px;min-width:0;flex:1}.member-copy>strong,.member-copy>small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}.member-copy>strong{font-size:inherit;font-weight:700;color:var(--text-content)}.member-copy>small{font-size:10px;color:var(--text-muted);font-weight:400}
</style>
