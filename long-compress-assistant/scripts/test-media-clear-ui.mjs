// Run with scripts/private_desktop.py and the Windows portable ZIP. No installed data.
import { launch, work } from './portable-test-host.mjs'
import { join, extname } from 'node:path'
import { copyFileSync, readFileSync, writeFileSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'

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
  try {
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
    await start.click()
    await get('special-compression-center').getByText('已完成', {exact:true}).first().waitFor({timeout:30000})
    await page.getByRole('button', {name:'全部完成', exact:true}).waitFor()
    await capture('completed')
    assert.doesNotMatch(await page.locator('body').innerText(), /解压中心只接收|已忽略.*不受支持/)
    const files = () => readdirSync(work).filter(file => join(work,file)!==source && ['.mp4','.webp','.pdf'].includes(extname(file)))
    assert.equal(files().length, 1)
    const path = join(work, files()[0])
    const result = readFileSync(path)
    assert(result.length > 0)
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
