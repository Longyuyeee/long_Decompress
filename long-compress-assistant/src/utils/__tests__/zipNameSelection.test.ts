import { describe, expect, it } from 'vitest'
import { remapZipSelection } from '../zipNameSelection'

function listing(...paths: string[]) {
  return {
    format: 'ZIP', sourcePath: 'C:/test.zip', revision: 'same',
    entries: paths.map(path => ({
      name: path.split('/').pop() || '', path, isDir: path.endsWith('/'), size: 10,
      compressedSize: 7, encrypted: true, crc: null, modified: null,
    })),
  }
}

describe('ZIP selection follows corrected names', () => {
  it('tracks the same members even with equal sizes, no CRC and different sort order', () => {
    expect(remapZipSelection(listing('a/b.txt', 'z.txt'), listing('表.txt', 'a.txt'),
      new Set(['a/b.txt']))).toEqual(new Set(['表.txt']))
  })
  it('retains implicit folders and empty directories', () => {
    expect(remapZipSelection(listing('x/a', 'x/b', 'y/'), listing('资料/a', '资料/b', '空/'),
      new Set(['x/', 'y/']))).toEqual(new Set(['资料/', '空/']))
  })
  it('does not widen or split a selected directory', () => {
    const old = listing('x/a', 'x/b', 'y/c')
    const selected = new Set(['x/'])
    expect(remapZipSelection(old, listing('表/a', '表/b', '表/c'), selected)).toBeNull()
    expect(remapZipSelection(old, listing('表/a', '图/b', '资料/c'), selected)).toBeNull()
    expect(remapZipSelection(old, listing('表a', '表b', '资料/c'), selected)).toBeNull()
  })
  it('rejects stale, missing and ambiguous selections', () => {
    const old = listing('x')
    const selected = new Set(['x'])
    expect(remapZipSelection(old, { ...old, revision: 'later' }, selected)).toBeNull()
    expect(remapZipSelection(old, { ...old, sourcePath: 'D:/a.zip' }, selected)).toBeNull()
    expect(remapZipSelection(old, old, new Set(['absent']))).toBeNull()
    expect(remapZipSelection(listing('x', 'x'), listing('表', '图'), selected)).toBeNull()
  })
})
