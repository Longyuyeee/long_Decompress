import { describe, expect, it } from 'vitest'
import { archiveSourceFormat, archiveSourceStem } from '../archiveSource'

import {
  COMPRESSIBLE_FORMATS,
  DECOMPRESS_ARCHIVE_ACCEPT,
  FORMAT_CAPABILITIES,
  effectiveFormatForPassword,
  extensionForFormat,
  isDecompressArchivePath,
  isPotentialSplitArchivePath,
  isPotentialSfxPath,
  isPasswordSupportedFormat,
  isSingleFileStreamFormat,
  supportsArchiveSplit,
} from '../compressionFormat'

describe('compression format helpers', () => {
  it.each([
    ['tar.gz.aes', 'tgz.aes'], ['tar.bz2.aes', 'tbz2.aes'], ['tar.xz.aes', 'txz.aes'],
    ['tar.zst.aes', 'tzst.aes'], ['gz.aes', 'gzip.aes'], ['bz2.aes', 'bzip2.aes'], ['zst.aes', 'zstd.aes'],
  ])('recognizes %s and %s without changing output format or basename', (format, alias) => {
    const path = 'D:/下载/订单.12.' + alias.toUpperCase()
    expect(isDecompressArchivePath(path)).toBe(true)
    expect(DECOMPRESS_ARCHIVE_ACCEPT.split(',')).toContain('.' + alias)
    for (const suffix of ['', '.001', '.003']) {
      expect(archiveSourceFormat(path + suffix)).toBe(format)
      expect(archiveSourceStem(path + suffix)).toBe('订单.12')
    }
    expect(extensionForFormat(format, 'example')).toBe(format)
    expect(isDecompressArchivePath(path + '.txt')).toBe(false)
    expect(isDecompressArchivePath('D:/无关.aes')).toBe(false)
  })
  it('imports SWM parts and offers native split image creation', () => {
    for (const name of ['install.swm','install2.swm','镜像202612.SWM']) expect(isDecompressArchivePath('C:/下载/'+name)).toBe(true)
    expect(DECOMPRESS_ARCHIVE_ACCEPT).toContain('.swm')
    expect(COMPRESSIBLE_FORMATS.some(format=>String(format.value)==='swm')).toBe(true)
  })
  it('imports EGG and native members without offering EGG creation', () => {
    for (const suffix of ['egg','vol1.egg','vol2.egg']) expect(isDecompressArchivePath('资料.'+suffix)).toBe(true)
    expect(COMPRESSIBLE_FORMATS.some(format=>String(format.value)==='egg')).toBe(false)
  })
  it('imports ALZ native member candidates without offering ALZ creation', () => {
    for (const suffix of ['alz','a00','a03','b01']) expect(isDecompressArchivePath('资料.'+suffix)).toBe(true)
    expect(isPotentialSplitArchivePath('资料.a03')).toBe(true)
    expect(COMPRESSIBLE_FORMATS.some(format=>String(format.value)==='alz')).toBe(false)
  })
  it('creates native password ZPAQ with numeric byte slices', () => {
    expect(isDecompressArchivePath('C:/下载/资料.ZPAQ')).toBe(true)
    expect(DECOMPRESS_ARCHIVE_ACCEPT).toContain('.zpaq')
    expect(COMPRESSIBLE_FORMATS.some(format => String(format.value) === 'zpaq' && format.engineFormat === 'ZPAQ')).toBe(true)
    expect(effectiveFormatForPassword('zpaq', '中文 密码')).toBe('zpaq')
    expect(extensionForFormat('zpaq', '中文 密码')).toBe('zpaq')
    expect(isPasswordSupportedFormat('zpaq')).toBe(true)
    expect(supportsArchiveSplit('zpaq')).toBe(true)
  })
  it('keeps LZIP files in their chosen format and exposes only supported options', () => {
    for (const extension of ['lz', 'tar.lz', 'tlz']) {
      expect(isDecompressArchivePath(`C:/下载/中文资料.${extension.toUpperCase()}`)).toBe(true)
      expect(DECOMPRESS_ARCHIVE_ACCEPT).toContain(`.${extension}`)
      expect(isPasswordSupportedFormat(extension)).toBe(false)
      expect(supportsArchiveSplit(extension)).toBe(true)
      expect(isPotentialSplitArchivePath(`C:/下载/资料.${extension}.003`)).toBe(true)
    }
    expect(isSingleFileStreamFormat('lz')).toBe(true)
    expect(isSingleFileStreamFormat('tar.lz')).toBe(false)
    expect(effectiveFormatForPassword('lz', 'stale secret')).toBe('lz')
    expect(effectiveFormatForPassword('tar.lz', 'stale secret')).toBe('tar.lz')
    expect(extensionForFormat('tar.lz')).toBe('tar.lz')
  })
  it('treats EXE as an inspection candidate, not an archive format', () => {
    expect(isPotentialSfxPath('C:/收到的文件.EXE')).toBe(true)
    expect(isDecompressArchivePath('C:/program.exe')).toBe(false)
    expect(FORMAT_CAPABILITIES.some(format=>format.extensions.includes('exe'))).toBe(false)
    expect(DECOMPRESS_ARCHIVE_ACCEPT).toContain('.exe')
  })
  it.each(['lz4.aes','br.aes','lz.aes','tar.lz4.aes','tar.br.aes','tar.lz.aes'])('keeps %s password and numeric split settings without falling back to 7Z', format => {
    expect(effectiveFormatForPassword(format, '中文密码')).toBe(format)
    expect(extensionForFormat(format, '中文密码')).toBe(format)
    expect(supportsArchiveSplit(format)).toBe(true)
    expect(isPasswordSupportedFormat(format)).toBe(true)
    expect(isSingleFileStreamFormat(format)).toBe(!format.startsWith('tar.'))
    expect(isDecompressArchivePath('C:/下载/资料.' + format.toUpperCase())).toBe(true)
  })
  it('keeps native password formats unchanged', () => {
    expect(extensionForFormat('zip', 'secret')).toBe('zip')
    expect(extensionForFormat('7z', 'secret')).toBe('7z')
    expect(extensionForFormat('rar', 'secret')).toBe('rar')
  })

  it('routes non-native password formats to encrypted 7z containers', () => {
    expect(extensionForFormat('tar.gz', 'secret')).toBe('7z')
    expect(extensionForFormat('tar.zst', 'secret')).toBe('7z')
    expect(extensionForFormat('zst', 'secret')).toBe('7z')
    expect(extensionForFormat('lzma', 'secret')).toBe('7z')
    expect(effectiveFormatForPassword('tar.gz', 'secret')).toBe('7z')
    expect(effectiveFormatForPassword('zstd', 'secret')).toBe('7z')
    expect(effectiveFormatForPassword('tar.gz')).toBe('tar.gz')
  })

  it('uses natural extensions when password is empty', () => {
    expect(extensionForFormat('tar.gz')).toBe('tar.gz')
    expect(extensionForFormat('zstd')).toBe('zst')
    expect(extensionForFormat('xz')).toBe('xz')
  })

  it('reports supported password and single-file stream formats', () => {
    expect(isPasswordSupportedFormat('tar.zst')).toBe(true)
    expect(isPasswordSupportedFormat('rar')).toBe(true)
    expect(isPasswordSupportedFormat('wim')).toBe(false)
    expect(isPasswordSupportedFormat('exe')).toBe(false)
    expect(isSingleFileStreamFormat('zstd')).toBe(true)
    expect(isSingleFileStreamFormat('tar.zst')).toBe(false)
  })

  it('drives compressible formats from the capability matrix', () => {
    const compressible = FORMAT_CAPABILITIES.filter(format => format.canCompress)

    expect(COMPRESSIBLE_FORMATS.map(format => format.value)).toEqual(
      compressible.map(format => format.format)
    )
    expect(COMPRESSIBLE_FORMATS.some(format => format.value === 'tar.zst')).toBe(true)
    expect(COMPRESSIBLE_FORMATS.some(format => format.value === 'lzma' && !format.requires7za && format.supportsSplit)).toBe(true)
    expect(COMPRESSIBLE_FORMATS.some(format => format.value === 'wim' && format.engineFormat === 'wim')).toBe(true)
    expect(COMPRESSIBLE_FORMATS.find(format => format.value === 'zip')?.supportsSplit).toBe(true)
    expect(COMPRESSIBLE_FORMATS.find(format => format.value === '7z')?.supportsSplit).toBe(true)
  })

  it('builds decompression accept list from supported extensions', () => {
    expect(DECOMPRESS_ARCHIVE_ACCEPT).toContain('.zip')
    expect(DECOMPRESS_ARCHIVE_ACCEPT).toContain('.tar.zst')
    expect(DECOMPRESS_ARCHIVE_ACCEPT).not.toContain('.docx')
    expect(DECOMPRESS_ARCHIVE_ACCEPT).not.toContain('.xlsx')
    expect(DECOMPRESS_ARCHIVE_ACCEPT).toContain('.iso')
    expect(DECOMPRESS_ARCHIVE_ACCEPT).toContain('.rpm')
    expect(DECOMPRESS_ARCHIVE_ACCEPT).toContain('.qcow2')
    expect(DECOMPRESS_ARCHIVE_ACCEPT).toContain('.vmdk')
    expect(DECOMPRESS_ARCHIVE_ACCEPT).toContain('.apfs')
    expect(DECOMPRESS_ARCHIVE_ACCEPT).toContain('.hfsx')
    expect(DECOMPRESS_ARCHIVE_ACCEPT).toContain('.cramfs')
    expect(DECOMPRESS_ARCHIVE_ACCEPT).not.toContain('.ppkg')
    for (const extension of ['arj', 'z', 'udf']) {
      expect(DECOMPRESS_ARCHIVE_ACCEPT).toContain('.' + extension)
      expect(isDecompressArchivePath('C:/下载/资料.' + extension.toUpperCase())).toBe(true)
      expect(COMPRESSIBLE_FORMATS.some(format => format.value === extension)).toBe(false)
    }
  })

  it('accepts archives case-insensitively and rejects document containers', () => {
    expect(isDecompressArchivePath('C:/downloads/BACKUP.TAR.GZ')).toBe(true)
    expect(isDecompressArchivePath('C:/downloads/app.apk')).toBe(true)
    expect(isDecompressArchivePath('C:/documents/report.docx')).toBe(false)
    expect(isDecompressArchivePath('C:/documents/budget.xlsx')).toBe(false)
  })

  it('recognizes common split-volume names without treating documents as archives', () => {
    expect(isDecompressArchivePath('C:/downloads/资料.ZX02')).toBe(true)
    expect(isDecompressArchivePath('C:/downloads/资料.zx100')).toBe(true)
    expect(isDecompressArchivePath('C:/documents/资料.zxnote')).toBe(false)
    expect(isPotentialSplitArchivePath('C:/downloads/project.zip.001')).toBe(true)
    expect(isPotentialSplitArchivePath('C:/downloads/project.7z.005')).toBe(true)
    expect(isPotentialSplitArchivePath('C:/downloads/project.z01')).toBe(true)
    expect(isPotentialSplitArchivePath('C:/downloads/project.r00')).toBe(true)
    expect(isPotentialSplitArchivePath('C:/downloads/project.part12.rar')).toBe(true)
    expect(isPotentialSplitArchivePath('C:/downloads/project.part12')).toBe(true)
    expect(isPotentialSplitArchivePath('C:/documents/report.docx')).toBe(false)
  })
})

it('lzma1523 keeps numeric splitting and the existing explicit 7Z password alternative', () => {
  expect(supportsArchiveSplit('lzma')).toBe(true)
  expect(supportsArchiveSplit('lzma')).toBe(true)
  expect(effectiveFormatForPassword('lzma','secret')).toBe('7z')
  expect(isSingleFileStreamFormat('lzma')).toBe(true)
})

it.each(['tar.lzma','lzma.aes','tar.lzma.aes'])('lzma1524 keeps the requested format and numeric volumes: %s',format=>{
  expect(supportsArchiveSplit(format)).toBe(true)
  expect(effectiveFormatForPassword(format,'secret')).toBe(format)
  expect(extensionForFormat(format,'secret')).toBe(format)
  expect(isSingleFileStreamFormat(format)).toBe(format==='lzma.aes')
})

it('wim1527 exposes numeric splitting without inventing a native password capability',()=>{
  const wim=COMPRESSIBLE_FORMATS.find(format=>format.value==='wim')!;expect(wim.supportsSplit).toBe(true);expect(isPasswordSupportedFormat('wim')).toBe(false)
})
