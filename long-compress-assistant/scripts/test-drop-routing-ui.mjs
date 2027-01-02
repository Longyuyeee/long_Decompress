// Run with scripts/private_desktop.py against an isolated portable copy.
import { launch, work, seven } from './portable-test-host.mjs'
import { join } from 'node:path'
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'

const source = join(work, 'source')
mkdirSync(source)
const sample = join(work, '合作方报价.zip')
const plain = join(work, '项目说明.zip')
const text = '独立测试文件'
const pass = 'fixture-11014'
for (const [archive, file, flags] of [[sample,'报价.txt',['-p' + pass, '-mem=AES256']], [plain,'说明.txt',[]]]) {
  writeFileSync(join(source,file),text)
  execFileSync(seven,['a','-tzip',...flags, archive, file], {cwd:source, windowsHide:true, stdio:'ignore'})
}
const original = readFileSync(sample)
console.log('Evidence', work)
await launch([], async page => {
  const get = id => page.getByTestId(id)
  const capture = name => page.screenshot({path:join(work,name + '.png'), scale:'css', animations:'disabled'})
  const drop = async paths => {
    await get('dropzone-file').waitFor()
    await page.evaluate(payload => new Promise((resolve,reject) => {
      const [callback,error] = crypto.getRandomValues(new Uint32Array(2))
      window['_' + callback] = resolve
      window['_' + error] = reject
      window.__TAURI_IPC__({cmd:'tauri',callback,error,__tauriModule:'Event',
        message:{cmd:'emit',event:'tauri://file-drop',windowLabel:null,payload}})
    }), paths)
  }
  try {
    await get('nav-Compress').click()
    await get('compression-center').waitFor()
    await drop([plain])
    await get('compression-draft-row').waitFor()
    await capture('pack-only')
    await get('nav-Decompress').click()
    await get('nav-Decompress').filter({hasText:'解压中心'}).waitFor()
    await get('dropzone-file').waitFor()
    assert.equal(await get('task-row').count(),0)
    await drop([sample,plain])
    await get('task-row').nth(1).waitFor()
    assert.equal(await get('task-row').count(),2)
    await get('start-decompression-queue').click()
    const password = page.locator('.task-password-cell input')
    await password.waitFor()
    await get('task-row').filter({hasText:'项目说明'}).locator('[data-status=completed]').waitFor()
    assert.equal(readFileSync(join(work,'说明.txt'),'utf8'),text)
    assert(!existsSync(join(work,'报价.txt')))
    await capture('waiting')
    await password.fill(pass)
    await get('decompression-header').locator('button').filter({hasText:'清理已完成'}).click()
    await get('task-row').nth(1).waitFor({state:'detached'})
    assert.equal(await password.inputValue(),pass)
    assert.equal(await get('task-row').count(),1)
    await password.press('Enter')
    await get('task-row').locator('[data-status=completed]').waitFor()
    await get('task-row').nth(1).waitFor({state:'detached'})
    assert.equal(readFileSync(join(work,'报价.txt'),'utf8'),text)
    assert.deepEqual(readFileSync(sample), original)
    assert.equal(await get('task-row').count(),1)
    await capture('retried')
    await get('nav-Compress').click()
    await get('compression-draft-row').waitFor()
    assert.equal(await get('compression-draft-row').count(),1)
    console.log('Only the current page imported each drop. Password prompt, cleanup and Enter retry verified.')
  } catch (error) {
    await capture('error')
    throw error
  }
})
