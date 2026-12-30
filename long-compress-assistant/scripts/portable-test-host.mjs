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
// Check before Playwright can scroll a clipped control into view for a click.
export async function fullyVisible(locator) {
  return locator.evaluate(el => {
    const { left, top, width, height } = el.getBoundingClientRect()
    return width > 0 && height > 0 && [top + 2, top + height - 2].every(y =>
      el.contains(document.elementFromPoint(left + width / 2, y)))
  })
}

export const work = mkdtempSync(resolve('test-results/portable-host-'))
const dir = join(work,'Long-Decompress-Portable')
execFileSync('src-tauri/resources/archive-engine/7z.exe',['x', bundle, '-o'+work],{windowsHide:true,stdio:'ignore'})
export const seven=join(dir,'resources/archive-engine/7z.exe')
const exe=join(dir,'Long解压.exe')

export const launch=async(args,action,afterCloseRequest)=>{
  // Keep emulated ratios exact even on hosts with fractional Windows display scaling.
  const scale = process.argv.includes('--fixed-scale') ? ' --force-device-scale-factor=1' : ''
  const child=spawn(exe,args,{cwd:work,env:{...process.env,WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--remote-debugging-port=0'+scale},stdio:'ignore'})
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

export const themes = [
  ['forest','#6bd4a1',1240,750,1,100], ['light','#1368ce',970,610,1.5,125],
  ['sepia','#88502d',660,460,2,150], ['obsidian','#d9b76f',760,480,1.5,120],
  ['glacier','#087fa1',580,400,2,150], ['twilight','#b4befe',920,590,1.25,110],
  ['cyberpunk','#43e8fb',800,480,1.5,125], ['nebula','#e2a4ee',720,480,1.5,135],
  ['dark','#67dace',960,540,1.25,100], ['auto','#0ea5e9',1060,660,1,100],
]
export async function setView(page, session, view) {
  const [theme,accent,width,height,deviceScaleFactor,uiScale] = view
  await session.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor,mobile:false})
  await page.evaluate(({theme,accent,uiScale}) => {
    const store = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value.app
    store.theme = theme
    store.accentColor = accent
    store.settings.uiScale = uiScale
  },{theme,accent,uiScale})
  await delay(300)
  const actual = await page.evaluate(() => [innerWidth,innerHeight,devicePixelRatio,document.documentElement.className,document.documentElement.style.fontSize])
  assert.deepEqual(actual.slice(0,3),[width,height,deviceScaleFactor])
  if (theme !== 'auto') assert(actual[3].includes(theme))
  assert.equal(actual[4],uiScale+'%')
}
