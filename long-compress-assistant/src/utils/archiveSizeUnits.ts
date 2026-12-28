// Settings, profiles and retry drafts store MiB; compression IPC expects bytes.
export const splitSizeBytes = (enabled: boolean, sizeMiB: string | number): number | null =>
  enabled ? Number(sizeMiB) * 1024 * 1024 : null

interface VolumeSettings {
  format: string
  zipSplitMode?: string
  splitSize?: string | number | null
  splitArchive?: boolean
}

export const standardZip = (s: VolumeSettings) =>
  (s.format === 'zip' || s.format === 'zipx') && s.zipSplitMode === 'standard'

// The standard writer accepts 64 KiB up to (but excluding) 4 GiB.
// The compression panel stores whole MiB. Conversion also accepts fractional MiB.
export function standardSizeError(s: VolumeSettings, english = false, fractional = false) {
  if (!s.splitArchive || !standardZip(s)) return ''
  const size = Number(s.splitSize)
  const bytes = size * 1048576
  if (Number.isSafeInteger(bytes) && bytes >= 65536 && bytes < 4294967296 &&
      (fractional || Number.isInteger(size))) return ''
  const format = s.format.toUpperCase()
  if (fractional) return english
    ? `Standard ${format} volumes must be at least 64 KiB and smaller than 4 GiB.`
    : `标准 ${format} 每卷大小需要在 64 KiB 至 4 GiB（不含）之间`
  return english
    ? `Standard ${format} requires a whole number from 1 to 4095 MiB per volume.`
    : `标准 ${format} 每卷请填写 1–4095 MiB 的整数。`
}

export const conversionSizeError = (s: VolumeSettings & { splitMiB: number }, english = false) =>
  standardSizeError({ ...s, splitArchive: s.splitMiB !== 0, splitSize: s.splitMiB }, english, true)
