import { expect, test } from '@playwright/test'

test.beforeEach(async ({page}) => {
  await page.setViewportSize({width:760, height:520})
  await page.addInitScript(() => {
    const desktop = window as any
    desktop.__TAURI_IPC__ = (message: any) => {
      const reply = desktop['_' + message.callback]
      if (message.cmd === 'file_manager_locations') return reply([
        {name:'资料',path:'C:/资料',kind:'home'}, {name:'交付',path:'D:/交付',kind:'drive'},
      ])
      if (message.cmd === 'list_files') {
        const names = ['更新日志.txt','说明.txt','设计资料.zip']
        return reply(names.map(name => ({path:message.path + '/' + name, name, isDir:false, size:123})))
      }
      if (message.cmd === 'file_manager_copy') {
        desktop.copyRequest = { sources: message.sources, destination: message.destination }
        return reply({ processed:1, bytes:123 })
      }
      if (message.cmd === 'file_manager_preview_text') return reply({ content:'文档预览测试', encoding:'UTF-8', truncated:false, lineCount:1, byteSize:18, totalSize:18 })
      const responses: Record<string,unknown> = {
        load_app_settings:'{}', take_pending_context_actions:[], load_history:[], library_sources:[],
        list_task_history_page:{ records:[], nextCursor:null },
      }
      return reply?.(responses[message.cmd])
    }
  })
})

test('media settings keep target controls inside the compact dialog', async ({page}, info) => {
  await page.goto('/#/special-compression')
  await expect(page.getByTestId('image-toggle-global-settings')).toBeVisible()
  await page.evaluate(() => {document.documentElement.style.fontSize='125%'})
  for (const [kind, text] of [['image','限制每张图片体积'], ['video','按目标体积估算码率'], ['pdf','核对 PDF 目标体积']]) {
    await page.getByTestId('compression-mode-'+kind).click()
    await page.getByTestId(kind + '-toggle-' + (kind==='pdf'?'batch':'global') + '-settings').click()
    const dialog = page.locator('.app-dialog').filter({hasText:text})
    await dialog.getByText(text,{exact:true}).click()
    const input = dialog.locator('input[type=number]').first()
    await expect(input).toBeVisible()
    await input.fill('4')
    await input.blur()
    expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
    await expect(dialog.getByText('保存设置',{exact:true})).toBeInViewport()
    await page.screenshot({path: info.outputPath(kind+'-compact.png')})
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
  }
})

test('two pane tabs restore selection and Space previews a filtered file before drag-copy', async ({page}, info) => {
  await page.goto('/#/browser')
  const left = page.locator('[data-file-pane=left]')
  const right = page.locator('[data-file-pane=right]')
  const file = left.locator('.file-row').filter({hasText:'说明.txt'})
  await file.click()
  await page.evaluate(() => {document.documentElement.style.fontSize='125%'})
  await page.getByTestId('file-pane-tools-left').click()
  await page.getByText('新建标签', {exact:true}).click()
  await expect(left.locator('.pane-tabs [aria-pressed]')).toHaveCount(2)
  await left.locator('.pane-tabs [aria-pressed]').first().click()
  await expect(file).toHaveAttribute('aria-selected','true')
  await page.keyboard.press('Control+f')
  await left.getByPlaceholder('在当前目录查找').fill('说明')
  await expect(left.locator('.file-row')).toHaveCount(1)
  await expect(file).toBeInViewport({ratio:.95})
  await file.focus()
  await page.keyboard.press('Space')
  await expect(page.getByText('文档预览测试',{exact:true})).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByText('文档预览测试',{exact:true})).toBeHidden()
  await page.screenshot({path:info.outputPath('two-panes.png')})
  await file.dragTo(right.locator('.file-list'))
  await expect.poll(() => page.evaluate(()=>(window as any).copyRequest)).toEqual({sources:['C:/资料/说明.txt'],destination:'D:/交付'})
})
