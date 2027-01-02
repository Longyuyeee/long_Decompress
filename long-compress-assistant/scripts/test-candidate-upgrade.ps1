# Run only on a new GitHub-hosted Windows runner. Never touch a developer's install.
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or !$IsWindows) {
    throw 'An isolated GitHub-hosted Windows job is required.'
}
$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root
$config = Get-Content -LiteralPath 'src-tauri/tauri.conf.json' -Raw | ConvertFrom-Json
$name = $config.package.productName
$version = $config.package.version
$key = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$name"
$data = Join-Path $env:APPDATA 'LongDecompress'
if ((Test-Path -LiteralPath $key) -or (Test-Path -LiteralPath $data)) { throw 'Expected a clean VM' }
$installer = @(Get-ChildItem 'src-tauri/target/release/bundle/nsis' -File -Filter "*_$($version)_x64-setup.exe")
if ($installer.Count -ne 1) { throw 'Missing or ambiguous candidate installer' }
# Keep the baseline installer and its checksum pinned together. The download,
# version check and rollback must always refer to the same published release.
$baselineVersion = '1.10.13'
$baselineHash = '8AFEBAEA089D6B9522CCBBB9B16B859AC65E4F69C64A72AB2E1941B83BE1FF9A'
$baseline = Join-Path $env:RUNNER_TEMP 'previous.exe'
$installerUrl = "https://github.com/Longyuyeee/long_Decompress/releases/download/v$baselineVersion/Long-Decompress_$($baselineVersion)_x64-setup.exe"
Invoke-WebRequest -Uri $installerUrl -OutFile $baseline
if ((Get-FileHash -LiteralPath $baseline -Algorithm SHA256).Hash -ne $baselineHash) {
    throw "Unexpected baseline installer for v$baselineVersion"
}
function Invoke-TestInstaller([string]$file) {
    $process = Start-Process -FilePath $file -ArgumentList '/P','/NS','/NR' -PassThru -WindowStyle Hidden
    if (!$process.WaitForExit(90000) -or $process.ExitCode -ne 0) { throw "Installation failed for $file" }
}
function Get-TestExecutable([string]$expected) {
    $installed = Get-ItemProperty -LiteralPath $key
    if ($installed.DisplayVersion -ne $expected) { throw "Expected $expected" }
    $exe = Join-Path $installed.InstallLocation.Trim('"') "$name.exe"
    if ((Get-Item -LiteralPath $exe).VersionInfo.ProductVersion -ne $expected) { throw 'Unexpected app version' }
    return $exe
}
Invoke-TestInstaller $baseline
$old = Get-TestExecutable $baselineVersion
$database = Join-Path $data 'data.db'
$process = Start-Process -FilePath $old -ArgumentList '--autostart' -PassThru -WindowStyle Hidden
try {
    for ($i=0; $i -lt 60 -and !(Test-Path -LiteralPath $database); $i++) { Start-Sleep -Milliseconds 500 }
    Start-Sleep -Seconds 5
    if ($process.HasExited -or !(Test-Path -LiteralPath $database)) { throw 'Baseline startup failed' }
} finally {
    if (!$process.HasExited) { Stop-Process -InputObject $process -Force; $process.WaitForExit() }
}
@'
import sqlite3,sys
with sqlite3.connect(sys.argv[1]) as db:
    db.execute("INSERT INTO archive_library_sources(id,path,name,format,status,revision,indexed_at,entry_count) VALUES('previous','offline.zip','offline.zip','ZIP','ready','v1','2026-12-27',1)")
    db.execute("INSERT INTO archive_library_entries(source_id,path,name,search_path,extension,size) VALUES('previous','archive.tgz','archive.tgz','archive.tgz','tgz',123)")
'@ | python - $database
if ($LASTEXITCODE) { throw 'Could not seed the old archive library' }
& "$PSScriptRoot/test-installed-release.ps1" -PreviousInstaller $baseline -CandidateInstaller $installer[0].FullName -PreviousVersion $baselineVersion -CandidateVersion $version -AllowExistingInstall
# The existing gate restores the previous installation, including its original user data.
# Compile the independent edition after the installed artifact was packaged.
# A running installed copy must not consume a portable activation.
node scripts/build-portable.mjs
if ($LASTEXITCODE) { throw 'Portable packaging failed' }
$portable = @(Get-ChildItem -Path "test-results/portable-*/Long-Decompress_$($version)_portable_x64.zip" -File)
if ($portable.Count -ne 1) { throw 'Expected one matching portable package' }
# A second overlay opens that same data for an independent lookup.
Invoke-TestInstaller $installer[0].FullName
$exe = Get-TestExecutable $version
$process = Start-Process -FilePath $exe -ArgumentList '--autostart' -PassThru -WindowStyle Hidden
try {
    Start-Sleep -Seconds 8
    if ($process.HasExited) { throw 'Candidate did not stay running' }
    python -B -X utf8 scripts/test-portable-lifecycle.py $portable[0].FullName --coexist
    if ($LASTEXITCODE -or $process.HasExited) { throw 'Installed/portable isolation failed' }
    @'
import sqlite3,sys
with sqlite3.connect(sys.argv[1]) as db:
    assert db.execute('PRAGMA integrity_check').fetchone()==('ok',)
    assert db.execute("SELECT name,size FROM archive_library_entries WHERE source_id='previous'").fetchall()==[('archive.tgz',123)]
'@ | python - $database
    if ($LASTEXITCODE) { throw 'The previous archive index did not survive' }
} finally {
    if (!$process.HasExited) { Stop-Process -InputObject $process -Force; $process.WaitForExit() }
}
$seven = Join-Path (Split-Path -Parent $exe) 'resources/archive-engine/7z.exe'
$sample = Join-Path $env:RUNNER_TEMP 'input.txt'
$archive = Join-Path $env:RUNNER_TEMP 'delivery.7z'
Set-Content -LiteralPath $sample -Value 'Long Decompress archive engine smoke test'
& $seven a -t7z $archive $sample
if ($LASTEXITCODE) { throw 'Installed 7-Zip creation failed' }
& $seven t $archive
if ($LASTEXITCODE) { throw 'Installed 7-Zip verification failed' }
Write-Output "Verified Windows upgrade, rollback and cached index on $version"
