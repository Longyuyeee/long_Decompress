import { test, expect } from '@playwright/test'

test('completion immediately settles progress even during animation', async ({ page }, info) => {
  await page.addInitScript(() => {
    window.__TAURI_IPC__ = (message: Record<string, any>) => {
      ;(window as any)[`_${message.callback}`]?.(message.cmd === 'load_app_settings' ? '{}' : undefined)
    }
  })
  await page.goto('/#/decompress')
  await page.waitForSelector('h1')
  await page.evaluate(async () => {
    const path = '/src/stores/task.ts'
    const store = (await import(path)).useTaskStore()
    store.addTask({ id: 'finishing', name: '真实目录.zip', type: 'compression', sourceFiles: [], outputPath: '' })
    store.updateTaskStatus('finishing', 'compressing')
    store.tasks.find(t => t.id === 'finishing')!.progress = 66
  })
  await expect(page.getByTestId('summary-progress-value')).toHaveText('66%')
  const snapshot = await page.evaluate(async () => {
    const path = '/src/stores/task.ts'
    const vue = '/node_modules/.vite/deps/vue.js'
    const store = (await import(path)).useTaskStore()
    store.updateTaskStatus('finishing', 'completed')
    await (await import(vue)).nextTick()
    return {
      value: document.querySelector('[data-testid="summary-progress-value"]')?.textContent,
      duration: getComputedStyle(document.querySelector('[data-testid="summary-progress-ring"]')!).transitionDuration,
    }
  })
  expect(snapshot).toEqual({ value: '100%', duration: '0s' })
  await expect(page.getByTestId('global-progress-summary')).toHaveAttribute('title', '全部完成')
  for (const width of [920, 760]) {
    await page.setViewportSize({ width, height: 620 })
    await page.screenshot({ path: info.outputPath(`completed-${width}.png`) })
  }
})

test('mixed final outcomes remain visible without a success summary', async ({ page }, info) => {
  await page.addInitScript(() => {
    window.__TAURI_IPC__ = (message: Record<string, any>) => {
      ;(window as any)[`_${message.callback}`]?.(message.cmd === 'load_app_settings' ? '{}' : undefined)
    }
  })
  await page.goto('/#/decompress')
  await page.waitForSelector('h1')
  await page.evaluate(async () => {
    const path = '/src/stores/task.ts'
    const store = (await import(path)).useTaskStore()
    for (const [id, status] of [['done', 'completed'], ['failed', 'failed'], ['cancelled', 'cancelled']]) {
      store.addTask({ id, name: `${id}.zip`, type: 'decompression', sourceFiles: [], outputPath: '' })
      const task = store.tasks.find(t => t.id === id)!
      task.status = status as typeof task.status
      if (status === 'failed') task.error = '压缩包损坏，请重新下载。'
      task.progress = status === 'completed' ? 100 : 0
    }
  })
  const label = page.getByTestId('task-summary-label')
  await expect(label).toHaveText('1 项失败')
  await expect(page.getByTestId('summary-failed-icon')).toBeVisible()
  const summary = page.getByTestId('global-progress-summary')
  const monitor = page.locator('.progress-panel')
  for (const width of [1280, 920, 760]) {
    await page.setViewportSize({ width, height: width === 1280 ? 800 : 620 })
    await expect(label).toBeVisible()
    await expect(page.getByTestId('summary-failed-icon')).toBeVisible()
    await expect(page.getByTestId('global-progress-bar')).toBeVisible()
    await expect(page.getByTestId('global-progress-summary')).toHaveAttribute('title', '1 项失败')
    await page.waitForTimeout(500) // Capture the settled responsive/sidebar transition.
    await page.screenshot({ path: info.outputPath(`summary-${width}.png`) })
    await expect(summary).toHaveAccessibleName('1 项失败')
    await summary.click()
    await expect(monitor.getByText('failed.zip')).toBeVisible()
    await expect(monitor.getByText('压缩包损坏，请重新下载。')).toBeInViewport()
    await expect(monitor).toHaveCSS('opacity', '1')
    await monitor.locator('[data-retry-task-id="failed"]').click({ trial: true })
    await page.screenshot({ path: info.outputPath(`monitor-${width}.png`), animations: 'disabled' })
    await summary.press('Enter')
    await expect(monitor).toBeHidden()
  }
  await page.setViewportSize({ width: 920, height: 620 })
  await page.evaluate(async () => {
    const path = '/src/stores/task.ts'
    const store = (await import(path)).useTaskStore()
    store.tasks.find(t => t.id === 'failed')!.status = 'completed'
  })
  await expect(label).toHaveText('1 项取消')
  await expect(page.getByTestId('summary-cancelled-icon')).toBeVisible()
  await expect(label).toBeVisible()
  await expect(summary).toHaveAccessibleName('1 项取消')
  await page.screenshot({ path: info.outputPath('cancelled-920.png'), animations: 'disabled' })
  await page.setViewportSize({ width: 760, height: 520 })
  await page.evaluate(async () => {
    const path = '/src/stores/app.ts'
    const app = (await import(path)).useAppStore()
    app.language = 'en-US'
    app.settings.uiScale = 150
  })
  await expect(label).toHaveText('1 cancelled')
  await expect(label).toBeInViewport({ ratio: 1 })
  await expect.poll(() => label.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  await summary.press('Space')
  await expect(monitor).toHaveCSS('opacity', '1')
  await monitor.locator('[data-retry-task-id="cancelled"]').click({ trial: true })
  await page.screenshot({ path: info.outputPath('cancelled-en-760.png'), animations: 'disabled' })
})
