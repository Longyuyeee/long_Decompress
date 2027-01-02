import { describe, expect, it } from 'vitest'

it('keeps unsupported EGG methods explicit without guessing damage or passwords',()=>{
  const record={status:'failed' as const,errorMessage:'[archive-inspection:unsupported] EGG AZO 尚不在本版读取范围'}
  expect(describeTaskFailure(record)?.category).toBe('unsupported')
  expect(getTaskRecoveryGuidance(record)?.title).toContain('暂不支持')
  expect(archiveInspectionMessageForDisplay(record.errorMessage)).toBe('EGG AZO 尚不在本版读取范围')
})
import { archiveInspectionMessageForDisplay, createTaskDiagnosticReport, describeTaskFailure, getTaskRecoveryGuidance, taskErrorToastForDisplay } from '../taskFailure'
import { isPasswordRelatedError } from '../index'
import type { TaskHistoryRecord } from '@/types/taskHistory'

it('round6 shows the missing source even when the task only recorded an unknown category', () => {
  const record = { status: 'failed' as const, errorMessage: '压缩失败: 文件不存在: D:/资料/协议.txt' }
  expect(describeTaskFailure(record)?.category).toBe('source-missing')
  expect(getTaskRecoveryGuidance(record)?.steps).toContain('D:/资料/协议.txt')
})

describe('task failure evidence', () => {
  it.each(['damaged', 'ambiguous-data'])('distinguishes ZIP member %s from inspection and password prompts', category => {
    const raw = category === 'damaged' ? 'Invalid checksum' : 'Invalid authentication code, this could be due to an invalid password or errors in the data'
    const message = '[archive-extraction:' + category + '] ZIP 校验失败: ' + raw
    expect(isPasswordRelatedError(message)).toBe(false)
    expect(archiveInspectionMessageForDisplay(message)).toBe('ZIP 校验失败: ' + raw)
    expect(taskErrorToastForDisplay(message)).toContain(category === 'damaged' ? '文件损坏或不完整' : '加密内容校验失败')
    const record = { status:'failed' as const, errorMessage:message, failure:{
      schemaVersion:1 as const, category:'unknown', stage:'Pre-checking', evidence:'observed-stage' as const,
    }}
    expect(describeTaskFailure(record)).toMatchObject({ category, stage:'Extracting', stageLabel:'解压', evidence:'recorded-marker' })
    const changed = message + ': [archive-source:Extracting:source-changed] 来源已变化'
    expect(describeTaskFailure({ ...record, errorMessage:changed })?.category).toBe('source-changed')
    expect(taskErrorToastForDisplay(changed)).toContain('来源已变化')
  })
  it('does not turn an unmarked legacy checksum message into a confirmed ZIP failure', () => {
    expect(describeTaskFailure({status:'failed',errorMessage:'Invalid checksum'}))
      .toMatchObject({category:'unknown',stage:'unknown'})
  })
  it('keeps technical ZIP causes in the record without repeating them after the guidance', () => {
    const errorMessage = '[archive-extraction:damaged] ZIP 内容未通过 CRC 校验。: Invalid checksum'
    expect(archiveInspectionMessageForDisplay(errorMessage)).toBe('ZIP 内容未通过 CRC 校验。')
    expect(describeTaskFailure({status:'failed', errorMessage})?.message).toBe(errorMessage)
    expect(archiveInspectionMessageForDisplay(errorMessage + ': another cause')).toContain('another cause')
    expect(taskErrorToastForDisplay('[archive-inspection:damaged] invalid Zip archive: Could not find EOCD')).toContain('下载完整')
  })
  it('explains a missing ZIP end record without discarding the raw error or other causes', () => {
    const cause = 'invalid Zip archive: Could not find EOCD'
    const errorMessage = '解压失败: 归档检测失败：[archive-inspection:damaged] ZIP 归档结构损坏或不完整，请确认下载完整后重试：' + cause
    expect(archiveInspectionMessageForDisplay(errorMessage)).toBe('未找到 ZIP 目录结束标记，文件可能损坏或下载不完整。请重新获取完整文件。')
    expect(describeTaskFailure({status:'failed', errorMessage})).toMatchObject({category:'damaged', stage:'inspection', message:errorMessage})
    expect(archiveInspectionMessageForDisplay(cause)).toBe(cause)
    expect(archiveInspectionMessageForDisplay(errorMessage + ': [archive-source:Extracting:source-changed] 来源已变化')).toContain('来源已变化')
    expect(archiveInspectionMessageForDisplay('其他记录：' + errorMessage)).toContain('其他记录')
  })
  it('keeps an exact native missing RAR name in the recovery evidence', () => {
    const record = { status: 'failed' as const, errorMessage: '[archive-inspection:missing-volume] 缺少 RAR 分卷：password.part6.rar。请补回同组原卷' }
    expect(describeTaskFailure(record)?.category).toBe('missing-volume')
    expect(describeTaskFailure(record)?.message).toContain('password.part6.rar')
    expect(getTaskRecoveryGuidance(record)?.title).toContain('缺失分卷')
  })
  it('does not route proven-key later RAR data failures back to password guessing', () => {
    const record = { status: 'failed' as const, errorMessage: '[archive-inspection:rar-later-data] RAR 前段已通过密码校验，分卷：资料.part6.rar' }
    expect(describeTaskFailure(record)?.category).toBe('rar-later-data')
    expect(getTaskRecoveryGuidance(record)?.title).toContain('核对原始卷组')
    expect(getTaskRecoveryGuidance(record)?.steps.join(' ')).toContain('不能证明后续条目使用相同密码')
    expect(archiveInspectionMessageForDisplay(record.errorMessage)).not.toContain('[archive-inspection:')
  })
  it('keeps password encoding failures distinct from damage and password guessing', () => {
    const record = { status: 'failed' as const, errorMessage: '[archive-inspection:password-encoding] 无法无损编码' }
    expect(describeTaskFailure(record)?.category).toBe('password-encoding')
    expect(getTaskRecoveryGuidance(record)?.steps.join(' ')).toContain('不代表文件损坏')
  })
  it.each([
    ['[archive-inspection:incomplete] 缺少分卷：资料.z02', '缺少分卷：资料.z02'],
    ['最终失败原因：[archive-inspection:damaged] CRC 校验未通过', '最终失败原因：CRC 校验未通过'],
    ['[archive-inspection:future-code] 不支持此方法', '不支持此方法'],
    ['provided password is incorrect', 'provided password is incorrect'],
    ['文件 [01] 读取失败', '文件 [01] 读取失败'],
    ['[archive-inspection:incomplete]', '归档检测未通过，未提供具体原因。'],
    ['', ''],
  ])('only removes inspection routing markers from display text: %s', (original, readable) => {
    expect(archiveInspectionMessageForDisplay(original)).toBe(readable)
  })
  it('exports retry provenance without leaking legacy plaintext passwords or mutating the record', () => {
    const record: TaskHistoryRecord = {
      id: 'new-task', retryOfTaskId: 'old-task', name: 'a.zip', taskType: 'decompression', workloadKind: 'archive', status: 'failed',
      sourcePaths: ['C:/a.zip'], outputPath: 'C:/out', completedAt: '2026-10-10T00:00:00Z', durationMs: 0, processedBytes: 0, totalBytes: 0,
      errorMessage: '密码「secret-error」', logs: [{ timestamp: 'now', severity: 'info', message: '使用密码「secret-log」' }],
    }
    const before = JSON.stringify(record)
    const report = createTaskDiagnosticReport(record, '1.3.6')
    expect(report).not.toContain('secret-error')
    expect(report).not.toContain('secret-log')
    expect(JSON.parse(report).task.retryOfTaskId).toBe('old-task')
    expect(JSON.stringify(record)).toBe(before)
  })
  it.each([
    ['damaged', 'inspection', '重新获取完整文件'],
    ['missing-volume', 'inspection', '不猜测缺失分卷名称'],
    ['permission', 'inspection', '来源读取'],
    ['permission', 'Publishing', '输出目录'],
    ['permission', 'Extracting', '无法仅凭阶段确定'],
    ['output-conflict', 'Publishing', '不要覆盖'],
    ['unknown', 'unknown', '导出诊断报告'],
  ])('失败分类 %s / %s 给出有依据的下一步', (category, stage, expected) => {
    const record = { status: 'failed' as const, errorMessage: '原始错误保持不变', failure: {
      schemaVersion: 1 as const, category, stage, evidence: 'recorded-marker' as const,
    } }
    const before = JSON.stringify(record)
    expect(getTaskRecoveryGuidance(record)?.steps.join(' ')).toContain(expected)
    expect(JSON.stringify(record)).toBe(before)
  })
  it('仅观测到发布阶段不能把权限错误断定为输出权限', () => {
    expect(getTaskRecoveryGuidance({ status: 'failed', failure: {
      schemaVersion: 1, category: 'permission', stage: 'Publishing', evidence: 'observed-stage',
    } })?.steps.join(' ')).toContain('无法仅凭阶段确定')
  })
  it('旧记录和未来分类给出未知指引，不从自然语言猜测损坏', () => {
    for (const errorMessage of ['文件损坏', '[archive-inspection:future-code]']) {
      expect(getTaskRecoveryGuidance({ status: 'failed', errorMessage })?.title).toContain('原因尚未确定')
    }
    expect(getTaskRecoveryGuidance({ status: 'failed', errorMessage: '[archive-inspection:damaged]' })?.title).toContain('损坏')
  })
  it('reserves rollback-specific guidance for confirmed rollback failures', () => {
    const failure = { schemaVersion: 1 as const, category: 'rollback-incomplete', stage: 'Publishing', evidence: 'recorded-marker' as const }
    expect(getTaskRecoveryGuidance({ status: 'failed', failure })?.steps.join(' ')).toContain('旧记录缺少恢复路径时不要猜测目录')
    expect(getTaskRecoveryGuidance({ status: 'completed', failure })).toBeNull()
    expect(getTaskRecoveryGuidance({ status: 'failed', errorMessage: '回滚失败' })?.title).toContain('原因尚未确定')
    expect(getTaskRecoveryGuidance({ status: 'failed', errorMessage: '[archive-output:Publishing:rollback-incomplete]' })).not.toBeNull()
  })
  it.each(['output-conflict', 'publication-failed', 'rollback-incomplete'] as const)('describes confirmed %s without guessing corruption', category => {
    expect(describeTaskFailure({ status: 'failed', errorMessage: `[archive-output:Publishing:${category}] detail` }))
      .toMatchObject({ category, stage: 'Publishing', evidence: 'recorded-marker' })
    expect(describeTaskFailure({ status: 'completed', errorMessage: `[archive-output:Publishing:${category}]` })).toBeNull()
  })
  it('identifies output verification without claiming the archive is damaged', () => {
    expect(describeTaskFailure({ status: 'failed', errorMessage: '[archive-output:Verifying:verification-failed] engine unavailable' }))
      .toMatchObject({ category: 'verification-failed', stage: 'Verifying', evidence: 'recorded-marker' })
    expect(describeTaskFailure({ status: 'failed', failure: {
      schemaVersion: 1, category: 'verification-failed', stage: 'Verifying', evidence: 'recorded-marker',
    } })?.categoryLabel).toBe('压缩包校验失败')
    expect(describeTaskFailure({ status: 'cancelled', errorMessage: '[archive-output:Verifying:verification-failed]' })).toBeNull()
  })
  it.each(['source-missing', 'source-unavailable', 'source-invalid'])('preserves %s across both confirmed stages', category => {
    for (const stage of ['Pre-checking', 'Extracting']) {
      expect(describeTaskFailure({ status: 'failed', errorMessage: `[archive-source:${stage}:${category}] detail` }))
        .toMatchObject({ category, stage, evidence: 'recorded-marker' })
    }
  })
  it.each(['Pre-checking', 'Extracting'])('describes confirmed source changes during %s', stage => {
    expect(describeTaskFailure({ status: 'failed', errorMessage: `[archive-source:${stage}:source-changed] source changed` }))
      .toMatchObject({ category: 'source-changed', categoryLabel: '源文件已变化', stage, evidence: 'recorded-marker' })
    expect(describeTaskFailure({ status: 'failed', errorMessage: 'source changed', failure: {
      schemaVersion: 1, category: 'source-changed', stage, evidence: 'recorded-marker',
    } })?.stageLabel).not.toContain('最后观测')
  })
  it('does not infer a source-change stage from legacy text or unsupported markers', () => {
    for (const errorMessage of ['源压缩包仍在写入', '[archive-source:Publishing:source-changed]']) {
      expect(describeTaskFailure({ status: 'failed', errorMessage })).toMatchObject({ category: 'unknown', stage: 'unknown' })
    }
  })
  it('uses persisted stage and category without reparsing the message', () => {
    expect(describeTaskFailure({ status: 'failed', errorMessage: 'engine details', failure: {
      schemaVersion: 1, category: 'timeout', stage: 'inspection', evidence: 'recorded-marker',
    } })).toMatchObject({ category: 'timeout', stage: 'inspection' })
    expect(describeTaskFailure({ status: 'failed', errorMessage: 'output error', failure: {
      schemaVersion: 1, category: 'unknown', stage: 'Publishing', evidence: 'observed-stage',
    } })?.stageLabel).toBe('发布输出（最后观测阶段）')
  })
  it.each(['damaged', 'missing-volume', 'incomplete', 'permission', 'timeout', 'engine-unavailable', 'engine-start', 'io', 'ambiguous-data'])('uses recorded %s classification', category => {
    expect(describeTaskFailure({ status: 'failed', errorMessage: `归档检测失败：[archive-inspection:${category}] raw detail` }))
      .toMatchObject({ category, stage: 'inspection', evidence: 'recorded-marker' })
  })
  it('keeps absent, legacy and future categories unknown', () => {
    expect(describeTaskFailure({ status: 'failed' })).toMatchObject({ category: 'unknown', stage: 'unknown', message: '原记录未保存具体失败原因' })
    expect(describeTaskFailure({ status: 'failed', errorMessage: '数据错误' })).toMatchObject({ category: 'unknown', stage: 'unknown' })
    expect(describeTaskFailure({ status: 'failed', errorMessage: '[archive-inspection:future-code] detail' })).toMatchObject({ category: 'unknown', stage: 'inspection' })
    expect(describeTaskFailure({ status: 'completed', errorMessage: '[archive-inspection:damaged]' })).toBeNull()
  })
})

it('keeps dictionary requirements separate from password and repair actions', () => {
  const record = { status: 'failed' as const, errorMessage: '[archive-inspection:zstd-dictionary] ZIP 需要外部字典。' }
  expect(describeTaskFailure(record)?.category).toBe('zstd-dictionary')
  expect(getTaskRecoveryGuidance(record)?.steps[0]).toContain('原字典')
  expect(archiveInspectionMessageForDisplay(record.errorMessage)).toBe('ZIP 需要外部字典。')
  expect(describeTaskFailure({ ...record, errorMessage: '[archive-inspection:damaged] 订单字典.zip 已损坏' })?.category).toBe('damaged')
})
