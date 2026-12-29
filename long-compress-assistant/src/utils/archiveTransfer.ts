import type { ArchiveBrowseResult } from '@/composables/useTauriCommands'
import type { ComparisonSource } from '@/types/sourceComparison'
import type { ZipEditCredentials, ZipEditInput } from '@/types/zipEdit'

export interface PackageSelection {
  path: string
  revision: string
  paths: string[]
  directory: string
  corrected?: ArchiveBrowseResult
  password?: string
  encoding?: ZipEditCredentials['sourceEncoding']
}

function clean(path: string) {
  const parts = path.replace(/\\/g, '/').replace(/\/$/, '').split('/')
  if (parts.some(part => !part || part === '.' || part === '..' || part.includes(':'))) {
    throw Error('路径无法用于新包，请检查压缩包中的目录。')
  }
  return parts.join('/')
}

// The editor reads the original catalog, but new target paths use the
// corrected spelling. Match by directory order, including implicit parents.
function transferNames(original: ArchiveBrowseResult | undefined, current: ArchiveBrowseResult, revision: string) {
  const fail = () => new Error('无法对应原文件名，请先解压到文件夹。')
  if (!original || !revision || original.revision !== revision || current.revision !== revision ||
      !current.sourcePath || original.sourcePath !== current.sourcePath || current.entries.length !== original.entries.length) throw fail()
  const aliases = new Map<string, string>()
  for (let i = 0; i < original.entries.length; i++) {
    const before = original.entries[i]
    const after = current.entries[i]
    if (before.size !== after.size || before.crc !== after.crc || before.isDir !== after.isDir) throw fail()
    let key = clean(before.path)
    let name = clean(after.path)
    while (true) {
      if (aliases.has(key) && aliases.get(key) !== name) throw fail()
      aliases.set(key, name)
      const oldSlash = key.lastIndexOf('/')
      const newSlash = name.lastIndexOf('/')
      if ((oldSlash < 0) !== (newSlash < 0)) throw fail()
      if (oldSlash < 0) break
      key = key.slice(0, oldSlash)
      name = name.slice(0, newSlash)
    }
  }
  return aliases
}

export function transferInputs(catalog: ComparisonSource, selection: PackageSelection, destination: string, original?: ArchiveBrowseResult): ZipEditInput[] {
  if (catalog.source.kind !== 'zip') throw Error('请从 ZIP 或 ZIPX 选择要加入的文件。')
  const parent = selection.directory ? clean(selection.directory) + '/' : ''
  const prefix = destination ? clean(destination) + '/' : ''
  const aliases = selection.corrected && transferNames(original, selection.corrected, selection.revision)
  const entries = new Map<string, ComparisonSource['entries'][number]>()
  for (const entry of catalog.entries) {
    const display = aliases ? aliases.get(entry.path) : entry.path
    if (!display || entries.has(display)) throw Error('无法对应原文件名，请先解压到文件夹。')
    entries.set(display, entry)
  }
  const roots = new Set(selection.paths.map(clean))
  if (!roots.size || roots.size > 2000) throw Error('请每次选择 1 至 2000 项。')
  for (const path of roots) {
    if (!path.startsWith(parent) || !entries.has(path)) throw Error('来源目录已变化，请刷新后重选。')
  }
  const inputs: ZipEditInput[] = []
  for (const [display, entry] of entries) {
    let path = display
    while (!roots.has(path) && path.includes('/')) path = path.slice(0, path.lastIndexOf('/'))
    if (!roots.has(path)) continue
    if (!entry.directory && !entry.selectable) throw Error('所选内容中有无法直接加入的文件，请先解压到文件夹。')
    const target = prefix + clean(display).slice(parent.length)
    inputs.push({
      sourcePath: catalog.source.path, sourceRevision: catalog.source.revision, size: entry.size,
      isDir: entry.directory, targetPath: target + (entry.directory ? '/' : ''),
      comparison: { source: catalog.source, path: entry.path, encoding: selection.encoding },
    })
    if (inputs.length > 10000) throw Error('所选目录超过 10000 项，请分批另存。')
  }
  return inputs
}
