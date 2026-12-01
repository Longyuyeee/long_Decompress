import { restorePendingDrafts } from './event-center-e2e.mjs'
import assert from 'node:assert/strict'
import {createHash,randomUUID,randomBytes} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {existsSync,mkdirSync,readFileSync,writeFileSync,readdirSync,renameSync,copyFileSync} from 'node:fs'
import path from 'node:path'
import {By,Key} from 'selenium-webdriver'

export async function runWimSolid1539Gate({driver,bridge,waitForElement,artifactDirectory,application,root,bundledSevenZip}) {
  const base=path.join(root,'test-results/wim-solid-1539'),progress=path.join(base,'desktop-progress.json'),hash=b=>createHash('sha256').update(b).digest('hex'),sha=p=>hash(readFileSync(p)),binarySha256=sha(application)
  const state=existsSync(progress)?JSON.parse(readFileSync(progress,'utf8')):{version:'1.5.39',binarySha256,sourceCommit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',windowsHide:true}).trim(),work:path.join(base,'ui-'+randomUUID()),native:[],ui:[],screenshots:[],layouts:[]}
  if(state.binarySha256!==binarySha256){
    assert.equal(process.env.WIM_1539_RESUME_FROM,state.binarySha256,'Explicitly acknowledge prior passed evidence identity')
    state.previousIdentities=[...(state.previousIdentities||[]),{binarySha256:state.binarySha256,sourceCommit:state.sourceCommit}]
    state.binarySha256=binarySha256;state.sourceCommit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',windowsHide:true}).trim()
  }
  const work=state.work;mkdirSync(work,{recursive:true})
  const owned=p=>{assert.ok(path.resolve(p).startsWith(path.resolve(work)+path.sep));return p}
  const save=()=>writeFileSync(progress,JSON.stringify(state,null,2))
  const done=(group,kind,data={})=>{state[group].push({kind,binarySha256,...data});save();console.log('wim-1539: '+group+' '+kind)}
  const passed=(group,kind)=>state[group].some(row=>row.kind===kind)
  const tree=(directory,prefix='')=>Object.fromEntries(readdirSync(directory,{withFileTypes:true}).flatMap(entry=>{const name=prefix+entry.name,file=path.join(directory,entry.name);return entry.isDirectory()?Object.entries(tree(file,name+'/')):[[name,sha(file)]]}))
  const invoke=(cmd,args)=>driver.executeAsyncScript('const[cmd,args,done]=arguments,ids=crypto.getRandomValues(new Uint32Array(2));const clean=()=>ids.forEach(id=>Reflect.deleteProperty(window,"_"+id));window["_"+ids[0]]=value=>{clean();done({ok:true,value})};window["_"+ids[1]]=error=>{clean();done({ok:false,error:String(error)})};window.__TAURI_IPC__({cmd,...args,callback:ids[0],error:ids[1]});',cmd,args)
  const ipc=async(cmd,args)=>{const result=await invoke(cmd,args);assert.equal(result.ok,true,result.error);return result.value}
  const click=async target=>{
    for(const toast of await driver.findElements(By.css('.toast-item button'))){try{if(await toast.isDisplayed())await toast.click()}catch{}}
    const element=typeof target==='string'?await waitForElement(target):target
    await driver.wait(()=>driver.executeScript(e=>{e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return !e.disabled&&r.width>0&&r.height>0&&(hit===e||e.contains(hit))},element),15000);await driver.executeScript(e=>e.click(),element)
  }
  const closeRow=async row=>{await click(await row.findElement(By.css('[data-testid="compression-archive-name"]')));await driver.wait(async()=>(await row.findElements(By.css('[data-testid="compression-draft-details"]'))).length===0,10000)}
  const fill=async(selector,value)=>{const e=await waitForElement(selector);await driver.wait(async()=>await e.isEnabled()&&await e.isDisplayed(),35000);await driver.executeScript(e=>e.scrollIntoView({block:'center',behavior:'instant'}),e);await e.sendKeys(Key.chord(Key.CONTROL,'a'),Key.BACK_SPACE);if(value)await e.sendKeys(value)}
  const choose=async(selector,label)=>{await click(selector);for(const option of await driver.findElements(By.css('[role="option"]'))){const strong=await option.findElements(By.css('strong')),text=(await(strong[0]||option).getAttribute('textContent')).trim();if(text===label||text.startsWith(label+'（')){await click(option);return}}throw Error('Missing option '+label)}
  const sizes=async(name,anchor)=>{
    for(const[width,height]of[[1100,700],[760,520]]){
      await driver.manage().window().setRect({width,height});await driver.executeScript(e=>e.scrollIntoView({block:'center',behavior:'instant'}),(typeof anchor==='string'?await waitForElement(anchor):anchor))
      await driver.wait(()=>driver.executeScript(()=>document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).every(a=>a.playState!=='running')),10000)
      const layout=await driver.executeScript(()=>{const d=document.querySelector('[data-testid="compression-draft-details"]');return{width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth-innerWidth,columns:d?[...d.children].map(e=>e.getBoundingClientRect().width):[],panels:[...document.querySelectorAll('[role="dialog"],.browser-page')].map(e=>e.scrollWidth-e.clientWidth)}})
      assert.ok(layout.overflow<=1&&layout.panels.every(value=>value<=1),JSON.stringify(layout));if(name==='inline-config'&&width===1100)assert.ok(Math.abs(layout.columns[0]-layout.columns[1])<=1)
      const file='wim1539-'+name+'-'+width+'x'+height+'.png';writeFileSync(path.join(artifactDirectory,file),Buffer.from(await driver.takeScreenshot(),'base64'));state.screenshots=state.screenshots.filter(value=>value!==file);state.screenshots.push(file);state.layouts=state.layouts.filter(value=>!(value.name===name&&value.width===layout.width&&value.height===layout.height&&value.binarySha256===binarySha256));state.layouts.push({name,binarySha256,...layout});save()
    }await driver.manage().window().setRect({width:1100,height:700})
  }
  const options={preserve_paths:true,overwrite_existing:false,delete_after:false,preserve_timestamps:true,skip_corrupted:false,extract_only_newer:false,file_filter:null,create_subdirectory:false,conflict_policy:'rename',enable_bruteforce:false,bruteforce_wordlists:[],selected_entries:[]}
  const password='SourceKey1539!',newPassword='SolidToZip1539!'
  if(!state.source){
    const source=owned(path.join(work,'资料'));mkdirSync(path.join(source,'项目/空目录'),{recursive:true});writeFileSync(path.join(source,'说明.txt'),'LZMS 界面创建，完整保留目录与内容。\n');writeFileSync(path.join(source,'空文件.txt'),'');writeFileSync(path.join(source,'图标.png'),readFileSync(path.join(root,'src-tauri/icons/32x32.png')));writeFileSync(path.join(source,'pagefile.sys'),'普通用户选择的文件也要保留')
    const chunks=[];for(let c=0;c<128;c++){for(let n=0;n<512;n++)chunks.push(createHash('sha256').update(c+':'+n).digest());chunks.push(Buffer.alloc(16384,65+c%26))}writeFileSync(path.join(source,'项目/数据.bin'),Buffer.concat(chunks))
    state.source=source;state.expected=Object.fromEntries(Object.entries(tree(source)).map(([name,digest])=>['资料/'+name,digest]));state.inputZip=owned(path.join(work,'独立密码原包.zip'));execFileSync(bundledSevenZip,['a','-tzip','-mem=AES256','-p'+password,state.inputZip,'资料'],{cwd:work,windowsHide:true,maxBuffer:4*1024*1024});save()
  }
  const joined=(output,label)=>{if(!output.split)return output.primaryPath;const file=owned(path.join(work,'oracle-'+label+'-'+randomUUID()+'.wim'));writeFileSync(file,Buffer.concat(output.files.map(f=>readFileSync(f.path))));return file}
  const independent=(output,label)=>{
    const file=joined(output,label),data=readFileSync(file);assert.equal(data.subarray(0,8).toString('hex'),'4d5357494d000000');assert.ok(data.readUInt32LE(16)&0x80000);assert.equal(data.readUInt32LE(12),0xe00);assert.equal(data.readUInt32LE(20),131072)
    const table=Number(data.readBigUInt64LE(56)),size=Number(data.readBigUInt64LE(48)&0xffffffffffffffn);assert.equal(data[55]&4,0);let compressed=0
    for(let i=table;i<table+size;i+=50)if(data[i+7]&0x10)compressed++
    assert.ok(compressed>0);const decoded=owned(path.join(work,'independent-'+label+'-'+randomUUID()));mkdirSync(decoded);execFileSync(bundledSevenZip,['x','-y',file,'-o'+decoded],{windowsHide:true,maxBuffer:4*1024*1024});assert.deepEqual(tree(decoded),state.expected);assert.ok(existsSync(path.join(decoded,'资料/项目/空目录')));return{compressedResources:compressed,allIndependentHashes:true,outputFiles:output.files.length}
  }
  const completed=async predicate=>driver.wait(async()=>(await bridge('taskHistory')).find(r=>predicate(r)&&['completed','failed'].includes(r.status))||false,60000)
  const closeConversion=async()=>click(await driver.findElement(By.xpath('//*[@role="dialog"]//button[normalize-space(.)="关闭"]')))
  await driver.manage().setTimeouts({script:180000});await driver.manage().window().setRect({width:1100,height:700})
  if(!passed('native','solid-public-complete-chain')){
    const output=owned(path.join(work,'公共LZMS-'+randomUUID()+'.esd')),published=await ipc('compress_files',{taskId:randomUUID(),files:[state.source],outputPath:output,options:{format:'esd',wim_method:'store',level:6,split_size:65536,preserve_paths:true,verify_after:true,delete_after:false}})
    const evidence=independent(published,'public'),member=published.files[Math.floor(published.files.length/2)].path;assert.ok(published.files.length>2)
    const browse=await ipc('browse_archive',{filePath:member,password:null});assert.equal(browse.format,'WIM');await ipc('test_archive_integrity',{filePath:member,password:null})
    const directory=owned(path.join(work,'公共完整提取'));mkdirSync(directory);await ipc('extract_file',{taskId:randomUUID(),filePath:member,outputPath:directory,password:null,options});assert.deepEqual(tree(directory),state.expected);assert.ok(existsSync(path.join(directory,'资料/项目/空目录')));done('native','solid-public-complete-chain',{published,evidence,directory})
  }
  if(!passed('native','independent-multiple-images')){
    const file=path.join(base,'multi.esd'),probe=JSON.parse(readFileSync(path.join(base,'probe.json'),'utf8'));assert.ok(existsSync(file));
    const listing=await ipc('browse_archive',{filePath:file,password:null});assert.ok(listing.entries.some(e=>e.path==='2/第二镜像/说明.txt'));await ipc('test_archive_integrity',{filePath:file,password:null});
    const preview=await ipc('preview_archive_text',{filePath:file,entryPath:'2/第二镜像/说明.txt',password:null});assert.ok(preview.content);
    const output=owned(path.join(work,'多镜像-'+randomUUID()));mkdirSync(output);await ipc('extract_file',{taskId:randomUUID(),filePath:file,outputPath:output,password:null,options});assert.deepEqual(tree(output),probe.multiExpected);done('native','independent-multiple-images',{allHashes:true,imageNumbersPreserved:true,xmlPreserved:true})
  }
  const creationKind='create-solid-and-results'
  if(!passed('ui',creationKind)){
    await bridge('clearCompressionWorkspace');await click('[data-testid="nav-Compress"]');await bridge('queueDesktopDialogSelections',[[state.source]]);await click('[data-testid="compression-center"] [data-testid="dropzone-folder"]')
    if(!(await driver.findElements(By.css('[data-testid="compression-draft-details"]'))).length)await click('[data-testid="compression-draft-row"] [data-testid="compression-archive-name"],[data-testid="compression-archive-name"]')
    await choose('[data-testid="compression-format-select"]','WIM');await choose('[data-testid="compression-wim-method"]','LZMS · 固实归档');assert.equal(await(await waitForElement('[data-testid="compression-password-input"]')).isEnabled(),false)
    const split=await waitForElement('[data-testid="compression-split-toggle"]');if(!await split.isSelected())await click(split);await fill('[data-testid="compression-split-size"]','1');await fill('[data-testid="compression-output-path"]',work);const name='界面LZMS-'+randomUUID();await fill('[data-testid="compression-filename-input"]',name)
    await sizes(creationKind==='creation-data-accounting'?'inline-config-accounting':'inline-config','[data-testid="compression-wim-method"]');const columns=await driver.executeScript(()=>[...document.querySelector('[data-testid="compression-draft-details"]').children].map(e=>e.getBoundingClientRect().width));assert.ok(Math.abs(columns[0]-columns[1])<=1)
    await click('[data-testid="start-compression"]');const record=await completed(r=>r.outputPath?.includes(name));assert.equal(record.status,'completed',JSON.stringify(record));assert.equal(record.executionConfig.settings.wimMethod,'solid');assert.ok(record.processedBytes>=4194304&&record.totalBytes>=4194304,JSON.stringify(record));const evidence=independent(record.archiveOutput,'ui-create');await sizes(creationKind==='creation-data-accounting'?'creation-result-accounting':'creation-result','[data-testid="compression-draft-details"]');done('ui',creationKind,{record,evidence,columns})
  }
  const published=state.ui.find(r=>r.kind==='create-solid-and-results').record.archiveOutput,parts=published.files.map(f=>f.path)
  if(!passed('ui','new-archive-previews-and-selection')){
    await click('[data-testid="nav-ArchiveBrowser"]');await bridge('queueDesktopDialogSelections',[[parts[1]]]);await click('[data-testid="file-manager-open-archive"],.browser-header-actions .browser-primary');await(await waitForElement('[data-entry-path="资料"],[data-entry-path="资料/"]')).sendKeys(Key.ENTER)
    for(const[kind,name,selector]of[['text','说明.txt','[data-testid="archive-text-preview"]'],['image','图标.png','[data-testid="archive-image-preview"]']]){await click('[data-entry-path="资料/'+name+'"] .preview-trigger');await waitForElement(selector);if(kind==='text')assert.match(await(await waitForElement(selector)).getText(),/LZMS/);await sizes(kind+'-preview',selector);await click('.preview-close')}
    await fill('.browser-search input','.');const all=await waitForElement('.browser-table-head .browser-checkbox');if((await all.getAttribute('class')).includes('checked'))await click(all);await fill('.browser-search input','资料/说明.txt');await click('[data-entry-path="资料/说明.txt"] .browser-checkbox')
    const output=owned(path.join(work,'界面所选-'+randomUUID()));mkdirSync(output);await bridge('queueDesktopDialogSelections',[output]);await click('.output-target');await click('footer .browser-primary');const record=await completed(r=>r.outputPath===output);assert.equal(record.status,'completed',JSON.stringify(record));assert.deepEqual(tree(output),{'资料/说明.txt':state.expected['资料/说明.txt']});done('ui','new-archive-previews-and-selection',{record,independentHash:true})
  }
  if(!passed('ui','new-volume-missing-recovery')){
    await bridge('clearTasks');await click('[data-testid="nav-Decompress"]');await bridge('queueDesktopDialogSelections',[[parts[1]]]);await click('[data-testid="dropzone-file"]');const task=await driver.wait(async()=>(await bridge('extractionRecoveryTasks'))[0]||false,15000),missing=parts[1],backup=owned(missing+'.owned-original');renameSync(missing,backup);let failed
    try{await click('[data-testid="start-decompression-queue"]');failed=await driver.wait(async()=>(await bridge('taskHistory')).find(r=>r.id===task.id&&r.status==='failed')||false,30000)}finally{renameSync(backup,missing)}
    assert.match(failed.errorMessage,/分卷|incomplete|missing/);await click('[data-testid="retry-batch-failures"]');const output=owned(path.join(work,'补齐LZMS-'+randomUUID()));mkdirSync(output);await fill('[data-testid="retry-output"]',output);const sub=await waitForElement('[data-testid="retry-subfolder"]');if(await sub.isSelected())await click(sub);await sizes('missing-recovery','[role="dialog"]');await click('[data-testid="create-retry-drafts"]');await driver.wait(async()=>(await(await waitForElement('[role="dialog"]')).getText()).includes('已创建新任务'),15000);await click(await driver.findElement(By.xpath('//*[@role="dialog"]//button[contains(.,"返回队列确认并启动")]')))
    const retry=(await bridge('extractionRecoveryTasks')).find(r=>r.retryOfTaskId===task.id);assert.equal(retry.status,'pending');await click('[data-testid="start-decompression-queue"]');const record=await completed(r=>r.id===retry.id);assert.equal(record.status,'completed',JSON.stringify(record));assert.deepEqual(tree(output),state.expected);assert.deepEqual((await bridge('taskHistory')).find(r=>r.id===failed.id),failed);done('ui','new-volume-missing-recovery',{record,oldFailurePreserved:true})
  }
  for(const target of(process.env.WIM_1539_LAYOUT_ONLY==='1'?['esd']:['esd','zip'])){
    const kind=process.env.WIM_1539_LAYOUT_ONLY==='1'?'conversion-wim-method-placement':'conversion-'+target;if(passed('ui',kind))continue
    await click('[data-testid="nav-Compress"]');await click('[data-testid="open-archive-conversion"]');await bridge('queueDesktopDialogSelections',[[target==='esd'?state.inputZip:state.native.find(r=>r.kind==='solid-public-complete-chain').published.files.at(-1).path]]);await click('[data-testid="conversion-choose-source"]');const item=(await driver.findElements(By.css('[data-testid="conversion-item"]'))).at(-1),row=await item.findElement(By.css('[data-testid="conversion-row"]'));if(await row.getAttribute('aria-expanded')!=='true')await click(row)
    await choose('[data-testid="conversion-format"]',target==='esd'?'ESD':target.toUpperCase());if(target==='esd'){assert.match(await(await waitForElement('[data-testid="conversion-wim-method"]')).getText(),/固实归档/);await fill('[data-testid="conversion-source-password"]',password);await fill('[data-testid="conversion-split"]','1');await(await waitForElement('[data-testid="conversion-split"]')).sendKeys(Key.TAB)}else await fill('[data-testid="conversion-password"]',newPassword)
    const output=owned(path.join(work,'界面转换-'+randomUUID()+'.'+target));await fill('[data-testid="conversion-output"]',output);if(process.env.WIM_1539_LAYOUT_ONLY==='1'){const bounds=await driver.executeScript(()=>{const format=document.querySelector('[data-testid="conversion-format"]').getBoundingClientRect(),method=document.querySelector('[data-testid="conversion-wim-method"]').getBoundingClientRect();return{delta:Math.abs(format.top-method.top),next:method.left>format.left}});assert.ok(bounds.delta<24&&bounds.next,JSON.stringify(bounds))}
    await sizes(process.env.WIM_1539_LAYOUT_ONLY==='1'?'conversion-wim-method-placement':'conversion-'+target+'-config',process.env.WIM_1539_LAYOUT_ONLY==='1'?'[data-testid="conversion-wim-method"]':item);await click('[data-testid="conversion-start"]');const wanted=output.replaceAll('\\','/').toLowerCase(),record=await completed(r=>[wanted,wanted+'.001'].includes(r.outputPath?.replaceAll('\\','/').toLowerCase()));assert.equal(record.status,'completed',JSON.stringify(record))
    let evidence;if(target==='esd'){assert.equal(record.executionConfig.wimMethod,'solid');evidence=independent(record.archiveOutput,'converted')}else{const request=owned(path.join(work,'zip-request.json')),result=owned(path.join(work,'zip-result.json'));writeFileSync(request,JSON.stringify({type:'zip',file:output,password:newPassword,expectedFiles:state.expected,emptyDirectory:'资料/项目/空目录'}));execFileSync('python',[path.join(root,'scripts/verify-tar-lzma-1524.py'),request,result],{windowsHide:true,timeout:30000,maxBuffer:4*1024*1024});evidence=JSON.parse(readFileSync(result,'utf8'))}
    await sizes(process.env.WIM_1539_LAYOUT_ONLY==='1'?'conversion-wim-placement-result':'conversion-'+target+'-result',item);done('ui',kind,{record,evidence});await closeConversion()
  }
  if(!passed('ui','bulk-method-and-draft-recovery')){
    await bridge('clearCompressionWorkspace');await bridge('clearTasks');await click('[data-testid="nav-Compress"]');await bridge('queueDesktopDialogSelections',[[path.join(state.source,'项目/数据.bin'),path.join(state.source,'说明.txt')]]);await click('[data-testid="compression-center"] [data-testid="dropzone-file"]');for(const box of await driver.findElements(By.css('[data-testid="compression-group-checkbox"]')))await click(box)
    await click('[data-testid="batch-config-bar"] button[aria-haspopup="dialog"]');await choose('[data-testid="batch-format"]','WIM');await choose('[data-testid="batch-wim-method"]','LZMS · 固实归档');await sizes('batch-method','[role="dialog"]');await click('[data-testid="batch-config-apply"]');await driver.wait(async()=>(await driver.findElements(By.css('[role="dialog"]'))).length===0,10000)
    const row=(await driver.findElements(By.css('[data-testid="compression-draft-row"]')))[0];if(!(await row.findElements(By.css('[data-testid="compression-draft-details"]'))).length)await click(await row.findElement(By.css('[data-testid="compression-archive-name"]')));await choose('[data-testid="compression-format-select"]','ESD');await closeRow(row)
    const saved=await driver.wait(()=>driver.executeScript(()=>{try{const s=JSON.parse(localStorage.getItem('long-pending-archive-drafts-v1'));return s?.compression.files.length===2?s:null}catch{return null}}),15000);assert.deepEqual(saved.compression.files.map(f=>f.settings.format).sort(),['esd','wim']);await driver.navigate().refresh();await restorePendingDrafts(driver)
    const rows=await driver.findElements(By.css('[data-testid="compression-draft-row"]'));assert.equal(rows.length,2);const methods=[];for(const item of rows){const open=(await item.findElements(By.css('[data-testid="compression-draft-details"]'))).length;if(!open)await click(await item.findElement(By.css('[data-testid="compression-archive-name"]')));methods.push(await driver.wait(async()=>{const text=await(await waitForElement('[data-testid="compression-wim-method"]')).getText();return /固实归档/.test(text)?text:false},10000));await closeRow(item)}assert.ok(methods.every(m=>m.includes('固实归档')));await sizes('restored-drafts','[data-testid="compression-center"]');done('ui','bulk-method-and-draft-recovery',{methods,noImplicitStart:true})
  }
  state.completedAt=new Date().toISOString();save();writeFileSync(path.join(artifactDirectory,'wim-solid-1539-results.json'),JSON.stringify(state,null,2))
}
