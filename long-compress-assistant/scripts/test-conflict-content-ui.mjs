// Only run using scripts/private_desktop.py on an isolated portable build.
import { launch, seven, work, setView, themes } from './portable-test-host.mjs'
import { join, basename } from 'node:path'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'

console.log('Evidence', work)
const source = join(work,'source')
mkdirSync(source)
const sample = join(work,'季度资料.zip')
const changedWhileOpen = process.argv.includes('--changed')
const cases = changedWhileOpen ? new Map([
  ['在编辑的文稿.txt',['first', 'first', '文件已变化', 'skip']],
]) : new Map([
  ['季度报告.txt',['2026'.repeat(65537), '2026'.repeat(65537), '文件内容相同', 'skip']],
  ['资料清单.txt',['A'.repeat(131072)+'1', 'A'.repeat(131072)+'2', '文件内容不同', 'rename']],
  ['说明.txt',['旧版', '新版说明', '文件大小不同', 'overwrite']],
])
for (const [name,[oldText,newText]] of cases) {
  writeFileSync(join(work,name), oldText)
  writeFileSync(join(source,name), newText)
}
execFileSync(seven,['a','-tzip',sample,...cases.keys()],{cwd:source,windowsHide:true,stdio:'ignore'})
const original = readFileSync(sample)
await launch(['--open',sample], async page => {
  const session = await page.context().newCDPSession(page)
  const task = page.getByTestId('task-row').filter({hasText:'季度资料.zip'}).first()
  await task.waitFor()
  await page.evaluate(() => {
    document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value.app.settings.conflictPolicy='ask'
  })
  await page.getByTestId('start-decompression-queue').click()
  const check = page.getByTestId('conflict-content')
  const compare = page.getByTestId('conflict-compare')
  const path = page.locator('.conflict-path bdi')
  const box = page.locator('.app-dialog:has(.conflict-container)')
  // The conflict list is cleared before the asynchronous commit finishes.
  const waitForCommit = async () => {
    await box.waitFor({state:'hidden'})
    await task.locator('[data-status="completed"]').waitFor()
  }
  const handled = new Set()
  for(let i=0; i<cases.size; i++) {
    await check.waitFor()
    const filename = basename(await path.innerText())
    assert(cases.has(filename) && !handled.has(filename))
    const [oldText, , result, action] = cases.get(filename)
    if (changedWhileOpen) {
      const target = join(work,filename)
      await setView(page,session,themes[1])
      await compare.click()
      await check.getByText('文件内容相同',{exact:true}).waitFor()
      writeFileSync(target, 'edited outside')
      await compare.click()
      await check.getByText(/文件已变化，选择操作后将再次检查/).waitFor()
      assert.equal(await compare.count(),0)
      await page.getByTestId('conflict-overwrite').click()
      await check.getByText('文件大小不同',{exact:true}).waitFor()
      assert.equal(readFileSync(target,'utf8'),'edited outside')
      await page.getByTestId('conflict-skip').click()
      await waitForCommit()
      assert.equal(readFileSync(target,'utf8'),'edited outside')
      assert.deepEqual(readFileSync(sample),original)
      console.log('Reconfirmation kept the edited copy, no stale overwrite')
      return
    }
    const view = themes[action === 'skip' ? 5 : action === 'rename' ? 4 : 2].slice()
    if (action==='skip') { view[2]=1240; view[3]=760 }
    await setView(page, session, view)
    if (action === 'overwrite') {
      assert.equal(await compare.count(),0)
    } else {
      assert((await check.innerText()).includes('文件大小相同'))
      await compare.click()
    }
    await check.getByText(result,{exact:true}).waitFor()
    await delay(300)
    assert.equal(readFileSync(join(work,filename),'utf8'),oldText)
    const issues = await box.evaluate(el => {
      const problems = []
      const body = el.querySelector('.dialog-body')
      const footer = el.querySelector('.dialog-footer')
      for(const node of el.querySelectorAll('.dialog-body,.dialog-footer,.conflict-comparison > div,.content-check,button,label')){
        const rect=node.getBoundingClientRect()
        if (node.scrollWidth>node.clientWidth+2 || rect.left<0 || rect.right>innerWidth+1 ||
            rect.bottom>innerHeight+1 || rect.top<0) problems.push([node.className,rect.toJSON()])
      }
      if(body.scrollHeight>body.clientHeight+2 || footer.scrollHeight>footer.clientHeight+2)
        problems.push(['vertical',body.scrollHeight-body.clientHeight,footer.scrollHeight-footer.clientHeight])
      return problems
    })
    console.log(view[0], result, action, issues)
    await page.screenshot({path:join(work,'conflict-'+view[0]+'.png'),scale:'css'})
    assert.deepEqual(issues,[])
    handled.add(filename)
    await page.getByTestId('conflict-'+action).click()
    if (handled.size<cases.size) await page.waitForFunction(last=>document.querySelector('.conflict-path bdi')?.textContent?.endsWith(last)===false,filename)
  }
  await waitForCommit()
  for (const [name,[oldText,newText,,action]] of cases) {
    assert.equal(readFileSync(join(work,name),'utf8'),action==='overwrite' ? newText : oldText)
    const copy = join(work,name.replace('.txt',' (1).txt'))
    if(action==='rename') assert.equal(readFileSync(copy,'utf8'),newText)
    else assert(!existsSync(copy))
  }
  assert.deepEqual(readFileSync(sample),original)
  console.log('All three decisions applied to the right files, original ZIP unchanged')
})
