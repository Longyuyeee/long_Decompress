// Build a separate executable. Never repackage the installed edition as portable.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
process.chdir(root)
assert.equal(process.platform, 'win32')
assert.equal(process.arch, 'x64')
const runtime = 'long-compress-assistant'
const config = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8'))
// Keep Cargo's Tauri feature list in sync. The portable binary disables the updater before startup.
const env = { ...process.env }
delete env.TAURI_CONFIG
const run = (exe, args, cwd = root) => execFileSync(exe, args, {cwd, windowsHide:true, env, stdio:['ignore','pipe','inherit'], maxBuffer:32*1024*1024, encoding:'utf8'})
await build({ logLevel:'error' })
const messages = run('cargo', ['build', '--locked', '--release', '--message-format=json-render-diagnostics',
  '--manifest-path', 'src-tauri/Cargo.toml', '--features', 'custom-protocol,portable-preview', '--bin', runtime, '-j', '3'])
const artifact = messages.trim().split(/\r?\n/).map(line => JSON.parse(line))
  .find(msg => msg.reason === 'compiler-artifact' && msg.target.name === runtime && msg.executable)
assert(artifact?.features.includes('portable-preview') && artifact.features.includes('custom-protocol'))
assert(!artifact.features.includes('desktop-e2e'))
const exe = readFileSync(artifact.executable)
assert(exe.includes('便携版不使用安装版更新包') && !exe.includes('LONG_DECOMPRESS_E2E_INSTANCE_ID'))
mkdirSync('test-results', {recursive:true})
const work = mkdtempSync(join(root, 'test-results', 'portable-'))
const stage = join(work, 'Long-Decompress-Portable')
mkdirSync(stage)
copyFileSync(artifact.executable, join(stage, 'Long解压.exe'))
copyFileSync('../LICENSE', join(stage, 'LICENSE'))
// Only tracked engine resources, including redistributable notices and sources.
const files = run('git', ['ls-files', '-z', '--', 'src-tauri/resources']).split('\0').filter(Boolean)
const engines = new Set()
for (const file of files) {
  const match = /^src-tauri\/resources\/([a-z]+-engine)\//.exec(file)
  if (!match) continue
  engines.add(match[1])
  const target = join(stage, file.slice('src-tauri/'.length))
  mkdirSync(dirname(target), {recursive:true})
  copyFileSync(file, target)
}
assert.deepEqual([...engines].sort(), ['alz','archive','egg','pdf','video','wim','zpaq'].map(name => name + '-engine'))
const sevenZip = resolve('src-tauri/resources/archive-engine/7z.exe')
const zip = join(work, 'Long-Decompress_' + config.package.version + '_portable_x64.zip')
run(sevenZip, ['a', '-tzip', '-mx=3', zip, 'Long-Decompress-Portable'], work)
const unpack = join(work, '解压 测试')
run(sevenZip, ['x', zip, '-o' + unpack], work)
const extracted = join(unpack, 'Long-Decompress-Portable')
const app = join(extracted, 'Long解压.exe')
for (const engine of ['pdf','video']) {
  const report = join(work, engine + '.json')
  run(app, ['--internal-' + engine + '-engine-preflight-report', report], work)
  assert.equal(JSON.parse(readFileSync(report, 'utf8')).passed, true)
}
assert(!existsSync(join(extracted, 'Data')))
assert.deepEqual(readFileSync(app),exe)
const packed = join(work, '资料.zip')
const bundled = join(extracted, 'resources', 'archive-engine', '7z.exe')
run(bundled, ['a', '-tzip', packed, 'LICENSE'], extracted)
run(bundled, ['x', packed, '-o' + work], work)
assert.deepEqual(readFileSync(join(work,'LICENSE')), readFileSync('../LICENSE'))
console.log(JSON.stringify({zip, engines:[...engines], pdf:true, video:true, zipRoundTrip:true}))
