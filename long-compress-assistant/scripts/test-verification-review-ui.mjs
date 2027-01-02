// In an isolated desktop, run against a disposable portable ZIP. Only the system
// picker's result is supplied here. Actual files are read by verify_checksum_file.
// Optional --only=layout,selection,scope,missing,large,changed.
import {launch,work,setView,themes,fullyVisible} from './portable-test-host.mjs'
import {join} from 'node:path'
import {mkdirSync,writeFileSync,renameSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'
console.log(work)
const only=process.argv.find(arg=>arg.startsWith('--only='))?.slice(7).split(',')
const enabled=key=>!only||only.includes(key)
const dir=join(work,'同事发来的材料')
mkdirSync(dir)
const names=['项目合同.pdf','财务明细.csv','交付说明.txt']
const manifest=join(dir,'交付清单.sha256')
const add=(name,data=name)=>writeFileSync(join(dir,name),data)
const line=name=>createHash('sha256').update(name).digest('hex')+' *'+name
const save=files=>writeFileSync(manifest,files.map(line).join('\r\n')+'\r\n')
save(names)
add(names[0]);add(names[2])
await launch([],async page=>{
 const id=n=>page.getByTestId(n)
 const get=n=>id('checksum-'+n)
 const header=get('heading')
 const row=i=>page.locator('[data-line="'+i+'"]')
 const box=i=>row(i).locator('input[type=checkbox]')
 const session=await page.context().newCDPSession(page)
 const view=i=>setView(page,session,themes[i])
 const shot=async n=>{await delay(340);await page.screenshot({path:join(work,n+'.png')})}
 const done=async()=>{
   await delay(250)
   await page.locator('[data-testid=checksum-verification][aria-busy="false"]').waitFor({timeout:30000})
   await delay(170)
 }
 const pick=async(path=manifest)=>{
   await page.evaluate(value=>{
     const host=window.chrome.webview
     const orig=host.postMessage
     host.postMessage=function(message,...args){
       const payload=typeof message==='string'?JSON.parse(message):message
       if(payload?.__tauriModule==='Dialog'&&payload?.message?.cmd==='openDialog'){
         host.postMessage=orig
         queueMicrotask(()=>window['_'+payload.callback](value))
         return
       }
       return orig.call(host,message,...args)
     }
   },path)
   await get('choose').click()
   await done()
 }
 const recheck=async key=>{await get('recheck-'+key).click();await done()}
 const resetTop=async()=>get('verification').evaluate(el=>{for(;el;el=el.parentElement)el.scrollTop=0})
 const filter=i=>page.locator('.checksum-filters button').nth(i)
 await id('nav-ToolsCenter').click()
 await id('tool-FileIntegrity').click()
 await get('verify-mode').click()
 await view(0)
 await pick()
 await header.waitFor()
 const summary=page.locator('.checksum-summary')
 const isValid=()=>summary.getAttribute('data-valid')
 const prior=page.locator('.checksum-entry .prior')
 const overflow=async()=>{
   const widths=await get('verification').evaluate(el=>[el,...el.querySelectorAll('.checksum-panel,.result-controls,.checksum-summary,.checksum-entry,.checksum-details,.checksum-actions,.checksum-digests,.checksum-filters,.checksum-full-path,button')].filter(x=>x.clientWidth&&x.scrollWidth>x.clientWidth+2).map(x=>[x.className,x.scrollWidth-x.clientWidth]))
   assert.deepEqual(widths,[])
 }
 if(enabled('layout')){
   assert.equal(await row(2).getAttribute('data-status'),'missing')
   await shot('initial')
   for(const i of [4,2,7,1]){
     await view(i)
     await resetTop()
     await shot('initial-'+themes[i][0])
     const first=row(1).getByTestId('checksum-row')
     console.log('first row',themes[i][0],await first.boundingBox())
     assert(await fullyVisible(first),themes[i][0])
     assert(await fullyVisible(get('recheck-all')))
     await overflow()
   }
   await view(4)
   await page.locator('.checksum-path').click()
   assert.equal(await get('staged-location').innerText(),manifest)
   await overflow()
   await page.locator('.checksum-path').click()
   await row(2).getByTestId('checksum-row').click()
   await get('details').locator('code').first().scrollIntoViewIfNeeded()
   await shot('detail')
   await overflow()
   assert.equal(await get('details').locator('code').first().innerText(),line(names[1]).split(' ')[0])
   await row(2).getByTestId('checksum-row').click()
   await view(0)
   await resetTop()
   console.log('PASS 5 themes, compact first row, path, expected digest and inline details')
 }
 if(enabled('selection')){
   await box(1).check()
   await filter(2).click()
   assert.equal(await get('entry').count(),1)
   assert.equal(await get('recheck-selected').count(),0)
   assert((await get('view-selected').innerText()).includes('查看已选'))
   await shot('hidden')
   await get('view-selected').click()
   assert.equal(await get('entry').getAttribute('data-line'),'1')
   await shot('selected')
   await get('clear-selected').click()
   assert.equal(await get('entry').count(),3)
   assert.equal(await get('view-selected').count(),0)
   console.log('PASS changing filters never directly submits hidden items, review and clear work')
 }
 if(enabled('scope')){
   add(names[0],'内容被改写')
   add(names[1])
   await filter(2).click()
   await recheck('problems')
   assert.equal(await get('entry').count(),3)
   assert.equal(await isValid(),'false')
   assert.match(await header.innerText(),/本次 1 项匹配，2 项为上次结果/)
   assert.equal(await prior.count(),2)
   assert.equal(await row(2).locator('.prior').count(),0)
   await shot('partial')
   await view(4)
   await shot('partial-small')
   await overflow()
   await view(0)
   await recheck('all')
   assert.equal(await row(1).getAttribute('data-status'),'mismatch')
   assert.equal(await prior.count(),0)
   await shot('actual')
   assert.equal(readFileSync(join(dir,names[0]),'utf8'),'内容被改写')
   console.log('PASS partial never claims complete match, full pass finds actual changed PDF')
 }
 if(enabled('missing')){
   renameSync(manifest,manifest+'.old')
   await recheck('all')
   assert.equal(await header.innerText(),'本次检查未完成')
   assert.equal(await prior.count(),3)
   assert.equal(await get('copy-pending').count(),0)
   await shot('moved')
   await pick(join(dir,'待补.sha256'))
   assert.equal(await get('entry').count(),0)
   assert(await page.locator('.report-top [role=alert]').isVisible())
   await shot('failed-open')
   names.forEach(name=>add(name))
   renameSync(manifest+'.old',manifest)
   writeFileSync(join(dir,'待补.sha256'),readFileSync(manifest))
   await recheck('all')
   assert.equal(await isValid(),'true')
   await shot('recovered')
   console.log('PASS moved list cannot supply obsolete pending list, retry restored first-open failure')
 }
 if(enabled('large')){
   const all=Array.from({length:300},(_,i)=>'材料'+i+'.txt')
   all.slice(0,-1).forEach(n=>add(n))
   save(all)
   await pick()
   assert.equal(await get('entry').count(),50)
   assert.match(await get('counts').innerText(),/299 已匹配/)
   await shot('long')
   await box(1).check()
   await get('next').click()
   assert(await row(51).getByTestId('checksum-row').evaluate(e=>e===document.activeElement))
   await box(51).check()
   await get('view-selected').click()
   assert.deepEqual(await get('entry').evaluateAll(rows=>rows.map(r=>r.dataset.line)),['1','51'])
   await shot('both')
   await get('clear-selected').click()
   await filter(2).click()
   assert.equal(await get('entry').getAttribute('data-line'),'300')
   await shot('last')
   add(all[299])
   await recheck('problems')
   assert.match(await header.innerText(),/299 项为上次结果/)
   assert.equal(await get('entry').count(),50)
   console.log('PASS 300 actual rows with 50 mounted, cross-page selection, last problem fixed')
 }
 if(enabled('changed')){
   save(['替换后的资料.txt'])
   add('替换后的资料.txt')
   await box(1).check()
   await recheck('selected')
   assert.equal(await get('entry').count(),1)
   assert.equal(await row(1).getAttribute('data-status'),'not_checked')
   assert.equal(await get('view-selected').count(),0)
   assert.equal(await prior.count(),0)
   await shot('replaced')
   await get('continue').click()
   await done()
   assert.equal(await isValid(),'true')
   console.log('PASS changed manifest invalidates line selection and prior observations, continuation checks the new file')
 }
})
console.log('PASS normal exit')
