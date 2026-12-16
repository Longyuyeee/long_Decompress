import { expect, test } from '@playwright/test'

test.use({ viewport: { width: 760, height: 520 } })

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.__TAURI_IPC__ = (message: Record<string, any>) => {
      const replies: Record<string, unknown> = {
        load_app_settings: '{}',
        library_sources: [],
        library_organization: { sources: [], searches: [] },
        library_search: { items: [], total: 0, page: 1 },
        list_task_history_page: { records: [], nextCursor: null },
      }
      const reply = message.message?.cmd === 'getAppVersion' ? '1.9.1' : replies[message.cmd]
      ;(window as any)[`_${message.callback}`]?.(reply)
    }
  })
  await page.goto('/#/decompress', { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => Boolean(window.__LONG_DECOMPRESS_DESKTOP_E2E__))
  await page.evaluate(() => { document.documentElement.style.fontSize = '125%' })
})

for (const kind of ['decompression', 'compression'] as const) {
  test(`${kind}: all destinations fit and the log shortcut reaches the running task`, async ({ page }, info) => {
    await page.evaluate(type => window.__LONG_DECOMPRESS_DESKTOP_E2E__!.seedResponsiveWorkspace(type, 'running', true), kind)
    await page.getByTestId(kind === 'compression' ? 'nav-Compress' : 'nav-Decompress').click()
    const nav = page.locator('.app-sidebar nav')
    await expect(nav.locator('button')).toHaveCount(8)
    expect(await nav.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1)
    for (const label of await nav.locator('.sidebar-nav-label').all()) {
      await expect(label).toBeInViewport({ ratio: 1 })
      expect(await label.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    }
    await expect(page.getByTestId('task-scope-bar')).toBeVisible()
    const filterRows = await page.getByTestId('task-scope-bar').locator('button').evaluateAll(
      buttons => new Set(buttons.map(button => Math.round(button.getBoundingClientRect().top))).size)
    expect(filterRows).toBe(1)
    if (kind === 'decompression') {
      const options = page.getByText('输出选项', { exact: true })
      await options.click()
      await expect(page.getByTestId('global-subfolder')).toBeInViewport({ ratio: 1 })
      await expect(page.getByTestId('global-recycle-source-switch')).toBeInViewport({ ratio: 1 })
      const footer = page.locator('.output-toolbar')
      expect(await footer.evaluate(el => el.getBoundingClientRect().height)).toBeLessThan(65)
      await page.keyboard.press('Escape')
      await expect(options).toBeFocused()
      await expect(page.getByTestId('global-subfolder')).toBeHidden()
    }
    const link = page.getByRole('button', { name: '查看日志', exact: true })
    await link.scrollIntoViewIfNeeded()
    await page.screenshot({ path: info.outputPath('compact-task.png'), animations: 'disabled' })
    await link.focus()
    await link.press('Enter')
    const log = page.getByTestId(`${kind}-log-viewport`)
    await expect(log).toBeFocused()
    await expect(log).toBeInViewport({ ratio: .45 })
    await page.screenshot({ path: info.outputPath('compact-running.png') })
    const track = page.getByTestId('task-execution-overview').locator('.execution-progress-track > div')
    const flowName = () => track.evaluate(el => getComputedStyle(el, '::after').animationName)
    expect(await flowName()).toContain('activity-flow')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    expect(await flowName()).toBe('none')
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.evaluate(() => document.documentElement.classList.add('reduce-motion'))
    expect(await flowName()).toBe('none')
    expect(await track.evaluate(el => (el as HTMLElement).style.width)).toBe('46%')
  })
}

test('library offers import immediately and history keeps secondary filters in its disclosure', async ({ page }, info) => {
  await page.getByTestId('nav-ToolsCenter').click()
  await page.getByTestId('tool-ArchiveLibrary').click()
  const welcome = page.getByTestId('library-welcome')
  await expect(welcome.getByTestId('library-add-files')).toBeInViewport({ ratio: 1 })
  await expect(welcome.getByTestId('library-scan-folder')).toBeInViewport({ ratio: 1 })
  await expect(page.getByTestId('library-query')).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('library-empty.png'), animations: 'disabled' })
  await page.getByTestId('nav-History').click()
  const type = page.getByTestId('history-type-filter')
  const more = page.locator('summary').filter({ hasText: '更多筛选' })
  await expect(type).toBeHidden()
  await more.click()
  await type.selectOption('decompression')
  await expect(more).toContainText('1')
  await expect(type).toBeInViewport({ ratio: 1 })
  await expect(page.getByTestId('history-empty')).toBeVisible()
  await page.screenshot({ path: info.outputPath('history-filters.png'), animations: 'disabled' })
  await page.getByTestId('history-search').click()
  await expect(type).toBeHidden()
  await expect(page.getByTestId('history-reset-filters')).toBeVisible()
  await page.getByTestId('history-reset-filters').click()
  await expect(type).toHaveValue('all')
})
