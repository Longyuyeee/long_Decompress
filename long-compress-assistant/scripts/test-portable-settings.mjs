import assert from 'node:assert/strict'
import pkg from '../package.json' with { type: 'json' }
import { chromium } from '@playwright/test'
import { preview } from 'vite'
import { mkdirSync } from 'node:fs'
const server=await preview({preview:{port:16785,host:'127.0.0.1',strictPort:true,open:false}, logLevel:'error'})
const browser=await chromium.launch({headless:true})
const out='test-results/portable-ui'
mkdirSync(out,{recursive:true})
try {
  for(const portable of [true,false]) {
  const page=await browser.newPage({viewport:{width:1020,height:646},deviceScaleFactor:1.5})
  page.setDefaultTimeout(10000)
  await page.addInitScript(({portable,version})=>{
    window.calls=[]
    if (portable) window.__LONG_PORTABLE_DATA__='E:/资料目录/Data'
    Object.defineProperty(navigator,'platform',{configurable:true,value:'Win32'})
    localStorage.setItem('app-theme','obsidian')
    localStorage.setItem('app-accent','#d9b76f')
    localStorage.setItem('app-settings',JSON.stringify({autoCheckUpdates:false,theme:'obsidian',accentColor:'#d9b76f',language:'zh-CN',contextMenuEnabled:false}))
    window.__TAURI_IPC__=msg=>{
      let v
      window.calls.push(msg)
      if (msg.message?.cmd==='getAppVersion')v=version
      if (msg.cmd==='list_task_history_page')v={records:[],nextCursor:null}
      if (msg.cmd==='workflow_trigger_state')v={items:[],schedules:[],rules:[]}
      if (['take_pending_context_actions','archive_file_associations','list_task_template_watch_folders','list_pending_task_template_watch_batches'].includes(msg.cmd))v=[]
      if (msg.cmd==='take_archive_opening_reminder')v=false
      window['_'+msg.callback]?.(v)
    }
  },{portable,version:pkg.version})
  await page.goto('http://127.0.0.1:16785/#/settings?section=behavior')

  for (const [width,height] of (portable ? [[1020,646],[760,480],[620,400]] : [[1020,646]])) {
    await page.setViewportSize({width,height})
    for(const tab of ['behavior','processing','updates']){
      await page.locator('[data-settings-section="'+tab+'"]').click()
      await page.mouse.move(0,0)
      await page.waitForTimeout(410)
      const panel = page.locator('[data-settings-panel="'+tab+'"]').first()
      await panel.waitFor({state:'visible'})
      await page.evaluate(()=>document.fonts.ready)
      await page.screenshot({path:out+'/'+(portable?'portable':'installed')+'-'+tab+'-'+width+'.png'})
      const overflow=await page.locator('.settings-scroll').evaluate(el=>el.scrollWidth-el.clientWidth)
      console.log({portable,width,height,tab,overflow})
      assert(overflow<=2)
      if (tab==='behavior') {
        assert.equal(await page.locator('[data-testid="close-to-tray-switch"]').isVisible(),!portable)
        assert.equal(await page.locator('[data-testid="archive-association-configure"]').isVisible(),!portable)
        assert(await page.locator('[data-testid="archive-open-behavior"]').isVisible())
        if(portable) await page.locator('[data-testid="portable-data"]').click()
      }
      if(tab==='processing'){
        assert.equal(await page.locator('[data-testid="auto-start-switch"]').isVisible(),!portable)
        assert(await page.locator('[data-testid="parallel-zip-switch"]').isVisible())
      }
      if(tab==='updates' && portable){
        assert((await panel.innerText()).includes('v'+pkg.version))
        await page.locator('[data-testid="portable-releases"]').click()
      }
    }
  }
  if(portable){
    const calls=await page.evaluate(()=>window.calls)
    assert(calls.some(x=>x.cmd==='open_in_explorer' && x.path==='E:/资料目录/Data'))
    assert(calls.some(x=>x.message?.cmd==='open' && JSON.stringify(x).includes('long_Decompress/releases/latest')))
    const forbidden=calls.filter(x=>/context_menu|auto_start|file_associations|archive_opening_reminder|app_update/.test(x.cmd))
    assert.deepEqual(forbidden,[])
  }
  await page.close()
  }
} finally {
  await browser.close()
  await new Promise(resolve=>server.httpServer.close(resolve))
}
