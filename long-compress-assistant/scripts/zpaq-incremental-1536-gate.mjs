import { discardPendingDrafts, restorePendingDrafts } from './event-center-e2e.mjs'
import assert from 'node:assert/strict'
import {createHash,randomUUID,randomBytes} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {existsSync,mkdirSync,readFileSync,writeFileSync,readdirSync,renameSync,copyFileSync} from 'node:fs'
import path from 'node:path'
import {By,Key} from 'selenium-webdriver'

export async function runZpaqIncremental1536Gate({driver,bridge,waitForElement,artifactDirectory,application,root,bundledSevenZip}) {
  const base=path.join(root,'test-results/zpaq-incremental-1536'),progress=path.join(base,'desktop-progress.json'),hash=b=>createHash('sha256').update(b).digest('hex'),sha=p=>hash(readFileSync(p)),binarySha256=sha(application)
  const state=existsSync(progress)?JSON.parse(readFileSync(progress,'utf8')):{version:'1.5.36',binarySha256,sourceCommit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',windowsHide:true}).trim(),work:path.join(base,'ui-'+randomUUID()),native:[],ui:[],screenshots:[],layouts:[]}
  if(state.binarySha256!==binarySha256){
    assert.equal(process.env.ZPAQ_1536_RESUME_FROM,state.binarySha256,'Acknowledge the earlier completed chains before continuing affected drafts only')
    state.layouts=state.layouts.map(row=>({...row,binarySha256:row.binarySha256||state.binarySha256}))
    state.previousIdentities=[...(state.previousIdentities||[]),{binarySha256:state.binarySha256,sourceCommit:state.sourceCommit}]
    state.binarySha256=binarySha256;state.sourceCommit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',windowsHide:true}).trim()
  }
  const work=state.work;mkdirSync(work,{recursive:true})
  const owned=p=>{assert.ok(path.resolve(p).startsWith(path.resolve(work)+path.sep));return p}
  const save=()=>writeFileSync(progress,JSON.stringify(state,null,2))
  const done=(group,kind,data={})=>{state[group].push({kind,binarySha256,...data});save();console.log('zpaq-incremental-1536: '+group+' '+kind)}
  const passed=(group,kind)=>state[group].some(row=>row.kind===kind)
  const tree=(directory,prefix='')=>Object.fromEntries(readdirSync(directory,{withFileTypes:true}).flatMap(entry=>{const name=prefix+entry.name,file=path.join(directory,entry.name);return entry.isDirectory()?Object.entries(tree(file,name+'/')):[[name,sha(file)]]}))
  const invoke=(cmd,args)=>driver.executeAsyncScript('const[cmd,args,done]=arguments,ids=crypto.getRandomValues(new Uint32Array(2));const clean=()=>ids.forEach(id=>Reflect.deleteProperty(window,"_"+id));window["_"+ids[0]]=value=>{clean();done({ok:true,value})};window["_"+ids[1]]=error=>{clean();done({ok:false,error:String(error)})};window.__TAURI_IPC__({cmd,...args,callback:ids[0],error:ids[1]});',cmd,args)
  const ipc=async(cmd,args)=>{const result=await invoke(cmd,args);assert.equal(result.ok,true,result.error);return result.value}
  const click=async target=>{
    for(const toast of await driver.findElements(By.css('.toast-item button'))){try{if(await toast.isDisplayed())await toast.click()}catch{}}
    const element=typeof target==='string'?await waitForElement(target):target
    await driver.wait(()=>driver.executeScript(e=>{e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return !e.disabled&&r.width>0&&r.height>0&&(hit===e||e.contains(hit))},element),15000);await driver.executeScript(e=>e.click(),element)
  }
  const fill=async(selector,value)=>{const e=await waitForElement(selector);await driver.wait(async()=>await e.isEnabled()&&await e.isDisplayed(),35000);await driver.executeScript(e=>e.scrollIntoView({block:'center',behavior:'instant'}),e);await e.sendKeys(Key.chord(Key.CONTROL,'a'),Key.BACK_SPACE);if(value)await e.sendKeys(value)}
  const choose=async(selector,label)=>{await click(selector);for(const option of await driver.findElements(By.css('[role="option"]'))){const strong=await option.findElements(By.css('strong')),text=(await(strong[0]||option).getAttribute('textContent')).trim();if(text===label||text.startsWith(label+'（')){await click(option);return}}throw Error('Missing option '+label)}
  const sizes=async(name,anchor)=>{
    for(const[width,height]of[[1100,700],[760,520]]){
      await driver.manage().window().setRect({width,height});await driver.executeScript(e=>e.scrollIntoView({block:'center',behavior:'instant'}),(typeof anchor==='string'?await waitForElement(anchor):anchor))
      await driver.wait(()=>driver.executeScript(()=>document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).every(a=>a.playState!=='running')),10000)
      const layout=await driver.executeScript(()=>({width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth-innerWidth,panels:[...document.querySelectorAll('[role="dialog"],.browser-page')].map(e=>e.scrollWidth-e.clientWidth)}))
      assert.ok(layout.overflow<=1&&layout.panels.every(v=>v<=1),JSON.stringify(layout))
      const file='zpaq1536-'+name+'-'+width+'x'+height+'.png';writeFileSync(path.join(artifactDirectory,file),Buffer.from(await driver.takeScreenshot(),'base64'));state.screenshots=[...new Set([...state.screenshots,file])];state.layouts=state.layouts.filter(row=>!(row.name===name&&row.width===layout.width&&row.height===layout.height&&row.binarySha256===binarySha256));state.layouts.push({name,binarySha256,...layout});save()
    }await driver.manage().window().setRect({width:1100,height:700})
  }
  const fixtures=path.join(root,'tests/fixtures/archives/zpaq-snapshots-1530'),manifest=JSON.parse(readFileSync(path.join(fixtures,'manifest.json'),'utf8')),password=manifest.password,original=manifest.cases.find(c=>c.encrypted),plain=manifest.cases.find(c=>!c.encrypted),tool=path.join(root,'test-results/zpaq-volumes-1526/upstream/zpaq64.exe')
  assert.equal(sha(tool),manifest.toolSha256)
  const options={preserve_paths:true,overwrite_existing:false,delete_after:false,preserve_timestamps:true,skip_corrupted:false,extract_only_newer:false,file_filter:null,create_subdirectory:false,conflict_policy:'rename',enable_bruteforce:false,bruteforce_wordlists:[],selected_entries:[]}
  if(!state.source){
    const folder=owned(path.join(work,'来源'));mkdirSync(folder);const source=owned(path.join(folder,'说明.txt'));writeFileSync(source,'v1.5.36 通过界面更新密码备份，旧文件与历史保留。\n')
    const originalPath=path.join(fixtures,original.file);assert.equal(sha(originalPath),original.sha256);const data=readFileSync(originalPath),parts=[]
    for(let offset=0,n=1;offset<data.length;n++){const length=n===1?7:n===2?13:32749,file=owned(path.join(folder,'原备份.zpaq.'+String(n).padStart(3,'0')));writeFileSync(file,data.subarray(offset,offset+length));parts.push(file);offset+=length}
    state.source=source;state.parts=parts;state.expected={...original.snapshots.at(-1).expected,'资料/说明.txt':sha(source)};save()
  }
  const member=state.parts[Math.floor(state.parts.length/2)]
  const independent=(published,label,secret,expected=state.expected,version)=>{
    let source=published.primaryPath;if(published.split){source=owned(path.join(work,'oracle-'+label+'-'+randomUUID()+'.zpaq'));writeFileSync(source,Buffer.concat(published.files.map(f=>readFileSync(f.path))))}
    const out=owned(path.join(work,'independent-'+label+'-'+randomUUID()));mkdirSync(out);execFileSync(tool,['x',source,'-to',out,...(secret?['-key',secret]:[]),...(version?['-until',String(version)]:[])],{windowsHide:true,timeout:60000,maxBuffer:4*1024*1024});assert.deepEqual(tree(out),expected);assert.ok(existsSync(path.join(out,'资料/空目录')));return{toolSha256:sha(tool),completeHashes:true,version:version||'latest',output:out}
  }
  const completed=async predicate=>driver.wait(async()=>(await bridge('taskHistory')).find(r=>predicate(r)&&['completed','failed','cancelled'].includes(r.status))||false,90000)
  const closeConversion=async()=>click(await driver.findElement(By.xpath('//*[@role="dialog"]//button[normalize-space(.)="关闭"]')))
  await driver.manage().setTimeouts({script:180000});await driver.manage().window().setRect({width:1100,height:700})
  if(process.env.ZPAQ_1536_VISUAL_ONLY==='1'){
    const noChange=state.ui.find(r=>r.kind==='history-redo-failure-correction-and-no-change').noChange
    await click('[data-testid="nav-History"]')
    const row=await driver.wait(async()=>{for(const row of await driver.findElements(By.css('[data-testid="history-record-row"]')))if((await row.getText()).includes(path.basename(noChange.outputPath)))return row;return false},15000)
    await click(row);const summary=await waitForElement('[data-testid="zpaq-update-summary"]');assert.match(await summary.getText(),/未新增快照/);await sizes('unchanged-result',summary);state.visualResultCorrection={binarySha256,at:new Date().toISOString(),unchangedHistoryResult:true};save();return
  }
  if(!passed('native','public-plain-and-unchanged')){
    const source=path.join(fixtures,plain.file),output=owned(path.join(work,'普通更新-'+randomUUID()+'.zpaq')),args={taskId:randomUUID(),sourcePath:source,sources:[state.source],archivePrefix:'资料',outputPath:output,sourcePassword:null,level:1,splitSize:null}
    const published=await ipc('update_zpaq_archive',args);assert.equal(published.updateSummary.baseSnapshots,3);assert.equal(published.updateSummary.snapshots,4);const evidence=independent(published,'plain','');const noChange=await ipc('update_zpaq_archive',{...args,taskId:randomUUID(),sourcePath:output,outputPath:owned(path.join(work,'普通无变化-'+randomUUID()+'.zpaq'))});assert.equal(noChange.updateSummary.unchanged,true);assert.equal(sha(noChange.primaryPath),sha(output));assert.equal(sha(source),plain.sha256);done('native','public-plain-and-unchanged',{published,noChange,evidence})
  }
  if(!passed('ui','password-numeric-update')){
    await click('[data-testid="nav-Compress"]');await click('[data-testid="open-zpaq-update"]');await bridge('queueDesktopDialogSelections',[[member]]);await click('[data-testid="conversion-choose-source"]');await waitForElement('[data-testid="zpaq-update-fields"]')
    const row=await waitForElement('[data-testid="conversion-row"]');await click(row);assert.equal((await driver.findElements(By.css('[data-testid="zpaq-update-fields"]'))).length,0);await click(row)
    await bridge('queueDesktopDialogSelections',[[state.source]]);await click('[data-testid="zpaq-update-add-files"]');await fill('[data-testid="zpaq-update-prefix"]','资料');await fill('[data-testid="zpaq-update-password"]',password);await fill('[data-testid="zpaq-update-split"]','0.0625');await(await waitForElement('[data-testid="zpaq-update-split"]')).sendKeys(Key.TAB)
    const output=owned(path.join(work,'密码数字更新-'+randomUUID()+'.zpaq'));await fill('[data-testid="conversion-output"]',output);await sizes('update-mapping','[data-testid="zpaq-update-sources"]');await click('[data-testid="conversion-start"]')
    const record=await completed(r=>r.outputPath?.startsWith(output));assert.equal(record.status,'completed',JSON.stringify(record));assert.equal(record.archiveOutput.split,true);assert.equal(record.archiveOutput.updateSummary.snapshots,4);assert.equal(record.executionConfig.operation,'zpaq-update');assert.ok(!JSON.stringify(record).includes(password));assert.equal(hash(Buffer.concat(state.parts.map(p=>readFileSync(p)))),original.sha256)
    const evidence=independent(record.archiveOutput,'new-password',password),oldEvidence=independent(record.archiveOutput,'old-history',password,original.snapshots[0].expected,1);await sizes('update-result','[data-testid="zpaq-update-summary"]');done('ui','password-numeric-update',{record,evidence,oldEvidence});await closeConversion()
  }
  const updated=state.ui.find(r=>r.kind==='password-numeric-update').record,updatedMember=updated.archiveOutput.files.at(-1).path
  async function openBrowser(version){
    await click('[data-testid="nav-ArchiveBrowser"]');await bridge('queueDesktopDialogSelections',[[updatedMember]]);await click('[data-testid="file-manager-open-archive"],.browser-header-actions .browser-primary');await fill('.browser-toolbar input[type="password"]',password);await click('.browser-toolbar button[title="重新读取"]');const select=await waitForElement('.browser-page [data-testid="zpaq-snapshot-select"]');await driver.wait(()=>select.isEnabled(),30000);await driver.executeScript((e,v)=>{e.value=String(v);e.dispatchEvent(new Event('change',{bubbles:true}))},select,version);await driver.wait(async()=>{const current=await waitForElement('.browser-page [data-testid="zpaq-snapshot-select"]');return await current.isEnabled()&&(await current.getAttribute('value'))===String(version)},30000)
  }
  if(!passed('ui','browse-preview-selected-and-complete-extraction')){
    await openBrowser(4);await(await waitForElement('[data-entry-path="资料/"],[data-entry-path="资料"]')).sendKeys(Key.ENTER);await click('[data-entry-path="资料/说明.txt"] .preview-trigger');await waitForElement('[data-testid="archive-text-preview"]');assert.match(await(await waitForElement('[data-testid="archive-text-preview"]')).getText(),/v1.5.36/);await sizes('new-preview','[data-testid="archive-text-preview"]');await click('.preview-close')
    await fill('.browser-search input','资料/说明.txt');await click('[data-entry-path="资料/说明.txt"] .browser-checkbox');const output=owned(path.join(work,'界面所选-'+randomUUID()));mkdirSync(output);await bridge('queueDesktopDialogSelections',[output]);await click('.output-target');await click('footer .browser-primary');const record=await completed(r=>r.outputPath===output);assert.equal(record.status,'completed',JSON.stringify(record));assert.deepEqual(tree(output),{'资料/说明.txt':state.expected['资料/说明.txt']})
    await ipc('test_archive_integrity',{filePath:updatedMember,password});const full=owned(path.join(work,'完整新包提取'));mkdirSync(full);await ipc('extract_file',{taskId:randomUUID(),filePath:updatedMember,outputPath:full,password,options});assert.deepEqual(tree(full),state.expected)
    await openBrowser(1);await sizes('old-snapshot','[data-testid="zpaq-snapshot-picker"]');done('ui','browse-preview-selected-and-complete-extraction',{record,full,newAndOldHistory:true})
  }
  if(!passed('ui','updated-archive-content-conversion')){
    await openBrowser(4);await click('[data-testid="zpaq-snapshot-convert"]');await choose('[data-testid="conversion-format"]','ZIP');const output=owned(path.join(work,'新快照转换-'+randomUUID()+'.zip'));await fill('[data-testid="conversion-output"]',output);await click('[data-testid="conversion-start"]');const record=await completed(r=>r.outputPath===output);assert.equal(record.status,'completed',JSON.stringify(record));const decode=owned(path.join(work,'独立ZIP回解'));execFileSync(bundledSevenZip,['x','-y',output,'-o'+decode],{windowsHide:true,maxBuffer:4*1024*1024});assert.deepEqual(tree(decode),state.expected);done('ui','updated-archive-content-conversion',{record,completeIndependentHashes:true});await closeConversion()
  }
  if(!passed('ui','history-redo-failure-correction-and-no-change')){
    await click('[data-testid="nav-History"]');const findRow=async id=>{for(const row of await driver.findElements(By.css('[data-testid="history-record-row"]')))if((await row.getText()).includes(id)&&(await row.getText()).includes('ZPAQ 增量更新'))return row;return false};const row=await driver.wait(()=>findRow(path.basename(updated.outputPath)),15000);await click(await row.findElement(By.css('[data-testid="history-conversion-retry"]')))
    await waitForElement('[data-testid="zpaq-update-fields"]');assert.equal(await(await waitForElement('[data-testid="zpaq-update-password"]')).getAttribute('value'),'');assert.equal(await(await waitForElement('[data-testid="zpaq-update-prefix"]')).getAttribute('value'),'资料');await fill('[data-testid="zpaq-update-password"]',password)
    const output=owned(path.join(work,'历史重做-'+randomUUID()+'.zpaq'));await fill('[data-testid="conversion-output"]',output);const backup=owned(state.source+'.owned-original');renameSync(state.source,backup);let failed
    try{await click('[data-testid="conversion-start"]');failed=await completed(r=>r.outputPath?.startsWith(output));assert.equal(failed.status,'failed')}finally{renameSync(backup,state.source)}
    await click(await driver.findElement(By.xpath('//*[@role="dialog"]//button[contains(.,"调整后再次更新")]')));await fill('[data-testid="zpaq-update-password"]',password);await click('[data-testid="conversion-start"]');const record=await completed(r=>r.retryOfTaskId===updated.id&&r.id!==failed.id&&r.status==='completed');assert.deepEqual((await bridge('taskHistory')).find(r=>r.id===failed.id),failed);assert.equal(record.archiveOutput.updateSummary.snapshots,4);await closeConversion()
    await click('[data-testid="nav-Compress"]');await click('[data-testid="open-zpaq-update"]');await bridge('queueDesktopDialogSelections',[[updatedMember]]);await click('[data-testid="conversion-choose-source"]');await bridge('queueDesktopDialogSelections',[[state.source]]);await click('[data-testid="zpaq-update-add-files"]');await fill('[data-testid="zpaq-update-prefix"]','资料');await fill('[data-testid="zpaq-update-password"]',password);const unchanged=owned(path.join(work,'密码无变化-'+randomUUID()+'.zpaq'));await fill('[data-testid="conversion-output"]',unchanged);await click('[data-testid="conversion-start"]');const noChange=await completed(r=>r.outputPath===unchanged);assert.equal(noChange.status,'completed',JSON.stringify(noChange));assert.equal(noChange.archiveOutput.updateSummary.unchanged,true);assert.equal(sha(unchanged),hash(Buffer.concat(updated.archiveOutput.files.map(f=>readFileSync(f.path)))));await sizes('unchanged-result',await(await driver.findElements(By.css('[data-testid="conversion-item"]'))).at(-1).findElement(By.css('[data-testid="zpaq-update-summary"]')));done('ui','history-redo-failure-correction-and-no-change',{failed,record,noChange});await closeConversion()
  }
  if(!passed('native','real-public-pause-resume-and-cancel')){
    const large=owned(path.join(work,'large.bin'));writeFileSync(large,randomBytes(16*1024*1024));const source=path.join(fixtures,plain.file),output=owned(path.join(work,'暂停继续-'+randomUUID()+'.zpaq')),taskId=randomUUID(),args={taskId,sourcePath:source,sources:[large],archivePrefix:'',outputPath:output,sourcePassword:null,level:6,splitSize:null}
    const begin=async args=>driver.executeScript(args=>{const ids=crypto.getRandomValues(new Uint32Array(2));window.__zpaq1536Result=null;const clean=()=>ids.forEach(id=>Reflect.deleteProperty(window,'_'+id));window['_'+ids[0]]=value=>{clean();window.__zpaq1536Result={ok:true,value}};window['_'+ids[1]]=error=>{clean();window.__zpaq1536Result={ok:false,error:String(error)}};window.__TAURI_IPC__({cmd:'update_zpaq_archive',...args,callback:ids[0],error:ids[1]})},args)
    await begin(args);await ipc('pause_archive_task',{taskId});try{await new Promise(r=>setTimeout(r,300));assert.equal(await driver.executeScript(()=>window.__zpaq1536Result),null)}finally{await ipc('resume_archive_task',{taskId})}const result=await driver.wait(()=>driver.executeScript(()=>window.__zpaq1536Result),90000);assert.equal(result.ok,true,result.error);assert.equal(result.value.updateSummary.snapshots,4)
    const cancelId=randomUUID(),cancelOutput=owned(path.join(work,'取消-'+randomUUID()+'.zpaq'));await begin({...args,taskId:cancelId,outputPath:cancelOutput});await driver.wait(()=>driver.executeScript(()=>window.__zpaq1536Result===null),10000);await ipc('cancel_compression',{taskId:cancelId});const cancelled=await driver.wait(()=>driver.executeScript(()=>window.__zpaq1536Result),15000);assert.equal(cancelled.ok,false);assert.match(cancelled.error,/取消|cancel/i);assert.equal(existsSync(cancelOutput),false);assert.equal(sha(source),plain.sha256);done('native','real-public-pause-resume-and-cancel',{pausedMilliseconds:300,published:result.value,cancelled,originalPreserved:true})
  }
  if(!passed('ui','bulk-update-draft-recovery')){
    await discardPendingDrafts(driver)
    await bridge('clearTasks');await click('[data-testid="nav-Compress"]');await click('[data-testid="open-zpaq-update"]');await bridge('queueDesktopDialogSelections',[[path.join(fixtures,plain.file),member]]);await click('[data-testid="conversion-choose-source"]')
    const rows=await driver.findElements(By.css('[data-testid="conversion-item"]'));for(const row of rows){if((await row.findElements(By.css('[data-testid="conversion-checkbox"]'))).length&&await(await row.findElement(By.css('[data-testid="conversion-checkbox"]'))).isEnabled()){const toggle=await row.findElement(By.css('[data-testid="conversion-row"]'));if(await toggle.getAttribute('aria-expanded')!=='true')await click(toggle);const e=await row.findElement(By.css('[data-testid="zpaq-update-add-files"]'));await bridge('queueDesktopDialogSelections',[[state.source]]);await click(e);await click(toggle)}}
    await click('[data-testid="conversion-batch-config"]');assert.equal((await driver.findElements(By.css('[data-testid="conversion-batch-format"]'))).length,0);await choose('[data-testid="conversion-batch-level"]','3');await sizes('batch-update','[data-testid="conversion-batch-fields"]');await click('[data-testid="conversion-batch-apply"]');await closeConversion()
    const saved=await driver.wait(()=>driver.executeScript(()=>{try{const s=JSON.parse(localStorage.getItem('long-pending-archive-drafts-v1'));return s?.conversion?.items?.length===2?s:null}catch{return null}}),15000);assert.ok(saved.conversion.items.every(i=>i.intent==='zpaq-update'&&i.settings.level===3&&i.settings.updateSources.length===1));assert.ok(!JSON.stringify(saved).includes(password));await driver.navigate().refresh();await restorePendingDrafts(driver);await waitForElement('[data-testid="archive-conversion"]');assert.equal((await driver.findElements(By.css('[data-testid="conversion-item"]'))).length,2);assert.equal((await bridge('taskHistory')).filter(r=>r.status==='running').length,0);await sizes('recovered-drafts','[data-testid="archive-conversion"]');done('ui','bulk-update-draft-recovery',{noImplicitStart:true,saved})
  }
  state.completedAt=new Date().toISOString();save();writeFileSync(path.join(artifactDirectory,'zpaq-incremental-1536-results.json'),JSON.stringify(state,null,2))
}
