// Opt-in original producer fixtures for the isolated Windows desktop.
import { execFileSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { copyFileSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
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
  const add = (format, encrypted) => {
    const id = format + (encrypted ? '-password' : '-plain')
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
    const first = '收到的资料.' + format
    const archive = join(original, first)
    run(bz, ['c','-fmt:' + format,'-l:5','-v:65536','-r',...pw,archive,'.\\*'], source)
    run(bz, ['x',...pw,archive], reference)
    assert.deepEqual(manifest(reference), expected)
    const names = readdirSync(original).sort()
    assert(names.length >= 3 && names.includes(first))
    const middle = names.filter(name => name !== first)[1]
    for (const name of names) copyFileSync(join(original,name),join(input,name))
    writeFileSync(join(input,first), readFileSync(archive).subarray(0,-10))
    const incomplete = manifest(input), originals = manifest(original)
    cases.push({
      config:{id, encrypted, output, source:join(input,middle), first:join(input,first), count:names.length},
      restore() {
        assert.deepEqual(manifest(input), incomplete)
        assert.deepEqual(manifest(output), [])
        copyFileSync(archive,join(input,first))
      },
      verify() {
        assert.deepEqual(manifest(input), originals)
        assert.deepEqual(manifest(original), originals)
        assert.deepEqual(manifest(output), expected)
      },
    })
  }
  if (selected.includes('volume-zip')) {
    for (const format of ['zip','zipx']) for (const password of [false,true]) add(format,password)
  }
  return cases
}
