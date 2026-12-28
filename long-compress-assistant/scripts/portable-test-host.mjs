import { chromium } from '@playwright/test'
import { join, resolve, sep } from 'node:path'
import { realpathSync, existsSync, readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { spawn, execFileSync } from 'node:child_process'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'
// Run via scripts/private_desktop.py, using only a local portable test build.
// Only the disposable copy exposes its ephemeral WebView2 debugging endpoint.
assert(process.platform === 'win32')
const bundle = realpathSync(process.argv[2])
assert(bundle.startsWith(realpathSync('test-results') + sep) && bundle.endsWith('.zip'))
assert(process.env.LONG_PRIVATE_DESKTOP?.startsWith('LongTest-'))
export const work = mkdtempSync(resolve('test-results/portable-host-'))
const dir = join(work,'Long-Decompress-Portable')
execFileSync('src-tauri/resources/archive-engine/7z.exe',['x', bundle, '-o'+work],{windowsHide:true,stdio:'ignore'})
export const seven=join(dir,'resources/archive-engine/7z.exe')
const exe=join(dir,'Long解压.exe')

export const launch=async(args,action,afterCloseRequest)=>{
  const child=spawn(exe,args,{cwd:work,env:{...process.env,WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--remote-debugging-port=0'},stdio:'ignore'})
  let browser
  try{
    const portPaths=['EBWebView',''].map(t=>join(dir,'Data/WebView2',t,'DevToolsActivePort'))
    for(let count=0;count<120&&!portPaths.some(f=>existsSync(f));count++)await delay(200)
    const portPath=portPaths.find(f=>existsSync(f))
    assert(portPath,'test WebView2 has not started')
    const [port,ws]=readFileSync(portPath,'utf8').trim().split(/\r?\n/)
    assert(Number(port)>0&&ws.startsWith('/devtools/browser/'))
    browser=await chromium.connectOverCDP('ws://127.0.0.1:'+port+ws,{timeout:10000})
    const context=browser.contexts()[0]
    const page=context.pages()[0]||await context.waitForEvent('page',{timeout:8000})
    page.setDefaultTimeout(11000)
    await page.getByTestId('event-center-open').waitFor()
    assert.equal(await page.evaluate(()=>window.__LONG_PORTABLE_DATA__),join(dir,'Data'))
    try { await action(page) } catch (e) {
      console.log((await page.locator('body').innerText()).slice(-900))
      throw e
    }
    await page.evaluate(()=>new Promise((res,rej)=>{window._837181=res;window._837182=rej;window.__TAURI_IPC__({cmd:'request_window_close',callback:837181,error:837182})})).catch(()=>{})
    if(afterCloseRequest) await afterCloseRequest(page)
    for(let count=0;count<50&&child.exitCode==null;count++)await delay(200)
    assert.equal(child.exitCode,0)
    await delay(1200)
    rmSync(portPath,{force:true})
  }finally{
    if(child.exitCode==null)child.kill()
    await browser?.close().catch(()=>{})
  }
}
