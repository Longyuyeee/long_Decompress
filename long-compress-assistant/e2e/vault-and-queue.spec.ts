import { expect, test } from '@playwright/test'

test.describe.configure({ timeout: 120000 })
test.use({ viewport: { width: 760, height: 520 } })
test.beforeEach(async ({page}) => {
  await page.addInitScript(() => {
    window.__TAURI_IPC__ = (message: Record<string,any>) => {
      const replies: Record<string,unknown> = {
        load_app_settings: '{}', library_sources: [], list_task_history_page: { records: [], nextCursor:null },
        is_encrypted_password_service_unlocked:true, list_encrypted_passwords:[
          {id:'a1',name:'作品集',password:'test-only-private',tags:[],use_count:2,created_at:'2026-01-01',usage_history:{}},
          {id:'b2',name:'旧版',password:'test-only-private',tags:[],use_count:1,created_at:'2026-01-01',usage_history:{}},
        ],
      }
      ;(window as any)['_'+message.callback]?.(message.message?.cmd === 'getAppVersion' ? '1.9.1' : replies[message.cmd])
    }
  })
  await page.goto('/#/vault', {waitUntil:'domcontentloaded'})
  await page.waitForFunction(() => Boolean(window.__LONG_DECOMPRESS_DESKTOP_E2E__))
  await page.evaluate(() => { document.documentElement.style.fontSize = '125%' })
})
test('vault management stays compact, masks secrets and returns on Escape',async ({page}, info)=>{
  const manage = page.locator('summary').filter({hasText:'管理'}).first()
  await expect(page.getByText('作品集', {exact:true}).first()).toBeVisible()
  for (const [action, title] of [['恢复备份','恢复备份'],['备份保险箱','备份保险箱'],['整理重复密码','整理重复密码']]) {
    await manage.click()
    const button = page.getByRole('button',{name:action,exact:true})
    await expect(button).toBeInViewport({ratio:1})
    await button.click()
    const dialog = page.locator('.app-dialog').filter({hasText:title})
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('button',{name:'取消',exact:true}).last()).toBeInViewport({ratio:1})
    expect(await dialog.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1)
    expect(await page.locator('body').innerText()).not.toContain('test-only-private')
    await page.screenshot({path:info.outputPath(title+'.png'),animations:'disabled'})
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
  }
})

test('an unfinished 7Z download is held without a ZIP label or a guessed volume', async ({page},info) => {
  await page.getByTestId('nav-Decompress').click()
  await page.waitForURL('**/#/decompress')
  await page.evaluate(async () => {
    const first = 'D:/下载/春季摄影展 · 原片.7z.001'
    const next = first.slice(0,-1)+'2'
    const previous = window.__TAURI_IPC__
    window.__TAURI_IPC__ = (message:Record<string,any>) => {
      const reply = (window as any)['_'+message.callback]
      if (message.message?.cmd==='openDialog') return reply([next])
      if (message.cmd==='get_file_info') return reply({size:65536,is_dir:false})
      if (message.cmd==='detect_split_archive' && message.path===next) return reply({
        base_name:'春季摄影展 · 原片',format:'SevenZipSplit',is_split:true,archive_format:'7z',
        first_part:first,parts:[first,next],missing_parts:[],is_complete:false,unconfirmed_tail:true})
      return previous(message)
    }
  })
  await page.getByText('选择文件',{exact:true}).first().click()
  await expect(page.getByText(/无法确认 7Z 末卷/).first()).toBeVisible()
  await page.getByTestId('event-center-open').click()
  await page.getByTestId('event-waiting-volumes').click()
  const dialog = page.getByRole('dialog').filter({hasText:'春季摄影展'})
  await expect(dialog.getByRole('alert')).toContainText('无法确认 7Z 末卷')
  await expect(dialog).not.toContainText(/ZIP|\.003/)
  await expect(dialog.getByTestId('volume-recycle')).not.toBeChecked()
  await expect(dialog.getByTestId('volume-autostart')).not.toBeChecked()
  await dialog.getByRole('button',{name:'重新检查'}).click()
  await expect(dialog.getByRole('alert')).toContainText('无法确认 7Z 末卷')
  await expect(page.getByTestId('task-row')).toHaveCount(0)
  for (const width of [760,920,1280]) {
    await page.setViewportSize({width,height:width===760?520:width===920?620:800})
    await expect(dialog.getByRole('button',{name:'重新检查'})).toBeInViewport({ratio:1})
    await dialog.locator('button').first().click({trial:true,timeout:1500})
    expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
    await page.screenshot({path:info.outputPath('waiting-7z-'+width+'.png'),animations:'disabled'})
  }
})

test('busy extraction keeps failure recovery and missing volumes in the event popover', async ({page}, info) => {
  await page.setViewportSize({width:1280,height:800})
  await page.getByTestId('nav-Decompress').click()
  await page.waitForURL('**/#/decompress')
  // Use live Vue stores with synthetic task data. No archive operation is launched.
  await page.evaluate(async () => {
    const stores = '/src/stores/'
    const tasks = (await import(stores+'task.ts')).useTaskStore()
    const batch = (await import(stores+'decompressionBatch.ts')).useDecompressionBatchStore()
    const waiting = (await import(stores+'waitingVolumes.ts')).useWaitingVolumes()
    const files = ['春季摄影展 · 原片.zip','产品说明书.7z','设计源文件.rar','历史资料.zip','客户交付.zipx','参考图集.zip',
      '拍摄花絮.7z','活动现场照片.zip','剪辑工程.tar.gz','最终交付.zip','演示文稿.zip','文案及素材.zip']
    const ids = files.map((name,index) => tasks.addTask({
      id:'fixture-'+index, type:'decompression', name, sourceFiles:['D:/收件箱/'+name],
      outputPath:'D:/交付/春季摄影展', format:name.split('.').pop(),
    }))
    batch.begin(ids)
    const [running, ready, locked, damaged] = tasks.tasks
    Object.assign(running,{status:'extracting',stage:'Extracting',progress:62,speed:'96 MB/s',currentFile:'作品集/海边日落_0382.jpg'})
    Object.assign(ready,{status:'completed',progress:100})
    Object.assign(locked,{status:'failed',passwordRequired:true,error:'密码错误，请重试'})
    Object.assign(damaged,{status:'failed',error:'[archive-inspection:damaged] ZIP 文件损坏或不完整，请核对来源'})
    const path='D:/收件箱/备份.zip.001'
    waiting.remember(path,{first_part:path,parts:[path],missing_parts:['备份.zip.002']},
      {outputPath:'D:/交付',extractToSubfolder:true,recycleSourceAfterExtract:false})
  })
  await expect(page.getByTestId('task-row')).toHaveCount(12)
  await expect(page.getByTestId('pause-archive-task-fixture-0')).toBeInViewport()
  const summary = page.getByTestId('task-summary-label')
  await expect(summary).toHaveText('1 个进行中')
  await page.screenshot({path:info.outputPath('busy-queue.png'),animations:'disabled'})
  await page.getByTestId('event-center-open').click()
  const events = page.getByTestId('event-center-popover')
  await expect(events.getByTestId('event-waiting-volumes')).toBeVisible()
  const retry=events.getByTestId('event-retry-extractions')
  await expect(retry).toContainText('2 项')
  await expect(events).toHaveCSS('opacity','1')
  await expect(events).not.toHaveClass(/event-drop-enter-active/)
  await expect(retry).toBeInViewport({ratio:1})
  await page.screenshot({path:info.outputPath('pending-events.png'),animations:'disabled'})
  await page.setViewportSize({width:760,height:520})
  await expect(retry).toBeInViewport({ratio:1})
  await retry.click()
  const dialog=page.getByTestId('failed-extraction-retry')
  await expect(events).toBeHidden()
  await expect(dialog.locator('article')).toHaveCount(2)
  await expect(dialog.getByLabel('按原因勾选')).toBeVisible()
  await expect(page.getByTestId('create-retry-drafts')).toBeInViewport()
  expect(await dialog.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1)
  await page.screenshot({path:info.outputPath('retry-by-reason.png'),animations:'disabled'})
  await dialog.getByLabel('按原因勾选').selectOption({label:'需要确认解压密码'})
  const locked=dialog.locator('[data-retry-source-id="fixture-2"]')
  const damaged=dialog.locator('[data-retry-source-id="fixture-3"]')
  await expect(page.getByTestId('create-retry-drafts')).toContainText('1 项')
  await expect(dialog.getByLabel('本次共用密码')).toBeHidden()
  await dialog.getByRole('button',{name:'共用密码',exact:true}).click()
  await expect(dialog.getByLabel('本次共用密码')).toBeFocused()
  await dialog.getByLabel('本次共用密码').fill('retry-fixture')
  await dialog.getByRole('button',{name:'应用密码到勾选项'}).click()
  await expect(dialog.getByLabel('本次共用密码')).toBeHidden()
  await expect(locked.getByTestId('retry-password')).toHaveValue('retry-fixture')
  await expect(damaged.getByTestId('retry-password')).toHaveValue('')
  await expect(damaged.getByTestId('retry-password')).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(page.getByTestId('task-row')).toHaveCount(12)
  await page.getByTestId('event-center-open').click()
  await events.getByTestId('event-waiting-volumes').click()
  const missing=page.getByRole('dialog').filter({hasText:'备份.zip.002'})
  await expect(missing.getByTestId('volume-autostart')).not.toBeChecked()
  await expect(missing.getByTestId('volume-recycle')).not.toBeChecked()
  await expect(missing.getByTestId('volume-output')).toBeEnabled()
  await expect(missing.getByRole('button',{name:'重新检查'})).toBeInViewport()
  await page.keyboard.press('Escape')
  await expect(missing).toBeHidden()
  await expect(page.getByTestId('task-row')).toHaveCount(12)
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).not.toContain('retry-fixture')
})

test('a vault reveal expires, is masked on return and opens the linked record by ID', async ({page},info) => {
  const cells=page.locator('tbody code')
  await expect(cells).toHaveCount(2)
  await page.getByRole('button',{name:'显示密码',exact:true}).first().click()
  await expect(cells.first()).toHaveText('test-only-private')
  await expect(cells.last()).not.toHaveText('test-only-private')
  await expect(cells.first()).not.toHaveText('test-only-private',{timeout:13500})
  await page.getByTestId('vault-toggle-all-passwords').click()
  await expect(cells.last()).toHaveText('test-only-private')
  await page.getByTestId('nav-Decompress').click()
  await page.waitForURL('**/#/decompress')
  await page.evaluate(async ()=>{
    const modulePath='/src/stores/password.ts'
    const {usePasswordStore}=await import(modulePath)
    usePasswordStore().pendingProfileId='b2'
    location.hash='#/vault'
  })
  await expect(page.getByTestId('vault-entry-profile')).toContainText('旧版')
  await expect(page.locator('body')).not.toContainText('test-only-private')
  await page.setViewportSize({width:1280,height:800})
  await page.screenshot({path:info.outputPath('vault-linked.png'),animations:'disabled'})
  expect(page.url()).not.toContain('test-only-private')
})
