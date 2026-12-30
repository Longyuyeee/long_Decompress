// Run npm run test:fixtures:media:images first. Use an isolated Windows portable copy.
import { launch, work } from './portable-test-host.mjs'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { copyFileSync, readFileSync, readdirSync, statSync, mkdirSync } from 'node:fs'

const directory = join(work,'婚礼照片')
mkdirSync(directory)
const inputs = []
for (const [count, regular, alternate, large, every] of [
  [34,'small-detail.jpg','exif-orientation.jpg','large-photo.jpg',10],
  [33,'opaque-small.png','transparent.png','large-alpha.png',5],
  [33,'alpha-small.webp','photo.webp','large-photo.webp',3],
]) {
  for (let i=0;i<count;i++) {
    const name = i===count-1 ? large : i%every===0 ? alternate : regular
    const source = join('test-results/media-fixture-audit/fixtures/images',name)
    const path = join(directory,String(inputs.length+1).padStart(3,'0')+'-'+name)
    copyFileSync(source,path)
    inputs.push({path,source})
  }
}
console.log('Evidence',work)
await launch([],async page=>{
  const get = id => page.getByTestId(id)
  const snap = name => page.screenshot({path:join(work,name+'.png'),scale:'css',animations:'disabled'})
  try {
    await get('nav-SpecialCompression').click()
    await get('compression-mode-image').click()
    await get('dropzone-file').waitFor()
    await page.evaluate(payload => new Promise((resolve,reject)=>{
      const [callback,error] = crypto.getRandomValues(new Uint32Array(2))
      window['_'+callback] = resolve
      window['_'+error] = reject
      window.__TAURI_IPC__({cmd:'tauri',callback,error,__tauriModule:'Event',
        message:{cmd:'emit',event:'tauri://file-drop',windowLabel:null,payload}})
    }),inputs.map(i=>i.path))
    await get('image-start').filter({hasText:'压缩全部 100 张'}).waitFor({timeout:120000})
    await get('image-toggle-global-settings').click()
    await page.getByRole('dialog',{name:'图片批量设置'}).getByTestId('image-setting-conflict').click()
    await page.getByRole('option',{name:'自动重命名'}).click()
    await get('image-save-global-settings').click()
    await get('image-start').click()
    await page.getByRole('button',{name:'全部完成',exact:true}).waitFor({timeout:120000})
    await page.locator('.batch-summary').waitFor()
    await snap('batch')
    const progress = await page.locator('.batch-progress').innerText()
    assert.match(progress,/已完成\s*100\/100/)
    assert.match(progress,/100\.00%/)
    assert.match(progress,/图片处理完成：100 个结果，0 个跳过，0 个失败，0 个取消/)
    assert.equal(await page.locator('.image-status.completed').count(),100)
    assert.equal(await page.locator('.toast-item').count(),0)
    const originals = new Set(inputs.map(i=>i.path))
    for (const {path,source} of inputs) assert.deepEqual(readFileSync(path),readFileSync(source))
    const outputs = readdirSync(directory).map(name=>join(directory,name)).filter(path=>!originals.has(path))
    assert.equal(outputs.length,100)
    for (const file of outputs) assert(statSync(file).size>0)
    await get('global-progress-summary').click()
    await get('global-progress-bar').getByRole('button',{name:'清理已完成'}).click()
    await get('global-progress-bar').waitFor({state:'hidden'})
    assert.equal(await page.locator('.batch-progress,.image-row').count(),0)
    await get('nav-History').click()
    await get('history-record-row').first().waitFor()
    await snap('history')
    assert.equal(readdirSync(directory).length,200)
    console.log('100 originals preserved, 100 distinct non-empty outputs, complete summary and cleanup verified')
  } catch(error) { await snap('error'); throw error }
})
