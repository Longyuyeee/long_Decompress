// Simulate a history write failure only in the disposable portable test database.
import { launch, work, setView, themes } from './portable-test-host.mjs'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'

const fixture = 'tests/fixtures/archives/lzop-prefix-174'
const { entries } = JSON.parse(readFileSync(join(fixture, 'manifest.json'), 'utf8'))
const original = readFileSync(join(fixture, 'complete.lzo')).subarray(0, -100)
const path = join(work, '旅行备份.lzo')
const destination = join(work, '找回的资料')
writeFileSync(path, original)
mkdirSync(destination)
console.log('Evidence', work)
const database = join(work, 'Long-Decompress-Portable', 'Data', 'data.db')
function simulateWriteFailure(enabled) {
  const sql = enabled
    ? "CREATE TRIGGER test_history_failure BEFORE INSERT ON task_operation_history BEGIN SELECT RAISE(ABORT,'history unavailable'); END"
    : 'DROP TRIGGER test_history_failure'
  execFileSync('python', ['-c', 'import sys,sqlite3; db=sqlite3.connect(sys.argv[1]); db.execute(sys.argv[2]); db.commit(); db.close()', database, sql], { windowsHide: true })
}
const checkFiles = () => {
  assert.deepEqual(readFileSync(path), original)
  const dirs = readdirSync(destination)
  assert.equal(dirs.length, 1)
  const folder = join(destination, dirs[0])
  for (const entry of entries.slice(0, 2)) {
    assert.equal(createHash('sha256').update(readFileSync(join(folder, entry.name))).digest('hex'), entry.sha256)
  }
  assert.equal(readdirSync(folder, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).length, 2)
}

await launch(['--repair-archive', path], async page => {
  const get = id => page.getByTestId(id)
  const snap = name => page.screenshot({ path: join(work, name + '.png'), scale: 'css', animations: 'disabled' })
  if (process.argv.includes('--compact')) await setView(page, await page.context().newCDPSession(page), themes[4])
  try {
    await get('open-lzop-recovery').click()
    await get('lzop-recovery-count').waitFor()
    assert.match(await get('lzop-recovery-count').innerText(), /4 个完整文件/)
    for (const id of [2, 3]) await page.locator('[data-recovery-member="' + id + '"] input').uncheck()
    await get('lzop-recovery-output').fill(destination)
    await snap('select-files')
    simulateWriteFailure(true)
    try {
      await get('lzop-recovery-confirm').click()
      await get('lzop-recovery-save-history').waitFor()
      assert.match(await get('lzop-recovery-result').innerText(), /已提取 2 个文件/)
      checkFiles()
      await get('lzop-recovery-save-history').scrollIntoViewIfNeeded()
      await snap('retry-history')
    } finally {
      simulateWriteFailure(false)
    }
    await get('lzop-recovery-save-history').click()
    await get('lzop-recovery-save-history').waitFor({ state: 'detached' })
    checkFiles()
    await snap('saved-result')
    await page.getByRole('button', { name: '关闭', exact: true }).last().click()
    await get('nav-History').click()
    const rows = get('history-record-row')
    await rows.first().waitFor()
    assert.equal(await rows.count(), 1)
    assert.match(await rows.innerText(), /部分提取/)
    await snap('saved-history')
    console.log('Recovered 2 of 4 complete members, verified hashes, one result folder and one history record after retry')
  } catch (error) {
    await snap('error')
    throw error
  }
})
