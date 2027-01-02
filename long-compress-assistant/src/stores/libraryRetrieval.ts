import { changedPolicy, queueNotice, sameDestination, sameFiles, type PolicyChange } from '@/utils/retrievalQueue'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { invoke } from '@tauri-apps/api/tauri'
import { useArchiveLibraryStore } from './archiveLibrary'
import { useTaskStore } from './task'
import { isZipPasswordEncoding } from '@/types/zipPassword'
import { libraryHitKey, type LibraryHit, type LibrarySource } from '@/types/archiveLibrary'

export interface RetrievalOptions { outputDirectory:string; keepStructure:boolean; separateSources:boolean; conflictPolicy:'rename'|'skip' }
export const useLibraryRetrievalStore = defineStore('libraryRetrieval', () => {
  const library=useArchiveLibraryStore(),tasks=useTaskStore()
  const selected=ref<Record<string,LibraryHit>>({}),busy=ref(false),error=ref(''),notice=ref('')
  const issues=ref<Record<string,string>>({}), admitted=ref(0)
  const options=ref<RetrievalOptions>({outputDirectory:'',keepStructure:true,separateSources:true,conflictPolicy:'rename'})
  const items=computed(()=>Object.values(selected.value))
  const groups = computed(() => {
    const grouped = new Map<string, LibraryHit[]>()
    for (const hit of items.value) {
      const existing = grouped.get(hit.sourceId)
      if (existing) existing.push(hit)
      else grouped.set(hit.sourceId, [hit])
    }
    const sources = new Map(library.sources.map(row => [row.id, row]))
    return [...grouped].map(([id, hits]) => {
      const source = sources.get(id)
      const name = source?.name || hits[0].sourceName
      const path = source?.path || hits[0].sourcePath
      return { id, name, path, label: library.sourceLabel(path, name), hits }
    })
  })
  function selectionChanged(removing = false) {
    changes.value = {}
    error.value = ''
    if (removing) {
      notice.value = queueNotice(admitted.value, already.value, revised.value, items.value.length)
      if (!admitted.value && !already.value && !revised.value) notice.value = ''
      return
    }
    notice.value = ''
    admitted.value = revised.value = already.value = 0
  }
  function removeSource(id: string) {
    if (busy.value) return
    for (const hit of items.value) {
      if (hit.sourceId === id) delete selected.value[libraryHitKey(hit)]
    }
    delete issues.value[id]
    selectionChanged(true)
  }
  const has=(hit:LibraryHit)=>!!selected.value[libraryHitKey(hit)]
  function toggle(hit:LibraryHit) {
    if(busy.value)return
    const key=libraryHitKey(hit)
    if (selected.value[key]) {
      delete selected.value[key]
      if (!items.value.some(row => row.sourceId === hit.sourceId)) delete issues.value[hit.sourceId]
      selectionChanged(true)
      return
    }
    if(items.value.length>=2000){error.value='每批最多选择 2000 个文件，请先提取这批再继续';return}
    selectionChanged()
    selected.value[key]={...hit,revision:hit.revision||library.sources.find(row=>row.id===hit.sourceId)?.revision||''}
  }
  function clear() {
    if (busy.value) return
    selected.value = {}
    issues.value = {}
    selectionChanged()
  }
  function togglePage(hits:LibraryHit[]){const all=hits.every(has);for(const hit of hits)if(all||!has(hit))toggle(hit)}
  async function checkGroup(group:typeof groups.value[number]):Promise<LibrarySource>{
    const revisions=new Set(group.hits.map(hit=>hit.revision))
    if(revisions.size!==1)throw Error('此来源含不同索引的选择，请清除此来源后重新勾选')
    const source=await invoke<LibrarySource>('library_selection',{sourceId:group.id,revision:group.hits[0].revision||'',paths:group.hits.map(hit=>hit.path)})
    library.sources=library.sources.map(row=>row.id===source.id?source:row)
    if(source.encrypted&&!library.credentials[source.id]?.password)throw Error('需要来源密码，请填写或从保险箱选择后继续')
    return source
  }
  async function inspect(){
    if(busy.value)return
    busy.value=true;issues.value={};error.value=''
    try {for(const group of groups.value){try{await checkGroup(group)}catch(reason){issues.value[group.id]=String(reason).replace(/^Error:\s*/,'')}}}
    finally{busy.value=false}
  }
  const changes = ref<Record<string, PolicyChange>>({})
  const already = ref(0), revised = ref(0)
  async function queue(decision?: {key:string; update:boolean}){
    if(busy.value||!items.value.length)return
    if(!options.value.outputDirectory.trim()){error.value='请先选择保存位置';return}
    busy.value=true;error.value='';issues.value={};admitted.value=0;already.value=0;changes.value={};revised.value=0
    try {
      for(const group of [...groups.value]){
        try {
          const source=await checkGroup(group)
          const revision=group.hits[0].revision||'',paths=group.hits.map(hit=>hit.path)
          if(JSON.stringify(paths).length>60000)throw Error('这些文件路径过长，请减少所选文件后分批提取')
          const credential=library.credentials[source.id],encoding=credential?.encoding||(isZipPasswordEncoding(source.sourceEncoding)?source.sourceEncoding:undefined)
          const folder=source.name.replace(/\.[^.]+$/,'').replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/[. ]+$/,'').slice(0,80)||'资料'
          const output=options.value.separateSources?options.value.outputDirectory.replace(/[\\/]+$/,'')+'/'+folder+'-'+source.id.slice(0,8):options.value.outputDirectory
          const duplicate = tasks.tasks.find(task => task.status === 'pending' && task.librarySourceId === source.id
            && task.libraryRevision === revision && sameDestination(task.outputPath, output)
            && sameFiles(task.selectedEntries, paths) && task.zipPasswordEncoding === encoding)
          if (duplicate) {
            const change = changedPolicy(duplicate.id, output, {
              keepStructure:duplicate.libraryKeepStructure ?? true, conflictPolicy:duplicate.libraryConflictPolicy ?? 'rename',
            }, options.value, paths)
            if (change && change.key !== decision?.key) { changes.value[group.id] = change; continue }
            if (change && decision?.update) {
              duplicate.libraryKeepStructure = options.value.keepStructure
              duplicate.libraryConflictPolicy = options.value.conflictPolicy
              revised.value++
            } else already.value++
          } else {
            tasks.addTask({id:crypto.randomUUID(),name:`${group.label} · 所选 ${paths.length} 个文件`,type:'decompression',sourceFiles:[source.path],format:source.format,outputPath:output,configurationMode:'individual',extractToSubfolder:false,recycleSourceAfterExtract:false,selectedEntries:paths,librarySourceId:source.id,libraryRevision:revision,libraryKeepStructure:options.value.keepStructure,libraryConflictPolicy:options.value.conflictPolicy,password:credential?.password,zipPasswordEncoding:encoding,draftPasswordRequired:source.encrypted&&!credential?.password})
            admitted.value++
          }
          for (const hit of group.hits) delete selected.value[libraryHitKey(hit)]
        } catch(reason){issues.value[group.id]=String(reason).replace(/^Error:\s*/,'')}
      }
      notice.value = queueNotice(admitted.value, already.value, revised.value, items.value.length)
    }finally{busy.value=false}
  }
  return{changes,already,revised,selected,busy,error,notice,issues,admitted,options,items,groups,has,toggle,togglePage,removeSource,clear,inspect,queue}
})
