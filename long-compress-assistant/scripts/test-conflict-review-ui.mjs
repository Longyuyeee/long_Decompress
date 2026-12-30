// Run on scripts/private_desktop.py with a fresh disposable copy of the Windows portable build.
import { launch, seven, work, setView, themes } from './portable-test-host.mjs'
import { join, dirname } from 'node:path'
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'

const paged = process.argv.includes('--paged')
const late = process.argv.includes('--late')
const changed = process.argv.includes('--changed')
const source = join(work,'source')
const sample = join(work,'项目资料.zip')
const cases = [
  ['文档/季度报告.pdf','same bytes','same bytes','skip'],
  ['财务/预算表.xlsx','v1','v2','rename'],
  ['素材/封面.jpg','previous','revised format','overwrite'],
  ['文档/说明.txt','old','new','rename'],
  ['历史/说明.txt','unchanged','unchanged','skip'],
]
if (paged) {
  for (let i=1;i<=81;i++) cases.push(['资料/附件'+i+'.txt','existing','new','skip'])
}
if (late) cases.push(['新到/新增.txt','late arrival','from ZIP','skip'])
for (const [path,oldText,newText] of cases) {
  mkdirSync(dirname(join(work,path)),{recursive:true})
  mkdirSync(dirname(join(source,path)),{recursive:true})
  if (!path.startsWith('新到/')) writeFileSync(join(work,path),oldText)
  writeFileSync(join(source,path),newText)
}
execFileSync(seven,['a','-tzip',sample,'.'],{cwd:source,windowsHide:true,stdio:'ignore'})
const original = readFileSync(sample)
console.log('Evidence',work)
await launch(['--open',sample], async page => {
  page.setDefaultTimeout(20000)
  const session=await page.context().newCDPSession(page)
  const get=id=>page.getByTestId(id)
  const task=get('task-row').filter({hasText:'项目资料.zip'}).first()
  await task.waitFor()
  await page.evaluate(()=>{
    document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value.app.settings.conflictPolicy='ask'
  })
  await get('start-decompression-queue').click()
  const open=get('conflict-review-open')
  const review=get('conflict-review')
  const rows=review.locator('.entry')
  const row=path=>rows.filter({has:page.locator('.file-info').filter({hasText:path.split('/')[1]})})
    .filter({has:page.locator('small').filter({hasText:path.split('/')[0]})})
  async function show(filter) {
    if (await get('review-filter').isVisible()) await get('review-filter').selectOption(filter)
    else await get('review-tab-'+filter).click()
  }
  const confirm=get('review-confirm')
  const group=get('review-group')
  await open.click()
  await review.waitFor()
  if (paged) {
    const twilight = ['twilight','#b4befe',1240,760,1.25,110]
    await setView(page,session,twilight)
    assert.equal(await rows.count(),80)
    await show('different')
    await group.selectOption('skip')
    assert.match(await get('review-summary').innerText(),/跳过\s*82/)
    await review.getByRole('button',{name:'下一页'}).click()
    assert.deepEqual(await rows.locator('select').evaluateAll(items=>items.map(i=>i.value)),['skip','skip'])
    await show('all')
    await row('素材/封面.jpg').locator('select').selectOption('overwrite')
    await get('review-overwrites').click()
    assert.equal(await rows.count(),1)
    await page.evaluate(()=>document.activeElement.blur())
    await delay(350)
    const warning = await review.locator('.danger select').evaluate(el=>getComputedStyle(el).color)
    assert.equal(warning,'rgb(255, 157, 157)')
    assert.equal(await get('review-overwrites').evaluate(el=>getComputedStyle(el).color),warning)
    await get('review-overwrites').click()
    await page.evaluate(()=>document.activeElement.blur())
    await delay(350)
    await page.screenshot({path:join(work,'review-twilight.png'),scale:'css'})
    await setView(page,session,['twilight','#b4befe',580,400,2,150])
    const next=review.getByRole('button',{name:'下一页'})
    await next.click()
    assert.equal(await rows.count(),6)
    for (const button of [confirm,next,get('review-filter')]) {
      assert(await button.evaluate(el=>{
        const r=el.getBoundingClientRect()
        return r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight && r.height>0
      }))
    }
    await page.screenshot({path:join(work,'review-twilight-small.png'),scale:'css'})
    await show('all')
    await group.selectOption('skip')
    await confirm.click()
    await task.locator('[data-status="completed"]').waitFor()
    for (const [name,old] of cases) assert.equal(readFileSync(join(work,name),'utf8'),old)
    console.log('86 targets, 82 filtered across pages, warning colour and small window footer verified.')
  } else if (late || changed) {
    assert.equal(await rows.count(),5)
    await group.selectOption('overwrite')
    const [path] = changed ? cases[1] : cases.at(-1)
    const removed = changed ? cases[0][0] : null
    if (changed) {
      await row(removed).locator('select').selectOption('skip')
      unlinkSync(join(work,removed))
      cases[1][1] = 'edited in another program'
    }
    const refreshed = cases.filter(([name]) => name !== removed)
    writeFileSync(join(work,path),changed ? cases[1][1] : 'late arrival')
    await confirm.click()
    await open.filter({hasText:String(refreshed.length)}).waitFor()
    for (const [name,old] of refreshed) assert.equal(readFileSync(join(work,name),'utf8'),old)
    await open.click()
    await review.waitFor()
    assert.equal(await rows.count(),refreshed.length)
    assert.deepEqual(await rows.locator('select').evaluateAll(items=>items.map(i=>i.value)),refreshed.map(()=>'rename'))
    await group.selectOption('skip')
    if (changed) unlinkSync(join(work,path))
    await confirm.click()
    await task.locator('[data-status="completed"]').waitFor()
    for (const [name,old] of cases) {
      if (changed && (name===path || name===removed)) assert(!existsSync(join(work,name)))
      else assert.equal(readFileSync(join(work,name),'utf8'),old)
    }
    console.log(changed ? 'External edit re-prompted, no stale overwrite. Skipped deletion stayed deleted.'
      : 'Late arrival refreshed all six conflicts. No early writes or repeated prompts.')
  } else {
    assert.equal(await rows.count(),5)
    await group.selectOption('overwrite')
    await page.keyboard.press('Escape')
    await get('discard-edits-resume').click()
    assert.deepEqual(await rows.locator('select').evaluateAll(items=>items.map(i=>i.value)),cases.map(()=>'overwrite'))
    for (const [path,old] of cases) assert.equal(readFileSync(join(work,path),'utf8'),old)
    await page.keyboard.press('Escape')
    await get('discard-edits-confirm').click()
    await open.waitFor()
    assert.equal(await open.evaluate(el=>el===document.activeElement),true)
    for (const [path,old] of cases) assert.equal(readFileSync(join(work,path),'utf8'),old)
    await open.click()
    assert.match(await get('review-summary').innerText(),/保留两份\s*5/)
    await get('review-check').click()
    await get('review-tab-same').filter({hasText:'2'}).waitFor({state:'attached'})
    // The last equal-sized pair can still be reading after both matches are found.
    await get('review-tab-different').filter({hasText:'3'}).waitFor({state:'attached'})
    await get('review-check').locator('i.pi-sync').waitFor()
    await page.keyboard.press('Escape')
    await open.click()
    await get('review-tab-same').filter({hasText:'2'}).waitFor({state:'attached'})
    await get('review-tab-different').filter({hasText:'3'}).waitFor({state:'attached'})
    await page.waitForFunction(()=>document.querySelector('[data-testid="review-confirm"]')?.disabled === false)
    await show('same')
    assert.equal(await rows.count(),2)
    await group.selectOption('skip')
    await show('different')
    assert.equal(await rows.count(),3)
    await row('素材/封面.jpg').locator('select').selectOption('overwrite')
    await get('review-overwrites').click()
    assert.equal(await rows.count(),1)
    assert.equal(await row('素材/封面.jpg').count(),1)
    await get('review-overwrites').click()
    assert.equal(await rows.count(),5)
    for(const view of themes) {
      const size=view[0]==='twilight' ? ['twilight',view[1],1240,760,1.25,110] : view
      await setView(page,session,size)
      const problems=await page.locator('.app-dialog:has(.review)').evaluate(panel=>{
        const failures=[]
        for (const node of panel.querySelectorAll('.dialog-body,.dialog-footer,.review-tools,.review-footer,.grid-frame,.review-grid,.decision,.summary,select,button')) {
          const rect = node.getBoundingClientRect()
          if (!rect.width) continue
          if (rect.left<0 || rect.right>innerWidth+1 || node.scrollWidth>node.clientWidth+2 ||
            (!node.closest('.rows') && (rect.top<0 || rect.bottom>innerHeight+1 || node.scrollHeight>node.clientHeight+2)))
            failures.push([node.className,node.dataset.testid,rect.toJSON(),node.scrollWidth,node.scrollHeight])
        }
        return failures
      })
      await page.screenshot({path:join(work,'review-'+size[0]+'.png'),scale:'css'})
      assert.deepEqual(problems,[],size[0]+JSON.stringify(problems))
      console.log(size[0],size.slice(2),'fits')
      if (size[0]==='glacier') {
        await show('same')
        assert.equal(await rows.count(),2)
        await show('all')
        const last=rows.last().locator('select')
        await last.focus()
        await delay(180)
        assert(await last.evaluate(el=>el.getBoundingClientRect().bottom<=el.closest('.rows').getBoundingClientRect().bottom+2))
        await get('review-list').evaluate(el=>{ el.scrollTop=0 })
      }
    }
    for(const [path,old,,choice] of cases) {
      assert.equal(await row(path).locator('select').inputValue(),choice)
      assert.equal(readFileSync(join(work,path),'utf8'),old)
    }
    await confirm.click()
    await task.locator('[data-status="completed"]').waitFor()
    for(const [path,old,newText,choice] of cases) {
      assert.equal(readFileSync(join(work,path),'utf8'),choice==='overwrite'?newText:old)
      const copy=join(work,path.replace(/(\.\w+)$/,' (1)$1'))
      if(choice==='rename') assert.equal(readFileSync(copy,'utf8'),newText)
      else assert(!existsSync(copy))
    }
    console.log('Five files, two skips, two renamed copies and one replacement verified')
  }
  assert.deepEqual(readFileSync(sample),original)
  if (!changed) {
    await get('nav-History').click()
    const history = get('history-record-row').filter({hasText:'项目资料.zip'})
    await history.waitFor()
    if (paged) {
      // Below 25rem the list deliberately hides its size column. Open the record
      // before resizing and verify the actual bytes in both layouts.
      assert.match(await history.innerText(), /未写入文件 · 跳过 86 项/)
      await history.click()
      const detail = get('history-detail')
      await detail.waitFor()
      assert.match(await detail.locator('.detail-metric').filter({hasText:'实际写入'}).innerText(), /^实际写入\s*0 B$/)
      await page.screenshot({path:join(work,'history-narrow.png'),scale:'css',animations:'disabled'})
      await page.keyboard.press('Escape')
      await detail.waitFor({state:'hidden'})
      await setView(page,session,['twilight','#b4befe',1240,760,1.25,110])
    }
    const summary = await history.innerText()
    if (late || paged) {
      assert.match(summary, /未写入文件/)
      assert(summary.includes('跳过 ' + cases.length + ' 项'))
      assert.match(summary, /写入 0 B/)
    } else {
      assert.match(summary, /写入 3 项 · 改名 2 项 · 覆盖 1 项 · 跳过 2 项/)
      const bytes = cases.reduce((n,[,,text,choice])=>n+(choice==='skip'?0:Buffer.byteLength(text)),0)
      assert(summary.includes('写入 ' + bytes + ' B'), summary)
    }
    await page.screenshot({path:join(work,'history.png'),scale:'css',animations:'disabled'})
    console.log('Verified published byte and action totals in History')
  }
})
