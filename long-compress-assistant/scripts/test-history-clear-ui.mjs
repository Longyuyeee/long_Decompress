// Use only on an isolated desktop with a disposable, unpacked portable build.
// Fixtures go into that copy's initially empty database. All actions use the real UI.
import {launch,work,setView,themes,fullyVisible} from './portable-test-host.mjs'
import {join} from 'node:path'
import {writeFileSync,readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'
// Optional --only=layout,search,undo,change,rollback,filter,all
const only=process.argv.find(arg=>arg.startsWith('--only='))?.slice(7).split(',')
const enabled=key=>!only||only.includes(key)
console.log(work)
const db=join(work,'Long-Decompress-Portable','Data','data.db')
const source=join(work,'项目资料.txt'), result=join(work,'项目资料.zip')
writeFileSync(source,'原始材料')
writeFileSync(result,'测试输出')
const sql=(script)=>JSON.parse(execFileSync('python',['-X','utf8','-c',`
import json,sqlite3,sys
db=sqlite3.connect(sys.argv[1],timeout=6)
def add(i,hit=True):
    name=('客户甲' if hit else '客户乙')+f' 第{i:03}期.zip'
    now="2026-12-10T03:00:00.000Z"
    db.execute("insert into task_operation_history (id,name,task_type,status,source_paths,output_path,format,completed_at,updated_at) values (?,?, 'compression','completed',?,?,'ZIP',?,?)",(f'case-{i:03}',name,json.dumps([sys.argv[2]]),sys.argv[3],now,now))
${script}
db.commit()
print(json.dumps([r[0] for r in db.execute('select id from task_operation_history order by id')]))
db.close()
`,db,source,result],{encoding:'utf8',windowsHide:true}))
await launch([],async page=>{
 assert.equal(sql('assert db.execute("select count(*) from task_operation_history").fetchone()[0]==0\nfor i in range(108):add(i,i<105)').length,108)
 const session=await page.context().newCDPSession(page)
 const view=i=>setView(page,session,themes[i])
 const id=n=>page.getByTestId('history-'+n)
 const rows=id('record-row')
 const search=async text=>{
   await id('search').fill(text)
   await delay(480)
   await page.waitForFunction(()=>!document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value.history.isLoading)
   await delay(250)
 }
 const shot=async n=>{await delay(350);await page.screenshot({path:join(work,n+'.png')})}
 await page.getByTestId('nav-History').click()
 await rows.first().waitFor()
 await view(0)
 const open=id('clear-open'),confirm=id('clear-confirm'),cancel=id('clear-cancel')
 const review=id('clear-review'),match=id('clear-matching'),all=id('clear-all')
 const start=async()=>{
   await open.click()
   await confirm.waitFor()
   await delay(300)
 }
 const checkFit=async elem=>{
   const issues=await elem.evaluate(node=>[node,...node.querySelectorAll('button,select,.history-filters,.scope,.history-filter-info,.history-ghost-button,.history-record-actions')].filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+2).map(el=>[el.className,el.scrollWidth-el.clientWidth]))
   assert.deepEqual(issues,[])
 }
 const waitDone=async()=>{
   await review.waitFor({state:'detached'})
   await delay(500)
   await page.waitForFunction(()=>!document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value.history.isLoading)
 }
 const close=async()=>{await cancel.click();await review.waitFor({state:'detached'});await delay(300)}
 const waitAlert=()=>review.locator('[role="alert"]').waitFor()
 const list=page.locator('.history-feed')
 const original=sql('')
 await search('客户乙')
 assert.equal(await rows.count(),3)
 if(enabled('layout')){
   await shot('filtered')
   for(const i of [4,2,7,1,0]){
     await view(i)
     await list.evaluate(el=>el.scrollTop=0)
     await shot('list-'+themes[i][0])
     const name=rows.first().locator('h3')
     console.log('first visible title',themes[i][0],await name.boundingBox())
     assert(await fullyVisible(name),themes[i][0])
     assert(await fullyVisible(open))
     await checkFit(list)
     await start()
     assert(await match.isChecked())
     assert.equal(await confirm.innerText(),'删除 3 条')
     assert(await cancel.evaluate(e=>e===document.activeElement))
     assert(await fullyVisible(confirm))
     assert(await fullyVisible(cancel))
     await checkFit(review)
     await shot('confirm-'+themes[i][0])
     await all.check()
     assert.equal(await confirm.innerText(),'删除全部 108 条')
     assert.match(await review.innerText(),/含筛选之外的 105 条/)
     if(i===0)await shot('all')
     await page.keyboard.press('Escape')
     await review.waitFor({state:'detached'})
     await delay(260)
   }
   assert.deepEqual(sql(''),original)
   console.log('PASS 5 themes, first visible title, matching default, full count, cancel focus and Escape')
 }
 if(enabled('search')){
   await view(4)
   await id('status-filter').selectOption('completed')
   await delay(500)
   await id('search').focus()
   await page.keyboard.press('Escape')
   await delay(520)
   assert.equal(await id('search').inputValue(),'')
   assert.equal(await id('status-filter').inputValue(),'completed')
   await page.locator('.history-filters summary').click()
   await shot('advanced')
   assert(await id('type-filter').isVisible())
   await id('type-filter').selectOption('compression')
   await page.keyboard.press('Escape')
   await delay(520)
   await id('reset-filters').click()
   await search('客户乙')
   await view(0)
   assert.equal(await rows.count(),3)
   console.log('PASS Esc clears only the search term, advanced filter and reset work')
 }
 if(enabled('undo')){
   await rows.first().locator('h3').click()
   await id('detail').getByRole('button',{name:'删除这条历史'}).click()
   await id('undo-remove').waitFor()
   assert(await open.isDisabled())
   await id('undo-remove').click()
   await delay(200)
   assert.equal(await rows.count(),3)
   assert(await open.isEnabled())
   assert.deepEqual(sql(''),original)
   console.log('PASS pending single deletion cannot be mixed with clear, undo preserved')
 }
 if(enabled('change')){
   await view(4)
   await start()
   const newIds=sql('add(108,False)')
   await confirm.dblclick()
   await waitAlert()
   assert.deepEqual(sql(''),newIds)
   assert.equal(await confirm.innerText(),'删除 4 条')
   assert(await fullyVisible(confirm))
   await shot('changed')
   await close()
   await view(0)
   await start()
   assert.equal(await confirm.innerText(),'删除 4 条')
   sql('db.execute("update task_operation_history set updated_at=\'changed\' where id=\'case-108\'")')
   await confirm.click()
   await waitAlert()
   assert.deepEqual(sql(''),newIds)
   assert.equal(await confirm.innerText(),'删除 4 条')
   await shot('edited')
   await close()
   console.log('PASS new matching task and same-count edits stop deletion, including double click')
 }
 if(enabled('rollback')){
   const before=sql('db.execute("CREATE TRIGGER keep_one BEFORE DELETE ON task_operation_history WHEN old.id=\'case-107\' BEGIN SELECT RAISE(IGNORE); END")')
   await start()
   await confirm.click()
   await waitAlert()
   assert.match(await review.innerText(),/实际条数/)
   assert.deepEqual(sql('db.execute("drop trigger keep_one")'),before)
   await shot('rollback')
   await close()
   console.log('PASS unable to remove one row leaves every record intact')
 }
 if(enabled('filter')){
   await search('客户甲')
   assert.equal(await rows.count(),100)
   await start()
   assert.equal(await confirm.innerText(),'删除 105 条')
   assert.match(await review.innerText(),/未显示的 5 条/)
   await shot('pages')
   // Another customer finishes a new task outside our chosen scope.
   const kept=sql('add(109,False)').filter(name=>name>='case-105')
   await confirm.click()
   await waitDone()
   assert.deepEqual(sql(''),kept)
   assert.equal(await id('search').inputValue(),'')
   assert.equal(await rows.count(),kept.length)
   await shot('kept')
   console.log('PASS 105 removed across pages, all other records incl concurrent addition kept',kept)
 }
 if(enabled('all')){
   await search('第107期')
   await start()
   const count=sql('').length
   assert.equal(await confirm.innerText(),'删除 1 条')
   await all.check()
   assert.equal(await confirm.innerText(),'删除全部 '+count+' 条')
   const changed=sql('add(110,True)')
   await confirm.click()
   await waitAlert()
   assert.deepEqual(sql(''),changed)
   await shot('all-changed')
   await close()
   await search('')
   await start()
   assert.equal(await match.count(),0)
   assert.equal(await confirm.innerText(),'删除全部 '+changed.length+' 条')
   await shot('unfiltered')
   await confirm.click()
   await waitDone()
   assert.deepEqual(sql(''),[])
   await id('empty').waitFor()
   await shot('empty')
   console.log('PASS global clear stops at a new record, explicit confirmation clears current history')
 }
 assert.equal(readFileSync(source,'utf8'),'原始材料')
 assert.equal(readFileSync(result,'utf8'),'测试输出')
 console.log('PASS source and output bytes remain intact')
})
console.log('PASS normal exit')
