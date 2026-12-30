# Exercise only the installer test's data helpers, never its installer or registry code.
$ErrorActionPreference = 'Stop'
$source = Join-Path $PSScriptRoot 'test-installed-release.ps1'
$errors = $null
$tree = [Management.Automation.Language.Parser]::ParseFile($source, [ref]$null, [ref]$errors)
if ($errors) { throw ($errors | Out-String) }
$functions = 'Add-Check', 'Get-FileSha256', 'Get-DirectoryFingerprint', 'Get-DataFingerprints',
  'Compare-Fingerprints', 'Backup-UserData', 'Restore-UserData'
foreach ($name in $functions) {
  $node = $tree.Find({ param($n) $n -is [Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq $name }, $false)
  if (!$node) { throw "Missing helper: $name" }
  . ([scriptblock]::Create($node.Extent.Text))
}

$previous = $env:APPDATA
$tempParent = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$root = Join-Path $tempParent "long-restore-test-$([guid]::NewGuid().ToString('N'))"
New-Item -ItemType Directory -Path $root | Out-Null
try {
  $script:evidence = @{ checks = @() }
  $env:APPDATA = Join-Path $root 'profile'
  $backupRoot = Join-Path $root 'backup'
  $appDataPaths = @((Join-Path $env:APPDATA 'LongDecompress'), (Join-Path $env:APPDATA 'com.longcompress.assistant'))
  $settings = Join-Path $appDataPaths[0] 'config\settings.json'
  $index = Join-Path $appDataPaths[0] 'library.db'
  [IO.Directory]::CreateDirectory((Split-Path -Parent $settings)) | Out-Null
  [IO.File]::WriteAllText($settings, 'keep')
  [IO.File]::WriteAllText($index, 'original')
  $baselineFingerprints = Backup-UserData
  $saved = Join-Path $backupRoot 'data-0\library.db'
  [IO.File]::WriteAllText($saved, 'tampered')
  [IO.File]::WriteAllText($index, 'running')
  $failure = $null
  try { Restore-UserData } catch { $failure = $_ }
  if (!$failure -or [IO.File]::ReadAllText($index) -ne 'running') { throw 'Corrupt backup was applied' }
  [IO.File]::WriteAllText($saved, 'original')

  # A directory replacing a file must never receive a nested copy.
  [IO.File]::Delete($settings)
  [IO.Directory]::CreateDirectory($settings) | Out-Null
  $failure = $null
  try { Restore-UserData } catch { $failure = $_ }
  if (!$failure -or [IO.Directory]::GetFileSystemEntries($settings).Length -or
    [IO.File]::ReadAllText($index) -ne 'running') { throw 'File/directory conflict was not stopped before writes' }
  [IO.Directory]::Delete($settings)

  # Recreate a previously absent file during preflight of the second root.
  # Interpose only on the observation point and preserve the real hash result.
  $fingerprint = ${function:Get-DirectoryFingerprint}
  try {
    function Get-DirectoryFingerprint([string]$Path) {
      $result = & $fingerprint $Path
      if ($Path -like '*\.long-decompress-restore-*\data-1') {
        [IO.File]::WriteAllText($settings, 'appeared')
      }
      return $result
    }
    $failure = $null
    try { Restore-UserData } catch { $failure = $_ }
    if (!$failure -or [IO.File]::ReadAllText($settings) -ne 'appeared') { throw 'New file overwritten during restore' }
  } finally {
    ${function:Get-DirectoryFingerprint} = $fingerprint
  }
  [IO.File]::Delete($settings)

  # Missing file, existing file, extra file and an originally absent root.
  [IO.Directory]::CreateDirectory($appDataPaths[1]) | Out-Null
  [IO.File]::WriteAllText((Join-Path $appDataPaths[1] 'new.tmp'), 'extra')
  Restore-UserData
  Compare-Fingerprints $baselineFingerprints (Get-DataFingerprints) 'isolated restore'
  $extras = @(Get-ChildItem -LiteralPath $backupRoot -Recurse -File -Filter 'new.tmp')
  if ($extras.Count -ne 1 -or [IO.File]::ReadAllText($extras[0].FullName) -ne 'extra') {
    throw 'Unexpected test data was not retained'
  }
  Restore-UserData
  Compare-Fingerprints $baselineFingerprints (Get-DataFingerprints) 'repeat recovery'
  Write-Output 'Verified snapshot rejection, destination collision, concurrent creation, replacement, missing file, retained extra, absent root and repeat restore.'
} finally {
  $env:APPDATA = $previous
  $resolved = (Resolve-Path -LiteralPath $root).ProviderPath
  if ($resolved -ne $root -or [IO.Path]::GetFileName($resolved) -notmatch '^long-restore-test-[0-9a-f]{32}$') {
    throw 'Unexpected fixture location'
  }
  Remove-Item -LiteralPath $resolved -Recurse -Force
}
