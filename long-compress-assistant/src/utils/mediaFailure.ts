const stages: Record<string, string> = {
  'Pre-checking': '准备输出',
  Probing: '读取源文件',
  Encoding: '编码',
  'still-encoding': '编码',
  Transforming: '处理 PDF',
  Validating: '验证结果',
  Verifying: '验证结果',
  Publishing: '写入结果',
  Finalizing: '写入结果',
}
export const VIDEO_STREAM_CONFIRMATION_REQUIRED = 'VIDEO_COMPRESSION_STREAM_CHANGES_CONFIRMATION_REQUIRED'

export function describeMediaFailure(message: string, stage?: string, inspecting = false) {
  const code = message.replace(/^Error:\s*/, '').match(/^([A-Z][A-Z0-9_]+)(?:[:\s]|$)/)?.[1] || ''
  const preparation = inspecting ? '读取源文件' : stages[stage || ''] || '执行中'
  if (code === VIDEO_STREAM_CONFIRMATION_REQUIRED) {
    return { stage: '读取源文件', title: '视频的流变化需要重新确认', advice: '请重新分析这一个视频，再核对新的音轨、字幕和画面变化后开始。' }
  }
  if (/^VIDEO_ENGINE_MEDIA_FOUNDATION_UNAVAILABLE$/.test(code)) {
    return { stage: '启动视频引擎', title: 'Windows 媒体组件不可用', advice: '请在 Windows 中启用媒体功能。Windows N 版需要安装 Media Feature Pack。' }
  }
  if (/^(?:PDF|VIDEO)_ENGINE_|^(?:PDF_ANALYSIS|VIDEO_ENCODING|VIDEO_PROBE)_LAUNCH_FAILED$/.test(code)) {
    return { stage: '启动处理引擎', title: '处理引擎未能启动', advice: '检查应用的运行组件是否完整。仍然失败时，可复制下方的原始错误用于排查。' }
  }
  if (code === 'PDF_OUTPUT_LARGER_THAN_SOURCE') {
    return { stage: '验证结果', title: '处理后的 PDF 比原文件大', advice: '可以解除锁定后换一种处理模式，或者主动勾选允许输出比原文件大，再开始处理。' }
  }
  if (/_SOURCE_(?:MISSING|NOT_FILE|EMPTY|NAME_INVALID|CHANGED|UNAVAILABLE|METADATA_FAILED)$/.test(code)
    || /无法解码|unsupported or invalid image input|animated images are not supported/i.test(message)) {
    return { stage: '读取源文件', title: '源文件无法读取或处理', advice: '确认文件仍在原位置并能正常打开。文件损坏或格式不受支持时，请换一份有效的源文件。' }
  }
  if (/\[archive-io:disk-full\]|disk full|not enough (?:free )?space|no space left|空间不足|磁盘已满|os error 112\b/i.test(message)) {
    return { stage: '写入结果', title: '输出位置空间不足', advice: '释放目标磁盘空间或选择另一个目录，再重试这一个文件。' }
  }
  if (/DIRECTORY_(?:UNAVAILABLE|INVALID|NOT_FOUND)|DESTINATION_(?:EXISTS|INVALID|RENAME_LIMIT)|TARGET_APPEARED|OUTPUT_LOCKED/.test(code)
    || /image output directory is missing|destination already exists|unable to reserve a unique image destination/i.test(message)) {
    return { stage: '准备或写入结果', title: '输出位置暂不可用', advice: '请换一个存在且可写的目录。如果同名文件正在使用，也可以先关闭占用它的程序。' }
  }
  if (/permission denied|access is denied|sharing violation|被占用|拒绝访问|\[archive-io:(?:permission|target-busy)\]/i.test(message)) {
    return { stage: preparation, title: '文件无法访问', advice: '检查源文件和输出目录的访问权限，关闭占用文件的程序后再试。' }
  }
  if (/^(?:PDF|VIDEO)_OUTPUT_/.test(code) || /encoded output verification failed/i.test(message)) {
    return { stage: '验证结果', title: '生成的文件未通过验证', advice: '检查源文件是否能正常打开，可以调整处理配置后再试。' }
  }
  if (/^PDF_PUBLISH_|^VIDEO_PUBLISH_|verified output could not be published/i.test(code || message)) {
    return { stage: '写入结果', title: '未能确认结果写入', advice: '先检查目标目录里是否已有输出，再选择新的目录重试。' }
  }
  if (/^PDF_TRANSFORM_|^VIDEO_ENCODING_|image encoder failed/i.test(code || message)) {
    return { stage: preparation === '执行中' ? '压缩处理' : preparation, title: '文件处理未完成', advice: '尝试调整压缩配置。若同一个文件始终失败，请查看下方的原始错误。' }
  }
  return { stage: preparation, title: inspecting ? '文件分析未完成' : '本项处理未完成', advice: '检查文件和输出位置后再试。下方保留了原始错误，便于进一步排查。' }
}
