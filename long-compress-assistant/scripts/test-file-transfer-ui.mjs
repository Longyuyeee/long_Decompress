// Windows WebView2 only. Run under scripts/private_desktop.py with a disposable portable ZIP.
import { launch, work, seven, themes, setView, fullyVisible } from './portable-test-host.mjs'
import { join } from 'node:path'
import { mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync } from 'node:fs'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'

console.log(work)
const moving = process.argv.includes('--move')
const edit = process.argv.includes('--edit')
const lastRow = process.argv.includes('--last-row')
const conflict = process.argv.includes('--conflict')
const verb = moving ? '移动' : '复制'
const src = join(work, '原始文件')
const dst = join(work, '交付')
const files = ['01-合同.txt', '02-正在编辑的会议记录.txt', '03-报价.txt']
for (const dir of [src, dst]) mkdirSync(dir)
for (const name of files) writeFileSync(join(src, name), '原始内容 ' + name)
writeFileSync(join(dst, '已有.txt'), '保留')

// The second file can be enumerated, but reading or moving it fails until the handle closes.
async function holdSecond() {
  const lock = spawn('python', ['-u', '-c', [
    'import sys,ctypes as c',
    'k=c.WinDLL("kernel32",use_last_error=True)',
    'k.CreateFileW.restype=c.c_void_p',
    'h=k.CreateFileW(c.c_wchar_p(sys.argv[1]),0x80000000,0,None,3,128,None)',
    'assert h != c.c_void_p(-1).value, c.get_last_error()',
    'print("ready")',
    'sys.stdin.read(1)',
    'k.CloseHandle(c.c_void_p(h))',
  ].join('\n'), join(src, files[1])], { windowsHide: true, stdio: ['pipe', 'pipe', 'inherit'] })
  const done = once(lock, 'exit')
  const ok = await Promise.race([once(lock.stdout,'data').then(([data])=>String(data).trim()), done.then(()=>false)])
  assert.equal(ok,'ready')
  return async () => { lock.stdin.end('x'); await done }
}

await launch([], async page => {
  const session = await page.context().newCDPSession(page)
  const shot = async name => {await delay(320); await page.screenshot({path:join(work,name+'.png')})}
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.getByTestId('nav-ArchiveBrowser').click()
  const pane = side => page.locator('[data-file-pane="'+side+'"]')
  const left = pane('left'), right = pane('right')
  const rows = p => p.locator('.file-row')
  const names = p => rows(p).locator('strong').allTextContents()
  const chosen = p => p.locator('.file-row.selected strong').allTextContents()
  const row = (p,name) => rows(p).filter({hasText:name})
  async function go(side, dir, expected) {
    const field = page.getByTestId('file-manager-path-input-'+side)
    await field.fill(dir)
    await field.press('Enter')
    await row(pane(side),expected).waitFor()
  }
  await go('left',src,files[0])
  await go('right',edit?src:dst,edit?files[0]:'已有.txt')
  await setView(page, session, themes[edit || process.argv.includes('--tiny') ? 4 : moving || lastRow ? 7 : conflict ? 1 : 2])
  const dialog = page.getByRole('dialog').last()
  if (lastRow || edit) {
    if (lastRow) {
      // Reproduce a full list with the ZIP scrolled to the very bottom.
      for(let i=4; i<12; i++) writeFileSync(join(src, '0'+i+'-附件.txt'), 'sample')
    } else {
      const find = async (p,text) => {
        await rows(p).first().focus()
        await page.keyboard.press('Control+f')
        await p.locator('[data-find]').fill(text)
      }
      await row(right,files[2]).click()
      await find(left,'没有这种文件')
      const clear = left.getByRole('button',{name:'清除筛选',exact:true})
      await shot('empty')
      const listHeight = await left.locator('.file-list').evaluate(list=>list.clientHeight)
      const top = await left.locator('.pane-nav > button').evaluateAll(buttons=>buttons.map(b=>b.getBoundingClientRect().top))
      console.log('compact list height, toolbar positions',listHeight,top)
      assert(listHeight >= 90)
      assert.equal(top.length,8)
      assert.equal(new Set(top).size,1)
      assert.equal(await left.getByText('此文件夹为空').count(),0)
      assert(await fullyVisible(clear))
      await clear.click()
      assert.deepEqual(await names(left),files)
      await find(left,'合同')
      await row(left,files[0]).click({button:'right'})
      await page.locator('.file-context').getByText('重命名',{exact:true}).click()
      const input = page.getByLabel('名称',{exact:true})
      await input.waitFor()
      await shot('editing')
      console.log('edit focus / selection',await input.evaluate(el=>[document.activeElement===el,el.selectionStart,el.selectionEnd]))
      const renamed='报销明细.txt'
      assert.deepEqual(await input.evaluate(el=>[el.selectionStart,el.selectionEnd]),[0,5])
      await page.keyboard.insertText('报销明细')
      assert.equal(await input.inputValue(),renamed)
      await input.press('Enter')
      await input.waitFor({state:'hidden'})
      await shot('renamed')
      console.log('rename', readdirSync(src),await names(left),await names(right),await chosen(right))
      assert.equal(readFileSync(join(src,renamed),'utf8'),'原始内容 '+files[0])
      assert((await names(left)).includes(renamed))
      assert((await names(right)).includes(renamed))
      assert.deepEqual(await chosen(right),[files[2]])
      assert.equal(await row(left,renamed).evaluate(el=>document.activeElement===el),true)
      await setView(page,session,themes[7])
      await left.getByRole('button',{name:'新建文件夹',exact:true}).click()
      await input.waitFor()
      await delay(300)
      console.log('mkdir focus / selection',await input.evaluate(el=>[document.activeElement===el,el.selectionStart,el.selectionEnd]))
      assert.deepEqual(await input.evaluate(el=>[el.selectionStart,el.selectionEnd]),[0,5])
      await page.keyboard.insertText('新资料')
      await input.press('Enter')
      await input.waitFor({state:'hidden'})
      await shot('created')
      console.log('mkdir', readdirSync(src),await names(left),await names(right))
      assert((await names(left)).includes('新资料'))
      assert((await names(right)).includes('新资料'))
    }
    const archive = join(src,'记录.zip')
    execFileSync(seven,['a','-tzip',archive,files[2]],{cwd:src,windowsHide:true})
    await left.getByRole('button',{name:'刷新',exact:true}).click()
    const zip = row(left,'记录.zip')
    await zip.waitFor()
    await zip.evaluate(el=>el.scrollIntoView({block:'end'}))
    await shot('listed')
    const list = left.locator('.file-list')
    await list.evaluate(el=>{
      window.rowClicks = []
      for(const type of ['click','dblclick']) document.addEventListener(type,event=>{
        window.rowClicks.push([type, el.clientHeight, event.target.closest('.file-row')?.querySelector('strong')?.textContent])
      },true)
    })
    await zip.dblclick({delay:85})
    const clicks = await page.evaluate(()=>window.rowClicks)
    console.log('last row',clicks)
    assert.deepEqual(clicks.map(e=>e[0]),['click','click','dblclick'])
    assert(clicks.every(e=>e[1]===clicks[0][1] && e[2]==='记录.zip'))
    await left.locator('.archive-pane-browser').waitFor()
    await row(left,files[2]).waitFor()
    await shot('opened')
    await row(left,files[2]).focus()
    await page.keyboard.press('Control+f')
    const search = left.getByLabel('搜索包内文件')
    await search.fill('没有这种文件')
    await search.press('Escape')
    const clear = left.locator('.clear-search')
    await clear.waitFor()
    await shot('inside')
    assert(await fullyVisible(clear))
    await clear.click()
    await row(left,files[2]).waitFor()
    console.log('verified last row double-click and archive search')
  } else {
    const transfer = page.locator('.transfer-bar button').nth(moving?1:0)
    await row(right,'已有.txt').focus()
    await page.keyboard.press('Control+f')
    await right.locator('[data-find]').fill('已有')
    await row(left,files[0]).click()
    await page.keyboard.press('Control+a')
    assert.deepEqual(await chosen(left),files)
    const unlock = await holdSecond()
    try {
      await transfer.click()
      await page.getByTestId('transfer-error').waitFor()
      await shot('blocked')
      console.log('problem', await dialog.innerText())
      console.log('disk',readdirSync(src),readdirSync(dst),'view',await names(left),await names(right),'selection',await chosen(left))
      assert.equal(readFileSync(join(dst,files[0]),'utf8'),'原始内容 '+files[0])
      assert(!existsSync(join(dst,files[1])) && !existsSync(join(dst,files[2])))
      assert((await dialog.innerText()).includes(files[1]))
      assert((await names(right)).includes(files[0]))
      assert.deepEqual(await chosen(left),files.slice(1))
      assert.equal((await names(left)).includes(files[0]),!moving)
      assert(await fullyVisible(dialog.getByRole('button',{name:'返回文件列表'})))
      assert(await fullyVisible(dialog.getByTestId('transfer-retry')))
    } finally {await unlock()}
    if(conflict) writeFileSync(join(dst,files[2]),'其他人写入')
    if (moving) {
      await dialog.getByRole('button',{name:'返回文件列表'}).click()
      await shot('remain')
      assert.deepEqual(await chosen(left),files.slice(1))
      await transfer.click()
    } else await dialog.getByTestId('transfer-retry').click()
    if (conflict) {
      await dialog.getByText(/目标已存在/).waitFor()
      assert.equal(await dialog.getByTestId('transfer-retry').count(),0)
      assert.equal(readFileSync(join(dst,files[2]),'utf8'),'其他人写入')
      assert(!existsSync(join(dst,files[1])))
      await shot('conflict')
      await dialog.getByRole('button',{name:'返回文件列表'}).click()
      console.log('verified no overwrite, preflight stopped before any remaining files')
    } else {
      await row(right,files[2]).waitFor()
      await shot('complete')
      assert.equal(await page.getByTestId('transfer-error').count(),0)
      for (const file of files) {
        assert.equal(readFileSync(join(dst,file),'utf8'),'原始内容 '+file)
        assert.equal(existsSync(join(src,file)),!moving)
      }
      assert.equal(readFileSync(join(dst,'已有.txt'),'utf8'),'保留')
      assert.equal(readdirSync(dst).length,4)
      assert.deepEqual(await chosen(left),[])
      console.log('verified',verb,await names(right))
    }
  }
  assert.deepEqual(errors,[])
})
