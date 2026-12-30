// Windows isolated desktop. Mix a bad CRC and an incomplete directory with a working ZIP.
import { launch, work, seven } from './portable-test-host.mjs'
import { join } from 'node:path'
import { existsSync, mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'

const source = join(work, '来源')
mkdirSync(source)
const cases = ['坏掉的照片', '下载到一半', '完整资料'].map((name, n) => {
  const path = join(work, name + '.zip')
  const file = name + '.txt'
  const text = '这份资料包含完整正文，需要原样保留。'.repeat(2000)
  writeFileSync(join(source, file), text)
  execFileSync(seven, ['a', '-tzip', '-mx=0', path, file], {cwd:source, windowsHide:true, stdio:'ignore'})
  let data = readFileSync(path)
  if (n === 0) {
    const start = 30 + data.readUInt16LE(26) + data.readUInt16LE(28)
    assert.equal(data.readUInt16LE(8), 0)
    assert.equal(data.subarray(start, start + 12).toString(), text.slice(0, 4))
    data[start + 23] ^= 1
  }
  if (n === 1) data = data.subarray(0, Math.floor(data.length * 0.62))
  writeFileSync(path, data)
  return {file, path, data, text, name}
})

console.log('Evidence', work)
await launch([], async page => {
  const get = id => page.getByTestId(id)
  const session = await page.context().newCDPSession(page)
  const [width,height] = process.argv.includes('--compact') ? [580,400] : [1240,750]
  await session.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
  assert.deepEqual(await page.evaluate(()=>[innerWidth,innerHeight]),[width,height])
  const snap = id => page.screenshot({path:join(work, id + '.png'), scale:'css', animations:'disabled'})
  await get('dropzone-file').waitFor()
  await page.evaluate(payload => new Promise((resolve, reject) => {
    const [callback, error] = crypto.getRandomValues(new Uint32Array(2))
    window['_' + callback] = resolve
    window['_' + error] = reject
    window.__TAURI_IPC__({cmd:'tauri', callback, error, __tauriModule:'Event',
      message:{cmd:'emit', event:'tauri://file-drop', windowLabel:null, payload}})
  }), cases.map(c => c.path))
  const row = name => get('task-row').filter({hasText:name})
  await row(cases[2].name).waitFor()
  await get('start-decompression-queue').click()
  try {
    await row(cases[2].name).locator('[data-status=completed]').waitFor()
    for (const c of cases.slice(0, 2)) await row(c.name).locator('[data-status=failed]').waitFor()
    await snap('queue')
    const alerts = page.locator('.toast-item[role=alert]')
    await alerts.nth(1).waitFor()
    const notifications = await alerts.allInnerTexts()
    assert(notifications.some(t=>t.includes('坏掉的照片.zip') && t.includes('ZIP 文件损坏或不完整')))
    assert(notifications.some(t=>t.includes('下载到一半.zip') && t.includes('归档损坏或不完整')))
    assert.doesNotMatch(notifications.join(' '), /Invalid checksum|EOCD/)
    assert.equal(await page.locator('.task-password-cell input').count(), 0)
    for (const [idx, c] of cases.entries()) {
      assert.deepEqual(readFileSync(c.path), c.data)
      if (idx === 2) assert.equal(readFileSync(join(work, c.file), 'utf8'), c.text)
      else {
        assert(!existsSync(join(work, c.file)))
        assert.match(await row(c.name).innerText(), /文件损坏或不完整/)
      }
    }
    assert(!readdirSync(work).some(a => a.startsWith('.long-extract-')))
    await get('nav-History').click()
    const records = get('history-record-row')
    await records.nth(2).waitFor()
    await page.locator('summary').filter({hasText:'更多筛选'}).click()
    await get('history-failure-filter').selectOption('damaged')
    await records.filter({hasText:cases[2].name}).waitFor({state:'detached'})
    await records.nth(1).waitFor()
    await page.keyboard.press('Escape')
    assert.equal(await records.count(), 2)
    await snap('history')
    for (const [idx, c] of cases.slice(0, 2).entries()) {
      await records.filter({hasText:c.name}).click()
      const failure = get('history-final-failure')
      await failure.waitFor()
      await snap('reason' + idx)
      const content = await failure.innerText()
      console.log(c.name, content)
      if (idx === 0) assert(await alerts.count() > 0, 'Verify the drawer while a previous alert is still visible')
      assert(await failure.evaluate(el => {
        const rect = el.getBoundingClientRect()
        const stack = document.querySelector('.toast-stack')?.getBoundingClientRect()
        return !stack || !stack.height || stack.right <= rect.left || stack.left >= rect.right ||
          stack.bottom <= rect.top || stack.top >= rect.bottom
      }), 'Notifications overlap the final reason')
      const drawer = get('history-detail')
      assert(await drawer.evaluate(el => {
        const rect = el.getBoundingClientRect()
        const stack = document.querySelector('.toast-stack')?.getBoundingClientRect()
        return !stack || !stack.height || stack.right <= rect.left || stack.left >= rect.right ||
          stack.bottom <= rect.top || stack.top >= rect.bottom
      }), 'Notifications cover the details or statistics')
      assert.equal(await drawer.locator('.detail-metric').count(),4)
      assert(await drawer.evaluate(el=>el.scrollWidth <= el.clientWidth))
      if (idx === 0) {
        const notice = alerts.first()
        assert(await notice.isVisible())
        assert.match(await notice.innerText(),/损坏或不完整/)
        await notice.getByRole('button',{name:'关闭错误提示'}).click()
        await drawer.locator('.detail-metric').last().scrollIntoViewIfNeeded()
        await snap('statistics')
        await page.locator('.toast-item').last().waitFor({state:'hidden'})
        assert(await drawer.evaluate(el => el.getBoundingClientRect().bottom === window.innerHeight))
      }
      assert.match(content, idx === 0 ? /文件损坏或不完整 · 解压/ : /文件损坏或不完整 · 归档检测/)
      if (idx === 0) {
        assert.match(content, /CRC 校验/)
        assert.doesNotMatch(content, /Invalid checksum/)
      } else {
        assert.match(content, /ZIP 目录结束标记/)
        assert.match(content, /重新获取完整文件/)
        assert.doesNotMatch(content, /invalid Zip archive|EOCD|解压失败.*归档检测失败/)
      }
      assert.doesNotMatch(content, /密码错误|输入密码|重试密码|archive-extraction:/)
      await page.keyboard.press('Escape')
      await failure.waitFor({state:'hidden'})
    }
    console.log('Both failures explained and filterable, good archive extracted exactly, all inputs preserved.')
  } catch (error) {
    await snap('error')
    throw error
  }
})
