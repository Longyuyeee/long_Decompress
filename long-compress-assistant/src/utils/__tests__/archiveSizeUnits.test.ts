import { describe, it, expect } from 'vitest'
import { conversionSizeError, splitSizeBytes, standardSizeError } from '../archiveSizeUnits'
import { workflowCompressionOptions } from '../workflow'
import type { CompressionOptions } from '@/stores/compression'

describe.each(['zip', 'zipx'])('%s standard volumes', format => {
  const settings = { format, splitArchive: true, zipSplitMode: 'standard', splitSize: '4096', level: 6 } as CompressionOptions
  it('checks the actual byte boundaries in conversion, preserving zero for unsplit archives', () => {
    for (const bytes of [0, 65536, 4294967295]) {
      expect(conversionSizeError({ ...settings, splitMiB: bytes / 1048576 })).toBe('')
    }
    for (const bytes of [65535, 65536.5, 4294967296]) {
      expect(conversionSizeError({ ...settings, splitMiB: bytes / 1048576 })).toContain('4 GiB')
    }
  })
  it('blocks invalid whole MiB before workflow execution without changing numeric or 7Z', () => {
    for (const splitSize of ['', '0', '2.5', '4096', 'NaN']) {
      expect(() => workflowCompressionOptions({ ...settings, splitSize }, '')).toThrow('4095')
    }
    expect(workflowCompressionOptions({ ...settings, splitSize: '4095' }, '').split_size).toBe(4293918720)
    expect(standardSizeError({ ...settings, splitArchive: false })).toBe('')
    expect(standardSizeError({ ...settings, format: '7z' })).toBe('')
    expect(workflowCompressionOptions({ ...settings, zipSplitMode: 'numeric' }, '').split_size).toBe(4294967296)
  })
})

describe('compression split size IPC units', () => {
  it.each([1, 128, 1024])('converts %i MiB without changing stored settings', size => {
    expect(splitSizeBytes(true, String(size))).toBe(size * 1024 * 1024)
    expect(splitSizeBytes(true, size)).toBe(size * 1024 * 1024)
  })
  it('sends no split size when disabled', () => {
    expect(splitSizeBytes(false, '128')).toBeNull()
  })
})
