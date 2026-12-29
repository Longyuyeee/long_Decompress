// Windows only. Run on the isolated desktop with a disposable portable ZIP.
import { launch, seven, work } from './portable-test-host.mjs'
import { withoutUnicodeHint } from './legacy-zip-fixture.mjs'
import { join } from 'node:path'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'

console.log('Evidence', work)
const create = (page, names) => {
  const source = join(work,'source-' + page)
  mkdirSync(source)
  for (const name of names) writeFileSync(join(source,name), 'check ' + name)
  execFileSync(seven, ['a','-tzip','-mcl=on','-mcp='+page,'raw.zip',...names],
    {cwd:source,windowsHide:true,stdio:'ignore'})
  const archive = join(work, page === 936 ? '旧资料.zip' : '旅行照片.zip')
  writeFileSync(archive,withoutUnicodeHint(join(source,'raw.zip')))
  return archive
}
const selectors = page => ({
  dialog: page.getByTestId('zip-name-dialog'), apply: page.getByTestId('zip-name-apply'),
  encoding: page.getByTestId('zip-name-encoding'), samples: page.getByTestId('zip-name-sample'),
})
const themes = [
  ['forest','#6bd4a1',1240,750,1,100], ['light','#1368ce',970,610,1.5,125],
  ['sepia','#88502d',660,460,2,150], ['obsidian','#d9b76f',760,480,1.5,120],
  ['glacier','#087fa1',580,400,2,150], ['twilight','#b4befe',920,590,1.25,110],
  ['cyberpunk','#43e8fb',800,480,1.5,125], ['nebula','#e2a4ee',720,480,1.5,135],
  ['dark','#67dace',960,540,1.25,100], ['auto','#0ea5e9',1060,660,1,100],
]
async function setView(page, session, view) {
  const [theme,accent,width,height,deviceScaleFactor,uiScale] = view
  await session.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor,mobile:false})
  await page.evaluate(({theme,accent,uiScale}) => {
    const store = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value.app
    store.theme = theme
    store.accentColor = accent
    store.settings.uiScale = uiScale
  },{theme,accent,uiScale})
  await delay(300)
  const actual = await page.evaluate(() => [innerWidth,innerHeight,devicePixelRatio,document.documentElement.className,document.documentElement.style.fontSize])
  assert.deepEqual(actual.slice(0,3),[width,height,deviceScaleFactor])
  if (theme !== 'auto') assert(actual[3].includes(theme))
  assert.equal(actual[4],uiScale+'%')
}
async function measure(page,id) {
  const box = page.locator('.app-dialog:has([data-testid=zip-name-dialog])')
  const problem = await box.evaluate(el => {
    const failures=[]
    for (const node of [el,...el.querySelectorAll('.dialog-body,.dialog-actions,.name-row,.name-control,button,select')]) {
      const rect=node.getBoundingClientRect()
      if(rect.width && (rect.left < -1 || rect.right > innerWidth+1 || node.scrollWidth - node.clientWidth > 2))
        failures.push([node.className,'width',node.clientWidth,node.scrollWidth])
      if (node.matches('.dialog-actions,button,select') && (rect.bottom>innerHeight+1 || rect.top<0))
        failures.push([node.className,'vertical',rect.top,rect.bottom])
    }
    return failures
  })
  await page.screenshot({path:join(work,id+'.png'),scale:'css'})
  assert.deepEqual(problem,[],id+' overflow '+JSON.stringify(problem))
  console.log(id,'fits')
}
const compact = process.argv.includes('--compact')
if (!process.argv.includes('--task') && !compact) {
  const path = create(936,['报告.txt','说明.txt','照片.jpg', '资料清单'.repeat(14)+'.txt',...Array.from({length:4},(_,i)=>'测试文档'+i+'.txt')])
  await launch(['--browse-archive',path],async page=>{
    const session=await page.context().newCDPSession(page)
    const {dialog,apply,samples}=selectors(page)
    const panel=page.getByTestId('archive-pane-browser')
    const tools=panel.getByTestId('archive-pane-tools')
    const open=async()=>{
      if (await tools.getAttribute('aria-expanded')!=='true') await tools.click()
      await panel.getByTestId('browser-zip-names').click()
      await samples.first().waitFor()
    }
    await panel.locator('.file-row').first().waitFor()
    await setView(page,session,themes[0])
    const old=panel.locator('.file-row').filter({hasText:'.jpg'}).first()
    await old.locator('.file-label').click({position:{x:5,y:8}})
    const original=await old.getAttribute('data-path')
    await open()
    const expected=await samples.filter({hasText:original}).first().locator('bdi').last().innerText()
    assert.notEqual(expected,original)
    assert.equal(await samples.count(),8)
    await delay(320)
    await measure(page,'browser-forest')
    await page.keyboard.press('Escape')
    await dialog.waitFor({state:'hidden'})
    assert.equal(await panel.locator('.file-row.selected').getAttribute('data-path'),original)
    await open()
    await apply.click()
    await dialog.waitFor({state:'hidden'})
    assert.equal(await panel.locator('.file-row.selected').getAttribute('data-path'),expected)
    const row=panel.locator('[data-entry-path="报告.txt"]')
    await row.getByTestId('file-manager-preview').click()
    const preview=page.getByTestId('archive-text-preview')
    await preview.waitFor()
    assert.equal(await preview.innerText(),'check 报告.txt')
    await page.keyboard.press('Escape')
    await preview.waitFor({state:'hidden'})
    await open()
    await page.getByTestId('zip-name-reset').click()
    await dialog.waitFor({state:'hidden'})
    assert.equal(await panel.locator('.file-row.selected').getAttribute('data-path'),original)
    console.log('Browser cancel, selection, text preview, reset passed')
    if(!process.argv.includes('--browser')) {
      await open()
      for(const view of themes.slice(1)) {
        await setView(page,session,view)
        await measure(page,'browser-'+view[0])
      }
      await page.keyboard.press('Escape')
    }
  })
}
if (!process.argv.includes('--browser')) {
  const path=create(932,['表紙.txt','東京.txt'])
  const bytes=readFileSync(path)
  await launch(['--open',path],async page=>{
    const session=await page.context().newCDPSession(page)
    const {dialog,encoding,samples,apply}=selectors(page)
    const task=page.getByTestId('task-row').filter({hasText:'旅行照片.zip'}).first()
    await task.waitFor()
    await setView(page,session,compact ? themes[4] : themes[1])
    await task.locator('[data-testid^=toggle-archive-task-]').click()
    await page.getByTestId('task-zip-more').locator('summary').click()
    await page.getByTestId('task-zip-names').click()
    await encoding.selectOption('cp932')
    await samples.filter({hasText:'表紙.txt'}).waitFor()
    await delay(350)
    if (compact) {
      await measure(page,'task-compact')
      const excess = await dialog.evaluate(el => {
        const body = el.closest('.dialog-body')
        return body.scrollHeight - body.clientHeight
      })
      assert(excess <= 2, 'two rows should fit without scrolling: '+excess)
      await page.keyboard.press('Escape')
      await dialog.waitFor({state:'hidden'})
      return
    }
    await measure(page,'task-light')
    await setView(page,session,themes[4])
    await measure(page,'task-glacier')
    await apply.click()
    await dialog.waitFor({state:'hidden'})
    assert(!existsSync(join(work,'表紙.txt')))
    await page.getByTestId('start-decompression-queue').click()
    for(let i=0;i<70&&!existsSync(join(work,'表紙.txt'));i++) await delay(150)
    assert.equal(readFileSync(join(work,'表紙.txt'),'utf8'),'check 表紙.txt')
    assert.equal(readFileSync(join(work,'東京.txt'),'utf8'),'check 東京.txt')
    assert.deepEqual(readFileSync(path),bytes)
    console.log('Task stayed pending until Start, then extracted both correct files, original ZIP unchanged')
  }, compact ? async page => {
    // This check deliberately leaves a task pending. Confirm exit only in
    // the disposable instance, the same way a user closes an unfinished queue.
    await page.getByRole('button',{name:'停止任务并退出',exact:true}).click()
  } : undefined)
}
