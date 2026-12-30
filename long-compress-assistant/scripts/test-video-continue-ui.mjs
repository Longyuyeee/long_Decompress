// Change the quality only after the first same-name clip has finished.
import { launch,work, setView, themes } from './portable-test-host.mjs'
import { readFileSync,writeFileSync,readdirSync,mkdirSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const original=readFileSync('tests/fixtures/media/videos/h265.mp4')
const files=['相机A','相机B'].map(name=>{
  const dir=join(work,name)
  mkdirSync(dir)
  const path=join(dir,'周末郊游.mp4')
  writeFileSync(path,original)
  return {path,dir}
})
console.log('Evidence', work)
const result=({path,dir})=>{
  const out=readdirSync(dir).map(name=>join(dir,name)).filter(n=>n!==path)
  assert.equal(out.length,1)
  return readFileSync(out[0])
}
await launch([],async page=>{
  const get=id=>page.getByTestId(id)
  const snap=name=>page.screenshot({path:join(work,name+'.png'),scale:'css',animations:'disabled'})
  const drop=path=>page.evaluate(path=>new Promise((resolve,reject)=>{
    const [callback,error]=crypto.getRandomValues(new Uint32Array(2))
    window['_'+callback]=resolve
    window['_'+error]=reject
    window.__TAURI_IPC__({cmd:'tauri',callback,error,__tauriModule:'Event',message:{cmd:'emit',event:'tauri://file-drop',windowLabel:null,payload:[path]}})
  }),path)
  try{
    if (process.argv.includes('--compact')) await setView(page,await page.context().newCDPSession(page),themes[4])
    await get('nav-SpecialCompression').click()
    await get('compression-mode-video').click()
    await get('dropzone-file').waitFor()
    const go=page.getByRole('button',{name:'开始视频压缩'})
    await drop(files[0].path)
    await get('video-size-warning').waitFor()
    await go.click()
    await get('video-size-result').waitFor({timeout:30000})
    const first=result(files[0])
    const label=await get('video-size-result').innerText()
    await get('compression-mode-image').click()
    await get('compression-mode-video').click()
    assert.equal(await get('video-size-result').innerText(),label)
    await drop(files[1].path)
    await get('video-draft-card').nth(1).filter({hasText:'规划就绪'}).waitFor()
    await get('video-toggle-global-settings').click()
    const slider=page.getByRole('dialog').getByTestId('video-quality-slider')
    await slider.press('Home')
    await slider.press('PageUp')
    const q=await slider.inputValue()
    await get('video-save-global-settings').click()
    await get('video-draft-card').nth(1).filter({hasText:'规划就绪'}).waitFor()
    await snap('two-videos')
    for (const [i,file] of files.entries()) {
      const identity=get('video-draft-card').nth(i).locator('.file-identity small')
      assert.equal(await identity.getAttribute('title'),file.path)
      assert((await identity.innerText()).includes(i===0?'相机A / 周末郊游.mp4':'相机B / 周末郊游.mp4'))
      assert(await identity.isVisible())
    }
    const warning = await get('video-size-warning').innerText()
    assert.match(warning,/可能比原片大/)
    const range = warning.match(/预计 ([\d.]+) KiB–([\d.]+) KiB/)
    assert(range,warning)
    assert.equal(await get('video-size-result').innerText(),label)
    assert.equal(readdirSync(files[1].dir).length,1)
    await go.click()
    await get('video-size-result').nth(1).waitFor({timeout:30000})
    await snap('two-results')
    assert.equal(await get('video-size-result').first().innerText(),label)
    assert.deepEqual(result(files[0]),first)
    const second=result(files[1])
    assert(second.length>0 && second.length!==first.length)
    assert(second.length >= Number(range[1])*1024 && second.length <= Number(range[2])*1024,
      'Quality '+q+' produced '+second.length+' bytes outside '+range[0])
    assert(await go.isDisabled())
    for(const item of files) assert.deepEqual(readFileSync(item.path),original)
    await get('nav-History').click()
    await get('history-record-row').nth(1).waitFor()
    await snap('two-history')
    const rows=get('history-record-row')
    assert.equal(await rows.count(),2)
    for (const folder of ['相机A','相机B']) {
      const row=rows.filter({hasText:folder+' / 周末郊游.compressed.mp4'})
      assert.equal(await row.count(),1)
      const dir=join(work,folder)
      const path=join(dir,'周末郊游.compressed.mp4')
      assert.equal(await row.locator('p[title]').first().getAttribute('title'),path)
      await row.click()
      assert((await get('history-detail').innerText()).includes(path))
      await page.keyboard.press('Escape')
      await get('history-detail').waitFor({state:'hidden'})
    }
    console.log('Two videos with same name in different folders: original and result 1 unchanged after mode change, quality',q, 'first',first.length,'second',second.length,'history 2')
  }catch(e){await snap('video-error').catch(()=>{});throw e}
})
