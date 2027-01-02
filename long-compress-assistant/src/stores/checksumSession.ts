import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { ChecksumCalculationEntry, ChecksumVerificationReport } from '@/types/checksum'

// Keep only the current report across route changes. Never persist paths or hashes.
export const useChecksumSession = defineStore('checksumSession', () => {
  const stagedManifests = ref<string[]>([])
  const stagedPath = ref('')
  const report = ref<ChecksumVerificationReport | null>(null)
  const selected = ref<number[]>([])
  const expanded = ref<number[]>([])
  const filter = ref<'all' | 'matched' | 'problems' | 'unchecked' | 'selected'>('all')
  const resultPage = ref(1)
  const error = ref('')
  const selectedFiles = ref<string[]>([])
  const selectedAlgorithm = ref<'crc32' | 'md5' | 'sha256'>('sha256')
  const checksumResults = ref<ChecksumCalculationEntry[]>([])
  const sourceLabel = ref('')
  const calculatedAt = ref('')
  const lastMode = ref<'calculate' | 'verify' | 'archive'>()
  return { selectedFiles, selectedAlgorithm, checksumResults, sourceLabel, calculatedAt, lastMode,
    stagedManifests, stagedPath, report, selected, expanded, filter, resultPage, error }
})
