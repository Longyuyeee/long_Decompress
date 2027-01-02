export type WorkloadKind = 'archive' | 'image' | 'video' | 'pdf'

export type ImageMetricFormat = 'jpeg' | 'png' | 'webp'

export interface ImageFileMetricsV1 {
  format: ImageMetricFormat
  /** Encoded pixel matrix before applying EXIF orientation. */
  encodedWidth: number
  encodedHeight: number
  /** Orientation-applied dimensions shown to the user. */
  visibleWidth: number
  visibleHeight: number
  orientation: number
  frameCount: number
  hasAlpha: boolean
}

export interface VerifiedImageFileFacts extends ImageFileMetricsV1 {
  encodedBytes: number
}

export interface ImageMediaMetricsV1 {
  input: ImageFileMetricsV1
  output: ImageFileMetricsV1
}

export interface MediaMetricsV1 {
  /** Orientation-applied dimensions shown to the user, not the encoded pixel matrix. */
  width?: number
  height?: number
  frameCount?: number
  durationMs?: number
  pageCount?: number
  videoCodec?: string
  audioCodec?: string
  container?: string
  hasAlpha?: boolean
  /** Verified input/output image facts. Optional for pre-B04 history compatibility. */
  image?: ImageMediaMetricsV1
}

/**
 * Versioned, measured task metrics shared by the live queue and persisted history.
 * Values must come from the processing engine or the published output on disk.
 */
export interface DeliveryCounts {
  written: number
  renamed: number
  overwritten: number
  skipped: number
}

export function deliverySummary(counts?: DeliveryCounts, english = false) {
  if (!counts) return ''
  const { written, renamed, overwritten, skipped } = counts
  if (!renamed && !overwritten && !skipped) return ''
  const parts = [written ? (english ? `Written: ${written}` : `写入 ${written} 项`) : (english ? 'No files written' : '未写入文件')]
  if (renamed) parts.push(english ? `Renamed: ${renamed}` : `改名 ${renamed} 项`)
  if (overwritten) parts.push(english ? `Replaced: ${overwritten}` : `覆盖 ${overwritten} 项`)
  if (skipped) parts.push(english ? `Skipped: ${skipped}` : `跳过 ${skipped} 项`)
  return parts.join(' · ')
}

export interface TaskMetricsV1 {
  delivery?: DeliveryCounts
  schemaVersion: 1
  inputBytes: number
  outputBytes: number
  savingsRatio: number
  media?: MediaMetricsV1
}

export type TaskMetrics = TaskMetricsV1

export const createImageMediaMetricsV1 = (
  input: ImageFileMetricsV1,
  output: ImageFileMetricsV1,
): MediaMetricsV1 => ({
  image: {
    input: { ...input },
    output: { ...output },
  },
})

const normalizeMeasuredBytes = (value: number): number => {
  if (!Number.isFinite(value) || value <= 0) return 0
  return Math.min(Number.MAX_SAFE_INTEGER, Math.round(value))
}

export const createMeasuredTaskMetricsV1 = (
  inputBytes: number,
  outputBytes: number,
  media?: MediaMetricsV1,
): TaskMetricsV1 => {
  const input = normalizeMeasuredBytes(inputBytes)
  const output = normalizeMeasuredBytes(outputBytes)
  return {
    schemaVersion: 1,
    inputBytes: input,
    outputBytes: output,
    savingsRatio: input > 0 ? (input - output) / input : 0,
    ...(media ? { media } : {}),
  }
}

export const createVerifiedImageTaskMetricsV1 = (
  input: VerifiedImageFileFacts,
  output: VerifiedImageFileFacts,
): TaskMetricsV1 => {
  const { encodedBytes: inputBytes, ...inputFacts } = input
  const { encodedBytes: outputBytes, ...outputFacts } = output
  return createMeasuredTaskMetricsV1(
    inputBytes,
    outputBytes,
    createImageMediaMetricsV1(inputFacts, outputFacts),
  )
}
