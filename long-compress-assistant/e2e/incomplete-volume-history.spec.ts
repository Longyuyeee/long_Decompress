import { test, expect } from '@playwright/test'

test('RAR diagnosis offers repair on a copy only when the report allows it', async ({ page }, info) => {
  await page.setViewportSize({ width: 760, height: 520 })
  await page.addInitScript(() => {
    window.__TAURI_IPC__ = (message: Record<string, any>) => {
      let value: unknown
      if (message.cmd === 'load_app_settings') value = '{}'
      if (message.cmd === 'diagnose_archive') {
        const canRepair = !(window as any).__mixedVolumes
        value = {
          actualFormat: 'RAR', status: 'damaged', fileSize: 200718, encrypted: true,
          splitArchive: true, volumesFound: 3, missingVolumes: [], totalFiles: 0, totalDirectories: 0,
          totalUncompressedSizeKnown: false, integrityTested: false, canRepair, evidence: [],
          recoverability: canRepair ? 'rar_repair' : 'none',
          issues: [{ code: 'rar_later_data', title: '归档尚未完整可读', severity: 'warning',
            detail: '[archive-inspection:rar-later-data] RAR 前面的加密头或内容已用该密码成功读取，后续数据未通过校验；请核对同组分卷是否混用、传输是否完整，或后续条目是否使用其他密码。不要重复尝试已经通过的密码。' }],
        }
      }
      ;(window as any)[`_${message.callback}`]?.(value)
    }
  })
  await page.goto('/#/compress')
  await page.waitForSelector('h1')
  const diagnose = (mixed: boolean) => page.evaluate(async mixed => {
    const path = '/src/stores/app.ts'
    ;(window as any).__mixedVolumes = mixed
    ;(await import(path)).useAppStore().openArchiveForDiagnosis({
      path: mixed ? 'D:/混入其他卷.part1.rar' : 'D:/带恢复记录.part1.rar', password: 'fixture',
    })
    window.location.hash = '#/integrity'
  }, mixed)
  await diagnose(false)
  const repair = page.getByTestId('start-archive-repair')
  await expect(repair).toBeVisible()
  await expect(page.getByText(/在副本中使用本机 RAR 工具处理/)).toBeVisible()
  await repair.scrollIntoViewIfNeeded()
  await page.waitForTimeout(400)
  await page.screenshot({ path: info.outputPath('rar-repair.png') })
  await diagnose(true)
  await expect(repair).toHaveCount(0)
  const warning = page.getByText(/不要重复尝试已经通过的密码/)
  await expect(warning).toBeVisible()
  await warning.scrollIntoViewIfNeeded()
  await page.waitForTimeout(400)
  await page.screenshot({ path: info.outputPath('rar-mixed.png') })
})

test('incomplete ZIP volume history explains recovery without a password suggestion', async ({ page }, info) => {
  await page.setViewportSize({ width: 920, height: 620 })
  await page.addInitScript(() => {
    window.__TAURI_IPC__ = (message: Record<string, any>) => {
      let value: unknown
      if (message.cmd === 'load_app_settings') value = '{}'
      if (message.cmd === 'list_task_history_page') value = { records: [(window as any).__volumeRecord], nextCursor: null }
      ;(window as any)[`_${message.callback}`]?.(value)
    }
  })
  await page.goto('/#/compress')
  await page.waitForSelector('h1')
  await page.evaluate(async () => {
    const path = '/src/types/taskHistory.ts'
    const { createTaskHistoryRecord } = await import(path)
    ;(window as any).__volumeRecord = createTaskHistoryRecord({
      id: 'incomplete-volume', name: '资料.zip.001', type: 'decompression', status: 'failed', progress: 0,
      sourceFiles: ['D:/资料.zip.001'], outputPath: 'D:/output', conflicts: [], logs: [],
      error: '[archive-inspection:incomplete] 无法读取完整 ZIP 卷组：Missing ZIP volumes: D:/资料.zip.002',
    })
    // The save command classifies the error before returning persisted history.
    ;(window as any).__volumeRecord.failure = {
      schemaVersion: 1, category: 'incomplete', stage: 'inspection', evidence: 'recorded-marker',
    }
    window.location.hash = '#/history'
  })
  await page.getByTestId('history-record-row').click()
  const reason = page.getByRole('region', { name: '最终失败原因', exact: true })
  await expect(reason).toContainText('卷组不完整或无效 · 归档检测')
  await expect(reason).toContainText('Missing ZIP volumes: D:/资料.zip.002')
  const guidance = page.getByText('卷组不完整或无效：先检查分卷', { exact: true })
  await expect(guidance).toBeVisible()
  await expect(page.getByText(/反复输入密码不能补齐分卷/)).toBeVisible()
  for (const width of [920, 760]) {
    await page.setViewportSize({ width, height: 620 })
    await guidance.scrollIntoViewIfNeeded()
    await page.waitForTimeout(400)
    await page.screenshot({ path: info.outputPath(`incomplete-history-${width}.png`) })
  }
})
