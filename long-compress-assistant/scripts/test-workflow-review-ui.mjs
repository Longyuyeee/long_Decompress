// Use scripts/private_desktop.py with a disposable Windows portable build.
// Supply only the native file picker's result. All workflow IPC, disk operations,
// ZIP creation and verification are real. Optional --only=layout,run,resume,retry,password,exit.
import {launch,work,seven,setView,themes,fullyVisible} from './portable-test-host.mjs'
import {join} from 'node:path'
import {mkdirSync,writeFileSync,readFileSync,existsSync,readdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'
console.log(work)
const files=['报告.txt','账单.csv','配置.json','扫描件.jpg','说明.md']
const input=join(work,'一部','项目资料'),output=join(work,'归档')
mkdirSync(input,{recursive:true})
mkdirSync(output)
for(const name of files)writeFileSync(join(input,name),'内容 '+name)
const missing=join(work,'不存在')
let expectPasswordPrompt=false
await launch([],async page=>{
 const id=n=>page.getByTestId(n)
 const get=n=>id('workflow-'+n)
 const q=get('plan-name'),run=get('run-open'),submit=get('run-confirm'),out=get('output')
 const session=await page.context().newCDPSession(page)
 const view=i=>setView(page,session,themes[i])
 const shot=async n=>{await delay(410);await page.screenshot({path:join(work,n+'.png')})}
 const esc=async()=>{await page.keyboard.press('Escape');await delay(350)}
 const state=()=>page.evaluate(()=>{
    const s=document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value.workflows
    const r=s.runs[0]
    return {name:s.draft.name,plans:s.plans.length,ext:s.draft.steps[0].extensions,count:s.runs.length,
      busy:s.busy,workspace:s.workspace,error:s.error,status:r?.status,out:r?.steps.at(-1).outputs.map(x=>x.path)}
 })
 const done=async()=>{await page.waitForFunction(()=>!document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value.workflows.busy,undefined,{timeout:35000});await delay(350)}
 const pick=async(btn,value)=>{
   await page.evaluate(value=>{
     const host=window.chrome.webview
     const orig=host.postMessage
     const intercept=function(message,...args){
       const payload=typeof message==='string'?JSON.parse(message):message
       if(payload?.__tauriModule==='Dialog'&&payload?.message?.cmd==='openDialog'){
         host.postMessage=orig
         queueMicrotask(()=>window['_'+payload.callback](value))
         return
       }
       return orig.call(host,message,...args)
     }
     host.postMessage=intercept
     if(host.postMessage!==intercept)throw Error('Picker boundary unavailable')
   },value)
   await get(btn).click()
   await delay(320)
 }
 const dated=async()=>{
   await get('new-open').click()
   await get('template-dated').click()
   await delay(500)
 }
 await id('nav-ToolsCenter').click()
 await id('tool-Workflows').click()
 await get('page').waitFor()
 await view(0)
 await dated()
 await q.fill('一部资料归档')
 await get('save').click()
 await page.waitForFunction(()=>document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value.workflows.plans.length===1)

 const requested=process.argv.find(x=>x.startsWith('--only='))?.slice(7).split(',')
 const enabled=key=>!requested || requested.includes(key)
 const pageBody=get('page')
 const list=page.locator('.source-list')
 const clear=get('clear-sources')
 const dialog=get('run-dialog')
 const top=async loc=>loc.evaluate(el=>el.scrollTop=0)
 const noOverflow=async loc=>{
    const overflow=await loc.evaluate(el=>[el,...el.querySelectorAll('.run-card,.actions,.editor-heading,.editor-step,.target-path,.recovery-summary,.recovery-step,.step-preview,.source-path')].filter(x=>x.clientWidth && x.scrollWidth>x.clientWidth+2).map(x=>[x.className,x.scrollWidth-x.clientWidth]))
    assert.deepEqual(overflow,[])
 }
 const unpack=(s,targetName,expected,password)=>{
    assert.equal(s.status,'completed',JSON.stringify(s))
    const file=s.out[0]
    const target=join(work,targetName)
    assert(existsSync(file))
    execFileSync(seven,['x',file,'-o'+target,...(password?['-p'+password]:[])],{windowsHide:true,stdio:'ignore',timeout:9000})
    const actual=readdirSync(target,{recursive:true})
    assert.deepEqual(actual.sort(),[...expected].sort())
    for(const name of expected)assert.deepEqual(readFileSync(join(target,name)),readFileSync(join(input,name)))
    return file
 }
 const open=async()=>{
    await run.click()
    await dialog.waitFor()
    await delay(340)
 }
 const start=async()=>{
    const n=(await state()).count
    await submit.click()
    await done()
    const s=await state()
    assert.equal(s.count,n+1,JSON.stringify(s))
    assert.equal(s.workspace,'runs')
    assert(!await dialog.isVisible())
    return s
 }
 const edit=async()=>{
    await get('edit-tab').click()
    await q.waitFor()
    await top(pageBody)
    await view(0)
 }
 const step=i=>page.locator('[data-workflow-step="'+i+'"]')
 const expand=async i=>{
   if(await step(i).getAttribute('aria-expanded')==='false')await step(i).click()
 }
 const save=async()=>{
   await get('save').click()
   await page.waitForFunction(()=>!document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value.workflows.saving)
   assert.equal((await state()).error,'')
 }
 assert.equal((await state()).ext,'')
 assert.match(await step(0).innerText(),/全部文件/)
 if(enabled('layout')){
   await shot('editor')
   await get('new-open').click()
   await get('templates').waitFor()
   await shot('templates')
   await esc()
   for(const i of [4,2,7,1]){
     await view(i)
     await top(pageBody)
     await shot('editor-'+themes[i][0])
     await noOverflow(pageBody)
     const bounds=await step(0).evaluate(el=>[el.getBoundingClientRect().top,el.getBoundingClientRect().bottom,innerHeight])
     console.log('first step',themes[i][0],bounds,await fullyVisible(run))
     assert(await fullyVisible(run),'run offscreen '+themes[i][0])
     assert(await fullyVisible(step(0)),'first step clipped '+themes[i][0])
   }
   await view(4)
   await open()
   await shot('empty')
   assert(await fullyVisible(out))
   await pick('choose-folder',input)
   await pick('choose-files',[input.replaceAll('\\','/').toUpperCase(),join(input,'报告.txt')])
   assert.equal(await list.locator('.source-path').count(),2)
   await clear.click()
   assert(await submit.isDisabled())
   await pick('choose-folder',input)
   await out.fill(output)
   await shot('small-run')
   await noOverflow(dialog)
   assert(await fullyVisible(out))
   assert(await fullyVisible(submit))
   await esc()
   await view(0)
   console.log('PASS source selection, clearing and duplicate Windows spelling; responsive editor and run dialog')
 }
 if(enabled('run')||enabled('resume')){
   await open()
   await pick('choose-folder',input)
   if(enabled('run')){
     await out.fill(missing)
     await submit.click()
     await done()
     assert(await out.isVisible())
     assert.equal((await state()).count,0)
     assert.equal((await state()).workspace,'edit')
     assert.equal(await out.inputValue(),missing)
     assert.match(await page.locator('#workflow-output-error').innerText(),/存在的输出目录/)
     assert((await list.innerText()).includes(input))
     assert(!existsSync(missing))
     await shot('invalid')
     await view(4)
     await shot('invalid-small')
     assert(await fullyVisible(page.locator('#workflow-output-error')))
     await view(0)
     console.log('PASS bad location preserved selection and destination, did not dispatch')
   }
   await out.fill('  '+output+'  ')
   assert.equal(await page.locator('#workflow-output-error').count(),0)
   const s=await start()
   const file=unpack(s,'首次归档',files)
   const original=readFileSync(file)
   await shot('complete')
   console.log('PASS all five files in new archive with unchanged bytes')
   if(enabled('resume')){
     await get('resume-open').click()
     await get('recovery-dialog').waitFor()
     await shot('resume')
     await page.locator('[data-workflow-recovery-step="0"]').click()
     await get('recovery-extensions').fill('txt, CSV')
     await shot('adjust')
     assert.match(await get('recovery-dialog').innerText(),/第 1 步/)
     const second=await start()
     const filtered=unpack(second,'仅保留指定后缀',['报告.txt','账单.csv'])
     assert.notEqual(file,filtered)
     assert.deepEqual(readFileSync(file),original)
     assert.equal(second.ext,'')
     await shot('filtered')
     console.log('PASS edited upstream filter recomputed, exact two chosen extensions, earlier ZIP unchanged')
   }
   await edit()
 }
 if(enabled('retry')){
   await expand(0)
   await get('extensions').fill('not-in-this-folder')
   await save()
   await step(0).click()
   assert.match(await step(0).innerText(),/not-in-this-folder/)
   await open()
   await pick('choose-folder',input)
   await out.fill(output)
   const failed=await start()
   assert.equal(failed.status,'failed')
   assert.match(failed.error,/没有符合扩展名/)
   assert.equal(failed.out.length,0)
   await shot('failure')
   await get('resume-open').click()
   await get('recovery-dialog').waitFor()
   await page.locator('[data-workflow-recovery-step="0"]').click()
   await get('recovery-extensions').fill('json')
   await shot('fix-filter')
   const retry=await start()
   unpack(retry,'修正筛选',['配置.json'])
   assert.equal(retry.ext,'not-in-this-folder')
   assert.equal(retry.count,failed.count+1)
   await shot('resumed')
   await edit()
   await expand(0)
   await get('extensions').fill('')
   await save()
   await step(0).click()
   console.log('PASS failed filter stopped compression, correction produced only JSON without changing original plan')
 }
 if(enabled('password') || enabled('exit')){
   expectPasswordPrompt=true
   await expand(1)
   const secret='WorkflowSample18'
   await id('compression-password-input').fill(secret)
   await delay(350)
   await save()
   if(!enabled('password'))return
   await open()
   await pick('choose-folder',input)
   await out.fill(output)
   const password=page.locator('[data-step-password]')
   assert.equal(await password.inputValue(),secret)
   await password.fill('')
   const before=(await state()).count
   await submit.click()
   await delay(350)
   assert(await password.isVisible())
   assert(await password.evaluate(el=>el===document.activeElement))
   assert.equal((await state()).count,before)
   await shot('password')
   const replacement='Updated-Workflow18'
   await password.fill(replacement)
   const encrypted=unpack(await start(),'密码打包',files,replacement)
   assert(execFileSync(seven,['l','-slt',encrypted],{windowsHide:true,encoding:'utf8'}).includes('Encrypted = +'))
   console.log('PASS cleared password prevented dispatch, replacement opens encrypted ZIP')
   await get('resume-open').click()
   await get('recovery-dialog').waitFor()
   assert.equal(await password.inputValue(),'')
   await password.fill('WillNotBeUsed')
   await page.locator('[data-workflow-recovery-step="1"]').click()
   await page.locator('[data-recovery-require-password="1"]').uncheck()
   await password.waitFor({state:'detached'})
   const plain=unpack(await start(),'取消本次密码',files)
   assert(!execFileSync(seven,['l','-slt',plain],{windowsHide:true,encoding:'utf8'}).includes('Encrypted = +'))
   console.log('PASS recovery never inherited previous password, unchecking encryption made a plain archive')
 }
 for(const name of files)assert.equal(readFileSync(join(input,name),'utf8'),'内容 '+name)
 console.log('PASS originals unchanged')
},async page=>{
 // A saved plan keeps its temporary password in memory until the user exits.
 if(!expectPasswordPrompt)return
 const discard=page.getByTestId('exit-workflow-discard')
 await discard.waitFor({timeout:5000})
 assert.equal(await page.getByTestId('exit-workflow-name').innerText(),'一部资料归档')
 assert(await page.getByText('临时密码不会保存。',{exact:true}).isVisible())
 await discard.click()
})
console.log('PASS portable process exited normally')
