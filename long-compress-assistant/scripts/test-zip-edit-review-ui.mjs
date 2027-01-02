import { launch, work, seven, themes, setView, fullyVisible } from './portable-test-host.mjs'
import {join} from 'node:path'
import {writeFileSync, readFileSync, existsSync, readdirSync, renameSync, mkdirSync, rmdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
// Run via private_desktop.py on the test host's disposable portable copy only.
console.log(work)
const only=process.argv.find(v=>v.startsWith('--only='))?.slice(7).split(',')
const run=name=>!only||only.includes(name)
const zip=join(work,'备份资料.zip'), out=join(work,'提交.zip')
const good=join(work,'可用资料.txt'), missing=join(work,'搬走的资料.txt')
const create=(name,content)=>writeFileSync(join(work,name),content)
create('原件.txt','original')
writeFileSync(good,'valid')
writeFileSync(missing,'missing')
execFileSync(seven,['a','-tzip',zip,'原件.txt'],{cwd:work,windowsHide:true})
const pristine=readFileSync(zip)
const data=join(work,'Long-Decompress-Portable','Data')
const file=join(data,'zip-edit-drafts-v1.json')
const drafts=()=>JSON.parse(readFileSync(file,'utf8')).sessions
const test=async (page)=>{
 const client=await page.context().newCDPSession(page)
 const view=index=>setView(page,client,themes[index])
 const id=name=>page.getByTestId(name)
 const btn=name=>page.getByRole('button',{name,exact:true})
 const shot=async name=>{await delay(480);await page.screenshot({path:join(work,name+'.png')})}
 const panel=id('archive-pane-browser')
 const tools=panel.getByTestId('archive-pane-tools')
 const showTools=async()=>{if(await tools.getAttribute('aria-expanded')!=='true')await tools.click()}
 const openEdit=async()=>{await showTools();await id('zip-edit-begin').click();await id('zip-edit-review').waitFor()}
 const review=async()=>{await showTools();await id('zip-edit-review').click();await id('zip-edit-review-content').waitFor()}
 const closeReview=async()=>{await btn('返回浏览').click();await id('zip-edit-review-content').waitFor({state:'hidden'})}
 const passwordOnly=async()=>{
   await openEdit()
   await review()
   await id('zip-edit-output-mode').click()
   await page.getByRole('option',{name:/AES-256/}).click()
   await id('zip-edit-output-password').fill('LocalTest-22')
   await delay(560)
 }
 // Supply the same file selection the native file picker would return.
 const injectInputs=async()=>page.evaluate(async({zip,good,missing})=>{
   const edit=document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('zipEdit')
   await edit.add(zip,[good,missing],'')
   await edit.flush()
 },{zip,good,missing})
 await panel.locator('.file-row').first().waitFor()
 await view(0)

 if(run('password')){
   await passwordOnly()
   assert.match(await id('zip-edit-change-list').innerText(),/仅修改加密设置/)
   assert.equal(await id('zip-edit-review-search').count(),0)
   assert.equal(drafts()[0].outputMode,'aes256')
   assert(!readFileSync(file,'utf8').includes('LocalTest-22'))
   await shot('password')
   await closeReview()
   await showTools()
   await btn('取消编辑').click()
   await id('zip-edit-keep').waitFor()
   await shot('keep')
   assert(await id('zip-edit-keep').evaluate(el=>el===document.activeElement))
   await page.keyboard.press('Escape')
   await id('zip-edit-keep').waitFor({state:'hidden'})
   await review()
   assert.equal(await id('zip-edit-output-password').inputValue(),'LocalTest-22')
   await closeReview()
   await showTools()
   await btn('取消编辑').click()
   await id('zip-edit-discard-confirm').click()
   await id('zip-edit-discard-confirm').waitFor({state:'hidden'})
   await showTools()
   await id('zip-edit-begin').waitFor()
   assert(!existsSync(file))
   console.log('password-only: confirmation, Escape, password kept only in session and explicit discard')
 }

 if(run('undo')){
   await openEdit()
   await injectInputs()
   renameSync(missing,missing+'.moved')
   await review()
   await id('zip-edit-output').fill(out)
   await id('zip-edit-check-sources').click()
   await id('zip-edit-source-status').waitFor()
   await id('zip-edit-save').click()
   await shot('missing')
   assert(!existsSync(out))
   assert(await fullyVisible(id('zip-edit-remove-input')))
   await id('zip-edit-remove-input').click()
   assert.equal(await id('zip-edit-source-status').count(),0)
   assert.equal(await id('zip-edit-change').count(),1)
   assert.equal(await id('zip-edit-save-panel').getByRole('alert').count(),0)
   await id('zip-edit-save').click()
   await id('zip-edit-browse-result').waitFor({timeout:30000})
   await shot('saved')
   const unpack=join(work,'verify')
   execFileSync(seven,['x',out,'-o'+unpack],{windowsHide:true})
   assert.deepEqual(readdirSync(unpack).sort(),['原件.txt','可用资料.txt'].sort())
   assert.equal(readFileSync(join(unpack,'原件.txt'),'utf8'),'original')
   assert.equal(readFileSync(join(unpack,'可用资料.txt'),'utf8'),'valid')
   assert.deepEqual(readFileSync(zip),pristine)
   console.log('missing input blocked, undo then save, verified original and new archive contents')
   await closeReview()
 }

 if(run('drafts')) {
   await passwordOnly()
   await closeReview()
 }
}
await launch(['--browse-archive',zip],test)

if (run('drafts')) {
 const second=join(work,'第二份.zipx')
 writeFileSync(second,pristine)
 const rows=JSON.parse(readFileSync(file,'utf8'))
 rows.sessions.push({...rows.sessions[0],sourcePath:second,outputPath:join(work,'独立新包.zipx'),outputMode:'zipcrypto'})
 writeFileSync(file,JSON.stringify(rows))
 await launch([],async page=>{
   const id=name=>page.getByTestId(name)
   const shot=async name=>{await delay(460);await page.screenshot({path:join(work,name+'.png')})}
   const session=await page.context().newCDPSession(page)
   await setView(page,session,themes[4])
   await id('event-center-open').click()
   await id('zip-edit-recovery-open').click()
   await id('zip-edit-recovery-discard').first().waitFor()
   await shot('two')
   assert.equal(await id('zip-edit-recovery-discard').count(),2)
   for(const index of [0,2,7,4]) {
     await setView(page,session,themes[index])
     for (const button of ['zip-edit-recover-one','zip-edit-recovery-locate','zip-edit-recovery-discard']) {
       assert(await fullyVisible(id(button).first()),themes[index][0]+' '+button)
     }
     if(index!==4)await shot('list-'+themes[index][0])
   }
   const detail=page.locator('[data-draft-source] details').first()
   await detail.locator('summary').click()
   assert.equal(await detail.locator('p').innerText(),zip)
   await detail.locator('summary').click()
   // Choose an already occupied file using the same store action as the native picker.
   const outcome=await page.evaluate(async({zip,second})=>{
     const store=document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('zipEdit')
     let error=''
     try{await store.relocateSource(zip,second)}catch(e){error=String(e)}
     return {after:store.draftCount,error}
   },{zip,second})
   assert.match(outcome.error,/已有编辑草稿/)
   assert.equal(outcome.after,2)
   assert.deepEqual(drafts().map(row=>row.outputMode),['aes256','zipcrypto'])
   console.log('4 themes: first-row actions immediately accessible, collision preserved both drafts')
   await id('zip-edit-recovery-discard').first().click()
   await id('zip-edit-keep').click()
   assert.equal(drafts().length,2)
   await id('zip-edit-recovery-discard').first().click()
   await shot('confirm')
   assert(await fullyVisible(id('zip-edit-discard-confirm')))
   renameSync(file,file+'.held')
   mkdirSync(file)
   try {
     await id('zip-edit-discard-confirm').click()
     await page.getByText(/未能更新草稿文件/).waitFor()
     await shot('blocked')
     assert.equal(await id('zip-edit-recovery-discard').count(),2)
     assert.equal(await id('zip-edit-discard-confirm').innerText(),'重试放弃')
   } finally {rmdirSync(file);renameSync(file+'.held',file)}
   await id('zip-edit-discard-confirm').click()
   await id('zip-edit-discard-confirm').waitFor({state:'hidden'})
   assert.deepEqual(drafts().map(row=>row.sourcePath),[second])
   await shot('one')
   console.log('failed discard: retained both, retry removed only the specified draft')
 })
 assert.deepEqual(drafts().map(row=>row.sourcePath),[second])
 await launch([],async page=>{
   await page.getByTestId('event-center-open').click()
   await page.getByTestId('zip-edit-recovery-open').click()
   const rows=page.locator('[data-draft-source]')
   await rows.first().waitFor()
   assert.equal(await rows.count(),1)
   assert.equal(await rows.first().getAttribute('data-draft-source'),second)
   await page.keyboard.press('Escape')
 })
 assert.deepEqual(readFileSync(zip),pristine)
 assert.deepEqual(readFileSync(second),pristine)
 console.log('cold restart: only second draft remains, both input archives unchanged')
}
