import type { ArchiveBrowseResult } from '@/composables/useTauriCommands'

type Directory = Pick<ArchiveBrowseResult, 'sourcePath' | 'revision' | 'format' | 'entries'>

// Pass the two original browse results, never the sorted/filtered view. ZIP
// listings retain central-directory order when their name encoding changes.
// Folder keys include the trailing slash, even for implicit directories.
// null requires an explicit re-selection. Never submit an empty fallback
// selection to the extraction command, where it would mean "all entries".
export function remapZipSelection(
  before: Directory, after: Directory, selected: ReadonlySet<string>,
): Set<string> | null {
  if (before.format !== 'ZIP' || after.format !== 'ZIP'
    || !before.sourcePath || before.sourcePath !== after.sourcePath
    || !before.revision || before.revision !== after.revision
    || before.entries.length !== after.entries.length) return null
  if (!selected.size) return new Set()

  const mapped = new Map<string, string>()
  const hasFolders = [...selected].some(key => key.endsWith('/'))
  for (let i = 0; i < before.entries.length; i++) {
    const from = before.entries[i]
    const to = after.entries[i]
    if (from.isDir !== to.isDir || from.size !== to.size || from.crc !== to.crc
      || from.compressedSize !== to.compressedSize || from.encrypted !== to.encrypted) return null

    if (selected.has(from.path) && !from.isDir) {
      if (mapped.has(from.path)) return null
      mapped.set(from.path, to.path)
    }
    if (!hasFolders) continue
    let newSlash = -1
    for (let slash = from.path.indexOf('/'); slash >= 0; slash = from.path.indexOf('/', slash + 1)) {
      newSlash = to.path.indexOf('/', newSlash + 1)
      const key = from.path.slice(0, slash + 1)
      if (!selected.has(key)) {
        if (newSlash < 0) break
        continue
      }
      if (newSlash < 0) return null
      const folder = to.path.slice(0, newSlash + 1)
      if (mapped.has(key) && mapped.get(key) !== folder) return null
      mapped.set(key, folder)
    }
  }
  const result = new Set(mapped.values())
  if (result.size !== selected.size) return null

  // Re-decoding could put previously unselected files inside a selected
  // directory. Compare actual membership, including empty directories.
  function contains(paths: ReadonlySet<string>, path: string) {
    if (paths.has(path)) return true
    for (let slash = path.indexOf('/'); slash >= 0; slash = path.indexOf('/', slash + 1)) {
      if (paths.has(path.slice(0, slash + 1))) return true
    }
    return false
  }
  if (hasFolders && before.entries.some(({ path }, i) =>
    contains(selected, path) !== contains(result, after.entries[i].path))) return null
  return result
}
