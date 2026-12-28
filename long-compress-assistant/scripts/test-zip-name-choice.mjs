// End-to-end IPC check. Requires a disposable portable build and private_desktop.py.
import { launch, seven, work } from './portable-test-host.mjs'
import { join } from 'node:path'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'

// Modern 7-Zip writes Unicode hints alongside legacy names. Mask only the
// central hint ID in this fixture to emulate a legacy archive.
function withoutUnicodeHint(path) {
  const bytes = readFileSync(path)
  const end = bytes.lastIndexOf(Buffer.from([80, 75, 5, 6]))
  assert(end > 0)
  let pos = bytes.readUInt32LE(end+16)
  while (pos < end) {
    assert.equal(bytes.readUInt32LE(pos), 0x02014b50)
    let field = pos+46+bytes.readUInt16LE(pos+28)
    const limit = field+bytes.readUInt16LE(pos+30)
    while (field < limit) {
      if (bytes.readUInt16LE(field) === 0x7075) bytes.writeUInt16LE(0xbeef,field)
      field += 4+bytes.readUInt16LE(field+2)
    }
    pos = limit+bytes.readUInt16LE(pos+32)
  }
  return bytes
}

await launch([], async page => {
  let next = 871000
  const invoke = (cmd, args) => page.evaluate(({cmd,args,id}) => new Promise((resolve,reject) => {
    const remove = () => { delete window['_'+id]; delete window['_'+(id+1)] }
    window['_'+id] = value => { remove(); resolve(value) }
    window['_'+(id+1)] = error => { remove(); reject(new Error(cmd+' '+String(error))) }
    window.__TAURI_IPC__({cmd,...args,callback:id,error:id+1})
  }), {cmd,args,id:next+=2})
  if (process.argv.includes('--volumes')) await checkVolumes(invoke)
  else await checkEncrypted(invoke)
})

function extractionOptions(choice) {
  return {
    zip_name_choice:choice, preserve_paths:true, overwrite_existing:false, delete_after:false,
    preserve_timestamps:true, skip_corrupted:false, extract_only_newer:false, create_subdirectory:false,
  }
}

async function checkEncrypted(invoke) {
  const input = join(work, 'source')
  const target = join(work, '解压到此处')
  const archive = join(work, 'legacy.zip')
  const output = join(work, 'converted.7z')
  const password = 'name-fixture-12'
  const payload = '中文内容 — verified by bytes'
  const entry = '资料/报告.txt'
  mkdirSync(join(input, '资料'), {recursive: true})
  mkdirSync(target)
  writeFileSync(join(input, entry), payload)
  writeFileSync(join(input, '资料/其他.txt'), 'not selected')
  const run = args => execFileSync(seven, args, {cwd:input, windowsHide:true, stdio:'ignore'})
  run(['a', '-tzip', '-mcl=on', '-mcp=936', '-mem=AES256', '-p'+password, 'fixture.zip', '资料'])
  const bytes = withoutUnicodeHint(join(input, 'fixture.zip'))
  writeFileSync(archive, bytes)
  const report = await invoke('preview_zip_names', {filePath:archive, encoding:'cp936', browseId:'legacy-preview'})
  assert(report.choice && report.changed >= 2 && !report.conflicts)
  const source = {filePath:archive, zipNameChoice:report.choice, password}
  const listing = await invoke('browse_archive', source)
  assert(listing.entries.some(e=>e.path === entry))
  const text = await invoke('preview_archive_text', {...source, entryPath:entry, sourceRevision:listing.revision})
  assert.equal(text.content,payload)
  console.log('Corrected encrypted text and listing, exact content verified')
  const options = { ...extractionOptions(report.choice), selected_entries:[entry], pane_roots:[entry] }
  await invoke('extract_file', {filePath:archive,password,taskId:'name-selected',outputPath:target,options})
  assert.deepEqual(readdirSync(target),['报告.txt'])
  assert.equal(readFileSync(join(target,'报告.txt'),'utf8'),payload)
  console.log('File-pane selection extracted one file without its ancestors')
  await invoke('convert_archive', {taskId:'name-convert',sourcePath:archive,sourcePassword:password,
    sourceZipNameChoice:report.choice,outputPath:output,options:{format:'7z',level:3,preserve_paths:true,verify_after:true}})
  const verify = join(work,'verified')
  run(['x',output,'-o'+verify])
  assert.equal(readFileSync(join(verify,entry),'utf8'),payload)
  assert.equal(readFileSync(join(verify,'资料/其他.txt'),'utf8'),'not selected')
  console.log('Converted ZIP to 7Z and verified names and bytes with bundled 7-Zip')
  const stale = join(work,'stale')
  await assert.rejects(invoke('extract_file',{filePath:archive,password,taskId:'name-stale',outputPath:stale,
    options:{...options,zip_name_choice:{...report.choice,revision:'different'}}}),/重新预览|已变化/)
  assert(!existsSync(stale) || readdirSync(stale).length===0)
  assert.deepEqual(readFileSync(archive),bytes)
  console.log('Stale identity rejected without publishing, original archive unchanged')
}

async function checkVolumes(invoke) {
  const fixture = join(work, 'source')
  mkdirSync(fixture)
  const files = ['表紙.bin', '一覧表.bin']
  const data = files.map((name, index) => {
    const bytes = Buffer.alloc(310000 + index, index + 22)
    writeFileSync(join(fixture, name), bytes)
    return bytes
  })
  execFileSync(seven, ['a', '-tzip', '-mx0', '-mcl=on', '-mcp=932', 'raw.zip', ...files],
    {cwd:fixture, windowsHide:true, stdio:'ignore'})
  const bytes = withoutUnicodeHint(join(fixture, 'raw.zip'))
  const part = n => join(work, '資料.zip.' + String(n).padStart(3,'0'))
  const size = 240000
  const volume = n => bytes.subarray((n-1)*size,n*size)
  writeFileSync(part(1),volume(1))
  writeFileSync(part(3),volume(3))
  const request = {filePath:part(3),encoding:'cp932',browseId:'incomplete'}
  await assert.rejects(invoke('preview_zip_names',request), /缺|分卷|incomplete|missing/i)
  writeFileSync(part(2),volume(2))
  const report = await invoke('preview_zip_names',{...request,browseId:'complete'})
  assert(report.choice && report.changed === files.length)
  const listing = await invoke('browse_archive',{filePath:part(3),zipNameChoice:report.choice})
  assert.deepEqual(listing.entries.map(e=>e.path).sort(), [...files].sort())
  const target = join(work, 'output')
  mkdirSync(target)
  await invoke('extract_file',{taskId:'volumes',filePath:part(3),outputPath:target,
    options:{...extractionOptions(report.choice),parallel_zip:true}})
  assert.deepEqual(readdirSync(target).sort(),[...files].sort())
  files.forEach((name,index)=>assert.deepEqual(readFileSync(join(target,name)),data[index]))
  for (const n of [1,2,3]) assert.deepEqual(readFileSync(part(n)),volume(n))
  console.log('Missing middle volume blocked, CP932 via .003 extracted both files with parallel option')
}
