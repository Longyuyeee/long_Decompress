import {launch,work,setView,themes,fullyVisible} from './portable-test-host.mjs'
import {join} from 'node:path'
import {readFileSync,renameSync,mkdirSync,rmdirSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'
// The test host validates an isolated Windows desktop and an unpacked, disposable Data folder.
console.log(work)
const only = process.argv.find(v => v.startsWith('--only='))?.slice(7)
const run = name => !only || only.split(',').includes(name)
const data=join(work,'Long-Decompress-Portable','Data')
const file=join(data,'app-settings','app_settings.json')
const backup=file+'.held'
const block=()=>{renameSync(file,backup);mkdirSync(file)}
const unblock=()=>{rmdirSync(file);renameSync(backup,file)}
const read=()=>JSON.parse(readFileSync(file,'utf8'))
await launch([], async page=>{
 const settings=page.locator('.settings-view')
 const theme=n=>settings.locator('[data-theme="'+n+'"]')
 const tab=n=>settings.locator('[data-settings-section="'+n+'"]')
 const reset=settings.locator('.settings-reset-action')
 const scale=settings.locator('.settings-scale input')
 const format=settings.locator('[data-settings-panel=processing] select').first()
 const shot=async name=>{await delay(420);await page.screenshot({path:join(work,name+'.png')})}
 const session=await page.context().newCDPSession(page)
 const view=i=>setView(page,session,themes[i])
 const toSettings=async()=>{
   await page.getByTestId('nav-Settings').click()
   await settings.waitFor()
   await page.waitForFunction(()=>document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value.app.settingsLoaded)
 }
 const observe=async()=>page.evaluate(()=>{
   if (window.__writes) { window.__writes.length=0; return }
   const host=window.chrome.webview
   const send=host.postMessage
   window.__writes=[]
   host.postMessage=function(message,...args){
     const payload=typeof message==='string'?JSON.parse(message):message
     if(payload?.cmd==='save_app_settings')window.__writes.push(JSON.parse(payload.settingsJson).theme)
     return send.call(host,message,...args)
   }
 })
 const state=()=>page.evaluate(()=>{
   const s=document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value.app
   return {theme:s.theme,scale:s.settings.uiScale,format:s.settings.defaultCompressionFormat,success:s.successMessage,error:s.error,writes:window.__writes}
 })
 const reload=async()=>{
   // WebView2 resets its DPR on navigation. Clear the prior override before reusing it.
   await session.send('Emulation.clearDeviceMetricsOverride')
   await page.reload()
   await page.getByTestId('event-center-open').waitFor()
   await toSettings()
   await delay(550)
 }
 await toSettings()

 const flush = () => page.waitForFunction(() => !document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value.app.settingsSaving)
 const retry = settings.locator('.settings-retry-action')
 const restore = settings.locator('.settings-scale-restore')
 const pending = () => page.evaluate(() => localStorage.getItem('app-settings-pending'))
 const cache = () => page.evaluate(() => JSON.parse(localStorage.getItem('app-settings')))
 const confirm = page.locator('.sheet-danger:visible')
 const cancel = page.locator('.sheet-cancel:visible')
 const failure = page.locator('.settings-reset-error')
 const visible = async (el, label) => {
   assert(await fullyVisible(el), label + ' is obstructed')
   assert(await el.evaluate(e => {
     const r=e.getBoundingClientRect()
     return r.left>=-1 && r.right<=innerWidth+1 && e.scrollWidth<=e.clientWidth+1
   }), label + ' overflows')
 }
 await view(0)
 await observe()
 await theme('forest').click()
 await tab('processing').click()
 await format.selectOption('7z')
 await tab('appearance').click()
 await scale.press('ArrowRight')
 await flush()
 const original=read()
 assert.equal(original.defaultCompressionFormat,'7z')
 assert.equal(original.uiScale,105)
 assert.equal(original.theme,'forest')
 assert.equal((await state()).writes.length,3)
 assert.deepEqual(await cache(),original)
 console.log('3 changes, 3 native writes',await state())

 if (run('reset')) {
   block()
   try {
     await reset.click()
     await shot('confirm')
     assert(await cancel.evaluate(el=>el===document.activeElement))
     await confirm.click()
     await failure.waitFor()
     await shot('blocked')
     assert.equal((await state()).success,null)
     assert.deepEqual(await cache(),original)
     assert.equal((await state()).theme,'forest')
     assert.equal((await state()).format,'7z')
     assert.deepEqual(JSON.parse(readFileSync(backup,'utf8')),original)
     assert.equal(await confirm.innerText(),'重试恢复')
     await page.keyboard.press('Escape')
     await confirm.waitFor({state:'hidden'})
     assert.deepEqual(await cache(),original)
   } finally {unblock()}
   console.log('failed reset and Escape kept both copies')
 }

 if (run('cache')) {
   await page.evaluate(()=>{
     localStorage.setItem('app-settings','{')
     localStorage.setItem('app-theme','dark')
     localStorage.removeItem('app-accent')
   })
   await reload()
   await shot('recovered')
   assert.deepEqual(await cache(),original)
   assert.equal((await state()).theme,'forest')
   assert.equal((await state()).scale,105)
   assert.equal((await state()).format,'7z')
   console.log('broken cache restored',await state())
 }

 if (run('retry')) {
   await view(4)
   block()
   try {
     await scale.press('ArrowLeft')
     await retry.waitFor()
     await shot('retry-save')
     await visible(retry,'retry save')
     await visible(reset,'reset next to retry')
     assert.equal(await pending(),'1')
     assert.equal((await cache()).uiScale,145)
     await reload()
     await retry.waitFor()
     assert.equal((await state()).scale,145)
     assert.equal((await state()).format,'7z')
     assert.equal((await state()).theme,'glacier')
   } finally {unblock()}
   await retry.click()
   await retry.waitFor({state:'hidden'})
   assert.equal(await pending(),null)
   assert.deepEqual(read(),await cache())
   assert.equal(read().uiScale,145)
   console.log('failed automatic save survived reload and retry',await state())
 }

 if (run('scale')) {
   await view(4)
   await scale.evaluate(el=>el.scrollIntoView({block:'center'}))
   await shot('scale')
   await visible(restore,'restore scale')
   await restore.click()
   await flush()
   assert.equal(read().uiScale,100)
   assert.equal(read().defaultCompressionFormat,'7z')
   assert.equal(read().theme,'glacier')
   await observe()
   await tab('processing').click()
   const threads=settings.locator('[data-settings-panel=processing] input[type=range]').first()
   await threads.press('ArrowRight')
   await flush()
   assert.equal(read().maxConcurrentTasks,2)
   await tab('accessibility').click()
   await settings.locator('.accessibility-font button').nth(1).click()
   await flush()
   assert.equal(read().accessibility.fontSize,'large')
   assert.equal((await state()).writes.length,2)
   await settings.locator('.accessibility-font button').first().click()
   await flush()
   await tab('appearance').click()
   console.log('scale-only reset, concurrency and font each saved once')
 }

 if (run('layout')) {
   for (const [index, variant] of themes.entries()) {
     await view(index)
     await visible(reset,variant[0]+' reset')
     await reset.click()
     await cancel.waitFor()
     await delay(330)
     if ([1,2,4,7].includes(index)) await shot('dialog-'+variant[0])
     await visible(cancel,variant[0]+' cancel')
     await visible(confirm,variant[0]+' confirm')
     assert(await cancel.evaluate(el=>el===document.activeElement),variant[0]+' cancel focus')
     await page.keyboard.press('Escape')
     await confirm.waitFor({state:'hidden'})
   }
   console.log('10 themes, 580x400 to 1240x750, DPR 1–2, UI 100–150%, actions visible and Escape works')
 }

 if (run('apply')) {
   await view(4)
   block()
   try {
     await reset.click()
     await confirm.click()
     await failure.waitFor()
     await shot('small-retry')
     await visible(confirm,'retry reset')
     await visible(cancel,'cancel after failure')
     await visible(failure,'reset error')
   } finally {unblock()}
   await confirm.click()
   await confirm.waitFor({state:'hidden'})
   await flush()
   await shot('defaults')
   assert.equal(read().theme,'auto')
   assert.equal(read().defaultCompressionFormat,'zip')
   assert.equal(read().uiScale,100)
   assert.equal(read().closeToTray,false)
   assert.deepEqual(await cache(),read())
   console.log('small window reset succeeded after retry',await state())
 }

 if (run('exit')) {
   await view(0)
   await tab('processing').click()
   for(const value of ['tar.gz','zip','7z']) await format.selectOption(value)
   await tab('appearance').click()
   await theme('obsidian').click()
   // Leave immediately. The host requests a normal native window close.
 }
})

if (run('exit')) {
 assert.equal(read().theme,'obsidian')
 assert.equal(read().defaultCompressionFormat,'7z')
 await launch([],async page=>{
   await page.waitForFunction(()=>document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value.app.settingsLoaded)
   const restored=await page.evaluate(()=>{
     const s=document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value.app
     return [s.theme,s.settings.defaultCompressionFormat]
   })
   assert.deepEqual(restored,['obsidian','7z'])
   console.log('rapid changes followed by immediate exit and cold launch',restored)
 })
}
