import { expect, test } from '@playwright/test'

for (const [width, height, font] of [[760, 520, 125], [920, 620, 100]]) {
  test('订单解压失败后只给原包选择字典 ' + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height })
    await page.addInitScript(() => {
      window.__TAURI_IPC__ = (message: Record<string, any>) => {
        const replies: Record<string, unknown> = {
          load_app_settings: '{}', library_sources: [], list_task_history_page: { records: [], nextCursor: null },
          get_file_info: { name: '订单.zip', is_dir: message.path === 'D:/已解压', size: 1318 },
          detect_split_archive: null, preview_extraction_output: 'D:/已解压/订单', inspect_extraction_destination: 'occupied',
        }
        ;(window as any)['_' + message.callback]?.(message.message?.cmd === 'getAppVersion' ? '1.10.6' : replies[message.cmd])
      }
    })
    await page.goto('/#/decompress', { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => Boolean(window.__LONG_DECOMPRESS_DESKTOP_E2E__))
    const file = 'D:/收件箱/订单.zip'
    const dict = 'D:/收件箱/' + '物流中心发货记录'.repeat(6) + '.dict'
    await page.evaluate(async ({ file, dict, font }) => {
      document.documentElement.style.fontSize = font + '%'
      const stores = '/src/stores/'
      const tasks = (await import(stores + 'task.ts')).useTaskStore()
      const batch = (await import(stores + 'decompressionBatch.ts')).useDecompressionBatchStore()
      const id = tasks.addTask({ id: 'order', name: '订单.zip', sourceFiles: [file], outputPath: 'D:/已解压',
        type: 'decompression', format: 'zip' })
      batch.begin([id])
      tasks.failTask(id, '[archive-inspection:zstd-dictionary] ZIP 中的 Zstandard 数据需要匹配的外部字典。')
      await tasks.waitForHistoryPersistence(id)
      window.__LONG_DECOMPRESS_DESKTOP_E2E__!.queueDesktopDialogSelections([dict, dict])
    }, { file, dict, font })
    await expect(page.getByTestId('retry-batch-failures')).toBeVisible()
    await page.getByTestId('event-center-open').click()
    await page.getByTestId('event-retry-extractions').click()
    const modal = page.getByTestId('failed-extraction-retry')
    const choose = modal.getByTestId('retry-dictionary')
    await expect(choose).toBeVisible()
    await expect(modal.getByTestId('retry-password')).toHaveCount(0)
    const create = page.getByTestId('create-retry-drafts')
    await create.click()
    await expect(modal.getByRole('alert')).toContainText('请先选择')
    await choose.click()
    await expect(choose).toContainText('更换字典')
    await modal.getByTestId('retry-source').fill('D:/下载/另一个.zip')
    await expect(choose).toHaveCount(0)
    await modal.getByTestId('retry-source').fill(file)
    await expect(choose).toContainText('选择字典')
    await choose.click()
    await expect(modal.getByTitle(dict)).toBeVisible()
    await expect(modal.getByTitle(dict)).toHaveText(/….*\.dict$/)
    await choose.scrollIntoViewIfNeeded()
    await expect(create).toBeInViewport({ ratio: 1 })
    expect(await modal.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    await page.screenshot({ path: info.outputPath('dict-' + width + '.png'), animations: 'disabled' })
    await create.click()
    await expect(modal.getByText(/已创建新任务/)).toBeVisible()
    const result = await page.evaluate(async () => {
      const path = '/src/stores/task.ts'
      const tasks = (await import(path)).useTaskStore().tasks
      return [tasks[0].status, tasks[1].status, tasks[1].zstdDictionaryPath, tasks[1].retryOfTaskId, JSON.stringify(localStorage)]
    })
    expect(result.slice(0, 4)).toEqual(['failed', 'pending', dict, 'order'])
    expect(result[4]).not.toContain('物流中心')
    await page.getByRole('button', { name: '返回队列确认并启动' }).click()
    const pending = page.getByTestId('task-row')
    await expect(pending).toHaveCount(1)
    await pending.locator('.task-expand-action').click()
    const summary = page.getByTestId('task-zstd-dictionary')
    await expect(summary).toContainText('.dict')
    await expect(page.getByTestId('task-recycle-source-switch')).toHaveCount(0)
    await expect(page.getByTestId('task-zip-password-encoding')).toHaveCount(0)
    await expect(page.getByTestId('extraction-output-path')).toContainText('订单')
    const hint = page.getByRole('button', { name: '解压目录说明' })
    await hint.click()
    await expect(page.getByRole('note', { name: '解压目录说明' })).toContainText('自动重命名')
    await page.keyboard.press('Escape')
    await summary.scrollIntoViewIfNeeded()
    await page.screenshot({ path: info.outputPath('queued-' + width + '.png'), animations: 'disabled' })
  })
}
