// Opt-in original producer fixtures for the isolated Windows desktop.
import { execFileSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { copyFileSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'

function manifest(root) {
  return readdirSync(root, {recursive:true}).sort().map(name => {
    const file = join(root, name)
    if (statSync(file).isDirectory()) return [name, 'directory']
    const data = readFileSync(file)
    return [name, data.length, createHash('sha256').update(data).digest('hex')]
  })
}

export function prepareVolumes(dir, secret, selected) {
  const cases = []
  const add = (format, mode) => {
    const encrypted = mode !== 'plain'
    const id = format + '-' + mode
    const root = join(dir, id)
    const source = join(root, '来源'), original = join(root, '原卷'), input = join(root, '下载')
    const output = join(root, '取回'), reference = join(root, '对照')
    for (const path of [source, original, input, output, reference]) mkdirSync(path, {recursive:true})
    mkdirSync(join(source, '中文目录', '空目录'), {recursive:true})
    writeFileSync(join(source, '中文目录', '资料.bin'), randomBytes(170123))
    writeFileSync(join(source, '说明.txt'), '资料清单与交付说明\n'.repeat(120))
    const expected = manifest(source)
    const run = (exe, args, cwd) => execFileSync(exe, args, {cwd, windowsHide:true, timeout:60000})
    const bz = process.env.LONG_BANDIZIP || 'E:/Bandzip/Bandizip/bz.exe'
    const pw = encrypted ? ['-p:' + secret] : []
    const rar = format.startsWith('rar'), old = format === 'rar4-old'
    const archive = join(original, '收到的资料.' + (rar ? 'rar' : format))
    const zip = format === 'zip' || format === 'zipx'
    const step = zip ? 'volume-zip' : rar ? 'volume-rar' : 'volume-7z'
    if (zip) {
      run(bz, ['c','-fmt:' + format,'-l:5','-v:65536','-r',...pw,archive,'.\\*'], source)
    } else if (rar) {
      const legacy = process.env.LONG_RAR4 || resolve('test-results/rar4-1419-tools/rar624/Rar.exe')
      const modern = process.env.LONG_RAR5 || 'E:/Winrar/Rar.exe'
      const rar4 = format.startsWith('rar4')
      run(rar4 ? legacy : modern,['a','-cfg-','-idq','-m0','-v64k','-r',...(rar4?['-ma4']:[]),
        ...(old?['-vn']:[]),...(encrypted?[(mode==='header'?'-hp':'-p')+secret]:[]),archive,'*'],source)
    } else {
      run(resolve('src-tauri/resources/archive-engine/7z.exe'),
        ['a','-t7z','-mx=5','-v64k',...(encrypted ? ['-p'+secret,mode==='header'?'-mhe=on':'-mhe=off'] : []),archive,'*'],source)
    }
    const first = '收到的资料.' + (rar ? old?'rar':'part1.rar' : format + (zip ? '' : '.001'))
    run(bz, ['x',...pw,join(original,first)], reference)
    assert.deepEqual(manifest(reference), expected)
    const names = readdirSync(original).sort((a,b)=>a===first?-1:b===first?1:a.localeCompare(b,'en',{numeric:true}))
    assert(names.length >= 3 && names.includes(first))
    const middle = zip ? names[2] : names[1]
    // Encrypted RAR headers cannot declare a missing tail before decryption.
    // Exercise an observable interior gap for this case.
    const tail = zip ? first : rar && mode==='header' ? names[1] : names.at(-1)
    for (const name of names) if (name!==tail) copyFileSync(join(original,name),join(input,name))
    if (zip) writeFileSync(join(input,tail), readFileSync(archive).subarray(0,-10))
    const incomplete = manifest(input), originals = manifest(original)
    cases.push({
      config:{step, id, encrypted, output, source:join(input,middle===tail ? names.at(-1) : middle),
        first:join(input,first), count:names.length, missing:rar ? join(input,tail) : null},
      restore() {
        assert.deepEqual(manifest(input), incomplete)
        assert.deepEqual(manifest(output), [])
        copyFileSync(join(original,tail),join(input,tail))
      },
      verify() {
        assert.deepEqual(manifest(input), originals)
        assert.deepEqual(manifest(original), originals)
        assert.deepEqual(manifest(output), expected)
      },
    })
  }
  if (selected.includes('volume-zip')) {
    for (const format of ['zip','zipx']) for (const mode of ['plain','password']) add(format,mode)
  }
  if (selected.includes('volume-7z')) {
    for (const mode of ['plain','password','header']) add('7z',mode)
  }
  if (selected.includes('volume-rar')) {
    for (const format of ['rar4-old','rar4','rar5']) for (const mode of ['plain','password','header']) add(format,mode)
  }
  return cases
}
