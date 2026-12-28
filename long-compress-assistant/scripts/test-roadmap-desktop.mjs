// Run with node scripts/test-roadmap-desktop.mjs on Windows.
// Uses an isolated desktop-e2e instance. Run --only=tray-wake on a private Windows desktop. It exercises native restores.
import { execFileSync, spawn } from 'node:child_process'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { appendFileSync, chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import zlib, { deflateSync } from 'node:zlib'
import { build, preview } from 'vite'
import { prepareVolumes } from './volume-interop.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
process.chdir(root)
assert.equal(process.platform, 'win32')
const port = 17649
const origin = 'http://127.0.0.1:' + port
const optimized = process.argv.includes('--optimized')
const runtime = join(root, 'src-tauri', 'target', optimized ? 'release' : 'debug')
const exe = join(runtime, 'long-compress-assistant.exe')
const engine = join(root, 'src-tauri/resources/archive-engine/7z.exe')
const token = randomUUID()
const env = { ...process.env, TAURI_CONFIG: JSON.stringify({ build: { devPath: origin } }) }
if (!process.argv.includes('--built')) {
  // The unoptimized Tauri dispatcher exceeds the MSVC default main-thread stack.
  // Increase the reservation only on the test executable, leaving release builds alone.
  execFileSync('cargo', ['rustc', ...(optimized ? ['--release'] : []), '--locked', '--manifest-path', 'src-tauri/Cargo.toml',
    '--features', 'desktop-e2e', '--bin', 'long-compress-assistant', '-j', '3', ...(optimized ? [] : ['--', '-C', 'link-arg=/STACK:16777216'])],
    { env, stdio: 'inherit', windowsHide: true })
}
assert(existsSync(exe) && existsSync(engine))
function checkTestBinary() {
  const binary=readFileSync(exe)
  assert(binary.includes(origin) && binary.includes('LONG_DECOMPRESS_E2E_DATA_DIR'),
    'Rebuild the isolated desktop test binary first (omit --built)')
}
checkTestBinary()
mkdirSync('test-results', {recursive:true})
const dir = mkdtempSync(join(root, 'test-results/roadmap-'))
const path = (...parts) => join(dir, ...parts)
const home = path('app')
const marker = path('visibility.txt')
const dist = path('web')
for (const name of ['app', 'web', 'backups', '取回', '补齐', '嵌套', '恢复', '改名', '交付', '未展开', '中止']) mkdirSync(path(name))
const selected = process.argv.filter(value => value.startsWith('--only=')).flatMap(value => value.slice(7).split(','))
const idle = selected.some(name => ['idle', 'cpu', 'once-idle', 'password-idle','scheduled-wait','queue-idle'].includes(name))
if (idle) assert.equal(selected.length,1)
// Seed only the disposable desktop database. Node 22.13+ for this scenario.
const sqlite = selected.includes('queue-idle') ? await import('node:sqlite') : null
const desktopEnv = {...env, WEBVIEW2_USER_DATA_FOLDER:path('webview'), LONG_DECOMPRESS_E2E_DATA_DIR:home, LONG_DECOMPRESS_E2E_INSTANCE_ID:token}
const trayWake = selected.includes('tray-wake')
if (trayWake) {
  assert(process.env.LONG_PRIVATE_DESKTOP, 'Launch tray-wake via python scripts/test-tray-wake.py')
  assert.equal(selected.length, 1)
  desktopEnv.LONG_E2E_TRAY_LOG = path('suspended.txt')
  mkdirSync(path('唤醒'))
  mkdirSync(path('休眠监控'))
}
const secret = 'sample-' + randomUUID()
const data = randomBytes(220000)
const digest = input => createHash('sha256').update(input).digest('hex')
writeFileSync(path('资料.bin'), data)
function pack(name, files, flags = []) {
  execFileSync(engine, ['a', '-tzip', '-mx=0', ...flags, name, ...files], {cwd:dir,windowsHide:true,stdio:'pipe'})
}
pack('工作.zip', ['资料.bin'], ['-p'+secret, '-mem=AES256', '-v64k'])
const parts = readdirSync(dir).filter(name=>name.startsWith('工作.zip.')).sort()
assert(parts.length >= 3)
for (const file of parts) {
  copyFileSync(path(file), path('改名', file.replace('工作','项目')))
  if (!file.endsWith('.002')) copyFileSync(path(file), path('补齐', file))
}
pack('资料.zip', ['资料.bin'], ['-p'+secret, '-mem=AES256'])
if (trayWake) pack('唤醒/样本.zip', ['资料.bin'])
pack('内层.zip', ['资料.zip'])
pack('外层.zip', ['内层.zip'])
if (selected.includes('queue-idle')) mkdirSync(path('空闲监控'))
if (selected.includes('watch-output')) {
  mkdirSync(path('自动接收','已交付'),{recursive:true})
  copyFileSync(path('内层.zip'),path('自动接收','第一份.zip'))
}
const drafts = selected.includes('draft-delivery')
if (drafts) {
  assert.equal(selected.length,1)
  for (let i=0;i<8;i++) mkdirSync(path('组'+i))
  for (const batch of ['甲','乙']) mkdirSync(path(batch))
  for (let i=0;i<3;i++) {
    writeFileSync(path(i+'.txt'),'draft-'+i)
    pack(i+'.zip',[i+'.txt'])
  }
}
if (selected.includes('queue-edit')) {
  mkdirSync(path('复核结果'))
  for (const version of ['A','B']) {
    writeFileSync(path('核对.txt'),version)
    pack('排队'+version+'.zip',['核对.txt'])
  }
  utimesSync(path('排队A.zip'),1600000000,1600000000)
}
if (selected.includes('delivery-time')) {
  const files=Array.from({length:128},(_,i)=>'附件'+i+'.txt')
  for (const name of files) writeFileSync(path(name),'delivery:'+name)
  writeFileSync(path('大附件.bin'),Buffer.alloc(64*1024*1024,85))
  pack('小件.zip',files)
  pack('大件.zip',['大附件.bin'])
}
if (!selected.length || selected.includes('failed-summary')) {
  // A complete inner ZIP remains after losing the outer directory's last 10 bytes.
  writeFileSync(path('未下完.zip'), readFileSync(path('外层.zip')).subarray(0,-10))
  mkdirSync(path('失败输出'))
}
const launchFiles = ['带 空格 外层.zip', '目标.zipx', '内层.zip', '带 空格 外层.zip']
copyFileSync(path('外层.zip'), path(launchFiles[0]))
writeFileSync(path('嵌套','内层.zip'), 'old')
pack('保留.zip', ['资料.bin'], ['-p'+randomUUID(), '-mem=AES256'])
pack('含锁定包.zip', ['保留.zip'])
writeFileSync(path('未展开','保留.zip'),'old')
if (!selected.length || selected.includes('cancel')) {
  const children = Array.from({length:8},(_,i)=>'子包-'+i+'.zip')
  for (const file of children) copyFileSync(path('内层.zip'),path(file))
  pack('可中止.zip',children)
}
writeFileSync(path('说明.txt'), 'original')
pack('目标.zipx', ['说明.txt'])
copyFileSync(join(root,'src-tauri/icons/icon.png'),path('透明.png'))
copyFileSync(join(root,'tests/fixtures/media/videos/h264-vfr-audio-rotation-subtitles.mp4'),path('字幕.mp4'))
if (!selected.length || selected.includes('multi-audio')) {
  execFileSync(join(root,'src-tauri/resources/video-engine/ffmpeg.exe'),[
    '-v','error','-nostdin','-i',path('字幕.mp4'),'-t','0.23','-i',path('字幕.mp4'),
    '-map','0:v:0','-map','1:a:0','-map','0:a:0',
    '-c','copy','-disposition:a:0','0','-disposition:a:1','default',path('双音轨.mp4'),
  ],{windowsHide:true,stdio:'pipe'})
}
mkdirSync(path('批量输出'))
const imageNames=Array.from({length:24},(_,i)=>'批量-'+i+'.png')
if (!selected.length || selected.includes('image-batch')) {
  for (const name of imageNames) copyFileSync(path('透明.png'),path(name))
}
function signFixture(pdf) {
  // Sign the two ranges around a fixed-size Contents placeholder. The test
  // certificate and key stay in memory and are never added to a trust store.
  const marker='/Contents <'+'0'.repeat(16384)+'>'
  const start=pdf.indexOf(marker)+'/Contents '.length
  const end=start+16386
  assert(pdf.includes(marker))
  const lengths=[start,end,pdf.length-end].map(size=>String(size).padStart(10,'0')).join(' ')
  pdf=pdf.replace('0000000000 0000000000 0000000000',lengths)
  const payload=Buffer.from(pdf.slice(0,start)+pdf.slice(end),'ascii')
  const script=[
    "$ErrorActionPreference='Stop'",
    'Add-Type -AssemblyName System.Security',
    '$key=[System.Security.Cryptography.RSACng]::new(2048)',
    '$req=[System.Security.Cryptography.X509Certificates.CertificateRequest]::new("CN=Long Local PDF Fixture",$key,[System.Security.Cryptography.HashAlgorithmName]::SHA256,[System.Security.Cryptography.RSASignaturePadding]::Pkcs1)',
    '$now=[DateTimeOffset]::UtcNow',
    '$cert=$req.CreateSelfSigned($now.AddMinutes(-1),$now.AddHours(1))',
    '$content=[System.Security.Cryptography.Pkcs.ContentInfo]::new([Convert]::FromBase64String([Console]::In.ReadToEnd()))',
    '$cms=[System.Security.Cryptography.Pkcs.SignedCms]::new($content,$true)',
    '$signer=[System.Security.Cryptography.Pkcs.CmsSigner]::new($cert)',
    '$cms.ComputeSignature($signer,$true)',
    '$cms.CheckSignature($true)',
    '[Console]::Write([Convert]::ToBase64String($cms.Encode()))',
    '$cert.Dispose()',
    '$key.Dispose()',
  ].join('\n')
  const encoded=execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],
    {input:payload.toString('base64'),windowsHide:true,encoding:'utf8',timeout:30000})
  const signature=Buffer.from(encoded,'base64').toString('hex')
  assert(signature.length>0 && signature.length<=16384)
  return pdf.slice(0,start+1)+signature.padEnd(16384,'0')+pdf.slice(end-1)
}
function samplePdf(kind) {
  const stream = '0.2 0.4 0.6 rg 50 50 100 100 re f\n'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << >> /Contents 4 0 R >>',
    '<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream',
  ]
  if (kind==='signature' || kind==='signed') {
    // An actual PDF signature field, no signing certificate or signed personal data.
    objects[0]='<< /Type /Catalog /Pages 2 0 R /AcroForm << /Fields [5 0 R] /SigFlags 3 >> >>'
    objects[2]=objects[2].replace('/Contents','/Annots [5 0 R] /Contents')
    objects.push('<< /Type /Annot /Subtype /Widget /FT /Sig /T (Approval) /Rect [10 10 100 50] /P 3 0 R >>')
    if (kind==='signed') {
      objects[4]=objects[4].replace('/FT /Sig','/FT /Sig /V 6 0 R')
      objects.push('<< /Type /Sig /Filter /Adobe.PPKLite /SubFilter /adbe.pkcs7.detached /ByteRange [0 0000000000 0000000000 0000000000] /Contents <'+'0'.repeat(16384)+'> >>')
    }
  } else if (kind==='scan') {
    const pixels=Buffer.alloc(512*768,255)
    for(let y=40;y<720;y+=24) pixels.fill(32,y*512+30,y*512+485)
    const image=deflateSync(pixels).toString('latin1')
    objects[2]=objects[2].replace('/Resources << >>','/Resources << /XObject << /Im0 5 0 R >> >>')
    const page='q 600 0 0 800 0 0 cm /Im0 Do Q\n'
    objects[3]='<< /Length '+page.length+' >>\nstream\n'+page+'endstream'
    objects.push('<< /Type /XObject /Subtype /Image /Width 512 /Height 768 /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length '+image.length+' >>\nstream\n'+image+'\nendstream')
  }
  let pdf = '%PDF-1.4\n'
  let xref = 'xref\n0 '+(objects.length+1)+'\n0000000000 65535 f \n'
  objects.forEach((obj,i)=>{
    xref += String(pdf.length).padStart(10,'0')+' 00000 n \n'
    pdf += (i+1)+' 0 obj\n'+obj+'\nendobj\n'
  })
  return pdf+xref+'trailer\n<< /Size '+(objects.length+1)+' /Root 1 0 R >>\nstartxref\n'+pdf.length+'\n%%EOF\n'
}
writeFileSync(path('单页.pdf'),samplePdf(),'ascii')
writeFileSync(path('签名栏.pdf'),samplePdf('signature'),'ascii')
if (!selected.length || selected.includes('signed-pdf')) {
  writeFileSync(path('已签署.pdf'),signFixture(samplePdf('signed')),'ascii')
}
writeFileSync(path('扫描页.pdf'),samplePdf('scan'),'latin1')
// Small generated PNG fixtures with distinct dimensions let the desktop test
// catch a stale preview even if the file name has already changed.
function previewPattern(index) {
  const width = 960 + index, height = 640
  function chunk(type, payload) {
    const bytes = Buffer.concat([Buffer.from(type), payload])
    const result = Buffer.alloc(bytes.length + 8)
    result.writeUInt32BE(payload.length)
    bytes.copy(result, 4)
    result.writeUInt32BE(zlib.crc32(bytes), bytes.length + 4)
    return result
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width)
  header.writeUInt32BE(height, 4)
  header[8] = 8 // 8-bit grayscale
  const pixels = Buffer.alloc((width + 1) * height)
  for (let y=0; y<height; y++) {
    const start = y * (width + 1) + 1
    pixels.fill((index * 13 + y) % 256, start, start + width)
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'), chunk('IHDR',header),
    chunk('IDAT',deflateSync(pixels)), chunk('IEND',Buffer.alloc(0))])
}
const variedPreviews = process.argv.includes('--varied-previews')
const previewStress = variedPreviews || process.argv.includes('--preview-stress')
const previewRows = Array.from({length:18}, (_,i)=>i*112)
if (!selected.length || selected.includes('browser') || selected.includes('cpu')) {
  mkdirSync(path('目录'))
  for (let i=0; i<2048; i++) {
    const file=String(i).padStart(4,'0')
    const index=previewRows.indexOf(i)
    if (variedPreviews && index!==-1) writeFileSync(path('目录',file+'.png'),previewPattern(index))
    else if (i===0) copyFileSync(path('透明.png'),path('目录','0000.png'))
    else writeFileSync(path('目录',file+'.txt'),'row-'+i)
  }
  if (selected.includes('cpu')) {
    for (let i=0; i<128; i++) writeFileSync(path('目录',i+'.md'),'existing-'+i)
  }
}
const originals = ['单页.pdf','透明.png','字幕.mp4','签名栏.pdf','扫描页.pdf','已签署.pdf','双音轨.mp4',...imageNames]
  .filter(name=>existsSync(path(name))).map(name=>[name,digest(readFileSync(path(name)))])
const sourceBefore = digest(readFileSync(path('资料.zip')))
const targetBefore = digest(readFileSync(path('目标.zipx')))
const volumes = prepareVolumes(dir,secret,selected)
const xzStreams = selected.includes('xz-streams')
const xzControl = action => execFileSync('python', ['scripts/zipx-stream-desktop.py',action,path('多流')],
  {cwd:root, windowsHide:true, timeout:120000})
if (xzStreams) xzControl('prepare')
const zstdStreams = selected.includes('zstd-skips')
const zstdControl = action => execFileSync('python', ['scripts/zip-zstd-skips-1105.py',action,path('附加帧')],
  {cwd:root, windowsHide:true, timeout:120000})
if (zstdStreams) zstdControl('prepare')
const dictionary = selected.includes('zstd-dictionary')
const dictionarySelection = selected.includes('zstd-selection')
const dictSource = name => join(root,'tests/fixtures/archives/zip-zstd-dictionary-1106',name)
const dictPath = (...parts) => path('字典',...parts)
const dictionaryInputs = new Map()
if (dictionarySelection) {
  mkdirSync(path('字典选取'))
  for (const name of ['entries.zip','frames.zip','orders.dict','other.dict']) {
    copyFileSync(dictSource(name), path('字典选取', name))
  }
  for (const [name, source] of [['largeA.dict','orders.dict'], ['largeB.dict','other.dict']]) {
    const original = readFileSync(dictSource(source))
    // Keep the trained header and trailing dictionary content in place.
    const large = Buffer.alloc(8 * 1024 * 1024)
    original.copy(large)
    original.copy(large, large.length - original.length)
    writeFileSync(path('字典选取', name), large)
  }
  for (let i=0; i<13; i++) mkdirSync(path('字典选取', String(i)))
}
if (dictionary) {
  mkdirSync(dictPath())
  const zip = readFileSync(dictSource('orders.zip'))
  for (const [name,data] of [
    ['订单.zip',zip], ['下载.zip.001',zip.subarray(0,630)], ['下载.zip.002',zip.subarray(630)],
    ['订单号码表.dict',readFileSync(dictSource('orders.dict'))], ['另一套号码表.dict',readFileSync(dictSource('other.dict'))],
  ]) {
    dictionaryInputs.set(name,digest(data))
    writeFileSync(dictPath(name),data)
  }
  for (const name of ['正常','缺字典','选错','分片']) mkdirSync(dictPath(name))
  mkdirSync(dictPath('已有','订单'),{recursive:true})
  writeFileSync(dictPath('已有','订单','明细.txt'),'之前的订单')
}
const profileVolumes = (selected.includes('nested') || volumes.length > 0 || xzStreams || zstdStreams || dictionary) && process.argv.includes('--measure-volumes')
const config = { profileVolumes, volumes:volumes.map(item=>item.config), dir, secret, token, selected, launchFiles, previewStress, previewRows:variedPreviews ? previewRows : null, hash:digest(data), sourceBefore, targetBefore }
process.env.VITE_DESKTOP_E2E = '1'
const testPlugin = {
  name:'roadmap-desktop',
  enforce:'pre',
  transform(source, id) {
    if (id.replaceAll('\\','/').endsWith('/src/main.ts')) {
      return source + '\nimport { runChecks } from "../scripts/roadmap-desktop-cases.js";\nrunChecks(' + JSON.stringify(config) + ')\n'
    }
  },
}
await build({plugins:[testPlugin], build:{outDir:dist,minify:optimized},logLevel:'error'})
let finish
let reopening = false
let launchingArchives = !selected.length || selected.includes('explorer-open')
let originalEntryFile
const planned = selected.length ? selected : [
  'vault','protection','identity','volumes','nested','retained','cancel','failed-summary','image','image-batch','pdf','pdf-guard','signed-pdf','video','multi-audio','transfer','browser','rotation',
]
const results = []
let writing
// Measure only this isolated process and its WebView descendants.
function desktopFootprint(pid) {
  assert(Number.isInteger(pid) && pid>0)
  const script = [
    '$rows = Get-CimInstance Win32_Process -Filter "Name = \'msedgewebview2.exe\' OR ProcessId = '+pid+'"',
    // The browser can exit before its renderer. Find orphaned children by
    // this run's unique WebView2 profile as well as by the live parent chain.
    '$ids = @('+pid+') + @($rows | Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf($env:ROADMAP_PROFILE, [StringComparison]::OrdinalIgnoreCase) -ge 0 } | Select-Object -ExpandProperty ProcessId)',
    'do { $count = $ids.Count; $ids += @($rows | Where-Object { $_.ParentProcessId -in $ids -and $_.ProcessId -notin $ids } | Select-Object -ExpandProperty ProcessId) } while ($ids.Count -gt $count)',
    '$own = @($rows | Where-Object { $_.ProcessId -in $ids })',
    '$time = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()',
    '$working = if ($own.Count -gt 0 -and $env:ROADMAP_IDLE -eq "1") { (Get-CimInstance Win32_PerfFormattedData_PerfProc_Process | Where-Object { $_.IDProcess -in $ids } | Measure-Object WorkingSetPrivate -Sum).Sum }',
    '$bytes = @{app=0L;browser=0L;renderer=0L;gpu=0L;utility=0L;other=0L}',
    '$read = 0L; $written = 0L; $cpu = 0L; $appCpu = 0L; $handles = 0',
    'foreach ($row in $own) {',
    '  $role = if ($row.ProcessId -eq '+pid+') { "app" }',
    '    elseif ($row.CommandLine -match "--type=gpu-process") { "gpu" }',
    '    elseif ($row.CommandLine -match "--type=renderer") { "renderer" }',
    '    elseif ($row.CommandLine -match "--type=utility") { "utility" }',
    '    elseif (!$row.CommandLine -or $row.CommandLine -match "--type=") { "other" }',
    '    else { "browser" }',
    '  $bytes[$role] += [long]$row.PrivatePageCount',
    '  $ticks = [long]$row.UserModeTime + [long]$row.KernelModeTime',
    '  $cpu += $ticks',
    '  $read += [long]$row.ReadTransferCount; $written += [long]$row.WriteTransferCount',
    '  if ($role -eq "app") { $appCpu = $ticks; $handles = $row.HandleCount }',
    '}',
    '$groups = @{}',
    'foreach ($key in $bytes.Keys) { $groups[$key] = [math]::Round($bytes[$key]/1MB,1) }',
    '$sample = @{processes=$own.Count; privateMiB=[math]::Round(($bytes.Values | Measure-Object -Sum).Sum/1MB,1); byRoleMiB=$groups}',
    'if ($null -ne $working) { $sample += @{readBytes=$read; writtenBytes=$written; privateWorkingMiB=[math]::Round($working/1MB,1); appHandles=$handles; cpuMs=$cpu/10000; appCpuMs=$appCpu/10000; timeMs=$time; pids=@($own.ProcessId | Sort-Object)} }',
    '$sample | ConvertTo-Json -Compress',
  ].join('\n')
  return JSON.parse(execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],
    {windowsHide:true,encoding:'utf8',timeout:30000,env:{...process.env,ROADMAP_PROFILE:path('webview'),ROADMAP_IDLE:idle||profileVolumes?'1':'0'}}))
}
const samples=[]
const shutdowns=[]
let observedSleeps = 0
async function activateTray(action) {
  if (action !== 'baseline') {
    const log = desktopEnv.LONG_E2E_TRAY_LOG
    const count = () => existsSync(log) ? readFileSync(log,'utf8').split(/\r?\n/).filter(s=>s==='asleep').length : 0
    const until = Date.now() + 18000
    while (count() <= observedSleeps && Date.now() < until) {
      await new Promise(resolve=>setTimeout(resolve,75))
    }
    assert.equal(count(), ++observedSleeps, 'Expected WebView2 suspension before '+action)
  }
  const args = {baseline:[],restore:[],open:[path('内层.zip')],extract:['--extract-here',path('唤醒','样本.zip')],quit:['--desktop-e2e-tray-quit']}[action]
  const start = Date.now()
  execFileSync(exe,args,{cwd:root,env:desktopEnv,windowsHide:true,timeout:10000})
  console.log(JSON.stringify({action,observedSleeps,forwardMs:Date.now()-start}))
  return start
}
const control = {
  name:'roadmap-report',
  configurePreviewServer(server) {
    server.middlewares.use((req,res,next) => {
      if (req.url !== '/'+token) return next()
      if (req.method !== 'POST' || req.headers.origin !== origin) { res.writeHead(403); res.end(); return }
      let input = ''
      req.on('data', b=>{ input += b; if(input.length>8192) req.destroy() })
      req.on('end', () => {
        try {
          const event = JSON.parse(input)
          const response = text => res.end(JSON.stringify(text))
          if (event.step === 'init') {
            assert.equal(readFileSync(marker,'utf8'), 'hidden')
            assert(existsSync(join(home, 'data.db')))
            response(launchingArchives ? 'explorer-open' : reopening ? 'reopen' : 'init')
          } else if (trayWake && event.step === 'tray-guard') {
            setTimeout(()=>{
              const entries = readFileSync(desktopEnv.LONG_E2E_TRAY_LOG, 'utf8').trim().split(/\r?\n/)
              if (entries.length !== observedSleeps) {
                execFileSync(exe,[],{cwd:root,env:desktopEnv,windowsHide:true,timeout:10000})
                response(false)
              } else {
                console.log(JSON.stringify({awake:event.reason}))
                response(true)
              }
            },3800)
          } else if (trayWake && event.step === 'tray-activate') {
            activateTray(event.action).then(response).catch(error=>{
              console.error(error.message)
              response(null)
            })
          } else if (trayWake && event.step === 'tray-metrics') {
            console.log(JSON.stringify(event))
            response('ok')
          } else if (sqlite && event.step === 'queue-seed') {
            const db=new sqlite.DatabaseSync(join(home,'data.db'),{open:true})
            try {
              db.exec('PRAGMA busy_timeout=5000; BEGIN IMMEDIATE')
              const add=db.prepare('INSERT INTO workflow_trigger_queue VALUES(?,?,?,?,?,?,?)')
              for(let i=0;i<500;i++){
                const id=String(i), stamp=new Date(1700000000000+i).toISOString()
                const item={id,ruleId:'old',ruleName:'历史',state:'completed',sourceKey:id,revision:'one',
                  paths:[path('已完成',id+'.zip')],plan:event.plan,outputDirectory:path('交付'),reason:'',createdAt:stamp,runId:id}
                add.run(id,'old',id,'one',item.state,JSON.stringify(item),stamp)
              }
              db.exec('COMMIT')
            }finally{db.close()}
            response('ok')
          } else if (sqlite && event.step === 'queue-wake') {
            copyFileSync(path('内层.zip'),path('空闲监控','新资料.zip'))
            response('ok')
          } else if (idle && event.step === 'restore') {
            execFileSync(exe,[],{cwd:root,env:desktopEnv,windowsHide:true,timeout:15000})
            response('ok')
          } else if (selected.includes('watch-output') && event.step === 'watch-next') {
            copyFileSync(path('内层.zip'),path('自动接收','已交付','外部生成.zip'))
            copyFileSync(path('内层.zip'),path('自动接收','第二份.zip'))
            response('ok')
          } else if (selected.includes('queue-edit') && event.step === 'rewrite-input') {
            const file=path('排队A.zip')
            const before=statSync(file,{bigint:true})
            writeFileSync(file,readFileSync(path('排队B.zip')))
            utimesSync(file,1600000000,1600000000)
            const after=statSync(file,{bigint:true})
            for(const key of ['ino','size','mtimeNs']) assert.equal(after[key],before[key])
            response('ok')
          } else if (event.step === 'memory') {
            const sample={stage:event.stage,optimized,variedPreviews,...desktopFootprint(child.pid)}
            if (idle || profileVolumes) {
              sample.visibility=event.visibility
              sample.animations=event.animations
              if (event.stage.endsWith('-end')) {
                const start=samples.at(-1)
                assert.deepEqual(sample.pids,start.pids,'Process set changed during measurement, retry the sample')
                sample.readDeltaBytes=sample.readBytes-start.readBytes
                sample.writtenDeltaBytes=sample.writtenBytes-start.writtenBytes
                sample.elapsedMs=sample.timeMs-start.timeMs
                sample.cpuDeltaMs=sample.cpuMs-start.cpuMs
                sample.appCpuDeltaMs=sample.appCpuMs-start.appCpuMs
              }
            }
            assert(sample.byRoleMiB.app>0 && sample.byRoleMiB.renderer>0,'Missing app or renderer in process snapshot')
            if (Number.isInteger(event.polls)) sample.workflowPolls = event.polls
            if (event.deliveries != null) sample.deliveries=event.deliveries
            if (event.timings) {
              for (const values of Object.values(event.timings)) assert(values.every(ms=>Number.isFinite(ms) && ms>=0))
              sample.timingsMs=event.timings
            }
            samples.push(sample)
            if (profileVolumes && event.stage==='loaded') {
              const start = samples.find(item=>item.stage==='before-browser')
              assert.deepEqual(sample.pids,start.pids,'Process set changed during directory measurement')
              console.log(JSON.stringify({directoryEntries:2048,ms:sample.timeMs-start.timeMs,
                cpuMs:sample.cpuMs-start.cpuMs,readBytes:sample.readBytes-start.readBytes}))
            }
            console.log(JSON.stringify(sample))
            response('ok')
          } else if (event.step === 'readonly-entry') {
            assert.match(event.id, /^[a-f0-9-]{36}$/i)
            originalEntryFile = join(home,'passwords',event.id+'.json')
            chmodSync(originalEntryFile,0o444)
            response('ok')
          } else if (event.step === 'unlock-entry') {
            chmodSync(originalEntryFile,0o600)
            originalEntryFile = undefined
            response('ok')
          } else if (selected.includes('cpu') && event.step === 'watch-parts') {
            for (const file of parts) {
              if ((file === parts[1]) === event.complete) copyFileSync(path(file), path('目录', file))
            }
            response('ok')
          } else if (event.step === 'supply-volume') {
            volumes.find(item=>item.config.id===event.id).restore()
            response('ok')
          } else if (event.step === 'complete-parts') {
            clearInterval(writing)
            copyFileSync(path(parts[1]), path('补齐',parts[1]))
            response('ok')
          } else if (event.step === 'write-part') {
            const partial=path('补齐',parts[1])
            writeFileSync(partial,Buffer.alloc(128))
            writing=setInterval(()=>appendFileSync(partial,'a'),100)
            response('ok')
          } else if (event.step === 'done') {
            response('ok')
            const expected = launchingArchives ? ['explorer-open'] : reopening ? ['reopened'] : planned
            const passed = results.every(row=>row.ok) && expected.every(name => results.some(row=>row.name===name))
            if (passed && trayWake) {
              activateTray('quit').then(()=>finish(true)).catch(error=>{console.error(error.message);finish(false)})
            } else finish(passed)
          } else {
            const row = { name:event.step, ok:event.ok === true, ...(event.error ? {error:String(event.error).replaceAll(secret,'[sample]').slice(0,450)} : {}) }
            results.push(row)
            console.log(JSON.stringify(row))
            response('ok')
          }
        } catch (error) {
          res.writeHead(500); res.end('invalid fixture state'); console.error(error.message); finish(false)
        }
      })
    })
  },
}
const server = await preview({build:{outDir:dist}, preview:{port,host:'127.0.0.1',strictPort:true,open:false},
  plugins:[control],logLevel:'error'})
async function runDesktop() {
  const completed = new Promise(resolve => { finish = resolve })
  const args = ['--autostart', '--desktop-e2e-autostart-probe',marker]
  if (launchingArchives) args.push('--browse-archive', ...launchFiles.map(name => path(name)))
  child = spawn(exe,args,{
    cwd:root, windowsHide:true, stdio:['ignore','ignore','pipe'],
    env:desktopEnv,
  })
  console.log('Testing isolated desktop in '+dir)
  let stderrTail = ''
  child.stderr.on('data', b => {
    stderrTail = (stderrTail + b).slice(-4096)
    console.log(String(b).replaceAll(secret,'[sample]').slice(-250))
  })
  const exited = new Promise(resolve => {
    child.once('close',(code,signal)=>{console.log('exit',code,signal);resolve(false)})
    child.once('error',err=>{console.error(err.message);resolve(false)})
  })
  const timeout = ms => new Promise(resolve => {const t=setTimeout(()=>resolve(false),ms);t.unref()})
  const success = await Promise.race([completed, exited, timeout(trayWake ? 95000 : 420000)])
  await Promise.race([exited,timeout(10000)])
  assert.equal(child.exitCode,0,'Desktop instance did not exit cleanly')
  // Report a leftover separately from the WebView unregister warning.
  let remaining=desktopFootprint(child.pid)
  if (remaining.processes) {
    await new Promise(resolve => setTimeout(resolve,2000))
    remaining=desktopFootprint(child.pid)
  }
  const shutdown={optimized,stage:launchingArchives?'explorer-open':reopening?'reopen':'main',
    exitCode:child.exitCode,warning1412:/Chrome_WidgetWin_0.*1412/.test(stderrTail),remaining:remaining.processes}
  shutdowns.push(shutdown)
  console.log(JSON.stringify(shutdown))
  assert.equal(remaining.processes,0,'WebView process still present after closing the app')
  return success
}
let child
try {
  let success = await runDesktop()
  if (success && launchingArchives && planned.some(name => name !== 'explorer-open')) {
    launchingArchives = false
    writeFileSync(marker, 'waiting')
    success = await runDesktop()
  }
  if (success && (drafts || planned.includes('rotation'))) {
    reopening = true
    writeFileSync(marker, 'waiting')
    success = await runDesktop()
  }
  assert.equal(readFileSync(marker,'utf8'),'hidden')
  if (success) for (const item of volumes) item.verify()
  if (success && drafts) {
    const read = archive => execFileSync(engine,['e','-so',archive],{cwd:dir,windowsHide:true,encoding:'utf8'})
    for(let i=0;i<8;i++){
      const name='报价.'+(i%2?'7z':'zip')
      assert.deepEqual(readdirSync(path('组'+i)),[name])
      assert.equal(read(path('组'+i,name)),'draft-0')
    }
    for (const batch of ['甲','乙']) {
      assert.equal(readdirSync(path(batch)).length,3)
      for(let i=0;i<3;i++) assert.equal(read(path(batch,i+'_转换.7z')),'draft-'+i)
    }
    assert.equal(readFileSync(path('0.txt'),'utf8'),'draft-0')
  }
  if (success && selected.includes('queue-edit')) {
    assert.deepEqual(readdirSync(path('复核结果')),['核对.txt'])
    assert.equal(readFileSync(path('复核结果','核对.txt'),'utf8'),'B')
  }
  if (success && selected.includes('delivery-time')) {
    for (let i=0;i<3;i++) {
      const names=readdirSync(path('小件'+i))
      assert.equal(names.length,128)
      for(const name of names) assert.equal(readFileSync(path('小件'+i,name),'utf8'),'delivery:'+name)
      assert.equal(digest(readFileSync(path('大件'+i,'大附件.bin'))),digest(readFileSync(path('大附件.bin'))))
    }
  }
  if (success && xzStreams) xzControl('verify')
  if (success && zstdStreams) zstdControl('verify')
  if (success && dictionarySelection) {
    for (const name of ['entries.zip','frames.zip','orders.dict','other.dict']) {
      assert.deepEqual(readFileSync(path('字典选取', name)), readFileSync(dictSource(name)))
    }
    for (let i=0; i<8; i++) {
      const out = path('字典选取', String(i))
      const expected = i === 2 ? ['A.txt'] : i === 7 ? ['B.txt'] : []
      assert.deepEqual(readdirSync(out), expected)
      for (const name of expected) assert.deepEqual(readFileSync(join(out,name)), readFileSync(dictSource('order.bin')))
    }
    const order = readFileSync(dictSource('order.bin'))
    for (const i of [8, 9, 10, 11, 12]) {
      const out = path('字典选取', String(i))
      const expected = i === 9 ? ['AB.txt'] : [8,12].includes(i) ? ['A.txt','B.txt'] : []
      assert.deepEqual(readdirSync(out).sort(), expected)
      for (const name of expected) assert.deepEqual(readFileSync(join(out,name)), i === 9 ? Buffer.concat([order,order]) : order)
    }
  }
  if (success && dictionary) {
    for (const [name,sha] of dictionaryInputs) assert.equal(digest(readFileSync(dictPath(name))),sha)
    for (const folder of ['缺字典','选错']) assert.deepEqual(readdirSync(dictPath(folder)),[])
    const order = readFileSync(dictSource('order.bin'))
    assert.deepEqual(readdirSync(dictPath('已有')).sort(),['end.txt','订单','说明.txt'].sort())
    assert.deepEqual(readdirSync(dictPath('已有','订单')).sort(),['明细.txt','明细 (1).txt'].sort())
    assert.equal(readFileSync(dictPath('已有','订单','明细.txt'),'utf8'),'之前的订单')
    assert.deepEqual(readFileSync(dictPath('已有','订单','明细 (1).txt')),Buffer.concat([order,order]))
    assert.equal(readFileSync(dictPath('已有','说明.txt'),'utf8'),'start')
    assert.equal(readFileSync(dictPath('已有','end.txt'),'utf8'),'end')
    for (const folder of ['正常','分片']) {
      assert.deepEqual(readdirSync(dictPath(folder)).sort(),['end.txt','订单','说明.txt'].sort())
      assert.deepEqual(readdirSync(dictPath(folder,'订单')),['明细.txt'])
      assert.deepEqual(readFileSync(dictPath(folder,'订单','明细.txt')),Buffer.concat([order,order]))
      assert.equal(readFileSync(dictPath(folder,'说明.txt'),'utf8'),'start')
      assert.equal(readFileSync(dictPath(folder,'end.txt'),'utf8'),'end')
    }
  }
  for (const [name, original] of originals) assert.equal(digest(readFileSync(path(name))),original)
  assert.equal(digest(readFileSync(path(launchFiles[0]))),digest(readFileSync(path('外层.zip'))))
  assert.equal(digest(readFileSync(path('资料.zip'))),sourceBefore)
  assert.equal(digest(readFileSync(path('目标.zipx'))),targetBefore)
  assert.equal(readFileSync(path('嵌套','内层.zip'),'utf8'),'old')
  assert.equal(readFileSync(path('未展开','保留.zip'),'utf8'),'old')
  if (results.some(row=>row.name==='failed-summary' && row.ok)) {
    assert.deepEqual(readdirSync(path('失败输出')),[])
    assert.deepEqual(readFileSync(path('未下完.zip')),readFileSync(path('外层.zip')).subarray(0,-10))
  }
  if (results.some(row=>row.name==='image-batch' && row.ok)) {
    assert.equal(readdirSync(path('批量输出')).length,1,'Unpublished images or staging files remain')
  }
  if (results.some(row=>row.name==='signed-pdf' && row.ok)) {
    assert(!existsSync(path('交付','已签署.pdf')))
  }
  if (results.some(row=>row.name==='pdf-guard' && row.ok)) {
    assert(!existsSync(path('交付','签名栏.pdf')))
  }
  if (results.some(row=>row.name==='multi-audio' && row.ok)) {
    const probe=file=>JSON.parse(execFileSync(join(root,'src-tauri/resources/video-engine/ffprobe.exe'),
      ['-v','error','-show_streams','-of','json',file],{windowsHide:true,encoding:'utf8'}))
      .streams.filter(stream=>stream.codec_type==='audio')
    const input=probe(path('双音轨.mp4'))
    const [audio]=probe(path('交付','单音轨.mp4'))
    console.log('Audio seconds',input.map(track=>track.duration),'->',audio.duration)
    assert(input.length===2 && input[1].disposition.default===1 && Number(input[0].duration)<0.4)
    assert(Math.abs(Number(audio.duration)-Number(input[1].duration))<0.15,'Wrong audio track retained')
  }
  for (const [name, limit] of [['image',32768],['video',1048576]]) {
    if (!results.some(row=>row.name===name && row.ok)) continue
    const bytes = readFileSync(path('交付',name==='image'?'缩小.png':'视频.mp4')).length
    assert(bytes>0 && bytes<=limit)
    console.log(name+' output bytes',bytes)
  }
  if (results.some(row => row.name==='rotation' && row.ok)) {
    for (const name of readdirSync(join(home,'passwords'))) {
      assert(!readFileSync(join(home,'passwords',name)).includes(secret))
    }
  }
  if (results.some(row => ['vault','protection','rotation'].includes(row.name) && row.ok)) {
    const files = readdirSync(path('backups'))
    assert(files.length >= 2)
    for(const file of files) assert(!readFileSync(path('backups',file)).includes(secret))
  }
  assert(success, 'Desktop checks did not complete successfully')
} catch (error) {
  if (!results.some(row=>!row.ok)) results.push({name:'desktop-checks',ok:false})
  throw error
} finally {
  clearInterval(writing)
  if (originalEntryFile) chmodSync(originalEntryFile,0o600)
  if (child && child.exitCode === null && child.pid) child.kill()
  await server.close()
  if (shutdowns.length) writeFileSync(path('desktop-shutdown.json'),JSON.stringify(shutdowns,null,2))
  if (samples.length) writeFileSync(path('browser-memory.json'),JSON.stringify(samples,null,2))
  writeFileSync(path('report.json'),JSON.stringify(results,null,2))
}
