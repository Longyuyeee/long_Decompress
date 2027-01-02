// Verify text and hit targets in the WebView2 notifications, including at high scale.
import {launch, work, setView, themes, fullyVisible} from './portable-test-host.mjs'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'

console.log(work)
await launch([],async page => {
  const session = await page.context().newCDPSession(page)
  await page.getByTestId('nav-Vault').click()
  await page.locator('.vault-add').waitFor()
  const notice = page.locator('.toast-item[role=alert]').last()
  const messages = [
    '密码记录已变化，本次没有删除。请核对最新列表后重试。',
    '密码文件正在使用或无法删除。请关闭占用它的程序，检查目录权限后重试。',
    '找不到文件：'+ 'archive-'.repeat(15) + '01.zip',
  ]
  const single = process.argv.includes('--baseline') || process.argv.includes('--motion-only')
  const cases = single ? [4] : [4,1,2,7]
  for (const [i,index] of cases.entries()) {
    await setView(page, session, themes[index])
    const message = messages[i % messages.length]
    await page.evaluate(message => {
      document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value.ui.toasts.push({
        id:'layout-test',type:'error',message,duration:0,
      })
    }, message)
    await notice.waitFor()
    if (index === 4 && !process.argv.includes('--baseline')) {
      const result = await notice.evaluate(async el => {
        const stack = el.parentElement
        const start = performance.now()
        let reserved = 0, frames = 0
        do {
          await new Promise(requestAnimationFrame)
          frames++
          reserved = Math.max(reserved, stack.offsetHeight - stack.clientHeight)
        } while (performance.now() - start < 1400)
        const style = getComputedStyle(stack)
        return {frames, reserved, horizontal:style.overflowX, vertical:style.overflowY}
      })
      console.log('Entering notification', JSON.stringify(result))
      assert.equal(result.reserved,0)
      assert.equal(result.horizontal,'hidden')
      assert.equal(result.vertical,'auto')
    } else await delay(800)
    const gap = await notice.evaluate(el => {
      const button = el.querySelector('button').getBoundingClientRect()
      const range = document.createRange()
      range.selectNodeContents(el.querySelector('p'))
      return Math.min(...Array.from(range.getClientRects(), r => button.left - r.right))
    })
    console.log(themes[index][0], 'text to button gap',gap)
    await page.screenshot({path:join(work,'notice-'+index+'.png')})
    if (!process.argv.includes('--baseline')) assert(gap >= 6)
    const button = notice.locator('button')
    assert(await fullyVisible(button))
    await button.click()
    await notice.waitFor({state:'detached'})
  }
  if (single) return
  await setView(page,session,themes[4])
  await page.getByTestId('nav-History').click()
  await page.getByTestId('history-search').waitFor()
  await page.waitForFunction(()=>!document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value.history.isLoading)
  await page.evaluate(()=>{
    document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value.history.records=[{
      id:'layout-only',name:'示例.zip',taskType:'decompression',workloadKind:'archive',status:'completed',
      sourcePaths:['示例.zip'],outputPath:'示例',format:'zip',completedAt:new Date().toISOString(),
      durationMs:1000,processedBytes:1234,totalBytes:1234,logs:[],logsLoaded:true,
    }]
  })
  await page.getByTestId('history-record-row').first().click()
  const detail = page.getByTestId('history-detail')
  await detail.waitFor()
  await page.evaluate(()=>{
    document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value.ui.toasts.push({
      id:'history-layout',type:'error',message:'找不到指定的压缩文件。',duration:0,
    })
  })
  await delay(680)
  await page.screenshot({path:join(work,'notice-history.png')})
  const button = notice.locator('button')
  assert(await fullyVisible(button))
  assert(await detail.evaluate(el=>el.getBoundingClientRect().bottom <=
    document.querySelector('.toast-stack').getBoundingClientRect().top + 1))
  await button.click()
  await notice.waitFor({state:'detached'})
  assert(await detail.isVisible())
  console.log('PASS history notice does not cover the drawer and can be dismissed')
})
