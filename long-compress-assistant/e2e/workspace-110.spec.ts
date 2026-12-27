import { test, expect } from '@playwright/test'

// Exercise production components and routing. Never use live files, passwords or OS preferences.
for (const [width, height, scale, theme] of [
  [760, 520, 125, 'obsidian'], [760, 520, 150, 'glacier'], [920, 620, 100, 'light'], [1280, 800, 100, 'forest'],
] as const) {
  test(`workspace at ${width} with ${scale}% scale`, async ({page}, info) => {
    test.setTimeout(180000)
    await page.setViewportSize({width, height})
    await page.addInitScript(({scale, theme}) => {
      window.__TAURI_IPC__ = (message: Record<string, any>) => {
        const records = Array.from({length: 6}, (_, i) => ({
          id: 'sample-' + i, name: ['春季摄影展 · 原片','产品说明书','展览海报','预览素材','交付资料','打包备份'][i] + '.zip',
          sourcePaths: ['D:/摄影展/源文件'], outputPath: 'E:/备份/摄影展/交付.zip',
          taskType: i % 2 ? 'decompression' : 'compression', format: 'ZIP', workloadKind: 'archive',
          status: 'completed', processedBytes: 17240500, totalBytes: 17240500,
          completedAt: new Date().toISOString(), durationMs: 1600, logs: [],
        }))
        const results: Record<string, unknown> = {
          load_app_settings: JSON.stringify({theme, uiScale: scale, autoCheckUpdates: false}),
          file_manager_locations: [{name:'资料',path:'D:/资料',kind:'home'},{name:'成品',path:'E:/成品',kind:'drive'}],
          list_files: records.map(({name}) => ({path:message.path+'/'+name, name, isDir:false, size:17240500})),
          list_task_history_page: { records, nextCursor:null }, library_sources: [],
          library_organization: {sources:[], searches:[]}, library_search: {items:[], total:0, page:1},
          is_encrypted_password_service_unlocked: true,
          list_encrypted_passwords: records.map(({id,name})=>({id,name,password:'fixture-only',tags:[],
            use_count:2,created_at:'2026-01-01',usage_history:{}})),
        }
        ;(window as any)['_'+message.callback]?.(message.message?.cmd === 'getAppVersion' ? '1.10.0' : results[message.cmd])
      }
    }, {scale, theme})
    await page.goto('/#/decompress',{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>Boolean(window.__LONG_DECOMPRESS_DESKTOP_E2E__))
    await expect(page.locator('.decompress-view .drop-browse')).toBeInViewport({ratio:1})
    if (width === 920 || width === 1280) {
      for (const center of ['Decompress','Compress']) {
        await page.getByTestId('nav-'+center).click()
        const zones = page.locator('.drop-target')
        await expect(zones).toHaveCount(center === 'Compress' ? 2 : 1)
        await page.evaluate(()=>document.fonts.ready)
        const plus = zones.last().locator('.pi-plus').locator('..')
        await expect(plus).toHaveCSS('animation-name','none')
        await expect(plus).toHaveCSS('opacity','0')
        await page.screenshot({path:info.outputPath(center+'-idle.png'),animations:'disabled'})
        await zones.last().hover()
        await expect(plus).toHaveCSS('opacity','1')
        await page.screenshot({path:info.outputPath(center+'-hover.png'),animations:'disabled'})
        await page.mouse.move(3,3)
        await expect(plus).toHaveCSS('opacity','0')
      }
      await page.getByTestId('nav-Decompress').click()
      await expect(page.locator('.decompress-view .drop-browse')).toBeVisible()
    }
    await page.evaluate(()=>window.__LONG_DECOMPRESS_DESKTOP_E2E__!.seedResponsiveWorkspace('decompression','running',true))
    await expect.poll(()=>page.evaluate(()=>parseFloat(getComputedStyle(document.documentElement).fontSize))).toBe(scale*.16)
    if (width === 920) {
      await page.locator('.progress-summary-actions button').click()
      const dot = page.locator('.sidebar-task-area > button')
      await expect(dot).toHaveCSS('animation-name','pulse')
      await page.getByRole('button',{name:'暂停全部'}).click()
      await expect(dot).toHaveCSS('animation-name','none')
      await page.screenshot({path:info.outputPath('paused-indicator.png'),animations:'disabled'})
      await page.getByRole('button',{name:'继续全部'}).click()
      await expect(dot).toHaveCSS('animation-name','pulse')
      await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
      await expect(dot).toHaveCSS('animation-name','none')
      await expect(page.locator('.working-progress-fill').first()).toHaveCSS('transition-duration','0s')
      await page.screenshot({path:info.outputPath('background-progress.png'),animations:'disabled'})
      await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
      await expect(dot).toHaveCSS('animation-name','pulse')
      await dot.click()
    }

    const destinations = [
      ['nav-Decompress','.decompress-view'], ['nav-Compress','.compression-view'],
      ['nav-SpecialCompression','.image-workspace'], ['compression-mode-video','.video-workspace'],
      ['compression-mode-pdf','.pdf-workspace'], ['nav-ArchiveBrowser','.file-manager'],
      ['nav-ToolsCenter','.tools-stage'], ['tool-SourceComparison','.comparison-page'],
      ['tool-Workflows','.workflow-page'], ['tool-ArchiveLibrary','.library-page'],
      ['tool-FileIntegrity','.integrity-view'], ['nav-Vault','.password-vault'],
      ['nav-History','.history-row'], ['nav-Settings','.settings-view'],
    ]
    for (const [button, selector] of destinations) {
      await page.getByTestId(button).click()
      await expect(page.locator(selector).first()).toBeVisible({timeout:25000})
      await page.evaluate(()=>document.fonts.ready)
      if(button === 'nav-Vault') {
        await page.getByTestId('vault-analytics-trigger').click()
        const analytics = page.getByTestId('vault-analytics-modal')
        await expect(analytics).toBeVisible()
        await expect.poll(()=>analytics.evaluate(el=>el.getAnimations({subtree:true}).filter(a=>a.playState==='running').length)).toBe(0)
        await expect(analytics.locator('.category-fill').first()).not.toHaveCSS('background-image','none')
        await page.screenshot({path:info.outputPath('vault-analytics-idle.png'),animations:'disabled'})
        if (width===920) {
          for (const chart of ['usage-donut','category-fill']) {
            await analytics.locator('.'+chart).first().scrollIntoViewIfNeeded()
            await page.screenshot({path:info.outputPath(chart+'.png'),animations:'disabled'})
          }
        }
        await analytics.locator('header button').click()
        await expect(analytics).toBeHidden()
        const edit = page.locator('.vault-row-actions button').first()
        await edit.focus()
        await expect(edit).toBeInViewport({ratio:1})
        await expect(page.locator('.vault-row-actions').first()).toHaveCSS('opacity','1')
      }
      await page.screenshot({path:info.outputPath(button+'.png'), animations:'disabled'})
      const failures = await page.evaluate(() => {
        const root = document.documentElement
        const errors: string[] = []
        // Compare solid button surfaces against their actual ink, including custom theme accents.
        const luminance = (color: string) => {
          const channels = color.startsWith('#')
            ? [1,3,5].map(i => parseInt(color.slice(i, i + 2), 16))
            : (color.match(/\d+/g) || []).slice(0,3).map(Number)
          return channels.reduce((sum, value, i) => {
            const c = value / 255
            return sum + [0.2126, 0.7152, 0.0722][i] * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
          },0)
        }
        for (const el of document.querySelectorAll('.history-row .result-button.bg-primary, [data-testid="file-manager-open-archive"], .vault-add, .special-workspace-actions .primary-action')) {
          if (!el.clientWidth || el.matches(':disabled')) continue
          const style = getComputedStyle(el)
          const accent = root.style.getPropertyValue('--dynamic-accent')
          const a = luminance(style.color)
          const b = luminance(style.backgroundImage.includes('gradient') ? accent.trim() : style.backgroundColor)
          if ((Math.max(a,b) + 0.05) / (Math.min(a,b) + 0.05) < 4.5) errors.push('low contrast: ' + el.textContent)
        }
        if (root.scrollWidth>innerWidth+1 || root.scrollHeight>innerHeight+1) errors.push('window')
        const tabs = document.querySelector('.app-main .workspace-panel > :is(.settings-tabs,.tools-tabs,.special-compression-mode-switch)')
        if (tabs) {
          const panel = tabs.parentElement!.getBoundingClientRect()
          const row = tabs.getBoundingClientRect()
          if (Math.abs(row.top - panel.top) > 2 || row.width < panel.width - 4) errors.push('tabs must be the first full-width panel row')
          if (innerWidth===1280 && innerHeight===800 && Math.abs(panel.top-122)>2) errors.push('panel alignment')
        }
        const selectors = [
          '.app-sidebar nav', '.sidebar-nav-label', '.tools-tabs', '.tools-tabs button',
          '.app-main','.compact-workspace-header','.special-compression-header','.special-workspace-actions',
          '.tools-stage','.tools-stage > *','.history-row','.history-record-actions .result-toolbar',
          '.manager-header','.manager-actions','.file-pane','.pane-nav','.transfer-bar','.password-vault > header',
          '.vault-row-actions','.password-vault th','.password-vault td:nth-child(2)',
          '.settings-theme-name','.settings-tabs','.settings-scroll','.task-scope-bar',
        ]
        for(const item of document.querySelectorAll(selectors.join(','))) {
          if (item.clientWidth && item.scrollWidth > item.clientWidth+2)
            errors.push(item.classList[0] +' +'+(item.scrollWidth-item.clientWidth))
        }
        for(const target of document.querySelectorAll('.app-main .drop-target')){
          const btn=target.querySelector('.drop-browse')!.getBoundingClientRect()
          const region=target.getBoundingClientRect()
          if(btn.bottom>region.bottom || btn.right>region.right || btn.left<region.left || btn.bottom>innerHeight)
            errors.push('clipped file picker')
        }
        const nav = document.querySelector('.app-sidebar nav')!
        if(nav.scrollHeight > nav.clientHeight+1) errors.push('sidebar scroll')
        const label=document.querySelector('[data-testid="task-summary-label"]')?.getBoundingClientRect()
        const actions=document.querySelector('.progress-summary-actions')?.getBoundingClientRect()
        if(label && actions && label.width && label.right>actions.left && label.top<actions.bottom) errors.push('summary overlaps')
        return [...new Set(errors)]
      })
      expect.soft(failures,button).toEqual([])
      if(button==='nav-History'){
        const first=page.getByTestId('history-record-row').first()
        const more=first.getByRole('button',{name:'更多结果操作'})
        const before=await first.boundingBox()
        await more.click()
        await expect(page.getByRole('menu',{name:'更多结果操作'})).toBeInViewport({ratio:1})
        expect((await first.boundingBox())?.height).toBe(before?.height)
        await page.keyboard.press('Escape')
        await expect(more).toBeFocused()
      }
    }
    await expect(page.locator('.settings-theme-card')).toHaveCount(10)
    for(const choice of await page.locator('.settings-theme-card').all()){
      await choice.click()
      await expect(choice).toHaveAttribute('aria-pressed','true')
      await expect(page.locator('.settings-theme-card[aria-pressed=true]')).toHaveCount(1)
    }
  })
}
