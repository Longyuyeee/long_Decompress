// Run with scripts/private_desktop.py and the Windows portable ZIP. No installed data.
import { launch, work, setView, themes, fullyVisible } from './portable-test-host.mjs'
import { join, extname } from 'node:path'
import { copyFileSync, readFileSync, writeFileSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'

// A plain single-page PDF with compressible vector content.
function pdf() {
  let text = '%PDF-1.4\n'
  const offsets = []
  function object(body) {
    offsets.push(text.length)
    text += offsets.length + ' 0 obj\n' + body + '\nendobj\n'
  }
  object('<< /Type /Catalog /Pages 2 0 R >>')
  object('<< /Type /Pages /Count 1 /Kids [3 0 R] >>')
  object('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 400] /Resources << >> /Contents 4 0 R >>')
  const content = '0 0.3 0.4 rg\n' + '20 20 90 90 re f\n'.repeat(200)
  object('<< /Length ' + content.length + ' >>\nstream\n' + content + 'endstream')
  const start = text.length
  text += 'xref\n0 5\n0000000000 65535 f \n'
  for (const offset of offsets) text += String(offset).padStart(10, '0') + ' 00000 n \n'
  return text + 'trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n' + start + '\n%%EOF\n'
}
const mode = process.argv[3] || 'image'
const source = join(work, {image:'封面.png',video:'样片.mp4',pdf:'图稿.pdf'}[mode])
if (mode === 'pdf') writeFileSync(source, pdf())
else copyFileSync(mode === 'video' ? 'tests/fixtures/media/videos/h265.mp4' : '../icon.png', source)
const original = readFileSync(source)
console.log('Evidence', work)
await launch(mode === 'image' ? ['--image-webp', source] : [], async page => {
  const get = id => page.getByTestId(id)
  const capture = name => page.screenshot({ path: join(work, mode + '-' + name + '.png'), scale: 'css', animations: 'disabled' })
  const session = await page.context().newCDPSession(page)
  const compact = process.argv.includes('--compact')
  const checkVisible = async control => {
    assert(await control.evaluate(el => {
      const bounds = el.getBoundingClientRect()
      const parent = el.closest('.workspace-scroll-region')?.getBoundingClientRect()
      return bounds.width > 0 && bounds.height > 0 && bounds.left >= 0 && bounds.right <= innerWidth &&
        bounds.top >= (parent?.top ?? 0) && bounds.bottom <= (parent?.bottom ?? innerHeight) + 1 &&
        el.scrollWidth <= el.clientWidth + 1
    }), 'Size summary must be visible without expanding the video')
  }
  try {
    if (compact) await setView(page,session,themes[4])
    if (mode !== 'image') {
      await get('nav-SpecialCompression').click()
      await get('compression-mode-' + mode).click()
      await get('dropzone-file').waitFor()
      await page.evaluate(path => new Promise((resolve, reject) => {
        const [callback, error] = crypto.getRandomValues(new Uint32Array(2))
        window['_' + callback] = resolve
        window['_' + error] = reject
        window.__TAURI_IPC__({ cmd: 'tauri', callback, error, __tauriModule: 'Event',
          message: { cmd: 'emit', event: 'tauri://file-drop', windowLabel: null, payload: [path] } })
      }), source)
    }
    if (mode === 'pdf') await get('pdf-freeze-configuration').click()
    const start = mode === 'video' ? page.getByRole('button',{name:'开始视频压缩'}) : get(mode === 'pdf' ? 'pdf-start-batch' : 'image-start')
    if (mode === 'image') {
      await page.locator('.image-row').filter({hasText:'等待开始'}).waitFor()
      await capture('ready')
      assert.equal(await page.locator('.toast-item').count(),0,'Import notice overlaps the preview')
    }
    if (mode === 'video') {
      await get('video-draft-card').filter({hasText:'规划就绪'}).waitFor()
      await capture('plan')
      const warning = get('video-size-warning')
      assert.equal(await warning.count(),1)
      await checkVisible(warning)
      assert.match(await warning.innerText(),/预计比原片大/)
      assert.equal(await get('video-size-result').count(),0)
      assert.equal(readdirSync(work).filter(name=>name.endsWith('.mp4')).length,1)
    }
    if (process.argv.includes('--double-click')) await start.dblclick()
    else await start.click()
    await get('special-compression-center').getByText('已完成', {exact:true}).first().waitFor({timeout:30000})
    await page.getByRole('button', {name:'全部完成', exact:true}).waitFor()
    if (mode === 'pdf') {
      assert.equal(await page.locator('.toast-item').count(), 0, 'Success notice overlaps PDF result operations')
      const actions = get('pdf-compression-workspace')
      await actions.getByRole('button', { name: '复制路径' }).click({ trial: true })
      await actions.getByTestId('result-generate-checksums').click({ trial: true })
    }
    await capture('completed')
    assert.doesNotMatch(await page.locator('body').innerText(), /解压中心只接收|已忽略.*不受支持/)
    const files = () => readdirSync(work).filter(file => join(work,file)!==source && ['.mp4','.webp','.pdf'].includes(extname(file)))
    assert.equal(files().length, 1)
    const path = join(work, files()[0])
    const result = readFileSync(path)
    assert(result.length > 0)
    if (mode === 'pdf' && process.argv.includes('--checksum')) {
      await get('pdf-compression-workspace').getByTestId('result-generate-checksums').click()
      await get('checksum-source-summary').waitFor()
      assert((await get('checksum-source-summary').innerText()).includes(files()[0]))
      await get('checksum-calculate-start').click()
      const row = get('checksum-calculation-entry')
      await page.locator('[data-testid="checksum-calculation-entry"][data-status="success"]').waitFor()
      await row.getByTestId('checksum-calculation-toggle').click()
      const details = await row.getByTestId('checksum-calculation-details').innerText()
      assert(details.includes(path), details)
      assert(details.toLowerCase().includes(createHash('sha256').update(result).digest('hex')), details)
      assert.equal(await page.locator('.toast-item').count(), 0, 'Success notice overlaps checksum details')
      await capture('checksum')
      const expanded = row.getByTestId('checksum-calculation-details')
      assert(await fullyVisible(expanded.locator('code').last()), '展开后无需滚动即可核对完整摘要')
      await expanded.locator('code').last().scrollIntoViewIfNeeded()
      assert(await expanded.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'Expanded digest must wrap')
      await capture('checksum-details')
      await get('nav-SpecialCompression').click()
      await get('compression-mode-pdf').click()
      await get('pdf-open-default-app').waitFor()
    }
    if (mode === 'image') {
      const preview = page.locator('.preview-card.result-ready img')
      await preview.waitFor()
      await preview.evaluate(image=>image.decode())
      assert.equal(await page.locator('.toast-item').count(),0,'Success notice overlaps the comparison')
      const slider = page.getByRole('button',{name:'滑动对比'})
      await slider.click()
      const handle = page.getByRole('slider',{name:'左侧原图与右侧结果图的分界'})
      await handle.press('ArrowRight')
      assert.equal(await handle.inputValue(),'51')
      await capture('comparison')
      assert.match(await page.locator('.image-row').innerText(),/节省/)
    }
    if (mode === 'video') {
      assert(result.length > original.length, 'The real transcode must exercise an increase')
      const kib = bytes => (bytes/1024).toFixed(1) + ' KiB'
      const summary = get('video-size-result')
      await checkVisible(summary)
      const facts = await summary.innerText()
      assert(facts.includes(kib(original.length) + ' → ' + kib(result.length)), facts)
      assert(facts.includes('增加 ' + kib(result.length - original.length)), facts)
      const card = get('video-draft-card')
      await card.locator('.expand').click()
      await get('video-open-default-app').waitFor()
      await capture('details')
      assert.doesNotMatch(await card.innerText(),/预计|ETA|仍在编码/)
      await card.locator('.expand').click()
      await get('video-toggle-global-settings').click()
      await get('video-save-global-settings').click()
      assert.equal(await summary.innerText(), facts)
      assert(await start.isDisabled())
    }
    await get('global-progress-summary').click()
    await get('global-progress-bar').getByRole('button',{name:'清理已完成'}).click()
    await get('global-progress-bar').waitFor({state:'hidden'})
    await capture('cleared')
    assert.equal(await get(mode + '-workspace-scroll-region').count(), 0)
    assert(await start.isDisabled())
    assert.deepEqual(readFileSync(path), result)
    assert.deepEqual(readFileSync(source), original)
    await get('event-center-open').click()
    await get('event-center-messages-tab').click()
    if (mode === 'image') {
      const messages = await get('event-center-list').innerText()
      assert.match(messages,/已带入图片/)
      assert.match(messages,/图片处理完成：1 个结果/)
    }
    if (mode === 'pdf') {
      assert.match(await get('event-center-list').innerText(), /PDF 处理结束：1 个完成，0 个失败，0 个取消/)
      if (process.argv.includes('--checksum')) {
        assert.match(await get('event-center-list').innerText(), /已计算 1 个文件的 SHA256 校验和/)
      }
      await capture('event')
    }
    assert.doesNotMatch(await get('event-center-list').innerText(), /解压中心只接收|已忽略.*不受支持/)
    await page.keyboard.press('Escape')
    await get('nav-History').click()
    await get('history-record-row').waitFor()
    assert.match(await get('history-record-row').innerText(),/已完成/)
    console.log(mode, 'result retained on disk and in history, no pending item', result.length)
  } catch (error) {
    await capture('error')
    throw error
  }
})
