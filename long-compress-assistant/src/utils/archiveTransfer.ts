import type { ComparisonSource } from '@/types/sourceComparison'
import type { ZipEditCredentials, ZipEditInput } from '@/types/zipEdit'

export interface PackageSelection {
  path: string
  revision: string
  paths: string[]
  directory: string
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

export function transferInputs(catalog: ComparisonSource, selection: PackageSelection, destination: string): ZipEditInput[] {
  if (catalog.source.kind !== 'zip') throw Error('请从 ZIP 或 ZIPX 选择要加入的文件。')
  const parent = selection.directory ? clean(selection.directory) + '/' : ''
  const prefix = destination ? clean(destination) + '/' : ''
  const entries = new Map(catalog.entries.map(entry => [entry.path, entry]))
  const roots = new Set(selection.paths.map(clean))
  if (!roots.size || roots.size > 2000) throw Error('请每次选择 1 至 2000 项。')
  for (const path of roots) {
    if (!path.startsWith(parent) || !entries.has(path)) throw Error('来源目录已变化，请刷新后重选。')
  }
  const inputs: ZipEditInput[] = []
  for (const entry of catalog.entries) {
    let path = entry.path
    while (!roots.has(path) && path.includes('/')) path = path.slice(0, path.lastIndexOf('/'))
    if (!roots.has(path)) continue
    if (!entry.directory && !entry.selectable) throw Error('所选内容中有无法直接加入的文件，请先解压到文件夹。')
    const target = prefix + clean(entry.path).slice(parent.length)
    inputs.push({
      sourcePath: catalog.source.path, sourceRevision: catalog.source.revision, size: entry.size,
      isDir: entry.directory, targetPath: target + (entry.directory ? '/' : ''),
      comparison: { source: catalog.source, path: entry.path, encoding: selection.encoding },
    })
    if (inputs.length > 10000) throw Error('所选目录超过 10000 项，请分批另存。')
  }
  return inputs
}
