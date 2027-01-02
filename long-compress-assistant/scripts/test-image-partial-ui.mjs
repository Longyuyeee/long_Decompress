// Isolated Windows desktop. Replace only the interrupted download, then retry it.
import { launch, work, setView, themes } from './portable-test-host.mjs'
import { join } from 'node:path'
import { readFileSync,writeFileSync,readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const bytes=readFileSync('../icon.png')
const inputs=[join(work,'下载好的封面.png'),join(work,'下载中断的封面.png')]
const original=[bytes,bytes.subarray(0,29)]
const pictures = () => readdirSync(work).filter(name=>name.endsWith('.png') && !name.startsWith('partial-')).map(name=>join(work,name))
const results = () => pictures().filter(path=>!inputs.includes(path))
inputs.forEach((path,i)=>writeFileSync(path,original[i]))
console.log('Evidence',work)
await launch([],async page=>{
  const get=id=>page.getByTestId(id)
  const snap=name=>page.screenshot({path:join(work,name+'.png'),scale:'css',animations:'disabled'})
  try{
    if(process.argv.includes('--compact')) await setView(page,await page.context().newCDPSession(page),themes[4])
    await get('nav-SpecialCompression').click()
    await get('compression-mode-image').click()
    await get('dropzone-file').waitFor()
    await page.evaluate(payload=>new Promise((resolve,reject)=>{
      const [callback,error]=crypto.getRandomValues(new Uint32Array(2))
      window['_'+callback]=resolve
      window['_'+error]=reject
      window.__TAURI_IPC__({cmd:'tauri',callback,error,__tauriModule:'Event',message:{cmd:'emit',event:'tauri://file-drop',windowLabel:null,payload}})
    }),inputs)
    await get('image-unreadable-count').waitFor()
    await snap('partial-import')
    await get('image-toggle-global-settings').click()
    await page.getByRole('dialog',{name:'图片批量设置'}).getByTestId('image-setting-conflict').click()
    await page.getByRole('option',{name:'自动重命名'}).click()
    await get('image-save-global-settings').click()
    await get('image-start').click()
    await page.locator('.image-status.completed').waitFor()
    await get('event-center-count').waitFor()
    await snap('partial-result')
    assert.equal(await page.locator('.toast-item').count(),0)
    assert.match(await get('image-unreadable-count').innerText(),/已完成 1\/2，1 张无法读取/)
    assert(await get('image-unreadable-count').evaluate(el=>el.scrollWidth<=el.clientWidth))
    await get('image-unreadable-count').click()
    await get('media-failure-open').waitFor()
    assert(await get('media-failure-open').evaluate(el=>document.activeElement===el))
    assert.equal(pictures().length,3)
    inputs.forEach((path,i)=>assert.deepEqual(readFileSync(path),original[i]))
    await get('nav-History').click()
    await get('history-record-row').waitFor()
    await get('event-center-open').click()
    await get('event-center-messages-tab').click()
    await get('event-center-message').filter({hasText:'已完成 1/2'}).click()
    await snap('partial-notice')
    await page.getByText('查看未读取图片',{exact:true}).click()
    const rejected=page.locator('.image-task.rejected')
    await rejected.waitFor()
    await page.waitForFunction(()=>{
      const el=document.querySelector('.image-task.rejected .media-failure-link')
      if(!el) return false
      const r=el.getBoundingClientRect(),b=el.closest('.image-list').getBoundingClientRect()
      return r.top>=b.top && r.bottom<=b.bottom
    })
    await snap('partial-locate')
    assert.match(await rejected.innerText(),/下载中断的封面/)
    assert(await rejected.evaluate(el=>{
      const r=el.getBoundingClientRect(),b=el.closest('.image-list').getBoundingClientRect()
      return r.top < b.bottom && r.bottom > b.top
    }))
    assert.equal(await page.locator('.toast-item').count(),0)
    await get('media-failure-open').click()
    await get('media-failure-detail').waitFor()
    await snap('partial-retry')
    const [first] = results()
    const result = readFileSync(first)
    writeFileSync(inputs[1],bytes)
    await get('media-retry-commit').click()
    await get('image-unreadable-count').waitFor({state:'hidden'})
    await get('image-start').filter({hasText:'压缩全部 1 张'}).click()
    await page.locator('.image-status.completed').nth(1).waitFor()
    await snap('partial-recovered')
    assert.deepEqual(readFileSync(first),result)
    for (const path of inputs) assert.deepEqual(readFileSync(path),bytes)
    const outputs = results()
    assert.equal(outputs.length,2)
    for (const file of outputs) assert(readFileSync(file).length>0)
    console.log('1/2 summary, both navigation paths, retry after replacement, 2 original files and 2 outputs verified')
  }catch(e){await snap('partial-error').catch(()=>{});throw e}
})
