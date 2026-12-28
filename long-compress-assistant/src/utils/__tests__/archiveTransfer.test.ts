import { it, expect } from 'vitest'
import { transferInputs } from '../archiveTransfer'
import type { ComparisonSource } from '@/types/sourceComparison'

const catalog: ComparisonSource = {
  source: { kind: 'zip', path: 'D:/source.zip', revision: 'one' }, name: 'source',
  entries: ['a/b', 'a/b/images', 'a/b/images/1.png', 'a/b2', 'a/b2/2.png'].map(path => ({
    path, size: 0, modified: null, selectable: path.endsWith('.png'), directory: !path.endsWith('.png'),
  })),
}
const request = { path: catalog.source.path, revision: 'browse', paths: ['a/b/'], directory: 'a', password: 'in memory only' }
it('only transfers the chosen tree and never records the source password in an edit input', () => {
  const inputs = transferInputs(catalog, request, 'photos')
  expect(inputs.map(i => i.targetPath)).toEqual(['photos/b/', 'photos/b/images/', 'photos/b/images/1.png'])
  expect(inputs[2].comparison?.path).toBe('a/b/images/1.png')
  expect(JSON.stringify(inputs)).not.toContain(request.password)
})
it('stops on missing selections, blocked children or an unsafe destination', () => {
  expect(() => transferInputs(catalog, { ...request, paths: ['missing'] }, '')).toThrow()
  expect(() => transferInputs(catalog, request, '../')).toThrow()
  expect(() => transferInputs({ ...catalog, entries: catalog.entries.map(entry => ({ ...entry, selectable: false })) }, request, '')).toThrow()
})

it('zip11012 keeps original member locators for corrected package transfers', () => {
  const listing = (path: string) => ({
    sourcePath:request.path, revision:request.revision, format:'ZIP', encrypted:false,
    totalDirectories:0, totalFiles:1, totalCompressedSize:1, totalUncompressedSize:1,
    entries:[{path,name:path,size:1,compressedSize:1,crc:null,modified:null,isDir:false,encrypted:false}],
  })
  const original = listing('old/img.png')
  const selection = { ...request, directory:'', paths:['相册/'], corrected:listing('相册/照片.png') }
  const source = { ...catalog, entries: [
    { ...catalog.entries[0], path:'old' }, { ...catalog.entries[2],path:'old/img.png',size:1 },
  ] }
  const inputs = transferInputs(source,selection,'目标',original)
  expect(inputs.map(input => input.targetPath)).toEqual(['目标/相册/','目标/相册/照片.png'])
  expect(inputs[1].comparison?.path).toBe('old/img.png')
  expect(() => transferInputs(source,selection,'',{ ...original,revision:'stale' })).toThrow()
})
