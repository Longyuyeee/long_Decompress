param(
  [Parameter(Mandatory = $true)]
  [string]$PreviousInstaller,
  [Parameter(Mandatory = $true)]
  [string]$CandidateInstaller,
  [Parameter(Mandatory = $true)]
  [string]$PreviousVersion,
  [Parameter(Mandatory = $true)]
  [string]$CandidateVersion,
  [string]$CandidateExecutable,
  [switch]$AllowExistingInstall,
  [switch]$RunArchiveWorkspaceMatrix,
  [switch]$RunImageWorkspaceMatrix,
  [switch]$RunVideoRuntimeMatrix,
  [switch]$RunPdfRuntimeMatrix,
  [switch]$RunVideoWorkspaceMatrix,
  [switch]$RunPdfWorkspaceMatrix
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'context-menu-status.ps1')

$projectRoot = Split-Path -Parent $PSScriptRoot
$testResultsRoot = [IO.Path]::GetFullPath((Join-Path $projectRoot 'test-results'))
$runId = Get-Date -Format 'yyyyMMdd-HHmmss'
$evidenceDirectory = [IO.Path]::GetFullPath(
  (Join-Path $testResultsRoot "installed-release-validation\$runId")
)
$backupRoot = [IO.Path]::GetFullPath(
  (Join-Path ([IO.Path]::GetTempPath()) "long-decompress-release-backup-$([guid]::NewGuid().ToString('N'))")
)
$productName = "Long$([char]0x89E3)$([char]0x538B)"
$uninstallKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$productName"
$appProductKey = "HKCU:\Software\Longyuyeee\$productName"
$autoStartKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$autoStartValueName = $productName
$appDataPaths = @(
  [IO.Path]::GetFullPath((Join-Path $env:APPDATA 'LongDecompress')),
  [IO.Path]::GetFullPath((Join-Path $env:APPDATA 'com.longcompress.assistant'))
)
$installerTemplate = Join-Path $projectRoot 'src-tauri\installer.nsi'
$applicationName = "$productName.exe"
$restoreRequired = $false
$validationSucceeded = $false
$baselineContextMenuMode = 'none'
$baselineAutoStartRegistration = $null
$contextMenuRegistryBackups = @()
$evidence = [ordered]@{
  schemaVersion = 2
  startedAt = (Get-Date).ToUniversalTime().ToString('o')
  machine = [ordered]@{
    windows = [Environment]::OSVersion.VersionString
    architecture = [Runtime.InteropServices.RuntimeInformation]::OSArchitecture.ToString()
  }
  previousVersion = $PreviousVersion
  candidateVersion = $CandidateVersion
  checks = @()
}

function Add-Check {
  param([string]$Name, [bool]$Passed, [string]$Detail)
  $script:evidence.checks += [ordered]@{
    name = $Name
    passed = $Passed
    detail = $Detail
  }
  if (-not $Passed) {
    throw "$Name failed: $Detail"
  }
}

function Resolve-Installer {
  param([string]$Path, [string]$Label)
  $resolved = [IO.Path]::GetFullPath((Resolve-Path -LiteralPath $Path).Path)
  if ([IO.Path]::GetExtension($resolved) -ne '.exe') {
    throw "$Label must be an executable installer: $resolved"
  }
  return $resolved
}

function Get-FileSha256 {
  param([string]$Path)
  $stream = [IO.File]::OpenRead($Path)
  $hasher = [Security.Cryptography.SHA256]::Create()
  try {
    return ([BitConverter]::ToString($hasher.ComputeHash($stream)) -replace '-', '')
  } finally {
    $hasher.Dispose()
    $stream.Dispose()
  }
}

function Get-DirectoryFingerprint {
  param([string]$Path)
  if (-not (Test-Path -LiteralPath $Path)) {
    return 'missing'
  }
  $root = [IO.Path]::GetFullPath($Path).TrimEnd('\')
  $records = Get-ChildItem -LiteralPath $root -Recurse -Force -File |
    Sort-Object FullName |
    ForEach-Object {
      $relative = $_.FullName.Substring($root.Length).TrimStart('\')
      "$relative|$($_.Length)|$(Get-FileSha256 $_.FullName)"
    }
  $payload = [Text.Encoding]::UTF8.GetBytes(($records -join "`n"))
  $hasher = [Security.Cryptography.SHA256]::Create()
  try {
    return ([BitConverter]::ToString($hasher.ComputeHash($payload)) -replace '-', '')
  } finally {
    $hasher.Dispose()
  }
}

function Get-DataFingerprints {
  $result = [ordered]@{}
  foreach ($path in $appDataPaths) {
    $result[$path] = Get-DirectoryFingerprint $path
  }
  return $result
}

function Compare-Fingerprints {
  param($Expected, $Actual, [string]$Stage)
  foreach ($path in $appDataPaths) {
    Add-Check "$Stage preserves $path" ($Expected[$path] -eq $Actual[$path]) (
      "expected=$($Expected[$path]); actual=$($Actual[$path])"
    )
  }
}

function Backup-UserData {
  New-Item -ItemType Directory -Path $backupRoot -Force | Out-Null
  $fingerprints = [ordered]@{}
  for ($index = 0; $index -lt $appDataPaths.Count; $index += 1) {
    $path = $appDataPaths[$index]
    $backup = Join-Path $backupRoot "data-$index"
    if (-not (Test-Path -LiteralPath $path)) {
      $fingerprints[$path] = 'missing'
      continue
    }
    $snapshotCreated = $false
    for ($attempt = 1; $attempt -le 3; $attempt += 1) {
      if (Test-Path -LiteralPath $backup) {
        Remove-Item -LiteralPath $backup -Recurse -Force
      }
      $sourceBefore = Get-DirectoryFingerprint $path
      Copy-Item -LiteralPath $path -Destination $backup -Recurse
      $sourceAfter = Get-DirectoryFingerprint $path
      $backupFingerprint = Get-DirectoryFingerprint $backup
      if ($sourceBefore -eq $sourceAfter -and $sourceBefore -eq $backupFingerprint) {
        $fingerprints[$path] = $sourceBefore
        $snapshotCreated = $true
        break
      }
      Start-Sleep -Milliseconds 250
    }
    if (-not $snapshotCreated) {
      throw "Unable to create a stable user-data snapshot: $path"
    }
  }
  return $fingerprints
}

function Restore-UserData {
  # Verify every snapshot before touching either root. Keep staging on the same
  # volume so each file can be published to an exact path without nesting it.
  $stagingRoot = Join-Path $env:APPDATA ".long-decompress-restore-$([guid]::NewGuid().ToString('N'))"
  New-Item -ItemType Directory -Path $stagingRoot | Out-Null
  try {
    $roots = for ($index = 0; $index -lt $appDataPaths.Count; $index += 1) {
      $path = $appDataPaths[$index]
      $backup = Join-Path $backupRoot "data-$index"
      $allowedPaths = @(
        [IO.Path]::GetFullPath((Join-Path $env:APPDATA 'LongDecompress')),
        [IO.Path]::GetFullPath((Join-Path $env:APPDATA 'com.longcompress.assistant'))
      )
      if ([IO.Path]::GetFullPath($path) -notin $allowedPaths) {
        throw "Unexpected user-data restore target: $path"
      }
      $staging = Join-Path $stagingRoot "data-$index"
      if (Test-Path -LiteralPath $backup) {
        Copy-Item -LiteralPath $backup -Destination $staging -Recurse -Force
      }
      Add-Check "restore staging matches original snapshot for $path" (
        (Get-DirectoryFingerprint $staging) -eq $baselineFingerprints[$path]
      ) 'No user-data files may be replaced from a changed snapshot.'
      $files = @{}
      if (Test-Path -LiteralPath $staging) {
        foreach ($file in Get-ChildItem -LiteralPath $staging -Recurse -Force -File) {
          $relative = $file.FullName.Substring($staging.Length).TrimStart('\')
          $destination = Join-Path $path $relative
          if ([IO.Directory]::Exists($destination)) {
            throw "Directory blocks user-data restore: $destination"
          }
          $files[$relative] = if ([IO.File]::Exists($destination)) { Get-FileSha256 $destination } else { $null }
        }
      }
      [pscustomobject]@{ Path = $path; Staging = $staging; Files = $files; Index = $index }
    }
    foreach ($root in $roots) {
      $path = $root.Path
      $index = $root.Index
      $expectedFiles = $root.Files
      if (Test-Path -LiteralPath $root.Staging) {
        [IO.Directory]::CreateDirectory($path) | Out-Null
        foreach ($relative in $expectedFiles.Keys) {
          $destination = Join-Path $path $relative
          $source = Join-Path $root.Staging $relative
          [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($destination)) | Out-Null
          if ($expectedFiles[$relative]) {
            if ((Get-FileSha256 $destination) -ne $expectedFiles[$relative]) {
              throw "User data changed during restore: $destination"
            }
            [IO.File]::Replace($source, $destination, [NullString]::Value)
          } else {
            # Move fails if a file or directory appeared after the preflight.
            [IO.File]::Move($source, $destination)
          }
        }
      }
      if (Test-Path -LiteralPath $path) {
        foreach ($file in Get-ChildItem -LiteralPath $path -Recurse -Force -File) {
          $relative = $file.FullName.Substring($path.Length).TrimStart('\')
          if (-not $expectedFiles.ContainsKey($relative)) {
            $retained = Join-Path $backupRoot "restore-extra-$index-$([guid]::NewGuid().ToString('N'))"
            New-Item -ItemType Directory -Path $retained | Out-Null
            Move-Item -LiteralPath $file.FullName -Destination (Join-Path $retained $file.Name)
          }
        }
        if ($baselineFingerprints[$path] -eq 'missing') {
          # Refuse a race with a new file, even after the last enumeration.
          Get-ChildItem -LiteralPath $path -Recurse -Force -Directory |
            Sort-Object FullName -Descending | ForEach-Object { [IO.Directory]::Delete($_.FullName) }
          [IO.Directory]::Delete($path)
        }
      }
    }
    Compare-Fingerprints $baselineFingerprints (Get-DataFingerprints) 'restored user data'
  } finally {
    if ((Resolve-Path -LiteralPath $stagingRoot).ProviderPath -ne [IO.Path]::GetFullPath($stagingRoot)) {
      throw 'Unexpected restore staging location'
    }
    Remove-Item -LiteralPath $stagingRoot -Recurse -Force
  }
}

function Stop-InstalledApplication {
  param([string]$InstallLocation)
  $expectedExecutable = [IO.Path]::GetFullPath((Join-Path $InstallLocation $applicationName))
  $ownedProcesses = @(Get-CimInstance Win32_Process -Filter "Name = '$applicationName'" -ErrorAction SilentlyContinue |
    Where-Object {
      $_.ExecutablePath -and
      [IO.Path]::GetFullPath($_.ExecutablePath).Equals(
        $expectedExecutable,
        [StringComparison]::OrdinalIgnoreCase
      )
    })
  foreach ($process in $ownedProcesses) {
    Stop-Process -Id $process.ProcessId -Force -ErrorAction Stop
  }
  foreach ($process in $ownedProcesses) {
    Wait-Process -Id $process.ProcessId -Timeout 10 -ErrorAction SilentlyContinue
  }
  $remaining = @(Get-CimInstance Win32_Process -Filter "Name = '$applicationName'" -ErrorAction SilentlyContinue |
    Where-Object {
      $_.ExecutablePath -and
      [IO.Path]::GetFullPath($_.ExecutablePath).Equals(
        $expectedExecutable,
        [StringComparison]::OrdinalIgnoreCase
      )
    })
  if ($remaining.Count -ne 0) {
    throw "Installed application did not exit: $expectedExecutable"
  }
}

function Get-ContextMenuMode {
  $legacy = Test-Path -LiteralPath 'HKCU:\Software\Classes\*\shell\LongDecompress'
  $native = Test-Path -LiteralPath 'HKCU:\Software\Classes\*\shell\LongDecompressNative'
  if ($legacy -and $native) { return 'mixed' }
  if ($native -and (Test-DynamicClassicContextMenu)) { return 'legacy' }
  if ($legacy) { return 'legacy' }
  if ($native) { return 'native' }
  return 'none'
}

function Get-AutoStartRegistration {
  if (-not (Test-Path -LiteralPath $autoStartKey)) {
    return $null
  }
  $item = Get-Item -LiteralPath $autoStartKey
  $value = $item.GetValue(
    $autoStartValueName,
    $null,
    [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames
  )
  if ($null -eq $value) {
    return $null
  }
  return [string]$value
}

function Restore-AutoStartRegistration {
  param([AllowNull()][string]$ExpectedRegistration)
  if ($null -eq $ExpectedRegistration) {
    if (Test-Path -LiteralPath $autoStartKey) {
      Remove-ItemProperty -LiteralPath $autoStartKey `
        -Name $autoStartValueName -ErrorAction SilentlyContinue
    }
  } else {
    if (-not (Test-Path -LiteralPath $autoStartKey)) {
      New-Item -Path $autoStartKey -Force | Out-Null
    }
    Set-ItemProperty -LiteralPath $autoStartKey -Name $autoStartValueName `
      -Value $ExpectedRegistration -Type String
  }
  $actualRegistration = Get-AutoStartRegistration
  Add-Check 'baseline auto-start registration is restored' (
    $actualRegistration -ceq $ExpectedRegistration
  ) "expected=$ExpectedRegistration; actual=$actualRegistration"
}

function Get-ClassicContextMenuCommand {
  if (Test-DynamicClassicContextMenu) {
    $entry = Get-ItemProperty -LiteralPath 'HKCU:\Software\Classes\CLSID\{D4BBA0B2-6A58-4D40-8B79-BA50C54E8D4D}' -ErrorAction SilentlyContinue
    return '"' + [string]$entry.ApplicationPath + '"'
  }
  $commandKeys = @(
    'HKCU:\Software\Classes\SystemFileAssociations\.zip\shell\LongDecompress\shell\01.LongDecompress.open\command',
    'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\CommandStore\shell\LongDecompress.open\command'
  )
  foreach ($commandKey in $commandKeys) {
    if (Test-Path -LiteralPath $commandKey) {
      return [string](Get-Item -LiteralPath $commandKey).GetValue('')
    }
  }
  return ''
}

function Test-ClassicContextMenuTarget {
  param([string]$ExpectedExecutable)
  $command = Get-ClassicContextMenuCommand
  return $command -like "`"$ExpectedExecutable`"*"
}

function Get-ClassicContextMenuCascadeStatus {
  param([string]$ExpectedExecutable)
  $dynamic = Get-DynamicClassicContextMenuStatus $ExpectedExecutable
  if ($null -ne $dynamic) { return $dynamic }
  $definitions = @(
    @{ path = 'HKCU:\Software\Classes\*\shell\LongDecompress'; count = 3 },
    @{ path = 'HKCU:\Software\Classes\SystemFileAssociations\.zip\shell\LongDecompress'; count = 8 },
    @{ path = 'HKCU:\Software\Classes\directory\shell\LongDecompress'; count = 3 },
    @{ path = 'HKCU:\Software\Classes\directory\Background\shell\LongDecompress'; count = 3 }
  )
  $errors = [Collections.Generic.List[string]]::new()
  $commandCount = 0
  foreach ($definition in $definitions) {
    $root = $definition.path
    if (-not (Test-Path -LiteralPath $root)) {
      [void]$errors.Add("missing root: $root")
      continue
    }
    $rootProperties = Get-ItemProperty -LiteralPath $root -ErrorAction SilentlyContinue
    if ($null -eq $rootProperties) {
      [void]$errors.Add("root changed while inspecting: $root")
      continue
    }
    if (-not ($rootProperties.PSObject.Properties.Name -contains 'SubCommands') -or
        [string]$rootProperties.SubCommands -ne '') {
      [void]$errors.Add("missing empty SubCommands value: $root")
    }
    if ([string]$rootProperties.Position -ne 'Top') {
      [void]$errors.Add("missing top group position: $root")
    }
    $submenu = Join-Path $root 'shell'
    $children = if (Test-Path -LiteralPath $submenu) {
      @(Get-ChildItem -LiteralPath $submenu | Sort-Object PSChildName)
    } else {
      @()
    }
    if ($children.Count -ne $definition.count) {
      [void]$errors.Add("submenu count $($children.Count)/$($definition.count): $root")
    }
    foreach ($child in $children) {
      $commandKey = Join-Path $child.PSPath 'command'
      if (-not (Test-Path -LiteralPath $commandKey)) {
        [void]$errors.Add("missing command: $($child.PSChildName)")
        continue
      }
      $commandItem = Get-Item -LiteralPath $commandKey -ErrorAction SilentlyContinue
      if ($null -eq $commandItem) {
        [void]$errors.Add("command changed while inspecting: $($child.PSChildName)")
        continue
      }
      $command = [string]$commandItem.GetValue('')
      $commandCount += 1
      if (-not $command.StartsWith("`"$ExpectedExecutable`" ", [StringComparison]::OrdinalIgnoreCase)) {
        [void]$errors.Add("wrong target: $command")
      }
    }
  }
  $quickDefinitions = @(
    @{ path = 'HKCU:\Software\Classes\*\shell\LongDecompressQuickPack'; cli = '--quick-pack "%1"' },
    @{ path = 'HKCU:\Software\Classes\directory\shell\LongDecompressQuickPack'; cli = '--quick-pack "%1"' },
    @{ path = 'HKCU:\Software\Classes\directory\Background\shell\LongDecompressQuickPack'; cli = '--quick-pack "%V"' },
    @{ path = 'HKCU:\Software\Classes\SystemFileAssociations\.zip\shell\LongDecompressQuickExtract'; cli = '--quick-extract "%1"' }
  )
  $quickActionCount = 0
  foreach ($definition in $quickDefinitions) {
    $quickProperties = Get-ItemProperty -LiteralPath $definition.path -ErrorAction SilentlyContinue
    if ($null -eq $quickProperties -or [string]$quickProperties.Position -ne 'Top') {
      [void]$errors.Add("missing quick-action top group position: $($definition.path)")
    }
    $commandKey = Join-Path $definition.path 'command'
    if (-not (Test-Path -LiteralPath $commandKey)) {
      [void]$errors.Add("missing quick action: $($definition.path)")
      continue
    }
    $commandItem = Get-Item -LiteralPath $commandKey -ErrorAction SilentlyContinue
    if ($null -eq $commandItem) {
      [void]$errors.Add("quick action changed while inspecting: $($definition.path)")
      continue
    }
    $command = [string]$commandItem.GetValue('')
    $expected = "`"$ExpectedExecutable`" $($definition.cli)"
    if (-not $command.Equals($expected, [StringComparison]::OrdinalIgnoreCase)) {
      [void]$errors.Add("wrong quick action target: $command")
      continue
    }
    $quickActionCount += 1
  }
  return [pscustomobject]@{
    valid = $errors.Count -eq 0
    commandCount = $commandCount
    quickActionCount = $quickActionCount
    detail = if ($errors.Count -eq 0) { "roots=4; commands=$commandCount; quickActions=$quickActionCount" } else { $errors -join '; ' }
  }
}

function Get-OwnedContextMenuRegistryPaths {
  $template = Get-Content -Raw -Encoding utf8 -LiteralPath $installerTemplate
  $paths = [regex]::Matches(
    $template,
    'DeleteRegKey HKCU "([^"]*LongDecompress[^"]*)"'
  ) | ForEach-Object { $_.Groups[1].Value }
  $paths += @(
    'Software\Classes\CLSID\{D4BBA0B2-6A58-4D40-8B79-BA50C54E8D4A}',
    'Software\Classes\CLSID\{D4BBA0B2-6A58-4D40-8B79-BA50C54E8D4B}',
    'Software\Classes\CLSID\{D4BBA0B2-6A58-4D40-8B79-BA50C54E8D4C}'
    'Software\Classes\CLSID\{D4BBA0B2-6A58-4D40-8B79-BA50C54E8D4D}'
  )
  return @($paths | Sort-Object -Unique)
}

function Backup-ContextMenuRegistry {
  $registryBackupDirectory = Join-Path $backupRoot 'context-menu-registry'
  New-Item -ItemType Directory -Path $registryBackupDirectory -Force | Out-Null
  $index = 0
  foreach ($path in Get-OwnedContextMenuRegistryPaths) {
    $providerPath = "HKCU:\$path"
    if (-not (Test-Path -LiteralPath $providerPath)) {
      continue
    }
    $backup = Join-Path $registryBackupDirectory "$index.reg"
    & reg.exe export "HKCU\$path" $backup /y | Out-Null
    if ($LASTEXITCODE -ne 0) {
      throw "Unable to back up context-menu registry path: HKCU\$path"
    }
    $script:contextMenuRegistryBackups += $backup
    $index += 1
  }
}

function Restore-ContextMenuRegistry {
  foreach ($path in Get-OwnedContextMenuRegistryPaths) {
    $providerPath = "HKCU:\$path"
    if (Test-Path -LiteralPath $providerPath) {
      Remove-Item -LiteralPath $providerPath -Recurse -Force
    }
  }
  foreach ($backup in $contextMenuRegistryBackups) {
    & reg.exe import $backup | Out-Null
    if ($LASTEXITCODE -ne 0) {
      throw "Unable to restore context-menu registry backup: $backup"
    }
  }
}

function Restore-ContextMenuMode {
  param([string]$ExpectedMode, [string]$ExpectedClassicCommand)
  Restore-ContextMenuRegistry
  Add-Check 'baseline context-menu mode is restored' (
    (Get-ContextMenuMode) -eq $ExpectedMode
  ) "expected=$ExpectedMode; actual=$(Get-ContextMenuMode)"
  if ($ExpectedMode -eq 'legacy') {
    $actualCommand = Get-ClassicContextMenuCommand
    Add-Check 'baseline context-menu target is restored' (
      $actualCommand.Equals($ExpectedClassicCommand, [StringComparison]::OrdinalIgnoreCase)
    ) "expected=$ExpectedClassicCommand; actual=$actualCommand"
  }
}

function Invoke-Installer {
  param([string]$Path)
  $process = Start-Process -FilePath $Path -ArgumentList @('/P', '/NS', '/NR') -PassThru -WindowStyle Hidden
  if (-not $process.WaitForExit(90000)) {
    Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
    throw "Installer timed out after 90 seconds: $Path"
  }
  Add-Check "installer exits successfully: $([IO.Path]::GetFileName($Path))" ($process.ExitCode -eq 0) (
    "exitCode=$($process.ExitCode)"
  )
}

function Get-InstalledState {
  if (-not (Test-Path -LiteralPath $uninstallKey)) {
    return $null
  }
  $properties = Get-ItemProperty -LiteralPath $uninstallKey
  $installLocation = [string]$properties.InstallLocation
  $installLocation = [IO.Path]::GetFullPath($installLocation.Trim('"'))
  return [ordered]@{
    version = [string]$properties.DisplayVersion
    installLocation = $installLocation
    executable = Join-Path $installLocation $applicationName
    uninstaller = Join-Path $installLocation 'uninstall.exe'
  }
}

function Assert-Installed {
  param([string]$ExpectedVersion, [string]$ExpectedLocation)
  $state = Get-InstalledState
  Add-Check 'uninstall registry key exists' ($null -ne $state) $uninstallKey
  Add-Check 'installed version matches' ($state.version -eq $ExpectedVersion) (
    "expected=$ExpectedVersion; actual=$($state.version)"
  )
  Add-Check 'install location is preserved' (
    $state.installLocation.Equals($ExpectedLocation, [StringComparison]::OrdinalIgnoreCase)
  ) "expected=$ExpectedLocation; actual=$($state.installLocation)"
  Add-Check 'installed executable exists' (Test-Path -LiteralPath $state.executable) $state.executable
  Add-Check 'installed uninstaller exists' (Test-Path -LiteralPath $state.uninstaller) $state.uninstaller

  $productVersion = (Get-Item -LiteralPath $state.executable).VersionInfo.ProductVersion
  Add-Check 'executable product version matches' ($productVersion.StartsWith($ExpectedVersion)) (
    "expected=$ExpectedVersion; actual=$productVersion"
  )
  $expectedVersionSuffix = $ExpectedVersion -replace '[^0-9A-Za-z]', '_'
  $expectedDll = "long_compress_shell_extension_$expectedVersionSuffix.dll"
  $shellDlls = @(
    Get-ChildItem -LiteralPath (Join-Path $state.installLocation 'resources') `
      -Filter 'long_compress_shell_extension_*.dll' -File -ErrorAction SilentlyContinue
  )
  Add-Check 'one shell extension is installed' ($shellDlls.Count -eq 1) (
    "found=$($shellDlls.Name -join ',')"
  )
  Add-Check 'shell extension version matches' ($shellDlls[0].Name -eq $expectedDll) (
    "expected=$expectedDll; actual=$($shellDlls[0].Name)"
  )
  return $state
}

function Assert-ClassicContextMenu {
  param([string]$ExpectedExecutable)
  $legacyRoot = 'HKCU:\Software\Classes\*\shell\LongDecompress'
  $nativeRoot = 'HKCU:\Software\Classes\*\shell\LongDecompressNative'
  Add-Check 'classic context-menu root is registered' ((Test-Path -LiteralPath $legacyRoot) -or (Test-DynamicClassicContextMenu)) $legacyRoot
  Add-Check 'Windows 11 sparse menu is not active' ((-not (Test-Path -LiteralPath $nativeRoot)) -or (Test-DynamicClassicContextMenu)) $nativeRoot
  $cascade = Get-ClassicContextMenuCascadeStatus $ExpectedExecutable
  Add-Check 'classic context-menu submenus are complete and target current executable' (
    $cascade.valid
  ) $cascade.detail
}

function Assert-Uninstalled {
  param([string]$InstallLocation)
  Add-Check 'uninstall registry key is removed' (-not (Test-Path -LiteralPath $uninstallKey)) $uninstallKey
  Add-Check 'product registry key is removed or empty' (
    -not (Test-Path -LiteralPath $appProductKey) -or
    @((Get-Item -LiteralPath $appProductKey).GetValueNames()).Count -eq 0
  ) $appProductKey
  Add-Check 'installed executable is removed' (
    -not (Test-Path -LiteralPath (Join-Path $InstallLocation $applicationName))
  ) $InstallLocation
  Add-Check 'installed uninstaller is removed' (
    -not (Test-Path -LiteralPath (Join-Path $InstallLocation 'uninstall.exe'))
  ) $InstallLocation

  $template = Get-Content -Raw -Encoding utf8 -LiteralPath $installerTemplate
  $cleanupKeys = [regex]::Matches($template, 'DeleteRegKey HKCU "([^"]+)"') |
    ForEach-Object { "HKCU:\$($_.Groups[1].Value)" } |
    Sort-Object -Unique
  $remainingKeys = @($cleanupKeys | Where-Object { Test-Path -LiteralPath $_ })
  Add-Check 'all installer-owned context-menu keys are removed' ($remainingKeys.Count -eq 0) (
    "remaining=$($remainingKeys -join ',')"
  )
}

$previousInstallerPath = Resolve-Installer $PreviousInstaller 'Previous installer'
$candidateInstallerPath = Resolve-Installer $CandidateInstaller 'Candidate installer'
$candidateExecutablePath = if ($CandidateExecutable) {
  [IO.Path]::GetFullPath((Resolve-Path -LiteralPath $CandidateExecutable).Path)
} else {
  $null
}

try {
  if (-not $AllowExistingInstall) {
    throw 'This test changes the current-user installation. Re-run with -AllowExistingInstall after reviewing the backup and restore behavior.'
  }
  $nodeVersion = (& node -p 'process.versions.node').Trim()
  if ($LASTEXITCODE -ne 0 -or $nodeVersion -notmatch '^(\d+)\.') {
    throw "Unable to resolve the Node.js release-test runtime: $nodeVersion"
  }
  $nodeMajor = [int]$Matches[1]
  Add-Check 'release-test Node.js runtime uses an admitted LTS major' (
    $nodeMajor -in @(20, 22, 24)
  ) "actual=$nodeVersion; admitted=20|22|24"
  $initialState = Get-InstalledState
  Add-Check 'previous release is installed' ($null -ne $initialState) $uninstallKey
  Add-Check 'installed baseline version matches' ($initialState.version -eq $PreviousVersion) (
    "expected=$PreviousVersion; actual=$($initialState.version)"
  )
  Add-Check 'no installed application process is running' (
    @(Get-CimInstance Win32_Process -Filter "Name = '$applicationName'" -ErrorAction SilentlyContinue).Count -eq 0
  ) "Close $productName before running installed-release validation."
  $baselineContextMenuMode = Get-ContextMenuMode
  $baselineClassicContextMenuCommand = Get-ClassicContextMenuCommand
  $baselineAutoStartRegistration = Get-AutoStartRegistration
  Add-Check 'baseline context-menu mode is valid' (
    $baselineContextMenuMode -in @('none', 'legacy', 'native')
  ) "actual=$baselineContextMenuMode"
  $evidence.baselineContextMenuMode = $baselineContextMenuMode
  $evidence.baselineAutoStartRegistration = $baselineAutoStartRegistration

  New-Item -ItemType Directory -Path $evidenceDirectory -Force | Out-Null
  if ($RunArchiveWorkspaceMatrix -or $RunImageWorkspaceMatrix -or $RunVideoWorkspaceMatrix -or $RunPdfWorkspaceMatrix) {
    $edgeDriverPath = [string]$env:EDGE_DRIVER_PATH
    $tauriDriverPath = if ([string]::IsNullOrWhiteSpace([string]$env:TAURI_DRIVER_PATH)) {
      Join-Path $env:USERPROFILE '.cargo\bin\tauri-driver.exe'
    } else {
      [string]$env:TAURI_DRIVER_PATH
    }
    Add-Check 'installed workspace EdgeDriver prerequisite exists' (
      -not [string]::IsNullOrWhiteSpace($edgeDriverPath) -and
      (Test-Path -LiteralPath $edgeDriverPath -PathType Leaf)
    ) 'Set EDGE_DRIVER_PATH using scripts/install-edge-driver.ps1 before changing the installed application.'
    Add-Check 'installed workspace tauri-driver prerequisite exists' (
      Test-Path -LiteralPath $tauriDriverPath -PathType Leaf
    ) "expected=$tauriDriverPath"
  }
  if ($RunArchiveWorkspaceMatrix) {
    $encryptedRarFixture = Join-Path `
      $projectRoot `
      'test-results\external-archive-fixtures\libarchive-rar-encrypted.rar'
    Add-Check 'installed workspace encrypted RAR fixture exists' (
      Test-Path -LiteralPath $encryptedRarFixture -PathType Leaf
    ) "Run npm.cmd run test:fixtures:archives first; expected=$encryptedRarFixture"
  }
  if ($RunImageWorkspaceMatrix) {
    $imageFixtureRoot = Join-Path $projectRoot 'test-results\media-fixture-audit\fixtures\images'
    foreach ($imageFixture in @('large-photo.jpg', 'large-alpha.png', 'photo.webp')) {
      $imageFixturePath = Join-Path $imageFixtureRoot $imageFixture
      Add-Check "installed image workspace fixture exists: $imageFixture" (
        Test-Path -LiteralPath $imageFixturePath -PathType Leaf
      ) "Run npm.cmd run test:fixtures:media:images first; expected=$imageFixturePath"
    }
  }
  if ($RunVideoRuntimeMatrix) {
    $videoFixturePath = Join-Path `
      $projectRoot `
      'tests\fixtures\media\videos\h264-vfr-audio-rotation-subtitles.mp4'
    Add-Check 'installed video runtime fixture exists' (
      Test-Path -LiteralPath $videoFixturePath -PathType Leaf
    ) "expected=$videoFixturePath"
  }
  if ($RunVideoWorkspaceMatrix) {
    $videoWorkspaceFixturePath = Join-Path `
      $projectRoot `
      'test-results\c05-video-long-large-matrix\inputs\avi-100mib-1080p.avi'
    Add-Check 'installed video workspace large fixture exists' (
      Test-Path -LiteralPath $videoWorkspaceFixturePath -PathType Leaf
    ) "Run npm.cmd run test:video-long-large:real first; expected=$videoWorkspaceFixturePath"
  }
  if ($RunPdfWorkspaceMatrix) {
    $pdfWorkspaceFixturePath = Join-Path `
      $projectRoot `
      'test-results\media-fixture-audit\fixtures\pdfs\large-image.pdf'
    Add-Check 'installed PDF workspace large-image fixture exists' (
      Test-Path -LiteralPath $pdfWorkspaceFixturePath -PathType Leaf
    ) "Run npm.cmd run test:fixtures:media first; expected=$pdfWorkspaceFixturePath"
  }
  $baselineFingerprints = Backup-UserData
  Backup-ContextMenuRegistry
  $evidence.baselineDataFingerprints = $baselineFingerprints
  $restoreRequired = $true

  Invoke-Installer $candidateInstallerPath
  $candidateState = Assert-Installed $CandidateVersion $initialState.installLocation
  if ($candidateExecutablePath) {
    $expectedCandidateHash = Get-FileSha256 $candidateExecutablePath
    $installedCandidateHash = Get-FileSha256 $candidateState.executable
    Add-Check 'installed executable matches candidate build bytes' (
      $expectedCandidateHash -eq $installedCandidateHash
    ) "expected=$expectedCandidateHash; actual=$installedCandidateHash"
  }
  Compare-Fingerprints $baselineFingerprints (Get-DataFingerprints) 'overlay install'

  $candidateProcess = Start-Process -FilePath $candidateState.executable -PassThru -WindowStyle Hidden
  try {
    $deadline = (Get-Date).AddSeconds(20)
    do {
      $candidateMenu = Get-ClassicContextMenuCascadeStatus $candidateState.executable
      if ($candidateMenu.valid) {
        break
      }
      Start-Sleep -Milliseconds 250
    } while ((Get-Date) -lt $deadline)
    Assert-ClassicContextMenu $candidateState.executable
  } finally {
    Stop-InstalledApplication $candidateState.installLocation
    if (-not $candidateProcess.HasExited) {
      $candidateProcess.WaitForExit(5000) | Out-Null
    }
  }
  if ($RunArchiveWorkspaceMatrix) {
    $previousAppBinary = $env:TAURI_APP_BINARY
    try {
      $env:TAURI_APP_BINARY = $candidateState.executable
      & node (Join-Path $projectRoot 'scripts\test-installed-archive-workspace.mjs')
      Add-Check 'installed archive workspace matrix exits successfully' ($LASTEXITCODE -eq 0) (
        "exitCode=$LASTEXITCODE; executable=$($candidateState.executable)"
      )
    } finally {
      if ($null -eq $previousAppBinary) {
        Remove-Item Env:TAURI_APP_BINARY -ErrorAction SilentlyContinue
      } else {
        $env:TAURI_APP_BINARY = $previousAppBinary
      }
      Stop-InstalledApplication $candidateState.installLocation
    }
  }
  if ($RunImageWorkspaceMatrix) {
    $previousAppBinary = $env:TAURI_APP_BINARY
    try {
      $env:TAURI_APP_BINARY = $candidateState.executable
      & node (Join-Path $projectRoot 'scripts\test-installed-image-workspace.mjs')
      Add-Check 'installed image workspace full flow exits successfully' ($LASTEXITCODE -eq 0) (
        "exitCode=$LASTEXITCODE; executable=$($candidateState.executable)"
      )
    } finally {
      if ($null -eq $previousAppBinary) {
        Remove-Item Env:TAURI_APP_BINARY -ErrorAction SilentlyContinue
      } else {
        $env:TAURI_APP_BINARY = $previousAppBinary
      }
      Stop-InstalledApplication $candidateState.installLocation
    }
  }
  if ($RunVideoRuntimeMatrix) {
    $previousAppBinary = $env:TAURI_APP_BINARY
    $previousEvidenceDirectory = $env:VIDEO_RUNTIME_EVIDENCE_DIRECTORY
    try {
      $env:TAURI_APP_BINARY = $candidateState.executable
      $env:VIDEO_RUNTIME_EVIDENCE_DIRECTORY = Join-Path $evidenceDirectory 'video-runtime'
      & node (Join-Path $projectRoot 'scripts\test-installed-video-runtime.mjs')
      Add-Check 'installed video runtime matrix exits successfully' ($LASTEXITCODE -eq 0) (
        "exitCode=$LASTEXITCODE; executable=$($candidateState.executable)"
      )
    } finally {
      if ($null -eq $previousAppBinary) {
        Remove-Item Env:TAURI_APP_BINARY -ErrorAction SilentlyContinue
      } else {
        $env:TAURI_APP_BINARY = $previousAppBinary
      }
      if ($null -eq $previousEvidenceDirectory) {
        Remove-Item Env:VIDEO_RUNTIME_EVIDENCE_DIRECTORY -ErrorAction SilentlyContinue
      } else {
        $env:VIDEO_RUNTIME_EVIDENCE_DIRECTORY = $previousEvidenceDirectory
      }
      Stop-InstalledApplication $candidateState.installLocation
    }
  }
  if ($RunPdfRuntimeMatrix) {
    $previousAppBinary = $env:TAURI_APP_BINARY
    $previousEvidenceDirectory = $env:PDF_RUNTIME_EVIDENCE_DIRECTORY
    try {
      $env:TAURI_APP_BINARY = $candidateState.executable
      $env:PDF_RUNTIME_EVIDENCE_DIRECTORY = Join-Path $evidenceDirectory 'pdf-runtime'
      & node (Join-Path $projectRoot 'scripts\test-installed-pdf-runtime.mjs')
      Add-Check 'installed PDF runtime matrix exits successfully' ($LASTEXITCODE -eq 0) (
        "exitCode=$LASTEXITCODE; executable=$($candidateState.executable)"
      )
    } finally {
      if ($null -eq $previousAppBinary) {
        Remove-Item Env:TAURI_APP_BINARY -ErrorAction SilentlyContinue
      } else {
        $env:TAURI_APP_BINARY = $previousAppBinary
      }
      if ($null -eq $previousEvidenceDirectory) {
        Remove-Item Env:PDF_RUNTIME_EVIDENCE_DIRECTORY -ErrorAction SilentlyContinue
      } else {
        $env:PDF_RUNTIME_EVIDENCE_DIRECTORY = $previousEvidenceDirectory
      }
      Stop-InstalledApplication $candidateState.installLocation
    }
  }
  if ($RunVideoWorkspaceMatrix) {
    $previousAppBinary = $env:TAURI_APP_BINARY
    $previousEvidenceDirectory = $env:VIDEO_WORKSPACE_EVIDENCE_DIRECTORY
    try {
      $env:TAURI_APP_BINARY = $candidateState.executable
      $env:VIDEO_WORKSPACE_EVIDENCE_DIRECTORY = Join-Path $evidenceDirectory 'video-workspace'
      & node (Join-Path $projectRoot 'scripts\test-installed-video-workspace.mjs')
      Add-Check 'installed video workspace full flow exits successfully' ($LASTEXITCODE -eq 0) (
        "exitCode=$LASTEXITCODE; executable=$($candidateState.executable)"
      )
    } finally {
      if ($null -eq $previousAppBinary) {
        Remove-Item Env:TAURI_APP_BINARY -ErrorAction SilentlyContinue
      } else {
        $env:TAURI_APP_BINARY = $previousAppBinary
      }
      if ($null -eq $previousEvidenceDirectory) {
        Remove-Item Env:VIDEO_WORKSPACE_EVIDENCE_DIRECTORY -ErrorAction SilentlyContinue
      } else {
        $env:VIDEO_WORKSPACE_EVIDENCE_DIRECTORY = $previousEvidenceDirectory
      }
      Stop-InstalledApplication $candidateState.installLocation
    }
  }
  if ($RunPdfWorkspaceMatrix) {
    $previousAppBinary = $env:TAURI_APP_BINARY
    $previousEvidenceDirectory = $env:PDF_WORKSPACE_EVIDENCE_DIRECTORY
    try {
      $env:TAURI_APP_BINARY = $candidateState.executable
      $env:PDF_WORKSPACE_EVIDENCE_DIRECTORY = Join-Path $evidenceDirectory 'pdf-workspace'
      & node (Join-Path $projectRoot 'scripts\test-installed-pdf-workspace.mjs')
      Add-Check 'installed PDF workspace full flow exits successfully' ($LASTEXITCODE -eq 0) (
        "exitCode=$LASTEXITCODE; executable=$($candidateState.executable)"
      )
    } finally {
      if ($null -eq $previousAppBinary) {
        Remove-Item Env:TAURI_APP_BINARY -ErrorAction SilentlyContinue
      } else {
        $env:TAURI_APP_BINARY = $previousAppBinary
      }
      if ($null -eq $previousEvidenceDirectory) {
        Remove-Item Env:PDF_WORKSPACE_EVIDENCE_DIRECTORY -ErrorAction SilentlyContinue
      } else {
        $env:PDF_WORKSPACE_EVIDENCE_DIRECTORY = $previousEvidenceDirectory
      }
      Stop-InstalledApplication $candidateState.installLocation
    }
  }
  $candidateRuntimeFingerprints = Get-DataFingerprints
  $evidence.candidateRuntimeDataFingerprints = $candidateRuntimeFingerprints

  $candidateUninstaller = $candidateState.uninstaller
  # Use NSIS silent uninstall here. `/P` is the passive installer switch; when
  # invoked directly on uninstall.exe it may leave the confirmation UI waiting
  # without a visible window.
  $uninstallProcess = Start-Process -FilePath $candidateUninstaller `
    -ArgumentList @('/S') `
    -PassThru -WindowStyle Hidden
  if (-not $uninstallProcess.WaitForExit(90000)) {
    Stop-Process -Id $uninstallProcess.Id -Force -ErrorAction SilentlyContinue
    throw "Candidate uninstaller timed out after 90 seconds: $candidateUninstaller"
  }
  Add-Check 'candidate uninstaller exits successfully' ($uninstallProcess.ExitCode -eq 0) (
    "exitCode=$($uninstallProcess.ExitCode)"
  )
  $uninstallDeadline = (Get-Date).AddSeconds(30)
  while (
    ((Test-Path -LiteralPath $uninstallKey) -or
      (Test-Path -LiteralPath (Join-Path $candidateState.installLocation $applicationName))) -and
    (Get-Date) -lt $uninstallDeadline
  ) {
    Start-Sleep -Milliseconds 250
  }
  Assert-Uninstalled $candidateState.installLocation
  Compare-Fingerprints $candidateRuntimeFingerprints (Get-DataFingerprints) 'uninstall'

  Restore-UserData
  Compare-Fingerprints $baselineFingerprints (Get-DataFingerprints) 'pre-restore user data'
  Invoke-Installer $previousInstallerPath
  $restoredState = Assert-Installed $PreviousVersion $initialState.installLocation
  Compare-Fingerprints $baselineFingerprints (Get-DataFingerprints) 'baseline restore'
  Restore-ContextMenuMode $baselineContextMenuMode $baselineClassicContextMenuCommand
  Restore-AutoStartRegistration $baselineAutoStartRegistration
  Compare-Fingerprints $baselineFingerprints (Get-DataFingerprints) 'baseline menu restore'
  $restoreRequired = $false
  $validationSucceeded = $true
  $evidence.restoredInstallLocation = $restoredState.installLocation
} finally {
  if ($restoreRequired) {
    try {
      $currentState = Get-InstalledState
      if ($currentState) {
        Stop-InstalledApplication $currentState.installLocation
      }
      Invoke-Installer $previousInstallerPath
      $reinstalledState = Get-InstalledState
      if ($reinstalledState) {
        Stop-InstalledApplication $reinstalledState.installLocation
      }
      Restore-UserData
      $recoveredState = Get-InstalledState
      if ($recoveredState) {
        Restore-ContextMenuMode $baselineContextMenuMode $baselineClassicContextMenuCommand
        Restore-AutoStartRegistration $baselineAutoStartRegistration
      }
      $evidence.recovery = 'Previous installer and user-data backup restored after failure.'
    } catch {
      $evidence.recovery = "Automatic recovery failed; backup retained at $backupRoot. Error: $_"
      Write-Warning $evidence.recovery
    }
  }

  $evidence.completedAt = (Get-Date).ToUniversalTime().ToString('o')
  $evidence.succeeded = $validationSucceeded
  if (Test-Path -LiteralPath $evidenceDirectory) {
    $evidencePath = Join-Path $evidenceDirectory 'result.json'
    [IO.File]::WriteAllText(
      $evidencePath,
      ($evidence | ConvertTo-Json -Depth 8),
      [Text.UTF8Encoding]::new($false)
    )
    Write-Output "Installed-release validation evidence: $evidencePath"
  }
  if ($validationSucceeded -and (Test-Path -LiteralPath $backupRoot)) {
    Remove-Item -LiteralPath $backupRoot -Recurse -Force
  } elseif (Test-Path -LiteralPath $backupRoot) {
    Write-Warning "Recovery backup retained at $backupRoot"
  }
}

if (-not $validationSucceeded) {
  throw 'Installed-release validation did not complete successfully.'
}
