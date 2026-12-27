import { expect, test } from '@playwright/test'

test.describe.configure({timeout: 90000})
test.use({viewport:{width:760,height:520}})

test.beforeEach(async ({page}) => {
  await page.addInitScript(() => {
    const win = window as any
    win.jobs = []
    win.deleted = []
    const entries = ['作品集','广告','合作'].map((folder, i) => ({
      id: 'vault'+i, name: '设计组', password: 'fixture-not-a-real-secret', use_count: 1,
      tags: ['long:scope:v1:'+JSON.stringify({folder:'C:/项目/'+folder, name:'摄影展', batch:true, workflow:'归档'})],
      created_at:'2026-01-01', usage_history:{}
    }))
    win.__TAURI_IPC__ = (m:any) => {
      const results:Record<string,unknown> = {
        load_app_settings:JSON.stringify({theme:'sepia',uiScale:150,autoCheckUpdates:false}),
        workflow_state:{plans:[],runs:[]}, list_task_history_page:{records:[],nextCursor:null},
        take_pending_context_actions:[], load_history:[], is_encrypted_password_service_unlocked:true,
        list_encrypted_passwords:entries, get_file_info:{is_dir:false,size:1024,modified:12345},
        preflight_operation_resources:{canStart:true,summary:'ok',availableBytes:8e8,local:true,medium:'ssd',warnings:[],mountPoint:'C:/',outputPath:'C:/',fileSystem:'NTFS'},
        compress_files:{primaryPath:m.outputPath,totalBytes:1024,files:[],split:false}, extract_file:m.outputPath,
        workflow_save_plan:m.plan, update_encrypted_password:{...m.entry,id:m.id,use_count:1},
      }
      if (m.cmd==='workflow_save_plan' && win.rejectSave) return win['_'+m.error]('保存失败')
      if (m.cmd==='compress_files' || m.cmd==='extract_file') win.jobs.push(m.files || [m.filePath])
      if (m.cmd==='delete_encrypted_password') win.deleted.push(m.id)
      if (m.cmd==='update_encrypted_password') win.kept = m.id
      if (m.cmd==='tauri' && m.message?.cmd==='openDialog') return win['_'+m.callback]('D:/交付/2026-12-16')
      win['_'+m.callback]?.(results[m.cmd])
    }
  })
  await page.goto('/#/decompress')
  await page.waitForFunction(()=>Boolean((window as any).__LONG_DECOMPRESS_DESKTOP_E2E__))
})

for (const mode of ['compress','decompress']) {
  test(mode+' preserves the selection and never launches hidden jobs',async ({page},info)=>{
    if(mode==='compress') await page.getByTestId('nav-Compress').click()
    await page.evaluate(async mode=>{
      const root='/src/stores/'
      const tasks=(await import(root+'task.ts')).useTaskStore()
      const compression=(await import(root+'compression.ts')).useCompressionStore()
      for (const name of ['设计稿','项目说明','交付清单']) {
        if(mode==='compress') compression.addFile({name:name+'.txt',path:'C:/资料/'+name+'.txt',size:1024,isDirectory:false,type:'file'})
        else tasks.addTask({id:name,name:name+'.zip',sourceFiles:['C:/资料/'+name+'.zip'],outputPath:'D:/成品/'+name,format:'zip',type:'decompression'})
      }
    },mode)
    const start=page.getByTestId(mode==='compress'?'start-compression':'start-decompression-queue')
    const checked=page.getByRole('checkbox',{name:/选择 设计稿/}).first()
    await expect(start).toContainText(/全部.*3 项/)
    await checked.click()
    await expect(start).toContainText('所选 1 项')
    await page.getByTestId('task-scope-bar').getByText('成功结果').click()
    await expect(start).toHaveText('查看待处理 3 项')
    await start.click()
    await expect(start).toContainText('所选 1 项')
    expect(await page.evaluate(()=>(window as any).jobs)).toEqual([])
    await start.click()
    await expect(start).toContainText(/全部.*2 项/)
    expect(await page.evaluate(()=>(window as any).jobs)).toEqual([['C:/资料/设计稿.'+(mode==='compress'?'txt':'zip')]])
    if(mode==='decompress'){
      await page.getByTestId('output-directory').click()
      await expect(page.getByTestId('output-directory')).toContainText('2026-12-16')
      const more=page.getByTestId('output-options')
      await more.locator('summary').click()
      await more.locator('select').selectOption('3')
      const hint = more.getByRole('button',{name:'嵌套解压限制'})
      const note = page.getByRole('note',{name:'嵌套解压限制'})
      await hint.hover()
      await expect(note).toContainText('2 GiB')
      await expect(note).toBeInViewport({ratio:1})
      await note.hover()
      await expect(note).toContainText('32 个内包')
      await page.screenshot({path:info.outputPath('nested-help.png'),animations:'disabled'})
      await page.keyboard.press('Escape')
      await expect(note).toBeHidden()
      await expect(more.locator('.options-panel')).toBeVisible()
      await expect(hint).toBeFocused()
      await hint.click()
      await expect(note).toContainText('2 GiB')
      await hint.click()
      await expect(note).toBeHidden()
      await more.locator('input[type=checkbox]').first().check()
      const box = await more.locator('.options-panel').boundingBox()
      expect(box!.x).toBeGreaterThanOrEqual((await page.locator('.output-toolbar').boundingBox())!.x)
      expect(box!.x+box!.width).toBeLessThanOrEqual(760)
    }
  })
}

test('switch workflow after cancelling, failed save, successful save and explicit discard',async ({page})=>{
  const click = (name:string)=>page.getByTestId(name).click()
  await click('nav-ToolsCenter')
  await click('tool-Workflows')
  const name=page.getByTestId('workflow-plan-name')
  const change=async()=>{await click('workflow-new-open');await click('workflow-template-dated')}
  await name.fill('未保存方案')
  await change()
  await click('workflow-stay')
  await expect(name).toHaveValue('未保存方案')
  await change()
  await page.evaluate(()=>{(window as any).rejectSave=true})
  await click('workflow-save-switch')
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('保存失败')
  await expect(name).toHaveValue('未保存方案')
  await page.evaluate(()=>{(window as any).rejectSave=false})
  await click('workflow-save-switch')
  await expect(name).toHaveValue('按日期归档资料')
  await name.fill('放弃这次修改')
  await change()
  await click('workflow-discard')
  await expect(name).toHaveValue('按日期归档资料')
})

test('match by scope and merge just one pair among three same-name entries',async({page})=>{
  await page.getByTestId('nav-Vault').click()
  const search=page.locator('.vault-search input')
  await search.fill('作品集')
  await expect(page.locator('.password-vault tbody tr')).toHaveCount(1)
  await search.fill('不存在的目录')
  await page.getByText('清空搜索').click()
  await expect(page.locator('.password-vault tbody tr')).toHaveCount(3)
  await page.locator('summary').filter({hasText:'管理'}).first().click()
  await page.getByText('整理重复密码',{exact:true}).click()
  const dialog=page.getByRole('dialog')
  await dialog.getByRole('radio',{name:/广告/}).check()
  const confirm=dialog.getByRole('button',{name:'确认合并'})
  await expect(confirm).toBeDisabled()
  await dialog.locator('select').selectOption('vault0')
  await expect(dialog).not.toContainText('fixture-not-a-real-secret')
  await expect(dialog.getByText('合并后删除',{exact:true})).toHaveCount(1)
  await confirm.click()
  await expect(dialog).not.toBeVisible()
  expect(await page.evaluate(()=>[(window as any).kept,(window as any).deleted])).toEqual(['vault1',['vault0']])
  await expect(page.locator('.password-vault tbody tr')).toHaveCount(2)
})


test('returning to the browser restores both panes and rejects a changed archive selection',async ({page})=>{
  await page.evaluate(async()=>{
    const root = '/src/stores/'
    const app = (await import(root+'app.ts')).useAppStore()
    app.settings.uiScale = 200
    const win = window as any
    const prior=win.__TAURI_IPC__
    win.revision='A'
    win.__TAURI_IPC__=(m:any)=>{
      const data:Record<string,unknown>={
        file_manager_locations:[{name:'资料',path:'C:/资料',kind:'home'},{name:'交付',path:'D:/交付',kind:'drive'}],
        list_files:[{name:'摄影展.zip',path:m.path+'/摄影展.zip',isDir:false,size:1000}],
        browse_archive:{format:'ZIP',revision:win.revision,totalFiles:1,totalDirectories:0,totalUncompressedSize:54,
          entries:[{name:'备注.txt',path:'备注.txt',size:54,isDir:false}]},
      }
      if (m.cmd in data) return win['_'+m.callback](data[m.cmd])
      return prior(m)
    }
  })
  const nav=(name:string)=>page.getByTestId('nav-'+name).click()
  await nav('ArchiveBrowser')
  const left=page.locator('[data-file-pane=left]')
  const right=page.locator('[data-file-pane=right]')
  await right.locator('.file-row').first().click()
  await page.getByTestId('file-pane-tools-left').click()
  await page.getByText('新建标签',{exact:true}).click()
  await left.locator('.file-row').first().dblclick()
  const file=left.locator('.file-row strong').filter({hasText:'备注.txt'})
  await file.click()
  const returnToBrowser=async()=>{
    await nav('History')
    await expect(left).toHaveCount(0)
    await nav('ArchiveBrowser')
    await expect(file).toBeVisible()
    await expect(left.locator('.pane-tabs button[aria-pressed]')).toHaveCount(2)
    await expect(right.locator('.file-row.selected')).toHaveCount(1)
  }
  await returnToBrowser()
  await expect(left.locator('.file-row.selected')).toHaveCount(1)
  expect(await file.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
  const first=await left.locator('.file-head').boundingBox()
  const second=await right.locator('.file-head').boundingBox()
  expect(Math.abs(first!.y-second!.y)).toBeLessThan(2)
  await page.evaluate(()=>{(window as any).revision='B'})
  await returnToBrowser()
  await expect(left.locator('.file-row.selected')).toHaveCount(0)
})
