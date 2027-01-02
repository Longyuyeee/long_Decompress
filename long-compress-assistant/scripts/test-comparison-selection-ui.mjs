// Run on a private Windows desktop with a disposable portable build.
// The only inputs are local sample ZIPs. Type their paths into the real UI.
// Optional --only=layout,verify,pager,empty,zip,extract,partial,changed selects specific scenarios.
import {launch,work,seven,setView,themes,fullyVisible} from './portable-test-host.mjs'
import {join} from 'node:path'
import {mkdirSync,writeFileSync,readFileSync,readdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'
console.log(work)
const names=['constructor','toString','__proto__','说明.txt',...Array.from({length:54},(_,i)=>'报价'+String(i+1).padStart(2,'0')+'.txt')]
const paths=['一部','二部'].map((part,i)=>{
 const dir=join(work,part)
 mkdirSync(dir)
 for(const file of [...names,part+'.txt'])writeFileSync(join(dir,file),file==='说明.txt'?'相同':part+file)
 const output=join(dir,'资料.zip')
 execFileSync(seven,['a','-tzip',output,'*'],{cwd:dir,windowsHide:true,stdio:'ignore'})
 return output
})
const originals=paths.map(path=>readFileSync(path))
const output=join(work,'提取')
mkdirSync(output)
await launch([],async page=>{
 const session=await page.context().newCDPSession(page)
 const view=i=>setView(page,session,themes[i])
 const shot=async n=>{await delay(400);await page.screenshot({path:join(work,n+'.png')})}
 const id=n=>page.getByTestId(n)
 const get=n=>id('comparison-'+n)
 const q=get('search')
 const state=()=>page.evaluate(()=>{
   const v=document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value
   const s=v.sourceComparison
   return {L:[...s.selected.left],R:[...s.selected.right],tasks:v.task.tasks.map(t=>({source:t.sourceFiles[0],entries:t.selectedEntries,output:t.outputPath,status:t.status,error:t.error})),verified:Object.keys(s.verdicts).length,note:s.verifyNote}
 })
 const panel=get('content-panel')
 const picker=get('source-picker')
 const box=(side,name)=>page.locator('[data-comparison-select="'+side+':'+name+'"]')
 const root=id('source-comparison-page')
 const top=()=>root.evaluate(el=>el.scrollTop=0)
 const esc=async()=>{await page.keyboard.press('Escape');await delay(350)}
 await id('nav-ToolsCenter').click()
 await id('tool-SourceComparison').click()
 await view(0)
 for (const [i,side] of ['left','right'].entries()){
   const input=page.locator('[data-comparison-path="'+side+'"]')
   await input.fill(paths[i])
   await input.press('Enter')
   await page.locator('[data-comparison-password="'+side+'"]').waitFor({state:'attached'})
 }
 await q.waitFor()
 await delay(450)

 const wanted=process.argv.find(arg=>arg.startsWith('--only='))?.slice(7).split(',')
 const enabled=key=>!wanted||wanted.includes(key)
 const open=async()=>{
   await get('retrieve-open').click()
   await get('retrieval-dialog').waitFor()
   await delay(350)
 }
 const close=async()=>{
   await esc()
   await get('retrieval-dialog').waitFor({state:'detached'})
 }
 const row=page.locator('.comparison-row').first()
 const noOverflow=async loc=>{
   const overflow=await loc.evaluate(el=>[el,...el.querySelectorAll('article,.entry,.selection-bar,.actions,.card,.toolbar,.fields,.package-card')].filter(x=>x.clientWidth&&x.scrollWidth>x.clientWidth+2).map(x=>[x.className,x.scrollWidth-x.clientWidth]))
   assert.deepEqual(overflow,[])
 }
 const name='报价01.txt'
 const left=box('left',name),right=box('right',name)
 if(enabled('layout')){
   await shot('compare')
   const label=await picker.locator('summary').innerText()
   for(const part of ['一部','二部'])assert(label.includes(part+' / 资料.zip'))
   for(const i of [4,2,7,1]){
     await view(i);await top();await shot('compare-'+themes[i][0])
     await noOverflow(root)
     const geometry=await row.evaluate(el=>[el.getBoundingClientRect().top, ...[...el.querySelectorAll('input')].map(x=>x.getBoundingClientRect().bottom),innerHeight])
     console.log('layout',themes[i][0],'first row top / checkbox bottoms / viewport',geometry)
     for (const b of await row.locator('input').all()) assert(await fullyVisible(b),'first check clipped or covered '+themes[i][0])
   }
   await view(4)
   await q.fill(name)
   await left.check()
   await right.check()
   await open()
   await shot('small-retrieve')
   await noOverflow(get('retrieval-dialog'))
   assert(await fullyVisible(get('retrieval-confirm')))
   await get('mode-package').click()
   await shot('small-zip')
   await noOverflow(get('retrieval-dialog'))
   assert(await fullyVisible(get('package-prepare')))
   await close()
   await view(0)
   await left.uncheck();await right.uncheck()
   await q.fill('')
   console.log('PASS compact results, first two choices reachable, both dialog actions visible')
 }
 if(enabled('verify')){
   await top()
   await panel.locator('summary').click()
   await get('verify-filtered').click()
   await page.waitForFunction(()=>document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value.sourceComparison.verifyNote.includes('本次核对完成'),undefined,{timeout:30000})
   const result=await state()
   console.log('verified',result.verified,result.note)
   assert.equal(result.verified,names.length)
   await shot('verified')
   const summary=await panel.locator('summary').innerText()
   assert.match(summary,/内容相同 1/)
   assert.match(summary,/内容不同 57/)
   for(const file of names.slice(0,3)){
     await q.fill(file)
     assert.equal(await row.locator('.tag').innerText(),'内容不同')
   }
   await q.fill('not-found')
   await get('filter').selectOption('left_only')
   await get('reset-search').click()
   assert.equal(await q.inputValue(),'')
   assert.equal(await get('filter').inputValue(),'all')
   console.log('PASS all 58 verified, 57 different, 1 equal; filter reset')
 }
 if(enabled('pager')){
   await box('left','__proto__').check()
   await get('next').click()
   await shot('page2')
   assert(await fullyVisible(row.locator('.row-heading')),'first row of second page hidden')
   assert.deepEqual((await state()).L,['__proto__'])
   await get('select-left-page').click()
   // This page has ten rows, but 二部.txt is on the right only.
   const picks=(await state()).L
   assert.equal(picks.length,10)
   assert(!picks.includes('二部.txt'))
   assert(picks.includes('一部.txt'))
   await get('select-left-page').click()
   assert.deepEqual((await state()).L,['__proto__'])
   await get('previous').click()
   assert(await fullyVisible(row.locator('.row-heading')))
   await box('left','__proto__').uncheck()
   await q.fill(name)
   await picker.locator('summary').click()
   const input=page.locator('[data-comparison-path="left"]')
   await input.fill(paths[0]+'.bad')
   await page.locator('[data-comparison-expand="'+name+'"]').click()
   const verify=page.locator('[data-comparison-verify="'+name+'"]')
   assert(await verify.isDisabled())
   assert(await left.isDisabled())
   await input.press('Escape')
   assert(await verify.isEnabled())
   assert.equal(await input.inputValue(),paths[0])
   await page.locator('[data-comparison-expand="'+name+'"]').click()
   await q.press('Escape')
   assert.equal(await q.inputValue(),'')
   console.log('PASS paging, one-sided selection, draft path guards')
 }
 if(enabled('empty')){
   await q.fill(name)
   await left.check();await right.check()
   await open()
   await page.locator('.selection-list summary').first().click()
   await page.locator('.selection-list summary').last().click()
   await shot('retrieve')
   await page.locator('[data-remove-side="left"]').click()
   assert.deepEqual((await state()).R,[name])
   await page.locator('.selected-path button:visible').click()
   await shot('empty')
   assert.match(await get('retrieval-dialog').innerText(),/未添加解压任务/)
   assert.equal(await get('retrieval-go-queue').count(),0)
   assert.equal((await state()).tasks.length,0)
   await page.getByRole('button',{name:'返回选择',exact:true}).click()
   await get('retrieval-dialog').waitFor({state:'detached'})
   console.log('PASS removed last path without a false queue confirmation')
 }
 if(enabled('zip')){
   await q.fill(name)
   await right.check()
   await open()
   await get('mode-package').click()
   assert.equal(await get('package-base').inputValue(),'selected')
   await get('package-base').selectOption('left')
   assert.match(await get('package-options').innerText(),/一部.*未勾选/)
   await get('package-base').selectOption('selected')
   await page.locator('.selection-list article:visible summary').click()
   await shot('zip')
   await get('package-prepare').click()
   await id('zip-edit-review-content').waitFor()
   const destination=join(work,'单份报价.zip')
   await id('zip-edit-output').fill(destination)
   await shot('review')
   await id('zip-edit-save').click()
   await id('zip-edit-browse-result').waitFor({timeout:30000})
   const dir=join(work,'核对新包')
   execFileSync(seven,['x',destination,'-o'+dir],{windowsHide:true,stdio:'ignore'})
   assert.deepEqual(readdirSync(dir),[name])
   assert.equal(readFileSync(join(dir,name),'utf8'),'二部'+name)
   await shot('published')
   await esc()
   await id('zip-edit-review-content').waitFor({state:'detached'})
   console.log('PASS saved ZIP contains exactly one selected file with the second department bytes')
 }
 if(enabled('extract')){
   await q.fill(name)
   await left.check();await right.check()
   await open()
   await get('retrieval-output').fill(output)
   await get('retrieval-confirm').click()
   await get('retrieval-go-queue').waitFor()
   await shot('queued')
   assert.match(await get('retrieval-notice').innerText(),/新增 2 个任务/)
   const plans=(await state()).tasks.filter(t=>paths.includes(t.source))
   assert.equal(plans.length,2)
   assert.equal(new Set(plans.map(t=>t.output)).size,2)
   for(const t of plans){
     assert.deepEqual(t.entries,[name])
     assert.equal(t.status,'pending')
   }
   await get('retrieval-go-queue').click()
   await id('task-row').nth(1).waitFor()
   await id('start-decompression-queue').click()
   await page.locator('[data-testid=task-row] [data-status=completed]').nth(1).waitFor({timeout:35000})
   await shot('completed')
   for(const t of plans){
     assert.deepEqual(readdirSync(t.output),[name])
     assert.equal(readFileSync(join(t.output,name),'utf8'),(t.source===paths[0]?'一部':'二部')+name)
   }
   console.log('PASS only two selected files were extracted, one from each side, byte contents correct')
 }
 if(enabled('partial')){
   const folder=join(work,'本地资料')
   mkdirSync(folder)
   const file=join(folder,name)
   writeFileSync(file,'原稿')
   if(!await root.isVisible()){
     await id('nav-ToolsCenter').click()
     await id('tool-SourceComparison').click()
     await root.waitFor()
   }
   await view(1)
   await top()
   if(!await picker.evaluate(el=>el.open))await picker.locator('summary').click()
   const input=page.locator('[data-comparison-path="left"]')
   await input.fill(folder)
   await input.press('Enter')
   await picker.locator('summary').getByText('本地资料',{exact:true}).waitFor()
   await q.fill(name)
   await left.check();await right.check()
   const n=(await state()).tasks.length
   const dest=join(work,'部分成功')
   mkdirSync(dest)
   await open()
   await get('retrieval-output').fill(dest)
   writeFileSync(file,'修改后的资料')
   await get('retrieval-confirm').click()
   const issue=page.locator('[data-comparison-issue="left"]')
   await issue.waitFor()
   assert.match(await issue.innerText(),/来源已变化/)
   await shot('partial')
   const part=await state()
   assert.deepEqual(part.L,[name])
   assert.deepEqual(part.R,[])
   assert.equal(part.tasks.length,n+1)
   assert.match(await get('retrieval-notice').innerText(),/新增 1 个任务.*还有 1 项/)
   await issue.locator('button').click()
   await input.waitFor()
   assert.equal(await input.inputValue(),folder)
   await input.press('Enter')
   await page.waitForFunction(()=>!document.querySelector('[data-testid=comparison-source-picker]').open)
   await open()
   await get('retrieval-confirm').click()
   await get('retrieval-go-queue').waitFor()
   assert.equal((await state()).tasks.length,n+2)
   await get('retrieval-go-queue').click()
   await id('output-options').locator('summary').click()
   await id('output-options').locator('button').filter({hasText:'整批解压预览'}).click()
   const copy=page.getByText(/从文件夹复制/)
   await copy.waitFor()
   await shot('preview')
   const text=await page.locator('.app-dialog:visible').innerText()
   assert(!/源路径不是普通文件|已知展开量 0 B/.test(text))
   assert.match(text,/从文件夹复制/)
   await page.getByRole('button',{name:'返回队列',exact:true}).click()
   await id('start-decompression-queue').click()
   await page.waitForFunction(n=>{
     const tasks=document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value.task.tasks
     return tasks.filter(t=>t.outputPath.includes('部分成功')&&t.status==='completed').length===n
   },2,{timeout:35000})
   const plans=(await state()).tasks.filter(t=>t.output.includes('部分成功'))
   assert.equal(plans.length,2)
   for(const t of plans){
     assert.deepEqual(readdirSync(t.output),[name])
     assert.equal(readFileSync(join(t.output,name),'utf8'),t.source===folder?'修改后的资料':'二部'+name)
   }
   await shot('resumed')
   console.log('PASS changed directory detected, right task retained, reread and retry yielded two correct outputs')
 }
 if(enabled('changed')){
   const folder=join(work,'排队中修改')
   const dest=join(work,'不应写入')
   mkdirSync(folder);mkdirSync(dest)
   const file=join(folder,name)
   writeFileSync(file,'准备复制')
   if(!await root.isVisible()){
     await id('nav-ToolsCenter').click()
     await id('tool-SourceComparison').click()
     await root.waitFor()
   }
   await top()
   if(!await picker.evaluate(el=>el.open))await picker.locator('summary').click()
   const input=page.locator('[data-comparison-path="left"]')
   await input.fill(folder)
   await input.press('Enter')
   await picker.locator('summary').getByText('排队中修改',{exact:true}).waitFor()
   await q.fill(name)
   await left.check()
   await open()
   await get('retrieval-output').fill(dest)
   await get('retrieval-confirm').click()
   await get('retrieval-go-queue').click()
   writeFileSync(file,'入队以后另存的新报价')
   await id('start-decompression-queue').click()
   await page.waitForFunction(folder=>{
    const tasks=document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value.task.tasks
    return tasks.some(t=>t.sourceFiles[0]===folder && ['failed','completed'].includes(t.status))
   },folder,{timeout:20000})
   const task=(await state()).tasks.find(t=>t.source===folder)
   assert.equal(task.status,'failed')
   assert.match(task.error,/来源已变化/)
   assert.deepEqual(readdirSync(dest),[])
   assert.equal(readFileSync(file,'utf8'),'入队以后另存的新报价')
   await shot('changed')
   console.log('PASS post-queue edit rejected, no stale file written')
 }
 paths.forEach((p,i)=>assert.deepEqual(readFileSync(p),originals[i]))
 console.log('PASS source ZIPs unchanged')
})
