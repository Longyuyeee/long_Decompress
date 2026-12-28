import { chromium } from '@playwright/test'
import { join, resolve, sep } from 'node:path'
import { realpathSync, existsSync, readFileSync, mkdtempSync, writeFileSync, mkdirSync, copyFileSync, rmSync } from 'node:fs'
import { spawn, execFileSync } from 'node:child_process'
import {setTimeout as delay} from 'node:timers/promises'
import {randomBytes} from 'node:crypto'
import assert from 'node:assert/strict'
// Run via scripts/private_desktop.py, using only a local portable test build.
// Only the disposable copy exposes its ephemeral WebView2 debugging endpoint.
assert(process.platform === 'win32')
const bundle = realpathSync(process.argv[2])
assert(bundle.startsWith(realpathSync('test-results') + sep) && bundle.endsWith('.zip'))
assert(process.env.LONG_PRIVATE_DESKTOP?.startsWith('LongTest-'))
const work = mkdtempSync(resolve('test-results/volume-relaunch-'))
const dir = join(work,'Long-Decompress-Portable')
execFileSync('src-tauri/resources/archive-engine/7z.exe',['x', bundle, '-o'+work],{windowsHide:true,stdio:'ignore'})
const sample=join(work,'source')
const download=join(work,'下载 测试')
mkdirSync(sample)
mkdirSync(download)
const bytes=randomBytes(150000)
writeFileSync(join(sample,'report.bin'),bytes)
const seven=join(dir,'resources/archive-engine/7z.exe')
execFileSync(seven,['a','-t7z','-mx0','-v64k','sample.7z','report.bin'],{cwd:sample,windowsHide:true,stdio:'ignore'})
const volume=n=>'sample.7z.00'+n
const add=n=>copyFileSync(join(sample,volume(n)),join(download,volume(n)))
add(1)
add(3)
const exe=join(dir,'Long解压.exe')

const launch=async(args,action)=>{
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
    for(let count=0;count<50&&child.exitCode==null;count++)await delay(200)
    assert.equal(child.exitCode,0)
    await delay(1200)
    rmSync(portPath,{force:true})
  }finally{
    if(child.exitCode==null)child.kill()
    await browser?.close().catch(()=>{})
  }
}
const openList=async page=>{
  await page.getByTestId('event-center-open').click()
  await page.getByTestId('event-center-pending-tab').click()
  await page.getByTestId('event-waiting-volumes').click()
  await page.getByTestId('volume-recycle').waitFor()
}
const key='waiting-volumes-v1'
await launch(['--open',join(download,volume(1))],async page=>{
  await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)||'[]')[0]?.sourceStamp,key)
  await openList(page)
  await page.getByTestId('volume-recycle').check()
  await page.getByTestId('volume-autostart').check()
  const raw=await page.evaluate(k=>localStorage.getItem(k),key)
  assert(!/autoStart|recycleSourceAfterExtract|password/.test(raw))
  const rows=JSON.parse(raw)
  assert.equal(rows.length,1)
  assert(rows[0].missing.some(path=>path.endsWith(volume(2))))
  console.log('First process: detected missing .002')
})
await launch([],async page=>{
  await openList(page)
  for(const id of ['volume-recycle','volume-autostart'])assert.equal(await page.getByTestId(id).isChecked(),false)
  const review=page.locator('.waiting-volume-review')
  const check=review.getByRole('button',{name:/重新检查|Recheck/})
  await check.click()
  await review.locator('[role=alert]').waitFor()
  assert.match(await review.locator('[role=alert]').innerText(), /分卷还未补齐|volumes are still missing/)
  add(2)
  await check.click()
  await review.waitFor({state:'hidden'})
  await page.waitForFunction(k=>!localStorage.getItem(k),key)
  const start=page.getByTestId('start-decompression-queue')
  await start.waitFor()
  assert(await start.isEnabled())
  assert(!existsSync(join(download,'report.bin'))&&!existsSync(join(download,'sample','report.bin')))
  console.log('Restored and manually rechecked: pending with both flags clear')
  await start.click()
  const outputs=[join(download,'report.bin'),join(download,'sample','report.bin')]
  for(let i=0;i<70&&!outputs.some(f=>existsSync(f));i++)await delay(200)
  const output=outputs.find(f=>existsSync(f))
  assert(output,'No output in destination')
  await delay(1000)
  assert.deepEqual(readFileSync(output),bytes)
  assert([1,2,3].every(n=>existsSync(join(download,volume(n)))))
  console.log('Extracted identical file after manual Start, original volumes untouched',output)
})
const target=join(work,'明确目录')
mkdirSync(target)
for (const [flag,name,folder] of [['--extract-here','here',false],['--extract-to','named',true]]) {
  const archive=join(target,name+'.zip')
  execFileSync(seven,['a','-tzip',archive,'report.bin'],{cwd:sample,windowsHide:true,stdio:'ignore'})
  const out=join(target,folder?name:'','report.bin')
  await launch([flag,archive],async page=>{
    for(let i=0;i<90&&!existsSync(out);i++)await delay(160)
    assert(existsSync(out),'Expected destination: '+out)
    await delay(450)
    assert.deepEqual(readFileSync(out),bytes)
    assert(existsSync(archive))
    console.log('Exact destination and bytes',flag,out)
  })
}
