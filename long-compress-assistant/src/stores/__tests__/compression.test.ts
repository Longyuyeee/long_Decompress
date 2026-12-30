import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useCompressionStore, type CompressionOptions, type FileObject } from '../compression'

const defaultOptions = (): CompressionOptions => ({
  format: 'zip',
  level: 6,
  password: '',
  filename: '',
  splitArchive: false,
  splitSize: '1024',
  keepStructure: true,
  deleteAfter: false,
  verifyAfter: true,
  createSolidArchive: false
})

const mockFile = (name: string, size: number): FileObject => ({
  name,
  path: `C:/archives/${name}`,
  size,
  type: 'file',
  isDirectory: false
})

describe('Compression Store', () => {
  it('tarlzo171 accepts a selected folder and file, removes inherited encryption and split, and preserves global settings',()=>{
    const store=useCompressionStore();Object.assign(store.globalSettings,{format:'7z',password:'old-password',splitArchive:true,createSolidArchive:true,encryptFilenames:true})
    const files=[{...mockFile('folder',1),isDirectory:true},mockFile('file',1)];files.forEach(file=>store.addFile(file))
    const global=JSON.stringify(store.globalSettings)
    expect(store.applyBatchConfiguration(files.map(file=>file.path),{format:'tar.lzo'})).toBe(2)
    for(const file of store.selectedFiles)expect(file.settings).toMatchObject({format:'tar.lzo',password:'',splitArchive:true,createSolidArchive:false,encryptFilenames:false})
    expect(JSON.stringify(store.globalSettings)).toBe(global)
  })
  it('zip1535 PPMd batch edits ZIP only and preserves other inheritance, passwords and volumes',()=>{
    const store=useCompressionStore();store.globalSettings.format='7z';const files=['zip','zipx','other'].map(n=>mockFile(n,1));files.forEach(f=>store.addFile(f))
    store.updateFileSettings(files[0].path,{...defaultOptions(),password:'keep',splitArchive:true,splitSize:'2',zipMethod:'zstd'});store.updateFileSettings(files[1].path,{...defaultOptions(),format:'zipx'})
    const other=JSON.stringify(store.selectedFiles.slice(1)),global=JSON.stringify(store.globalSettings)
    expect(store.applyBatchConfiguration(files.map(f=>f.path),{zipMethod:'ppmd'})).toBe(1);expect(store.selectedFiles[0].settings).toMatchObject({format:'zip',zipMethod:'ppmd',password:'keep',splitSize:'2'})
    expect(JSON.stringify(store.selectedFiles.slice(1))).toBe(other);expect(JSON.stringify(store.globalSettings)).toBe(global)
  })

  it('zip1534 BZip2 batch edits ZIP only and preserves other inheritance, passwords and volumes',()=>{
    const store=useCompressionStore();store.globalSettings.format='7z';const files=['zip','zipx','other'].map(n=>mockFile(n,1));files.forEach(f=>store.addFile(f))
    store.updateFileSettings(files[0].path,{...defaultOptions(),password:'keep',splitArchive:true,splitSize:'2',zipMethod:'zstd'});store.updateFileSettings(files[1].path,{...defaultOptions(),format:'zipx'})
    const other=JSON.stringify(store.selectedFiles.slice(1)),global=JSON.stringify(store.globalSettings)
    expect(store.applyBatchConfiguration(files.map(f=>f.path),{zipMethod:'bzip2'})).toBe(1);expect(store.selectedFiles[0].settings).toMatchObject({format:'zip',zipMethod:'bzip2',password:'keep',splitSize:'2'})
    expect(JSON.stringify(store.selectedFiles.slice(1))).toBe(other);expect(JSON.stringify(store.globalSettings)).toBe(global)
  })
  it('wim1539 mixed method batch preserves unrelated inherited drafts and each existing split size',()=>{
    const store=useCompressionStore();store.globalSettings.format='7z'
    const files=[mockFile('wim',1),mockFile('zip',1),mockFile('inherited',1)];files.forEach(file=>store.addFile(file))
    store.updateFileSettings(files[0].path,{...defaultOptions(),format:'wim',wimMethod:'xpress',splitArchive:true,splitSize:'2'})
    store.updateFileSettings(files[1].path,{...defaultOptions(),format:'zip'})
    const global=JSON.stringify(store.globalSettings),inherited=JSON.stringify(store.selectedFiles[2])
    expect(store.applyBatchConfiguration(files.map(file=>file.path),{wimMethod:'solid',zipMethod:'zstd'})).toBe(2)
    expect(store.selectedFiles[0].settings).toMatchObject({format:'wim',wimMethod:'solid',splitArchive:true,splitSize:'2'})
    expect(store.selectedFiles[1].settings?.zipMethod).toBe('zstd');expect(JSON.stringify(store.selectedFiles[2])).toBe(inherited);expect(JSON.stringify(store.globalSettings)).toBe(global)
  })
  it('wim1533 mixed method batch preserves unrelated inherited drafts and each existing split size',()=>{
    const store=useCompressionStore();store.globalSettings.format='7z'
    const files=[mockFile('wim',1),mockFile('zip',1),mockFile('inherited',1)];files.forEach(file=>store.addFile(file))
    store.updateFileSettings(files[0].path,{...defaultOptions(),format:'wim',wimMethod:'xpress',splitArchive:true,splitSize:'2'})
    store.updateFileSettings(files[1].path,{...defaultOptions(),format:'zip'})
    const global=JSON.stringify(store.globalSettings),inherited=JSON.stringify(store.selectedFiles[2])
    expect(store.applyBatchConfiguration(files.map(file=>file.path),{wimMethod:'lzms',zipMethod:'zstd'})).toBe(2)
    expect(store.selectedFiles[0].settings).toMatchObject({format:'wim',wimMethod:'lzms',splitArchive:true,splitSize:'2'})
    expect(store.selectedFiles[1].settings?.zipMethod).toBe('zstd');expect(JSON.stringify(store.selectedFiles[2])).toBe(inherited);expect(JSON.stringify(store.globalSettings)).toBe(global)
  })
  it('wim1532 mixed method batch preserves unrelated inherited drafts and each existing split size',()=>{
    const store=useCompressionStore();store.globalSettings.format='7z'
    const files=[mockFile('wim',1),mockFile('zip',1),mockFile('inherited',1)];files.forEach(file=>store.addFile(file))
    store.updateFileSettings(files[0].path,{...defaultOptions(),format:'wim',wimMethod:'xpress',splitArchive:true,splitSize:'2'})
    store.updateFileSettings(files[1].path,{...defaultOptions(),format:'zip'})
    const global=JSON.stringify(store.globalSettings),inherited=JSON.stringify(store.selectedFiles[2])
    expect(store.applyBatchConfiguration(files.map(file=>file.path),{wimMethod:'lzx',zipMethod:'zstd'})).toBe(2)
    expect(store.selectedFiles[0].settings).toMatchObject({format:'wim',wimMethod:'lzx',splitArchive:true,splitSize:'2'})
    expect(store.selectedFiles[1].settings?.zipMethod).toBe('zstd');expect(JSON.stringify(store.selectedFiles[2])).toBe(inherited);expect(JSON.stringify(store.globalSettings)).toBe(global)
  })
  it('wim1531 method-only batch changes WIM without detaching another format or editing other values',()=>{
    const store=useCompressionStore(),a=mockFile('a',1),b=mockFile('b',2);store.addFile(a);store.addFile(b)
    store.updateFileSettings(a.path,{...defaultOptions(),format:'wim',splitArchive:true,splitSize:'2'})
    const other=JSON.stringify(store.selectedFiles[1]),global=JSON.stringify(store.globalSettings)
    expect(store.applyBatchConfiguration([a.path,b.path],{wimMethod:'xpress'})).toBe(1)
    expect(store.selectedFiles[0].settings).toMatchObject({format:'wim',wimMethod:'xpress',splitArchive:true,splitSize:'2'})
    expect(JSON.stringify(store.selectedFiles[1])).toBe(other);expect(JSON.stringify(store.globalSettings)).toBe(global)
  })

  it('wim1527 keeps each selected volume size and clears inapplicable flags without changing global settings',()=>{
    const store=useCompressionStore(),one=mockFile('one',1),two=mockFile('two',1);store.addFile(one);store.addFile(two)
    for(const [index,file]of[one,two].entries())store.updateFileSettings(file.path,{...defaultOptions(),format:'7z',splitArchive:true,splitSize:String(index+1),createSolidArchive:true})
    const global=JSON.stringify(store.globalSettings);expect(store.applyBatchConfiguration([one.path,two.path],{format:'wim'})).toBe(2)
    store.selectedFiles.forEach((file,index)=>expect(file.settings).toMatchObject({format:'wim',splitArchive:true,splitSize:String(index+1),password:'',createSolidArchive:false,encryptFilenames:false}))
    expect(JSON.stringify(store.globalSettings)).toBe(global)
  })
  it('wim1527 rejects a mixed password selection atomically and preserves the users original configuration',()=>{
    const store=useCompressionStore(),one=mockFile('one',1),two=mockFile('two',1);store.addFile(one);store.addFile(two);store.updateFileSettings(two.path,{...defaultOptions(),password:'keep my password',splitArchive:true,splitSize:'2'})
    const before=JSON.stringify(store.selectedFiles);expect(()=>store.applyBatchConfiguration([one.path,two.path],{format:'wim'})).toThrow('WIM 不支持原生密码');expect(JSON.stringify(store.selectedFiles)).toBe(before)
  })
  it('keeps a selected standard volume type when changing ZIP to ZIPX in batch', () => {
    const store = useCompressionStore(), file = mockFile('share.bin', 1700000)
    store.addFile(file)
    store.updateFileSettings(file.path, { ...defaultOptions(), splitArchive: true, zipSplitMode: 'standard' })
    store.applyBatchConfiguration([file.path], { format: 'zipx' })
    expect(store.selectedFiles[0].settings).toMatchObject({ format: 'zipx', splitArchive: true, zipSplitMode: 'standard' })
    expect(store.globalSettings.zipSplitMode).toBeUndefined()
  })
  it('only applies target encodings to ZIP/ZIPX and does not detach inherited 7Z drafts', () => {
    const store=useCompressionStore(); store.globalSettings.format='7z'
    const zip=mockFile('zip.txt',10), zipx=mockFile('zipx.txt',10), other=mockFile('other.txt',10)
    ;[zip,zipx,other].forEach(f=>store.addFile(f))
    store.updateFileSettings(zip.path,defaultOptions())
    store.updateFileSettings(zipx.path,{...defaultOptions(),format:'zipx'})
    expect(store.applyBatchConfiguration([zip.path,zipx.path,other.path],{zipPasswordEncoding:'cp950'})).toBe(2)
    expect(store.selectedFiles[0].settings?.zipPasswordEncoding).toBe('cp950')
    expect(store.selectedFiles[1].settings?.zipPasswordEncoding).toBe('cp950')
    expect(store.selectedFiles[2].settings).toBeUndefined()
    expect(store.globalSettings.zipPasswordEncoding).toBeUndefined()
    expect(()=>store.applyBatchConfiguration([other.path],{zipPasswordEncoding:'cp932'})).toThrow('没有适用')
    expect(store.applyBatchConfiguration([other.path],{format:'zip',zipPasswordEncoding:'cp932'})).toBe(1)
    expect(store.selectedFiles[2].settings).toMatchObject({format:'zip',zipPasswordEncoding:'cp932'})
  })
  it('does not detach inherited non-ZIP drafts when only selected ZIP methods change', () => {
    const store = useCompressionStore(), first = mockFile('one', 1), other = mockFile('two', 1)
    store.globalSettings.format = '7z'; store.addFile(first); store.addFile(other)
    store.updateFileSettings(first.path, defaultOptions())
    expect(store.applyBatchConfiguration([first.path, other.path], { zipMethod: 'zstd' })).toBe(1)
    expect(store.selectedFiles[0].settings?.zipMethod).toBe('zstd')
    expect(store.selectedFiles[1].settings).toBeUndefined()
    expect(() => store.applyBatchConfiguration([other.path], { zipMethod: 'zstd' })).toThrow('没有 ZIP')
  })
  it('changes methods only for selected ZIP drafts and creates ZIPX without touching defaults', () => {
    const store = useCompressionStore()
    const zip = mockFile('zip.txt', 10), zipx = mockFile('zipx.txt', 10), untouched = mockFile('untouched.txt', 10)
    ;[zip, zipx, untouched].forEach(file => store.addFile(file))
    store.updateFileSettings(zipx.path, { ...defaultOptions(), format: 'zipx', password: 'keep', splitArchive: true })
    store.applyBatchConfiguration([zip.path, zipx.path], { zipMethod: 'zstd' })
    expect(store.selectedFiles[0].settings).toMatchObject({ format: 'zip', zipMethod: 'zstd' })
    expect(store.selectedFiles[1].settings).toMatchObject({ format: 'zipx', password: 'keep', splitArchive: true })
    expect(store.selectedFiles[1].settings?.zipMethod).toBeUndefined()
    expect(store.selectedFiles[2].settings).toBeUndefined()
    expect(store.globalSettings.zipMethod).toBeUndefined()
    store.applyBatchConfiguration([zip.path], { format: 'zipx' })
    expect(store.selectedFiles[0].settings?.format).toBe('zipx')
  })
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('applies TAR.LZIP to selected file/group drafts without changing unselected or global settings', () => {
    const store = useCompressionStore()
    const first = mockFile('first.txt', 10), second = mockFile('second.txt', 20), untouched = mockFile('untouched.txt', 30)
    ;[first, second, untouched].forEach(file => store.addFile(file))
    const groupId = store.createGroup([second.path])
    store.globalSettings = { ...defaultOptions(), format: '7z', password: 'global-secret', splitArchive: true, createSolidArchive: true, encryptFilenames: true }
    expect(store.applyBatchConfiguration([first.path, groupId], { format: 'tar.lz' })).toBe(2)
    const expected = { format: 'tar.lz', password: '', splitArchive: true, createSolidArchive: false, encryptFilenames: false, rarRecoveryPercent: 0, rarRecoveryVolumes: 0 }
    expect(store.selectedFiles[0].settings).toMatchObject(expected)
    expect(store.groups[0].settings).toMatchObject(expected)
    expect(store.selectedFiles[1].settings).toBeUndefined()
    expect(store.globalSettings).toMatchObject({ format: '7z', password: 'global-secret', splitArchive: true })
  })

  it('clears saved password prompts when restored file/group drafts switch to LZIP', () => {
    const store = useCompressionStore()
    const first = mockFile('restored.txt', 10), second = mockFile('restored-group.txt', 20)
    store.addFile(first); store.addFile(second)
    const groupId = store.createGroup([second.path])
    store.selectedFiles[0].draftPasswordRequired = true
    store.groups[0].draftPasswordRequired = true
    store.updateFileSettings(first.path, { ...defaultOptions(), format: 'lz' })
    store.updateGroupSettings(groupId, { ...defaultOptions(), format: 'tar.lz' })
    expect(store.selectedFiles[0].draftPasswordRequired).toBe(false)
    expect(store.groups[0].draftPasswordRequired).toBe(false)
    store.groups[0].draftPasswordRequired = true
    store.applyBatchConfiguration([groupId], { format: 'tar.lz' })
    expect(store.groups[0].draftPasswordRequired).toBe(false)
  })

  it('initializes with current default state', () => {
    const store = useCompressionStore()

    expect(store.selectedFiles).toEqual([])
    expect(store.groups).toEqual([])
    expect(store.globalSettings).toEqual(defaultOptions())
    expect(store.globalOutputPath).toBe('')
    expect(store.totalOriginalSize).toBe(0)
  })

  it('changes only selected fields on file/group drafts and freezes their other settings', () => {
    const store = useCompressionStore()
    const first = mockFile('first.txt', 10), second = mockFile('second.txt', 20), untouched = mockFile('untouched.txt', 30)
    ;[first, second, untouched].forEach(file => store.addFile(file))
    const groupId = store.createGroup([second.path])
    store.updateFileSettings(first.path, { ...defaultOptions(), password: 'first-secret', filename: 'custom', level: 2 })
    store.updateGroupSettings(groupId, { ...defaultOptions(), password: 'group-secret', level: 4 })
    store.updateFileOutputPath(first.path, 'E:/first')
    store.globalOutputPath = 'D:/default'
    expect(store.applyBatchConfiguration([first.path, groupId], { level: 9 })).toBe(2)
    expect(store.selectedFiles[0]).toMatchObject({ outputPath: 'E:/first', settings: { level: 9, password: 'first-secret', filename: 'custom' } })
    expect(store.groups[0]).toMatchObject({ outputPath: '', settings: { level: 9, password: 'group-secret' } })
    expect(store.selectedFiles[1].settings).toBeUndefined()
    store.globalSettings.level = 1
    store.globalOutputPath = 'F:/later'
    expect(store.selectedFiles[0].settings?.level).toBe(9)
    expect(store.groups[0].settings?.level).toBe(9)
    expect(store.globalSettings.password).toBe('')
  })

  it('keeps explicit source-directory output and excludes submitted tasks and empty patches', () => {
    const store = useCompressionStore()
    const first = mockFile('first.txt', 10), submitted = mockFile('submitted.txt', 20)
    store.addFile(first); store.addFile(submitted)
    store.globalOutputPath = 'D:/default'
    store.bindJobTask(submitted.path, 'running', defaultOptions(), 'E:/running.zip')
    expect(store.applyBatchConfiguration([first.path, submitted.path], {})).toBe(0)
    expect(store.selectedFiles[0].settings).toBeUndefined()
    expect(store.applyBatchConfiguration([first.path, submitted.path], { outputDirectory: '' })).toBe(1)
    expect(store.selectedFiles[0].outputPath).toBe('')
    expect(store.selectedFiles[1].outputPath).toBe('E:/running.zip')
    store.globalOutputPath = 'F:/later'
    expect(store.getEffectiveOutputPath(store.selectedFiles[0].outputPath)).toBe('')
  })

  it('explains incompatible filename encryption before changing any selected draft', () => {
    const store = useCompressionStore()
    const first = mockFile('first.txt', 10), encrypted = mockFile('encrypted.txt', 20)
    store.addFile(first); store.addFile(encrypted)
    store.updateFileSettings(encrypted.path, { ...defaultOptions(), format: '7z', password: 'secret', encryptFilenames: true })
    expect(() => store.applyBatchConfiguration([first.path, encrypted.path], { format: 'zip', level: 9 })).toThrow('文件名加密')
    expect(store.selectedFiles[0].settings).toBeUndefined()
    expect(store.selectedFiles[1].settings).toMatchObject({ format: '7z', password: 'secret', level: 6, encryptFilenames: true })
  })

  it('adds files and ignores duplicate paths', () => {
    const store = useCompressionStore()
    const file = mockFile('sample.zip', 1024)

    expect(store.addFile(file)).toBe(true)
    expect(store.addFile(file)).toBe(false)

    expect(store.selectedFiles).toHaveLength(1)
    expect(store.selectedFiles[0]).toMatchObject({
      name: 'sample.zip',
      path: 'C:/archives/sample.zip',
      expanded: false
    })
  })

  it('calculates total size across loose files and groups', () => {
    const store = useCompressionStore()

    store.addFile(mockFile('one.txt', 100))
    store.addFile(mockFile('two.txt', 200))
    store.addFile(mockFile('three.txt', 300))

    store.createGroup(['C:/archives/one.txt', 'C:/archives/two.txt'])

    expect(store.selectedFiles.map(file => file.name)).toEqual(['three.txt'])
    expect(store.groups).toHaveLength(1)
    expect(store.totalOriginalSize).toBe(600)
  })

  it('stores per-file settings and output path', () => {
    const store = useCompressionStore()
    const options = { ...defaultOptions(), format: '7z' as const, password: 'archive-pass' }

    store.addFile(mockFile('private.7z', 512))
    store.updateFileSettings('C:/archives/private.7z', options)
    store.updateFileOutputPath('C:/archives/private.7z', 'D:/output')

    expect(store.selectedFiles[0].settings).toEqual(options)
    expect(store.selectedFiles[0].outputPath).toBe('D:/output')
    expect(store.getEffectiveSettings(store.selectedFiles[0].settings)).toEqual(options)
    expect(store.getEffectiveOutputPath(store.selectedFiles[0].outputPath)).toBe('D:/output')
  })

  it('applies persisted archive defaults once without resetting later edits', () => {
    const store = useCompressionStore()

    store.initializeArchiveDefaults('7z', 8)
    expect(store.globalSettings.format).toBe('7z')
    expect(store.globalSettings.level).toBe(8)

    store.globalSettings.level = 3
    store.initializeArchiveDefaults('zip', 6)
    expect(store.globalSettings.format).toBe('7z')
    expect(store.globalSettings.level).toBe(3)
  })

  it('freezes group defaults on edit and preserves an explicit same-directory destination', () => {
    const store = useCompressionStore()
    store.addFile(mockFile('grouped.txt', 100))
    const id = store.createGroup(['C:/archives/grouped.txt'])
    store.globalOutputPath = 'D:/default'
    const level = store.globalSettings.level
    store.updateGroupOutputPath(id, '')
    store.globalOutputPath = 'E:/changed'
    store.globalSettings.level = 1
    expect(store.getEffectiveOutputPath(store.groups[0].outputPath)).toBe('')
    expect(store.getEffectiveSettings(store.groups[0].settings).level).toBe(level)
  })

  it('switches files and groups explicitly between global and individual settings', () => {
    const store = useCompressionStore()
    const individual = { ...defaultOptions(), format: '7z' as const, level: 9 }
    store.addFile(mockFile('loose.txt', 100))
    store.updateFileSettings('C:/archives/loose.txt', individual)
    expect(store.getEffectiveSettings(store.selectedFiles[0].settings)).toEqual(individual)

    store.useGlobalFileSettings('C:/archives/loose.txt')
    expect(store.selectedFiles[0].settings).toBeUndefined()
    expect(store.getEffectiveSettings(store.selectedFiles[0].settings)).toEqual(store.globalSettings)

    const groupId = store.createGroup(['C:/archives/loose.txt'])
    store.updateGroupSettings(groupId, individual)
    expect(store.groups[0].settings).toEqual(individual)
    store.useGlobalGroupSettings(groupId)
    expect(store.groups[0].settings).toBeUndefined()
    expect(store.getEffectiveSettings(store.groups[0].settings)).toEqual(store.globalSettings)
  })

  it('round8 keeps the delivery folder, shared options and exact selection when regrouping', () => {
    const store = useCompressionStore()
    const files = ['a.txt', 'b.txt', 'later.txt'].map(name => mockFile(name, 1))
    for (const file of files) store.addFile(file)
    const paths = files.slice(0, 2).map(file => file.path)
    for (const path of paths) {
      store.updateFileSettings(path, { ...defaultOptions(), format: '7z', filename: path.slice(-5), deleteAfter: true })
      store.updateFileOutputPath(path, 'D:/deliver')
      store.selectedArchiveIds.add(path)
    }
    const id = store.createGroup(paths)
    expect([...store.selectedArchiveIds]).toEqual([id])
    expect(store.groups[0]).toMatchObject({
      outputPath: 'D:/deliver', settings: { format: '7z', filename: '', deleteAfter: false },
    })
    store.dissolveGroup(id)
    expect(store.selectedArchiveIds).toEqual(new Set(paths))
    expect(store.selectedFiles.find(file => file.path === paths[0])?.settings?.filename).toBe('a.txt')
  })

  it('round8 never transfers another group’s selection or merges different passwords', () => {
    const store = useCompressionStore()
    const paths = ['first.txt', 'a.txt', 'b.txt'].map(name => {
      const file = mockFile(name, 1)
      store.addFile(file)
      return file.path
    })
    const first = store.createGroup([paths[0]])
    store.selectedArchiveIds.add(first)
    for (const path of paths.slice(1)) {
      store.updateFileSettings(path, { ...defaultOptions(), password: path.slice(-5) })
      store.selectedArchiveIds.add(path)
    }
    const second = store.createGroup(paths.slice(1))
    expect(store.selectedArchiveIds).toEqual(new Set([first, second]))
    expect(store.groups.find(group => group.id === second)).toMatchObject({ requireEncryption: true, settings: { password: '' } })
    store.dissolveGroup(second)
    expect(store.selectedArchiveIds).toEqual(new Set([first, ...paths.slice(1)]))
    expect(store.selectedFiles.every(file => file.requireEncryption && file.draftPasswordRequired)).toBe(true)
  })

  it('round7 keeps the chosen output and format when splitting a plain Explorer draft', () => {
    const store = useCompressionStore()
    store.addExplorerDraft([mockFile('a.txt', 1), mockFile('b.txt', 2)], 'merged', 'D:/delivery', 'custom')
    const id = store.groups[0].id
    store.updateGroupSettings(id, { ...defaultOptions(), filename: 'merged', format: '7z', deleteAfter: true, splitArchive: true })
    store.dissolveGroup(id)
    expect(store.selectedFiles).toHaveLength(2)
    for (const file of store.selectedFiles) {
      expect(file.outputPath).toBe('D:/delivery')
      expect(file.settings).toMatchObject({ filename: '', format: '7z', deleteAfter: false, splitArchive: true })
      expect(file.requireEncryption).toBeFalsy()
    }
    store.selectedFiles[0].settings!.level = 1
    expect(store.selectedFiles[1].settings!.level).toBe(6)
  })

  it('round7 restores independent options when the user undoes a temporary group', () => {
    const store = useCompressionStore()
    const files = [mockFile('a.txt', 1), mockFile('b.txt', 2)]
    for (const file of files) store.addFile(file)
    store.updateFileSettings(files[0].path, { ...defaultOptions(), filename: 'signed', format: '7z' })
    store.updateFileOutputPath(files[0].path, 'D:/individual')
    const id = store.createGroup(files.map(file => file.path))
    store.updateGroupOutputPath(id, 'D:/group')
    store.dissolveGroup(id)
    expect(store.selectedFiles[0]).toMatchObject({ outputPath: 'D:/individual', settings: { filename: 'signed', format: '7z' } })
    expect(store.selectedFiles[1].outputPath).toBe('D:/group')
  })

  it('preserves a manually set password on split without sharing the archive filename or deleting inputs', () => {
    const store = useCompressionStore()
    const files = [mockFile('a.txt', 1), mockFile('b.txt', 2)]
    store.addExplorerDraft(files, 'report', 'D:/delivery', 'custom')
    const id = store.groups[0].id
    store.updateGroupSettings(id, { ...defaultOptions(), filename: 'report', password: 'sample', deleteAfter: true })
    store.dissolveGroup(id)
    expect(store.selectedFiles).toHaveLength(2)
    for (const file of store.selectedFiles) {
      expect(file).toMatchObject({ requireEncryption: true, outputPath: 'D:/delivery',
        settings: { filename: '', password: 'sample', deleteAfter: false } })
    }
    store.updateFileSettings(files[0].path, { ...defaultOptions(), password: 'other' })
    expect(store.selectedFiles[1].settings?.password).toBe('sample')
    store.createGroup(files.map(file => file.path))
    expect(store.groups[0]).toMatchObject({ requireEncryption: true, settings: { password: '' } })
  })

  it('does not let a stale action change a submitted group', () => {
    const store = useCompressionStore()
    const file = mockFile('receipt.txt', 50)
    store.addExplorerDraft([file], 'receipt', 'D:/delivery', 'custom')
    const group = store.groups[0]
    group.taskId = 'finished'
    const before = JSON.stringify(group)
    store.removeFileFromGroup(group.id, file.path)
    store.dissolveGroup(group.id)
    store.updateGroupOutputPath(group.id, 'D:/other')
    store.updateGroupSettings(group.id, { ...defaultOptions(), level: 2 })
    expect(JSON.stringify(store.groups[0])).toBe(before)
    expect(store.selectedFiles).toHaveLength(0)
  })

  it('creates, updates, dissolves, and removes groups', () => {
    const store = useCompressionStore()
    const groupOptions = { ...defaultOptions(), format: 'tar.gz' as const, level: 9 }

    store.addFile(mockFile('a.txt', 100))
    store.addFile(mockFile('b.txt', 200))

    const groupId = store.createGroup(['C:/archives/a.txt', 'C:/archives/b.txt'])
    store.updateGroupSettings(groupId, groupOptions)
    store.updateGroupOutputPath(groupId, 'D:/group-output')

    expect(store.selectedFiles).toHaveLength(0)
    expect(store.groups[0]).toMatchObject({
      id: groupId,
      files: expect.any(Array),
      settings: groupOptions,
      outputPath: 'D:/group-output'
    })

    store.removeFileFromGroup(groupId, 'C:/archives/a.txt')
    expect(store.groups[0].files.map(file => file.name)).toEqual(['b.txt'])

    store.dissolveGroup(groupId)
    expect(store.groups).toHaveLength(0)
    expect(store.selectedFiles.map(file => file.name)).toEqual(['b.txt'])
  })

  it('does not add a loose duplicate of a file that is already grouped', () => {
    const store = useCompressionStore()
    const file = mockFile('grouped-once.txt', 100)

    store.addFile(file)
    store.createGroup([file.path])

    expect(store.addFile(file)).toBe(false)
    expect(store.selectedFiles).toHaveLength(0)
    expect(store.groups[0].files).toHaveLength(1)
  })

  it('falls back to global settings and output path', () => {
    const store = useCompressionStore()
    store.globalOutputPath = 'D:/global-output'
    store.globalSettings = { ...defaultOptions(), format: 'xz', level: 3 }

    expect(store.getEffectiveSettings()).toEqual(store.globalSettings)
    expect(store.getEffectiveOutputPath()).toBe('D:/global-output')
  })

  it('creates a grouped template draft without inheriting auto start or duplicate sources', () => {
    const store = useCompressionStore()
    const existing = mockFile('existing.log', 100)
    const fresh = mockFile('fresh.log', 200)
    store.addFile(existing)
    store.requestAutoStart()

    const result = store.addTemplateDraft(
      [existing, fresh, fresh],
      '日志归档',
      { ...defaultOptions(), format: '7z', filename: '日志归档-2026-08-10' },
    )

    expect(result).toEqual(expect.objectContaining({ addedCount: 1, skippedCount: 2 }))
    expect(store.groups).toHaveLength(1)
    expect(store.groups[0]).toMatchObject({
      name: '日志归档',
      files: [{ name: 'fresh.log' }],
      settings: { format: '7z', filename: '日志归档-2026-08-10' },
    })
    expect(store.autoStartRequested).toBe(false)
  })

  it('publishes completed estimates and invalidates them when job sources change', () => {
    const store = useCompressionStore()
    const file = mockFile('analysis.txt', 8 * 1024 * 1024)
    store.addFile(file)
    store.setAnalysisState(file.path, {
      status: 'completed',
      result: {
        totalSize: file.size,
        fileCount: 1,
        sampledFiles: 1,
        sampledBytes: 64 * 1024,
        estimatedSize: 2 * 1024 * 1024,
        estimatedRatio: 0.25,
        estimatedSecondsLow: 1,
        estimatedSecondsHigh: 3,
        confidence: 'medium',
        recommendedFormat: '7z',
        recommendedLevel: 7,
        recommendedSolid: false,
        lowValueBytes: 0,
        lowValueFileCount: 0,
        reasons: ['text compresses well'],
      },
      format: 'zip',
      level: 6,
    })

    expect(store.estimatedSize[file.path]).toBe(2 * 1024 * 1024)
    store.recordActualSize(file.path, 2_500_000)
    expect(store.compressionAnalysis[file.path].actualSize).toBe(2_500_000)
    expect(store.compressionAnalysis[file.path].predictionErrorPercent).toBe(16)

    store.createGroup([file.path])
    expect(store.estimatedSize[file.path]).toBeUndefined()

    const groupId = store.groups[0].id
    store.setAnalysisState(groupId, { status: 'running', analysisId: 'analysis-1' })
    store.prepareQuickPacks()
    expect(store.compressionAnalysis).toEqual({})
  })

  it('binds submitted files and groups to immutable task snapshots and removes them together', () => {
    const store = useCompressionStore()
    const submittedOptions = { ...defaultOptions(), format: '7z' as const, level: 8 }

    store.addFile(mockFile('loose.txt', 100))
    store.addFile(mockFile('grouped.txt', 200))
    const groupId = store.createGroup(['C:/archives/grouped.txt'])

    store.bindJobTask('C:/archives/loose.txt', 'file-task', submittedOptions, 'D:/loose.7z')
    store.bindJobTask(groupId, 'group-task', submittedOptions, 'D:/group.7z')
    submittedOptions.level = 1

    expect(store.selectedFiles[0]).toMatchObject({
      taskId: 'file-task',
      outputPath: 'D:/loose.7z',
      settings: { format: '7z', level: 8 },
    })
    expect(store.groups[0]).toMatchObject({
      taskId: 'group-task',
      outputPath: 'D:/group.7z',
      settings: { format: '7z', level: 8 },
    })

    store.removeJobsByTaskIds(['file-task'])
    expect(store.selectedFiles).toHaveLength(0)
    expect(store.groups).toHaveLength(1)

    store.removeJobsByTaskIds(['group-task'])
    expect(store.groups).toHaveLength(0)
  })
})

it('lzop172 batch accepts regular-file groups and rejects folders atomically',()=>{
  setActivePinia(createPinia());const store=useCompressionStore()
  const first=mockFile('first.txt',10),second=mockFile('second.txt',20),third=mockFile('third.txt',30)
  ;[first,second,third].forEach(f=>store.addFile(f))
  store.updateFileSettings(first.path,{...defaultOptions(),password:'secret',splitArchive:true,encryptFilenames:true,createSolidArchive:true})
  expect(store.applyBatchConfiguration([first.path,second.path],{format:'lzo'})).toBe(2)
  expect(store.selectedFiles[0].settings).toMatchObject({format:'lzo',password:'',splitArchive:true,encryptFilenames:false,createSolidArchive:false})
  expect(store.selectedFiles[1].settings?.format).toBe('lzo');expect(store.globalSettings.format).toBe('zip')
  const groupId=store.createGroup([second.path,third.path]);const global=JSON.stringify(store.globalSettings)
  expect(store.applyBatchConfiguration([first.path,groupId],{format:'lzo'})).toBe(2)
  expect(store.groups[0].settings?.format).toBe('lzo');expect(JSON.stringify(store.globalSettings)).toBe(global)
  const folder={...mockFile('folder',20),isDirectory:true};store.addFile(folder)
  const before=JSON.stringify(store.selectedFiles);expect(()=>store.applyBatchConfiguration([first.path,folder.path],{format:'lzo'})).toThrow('配置未修改')
  expect(JSON.stringify(store.selectedFiles)).toBe(before)
})

it('lzma1523 batch keeps per-file splits and refuses multi-file groups before changing anything',()=>{
  setActivePinia(createPinia());const store=useCompressionStore()
  const first=mockFile('first.bin',10),second=mockFile('second.bin',20),third=mockFile('third.bin',30)
  ;[first,second,third].forEach(f=>store.addFile(f))
  store.updateFileSettings(first.path,{...defaultOptions(),password:'secret',splitArchive:true,splitSize:'64',encryptFilenames:true,createSolidArchive:true})
  store.applyBatchConfiguration([first.path],{format:'lzma'})
  expect(store.selectedFiles.find(f=>f.path===first.path)?.settings).toMatchObject({format:'lzma',password:'',splitArchive:true,splitSize:'64',encryptFilenames:false,createSolidArchive:false})
  const groupId=store.createGroup([second.path,third.path]);const snapshot=JSON.stringify(store.selectedFiles)
  expect(()=>store.applyBatchConfiguration([first.path,groupId],{format:'lzma',level:9})).toThrow('配置未修改')
  expect(JSON.stringify(store.selectedFiles)).toBe(snapshot);expect(store.groups[0].settings).toBeUndefined()
})

it('lzma1524 batch preserves each password and split while clearing unsupported flags',()=>{
  setActivePinia(createPinia());const store=useCompressionStore(),first=mockFile('a.bin',10),second=mockFile('b.bin',20)
  ;[first,second].forEach(f=>store.addFile(f))
  store.updateFileSettings(first.path,{...defaultOptions(),password:'one',splitArchive:true,splitSize:'64',encryptFilenames:true,createSolidArchive:true})
  store.updateFileSettings(second.path,{...defaultOptions(),password:'two',splitArchive:true,splitSize:'32'})
  store.applyBatchConfiguration([first.path,second.path],{format:'tar.lzma.aes'})
  expect(store.selectedFiles[0].settings).toMatchObject({format:'tar.lzma.aes',password:'one',splitSize:'64',splitArchive:true,encryptFilenames:false,createSolidArchive:false})
  expect(store.selectedFiles[1].settings).toMatchObject({password:'two',splitSize:'32'})
  expect(store.globalSettings.format).toBe('zip')
  store.applyBatchConfiguration([first.path],{format:'tar.lzma'})
  expect(store.selectedFiles[0].settings).toMatchObject({format:'tar.lzma',password:'',splitArchive:true,splitSize:'64'})
  expect(store.selectedFiles[1].settings?.format).toBe('tar.lzma.aes')
})
it('zpaq1526 batch keeps per-row passwords and volume sizes and clears unsupported flags',()=>{
  setActivePinia(createPinia());const store=useCompressionStore(),first=mockFile('a.bin',10),second=mockFile('b.bin',20)
  ;[first,second].forEach(file=>store.addFile(file))
  store.updateFileSettings(first.path,{...defaultOptions(),password:'one',splitArchive:true,splitSize:'1',encryptFilenames:true,createSolidArchive:true})
  store.updateFileSettings(second.path,{...defaultOptions(),password:'two',splitArchive:true,splitSize:'2'})
  store.applyBatchConfiguration([first.path,second.path],{format:'zpaq'})
  expect(store.selectedFiles[0].settings).toMatchObject({format:'zpaq',password:'one',splitArchive:true,splitSize:'1',encryptFilenames:false,createSolidArchive:false})
  expect(store.selectedFiles[1].settings).toMatchObject({format:'zpaq',password:'two',splitArchive:true,splitSize:'2'})
  expect(store.globalSettings.format).toBe('zip')
})
it('lzma1524 single-file encrypted batch refuses directories atomically',()=>{
  setActivePinia(createPinia());const store=useCompressionStore(),first=mockFile('a.bin',10),folder={...mockFile('目录',20),isDirectory:true}
  ;[first,folder].forEach(f=>store.addFile(f))
  const snapshot=JSON.stringify(store.selectedFiles)
  expect(()=>store.applyBatchConfiguration([first.path,folder.path],{format:'lzma.aes',level:9})).toThrow('配置未修改')
  expect(JSON.stringify(store.selectedFiles)).toBe(snapshot)
})

  it('zip1538 LZMA batch edits ZIP only and preserves other inheritance, passwords and volumes',()=>{
    setActivePinia(createPinia())
    const store=useCompressionStore();store.globalSettings.format='7z';const files=['zip','zipx','other'].map(n=>mockFile(n,1));files.forEach(f=>store.addFile(f))
    store.updateFileSettings(files[0].path,{...defaultOptions(),password:'keep',splitArchive:true,splitSize:'2',zipMethod:'zstd'});store.updateFileSettings(files[1].path,{...defaultOptions(),format:'zipx'})
    const other=JSON.stringify(store.selectedFiles.slice(1)),global=JSON.stringify(store.globalSettings)
    expect(store.applyBatchConfiguration(files.map(f=>f.path),{zipMethod:'lzma'})).toBe(1);expect(store.selectedFiles[0].settings).toMatchObject({format:'zip',zipMethod:'lzma',password:'keep',splitSize:'2'})
    expect(JSON.stringify(store.selectedFiles.slice(1))).toBe(other);expect(JSON.stringify(store.globalSettings)).toBe(global)
  })

it('wim1539 inherited ESD is effectively solid and batch rejects losing passwords atomically',()=>{
 setActivePinia(createPinia());const store=useCompressionStore();store.globalSettings.format='esd';store.globalSettings.wimMethod='store';const first=mockFile('esd',1),second=mockFile('secret',1);store.addFile(first);store.addFile(second)
 expect(store.getEffectiveSettings(store.selectedFiles[0].settings)).toMatchObject({format:'esd',wimMethod:'solid'});expect(store.selectedFiles[0].settings).toBeUndefined();expect(store.globalSettings.wimMethod).toBe('store')
 store.updateFileSettings(second.path,{...defaultOptions(),password:'keep'});const before=JSON.stringify(store.selectedFiles);expect(()=>store.applyBatchConfiguration([first.path,second.path],{format:'esd'})).toThrow('ESD 不支持原生密码');expect(JSON.stringify(store.selectedFiles)).toBe(before)
 store.updateFileSettings(second.path,{...defaultOptions(),password:'',splitArchive:true,splitSize:'2',createSolidArchive:true});expect(store.applyBatchConfiguration([second.path],{format:'esd'})).toBe(1);expect(store.getEffectiveSettings(store.selectedFiles[1].settings)).toMatchObject({format:'esd',wimMethod:'solid',createSolidArchive:false,splitSize:'2'})
})


it('lzop173 preserves inherited volume choices and applies a selected size without changing defaults',()=>{
  setActivePinia(createPinia());const store=useCompressionStore()
  Object.assign(store.globalSettings,{format:'7z',password:'inherited',splitArchive:true,splitSize:'4',zipSplitMode:'standard'})
  const first=mockFile('first.txt',1),second=mockFile('second.txt',2),other=mockFile('other.txt',3)
  ;[first,second,other].forEach(f=>store.addFile(f));store.updateFileSettings(second.path,{...defaultOptions(),splitArchive:false,splitSize:'8'})
  const global=JSON.stringify(store.globalSettings)
  store.applyBatchConfiguration([first.path,second.path],{format:'lzo'})
  expect(store.selectedFiles[0].settings).toMatchObject({format:'lzo',password:'',splitArchive:true,splitSize:'4',zipSplitMode:'numeric'})
  expect(store.selectedFiles[1].settings).toMatchObject({format:'lzo',splitArchive:false,splitSize:'8',zipSplitMode:'numeric'})
  store.applyBatchConfiguration([first.path,second.path],{splitArchive:true,splitSize:'1'})
  expect(store.selectedFiles.slice(0,2).every(f=>f.settings?.splitArchive&&f.settings.splitSize==='1')).toBe(true)
  expect(store.selectedFiles[2].settings).toBeUndefined();expect(JSON.stringify(store.globalSettings)).toBe(global)
})
