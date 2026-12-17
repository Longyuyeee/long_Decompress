import { expect, test } from '@playwright/test'

test.describe.configure({ timeout: 120000 })
test.use({ viewport: { width: 1240, height: 800 } })

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const win = window as any
    win.picks = ['D:/项目资料/交付', null, 'D:/项目资料/交付/摄影展.zip']
    win.__TAURI_IPC__ = (m: any) => {
      const values: Record<string,any> = {
        load_app_settings: JSON.stringify({theme:'sepia',accentColor:'#0ea5e9',autoCheckUpdates:false}),
        is_encrypted_password_service_unlocked:true, list_encrypted_passwords:win.record ? [win.record] : [],
        load_history:[], list_task_history_page:{records:[],nextCursor:null}, take_pending_context_actions:[],
        workflow_state:{plans:[{name:'素材归档'},{name:'每周备份'}],runs:[]},
      }
      if (m.cmd === 'file_manager_locations') return win['_'+m.callback]([
        {name:'资料',path:'C:/资料',kind:'home'}, {name:'交付',path:'D:/交付',kind:'drive'},
      ])
      if (m.cmd === 'list_files') return win['_'+m.callback](m.path === 'C:/资料'
        ? [{name:'素材.zip',path:'C:/资料/素材.zip',isDir:false,size:1024}] : [])
      if (m.cmd === 'browse_archive') return win['_'+m.callback]({
        format:'ZIP', revision:'rev1',totalFiles:1,totalDirectories:1,totalUncompressedSize:123,
        entries:[{name:'封面.jpg',path:'相册/封面.jpg',size:123,isDir:false}]
      })
      if (m.cmd === 'extract_file') {
        win.lastExtraction = { options:m.options, target:m.outputPath }
        return win['_'+m.callback](m.outputPath)
      }
      let value = values[m.cmd]
      if (m.cmd === 'tauri' && m.message?.cmd === 'openDialog') value = win.picks.shift()
      if (m.cmd === 'add_encrypted_password') {
        win.record = value = {...m.entry,id:'test',use_count:0,created_at:'2026-01-01',usage_history:{}}
      }
      win['_'+m.callback]?.(value)
    }
  })
})

test('header picture persists through reload and hiding, and can be removed', async ({ page }, info) => {
  await page.goto('/#/settings')
  const art = page.getByTestId('header-art')
  const main = page.locator('main.app-main')
  await expect(art).toBeVisible()
  const [picker] = await Promise.all([page.waitForEvent('filechooser'), art.getByText('自定义').click()])
  const sample = await page.context().newPage()
  await sample.setViewportSize({width:1140,height:250})
  await sample.goto('/src/assets/themes/forest.svg')
  const image = await sample.screenshot({omitBackground:true})
  await sample.close()
  await picker.setFiles({name:'图片.png',mimeType:'image/png',buffer:image})
  await expect(main).toHaveAttribute('data-header-art','custom')
  const background = () => main.evaluate(el => getComputedStyle(el, '::before').backgroundImage)
  expect((await background()).startsWith('url("data:image/webp')).toBeTruthy()
  const slider = art.getByRole('slider')
  await slider.fill('75')
  await page.reload()
  await expect(slider).toHaveValue('75')
  await expect(main).toHaveAttribute('data-header-art','custom')
  await art.scrollIntoViewIfNeeded()
  await page.screenshot({path:info.outputPath('art.png')})
  await art.getByText('隐藏').click()
  expect(await main.evaluate(el => getComputedStyle(el,'::before').display)).toBe('none')
  await art.getByText('自定义').click()
  await page.setViewportSize({width:720,height:490})
  await page.evaluate(() => { document.documentElement.style.fontSize='175%' })
  await expect(art.getByText('移除')).toBeVisible()
  expect(await art.evaluate(el => el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
  await art.getByText('移除').click()
  await expect(main).toHaveAttribute('data-header-art','theme')
  expect(await page.evaluate(() => localStorage.getItem('app-header-art-v1'))).toBeNull()
})

test('scope uses pickers, remembers conditions, and does not lose them on cancel', async ({ page }, info) => {
  await page.goto('/#/vault')
  await page.locator('.vault-add').click()
  const modal = page.getByRole('dialog')
  await modal.locator('#password-entry-name').fill('项目资料')
  await modal.locator('#password-entry-password').fill('only-a-fixture')
  await modal.getByText('适用范围').click()
  const folder = modal.getByTestId('scope-folder')
  await folder.click()
  await folder.click()
  await expect(folder).toHaveText('D:/项目资料/交付')
  await modal.getByText('选择文件').click()
  await expect(modal.locator('#scope-name')).toHaveValue('摄影展.zip')
  await modal.locator('#scope-name').fill('摄影展')
  await modal.getByTestId('scope-workflow').click()
  await page.getByRole('option',{name:'素材归档'}).click()
  await modal.getByText('仅批量解压时推荐').click()
  await expect(modal.getByText('4 项条件')).toBeVisible()
  await expect(page.locator('[role=listbox]')).toHaveCount(0)
  await page.screenshot({path:info.outputPath('scope.png'),animations:'disabled'})
  await modal.getByTestId('password-entry-save').click()
  await expect(modal).toHaveCount(0)
  const scope = await page.evaluate(() => {
    const tag = (window as any).record.tags[0]
    return JSON.parse(tag.slice('long:scope:v1:'.length))
  })
  expect(scope).toEqual({folder:'D:/项目资料/交付',name:'摄影展',workflow:'素材归档',batch:true})
  const more = page.getByRole('button',{name:'更多操作 · 项目资料'})
  await more.hover()
  await expect(page.locator('.vault-actions-panel')).toHaveCount(0)
  await more.click()
  await expect(page.locator('.vault-actions-panel').getByText('删除')).toBeInViewport()
  await page.keyboard.press('Escape')
  await expect(more).toBeFocused()
  await more.click()
  await page.locator('.vault-actions-panel').getByRole('button',{name:'编辑'}).click()
  await modal.getByText('适用范围').click()
  await expect(modal.getByTestId('scope-workflow')).toContainText('素材归档')
  await page.setViewportSize({width:640,height:425})
  await page.evaluate(() => { document.documentElement.style.fontSize='175%' })
  await modal.getByRole('button',{name:'清除文件夹限制'}).click()
  await expect(folder).toHaveText('选择文件夹')
  expect(await modal.evaluate(el => el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
  await modal.getByTestId('scope-workflow').click()
  await page.getByRole('option',{name:'不限'}).click()
  await expect(modal.getByTestId('password-entry-save')).toBeInViewport()
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await page.screenshot({path:info.outputPath('scope-small.png'),animations:'disabled'})
})

test('status and log text are readable in every light theme', async ({ page }, info) => {
  await page.goto('/#/decompress')
  await page.locator('h1').first().waitFor()
  await page.evaluate(async () => {
    const path = '/src/stores/task.ts'
    const tasks = (await import(path)).useTaskStore()
    tasks.addTask({id:'demo',name:'潮汐邮局.zip',type:'decompression',format:'zip',sourceFiles:['D:/潮汐邮局.zip'],outputPath:'D:/目录'})
    Object.assign(tasks.tasks[0],{status:'completed',progress:100,outputBytes:2308,totalBytes:2308,
      logs:[{severity:'info',message:'开始解压：潮汐邮局.zip',timestamp:Date.now()},{severity:'success',message:'解压完成，共 2.25 KB',timestamp:Date.now()}]})
  })
  await page.locator('[data-testid=task-row][data-task-id=demo]').click()
  const panel = page.getByTestId('decompression-execution-panel')
  await expect(panel.getByText('解压日志')).toBeVisible()
  await expect(panel.getByText('已解压',{exact:true})).toBeVisible()
  await expect(panel.getByText('预计大小')).toHaveCount(0)
  for (const mode of ['light','glacier','sepia']) {
    await page.evaluate(async name => {
      const path='/src/stores/app.ts'
      ;(await import(path)).useAppStore().theme=name
    },mode)
    await page.waitForTimeout(420)
    const ratios = await panel.evaluate(p => {
      const ctx = document.createElement('canvas').getContext('2d')!
      function paint(color: string) {
        ctx.fillStyle = color
        ctx.fillRect(0, 0, 1, 1)
      }
      function luminance() {
        const rgb = ctx.getImageData(0, 0, 1, 1).data
        return [0.2126, 0.7152, 0.0722].reduce((sum, weight, i) => {
          const v = rgb[i] / 255
          return sum + (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * weight
        }, 0)
      }
      return [...p.querySelectorAll('.task-log-message,.execution-stage strong,.execution-progress > strong,.execution-metric dd')].map(node => {
        const layers = []
        for (let el: Element | null = node; el; el = el.parentElement)
          layers.unshift(getComputedStyle(el).backgroundColor)
        paint('white')
        layers.forEach(paint)
        const bg = luminance()
        paint(getComputedStyle(node).color)
        const text = luminance()
        return (bg + 0.05) / (text + 0.05)
      })
    })
    expect(ratios.length).toBeGreaterThanOrEqual(5)
    expect(Math.min(...ratios),mode+JSON.stringify(ratios)).toBeGreaterThanOrEqual(4.5)
  }
  await panel.screenshot({path:info.outputPath('log.png')})
})

test('dragging an archive file to the other pane keeps the file as the root', async ({page}) => {
  await page.goto('/#/browser')
  const left = page.locator('[data-file-pane=left]')
  const right = page.locator('[data-file-pane=right]')
  await left.locator('.file-row').filter({hasText:'素材.zip'}).dblclick()
  await left.locator('strong').filter({hasText:/^相册$/}).dblclick({timeout:8000})
  await left.locator('strong').filter({hasText:/^封面[.]jpg$/}).dragTo(right.locator('.file-list'),{timeout:8000})
  await expect.poll(() => page.evaluate(() => (window as any).lastExtraction)).toMatchObject({
    options:{selected_entries:['相册/封面.jpg'],pane_roots:['相册/封面.jpg'],conflict_policy:'rename'},
    target:'D:/交付',
  })
  await expect(page.getByText('已解压到 D:/交付',{exact:true}).first()).toBeVisible()
})
