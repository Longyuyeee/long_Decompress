import { expect, test, type Locator, type Page } from '@playwright/test'

test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })

async function launch(page: Page) {
  await page.addInitScript(() => {
    const win = window as any
    win.__TAURI_IPC__ = (m: any) => {
      let value
      if (m.cmd === 'load_app_settings') value = JSON.stringify({ theme: 'dark', autoCheckUpdates: false })
      if (m.cmd === 'browse_archive') value = {totalFiles:128,totalDirectories:12,entries:[]}
      if (m.cmd === 'inspect_zip_edit') value = {
        revision:'fixture', methods:['deflate'],
        entries:['摄影展/', '摄影展/原片.jpg', '交付清单.txt', '封面设计.png'].map(path => ({path, isDir:path.endsWith('/'),size:2048})),
      }
      if (m.cmd === 'load_history' || m.cmd === 'take_pending_context_actions') value = []
      if (m.cmd === 'preview_extraction_output') value = m.outputPath + '\\' + m.filePath.split('\\').pop().replace(/\.tar\.gz$/i, '')
      win['_' + m.callback]?.(value)
    }
  })
  await page.goto('/#/decompress')
  await page.locator('h1').first().waitFor()
}

async function appearance(page: Page, name: string, scale: number) {
  await page.evaluate(async ({ name, scale }) => {
    const store = '/src/stores/app.ts', themes = '/src/utils/themes.ts'
    const app = (await import(store)).useAppStore()
    const palette = (await import(themes)).APP_THEMES.find((t: any) => t.value === name)
    app.theme = palette.value
    app.accentColor = palette.accent
    app.settings.uiScale = scale
    await document.fonts.ready
  }, { name, scale })
  await expect.poll(() => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize))).toBeCloseTo(scale * .16, 1)
}

async function fits(dialog: Locator, label: string) {
  await expect(dialog).toBeVisible()
  await dialog.evaluate(async root => {
    await Promise.allSettled(root.getAnimations({ subtree: true }).filter(a => a.effect?.getTiming().iterations === 1).map(a => a.finished))
  })
  const errors = await dialog.evaluate(root => {
    const bad: string[] = []
    const panel = root.querySelector('.app-dialog')!
    const frame = panel.getBoundingClientRect()
    if (frame.top < -1 || frame.left < -1 || frame.right > innerWidth + 1 || frame.bottom > innerHeight + 1) bad.push('outside viewport')
    for (const el of Array.from(root.querySelectorAll('.dialog-body,.dialog-actions,.dialog-footer,.dialog-header,.app-dialog'))) {
      if (el.scrollWidth > el.clientWidth + 1) bad.push(el.className + ' +' + (el.scrollWidth - el.clientWidth))
      if (el.matches('.dialog-body') && el.clientHeight < 48) bad.push('unreachable content')
    }
    for (const el of Array.from(root.querySelectorAll('.dialog-footer button,.dialog-close'))) {
      if (!el.getClientRects().length) continue
      const r = el.getBoundingClientRect()
      if (r.x < frame.x || r.right > frame.right || r.bottom > frame.bottom || r.top < frame.top) bad.push('clipped ' + el.textContent)
    }
    return bad
  })
  expect.soft(errors, label).toEqual([])
}

test('archive choices retain the theme artwork and footer through nine themes and live resizing', async ({page}, info) => {
  test.setTimeout(180000)
  await launch(page)
  await page.setViewportSize({width: 1280, height: 800})
  await page.evaluate(async () => {
    const path = '/src/stores/app.ts'
    ;(await import(path)).useAppStore().enqueueArchiveOpen(['D:\\项目资料\\交付文档\\摄影展原片_十二月精选.tar.gz'])
  })
  const dialog = page.getByRole('dialog', {name: '打开压缩包'})
  const signatures = new Set<string>()
  for (const theme of ['dark','light','cyberpunk','forest','glacier','nebula','twilight','obsidian','sepia']) {
    await appearance(page, theme, 100)
    await fits(dialog,theme)
    signatures.add(await dialog.locator('.dialog-header').evaluate(e => getComputedStyle(e, '::before').backgroundImage))
    await page.screenshot({path: info.outputPath(theme + '.png'), animations:'disabled'})
  }
  expect(signatures.size).toBe(9)
  for (const [width,height,scale] of [[920,620,125],[760,520,200],[640,360,200],[360,480,150]]) {
    await page.setViewportSize({width,height})
    await appearance(page,'sepia',scale)
    await fits(dialog, String(width))
    await expect(page.getByTestId('archive-open-remember')).toBeInViewport({ratio:1})
    for (const option of await dialog.locator('.open-choice').all()) {
      await expect(option).toBeInViewport({ratio:.99})
    }
    await page.screenshot({path:info.outputPath('archive-' + width + '.png'),animations:'disabled'})
  }
  await dialog.locator('.help-trigger').click()
  await expect(page.getByRole('note')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('note')).toHaveCount(0)
  await expect(dialog).toBeVisible()
  // The outermost pixels are native window resize handles.
  await dialog.locator('.dialog-backdrop').click({position:{x:24,y:22}})
  await expect(dialog).toHaveCount(0)
})

// Mount the production SFCs with the running app's router, i18n and Pinia.
// This keeps the fixture independent of an installed Windows integration.
async function mountSurface(page: Page, path: string, props: Record<string, unknown>) {
  await page.evaluate(async ({path,props}) => {
    const w = window as any
    w.disposeSheet?.()
    const vuePath = performance.getEntriesByType('resource').find(x => x.name.includes('/deps/vue.js'))?.name
    if (!vuePath) throw new Error('Cannot find the Vite Vue runtime')
    const {h,render} = await import(vuePath)
    const host = document.createElement('div')
    document.body.append(host)
    const vnode = h((await import('/src/components/' + path + '.vue')).default,props)
    vnode.appContext = (document.getElementById('app') as any).__vue_app__._context
    render(vnode,host)
    w.disposeSheet = () => { render(null,host); host.remove() }
  },{path, props})
}

test('secondary forms keep their controls readable through compact and wide layouts', async ({page},info) => {
  test.setTimeout(180000)
  await launch(page)
  const scenes: [string,Record<string,unknown>,string][] = [
    ['passwords/PasswordEntryModal',{visible:true}, 'forest'],
    ['password/PasswordGeneratorDialog',{isOpen:true},'cyberpunk'],
    ['workflows/WorkflowScheduleDialog',{plans:[],busy:false,error:''},'twilight'],
    ['workflows/WorkflowDirectoryRuleDialog',{plans:[],busy:false,error:''},'glacier'],
    ['archive/LibraryOrganizeDialog',{source:{id:'demo',name:'雪山风光.zip',path:'D:/摄影/雪山风光.zip'}},'obsidian'],
    ['passwords/VaultManager',{mode:'import'},'nebula'],
    ['compression/RarRecoveryVolumesDialog',{visible:true,path:'D:/摄影展/风景作品.part01.rar'},'light'],
    ['compression/GlobalSettingsModal',{visible:true,settings:{format:'zip',level:6,password:''},outputPath:'D:/摄影',allowSingleFileFormats:true,allowSplitArchive:true},'dark'],
  ]
  for (const [path, props, theme] of scenes) {
    await mountSurface(page,path,props)
    const dialog = page.locator('.dialog-overlay').last()
    for (const [width,height,scale] of [[1280,800,100],[760,520,200],[360,480,150]]) {
      await page.setViewportSize({width,height})
      await appearance(page,theme,scale)
      await fits(dialog,path + ' ' + width)
      await page.screenshot({path:info.outputPath(path.split('/')[1] + '-' + width + '.png'),animations:'disabled'})
    }
  }
})

test('a modal inside compression settings returns keyboard focus and preserves the parent draft', async ({page}, info) => {
  await launch(page)
  await page.setViewportSize({width:760,height:520})
  await appearance(page,'forest',150)
  await mountSurface(page,'compression/GlobalSettingsModal',{visible:true,settings:{format:'zip',level:6,password:''},outputPath:'D:/摄影',allowSingleFileFormats:true,allowSplitArchive:true})
  const parent = page.getByRole('dialog', {name:'全局压缩设置'})
  const opener = parent.getByTestId('save-compression-profile')
  await opener.click()
  const child = page.getByTestId('save-compression-profile-dialog')
  await expect(child).toBeVisible()
  await page.getByTestId('compression-profile-name').fill('周末备份')
  await fits(page.locator('.dialog-overlay').last(), 'save profile')
  await page.screenshot({path:info.outputPath('profile.png'), animations:'disabled'})
  await page.keyboard.press('Escape')
  await expect(child).toHaveCount(0)
  await expect(opener).toBeFocused()
  await expect(parent).toBeVisible()
  const manage = parent.getByTestId('manage-compression-profiles')
  await manage.click()
  const profiles = page.getByRole('dialog', {name:'管理压缩配置组'})
  await fits(profiles, 'manage profiles')
  await page.getByTestId('close-compression-profiles').click()
  await expect(profiles).toHaveCount(0)
  await expect(manage).toBeFocused()
  await expect(parent.getByTestId('save-global-compression-settings')).toBeEnabled()
})

test('select lists stay above the scrolling form and dismiss before the form', async ({page},info) => {
  await launch(page)
  await page.setViewportSize({width:760,height:520})
  await appearance(page,'glacier',200)
  await mountSurface(page,'compression/GlobalSettingsModal',{visible:true,settings:{format:'zip',level:6,password:''},outputPath:'D:/摄影',allowSingleFileFormats:true,allowSplitArchive:true})
  const parent = page.getByRole('dialog', {name:'全局压缩设置'})
  const trigger = parent.locator('.select-trigger').first()
  await trigger.focus()
  await page.keyboard.press('ArrowDown')
  const menu = page.locator('.select-menu.floating')
  await expect(menu).toBeInViewport({ratio:.99})
  await page.keyboard.press('ArrowDown')
  await page.screenshot({path:info.outputPath('formats.png'),animations:'disabled'})
  await page.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)
  await expect(trigger).toBeFocused()
  await expect(parent).toBeVisible()
})

test('installer progress remains visible and cannot be dismissed while installing', async ({page}, info) => {
  await launch(page)
  await page.setViewportSize({width:760,height:520})
  await appearance(page,'obsidian',200)
  await page.evaluate(async () => {
    const path = '/src/stores/update.ts'
    const update = (await import(path)).useUpdateStore()
    update.manifest = {version:'1.10.0'}
    update.status = 'installing'
    update.installPhase = 'downloading'
    update.totalBytes = 25 * 1024 * 1024
    update.downloadedBytes = 15 * 1024 * 1024
    update.dialogVisible = true
  })
  const dialog = page.locator('.dialog-overlay').filter({has:page.getByTestId('update-progress')})
  await fits(dialog,'update')
  await expect(dialog.getByRole('progressbar')).toHaveAttribute('aria-valuenow','60')
  await expect(dialog.locator('.dialog-close')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await dialog.locator('.dialog-backdrop').click({position:{x:24,y:24}})
  await expect(dialog.getByTestId('update-progress')).toBeInViewport({ratio:.99})
  await page.screenshot({path:info.outputPath('update.png'), animations:'disabled'})
})

test('ZIP workspace and ZPAQ recovery preserve usable footer actions',async ({page}, info) => {
  await launch(page)
  const sourcePath = 'D:/项目/摄影展.zip'
  await page.evaluate(async path => {
    const store = '/src/stores/zipEdit.ts'
    await (await import(store)).useZipEditStore().begin(path)
  },sourcePath)
  const snapshots = [{version:1,date:20261201140000,updates:10,deletes:0},{version:2,date:20261211110000,updates:6,deletes:2}]
  const pages: [string,Record<string,unknown>,string][] = [
    ['archive/ZipOrganizeDialog',{visible:true,sourcePath,initialPaths:['交付清单.txt'],initialMode:'rename'},'twilight'],
    ['archive/ZpaqRecoveryDialog',{path:'D:/摄影展.zpaq',password:'',history:{snapshots,selected:snapshots[1],interruptedTail:{offset:1024,date:20261212111300}},outputPath:'D:/取回'},'forest'],
  ]
  for (const [path, props, theme] of pages) {
    await mountSurface(page,path,props)
    const dialog = page.locator('.dialog-overlay').last()
    if (path.includes('ZipOrganize')) await expect(page.getByTestId('zip-organize-tree')).toContainText('交付清单.txt')
    else {
      await expect(dialog.locator('.recovery-scope')).toContainText('128 个文件')
      await expect(page.getByTestId('zpaq-recovery-confirm')).toBeEnabled()
    }
    for (const [width,height,scale] of [[1280,800,100],[760,520,200],[360,480,150]]) {
      await page.setViewportSize({width,height})
      await appearance(page,theme,scale)
      await fits(dialog,path + ' ' + width)
      await page.screenshot({path:info.outputPath(path.split('/')[1] + '-' + width + '.png'),animations:'disabled'})
    }
  }
})

test('dialog motion uses translation without scaling text and respects the system setting', async ({page}) => {
  await launch(page)
  for (const preference of ['no-preference','reduce'] as const) {
    await page.emulateMedia({ reducedMotion: preference })
    const sample = await page.evaluate(async () => {
      const path = '/src/stores/app.ts'
      const app = (await import(path)).useAppStore()
      app.enqueueArchiveOpen(['D:/演示包.zip'])
      await Promise.resolve()
      const panel = document.querySelector<HTMLElement>('.dialog-overlay .app-dialog')!
      const style = getComputedStyle(panel)
      const transform = new DOMMatrix(style.transform)
      return { x:transform.a, y:transform.d, offset:transform.f, duration:parseFloat(style.transitionDuration) }
    })
    expect(sample.x).toBe(1)
    expect(sample.y).toBe(1)
    if (preference === 'reduce') {
      expect(sample.offset).toBe(0)
      expect(sample.duration).toBeLessThan(.001)
    } else {
      expect(sample.offset).toBe(6)
      expect(sample.duration).toBeCloseTo(.204, 3)
    }
    const dialog = page.getByRole('dialog', {name:'打开压缩包'})
    await dialog.locator('.dialog-close').click()
    await expect(dialog).toHaveCount(0)
  }
})
