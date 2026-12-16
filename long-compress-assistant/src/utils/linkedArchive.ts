import { invoke } from '@tauri-apps/api/tauri'
import { detectArchiveGroup } from './archiveSource'

const key = 'archive-vault-links-v1'
function readLinks(): Map<string, string> {
  const rows = JSON.parse(localStorage.getItem(key) || '[]')
  if (!Array.isArray(rows) || rows.some(row => !Array.isArray(row) ||
    row.length !== 2 || row.some(value => typeof value !== 'string'))) {
    throw new Error('无法读取本机归档关联')
  }
  return new Map(rows)
}

export function linkedEntryId(identity: string) {
  return readLinks().get(identity)
}

export function linkArchive(identity: string, id?: string) {
  const links = readLinks()
  if (id) links.set(identity, id)
  else links.delete(identity)
  localStorage.setItem(key, JSON.stringify([...links]))
}

export function discardEntryLinks(id?: string, replacement?: string) {
  // A damaged index must not prevent the user editing or removing a password.
  try {
    if (!id) return localStorage.removeItem(key)
    const links = readLinks()
    for (const [archive, entry] of links) {
      if (entry !== id) continue
      if (replacement) links.set(archive, replacement)
      else links.delete(archive)
    }
    localStorage.setItem(key, JSON.stringify([...links]))
  } catch { /* A dangling reference is never used without checking the vault and file again. */ }
}

type FileInfo = { size: number; is_dir: boolean; modified: unknown }
async function snapshot(path: string) {
  const group = await detectArchiveGroup(path)
  const parts = group?.is_split ? group.parts : [path]
  if (!parts.length || (group?.is_split && (!group.is_complete || group.missing_parts?.length))) {
    throw new Error('请先补齐分卷')
  }
  const stamps = []
  for (const part of parts) {
    const info = await invoke<FileInfo>('get_file_info', { path: part })
    if (info.is_dir || !info.modified) throw new Error('文件状态不可用')
    stamps.push([part, info.size, info.modified])
  }
  return { parts, stamp: JSON.stringify(stamps) }
}

// Only invoked in the explicit association dialog. Include every volume in order.
// File names, timestamps and the password itself never enter the persisted index.
export async function identifyArchive(path: string, signal?: AbortSignal) {
  const before = await snapshot(path)
  const checksums: string[] = []
  for (const part of before.parts) {
    signal?.throwIfAborted()
    const hash = await invoke<string>('calculate_checksum', { path: part, algorithm: 'sha256' })
    if (!/^[a-f0-9]{64}$/i.test(hash)) throw new Error('文件校验未完成')
    checksums.push(hash.toLowerCase())
  }
  const assertUnchanged = async () => {
    signal?.throwIfAborted()
    if ((await snapshot(path)).stamp !== before.stamp) throw new Error('归档已变化，请重新打开')
    signal?.throwIfAborted()
  }
  await assertUnchanged()
  return { identity: checksums.join('.'), assertUnchanged }
}
