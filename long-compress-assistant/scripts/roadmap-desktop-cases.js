// This module is included only by the isolated desktop test build.
import { watch } from 'vue'
import { createDefaultImageSettings, createImageCompressionRequest } from '@/utils/imageCompressionWorkspace'
import { invoke } from '@tauri-apps/api/tauri'
import { appWindow } from '@tauri-apps/api/window'
import { listen } from '@tauri-apps/api/event'
import router from '@/router'
import { usePendingDraftStore } from '@/stores/pendingDrafts'
import { useArchiveConversionStore } from '@/stores/archiveConversion'
import { useCompressionStore } from '@/stores/compression'
import { useAppStore } from '@/stores/app'
import { usePasswordStore } from '@/stores/password'
import { useWaitingVolumes } from '@/stores/waitingVolumes'
import { useTaskStore } from '@/stores/task'
import { useWorkflowAutomationStore } from '@/stores/workflowAutomation'
import { useWorkflowStore } from '@/stores/workflows'
import { workflowTemplate } from '@/utils/workflow'
import { useZipEditStore } from '@/stores/zipEdit'
import { useImageCompressionBatch } from '@/composables/useImageCompressionBatch'
import { useTauriCommands } from '@/composables/useTauriCommands'
import { detectArchiveGroup } from '@/utils/archiveSource'
import { identifyArchive, linkedEntryId, linkArchive } from '@/utils/linkedArchive'
import { activateBackup, backupFolder, backupStatus, stopBackup, writeBackup, reviewBackup } from '@/utils/vaultBackup'

function check(ok, reason) { if (!ok) throw Error(reason) }
const wait = ms => new Promise(resolve => setTimeout(resolve,ms))
const key = () => crypto.randomUUID()
const hash = path => invoke('calculate_checksum',{path,algorithm:'sha256'})
function until(find, message) {
  return new Promise((resolve,reject)=>{
    const observer = new MutationObserver(probe)
    const timeout=setTimeout(()=>{ observer.disconnect(); reject(Error(message)) },20000)
    function probe() {
      const found=find()
      if (!found) return
      observer.disconnect()
      clearTimeout(timeout)
      resolve(found)
    }
    observer.observe(document.body,{subtree:true,childList:true,attributes:true,characterData:true})
    probe()
  })
}

export async function runChecks({profileVolumes, dir, secret, token, selected, volumes, launchFiles, previewStress, previewRows, hash: expected}) {
  const fixture = (...parts) => [dir,...parts].join('\\')
  const report = async (step, fields) => {
    const res = await fetch('/'+token, {method:'POST', body:JSON.stringify({step, ...fields})})
    check(res.ok, 'Invalid test environment')
    return res.json()
  }
  let quitThroughTray = false
  const run = async (step, body) => {
    if (selected.length && !selected.includes(step)) return
    try { await body(); await report(step,{ok:true}) }
    catch (e) { await report(step,{ok:false,error:String(e).replaceAll(secret,'[sample]')}) }
  }
  try {
    for(let i=0; i<35 && !window.__LONG_DECOMPRESS_DESKTOP_E2E__; i++) await wait(120)
    const bridge = window.__LONG_DECOMPRESS_DESKTOP_E2E__
    check(bridge && !await bridge.isWindowVisible(),'Expected hidden test window')
    await bridge.desktopBehaviorState()
    const stage=await report('init')
    if (selected.includes('tray-wake')) {
      await run('tray-wake', async () => {
        const fixtureZip = fixture('唤醒', '样本.zip')
        const frames = []
        const hide = async () => {
          await bridge.hideWindow(fixture('tray-marker.txt'))
          check(!await bridge.isWindowVisible(), 'Main window was not hidden')
        }
        const restore = async action => {
          const frame = new Promise(resolve => {
            function visible() {
              if (document.hidden) return
              document.removeEventListener('visibilitychange',visible)
              requestAnimationFrame(()=>resolve(Date.now()))
            }
            document.addEventListener('visibilitychange',visible)
          })
          const start = await report('tray-activate',{action})
          check(start, 'Host did not confirm suspension before '+action)
          const shown = await Promise.race([frame,wait(3000).then(()=>0)])
          check(shown && await bridge.isWindowVisible(), 'Failed to restore '+action)
          check(await hash(fixture('资料.bin'))===expected,'First operation failed after '+action)
          frames.push({action,frameMs:shown-start,readMs:Date.now()-start})
        }
        await restore('baseline')
        for (const action of ['restore','baseline','restore']) {
          await hide()
          await restore(action)
        }
        // Leave a real schedule and then a real watch enabled beyond the
        // shortened E2E idle delay. The host clock stays live during suspend.
        const automation = useWorkflowAutomationStore()
        const plan = await invoke('workflow_save_plan',{plan:workflowTemplate('repack')})
        const due = new Date(Date.now()+3600000)
        const two = n=>String(n).padStart(2,'0')
        const schedule = {id:key(),name:'稍后执行',planId:plan.id,paths:[fixture('内层.zip')],
          outputDirectory:fixture('交付'),kind:'once',weekdays:[],busyPolicy:'queue',enabled:true,
          time:two(due.getHours())+':'+two(due.getMinutes()),
          date:[due.getFullYear(),two(due.getMonth()+1),two(due.getDate())].join('-')}
        check(await automation.saveSchedule(schedule),automation.error)
        await hide()
        check(automation.needsPolling && await report('tray-guard',{reason:'schedule'}),'Slept during scheduled wait')
        const rule={id:key(),name:'监控目录',planId:plan.id,root:fixture('休眠监控'),outputDirectory:fixture('交付'),
          mode:'files',extensions:'zip',recursive:true,settleSeconds:3,enabled:true,includeExisting:true}
        check(await automation.saveRule(rule),automation.error)
        check(await automation.scheduleAction(schedule.id,'delete'),automation.error)
        check(automation.needsPolling && await report('tray-guard',{reason:'watch'}),'Slept with active watcher')
        await automation.removeRule(rule.id)
        check(!automation.needsPolling,'Polling still active')
        await restore('open')
        const app = useAppStore()
        await until(()=>document.querySelector('[data-testid="archive-open-dialog"]'),'Open request lost')
        check(app.pendingArchiveOpenFiles.length===1 && app.pendingArchiveOpenFiles[0]===fixture('内层.zip'),'Unexpected system-open input')
        app.pendingArchiveOpenFiles=[]
        await wait(350)
        await hide()
        await restore('extract')
        const tasks=useTaskStore()
        const jobs=()=>tasks.tasks.filter(task=>task.sourceFiles.includes(fixtureZip))
        for(let i=0;i<100 && jobs()[0]?.status!=='completed';i++) await wait(120)
        check(jobs().length===1 && jobs()[0].status==='completed','Expected one completed extraction: '+jobs()[0]?.status)
        check(await hash(fixture('唤醒','资料.bin'))===expected,'Extracted data changed')
        check(!app.pendingArchiveOpenFiles.length,'Open was delivered twice')
        await report('tray-metrics',{frames})
        await hide()
        quitThroughTray = true
      })
      return
    }
    if(selected.includes('queue-idle')){
      await run('queue-idle',async()=>{
        const automation=useWorkflowAutomationStore()
        await automation.initialize()
        const plan=await invoke('workflow_save_plan',{plan:workflowTemplate('repack')})
        await report('queue-seed',{plan})
        const rule={id:key(),name:'监控',planId:plan.id,root:fixture('空闲监控'),outputDirectory:fixture('交付'),
          mode:'files',extensions:'zip',recursive:true,settleSeconds:3,enabled:true,includeExisting:true}
        check(await automation.saveRule(rule),automation.error)
        await wait(8500)
        check(automation.items.length===500,'History was not loaded')
        let polls=0, deliveries=0
        const stop=watch(()=>automation.polling,v=>{if(v)polls++},{flush:'sync'})
        const stopItems=watch(()=>automation.items,()=>{deliveries++},{flush:'sync'})
        try{
          await report('memory',{stage:'queue-idle-start'})
          await wait(66000)
          await report('memory',{stage:'queue-idle-end',polls,deliveries})
          check(polls>=2 && polls<=4 && deliveries===polls,'Quiet directory checks: '+polls+' / '+deliveries)
        }finally{stop();stopItems()}
        await report('queue-wake')
        for(let i=0;i<60 && !automation.items.some(item=>item.ruleId===rule.id && item.state==='completed');i++)await wait(250)
        const jobs=automation.items.filter(item=>item.ruleId===rule.id)
        check(jobs.length===1 && jobs[0].state==='completed','Missing or repeated delivery '+automation.error)
        check(useWorkflowStore().runs.length===1,'Run count changed')
        check(await hash(useWorkflowStore().runs[0].steps[0].outputs[0].path+'\\资料.zip')===await hash(fixture('资料.zip')),'Bad output')
        await automation.removeRule(rule.id)
        check(!automation.needsPolling && !await bridge.isWindowVisible(),'Watcher kept running')
      })
      return
    }
    if (selected.some(name=>['idle','cpu','once-idle','password-idle','scheduled-wait'].includes(name))) {
      await run(selected[0],async()=>{
        const sample=stage=>report('memory',{stage,visibility:document.visibilityState,
          animations:document.getAnimations().filter(a=>a.playState==='running' && a.effect?.getTiming().iterations===Infinity).map(a=>a.animationName)})
        const needsPassword=selected.includes('password-idle')
        const future = selected.includes('scheduled-wait')
        if (future || selected.includes('once-idle') || needsPassword) {
          const automation=useWorkflowAutomationStore()
          await automation.initialize()
          check(await automation.pause(true),automation.error)
          const proposed=workflowTemplate('repack')
          if (needsPassword) proposed.steps[1].passwordRequired=true
          const plan=await invoke('workflow_save_plan',{plan:proposed})
          // Allow enough time to save the schedule even just before a minute boundary.
          const due=new Date(Math.ceil((Date.now()+(future ? 54000 : 10000))/60000)*60000)
          const two=n=>String(n).padStart(2,'0')
          const schedule={id:key(),name:'一次性计划',planId:plan.id,paths:[fixture('内层.zip')],
            outputDirectory:fixture('交付'),kind:'once',weekdays:[],busyPolicy:'queue',enabled:true,
            time:two(due.getHours())+':'+two(due.getMinutes()),
            date:[due.getFullYear(),two(due.getMonth()+1),two(due.getDate())].join('-')}
          check(await automation.saveSchedule(schedule),automation.error)
          if (future) {
            let calls = 0
            const stop = watch(() => automation.polling, value => { if (value) calls++ }, { flush:'sync' })
            try {
              await wait(3500)
              await sample('scheduled-wait-start')
              await wait(36000)
              await report('memory',{stage:'scheduled-wait-end',polls:calls})
              check(calls>0 && calls<=3,'Unexpected number of idle checks: '+calls)
              check(!await bridge.isWindowVisible() && !automation.items.length,'Scheduled early or woke the window')
            } finally { stop() }
          }
          await wait(Math.max(0,due.getTime()-Date.now()+5400))
          check(automation.paused && automation.items[0]?.trigger==='schedule','Missed the scheduled task')
          check(await automation.pause(false),automation.error)
          const item=automation.items[0]
          const completed=async()=>{
            for (let i=0;i<70 && !['completed','failed','interrupted'].includes(automation.items[0]?.state);i++) await wait(400)
            check(automation.items[0]?.state==='completed','One-time task did not complete: '+automation.items[0]?.state)
            const runs=useWorkflowStore().runs
            check(runs.length===1 && runs[0].steps.every(s=>s.taskIds.length===1 && s.status==='completed'),'Missing or duplicate delivery')
            return runs[0].steps[1].outputs[0].path
          }
          if (needsPassword) check(item.state==='needs_input' && automation.missingCredentials(item),'Missing password prompt')
          else await completed()
          if (future) {
            check(!automation.needsPolling,'Completed one-shot schedule is still polling')
            return
          }
          let polls=0
          const stop=watch(()=>automation.polling,on=>{ if(on) polls++ },{flush:'sync'})
          try {
            for (let i=1;i<=3;i++) {
              await sample(selected[0]+i+'-start')
              await wait(90000)
              await sample(selected[0]+i+'-end')
              check(document.hidden && !await bridge.isWindowVisible(),'Window woke during idle')
              check(!automation.needsPolling && !polls,'Queue kept polling while idle')
              check(automation.items.length===1 && automation.waiting.length===(needsPassword?1:0) &&
                automation.items[0].state===(needsPassword?'needs_input':'completed'),'One-time task lost or duplicated')
            }
          } finally { stop() }
          if (needsPassword) {
            automation.remember(automation.credentialKey(item),{sourcePassword:'',passwords:{[plan.steps[1].id]:secret}})
            const filePath=await completed()
            check(await invoke('verify_archive_password',{taskId:key(),filePath,password:secret,zipPasswordEncoding:null}),
              'Repacked archive did not accept its password')
            check(!automation.needsPolling,'Completion did not stop polling')
          }
          check(await automation.scheduleAction(schedule.id,'pause'),automation.error)
          check(!automation.needsPolling,'Pausing finished schedule woke the timer')
          return
        }
        const measure=async name=>{
          await wait(6000)
          await sample(name+'-start')
          await wait(15000)
          await sample(name+'-end')
          check(document.hidden===['autostart','minimized','tray'].includes(name),'Unexpected renderer visibility during '+name)
        }
        const restore=async()=>{
          await report('restore')
          await wait(1000)
          check(await bridge.isWindowVisible() && !await appWindow.isMinimized() && !document.hidden,'Restore failed')
          await new Promise(resolve=>requestAnimationFrame(resolve))
        }
        if (selected.includes('cpu')) {
          await restore()
          const vault=usePasswordStore()
          await vault.checkUnlockStatus()
          await vault.addEntry({name:'测试用归档',password:secret,category:'Work',tags:[],favorite:false})
          await router.push('/vault')
          const modal='[data-testid="vault-analytics-modal"]'
          const button=await until(()=>document.querySelector('[data-testid="vault-analytics-trigger"]'),'Missing usage summary')
          button.click()
          await until(()=>document.querySelector(modal),'Missing usage dialog')
          await measure('analytics')
          check(document.querySelector(modal),'Usage dialog closed during measurement')
          check(!document.getAnimations().some(a=>a.playState==='running' && a.effect?.getTiming().iterations===Infinity),
            'Usage dialog kept rendering after settling')
          document.querySelector(modal).click()
          await router.push('/')
          const automation=useWorkflowAutomationStore()
          await automation.initialize()
          const plan=await invoke('workflow_save_plan',{plan:workflowTemplate('repack')})
          const rule={id:key(),name:'下载目录',planId:plan.id,root:fixture('目录'),outputDirectory:fixture('交付'),
            mode:'files',extensions:'zip,md',recursive:true,settleSeconds:3,enabled:true,includeExisting:false}
          check(await automation.pause(true) && await automation.saveRule(rule),automation.error)
          await report('watch-parts',{complete:false})
          const expectState=async state=>{
            for (let i=0;i<60;i++) {
              if (automation.items.length===1 && automation.items[0].state===state) return automation.items[0].id
              await wait(250)
            }
            throw Error('Expected '+state+', got '+automation.items.map(i=>i.state)+' '+automation.error)
          }
          const id=await expectState('waiting_parts')
          await measure('waiting-parts')
          check(automation.items.length===1 && automation.items[0].state==='waiting_parts','Dispatched incomplete volumes')
          await report('watch-parts',{complete:true})
          check(await expectState('settling')===id && await expectState('queued')===id,'Changed job after completing volumes')
          await measure('paused-queue')
          // Include the 30 second safety scan in a separate sample.
          await sample('periodic-check-start')
          await wait(20000)
          await sample('periodic-check-end')
          check(automation.paused && automation.items.length===1 && automation.items[0].state==='queued','Lost paused job')
          automation.remember(rule.id,{sourcePassword:secret,passwords:{}})
          check(await automation.pause(false),automation.error)
          check(await expectState('completed')===id,'Resumed a different job')
          const runs=useWorkflowStore().runs
          check(runs.length===1 && runs[0].steps.every(s=>s.taskIds.length===1 && s.status==='completed'),
            'Expected a single extraction and repack')
          const output=runs[0].steps[0].outputs[0].path
          check(await hash(output+'\\资料.bin')===expected,'Restored file content changed')
          await automation.removeRule(rule.id)
          check(!automation.rules.length && automation.items[0]?.state==='completed','Did not clean up test rule')
          return
        }
        await measure('autostart')
        await restore()
        await measure('open')
        document.querySelector('.window-titlebar [aria-label="最小化"]').click()
        await wait(1000)
        check(await appWindow.isMinimized(),'Did not minimize')
        await measure('minimized')
        await restore()
        document.querySelector('.window-titlebar [aria-label="关闭"]').click()
        await wait(1000)
        check(!await bridge.isWindowVisible(),'Did not close to tray')
        await measure('tray')
        await wait(60000)
        await sample('tray-long')
        check(document.hidden && !await bridge.isWindowVisible(),'Long idle did not stay in the tray')
        const tasks=useTaskStore()
        const source=fixture('内层.zip'),destination=fixture('取回')
        const id=tasks.addTask({id:key(),type:'decompression',name:'内层.zip',sourceFiles:[source],outputPath:destination,format:'zip'})
        await wait(1000)
        check(document.hidden && !await bridge.isWindowVisible() && (await bridge.desktopBehaviorState()).has_active_tasks,
          'Pending task woke the renderer or lost exit protection')
        const woke=new Promise(resolve=>{
          const changed=()=>{if (!document.hidden) { document.removeEventListener('visibilitychange',changed); resolve(true) }}
          document.addEventListener('visibilitychange',changed)
        })
        await useTauriCommands().decompressFile(source,{outputPath:destination,overwrite:false,deleteAfter:false,keepStructure:true},id)
        check(await Promise.race([woke,wait(2000).then(()=>false)]),'Extraction did not wake the renderer')
        check(await hash(fixture('取回','资料.zip'))===await hash(fixture('资料.zip')),'Background extraction mismatch')
        await wait(1500)
        check(!await bridge.isWindowVisible() && document.hidden,'Renderer did not return to idle')
        await restore()
      })
      return
    }
    async function checkOpenedTabs(first,expectedRight,existingDirectory) {
      const left='[data-file-pane="left"] '
      const tabs=()=>[...document.querySelectorAll(left+'.pane-tabs button[aria-pressed]')]
      const panels=()=>[...document.querySelectorAll(left+'[data-testid="archive-pane-browser"]')]
      const showing=name=>panels().some(panel=>panel.style.display!=='none' && panel.textContent.includes(name))
      // v1.10.1 preserves the existing disk tab when a batch arrives in an
      // already open browser. Cold launch still starts with just three archives.
      const offset=existingDirectory ? 1 : 0
      await until(()=>tabs().length===3+offset && showing('内层.zip'),'Multi-open did not show first archive')
      const rightPath=()=>document.querySelector('[data-testid="file-manager-path-input-right"]')?.value
      const opposite=expectedRight || await until(rightPath,'Opposite pane did not open')
      const paths=[first,'目标.zipx','内层.zip'].map(name=>fixture(name))
      if (existingDirectory) paths.unshift(existingDirectory)
      check(tabs().every((tab,index)=>tab.title===paths[index]),'Tab paths or order changed')
      check(tabs()[offset].getAttribute('aria-pressed')==='true','First archive not active')
      check(panels().length===1,'Inactive package tabs loaded early')
      tabs()[offset+1].click()
      await until(()=>showing('说明.txt'),'Second tab did not load ZIPX contents')
      check(panels().length===2,'Unexpected number of loaded tabs')
      tabs()[offset].click()
      await until(()=>showing('内层.zip'),'Could not restore first package')
      if (existingDirectory) {
        tabs()[0].click()
        // Cached archive panels also have a path input. Check the disk pane itself.
        await until(()=>tabs()[0].getAttribute('aria-pressed')==='true' &&
          document.querySelector(left+'> .pane-chrome [data-testid="file-manager-path-input-left"]')?.value===existingDirectory &&
          document.querySelector(left+'> .file-pane-content .file-list[data-entry-count="2048"]'),
          'Original directory was not restored')
      }
      check(rightPath()===opposite,'Opposite pane changed')
    }
    if (stage==='explorer-open') {
      // Let startup deliver --browse-archive. Do not navigate or seed the store.
      await run('explorer-open',async()=>{
        await checkOpenedTabs(launchFiles[0])
        check(!await bridge.isWindowVisible(),'Unexpected window activation')
      })
      return
    }
    if(selected.includes('watch-output')){
      await run('watch-output',async()=>{
        const automation=useWorkflowAutomationStore()
        await automation.initialize()
        const plan=await invoke('workflow_save_plan',{plan:workflowTemplate('repack')})
        const rule={id:key(),name:'接收',planId:plan.id,root:fixture('自动接收'),outputDirectory:fixture('自动接收','已交付'),
          mode:'files',extensions:'zip,7z',recursive:true,settleSeconds:3,enabled:true,includeExisting:true}
        check(await automation.saveRule(rule),automation.error)
        const completed=async count=>{
          for(let i=0;i<100;i++){
            if(automation.items.length===count && automation.items.every(item=>item.state==='completed'))return
            if(automation.items.length>count || automation.items.some(item=>item.state==='failed'))break
            await wait(250)
          }
          throw Error('Expected '+count+' deliveries: '+automation.items.map(item=>item.state+' '+item.reason)+' '+automation.error)
        }
        await completed(1)
        await report('watch-next')
        await completed(2)
        await wait(33000) // include a full periodic rescan of the watched folder
        const runs=useWorkflowStore().runs
        check(runs.length===2 && automation.items.length===2 && !automation.error,'Output triggered another job')
        for(const run of runs){
          check(run.steps.every(step=>step.status==='completed' && step.taskIds.length===1),'Duplicate step')
          check(await hash(run.steps[0].outputs[0].path+'\\资料.zip')===await hash(fixture('资料.zip')),'Changed workflow content')
        }
        await automation.removeRule(rule.id)
        check(!automation.needsPolling && !await bridge.isWindowVisible(),'Watcher kept running')
      })
      return
    }
    if (selected.includes('draft-delivery')) {
      const drafts=usePendingDraftStore(), packing=useCompressionStore(), conversion=useArchiveConversionStore()
      const tasks=useTaskStore()
      drafts.initialize()
      const addBatch=async batch=>{
        const set=conversion.addSources([0,1,2].map(i=>fixture(i+'.zip')))
        check(set.length===3,'Missing conversion drafts')
        for (const item of set) conversion.updateItem(item.id,{format:'7z',outputDirectory:fixture(batch)})
        await conversion.refreshPendingSources()
      }
      if(stage!=='reopen'){
        await run('draft-delivery',async()=>{
          for(let i=0;i<8;i++){
            packing.addExplorerDraft([{path:fixture('0.txt'),name:'0.txt',size:7,isDirectory:false,type:'txt'}],
              '报价',fixture('组'+i),'custom')
            packing.groups.at(-1).settings.format=i%2?'7z':'zip'
          }
          await addBatch('甲')
          drafts.flush()
          check(!drafts.saveError,drafts.saveError)
        })
        return
      }
      check(drafts.count===11,'Expected 8 groups and 3 conversions on restart: '+drafts.count)
      await addBatch('乙')
      await drafts.restore()
      check(packing.groups.length===8 && conversion.pending.length===6 && !tasks.tasks.length,'Merge: '+drafts.feedback)
      await router.push('/compress')
      await until(()=>document.querySelector('[data-testid="compression-group-row"]'),'Missing restored groups')
      packing.requestAutoStart()
      for(let i=0;i<240;i++){
        if(tasks.tasks.length===8 && !packing.isCompressing) break
        await wait(200)
      }
      const failures=()=>tasks.tasks.filter(t=>t.status!=='completed').map(t=>t.status+' '+(t.error||'')).join(', ')
      check(tasks.tasks.length===8 && !failures(),'Group delivery: '+tasks.tasks.length+' '+failures())
      await conversion.start()
      check(tasks.tasks.length===14 && !failures(),'Conversion: '+tasks.tasks.length+' '+conversion.error+' '+failures())
      await report('reopened',{ok:true})
      return
    }
    const vault = usePasswordStore()
    await vault.checkUnlockStatus()
    const input = fixture('资料.zip')
    const rotatedBackup=fixture('backups','换密.json')
    if (stage==='reopen') {
      check(vault.isUnlocked && vault.entries.length===2,'Expected two persisted versions after restart')
      check(!backupFolder.value,'Session backup settings survived restart')
      const { identity }=await identifyArchive(input)
      const previous=vault.entries.find(item=>item.password===secret)
      check(previous && previous.name.endsWith(' · 旧版') && previous.tags.includes('本地测试') &&
        previous.category==='Work' && !previous.favorite,'Old version missing or incorrect after restart')
      check(vault.entries.some(row=>row.password===secret+'-v2' && row.favorite),'Current entry missing after restart')
      check(linkedEntryId(identity)===previous.id,'Archive did not keep its older password across restart')
      check(await invoke('verify_archive_password',{taskId:key(),filePath:input,password:previous.password,zipPasswordEncoding:null}),
        'Previous entry no longer opens the test package')
      const existing=await reviewBackup(rotatedBackup,token)
      check(existing.rows.length===2 && existing.rows.every(row=>row.status==='duplicate'),'Backup changed on restart')
      await vault.deleteEntry(previous.id)
      check(linkedEntryId(identity)===undefined,'Stale link after deletion')
      const preview=await reviewBackup(rotatedBackup,token)
      const added=preview.rows.filter(row=>row.status==='new')
      check(added.length===1,'Restore should select just the missing older version')
      const restored=await reviewBackup(rotatedBackup,token,preview,[added[0].index])
      await vault.fetchAllData()
      check(restored.imported===1 && vault.entries.length===2 && vault.entries.some(row=>row.password===secret),
        'Cross-session recovery failed')
      check(!linkedEntryId(identity) && !JSON.stringify(localStorage).includes(secret),'Unexpected local password or link')
      await report('reopened',{ok:true})
      return
    }
    check(vault.isUnlocked && vault.entries.length===0,'Expected an empty test vault')
    const tasks = useTaskStore()
    await tasks.initListeners()
    const api = useTauriCommands()
    const options = outputPath => ({ outputPath, overwrite:false, deleteAfter:false, keepStructure:true })
    const main = await vault.addEntry({name:'已知的测试文件',password:secret,category:'Work',tags:['本地测试'],favorite:false})
    await run('vault',async()=>{
      const backupPath = fixture('backups','测试.json')
      const passphrase = key()
      await writeBackup(backupPath, passphrase)
      const original = await reviewBackup(backupPath, passphrase)
      check(original.rows.length===1 && original.rows[0].status==='duplicate','Existing entry must not be reimported')
      await activateBackup(fixture('backups'),passphrase)
      try {
        await vault.deleteEntry(main.id)
        const preview = await reviewBackup(backupPath,passphrase)
        check(preview.rows[0]?.status==='new' && vault.entries.length===0,'Preview should not import')
        const result = await reviewBackup(backupPath,passphrase,preview,[preview.rows[0].index])
        await vault.fetchAllData()
        check(result.imported===1 && vault.entries.length===1 && vault.entries[0].password===secret,'Restore mismatch')
        check(vault.entries[0].category==='Work' && vault.entries[0].tags.includes('本地测试'),'Lost metadata')
        const again = await reviewBackup(backupPath,passphrase)
        check(again.rows[0]?.status==='duplicate','Restore is not idempotent')
      } finally { stopBackup() }
    })
    await run('protection',async()=>{
      const keep=vault.entries[0]
      const duplicate=await vault.addEntry({name:'待合并',password:secret,category:'Work',tags:['迁移'],favorite:true})
      const {identity}=await identifyArchive(input)
      linkArchive(identity,duplicate.id)
      await activateBackup(fixture('backups'),key())
      try {
        // A file in place of a directory forces a real failed export, without changing any ACLs.
        backupFolder.value=fixture('说明.txt')
        let refused=false
        try { await vault.deleteEntry(duplicate.id,keep.id) } catch { refused=true }
        await vault.fetchAllData()
        check(refused && backupStatus.value.startsWith('备份失败') && vault.entries.length===2,
          'Delete was not stopped after backup failure')
        check(linkedEntryId(identity)===duplicate.id,'Link moved before a successful delete')
        backupFolder.value=fixture('backups')
        await vault.updateEntry(keep.id,{favorite:true,tags:[...keep.tags,...duplicate.tags]})
        await vault.deleteEntry(duplicate.id,keep.id)
        await vault.fetchAllData()
        const [entry]=vault.entries
        check(vault.entries.length===1 && entry.id===keep.id && entry.favorite && entry.tags.includes('迁移'),
          'Combined entry not preserved')
        check(linkedEntryId(identity)===keep.id,'Link not transferred')
      } finally { stopBackup(); linkArchive(identity) }
    })
    await run('identity',async()=>{
      const filePath=fixture('工作.zip.001')
      const original=await identifyArchive(filePath)
      const renamed=await identifyArchive(fixture('改名','项目.zip.002'))
      check(original.identity.split('.').length>=3 && renamed.identity===original.identity,'Multi-volume identity mismatch')
      const entry = vault.entries[0]
      const verified = await invoke('verify_archive_password',{taskId:key(),filePath,password:entry.password,zipPasswordEncoding:null})
      check(verified,'Fixture association did not verify')
      linkArchive(original.identity,entry.id)
      check(linkedEntryId(renamed.identity)===entry.id,'Renamed set lost association')
      check(linkedEntryId((await identifyArchive(input)).identity)===undefined,'Unrelated archive inherited a link')
      check(!JSON.stringify(localStorage).includes(secret),'Fixture password leaked into browser storage')
    })
    const framedCases = [
      { step:'xz-streams', label:'xz', format:'zipx', root:'多流', damaged:'有目录后流损坏.zipx',
        repair:[['丢目录.zipx','取回全部',3],['后流损坏.zipx','取回首件',1]] },
      { step:'zstd-skips', label:'zstd', format:'zip', root:'附加帧', damaged:'附加帧损坏.zip',
        repair:[['目录丢失.zip','取回全部',4],['目录和帧损坏.zip','取回前两件',2],['分片交付.zip.004','分片恢复',4]] },
    ].filter(item=>selected.includes(item.step))
    if (volumes?.length || framedCases.length || selected.includes('zstd-dictionary') || selected.includes('zstd-selection')) {
      await report('memory',{stage:'waiting-start'})
      await wait(5000)
      await report('memory',{stage:'waiting-end'})
    }
    if (selected.includes('zstd-selection')) await run('zstd-selection', async () => {
      const path = name => fixture('字典选取', name)
      let index = 0
      for (const [dictionary, entry] of [['orders.dict', 'A.txt'], ['other.dict', 'B.txt']]) {
        for (const [name, selectedEntries] of [['frames.zip'], ['entries.zip'], ['entries.zip', ['A.txt']], ['entries.zip', ['B.txt']]]) {
          const file = path(name), outputPath = path(String(index++))
          const id = tasks.addTask({id:key(),type:'decompression',name,sourceFiles:[file],outputPath,
            format:'zip',configurationMode:'individual',extractToSubfolder:false})
          const shouldSucceed = selectedEntries?.[0] === entry
          let error
          try {
            await api.decompressFile(file,{...options(outputPath),selectedEntries,zstdDictionaryPath:path(dictionary)},id)
          } catch (cause) { error = String(cause) }
          const task = tasks.tasks.find(t => t.id === id)
          check(!task.passwordRequired && !task.zstdDictionaryPath, 'Unexpected password or retained dictionary')
          check(shouldSucceed ? !error && task.status === 'completed'
            : task.status === 'failed' && error?.includes('[archive-inspection:zstd-dictionary]'),
          'Unexpected dictionary selection result '+index+' '+error)
          check(await tasks.waitForHistoryPersistence(id), 'Missing selection history')
        }
      }
      for (const [name, primary, others, failure] of [
        ['entries.zip', 'orders.dict', ['other.dict']],
        ['frames.zip', 'other.dict', ['orders.dict']],
        ['frames.zip', 'orders.dict', ['orders.dict'], '重复'],
        ['frames.zip', 'largeA.dict', ['largeB.dict', 'other.dict'], '16 MiB'],
        ['entries.zip', 'largeA.dict', ['largeB.dict']],
      ]) {
        const file = path(name), outputPath = path(String(index++))
        const selection = { zstdDictionaryPath:path(primary), zstdAdditionalDictionaries:others.map(n => path(n)) }
        const id = tasks.addTask({id:key(),type:'decompression',name,sourceFiles:[file],outputPath,
          format:'zip',configurationMode:'individual',extractToSubfolder:false,...selection})
        let error
        try { await api.decompressFile(file,{...options(outputPath),...selection},id) }
        catch (cause) { error = String(cause) }
        const task = tasks.tasks.find(t => t.id === id)
        check(!task.passwordRequired && !task.zstdDictionaryPath && !task.zstdAdditionalDictionaries,
          'Unexpected password or retained dictionary set')
        check(failure ? task.status === 'failed' && error?.includes('[archive-inspection:zstd-dictionary]') && error.includes(failure)
          : task.status === 'completed' && !error, 'Unexpected multi-dictionary result '+index+' '+error)
        check(await tasks.waitForHistoryPersistence(id), 'Missing multi-dictionary history')
      }
    })
    if (selected.includes('zstd-dictionary')) await run('zstd-dictionary', async () => {
      await router.push('/decompress')
      await report('memory',{stage:'dictionary-start'})
      const path = name => fixture('字典',name)
      const button = name => until(()=>document.querySelector('[data-testid="'+name+'"]:not(:disabled)'), 'Missing '+name)
      const verify = async (id, status) => {
        const task = tasks.tasks.find(t=>t.id===id)
        await until(()=>['completed','cancelled','failed'].includes(task.status),'No final order result')
        check(task.status===status && !task.passwordRequired && !task.zstdDictionaryPath,'Unexpected result '+task.status+' '+task.error)
        check(await tasks.waitForHistoryPersistence(id),'Order history missing')
        const saved=(await invoke('list_task_history',{limit:500})).filter(r=>r.id===id)
        check(saved.length===1 && saved[0].status===status && !JSON.stringify(saved).includes('号码表.dict'),'Invalid dictionary history')
        if(status==='failed') check(saved[0].errorMessage?.includes('[archive-inspection:zstd-dictionary]'),'Wrong cause '+saved[0].errorMessage)
      }
      const source = path('订单.zip')
      let id=tasks.addTask({id:key(),type:'decompression',name:'订单.zip',sourceFiles:[source],outputPath:path('缺字典'),
        format:'zip',configurationMode:'individual',extractToSubfolder:false})
      ;(await button('start-decompression-queue')).click()
      await verify(id,'failed')
      for (const [dict,output,status] of [['另一套号码表.dict','选错','failed'],['订单号码表.dict','正常','completed']]) {
        ;(await button('retry-batch-failures')).click()
        bridge.queueDesktopDialogSelections([path(dict)])
        ;(await button('retry-dictionary')).click()
        await until(()=>document.querySelector('[data-testid="retry-dictionary"]')?.textContent.includes('更换字典'),'No dictionary selection')
        const field=document.querySelector('[data-testid="retry-output"]')
        field.value=path(output)
        field.dispatchEvent(new Event('input',{bubbles:true}))
        ;(await button('create-retry-drafts')).click()
        const draft=await until(()=>tasks.tasks.find(t=>t.retryOfTaskId===id),'Retry did not create a draft')
        check(draft.zstdDictionaryPath===path(dict) && draft.outputPath===path(output),'Retry lost its inputs')
        const back=await until(()=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('返回队列确认并启动')),'Missing confirmation')
        back.click()
        id=draft.id
        ;(await button('start-decompression-queue')).click()
        await verify(id,status)
      }
      const part=path('下载.zip.002'), output=path('分片')
      id=tasks.addTask({id:key(),type:'decompression',name:'下载.zip.002',sourceFiles:[part],outputPath:output,format:'zip'})
      await api.decompressFile(part,{...options(output),zstdDictionaryPath:path('订单号码表.dict')},id)
      await verify(id,'completed')
      const occupied=path('已有')
      id=tasks.addTask({id:key(),type:'decompression',name:'订单.zip',sourceFiles:[source],outputPath:occupied,format:'zip'})
      await api.decompressFile(source,{...options(occupied),conflictPolicy:'overwrite',overwrite:true,
        zstdDictionaryPath:path('订单号码表.dict')},id)
      await verify(id,'completed')
      await report('memory',{stage:'dictionary-end'})
    })
    for (const scenario of framedCases) await run(scenario.step, async () => {
      const path = name => fixture(scenario.root, name)
      const extract = async (id, source, destination, success) => {
        let rejected = false
        try { await api.decompressFile(source,options(destination),id) }
        catch { rejected = true }
        const task = tasks.tasks.find(t=>t.id===id)
        check(rejected !== success && task.status === (success ? 'completed' : 'failed'), 'Unexpected task result for '+source)
        check(!task.passwordRequired && (success || task.error), 'Missing reason or unexpected password prompt for '+source)
        check(await tasks.waitForHistoryPersistence(id), 'History did not persist for '+source)
        const records = (await invoke('list_task_history',{limit:500})).filter(r=>r.id===id)
        check(records.length===1 && records[0].status===task.status && records[0].sourcePaths[0]===source, 'Wrong history for '+source)
      }
      await report('memory',{stage:scenario.label+'-start'})
      for (const [name, folder, valid] of [['完整.'+scenario.format,'直接解压',true],[scenario.damaged,'失败输出',false]]) {
        const source=path(name), outputPath=path(folder)
        const id=tasks.addTask({id:key(),type:'decompression',name,sourceFiles:[source],outputPath,format:scenario.format})
        await extract(id, source, outputPath, valid)
      }
      await router.push('/integrity')
      for (const [name, folder, count] of scenario.repair) {
        const source=path(name), outputPath=path(folder), saved=path(folder+'.zip')
        const before=tasks.tasks.length
        useAppStore().openArchiveForDiagnosis({path:source,outputPath,extractToSubfolder:false})
        const repair=await until(()=>!document.querySelector('[data-testid="repair-result"]') &&
          document.querySelector('[data-testid="start-archive-repair"]'), 'Missing repair action for '+name)
        bridge.queueDesktopDialogSelections([saved])
        repair.click()
        const result=await until(()=>document.querySelector('[data-testid="repair-result"]'), 'No saved copy for '+name)
        check(result.textContent.includes('部分恢复') && result.textContent.includes('另有内容无法确认') &&
          result.textContent.includes('恢复 '+count+' 个文件') && result.textContent.includes(saved), 'Incorrect recovery summary '+name)
        const queue=result.querySelector('[data-testid="queue-recovered-archive"]')
        queue.click()
        queue.click()
        await until(()=>queue.disabled, 'Result was not queued')
        const task=tasks.tasks.find(t=>t.sourceFiles[0]===saved)
        check(tasks.tasks.length===before+1 && task?.status==='pending' && task.outputPath===outputPath &&
          !task.extractToSubfolder && !task.recycleSourceAfterExtract, 'Recovery duplicate or wrong target')
        await extract(task.id, saved, outputPath, true)
      }
      await report('memory',{stage:scenario.label+'-end'})
    })
    for (const [step,total] of [['volume-zip',4],['volume-7z',3],['volume-rar',9]]) if (selected.includes(step)) await run(step,async()=>{
      const cases = volumes.filter(row=>row.step===step)
      check(cases.length===total,'Missing producer cases')
      await report('memory',{stage:step+'-start'})
      for (const {id,encrypted,output,source,first,count,missing} of cases) {
        const group = await detectArchiveGroup(source)
        const waiting = useWaitingVolumes()
        check(group.is_split && !group.is_complete,id+' incomplete group accepted')
        if (missing) check(!group.unconfirmed_tail && group.missing_parts.length===1 && group.missing_parts[0]===missing,id+' incorrect missing member')
        else check(group.unconfirmed_tail && !group.missing_parts.length,id+' incomplete tail accepted')
        const settings = {outputPath:output,extractToSubfolder:false,recycleSourceAfterExtract:true}
        waiting.remember(source,group,settings)
        waiting.remember(source,group,settings)
        const before = tasks.tasks.length
        const key = waiting.groups[0].key
        if (missing) check(waiting.groups[0].missing[0]===missing,id+' lost missing member')
        else check(waiting.groups[0].error.includes(id.split('-')[0].toUpperCase()),id+' incorrect format hint')
        check(waiting.groups.length===1 && !await waiting.check(key) && tasks.tasks.length===before,id+' queued too soon')
        await report('supply-volume',{id})
        const complete = await detectArchiveGroup(source)
        check(complete.is_complete && complete.parts.length===count && complete.first_part===first,id+' incorrect member set')
        const [ready,second] = await Promise.all([waiting.check(key),waiting.check(key)])
        check(ready && !second && !ready.start && !waiting.groups.length && tasks.tasks.length===before+1,id+' queue mismatch')
        const task = tasks.tasks.find(t=>t.id===ready.id)
        check(task.status==='pending' && task.outputPath===output && task.sourceFiles[0]===first && !task.recycleSourceAfterExtract,id+' lost settings')
        await api.decompressFile(first,{...options(output),password:encrypted ? secret : undefined},task.id)
        check(task.status==='completed' && !task.passwordRequired && await tasks.waitForHistoryPersistence(task.id),id+' did not complete')
        const history = (await invoke('list_task_history',{limit:500})).filter(row=>row.id===task.id)
        check(history.length===1 && history[0].sourcePaths[0]===first && history[0].status==='completed' && !JSON.stringify(history).includes(secret),id+' incorrect history')
      }
      await report('memory',{stage:step+'-end'})
    })
    await run('volumes',async()=>{
      const source = fixture('补齐','工作.zip.001')
      const group = await detectArchiveGroup(source)
      check(group.is_split && !group.is_complete && group.missing_parts.length,'Missing volume not detected')
      const waiting = useWaitingVolumes()
      const settings = {outputPath:fixture('取回'),extractToSubfolder:false,recycleSourceAfterExtract:false}
      waiting.remember(source,group,settings)
      waiting.remember(source,group,settings)
      check(waiting.groups.length===1,'Duplicate group')
      const id = waiting.groups[0].key
      check(!await waiting.check(id) && waiting.groups.length===1,'Incomplete set enqueued')
      await report('write-part')
      try {
        check(!await waiting.check(id) && waiting.groups.length===1,'A changing volume was queued too early')
      } finally { await report('complete-parts') }
      const [ready, second] = await Promise.all([waiting.check(id),waiting.check(id)])
      check(ready && !second && !ready.start && !waiting.groups.length, 'Requeue failed: '+waiting.groups[0]?.error)
      const task = tasks.tasks.find(t=>t.id===ready.id)
      check(task?.status==='pending' && task.outputPath===settings.outputPath,'Lost settings')
      await api.decompressFile(task.sourceFiles[0],options(task.outputPath),task.id)
      check((await hash(fixture('取回','资料.bin'))).toLowerCase()===expected,'Recovered bytes differ')
      check(!JSON.stringify(task.logs).includes(secret),'Runtime log leaked fixture password')
    })
    if(selected.includes('queue-edit')) await run('queue-edit',async()=>{
      const name='排队A.zip', source=fixture(name), outputPath=fixture('复核结果')
      const enqueue=()=>tasks.addTask({id:key(),type:'decompression',name,sourceFiles:[source],outputPath,format:'zip'})
      const id=enqueue()
      check((await tasks.queuedInputs(id)).revision,'No source snapshot')
      await report('rewrite-input')
      let message=''
      try { await api.decompressFile(source,options(outputPath),id) } catch(error) { message=String(error) }
      check(message.includes('排队后已更换'),'Unexpected result for modified ZIP: '+message)
      check(!(await invoke('list_files',{path:outputPath})).length,'Changed data was extracted')
      await api.decompressFile(source,options(outputPath),enqueue())
    })
    if(selected.includes('delivery-time')) await run('delivery-time',async()=>{
      const timings={small:[],large:[],smallQueue:[],largeQueue:[]}
      for(let i=0;i<3;i++) for(const [label,size] of [['小件','small'],['大件','large']]){
        const name=label+'.zip',source=fixture(name),outputPath=fixture(label+i)
        const start=performance.now()
        const id=tasks.addTask({id:key(),type:'decompression',name,sourceFiles:[source],outputPath,format:'zip'})
        check((await tasks.queuedInputs(id)).revision,'Missing snapshot')
        timings[size+'Queue'].push(performance.now()-start)
        await api.decompressFile(source,options(outputPath),id)
        timings[size].push(performance.now()-start)
      }
      await report('memory',{stage:'delivery-time',timings})
    })
    await run('nested',async()=>{
      const source = fixture('外层.zip')
      const destination = fixture('嵌套')
      const id = tasks.addTask({id:key(), type:'decompression', name:'外层.zip',
        sourceFiles:[source],outputPath:destination,format:'zip'})
      let conflict=false
      try {
        await api.decompressFile(source,{...options(destination),conflictPolicy:'ask',nestedDepth:2,recycleNested:false},id)
      } catch (e) {
        if (!String(e).includes('File conflict requires resolution')) throw e
        conflict=true
      }
      check(conflict && tasks.tasks.find(t=>t.id===id)?.status==='pending','Expected manual conflict')
      if(profileVolumes && selected.includes('nested')){
        await wait(4000)
        await report('memory',{stage:'conflict-start'})
        await wait(18000)
        await report('memory',{stage:'conflict-end'})
      }
      await api.resolveExtractionConflict(id,[],'rename')
      const entries=await invoke('list_files',{path:destination})
      const sub=entries.find(f=>f.is_dir)
      check(sub && entries.filter(f=>!f.is_dir).length===2,'Missing nested directory or retained package')
      check((await hash(sub.path+'\\资料\\资料.bin')).toLowerCase()===expected,'Nested payload mismatch')
    })
    await run('retained',async()=>{
      const source=fixture('含锁定包.zip'), destination=fixture('未展开')
      const taskId=tasks.addTask({id:key(),type:'decompression',name:'含锁定包.zip',
        sourceFiles:[source],outputPath:destination,format:'zip'})
      const warnings=[]
      const unsubscribe=useAppStore().$onAction(({name,args})=>{
        if (name==='setError') warnings.push(String(args[0]))
      })
      try {
        let conflict=false
        try {
          await api.decompressFile(source,{...options(destination),conflictPolicy:'ask',nestedDepth:1},taskId)
        } catch(e) {
          if (!String(e).includes('File conflict requires resolution')) throw e
          conflict=true
        }
        check(conflict,'Missing conflict before attempting locked child')
        await api.resolveExtractionConflict(taskId,[],'rename')
        check(warnings.some(w=>w.includes('另有 1 项未展开')),'Missing nested warning after rename')
        const entries=await invoke('list_files',{path:destination})
        const child=entries.find(entry=>!entry.is_dir && entry.name!=='保留.zip')
        check(child && await hash(child.path)===await hash(fixture('保留.zip')),'Locked child was not retained intact')
        check(tasks.tasks.find(task=>task.id===taskId)?.status==='completed','Outer extraction was incorrectly marked failed')
      } finally { unsubscribe() }
    })
    await run('cancel',async()=>{
      const source=fixture('可中止.zip'), destination=fixture('中止')
      const id=tasks.addTask({id:key(),type:'decompression',name:'可中止.zip',
        sourceFiles:[source],outputPath:destination,format:'zip'})
      let cancellation
      const stop=await listen('task-log',({payload})=>{
        if (payload.task_id===id && payload.message.includes('继续解压第 1 层') && !cancellation) {
          cancellation=tasks.cancelTask(id)
        }
      })
      try {
        let stopped=false
        try { await api.decompressFile(source,{...options(destination),nestedDepth:2},id) }
        catch(e) {
          if (!String(e).includes('已停止嵌套解压')) throw e
          stopped=true
        }
        check(stopped && await cancellation,'Cancellation did not reach nested extraction')
        check(tasks.tasks.find(t=>t.id===id)?.status==='cancelled','Wrong task state after cancellation')
        const entries=await invoke('list_files',{path:destination})
        check(entries.filter(e=>!e.is_dir && e.name.endsWith('.zip')).length===8,'Published children missing after cancel')
        check(await hash(fixture('中止','子包-7.zip'))===await hash(fixture('内层.zip')),'Unstarted child was modified')
      } finally { stop() }
    })
    await run('failed-summary',async()=>{
      const source=fixture('未下完.zip'), destination=fixture('失败输出')
      const id=tasks.addTask({id:key(),type:'decompression',name:'未下完.zip',
        sourceFiles:[source],outputPath:destination,format:'zip'})
      let rejected=false
      try { await api.decompressFile(source,options(destination),id) }
      catch { rejected=true }
      const failed=tasks.tasks.find(t=>t.id===id)
      check(rejected && failed?.status==='failed' && failed.error && !failed.passwordRequired,
        'Truncated outer ZIP must fail with a reason and no password prompt')
      const summary=await until(()=>document.querySelector('[data-testid="summary-failed-icon"]')
        ?.closest('[data-testid="global-progress-summary"]'), 'Failure not shown in the task summary')
      check(summary.querySelector('[data-testid="task-summary-label"]').getClientRects().length,
        'Failed count hidden')
      summary.click()
      await until(()=>document.querySelector('.progress-panel')?.textContent.includes(failed.error),
        'Task monitor omitted the final failure reason')
      summary.click()
    })
    await run('image',async()=>{
      const request=createImageCompressionRequest(fixture('透明.png'),fixture('交付','缩小.png'),'png',{
        ...createDefaultImageSettings(),targetKiB:32,allowShrink:true,conflictPolicy:'rename',
      })
      const result=await api.compressImageFile(key(),request)
      check(result.status==='published' && result.output.encodedBytes<=32768,'PNG exceeds target')
      check(result.input.hasAlpha && result.output.hasAlpha,'Transparent PNG lost its alpha channel')
      check(result.output.visibleWidth>0 && result.output.visibleWidth<=result.input.visibleWidth,'Invalid image dimensions')
    })
    await run('image-batch',async()=>{
      const batch=useImageCompressionBatch()
      const settings={...createDefaultImageSettings(),conflictPolicy:'rename',targetKiB:32,allowShrink:true,
        outputDirectory:fixture('批量输出')}
      const sources=Array.from({length:24},(_,i)=>{
        const name='批量-'+i+'.png'
        return {id:String(i),name,path:fixture(name),settings,inputFormat:'png'}
      })
      let cancelId, cancellation
      const stop=await listen('task-log',({payload})=>{
        if (payload.task_id===cancelId && payload.message.includes('解码图片') && !cancellation) {
          // A new consumer of the same app store emulates returning to the workspace.
          cancellation=useImageCompressionBatch().cancelImageBatch()
        }
      })
      try {
        const results=await batch.runImageBatch(sources,undefined,key(),(sourceId,id)=>{
          if (sourceId==='1') cancelId=id
        })
        await cancellation
        check(cancellation && results.length===24 && results[0].status==='published','First image was not kept')
        check(results.slice(1).every(row=>row.status==='cancelled'),'Some queued images still ran after cancel')
        for (const result of results) {
          const task=tasks.tasks.find(row=>row.id===result.taskId)
          check(task?.status===(result===results[0]?'completed':'cancelled'),'Stale image task status')
          check(await tasks.waitForHistoryPersistence(result.taskId),'Failed to write image history')
          if(result!==results[0]) check(!task.metrics,'Cancelled image has output metrics')
        }
        check(!batch.isRunning.value && batch.batchSettled.value===24,'Batch still busy after cancellation')
      } finally { stop() }
    })
    await run('pdf',async()=>{
      const source=fixture('单页.pdf'), destination=fixture('交付','整理.pdf')
      const analyze = path => api.analyzePdfInput({path,password:null})
      check((await analyze(source)).pageCount===1,'Unreadable source PDF')
      await api.compressPdfFile(key(),{source,destination,mode:'lossless-organization',
        confirmedLossyImageChanges:false,preserveMarkOfWeb:false,allowLargerOutput:true})
      const result=await analyze(destination)
      check(result.analysisComplete && result.pageCount===1,'Unreadable output PDF')
    })
    await run('pdf-guard',async()=>{
      const source=fixture('签名栏.pdf')
      const report=await api.analyzePdfInput({path:source,password:null})
      check(report.hasDigitalSignature && report.signatureFieldNames.includes('Approval'),'Missed PDF signature field')
      const options={mode:'lossless-organization',confirmedLossyImageChanges:false,preserveMarkOfWeb:false,allowLargerOutput:true}
      let blocked=false
      try { await api.compressPdfFile(key(),{source,destination:fixture('交付','签名栏.pdf'),...options}) }
      catch(e) {
        if (!/SIGN|签名/i.test(String(e))) throw e
        blocked=true
      }
      check(blocked,'PDF with signature field was rewritten')
      const destination=fixture('交付','扫描页.pdf')
      const scan=await api.compressPdfFile(key(),{source:fixture('扫描页.pdf'),destination,...options})
      check(scan.verified.outputFacts.pageCount===1 && scan.verified.sourceFacts.pageCount===1,'Lost image-only page')
      check(JSON.stringify(scan.verified.sourceFacts.pageMediaBoxes)===JSON.stringify(scan.verified.outputFacts.pageMediaBoxes),
        'Changed scanned page geometry')
      check((await hash(destination)).toLowerCase()===scan.outputSha256.toLowerCase(),'PDF output hash mismatch')
    })
    await run('signed-pdf',async()=>{
      const source=fixture('已签署.pdf')
      const report=await api.analyzePdfInput({path:source,password:null})
      check(report.hasDigitalSignature && report.signatureFieldNames.includes('Approval'),'Signed PDF not identified')
      for (const mode of ['lossless-organization','compatible-image-optimization']) {
        let blocked=false
        try {
          await api.compressPdfFile(key(),{source,destination:fixture('交付','已签署.pdf'),mode,
            confirmedLossyImageChanges:true,preserveMarkOfWeb:false,allowLargerOutput:true})
        } catch(e) {
          if (!/SIGN|签名/i.test(String(e))) throw e
          blocked=true
        }
        check(blocked,'Signed PDF should remain untouched: '+mode)
      }
    })
    await run('video',async()=>{
      const plan={path:fixture('字幕.mp4'),quality:76,preset:'balanced',maxWidth:null,maxHeight:null,targetMiB:1}
      const report=await api.planVideoCompression(plan)
      check(report.canEncode && report.streamChanges.length && report.requiresExplicitConfirmation,'Missing subtitle warning')
      const request={plan,destination:fixture('交付','视频.mp4'),confirmedStreamChanges:[],preserveMarkOfWeb:false}
      let blocked=false
      try { await api.compressVideoFile(key(),request) } catch { blocked=true }
      check(blocked,'Video dropped streams without confirmation')
      const result=await api.compressVideoFile(key(),{...request,confirmedStreamChanges:report.streamChanges})
      check(result.verified.decodedVideoFrames>0 && result.outputBytes<=1048576,'Video is invalid or exceeds budget')
    })
    await run('multi-audio',async()=>{
      const plan={path:fixture('双音轨.mp4'),quality:76,preset:'balanced',maxWidth:null,maxHeight:null,targetMiB:1}
      const report=await api.planVideoCompression(plan)
      const dropWarning=text=>text.includes('ADDITIONAL_AUDIO_WILL_BE_DROPPED')
      check(report.probe.audioStreams.length===2 && report.streamChanges.some(dropWarning) &&
        report.requiresExplicitConfirmation,'Missing warning for second audio track')
      const request={plan,destination:fixture('交付','单音轨.mp4'),preserveMarkOfWeb:false}
      let refused=false
      try { await api.compressVideoFile(key(),{...request,confirmedStreamChanges:report.streamChanges.filter(s=>!dropWarning(s))}) }
      catch { refused=true }
      check(refused,'Incomplete stream confirmation was accepted')
      const output=await api.compressVideoFile(key(),{...request,confirmedStreamChanges:report.streamChanges})
      const checkOutput=await api.planVideoCompression({...plan,path:request.destination})
      check(output.verified.decodedVideoFrames>0 && checkOutput.probe.audioStreams.length===1,'Unexpected stream count after export')
    })
    await run('transfer',async()=>{
      const edit=useZipEditStore()
      const target=fixture('目标.zipx')
      await edit.initialize()
      const view=await api.browseArchive(input,secret,key())
      const session=await edit.begin(target)
      check(session,edit.openingError?.message || 'Target unavailable')
      await edit.addFromArchive(target,{path:input,revision:view.revision,paths:['资料.bin'],directory:'',password:secret},'')
      check(session.drafts.length===1 && !JSON.stringify(session.drafts).includes(secret),'Incorrect transfer draft')
      session.outputPath=fixture('交付','新包.zipx')
      session.outputMode='aes256'
      session.outputPassword=secret
      await edit.save(target)
      check(!session.editing,session.error || edit.taskFor(session)?.error || 'Could not save')
      const output=await api.browseArchive(session.outputPath,secret,key())
      check(['资料.bin','说明.txt'].every(name=>output.entries.some(item=>item.path===name)),'Unexpected ZIPX entries')
      await api.decompressFile(session.outputPath,{...options(fixture('恢复')),password:secret})
      check((await hash(fixture('恢复','资料.bin'))).toLowerCase()===expected,'Transfer bytes differ')
    })
    await run('browser',async()=>{
      const timings={scroll:[],png:[],txt:[],close:[]}
      const elapsed=start=>Math.round((performance.now()-start)*10)/10
      await report('memory',{stage:'before-browser'})
      const position=path=>({path,history:[path],historyIndex:0,scrollTop:0,selectedPaths:[],selectionMode:false})
      useCompressionStore().browserReturnRequest={origin:{
        source:'left',left:position(fixture('目录')),right:position(fixture('交付')),
      }}
      await router.push('/browser')
      const left='[data-file-pane="left"] '
      const list=await until(()=>document.querySelector(left+'.file-list[data-entry-count="2048"]'),'Missing test directory')
      const rows=()=>[...list.querySelectorAll('.file-row')]
      const row=name=>rows().find(node=>node.dataset.path===fixture('目录',name))
      await until(()=>row('0000.png') && row('0001.txt'),'First rows missing')
      check(rows().length<160,'Large directory mounted every row')
      await report('memory',{stage:'loaded'})
      const down=performance.now()
      list.scrollTop=list.scrollHeight
      list.dispatchEvent(new Event('scroll'))
      await until(()=>row('2047.txt'),'Cannot scroll to last file')
      timings.scroll.push(elapsed(down))
      const up=performance.now()
      list.scrollTop=0
      list.dispatchEvent(new Event('scroll'))
      await until(()=>row('0000.png') && row('0001.txt'),'Cannot return to top')
      timings.scroll.push(elapsed(up))
      const attempts=previewStress ? 36 : 12
      for(let i=0;i<attempts;i++) {
        const png=i%2===0
        const pair=Math.floor(i/2)
        const index=(previewRows?.[pair] ?? 0)+(png?0:1)
        const name=String(index).padStart(4,'0')+(png?'.png':'.txt')
        if (previewRows && png) {
          list.scrollTop=(list.scrollHeight/2048)*index
          list.dispatchEvent(new Event('scroll'))
          await until(()=>row(name),'Cannot reach '+name)
          row(name).scrollIntoView({block:'center'})
        }
        const item=row(name)
        check(item,'Preview lost original row')
        const opened=performance.now()
        item.querySelector('.file-preview-trigger').click()
        const content=await until(()=>document.querySelector(png?'[data-testid="local-image-preview"]':'[data-testid="local-text-preview"]'),
          'Preview did not open on attempt '+i)
        if (png) {
          await content.decode()
          check(content.naturalWidth>0 && content.alt===name,'Incorrect image '+name)
          if (previewRows) check(content.naturalWidth===960+pair && content.naturalHeight===640,'Stale image '+name)
        } else check(content.textContent==='row-'+index,'Wrong text preview '+name)
        timings[png?'png':'txt'].push(elapsed(opened))
        if ((i+1)%12===0) await report('memory',{stage:'preview-'+(i+1)})
        const closed=performance.now()
        document.querySelector('[data-testid="local-preview-close"]').click()
        await until(()=>!document.querySelector('[data-testid="local-file-preview"]'),'Preview did not close')
        timings.close.push(elapsed(closed))
        check(row(name) && rows().length<160,'Lost directory row after closing '+name)
      }
      const lastClose=performance.now()
      await wait(3000)
      await report('memory',{stage:'closed',timings})
      if (previewStress) {
        await wait(Math.max(0,30000-(performance.now()-lastClose)))
        await report('memory',{stage:'closed-30s'})
      }
      const last=previewRows ? String(previewRows.at(-1)+1)+'.txt' : '0000.png'
      check(rows().length<160 && row(last),'Directory lost position after preview')
      useAppStore().openArchiveInBrowser(fixture('外层.zip'),{},[fixture('目标.zipx'),fixture('内层.zip'),fixture('外层.zip')])
      await checkOpenedTabs('外层.zip',fixture('交付'),fixture('目录'))
      check(!await bridge.isWindowVisible(),'Unexpected window activation')
    })
    await run('rotation',async()=>{
      const { identity }=await identifyArchive(input)
      const original=vault.entries.find(row=>row.password===secret)
      check(original,'Missing original vault entry')
      linkArchive(identity,original.id)
      await activateBackup(fixture('backups'),token)
      const change=()=>vault.updateEntry(original.id,{password:secret+'-v2',favorite:true},true)
      await report('readonly-entry',{id:original.id})
      let refused=false
      try { await change() } catch { refused=true }
      finally { await report('unlock-entry') }
      await vault.fetchAllData()
      check(refused && vault.entries.length===1 && vault.entries[0].password===secret &&
        linkedEntryId(identity)===original.id,'Failed edit changed the original or left a duplicate')
      await change()
      const old=vault.entries.find(row=>row.password===secret)
      check(old && old.id!==original.id && linkedEntryId(identity)===old.id,'Old package link not preserved')
      await change()
      await vault.fetchAllData()
      check(vault.entries.length===2,'Unchanged password created an extra old version')
      await writeBackup(rotatedBackup,token)
    })
  } catch(e) { await report('startup',{ok:false,error:String(e)}) }
  finally {
    try { await report('done') } finally { if (!quitThroughTray) window.__LONG_DECOMPRESS_DESKTOP_E2E__?.requestAppExit() }
  }
}
