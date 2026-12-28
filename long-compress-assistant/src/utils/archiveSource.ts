import { prepareZpaqSource } from './zpaqMultipart'
import { invoke } from '@tauri-apps/api/tauri'
import { FORMAT_CAPABILITIES, EXTRACT_ONLY_FORMATS } from './compressionFormat'

export interface ArchiveVolumeGroup {
  is_split: boolean
  format?: string | null
  archive_format?: string | null
  base_name?: string | null
  first_part?: string | null
  parts: string[]
  total_parts: number
  total_size?: number
  is_complete: boolean
  unconfirmed_tail?: boolean
  missing_parts: string[]
}

export function uncertainVolumeFormat(group: Pick<ArchiveVolumeGroup,'format'|'archive_format'|'first_part'>): '7z' | 'zipx' | 'zip' {
  const format = group.archive_format?.toLowerCase() || archiveSourceFormat(group.first_part || '')
  return group.format === 'SevenZipSplit' || format === '7z' ? '7z' : format === 'zipx' ? 'zipx' : 'zip'
}

export function uncertainVolumeTail(group: Pick<ArchiveVolumeGroup,'format'|'archive_format'|'first_part'>, english: boolean) {
  const name = uncertainVolumeFormat(group).toUpperCase()
  return english
    ? 'Cannot confirm the end of this '+name+'. Check for missing or damaged volumes, then recheck.'
    : '无法确认 '+name+' 末卷。请检查是否还有分卷未下载或文件已损坏，再重新检查。'
}

export const detectArchiveGroup = async (path: string, confirmZpaq=false) => invoke<ArchiveVolumeGroup>('detect_split_archive', { path: confirmZpaq ? await prepareZpaqSource(path) : path })

export function archiveGroupKey(path: string): string {
  return path.replace(/\\/g, '/').toLowerCase()
    .replace(/\.vol\d+\.egg$/, '.vol1.egg')
    .replace(/\.[a-j]\d{2}$/, '.alz')
    .replace(/(^|[/.])haozip\d{2,5}\.(zip|7z)$/, '$1haozip01.$2')
    .replace(/\.part\d+\.rar$/, '.rar')
    .replace(/\.r\d{2,3}$/, '.rar')
    .replace(/\.zx\d{2,5}$/, '.zipx')
    .replace(/\.z\d{2,5}$/, '.zip')
    .replace(/\.\d{3,}$/, '.001')
    .replace(/\.part\d+$/, '.part1')
}

export function archiveSourceFormat(path: string): string | undefined {
  const name = path.toLowerCase().replace(/\.\d{3,}$|\.part\d+$/, '')
  if (/\.[a-j]\d{2}$/.test(name)) return 'alz'
  if (/\.zx\d{2,5}$/.test(name)) return 'zipx'
  if (/\.z\d{2,5}$/.test(name)) return 'zip'
  if (/\.r\d{2,3}$|\.part\d+\.rar$/.test(name)) return 'rar'
  const formats = FORMAT_CAPABILITIES.flatMap(format => format.extensions.map(extension => ({ extension, format: format.format })))
    .sort((a, b) => b.extension.length - a.extension.length)
  return formats.find(format => name.endsWith('.' + format.extension))?.format
    ?? EXTRACT_ONLY_FORMATS.flatMap(format => format.extensions).find(extension => name.endsWith('.' + extension))
}

export function archiveSourceStem(path: string): string {
  let name = path.split(/[\\/]/).pop() || 'archive'
  name = name.replace(/\.vol\d+\.egg$/i, '.egg')
  name = name.replace(/\.[a-j]\d{2}$/i, '.alz')
  name = name.replace(/^(.*\.)?haozip\d{2,5}\.(zip|7z)$/i,
    (_, prefix, extension) => (prefix || 'archive.') + extension)
  name = name.replace(/\.part\d+\.rar$/i, '.rar').replace(/\.r\d{2,3}$/i, '.rar').replace(/\.zx\d{2,5}$/i, '.zipx').replace(/\.z\d{2,5}$/i, '.zip')
    .replace(/\.\d{3,}$|\.part\d+$/i, '')
  const extensions = [...FORMAT_CAPABILITIES.flatMap(format => format.extensions), ...EXTRACT_ONLY_FORMATS.flatMap(format => format.extensions)].sort((a, b) => b.length - a.length)
  const extension = extensions.find(extension => name.toLowerCase().endsWith('.' + extension))
  return extension ? name.slice(0, -(extension.length + 1)) : name.replace(/\.exe$/i, '')
}
