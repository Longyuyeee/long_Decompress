import { test, expect } from '@playwright/test'

test('ZIPX partial recovery distinguishes the missing member from an unknown total', async ({ page }, info) => {
  await page.setViewportSize({ width: 760, height: 520 })
  await page.addInitScript(() => {
    window.__TAURI_IPC__ = (message: Record<string, any>) => {
      let value: unknown
      if (message.cmd === 'load_app_settings') value = '{}'
      if (message.cmd === 'diagnose_archive') value = {
        actualFormat: 'ZIP', status: 'damaged', fileSize: 18000, encrypted: false,
        splitArchive: false, volumesFound: 1, missingVolumes: [], totalFiles: 0, totalDirectories: 0,
        totalUncompressedSizeKnown: false, integrityTested: false, canRepair: true,
        recoverability: 'local_entries', issues: [], evidence: [],
      }
      if (message.__tauriModule === 'Dialog') value = 'D:/交付/取回首件.zip'
      if (message.cmd === 'repair_zip') {
        const reason = '交付资料.txt: XZ 内容、块校验或索引/尾部无效，或解码内存超过 256 MiB；未扫描后续内容'
        value = {
          outputPath: message.outputPath, recoveredFiles: 1, recoveredDirectories: 0,
          recoveredEntries: ['先读我.txt'], skippedEntries: [reason],
          entryResults: [
            { name: '交付资料.txt', status: 'unknown', reason },
            { name: null, status: 'unknown', reason: '原目录不完整，无法确认是否还有其他文件' },
            { name: '先读我.txt', status: 'recovered', reason: '完整读取并通过内容校验' },
          ],
          verified: true, partial: true, directoryRebuilt: true, outputEncrypted: false,
        }
      }
      ;(window as any)[`_${message.callback}`]?.(value)
    }
  })
  await page.goto('/#/compress')
  await page.waitForSelector('h1')
  await page.evaluate(async () => {
    const path = '/src/stores/app.ts'
    ;(await import(path)).useAppStore().openArchiveForDiagnosis({ path: 'D:/交付/后流损坏.zipx' })
    window.location.hash = '#/integrity'
  })
  await page.getByTestId('start-archive-repair').click()
  const summary = page.getByTestId('repair-result-summary')
  await expect(summary).toContainText('恢复 1 个文件、0 个目录；未恢复 1 个已知文件，另有内容无法确认')
  const queue = page.getByTestId('queue-recovered-archive')
  const unknown = page.getByTestId('recovery-outcome-unknown')
  await expect(unknown.locator('summary span')).toHaveText('1 个文件 · 清单未知')
  for (const [width, height] of [[760, 520], [920, 620]]) {
    await page.setViewportSize({ width, height })
    await queue.scrollIntoViewIfNeeded()
    await expect(queue).toBeInViewport({ ratio: 1 })
    await expect(summary).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('heading', { name: '部分恢复 · 新文件已通过校验' })).toBeInViewport({ ratio: 1 })
    await page.waitForTimeout(400)
    await page.screenshot({ path: info.outputPath(`xz-copy-${width}.png`) })
  }
  await unknown.locator('summary').click()
  await expect(unknown.getByText('交付资料.txt', { exact: true })).toBeVisible()
  await expect(unknown.getByText(/未扫描后续内容/)).toBeVisible()
  await expect(unknown.getByText(/后续内容（文件清单未知）/)).toBeVisible()
  await queue.click()
  await expect(queue).toBeDisabled()
  await expect(page.getByRole('link', { name: '返回解压中心' })).toBeVisible()
})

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
