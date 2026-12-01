import { describe, expect, it } from 'vitest'
import { describeMediaFailure } from '../mediaFailure'

describe('特殊压缩失败说明', () => {
  it.each([
    ['Error: VIDEO_ENGINE_MEDIA_FOUNDATION_UNAVAILABLE: mfplat.dll', '启动视频引擎', 'Windows 媒体组件不可用'],
    ['PDF_DESTINATION_SOURCE_UNAVAILABLE: The system cannot find the file specified', '读取源文件', '源文件无法读取或处理'],
    ['VIDEO_DESTINATION_DIRECTORY_NOT_FOUND: D:/out', '准备或写入结果', '输出位置暂不可用'],
    ['PDF_OUTPUT_LARGER_THAN_SOURCE: source=5 output=8', '验证结果', '处理后的 PDF 比原文件大'],
    ['verified output could not be published: disk full (os error 112)', '写入结果', '输出位置空间不足'],
    ['VIDEO_OUTPUT_DIMENSIONS_MISMATCH: expected=640x360 actual=400x300', '验证结果', '生成的文件未通过验证'],
    ['PDF_PUBLISH_TRANSACTION_FAILED: unknown', '写入结果', '未能确认结果写入'],
  ])('解释 %s', (message, stage, title) => {
    expect(describeMediaFailure(message)).toMatchObject({ stage, title })
  })

  it('保留已知阶段和未知错误的通用恢复建议', () => {
    expect(describeMediaFailure('unexpected backend response', 'Encoding')).toMatchObject({ stage: '编码', title: '本项处理未完成' })
    expect(describeMediaFailure('unexpected backend response', undefined, true)).toMatchObject({ stage: '读取源文件', title: '文件分析未完成' })
  })
})
