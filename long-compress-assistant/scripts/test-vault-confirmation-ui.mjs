// Run via private_desktop.py with a disposable portable build and --fixed-scale.
// Use synthetic entries only. All filesystem assertions are scoped to that copy.
import {launch, work, setView, themes, fullyVisible} from './portable-test-host.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {join} from 'node:path'
import {mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'

console.log(work)
const data = join(work, 'Long-Decompress-Portable', 'Data', 'passwords')
const records = () => readdirSync(data).filter(name => name.endsWith('.json')).sort()
const note = join(data, 'note.txt')
const folder = join(data, 'notes')
const longName = '发票' + '季度客户汇总'.repeat(13)
const guardOnly = process.argv.includes('--guard-only')

async function vault(page) {
  const session = await page.context().newCDPSession(page)
  await page.getByTestId('nav-Vault').click()
  await page.locator('.vault-add').waitFor()
  const view = i => setView(page, session, themes[i])
  const shot = async name => {
    await delay(380)
    await page.screenshot({path:join(work,name+'.png')})
  }
  const rows = page.locator('tr[id^="vault-row-"]')
  const query = page.locator('.vault-search input')
  const name = page.locator('#password-entry-name')
  const pwd = page.locator('#password-entry-password')
  const save = page.getByTestId('password-entry-save')
  const keep = page.getByTestId('vault-keep-old')
  const confirm = page.getByTestId('vault-confirm')
  const danger = page.locator('.app-dialog .sheet-danger')
  const dialog = page.locator('.dialog-overlay')
  const closed = async () => {
    await dialog.waitFor({state:'detached'})
    await delay(170)
  }
  const menu = async (index, action) => {
    await rows.nth(index).locator('.vault-more').click()
    await page.locator('.vault-actions-panel button').nth(action).click()
    await delay(360)
  }
  const add = async (label, i, notes, keyboard = false) => {
    await page.locator('.vault-add').click()
    await name.waitFor()
    if (keyboard) {
      await delay(300)
      assert(await name.evaluate(el => el === document.activeElement))
    }
    await name.fill(label)
    if (keyboard) {
      await name.press('Enter')
      assert(await pwd.evaluate(el => el === document.activeElement))
    }
    await pwd.fill('SampleOnly-' + i)
    if (notes) await page.locator('#password-entry-notes').fill(notes)
    if (keyboard) await pwd.press('Enter')
    else await save.click()
    await closed()
  }
  const clearDialog = async () => {
    await page.locator('.vault-actions summary').click()
    await page.locator('.vault-operation').last().click()
    await confirm.waitFor()
    await delay(350)
  }
  const checkLayout = async () => {
    const size = await query.evaluate(el => {
      const css = getComputedStyle(el)
      const a = el.getBoundingClientRect()
      const b = document.querySelector('.vault-actions').getBoundingClientRect()
      return {
        available: el.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight),
        overlap: a.right > b.left && a.top < b.bottom && b.top < a.bottom,
        overflow: document.querySelector('.vault-header').scrollWidth - document.querySelector('.vault-header').clientWidth,
      }
    })
    console.log('search',JSON.stringify(size))
    assert(size.available >= 90 && !size.overlap && size.overflow <= 1)
    for (const selector of ['.vault-actions summary','.vault-add','.vault-clear-search','.vault-stats-action']) {
      assert(await fullyVisible(page.locator(selector)),selector)
    }
  }
  return {view,shot,rows,query,name,pwd,save,keep,confirm,danger,closed,menu,add,clearDialog,checkLayout}
}

if (!guardOnly) await launch([],async page => {
  const {view,shot,rows,query,name,pwd,save,keep,closed,menu,add,checkLayout} = await vault(page)
  await view(0)
  assert.equal(await rows.count(),0)
  await add('归档',1,'第一批',true)
  await add('归档',2,'第二批')
  await add('资料',3,'测试')
  assert.equal(records().length,3)
  {
    const saved = page.locator('.vault-located')
    assert.match(await saved.innerText(),/刚保存/)
    assert(await saved.evaluate(el => el === document.activeElement))
    await shot('located')
    await menu(0,0)
    await pwd.fill('NewExample')
    await keep.check()
    await pwd.fill('SampleOnly-3')
    assert.equal(await keep.count(),0)
    await pwd.fill('Another')
    assert.equal(await keep.isChecked(),false)
    await keep.check()
    await pwd.fill('SampleOnly-3')
    await page.keyboard.press('Escape')
    await closed()
    assert.equal(records().length,3)
    await menu(0,0)
    await pwd.fill('Another')
    await keep.check()
    await pwd.fill('SampleOnly-3')
    await name.fill('更新后资料')
    await save.click()
    await closed()
    assert.equal(records().length,3)
    assert.match(await saved.innerText(),/更新后资料/)
    console.log('PASS keyboard, focus, rotation reset and rename')
  }
  await view(4)
  await query.fill('归档')
  await add(longName,4,'第四批')
  {
    assert.equal(await rows.count(),2)
    const notice = page.getByTestId('vault-saved-filtered')
    await shot('glacier')
    assert(await fullyVisible(notice.locator('button').first()))
    await checkLayout()
    await notice.locator('button').first().click()
    assert.equal(await query.inputValue(),longName)
    assert.equal(await rows.count(),1)
    assert(await fullyVisible(page.getByTestId('vault-located')))
    await query.press('Escape')
    assert.equal(await query.inputValue(),'')
    assert.equal(await rows.count(),4)
    for (const i of [1,2,7,0]) {
      await view(i)
      await query.fill('归档')
      await checkLayout()
      await shot('search-'+themes[i][0])
      await page.locator('.vault-clear-search').click()
      assert.equal(await rows.count(),4)
      assert(await query.evaluate(el => document.activeElement === el))
    }
    console.log('PASS saved outside search and responsive controls')
  }
})

await launch([],async page => {
  const {view,shot,rows,query,confirm,danger,closed,menu,clearDialog,pwd,keep,save,add} = await vault(page)
  if (guardOnly) {
    await view(1)
    for (const label of ['归档','项目','资料','备份']) await add(label,label,'')
  } else {
    await view(2)
    assert.equal(await rows.count(),4)
    await query.fill('归档')
    assert.equal(await rows.count(),2)
    const target = await rows.nth(1).getAttribute('id')
    const path = join(data,target.slice('vault-row-'.length)+'.json')
    assert(existsSync(path))
    await menu(1,1)
    assert.match(await confirm.innerText(),/归档/)
    assert.match(await confirm.innerText(),/第 2 条/)
    assert.doesNotMatch(await confirm.innerText(),/SampleOnly|第.批/)
    await shot('delete')
    assert(await fullyVisible(danger))
    await page.keyboard.press('Escape')
    await closed()
    assert(existsSync(path))
    assert.equal(await query.inputValue(),'归档')
    await query.fill('发票')
    await menu(0,1)
    await shot('long-name')
    assert((await confirm.innerText()).includes(longName))
    assert(await confirm.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    assert(await fullyVisible(danger))
    await page.locator('.app-dialog .sheet-cancel').click()
    await closed()
    await query.fill('归档')
    await menu(1,1)
    await danger.click()
    await closed()
    assert.equal(await rows.count(),1)
    assert(!existsSync(path))
    assert.equal(records().length,3)
    console.log('PASS persisted entries, duplicate names, long label, cancel and targeted delete')
    await view(7)
    await query.fill('发票')
    await menu(0,0)
    await pwd.fill('Changed-SampleOnly')
    await keep.check()
    await save.click()
    await closed()
    assert.equal(records().length,4)
    console.log('PASS intentional retention of the original password')
  }
  const before = records()
  mkdirSync(folder)
  writeFileSync(note,'synthetic user note')
  writeFileSync(join(folder,'extra.json'),'{}')
  await view(4)
  await query.fill('归档')
  if (!guardOnly) {
    await clearDialog()
    await shot('clear')
    assert((await confirm.innerText()).includes('全部 '+before.length+' 条'))
    assert((await confirm.innerText()).includes('另外 '+(before.length-1)+' 条'))
    assert(await fullyVisible(danger))
    assert(await page.locator('.app-dialog .sheet-cancel').evaluate(el=>el===document.activeElement))
    await page.keyboard.press('Enter')
    await closed()
    assert.deepEqual(records(), before)
    assert.equal(await query.inputValue(),'归档')
    console.log('PASS clear scope and non-destructive default focus')
  }
  {
    await clearDialog()
    // Simulate another part of the app recording a use while the prompt is open.
    const id = (await rows.first().getAttribute('id')).slice('vault-row-'.length)
    await page.evaluate(id=>new Promise((resolve,reject)=>{
      window._837183=()=>resolve()
      window._837184=reject
      window.__TAURI_IPC__({cmd:'increment_encrypted_password_use_count', id, callback:837183, error:837184})
    }),id)
    await danger.click()
    await closed()
    assert.deepEqual(records(),before)
    await shot('stale')
    assert.match(await page.locator('body').innerText(),/密码记录已变化，本次没有删除/)
    console.log('PASS concurrent use refused, all records untouched')
  }
  await view(1)
  await page.getByText('密码记录已变化', {exact:false}).first().waitFor({state:'hidden', timeout:14000})
  await clearDialog()
  // On Windows an ordinary reader can share reads but deny deletion.
  const hold = spawn('python',['-c',
    'import sys;f=open(sys.argv[1],"rb");print("ready",flush=True);sys.stdin.readline()',
    join(data,before.at(-1))],{windowsHide:true})
  const ended = once(hold,'close')
  try {
    await Promise.race([once(hold.stdout,'data'),ended.then(()=>{throw Error('reader failed to start')})])
    await danger.click()
    await closed()
    await shot('locked')
    assert.match(await page.locator('body').innerText(),/密码文件正在使用/)
    assert.deepEqual(records(),before)
    assert.equal(await rows.count(),1)
    console.log('PASS locked file stops the whole batch, kept '+before.length+' records')
  } finally {
    hold.stdin.end('ok\n')
    await ended
  }
  await view(0)
  await clearDialog()
  await danger.click()
  await closed()
  assert.equal(await rows.count(),0)
  assert.equal(await query.inputValue(),'')
  assert.deepEqual(records(),[])
  assert.equal(readFileSync(note,'utf8'),'synthetic user note')
  assert.equal(readFileSync(join(folder,'extra.json'),'utf8'),'{}')
  console.log('PASS confirmed clear preserves unrelated files and nested directory')
})
