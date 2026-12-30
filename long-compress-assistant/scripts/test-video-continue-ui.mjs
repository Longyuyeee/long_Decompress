// Change the quality only after the first same-name clip has finished.
import { launch,work, setView, themes, fullyVisible } from './portable-test-host.mjs'
import { readFileSync,writeFileSync,readdirSync,mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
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
    if (process.argv.includes('--checksums')) {
      const handoff=async folder=>{
        await get('nav-History').click()
        const row=rows.filter({hasText:folder+' / 周末郊游.compressed.mp4'})
        await row.getByRole('button',{name:'更多结果操作'}).click()
        await page.getByRole('menuitem',{name:'生成校验清单'}).click()
      }
      const compute=async (folder,bytes)=>{
        await get('checksum-calculate-start').click()
        const row=page.locator('[data-testid="checksum-calculation-entry"][data-status="success"]')
        await row.waitFor()
        assert.equal(await row.count(),1)
        await get('checksum-calculation-toggle').click()
        const details=await get('checksum-calculation-details').innerText()
        assert(details.includes(join(work,folder,'周末郊游.compressed.mp4')),details)
        assert(details.toLowerCase().includes(createHash('sha256').update(bytes).digest('hex')))
        await snap(folder==='相机A'?'digest-a':'digest-b')
        assert(await fullyVisible(get('checksum-calculation-details').locator('code').last()), '应显示完整摘要')
      }
      await handoff('相机A')
      await compute('相机A',first)
      await handoff('相机B')
      const panel=get('checksum-pending-sources')
      await panel.waitFor()
      assert((await panel.innerText()).includes('相机B / 周末郊游.compressed.mp4'))
      assert((await panel.innerText()).includes('相机A / 周末郊游.compressed.mp4'))
      assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      await snap('keep-first')
      for (const name of ['使用这组文件', '保留当前列表']) {
        assert(await fullyVisible(panel.getByRole('button', { name })), name + ' 应无需滚动即可点击')
      }
      const checkPair = async () => {
        const layout = await panel.locator('button').evaluateAll(buttons =>
          buttons.map(button => {
            const { top, left, right } = button.getBoundingClientRect()
            return { top, left, right }
          }))
        assert.equal(layout.length, 2)
        assert(Math.abs(layout[0].top - layout[1].top) < 1 && layout[0].right < layout[1].left,
          '两种选择应并排显示 ' + JSON.stringify(layout))
      }
      await checkPair()
      if (process.argv.includes('--themes')) {
        const session = await page.context().newCDPSession(page)
        for (const theme of themes) {
          await setView(page, session, theme)
          await snap('confirm-' + theme[0])
          await checkPair()
          for (const name of ['使用这组文件', '保留当前列表']) {
            assert(await fullyVisible(panel.getByRole('button', { name })), theme[0] + ' ' + name)
          }
          assert(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
        }
        await setView(page, session, themes[4])
      }
      await panel.getByRole('button',{name:'保留当前列表'}).click()
      assert.equal(await get('checksum-calculation-entry').count(),1)
      assert((await get('checksum-calculation-entry').innerText()).toLowerCase().includes(createHash('sha256').update(first).digest('hex')))
      await handoff('相机B')
      await panel.getByRole('button',{name:'使用这组文件'}).click()
      await get('checksum-calculation-entry').waitFor({state:'detached'})
      await compute('相机B',second)
      assert.deepEqual(result(files[0]),first)
      assert.deepEqual(result(files[1]),second)
    }
    console.log('Two videos with same name in different folders: original and result 1 unchanged after mode change, quality',q, 'first',first.length,'second',second.length,'history 2')
  }catch(e){await snap('video-error').catch(()=>{});throw e}
})
