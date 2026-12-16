import { invoke } from '@tauri-apps/api/tauri'
import { ref } from 'vue'

export interface Review {
  revision: string
  rows: { index: number; name: string; status: 'new' | 'conflict' | 'duplicate' | 'invalid' }[]
  imported: number
}

export function reviewBackup(path: string, password: string, review?: Review, selection?: number[]) {
  return invoke<Review>('review_password_backup', {
    filePath: path, password: password || null, revision: review?.revision ?? null, selection: selection ?? null,
  })
}

export async function writeBackup(filePath: string, password: string) {
  const ok = await invoke<boolean>('export_passwords_command', {
    filePath, exportPassword: password || null, encrypt: !!password,
    includePasswords: true, includeMetadata: true, format: 'Json',
  })
  if (!ok) throw Error('备份失败')
}

export const backupFolder = ref('')
export const backupStatus = ref('')
let sessionKey = ''
export function stopBackup() {
  sessionKey = ''
  backupFolder.value = ''
  backupStatus.value = ''
}

async function snapshot(folder: string, password: string) {
  if (!password || !folder) throw Error('请选择备份目录并填写口令')
  const name = 'Long-' + new Date().toISOString().replace(/[:.]/g, '-') + '-' + crypto.randomUUID().slice(0, 8)
  await writeBackup(folder.replace(/[\\/]$/, '') + '/' + name + '.json', password)
}

export async function activateBackup(folder: string, password: string) {
  await snapshot(folder, password)
  sessionKey = password
  backupFolder.value = folder
  backupStatus.value = '已完成首次备份'
}

let pending: Promise<void> | undefined
// One protected copy before a user operation, also for concurrent bulk deletion.
export async function backupBeforeChange() {
  const folder = backupFolder.value
  if (!folder) return
  pending ??= snapshot(folder, sessionKey).then(() => {
    if (folder === backupFolder.value) backupStatus.value = '上次备份 ' + new Date().toLocaleTimeString()
  }).catch(() => {
    backupStatus.value = '备份失败，操作已暂停。请检查目录或关闭自动备份。'
    throw Error(backupStatus.value)
  }).finally(() => { pending = undefined })
  await pending
}
