import { work, seven, launch } from './portable-test-host.mjs'
import { join } from 'node:path'
import { existsSync, readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { randomBytes } from 'node:crypto'
import assert from 'node:assert/strict'

const sample=join(work,'source')
const download=join(work,'下载 测试')
mkdirSync(sample)
mkdirSync(download)
const bytes=randomBytes(150000)
writeFileSync(join(sample,'report.bin'),bytes)
execFileSync(seven,['a','-t7z','-mx0','-v64k','sample.7z','report.bin'],{cwd:sample,windowsHide:true,stdio:'ignore'})
const volume=n=>'sample.7z.00'+n
const add=n=>copyFileSync(join(sample,volume(n)),join(download,volume(n)))
add(1)
add(3)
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
