import { runUpdaterDownload176Gate } from './updater-download-176-gate.mjs'
import { readEventMessage } from './event-center-e2e.mjs'
import { runTarLzoPrefix175Gate } from './tar-lzo-prefix-rescue-175-gate.mjs'
import { runLzopPrefix174Gate } from './lzop-prefix-rescue-174-gate.mjs'
import { runLzopVolumes173Gate, runLzopVolumesUiFinal173 } from './lzop-numeric-create-173-gate.mjs'
import { runLzopMembers172Gate } from './lzop-multi-create-172-gate.mjs'
import { runTarLzoCreate171Gate, runTarLzoUiFinal171 } from './tar-lzo-create-171-gate.mjs'
import { runLzopCreate1662Gate } from './lzop-create-1662-gate.mjs'
import { runLzopPaths1661Gate, runLzopFinal1661Gate } from './lzop-paths-names-1661-gate.mjs'
import { runLzopMembers1660Gate, runLzopName1660Gate } from './lzop-members-read-1660-gate.mjs'
import { runLzopNumeric1659Gate } from './lzop-numeric-read-1659-gate.mjs'
import { runTarLzo1658Gate } from './tar-lzo-read-convert-1658-gate.mjs'
import { runLzop1657Gate } from './lzop-read-convert-1657-gate.mjs'
import { runSevenzRiscvBcj1656Gate } from './sevenz-riscv-bcj-create-1656-gate.mjs'
import { runSevenzArm64Bcj1655Gate } from './sevenz-arm64-bcj-create-1655-gate.mjs'
import { runSevenzArmThumbBcj1654Gate } from './sevenz-arm-thumb-bcj-create-1654-gate.mjs'
import { runSevenzArm32Bcj1653Gate } from './sevenz-arm32-bcj-create-1653-gate.mjs'
import { runSevenzBcj1652Gate } from './sevenz-x86-bcj-create-1652-gate.mjs'
import { runSevenzDelta1651Gate } from './sevenz-delta-create-1651-gate.mjs'
import { runZipStore1650Gate } from './zip-store-create-1650-gate.mjs'
import { runSevenzCopy1649Gate } from './sevenz-copy-create-1649-gate.mjs'
import { runSevenzPpmd1648Gate } from './sevenz-ppmd-create-1648-gate.mjs'
import { runSevenzDeflate1647Gate } from './sevenz-deflate-create-1647-gate.mjs'
import { runSevenzMethods1646Gate } from './sevenz-compression-methods-1646-gate.mjs'
import { runSevenzBzip2Prefix1645Gate } from './sevenz-bzip2-text-prefix-1645-gate.mjs'
import { runSevenzBzip21644Gate } from './sevenz-bzip2-preview-1644-gate.mjs'
import { runSevenzSolidDeflate64Prefix1643Gate } from './sevenz-solid-deflate64-prefix-1643-gate.mjs'
import { runSevenzDeflate64Prefix1642Gate } from './sevenz-deflate64-text-prefix-1642-gate.mjs'
import { runSevenzPasswordSolidDeflate641641Gate } from './sevenz-password-solid-deflate64-preview-1641-gate.mjs'
import { runSevenzSolidDeflate641640Gate } from './sevenz-solid-deflate64-preview-1640-gate.mjs'
import { runSevenzPasswordDeflate641639Gate } from './sevenz-password-deflate64-preview-1639-gate.mjs'
import { runSevenzDeflate641638Gate } from './sevenz-deflate64-preview-1638-gate.mjs'
import { runSevenzSolidDeflatePrefix1637Gate } from './sevenz-solid-deflate-prefix-1637-gate.mjs'
import { runSevenzDeflatePrefix1636Gate } from './sevenz-deflate-text-prefix-1636-gate.mjs'
import { runSevenzSolidDeflate1635Gate } from './sevenz-solid-deflate-preview-1635-gate.mjs'
import { runSevenzPasswordDeflate1634Gate } from './sevenz-password-deflate-preview-1634-gate.mjs'
import { runSevenzDeflate1633Gate } from './sevenz-deflate-preview-1633-gate.mjs'
import { runSevenzSolidPpmdPrefix1632Gate } from './sevenz-solid-ppmd-text-prefix-1632-gate.mjs'
import { runSevenzPpmdPrefix1631Gate } from './sevenz-ppmd-text-prefix-1631-gate.mjs'
import { runSevenzPasswordSolidPpmd1630Gate } from './sevenz-password-solid-ppmd-preview-1630-gate.mjs'
import { runSevenzSolidPpmd1629Gate } from './sevenz-solid-ppmd-preview-1629-gate.mjs'
import { runSevenzPasswordPpmd1628Gate } from './sevenz-password-ppmd-preview-1628-gate.mjs'
import { runSevenzImage1627Gate } from './sevenz-ppmd-preview-1627-gate.mjs'
import { runSevenzTextPrefix1626Gate } from './sevenz-encrypted-solid-text-prefix-1626-gate.mjs'
import { runSevenzTextPrefix1625Gate } from './sevenz-solid-text-prefix-1625-gate.mjs'
import { runSevenzTextPrefix1624Gate } from './sevenz-password-text-prefix-1624-gate.mjs'
import { runSevenzTextPrefix1623Gate } from './sevenz-text-prefix-1623-gate.mjs'
import { runSevenzEncryptedSolidImage1622Gate } from './sevenz-encrypted-solid-image-1622-gate.mjs'
import { runSevenzEncryptedSolidText1621Gate } from './sevenz-encrypted-solid-text-1621-gate.mjs'
import { runSevenzSolidImage1620Gate } from './sevenz-solid-image-1620-gate.mjs'
import { runSevenzSolidText1619Gate } from './sevenz-solid-text-1619-gate.mjs'
import { runSevenzImage1618Gate } from './sevenz-image-1618-gate.mjs'
import { runSevenzText1617Gate } from './sevenz-text-1617-gate.mjs'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { createHash, randomBytes } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'
import { runOptimizationDesktopGate, runSavedLocationDesktopGate } from './optimization-desktop-gate.mjs'
import { runMediaHistoryDesktopGate } from './media-history-desktop-gate.mjs'
import { runPasswordSplitCreationGate } from './password-split-creation-gate.mjs'
import { runArchiveConversionGate } from './archive-conversion-gate.mjs'
import { runArchiveUpgradeGate } from './archive-upgrade-gate.mjs'
import { runStandardZipDesktopGate } from './standard-zip-desktop-gate.mjs'
import { runArchiveDiagnosisReliabilityGate } from './archive-diagnosis-reliability-gate.mjs'
import { runStandardZipCreateDesktopGate } from './standard-zip-create-desktop-gate.mjs'
import { runArchivePasswordCompatibilityGate } from './archive-password-compatibility-gate.mjs'
import { runZipRecoveryDesktopGate } from './zip-recovery-desktop-gate.mjs'
import { runPasswordRescueFormatsGate } from './password-rescue-formats-gate.mjs'
import { runFailureZipRecoveryGate } from './failure-zip-recovery-gate.mjs'
import { runRarRecoveryGate } from './rar-recovery-gate.mjs'
import { runArchiveRecoveryUpgradeGate } from './archive-recovery-148-gate.mjs'
import { runArchiveContinuityGate } from './archive-continuity-149-gate.mjs'
import { runZipSelection1410Gate } from './zip-selection-1410-gate.mjs'
import { runSfx1411Gate } from './sfx-1411-gate.mjs'
import { runLzip1412Gate } from './lzip-1412-gate.mjs'
import { runZipOutput1414Gate } from './zip-output-1414-gate.mjs'
import { runPartialZip1413Gate } from './partial-zip-1413-gate.mjs'
import { runHaozip1411Gate } from './haozip-1411-gate.mjs'
import { runHaozipZipcrypto1411Gate } from './haozip-zipcrypto-1411-gate.mjs'
import { runZipCodecGate } from './zip-codec-gate.mjs'
import { runArchivePerformanceGate } from './archive-performance-gate.mjs'
import { runSevenZipVolumeReadGate } from './seven-zip-volume-read-gate.mjs'
import { runSevenZipVolumeUiGate } from './seven-zip-volume-ui-gate.mjs'
import { runTaskExecutionScrollGate } from './task-execution-scroll-gate.mjs'
import { runLegacyZipInput1416Gate } from './legacy-zip-input-1416-gate.mjs'
import { runLegacyZipWorkspace1416Gate } from './legacy-zip-workspace-1416-gate.mjs'
import { runLegacyZipOutput1416Gate } from './legacy-zip-output-1416-gate.mjs'
import { runLegacyZipContinuity1416Gate } from './legacy-zip-continuity-1416-gate.mjs'
import { runSevenZipBrowser1417Gate } from './seven-zip-browser-1417-gate.mjs'
import { runHaozipForum7z1417Gate } from './haozip-forum-7z-1417-gate.mjs'
import { runStandardZipx1418Gate } from './standard-zipx-1418-gate.mjs'
import { runRar41419Gate } from './rar4-1419-gate.mjs'
import { runZipPartial1420Gate } from './zip-partial-1420-gate.mjs'
import { runZpaq150Gate } from './zpaq-150-gate.mjs'
import { runZpaq151Gate } from './zpaq-151-gate.mjs'
import { runAlz152Gate } from './alz-152-gate.mjs'
import { runEgg153Gate } from './egg-153-gate.mjs'
import { runEgg154Gate } from './egg-154-gate.mjs'
import { runSfx155Gate } from './sfx-155-gate.mjs'
import { runRar156Gate } from './rar-156-gate.mjs'
import { runSevenz157Gate } from './sevenz-157-gate.mjs'
import { runSfx158Gate } from './sfx-158-gate.mjs'
import { runRar159Gate } from './rar-159-gate.mjs'
import { runEgg1510Gate } from './egg-1510-gate.mjs'
import { runEgg1511Gate } from './egg-1511-gate.mjs'
import { runAlz1512Gate } from './alz-1512-gate.mjs'
import { runTar1513Gate } from './tar-1513-gate.mjs'
import { runTar1514Gate } from './tar-1514-gate.mjs'
import { runIo1516Gate } from './io-1516-gate.mjs'
import { runMultistream1517Gate } from './multistream-1517-gate.mjs'
import { runAes1518Gate } from './aes-1518-gate.mjs'
import { runAes1521Gate } from './aes-1521-gate.mjs'
import { runLzma1523Gate } from './lzma-1523-gate.mjs'
import { runTarLzma1524Gate } from './tar-lzma-1524-gate.mjs'
import { runResultChecksums1525Gate } from './result-checksums-1525-gate.mjs'
import { prepareExplorerChecksum1528Startup, runExplorerChecksum1528Gate } from './explorer-checksums-1528-gate.mjs'
import { runWimVolumes1527Gate } from './wim-volumes-1527-gate.mjs'
import { runSwm1529Gate } from './native-swm-1529-gate.mjs'
import { runZpaqSnapshots1530Gate } from './zpaq-snapshots-1530-gate.mjs'
import { runZipLzma1538Gate } from './zip-lzma-1538-gate.mjs'
import { runZipPpmd1535Gate } from './zip-ppmd-1535-gate.mjs'
import { runZpaqIncremental1536Gate } from './zpaq-incremental-1536-gate.mjs'
import { runZpaqDiff1537Gate } from './zpaq-diff-1537-gate.mjs'
import { runZipBzip1534Gate } from './zip-bzip2-1534-gate.mjs'
import { runWorkflow1551Gate } from './workflow-1551-gate.mjs'
import { runZipLzma1560Gate } from './zip-lzma-1560-gate.mjs'
import { runZipZstd1561Gate } from './zip-zstd-1561-gate.mjs'
import { runZipPpmd1562Gate } from './zip-ppmd-1562-gate.mjs'
import { runZpaqNative1564Gate } from './zpaq-native-1564-gate.mjs'
import { runZpaqNative161Gate } from './zpaq-native-161-gate.mjs'
import { runZpaqTail162Gate } from './zpaq-tail-162-gate.mjs'
import { runZpaqBlock163Gate } from './zpaq-block-163-gate.mjs'
import { runZpaqRetrieval164Gate } from './zpaq-retrieval-164-gate.mjs'
import { runAlzBzip2165Gate } from './alz-bzip2-165-gate.mjs'
import { runWindowMemory166Gate } from './window-memory-166-gate.mjs'
import { runToolsCenter167Gate } from './tools-center-167-gate.mjs'
import { runAlzBounded168Gate } from './alz-bounded-168-gate.mjs'
import { runAlzText169Gate } from './alz-text-169-gate.mjs'
import { runAlzImage1610Gate } from './alz-image-1610-gate.mjs'
import { runAlzPrefix1611Gate } from './alz-prefix-1611-gate.mjs'
import { runEggText1612Gate } from './egg-text-1612-gate.mjs'
import { runEggImage1613Gate } from './egg-image-1613-gate.mjs'
import { runEggSolidText1614Gate } from './egg-solid-text-1614-gate.mjs'
import { runEggSolidImage1615Gate } from './egg-solid-image-1615-gate.mjs'
import { runEggPrefix1616Gate } from './egg-prefix-1616-gate.mjs'
import { runCompactModulesUiGate } from './compact-modules-ui-gate.mjs'
import { runPageUiReview } from './page-ui-review-gate.mjs'
import { runSettingsUpdateThemesGate } from './settings-update-themes-gate.mjs'
import { runReleaseUi160Gate } from './release-ui-160-gate.mjs'
import { runDualPaneArchivesUiGate } from './dual-pane-archives-ui-gate.mjs'
import { runZipXz1563Gate } from './zip-xz-1563-gate.mjs'
import { runZipBzip1559Gate } from './zip-bzip2-1559-gate.mjs'
import { runReader1558Gate } from './reader-1558-gate.mjs'
import { runReader1557Gate } from './reader-1557-gate.mjs'
import { runComparison1556Gate } from './comparison-1556-gate.mjs'
import { runComparison1555Gate } from './comparison-1555-gate.mjs'
import { runComparison1554Gate } from './comparison-1554-gate.mjs'
import { runWorkflow1553Gate } from './workflow-1553-gate.mjs'
import { runWorkflow1552Gate } from './workflow-1552-gate.mjs'
import { runWorkflow1550Gate } from './workflow-1550-gate.mjs'
import { runLibrary1549Gate } from './library-1549-gate.mjs'
import { runLibrary1548Gate } from './library-1548-gate.mjs'
import { runLibrary1547Gate } from './library-1547-gate.mjs'
import { runZipEdit1546Gate } from './zip-edit-1546-gate.mjs'
import { runZipEdit1545Gate } from './zip-edit-1545-gate.mjs'
import { runZipEdit1544Gate } from './zip-edit-1544-gate.mjs'
import { runBatchResults1543Gate } from './batch-results-1543-gate.mjs'
import { runFailureRecovery1542Gate } from './failure-recovery-1542-gate.mjs'
import { runPurposePresets1541Gate } from './purpose-presets-1541-gate.mjs'
import { runSwmCreate1540Gate } from './swm-create-1540-gate.mjs'
import { runWimSolid1539Gate } from './wim-solid-1539-gate.mjs'
import { runWimLzms1533Gate } from './wim-lzms-1533-gate.mjs'
import { runWimLzx1532Gate } from './wim-lzx-1532-gate.mjs'
import { runWimXpress1531Gate } from './wim-xpress-1531-gate.mjs'
import { runZpaqVolumes1526Gate } from './zpaq-volumes-1526-gate.mjs'
import { runLzip1520Gate } from './lzip-1520-gate.mjs'
import { runChecksum1522Gate } from './checksum-1522-gate.mjs'
import { runChecksum1519Gate } from './checksum-1519-gate.mjs'
import { runZip641515Gate } from './zip64-1515-gate.mjs'
import { Builder, By, Capabilities, Key } from 'selenium-webdriver'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const executableSuffix = process.platform === 'win32' ? '.exe' : ''
const tauriConfig = JSON.parse(
  readFileSync(path.join(root, 'src-tauri', 'tauri.conf.json'), 'utf8'),
)
const mediaFixtureManifest = JSON.parse(
  readFileSync(path.join(root, 'tests', 'fixtures', 'media', 'manifest.json'), 'utf8'),
)
const cargoApplication = path.join(
  root,
  'src-tauri',
  'target',
  'release',
  `long-compress-assistant${executableSuffix}`,
)
const application =
  process.env.TAURI_APP_BINARY ||
  cargoApplication
const tauriDriver =
  process.env.TAURI_DRIVER_PATH ||
  path.join(homedir(), '.cargo', 'bin', `tauri-driver${executableSuffix}`)
const cachedEdgeDriver = path.join(root, 'test-results', 'edge-driver-b02', `msedgedriver${executableSuffix}`)
const seleniumEdgeDriverRoot = path.join(homedir(), '.cache', 'selenium', 'msedgedriver', 'win64')
const discoveredEdgeDrivers = existsSync(seleniumEdgeDriverRoot)
  ? readdirSync(seleniumEdgeDriverRoot)
      .sort((left, right) => right.localeCompare(left, undefined, { numeric: true }))
      .map(version => path.join(seleniumEdgeDriverRoot, version, `msedgedriver${executableSuffix}`))
      .filter(candidate => existsSync(candidate))
  : []
const edgeDriverCandidates = [...new Set([
  process.env.EDGE_DRIVER_PATH,
  existsSync(cachedEdgeDriver) ? cachedEdgeDriver : undefined,
  ...discoveredEdgeDrivers,
].filter(Boolean))]
const edgeDriver = edgeDriverCandidates[0]
const webdriverPort = Number.parseInt(process.env.LONG_DECOMPRESS_WEBDRIVER_PORT || '4723', 10)
const nativeWebdriverPort = Number.parseInt(process.env.LONG_DECOMPRESS_NATIVE_WEBDRIVER_PORT || '4724', 10)
const webdriverUrl = `http://127.0.0.1:${webdriverPort}/`
const artifactDirectory = path.join(root, 'test-results', 'desktop-e2e')
const personalSettingsPath = path.join(process.env.APPDATA || homedir(), tauriConfig.tauri.bundle.identifier, 'app_settings.json')
const personalSettingsBefore = existsSync(personalSettingsPath) ? createHash('sha256').update(readFileSync(personalSettingsPath)).digest('hex') : null
const e2eInstanceId =
  process.env.LONG_DECOMPRESS_E2E_INSTANCE_ID || randomBytes(12).toString('hex')
const e2eDataDirectory =
  process.env.LONG_DECOMPRESS_E2E_DATA_DIR ||
  path.join(root, 'test-results', `desktop-e2e-data-${e2eInstanceId}`)
const fileManagerUiFixtureRoot = path.join(e2eDataDirectory, 'file-manager-ui')
let desktopSessionIndex = 0
let webviewUserDataDirectory = path.join(e2eDataDirectory, `webview2-session-${desktopSessionIndex}`)
const bundledSevenZip = path.join(root, 'src-tauri', 'resources', 'archive-engine', '7z.exe')
const productFfmpeg = path.join(root, 'src-tauri', 'resources', 'video-engine', 'ffmpeg.exe')
const productFfprobe = path.join(root, 'src-tauri', 'resources', 'video-engine', 'ffprobe.exe')
const qemuImg =
  process.env.QEMU_IMG_PATH ||
  path.join(root, 'test-results', 'qemu-img-tool', 'root', 'qemu-img.exe')
const wslFsToolRoot =
  process.env.WSL_FS_TOOL_ROOT ||
  path.join(root, 'test-results', 'wsl-fs-tools', 'root')
const wix3ToolRoot =
  process.env.WIX3_TOOL_ROOT ||
  path.join(root, 'test-results', 'wix3-tool', 'root')
const apfsToolRoot =
  process.env.APFS_TOOL_ROOT ||
  path.join(root, 'test-results', 'apfs-tool')
const ovmfFirmware =
  process.env.OVMF_FIRMWARE_PATH ||
  path.join(root, 'test-results', 'ovmf-fixture', 'root', 'usr', 'share', 'OVMF', 'OVMF_CODE_4M.fd')
const externalFixtureDirectory =
  process.env.LONG_DECOMPRESS_EXTERNAL_FIXTURE_DIR ||
  path.join(root, 'test-results', 'external-archive-fixtures')
const hfsxFixture =
  process.env.HFSX_FIXTURE_PATH ||
  path.join(root, 'test-results', 'hfsx-fixture', 'payload.hfsx')
const hfsFixture =
  process.env.HFS_FIXTURE_PATH ||
  path.join(root, 'test-results', 'hfsx-fixture', 'payload.hfs')
const nsisFixture =
  process.env.NSIS_FIXTURE_PATH ||
  path.join(
    root,
    'src-tauri',
    'target',
    'release',
    'bundle',
    'nsis',
    `${tauriConfig.package.productName}_${tauriConfig.package.version}_x64-setup.exe`,
  )
const requireFullFormatMatrix =
  process.argv.includes('--require-full-format-matrix') ||
  process.env.LONG_DECOMPRESS_REQUIRE_FULL_FORMAT_MATRIX === '1'
const watchFolderLifecycleOnly = process.argv.includes('--watch-folder-lifecycle-only')
const resourcePreflightOnly = process.argv.includes('--resource-preflight-only')
const smartAnalysisOnly = process.argv.includes('--smart-analysis-only')
const archiveBrowserOnly = process.argv.includes('--archive-browser-only')
const fileManagerOnly = process.argv.includes('--file-manager-only')
const markOfWebOnly = process.argv.includes('--mark-of-web-only')
const compressionVerificationOnly = process.argv.includes('--compression-verification-only')
const archiveFlowOnly = process.argv.includes('--archive-flow-only')
const numericZipPasswordOnly = process.argv.includes('--numeric-zip-password-only')
const pauseControlOnly = process.argv.includes('--pause-control-only')
const zipTelemetryOnly = process.argv.includes('--zip-telemetry-only')
const optimizationOnly = process.argv.includes('--optimization-only')
const mediaHistoryOnly = process.argv.includes('--media-history-only')
const savedLocationsOnly = process.argv.includes('--saved-locations-only')
const historyOnly = process.argv.includes('--history-only')
const vaultUsageOnly = process.argv.includes('--vault-usage-only')
const encryptedRarOnly = process.argv.includes('--encrypted-rar-only')
const hfsxOnly = process.argv.includes('--hfsx-only')
const tarTelemetryOnly = process.argv.includes('--tar-telemetry-only')
const responsiveLayoutOnly = process.argv.includes('--responsive-layout-only')
const shellPolishOnly = process.argv.includes('--shell-polish-only')
const volumeRootOnly = process.argv.includes('--volume-root-only')
const imageWorkspaceOnly = process.argv.includes('--image-workspace-only')
const imageBatchOnly = process.argv.includes('--image-batch-only')
const imagePickerManualOnly = process.argv.includes('--image-picker-manual-only')
const videoWorkspaceOnly = process.argv.includes('--video-workspace-only')
const pdfWorkspaceOnly = process.argv.includes('--pdf-workspace-only')
const mediaRouteOnly = process.argv.includes('--media-route-only')
const autoStartOnly = process.argv.includes('--auto-start-only')
const missingFullFormatCapabilities = new Set()
const autoStartRegistryKey = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'
const autoStartValueName = 'Long解压'

if ((videoWorkspaceOnly || mediaRouteOnly || mediaHistoryOnly) && path.resolve(application) === path.resolve(cargoApplication)) {
  // A standalone cargo binary resolves Tauri resources beside the executable,
  // while NSIS/updater bundles preserve the configured resources directory.
  // Mirror the bundle payload for this focused real-desktop gate; production
  // validation still checks every copied byte before launching ffprobe.
  cpSync(
    path.join(root, 'src-tauri', 'resources', 'video-engine'),
    path.join(path.dirname(cargoApplication), 'video-engine'),
    { recursive: true, force: true },
  )
}

if ((pdfWorkspaceOnly || mediaRouteOnly || mediaHistoryOnly) && path.resolve(application) === path.resolve(cargoApplication)) {
  cpSync(
    path.join(root, 'src-tauri', 'resources', 'pdf-engine'),
    path.join(path.dirname(cargoApplication), 'pdf-engine'),
    { recursive: true, force: true },
  )
}

function recordMissingFullFormatCapability(capability, preparation) {
  missingFullFormatCapabilities.add(`${capability} — ${preparation}`)
  console.log(`[desktop-e2e] ${capability} unavailable; prepare with: ${preparation}`)
}

function assertFullFormatMatrixReady() {
  if (!requireFullFormatMatrix || missingFullFormatCapabilities.size === 0) return
  throw new Error(
    `Full-format matrix is incomplete:\n- ${[...missingFullFormatCapabilities].join('\n- ')}`,
  )
}

if (process.platform !== 'win32') {
  throw new Error('The real desktop smoke test currently targets Windows WebView2.')
}
for (const [label, target] of [
  ['Tauri application', application],
  ['tauri-driver', tauriDriver],
  ['Microsoft EdgeDriver', edgeDriver],
]) {
  if (!target || !existsSync(target)) {
    throw new Error(`${label} was not found: ${target || '<unset>'}`)
  }
}

let driver
let tauriDriverProcess
let devToolsPortMirror
let activeEdgeDriver = edgeDriver
let driverOutput = ''
let fixtureDirectory
let completedSuccessfully = false
let autoStartRegistryOwnedByTest = false

function createRawZstdFrame(payload) {
  const input = Buffer.from(payload)
  assert.ok(input.length <= 255, 'the inline Zstandard fixture must fit a one-byte content-size field')
  const blockHeader = (input.length << 3) | 1
  return Buffer.concat([
    Buffer.from([0x28, 0xb5, 0x2f, 0xfd, 0x20, input.length]),
    Buffer.from([blockHeader & 0xff, (blockHeader >>> 8) & 0xff, (blockHeader >>> 16) & 0xff]),
    input,
  ])
}

function appendDriverOutput(chunk) {
  driverOutput = `${driverOutput}${chunk}`.slice(-32_768)
  process.stdout.write(chunk)
}

async function waitForWebDriver(timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (tauriDriverProcess.exitCode !== null) {
      throw new Error(`tauri-driver exited early with code ${tauriDriverProcess.exitCode}`)
    }
    try {
      const response = await fetch(`${webdriverUrl}status`)
      if (response.ok) return
    } catch {
      // The driver has not opened its socket yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw new Error('Timed out waiting for tauri-driver to become ready.')
}

function terminateProcessTree(processId) {
  if (!processId) return
  spawnSync('taskkill.exe', ['/pid', String(processId), '/t', '/f'], {
    stdio: 'ignore',
    windowsHide: true,
  })
}

function desktopApplicationProcessIds() {
  const escapedApplication = application.replaceAll("'", "''")
  const result = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -eq '${escapedApplication}' } | ForEach-Object { $_.ProcessId }`,
    ],
    { encoding: 'utf8', windowsHide: true },
  )
  assert.ifError(result.error)
  assert.equal(result.status, 0, `failed to inspect the desktop application process: ${result.stderr}`)
  return result.stdout
    .split(/\r?\n/u)
    .map(value => Number.parseInt(value.trim(), 10))
    .filter(Number.isInteger)
}

function inspectExplorerWindows() {
  const script = [
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
    '$shell = New-Object -ComObject Shell.Application',
    '$items = @($shell.Windows() | ForEach-Object {',
    '  try {',
    '    $selected = @($_.Document.SelectedItems() | ForEach-Object { $_.Path })',
    '    [PSCustomObject]@{ Folder = $_.Document.Folder.Self.Path; Selected = $selected }',
    '  } catch {}',
    '})',
    'ConvertTo-Json -Compress -Depth 4 -InputObject $items',
  ].join('; ')
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
    encoding: 'utf8', windowsHide: true,
  })
  assert.ifError(result.error)
  assert.equal(result.status, 0, `failed to inspect Explorer windows: ${result.stderr}`)
  return result.stdout.trim() ? JSON.parse(result.stdout) : []
}

async function waitForExplorerTarget(targetPath, expectSelection) {
  const expected = path.resolve(targetPath).toLocaleLowerCase('en-US')
  const deadline = Date.now() + 15_000
  while (Date.now() < deadline) {
    const windows = inspectExplorerWindows()
    const matched = windows.some(window => expectSelection
      ? (window.Selected || []).some(selected => path.resolve(selected).toLocaleLowerCase('en-US') === expected)
      : window.Folder && path.resolve(window.Folder).toLocaleLowerCase('en-US') === expected)
    if (matched) return windows
    await new Promise(resolve => setTimeout(resolve, 300))
  }
  throw new Error(`Explorer did not ${expectSelection ? 'select' : 'open'} the expected path: ${targetPath}`)
}

function closeExplorerWindowsUnder(rootPath) {
  const escapedRoot = path.resolve(rootPath).replaceAll("'", "''")
  const script = [
    `$root = [System.IO.Path]::GetFullPath('${escapedRoot}')`,
    '$shell = New-Object -ComObject Shell.Application',
    '@($shell.Windows()) | ForEach-Object {',
    '  try {',
    '    $folder = [System.IO.Path]::GetFullPath($_.Document.Folder.Self.Path)',
    '    if ($folder.StartsWith($root, [System.StringComparison]::OrdinalIgnoreCase)) { $_.Quit() }',
    '  } catch {}',
    '}',
  ].join('; ')
  spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
    encoding: 'utf8', windowsHide: true,
  })
}

async function waitForStandaloneFileContent(filePath, expectedContent, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      if (readFileSync(filePath, 'utf8') === expectedContent) return
    } catch {
      // The standalone process has not written its probe yet.
    }
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  throw new Error(`Timed out waiting for ${filePath} to contain ${expectedContent}`)
}

function readAutoStartRegistryValue() {
  const result = spawnSync(
    'reg.exe',
    ['query', autoStartRegistryKey, '/v', autoStartValueName],
    { encoding: 'utf8', windowsHide: true },
  )
  if (result.status === 1) return null
  assert.ifError(result.error)
  assert.equal(result.status, 0, result.stderr || result.stdout)
  // reg.exe follows the active Windows console code page, so the non-ASCII
  // value name may be mojibake when Node decodes stdout. REG_SZ is stable.
  const match = result.stdout.match(/^\s+\S+\s+REG_SZ\s+(.+)$/mu)
  assert.ok(match, `unable to parse the auto-start value: ${result.stdout}`)
  return match[1].trim()
}

function removeAutoStartRegistryValue() {
  const result = spawnSync(
    'reg.exe',
    ['delete', autoStartRegistryKey, '/v', autoStartValueName, '/f'],
    { encoding: 'utf8', windowsHide: true },
  )
  assert.ifError(result.error)
  assert.ok([0, 1].includes(result.status), result.stderr || result.stdout)
}

async function startTauriDriver() {
  tauriDriverProcess = spawn(
    tauriDriver,
    ['--port', String(webdriverPort), '--native-port', String(nativeWebdriverPort), '--native-driver', activeEdgeDriver],
    {
      cwd: root,
      env: {
        ...process.env,
        LONG_DECOMPRESS_E2E_DATA_DIR: e2eDataDirectory,
        LONG_DECOMPRESS_E2E_FILE_MANAGER_ROOT: fileManagerUiFixtureRoot,
        LONG_DECOMPRESS_E2E_INSTANCE_ID: e2eInstanceId,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    },
  )
  tauriDriverProcess.stdout.on('data', appendDriverOutput)
  tauriDriverProcess.stderr.on('data', appendDriverOutput)
  await waitForWebDriver()
}

function forwardContextAction(flag, files) {
  const result = spawnSync(application, [flag, ...files], {
    cwd: root,
    env: {
      ...process.env,
      LONG_DECOMPRESS_E2E_DATA_DIR: e2eDataDirectory,
      LONG_DECOMPRESS_E2E_INSTANCE_ID: e2eInstanceId,
    },
    encoding: 'utf8',
    timeout: 30_000,
    windowsHide: true,
  })
  assert.ifError(result.error)
  assert.equal(
    result.status,
    0,
    `the second application instance failed to forward ${flag}: ${result.stderr || result.stdout}`,
  )
}

function runFixtureCommand(command, args, label, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd || fixtureDirectory,
    env: options.env || process.env,
    encoding: 'utf8',
    timeout: options.timeout || 30_000,
    windowsHide: true,
  })
  assert.ifError(result.error)
  assert.equal(
    result.status,
    0,
    `${label} fixture creation failed: ${result.stderr || result.stdout}`,
  )
}

async function performNativeWindowGesture(element, eventType, startX, startY, deltaX, deltaY) {
  const processId = desktopApplicationProcessIds()[0]
  const script = `
Add-Type -AssemblyName System.Windows.Forms
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class LongDecompressTitlebarMouse {
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint flags, uint dx, uint dy, uint data, UIntPtr extraInfo);
}
'@
$original = [System.Windows.Forms.Cursor]::Position
try {
  $application = Get-Process -Id ${processId}
  [LongDecompressTitlebarMouse]::SetForegroundWindow($application.MainWindowHandle) | Out-Null
  Start-Sleep -Milliseconds 180
  $dragX = ${startX}; $dragY = ${startY}
  [LongDecompressTitlebarMouse]::SetCursorPos($dragX, $dragY) | Out-Null
  Start-Sleep -Milliseconds 120
  [LongDecompressTitlebarMouse]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero)
  [LongDecompressTitlebarMouse]::SetForegroundWindow($application.MainWindowHandle) | Out-Null
  Start-Sleep -Milliseconds 120
  [Console]::Out.WriteLine('READY')
  [Console]::Out.Flush()
  Start-Sleep -Milliseconds 900
  1..8 | ForEach-Object {
    $x = $dragX + [Math]::Round(${deltaX} * $_ / 8)
    $y = $dragY + [Math]::Round(${deltaY} * $_ / 8)
    [LongDecompressTitlebarMouse]::SetCursorPos($x, $y) | Out-Null
    Start-Sleep -Milliseconds 45
  }
  [LongDecompressTitlebarMouse]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
  Start-Sleep -Milliseconds 160
} finally {
  [LongDecompressTitlebarMouse]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
  [LongDecompressTitlebarMouse]::SetCursorPos($original.X, $original.Y) | Out-Null
}`
  const nativeInput = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  })
  let stdout = ''
  let stderr = ''
  nativeInput.stdout.on('data', chunk => { stdout += chunk })
  nativeInput.stderr.on('data', chunk => { stderr += chunk })
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('native titlebar pointer-down did not become ready')), 10_000)
    const inspect = () => {
      if (!stdout.includes('READY')) return
      clearTimeout(timeout)
      nativeInput.stdout.off('data', inspect)
      resolve()
    }
    nativeInput.stdout.on('data', inspect)
  })
  await driver.executeScript((target, type) => {
    const EventType = type === 'pointerdown' ? PointerEvent : MouseEvent
    target.dispatchEvent(new EventType(type, { bubbles: true, button: 0, buttons: 1, pointerId: 91 }))
  }, element, eventType)
  const exitCode = await new Promise((resolve, reject) => {
    nativeInput.once('error', reject)
    nativeInput.once('exit', resolve)
  })
  assert.equal(exitCode, 0, `native titlebar drag failed: ${stderr || stdout}`)
}

function readNativeApplicationWindowRect() {
  const processIds = desktopApplicationProcessIds()
  assert.equal(processIds.length, 1, `expected one workspace application window, found ${processIds.length}`)
  const script = `
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class LongDecompressNativeWindow {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X; public int Y; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hwnd, out RECT rect);
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr hwnd, out RECT rect);
  [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr hwnd, ref POINT point);
}
'@
$process = Get-Process -Id ${processIds[0]}
$rect = New-Object LongDecompressNativeWindow+RECT
if (-not [LongDecompressNativeWindow]::GetWindowRect($process.MainWindowHandle, [ref]$rect)) { exit 3 }
$client = New-Object LongDecompressNativeWindow+RECT
$origin = New-Object LongDecompressNativeWindow+POINT
if (-not [LongDecompressNativeWindow]::GetClientRect($process.MainWindowHandle, [ref]$client)) { exit 4 }
if (-not [LongDecompressNativeWindow]::ClientToScreen($process.MainWindowHandle, [ref]$origin)) { exit 5 }
[pscustomobject]@{ left=$rect.Left; top=$rect.Top; right=$rect.Right; bottom=$rect.Bottom; width=$rect.Right-$rect.Left; height=$rect.Bottom-$rect.Top; clientLeft=$origin.X; clientTop=$origin.Y; clientRight=$origin.X+$client.Right; clientBottom=$origin.Y+$client.Bottom; clientWidth=$client.Right; clientHeight=$client.Bottom } | ConvertTo-Json -Compress`
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
    encoding: 'utf8',
    timeout: 10_000,
    windowsHide: true,
  })
  assert.ifError(result.error)
  assert.equal(result.status, 0, `failed to read native window bounds: ${result.stderr || result.stdout}`)
  return JSON.parse(result.stdout.trim())
}

function createZipCompatibleFixture(outputPath, sourcePath) {
  runFixtureCommand(
    bundledSevenZip,
    ['a', '-tzip', '-y', outputPath, sourcePath],
    path.extname(outputPath).slice(1).toUpperCase(),
  )
}

function createArFixture(outputPath, entryName, payload) {
  createArEntries(outputPath, [[entryName, payload]])
}

function createArEntries(outputPath, entries) {
  const chunks = [Buffer.from('!<arch>\n', 'ascii')]
  for (const [entryName, payload] of entries) {
    assert.ok(entryName.length <= 15, `AR fixture entry name is too long: ${entryName}`)
    const identifier = `${entryName}/`.padEnd(16, ' ')
    const timestamp = '0'.padEnd(12, ' ')
    const owner = '0'.padEnd(6, ' ')
    const group = '0'.padEnd(6, ' ')
    const mode = '100644'.padEnd(8, ' ')
    const size = String(payload.length).padEnd(10, ' ')
    chunks.push(
      Buffer.from(`${identifier}${timestamp}${owner}${group}${mode}${size}\x60\n`, 'ascii'),
      payload,
    )
    if (payload.length % 2 !== 0) chunks.push(Buffer.from('\n'))
  }
  writeFileSync(outputPath, Buffer.concat(chunks))
}

function createXarFixture(outputPath, entryName, payload) {
  const toc = Buffer.from(
    `<?xml version="1.0" encoding="UTF-8"?>` +
      `<xar><toc><creation-time>1970-01-01T00:00:00Z</creation-time>` +
      `<file id="1"><name>${entryName}</name><type>file</type><mode>0644</mode>` +
      `<data><length>${payload.length}</length><offset>0</offset><size>${payload.length}</size>` +
      `<encoding style="application/octet-stream"/></data></file></toc></xar>`,
    'utf8',
  )
  const compressedToc = deflateSync(toc)
  const header = Buffer.alloc(28)
  header.write('xar!', 0, 'ascii')
  header.writeUInt16BE(header.length, 4)
  header.writeUInt16BE(1, 6)
  header.writeBigUInt64BE(BigInt(compressedToc.length), 8)
  header.writeBigUInt64BE(BigInt(toc.length), 16)
  header.writeUInt32BE(0, 24)
  writeFileSync(outputPath, Buffer.concat([header, compressedToc, payload]))
}

function fileSha256(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex')
}

function toWslMountPath(windowsPath) {
  const resolved = path.resolve(windowsPath)
  const match = /^([a-zA-Z]):[\\/](.*)$/.exec(resolved)
  assert.ok(match, `cannot map path into WSL: ${windowsPath}`)
  return `/mnt/${match[1].toLowerCase()}/${match[2].replaceAll('\\', '/')}`
}

async function waitForStableFile(filePath, timeoutMs = 60_000) {
  let lastSize = -1
  let stablePolls = 0
  await driver.wait(() => {
    try {
      if (!existsSync(filePath)) return false
      const currentSize = statSync(filePath).size
      stablePolls = currentSize > 0 && currentSize === lastSize ? stablePolls + 1 : 0
      lastSize = currentSize
      return stablePolls >= 3
    } catch {
      return false
    }
  }, timeoutMs)
}

async function waitForFileContent(filePath, expectedContent, timeoutMs = 60_000) {
  await driver.wait(() => {
    try {
      return readFileSync(filePath, 'utf8') === expectedContent
    } catch {
      return false
    }
  }, timeoutMs)
}

async function waitForNonEmptyText(selector, timeoutMs = 30_000) {
  return driver.wait(async () => {
    try {
      const elements = await driver.findElements(By.css(selector))
      if (elements.length === 0) return false
      const text = (await elements[0].getAttribute('textContent')).trim()
      return text || false
    } catch {
      // Vue may replace the matched element while a route is rendering.
      return false
    }
  }, timeoutMs)
}

async function waitForNonEmptyFile(filePath, timeoutMs = 30_000) {
  await driver.wait(() => {
    try {
      return existsSync(filePath) && statSync(filePath).size > 0
    } catch {
      return false
    }
  }, timeoutMs)
}

async function callDesktopBridge(method, ...args) {
  const result = await driver.executeAsyncScript(
    (bridgeMethod, bridgeArgs, done) => {
      const bridge = window.__LONG_DECOMPRESS_DESKTOP_E2E__
      if (!bridge || typeof bridge[bridgeMethod] !== 'function') {
        done({ ok: false, error: `Desktop E2E bridge method is unavailable: ${bridgeMethod}` })
        return
      }
      Promise.resolve(bridge[bridgeMethod](...bridgeArgs))
        .then((value) => done({ ok: true, value }))
        .catch((error) => done({ ok: false, error: String(error) }))
    },
    method,
    args,
  )
  assert.equal(result?.ok, true, result?.error || `Desktop E2E bridge call failed: ${method}`)
  return result.value
}

async function callDesktopBridgeFailure(method, ...args) {
  const result = await driver.executeAsyncScript(
    (bridgeMethod, bridgeArgs, done) => {
      const bridge = window.__LONG_DECOMPRESS_DESKTOP_E2E__
      if (!bridge || typeof bridge[bridgeMethod] !== 'function') {
        done({ ok: false, error: `Desktop E2E bridge method is unavailable: ${bridgeMethod}` })
        return
      }
      Promise.resolve(bridge[bridgeMethod](...bridgeArgs))
        .then((value) => done({ ok: true, value }))
        .catch((error) => done({ ok: false, error: String(error) }))
    },
    method,
    args,
  )
  assert.equal(result?.ok, false, `${method} unexpectedly succeeded`)
  return result.error || ''
}

const normalizedDesktopPath = (value) => {
  const windowsPath = String(value).replaceAll('/', '\\')
  const portablePath = windowsPath.startsWith('\\\\?\\UNC\\')
    ? `\\\\${windowsPath.slice(8)}`
    : windowsPath.startsWith('\\\\?\\')
      ? windowsPath.slice(4)
      : windowsPath
  return path.resolve(portablePath).replaceAll('/', '\\').toLowerCase()
}

const findFileRecursively = (rootPath, fileName) => {
  if (!existsSync(rootPath)) return null
  for (const entry of readdirSync(rootPath, { withFileTypes: true })) {
    const target = path.join(rootPath, entry.name)
    if (entry.isDirectory()) {
      const found = findFileRecursively(target, fileName)
      if (found) return found
    } else if (entry.isFile() && entry.name === fileName) {
      return target
    }
  }
  return null
}

const createLargeMetadataTar = (targetPath, entryCount) => {
  const archive = Buffer.alloc(entryCount * 512 + 1024)
  const writeOctal = (header, offset, length, value) => {
    header.write(`${value.toString(8).padStart(length - 1, '0')}\0`, offset, length, 'ascii')
  }
  for (let index = 0; index < entryCount; index += 1) {
    const header = archive.subarray(index * 512, (index + 1) * 512)
    header.write(`bulk/entry-${String(index).padStart(6, '0')}.txt`, 0, 100, 'utf8')
    writeOctal(header, 100, 8, 0o644)
    writeOctal(header, 108, 8, 0)
    writeOctal(header, 116, 8, 0)
    writeOctal(header, 124, 12, 0)
    writeOctal(header, 136, 12, 1_700_000_000)
    header.fill(0x20, 148, 156)
    header.write('0', 156, 1, 'ascii')
    header.write('ustar\0', 257, 6, 'ascii')
    header.write('00', 263, 2, 'ascii')
    const checksum = header.reduce((sum, value) => sum + value, 0)
    header.write(`${checksum.toString(8).padStart(6, '0')}\0 `, 148, 8, 'ascii')
  }
  writeFileSync(targetPath, archive)
}

async function runArchiveBrowserDesktopGate() {
  console.log('[desktop-e2e] verifying archive-browser UI with long paths, passwords, and exact extraction')
  await callDesktopBridge('clearTasks')
  const browserFixtureRoot = path.join(fixtureDirectory, 'archive-browser')
  const sourceRoot = path.join(browserFixtureRoot, 'sources')
  const archiveRoot = path.join(browserFixtureRoot, 'archives')
  mkdirSync(sourceRoot, { recursive: true })
  mkdirSync(archiveRoot, { recursive: true })

  const resolvedE2eData = path.resolve(e2eDataDirectory)
  const resolvedUiRoot = path.resolve(fileManagerUiFixtureRoot)
  assert.equal(path.dirname(resolvedUiRoot), resolvedE2eData, 'file-manager UI fixture must stay inside the isolated E2E data root')
  if (existsSync(resolvedUiRoot)) rmSync(resolvedUiRoot, { recursive: true, force: true })
  const explorerDirectory = path.join(resolvedUiRoot, '中文 空格目录')
  const explorerFile = path.join(explorerDirectory, '定位 文件.txt')
  const junctionTarget = path.join(resolvedUiRoot, '真实目标')
  const protectedJunction = path.join(resolvedUiRoot, '系统特殊目录')
  mkdirSync(explorerDirectory, { recursive: true })
  mkdirSync(junctionTarget, { recursive: true })
  writeFileSync(explorerFile, 'real Explorer selection target')
  symlinkSync(junctionTarget, protectedJunction, 'junction')

  const longSegments = Array.from({ length: 8 }, (_, index) => `中文长目录-${index + 1}-${'层级'.repeat(3)}`)
  const zipRootName = '资料集合'
  const zipKeepRelative = path.join(zipRootName, ...longSegments, '保留文件.txt')
  const zipSkipRelative = path.join(zipRootName, '不应解压.txt')
  const zipKeepSource = path.join(sourceRoot, zipKeepRelative)
  const zipSkipSource = path.join(sourceRoot, zipSkipRelative)
  const zipKeepPayload = 'Long解压 archive browser 中文长路径 selective payload\n'
  mkdirSync(path.dirname(zipKeepSource), { recursive: true })
  writeFileSync(zipKeepSource, zipKeepPayload, 'utf8')
  writeFileSync(zipSkipSource, 'must remain inside the archive', 'utf8')
  const browserZip = path.join(archiveRoot, '中文长路径.zip')
  runFixtureCommand(bundledSevenZip, ['a', '-tzip', '-y', browserZip, zipRootName], 'archive browser ZIP', {
    cwd: sourceRoot,
  })

  const passwordRootName = '密码资料'
  const passwordKeepRelative = path.join(passwordRootName, '安全目录', '只解压这一项.txt')
  const passwordSkipRelative = path.join(passwordRootName, '不要解压.txt')
  const passwordKeepSource = path.join(sourceRoot, passwordKeepRelative)
  mkdirSync(path.dirname(passwordKeepSource), { recursive: true })
  writeFileSync(passwordKeepSource, 'password 7z selected payload', 'utf8')
  writeFileSync(path.join(sourceRoot, passwordSkipRelative), 'password 7z excluded payload', 'utf8')
  const browser7z = path.join(archiveRoot, '密码与中文.7z')
  runFixtureCommand(
    bundledSevenZip,
    ['a', '-t7z', '-pdesktop-browser-secret', '-mhe=on', '-y', browser7z, passwordRootName],
    'archive browser encrypted 7Z',
    { cwd: sourceRoot },
  )
  const defaultOpenRootName = '默认应用安全打开'
  const defaultOpenRoot = path.join(sourceRoot, defaultOpenRootName)
  mkdirSync(defaultOpenRoot, { recursive: true })
  const openTxtPayload = Buffer.from('Long解压 A-03 Windows default TXT application\n', 'utf8')
  const openPngPayload = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415408d763f8cfc0f01f00050001ff89993d1d0000000049454e44ae426082', 'hex')
  const openPdfPayload = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 0/Kids[]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n', 'ascii')
  writeFileSync(path.join(defaultOpenRoot, '说明 文档.txt'), openTxtPayload)
  writeFileSync(path.join(defaultOpenRoot, '超长 日志.log'), Buffer.alloc(1024 * 1024 + 4096, 0x78))
  writeFileSync(path.join(defaultOpenRoot, '伪装 二进制.txt'), Buffer.from([0, 1, 2, 3, 0, 255, 8]))
  writeFileSync(path.join(defaultOpenRoot, '像素 图片.png'), openPngPayload)
  writeFileSync(path.join(defaultOpenRoot, '空白 文档.pdf'), openPdfPayload)
  writeFileSync(path.join(defaultOpenRoot, '禁止自动启动.cmd'), '@echo A-03-dangerous-content-must-not-run>"%TEMP%\\long-a03-danger.marker"\r\n', 'utf8')
  const defaultOpenZip = path.join(archiveRoot, '默认应用打开.zip')
  runFixtureCommand(
    bundledSevenZip,
    ['a', '-tzip', '-y', defaultOpenZip, defaultOpenRootName],
    'archive default-open ZIP',
    { cwd: sourceRoot },
  )
  const defaultOpenZone = '[ZoneTransfer]\r\nZoneId=3\r\nHostUrl=https://example.test/default-open.zip\r\n'
  writeFileSync(`${defaultOpenZip}:Zone.Identifier`, defaultOpenZone, 'utf8')

  const utf16PreviewName = 'UTF16 本地文本.txt'
  const utf16PreviewPayload = Buffer.concat([
    Buffer.from([0xff, 0xfe]),
    Buffer.from('Long解压 UTF-16 真实 TAR 文本\n第二行', 'utf16le'),
  ])
  writeFileSync(path.join(sourceRoot, utf16PreviewName), utf16PreviewPayload)
  const textPreviewTar = path.join(archiveRoot, '文本预览.tar')
  runFixtureCommand(
    bundledSevenZip,
    ['a', '-ttar', '-y', textPreviewTar, utf16PreviewName],
    'archive text-preview TAR',
    { cwd: sourceRoot },
  )

  const nestedSource = path.join(sourceRoot, 'nested-workspace')
  mkdirSync(nestedSource, { recursive: true })
  const nestedLeafName = '最内层结果.txt'
  const nestedLeafPayload = 'Long解压 A-05 真实三层嵌套选择性解压\n'
  writeFileSync(path.join(nestedSource, nestedLeafName), nestedLeafPayload, 'utf8')
  writeFileSync(path.join(nestedSource, '第四层占位.txt'), 'must not be entered at depth four', 'utf8')
  const fourthArchiveName = '第四层.zip'
  runFixtureCommand(bundledSevenZip, ['a', '-tzip', '-y', fourthArchiveName, '第四层占位.txt'], 'fourth-level ZIP', { cwd: nestedSource })
  const nestedInnerName = '内层.zip'
  runFixtureCommand(bundledSevenZip, ['a', '-tzip', '-y', nestedInnerName, nestedLeafName, fourthArchiveName], 'nested inner ZIP', { cwd: nestedSource })
  const nestedMiddleName = '加密中层.7z'
  runFixtureCommand(
    bundledSevenZip,
    ['a', '-t7z', '-pnested-middle-secret', '-mhe=on', '-y', nestedMiddleName, nestedInnerName],
    'encrypted nested middle 7Z',
    { cwd: nestedSource },
  )
  writeFileSync(path.join(nestedSource, '损坏内层.zip'), Buffer.from('504b030462726f6b656e', 'hex'))
  const nestedOuter = path.join(archiveRoot, '外层工作区.zip')
  runFixtureCommand(
    bundledSevenZip,
    ['a', '-tzip', '-y', nestedOuter, nestedMiddleName, '损坏内层.zip'],
    'nested outer ZIP',
    { cwd: nestedSource },
  )

  const cancellableTar = path.join(archiveRoot, '大量目录项-取消读取.tar')
  createLargeMetadataTar(cancellableTar, 180_000)
  const zstdEntryName = '后端能力来源.zst'
  writeFileSync(path.join(sourceRoot, zstdEntryName), createRawZstdFrame('backend capability source'))
  const capabilityOuter = path.join(archiveRoot, '能力来源验证.zip')
  runFixtureCommand(
    bundledSevenZip,
    ['a', '-tzip', '-y', capabilityOuter, zstdEntryName],
    'archive capability-source ZIP',
    { cwd: sourceRoot },
  )

  await (await waitForElement('[data-testid="nav-Decompress"]')).click()
  await driver.actions().keyDown(Key.CONTROL).keyDown(Key.SHIFT).sendKeys('s').keyUp(Key.SHIFT).keyUp(Key.CONTROL).perform()
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/special-compression'), 30_000)
  await waitForElement('[data-testid="special-compression-center"]')
  await new Promise(resolve => setTimeout(resolve, 600))
  const specialLayout = await driver.executeScript(() => {
    const page = document.querySelector('.special-compression-view')
    const header = document.querySelector('.special-compression-header')
    const heading = document.querySelector('.special-compression-heading')
    const tabs = document.querySelector('[data-testid="special-compression-mode-switch"]')
    const workspace = document.querySelector('[data-testid="image-compression-workspace"]')
    const rect = element => {
      if (!element) return null
      const value = element.getBoundingClientRect()
      return { top: value.top, right: value.right, bottom: value.bottom, left: value.left, width: value.width, height: value.height }
    }
    return {
      page: page && { clientHeight: page.clientHeight, scrollHeight: page.scrollHeight, clientWidth: page.clientWidth, scrollWidth: page.scrollWidth },
      header: rect(header), heading: rect(heading), tabs: rect(tabs),
      workspace: workspace && { clientHeight: workspace.clientHeight, scrollHeight: workspace.scrollHeight },
      settingsVisible: Boolean(document.querySelector('[data-testid="image-compression-workspace"] .global-settings-card')),
    }
  })
  assert.ok(specialLayout.tabs.left > specialLayout.heading.left, `special-compression tabs must occupy the title row's right side: ${JSON.stringify(specialLayout)}`)
  assert.ok(specialLayout.tabs.top >= specialLayout.header.top - 1 && specialLayout.tabs.bottom <= specialLayout.header.bottom + 1, `special-compression tabs must stay in the title row: ${JSON.stringify(specialLayout)}`)
  assert.equal(specialLayout.settingsVisible, false, 'image batch settings must be collapsed before files are added')
  assert.ok(specialLayout.page.scrollHeight <= specialLayout.page.clientHeight + 1, `empty special-compression page must not scroll vertically: ${JSON.stringify(specialLayout)}`)
  assert.ok(specialLayout.page.scrollWidth <= specialLayout.page.clientWidth + 1, `special-compression page must not scroll horizontally: ${JSON.stringify(specialLayout)}`)
  assert.ok(specialLayout.workspace.scrollHeight <= specialLayout.workspace.clientHeight + 1, `empty image workspace must not need vertical scrolling: ${JSON.stringify(specialLayout)}`)
  const shellGeometry = async () => driver.executeScript(() => {
    const shell = document.querySelector('.special-compression-shell')?.getBoundingClientRect()
    const page = document.documentElement
    return shell && { width: shell.width, height: shell.height, pageClientHeight: page.clientHeight, pageScrollHeight: page.scrollHeight }
  })
  const assertStableShellGeometry = (before, after, label) => {
    assert.ok(Math.abs(after.width - before.width) <= 0.1, `${label} shell width changed: ${JSON.stringify({ before, after })}`)
    assert.ok(Math.abs(after.height - before.height) <= 0.1, `${label} shell height changed: ${JSON.stringify({ before, after })}`)
    assert.equal(after.pageClientHeight, before.pageClientHeight, `${label} page client height changed`)
    assert.equal(after.pageScrollHeight, before.pageScrollHeight, `${label} page scroll height changed`)
  }
  const imageShellBefore = await shellGeometry()
  await (await waitForElement('[data-testid="image-toggle-global-settings"]')).click()
  await waitForElement('[role="dialog"]')
  await new Promise(resolve => setTimeout(resolve, 250))
  const imageShellAfter = await shellGeometry()
  assertStableShellGeometry(imageShellBefore, imageShellAfter, 'real WebView2 image settings modal')
  writeFileSync(path.join(artifactDirectory, 'special-compression-settings-modal-v1.2.4.png'), Buffer.from(await driver.takeScreenshot(), 'base64'))
  await driver.actions().sendKeys(Key.ESCAPE).perform()
  await driver.wait(async () => (await driver.findElements(By.css('[role="dialog"]'))).length === 0, 10_000)
  await (await waitForElement('[data-testid="compression-mode-video"]')).click()
  const videoEmptyLayout = await driver.executeScript(() => {
    const workspace = document.querySelector('[data-testid="video-compression-workspace"]')
    return { clientHeight: workspace?.clientHeight, scrollHeight: workspace?.scrollHeight, settingsVisible: Boolean(workspace?.querySelector('.global-settings-card')) }
  })
  assert.equal(videoEmptyLayout.settingsVisible, false, 'video batch settings must be collapsed before files are added')
  assert.ok(videoEmptyLayout.scrollHeight <= videoEmptyLayout.clientHeight + 1, `empty video workspace must not need vertical scrolling: ${JSON.stringify(videoEmptyLayout)}`)
  const videoShellBefore = await shellGeometry()
  await (await waitForElement('[data-testid="video-toggle-global-settings"]')).click()
  await waitForElement('[role="dialog"]')
  await new Promise(resolve => setTimeout(resolve, 250))
  const videoShellAfter = await shellGeometry()
  assertStableShellGeometry(videoShellBefore, videoShellAfter, 'real WebView2 video settings modal')
  await driver.actions().sendKeys(Key.ESCAPE).perform()
  await driver.wait(async () => (await driver.findElements(By.css('[role="dialog"]'))).length === 0, 10_000)
  await (await waitForElement('[data-testid="compression-mode-pdf"]')).click()
  const pdfEmptyLayout = await driver.executeScript(() => {
    const workspace = document.querySelector('[data-testid="pdf-compression-workspace"]')
    return { clientHeight: workspace?.clientHeight, scrollHeight: workspace?.scrollHeight }
  })
  assert.ok(pdfEmptyLayout.scrollHeight <= pdfEmptyLayout.clientHeight + 1, `empty PDF workspace must not need vertical scrolling: ${JSON.stringify(pdfEmptyLayout)}`)
  writeFileSync(path.join(artifactDirectory, 'special-compression-empty-layout-v1.2.0.png'), Buffer.from(await driver.takeScreenshot(), 'base64'))

  await (await waitForElement('[data-testid="nav-ArchiveBrowser"]')).click()
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/browser'), 30_000)
  const fileManager = await waitForElement('[data-testid="dual-pane-file-manager"]')
  console.log('[desktop-e2e] dual-pane file-manager UI is visible')
  assert.equal((await fileManager.findElements(By.css('.file-pane'))).length, 2, 'the browser tab must open as two real file panes')
  assert.doesNotMatch(await fileManager.getText(), /把压缩包拖到这里/, 'archive drop must not be the default browser experience')
  assert.equal((await fileManager.findElements(By.css('[data-testid^="file-manager-selection-mode-"]'))).length, 2, 'both panes must expose a direct multi-select toggle')
  assert.equal((await fileManager.findElements(By.css('[data-testid^="file-manager-breadcrumbs-"]'))).length, 2, 'both panes must expose clickable path breadcrumbs')
  for (const size of [{ width: 920, height: 620 }, { width: 760, height: 520 }]) {
    await driver.manage().window().setRect(size)
    await new Promise(resolve => setTimeout(resolve, 250))
    const geometry = await driver.executeScript(() => {
      const root = document.querySelector('[data-testid="dual-pane-file-manager"]')
      const panes = [...document.querySelectorAll('.file-pane')].map(element => {
        const rect = element.getBoundingClientRect()
        return { left: rect.left, right: rect.right, top: rect.top, width: rect.width, height: rect.height }
      })
      return root && { panes, horizontalOverflow: root.scrollWidth - root.clientWidth }
    })
    assert.equal(geometry.panes.length, 2, `dual-pane browser must keep two panes at ${size.width}x${size.height}`)
    assert.ok(Math.abs(geometry.panes[0].top - geometry.panes[1].top) <= 2, `dual panes stacked vertically at ${size.width}x${size.height}: ${JSON.stringify(geometry)}`)
    assert.ok(geometry.panes[1].left > geometry.panes[0].right, `right pane must remain beside left pane at ${size.width}x${size.height}: ${JSON.stringify(geometry)}`)
    assert.ok(geometry.horizontalOverflow <= 1, `dual-pane root overflowed horizontally at ${size.width}x${size.height}: ${JSON.stringify(geometry)}`)
    writeFileSync(path.join(artifactDirectory, `dual-pane-side-by-side-${size.width}x${size.height}.png`), Buffer.from(await driver.takeScreenshot(), 'base64'))
  }
  await driver.manage().window().setRect({ width: 1440, height: 900 })
  await new Promise(resolve => setTimeout(resolve, 250))
  const leftLocation = await fileManager.findElement(By.css('.file-pane select'))
  await driver.executeScript((select, target) => {
    select.value = target
    select.dispatchEvent(new Event('change', { bubbles: true }))
  }, leftLocation, resolvedUiRoot)
  await driver.wait(async () => {
    const strips = await fileManager.findElements(By.css('.path-strip'))
    return strips.length > 0 && path.resolve(await strips[0].getAttribute('title')) === resolvedUiRoot
  }, 15_000)

  const contextEntry = async target => {
    const opened = await driver.executeScript(pathValue => {
      const row = Array.from(document.querySelectorAll('.file-pane:first-of-type .file-row'))
        .find(candidate => candidate.dataset.path === pathValue)
      if (!row) return false
      row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 320, clientY: 360 }))
      return true
    }, target)
    assert.equal(opened, true, `file-manager UI row was not found: ${target}`)
    await waitForElement('.file-context')
  }

  try {
    await contextEntry(explorerDirectory)
    await (await waitForElement('[data-testid="file-manager-open-system"]')).click()
    await waitForExplorerTarget(explorerDirectory, false)

    await contextEntry(protectedJunction)
    const propertyActions = await driver.findElements(By.css('.file-context button'))
    const junctionProperties = await (async () => {
      for (const action of propertyActions) if ((await action.getText()).includes('属性')) return action
      return null
    })()
    assert.ok(junctionProperties, 'junction context menu must expose properties')
    await junctionProperties.click()
    const protectedNotice = await readEventMessage(driver, /系统保护或特殊文件夹/)
    assert.match(protectedNotice, /系统保护或特殊文件夹/)
    assert.doesNotMatch(protectedNotice, /重解析点|REPARSE|backend/i)

    const explorerFolderRow = await driver.executeScript(target => Array.from(document.querySelectorAll('.file-pane:first-of-type .file-row'))
      .find(candidate => candidate.dataset.path === target) || null, explorerDirectory)
    assert.ok(explorerFolderRow, 'Explorer fixture folder must remain visible after the junction property rejection')
    await driver.actions().doubleClick(explorerFolderRow).perform()
    await driver.wait(async () => {
      const strips = await fileManager.findElements(By.css('.path-strip'))
      return strips.length > 0 && path.resolve(await strips[0].getAttribute('title')) === path.resolve(explorerDirectory)
    }, 15_000)

    await contextEntry(explorerFile)
    const filePropertyActions = await driver.findElements(By.css('.file-context button'))
    const fileProperties = await (async () => {
      for (const action of filePropertyActions) if ((await action.getText()).includes('属性')) return action
      return null
    })()
    assert.ok(fileProperties, 'regular file context menu must expose properties')
    await fileProperties.click()
    await waitForElement('.properties-dialog')
    assert.equal((await driver.findElements(By.css('[data-testid="file-manager-notice"]'))).length, 0, 'prior feedback must stay in the event center')
    await (await waitForElement('.properties-dialog footer button')).click()

    await contextEntry(explorerFile)
    await (await waitForElement('[data-testid="file-manager-open-system"]')).click()
    await waitForExplorerTarget(explorerFile, true)
    console.log('[desktop-e2e] real file-manager context menus opened the exact directory/file and translated a real junction property rejection')
  } finally {
    closeExplorerWindowsUnder(resolvedUiRoot)
  }
  const leftSelectionToggle = await waitForElement('[data-testid="file-manager-selection-mode-left"]')
  await leftSelectionToggle.click()
  assert.equal(await leftSelectionToggle.getAttribute('aria-pressed'), 'true', 'multi-select mode must open explicitly')
  await leftSelectionToggle.click()
  assert.equal(await leftSelectionToggle.getAttribute('aria-pressed'), 'false', 'multi-select mode must exit explicitly')
  await driver.executeScript(() => {
    document.querySelectorAll('.file-pane')[0]?.querySelector('.file-list')?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 280, clientY: 420 }))
  })
  const openSameFolder = await waitForElement('[data-testid="file-manager-open-same-other"]')
  assert.match(await openSameFolder.getText(), /另一栏打开相同文件夹/)
  await openSameFolder.click()
  await driver.wait(async () => {
    const paths = await driver.findElements(By.css('.path-strip'))
    return paths.length === 2 && await paths[0].getAttribute('title') === await paths[1].getAttribute('title')
  }, 15_000)
  const moveDirection = async (paneIndex, expectedClass) => {
    await driver.executeScript(index => {
      document.querySelectorAll('.file-pane')[index]?.querySelector('.file-row')?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: index ? 920 : 320, clientY: 460 }))
    }, paneIndex)
    const buttons = await driver.findElements(By.css('.file-context button'))
    for (const button of buttons) {
      if ((await button.getText()).includes('移动到另一栏')) {
        const iconClass = await (await button.findElement(By.css('i'))).getAttribute('class')
        assert.match(iconClass, new RegExp(expectedClass), `pane ${paneIndex} move icon must point toward the other pane`)
        return
      }
    }
    assert.fail(`pane ${paneIndex} context menu did not expose move-to-other-pane`)
  }
  await moveDirection(0, 'pi-arrow-right')
  await moveDirection(1, 'pi-arrow-left')
  const fileManagerDimensions = await driver.executeScript(() => {
    const page = document.querySelector('[data-testid="dual-pane-file-manager"]')
    return page && { clientWidth: page.clientWidth, scrollWidth: page.scrollWidth, clientHeight: page.clientHeight, scrollHeight: page.scrollHeight }
  })
  assert.ok(fileManagerDimensions.scrollWidth <= fileManagerDimensions.clientWidth + 1, `dual-pane manager must not scroll horizontally: ${JSON.stringify(fileManagerDimensions)}`)
  writeFileSync(path.join(artifactDirectory, 'dual-pane-convenience-v1.2.0.png'), Buffer.from(await driver.takeScreenshot(), 'base64'))

  const fileManagerRoot = path.join(browserFixtureRoot, 'file-manager-real')
  const fileManagerSource = path.join(fileManagerRoot, 'source', 'album')
  const fileManagerCopyDestination = path.join(fileManagerRoot, 'copy-target')
  const fileManagerMoveDestination = path.join(fileManagerRoot, 'move-target')
  mkdirSync(path.join(fileManagerSource, 'nested'), { recursive: true })
  mkdirSync(fileManagerCopyDestination, { recursive: true })
  mkdirSync(fileManagerMoveDestination, { recursive: true })
  writeFileSync(path.join(fileManagerSource, 'a.txt'), 'alpha')
  writeFileSync(path.join(fileManagerSource, 'nested', 'b.bin'), Buffer.from([0, 1, 2, 3]))
  console.log('[desktop-e2e] invoking real copy/move/properties commands')
  const fileManagerResult = await callDesktopBridge(
    'fileManagerCopyMove',
    fileManagerSource,
    fileManagerCopyDestination,
    fileManagerMoveDestination,
  )
  console.log('[desktop-e2e] real copy/move/properties commands completed')
  assert.deepEqual(
    [fileManagerResult.copy.processed, fileManagerResult.copy.files, fileManagerResult.copy.directories, fileManagerResult.copy.bytes],
    [1, 2, 2, 9],
    'real desktop copy must report the exact expected tree totals',
  )
  assert.deepEqual(
    [fileManagerResult.move.processed, fileManagerResult.move.files, fileManagerResult.move.directories, fileManagerResult.move.bytes],
    [1, 2, 2, 9],
    'real desktop move must report the exact expected tree totals',
  )
  assert.equal(existsSync(path.join(fileManagerCopyDestination, 'album')), false, 'move must remove the copied source tree')
  assert.equal(readFileSync(path.join(fileManagerResult.finalPath, 'a.txt'), 'utf8'), 'alpha')
  assert.deepEqual(
    [fileManagerResult.properties.files, fileManagerResult.properties.directories, fileManagerResult.properties.bytes],
    [2, 2, 9],
    'real desktop properties must match the moved tree',
  )
  if (fileManagerOnly) return

  const openArchive = async (archivePath, outputPath, password, expectedText) => {
    await callDesktopBridge('queueDesktopDialogSelections', [archivePath, outputPath])
    const fileManagerChooser = await driver.findElements(By.css('[data-testid="file-manager-open-archive"]'))
    if (fileManagerChooser.length > 0) await fileManagerChooser[0].click()
    const passwordInput = await waitForElement('.browser-toolbar input[type="password"]')
    await driver.executeScript(
      "const input = arguments[0]; input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true }));",
      passwordInput,
    )
    if (password) await passwordInput.sendKeys(password)
    await (await waitForElement('.browser-page > header .browser-primary')).click()
    await driver.wait(async () => {
      const pages = await driver.findElements(By.css('.browser-page'))
      return pages.length > 0 && (await pages[0].getText()).includes(expectedText)
    }, 30_000)
    const fields = await driver.findElements(By.css('.browser-toolbar .browser-field'))
    assert.equal(fields.length, 2, 'the archive chooser and password are the only top configuration fields')
    const outputTarget = await waitForElement('.browser-page > footer .output-target')
    await outputTarget.click()
    await driver.wait(async () => (await outputTarget.getText()).includes(outputPath), 10_000)
    const dimensions = await driver.executeScript(
      'const page = document.querySelector(\'.browser-page\'); return page ? { scrollWidth: page.scrollWidth, clientWidth: page.clientWidth } : null;',
    )
    assert.ok(dimensions)
    assert.ok(
      dimensions.scrollWidth <= dimensions.clientWidth + 1,
      `the archive-browser page must not scroll horizontally: ${JSON.stringify(dimensions)}`,
    )
  }

  await callDesktopBridge('queueDesktopDialogSelections', [cancellableTar])
  const initialFileManagerChooser = await driver.findElements(By.css('[data-testid="file-manager-open-archive"]'))
  if (initialFileManagerChooser.length > 0) await initialFileManagerChooser[0].click()
  else await (await waitForElement('.browser-page > header .browser-primary')).click()
  const cancelBrowse = await waitForElement('[data-testid="archive-browse-cancel"]')
  const cancellationStartedAt = Date.now()
  await cancelBrowse.click()
  const cancelMessage = await readEventMessage(driver, /已取消读取压缩包内容/)
  const cancellationElapsedMs = Date.now() - cancellationStartedAt
  assert.ok(cancellationElapsedMs < 5_000, `real large TAR cancellation took ${cancellationElapsedMs} ms`)
  assert.match(cancelMessage, /已取消读取压缩包内容/)
  console.log(`[desktop-e2e] real 180000-entry TAR cancelled in ${cancellationElapsedMs} ms`)

  const capabilityOutput = path.join(browserFixtureRoot, 'capability-output')
  await openArchive(capabilityOuter, capabilityOutput, '', zstdEntryName)
  const zstdRow = await waitForElement(`[data-entry-path="${zstdEntryName}"]`)
  await driver.actions().contextClick(zstdRow).perform()
  const enterZstd = await waitForElement('[data-testid="archive-context-enter-nested"]')
  assert.equal(await enterZstd.isEnabled(), true, 'the UI must consume backend-reported zstd nested capability')
  await driver.actions().sendKeys(Key.ESCAPE).perform()
  console.log('[desktop-e2e] backend-reported zstd capability reached the real archive context menu')

  const verifyWorkspaceNavigation = async () => {
    const footer = await waitForElement('.browser-page > footer')
    assert.match(await footer.getText(), /已选择\s+2\s+\/\s+2/)
    const directoryRow = await waitForElement('[data-entry-path="资料集合/"]')
    await directoryRow.click()
    assert.match(await directoryRow.getAttribute('class'), /focused/)
    assert.match(await footer.getText(), /已选择\s+2\s+\/\s+2/, 'plain click must focus without changing selection')

    await driver.actions().contextClick(directoryRow).perform()
    const directoryMenu = await waitForElement('[data-testid="archive-context-menu"]')
    assert.match(await directoryMenu.getText(), /打开文件夹/)
    assert.match(await directoryMenu.getText(), /解压到当前输出目录/)
    assert.equal(
      (await directoryMenu.findElements(By.css('[data-testid="archive-context-preview"]'))).length,
      0,
      'a directory must not expose the internal image viewer action',
    )
    assert.match(await footer.getText(), /已选择\s+2\s+\/\s+2/, 'right-clicking a directory must preserve selection')
    await (await directoryMenu.findElement(By.css('[data-testid="archive-context-open"]'))).click()
    await driver.wait(async () => (await waitForElement('[data-testid="archive-breadcrumbs"]')).getText().then(text => text.includes('资料集合')), 10_000)
    console.log('[desktop-e2e] archive workspace opened a directory from its real context menu')
    await driver.actions().keyDown(Key.ALT).sendKeys(Key.ARROW_LEFT).keyUp(Key.ALT).perform()
    await driver.wait(async () => (await waitForElement('[data-testid="archive-breadcrumbs"]')).getText().then(text => !text.includes('资料集合')), 10_000)

    const directoryRowAfterContextOpen = await waitForElement('[data-entry-path="资料集合/"]')
    await driver.actions().doubleClick(directoryRowAfterContextOpen).perform()
    await driver.wait(async () => (await waitForElement('[data-testid="archive-breadcrumbs"]')).getText().then(text => text.includes('资料集合')), 10_000)
    console.log('[desktop-e2e] archive workspace entered a directory by double-click')
    await driver.actions().keyDown(Key.ALT).sendKeys(Key.ARROW_LEFT).keyUp(Key.ALT).perform()
    await driver.wait(async () => (await waitForElement('[data-testid="archive-breadcrumbs"]')).getText().then(text => !text.includes('资料集合')), 10_000)
    console.log('[desktop-e2e] archive workspace returned by Alt+Left')
    const forward = await waitForElement('[data-testid="archive-nav-forward"]')
    assert.equal(await forward.isEnabled(), true)
    await forward.click()
    await driver.wait(async () => (await waitForElement('[data-testid="archive-breadcrumbs"]')).getText().then(text => text.includes('资料集合')), 10_000)
    console.log('[desktop-e2e] archive workspace moved forward from visible navigation history')
    const up = await waitForElement('[data-testid="archive-nav-up"]')
    assert.equal(await up.isEnabled(), true)
    await driver.executeScript('arguments[0].click()', up)
    await driver.wait(async () => (await waitForElement('[data-testid="archive-breadcrumbs"]')).getText().then(text => !text.includes('资料集合')), 10_000)
    console.log('[desktop-e2e] archive workspace moved to the parent directory')
    await (await waitForElement('[data-testid="archive-nav-refresh"]')).click()
    await driver.wait(async () => (await driver.findElements(By.css('[data-entry-path="资料集合/"]'))).length === 1, 30_000)
    assert.match(await (await waitForElement('.browser-page > footer')).getText(), /已选择\s+2\s+\/\s+2/)
    console.log('[desktop-e2e] archive workspace refreshed metadata and preserved valid selection')
    writeFileSync(
      path.join(artifactDirectory, 'archive-browser-a01-workspace.png'),
      Buffer.from(await driver.takeScreenshot(), 'base64'),
    )
  }

  const extractOnly = async (query, expectedPath, expectedContent, excludedPath, useContextMenu = false) => {
    const search = await waitForElement('.browser-search input')
    await search.clear()
    await search.sendKeys('.txt')
    await driver.wait(async () => (await driver.findElements(By.css('.browser-row'))).length === 2, 10_000)
    await (await waitForElement('.browser-table-head .browser-checkbox')).click()
    assert.match(await (await waitForElement('.browser-page > footer')).getText(), /已选择\s+0\s+\//)
    await search.clear()
    await search.sendKeys(query)
    const rows = await driver.wait(async () => {
      const entries = await driver.findElements(By.css('.browser-row'))
      return entries.length === 1 ? entries : false
    }, 10_000)
    await (await rows[0].findElement(By.css('.browser-checkbox'))).click()
    assert.match(await (await waitForElement('.browser-page > footer')).getText(), /已选择\s+1\s+\//)
    if (useContextMenu) {
      await driver.actions().contextClick(rows[0]).perform()
      const menu = await waitForElement('[data-testid="archive-context-menu"]')
      assert.match(await menu.getText(), /解压到当前输出目录/)
      assert.match(await menu.getText(), /复制归档内路径/)
      assert.match(await menu.getText(), /显示详细信息/)
      assert.match(await menu.getText(), /使用默认应用打开/, 'A-03 default-application action must be visible')
      assert.doesNotMatch(await menu.getText(), /进入压缩包/, 'unimplemented nested archive navigation must not be advertised')
      writeFileSync(
        path.join(artifactDirectory, 'archive-browser-a02-context-menu.png'),
        Buffer.from(await driver.takeScreenshot(), 'base64'),
      )

      await (await menu.findElement(By.css('[data-testid="archive-context-copy-path"]'))).click()
      await driver.wait(async () => (await driver.findElements(By.css('[data-testid="archive-context-menu"]'))).length === 0, 10_000)
      const clipboardResult = spawnSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; Get-Clipboard -Raw',
        ],
        { encoding: 'utf8', windowsHide: true },
      )
      assert.equal(clipboardResult.status, 0, `Windows clipboard read failed: ${clipboardResult.stderr}`)
      const clipboardText = clipboardResult.stdout.trimEnd()
      assert.equal(
        clipboardText,
        zipKeepRelative.replaceAll('\\', '/'),
        `the real WebView clipboard must contain the archive path, got ${clipboardText}`,
      )

      await driver.actions().contextClick(rows[0]).perform()
      await (await waitForElement('[data-testid="archive-context-details"]')).click()
      const details = await waitForElement('[data-testid="archive-entry-details"]')
      assert.match(await details.getText(), new RegExp(query))
      const detailDimensions = await driver.executeScript(
        'const dialog = document.querySelector(\'.archive-details-dialog\'); return dialog ? { scrollWidth: dialog.scrollWidth, clientWidth: dialog.clientWidth } : null;',
      )
      assert.ok(detailDimensions)
      assert.ok(detailDimensions.scrollWidth <= detailDimensions.clientWidth + 1)
      writeFileSync(
        path.join(artifactDirectory, 'archive-browser-a02-entry-details.png'),
        Buffer.from(await driver.takeScreenshot(), 'base64'),
      )
      await (await details.findElement(By.css('[aria-label="关闭条目详情"]'))).click()

      await driver.actions().contextClick(rows[0]).perform()
      await (await waitForElement('[data-testid="archive-context-extract-current"]')).click()
      console.log('[desktop-e2e] archive-browser extraction started from the real file context menu')
    } else {
      await (await waitForElement('.browser-page > footer .browser-primary')).click()
    }
    let lastTask = null
    let terminalTask
    try {
      terminalTask = await driver.wait(async () => {
        const tasks = await callDesktopBridge('archiveBrowserTaskState')
        lastTask = tasks.at(-1) ?? null
        return lastTask && ['completed', 'failed', 'cancelled'].includes(lastTask.status) ? lastTask : false
      }, 60_000)
    } catch (error) {
      throw new Error(`archive-browser extraction timed out; last task: ${JSON.stringify(lastTask)}`, {
        cause: error,
      })
    }
    assert.equal(
      terminalTask.status,
      'completed',
      `archive-browser extraction failed: ${JSON.stringify(terminalTask)}`,
    )
    console.log(`[desktop-e2e] archive-browser terminal task: ${JSON.stringify(terminalTask)}`)
    assert.equal(terminalTask.selectedEntries.length, 1)
    if (expectedContent === null) await waitForStableFile(expectedPath)
    else await waitForFileContent(expectedPath, expectedContent, 10_000)
    assert.equal(existsSync(excludedPath), false, 'selective extraction must not publish excluded entries')
    await callDesktopBridge('clearTasks')
  }

  const zipOutput = path.join(browserFixtureRoot, 'zip-selected-output')
  await openArchive(browserZip, zipOutput, '', zipRootName)
  assert.match(await (await waitForElement('.browser-page')).getText(), /ZIP[\s\S]*未加密/)
  await verifyWorkspaceNavigation()
  await extractOnly(
    '保留文件',
    path.join(zipOutput, zipKeepRelative),
    zipKeepPayload,
    path.join(zipOutput, zipSkipRelative),
    true,
  )

  const sevenZipOutput = path.join(browserFixtureRoot, '7z-selected-output')
  await openArchive(browser7z, sevenZipOutput, 'desktop-browser-secret', passwordRootName)
  assert.match(await (await waitForElement('.browser-page')).getText(), /7Z[\s\S]*已加密/)
  const sevenZipSearch = await waitForElement('.browser-search input')
  await sevenZipSearch.clear()
  await sevenZipSearch.sendKeys('只解压这一项')
  assert.equal(
    await (await waitForElement('.preview-trigger')).isEnabled(),
    false,
    '7Z internal text preview must remain disabled until a bounded reader exists',
  )
  await extractOnly(
    '只解压这一项',
    path.join(sevenZipOutput, passwordKeepRelative),
    'password 7z selected payload',
    path.join(sevenZipOutput, passwordSkipRelative),
  )

  const verifyDefaultApplicationOpen = async (fileName, expectedBytes) => {
    const search = await waitForElement('.browser-search input')
    await search.clear()
    await search.sendKeys(fileName)
    const row = await waitForElement(`[data-entry-path$="${fileName}"]`)
    await driver.actions().contextClick(row).perform()
    const menu = await waitForElement('[data-testid="archive-context-menu"]')
    await (await menu.findElement(By.css('[data-testid="archive-context-default-open"]'))).click()
    const cacheRoot = path.join(e2eDataDirectory, 'preview-cache')
    const cached = await driver.wait(async () => {
      const found = findFileRecursively(cacheRoot, fileName)
      if (found && existsSync(`${found}:Zone.Identifier`)) return found
      const alerts = await driver.findElements(By.css('[role="alert"]'))
      for (const alert of alerts) {
        const message = await alert.getText()
        if (message.includes('无法打开归档内文件')) throw new Error(message)
      }
      return false
    }, 30_000)
    assert.deepEqual(readFileSync(cached), expectedBytes, `${fileName} cache bytes must match the real archive entry`)
    assert.equal(
      readFileSync(`${cached}:Zone.Identifier`, 'utf8'),
      defaultOpenZone,
      `${fileName} must retain the source archive Mark-of-the-Web`,
    )
    await driver.wait(async () => {
      const statuses = await driver.findElements(By.css('[role="status"]'))
      for (const status of statuses) {
        if ((await status.getText()).includes(`已使用默认应用打开：${fileName}`)) return true
      }
      return false
    }, 10_000)
    console.log(`[desktop-e2e] Windows accepted the default-application open request for ${fileName}`)
  }

  const defaultOpenOutput = path.join(browserFixtureRoot, 'default-open-output')
  await openArchive(defaultOpenZip, defaultOpenOutput, '', defaultOpenRootName)

  const verifyInternalTextPreview = async (fileName, expectedText, expectedMeta) => {
    console.log(`[desktop-e2e] opening internal text preview for ${fileName}`)
    const search = await waitForElement('.browser-search input')
    await search.clear()
    await search.sendKeys(fileName)
    const row = await waitForElement(`[data-entry-path$="${fileName}"]`)
    console.log(`[desktop-e2e] preview row found for ${fileName}`)
    await (await row.findElement(By.css('.preview-trigger'))).click()
    console.log(`[desktop-e2e] preview trigger clicked for ${fileName}`)
    const preview = await waitForElement('[data-testid="archive-entry-preview"]')
    console.log(`[desktop-e2e] preview dialog visible for ${fileName}`)
    const previewText = await driver.wait(async () => {
      const text = await preview.getText()
      return expectedText.test(text) && expectedMeta.test(text) ? text : false
    }, 30_000)
    assert.match(previewText, expectedText)
    assert.match(previewText, expectedMeta)
    if (fileName === '说明 文档.txt') {
      writeFileSync(
        path.join(artifactDirectory, 'archive-browser-a04-text-preview.png'),
        Buffer.from(await driver.takeScreenshot(), 'base64'),
      )
    }
    await (await preview.findElement(By.css('[aria-label="关闭预览"]'))).click()
    console.log(`[desktop-e2e] internal text preview passed for ${fileName}`)
  }

  await verifyInternalTextPreview('说明 文档.txt', /Long解压 A-03 Windows default TXT application/, /UTF-8[\s\S]*完整显示/)
  assert.equal(
    findFileRecursively(path.join(e2eDataDirectory, 'preview-cache'), '说明 文档.txt'),
    null,
    'internal text preview must not write an extracted cache file',
  )
  await verifyInternalTextPreview('超长 日志.log', /xxxxxxxx/, /仅显示前 1 MiB/)

  const binarySearch = await waitForElement('.browser-search input')
  await binarySearch.clear()
  await binarySearch.sendKeys('伪装 二进制.txt')
  const binaryRow = await waitForElement('[data-entry-path$="伪装 二进制.txt"]')
  await (await binaryRow.findElement(By.css('.preview-trigger'))).click()
  const binaryPreview = await waitForElement('[data-testid="archive-entry-preview"]')
  assert.match(await binaryPreview.getText(), /无法预览[\s\S]*appears to be binary/)
  await (await binaryPreview.findElement(By.css('[aria-label="关闭预览"]'))).click()

  const utf16Preview = await callDesktopBridge('previewArchiveText', textPreviewTar, utf16PreviewName)
  assert.equal(utf16Preview.encoding, 'UTF-16LE')
  assert.match(utf16Preview.content, /Long解压 UTF-16 真实 TAR 文本/)
  assert.equal(utf16Preview.truncated, false)
  await verifyDefaultApplicationOpen('说明 文档.txt', openTxtPayload)
  await verifyDefaultApplicationOpen('像素 图片.png', openPngPayload)
  await verifyDefaultApplicationOpen('空白 文档.pdf', openPdfPayload)

  const search = await waitForElement('.browser-search input')
  await search.clear()
  await search.sendKeys('禁止自动启动.cmd')
  const dangerousRow = await waitForElement('[data-entry-path$="禁止自动启动.cmd"]')
  await driver.actions().contextClick(dangerousRow).perform()
  await (await waitForElement('[data-testid="archive-context-default-open"]')).click()
  const warning = await waitForElement('[data-testid="archive-dangerous-open-dialog"]')
  assert.match(await warning.getText(), /尚未解压，也没有启动/)
  assert.equal(findFileRecursively(path.join(e2eDataDirectory, 'preview-cache'), '禁止自动启动.cmd'), null)
  assert.equal(existsSync(path.join(tmpdir(), 'long-a03-danger.marker')), false)
  await (await warning.findElement(By.css('[data-testid="archive-dangerous-cancel"]'))).click()
  assert.equal((await driver.findElements(By.css('[data-testid="archive-dangerous-open-dialog"]'))).length, 0)
  writeFileSync(
    path.join(artifactDirectory, 'archive-browser-a03-safe-open.png'),
    Buffer.from(await driver.takeScreenshot(), 'base64'),
  )

  const nestedOutput = path.join(browserFixtureRoot, 'nested-selected-output')
  await openArchive(nestedOuter, nestedOutput, '', nestedMiddleName)
  const nestedOuterFooter = await waitForElement('.browser-page > footer')
  assert.match(await nestedOuterFooter.getText(), /已选择\s+2\s+\/\s+2/)
  await driver.actions().doubleClick(await waitForElement(`[data-entry-path="${nestedMiddleName}"]`)).perform()
  await driver.wait(async () => (await waitForElement('[data-testid="archive-chain"]')).getText().then(text => text.includes(nestedMiddleName)), 30_000)
  const nestedPasswordInput = await waitForElement('.browser-toolbar input[type="password"]')
  assert.equal(await nestedPasswordInput.getAttribute('value'), '', 'the outer password must not be inherited by the nested archive')
  await driver.wait(async () => (await driver.findElements(By.css('[data-testid="archive-nested-retry"]'))).length === 1, 30_000)
  assert.match(await (await waitForElement('.browser-page')).getText(), /内层归档尚未打开/)
  const nestedErrorElement = await waitForElement('[data-testid="archive-nested-error"]')
  const initialErrorRevision = Number(await nestedErrorElement.getAttribute('data-error-revision'))
  await nestedPasswordInput.sendKeys('wrong-nested-password')
  await (await waitForElement('[data-testid="archive-nested-retry"]')).click()
  await driver.wait(async () => {
    const currentErrorElement = await waitForElement('[data-testid="archive-nested-error"]')
    const currentRevision = Number(await currentErrorElement.getAttribute('data-error-revision'))
    return currentRevision > initialErrorRevision
  }, 30_000)
  assert.match(await (await waitForElement('[data-testid="archive-nested-error"]')).getText(), /密码不正确|需要单独的密码/)
  assert.match(await (await waitForElement('[data-testid="archive-chain"]')).getText(), /外层工作区\.zip[\s\S]*加密中层\.7z/)
  await driver.executeScript(
    "const input = arguments[0]; input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true }));",
    nestedPasswordInput,
  )
  await nestedPasswordInput.sendKeys('nested-middle-secret')
  await (await waitForElement('[data-testid="archive-nested-retry"]')).click()
  await driver.wait(async () => (await driver.findElements(By.css(`[data-entry-path="${nestedInnerName}"]`))).length === 1, 30_000)
  await driver.actions().doubleClick(await waitForElement(`[data-entry-path="${nestedInnerName}"]`)).perform()
  await driver.wait(async () => (await waitForElement('[data-testid="archive-chain"]')).getText().then(text => text.includes('3 / 3 层')), 30_000)
  const nestedChain = await waitForElement('[data-testid="archive-chain"]')
  assert.match(await nestedChain.getText(), /外层工作区\.zip[\s\S]*加密中层\.7z[\s\S]*内层\.zip/)
  assert.equal(await nestedPasswordInput.getAttribute('value'), '', 'the middle password must not leak into the inner ZIP')

  const fourthRow = await waitForElement(`[data-entry-path="${fourthArchiveName}"]`)
  await driver.actions().contextClick(fourthRow).perform()
  const fourthButton = await waitForElement('[data-testid="archive-context-enter-nested"]')
  assert.equal(await fourthButton.isEnabled(), false)
  assert.match(await fourthButton.getText(), /已达到 3 层上限/)
  writeFileSync(
    path.join(artifactDirectory, 'archive-browser-a05-nested-chain.png'),
    Buffer.from(await driver.takeScreenshot(), 'base64'),
  )
  await driver.actions().sendKeys(Key.ESCAPE).perform()

  await callDesktopBridge('clearTasks')
  const nestedSearch = await waitForElement('.browser-search input')
  await nestedSearch.clear()
  await (await waitForElement('.browser-table-head .browser-checkbox')).click()
  assert.match(await (await waitForElement('.browser-page > footer')).getText(), /已选择\s+0\s+\/\s+2/)
  await nestedSearch.sendKeys(nestedLeafName)
  await (await waitForElement(`[data-entry-path="${nestedLeafName}"] .browser-checkbox`)).click()
  await (await waitForElement('.browser-page > footer .browser-primary')).click()
  const nestedTerminalTask = await driver.wait(async () => {
    const tasks = await callDesktopBridge('archiveBrowserTaskState')
    const task = tasks.at(-1)
    return task && ['completed', 'failed', 'cancelled'].includes(task.status) ? task : false
  }, 60_000)
  assert.equal(nestedTerminalTask.status, 'completed', JSON.stringify(nestedTerminalTask))
  await waitForFileContent(path.join(nestedOutput, nestedLeafName), nestedLeafPayload, 10_000)
  assert.equal(existsSync(path.join(nestedOutput, fourthArchiveName)), false, 'the unselected fourth-level archive must not be extracted')

  const chainButtons = await nestedChain.findElements(By.css('button'))
  await chainButtons[0].click()
  await driver.wait(async () => (await driver.findElements(By.css(`[data-entry-path="${nestedMiddleName}"]`))).length === 1, 10_000)
  assert.match(await (await waitForElement('.browser-page > footer')).getText(), /已选择\s+2\s+\/\s+2/, 'returning must restore the exact outer selection')

  const damagedSearch = await waitForElement('.browser-search input')
  await damagedSearch.clear()
  await damagedSearch.sendKeys('损坏内层.zip')
  await driver.actions().doubleClick(await waitForElement('[data-entry-path="损坏内层.zip"]')).perform()
  await driver.wait(async () => (await driver.findElements(By.css('[data-testid="archive-nested-retry"]'))).length === 1, 30_000)
  assert.match(await (await waitForElement('.browser-page')).getText(), /内层归档尚未打开/)
  await (await waitForElement('.nested-return')).click()
  await driver.wait(async () => (await driver.findElements(By.css('[data-entry-path="损坏内层.zip"]'))).length === 1, 10_000)

  const encryptedRar = path.join(externalFixtureDirectory, 'libarchive-rar-encrypted.rar')
  if (archiveBrowserOnly) {
    assert.ok(
      existsSync(encryptedRar),
      'the pinned encrypted RAR fixture is required; run npm.cmd run test:fixtures:archives',
    )
    const rarOutput = path.join(browserFixtureRoot, 'rar-selected-output')
    await openArchive(encryptedRar, rarOutput, '12345678', 'foo.txt')
    assert.match(await (await waitForElement('.browser-page')).getText(), /RAR[\s\S]*已加密/)
    await extractOnly('foo.txt', path.join(rarOutput, 'foo.txt'), null, path.join(rarOutput, 'bar.txt'))
    assert.equal(
      fileSha256(path.join(rarOutput, 'foo.txt')),
      '325d7b459b439684cad8825cbf2e488de15518103de09c56a42d6b1875081ee7',
      'selected encrypted RAR output must match the pinned plaintext hash',
    )
  }
}

async function runMarkOfWebDesktopGate() {
  console.log('[desktop-e2e] verifying visible Mark-of-the-Web propagation settings and real NTFS ADS')
  await callDesktopBridge('clearTasks')
  const fixtureRoot = path.join(fixtureDirectory, 'mark-of-web')
  const sourceRoot = path.join(fixtureRoot, 'internet-source')
  const archivePath = path.join(fixtureRoot, 'internet-download.zip')
  mkdirSync(path.join(sourceRoot, '目录'), { recursive: true })
  const payloads = new Map([
    ['普通文件.txt', 'ordinary payload'],
    ['报告.docx', 'office payload'],
    ['脚本.ps1', 'Write-Output motw'],
    ['工具.exe', 'executable fixture payload'],
    [path.join('目录', '嵌套.txt'), 'nested payload'],
  ])
  for (const [relative, contents] of payloads) {
    writeFileSync(path.join(sourceRoot, relative), contents, 'utf8')
  }
  runFixtureCommand(
    bundledSevenZip,
    ['a', '-tzip', '-y', archivePath, path.basename(sourceRoot)],
    'Mark-of-the-Web ZIP',
    { cwd: fixtureRoot },
  )
  const zone = '[ZoneTransfer]\r\nZoneId=3\r\nHostUrl=https://example.test/internet-download.zip\r\n'
  const archiveZoneStream = `${archivePath}:Zone.Identifier`
  writeFileSync(archiveZoneStream, zone, 'utf8')
  assert.equal(readFileSync(archiveZoneStream, 'utf8'), zone, 'the NTFS source ADS must be readable')

  await (await waitForElement('[data-testid="nav-Settings"]')).click()
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/settings'), 30_000)
  let preserveSwitch = await waitForElement('[data-testid="preserve-mark-of-web-switch"]')
  if ((await preserveSwitch.getAttribute('aria-checked')) !== 'true') {
    await preserveSwitch.click()
    await driver.wait(async () => (await preserveSwitch.getAttribute('aria-checked')) === 'true', 10_000)
  }

  const extractFromVisibleBrowser = async (outputPath) => {
    await callDesktopBridge('queueDesktopDialogSelections', [archivePath, outputPath])
    await (await waitForElement('[data-testid="nav-ArchiveBrowser"]')).click()
    await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/browser'), 30_000)
    const fileManagerChooser = await driver.findElements(By.css('[data-testid="file-manager-open-archive"]'))
    if (fileManagerChooser.length > 0) await fileManagerChooser[0].click()
    const passwordInput = await waitForElement('.browser-toolbar input[type="password"]')
    await driver.executeScript(
      'const input = arguments[0]; input.value = ""; input.dispatchEvent(new Event("input", { bubbles: true }));',
      passwordInput,
    )
    await (await waitForElement('.browser-page > header .browser-primary')).click()
    await driver.wait(async () => {
      const page = await waitForElement('.browser-page')
      return (await page.getText()).includes('报告.docx')
    }, 30_000)
    const fields = await driver.findElements(By.css('.browser-toolbar .browser-field'))
    await (await fields[2].findElement(By.css('button'))).click()
    await driver.wait(async () => (await fields[2].getText()).includes(outputPath), 10_000)
    assert.match(await (await waitForElement('.browser-page > footer')).getText(), /已选择\s+5\s+\//)
    await (await waitForElement('.browser-page > footer .browser-primary')).click()
    const task = await driver.wait(async () => {
      const tasks = await callDesktopBridge('archiveBrowserTaskState')
      const latest = tasks.at(-1)
      return latest && ['completed', 'failed', 'cancelled'].includes(latest.status) ? latest : false
    }, 60_000)
    assert.equal(task.status, 'completed', `Mark-of-the-Web extraction failed: ${JSON.stringify(task)}`)
    for (const [relative, contents] of payloads) {
      await waitForFileContent(path.join(outputPath, path.basename(sourceRoot), relative), contents, 10_000)
    }
    return task
  }

  const markedOutput = path.join(fixtureRoot, 'marked-output')
  const markedTask = await extractFromVisibleBrowser(markedOutput)
  assert.ok(
    markedTask.logs.some(message => message.includes('互联网来源安全标记')),
    `the real task log must report Mark-of-the-Web propagation: ${JSON.stringify(markedTask.logs)}`,
  )
  for (const relative of payloads.keys()) {
    const outputFile = path.join(markedOutput, path.basename(sourceRoot), relative)
    assert.equal(
      readFileSync(`${outputFile}:Zone.Identifier`, 'utf8'),
      zone,
      `the committed file must preserve the source ADS: ${relative}`,
    )
  }

  await callDesktopBridge('clearTasks')
  await (await waitForElement('[data-testid="nav-Settings"]')).click()
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/settings'), 30_000)
  preserveSwitch = await waitForElement('[data-testid="preserve-mark-of-web-switch"]')
  assert.equal(await preserveSwitch.getAttribute('aria-checked'), 'true')
  await preserveSwitch.click()
  await driver.wait(async () => (await preserveSwitch.getAttribute('aria-checked')) === 'false', 10_000)

  const unmarkedOutput = path.join(fixtureRoot, 'unmarked-output')
  const unmarkedTask = await extractFromVisibleBrowser(unmarkedOutput)
  assert.equal(
    unmarkedTask.logs.some(message => message.includes('互联网来源安全标记')),
    false,
    'disabled propagation must not report an applied mark',
  )
  for (const relative of payloads.keys()) {
    const outputFile = path.join(unmarkedOutput, path.basename(sourceRoot), relative)
    assert.equal(
      existsSync(`${outputFile}:Zone.Identifier`),
      false,
      `disabled propagation must not create an ADS: ${relative}`,
    )
  }
  await (await waitForElement('[data-testid="nav-Settings"]')).click()
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/settings'), 30_000)
  preserveSwitch = await waitForElement('[data-testid="preserve-mark-of-web-switch"]')
  assert.equal(await preserveSwitch.getAttribute('aria-checked'), 'false')
  await preserveSwitch.click()
  await driver.wait(async () => (await preserveSwitch.getAttribute('aria-checked')) === 'true', 10_000)
}

async function runCompressionVerificationDesktopGate() {
  console.log('[desktop-e2e] verifying visible post-compression verification and protected source deletion')
  const fixtureRoot = path.join(fixtureDirectory, 'compression-verification')
  const outputRoot = path.join(fixtureRoot, 'archives')
  mkdirSync(outputRoot, { recursive: true })

  const runScenario = async ({ sourceName, contents, deleteAfter }) => {
    await callDesktopBridge('clearCompressionWorkspace')
    await callDesktopBridge('clearTasks')
    const sourcePath = path.join(fixtureRoot, sourceName)
    writeFileSync(sourcePath, contents, 'utf8')
    const outputPath = path.join(outputRoot, `${path.parse(sourceName).name}.zip`)

    await callDesktopBridge('queueDesktopDialogSelections', [[sourcePath]])
    await (await waitForElement('[data-testid="nav-Compress"]')).click()
    await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/compress'), 30_000)
    await (await waitForElement('[data-testid="dropzone-file"]')).click()
    const draftRow = await driver.wait(async () => {
      const rows = await driver.findElements(By.css('[data-testid="compression-draft-row"]'))
      return rows.length === 1 && (await rows[0].getText()).includes(sourceName) ? rows[0] : false
    }, 30_000)

    await (await waitForElement('[data-testid="open-global-compression-settings"]')).click()
    const outputInput = await waitForElement('[data-testid="compression-output-path"]')
    await driver.executeScript(
      'const input = arguments[0], value = arguments[1]; input.value = value; input.dispatchEvent(new Event("input", { bubbles: true }));',
      outputInput,
      outputRoot,
    )
    const deleteCheckbox = await waitForElement('[data-testid="compression-delete-after"]')
    const verifyCheckbox = await waitForElement('[data-testid="compression-verify-after"]')
    if (deleteAfter) {
      if (await verifyCheckbox.isSelected()) await verifyCheckbox.click()
      assert.equal(await verifyCheckbox.isSelected(), false, 'verification must be user-toggleable before deletion')
      if (!(await deleteCheckbox.isSelected())) await deleteCheckbox.click()
      await driver.wait(async () => (await verifyCheckbox.isSelected()) && !(await verifyCheckbox.isEnabled()), 10_000)
    } else {
      if (await deleteCheckbox.isSelected()) await deleteCheckbox.click()
      if (!(await verifyCheckbox.isSelected())) await verifyCheckbox.click()
      assert.equal(await verifyCheckbox.isEnabled(), true)
    }
    await (await waitForElement('[data-testid="save-global-compression-settings"]')).click()
    await driver.wait(async () => (await driver.findElements(By.css('[data-testid="save-global-compression-settings"]'))).length === 0, 10_000)

    await (await waitForElement('[data-testid="start-compression"]')).click()
    const task = await driver.wait(async () => {
      const tasks = await callDesktopBridge('compressionVerificationTaskState')
      const latest = tasks.at(-1)
      return latest && ['completed', 'failed', 'cancelled'].includes(latest.status) ? latest : false
    }, 60_000)
    assert.equal(task.status, 'completed', `verified compression failed: ${JSON.stringify(task)}`)
    assert.equal(normalizedDesktopPath(task.outputPath), normalizedDesktopPath(outputPath))
    assert.equal(task.deleteAfter, deleteAfter)
    assert.equal(task.verifyAfter, true, 'the submitted task must never disable required verification')
    const verifyStart = task.logs.findIndex(message => message.includes('正在校验新压缩包的完整性'))
    const verifyPassed = task.logs.findIndex(message => message.includes('压缩包完整性校验通过'))
    const completed = task.logs.findIndex(message => message === '压缩完成')
    assert.ok(verifyStart >= 0 && verifyPassed > verifyStart && completed > verifyPassed, JSON.stringify(task.logs))
    await waitForStableFile(outputPath)
    runFixtureCommand(bundledSevenZip, ['t', '-y', outputPath], `verified ZIP ${sourceName}`)
    assert.equal(existsSync(sourcePath), !deleteAfter, 'source deletion must match the visible setting')

    await draftRow.click()
    await driver.wait(async () => {
      const panels = await driver.findElements(By.css('[data-testid="compression-draft-execution"]'))
      return panels.length > 0 && (await panels[0].getText()).includes('压缩包完整性校验通过')
    }, 10_000)

    const extracted = path.join(fixtureRoot, `audit-${path.parse(sourceName).name}`)
    runFixtureCommand(bundledSevenZip, ['x', '-y', `-o${extracted}`, outputPath], `verified ZIP extraction ${sourceName}`)
    assert.equal(readFileSync(path.join(extracted, sourceName), 'utf8'), contents)
  }

  await runScenario({
    sourceName: '保留源文件.txt',
    contents: 'verified compression keeps this source',
    deleteAfter: false,
  })
  await runScenario({
    sourceName: '校验后删除.txt',
    contents: 'verified compression may delete this source only after publishing',
    deleteAfter: true,
  })
  await (await waitForElement('[data-testid="open-global-compression-settings"]')).click()
  const deleteCheckbox = await waitForElement('[data-testid="compression-delete-after"]')
  const verifyCheckbox = await waitForElement('[data-testid="compression-verify-after"]')
  if (await deleteCheckbox.isSelected()) await driver.executeScript('arguments[0].click();', deleteCheckbox)
  if (!(await verifyCheckbox.isSelected())) await driver.executeScript('arguments[0].click();', verifyCheckbox)
  assert.equal(await verifyCheckbox.isEnabled(), true)
  await driver.executeScript(
    'arguments[0].click();',
    await waitForElement('[data-testid="save-global-compression-settings"]'),
  )
}

async function waitForWatchFolderState(profileId, predicate, timeoutMs = 30_000) {
  let lastState = null
  let lastError = null
  try {
    return await driver.wait(async () => {
      try {
        lastState = await callDesktopBridge('watchFolderAuditState', profileId)
        return predicate(lastState) ? lastState : false
      } catch (error) {
        lastError = String(error)
        return false
      }
    }, timeoutMs)
  } catch (error) {
    throw new Error(
      `Watch-folder state timed out after ${timeoutMs}ms. Last state: ${JSON.stringify(lastState)}. Last bridge error: ${lastError ?? 'none'}`,
      { cause: error },
    )
  }
}

async function waitForResourcePreflightTask(type, predicate, timeoutMs = 30_000) {
  let lastState = null
  try {
    return await driver.wait(async () => {
      lastState = await callDesktopBridge('resourcePreflightAuditState', type)
      const task = lastState.tasks.find(predicate)
      return task || false
    }, timeoutMs)
  } catch (error) {
    throw new Error(
      `Resource-preflight task timed out after ${timeoutMs}ms. Last state: ${JSON.stringify(lastState)}`,
      { cause: error },
    )
  }
}

function assertRealResourceReport(task, expected) {
  const report = task.report
  assert.ok(report, `${expected.operation} task must retain its resource report`)
  assert.equal(report.operation, expected.operation)
  assert.equal(task.status, expected.taskStatus)
  assert.equal(report.canStart, expected.canStart)
  assert.ok(
    expected.reportStatuses.includes(report.status),
    `unexpected resource status ${report.status}; expected one of ${expected.reportStatuses.join(', ')}`,
  )
  assert.equal(normalizedDesktopPath(report.outputPath), normalizedDesktopPath(expected.outputPath))
  assert.equal(report.location, 'local', 'the real temporary output must resolve to a local volume')
  assert.ok(report.mountPoint, 'the real volume mount point must be visible')
  assert.ok(report.fileSystem, 'the real volume file system must be visible')
  assert.ok(report.totalBytes > 0, 'the real volume total capacity must be positive')
  assert.ok(report.availableBytes > 0, 'the real volume available capacity must be positive')
  assert.ok(report.totalBytes >= report.availableBytes, 'available capacity cannot exceed total capacity')
  assert.equal(report.reserveBytes, 128 * 1024 * 1024, 'the desktop report must retain the safety reserve')
  assert.ok(
    task.logMessages.some(message => message.includes('资源预检')),
    'the resource conclusion must be preserved in the real task log',
  )
}

async function assertVisibleResourceCard(taskId, expectedLabel) {
  const rowSelector = `[data-task-id="${taskId}"]`
  const findMatchingCard = async () => {
    const candidates = await driver.findElements(By.css('[data-testid="resource-preflight-card"]'))
    for (const candidate of candidates) {
      const text = (await candidate.getAttribute('textContent')).trim()
      if (new RegExp(expectedLabel).test(text)) return candidate
    }
    return false
  }
  let card = await findMatchingCard()
  if (!card) {
    await (await waitForElement(rowSelector)).click()
    card = await driver.wait(findMatchingCard, 10_000)
  }
  await driver.executeScript(
    'arguments[0].scrollIntoView({ block: "start", inline: "nearest", behavior: "instant" });',
    card,
  )
  const text = (await card.getAttribute('textContent')).trim()
  assert.match(text, /(?:目标)?存储预检/)
  assert.match(text, new RegExp(expectedLabel))
  const dimensions = await driver.executeScript(
    `const card = arguments[0];
     const metrics = card.querySelector('[data-testid="resource-preflight-metrics"]');
     const fields = [...card.querySelectorAll('.metric dt, .metric dd')];
     return {
       scrollWidth: card.scrollWidth,
       clientWidth: card.clientWidth,
       columnCount: metrics ? getComputedStyle(metrics).gridTemplateColumns.split(' ').filter(Boolean).length : 0,
       fields: fields.map(field => {
         const style = getComputedStyle(field);
         return {
           text: field.textContent?.trim(),
           height: field.getBoundingClientRect().height,
           lineHeight: Number.parseFloat(style.lineHeight) || Number.parseFloat(style.fontSize) * 1.2,
           whiteSpace: style.whiteSpace,
         };
       }),
     };`,
    card,
  )
  assert.ok(dimensions, 'the resource-preflight card must remain mounted')
  assert.ok(
    dimensions.scrollWidth <= dimensions.clientWidth + 1,
    `the resource-preflight card must not scroll horizontally: ${JSON.stringify(dimensions)}`,
  )
  assert.ok(
    dimensions.columnCount >= 1 && dimensions.columnCount <= 2,
    `the narrow resource card must use at most two metric columns: ${JSON.stringify(dimensions)}`,
  )
  assert.ok(
    dimensions.fields.every(field => field.whiteSpace === 'nowrap' && field.height <= field.lineHeight * 1.35),
    `resource metric labels and values must remain on one readable line: ${JSON.stringify(dimensions)}`,
  )
  return text
}

function watchDraftPaths(state) {
  return state.draftGroups
    .flatMap(group => group.files)
    .map(normalizedDesktopPath)
}

function assertInertWatchDraftState(state) {
  assert.equal(state.taskCount, 0, 'watch-folder discovery must not create a desktop task')
  assert.equal(state.activeTaskCount, 0, 'watch-folder discovery must not create an active task')
  assert.equal(state.autoStartRequested, false, 'watch-folder discovery must not request auto-start')
  for (const group of state.draftGroups) {
    assert.equal(group.password, '', 'watch-folder drafts must not carry a password')
    assert.equal(group.deleteAfter, false, 'watch-folder drafts must not delete source files')
    assert.equal(group.taskId, null, 'watch-folder drafts must remain unbound to a task')
  }
}

async function waitForElement(selector, timeoutMs = 30_000) {
  return driver.wait(async () => {
    const elements = await driver.findElements(By.css(selector))
    return elements[0] || false
  }, timeoutMs, `Missing element: ${selector}`)
}

async function waitForLocalFileContent(filePath, expectedContent, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      if (readFileSync(filePath, 'utf8') === expectedContent) return
    } catch {
      // The desktop process has not written the visibility marker yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw new Error(`Timed out waiting for ${filePath} to contain ${expectedContent}.`)
}

async function hideDesktopWindow(markerPath) {
  await driver.executeScript(
    'void window.__LONG_DECOMPRESS_DESKTOP_E2E__?.hideWindow(arguments[0]); return true',
    markerPath,
  )
}

async function captureFailure() {
  const nestedDevToolsPort = path.join(webviewUserDataDirectory, 'EBWebView', 'DevToolsActivePort')
  const mirroredDevToolsPort = path.join(webviewUserDataDirectory, 'DevToolsActivePort')
  driverOutput +=
    `\nDevToolsActivePort: nested=${existsSync(nestedDevToolsPort)}` +
    ` mirrored=${existsSync(mirroredDevToolsPort)}\n`
  if (fixtureDirectory) {
    driverOutput += `Fixture directory retained at: ${fixtureDirectory}\n`
  }
  mkdirSync(artifactDirectory, { recursive: true })
  writeFileSync(path.join(artifactDirectory, 'tauri-driver.log'), driverOutput, 'utf8')
  const failureDirectory = path.join(artifactDirectory, `failure-${new Date().toISOString().replace(/[:.]/g, '-')}`)
  mkdirSync(failureDirectory, { recursive: true })
  writeFileSync(path.join(failureDirectory, 'tauri-driver.log'), driverOutput, 'utf8')
  if (driver) {
    try {
      const screenshot = await driver.takeScreenshot()
      writeFileSync(
        path.join(artifactDirectory, 'desktop-e2e-failure.png'),
        Buffer.from(screenshot, 'base64'),
      )
      writeFileSync(path.join(failureDirectory, 'desktop-e2e-failure.png'), Buffer.from(screenshot, 'base64'))
      const geometry = await driver.executeScript(() => ({
        viewport: { width: innerWidth, height: innerHeight, devicePixelRatio, scale: visualViewport?.scale },
        heading: document.querySelector('main h1')?.textContent,
        buttons: Array.from(document.querySelectorAll('button[data-testid]')).map(element => {
          const rect = element.getBoundingClientRect()
          return { id: element.getAttribute('data-testid'), rect: rect.toJSON(),
            centerHitsTarget: element.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)) }
        }),
      }))
      writeFileSync(path.join(failureDirectory, 'geometry.json'), JSON.stringify(geometry, null, 2))
    } catch {
      // The session may already be unavailable.
    }
  }
}

function mirrorDevToolsActivePort() {
  const source = path.join(webviewUserDataDirectory, 'EBWebView', 'DevToolsActivePort')
  const destination = path.join(webviewUserDataDirectory, 'DevToolsActivePort')
  if (!existsSync(source)) return
  try {
    copyFileSync(source, destination)
  } catch {
    // EdgeDriver may be reading or removing the compatibility copy concurrently.
  }
}

async function createDesktopSession(applicationArgs = []) {
  const capabilities = new Capabilities()
  capabilities.setBrowserName('wry')
  const webviewOptions = {
    userDataFolder: webviewUserDataDirectory,
  }
  if (process.env.CI) {
    webviewOptions.additionalBrowserArguments = ['--headless=new', '--disable-gpu']
  } else if (process.env.LONG_E2E_SOFTWARE_RENDERING === '1') {
    // Optional diagnostic for local WebView2 renderer startup hangs. Keep the
    // real visible desktop; do not change the production application's flags.
    webviewOptions.additionalBrowserArguments = ['--disable-gpu']
  }
  capabilities.set('tauri:options', { application, args: applicationArgs, webviewOptions })
  devToolsPortMirror = setInterval(mirrorDevToolsActivePort, 50)
  try {
    const session = await new Builder()
      .usingServer(webdriverUrl)
      .withCapabilities(capabilities)
      .build()
    await session.manage().setTimeouts({ implicit: 1_000, pageLoad: 60_000, script: 120_000 })
    return session
  } finally {
    if (devToolsPortMirror) clearInterval(devToolsPortMirror)
    devToolsPortMirror = undefined
  }
}

async function createDesktopSessionWithDriverFallback(applicationArgs = []) {
  let lastError
  for (let index = 0; index < edgeDriverCandidates.length; index += 1) {
    activeEdgeDriver = edgeDriverCandidates[index]
    try {
      await startTauriDriver()
      return await createDesktopSession(applicationArgs)
    } catch (error) {
      lastError = error
      driverOutput += `\nEdgeDriver candidate failed: ${activeEdgeDriver}\n${error?.stack || error}\n`
      terminateProcessTree(tauriDriverProcess?.pid)
      tauriDriverProcess = undefined
      for (const processId of desktopApplicationProcessIds()) terminateProcessTree(processId)
      if (index + 1 < edgeDriverCandidates.length) {
        console.log(`[desktop-e2e] retrying with compatible EdgeDriver: ${edgeDriverCandidates[index + 1]}`)
        await new Promise(resolve => setTimeout(resolve, 500))
        desktopSessionIndex += 1
        webviewUserDataDirectory = path.join(e2eDataDirectory, `webview2-session-${desktopSessionIndex}`)
        mkdirSync(webviewUserDataDirectory, { recursive: true })
      }
    }
  }
  throw lastError || new Error('No Microsoft EdgeDriver candidate could create a desktop session.')
}

async function waitForDesktopReady() {
  if (!pdfWorkspaceOnly) {
    console.log('[desktop-e2e] waiting for desktop heading')
    assert.ok(await waitForNonEmptyText('main h1'), 'the decompression workspace heading is empty')
    console.log('[desktop-e2e] desktop heading is ready; waiting for the E2E bridge')
  } else {
    console.log('[desktop-e2e] focused PDF gate is waiting for the application bridge before route navigation')
  }
  await driver.wait(
    () => driver.executeScript('return Boolean(window.__LONG_DECOMPRESS_DESKTOP_E2E__)'),
    30_000,
  )
  console.log('[desktop-e2e] desktop E2E bridge is ready')
}

async function restartDesktopSession({ preserveProfile = false, requestExit, afterExit, applicationArgs = [] } = {}) {
  if (driver) {
    const previousDriver = driver
    const previousApplicationProcessIds = desktopApplicationProcessIds()
    assert.ok(
      previousApplicationProcessIds.length > 0,
      'the desktop application process must exist before the restart gate',
    )
    console.log('[desktop-e2e] requesting native application exit')
    if(requestExit)await requestExit();else await callDesktopBridge('requestAppExit')
    driver = undefined
    await new Promise((resolve) => setTimeout(resolve, 1_000))
    const remainingApplicationProcessIds = desktopApplicationProcessIds()
    if (remainingApplicationProcessIds.length > 0) {
      console.log('[desktop-e2e] force-stopping the exact workspace application process')
      for (const processId of remainingApplicationProcessIds) terminateProcessTree(processId)
      await new Promise((resolve) => setTimeout(resolve, 1_000))
    }
    assert.deepEqual(
      desktopApplicationProcessIds(),
      [],
      'the previous desktop application process must exit before restart',
    )
    try {
      await previousDriver.quit()
    } catch {
      // The exit command may invalidate the WebDriver session immediately.
    }
    console.log('[desktop-e2e] previous WebDriver session released')
  }
  terminateProcessTree(tauriDriverProcess?.pid)
  const personalSettingsAfter = existsSync(personalSettingsPath) ? createHash('sha256').update(readFileSync(personalSettingsPath)).digest('hex') : null
  assert.equal(personalSettingsAfter, personalSettingsBefore, 'isolated desktop tests must not modify personal app settings')
  tauriDriverProcess = undefined
  console.log('[desktop-e2e] previous tauri-driver service stopped')
  await afterExit?.()
  await new Promise((resolve) => setTimeout(resolve, 500))
  await startTauriDriver()
  console.log('[desktop-e2e] replacement tauri-driver service is ready')
  desktopSessionIndex += 1
  // The continuity gate must reopen the same isolated profile like a real
  // application restart, rather than injecting/copying localStorage into a new one.
  if (!preserveProfile) webviewUserDataDirectory = path.join(e2eDataDirectory, `webview2-session-${desktopSessionIndex}`)
  mkdirSync(webviewUserDataDirectory, { recursive: true })
  console.log('[desktop-e2e] creating replacement desktop session')
  if (autoStartOnly) {
    assert.equal(
      readAutoStartRegistryValue(),
      null,
      'the focused auto-start gate refuses to overwrite an existing user startup choice',
    )
  }
  driver = await createDesktopSession(applicationArgs)
  console.log('[desktop-e2e] replacement desktop session created')
  await waitForDesktopReady()
}

async function runArchiveFlowDesktopGate() {
  console.log('[desktop-e2e] verifying concurrent compression and visible throughput telemetry')
  await callDesktopBridge('clearTasks')
  const flowRoot = path.join(fixtureDirectory, 'archive-flow')
  const sourceRoot = path.join(flowRoot, 'sources')
  const archiveRoot = path.join(flowRoot, 'archives')
  const sharedOutput = path.join(flowRoot, 'shared-output')
  mkdirSync(sourceRoot, { recursive: true })
  mkdirSync(archiveRoot, { recursive: true })
  mkdirSync(sharedOutput, { recursive: true })

  const compressionJobs = [0, 1].map(index => {
    const sourcePath = path.join(sourceRoot, `concurrent-${index + 1}.bin`)
    const archivePath = path.join(archiveRoot, `concurrent-${index + 1}.7z`)
    writeFileSync(sourcePath, randomBytes(128 * 1024 * 1024))
    return { sourcePath, archivePath }
  })

  const compressionTaskIds = await callDesktopBridge(
    'startArchiveCompressionBatch',
    compressionJobs,
  )
  await driver.wait(async () => {
    const state = await callDesktopBridge('archiveFlowAuditState')
    return state.compressionMaxActive === 2
  }, 30_000)

  const progressSummary = await waitForElement('.progress-summary')
  await progressSummary.click()
  await driver.wait(async () => {
    const panels = await driver.findElements(By.css('.progress-panel'))
    if (panels.length === 0) return false
    const text = await panels[0].getAttribute('textContent')
    return /速度[\s\S]*\/s/.test(text) && /(剩余|ETA)/.test(text)
  }, 60_000)

  const compressionState = await driver.wait(async () => {
    const state = await callDesktopBridge('archiveFlowAuditState')
    return state.compressionDone ? state : false
  }, 180_000)
  assert.equal(compressionState.compressionMaxActive, 2)
  assert.deepEqual(compressionState.errors, [])
  assert.ok(
    compressionState.telemetry.some(item => item.speed && item.etaSeconds !== undefined),
    'the Release desktop flow must receive real speed and ETA telemetry',
  )
  for (let index = 0; index < compressionJobs.length; index += 1) {
    assert.equal(await callDesktopBridge('taskStatus', compressionTaskIds[index]), 'completed')
    await waitForStableFile(compressionJobs[index].archivePath, 30_000)
  }

  console.log('[desktop-e2e] verifying plain and AES ZIP real-byte telemetry')
  for (const encrypted of [false, true]) {
    const label = encrypted ? 'aes' : 'plain'
    const sourcePath = path.join(sourceRoot, `${label}-zip-telemetry.bin`)
    const archivePath = path.join(archiveRoot, `${label}-zip-telemetry.zip`)
    const extractRoot = path.join(flowRoot, `${label}-zip-extracted`)
    const password = encrypted ? 'Long-ZIP-Telemetry-2026!' : undefined
    writeFileSync(sourcePath, randomBytes(64 * 1024 * 1024))

    const taskId = await callDesktopBridge(
      'startZipTelemetryCompression',
      sourcePath,
      archivePath,
      password,
    )
    await driver.wait(async () => {
      const state = await callDesktopBridge('archiveFlowAuditState')
      return state.zipTelemetry.some(item => item.speed && item.etaSeconds !== undefined)
    }, 60_000)
    await driver.wait(async () => {
      const panels = await driver.findElements(By.css('.progress-panel'))
      if (panels.length === 0) return false
      const text = await panels[0].getAttribute('textContent')
      return /速度[\s\S]*\/s/.test(text) && /(剩余|ETA)/.test(text)
    }, 60_000)
    const state = await driver.wait(async () => {
      const current = await callDesktopBridge('archiveFlowAuditState')
      return current.zipDone ? current : false
    }, 180_000)
    assert.equal(await callDesktopBridge('taskStatus', taskId), 'completed')
    assert.deepEqual(state.errors, [])
    const sourceBytes = statSync(sourcePath).size
    assert.ok(
      state.zipTelemetry.some(item => item.processedBytes > 0 && item.processedBytes < item.totalBytes),
      `${label} ZIP must emit an intermediate real-byte event`,
    )
    const byteTelemetry = state.zipTelemetry.filter(item => item.totalBytes > 0)
    const finalTelemetry = byteTelemetry.at(-1)
    assert.equal(finalTelemetry.processedBytes, sourceBytes)
    assert.equal(finalTelemetry.totalBytes, sourceBytes)
    const measuredTelemetry = byteTelemetry.find(item => item.speed && item.etaSeconds !== undefined)
    assert.ok(measuredTelemetry, `${label} ZIP must expose measured throughput during a stable observation window`)
    assert.equal(finalTelemetry.speed, null, `${label} ZIP terminal event must not publish a one-sample throughput spike`)
    assert.equal(finalTelemetry.etaSeconds, null, `${label} ZIP terminal event must not publish an unstable ETA`)
    const outputTelemetry = state.zipTelemetry.filter(item => item.outputBytes > 0)
    assert.ok(outputTelemetry.length > 0, `${label} ZIP must emit its real archive size`)
    assert.equal(outputTelemetry.at(-1).outputBytes, statSync(archivePath).size)

    const testArgs = ['t', '-y']
    if (password) testArgs.push(`-p${password}`)
    testArgs.push(archivePath)
    const archiveTest = spawnSync(bundledSevenZip, testArgs, { encoding: 'utf8', windowsHide: true })
    assert.equal(archiveTest.status, 0, archiveTest.stderr || archiveTest.stdout)
    if (password) {
      const wrongPassword = spawnSync(
        bundledSevenZip,
        ['t', '-y', '-pwrong-password', archivePath],
        { encoding: 'utf8', windowsHide: true },
      )
      assert.notEqual(wrongPassword.status, 0, 'AES ZIP must reject an incorrect password')
    }
    mkdirSync(extractRoot, { recursive: true })
    const extractArgs = ['x', '-y', `-o${extractRoot}`]
    if (password) extractArgs.push(`-p${password}`)
    extractArgs.push(archivePath)
    const extraction = spawnSync(bundledSevenZip, extractArgs, { encoding: 'utf8', windowsHide: true })
    assert.equal(extraction.status, 0, extraction.stderr || extraction.stdout)
    assert.equal(fileSha256(path.join(extractRoot, path.basename(sourcePath))), fileSha256(sourcePath))
  }

  console.log('[desktop-e2e] verifying same-output extraction serialization')
  const extractionTaskIds = await callDesktopBridge(
    'startSharedOutputExtraction',
    compressionJobs.map(job => job.archivePath),
    sharedOutput,
  )
  const extractionState = await driver.wait(async () => {
    const state = await callDesktopBridge('archiveFlowAuditState')
    return state.extractionDone ? state : false
  }, 180_000)
  assert.equal(extractionState.extractionMaxActive, 1)
  assert.deepEqual(extractionState.errors, [])
  for (const taskId of extractionTaskIds) {
    assert.equal(await callDesktopBridge('taskStatus', taskId), 'completed')
  }
  for (const job of compressionJobs) {
    const extractedFile = path.join(sharedOutput, path.basename(job.sourcePath))
    assert.equal(fileSha256(extractedFile), fileSha256(job.sourcePath))
  }

  console.log('[desktop-e2e] verifying encrypted solid 7Z creation and extraction')
  const solidSource = path.join(flowRoot, 'solid-source')
  const solidArchive = path.join(archiveRoot, 'encrypted-solid.7z')
  const solidOutput = path.join(flowRoot, 'solid-output')
  const solidPassword = 'Long-Desktop-E2E-2026!'
  mkdirSync(solidSource, { recursive: true })
  writeFileSync(path.join(solidSource, 'alpha.txt'), 'alpha solid payload\n'.repeat(16_384), 'utf8')
  writeFileSync(path.join(solidSource, 'beta.txt'), 'beta solid payload\n'.repeat(16_384), 'utf8')
  await callDesktopBridge(
    'runEncryptedSolidSevenZipRoundTrip',
    solidSource,
    solidArchive,
    solidOutput,
    solidPassword,
  )
  const solidListing = spawnSync(
    bundledSevenZip,
    ['l', '-slt', `-p${solidPassword}`, solidArchive],
    { encoding: 'utf8', windowsHide: true },
  )
  assert.equal(solidListing.status, 0, solidListing.stderr || solidListing.stdout)
  assert.match(solidListing.stdout, /Solid = \+/)
  const extractedAlpha = path.join(solidOutput, 'solid-source', 'alpha.txt')
  const extractedBeta = path.join(solidOutput, 'solid-source', 'beta.txt')
  assert.equal(readFileSync(extractedAlpha, 'utf8'), readFileSync(path.join(solidSource, 'alpha.txt'), 'utf8'))
  assert.equal(readFileSync(extractedBeta, 'utf8'), readFileSync(path.join(solidSource, 'beta.txt'), 'utf8'))

  console.log('[desktop-e2e] verifying explicit password-format fallback decline and acceptance')
  const fallbackSource = path.join(flowRoot, 'password-fallback.txt')
  const fallbackOutput = path.join(flowRoot, 'password-fallback-output')
  const fallbackArchive = path.join(fallbackOutput, 'password-fallback.7z')
  writeFileSync(fallbackSource, 'password fallback payload', 'utf8')
  mkdirSync(fallbackOutput, { recursive: true })
  await callDesktopBridge('seedPasswordFallbackWorkspace', fallbackSource, fallbackOutput)
  await callDesktopBridge('queueDesktopConfirmations', [false])
  let navigation = await driver.findElements(By.css('aside nav > button'))
  await navigation[1].click()
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/compress'), 30_000)
  await (await waitForElement('[data-testid="start-compression"]')).click()
  await driver.wait(async () => {
    const state = await callDesktopBridge('compressionWorkspaceAuditState')
    return state.taskCount === 0 && state.pendingGroupCount === 1
  }, 30_000)
  assert.equal(existsSync(fallbackArchive), false, 'declining the 7Z fallback must not create a task output')

  await callDesktopBridge('queueDesktopConfirmations', [true])
  await (await waitForElement('[data-testid="start-compression"]')).click()
  await waitForStableFile(fallbackArchive, 60_000)
  const acceptedState = await callDesktopBridge('compressionWorkspaceAuditState')
  assert.equal(acceptedState.taskCount, 1)
  assert.equal(acceptedState.pendingGroupCount, 0)
  const fallbackExtract = path.join(flowRoot, 'password-fallback-extract')
  await callDesktopBridge('extractArchive', fallbackArchive, fallbackExtract, 'desktop-e2e-password')
  assert.equal(
    readFileSync(path.join(fallbackExtract, 'password-fallback.txt'), 'utf8'),
    readFileSync(fallbackSource, 'utf8'),
  )
}

async function runPauseControlDesktopGate() {
  await callDesktopBridge('clearTasks')
  const outputPath = path.join(fixtureDirectory, 'pause-control.partial')
  const taskId = await callDesktopBridge('startCancellableTask', outputPath)
  await waitForNonEmptyFile(outputPath)

  const pauseButton = await waitForElement('[data-testid^="pause-archive-task-"]')
  await driver.executeScript('arguments[0].click()', pauseButton)
  await driver.wait(
    async () => (await callDesktopBridge('taskStatus', taskId)) === 'paused',
    30_000,
  )

  await new Promise(resolve => setTimeout(resolve, 350))
  const pausedSize = statSync(outputPath).size
  await new Promise(resolve => setTimeout(resolve, 700))
  assert.equal(
    statSync(outputPath).size,
    pausedSize,
    'a paused desktop task must stop producing output bytes',
  )

  const resumeButton = await waitForElement('[data-testid^="resume-archive-task-"]')
  await driver.executeScript('arguments[0].click()', resumeButton)
  await driver.wait(
    async () => (await callDesktopBridge('taskStatus', taskId)) !== 'paused',
    30_000,
  )
  await driver.wait(
    () => existsSync(outputPath) && statSync(outputPath).size > pausedSize,
    30_000,
  )

  await driver.executeScript(
    'arguments[0].click()',
    await waitForElement('[data-testid="pause-all-archive-tasks"]'),
  )
  await driver.wait(
    async () => (await callDesktopBridge('taskStatus', taskId)) === 'paused',
    30_000,
  )
  await driver.executeScript("document.querySelector('.progress-summary')?.click()")
  await (await waitForElement('.progress-panel button[data-testid="cancel-task"]')).click()
  await driver.wait(
    async () => (await callDesktopBridge('taskStatus', taskId)) === 'cancelled',
    30_000,
  )
  await driver.wait(() => !existsSync(outputPath), 30_000)
  await callDesktopBridge('clearTasks')
}

async function runHistoryDesktopGate() {
  console.log('[desktop-e2e] verifying persistent history from a real ZIP round trip')
  await callDesktopBridge('clearTasks')
  await callDesktopBridge('clearTaskHistory')
  const root = path.join(fixtureDirectory, 'history-gate')
  const sourcePath = path.join(root, 'history-payload.bin')
  const archivePath = path.join(root, 'history-payload.zip')
  const outputPath = path.join(root, 'extracted')
  mkdirSync(root, { recursive: true })
  writeFileSync(sourcePath, randomBytes(2 * 1024 * 1024))

  await callDesktopBridge('runArchiveRoundTrip', sourcePath, archivePath, outputPath, 'zip')
  const beforeRestart = await driver.wait(async () => {
    const records = await callDesktopBridge('taskHistory')
    return records.length >= 2 ? records : false
  }, 30_000)
  const compression = beforeRestart.find(record => record.taskType === 'compression')
  const extraction = beforeRestart.find(record => record.taskType === 'decompression')
  assert.equal(compression?.status, 'completed')
  assert.equal(extraction?.status, 'completed')
  assert.equal(normalizedDesktopPath(compression?.outputPath), normalizedDesktopPath(archivePath))
  assert.ok(compression?.durationMs >= 0)
  assert.ok(!JSON.stringify(beforeRestart).toLowerCase().includes('password'))
  assert.equal(fileSha256(path.join(outputPath, path.basename(sourcePath))), fileSha256(sourcePath),
    'completed extraction must produce the exact original content, not just a completed history row')

  await restartDesktopSession()
  const afterRestart = await callDesktopBridge('taskHistory')
  assert.ok(afterRestart.some(record => record.id === compression.id))
  assert.ok(afterRestart.some(record => record.id === extraction.id))

  const historyButton = await driver.findElement(By.css('[data-testid="nav-History"]'))
  await historyButton.click()
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/history'), 15_000)
  await driver.wait(async () => (await driver.findElement(By.css('[data-testid="history-list"]')).isDisplayed()), 15_000)
  const overflow = await driver.executeScript(() => ({
    body: document.body.scrollWidth - document.body.clientWidth,
    page: document.querySelector('.history-view')?.scrollWidth - document.querySelector('.history-view')?.clientWidth,
  }))
  assert.ok(overflow.body <= 1, `history shell must not overflow horizontally: ${JSON.stringify(overflow)}`)
  assert.ok((overflow.page ?? 0) <= 1, `history page must not overflow horizontally: ${JSON.stringify(overflow)}`)
  await driver.manage().window().setRect({ width: 760, height: 520 })
  const compactOverflow = await driver.executeScript(() => ({
    body: document.body.scrollWidth - document.body.clientWidth,
    page: document.querySelector('.history-view')?.scrollWidth - document.querySelector('.history-view')?.clientWidth,
  }))
  assert.ok(compactOverflow.body <= 1, `compact history shell must not overflow: ${JSON.stringify(compactOverflow)}`)
  assert.ok((compactOverflow.page ?? 0) <= 1, `compact history page must not overflow: ${JSON.stringify(compactOverflow)}`)
  const compactRowLayout = await driver.executeScript(() => {
    const badge = document.querySelector('[data-testid="history-status-badge"]')
    const cluster = badge?.closest('.history-status-cluster')
    const completedAt = cluster?.querySelector('.history-completed-at')
    const badgeStyle = badge ? getComputedStyle(badge) : null
    return {
      badgeText: badge?.textContent?.trim(),
      badgeWhiteSpace: badgeStyle?.whiteSpace,
      badgeWidth: badge?.getBoundingClientRect().width,
      badgeHeight: badge?.getBoundingClientRect().height,
      clusterOverflow: cluster ? cluster.scrollWidth - cluster.clientWidth : null,
      completedAtWhiteSpace: completedAt ? getComputedStyle(completedAt).whiteSpace : null,
    }
  })
  assert.equal(compactRowLayout.badgeText, '已完成')
  assert.equal(compactRowLayout.badgeWhiteSpace, 'nowrap')
  assert.ok(compactRowLayout.badgeWidth > compactRowLayout.badgeHeight, `status badge must remain a horizontal pill: ${JSON.stringify(compactRowLayout)}`)
  assert.ok((compactRowLayout.clusterOverflow ?? 0) <= 1, `history status cluster must not overflow: ${JSON.stringify(compactRowLayout)}`)
  assert.equal(compactRowLayout.completedAtWhiteSpace, 'nowrap')
  mkdirSync(artifactDirectory, { recursive: true })
  writeFileSync(
    path.join(artifactDirectory, 'task-history-compact.png'),
    Buffer.from(await driver.takeScreenshot(), 'base64'),
  )

  await (await driver.findElement(By.css('[data-testid="history-record-row"]'))).click()
  await driver.wait(async () => (await driver.findElement(By.css('[data-testid="history-detail"]')).isDisplayed()), 10_000)
  const detailAudit = await driver.executeScript(() => {
    const detail = document.querySelector('[data-testid="history-detail"]')
    const backgroundColor = detail ? getComputedStyle(detail).backgroundColor : ''
    const rgba = backgroundColor.match(/rgba?\(([^)]+)\)/)?.[1]?.split(',').map(value => value.trim()) || []
    const alpha = rgba.length === 4 ? Number(rgba[3]) : 1
    return {
      backgroundColor,
      alpha,
      overflow: detail ? detail.scrollWidth - detail.clientWidth : null,
    }
  })
  assert.equal(detailAudit.alpha, 1, `history detail must use an opaque surface: ${JSON.stringify(detailAudit)}`)
  assert.ok(detailAudit.backgroundColor && detailAudit.backgroundColor !== 'transparent')
  assert.ok((detailAudit.overflow ?? 0) <= 1, `history detail must not overflow horizontally: ${JSON.stringify(detailAudit)}`)
  writeFileSync(
    path.join(artifactDirectory, 'task-history-detail-compact.png'),
    Buffer.from(await driver.takeScreenshot(), 'base64'),
  )

  await (await driver.findElement(By.css('[data-testid="history-detail"] header button'))).click()
  await runDownloadFailureUserGate()
}

async function runBatchFailureRetryGate(failed, intact, source, scenarioRoot) {
  const destination = path.join(scenarioRoot, '批次失败项重新执行')
  mkdirSync(destination, { recursive: true })
  await (await waitForElement('[data-testid="retry-batch-failures"]')).click()
  const panel = await waitForElement('[data-testid="failed-extraction-retry"]')
  assert.equal((await panel.findElements(By.css('article'))).length, 1, 'successful tasks must not enter retry corrections')
  const sourceInput = await panel.findElement(By.css('[data-testid="retry-source"]'))
  await sourceInput.clear()
  await sourceInput.sendKeys(intact)
  const outputInput = await panel.findElement(By.css('[data-testid="retry-output"]'))
  await outputInput.clear()
  await outputInput.sendKeys(destination)
  const subfolder = await panel.findElement(By.css('[data-testid="retry-subfolder"]'))
  if (!await subfolder.isSelected()) await subfolder.click()
  await (await waitForElement('[data-testid="create-retry-drafts"]')).click()
  await driver.wait(async () => (await panel.getText()).includes('已创建新任务'), 60_000)
  assert.deepEqual(readdirSync(destination), [], 'confirmation creates a draft, never extraction output')
  assert.deepEqual((await callDesktopBridge('taskHistory')).find(record => record.id === failed.id), failed)
  writeFileSync(path.join(artifactDirectory, 'batch-retry-confirmed.png'), Buffer.from(await driver.takeScreenshot(), 'base64'))
  await (await driver.findElement(By.xpath('//button[contains(., "返回队列确认并启动")]'))).click()
  await (await driver.findElement(By.xpath('//header[@data-testid="decompression-header"]//button[contains(., "开始解压队列")]'))).click()
  const retry = await driver.wait(async () => (await callDesktopBridge('taskHistory')).find(record => record.retryOfTaskId === failed.id), 60_000)
  assert.equal(retry.status, 'completed', JSON.stringify(retry))
  assert.notEqual(retry.id, failed.id)
  assert.equal(fileSha256(path.join(destination, '完整资料', '资料.txt')), fileSha256(source))
  assert.ok(existsSync(intact), 'retry must retain source')
  assert.deepEqual((await callDesktopBridge('taskHistory')).find(record => record.id === failed.id), failed)
  await restartDesktopSession()
  const history = await callDesktopBridge('taskHistory')
  assert.deepEqual(history.find(record => record.id === retry.id), retry)
  assert.deepEqual(history.find(record => record.id === failed.id), failed)
  writeFileSync(path.join(artifactDirectory, 'batch-failure-retry-result.json'), JSON.stringify({
    testKind: 'webdriver-ui-real-engine-real-sqlite', binarySha256: fileSha256(application),
    originalId: failed.id, retryId: retry.id, retryOfTaskId: retry.retryOfTaskId,
    originalPreserved: true, outputSha256: fileSha256(path.join(destination, '完整资料', '资料.txt')),
    restartVerified: true, sourcePreserved: true, nativePickerVerified: false,
  }, null, 2))
}

async function runDownloadFailureUserGate() {
  console.log('[desktop-e2e] user scenario: downloaded ZIP is incomplete; show the final reason, not a password retry')
  const scenarioRoot = path.join(fixtureDirectory, 'download-failure-user')
  mkdirSync(scenarioRoot, { recursive: true })
  const source = path.join(scenarioRoot, '资料.txt')
  const intact = path.join(scenarioRoot, '完整资料.zip')
  const damaged = path.join(scenarioRoot, '下载中断.zip')
  writeFileSync(source, '我下载了一份资料，希望完整解压；失败时请先告诉我原因。\n'.repeat(100))
  runFixtureCommand(bundledSevenZip, ['a', '-tzip', '-mx=0', intact, source], 'intact user download')
  const bytes = readFileSync(intact)
  writeFileSync(damaged, bytes.subarray(0, Math.floor(bytes.length / 2)))
  await callDesktopBridge('clearTasks')
  await (await waitForElement('[data-testid="nav-Decompress"]')).click()
  // Only the OS picker response is substituted. Task creation, queue start,
  // real engine, error handling and persistence all use the product's UI path.
  await callDesktopBridge('queueDesktopDialogSelections', [[damaged, intact]])
  await (await waitForElement('[data-testid="dropzone-file"]')).click()
  await driver.wait(async () => (await driver.findElements(By.css('[data-testid="task-row"]'))).length === 2, 15_000)
  await (await waitForElement('[data-testid="output-options"] > summary')).click()
  const recycleSource = await waitForElement('[data-testid="global-recycle-source-switch"]')
  if (await recycleSource.getAttribute('aria-checked') === 'true') await recycleSource.click()
  assert.equal(await recycleSource.getAttribute('aria-checked'), 'false', 'this retry scenario keeps downloaded sources')
  await (await driver.findElement(By.xpath('//header[@data-testid="decompression-header"]//button[contains(., "开始解压队列")]'))).click()
  const keepBoth = await driver.wait(async () => {
    const buttons = await driver.findElements(By.xpath('//button[contains(., "自动重命名保留两者")]'))
    return buttons[0] && await buttons[0].isDisplayed() ? buttons[0] : false
  }, 30_000)
  // The original payload intentionally occupies the output name. Waiting for
  // the user's keep-both choice must not create a false terminal history row.
  assert.equal((await callDesktopBridge('taskHistory')).some(record => record.sourcePaths.includes(intact)), false,
    'a pending file conflict must not already be recorded as a failed extraction')
  await keepBoth.click()
  const records = await driver.wait(async () => {
    const records = (await callDesktopBridge('taskHistory')).filter(record => record.sourcePaths.includes(damaged) || record.sourcePaths.includes(intact))
    return records.length === 2 ? records : false
  }, 60_000)
  const failed = records.find(record => record.sourcePaths.includes(damaged))
  const completed = records.find(record => record.sourcePaths.includes(intact))
  assert.equal(failed.status, 'failed')
  assert.equal(failed.failure?.category, 'damaged')
  assert.equal(failed.failure?.stage, 'inspection')
  assert.match(failed.errorMessage || '', /损坏|不完整|截断|unexpected end|corrupt|truncat/iu)
  assert.ok(failed.logs.some(log => log.severity === 'error' && log.message.includes(failed.errorMessage)),
    'final failure must be retained in the task log')
  assert.equal((await driver.findElements(By.css('[data-testid="task-row"].has-password-input'))).length, 0,
    'an incomplete unencrypted ZIP must not request a password retry')
  assert.equal(completed.status, 'completed', `the intact download must still succeed after the failed task: ${JSON.stringify(completed)}`)
  assert.equal(fileSha256(path.join(scenarioRoot, '资料 (1).txt')), fileSha256(source))
  assert.deepEqual(readdirSync(scenarioRoot).filter(name => name.endsWith('.txt')).sort(), ['资料 (1).txt', '资料.txt'],
    'only the original and the intact extraction may be published, never the truncated output')
  await runBatchFailureRetryGate(failed, intact, source, scenarioRoot)
  const persisted = await callDesktopBridge('taskHistory')
  for (const record of records) assert.deepEqual(persisted.find(item => item.id === record.id), record)
  await (await waitForElement('[data-testid="nav-History"]')).click()
  const search = await waitForElement('[data-testid="history-search"]')
  await search.sendKeys('下载中断.zip')
  await driver.wait(async () => (await driver.findElements(By.css('[data-testid="history-record-row"]'))).length === 1, 10_000)
  await (await driver.findElement(By.css('[data-testid="history-record-row"]'))).click()
  const finalReason = await waitForElement('[data-testid="history-final-failure"]')
  // Vue mounts the drawer before its entrance transition finishes; require
  // visible text, not merely a present node or a hidden textContent value.
  await driver.wait(async () => await finalReason.isDisplayed()
    && (await finalReason.getText()).replace(/\s+/g, ' ').includes(failed.errorMessage.replace(/\s+/g, ' ')),
  10_000, 'reopened history must visibly show the actual final reason')
  const guidance = await waitForElement('[data-testid="history-recovery-guidance"]')
  await driver.wait(async () => (await guidance.getText()).includes('重新获取完整文件'), 10_000,
    'a real damaged archive must offer source recovery guidance, not a password retry')
  assert.ok((await guidance.getText()).includes('反复尝试密码不能修复文件'))
  writeFileSync(path.join(artifactDirectory, 'download-failure-history.png'), Buffer.from(await driver.takeScreenshot(), 'base64'))
  const retryOutput = path.join(scenarioRoot, '重新下载后')
  mkdirSync(retryOutput)
  const draftSource = await waitForElement('[data-testid="history-draft-source"]')
  await callDesktopBridge('queueDesktopDialogSelections', [retryOutput])
  await (await waitForElement('[data-testid="history-draft-select-output"]')).click()
  // A real incomplete replacement must be rejected before creating a draft.
  const splitArchive = path.join(scenarioRoot, '补齐前.7z')
  runFixtureCommand(bundledSevenZip, ['a', '-t7z', '-mx=0', '-v1k', splitArchive, source], 'split replacement download')
  const missingPart = `${splitArchive}.002`
  assert.ok(existsSync(missingPart) && existsSync(`${splitArchive}.003`))
  const heldPart = `${missingPart}.held`
  copyFileSync(missingPart, heldPart)
  rmSync(missingPart)
  await draftSource.sendKeys(Key.chord(Key.CONTROL, 'a'), `${splitArchive}.001`)
  await (await waitForElement('[data-testid="history-draft-create"]')).click()
  await driver.wait(async () => {
    const alerts = await driver.findElements(By.css('[data-testid="history-extraction-draft"] [role="alert"]'))
    return alerts[0] && (await alerts[0].getText()).includes('002')
  }, 15_000, 'incomplete replacement must name the actually detected missing volume')
  assert.equal((await driver.findElements(By.css('[data-testid="history-extraction-draft"] a'))).length, 0)
  assert.deepEqual(await callDesktopBridge('taskHistory'), persisted)
  assert.deepEqual(readdirSync(retryOutput), [])
  copyFileSync(heldPart, missingPart)
  await draftSource.sendKeys(Key.chord(Key.CONTROL, 'a'), intact)
  assert.equal(await draftSource.getAttribute('value'), intact, 'the replacement path must be entered exactly')
  // The saved task explicitly used direct extraction. This retry scenario asks
  // for a subfolder, so select it rather than assuming the old default is true.
  const retrySubfolder = await waitForElement('[data-testid="history-draft-subfolder"]')
  assert.equal(await retrySubfolder.isSelected(), failed.executionConfig.extractToSubfolder)
  if (!await retrySubfolder.isSelected()) await retrySubfolder.click()
  await (await waitForElement('[data-testid="history-draft-create"]')).click()
  const goToDraft = await driver.wait(async () => {
    const links = await driver.findElements(By.css('[data-testid="history-extraction-draft"] a'))
    return links[0] && await links[0].isDisplayed() ? links[0] : false
  }, 15_000)
  assert.deepEqual(await callDesktopBridge('taskHistory'), persisted, 'creating a draft must not change saved history')
  assert.deepEqual(readdirSync(retryOutput), [], 'creating a draft must not start extraction')
  await goToDraft.click()
  const pendingRow = await waitForElement('[data-testid="task-row"]')
  const retryId = await pendingRow.getAttribute('data-task-id')
  assert.notEqual(retryId, failed.id)
  assert.equal(await callDesktopBridge('taskStatus', retryId), 'pending')
  await (await driver.findElement(By.xpath('//header[@data-testid="decompression-header"]//button[contains(., "开始解压队列")]'))).click()
  const retryRecord = await driver.wait(async () => (await callDesktopBridge('taskHistory')).find(record => record.id === retryId), 30_000)
  assert.equal(retryRecord.status, 'completed', JSON.stringify(retryRecord))
  assert.equal(fileSha256(path.join(retryOutput, '完整资料', '资料.txt')), fileSha256(source))
  assert.ok(existsSync(intact), 'retry must preserve the downloaded archive')
  assert.ok(retryRecord.logs.some(log => log.message.includes(failed.id)), 'retry must retain its historical origin')
  assert.deepEqual((await callDesktopBridge('taskHistory')).find(record => record.id === failed.id), failed,
    'a successful new task must not rewrite the original failure')
  await restartDesktopSession()
  const retryPersisted = await callDesktopBridge('taskHistory')
  assert.deepEqual(retryPersisted.find(record => record.id === retryId), retryRecord)
  assert.deepEqual(retryPersisted.find(record => record.id === failed.id), failed)
  writeFileSync(path.join(artifactDirectory, 'download-failure-user-result.json'), JSON.stringify({
    testKind: 'webdriver-ui-real-engine-picker-response-substituted',
    binarySha256: fileSha256(application), records,
    originalContentSha256: fileSha256(source),
    nativePickerVerified: false, historyDraftRetryVerified: true, missingVolumeDraftBlocked: true,
    damagedRecoveryGuidanceVerified: true, retryRecord,
  }, null, 2))
  console.log('[desktop-e2e] incomplete/intact ZIP queue, final reason, output bytes and restart history passed')
  // Synthetic volume of history, real save/read database commands and UI.
  // These are NOT 505 executed archive operations.
  const completedAt = new Date().toISOString()
  await callDesktopBridge('seedHistoryRecords', Array.from({ length: 505 }, (_, index) => ({
    ...failed, id: `paging-${String(index).padStart(4, '0')}`,
    name: `分页夹具-${String(index).padStart(4, '0')}.zip`, completedAt,
  })))
  await restartDesktopSession()
  await (await waitForElement('[data-testid="nav-History"]')).click()
  const pagingSearch = await waitForElement('[data-testid="history-search"]')
  await pagingSearch.sendKeys('分页夹具-0000.zip')
  await driver.wait(async () => {
    const matches = await driver.findElements(By.css('[data-testid="history-record-row"]'))
    return matches.length === 1 && (await matches[0].getText()).includes('分页夹具-0000.zip')
  }, 10_000, 'global search must find the old failure without loading intervening pages')
  const oldest = await waitForElement('[data-testid="history-record-row"]')
  assert.equal((await driver.findElements(By.css('[data-testid="history-load-more"]'))).length, 0)
  await oldest.click()
  const reason = await waitForElement('[data-testid="history-final-failure"]')
  await driver.wait(async () => (await reason.getText()).includes('文件损坏或不完整'), 10_000)
  writeFileSync(path.join(artifactDirectory, 'history-search-result.json'), JSON.stringify({
    testKind: 'synthetic-505-history-records-real-sqlite-restart-global-search',
    binarySha256: fileSha256(application), oldestFoundBySearch: true, oldestFailurePreserved: true,
  }, null, 2))
  console.log('[desktop-e2e] 505 retained records, restart and direct oldest-record search passed')
}

async function runHfsxDesktopGate() {
  console.log('[desktop-e2e] verifying a non-empty HFSX image through the real application backend')
  assert.ok(existsSync(hfsxFixture), `HFSX fixture is missing; run npm.cmd run test:fixtures:hfsx: ${hfsxFixture}`)
  const outputPath = path.join(fixtureDirectory, 'hfsx-extracted')
  await callDesktopBridge('clearTasks')
  await callDesktopBridge('extractArchive', hfsxFixture, outputPath)

  const extractedPayload = path.join(outputPath, 'Firefox', 'known-payload.txt')
  assert.ok(existsSync(extractedPayload), `HFSX payload was not extracted: ${extractedPayload}`)
  assert.deepEqual(
    readFileSync(extractedPayload),
    Buffer.from('Long Decompress HFSX real payload\n', 'utf8'),
  )
}

async function runVaultUsageDesktopGate() {
  console.log('[desktop-e2e] verifying real vault password usage appears in the current local-day trend')
  const root = path.join(fixtureDirectory, 'vault-usage-gate')
  const sourceName = 'vault-usage-payload.txt'
  const sourcePath = path.join(root, sourceName)
  const archivePath = path.join(root, 'vault-usage.7z')
  const outputPath = path.join(root, 'extracted')
  const password = 'Long-Vault-Usage-2026!'
  const payload = `vault usage ${new Date().toISOString()}\n`
  mkdirSync(root, { recursive: true })
  writeFileSync(sourcePath, payload, 'utf8')
  const entryId = await callDesktopBridge('seedVaultPassword', 'Desktop E2E 当天趋势', password)

  const installationKeyPath = path.join(e2eDataDirectory, 'installation.key')
  const entryPath = path.join(e2eDataDirectory, 'passwords', `${entryId}.json`)
  const installationKey = readFileSync(installationKeyPath, 'utf8')
  const storedEntryText = readFileSync(entryPath, 'utf8')
  const storedEntry = JSON.parse(storedEntryText)
  assert.match(
    installationKey,
    /^long-dpapi:v1:/,
    'the real Windows installation key must be wrapped by current-user DPAPI',
  )
  assert.equal(
    installationKey.includes(password),
    false,
    'the installation-key file must not contain the archive password',
  )
  assert.equal(
    storedEntryText.includes(password),
    false,
    'the real password entry JSON must not contain the archive password in plaintext',
  )
  assert.match(storedEntry.password, /^long-vault:v2:/)
  assert.equal(storedEntry.encryption_version, 2)
  assert.equal(storedEntry.encryption_algorithm, 'AES256GCM+WindowsDPAPI')

  const packed = spawnSync(
    bundledSevenZip,
    ['a', '-t7z', `-p${password}`, '-mhe=on', '-y', archivePath, sourceName],
    { cwd: root, encoding: 'utf8', windowsHide: true },
  )
  assert.equal(packed.status, 0, packed.stderr || packed.stdout)

  await restartDesktopSession()
  await callDesktopBridge('extractArchive', archivePath, outputPath)
  assert.equal(readFileSync(path.join(outputPath, sourceName), 'utf8'), payload)

  await (await driver.findElement(By.css('[data-testid="nav-Vault"]'))).click()
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/vault'), 15_000)
  await (await waitForElement('[data-testid="vault-analytics-trigger"]')).click()
  await waitForElement('[data-testid="vault-analytics-modal"]')
  await (await waitForElement('[data-testid="vault-range-7d"]')).click()
  const audit = await driver.wait(async () => {
    const result = await driver.executeScript(() => {
      const counts = [...document.querySelectorAll('[data-testid="vault-usage-day-count"]')]
      const labels = counts.map(node => node.parentElement?.querySelector('span')?.textContent?.trim())
      return {
        lastCount: counts.at(-1)?.textContent?.trim(),
        lastLabel: labels.at(-1),
        total: document.querySelector('[data-testid="vault-range-usage-total"]')?.textContent?.trim(),
      }
    })
    return result.lastCount === '1' ? result : false
  }, 15_000)
  const now = new Date()
  const expectedLabel = `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  assert.equal(audit.lastLabel, expectedLabel)
  assert.match(audit.total || '', /1\s*次/)

  const panoramaSemantics = await driver.executeScript(() => {
    const modal = document.querySelector('[data-testid="vault-analytics-modal"]')
    const text = modal?.textContent || ''
    return {
      hasArchiveTitle: text.includes('解压密码库数据全景'),
      hasHitTiers: text.includes('调用层级分布'),
      hasArchiveCoverage: text.includes('归档线索覆盖'),
      hasTraditionalStrength: text.includes('密码强度分布'),
      hasRiskRadar: text.includes('风险雷达'),
    }
  })
  assert.deepEqual(panoramaSemantics, {
    hasArchiveTitle: true,
    hasHitTiers: true,
    hasArchiveCoverage: true,
    hasTraditionalStrength: false,
    hasRiskRadar: false,
  })

  await driver.executeScript(() => {
    document.querySelector('[data-testid="vault-range-7d"]')?.scrollIntoView({ block: 'center' })
  })
  mkdirSync(artifactDirectory, { recursive: true })
  writeFileSync(
    path.join(artifactDirectory, 'vault-archive-panorama.png'),
    Buffer.from(await driver.takeScreenshot(), 'base64'),
  )

  await driver.executeScript(() => {
    document.querySelector('[data-testid="vault-analytics-modal"] button[aria-label="关闭"]')?.click()
  })
  await driver.wait(
    async () => (await driver.findElements(By.css('[data-testid="vault-analytics-modal"]'))).length === 0,
    10_000,
  )
  await (await waitForElement('[data-testid="vault-entry-usage"]')).click()
  await waitForElement('[data-testid="vault-entry-profile"]')
  const entrySemantics = await driver.executeScript(() => {
    const modal = document.querySelector('[data-testid="vault-analytics-modal"]')
    const text = modal?.textContent || ''
    return {
      hasEntryName: text.includes('Desktop E2E 当天趋势'),
      hasEntryTimeline: text.includes('单条解压密码使用趋势'),
      hasArchiveContext: text.includes('归档适用信息'),
      hasOverallHitTiers: text.includes('调用层级分布'),
      hasPasswordLength: text.includes('正文长度'),
    }
  })
  assert.deepEqual(entrySemantics, {
    hasEntryName: true,
    hasEntryTimeline: true,
    hasArchiveContext: true,
    hasOverallHitTiers: false,
    hasPasswordLength: false,
  })
  writeFileSync(
    path.join(artifactDirectory, 'vault-entry-unlock-profile.png'),
    Buffer.from(await driver.takeScreenshot(), 'base64'),
  )
}

async function runEncryptedRarDesktopGate() {
  console.log('[desktop-e2e] preparing pinned upstream encrypted RAR fixture')
  runFixtureCommand(
    process.execPath,
    [path.join(root, 'scripts', 'fetch-archive-test-fixtures.mjs')],
    'encrypted RAR fixture',
  )
  const encryptedRar = path.join(
    externalFixtureDirectory,
    'libarchive-rar-encrypted.rar',
  )
  assert.ok(existsSync(encryptedRar), 'the pinned encrypted RAR fixture must exist')

  console.log('[desktop-e2e] verifying encrypted RAR wrong-password rejection')
  const wrongPasswordStartedAt = Date.now()
  const wrongPasswordOutput = path.join(fixtureDirectory, 'rar-encrypted-wrong-password')
  const wrongPasswordError = await callDesktopBridgeFailure(
    'extractArchive',
    encryptedRar,
    wrongPasswordOutput,
    'wrong-password',
  )
  assert.match(
    wrongPasswordError,
    /password|encrypted|decrypt|checksum|crc|密码|解密/i,
    `encrypted RAR must report a password-related failure: ${wrongPasswordError}`,
  )
  assert.equal(
    existsSync(path.join(wrongPasswordOutput, 'foo.txt')),
    false,
    'wrong RAR password must not publish decrypted output',
  )
  assert.ok(
    Date.now() - wrongPasswordStartedAt < 60_000,
    'wrong RAR password rejection must complete within 60 seconds',
  )
  await callDesktopBridge('clearTasks')

  console.log('[desktop-e2e] verifying encrypted RAR correct-password extraction')
  const correctPasswordOutput = path.join(fixtureDirectory, 'rar-encrypted-correct-password')
  await callDesktopBridge('extractArchive', encryptedRar, correctPasswordOutput, '12345678')
  assert.equal(
    fileSha256(path.join(correctPasswordOutput, 'foo.txt')),
    '325d7b459b439684cad8825cbf2e488de15518103de09c56a42d6b1875081ee7',
    'encrypted RAR foo.txt must match the pinned plaintext',
  )
  assert.equal(
    fileSha256(path.join(correctPasswordOutput, 'bar.txt')),
    '7113d093a90b4a5cbac15a3bc8e85efbac50556c2a1f58f70a283cb2c373f1d5',
    'encrypted RAR bar.txt must match the pinned plaintext',
  )
  await callDesktopBridge('clearTasks')
}

async function runResourcePreflightLayoutDesktopGate() {
  console.log('[desktop-e2e] verifying shared resource-preflight layout in real compression and decompression details')
  const gateRoot = path.join(fixtureDirectory, 'resource-preflight-layout')
  const sourcePath = path.join(gateRoot, 'resource-layout-payload.txt')
  const archivePath = path.join(gateRoot, 'resource-layout-payload.zip')
  const extractedPath = path.join(gateRoot, 'resource-layout-payload', 'resource-layout-payload.txt')
  const payload = `resource preflight layout ${new Date().toISOString()}\n`
  mkdirSync(gateRoot, { recursive: true })
  writeFileSync(sourcePath, payload, 'utf8')
  await callDesktopBridge('clearTasks')
  await callDesktopBridge('clearCompressionWorkspace')
  await driver.manage().window().setRect({ width: 980, height: 720 })

  forwardContextAction('--quick-pack', [sourcePath])
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/compress'), 30_000)
  await waitForStableFile(archivePath)
  const compressionTask = await waitForResourcePreflightTask(
    'compression',
    task => task.status === 'completed' && normalizedDesktopPath(task.outputPath) === normalizedDesktopPath(archivePath),
  )
  assertRealResourceReport(compressionTask, {
    operation: 'compression',
    taskStatus: 'completed',
    canStart: true,
    reportStatuses: ['ready', 'warning'],
    outputPath: archivePath,
  })
  await assertVisibleResourceCard(
    compressionTask.id,
    compressionTask.report.status === 'ready' ? '已通过' : '需留意',
  )
  mkdirSync(artifactDirectory, { recursive: true })
  writeFileSync(
    path.join(artifactDirectory, 'resource-preflight-compression.png'),
    Buffer.from(await driver.takeScreenshot(), 'base64'),
  )

  forwardContextAction('--quick-extract', [archivePath])
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/decompress'), 30_000)
  await waitForFileContent(extractedPath, payload)
  const decompressionTask = await waitForResourcePreflightTask(
    'decompression',
    task => task.status === 'completed' && normalizedDesktopPath(task.outputPath) === normalizedDesktopPath(path.dirname(archivePath)),
  )
  assertRealResourceReport(decompressionTask, {
    operation: 'decompression',
    taskStatus: 'completed',
    canStart: true,
    reportStatuses: ['ready', 'warning'],
    outputPath: path.dirname(archivePath),
  })
  await assertVisibleResourceCard(
    decompressionTask.id,
    decompressionTask.report.status === 'ready' ? '已通过' : '需留意',
  )
  writeFileSync(
    path.join(artifactDirectory, 'resource-preflight-decompression.png'),
    Buffer.from(await driver.takeScreenshot(), 'base64'),
  )
}

async function assertBoundedTaskDetailLayout(type) {
  const selectors = type === 'compression'
    ? {
        details: '[data-testid="compression-draft-details"]',
        config: '[data-testid="compression-draft-config"]',
        execution: '[data-testid="compression-draft-execution"]',
        log: '[data-testid="compression-log-viewport"]',
      }
    : {
        details: '[data-testid="decompression-task-details"]',
        config: '[data-testid="decompression-config-panel"]',
        execution: '[data-testid="decompression-execution-panel"]',
        log: '[data-testid="decompression-log-viewport"]',
      }

  const result = await driver.executeScript((target) => {
    const details = document.querySelector(target.details)
    const config = document.querySelector(target.config)
    const execution = document.querySelector(target.execution)
    const log = document.querySelector(target.log)
    const resource = details?.querySelector('[data-testid="resource-preflight-card"]')
    const metrics = resource?.querySelector('[data-testid="resource-preflight-metrics"]')
    if (!details || !config || !execution || !log || !resource || !metrics) return null
    config.style.scrollBehavior = 'auto'
    config.scrollTop = config.scrollHeight
    resource.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    const detailRect = details.getBoundingClientRect()
    const configRect = config.getBoundingClientRect()
    const executionRect = execution.getBoundingClientRect()
    let container = details.parentElement
    while (container && getComputedStyle(container).containerType === 'normal') container = container.parentElement
    const containerStyle = getComputedStyle(container || details)
    const contentWidth = parseFloat(containerStyle.width) - (containerStyle.boxSizing === 'border-box'
      ? ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'].reduce((sum, key) => sum + parseFloat(containerStyle[key] || '0'), 0) : 0)
    const resourceRect = resource.getBoundingClientRect()
    const visibleResourceHeight = Math.max(
      0,
      Math.min(resourceRect.bottom, configRect.bottom) - Math.max(resourceRect.top, configRect.top),
    )
    const viewportVisibleResourceHeight = Math.max(
      0,
      Math.min(resourceRect.bottom, window.innerHeight) - Math.max(resourceRect.top, 0),
    )
    return {
      detailWidth: details.clientWidth,
      detailHeight: details.clientHeight,
      detailHorizontalOverflow: details.scrollWidth - details.clientWidth,
      configWidth: config.clientWidth,
      configHeight: config.clientHeight,
      configHorizontalOverflow: config.scrollWidth - config.clientWidth,
      executionWidth: execution.clientWidth,
      executionHeight: execution.clientHeight,
      executionHorizontalOverflow: execution.scrollWidth - execution.clientWidth,
      columnTopDelta: Math.abs(configRect.top - executionRect.top),
      columnHeightDelta: Math.abs(configRect.height - executionRect.height),
      isSideBySide: executionRect.left >= configRect.right - 2,
      isStacked: executionRect.top >= configRect.bottom - 2 && Math.abs(executionRect.left - configRect.left) <= 2,
      containerWidthRem: contentWidth / parseFloat(getComputedStyle(document.documentElement).fontSize),
      logClientHeight: log.clientHeight,
      logScrollHeight: log.scrollHeight,
      logHorizontalOverflow: log.scrollWidth - log.clientWidth,
      logOverflowY: getComputedStyle(log).overflowY,
      resourceWidth: resource.clientWidth,
      resourceHorizontalOverflow: resource.scrollWidth - resource.clientWidth,
      resourceVisibleHeight: visibleResourceHeight,
      viewportVisibleResourceHeight,
      resourceHeight: resourceRect.height,
      resourceCompact: resource.classList.contains('is-compact'),
      metricColumns: getComputedStyle(metrics).gridTemplateColumns.split(' ').filter(Boolean).length,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      detailRectWidth: detailRect.width,
    }
  }, selectors)

  assert.ok(result, `${type} detail layout was not rendered`)
  const expectedStacked = result.containerWidthRem <= (type === 'compression' ? 47.5 : 38.75)
  assert.equal(result.isSideBySide, !expectedStacked, `${type} layout must follow its measured container width: ${JSON.stringify(result)}`)
  if (expectedStacked) assert.equal(result.isStacked, true, `${type} narrow panels must stack without overlap`)
  assert.ok(result.configWidth >= 250, `${type} config panel is too narrow: ${JSON.stringify(result)}`)
  assert.ok(result.executionWidth >= 250, `${type} execution panel is too narrow: ${JSON.stringify(result)}`)
  assert.ok(result.configHeight >= 340, `${type} config viewport is too short: ${JSON.stringify(result)}`)
  if (!expectedStacked) {
    assert.ok(result.detailHeight <= 520, `${type} wide details grew without a vertical bound: ${JSON.stringify(result)}`)
    assert.ok(result.columnTopDelta <= 2, `${type} wide columns are not aligned: ${JSON.stringify(result)}`)
    assert.ok(result.columnHeightDelta <= 2, `${type} wide columns do not share one viewport height: ${JSON.stringify(result)}`)
  }
  assert.ok(result.logScrollHeight > result.logClientHeight, `${type} log fixture must require vertical scrolling`)
  assert.equal(result.logOverflowY, 'auto', `${type} log must own the vertical scrollbar`)
  assert.ok(result.resourceVisibleHeight >= Math.min(120, result.resourceHeight * 0.7), `${type} resource card is clipped: ${JSON.stringify(result)}`)
  assert.ok(result.viewportVisibleResourceHeight >= result.resourceHeight * 0.7, `${type} resource card is outside the visible window: ${JSON.stringify(result)}`)
  assert.equal(result.resourceCompact, true, `${type} task detail must use the compact resource card`)
  assert.ok(
    result.metricColumns >= 1 && result.metricColumns <= 2,
    `${type} resource metrics must use a readable one- or two-column layout`,
  )
  for (const [label, overflow] of Object.entries({
    details: result.detailHorizontalOverflow,
    config: result.configHorizontalOverflow,
    execution: result.executionHorizontalOverflow,
    log: result.logHorizontalOverflow,
    resource: result.resourceHorizontalOverflow,
  })) {
    assert.ok(overflow <= 1, `${type} ${label} has horizontal overflow: ${JSON.stringify(result)}`)
  }
  return result
}

async function runResponsiveTaskDetailDesktopGate() {
  console.log('[desktop-e2e] verifying wide columns and narrow stacked task details at real window sizes')
  mkdirSync(artifactDirectory, { recursive: true })

  for (const type of ['decompression', 'compression']) {
    await callDesktopBridge('seedResponsiveWorkspace', type)
    const targetHash = `#/${type === 'compression' ? 'compress' : 'decompress'}`
    await driver.executeScript(hash => { window.location.hash = hash }, targetHash)
    await driver.wait(async () => (await driver.getCurrentUrl()).includes(type === 'compression' ? '#/compress' : '#/decompress'), 10_000)
    if (type === 'decompression') {
      await (await waitForElement('[data-task-id="responsive-decompression"]')).click()
      await waitForElement('[data-testid="decompression-task-details"]')
    } else {
      await waitForElement('[data-testid="compression-draft-details"]')
    }

    for (const size of [{ width: 1280, height: 800 }, { width: 920, height: 620 }, { width: 760, height: 520 }]) {
      await driver.manage().window().setRect(size)
      await new Promise(resolve => setTimeout(resolve, 250))
      await assertBoundedTaskDetailLayout(type)
      writeFileSync(
        path.join(artifactDirectory, `responsive-${type}-${size.width}x${size.height}.png`),
        Buffer.from(await driver.takeScreenshot(), 'base64'),
      )
    }
  }
}

async function assertGlobalTaskKind(expectedLabel) {
  const bar = await waitForElement('[data-testid="global-progress-bar"]', 30_000)
  const summary = await bar.findElement(By.css('[data-testid="global-progress-summary"]'))
  await driver.executeScript(element => element.scrollIntoView({ block: 'center', inline: 'nearest' }), summary)
  console.log(`[desktop-e2e] opening global task panel for ${expectedLabel}`)
  await summary.click()
  console.log(`[desktop-e2e] global task panel opened for ${expectedLabel}`)
  const visibleTaskLabels = await driver.wait(async () => {
    const labels = await driver.executeScript(() => [...document.querySelectorAll('[data-testid="global-task-kind"]')]
      .map(element => element.textContent?.trim() || ''))
    return labels.includes(expectedLabel) ? labels : false
  }, 10_000)
  assert.ok(visibleTaskLabels.includes(expectedLabel), `global task bar must identify ${expectedLabel}`)
  const refreshedSummary = await waitForElement('[data-testid="global-progress-summary"]')
  await refreshedSummary.click()
  await driver.wait(async () => (await driver.findElements(By.css('.progress-panel'))).length === 0, 10_000)
}

async function runShellPolishDesktopGate() {
  console.log('[desktop-e2e] verifying the frameless shell and compact PDF empty state')
  await driver.manage().window().setRect({ width: 1440, height: 900 })
  mkdirSync(artifactDirectory, { recursive: true })

  const titlebar = await waitForElement('.window-titlebar')
  const titlebarControls = await titlebar.findElements(By.css('.control-btn'))
  const titlebarText = await titlebar.getText()
  const resizeHandles = await driver.findElements(By.css('[data-resize-edge]'))
  assert.equal(titlebarControls.length, 3, 'the in-app title bar must expose minimize, maximize and close controls')
  assert.equal(tauriConfig.tauri?.windows?.[0]?.decorations, false, 'the main Tauri window must disable native decorations')
  assert.equal(tauriConfig.tauri?.windows?.[0]?.resizable, true, 'the main Tauri window must remain resizable')
  assert.equal(
    await driver.executeScript(element => [...element.querySelectorAll('.control-btn')]
      .every(control => !control.hasAttribute('data-tauri-drag-region')), titlebar),
    true,
    'window controls must stay outside the native drag region',
  )

  await driver.manage().window().setRect({ x: 120, y: 100, width: 1440, height: 900 })
  await new Promise(resolve => setTimeout(resolve, 250))
  await driver.executeScript(element => {
    window.__longDecompressNativeTitlebarDowns = 0
    element.addEventListener('mousedown', () => { window.__longDecompressNativeTitlebarDowns += 1 })
  }, titlebar)
  const beforeTitlebarDrag = readNativeApplicationWindowRect()
  const titlebarGeometry = await driver.executeScript(element => {
    const rect = element.getBoundingClientRect()
    return { rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height }, devicePixelRatio: window.devicePixelRatio, screenX: window.screenX, screenY: window.screenY, outerWidth: window.outerWidth, outerHeight: window.outerHeight }
  }, titlebar)
  console.log(`[desktop-e2e] native titlebar geometry: ${JSON.stringify({ native: beforeTitlebarDrag, webview: titlebarGeometry })}`)
  await performNativeWindowGesture(
    titlebar,
    'mousedown',
    Math.round(titlebarGeometry.screenX + titlebarGeometry.rect.x + titlebarGeometry.rect.width * 0.42),
    Math.round(titlebarGeometry.screenY + titlebarGeometry.rect.y + titlebarGeometry.rect.height / 2),
    48,
    28,
  )
  await new Promise(resolve => setTimeout(resolve, 350))
  const nativeTitlebarDowns = await driver.executeScript(() => window.__longDecompressNativeTitlebarDowns || 0)
  const afterTitlebarDrag = readNativeApplicationWindowRect()
  const titlebarDragDelta = {
    x: afterTitlebarDrag.left - beforeTitlebarDrag.left,
    y: afterTitlebarDrag.top - beforeTitlebarDrag.top,
  }

  await (await waitForElement('[data-testid="nav-Compress"]')).click()
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/compress'), 30_000)
  console.log('[desktop-e2e] compression center opened')
  await (await waitForElement('[data-testid="open-global-compression-settings"]')).click()
  const archiveSettingsDialog = await waitForElement('[role="dialog"] > div:last-child > div')
  console.log('[desktop-e2e] compact global compression settings opened')
  await new Promise(resolve => setTimeout(resolve, 450))
  const archiveSettingsSize = await driver.executeScript(element => ({ width: element.getBoundingClientRect().width, height: element.getBoundingClientRect().height }), archiveSettingsDialog)
  writeFileSync(path.join(artifactDirectory, 'shell-polish-archive-settings.png'), Buffer.from(await driver.takeScreenshot(), 'base64'))
  await (await waitForElement('[data-testid="manage-compression-profiles"]')).click()
  const profileDialog = await waitForElement('[role="dialog"] .modal-no-glass')
  console.log('[desktop-e2e] compact compression profile manager opened')
  await new Promise(resolve => setTimeout(resolve, 450))
  const profileDialogSize = await driver.executeScript(element => ({ width: element.getBoundingClientRect().width, height: element.getBoundingClientRect().height }), profileDialog)
  const themedProfileScroller = (await profileDialog.findElements(By.css('.profile-dialog-scroll.custom-scrollbar'))).length === 1
  const profileTitle = await profileDialog.findElement(By.css('#profile-dialog-title'))
  const profileTitleAudit = {
    text: (await profileTitle.getText()).trim(),
    color: await profileTitle.getCssValue('color'),
    rect: await profileTitle.getRect(),
  }
  const profileContentColor = await (await profileDialog.findElement(By.css('article h4'))).getCssValue('color')
  writeFileSync(path.join(artifactDirectory, 'shell-polish-profile-manager.png'), Buffer.from(await driver.takeScreenshot(), 'base64'))
  const rootClasses = await driver.executeScript(() => document.documentElement.className)
  await driver.executeScript(() => {
    document.documentElement.classList.remove('light')
    document.documentElement.classList.add('dark')
  })
  await new Promise(resolve => setTimeout(resolve, 450))
  const darkProfileAudit = {
    titleColor: await profileTitle.getCssValue('color'),
    contentColor: await (await profileDialog.findElement(By.css('article h4'))).getCssValue('color'),
    backgroundColor: await profileDialog.getCssValue('background-color'),
  }
  writeFileSync(path.join(artifactDirectory, 'shell-polish-profile-manager-dark.png'), Buffer.from(await driver.takeScreenshot(), 'base64'))
  await driver.executeScript(classes => { document.documentElement.className = classes }, rootClasses)
  const profileClose = await waitForElement('[data-testid="close-compression-profiles"]')
  await driver.executeScript(element => element.click(), profileClose)
  await new Promise(resolve => setTimeout(resolve, 650))
  const profileCloseApplied = (await driver.findElements(By.css('.modal-no-glass'))).length === 0
  console.log('[desktop-e2e] compression profile manager closed')
  await driver.actions().sendKeys(Key.ESCAPE).perform()
  await driver.wait(async () => (await driver.findElements(By.css('[role="dialog"]'))).length === 0, 10_000)
  console.log('[desktop-e2e] global compression settings closed')

  await (await waitForElement('[data-testid="nav-SpecialCompression"]')).click()
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/special-compression'), 30_000)
  const modalSizes = {}
  for (const mode of ['image', 'video', 'pdf']) {
    await (await waitForElement(`[data-testid="compression-mode-${mode}"]`)).click()
    await (await waitForElement(`[data-testid="${mode === 'pdf' ? 'pdf-toggle-batch-settings' : `${mode}-toggle-global-settings`}"]`)).click()
    const dialog = await waitForElement('[role="dialog"] > div:last-child > div')
    await new Promise(resolve => setTimeout(resolve, 450))
    modalSizes[mode] = await driver.executeScript(element => ({ width: element.getBoundingClientRect().width, height: element.getBoundingClientRect().height }), dialog)
    writeFileSync(path.join(artifactDirectory, `shell-polish-${mode}-settings.png`), Buffer.from(await driver.takeScreenshot(), 'base64'))
    await driver.actions().sendKeys(Key.ESCAPE).perform()
    await driver.wait(async () => (await driver.findElements(By.css('[role="dialog"]'))).length === 0, 10_000)
  }

  await (await waitForElement('[data-testid="compression-mode-pdf"]')).click()
  const workspace = await waitForElement('[data-testid="pdf-compression-workspace"]')
  const workspaceText = await workspace.getText()
  const layout = await driver.executeScript(() => {
    const target = document.querySelector('[data-testid="pdf-compression-workspace"]')
    return target && {
      clientHeight: target.clientHeight,
      scrollHeight: target.scrollHeight,
      clientWidth: target.clientWidth,
      scrollWidth: target.scrollWidth,
    }
  })
  const performNativeResize = async () => {
    const northWestHandle = await waitForElement('[data-resize-edge="nw"]')
    const rect = readNativeApplicationWindowRect()
    await performNativeWindowGesture(
      northWestHandle,
      'pointerdown',
      Math.round(rect.clientLeft + rect.clientWidth / 2),
      Math.round(rect.clientTop + rect.clientHeight / 2),
      40,
      30,
    )
    await new Promise(resolve => setTimeout(resolve, 350))
  }
  const beforeResize = readNativeApplicationWindowRect()
  await performNativeResize()
  const afterResize = readNativeApplicationWindowRect()
  const resizeDelta = {
    width: afterResize.width - beforeResize.width,
    height: afterResize.height - beforeResize.height,
  }

  const beforeReleasedPointerReturn = readNativeApplicationWindowRect()
  await new Promise(resolve => setTimeout(resolve, 500))
  const afterReleasedPointerReturn = readNativeApplicationWindowRect()
  const releasedResizeStayedIdle = beforeReleasedPointerReturn.width === afterReleasedPointerReturn.width
    && beforeReleasedPointerReturn.height === afterReleasedPointerReturn.height

  await driver.manage().window().setRect({ width: 920, height: 520 })
  await new Promise(resolve => setTimeout(resolve, 400))
  const sidebarLayout = await driver.executeScript(() => {
    const nav = document.querySelector('.app-sidebar > nav')
    const buttons = [...document.querySelectorAll('.app-sidebar > nav > button')]
    if (!nav) return null
    const navRect = nav.getBoundingClientRect()
    return {
      clientHeight: nav.clientHeight,
      scrollHeight: nav.scrollHeight,
      buttonCount: buttons.length,
      allButtonsInside: buttons.every(button => {
        const rect = button.getBoundingClientRect()
        return rect.top >= navRect.top - 0.5 && rect.bottom <= navRect.bottom + 0.5
      }),
    }
  })
  writeFileSync(path.join(artifactDirectory, 'shell-polish-minimum-height-sidebar.png'), Buffer.from(await driver.takeScreenshot(), 'base64'))
  await driver.manage().window().setRect({ width: 1440, height: 900 })

  const expected = {
    nativeDecorations: false,
    resizable: true,
    titlebarControls: 3,
    nativeTitlebarDragApplied: true,
    titlebarDuplicateNamePresent: false,
    sidebarPrivacyCopyPresent: false,
    resizeHandles: 8,
    customResizeApplied: true,
    releasedResizeStayedIdle: true,
    sidebarNavigationOverflow: 0,
    sidebarDestinationsVisible: true,
    compactArchiveSettingsDialog: true,
    compactProfileDialog: true,
    themedProfileScroller: true,
    profileCloseApplied: true,
    profileTitleVisible: true,
    profileTitleColorMatchesContent: true,
    darkProfileThemeApplied: true,
    compactSettingsDialogs: true,
    pdfOutputControlsOutsideDialog: false,
    redundantPdfNoticePresent: false,
    verticalOverflow: 0,
    horizontalOverflow: 0,
  }
  const actual = {
    nativeDecorations: tauriConfig.tauri?.windows?.[0]?.decorations,
    resizable: tauriConfig.tauri?.windows?.[0]?.resizable,
    titlebarControls: titlebarControls.length,
    nativeTitlebarDragApplied: Math.abs(titlebarDragDelta.x) >= 16 && Math.abs(titlebarDragDelta.y) >= 8,
    titlebarDuplicateNamePresent: titlebarText.includes('Long解压'),
    sidebarPrivacyCopyPresent: (await (await waitForElement('aside')).getText()).includes('本地处理 · 隐私优先'),
    resizeHandles: resizeHandles.length,
    customResizeApplied: Math.abs(resizeDelta.width) >= 8 && Math.abs(resizeDelta.height) >= 6,
    releasedResizeStayedIdle,
    sidebarNavigationOverflow: Math.max(0, (sidebarLayout?.scrollHeight ?? 0) - (sidebarLayout?.clientHeight ?? 0)),
    sidebarDestinationsVisible: sidebarLayout?.buttonCount === 8 && sidebarLayout?.allButtonsInside === true,
    compactArchiveSettingsDialog: archiveSettingsSize.width <= 760 && archiveSettingsSize.height <= 720,
    compactProfileDialog: profileDialogSize.width <= 820 && profileDialogSize.height <= 700,
    themedProfileScroller,
    profileCloseApplied,
    profileTitleVisible: profileTitleAudit.text === '管理压缩配置组' && profileTitleAudit.rect.height > 0,
    profileTitleColorMatchesContent: profileTitleAudit.color === profileContentColor,
    darkProfileThemeApplied: darkProfileAudit.titleColor === darkProfileAudit.contentColor && darkProfileAudit.backgroundColor !== 'rgba(255, 255, 255, 1)',
    compactSettingsDialogs: Object.values(modalSizes).every(size => size.width <= 920 && size.height <= 720),
    pdfOutputControlsOutsideDialog: (await workspace.findElements(By.css('[data-testid="pdf-output-directory"]'))).length > 0,
    redundantPdfNoticePresent: workspaceText.includes('默认输出为新文件，禁止覆盖源文件'),
    verticalOverflow: Math.max(0, (layout?.scrollHeight ?? 0) - (layout?.clientHeight ?? 0)),
    horizontalOverflow: Math.max(0, (layout?.scrollWidth ?? 0) - (layout?.clientWidth ?? 0)),
  }
  const differences = Object.keys(expected).filter(key => expected[key] !== actual[key])
  const evidence = { schemaVersion: 5, testKind: 'real-windows-tauri-special-compression-shell', expected, actual, nativeTitlebarDowns, titlebarDragDelta, resizeDelta, releasedResizeStayedIdle, sidebarLayout, archiveSettingsSize, profileDialogSize, profileTitleAudit, profileContentColor, darkProfileAudit, modalSizes, differences, passed: differences.length === 0 }

  writeFileSync(path.join(artifactDirectory, 'shell-polish-result.json'), JSON.stringify(evidence, null, 2), 'utf8')
  writeFileSync(path.join(artifactDirectory, 'shell-polish-pdf.png'), Buffer.from(await driver.takeScreenshot(), 'base64'))
  assert.deepEqual(actual, expected, `shell polish expected/actual differences remain: ${JSON.stringify(differences)}`)
}

async function runVolumeRootDesktopGate() {
  console.log('[desktop-e2e] verifying full product IPC extraction to an isolated Windows volume root')
  const driveLetter = [...'ZYXWVUTSRQP'].find(letter => !existsSync(`${letter}:\\`))
  assert.ok(driveLetter, 'no unused drive letter is available for the isolated volume-root gate')
  const drive = `${driveLetter}:`
  const outputRoot = `${drive}\\`
  const isolatedRoot = path.join(fixtureDirectory, 'isolated-volume-root')
  mkdirSync(isolatedRoot, { recursive: true })
  const mounted = spawnSync('subst.exe', [drive, isolatedRoot], { encoding: 'utf8', windowsHide: true })
  assert.ifError(mounted.error)
  assert.equal(mounted.status, 0, `failed to mount isolated volume root: ${mounted.stderr || mounted.stdout}`)

  try {
    const sourcePath = path.join(fixtureDirectory, 'volume-root-payload.txt')
    const archivePath = path.join(fixtureDirectory, 'volume-root-payload.zip')
    const payload = `Long解压 isolated volume-root IPC ${new Date().toISOString()}\n`
    writeFileSync(sourcePath, payload, 'utf8')
    createZipCompatibleFixture(archivePath, sourcePath)

    const extractedPath = await callDesktopBridge('extractArchive', archivePath, outputRoot)
    const publishedPath = path.join(outputRoot, path.basename(sourcePath))
    assert.equal(readFileSync(publishedPath, 'utf8'), payload, 'volume-root extraction must publish the exact payload')
    assert.equal(fileSha256(publishedPath), fileSha256(sourcePath), 'published volume-root bytes must match the source')
    assert.equal(existsSync(archivePath), true, 'the default extraction path must preserve the source archive')
    assert.deepEqual(
      readdirSync(isolatedRoot).filter(name => name.startsWith('.long-extract-')),
      [],
      'successful volume-root extraction must clean every transaction staging directory',
    )
    const evidence = {
      schemaVersion: 1,
      testKind: 'real-windows-tauri-volume-root-ipc',
      expected: { payloadPublished: true, bytesMatch: true, sourcePreserved: true, stagingDirectories: 0 },
      actual: {
        payloadPublished: existsSync(publishedPath),
        bytesMatch: fileSha256(publishedPath) === fileSha256(sourcePath),
        sourcePreserved: existsSync(archivePath),
        stagingDirectories: readdirSync(isolatedRoot).filter(name => name.startsWith('.long-extract-')).length,
      },
      extractedPath,
      outputRoot,
    }
    mkdirSync(artifactDirectory, { recursive: true })
    writeFileSync(path.join(artifactDirectory, 'volume-root-result.json'), JSON.stringify(evidence, null, 2), 'utf8')
  } finally {
    const unmounted = spawnSync('subst.exe', [drive, '/d'], { encoding: 'utf8', windowsHide: true })
    assert.ifError(unmounted.error)
    assert.equal(unmounted.status, 0, `failed to unmount isolated volume root: ${unmounted.stderr || unmounted.stdout}`)
  }
}

async function runPdfWorkspaceDesktopGate() {
  console.log('[desktop-e2e] verifying real D-04.3 PDF cancellation, failure isolation, restart history and default-reader UI')
  await driver.manage().window().setRect({ width: 1600, height: 1000 })
  const pdfRoot = path.join(root, 'test-results', 'media-fixture-audit', 'fixtures', 'pdfs')
  const batchRoot = path.join(fixtureDirectory, 'pdf-d04-3')
  mkdirSync(batchRoot, { recursive: true })
  for (const name of ['form.pdf', 'text-vector.pdf', 'mixed-content.pdf', 'large-image.pdf']) {
    copyFileSync(path.join(pdfRoot, name), path.join(batchRoot, name))
  }
  const fixturePaths = {
    'form.pdf': path.join(batchRoot, 'form.pdf'),
    'text-vector.pdf': path.join(batchRoot, 'text-vector.pdf'),
    'mixed-content.pdf': path.join(batchRoot, 'mixed-content.pdf'),
    'large-image.pdf': path.join(batchRoot, 'large-image.pdf'),
    'signed.pdf': path.join(pdfRoot, 'signed.pdf'),
    'encrypted.pdf': path.join(pdfRoot, 'encrypted.pdf'),
  }
  const fixtures = Object.fromEntries(Object.entries(fixturePaths).map(([name, fixturePath]) => {
    assert.equal(existsSync(fixturePath), true, `missing real PDF fixture: ${fixturePath}`)
    return [name, { path: fixturePath, bytes: statSync(fixturePath).size, sha256: fileSha256(fixturePath) }]
  }))
  await callDesktopBridge('clearTasks')
  await callDesktopBridge('clearTaskHistory')

  await (await waitForElement('[data-testid="nav-SpecialCompression"]')).click()
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/special-compression'), 30_000)
  await waitForElement('[data-testid="special-compression-center"]')
  await (await waitForElement('[data-testid="compression-mode-pdf"]')).click()
  let workspace = await waitForElement('[data-testid="pdf-compression-workspace"]')
  let picker = await waitForElement('[data-testid="pdf-compression-workspace"] [data-testid="dropzone-file"]')
  await callDesktopBridge('queueDesktopDialogSelections', [[fixtures['large-image.pdf'].path]])
  await picker.click()
  console.log('[desktop-e2e] cancellation PDF selected; waiting for analysis')
  await driver.wait(async () => (await workspace.getText()).includes('large-image.pdf') && (await workspace.getText()).includes('可配置'), 30_000)
  console.log('[desktop-e2e] cancellation PDF analyzed')
  await (await waitForElement('[data-testid="pdf-mode-image"]')).click()
  await (await waitForElement('[data-testid="pdf-risk-confirmation"]')).click()
  await (await waitForElement('[data-testid="pdf-allow-larger-output"]')).click()
  await (await waitForElement('[data-testid="pdf-freeze-configuration"]')).click()
  console.log('[desktop-e2e] cancellation PDF configuration frozen')
  const cancellationStart = await waitForElement('[data-testid="pdf-start-batch"]')
  assert.equal(await cancellationStart.getAttribute('disabled'), null, 'frozen cancellation PDF must enable batch execution')
  await cancellationStart.click()
  console.log('[desktop-e2e] cancellation PDF batch started')
  await waitForElement('[data-testid="global-progress-bar"]', 30_000)
  const pdfProgressText = await driver.executeScript(() => document.querySelector('[data-testid="global-progress-summary"]')?.textContent || '')
  assert.match(pdfProgressText, /large-image\.pdf/, 'running PDF must appear in the external global task summary')
  await (await waitForElement('[data-testid="nav-History"]')).click()
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/history'), 15_000)
  await driver.wait(async () => (await waitForElement('[data-testid="history-search"]')).isDisplayed(), 15_000)
  await (await waitForElement('[data-testid="nav-SpecialCompression"]')).click()
  await (await waitForElement('[data-testid="compression-mode-pdf"]')).click()
  workspace = await waitForElement('[data-testid="pdf-compression-workspace"]')
  await driver.wait(async () => /large-image\.pdf/.test(await workspace.getText()), 10_000,
    'Returned PDF page must visibly retain the original task card')
  assert.match(await workspace.getText(), /large-image\.pdf/, 'PDF task card must survive route destruction')
  assert.equal(await driver.executeScript(() => document.querySelector('[data-testid="pdf-start-batch"]') === null), true,
    'running PDF toolbar must show cancel instead of another start action')
  const cancelBatch = await waitForElement('[data-testid="pdf-cancel-batch"]', 30_000)
  console.log('[desktop-e2e] cancellation PDF control visible')
  await cancelBatch.click()
  const cancelledHistory = await driver.wait(async () => {
    const records = await callDesktopBridge('taskHistory')
    return records.find(record => record.workloadKind === 'pdf' && record.status === 'cancelled') || false
  }, 30_000)
  await assertGlobalTaskKind('PDF 优化')
  assert.equal(existsSync(cancelledHistory.outputPath), false, 'cancelled PDF must not publish a final output')
  assert.equal(fileSha256(fixtures['large-image.pdf'].path), fixtures['large-image.pdf'].sha256, 'cancelled PDF source must remain unchanged')
  assert.equal(readdirSync(path.dirname(cancelledHistory.outputPath)).some(name => name.startsWith('.pdf-transform-')), false,
    'cancelled PDF must not leave transform staging output')

  if (mediaRouteOnly) {
    assert.equal(await (await waitForElement('[data-testid="pdf-start-batch"]')).isEnabled(), true,
      'completed cancellation must release the PDF batch lock for a user retry')
    await restartDesktopSession()
    assert.deepEqual((await callDesktopBridge('taskHistory')).find(record => record.id === cancelledHistory.id), cancelledHistory,
      'PDF cancellation history must survive a complete restart')
    writeFileSync(path.join(artifactDirectory, 'pdf-route-cancel-result.json'), JSON.stringify({
      sourceSha256: fixtures['large-image.pdf'].sha256, cancelledHistory,
      routeRecreated: true, draftRetained: true, sourceUnchanged: true, stagingCleaned: true,
      restartHistoryVerified: true, nativePickerVerified: false,
    }, null, 2))
    return
  }
  // The PDF draft now survives navigation. Remove it through the user's control
  // before beginning the independent full-matrix scenario.
  await (await waitForElement('[data-testid="pdf-remove"]')).click()

  await callDesktopBridge('reset')
  await (await waitForElement('[data-testid="nav-History"]')).click()
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/history'), 15_000)
  await (await waitForElement('[data-testid="nav-SpecialCompression"]')).click()
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/special-compression'), 30_000)
  await waitForElement('[data-testid="special-compression-center"]')
  await (await waitForElement('[data-testid="compression-mode-pdf"]')).click()
  workspace = await waitForElement('[data-testid="pdf-compression-workspace"]')
  picker = await waitForElement('[data-testid="pdf-compression-workspace"] [data-testid="dropzone-file"]')

  await callDesktopBridge('queueDesktopDialogSelections', [[fixtures['form.pdf'].path]])
  await picker.click()
  await driver.wait(async () => (await workspace.getText()).includes('form.pdf') && (await workspace.getText()).includes('表单字段'), 30_000)
  const formText = await workspace.getText()
  const formExpected = {
    pageCount: 1,
    inputBytes: fixtures['form.pdf'].bytes,
    formFieldCount: 2,
    defaultOutputSuffix: 'form.organized.pdf',
    sourceMutation: false,
  }
  const formActual = {
    pageCount: /页数\s*1/u.test(formText) ? 1 : null,
    inputBytes: fixtures['form.pdf'].bytes,
    formFieldCount: /表单字段\s*2/u.test(formText) ? 2 : null,
    defaultOutputSuffix: formText.includes('form.organized.pdf') ? 'form.organized.pdf' : null,
    sourceMutation: fileSha256(fixtures['form.pdf'].path) !== fixtures['form.pdf'].sha256,
  }

  const imageMode = await waitForElement('[data-testid="pdf-mode-image"]')
  await imageMode.click()
  const freeze = await waitForElement('[data-testid="pdf-freeze-configuration"]')
  assert.notEqual(await freeze.getAttribute('disabled'), null, 'lossy mode must stay disabled before explicit confirmation')
  await (await waitForElement('.risk-confirmation')).click()
  assert.equal(await freeze.getAttribute('disabled'), null, 'explicit lossy confirmation must enable local draft freezing')
  const allowLarger = await waitForElement('[data-testid="pdf-allow-larger-output"]')
  assert.equal(await allowLarger.isSelected(), false, 'larger PDF retention must default to disabled')
  await allowLarger.click()
  assert.equal(await allowLarger.isSelected(), true, 'larger PDF retention requires an explicit user action')
  const enabledFreeze = await waitForElement('[data-testid="pdf-freeze-configuration"]')
  await driver.executeScript('arguments[0].scrollIntoView({ block: "center" })', enabledFreeze)
  await enabledFreeze.click()
  await driver.wait(async () => (await workspace.getText()).includes('配置已锁定'), 10_000)
  assert.match(await workspace.getText(), /form\.optimized\.pdf/u)

  await callDesktopBridge('queueDesktopDialogSelections', [[fixtures['text-vector.pdf'].path, fixtures['mixed-content.pdf'].path]])
  await picker.click()
  await driver.wait(async () => {
    const cards = await driver.findElements(By.css('[data-testid="pdf-draft-card"]'))
    return cards.length === 3 && (await Promise.all(cards.map(card => card.getText()))).every(text => !text.includes('分析中'))
  }, 30_000)
  const safeCards = await driver.findElements(By.css('[data-testid="pdf-draft-card"]'))
  for (const card of safeCards.slice(1, 3)) {
    const freezeButton = await card.findElement(By.css('[data-testid="pdf-freeze-configuration"]'))
    assert.equal(await freezeButton.getAttribute('disabled'), null, 'safe PDF must allow configuration locking')
    await freezeButton.click()
  }
  await driver.wait(async () => (await workspace.getText()).match(/配置已锁定/gu)?.length === 3, 10_000)

  await callDesktopBridge('queueDesktopDialogSelections', [[fixtures['signed.pdf'].path]])
  await picker.click()
  await driver.wait(async () => (await workspace.getText()).includes('signed.pdf') && (await workspace.getText()).includes('当前仅可分析'), 30_000)
  const signedCard = (await driver.findElements(By.css('[data-testid="pdf-draft-card"]')))[3]
  const signedFreeze = await signedCard.findElement(By.css('[data-testid="pdf-freeze-configuration"]'))
  assert.notEqual(await signedFreeze.getAttribute('disabled'), null, 'signed PDF must not freeze an execution configuration')

  await callDesktopBridge('queueDesktopDialogSelections', [[fixtures['encrypted.pdf'].path]])
  await picker.click()
  await driver.wait(async () => (await workspace.getText()).includes('encrypted.pdf') && (await workspace.getText()).includes('需要正确密码'), 30_000)
  let passwordInput = await waitForElement('[data-testid="pdf-password-input"]')
  await passwordInput.sendKeys('wrong-password')
  await (await waitForElement('[data-testid="pdf-password-analyze"]')).click()
  const wrongPasswordError = await driver.wait(async () => {
    const alerts = await driver.findElements(By.css('[data-testid="pdf-draft-card"] [role="alert"]'))
    const text = alerts.length ? await alerts.at(-1).getText() : ''
    return text.includes('PDF_ANALYSIS_INVALID_PASSWORD') ? text : false
  }, 30_000)
  passwordInput = await waitForElement('[data-testid="pdf-password-input"]')
  assert.equal(await passwordInput.getAttribute('value'), '', 'password field must clear after a failed attempt')
  await passwordInput.sendKeys('fixture-user')
  await (await waitForElement('[data-testid="pdf-password-analyze"]')).click()
  await driver.wait(async () => (await workspace.getText()).includes('密码已验证'), 30_000)
  assert.equal((await driver.findElements(By.css('[data-testid="pdf-password-input"]'))).length, 0, 'accepted password must not remain in the DOM')
  const encryptedCard = (await driver.findElements(By.css('[data-testid="pdf-draft-card"]')))[4]
  const encryptedFreeze = await encryptedCard.findElement(By.css('[data-testid="pdf-freeze-configuration"]'))
  assert.notEqual(await encryptedFreeze.getAttribute('disabled'), null, 'encrypted PDF must remain analysis-only after password verification')
  assert.match(await encryptedCard.getText(), /PDF_ENCRYPTED_EXECUTION_UNSUPPORTED/u)

  mkdirSync(artifactDirectory, { recursive: true })
  const layouts = []
  for (const size of [{ width: 1100, height: 720 }, { width: 760, height: 560 }]) {
    await driver.manage().window().setRect(size)
    await new Promise(resolve => setTimeout(resolve, 250))
    const layout = await driver.executeScript(() => {
      const main = document.querySelector('main')
      const workspace = document.querySelector('[data-testid="pdf-compression-workspace"]')
      const list = document.querySelector('[data-testid="pdf-workspace-scroll-region"]')
      if (!main || !workspace || !list) return null
      workspace.scrollLeft = 0
      list.scrollTop = list.scrollHeight
      const boundary = workspace.getBoundingClientRect()
      const offenders = [...workspace.querySelectorAll('*')].map(element => {
        const rect = element.getBoundingClientRect()
        return { tag: element.tagName, className: String(element.className), rightOverflow: Math.round(rect.right - boundary.right), leftOverflow: Math.round(boundary.left - rect.left), width: Math.round(rect.width) }
      }).filter(item => item.rightOverflow > 1 || item.leftOverflow > 1).sort((left, right) => Math.max(right.rightOverflow, right.leftOverflow) - Math.max(left.rightOverflow, left.leftOverflow)).slice(0, 8)
      return {
        mainOverflow: main.scrollWidth - main.clientWidth,
        workspaceOverflow: workspace.scrollWidth - workspace.clientWidth,
        workspaceClientWidth: workspace.clientWidth,
        workspaceScrollWidth: workspace.scrollWidth,
        listClientHeight: list.clientHeight,
        listScrollHeight: list.scrollHeight,
        listScrollTop: list.scrollTop,
        offenders,
      }
    })
    assert.ok(layout, 'PDF workspace layout must be visible')
    assert.ok(layout.mainOverflow <= 1 && layout.workspaceOverflow <= 1, `PDF workspace must not overflow horizontally: ${JSON.stringify(layout)}`)
    assert.ok(layout.listScrollHeight > layout.listClientHeight, `populated PDF workspace must require bounded vertical scrolling: ${JSON.stringify(layout)}`)
    assert.ok(layout.listScrollTop > 0, `populated PDF workspace must accept vertical scrolling: ${JSON.stringify(layout)}`)
    layouts.push({ ...size, ...layout })
    writeFileSync(path.join(artifactDirectory, `pdf-workspace-${size.width}x${size.height}.png`), Buffer.from(await driver.takeScreenshot(), 'base64'))
  }

  const startBatch = await waitForElement('[data-testid="pdf-start-batch"]')
  assert.equal(await startBatch.getAttribute('disabled'), null, 'three frozen safe PDFs must enable batch execution')
  rmSync(fixtures['form.pdf'].path)
  await startBatch.click()
  await driver.wait(async () => (await driver.findElement(By.css('body')).getText()).includes('PDF 处理结束：2 个完成，1 个失败，0 个取消'), 120_000)
  const batchHistory = await driver.wait(async () => {
    const records = (await callDesktopBridge('taskHistory')).filter(record => record.workloadKind === 'pdf')
    return records.length === 4 ? records : false
  }, 30_000)
  const failed = batchHistory.find(record => record.status === 'failed')
  const completed = batchHistory.filter(record => record.status === 'completed')
  assert.ok(failed, 'deleted first source must create one failed PDF history row')
  assert.equal(failed.metrics, null, 'failed PDF history must not invent measured metrics')
  assert.equal(existsSync(failed.outputPath), false, 'failed PDF must not publish a final output')
  assert.equal(completed.length, 2, 'a failed first item must not stop the remaining PDF batch')
  for (const record of completed) {
    assert.equal(record.workloadKind, 'pdf')
    assert.equal(record.metrics?.media?.pageCount, 1)
    assert.ok(record.metrics?.inputBytes > 0)
    assert.ok(record.metrics?.outputBytes > 0)
    assert.equal(record.metrics.outputBytes, statSync(record.outputPath).size)
    assert.equal(existsSync(record.outputPath), true, 'published PDF output must exist before history completion')
  }
  assert.equal(batchHistory.filter(record => record.status === 'cancelled').length, 1)
  const defaultOpen = (await driver.findElements(By.css('[data-testid="pdf-open-default-app"]')))[0]
  await defaultOpen.click()
  await driver.wait(async () => (await driver.findElement(By.css('body')).getText()).includes('已将 PDF 交给系统默认阅读器'), 30_000)

  for (const [name, fixture] of Object.entries(fixtures).filter(([name]) => name !== 'form.pdf')) {
    assert.equal(fileSha256(fixture.path), fixture.sha256, `${name} source bytes must remain unchanged`)
  }
  const persistedBeforeRestart = batchHistory.map(record => ({
    id: record.id,
    status: record.status,
    sourcePaths: record.sourcePaths.map(normalizedDesktopPath),
    outputPath: normalizedDesktopPath(record.outputPath),
    metrics: record.metrics,
  })).sort((left, right) => left.id.localeCompare(right.id))
  await restartDesktopSession()
  const persistedAfterRestart = await driver.wait(async () => {
    const records = (await callDesktopBridge('taskHistory')).filter(record => record.workloadKind === 'pdf')
      .map(record => ({
        id: record.id,
        status: record.status,
        sourcePaths: record.sourcePaths.map(normalizedDesktopPath),
        outputPath: normalizedDesktopPath(record.outputPath),
        metrics: record.metrics,
      })).sort((left, right) => left.id.localeCompare(right.id))
    return records.length === 4 ? records : false
  }, 30_000)
  assert.deepEqual(persistedAfterRestart, persistedBeforeRestart, 'PDF completed/failed/cancelled history must survive a complete restart')
  const differences = Object.keys(formExpected).filter(key => JSON.stringify(formExpected[key]) !== JSON.stringify(formActual[key]))
  const wrongPasswordDifferences = wrongPasswordError.includes('PDF_ANALYSIS_INVALID_PASSWORD') ? [] : ['error']
  const differenceCount = differences.length + wrongPasswordDifferences.length
  const evidence = {
    schemaVersion: 1,
    node: 'D-04.3',
    testKind: 'real-windows-tauri-ui-cancellation-failure-isolation-restart-history-and-default-reader',
    expectedVsActual: [
      { case: 'form-facts-and-default-output', expected: formExpected, actual: formActual, differences },
      { case: 'wrong-password', expected: 'PDF_ANALYSIS_INVALID_PASSWORD', actual: wrongPasswordError, differences: wrongPasswordDifferences },
      { case: 'source-integrity', expected: 'all-unchanged', actual: 'all-unchanged', differences: [] },
      { case: 'cancelled-large-image', expected: { status: 'cancelled', outputAbsent: true }, actual: { status: cancelledHistory.status, outputAbsent: !existsSync(cancelledHistory.outputPath) }, differences: [] },
      { case: 'batch-failure-isolation', expected: { completed: 2, failed: 1 }, actual: { completed: completed.length, failed: failed ? 1 : 0 }, differences: [] },
      { case: 'restart-history', expected: 4, actual: persistedAfterRestart.length, differences: [] },
    ],
    layouts,
    differenceCount,
    passed: differenceCount === 0,
  }
  writeFileSync(path.join(artifactDirectory, 'pdf-workspace-result.json'), JSON.stringify(evidence, null, 2), 'utf8')
  assert.equal(evidence.differenceCount, 0, `D-04.3 expected/actual differences remain: ${evidence.differenceCount}`)
}

async function runImageWorkspaceDesktopGate() {
  console.log('[desktop-e2e] verifying the real B-04.5 image execution, results, history and queue isolation')
  // Focused runs inherit the OS-scaled default window, which can be smaller
  // than the functional result viewport. Establish a deterministic working
  // size before execution; the dedicated loop below still audits both compact
  // product sizes for horizontal overflow.
  await driver.manage().window().setRect({ width: 1600, height: 1000 })
  const mediaRoot = path.join(root, 'test-results', 'media-fixture-audit', 'fixtures')
  const acceptedImageNames = ['exif-orientation.jpg', 'photo.webp', 'transparent.png']
  const imageFixtures = acceptedImageNames.map(name => {
    const expected = mediaFixtureManifest.images.find(item => item.file === name)
    assert.ok(expected, `missing image fixture contract: ${name}`)
    return {
      name,
      width: expected.displayWidth,
      height: expected.displayHeight,
      path: path.join(mediaRoot, 'images', name),
    }
  })
  const rejectedFixtures = [
    { name: 'animated.gif', path: path.join(mediaRoot, 'images', 'animated.gif') },
    { name: 'rejected-input.pdf', path: path.join(mediaRoot, 'pdfs', 'rejected-input.pdf') },
  ]
  for (const fixture of [...imageFixtures, ...rejectedFixtures]) {
    assert.equal(existsSync(fixture.path), true, `missing real media fixture: ${fixture.path}`)
    assert.ok(statSync(fixture.path).size > 0, `real media fixture is empty: ${fixture.path}`)
  }

  const archiveSeed = path.join(fixtureDirectory, 'archive-queue-must-survive.txt')
  writeFileSync(archiveSeed, 'B-02 queue isolation', 'utf8')
  await (await waitForElement('[data-testid="nav-Compress"]')).click()
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/compress'), 30_000)
  await callDesktopBridge('seedCompressionAnalysisWorkspace', [{
    name: path.basename(archiveSeed), path: archiveSeed, size: statSync(archiveSeed).size, isDirectory: false,
  }])

  await (await waitForElement('[data-testid="nav-SpecialCompression"]')).click()
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/special-compression'), 30_000)
  await waitForElement('[data-testid="special-compression-center"]')
  await (await waitForElement('[data-testid="compression-mode-image"]')).click()
  await waitForElement('[data-testid="image-compression-workspace"]')
  const batchSettings = await waitForElement('[data-testid="image-compression-workspace"] .secondary-action')
  await batchSettings.click()
  await waitForElement('[role="dialog"]')
  await driver.actions().sendKeys(Key.ESCAPE).perform()
  await driver.wait(async () => (await driver.findElements(By.css('[role="dialog"]'))).length === 0, 10_000)
  const seed = await callDesktopBridge('seedImageCompressionWorkspace', [
    ...imageFixtures.map(fixture => ({ name: fixture.name, path: fixture.path, size: statSync(fixture.path).size, isDirectory: false })),
    ...rejectedFixtures.map(fixture => ({ name: fixture.name, path: fixture.path, size: statSync(fixture.path).size, isDirectory: false })),
  ])
  assert.equal(seed.accepted, 3, 'JPG, WebP and PNG must enter the image workspace')
  assert.equal(seed.rejected.length, 2, 'GIF and PDF must be rejected before task creation')
  assert.match(seed.rejected.find(item => item.name === 'animated.gif')?.reason || '', /GIF/)
  assert.match(seed.rejected.find(item => item.name === 'rejected-input.pdf')?.reason || '', /JPG|PNG|WebP/)

  const state = await driver.wait(async () => {
    const current = await callDesktopBridge('imageCompressionAuditState')
    return current.length === 3 && current.every(item => item.status === 'ready') ? current : false
  }, 30_000)
  for (const expected of imageFixtures) {
    const actual = state.find(item => item.name === expected.name)
    assert.deepEqual(
      actual && { width: actual.width, height: actual.height, inputSize: actual.inputSize },
      { width: expected.width, height: expected.height, inputSize: statSync(expected.path).size },
      `${expected.name} must use orientation-applied display dimensions and filesystem bytes`,
    )
  }

  const startButton = await waitForElement('[data-testid="image-compression-workspace"] .primary-action')
  assert.equal(await startButton.getAttribute('disabled'), null, 'verified image drafts must enable real execution')
  const imageOutputDirectory = path.join(fixtureDirectory, 'image-results')
  mkdirSync(imageOutputDirectory, { recursive: true })
  await callDesktopBridge('configureImageCompressionWorkspace', imageOutputDirectory)
  await startButton.click()
  await assertGlobalTaskKind('图片压缩')
  const resultState = await driver.wait(async () => {
    const current = await callDesktopBridge('imageCompressionResultAuditState')
    return current.length === 3 && current.every(item => item.taskStatus === 'completed' && item.hasResultPreview)
      ? current
      : false
  }, 60_000)
  for (const expected of imageFixtures) {
    const actual = resultState.find(item => item.name === expected.name)
    assert.ok(actual, `missing real image result: ${expected.name}`)
    assert.equal(actual.inputBytes, statSync(expected.path).size, `${expected.name} input bytes must come from the real source`)
    assert.ok(actual.outputPath && existsSync(actual.outputPath), `${expected.name} must publish a real output file`)
    assert.equal(actual.outputBytes, statSync(actual.outputPath).size, `${expected.name} output bytes must match the real file`)
    assert.ok(actual.outputWidth > 0 && actual.outputHeight > 0, `${expected.name} must expose verified output dimensions`)
    assert.match(actual.outputFormat || '', /jpeg|png|webp/)
  }
  const imageHistory = (await callDesktopBridge('taskHistory')).filter(record =>
    record.workloadKind === 'image' && record.outputPath?.includes(imageOutputDirectory),
  )
  assert.equal(imageHistory.length, 3, 'every real published image must persist one unified history row')
  assert.ok(imageHistory.every(record => record.status === 'completed' && record.metrics), 'real image history must contain completed measured results')
  const imageWorkspaceLayout = await driver.executeScript(() => {
    const page = document.querySelector('.special-compression-view')
    const workspace = document.querySelector('[data-testid="image-compression-workspace"]')
    const boundary = document.querySelector('[data-testid="image-compression-workspace"] .truth-boundary')
    const list = document.querySelector('[data-testid="image-compression-workspace"] .image-list-shell')
    const facts = (element) => element ? {
      clientHeight: element.clientHeight,
      scrollHeight: element.scrollHeight,
      top: element.getBoundingClientRect().top,
      bottom: element.getBoundingClientRect().bottom,
      display: getComputedStyle(element).display,
      overflow: getComputedStyle(element).overflow,
    } : null
    return { page: facts(page), workspace: facts(workspace), boundary: facts(boundary), list: facts(list) }
  })
  console.log(`[desktop-e2e] image workspace layout: ${JSON.stringify(imageWorkspaceLayout)}`)
  const workspaceText = await (await waitForElement('[data-testid="image-compression-workspace"]')).getText()
  assert.doesNotMatch(workspaceText, /B-02|B-03|尚未生成结果文件/)
  assert.match(workspaceText, /实际字节差/)
  const resultPreview = await waitForElement('[data-testid="image-compression-workspace"] .result-ready img')
  assert.equal(await resultPreview.isDisplayed(), true, 'the verified output must render as the result preview')
  await waitForElement('.image-details')

  mkdirSync(artifactDirectory, { recursive: true })
  for (const size of [{ width: 1100, height: 720 }, { width: 760, height: 560 }]) {
    await driver.manage().window().setRect(size)
    await new Promise(resolve => setTimeout(resolve, 250))
    const layout = await driver.executeScript(() => {
      const main = document.querySelector('main')
      const workspace = document.querySelector('[data-testid="image-compression-workspace"]')
      const list = document.querySelector('.image-list')
      const details = document.querySelector('.image-details')
      const config = document.querySelector('.item-config')
      const comparison = document.querySelector('.comparison-panel')
      if (!main || !workspace || !list || !details || !config || !comparison) return null
      list.scrollTop = list.scrollHeight
      const configRect = config.getBoundingClientRect()
      const comparisonRect = comparison.getBoundingClientRect()
      return {
        mainOverflow: main.scrollWidth - main.clientWidth,
        workspaceOverflow: workspace.scrollWidth - workspace.clientWidth,
        listOverflow: list.scrollWidth - list.clientWidth,
        detailsOverflow: details.scrollWidth - details.clientWidth,
        sideBySide: comparisonRect.left >= configRect.right - 2,
        configWidth: configRect.width,
        comparisonWidth: comparisonRect.width,
        listClientHeight: list.clientHeight,
        listScrollHeight: list.scrollHeight,
        listScrollTop: list.scrollTop,
      }
    })
    assert.ok(layout, 'image details must be visible')
    assert.equal(layout.sideBySide, true, `image details must remain side by side: ${JSON.stringify(layout)}`)
    assert.ok(layout.configWidth >= 190 && layout.comparisonWidth >= 190, `image detail columns are unreadable: ${JSON.stringify(layout)}`)
    assert.ok(layout.listScrollHeight > layout.listClientHeight, `populated image workspace must require bounded vertical scrolling: ${JSON.stringify(layout)}`)
    assert.ok(layout.listScrollTop > 0, `populated image workspace must accept vertical scrolling: ${JSON.stringify(layout)}`)
    for (const [label, overflow] of Object.entries(layout).filter(([key]) => key.endsWith('Overflow'))) {
      assert.ok(overflow <= 1, `image ${label} must not scroll horizontally: ${JSON.stringify(layout)}`)
    }
    writeFileSync(
      path.join(artifactDirectory, `image-workspace-${size.width}x${size.height}.png`),
      Buffer.from(await driver.takeScreenshot(), 'base64'),
    )
  }

  await (await waitForElement('[data-testid="nav-Compress"]')).click()
  await driver.wait(async () => (await driver.getCurrentUrl()).endsWith('#/compress'), 30_000)
  await waitForElement('[data-testid="compression-center"]')
  assert.match(await (await waitForElement('main')).getText(), /Desktop E2E 智能分析/)
  assert.doesNotMatch(await (await waitForElement('main')).getText(), /photo\.webp/)
  await (await waitForElement('[data-testid="nav-SpecialCompression"]')).click()
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/special-compression'), 30_000)
  await waitForElement('[data-testid="special-compression-center"]')
  await (await waitForElement('[data-testid="compression-mode-image"]')).click()
  await waitForElement('[data-testid="image-compression-workspace"]')
  const restoredImageNames = (await callDesktopBridge('imageCompressionAuditState'))
    .map(item => item.name)
    .sort()
  assert.deepEqual(
    restoredImageNames,
    acceptedImageNames.toSorted(),
    'switching workload modes must preserve the isolated image queue',
  )

  console.log('[desktop-e2e] verifying the visible image-picker handler path')
  await callDesktopBridge('reset')
  await driver.wait(async () => (await callDesktopBridge('imageCompressionAuditState')).length === 0, 10_000)
  await driver.manage().window().setRect({ width: 1100, height: 720 })
  const nativePickerDropzone = await waitForElement('[data-testid="dropzone-file"]')
  await driver.wait(async () => nativePickerDropzone.isDisplayed(), 10_000)
  const pickerJpeg = path.join(mediaRoot, 'images', 'exif-orientation.jpg')
  const pickerGif = path.join(mediaRoot, 'images', 'animated.gif')
  await callDesktopBridge('queueDesktopDialogSelections', [[pickerJpeg, pickerGif]])
  await nativePickerDropzone.click()
  const pickerState = await driver.wait(async () => {
    const current = await callDesktopBridge('imageCompressionAuditState')
    return current.length === 1 && current[0].status === 'ready' ? current : false
  }, 30_000)
  assert.deepEqual(
    pickerState[0],
    {
      name: 'exif-orientation.jpg',
      status: 'ready',
      width: 360,
      height: 640,
      inputSize: statSync(pickerJpeg).size,
    },
    'the visible picker handler must preserve the real JPEG path, bytes and decoded dimensions',
  )
  const rejectionText = await driver.wait(async () => {
    const alerts = await driver.findElements(By.css('[role="alert"]'))
    for (const alert of alerts) {
      const text = await alert.getText()
      if (/animated\.gif.*GIF/.test(text)) return text
    }
    return false
  }, 10_000)
  assert.match(rejectionText, /animated\.gif.*GIF/)
  assert.deepEqual(
    (await callDesktopBridge('imageCompressionAuditState')).map(item => item.name),
    ['exif-orientation.jpg'],
    'the rejected GIF must not enter the image queue',
  )
  assert.equal(
    await driver.executeScript('return document.hasFocus()'),
    true,
    'the picker handler must leave the WebView focused',
  )
  writeFileSync(
    path.join(artifactDirectory, 'image-workspace-picker-handler.png'),
    Buffer.from(await driver.takeScreenshot(), 'base64'),
  )
}

function videoFfmpegProcessIds(sourcePath) {
  const sourceName = path.basename(sourcePath).replaceAll("'", "''")
  const result = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `Get-CimInstance Win32_Process | Where-Object { $_.Name -ieq 'ffmpeg.exe' -and $_.CommandLine -like '*${sourceName}*' } | ForEach-Object { $_.ProcessId }`,
    ],
    { encoding: 'utf8', windowsHide: true },
  )
  assert.ifError(result.error)
  assert.equal(result.status, 0, `failed to inspect product FFmpeg processes: ${result.stderr}`)
  return result.stdout
    .split(/\r?\n/u)
    .map(value => Number.parseInt(value.trim(), 10))
    .filter(Number.isInteger)
}

async function runVideoWorkspaceDesktopGate() {
  console.log('[desktop-e2e] verifying real C-05.1/C-05.3 video execution, cancellation, restart history and default playback')
  await driver.manage().window().setRect({ width: 1600, height: 1000 })
  const frozenVideo = path.join(root, 'tests', 'fixtures', 'media', 'videos', 'h264-vfr-audio-rotation-subtitles.mp4')
  const multiAudioVideo = path.join(fixtureDirectory, 'multi-audio-30s.mp4')
  const videoOutputDirectory = path.join(fixtureDirectory, 'video-results')
  const cancellationVideo = path.join(root, 'test-results', 'c05-video-long-large-matrix', 'inputs', 'avi-100mib-1080p.avi')
  const cancellationOutputDirectory = path.join(fixtureDirectory, 'video-cancel-results')
  assert.equal(existsSync(frozenVideo), true, `missing frozen video fixture: ${frozenVideo}`)
  assert.equal(existsSync(cancellationVideo), true, `missing C-05.3 cancellation fixture: ${cancellationVideo}`)
  mkdirSync(videoOutputDirectory, { recursive: true })
  mkdirSync(cancellationOutputDirectory, { recursive: true })
  const generated = spawnSync(productFfmpeg, [
    '-hide_banner', '-loglevel', 'error', '-stream_loop', '29', '-i', frozenVideo,
    '-map', '0:v:0', '-map', '0:a:0', '-map', '0:a:0', '-map', '0:s:0', '-c', 'copy', '-t', '30',
    '-metadata:s:a:0', 'language=eng', '-metadata:s:a:1', 'language=zho', '-y', multiAudioVideo,
  ], { encoding: 'utf8', windowsHide: true })
  assert.ifError(generated.error)
  assert.equal(generated.status, 0, generated.stderr || generated.stdout)
  assert.ok(statSync(multiAudioVideo).size > 0, 'real multi-audio fixture must be non-empty')

  await callDesktopBridge('clearTaskHistory')
  await callDesktopBridge('reset')
  const cancellationSourceBytes = statSync(cancellationVideo).size
  const cancellationSourceSha256 = fileSha256(cancellationVideo)
  await (await waitForElement('[data-testid="nav-SpecialCompression"]')).click()
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/special-compression'), 30_000)
  await waitForElement('[data-testid="special-compression-center"]')
  await (await waitForElement('[data-testid="compression-mode-video"]')).click()
  let workspace = await waitForElement('[data-testid="video-compression-workspace"]')
  let picker = await waitForElement('[data-testid="video-compression-workspace"] [data-testid="dropzone-file"]')
  await callDesktopBridge('queueDesktopDialogSelections', [[cancellationVideo]])
  await picker.click()
  console.log('[desktop-e2e] cancellation video selected; waiting for planning')
  await driver.wait(async () => {
    const cards = await driver.findElements(By.css('[data-testid="video-draft-card"]'))
    return cards.length === 1 && await cards[0].getAttribute('data-status') === 'ready'
  }, 30_000)
  console.log('[desktop-e2e] cancellation video planned')
  await callDesktopBridge('queueDesktopDialogSelections', [cancellationOutputDirectory])
  await (await waitForElement('[data-testid="video-toggle-global-settings"]')).click()
  let settingsDialog = await waitForElement('[role="dialog"]')
  await settingsDialog.findElement(By.css('.output-directory button')).click()
  await driver.wait(async () => (await settingsDialog.getText()).includes(cancellationOutputDirectory), 15_000)
  await (await waitForElement('[data-testid="video-save-global-settings"]')).click()
  await driver.wait(async () => (await driver.findElements(By.css('[role="dialog"]'))).length === 0, 10_000)
  console.log('[desktop-e2e] cancellation output directory selected')
  await (await waitForElement('[data-testid="video-compression-workspace"] .primary-action')).click()
  await driver.wait(async () => {
    const cards = await driver.findElements(By.css('[data-testid="video-draft-card"]'))
    return cards.length === 1 && await cards[0].getAttribute('data-status') === 'compressing'
  }, 30_000)
  console.log('[desktop-e2e] cancellation video entered compressing state')
  const observedFfmpegProcessIds = await driver.wait(() => {
    const processIds = videoFfmpegProcessIds(cancellationVideo)
    return processIds.length > 0 ? processIds : false
  }, 30_000)
  console.log('[desktop-e2e] cancellation FFmpeg process observed')
  await (await waitForElement('[data-testid="nav-History"]')).click()
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/history'), 15_000)
  await driver.wait(async () => (await waitForElement('[data-testid="history-search"]')).isDisplayed(), 15_000)
  await (await waitForElement('[data-testid="nav-SpecialCompression"]')).click()
  await (await waitForElement('[data-testid="compression-mode-video"]')).click()
  assert.equal(await (await waitForElement('[data-testid="video-draft-card"]')).getAttribute('data-status'), 'compressing',
    'video must still be encoding after the user returns, not finish before cancellation is tested')
  assert.equal(await driver.executeScript(() => document.querySelector('[data-testid="video-compression-workspace"] .primary-action') === null), true,
    'running video toolbar must show cancel instead of another start action')
  await (await waitForElement('[data-testid="video-compression-workspace"] .danger-action')).click()
  await driver.wait(async () => {
    const cards = await driver.findElements(By.css('[data-testid="video-draft-card"]'))
    return cards.length === 1 && await cards[0].getAttribute('data-status') === 'cancelled'
  }, 30_000)
  console.log('[desktop-e2e] cancellation state observed')
  await driver.wait(() => videoFfmpegProcessIds(cancellationVideo).length === 0, 30_000)
  const cancelledHistory = await driver.wait(async () => {
    const record = (await callDesktopBridge('taskHistory')).find(candidate =>
      candidate.workloadKind === 'video'
      && candidate.status === 'cancelled'
      && candidate.sourcePaths.some(source => normalizedDesktopPath(source) === normalizedDesktopPath(cancellationVideo)))
    return record || false
  }, 30_000)
  assert.equal(existsSync(cancelledHistory.outputPath), false, 'cancelled video must not publish a final output')
  assert.equal(
    readdirSync(cancellationOutputDirectory).some(name => name.includes('.video-encode-')),
    false,
    'cancelled video must not leave staging output',
  )
  assert.equal(statSync(cancellationVideo).size, cancellationSourceBytes, 'cancellation must not resize the source')
  assert.equal(fileSha256(cancellationVideo), cancellationSourceSha256, 'cancellation must not mutate the source')
  const cancellationAudit = {
    sourcePath: cancellationVideo,
    sourceBytes: cancellationSourceBytes,
    sourceSha256: cancellationSourceSha256,
    observedFfmpegProcessIds,
    historyTaskId: cancelledHistory.id,
    historyStatus: cancelledHistory.status,
    unpublishedOutputPath: cancelledHistory.outputPath,
    processExited: true,
    stagingCleaned: true,
  }
  console.log('[desktop-e2e] real product FFmpeg cancellation cleaned process, staging and final output')
  if (mediaRouteOnly) {
    assert.equal(await (await waitForElement('[data-testid="video-compression-workspace"] .primary-action')).isEnabled(), true,
      'completed cancellation must release the video batch lock for a user retry')
    await restartDesktopSession()
    assert.deepEqual((await callDesktopBridge('taskHistory')).find(record => record.id === cancelledHistory.id), cancelledHistory,
      'video cancellation history must survive a complete restart')
    writeFileSync(path.join(artifactDirectory, 'video-route-cancel-result.json'), JSON.stringify({
      ...cancellationAudit, routeRecreated: true, restartHistoryVerified: true, nativePickerVerified: false,
    }, null, 2))
    return
  }

  await callDesktopBridge('reset')
  const historyBefore = (await callDesktopBridge('taskHistory')).length
  await (await waitForElement('[data-testid="nav-SpecialCompression"]')).click()
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/special-compression'), 30_000)
  await waitForElement('[data-testid="special-compression-center"]')
  await (await waitForElement('[data-testid="compression-mode-video"]')).click()
  workspace = await waitForElement('[data-testid="video-compression-workspace"]')
  picker = await waitForElement('[data-testid="video-compression-workspace"] [data-testid="dropzone-file"]')
  await callDesktopBridge('queueDesktopDialogSelections', [[frozenVideo, multiAudioVideo]])
  await picker.click()

  await driver.wait(async () => {
    const cards = await driver.findElements(By.css('[data-testid="video-draft-card"]'))
    if (cards.length !== 2) return false
    const statuses = await Promise.all(cards.map(card => card.getAttribute('data-status')))
    return statuses.every(status => status === 'ready')
  }, 30_000)
  console.log('[desktop-e2e] video drafts are initially planned')
  const collapsedText = await workspace.getText()
  assert.match(collapsedText, /360×640/)
  assert.match(collapsedText, /质量 76/)
  assert.doesNotMatch(collapsedText, /预计输出 · 估算/)
  assert.doesNotMatch(collapsedText, /字幕流将被移除/)
  mkdirSync(artifactDirectory, { recursive: true })
  writeFileSync(
    path.join(artifactDirectory, 'video-workspace-collapsed.png'),
    Buffer.from(await driver.takeScreenshot(), 'base64'),
  )
  const plannedCards = await driver.findElements(By.css('[data-testid="video-draft-card"]'))
  for (const card of plannedCards) await card.findElement(By.css('.expand')).click()
  const expandedText = await workspace.getText()
  assert.match(expandedText, /预计输出 · 估算/)
  assert.match(expandedText, /VFR/)
  assert.match(expandedText, /字幕流将被移除/)
  assert.match(expandedText, /额外音轨将被移除/)
  assert.match(expandedText, /后续执行前必须显式确认/)
  const execute = await waitForElement('[data-testid="video-compression-workspace"] .primary-action')
  assert.equal(await execute.getAttribute('disabled'), null, 'verified video drafts must enable real execution')
  assert.equal((await callDesktopBridge('taskHistory')).length, historyBefore, 'planning must not write task history')

  const plannedFirstCard = plannedCards[0]
  if ((await plannedFirstCard.findElement(By.css('.expand')).getAttribute('aria-expanded')) !== 'true') {
    await plannedFirstCard.findElement(By.css('.expand')).click()
  }
  const probeFactsBeforeOverride = await plannedFirstCard.getText()
  const overrideToggle = await plannedFirstCard.findElement(By.css('.override-toggle'))
  await driver.executeScript(element => element.scrollIntoView({ block: 'center', inline: 'nearest' }), overrideToggle)
  await overrideToggle.click()
  await waitForElement('[data-testid="video-quality-slider"]')
  const probeFactsAfterOverride = await plannedFirstCard.getText()
  assert.match(probeFactsAfterOverride, /360×640/, 'enabling a video override must preserve probe facts')
  assert.match(probeFactsBeforeOverride, /360×640/, 'video fixture must expose probe facts before override')
  assert.match(probeFactsAfterOverride, /视频质量/, 'single-video settings must expose independent quality control')

  mkdirSync(artifactDirectory, { recursive: true })
  for (const size of [{ width: 1100, height: 720 }, { width: 760, height: 560 }]) {
    await driver.manage().window().setRect(size)
    await new Promise(resolve => setTimeout(resolve, 250))
    const layout = await driver.executeScript(() => {
      const main = document.querySelector('main')
      const workspace = document.querySelector('[data-testid="video-compression-workspace"]')
      const card = document.querySelector('[data-testid="video-draft-card"]')
      const facts = document.querySelector('.facts-grid')
      const list = document.querySelector('[data-testid="video-workspace-scroll-region"]')
      if (!main || !workspace || !card || !facts || !list) return null
      list.scrollTop = list.scrollHeight
      return {
        mainOverflow: main.scrollWidth - main.clientWidth,
        workspaceOverflow: workspace.scrollWidth - workspace.clientWidth,
        cardOverflow: card.scrollWidth - card.clientWidth,
        factsOverflow: facts.scrollWidth - facts.clientWidth,
        listClientHeight: list.clientHeight,
        listScrollHeight: list.scrollHeight,
        listScrollTop: list.scrollTop,
      }
    })
    assert.ok(layout, 'video planning facts must remain visible')
    for (const [label, overflow] of Object.entries(layout)) {
      if (label.endsWith('Overflow')) assert.ok(overflow <= 1, `video ${label} must not scroll horizontally: ${JSON.stringify(layout)}`)
    }
    assert.ok(layout.listScrollHeight > layout.listClientHeight, `expanded video workspace must require bounded vertical scrolling: ${JSON.stringify(layout)}`)
    assert.ok(layout.listScrollTop > 0, `expanded video workspace must accept vertical scrolling: ${JSON.stringify(layout)}`)
    writeFileSync(
      path.join(artifactDirectory, `video-workspace-${size.width}x${size.height}.png`),
      Buffer.from(await driver.takeScreenshot(), 'base64'),
    )
  }

  await callDesktopBridge('queueDesktopDialogSelections', [videoOutputDirectory])
  await (await waitForElement('[data-testid="video-toggle-global-settings"]')).click()
  settingsDialog = await waitForElement('[role="dialog"]')
  await settingsDialog.findElement(By.css('.output-directory button')).click()
  await driver.wait(async () => (await settingsDialog.getText()).includes(videoOutputDirectory), 15_000)
  await (await waitForElement('[data-testid="video-save-global-settings"]')).click()
  await driver.wait(async () => (await driver.findElements(By.css('[role="dialog"]'))).length === 0, 10_000)
  console.log('[desktop-e2e] video output directory selected')
  await callDesktopBridge('queueDesktopConfirmations', [true])
  await (await waitForElement('[data-testid="video-compression-workspace"] .primary-action')).click()
  console.log('[desktop-e2e] real video batch started')
  await assertGlobalTaskKind('视频压缩')

  await driver.wait(async () => {
    const cards = await driver.findElements(By.css('[data-testid="video-draft-card"]'))
    if (cards.length !== 2) return false
    const statuses = await Promise.all(cards.map(card => card.getAttribute('data-status')))
    return statuses.every(status => status === 'completed')
  }, 180_000)
  console.log('[desktop-e2e] real video batch completed in the workspace')

  const videoHistory = await driver.wait(async () => {
    const records = (await callDesktopBridge('taskHistory')).filter(record =>
      record.workloadKind === 'video'
      && record.outputPath
      && normalizedDesktopPath(path.dirname(record.outputPath)) === normalizedDesktopPath(videoOutputDirectory),
    )
    return records.length === 2 ? records : false
  }, 30_000)
  console.log('[desktop-e2e] real video history rows persisted')
  assert.ok(videoHistory.every(record => record.status === 'completed'), 'every real video task must complete')
  assert.ok(videoHistory.every(record => record.metrics?.schemaVersion === 1), 'video history must persist measured metrics')
  assert.deepEqual(
    new Set(videoHistory.flatMap(record => record.sourcePaths.map(normalizedDesktopPath))),
    new Set([frozenVideo, multiAudioVideo].map(normalizedDesktopPath)),
    'video history must retain both real source identities',
  )
  const verifiedOutputs = []
  for (const record of videoHistory) {
    assert.equal(existsSync(record.outputPath), true, `published video is missing: ${record.outputPath}`)
    assert.equal(record.metrics.outputBytes, statSync(record.outputPath).size, 'history output bytes must match disk')
    const probeResult = spawnSync(productFfprobe, [
      '-v', 'error', '-show_entries',
      'format=format_name,duration,size:stream=codec_type,codec_name,width,height',
      '-of', 'json', record.outputPath,
    ], { encoding: 'utf8', windowsHide: true })
    assert.ifError(probeResult.error)
    assert.equal(probeResult.status, 0, probeResult.stderr || probeResult.stdout)
    const probe = JSON.parse(probeResult.stdout)
    const video = probe.streams.find(stream => stream.codec_type === 'video')
    const audio = probe.streams.find(stream => stream.codec_type === 'audio')
    assert.match(probe.format.format_name, /mp4/)
    assert.equal(video?.codec_name, 'h264')
    assert.equal(audio?.codec_name, 'aac')
    assert.ok(Number(probe.format.duration) > 0)
    assert.equal(Number(probe.format.size), statSync(record.outputPath).size)
    assert.equal(record.metrics.media.videoCodec, 'h264')
    assert.equal(record.metrics.media.audioCodec, 'aac')
    assert.equal(record.metrics.media.width, video.width)
    assert.equal(record.metrics.media.height, video.height)
    verifiedOutputs.push({
      taskId: record.id,
      sourcePaths: record.sourcePaths,
      outputPath: record.outputPath,
      historyStatus: record.status,
      metrics: record.metrics,
      probe,
    })
  }

  const firstCard = (await driver.findElements(By.css('[data-testid="video-draft-card"]')))[0]
  if ((await firstCard.findElement(By.css('.expand')).getAttribute('aria-expanded')) !== 'true') {
    await firstCard.findElement(By.css('.expand')).click()
  }
  assert.match(await firstCard.getText(), /最终输出/)
  assert.doesNotMatch(await firstCard.getText(), /Publishing/)
  const defaultPlayback = firstCard.findElement(By.css('[data-testid="video-open-default-app"]'))
  assert.equal(await defaultPlayback.isDisplayed(), true)
  await driver.executeScript(element => element.scrollIntoView({ block: 'center', inline: 'nearest' }), defaultPlayback)
  await defaultPlayback.click()
  const defaultPlaybackNotice = await driver.wait(async () => {
    const feedback = await driver.findElements(By.css('[role="status"], [role="alert"]'))
    for (const item of feedback) {
      const text = await item.getText()
      if (/系统默认应用播放/.test(text)) return text
    }
    return false
  }, 30_000)
  assert.match(defaultPlaybackNotice, /已将视频交给系统默认应用播放/)
  console.log('[desktop-e2e] Windows accepted the published MP4 default-application playback request')
  writeFileSync(
    path.join(artifactDirectory, 'video-workspace-published-results.png'),
    Buffer.from(await driver.takeScreenshot(), 'base64'),
  )

  const persistedBeforeRestart = videoHistory
    .map(record => ({
      id: record.id,
      status: record.status,
      sourcePaths: record.sourcePaths.map(normalizedDesktopPath),
      outputPath: normalizedDesktopPath(record.outputPath),
      metrics: record.metrics,
    }))
    .sort((left, right) => left.id.localeCompare(right.id))
  await restartDesktopSession()
  const videoHistoryAfterRestart = await driver.wait(async () => {
    const records = (await callDesktopBridge('taskHistory')).filter(record =>
      record.workloadKind === 'video'
      && record.status === 'completed'
      && record.outputPath
      && normalizedDesktopPath(path.dirname(record.outputPath)) === normalizedDesktopPath(videoOutputDirectory),
    )
    return records.length === 2 ? records : false
  }, 30_000)
  const persistedAfterRestart = videoHistoryAfterRestart
    .map(record => ({
      id: record.id,
      status: record.status,
      sourcePaths: record.sourcePaths.map(normalizedDesktopPath),
      outputPath: normalizedDesktopPath(record.outputPath),
      metrics: record.metrics,
    }))
    .sort((left, right) => left.id.localeCompare(right.id))
  assert.deepEqual(persistedAfterRestart, persistedBeforeRestart, 'measured video history must survive a complete app restart')
  const cancelledAfterRestart = (await callDesktopBridge('taskHistory')).find(record => record.id === cancelledHistory.id)
  assert.equal(cancelledAfterRestart?.status, 'cancelled', 'cancelled video history must survive a complete app restart')
  await driver.manage().window().setRect({ width: 1600, height: 1000 })
  await (await waitForElement('[data-testid="nav-History"]')).click()
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/history'), 15_000)
  const visibleHistoryText = await driver.wait(async () => {
    const visibleHistory = await waitForElement('[data-testid="history-list"]')
    const text = await visibleHistory.getText()
    return text.includes('h264-vfr-audio-rotation-subtitles.mp4') ? text : false
  }, 30_000)
  assert.match(visibleHistoryText, /h264-vfr-audio-rotation-subtitles\.mp4/)
  assert.match(visibleHistoryText, /multi-audio-30s\.mp4/)
  assert.match(visibleHistoryText, /avi-100mib-1080p\.avi/)
  writeFileSync(
    path.join(artifactDirectory, 'video-history-after-restart.png'),
    Buffer.from(await driver.takeScreenshot(), 'base64'),
  )

  writeFileSync(
    path.join(artifactDirectory, 'video-workspace-execution-result.json'),
    `${JSON.stringify({
      gate: 'C-05.3-real-desktop-video-runtime-behavior',
      preset: 'balanced',
      inputCases: ['VFR + rotation + audio + subtitles', '30-second + multi-audio + subtitles'],
      cancellationAudit,
      defaultPlayback: {
        accepted: true,
        outputPath: verifiedOutputs[0].outputPath,
        notice: defaultPlaybackNotice,
      },
      restartHistory: {
        completedRows: persistedAfterRestart.length,
        cancelledRows: cancelledAfterRestart?.status === 'cancelled' ? 1 : 0,
        exactMeasuredFactsPreserved: true,
      },
      verifiedOutputs,
    }, null, 2)}\n`,
    'utf8',
  )
}

async function runImageBatchDesktopGate() {
  const expectedBatchSize = 100
  const expectedFormatCounts = { jpeg: 34, png: 33, webp: 33 }
  console.log('[desktop-e2e] verifying the real B-05.2.1 100-image mixed batch')
  const mediaRoot = path.join(root, 'test-results', 'media-fixture-audit', 'fixtures', 'images')
  const batchInputDirectory = path.join(fixtureDirectory, 'image-batch-inputs')
  const imageOutputDirectory = path.join(fixtureDirectory, 'image-batch-results')
  mkdirSync(batchInputDirectory, { recursive: true })
  mkdirSync(imageOutputDirectory, { recursive: true })

  const definitions = [
    ...Array.from({ length: expectedFormatCounts.jpeg }, (_, index) => ({
      format: 'jpeg',
      sourceName: index === expectedFormatCounts.jpeg - 1
        ? 'large-photo.jpg'
        : index % 10 === 0 ? 'exif-orientation.jpg' : 'small-detail.jpg',
      extension: 'jpg',
    })),
    ...Array.from({ length: expectedFormatCounts.png }, (_, index) => ({
      format: 'png',
      sourceName: index === expectedFormatCounts.png - 1
        ? 'large-alpha.png'
        : index % 5 === 0 ? 'transparent.png' : 'opaque-small.png',
      extension: 'png',
    })),
    ...Array.from({ length: expectedFormatCounts.webp }, (_, index) => ({
      format: 'webp',
      sourceName: index === expectedFormatCounts.webp - 1
        ? 'large-photo.webp'
        : index % 3 === 0 ? 'photo.webp' : 'alpha-small.webp',
      extension: 'webp',
    })),
  ]
  assert.equal(definitions.length, expectedBatchSize)
  const imageFixtures = definitions.map((definition, index) => {
    const sourcePath = path.join(mediaRoot, definition.sourceName)
    assert.equal(existsSync(sourcePath), true, `missing real image fixture: ${sourcePath}`)
    const name = `batch-${String(index + 1).padStart(3, '0')}-${path.parse(definition.sourceName).name}.${definition.extension}`
    const fixturePath = path.join(batchInputDirectory, name)
    copyFileSync(sourcePath, fixturePath)
    return {
      ...definition,
      name,
      path: fixturePath,
      size: statSync(fixturePath).size,
      sha256: fileSha256(fixturePath),
    }
  })

  await callDesktopBridge('reset')
  await callDesktopBridge('clearTaskHistory')
  await (await waitForElement('[data-testid="nav-SpecialCompression"]')).click()
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/special-compression'), 30_000)
  await waitForElement('[data-testid="special-compression-center"]')
  await (await waitForElement('[data-testid="compression-mode-image"]')).click()
  await waitForElement('[data-testid="image-compression-workspace"]')
  const seed = await callDesktopBridge('seedImageCompressionWorkspace', imageFixtures.map(fixture => ({
    name: fixture.name,
    path: fixture.path,
    size: fixture.size,
    isDirectory: false,
  })))
  assert.deepEqual(seed, { accepted: expectedBatchSize, rejected: [] })

  const readyState = await driver.wait(async () => {
    const current = await callDesktopBridge('imageCompressionAuditState')
    return current.length === expectedBatchSize && current.every(item => item.status === 'ready')
      ? current
      : false
  }, 120_000)
  assert.equal(readyState.reduce((total, item) => total + item.inputSize, 0), imageFixtures.reduce((total, item) => total + item.size, 0))
  await (await waitForElement('[data-testid="image-compression-workspace"] .secondary-action')).click()
  let workspaceText = await (await waitForElement('[data-testid="image-compression-workspace"]')).getText()
  assert.match(workspaceText, /图片任务\s*100/)
  assert.match(workspaceText, /已读取\s*100/)
  await (await waitForElement('[data-testid="image-save-global-settings"]')).click()
  await driver.wait(async () => (await driver.findElements(By.css('[role="dialog"]'))).length === 0, 10_000)

  const startButton = await waitForElement('[data-testid="image-compression-workspace"] .primary-action')
  assert.equal(await startButton.getAttribute('disabled'), null, '100 verified image drafts must enable real execution')
  await callDesktopBridge('configureImageCompressionWorkspace', imageOutputDirectory)
  const concurrentArchiveSource = path.join(fixtureDirectory, 'concurrent-archive.bin')
  const concurrentArchiveOutput = path.join(fixtureDirectory, 'concurrent-archive.7z')
  writeFileSync(concurrentArchiveSource, randomBytes(128 * 1024 * 1024))
  const startedAt = Date.now()
  await startButton.click()
  const concurrentArchiveId = await callDesktopBridge('startSevenZipCompression', concurrentArchiveSource, concurrentArchiveOutput)
  await (await waitForElement('[data-testid="nav-Compress"]')).click()
  const cancelArchives = await waitForElement('[data-testid="compression-top-actions"] button:has(.pi-stop-circle)')
  const mediaAtCancel = await callDesktopBridge('imageCompressionResultAuditState')
  assert.ok(mediaAtCancel.some(item => ['preparing', 'compressing', 'running'].includes(item.taskStatus)),
    `the isolation check must overlap a real running image task: ${JSON.stringify(mediaAtCancel.map(item => item.taskStatus))}`)
  await cancelArchives.click()
  await driver.wait(async () => (await callDesktopBridge('taskStatus', concurrentArchiveId)) === 'cancelled', 30_000)
  await driver.wait(async () => (await callDesktopBridge('taskHistory')).some(record => record.id === concurrentArchiveId), 15_000)
  await (await waitForElement('[data-testid="compression-top-actions"] button:has(.pi-trash)')).click()
  await driver.wait(async () => (await callDesktopBridge('taskStatus', concurrentArchiveId)) === null, 15_000)
  const mediaAfterClear = await callDesktopBridge('imageCompressionResultAuditState')
  assert.equal(mediaAfterClear.length, expectedBatchSize)
  assert.ok(mediaAfterClear.every(item => item.taskStatus && !['cancelled', 'cancelling', 'failed'].includes(item.taskStatus)),
    'archive cancel/clear must not cancel or remove image tasks')
  await (await waitForElement('[data-testid="nav-SpecialCompression"]')).click()
  await waitForElement('[data-testid="image-compression-workspace"]')
  const resultState = await driver.wait(async () => {
    const current = await callDesktopBridge('imageCompressionResultAuditState')
    return current.length === expectedBatchSize
      && current.every(item => item.taskStatus === 'completed' && item.hasResultPreview)
      ? current
      : false
  }, 600_000)
  const elapsedMs = Date.now() - startedAt

  const actualFormatCounts = { jpeg: 0, png: 0, webp: 0 }
  const outputPaths = new Set()
  for (const fixture of imageFixtures) {
    const actual = resultState.find(item => item.name === fixture.name)
    assert.ok(actual, `missing real image result: ${fixture.name}`)
    assert.equal(actual.inputBytes, fixture.size, `${fixture.name} input bytes must match the real source`)
    assert.ok(actual.outputPath && existsSync(actual.outputPath), `${fixture.name} must publish a real output file`)
    assert.equal(actual.outputBytes, statSync(actual.outputPath).size, `${fixture.name} output bytes must match the real file`)
    assert.ok(actual.outputWidth > 0 && actual.outputHeight > 0, `${fixture.name} must expose verified output dimensions`)
    assert.equal(actual.outputFormat, fixture.format, `${fixture.name} must retain its configured public format`)
    actualFormatCounts[fixture.format]++
    outputPaths.add(path.resolve(actual.outputPath).toLocaleLowerCase())
    assert.equal(fileSha256(fixture.path), fixture.sha256, `${fixture.name} source bytes must remain unchanged`)
  }
  assert.deepEqual(actualFormatCounts, expectedFormatCounts)
  assert.equal(outputPaths.size, expectedBatchSize, 'the batch must publish 100 unique output paths')
  assert.equal(readdirSync(imageOutputDirectory, { withFileTypes: true }).filter(entry => entry.isFile()).length, expectedBatchSize)

  const imageHistory = (await callDesktopBridge('taskHistory')).filter(record =>
    record.workloadKind === 'image' && record.outputPath?.includes(imageOutputDirectory),
  )
  assert.equal(imageHistory.length, expectedBatchSize, 'every published image must persist one unified history row')
  assert.ok(imageHistory.every(record => record.status === 'completed' && record.metrics?.inputBytes > 0 && record.metrics?.outputBytes > 0))
  workspaceText = await (await waitForElement('[data-testid="image-compression-workspace"]')).getText()
  const batchProgress = await waitForElement('[data-testid="image-compression-workspace"] .batch-progress')
  assert.match(await batchProgress.getText(), /已完成\s*100\/100/)
  assert.equal(await (await batchProgress.findElement(By.css('strong'))).getText(), '100.00%')
  assert.match(await (await waitForElement('body')).getText(), /图片处理完成：100 个结果，0 个跳过，0 个失败，0 个取消/)

  mkdirSync(artifactDirectory, { recursive: true })
  const auditResult = {
    scope: 'B-05.2.1 real Windows image batch',
    archiveIsolation: { concurrentArchiveId, cancelledAndCleared: true, overlappingMediaObserved: true },
    expected: {
      inputs: expectedBatchSize,
      ready: expectedBatchSize,
      completed: expectedBatchSize,
      uniqueOutputs: expectedBatchSize,
      historyRows: expectedBatchSize,
      formatCounts: expectedFormatCounts,
      sourceHashChanges: 0,
    },
    actual: {
      inputs: imageFixtures.length,
      ready: readyState.length,
      completed: resultState.filter(item => item.taskStatus === 'completed').length,
      uniqueOutputs: outputPaths.size,
      historyRows: imageHistory.length,
      formatCounts: actualFormatCounts,
      sourceHashChanges: imageFixtures.filter(fixture => fileSha256(fixture.path) !== fixture.sha256).length,
      elapsedMs,
    },
  }
  writeFileSync(path.join(artifactDirectory, 'image-batch-100-result.json'), `${JSON.stringify(auditResult, null, 2)}\n`, 'utf8')
  await driver.manage().window().setRect({ width: 1100, height: 720 })
  writeFileSync(
    path.join(artifactDirectory, 'image-batch-100-completed.png'),
    Buffer.from(await driver.takeScreenshot(), 'base64'),
  )
  console.log(`[desktop-e2e] B-05.2.1 expected/actual: ${JSON.stringify(auditResult)}`)
}

async function runManualImagePickerDesktopGate() {
  console.log('[desktop-e2e] preparing the attended real Windows image-picker gate')
  const mediaRoot = path.join(root, 'test-results', 'media-fixture-audit', 'fixtures')
  const pickerJpeg = path.join(mediaRoot, 'images', 'exif-orientation.jpg')
  const pickerGif = path.join(mediaRoot, 'images', 'animated.gif')
  for (const fixture of [pickerJpeg, pickerGif]) {
    assert.equal(existsSync(fixture), true, `missing manual picker fixture: ${fixture}`)
    assert.ok(statSync(fixture).size > 0, `manual picker fixture is empty: ${fixture}`)
  }

  await callDesktopBridge('reset')
  await (await waitForElement('[data-testid="nav-SpecialCompression"]')).click()
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/special-compression'), 30_000)
  await waitForElement('[data-testid="special-compression-center"]')
  await (await waitForElement('[data-testid="compression-mode-image"]')).click()
  await waitForElement('[data-testid="image-compression-workspace"]')
  await driver.manage().window().setRect({ width: 1100, height: 720 })
  const globalSettings = await driver.findElements(By.css('.global-settings-card'))
  if (globalSettings.length > 0) {
    await (await waitForElement('[data-testid="image-compression-workspace"] .secondary-action')).click()
  }
  const nativePickerDropzone = await waitForElement('[data-testid="dropzone-file"]')

  await driver.executeScript(() => {
    const audit = { alerts: [], lostFocus: false, returnedFocus: false }
    const recordAlerts = () => {
      for (const node of document.querySelectorAll('[role="alert"]')) {
        const message = node.textContent?.trim()
        if (message && !audit.alerts.includes(message)) audit.alerts.push(message)
      }
    }
    new MutationObserver(recordAlerts).observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    })
    window.addEventListener('blur', () => { audit.lostFocus = true })
    window.addEventListener('focus', () => {
      if (audit.lostFocus) audit.returnedFocus = true
    })
    window.__LONG_DECOMPRESS_MANUAL_PICKER_AUDIT__ = audit
    recordAlerts()
  })

  console.log('')
  console.log('[manual-gate] 即将通过可见工作区入口打开真实 Windows 对话框，请在对话框中选择：')
  console.log(`[manual-gate] JPEG: ${pickerJpeg}`)
  console.log(`[manual-gate] GIF:  ${pickerGif}`)
  console.log('[manual-gate] 可以一次多选，也可以先选 JPEG、再用“继续添加图片”选择 GIF。')
  console.log('[manual-gate] 脚本将在 10 分钟内自动核验真实字节、360×640、预览、GIF 拒绝、队列和焦点。')
  await nativePickerDropzone.click()

  const result = await driver.wait(async () => {
    const state = await callDesktopBridge('imageCompressionAuditState')
    const ui = await driver.executeScript(() => {
      const audit = window.__LONG_DECOMPRESS_MANUAL_PICKER_AUDIT__
      const preview = document.querySelector('.preview-card img')
      return {
        alerts: audit?.alerts ?? [],
        lostFocus: audit?.lostFocus ?? false,
        returnedFocus: audit?.returnedFocus ?? false,
        documentHasFocus: document.hasFocus(),
        previewReady: Boolean(preview?.complete && preview?.naturalWidth > 0 && preview?.naturalHeight > 0),
      }
    })
    const jpeg = state.find(item => item.name === 'exif-orientation.jpg')
    const gifRejected = ui.alerts.some(message => /animated\.gif.*GIF/.test(message))
    if (
      state.length === 1 &&
      jpeg?.status === 'ready' &&
      jpeg.width === 360 &&
      jpeg.height === 640 &&
      jpeg.inputSize === statSync(pickerJpeg).size &&
      gifRejected &&
      ui.previewReady &&
      ui.documentHasFocus
    ) {
      return { state, ui }
    }
    return false
  }, 600_000)

  assert.deepEqual(result.state.map(item => item.name), ['exif-orientation.jpg'])
  assert.equal(result.ui.documentHasFocus, true, 'focus must return to the WebView after the native dialog closes')
  mkdirSync(artifactDirectory, { recursive: true })
  writeFileSync(
    path.join(artifactDirectory, 'image-workspace-native-picker-manual.png'),
    Buffer.from(await driver.takeScreenshot(), 'base64'),
  )
  writeFileSync(
    path.join(artifactDirectory, 'image-workspace-native-picker-manual.json'),
    `${JSON.stringify({ verifiedAt: new Date().toISOString(), ...result }, null, 2)}\n`,
    'utf8',
  )
}

async function runZipTelemetryDesktopGate() {
  console.log('[desktop-e2e] verifying focused plain and AES ZIP real-byte telemetry')
  await callDesktopBridge('clearTasks')
  const flowRoot = path.join(fixtureDirectory, 'zip-telemetry')
  const sourceRoot = path.join(flowRoot, 'sources')
  const archiveRoot = path.join(flowRoot, 'archives')
  mkdirSync(sourceRoot, { recursive: true })
  mkdirSync(archiveRoot, { recursive: true })

  for (const encrypted of [false, true]) {
    const label = encrypted ? 'aes' : 'plain'
    const sourcePath = path.join(sourceRoot, `${label}-zip-telemetry.bin`)
    const archivePath = path.join(archiveRoot, `${label}-zip-telemetry.zip`)
    const extractRoot = path.join(flowRoot, `${label}-zip-extracted`)
    const password = encrypted ? 'Long-ZIP-Telemetry-2026!' : undefined
    writeFileSync(sourcePath, randomBytes(64 * 1024 * 1024))

    const taskId = await callDesktopBridge(
      'startZipTelemetryCompression',
      sourcePath,
      archivePath,
      password,
    )
    if ((await driver.findElements(By.css('.progress-panel'))).length === 0) {
      await (await waitForElement('.progress-summary')).click()
    }
    await driver.wait(async () => {
      const state = await callDesktopBridge('archiveFlowAuditState')
      return state.zipTelemetry.some(item => item.speed && item.etaSeconds !== undefined)
    }, 60_000)
    await driver.wait(async () => {
      const panels = await driver.findElements(By.css('.progress-panel'))
      if (panels.length === 0) return false
      const text = await panels[0].getAttribute('textContent')
      return /速度[\s\S]*\/s/.test(text) && /(剩余|ETA)/.test(text)
    }, 60_000)
    const state = await driver.wait(async () => {
      const current = await callDesktopBridge('archiveFlowAuditState')
      return current.zipDone ? current : false
    }, 180_000)
    assert.equal(await callDesktopBridge('taskStatus', taskId), 'completed')
    assert.deepEqual(state.errors, [])
    const sourceBytes = statSync(sourcePath).size
    assert.ok(
      state.zipTelemetry.some(item => item.processedBytes > 0 && item.processedBytes < item.totalBytes),
      `${label} ZIP must emit an intermediate real-byte event`,
    )
    const byteTelemetry = state.zipTelemetry.filter(item => item.totalBytes > 0)
    const finalTelemetry = byteTelemetry.at(-1)
    assert.equal(finalTelemetry.processedBytes, sourceBytes)
    assert.equal(finalTelemetry.totalBytes, sourceBytes)
    const measuredTelemetry = byteTelemetry.find(item => item.speed && item.etaSeconds !== undefined)
    assert.ok(measuredTelemetry, `${label} ZIP must expose measured throughput during a stable observation window`)
    assert.equal(finalTelemetry.speed, null, `${label} ZIP terminal event must not publish a one-sample throughput spike`)
    assert.equal(finalTelemetry.etaSeconds, null, `${label} ZIP terminal event must not publish an unstable ETA`)
    const outputTelemetry = state.zipTelemetry.filter(item => item.outputBytes > 0)
    assert.ok(outputTelemetry.length > 0, `${label} ZIP must emit its real archive size`)
    assert.equal(outputTelemetry.at(-1).outputBytes, statSync(archivePath).size)

    const testArgs = ['t', '-y']
    if (password) testArgs.push(`-p${password}`)
    testArgs.push(archivePath)
    const archiveTest = spawnSync(bundledSevenZip, testArgs, { encoding: 'utf8', windowsHide: true })
    assert.equal(archiveTest.status, 0, archiveTest.stderr || archiveTest.stdout)
    if (password) {
      const wrongPassword = spawnSync(
        bundledSevenZip,
        ['t', '-y', '-pwrong-password', archivePath],
        { encoding: 'utf8', windowsHide: true },
      )
      assert.notEqual(wrongPassword.status, 0, 'AES ZIP must reject an incorrect password')
    }
    mkdirSync(extractRoot, { recursive: true })
    const extractArgs = ['x', '-y', `-o${extractRoot}`]
    if (password) extractArgs.push(`-p${password}`)
    extractArgs.push(archivePath)
    const extraction = spawnSync(bundledSevenZip, extractArgs, { encoding: 'utf8', windowsHide: true })
    assert.equal(extraction.status, 0, extraction.stderr || extraction.stdout)
    assert.equal(fileSha256(path.join(extractRoot, path.basename(sourcePath))), fileSha256(sourcePath))
  }

  console.log('[desktop-e2e] verifying multi-file ZIP cumulative byte telemetry')
  const multiSources = [
    { path: path.join(sourceRoot, 'multi-alpha.bin'), size: 24 * 1024 * 1024 },
    { path: path.join(sourceRoot, 'multi-beta.bin'), size: 40 * 1024 * 1024 },
  ]
  for (const source of multiSources) writeFileSync(source.path, randomBytes(source.size))
  const multiArchive = path.join(archiveRoot, 'multi-zip-telemetry.zip')
  const multiOutput = path.join(flowRoot, 'multi-zip-extracted')
  const multiTaskId = await callDesktopBridge(
    'startZipTelemetryCompression',
    multiSources.map(source => source.path),
    multiArchive,
  )
  const multiState = await driver.wait(async () => {
    const state = await callDesktopBridge('archiveFlowAuditState')
    return state.zipDone ? state : false
  }, 180_000)
  assert.equal(await callDesktopBridge('taskStatus', multiTaskId), 'completed')
  assert.deepEqual(multiState.errors, [])
  const multiByteEvents = multiState.zipTelemetry.filter(item => item.totalBytes > 0)
  const expectedMultiBytes = multiSources.reduce((total, source) => total + source.size, 0)
  assert.ok(multiByteEvents.length > 2, 'multi-file ZIP must emit intermediate byte events')
  assert.ok(
    multiByteEvents.every((event, index) => index === 0 || event.processedBytes >= multiByteEvents[index - 1].processedBytes),
    'multi-file ZIP processed bytes must be monotonic',
  )
  assert.equal(multiByteEvents.at(-1).processedBytes, expectedMultiBytes)
  assert.equal(multiByteEvents.at(-1).totalBytes, expectedMultiBytes)
  assert.equal(
    multiState.zipTelemetry.filter(item => item.outputBytes > 0).at(-1).outputBytes,
    statSync(multiArchive).size,
  )
  const multiTest = spawnSync(bundledSevenZip, ['t', '-y', multiArchive], {
    encoding: 'utf8', windowsHide: true,
  })
  assert.equal(multiTest.status, 0, multiTest.stderr || multiTest.stdout)
  mkdirSync(multiOutput, { recursive: true })
  const multiExtract = spawnSync(bundledSevenZip, ['x', '-y', `-o${multiOutput}`, multiArchive], {
    encoding: 'utf8', windowsHide: true,
  })
  assert.equal(multiExtract.status, 0, multiExtract.stderr || multiExtract.stdout)
  for (const source of multiSources) {
    assert.equal(fileSha256(path.join(multiOutput, path.basename(source.path))), fileSha256(source.path))
  }
}

async function runTarTelemetryDesktopGate() {
  console.log('[desktop-e2e] verifying TAR-family real-byte telemetry and round trips')
  await callDesktopBridge('clearTasks')
  const root = path.join(fixtureDirectory, 'tar-telemetry')
  const sourcePath = path.join(root, 'tar-telemetry-payload.bin')
  mkdirSync(root, { recursive: true })
  writeFileSync(sourcePath, randomBytes(64 * 1024 * 1024))
  const sourceBytes = statSync(sourcePath).size
  const formats = [
    ['tar', 'tar'],
    ['tar.gz', 'tar.gz'],
    ['tar.bz2', 'tar.bz2'],
    ['tar.xz', 'tar.xz'],
    ['tar.zst', 'tar.zst'],
  ]

  for (const [format, extension] of formats) {
    console.log(`[desktop-e2e] TAR telemetry round trip: ${format}`)
    const archivePath = path.join(root, `payload.${extension}`)
    const extractRoot = path.join(root, `extract-${format.replaceAll('.', '-')}`)
    const taskId = await callDesktopBridge(
      'startZipTelemetryCompression',
      sourcePath,
      archivePath,
      undefined,
      format,
    )
    if (format === 'tar.gz' && (await driver.findElements(By.css('.progress-panel'))).length === 0) {
      await (await waitForElement('.progress-summary')).click()
    }
    if (format === 'tar.gz') {
      await driver.wait(async () => {
        const panels = await driver.findElements(By.css('.progress-panel'))
        if (panels.length === 0) return false
        const text = await panels[0].getAttribute('textContent')
        return /速度[\s\S]*\/s/.test(text) && /(剩余|ETA)/.test(text)
      }, 60_000)
    }
    const state = await driver.wait(async () => {
      const current = await callDesktopBridge('archiveFlowAuditState')
      return current.zipDone ? current : false
    }, 180_000)
    assert.equal(await callDesktopBridge('taskStatus', taskId), 'completed')
    assert.deepEqual(state.errors, [])
    const byteTelemetry = state.zipTelemetry.filter(item => item.totalBytes > 0)
    assert.ok(
      byteTelemetry.some(item => item.processedBytes > 0 && item.processedBytes < item.totalBytes),
      `${format} must emit an intermediate real-byte event`,
    )
    const finalTelemetry = byteTelemetry.at(-1)
    assert.equal(finalTelemetry.processedBytes, sourceBytes, `${format} final processed bytes`)
    assert.equal(finalTelemetry.totalBytes, sourceBytes, `${format} final total bytes`)
    const measuredTelemetry = byteTelemetry.find(item => item.speed && item.etaSeconds !== undefined)
    assert.ok(measuredTelemetry, `${format} must expose measured throughput during a stable observation window`)
    assert.equal(finalTelemetry.speed, null, `${format} terminal event must not publish a one-sample throughput spike`)
    assert.equal(finalTelemetry.etaSeconds, null, `${format} terminal event must not publish an unstable ETA`)

    const archiveTest = spawnSync(bundledSevenZip, ['t', '-y', archivePath], {
      encoding: 'utf8', windowsHide: true,
    })
    assert.equal(archiveTest.status, 0, archiveTest.stderr || archiveTest.stdout)
    mkdirSync(extractRoot, { recursive: true })
    await callDesktopBridge('extractArchive', archivePath, extractRoot)
    assert.equal(
      fileSha256(path.join(extractRoot, path.basename(sourcePath))),
      fileSha256(sourcePath),
      `${format} extracted payload must match the source`,
    )
  }
}

try {
  if (autoStartOnly) {
    assert.equal(
      readAutoStartRegistryValue(),
      null,
      'the focused auto-start gate refuses to overwrite an existing user startup choice',
    )
    autoStartRegistryOwnedByTest = true
  }
  mkdirSync(webviewUserDataDirectory, { recursive: true })
  driver = await createDesktopSessionWithDriverFallback()
  await waitForDesktopReady()

  let navigation = await driver.findElements(By.css('aside nav > button'))
  assert.equal(navigation.length, 8, 'the desktop shell must expose eight navigation buttons including the tool center')
  const versionBadge = await waitForElement('[data-testid="sidebar-version-badge"]')
  assert.equal(
    (await versionBadge.getAttribute('textContent')).trim(),
    `v${tauriConfig.package.version}`,
    'the sidebar version badge must come from the packaged application version',
  )
  mkdirSync(artifactDirectory, { recursive: true })
  if (!autoStartOnly) {
    writeFileSync(
      path.join(artifactDirectory, 'sidebar-version-badge.png'),
      Buffer.from(await driver.takeScreenshot(), 'base64'),
    )
  }
  assert.equal(
    await navigation[0].getAttribute('aria-current'),
    'page',
    'the expected startup workspace must be selected',
  )

  fixtureDirectory = mkdtempSync(path.join(tmpdir(), 'long-decompress-desktop-e2e-'))
  const sourcePath = path.join(fixtureDirectory, 'roundtrip-payload.txt')
  const archivePath = path.join(fixtureDirectory, 'roundtrip-payload.zip')
  const extractedPath = path.join(
    fixtureDirectory,
    'roundtrip-payload',
    'roundtrip-payload.txt',
  )
  const payload = `Long解压 real desktop round-trip ${new Date().toISOString()}\n`
  writeFileSync(sourcePath, payload, 'utf8')

  if (autoStartOnly) {
    await (await waitForElement('[data-testid="nav-Settings"]')).click()
    await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/settings'), 30_000)
    const autoStartSwitch = await waitForElement('[data-testid="auto-start-switch"]')
    assert.equal(await autoStartSwitch.getAttribute('disabled'), null)
    assert.equal(await autoStartSwitch.getAttribute('aria-checked'), 'false')
    assert.equal(await callDesktopBridge('checkAutoStart'), false)
    await autoStartSwitch.click()
    await driver.wait(
      async () => (await autoStartSwitch.getAttribute('aria-checked')) === 'true',
      10_000,
    )
    assert.equal(await callDesktopBridge('checkAutoStart'), true)
    assert.equal(
      readAutoStartRegistryValue()?.toLowerCase(),
      `"${application}" --autostart`.toLowerCase(),
      'the startup entry must quote the exact executable and use only the dedicated activation flag',
    )
    assert.equal(
      await callDesktopBridge('setAutoStart', true),
      true,
      'enabling an already-current startup entry must be idempotent',
    )
    await autoStartSwitch.click()
    await driver.wait(
      async () => (await autoStartSwitch.getAttribute('aria-checked')) === 'false',
      10_000,
    )
    assert.equal(await callDesktopBridge('checkAutoStart'), false)
    assert.equal(readAutoStartRegistryValue(), null)

    await callDesktopBridge('requestAppExit')
    await new Promise(resolve => setTimeout(resolve, 1_000))
    try {
      await driver.quit()
    } catch {
      // The native exit can invalidate the WebDriver session first.
    }
    driver = undefined
    const remainingProcessIds = desktopApplicationProcessIds()
    for (const processId of remainingProcessIds) terminateProcessTree(processId)

    const startupProbe = path.join(fixtureDirectory, 'auto-start-visibility.marker')
    const startupProcess = spawn(
      application,
      ['--autostart', '--desktop-e2e-autostart-probe', startupProbe],
      {
        cwd: root,
        env: {
          ...process.env,
          LONG_DECOMPRESS_E2E_DATA_DIR: e2eDataDirectory,
          LONG_DECOMPRESS_E2E_INSTANCE_ID: e2eInstanceId,
        },
        stdio: 'ignore',
        windowsHide: true,
      },
    )
    try {
      await waitForStandaloneFileContent(startupProbe, 'hidden')
    } finally {
      terminateProcessTree(startupProcess.pid)
    }
    completedSuccessfully = true
    console.log('Real Windows Tauri explicit auto-start gate passed.')
  } else if (process.argv.includes('--legacy-zip-continuity-1416-only')) {
    await runLegacyZipContinuity1416Gate({ getDriver: () => driver, restart: () => restartDesktopSession({preserveProfile:true}), bridge: callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, root, application })
    completedSuccessfully = true
  } else if (process.argv.includes('--legacy-zip-output-1416-only')) {
    await runLegacyZipOutput1416Gate({ getDriver: () => driver, restart: () => restartDesktopSession({preserveProfile:true}), bridge: callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, root, application, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--legacy-zip-workspace-1416-only')) {
    await runLegacyZipWorkspace1416Gate({ driver, bridge: callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, root, application })
    completedSuccessfully = true
  } else if (process.argv.includes('--legacy-zip-input-1416-only')) {
    await runLegacyZipInput1416Gate({ driver, bridge: callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, root, application })
    completedSuccessfully = true
  } else if (process.argv.includes('--task-execution-scroll-only')) {
    await runTaskExecutionScrollGate({ driver, callDesktopBridge, waitForElement, artifactDirectory, application })
    completedSuccessfully = true
    console.log('Real Windows Tauri compression and decompression execution scrolling passed.')
  } else if (responsiveLayoutOnly) {
    await runResponsiveTaskDetailDesktopGate()
    completedSuccessfully = true
    console.log('Real Windows Tauri responsive task-detail gate passed.')
  } else if (shellPolishOnly) {
    await runShellPolishDesktopGate()
    completedSuccessfully = true
    console.log('Real Windows Tauri frameless-shell and PDF empty-state gate passed.')
  } else if (volumeRootOnly) {
    await runVolumeRootDesktopGate()
    completedSuccessfully = true
    console.log('Real Windows Tauri isolated volume-root IPC gate passed.')
  } else if (imageWorkspaceOnly) {
    await runImageWorkspaceDesktopGate()
    completedSuccessfully = true
    console.log('Real Windows Tauri B-04.5 image execution and result gate passed.')
  } else if (imageBatchOnly) {
    await runImageBatchDesktopGate()
    completedSuccessfully = true
    console.log('Real Windows Tauri B-05.2.1 100-image batch gate passed.')
  } else if (imagePickerManualOnly) {
    await runManualImagePickerDesktopGate()
    completedSuccessfully = true
    console.log('Attended real Windows Tauri B-02 native image-picker gate passed.')
  } else if (mediaRouteOnly) {
    mkdirSync(artifactDirectory, { recursive: true })
    await runVideoWorkspaceDesktopGate()
    await runPdfWorkspaceDesktopGate()
    completedSuccessfully = true
    console.log('Real video/PDF route recreation and cancellation gate passed.')
  } else if (videoWorkspaceOnly) {
    await runVideoWorkspaceDesktopGate()
    completedSuccessfully = true
    console.log('Real Windows Tauri C-05.1/C-05.3 video execution and runtime-behavior gate passed.')
  } else if (pdfWorkspaceOnly) {
    await runPdfWorkspaceDesktopGate()
    completedSuccessfully = true
  console.log('Real Windows Tauri D-04.3 PDF cancellation/batch/restart/default-reader gate passed.')
  } else if (tarTelemetryOnly) {
    await runTarTelemetryDesktopGate()
    completedSuccessfully = true
    console.log('Real Windows Tauri TAR telemetry gate passed.')
  } else if (vaultUsageOnly) {
    await runVaultUsageDesktopGate()
    completedSuccessfully = true
    console.log('Real Windows Tauri vault current-day usage gate passed.')
  } else if (encryptedRarOnly) {
    await runEncryptedRarDesktopGate()
    completedSuccessfully = true
    console.log('Real Windows Tauri encrypted RAR password gate passed.')
  } else if (hfsxOnly) {
    await runHfsxDesktopGate()
    completedSuccessfully = true
    console.log('Real Windows Tauri non-empty HFSX extraction gate passed.')
  } else if (resourcePreflightOnly) {
    await runResourcePreflightLayoutDesktopGate()
    completedSuccessfully = true
    console.log('Real Windows Tauri shared resource-preflight layout gate passed.')
  } else if (historyOnly) {
    await runHistoryDesktopGate()
    completedSuccessfully = true
    console.log('Real Windows Tauri task-history persistence gate passed.')
  } else if (savedLocationsOnly) {
    await runSavedLocationDesktopGate({ driver, waitForElement, fixtureDirectory, artifactDirectory })
    completedSuccessfully = true
    console.log('Real Windows saved-location cross-pane and reload workflow passed.')
  } else if (mediaHistoryOnly) {
    await runMediaHistoryDesktopGate({ driver, bridge: callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, root, binarySha256: fileSha256(application) })
    completedSuccessfully = true
    console.log('Real Windows image/video/PDF history retry workflow passed.')
  } else if (optimizationOnly) {
    await runOptimizationDesktopGate({ driver, bridge: callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, binarySha256: fileSha256(application) })
    completedSuccessfully = true
    console.log('Real Windows optimization user workflow passed.')
  } else if (zipTelemetryOnly) {
    await runZipTelemetryDesktopGate()
    completedSuccessfully = true
    console.log('Real Windows Tauri ZIP telemetry gate passed.')
  } else if (process.argv.includes('--archive-performance-only')) {
    const invoke = async (command, args) => {
      const result = await driver.executeAsyncScript(`
        const [cmd,args,done]=arguments;
        const ids=crypto.getRandomValues(new Uint32Array(2));
        const cleanup=()=>ids.forEach(id=>Reflect.deleteProperty(window,'_'+id));
        window['_'+ids[0]]=value=>{cleanup();done({ok:true,value})};
        window['_'+ids[1]]=error=>{cleanup();done({ok:false,error:String(error)})};
        window.__TAURI_IPC__({cmd,...args,callback:ids[0],error:ids[1]});
      `, command, args)
      assert.ok(result.ok, result.error)
      return result.value
    }
    await runArchivePerformanceGate({ invoke, fixtureDirectory, artifactDirectory, application, buildKind: 'debug-desktop-e2e' })
    completedSuccessfully = true
  } else if (process.argv.includes('--zip-output-only')) {
    await runZipOutput1414Gate({ driver, bridge: callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, bundledSevenZip, application })
    completedSuccessfully = true
  } else if (process.argv.includes('--partial-zip-only')) {
    await runPartialZip1413Gate({ driver, bridge: callDesktopBridge, failure: callDesktopBridgeFailure, waitForElement, fixtureDirectory, artifactDirectory, bundledSevenZip, application, forwardContextAction })
  } else if (process.argv.includes('--lzip-only')) {
    await runLzip1412Gate({ driver, bridge: callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, bundledSevenZip, application, root })
    completedSuccessfully = true
  } else if (process.argv.includes('--aes-1521-only')) {
    await runAes1521Gate({ driver, bridge: callDesktopBridge, waitForElement, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if ((process.argv.includes('--explorer-checksums-1528-only') || process.argv.includes('--explorer-checksums-1528-polish-only'))) {
    const startupArgs = prepareExplorerChecksum1528Startup(root)
    forwardContextAction(startupArgs[0],startupArgs.slice(1))
    await runExplorerChecksum1528Gate({driver,bridge:callDesktopBridge,waitForElement,artifactDirectory,application,root,forwardContextAction})
    completedSuccessfully = true
  } else if (process.argv.includes('--zpaq-diff-1537-only')) {
    await runZpaqDiff1537Gate({ driver, bridge: callDesktopBridge, waitForElement, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--zpaq-incremental-1536-only')) {
    await runZpaqIncremental1536Gate({ driver, bridge: callDesktopBridge, waitForElement, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--zip-lzma-1538-only')) {
    await runZipLzma1538Gate({ driver, bridge: callDesktopBridge, waitForElement, artifactDirectory, application, root, bundledSevenZip })
  } else if (process.argv.includes('--zip-ppmd-1535-only')) {
    await runZipPpmd1535Gate({ driver, bridge: callDesktopBridge, waitForElement, artifactDirectory, application, root, bundledSevenZip })
  } else if (process.argv.includes('--zip-bzip2-1534-only')) {
    await runZipBzip1534Gate({ driver, bridge: callDesktopBridge, waitForElement, artifactDirectory, application, root, bundledSevenZip })
  } else if (process.argv.includes('--release-ui-160-only')) {
    await runReleaseUi160Gate({driver,bridge:callDesktopBridge,application,root})
    completedSuccessfully = true
  } else if (process.argv.includes('--settings-update-themes-only')) {
    await runSettingsUpdateThemesGate({driver,bridge:callDesktopBridge,application,root,forwardContextAction})
    completedSuccessfully = true
  } else if (process.argv.includes('--page-ui-review-only')) {
    await runPageUiReview({driver,bridge:callDesktopBridge,application,root})
    completedSuccessfully = true
  } else if ((process.argv.includes('--dual-pane-archives-only') || process.argv.includes('--dual-pane-archives-layout-only'))) {
    await runDualPaneArchivesUiGate({driver,bridge:callDesktopBridge,application,root})
    completedSuccessfully = true
  } else if ((process.argv.includes('--compact-modules-only') || process.argv.includes('--compact-modules-layout-only'))) {
    await runCompactModulesUiGate({driver,bridge:callDesktopBridge,application,root,dataDirectory:e2eDataDirectory})
    completedSuccessfully = true
  } else if (process.argv.includes('--sevenz-solid-deflate-prefix-1637-only')) {
    await runSevenzSolidDeflatePrefix1637Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--sevenz-deflate-text-prefix-1636-only')) {
    await runSevenzDeflatePrefix1636Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--sevenz-solid-deflate-preview-1635-only')) {
    await runSevenzSolidDeflate1635Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--sevenz-password-deflate-preview-1634-only')) {
    await runSevenzPasswordDeflate1634Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--updater-download-176-only')) {
    await runUpdaterDownload176Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--tar-lzo-prefix-rescue-175-only')) {
    await runTarLzoPrefix175Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--lzop-prefix-rescue-174-only')) {
    await runLzopPrefix174Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--lzop-numeric-create-173-ui-only')) {
    await runLzopVolumesUiFinal173({ driver, bridge: callDesktopBridge, root, application })
  } else if (process.argv.includes('--lzop-numeric-create-173-only')) {
    await runLzopVolumes173Gate({ driver, bridge: callDesktopBridge, root, application })
  } else if (process.argv.includes('--lzop-multi-create-172-only')) {
    await runLzopMembers172Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--tar-lzo-create-171-ui-only')) {
    await runTarLzoUiFinal171({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--tar-lzo-create-171-only')) {
    await runTarLzoCreate171Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--lzop-create-1662-only')) {
    await runLzopCreate1662Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--lzop-paths-names-1661-ui-only')) {
    await runLzopFinal1661Gate({driver,root,application})
  } else if (process.argv.includes('--lzop-paths-names-1661-only')) {
    await runLzopPaths1661Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--lzop-name-1660-only')) {
    await runLzopName1660Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--lzop-members-read-1660-only')) {
    await runLzopMembers1660Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--lzop-numeric-read-1659-only')) {
    await runLzopNumeric1659Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--tar-lzo-read-convert-1658-only')) {
    await runTarLzo1658Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--lzop-read-convert-1657-only')) {
    await runLzop1657Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--sevenz-riscv-bcj-create-1656-only')) {
    await runSevenzRiscvBcj1656Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--sevenz-arm64-bcj-create-1655-only')) {
    await runSevenzArm64Bcj1655Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--sevenz-arm-thumb-bcj-create-1654-only')) {
    await runSevenzArmThumbBcj1654Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--sevenz-arm32-bcj-create-1653-only')) {
    await runSevenzArm32Bcj1653Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--sevenz-x86-bcj-create-1652-only')) {
    await runSevenzBcj1652Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--sevenz-delta-create-1651-only')) {
    await runSevenzDelta1651Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--zip-store-create-1650-only')) {
    await runZipStore1650Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--sevenz-copy-create-1649-only')) {
    await runSevenzCopy1649Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--sevenz-ppmd-create-1648-only')) {
    await runSevenzPpmd1648Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--sevenz-deflate-create-1647-only')) {
    await runSevenzDeflate1647Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--sevenz-compression-methods-1646-only')) {
    await runSevenzMethods1646Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--sevenz-bzip2-text-prefix-1645-only')) {
    await runSevenzBzip2Prefix1645Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--sevenz-bzip2-preview-1644-only')) {
    await runSevenzBzip21644Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--sevenz-solid-deflate64-prefix-1643-only')) {
    await runSevenzSolidDeflate64Prefix1643Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--sevenz-deflate64-text-prefix-1642-only')) {
    await runSevenzDeflate64Prefix1642Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--sevenz-password-solid-deflate64-preview-1641-only')) {
    await runSevenzPasswordSolidDeflate641641Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--sevenz-solid-deflate64-preview-1640-only')) {
    await runSevenzSolidDeflate641640Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--sevenz-password-deflate64-preview-1639-only')) {
    await runSevenzPasswordDeflate641639Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--sevenz-deflate64-preview-1638-only')) {
    await runSevenzDeflate641638Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--sevenz-deflate-preview-1633-only')) {
    await runSevenzDeflate1633Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--sevenz-solid-ppmd-text-prefix-1632-only')) {
    await runSevenzSolidPpmdPrefix1632Gate({driver,bridge:callDesktopBridge,root,application})
  } else if (process.argv.includes('--sevenz-ppmd-text-prefix-1631-only')) {
    await runSevenzPpmdPrefix1631Gate({driver,bridge:callDesktopBridge,root,application})
    completedSuccessfully = true
  } else if (process.argv.includes('--sevenz-password-solid-ppmd-preview-1630-only')) {
    await runSevenzPasswordSolidPpmd1630Gate({driver,bridge:callDesktopBridge,root,application})
    completedSuccessfully = true
  } else if (process.argv.includes('--sevenz-solid-ppmd-preview-1629-only')) {
    await runSevenzSolidPpmd1629Gate({driver,bridge:callDesktopBridge,root,application})
    completedSuccessfully = true
  } else if (process.argv.includes('--sevenz-password-ppmd-preview-1628-only')) {
    await runSevenzPasswordPpmd1628Gate({driver,bridge:callDesktopBridge,root,application})
    completedSuccessfully = true
  } else if (process.argv.includes('--sevenz-ppmd-preview-1627-only')) {
    await runSevenzImage1627Gate({driver,bridge:callDesktopBridge,root,application})
    completedSuccessfully = true
  } else if (process.argv.includes('--sevenz-encrypted-solid-text-prefix-1626-only')) {
    await runSevenzTextPrefix1626Gate({driver,bridge:callDesktopBridge,root,application})
    completedSuccessfully=true
  } else if (process.argv.includes('--sevenz-solid-text-prefix-1625-only')) {
    await runSevenzTextPrefix1625Gate({driver,bridge:callDesktopBridge,root,application})
    completedSuccessfully=true
  } else if (process.argv.includes('--sevenz-password-text-prefix-1624-only')) {
    await runSevenzTextPrefix1624Gate({driver,bridge:callDesktopBridge,root,application})
    completedSuccessfully=true
  } else if (process.argv.includes('--sevenz-text-prefix-1623-only')) {
    await runSevenzTextPrefix1623Gate({driver,bridge:callDesktopBridge,root,application})
    completedSuccessfully=true
  } else if (process.argv.includes('--sevenz-encrypted-solid-image-1622-only')) {
    await runSevenzEncryptedSolidImage1622Gate({driver,bridge:callDesktopBridge,root,application})
    completedSuccessfully=true
  } else if (process.argv.includes('--sevenz-encrypted-solid-text-1621-only')) {
    await runSevenzEncryptedSolidText1621Gate({driver,bridge:callDesktopBridge,root,application})
    completedSuccessfully=true
  } else if (process.argv.includes('--sevenz-solid-image-1620-only')) {
    await runSevenzSolidImage1620Gate({driver,bridge:callDesktopBridge,root,application})
    completedSuccessfully=true
  } else if (process.argv.includes('--sevenz-solid-text-1619-only')) {
    await runSevenzSolidText1619Gate({driver,bridge:callDesktopBridge,root,application})
    completedSuccessfully=true
  } else if (process.argv.includes('--sevenz-image-1618-only')) {
    await runSevenzImage1618Gate({driver,bridge:callDesktopBridge,root,application})
    completedSuccessfully = true
  } else if (process.argv.includes('--sevenz-text-1617-only')) {
    await runSevenzText1617Gate({driver,bridge:callDesktopBridge,root,application})
    completedSuccessfully = true
  } else if (process.argv.includes('--egg-prefix-1616-only')) {
    await runEggPrefix1616Gate({driver,bridge:callDesktopBridge,root,application})
    completedSuccessfully = true
  } else if (process.argv.includes('--egg-solid-image-1615-only')) {
    await runEggSolidImage1615Gate({driver,bridge:callDesktopBridge,root,application})
    completedSuccessfully = true
  } else if (process.argv.includes('--egg-solid-text-1614-only')) {
    await runEggSolidText1614Gate({driver,bridge:callDesktopBridge,root,application})
    completedSuccessfully = true
  } else if (process.argv.includes('--egg-image-1613-only')) {
    await runEggImage1613Gate({driver,bridge:callDesktopBridge,root,application})
    completedSuccessfully = true
  } else if (process.argv.includes('--egg-text-1612-only')) {
    await runEggText1612Gate({driver,bridge:callDesktopBridge,root,application})
    completedSuccessfully = true
  } else if (process.argv.includes('--alz-prefix-1611-only')) {
    await runAlzPrefix1611Gate({driver,bridge:callDesktopBridge,root,application})
    completedSuccessfully = true
  } else if (process.argv.includes('--alz-image-1610-only')) {
    await runAlzImage1610Gate({driver,bridge:callDesktopBridge,root,application})
    completedSuccessfully = true
  } else if (process.argv.includes('--alz-text-169-only')) {
    await runAlzText169Gate({driver,bridge:callDesktopBridge,root,application})
    completedSuccessfully = true
  } else if (process.argv.includes('--alz-bounded-168-only')) {
    await runAlzBounded168Gate({driver,bridge:callDesktopBridge,application,root,bundledSevenZip})
    completedSuccessfully = true
  } else if (process.argv.includes('--tools-center-167-only') || process.argv.includes('--tools-center-167-layout-only')) {
    await runToolsCenter167Gate({driver,bridge:callDesktopBridge,root,application,bundledSevenZip,forwardContextAction})
    completedSuccessfully = true
  } else if (process.argv.includes('--window-memory-166-only') || process.argv.includes('--window-memory-166-resize-only')) {
    await runWindowMemory166Gate({getDriver:()=>driver,restart:restartDesktopSession,bridge:callDesktopBridge,root,application,dataDirectory:e2eDataDirectory,readNativeRect:readNativeApplicationWindowRect,forwardContextAction})
    completedSuccessfully = true
  } else if (process.argv.includes('--alz-bzip2-165-only')) {
    await runAlzBzip2165Gate({driver,bridge:callDesktopBridge,waitForElement,application,root})
    completedSuccessfully = true
  } else if (process.argv.includes('--zpaq-retrieval-164-only')) {
    await runZpaqRetrieval164Gate({driver,getDriver:()=>driver,restart:restartDesktopSession,bridge:callDesktopBridge,application,root})
  } else if (process.argv.includes('--zpaq-block-163-only')) {
    await runZpaqBlock163Gate({driver,bridge:callDesktopBridge,application,root})
    completedSuccessfully = true
  } else if (process.argv.includes('--zpaq-tail-162-only')) {
    await runZpaqTail162Gate({driver,bridge:callDesktopBridge,application,root})
    completedSuccessfully = true
  } else if (process.argv.includes('--zpaq-native-161-only')) {
    await runZpaqNative161Gate({driver,bridge:callDesktopBridge,application,root})
    completedSuccessfully = true
  } else if (process.argv.includes('--zpaq-native-1564-only')) {
    await runZpaqNative1564Gate({driver,getDriver:()=>driver,restart:restartDesktopSession,bridge:callDesktopBridge,artifactDirectory,application,root,dataDirectory:e2eDataDirectory})
    completedSuccessfully = true
  } else if (process.argv.includes('--zip-xz-1563-only')) {
    await runZipXz1563Gate({driver,getDriver:()=>driver,restart:restartDesktopSession,bridge:callDesktopBridge,artifactDirectory,application,root,dataDirectory:e2eDataDirectory})
  } else if (process.argv.includes('--zip-ppmd-1562-only')) {
    await runZipPpmd1562Gate({driver,getDriver:()=>driver,restart:restartDesktopSession,bridge:callDesktopBridge,artifactDirectory,application,root,dataDirectory:e2eDataDirectory})
  } else if (process.argv.includes('--zip-zstd-1561-only')) {
    await runZipZstd1561Gate({driver,getDriver:()=>driver,restart:restartDesktopSession,bridge:callDesktopBridge,artifactDirectory,application,root,dataDirectory:e2eDataDirectory})
  } else if (process.argv.includes('--zip-lzma-1560-only')) {
    await runZipLzma1560Gate({driver,getDriver:()=>driver,restart:restartDesktopSession,bridge:callDesktopBridge,artifactDirectory,application,root,dataDirectory:e2eDataDirectory})
    completedSuccessfully = true
  } else if (process.argv.includes('--zip-bzip2-1559-only')) {
    await runZipBzip1559Gate({driver,getDriver:()=>driver,restart:restartDesktopSession,bridge:callDesktopBridge,artifactDirectory,application,root,dataDirectory:e2eDataDirectory})
    completedSuccessfully = true
  } else if (process.argv.includes('--reader-1558-only')) {
    await runReader1558Gate({driver,getDriver:()=>driver,restart:restartDesktopSession,bridge:callDesktopBridge,artifactDirectory,application,root})
    completedSuccessfully = true
  } else if (process.argv.includes('--reader-1557-only')) {
    await runReader1557Gate({driver,bridge:callDesktopBridge,artifactDirectory,application,root})
    completedSuccessfully = true
  } else if (process.argv.includes('--comparison-1556-only')) {
    await runComparison1556Gate({driver,getDriver:()=>driver,restart:restartDesktopSession,bridge:callDesktopBridge,artifactDirectory,application,root,dataDirectory:e2eDataDirectory})
    completedSuccessfully = true
  } else if (process.argv.includes('--comparison-1555-only')) {
    await runComparison1555Gate({driver,getDriver:()=>driver,restart:restartDesktopSession,bridge:callDesktopBridge,artifactDirectory,application,root,dataDirectory:e2eDataDirectory})
    completedSuccessfully = true
  } else if (process.argv.includes('--comparison-1554-only')) {
    await runComparison1554Gate({driver,getDriver:()=>driver,restart:restartDesktopSession,bridge:callDesktopBridge,artifactDirectory,application,root,dataDirectory:e2eDataDirectory})
    completedSuccessfully = true
  } else if (process.argv.includes('--workflow-1553-only')) {
    await runWorkflow1553Gate({ driver, getDriver:()=>driver, restart:restartDesktopSession, bridge:callDesktopBridge, artifactDirectory, application, root, dataDirectory:e2eDataDirectory })
    completedSuccessfully = true
  } else if (process.argv.includes('--workflow-1552-only')) {
    await runWorkflow1552Gate({ driver, getDriver:()=>driver, restart:restartDesktopSession, bridge:callDesktopBridge, artifactDirectory, application, root, dataDirectory:e2eDataDirectory })
    completedSuccessfully = true
  } else if (process.argv.includes('--workflow-1551-only')) {
    await runWorkflow1551Gate({ driver, getDriver:()=>driver, restart:restartDesktopSession, bridge:callDesktopBridge, artifactDirectory, application, root, dataDirectory:e2eDataDirectory })
    completedSuccessfully = true
  } else if (process.argv.includes('--workflow-1550-only')) {
    await runWorkflow1550Gate({ driver, getDriver:()=>driver, restart:restartDesktopSession, bridge:callDesktopBridge, artifactDirectory, application, root, dataDirectory:e2eDataDirectory })
    completedSuccessfully = true
  } else if (process.argv.includes('--library-1549-only')) {
    await runLibrary1549Gate({ driver, getDriver:()=>driver, restart:restartDesktopSession, bridge:callDesktopBridge, artifactDirectory, application, root, dataDirectory:e2eDataDirectory })
    completedSuccessfully = true
  } else if (process.argv.includes('--library-1548-only')) {
    await runLibrary1548Gate({ driver, getDriver:()=>driver, restart:restartDesktopSession, bridge:callDesktopBridge, artifactDirectory, application, root, dataDirectory:e2eDataDirectory })
    completedSuccessfully = true
  } else if (process.argv.includes('--library-1547-only')) {
    await runLibrary1547Gate({ driver, getDriver:()=>driver, restart:restartDesktopSession, bridge:callDesktopBridge, artifactDirectory, application, root })
    completedSuccessfully = true
  } else if (process.argv.includes('--zip-edit-1546-only')) {
    await runZipEdit1546Gate({ driver, getDriver:()=>driver, restart:restartDesktopSession, bridge:callDesktopBridge, artifactDirectory, application, root, bundledSevenZip, dataDirectory:e2eDataDirectory })
    completedSuccessfully = true
  } else if (process.argv.includes('--zip-edit-1545-only')) {
    await runZipEdit1545Gate({ driver, bridge: callDesktopBridge, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--zip-edit-1544-only')) {
    await runZipEdit1544Gate({ driver, bridge: callDesktopBridge, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--batch-results-1543-only')) {
    await runBatchResults1543Gate({ driver, bridge: callDesktopBridge, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--failure-recovery-1542-only')) {
    await runFailureRecovery1542Gate({ driver, bridge: callDesktopBridge, waitForElement, artifactDirectory, application, root, bundledSevenZip })
  } else if (process.argv.includes('--purpose-presets-1541-only')) {
    await runPurposePresets1541Gate({ driver, bridge: callDesktopBridge, waitForElement, artifactDirectory, application, root, bundledSevenZip })
  } else if (process.argv.includes('--swm-create-1540-only')) {
    await runSwmCreate1540Gate({ driver, bridge: callDesktopBridge, waitForElement, artifactDirectory, application, root, bundledSevenZip })
  } else if (process.argv.includes('--wim-solid-1539-only')) {
    await runWimSolid1539Gate({ driver, bridge: callDesktopBridge, waitForElement, artifactDirectory, application, root, bundledSevenZip })
  } else if (process.argv.includes('--wim-lzms-1533-only')) {
    await runWimLzms1533Gate({ driver, bridge: callDesktopBridge, waitForElement, artifactDirectory, application, root, bundledSevenZip })
  } else if (process.argv.includes('--wim-lzx-1532-only')) {
    await runWimLzx1532Gate({ driver, bridge: callDesktopBridge, waitForElement, artifactDirectory, application, root, bundledSevenZip })
  } else if (process.argv.includes('--wim-xpress-1531-only')) {
    await runWimXpress1531Gate({ driver, bridge: callDesktopBridge, waitForElement, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--zpaq-snapshots-1530-only')) {
    await runZpaqSnapshots1530Gate({ driver, bridge: callDesktopBridge, waitForElement, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--native-swm-1529-only')) {
    await runSwm1529Gate({ driver, bridge: callDesktopBridge, waitForElement, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--wim-volumes-1527-only')) {
    await runWimVolumes1527Gate({ driver, bridge: callDesktopBridge, waitForElement, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--zpaq-volumes-1526-only')) {
    await runZpaqVolumes1526Gate({ driver, bridge: callDesktopBridge, waitForElement, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--result-checksums-1525-only')) {
    await runResultChecksums1525Gate({ driver, bridge: callDesktopBridge, waitForElement, artifactDirectory, application, root })
    completedSuccessfully = true
  } else if (process.argv.includes('--tar-lzma-1524-only')) {
    await runTarLzma1524Gate({ driver, bridge: callDesktopBridge, waitForElement, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--lzma-1523-only')) {
    await runLzma1523Gate({ driver, bridge: callDesktopBridge, waitForElement, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--lzip-1520-only')) {
    await runLzip1520Gate({ driver, bridge: callDesktopBridge, waitForElement, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--checksum-1522-only')) {
    await runChecksum1522Gate({ driver, bridge: callDesktopBridge, waitForElement, artifactDirectory, application, root })
    completedSuccessfully = true
  } else if (process.argv.includes('--checksum-1519-only')) {
    await runChecksum1519Gate({ driver, bridge: callDesktopBridge, waitForElement, artifactDirectory, application, root })
    completedSuccessfully = true
  } else if (process.argv.includes('--aes-1518-only')) {
    await runAes1518Gate({ driver, bridge: callDesktopBridge, waitForElement, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--multistream-1517-only')) {
    await runMultistream1517Gate({ driver, bridge: callDesktopBridge, waitForElement, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--io-1516-only')) {
    await runIo1516Gate({ driver, bridge: callDesktopBridge, waitForElement, artifactDirectory, application, root })
    completedSuccessfully = true
  } else if (process.argv.includes('--zip64-1515-only')) {
    await runZip641515Gate({ driver, bridge: callDesktopBridge, waitForElement, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--tar-1514-only')) {
    await runTar1514Gate({ driver, bridge: callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--tar-1513-only')) {
    await runTar1513Gate({ driver, bridge: callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--alz-1512-only')) {
    await runAlz1512Gate({ driver, bridge: callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--egg-1511-only')) {
    await runEgg1511Gate({ driver, bridge: callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--egg-1510-only')) {
    await runEgg1510Gate({ driver, bridge: callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--rar-159-only')) {
    await runRar159Gate({ driver, bridge: callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--sfx-158-only')) {
    await runSfx158Gate({ driver, bridge: callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--sevenz-157-only')) {
    await runSevenz157Gate({ driver, bridge: callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--rar-156-only')) {
    await runRar156Gate({ driver, bridge: callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, application, root })
    completedSuccessfully = true
  } else if (process.argv.includes('--sfx-155-only')) {
    await runSfx155Gate({ driver, bridge: callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--egg-154-only')) {
    await runEgg154Gate({ driver, bridge: callDesktopBridge, failure: callDesktopBridgeFailure, waitForElement, fixtureDirectory, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--egg-153-only')) {
    await runEgg153Gate({ driver, bridge: callDesktopBridge, failure: callDesktopBridgeFailure, waitForElement, fixtureDirectory, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--alz-152-only')) {
    await runAlz152Gate({ driver, bridge: callDesktopBridge, failure: callDesktopBridgeFailure, waitForElement, fixtureDirectory, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--zpaq-151-only')) {
    await runZpaq151Gate({ driver, bridge: callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, application, root })
    completedSuccessfully = true
  } else if (process.argv.includes('--zpaq-150-only')) {
    await runZpaq150Gate({ driver, bridge: callDesktopBridge, failure: callDesktopBridgeFailure, waitForElement, fixtureDirectory, artifactDirectory, application, root, bundledSevenZip })
    completedSuccessfully = true
  } else if (process.argv.includes('--zip-partial-1420-only')) {
    await runZipPartial1420Gate({ driver, bridge: callDesktopBridge, failure: callDesktopBridgeFailure, waitForElement, fixtureDirectory, artifactDirectory, application, root, bundledSevenZip, forwardContextAction })
    completedSuccessfully = true
  } else if (process.argv.includes('--rar4-1419-only')) {
    await runRar41419Gate({ driver, bridge: callDesktopBridge, failure: callDesktopBridgeFailure, waitForElement, fixtureDirectory, artifactDirectory, application, root, forwardContextAction })
    completedSuccessfully = true
  } else if (process.argv.includes('--standard-zipx-1418-only')) {
    await runStandardZipx1418Gate({ driver, bridge: callDesktopBridge, failure: callDesktopBridgeFailure, waitForElement, fixtureDirectory, artifactDirectory, application, root })
    completedSuccessfully = true
  } else if (process.argv.includes('--haozip-forum-7z-1417-only')) {
    await runHaozipForum7z1417Gate({ driver, bridge: callDesktopBridge, failure: callDesktopBridgeFailure, waitForElement, fixtureDirectory, artifactDirectory, application, bundledSevenZip, root })
    completedSuccessfully = true
  } else if (process.argv.includes('--seven-zip-browser-1417-only')) {
    await runSevenZipBrowser1417Gate({ driver, bridge: callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, application, root })
    completedSuccessfully = true
  } else if (process.argv.includes('--haozip-forum-encrypted-only')) {
    assert.ok(process.env.LONG_HAOZIP_FORUM_MANIFEST,'requires prepared inputs and genuine GUI forum volumes via LONG_HAOZIP_FORUM_MANIFEST')
    await runHaozipZipcrypto1411Gate({ driver, bridge: callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, bundledSevenZip, application, root, forumManifestPath: process.env.LONG_HAOZIP_FORUM_MANIFEST })
    completedSuccessfully = true
  } else if (process.argv.includes('--haozip-zipcrypto-only')) {
    await runHaozipZipcrypto1411Gate({ driver, bridge: callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, bundledSevenZip, application, root })
    completedSuccessfully = true
  } else if (process.argv.includes('--haozip-only')) {
    await runHaozip1411Gate({ driver, bridge: callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, bundledSevenZip, application, root })
    completedSuccessfully = true
  } else if (process.argv.includes('--sfx-only')) {
    await runSfx1411Gate({ driver, bridge: callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, bundledSevenZip, application, root })
    completedSuccessfully = true
  } else if (process.argv.includes('--zip-selection-only')) {
    await runZipSelection1410Gate({ driver, bridge: callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, bundledSevenZip, application, root })
    completedSuccessfully = true
  } else if (process.argv.includes('--archive-continuity-only')) {
    await runArchiveContinuityGate({ getDriver: () => driver, restart: () => restartDesktopSession({preserveProfile:true}), bridge: callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, bundledSevenZip, application, forwardContextAction })
    completedSuccessfully = true
    console.log('Archive recovery navigation, same-profile restart, password refill and extraction passed.')
  } else if (process.argv.includes('--archive-recovery-upgrade-only')) {
    await runArchiveRecoveryUpgradeGate({ driver, bridge: callDesktopBridge, failure: callDesktopBridgeFailure, waitForElement, fixtureDirectory, artifactDirectory, bundledSevenZip, application, forwardContextAction })
    completedSuccessfully = true
    console.log('Standard ZIP rescue, recovery-volume creation and batch recovery workflows passed.')
  } else if (process.argv.includes('--rar-recovery-only')) {
    await runRarRecoveryGate({ driver, bridge: callDesktopBridge, failure: callDesktopBridgeFailure, waitForElement, fixtureDirectory, artifactDirectory, bundledSevenZip, application, forwardContextAction })
    completedSuccessfully = true
    console.log('RAR repair, recovery protection and Explorer-to-extraction workflow passed.')
  } else if (process.argv.includes('--failure-zip-recovery-only')) {
    await runFailureZipRecoveryGate({ driver, bridge: callDesktopBridge, failure: callDesktopBridgeFailure, waitForElement, fixtureDirectory, artifactDirectory, bundledSevenZip, application })
    completedSuccessfully = true
    console.log('Failure correction and lost-directory password ZIP rescue passed.')
  } else if (process.argv.includes('--password-rescue-formats-only')) {
    await runPasswordRescueFormatsGate({ driver, bridge: callDesktopBridge, failure: callDesktopBridgeFailure, waitForElement, fixtureDirectory, artifactDirectory, bundledSevenZip, application })
    completedSuccessfully = true
    console.log('Password ZIP rescue and new readonly formats user workflows passed.')
  } else if (process.argv.includes('--zip-recovery-only')) {
    await runZipRecoveryDesktopGate({ driver, bridge: callDesktopBridge, failure: callDesktopBridgeFailure, waitForElement, fixtureDirectory, artifactDirectory, bundledSevenZip, application })
    completedSuccessfully = true
    console.log('ZIP recovery real user workflows passed.')
  } else if (process.argv.includes('--password-compatibility-only')) {
    const diagnose = async (filePath, password) => {
      const result = await driver.executeAsyncScript(`const [filePath,password,done]=arguments, ids=crypto.getRandomValues(new Uint32Array(2));
        const clean=()=>ids.forEach(id=>Reflect.deleteProperty(window,'_'+id));
        window['_'+ids[0]]=value=>{clean();done({ok:true,value})};window['_'+ids[1]]=error=>{clean();done({ok:false,error})};
        window.__TAURI_IPC__({cmd:'diagnose_archive',diagnosticId:'compat-'+Date.now(),filePath,password,callback:ids[0],error:ids[1]});`, filePath,password)
      assert.ok(result.ok, JSON.stringify(result.error)); return result.value
    }
    await runArchivePasswordCompatibilityGate({ bridge: callDesktopBridge, failure: callDesktopBridgeFailure, fixtureDirectory, artifactDirectory, bundledSevenZip, root, diagnose })
    completedSuccessfully = true
    console.log('Archive password/algorithm/volume compatibility checks passed.')
  } else if (process.argv.includes('--zip-codecs-only')) {
    await runZipCodecGate({ bridge: callDesktopBridge, failure: callDesktopBridgeFailure, fixtureDirectory, artifactDirectory, bundledSevenZip })
    completedSuccessfully = true
    console.log('ZIP codec and encryption compatibility matrix passed.')
  } else if (process.argv.includes('--zipcrypto-only')) {
    for (const [zipEncoding, password] of [['utf8', 'legacy-password'], ['windows_local', '中文密码 + !测试']]) {
      await runPasswordSplitCreationGate({ driver, callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory,
        bundledSevenZip, zipEncryption: 'zipcrypto', zipEncoding, password })
    }
    completedSuccessfully = true
    console.log('ZIP ZipCrypto UI creation and independent compatibility gate passed.')
  } else if (process.argv.includes('--standard-zip-create-only')) {
    await runStandardZipCreateDesktopGate({ driver, callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, bundledSevenZip })
    completedSuccessfully = true
    console.log('Standard ZIP creation, conversion and profile user workflows passed.')
  } else if (process.argv.includes('--diagnosis-reliability-only')) {
    await runArchiveDiagnosisReliabilityGate({ driver, bridge: callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, bundledSevenZip, root, application })
    completedSuccessfully = true
    console.log('Archive diagnosis real user workflows passed.')
  } else if (process.argv.includes('--standard-zip-only')) {
    await runStandardZipDesktopGate({ driver, bridge: callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, bundledSevenZip, root })
    completedSuccessfully = true
    console.log('Standard ZIP disks user workflow passed.')
  } else if (process.argv.includes('--archive-upgrade-only')) {
    await runArchiveUpgradeGate({ driver, bridge: callDesktopBridge, failure: callDesktopBridgeFailure, fixtureDirectory, artifactDirectory, bundledSevenZip })
    completedSuccessfully = true
    console.log('Real archive upgrade roundtrips passed.')
  } else if (process.argv.includes('--archive-conversion-only')) {
    await runArchiveConversionGate({ driver, waitForElement, bridge: callDesktopBridge, failure: callDesktopBridgeFailure, fixtureDirectory, artifactDirectory, bundledSevenZip })
    completedSuccessfully = true
    console.log('Real archive conversion command gate passed.')
  } else if (numericZipPasswordOnly) {
    await runSevenZipVolumeUiGate({ driver, callDesktopBridge, waitForElement, runFixtureCommand, bundledSevenZip, fixtureDirectory, artifactDirectory })
    await runPasswordSplitCreationGate({ driver, callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory })
    const source = path.join(fixtureDirectory, '中文内容.txt')
    const archive = path.join(fixtureDirectory, '密码分卷.zip')
    const password = '中文密码 + !测试'
    const payload = '真实桌面数字分卷载荷\n'.repeat(200)
    writeFileSync(source, payload, 'utf8')
    const taskId = await callDesktopBridge('startZipTelemetryCompression', source, archive, password)
    await driver.wait(async () => (await callDesktopBridge('archiveFlowAuditState')).zipDone, 60_000)
    assert.equal(await callDesktopBridge('taskStatus', taskId), 'completed')
    const bytes = readFileSync(archive)
    const parts = []
    for (let offset = 0, index = 1; offset < bytes.length; offset += 37, index++) {
      const part = `${archive}.${String(index).padStart(3, '0')}`
      writeFileSync(part, bytes.subarray(offset, offset + 37))
      parts.push(part)
    }
    assert.ok(parts.length > 2)
    const output = path.join(fixtureDirectory, '数字卷输出')
    mkdirSync(output)
    writeFileSync(path.join(output, '中文内容.txt'), '保留原文件', 'utf8')
    await callDesktopBridge('extractArchive', parts[0], output, password)
    assert.equal(readFileSync(path.join(output, '中文内容.txt'), 'utf8'), '保留原文件')
    assert.equal(readFileSync(path.join(output, '中文内容 (1).txt'), 'utf8'), payload)
    const wrongOutput = path.join(fixtureDirectory, '错误密码输出')
    const wrong = await callDesktopBridgeFailure('extractArchive', parts[0], wrongOutput, 'wrong')
    assert.match(wrong, /密码|password/i)
    assert.ok(!existsSync(path.join(wrongOutput, '中文内容.txt')))
    const missingPart = parts[1]
    const savedPart = readFileSync(missingPart)
    // Only remove the exact synthetic volume created by this scenario.
    rmSync(missingPart)
    const missing = await callDesktopBridgeFailure('extractArchive', parts[0], path.join(fixtureDirectory, '缺卷输出'), password)
    assert.match(missing, /missing|缺|不完整/i)
    writeFileSync(missingPart, savedPart)
    // Exercise the product queue and retry UI, not the extraction bridge.
    await callDesktopBridge('clearTasks')
    await (await waitForElement('[data-testid="nav-Decompress"]')).click()
    await waitForElement('[data-testid="decompression-header"]')
    await callDesktopBridge('queueDesktopDialogSelections', [[parts[0]]])
    await (await waitForElement('[data-testid="dropzone-file"]')).click()
    await driver.wait(async () => (await driver.findElements(By.css('[data-testid="task-row"]'))).length === 1, 15_000)
    await (await waitForElement('[data-testid="output-options"] > summary')).click()
    const recycle = await waitForElement('[data-testid="global-recycle-source-switch"]')
    if (await recycle.getAttribute('aria-checked') === 'true') await recycle.click()
    const startQueue = () => driver.findElement(By.xpath('//header[@data-testid="decompression-header"]//button[contains(., "开始解压队列")]'))
    await (await startQueue()).click()
    const passwordInput = await waitForElement('.task-password-cell input')
    const original = await driver.wait(async () => (await callDesktopBridge('taskHistory')).find(record => record.sourcePaths.includes(parts[0])), 30_000)
    assert.equal(original.status, 'failed', 'missing password must preserve its original failed history')
    await passwordInput.sendKeys(password)
    assert.equal(await passwordInput.getAttribute('value'), password, 'typing must retain every password space')
    assert.equal(await (await driver.findElement(By.css('[data-testid="task-row"]'))).getAttribute('aria-expanded'), 'false',
      'typing a password must not expand the task row')
    writeFileSync(path.join(artifactDirectory, 'numeric-zip-password-input.png'), Buffer.from(await driver.takeScreenshot(), 'base64'))
    await (await driver.findElement(By.css('.task-password-cell button:last-child'))).click()
    const retryPanel = await waitForElement('[data-testid="failed-extraction-retry"]')
    const retryOutput = path.join(fixtureDirectory, '用户选择输出')
    mkdirSync(retryOutput)
    writeFileSync(path.join(retryOutput, '中文内容.txt'), '保留原文件', 'utf8')
    const outputInput = await retryPanel.findElement(By.css('[data-testid="retry-output"]'))
    await outputInput.clear()
    await outputInput.sendKeys(retryOutput)
    const subfolder = await retryPanel.findElement(By.css('[data-testid="retry-subfolder"]'))
    if (await subfolder.isSelected()) await subfolder.click()
    assert.equal(await (await retryPanel.findElement(By.css('[data-testid="retry-password"]'))).getAttribute('value'), password)
    await (await waitForElement('[data-testid="create-retry-drafts"]')).click()
    await driver.wait(async () => (await retryPanel.getText()).includes('已创建新任务'), 30_000)
    assert.deepEqual(readdirSync(retryOutput), ['中文内容.txt'], 'draft creation must not extract')
    await (await driver.findElement(By.xpath('//button[contains(., "返回队列确认并启动")]'))).click()
    await (await startQueue()).click()
    const keepBoth = await driver.wait(async () => {
      const buttons = await driver.findElements(By.xpath('//button[contains(., "自动重命名保留两者")]'))
      return buttons[0] && await buttons[0].isDisplayed() ? buttons[0] : false
    }, 30_000)
    assert.equal((await callDesktopBridge('taskHistory')).some(record => record.retryOfTaskId === original.id), false,
      'waiting for conflict resolution must not save a false failed retry')
    const conflictLayouts = []
    for (const size of [{ width: 920, height: 620 }, { width: 760, height: 520 }]) {
      await driver.manage().window().setRect(size)
      await driver.wait(async () => driver.executeScript(() => {
        const actions = document.querySelector('[data-testid="conflict-actions"]')
        return actions && actions.getAnimations({ subtree: true }).every(animation => animation.playState !== 'running')
      }), 10_000)
      const layout = await driver.executeScript(() => {
        const actions = document.querySelector('[data-testid="conflict-actions"]')
        const dialog = actions?.closest('[role="dialog"]')
        const buttons = ['rename', 'overwrite', 'skip'].map(action => {
          const button = document.querySelector(`[data-testid="conflict-${action}"]`)
          if (!button) return { action, visible: false, clickable: false }
          const r = button.getBoundingClientRect()
          return { action, visible: r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth,
            clickable: button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) }
        })
        return { viewport: { width: innerWidth, height: innerHeight }, buttons,
          overflow: dialog ? dialog.scrollWidth - dialog.clientWidth : null }
      })
      assert.ok(layout.buttons.every(button => button.visible && button.clickable), JSON.stringify(layout))
      assert.ok(layout.overflow !== null && layout.overflow <= 1, JSON.stringify(layout))
      conflictLayouts.push({ requested: size, ...layout })
      writeFileSync(path.join(artifactDirectory, `numeric-zip-conflict-${size.width}.png`), Buffer.from(await driver.takeScreenshot(), 'base64'))
    }
    writeFileSync(path.join(artifactDirectory, 'numeric-zip-password-conflict.png'), Buffer.from(await driver.takeScreenshot(), 'base64'))
    await driver.executeScript('arguments[0].scrollIntoView({block:"center"})', keepBoth)
    writeFileSync(path.join(artifactDirectory, 'numeric-zip-password-conflict-actions.png'), Buffer.from(await driver.takeScreenshot(), 'base64'))
    await keepBoth.click()
    const retried = await driver.wait(async () => (await callDesktopBridge('taskHistory')).find(record => record.retryOfTaskId === original.id), 60_000)
    assert.equal(retried.status, 'completed', JSON.stringify(retried))
    assert.equal(readFileSync(path.join(retryOutput, '中文内容.txt'), 'utf8'), '保留原文件')
    assert.equal(readFileSync(path.join(retryOutput, '中文内容 (1).txt'), 'utf8'), payload)
    for (const part of parts) assert.ok(existsSync(part), 'all source volumes must remain')
    await restartDesktopSession()
    const reopened = await callDesktopBridge('taskHistory')
    assert.deepEqual(reopened.find(record => record.id === original.id), original)
    assert.deepEqual(reopened.find(record => record.id === retried.id), retried)
    await (await waitForElement('[data-testid="nav-History"]')).click()
    await (await waitForElement('[data-testid="history-search"]')).sendKeys('密码分卷.zip.001')
    // Earlier direct-command checks also persist history through global events.
    const matchingCount = reopened.filter(record => record.sourcePaths.includes(parts[0])).length
    assert.ok(matchingCount >= 2)
    await driver.wait(async () => (await driver.findElements(By.css('[data-testid="history-record-row"]'))).length === matchingCount, 10_000)
    writeFileSync(path.join(artifactDirectory, 'numeric-zip-password.png'), Buffer.from(await driver.takeScreenshot(), 'base64'))
    writeFileSync(path.join(artifactDirectory, 'numeric-zip-password.json'), JSON.stringify({
      binarySha256: fileSha256(application), buildKind: 'isolated-desktop-e2e',
      volumeCount: parts.length, wrongPasswordError: wrong, missingVolumeError: missing,
      originalTaskId: original.id, retryTaskId: retried.id, restartVerified: true, nativePickerVerified: false,
      conflictLayouts,
      checks: ['UTF-8 Chinese password', 'existing target preserved', 'rename commit payload equality', 'wrong password', 'missing middle volume', 'UI password retry draft', 'UI conflict keep both', 'SQLite history after restart'],
    }, null, 2))
    // This gate seeds an isolated password vault; run it last so those candidates
    // cannot auto-unlock fixtures whose earlier UI checks require manual input.
    for (const password of ['', '中文密码 + !测试']) {
      for (const solid of [false, true]) {
        console.log(`[desktop-e2e] 7Z split creation encrypted=${Boolean(password)} solid=${solid}`)
        await runPasswordSplitCreationGate({ driver, callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, format: '7z', password, solid, bundledSevenZip })
        await runPasswordSplitCreationGate({ driver, callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, format: '7z', password, solid, bundledSevenZip, multipleSources: true })
      }
    }
    for (const fault of ['output-file', 'cancel']) {
      console.log(`[desktop-e2e] 7Z split creation fault=${fault}`)
      await runPasswordSplitCreationGate({ driver, callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory, format: '7z', solid: true, bundledSevenZip, fault })
    }
    for (const solid of [false, true]) {
      await runPasswordSplitCreationGate({ driver, callDesktopBridge, waitForElement, fixtureDirectory, artifactDirectory,
        format: '7z', solid, bundledSevenZip, encryptFilenames: true })
    }
    await runSevenZipVolumeReadGate({ driver, waitForElement, callDesktopBridge, callDesktopBridgeFailure, runFixtureCommand, bundledSevenZip, fixtureDirectory, artifactDirectory })
    completedSuccessfully = true
    console.log('Real Windows numeric ZIP password and rename-commit command gate passed.')
  } else if (archiveFlowOnly) {
    await runArchiveFlowDesktopGate()
    completedSuccessfully = true
    console.log('Real Windows Tauri archive-flow alignment gate passed.')
  } else if (pauseControlOnly) {
    await runPauseControlDesktopGate()
    completedSuccessfully = true
    console.log('Real Windows Tauri pause/resume/cancel control gate passed.')
  } else {

  forwardContextAction('--quick-pack', [sourcePath])
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/compress'), 30_000)
  await waitForStableFile(archivePath)
  assert.ok(
    readFileSync(archivePath).length > 0,
    'the real compression command must create a non-empty ZIP archive',
  )
  const diagnosticArchivePath = path.join(fixtureDirectory, 'roundtrip-payload-diagnostic-source.zip')
  copyFileSync(archivePath, diagnosticArchivePath)
  const diagnosticArchiveHash = fileSha256(diagnosticArchivePath)
  const compressionResourceTask = await waitForResourcePreflightTask(
    'compression',
    task => task.status === 'completed' && normalizedDesktopPath(task.outputPath) === normalizedDesktopPath(archivePath),
  )
  assertRealResourceReport(compressionResourceTask, {
    operation: 'compression',
    taskStatus: 'completed',
    canStart: true,
    reportStatuses: ['ready', 'warning'],
    outputPath: archivePath,
  })
  assert.equal(compressionResourceTask.report.estimateSource, 'provided_estimate')
  assert.equal(compressionResourceTask.report.estimateReliable, true)
  assert.equal(
    compressionResourceTask.report.estimatedOutputBytes,
    Math.ceil(statSync(sourcePath).size * 1.05),
    'the desktop compression report must use the conservative regular-file estimate',
  )
  await assertVisibleResourceCard(
    compressionResourceTask.id,
    compressionResourceTask.report.status === 'ready' ? '已通过' : '需留意',
  )

  forwardContextAction('--quick-extract', [archivePath])
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/decompress'), 30_000)
  await waitForFileContent(extractedPath, payload)
  assert.equal(
    readFileSync(extractedPath, 'utf8'),
    payload,
    'the extracted file must match the source payload byte-for-byte',
  )
  const decompressionResourceTask = await waitForResourcePreflightTask(
    'decompression',
    task => task.status === 'completed' && normalizedDesktopPath(task.outputPath) === normalizedDesktopPath(fixtureDirectory),
  )
  assertRealResourceReport(decompressionResourceTask, {
    operation: 'decompression',
    taskStatus: 'completed',
    canStart: true,
    reportStatuses: ['ready', 'warning'],
    outputPath: fixtureDirectory,
  })
  assert.equal(decompressionResourceTask.report.estimateSource, 'archive_metadata')
  assert.equal(decompressionResourceTask.report.estimateReliable, true)
  assert.equal(
    decompressionResourceTask.report.estimatedOutputBytes,
    Buffer.byteLength(payload, 'utf8'),
    'the desktop decompression report must use the real archive metadata size',
  )
  await assertVisibleResourceCard(
    decompressionResourceTask.id,
    decompressionResourceTask.report.status === 'ready' ? '已通过' : '需留意',
  )

  console.log('[desktop-e2e] verifying archive diagnosis, non-destructive ZIP repair, and ZIP/TAR image preview')
  const diagnosis = await callDesktopBridge('diagnoseArchive', diagnosticArchivePath)
  assert.equal(diagnosis.actualFormat, 'ZIP')
  assert.equal(diagnosis.status, 'healthy')
  assert.equal(diagnosis.totalFiles, 1)
  assert.equal(diagnosis.integrityTested, true)
  assert.equal(diagnosis.canRepair, false, 'a healthy ZIP should not advertise repair as necessary')

  const repairedArchivePath = path.join(fixtureDirectory, 'roundtrip-payload-repaired.zip')
  const repair = await callDesktopBridge('repairZip', diagnosticArchivePath, repairedArchivePath)
  assert.equal(repair.outputPath, repairedArchivePath)
  assert.equal(repair.recoveredFiles, 1)
  assert.equal(repair.recoveredDirectories, 0)
  assert.deepEqual(repair.skippedEntries, [])
  assert.equal(repair.verified, true)
  assert.equal(fileSha256(diagnosticArchivePath), diagnosticArchiveHash, 'ZIP repair must not modify the source archive')
  assert.ok(existsSync(repairedArchivePath), 'ZIP repair must publish a new archive')
  const repairedDiagnosis = await callDesktopBridge('diagnoseArchive', repairedArchivePath)
  assert.equal(repairedDiagnosis.status, 'healthy')
  assert.equal(repairedDiagnosis.integrityTested, true)

  const previewPngName = 'preview.png'
  const previewPngPath = path.join(fixtureDirectory, previewPngName)
  const previewZipPath = path.join(fixtureDirectory, 'preview-image.zip')
  const previewTarPath = path.join(fixtureDirectory, 'preview-image.tar')
  writeFileSync(
    previewPngPath,
    Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'),
  )
  runFixtureCommand(
    bundledSevenZip,
    ['a', '-tzip', '-y', previewZipPath, previewPngName],
    'ZIP image preview',
  )
  runFixtureCommand(
    bundledSevenZip,
    ['a', '-ttar', '-y', previewTarPath, previewPngName],
    'TAR image preview',
  )
  for (const previewArchivePath of [previewZipPath, previewTarPath]) {
    const preview = await callDesktopBridge('previewArchiveImage', previewArchivePath, previewPngName)
    assert.equal(preview.entryPath, previewPngName)
    assert.equal(preview.mimeType, 'image/png')
    assert.equal(preview.width, 1)
    assert.equal(preview.height, 1)
    assert.ok(preview.byteSize > 0)
    assert.match(preview.dataUrl, /^data:image\/png;base64,/)
  }

  console.log('[desktop-e2e] verifying bounded smart-compression analysis and visible recommendations')
  const textDirectory = path.join(fixtureDirectory, 'smart-analysis-text')
  mkdirSync(textDirectory)
  const compressibleChunk = Buffer.from('Long解压 bounded smart compression analysis\n'.repeat(12_000), 'utf8')
  for (let index = 0; index < 24; index += 1) {
    writeFileSync(path.join(textDirectory, `document-${String(index).padStart(2, '0')}.txt`), compressibleChunk)
  }
  await callDesktopBridge('clearCompressionWorkspace')
  let analysisJobId = await callDesktopBridge('seedCompressionAnalysisWorkspace', [{
    name: 'smart-analysis-text',
    path: textDirectory,
    size: 0,
    isDirectory: true,
  }])
  navigation = await driver.findElements(By.css('aside nav > button'))
  await navigation[1].click()
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/compress'), 30_000)
  let analysisCard = await waitForElement('[data-testid="compression-analysis"]')
  const textAnalysisStartedAt = Date.now()
  await (await analysisCard.findElement(By.css('.analysis-button'))).click()
  let analysisState = await driver.wait(async () => {
    const state = await callDesktopBridge('compressionAnalysisAuditState', analysisJobId)
    return state.status === 'completed' ? state : false
  }, 15_000)
  assert.ok(Date.now() - textAnalysisStartedAt < 15_000, 'large-directory analysis must stay interactive')
  assert.equal(analysisState.analysis.fileCount, 24)
  assert.ok(analysisState.analysis.totalSize >= 8 * 1024 * 1024)
  assert.ok(analysisState.analysis.sampledFiles <= 16)
  assert.ok(analysisState.analysis.sampledBytes <= 2 * 1024 * 1024)
  assert.equal(analysisState.analysis.recommendedFormat, '7z')
  assert.equal(analysisState.analysis.recommendedLevel, 7)
  assert.equal(analysisState.analysis.recommendedSolid, true)
  assert.match(await analysisCard.getText(), /智能压缩分析[\s\S]*预计体积[\s\S]*建议 7Z · L7/)
  const analysisDimensions = await driver.executeScript(
    'const card = document.querySelector(\'[data-testid="compression-analysis"]\'); return card ? { scrollWidth: card.scrollWidth, clientWidth: card.clientWidth } : null;',
  )
  assert.ok(analysisDimensions)
  assert.ok(
    analysisDimensions.scrollWidth <= analysisDimensions.clientWidth + 1,
    `the smart-analysis card must not scroll horizontally: ${JSON.stringify(analysisDimensions)}`,
  )
  await (await analysisCard.findElement(By.css('.analysis-apply'))).click()
  analysisState = await callDesktopBridge('compressionAnalysisAuditState', analysisJobId)
  assert.deepEqual(analysisState.settings, { format: '7z', level: 7, createSolidArchive: true })

  const mediaPngPath = path.join(fixtureDirectory, 'smart-photo.png')
  const mediaVideoPath = path.join(fixtureDirectory, 'smart-video.mp4')
  copyFileSync(path.join(root, 'src-tauri', 'icons', 'icon.png'), mediaPngPath)
  writeFileSync(mediaVideoPath, randomBytes(4 * 1024 * 1024))
  await callDesktopBridge('clearCompressionWorkspace')
  analysisJobId = await callDesktopBridge('seedCompressionAnalysisWorkspace', [
    { name: 'smart-photo.png', path: mediaPngPath, size: statSync(mediaPngPath).size, isDirectory: false },
    { name: 'smart-video.mp4', path: mediaVideoPath, size: statSync(mediaVideoPath).size, isDirectory: false },
  ])
  analysisCard = await waitForElement('[data-testid="compression-analysis"]')
  await (await analysisCard.findElement(By.css('.analysis-button'))).click()
  analysisState = await driver.wait(async () => {
    const state = await callDesktopBridge('compressionAnalysisAuditState', analysisJobId)
    return state.status === 'completed' ? state : false
  }, 15_000)
  assert.equal(analysisState.analysis.lowValueFileCount, 2)
  assert.equal(analysisState.analysis.lowValueBytes, analysisState.analysis.totalSize)
  assert.equal(analysisState.analysis.recommendedFormat, 'zip')
  assert.equal(analysisState.analysis.recommendedLevel, 1)
  assert.equal(analysisState.analysis.recommendedSolid, false)
  assert.match(await analysisCard.getText(), /高等级压缩收益有限/)

  if (smartAnalysisOnly) {
    completedSuccessfully = true
    console.log('Real Windows Tauri smart-compression analysis gate passed.')
  } else {

  await runArchiveBrowserDesktopGate()
  if (archiveBrowserOnly || fileManagerOnly) {
    completedSuccessfully = true
    console.log(fileManagerOnly ? 'Real Windows Tauri dual-pane file-manager gate passed.' : 'Real Windows Tauri archive-browser gate passed.')
  } else {

  await runMarkOfWebDesktopGate()
  if (markOfWebOnly) {
    completedSuccessfully = true
    console.log('Real Windows Tauri Mark-of-the-Web gate passed.')
  } else {

  await runCompressionVerificationDesktopGate()
  if (compressionVerificationOnly) {
    completedSuccessfully = true
    console.log('Real Windows Tauri post-compression verification gate passed.')
  } else {

  navigation = await driver.findElements(By.css('aside nav > button'))
  await navigation[0].click()
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/decompress'), 30_000)

  console.log('[desktop-e2e] verifying reliable capacity blocking and the visible blocked state')
  await callDesktopBridge('clearTasks')
  const blockedOutput = path.join(fixtureDirectory, 'must-not-create-blocked-output')
  const blockedSeed = await callDesktopBridge(
    'seedBlockedResourcePreflight',
    diagnosticArchivePath,
    blockedOutput,
  )
  const blockedResourceTask = await waitForResourcePreflightTask(
    'decompression',
    task => task.id === blockedSeed.taskId && task.status === 'failed',
  )
  assertRealResourceReport(blockedResourceTask, {
    operation: 'decompression',
    taskStatus: 'failed',
    canStart: false,
    reportStatuses: ['blocked'],
    outputPath: blockedOutput,
  })
  assert.equal(blockedResourceTask.report.estimateReliable, true)
  assert.equal(blockedResourceTask.report.estimatedOutputBytes, Number.MAX_SAFE_INTEGER)
  assert.match(blockedResourceTask.report.summary, /空间不足/)
  assert.equal(
    existsSync(blockedOutput),
    false,
    'the blocked desktop preflight must not create an extraction output',
  )
  const blockedCardText = await assertVisibleResourceCard(blockedResourceTask.id, '已阻止')
  assert.match(blockedCardText, /空间不足/)
  await callDesktopBridge('clearTasks')

  if (resourcePreflightOnly) {
    completedSuccessfully = true
    console.log('Real Windows Tauri resource-preflight gate passed.')
  } else {

  console.log('[desktop-e2e] verifying task-template import, draft, and read-only folder preview')
  const taskTemplateDirectory = path.join(fixtureDirectory, 'task-template-watch')
  const taskTemplateNestedDirectory = path.join(taskTemplateDirectory, 'nested')
  const taskTemplateKeep = path.join(taskTemplateNestedDirectory, 'keep.log')
  const taskTemplateSkip = path.join(taskTemplateDirectory, 'skip.tmp')
  const taskTemplateUnmatched = path.join(taskTemplateDirectory, 'notes.txt')
  const exportedTaskTemplate = path.join(fixtureDirectory, 'desktop-audit.longtask.json')
  mkdirSync(taskTemplateNestedDirectory, { recursive: true })
  writeFileSync(taskTemplateKeep, 'stable log payload', 'utf8')
  writeFileSync(taskTemplateSkip, 'excluded temporary payload', 'utf8')
  writeFileSync(taskTemplateUnmatched, 'unmatched text payload', 'utf8')

  const taskTemplateProfile = await callDesktopBridge('createTaskTemplateAuditProfile')
  await callDesktopBridge('queueTaskTemplateDialogSelections', [
    exportedTaskTemplate,
    exportedTaskTemplate,
    taskTemplateDirectory,
    [taskTemplateKeep, taskTemplateSkip],
    taskTemplateDirectory,
  ])

  navigation = await driver.findElements(By.css('aside nav > button'))
  await navigation[1].click()
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/compress'), 30_000)
  await (await waitForElement('[data-testid="open-global-compression-settings"]')).click()
  await (await waitForElement('[data-testid="manage-compression-profiles"]')).click()
  await waitForElement('.profile-manager')

  await (await waitForElement(`[data-testid="export-task-template-${taskTemplateProfile.id}"]`)).click()
  await waitForNonEmptyFile(exportedTaskTemplate)
  const exportedTaskTemplateJson = readFileSync(exportedTaskTemplate, 'utf8')
  assert.ok(
    !exportedTaskTemplateJson.includes('desktop-e2e-secret-must-not-export'),
    'the real desktop export must not contain the fixed password',
  )
  assert.ok(
    !exportedTaskTemplateJson.includes('deleteAfter') &&
      !exportedTaskTemplateJson.includes('must-not-export'),
    'the real desktop export must omit delete-source and extra engine parameters',
  )

  await (await waitForElement('[data-testid="import-task-template"]')).click()
  const templatePreview = await waitForElement('[data-testid="task-template-preview"]')
  const templatePreviewText = await templatePreview.getAttribute('textContent')
  assert.match(templatePreviewText, /导入不会启动压缩/)
  assert.match(templatePreviewText, /执行时询问密码/)
  await (await waitForElement('[data-testid="confirm-task-template-import"]')).click()
  await driver.wait(
    async () => (await driver.findElements(By.css('[data-testid="task-template-preview"]'))).length === 0,
    30_000,
  )

  await (await waitForElement(`[data-testid="preview-watch-folder-${taskTemplateProfile.id}"]`)).click()
  const watchPreview = await waitForElement('[data-testid="watch-folder-preview"]', 30_000)
  const watchPreviewText = await watchPreview.getAttribute('textContent')
  assert.match(watchPreviewText, /当前仍是一次性扫描/)
  assert.match(watchPreviewText, /keep\.log/)
  assert.match(watchPreviewText, /命中排除规则/)
  assert.match(watchPreviewText, /未命中包含规则/)
  assert.doesNotMatch(watchPreviewText, /确认创建/)
  await (await waitForElement('[data-testid="close-watch-folder-preview"]')).click()

  const lateWatchCandidate = path.join(taskTemplateDirectory, 'late.log')
  writeFileSync(lateWatchCandidate, 'created after the one-shot preview', 'utf8')
  await new Promise((resolve) => setTimeout(resolve, 1_200))
  const stateAfterPreview = await callDesktopBridge(
    'taskTemplateAuditState',
    taskTemplateProfile.id,
    taskTemplateProfile.name,
  )
  assert.equal(stateAfterPreview.taskCount, 0, 'read-only preview must not create a desktop task')
  assert.equal(stateAfterPreview.draftGroups.length, 0, 'read-only preview must not create a draft')

  await (await waitForElement(`[data-testid="create-template-draft-${taskTemplateProfile.id}"]`)).click()
  const draftPlan = await waitForElement('[data-testid="template-draft-plan"]')
  const draftPlanText = await draftPlan.getAttribute('textContent')
  assert.match(draftPlanText, /只创建草稿，不启动任务/)
  assert.match(draftPlanText, /命中排除规则/)
  await (await waitForElement('[data-testid="confirm-template-draft"]')).click()
  await waitForElement('[data-testid="compression-group-row"]')

  const finalTaskTemplateState = await callDesktopBridge(
    'taskTemplateAuditState',
    taskTemplateProfile.id,
    taskTemplateProfile.name,
  )
  assert.equal(finalTaskTemplateState.importedProfiles.length, 1)
  assert.deepEqual(
    finalTaskTemplateState.importedProfiles[0],
    {
      password: null,
      deleteAfter: false,
      autoApplyEnabled: false,
      passwordStrategy: 'none',
      extraParams: {},
    },
    'the imported desktop profile must retain safe runtime defaults',
  )
  assert.deepEqual(
    finalTaskTemplateState.draftGroups,
    [{ fileCount: 1, password: '', deleteAfter: false, taskId: null }],
    'the confirmed template result must remain an inert, secret-free draft',
  )
  assert.equal(finalTaskTemplateState.taskCount, 0)
  assert.equal(finalTaskTemplateState.activeTaskCount, 0)
  assert.equal(finalTaskTemplateState.autoStartRequested, false)
  assert.equal(
    readdirSync(taskTemplateNestedDirectory).some(entry => entry.endsWith('.7z')),
    false,
    'the desktop template workflow must not create an archive before explicit start',
  )
  assert.equal(
    await callDesktopBridge('taskTemplateDialogQueueLength'),
    1,
    'the persistent watch-folder selection must remain queued for the lifecycle gate',
  )
  await callDesktopBridge('clearCompressionWorkspace')

  console.log('[desktop-e2e] verifying persistent watch-folder lifecycle and safe drafts')
  await (await waitForElement('[data-testid="open-global-compression-settings"]')).click()
  await (await waitForElement('[data-testid="manage-compression-profiles"]')).click()
  await waitForElement('.profile-manager')
  await (await waitForElement(`[data-testid="preview-watch-folder-${taskTemplateProfile.id}"]`)).click()
  const persistentWatchPreview = await waitForElement('[data-testid="watch-folder-preview"]', 30_000)
  assert.match(await persistentWatchPreview.getAttribute('textContent'), /保存并启用/)
  await (await waitForElement('[data-testid="save-watch-folder"]')).click()

  const initialWatchState = await waitForWatchFolderState(
    taskTemplateProfile.id,
    state => state.registrations.length === 1 && state.registrations[0].status === 'active',
  )
  const watchRegistrationId = initialWatchState.registrations[0].id
  assert.equal(
    await callDesktopBridge('taskTemplateDialogQueueLength'),
    0,
    'every desktop task-template dialog selection must be consumed',
  )
  await new Promise((resolve) => setTimeout(resolve, 3_000))
  const baselineWatchState = await callDesktopBridge('watchFolderAuditState', taskTemplateProfile.id)
  assert.deepEqual(
    watchDraftPaths(baselineWatchState),
    [],
    'files that already existed when authorization was enabled must remain baseline only',
  )

  const activeWatchCandidate = path.join(taskTemplateDirectory, 'active-after-enable.log')
  writeFileSync(activeWatchCandidate, 'active watch payload', 'utf8')
  const activeWatchState = await waitForWatchFolderState(
    taskTemplateProfile.id,
    state =>
      state.pendingBatches.length === 0 &&
      watchDraftPaths(state).includes(normalizedDesktopPath(activeWatchCandidate)),
  )
  assertInertWatchDraftState(activeWatchState)
  await callDesktopBridge('clearCompressionWorkspace')

  await (await waitForElement(`[data-testid="pause-watch-folder-${watchRegistrationId}"]`)).click()
  await waitForWatchFolderState(
    taskTemplateProfile.id,
    state => state.registrations[0]?.status === 'paused',
  )
  const pausedWatchCandidate = path.join(taskTemplateDirectory, 'created-while-paused.log')
  writeFileSync(pausedWatchCandidate, 'paused watch payload', 'utf8')
  await new Promise((resolve) => setTimeout(resolve, 3_500))
  assert.deepEqual(
    watchDraftPaths(await callDesktopBridge('watchFolderAuditState', taskTemplateProfile.id)),
    [],
    'paused authorization must not create a draft',
  )

  await (await waitForElement(`[data-testid="resume-watch-folder-${watchRegistrationId}"]`)).click()
  await waitForWatchFolderState(
    taskTemplateProfile.id,
    state => state.registrations[0]?.status === 'active',
  )
  await new Promise((resolve) => setTimeout(resolve, 3_000))
  assert.deepEqual(
    watchDraftPaths(await callDesktopBridge('watchFolderAuditState', taskTemplateProfile.id)),
    [],
    'files created while paused must become resume baseline instead of retroactive drafts',
  )
  const resumedWatchCandidate = path.join(taskTemplateDirectory, 'active-after-resume.log')
  writeFileSync(resumedWatchCandidate, 'resumed watch payload', 'utf8')
  const resumedWatchState = await waitForWatchFolderState(
    taskTemplateProfile.id,
    state => watchDraftPaths(state).includes(normalizedDesktopPath(resumedWatchCandidate)),
  )
  assertInertWatchDraftState(resumedWatchState)
  await callDesktopBridge('clearCompressionWorkspace')

  console.log('[desktop-e2e] verifying watch discovery while the real window is hidden to tray')
  await callDesktopBridge('setCloseToTray', true)
  const watchTrayHiddenMarker = path.join(fixtureDirectory, 'watch-tray-hidden.marker')
  const watchTrayRestoredMarker = path.join(fixtureDirectory, 'watch-tray-restored.marker')
  await hideDesktopWindow(watchTrayHiddenMarker)
  await waitForLocalFileContent(watchTrayHiddenMarker, 'hidden')
  const trayWatchCandidate = path.join(taskTemplateDirectory, 'created-while-in-tray.log')
  writeFileSync(trayWatchCandidate, 'tray watch payload', 'utf8')
  const trayWatchState = await waitForWatchFolderState(
    taskTemplateProfile.id,
    state => watchDraftPaths(state).includes(normalizedDesktopPath(trayWatchCandidate)),
  )
  assertInertWatchDraftState(trayWatchState)
  assert.equal(await callDesktopBridge('isWindowVisible'), false)
  forwardContextAction('--desktop-e2e-restore', [watchTrayRestoredMarker])
  await waitForLocalFileContent(watchTrayRestoredMarker, 'visible')
  await callDesktopBridge('clearCompressionWorkspace')

  console.log('[desktop-e2e] verifying active watch restoration after a real application restart')
  await callDesktopBridge('setCloseToTray', false)
  await restartDesktopSession()
  const restoredWatchState = await waitForWatchFolderState(
    taskTemplateProfile.id,
    state =>
      state.registrations.length === 1 &&
      state.registrations[0].id === watchRegistrationId &&
      state.registrations[0].status === 'active',
    45_000,
  )
  assert.deepEqual(watchDraftPaths(restoredWatchState), [])
  const restartedWatchCandidate = path.join(taskTemplateDirectory, 'active-after-restart.log')
  writeFileSync(restartedWatchCandidate, 'restart watch payload', 'utf8')
  const restartedCandidateState = await waitForWatchFolderState(
    taskTemplateProfile.id,
    state => watchDraftPaths(state).includes(normalizedDesktopPath(restartedWatchCandidate)),
    45_000,
  )
  assertInertWatchDraftState(restartedCandidateState)
  await callDesktopBridge('clearCompressionWorkspace')

  navigation = await driver.findElements(By.css('aside nav > button'))
  await navigation[1].click()
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/compress'), 30_000)
  await (await waitForElement('[data-testid="open-global-compression-settings"]')).click()
  await (await waitForElement('[data-testid="manage-compression-profiles"]')).click()
  await waitForElement(`[data-testid="watch-folder-registration-${watchRegistrationId}"]`)

  await (await waitForElement(`[data-testid="disable-watch-folder-${watchRegistrationId}"]`)).click()
  await waitForWatchFolderState(
    taskTemplateProfile.id,
    state => state.registrations[0]?.status === 'disabled',
  )
  const disabledWatchCandidate = path.join(taskTemplateDirectory, 'created-while-disabled.log')
  writeFileSync(disabledWatchCandidate, 'disabled watch payload', 'utf8')
  await new Promise((resolve) => setTimeout(resolve, 3_500))
  assert.deepEqual(
    watchDraftPaths(await callDesktopBridge('watchFolderAuditState', taskTemplateProfile.id)),
    [],
    'disabled authorization must not create a draft',
  )

  await (await waitForElement(`[data-testid="resume-watch-folder-${watchRegistrationId}"]`)).click()
  await waitForWatchFolderState(
    taskTemplateProfile.id,
    state => state.registrations[0]?.status === 'active',
  )
  await new Promise((resolve) => setTimeout(resolve, 3_000))
  assert.deepEqual(
    watchDraftPaths(await callDesktopBridge('watchFolderAuditState', taskTemplateProfile.id)),
    [],
    'files created while disabled must become the next activation baseline',
  )

  await driver.executeScript(
    `const originalConfirm = window.confirm;
     window.confirm = () => true;
     try { document.querySelector(arguments[0])?.click(); }
     finally { window.confirm = originalConfirm; }`,
    `[data-testid="delete-watch-folder-${watchRegistrationId}"]`,
  )
  await waitForWatchFolderState(
    taskTemplateProfile.id,
    state => state.registrations.length === 0,
  )
  const deletedWatchCandidate = path.join(taskTemplateDirectory, 'created-after-delete.log')
  writeFileSync(deletedWatchCandidate, 'deleted watch payload', 'utf8')
  await new Promise((resolve) => setTimeout(resolve, 3_500))
  const deletedWatchState = await callDesktopBridge('watchFolderAuditState', taskTemplateProfile.id)
  assert.deepEqual(watchDraftPaths(deletedWatchState), [])
  assert.equal(deletedWatchState.pendingBatches.length, 0)
  assertInertWatchDraftState(deletedWatchState)
  await callDesktopBridge('setCloseToTray', true)

  if (watchFolderLifecycleOnly) {
    completedSuccessfully = true
    console.log('Real Windows Tauri watch-folder lifecycle gate passed.')
  } else {
  console.log('[desktop-e2e] verifying native 7Z progress and byte-for-byte round-trip')
  const sevenZipSource = path.join(fixtureDirectory, 'sevenzip-payload.bin')
  const sevenZipArchive = path.join(fixtureDirectory, 'sevenzip-payload.7z')
  const sevenZipOutput = path.join(fixtureDirectory, 'sevenzip-output')
  const sevenZipPayload = randomBytes(24 * 1024 * 1024)
  writeFileSync(sevenZipSource, sevenZipPayload)
  const sevenZipResult = await callDesktopBridge(
    'runSevenZipRoundTrip',
    sevenZipSource,
    sevenZipArchive,
    sevenZipOutput,
  )
  const sevenZipExtracted = path.join(sevenZipOutput, 'sevenzip-payload.bin')
  assert.deepEqual(
    readFileSync(sevenZipExtracted),
    sevenZipPayload,
    'native 7Z extraction must reproduce the source byte-for-byte',
  )
  assert.ok(
    sevenZipResult.compressionProgress.some(progress => progress > 0 && progress < 100),
    `native 7Z compression must emit intermediate byte progress: ${sevenZipResult.compressionProgress}`,
  )
  assert.ok(
    sevenZipResult.extractionProgress.some(progress => progress > 0 && progress < 100),
    `native 7Z extraction must emit intermediate byte progress: ${sevenZipResult.extractionProgress}`,
  )

  console.log('[desktop-e2e] verifying cancellation of a real native 7Z compression')
  const cancelSource = path.join(fixtureDirectory, 'sevenzip-cancel-source.bin')
  const cancelArchive = path.join(fixtureDirectory, 'sevenzip-cancelled.7z')
  writeFileSync(cancelSource, randomBytes(96 * 1024 * 1024))
  const realCancelTaskId = await callDesktopBridge(
    'startSevenZipCompression',
    cancelSource,
    cancelArchive,
  )
  await driver.wait(
    async () => {
      const progress = await callDesktopBridge('taskProgress', realCancelTaskId)
      const status = await callDesktopBridge('taskStatus', realCancelTaskId)
      return (progress ?? 0) > 0 || status === 'completed'
    },
    30_000,
  )
  assert.notEqual(
    await callDesktopBridge('taskStatus', realCancelTaskId),
    'completed',
    'real 7Z fixture completed before cancellation could be exercised',
  )
  assert.equal(await callDesktopBridge('cancelTask', realCancelTaskId), true)
  await driver.wait(
    async () => (await callDesktopBridge('taskStatus', realCancelTaskId)) === 'cancelled',
    30_000,
  )
  assert.equal(existsSync(cancelArchive), false, 'cancelled native 7Z must not leave a final archive')
  await callDesktopBridge('clearTasks')

  console.log('[desktop-e2e] verifying every user-creatable archive format')
  const matrixSource = path.join(fixtureDirectory, 'matrix-payload.txt')
  const matrixPayload = Buffer.from(`Long解压 archive matrix ${new Date().toISOString()}\n`, 'utf8')
  writeFileSync(matrixSource, matrixPayload)
  const archiveMatrix = [
    ['zip', 'zip', null, 'zip'],
    ['7z', '7z', null, '7z'],
    ['wim', 'wim', null, 'wim'],
    ['tar', 'tar', null, 'tar'],
    ['tar.gz', 'tar.gz', null, 'tar.gz'],
    ['tar.bz2', 'tar.bz2', null, 'tar.bz2'],
    ['tar.xz', 'tar.xz', null, 'tar.xz'],
    ['tar.zst', 'tar.zst', null, 'tar.zst'],
    ['gz', 'txt.gz', null, 'gz'],
    ['bz2', 'txt.bz2', null, 'bz2'],
    ['xz', 'txt.xz', null, 'xz'],
    ['zst', 'txt.zst', null, 'zst'],
    ['zstd', 'txt.zstd', null, 'zstd'],
    ['lzma', 'txt.lzma', null, 'lzma'],
    ['zip-password', 'zip', 'desktop-e2e-password', null],
    ['7z-password', '7z', 'desktop-e2e-password', null],
    ['tar.aes', 'tar.aes', 'desktop-e2e-password', 'tar.aes'],
    ['tar.gz.aes', 'tar.gz.aes', 'desktop-e2e-password', 'tar.gz.aes'],
    ['tar.bz2.aes', 'tar.bz2.aes', 'desktop-e2e-password', 'tar.bz2.aes'],
    ['tar.xz.aes', 'tar.xz.aes', 'desktop-e2e-password', 'tar.xz.aes'],
    ['tar.zst.aes', 'tar.zst.aes', 'desktop-e2e-password', 'tar.zst.aes'],
    ['gz.aes', 'txt.gz.aes', 'desktop-e2e-password', 'gz.aes'],
    ['bz2.aes', 'txt.bz2.aes', 'desktop-e2e-password', 'bz2.aes'],
    ['xz.aes', 'txt.xz.aes', 'desktop-e2e-password', 'xz.aes'],
    ['zst.aes', 'txt.zst.aes', 'desktop-e2e-password', 'zst.aes'],
  ]
  const capabilitySource = readFileSync(
    path.join(root, 'src', 'utils', 'compressionFormat.ts'),
    'utf8',
  )
  const capabilityBlock = capabilitySource
    .split('export const FORMAT_CAPABILITIES')[1]
    ?.split('export interface ExtractOnlyFormatCapability')[0] || ''
  const declaredCreatableFormats = [
    ...capabilityBlock.matchAll(/format:\s*'([^']+)'[^\r\n]*canCompress:\s*true/g),
  ].map(match => match[1])
  const exercisedFormats = new Set(
    archiveMatrix.map(([label]) =>
      label.endsWith('-password') ? label.slice(0, -'-password'.length) : label,
    ),
  )
  exercisedFormats.add('rar')
  const missingCreatableFormats = declaredCreatableFormats
    .filter(format => !exercisedFormats.has(format))
    .sort()
  assert.deepEqual(
    missingCreatableFormats,
    [],
    'every format advertised as creatable must have a real desktop scenario',
  )
  const verifiedDeclaredExtensions = new Set()
  const createdArchiveByFormat = new Map()
  for (const [label, extension, password, declaredExtension] of archiveMatrix) {
    const format = label.endsWith('-password') ? label.slice(0, -'-password'.length) : label
    const caseRoot = path.join(fixtureDirectory, `matrix-${label}`)
    mkdirSync(caseRoot, { recursive: true })
    const archive = path.join(caseRoot, `matrix-payload.${extension}`)
    const output = path.join(caseRoot, 'output')
    await callDesktopBridge(
      'runArchiveRoundTrip',
      matrixSource,
      archive,
      output,
      format,
      password,
    )
    const extracted = path.join(output, 'matrix-payload.txt')
    assert.deepEqual(
      readFileSync(extracted),
      matrixPayload,
      `${label} extraction must reproduce the source byte-for-byte`,
    )
    if (declaredExtension) verifiedDeclaredExtensions.add(declaredExtension)
    if (!password) createdArchiveByFormat.set(format, archive)
  }
  const creatableAliasMatrix = [
    ['zip', 'zipx', 'matrix-payload.txt'],
    ['tar', 'ova', 'matrix-payload.txt'],
    ['tar.gz', 'tgz', 'matrix-payload.txt'],
    ['tar.gz', 'tpz', 'matrix-payload.txt'],
    ['tar.bz2', 'tbz', 'matrix-payload.txt'],
    ['tar.bz2', 'tbz2', 'matrix-payload.txt'],
    ['tar.xz', 'txz', 'matrix-payload.txt'],
    ['tar.zst', 'tzst', 'matrix-payload.txt'],
    ['gz', 'gzip', 'matrix-payload'],
    ['bz2', 'bzip2', 'matrix-payload'],
  ]
  for (const [format, extension, extractedName] of creatableAliasMatrix) {
    const aliasRoot = path.join(fixtureDirectory, `matrix-alias-${extension}`)
    const aliasArchive = path.join(aliasRoot, `matrix-payload.${extension}`)
    const aliasOutput = path.join(aliasRoot, 'output')
    mkdirSync(aliasRoot, { recursive: true })
    copyFileSync(createdArchiveByFormat.get(format), aliasArchive)
    await callDesktopBridge('extractArchive', aliasArchive, aliasOutput)
    assert.deepEqual(
      readFileSync(path.join(aliasOutput, extractedName)),
      matrixPayload,
      `${extension} alias extraction must reproduce the source byte-for-byte`,
    )
    verifiedDeclaredExtensions.add(extension)
  }
  await callDesktopBridge('clearTasks')

  const rarCommand = spawnSync(
    'where.exe',
    ['Rar.exe'],
    { encoding: 'utf8', timeout: 10_000, windowsHide: true },
  )
  if (rarCommand.status !== 0) {
    console.log('[desktop-e2e] verifying RAR creation fails clearly when WinRAR is unavailable')
    const rarCaseRoot = path.join(fixtureDirectory, 'matrix-rar-without-encoder')
    mkdirSync(rarCaseRoot, { recursive: true })
    const rarArchive = path.join(rarCaseRoot, 'matrix-payload.rar')
    const rarError = await callDesktopBridgeFailure(
      'runArchiveRoundTrip',
      matrixSource,
      rarArchive,
      path.join(rarCaseRoot, 'output'),
      'rar',
      null,
    )
    assert.match(
      rarError,
      /WinRAR|Rar\.exe|RAR command/i,
      `RAR encoder failure must tell the user which dependency is missing: ${rarError}`,
    )
    assert.equal(existsSync(rarArchive), false, 'failed RAR creation must not leave an output archive')
    await callDesktopBridge('clearTasks')
  }

  console.log('[desktop-e2e] verifying real extract-only package and legacy archive samples')
  const extractOnlyPayload = Buffer.from(
    `Long Decompress extract-only matrix ${new Date().toISOString()}\n`,
    'utf8',
  )
  const extractOnlySource = path.join(fixtureDirectory, 'extract-only-payload.txt')
  writeFileSync(extractOnlySource, extractOnlyPayload)
  const extractOnlyMatrix = []
  const addExtractOnlyCase = (
    extension,
    archive,
    extractedName,
    expectedPayload = extractOnlyPayload,
  ) => {
    extractOnlyMatrix.push([extension, archive, extractedName, expectedPayload])
    verifiedDeclaredExtensions.add(extension)
  }
  for (const extension of ['jar', 'xpi', 'ipa', 'apk', 'appx']) {
    const archive = path.join(fixtureDirectory, `extract-only.${extension}`)
    createZipCompatibleFixture(archive, extractOnlySource)
    addExtractOnlyCase(extension, archive, 'extract-only-payload.txt')
  }
  const cabArchive = path.join(fixtureDirectory, 'extract-only.cab')
  runFixtureCommand(
    'makecab.exe',
    ['/D', 'CompressionType=LZX', extractOnlySource, cabArchive],
    'CAB',
  )
  addExtractOnlyCase('cab', cabArchive, 'extract-only-payload.txt')
  const arArchive = path.join(fixtureDirectory, 'extract-only.ar')
  createArFixture(arArchive, 'payload.txt', extractOnlyPayload)
  addExtractOnlyCase('ar', arArchive, 'payload.txt')
  const aArchive = path.join(fixtureDirectory, 'extract-only.a')
  copyFileSync(arArchive, aArchive)
  addExtractOnlyCase('a', aArchive, 'payload.txt')
  for (const format of ['iso9660', 'cpio']) {
    const extension = format === 'iso9660' ? 'iso' : format
    const archive = path.join(fixtureDirectory, `extract-only.${extension}`)
    runFixtureCommand(
      'tar.exe',
      ['-cf', archive, '--format', format, path.basename(extractOnlySource)],
      format.toUpperCase(),
    )
    addExtractOnlyCase(extension, archive, 'extract-only-payload.txt')
  }
  const xarArchive = path.join(fixtureDirectory, 'extract-only.xar')
  createXarFixture(xarArchive, 'extract-only-payload.txt', extractOnlyPayload)
  addExtractOnlyCase('xar', xarArchive, 'extract-only-payload.txt')
  const wslExtProbe = spawnSync(
    'wsl.exe',
    ['-d', 'Ubuntu', '--', 'test', '-x', '/sbin/mkfs.ext4'],
    { encoding: 'utf8', timeout: 30_000, windowsHide: true },
  )
  let ext4Archive
  if (wslExtProbe.status === 0) {
    const extSourceDirectory = path.join(fixtureDirectory, 'ext-source')
    mkdirSync(extSourceDirectory, { recursive: true })
    copyFileSync(extractOnlySource, path.join(extSourceDirectory, 'extract-only-payload.txt'))
    for (const version of ['2', '3', '4']) {
      const archive = path.join(fixtureDirectory, `extract-only.ext${version}`)
      runFixtureCommand(
        'wsl.exe',
        [
          '-d',
          'Ubuntu',
          '--',
          `/sbin/mkfs.ext${version}`,
          '-q',
          '-F',
          '-d',
          toWslMountPath(extSourceDirectory),
          toWslMountPath(archive),
          '16M',
        ],
        `EXT${version}`,
      )
      addExtractOnlyCase(`ext${version}`, archive, 'extract-only-payload.txt')
      if (version === '4') {
        ext4Archive = archive
        const extAlias = path.join(fixtureDirectory, 'extract-only.ext')
        const imgAlias = path.join(fixtureDirectory, 'extract-only.img')
        copyFileSync(archive, extAlias)
        copyFileSync(archive, imgAlias)
        addExtractOnlyCase('ext', extAlias, 'extract-only-payload.txt')
        addExtractOnlyCase('img', imgAlias, 'extract-only-payload.txt')
      }
    }
  } else {
    recordMissingFullFormatCapability(
      'WSL EXT2/3/4 generators',
      'install mke2fs in the Ubuntu WSL distribution',
    )
  }
  const qemuImgProbe = existsSync(qemuImg)
    ? spawnSync(qemuImg, ['--version'], {
        encoding: 'utf8',
        timeout: 30_000,
        windowsHide: true,
      })
    : null
  if (wslExtProbe.status === 0 && qemuImgProbe?.status === 0) {
    const virtualDiskSourceDirectory = path.join(fixtureDirectory, 'virtual-disk-source')
    mkdirSync(virtualDiskSourceDirectory, { recursive: true })
    copyFileSync(
      extractOnlySource,
      path.join(virtualDiskSourceDirectory, 'extract-only-payload.txt'),
    )
    const rawDiskImage = path.join(fixtureDirectory, 'virtual-disk-base.raw')
    runFixtureCommand(
      'wsl.exe',
      [
        '-d',
        'Ubuntu',
        '--',
        '/sbin/mkfs.ext4',
        '-q',
        '-F',
        '-d',
        toWslMountPath(virtualDiskSourceDirectory),
        toWslMountPath(rawDiskImage),
        '16M',
      ],
      'virtual-disk EXT4 payload',
    )
    for (const [format, extension] of [
      ['qcow2', 'qcow2'],
      ['vdi', 'vdi'],
      ['vmdk', 'vmdk'],
      ['vpc', 'vhd'],
      ['vhdx', 'vhdx'],
    ]) {
      const image = path.join(fixtureDirectory, `extract-only.${extension}`)
      runFixtureCommand(
        qemuImg,
        ['convert', '-f', 'raw', '-O', format, rawDiskImage, image],
        format.toUpperCase(),
      )
      addExtractOnlyCase(extension, image, 'extract-only-payload.txt')
      if (extension === 'qcow2') {
        for (const alias of ['qcow', 'qcow2c']) {
          const aliasImage = path.join(fixtureDirectory, `extract-only.${alias}`)
          copyFileSync(image, aliasImage)
          addExtractOnlyCase(alias, aliasImage, 'extract-only-payload.txt')
        }
      }
    }
    console.log(
      '[desktop-e2e] generated QCOW2, VDI, VMDK, VHD and VHDX images with known payloads',
    )
  } else {
    recordMissingFullFormatCapability(
      'QCOW2/VDI/VMDK/VHD/VHDX generators',
      'npm run test:tools:qemu-img and install mke2fs in Ubuntu WSL',
    )
  }
  const mkfsFat = path.join(wslFsToolRoot, 'usr', 'sbin', 'mkfs.fat')
  const mcopy = path.join(wslFsToolRoot, 'usr', 'bin', 'mcopy')
  const mtools = path.join(wslFsToolRoot, 'usr', 'bin', 'mtools')
  const mkntfs = path.join(wslFsToolRoot, 'sbin', 'mkntfs')
  const ntfscp = path.join(wslFsToolRoot, 'sbin', 'ntfscp')
  const wslFsLibraryPath = path.join(wslFsToolRoot, 'lib', 'x86_64-linux-gnu')
  // mcopy is a package symlink that Windows Node cannot stat reliably on DrvFs.
  const hasWslFsTools = [mkfsFat, mtools, mkntfs, ntfscp].every(existsSync)
  if (qemuImgProbe?.status === 0 && hasWslFsTools) {
    const fatImage = path.join(fixtureDirectory, 'extract-only.fat')
    runFixtureCommand(
      'wsl.exe',
      [
        '-d',
        'Ubuntu',
        '--',
        toWslMountPath(mkfsFat),
        '-C',
        '-F',
        '16',
        '--invariant',
        toWslMountPath(fatImage),
        '16384',
      ],
      'FAT16',
    )
    runFixtureCommand(
      'wsl.exe',
      [
        '-d',
        'Ubuntu',
        '--',
        toWslMountPath(mcopy),
        '-i',
        toWslMountPath(fatImage),
        toWslMountPath(extractOnlySource),
        '::extract-only-payload.txt',
      ],
      'FAT16 payload copy',
    )
    addExtractOnlyCase('fat', fatImage, 'extract-only-payload.txt')

    const ntfsImage = path.join(fixtureDirectory, 'extract-only.ntfs')
    runFixtureCommand(qemuImg, ['create', '-f', 'raw', ntfsImage, '32M'], 'NTFS raw image')
    const ntfsEnvironment = [
      '-d',
      'Ubuntu',
      '--',
      '/usr/bin/env',
      `LD_LIBRARY_PATH=${toWslMountPath(wslFsLibraryPath)}`,
    ]
    runFixtureCommand(
      'wsl.exe',
      [
        ...ntfsEnvironment,
        toWslMountPath(mkntfs),
        '-F',
        '-Q',
        '-L',
        'LONGTEST',
        toWslMountPath(ntfsImage),
      ],
      'NTFS',
    )
    runFixtureCommand(
      'wsl.exe',
      [
        ...ntfsEnvironment,
        toWslMountPath(ntfscp),
        toWslMountPath(ntfsImage),
        toWslMountPath(extractOnlySource),
        '/extract-only-payload.txt',
      ],
      'NTFS payload copy',
    )
    addExtractOnlyCase('ntfs', ntfsImage, 'extract-only-payload.txt')
    console.log('[desktop-e2e] generated FAT16 and NTFS images with known payloads')
  } else {
    recordMissingFullFormatCapability(
      'FAT16/NTFS generators',
      'npm run test:tools:qemu-img && npm run test:tools:wsl-fs',
    )
  }
  const wslSquashFsProbe = spawnSync(
    'wsl.exe',
    ['-d', 'Ubuntu', '--', 'test', '-x', '/usr/bin/mksquashfs'],
    { encoding: 'utf8', timeout: 30_000, windowsHide: true },
  )
  if (wslSquashFsProbe.status === 0) {
    const squashFsSourceDirectory = path.join(fixtureDirectory, 'squashfs-source')
    mkdirSync(squashFsSourceDirectory, { recursive: true })
    copyFileSync(
      extractOnlySource,
      path.join(squashFsSourceDirectory, 'extract-only-payload.txt'),
    )
    const squashFsArchive = path.join(fixtureDirectory, 'extract-only.squashfs')
    runFixtureCommand(
      'wsl.exe',
      [
        '-d',
        'Ubuntu',
        '--',
        '/usr/bin/mksquashfs',
        toWslMountPath(squashFsSourceDirectory),
        toWslMountPath(squashFsArchive),
        '-noappend',
        '-quiet',
        '-no-progress',
      ],
      'SquashFS',
    )
    console.log('[desktop-e2e] generated a real SquashFS image with a known payload')
    addExtractOnlyCase('squashfs', squashFsArchive, 'extract-only-payload.txt')
    const squashFsAlias = path.join(fixtureDirectory, 'extract-only.sfs')
    copyFileSync(squashFsArchive, squashFsAlias)
    addExtractOnlyCase('sfs', squashFsAlias, 'extract-only-payload.txt')
  } else {
    recordMissingFullFormatCapability(
      'SquashFS generator',
      'install squashfs-tools in the Ubuntu WSL distribution',
    )
  }

  const apfsGo = path.join(apfsToolRoot, 'go-sdk', 'go', 'bin', 'go.exe')
  const apfsSource = path.join(apfsToolRoot, 'source', 'go.mod')
  const apfsGenerator = path.join(root, 'tests', 'fixtures', 'apfs-generator')
  if (existsSync(apfsGo) && existsSync(apfsSource)) {
    const apfsArchive = path.join(fixtureDirectory, 'extract-only.apfs')
    runFixtureCommand(
      apfsGo,
      ['run', '.', apfsArchive, extractOnlySource],
      'APFS',
      {
        cwd: apfsGenerator,
        env: {
          ...process.env,
          GOTOOLCHAIN: 'local',
          GOMODCACHE: path.join(apfsToolRoot, 'mod-cache'),
          GOCACHE: path.join(apfsToolRoot, 'build-cache'),
        },
        timeout: 180_000,
      },
    )
    addExtractOnlyCase('apfs', apfsArchive, 'extract-only-payload.txt')
    console.log('[desktop-e2e] generated a real APFS image with a known payload')
  } else {
    recordMissingFullFormatCapability('APFS generator', 'npm run test:tools:apfs')
  }

  if (existsSync(hfsxFixture)) {
    addExtractOnlyCase(
      'hfsx',
      hfsxFixture,
      path.join('Firefox', 'known-payload.txt'),
      Buffer.from('Long Decompress HFSX real payload\n', 'utf8'),
    )
    console.log('[desktop-e2e] prepared a non-empty HFSX image with a known payload')
  } else {
    recordMissingFullFormatCapability('HFSX generator', 'npm run test:fixtures:hfsx')
  }
  if (existsSync(hfsFixture)) {
    addExtractOnlyCase(
      'hfs',
      hfsFixture,
      path.join('Firefox', 'known-payload.txt'),
      Buffer.from('Long Decompress HFSX real payload\n', 'utf8'),
    )
  } else {
    recordMissingFullFormatCapability('HFS generator', 'npm run test:fixtures:hfsx')
  }

  const wix3Tools = Object.fromEntries(
    ['candle', 'light', 'torch', 'pyro'].map((tool) => [
      tool,
      path.join(wix3ToolRoot, `${tool}.exe`),
    ]),
  )
  if (Object.values(wix3Tools).every(existsSync)) {
    const installerFixtureRoot = path.join(fixtureDirectory, 'windows-installer-fixtures')
    const productV1Root = path.join(installerFixtureRoot, 'v1')
    const productV2Root = path.join(installerFixtureRoot, 'v2')
    mkdirSync(productV1Root, { recursive: true })
    mkdirSync(productV2Root, { recursive: true })
    const productV1Payload = path.join(productV1Root, 'extract-only-payload.txt')
    const productV2Payload = path.join(productV2Root, 'extract-only-payload.txt')
    const updatedInstallerPayload = Buffer.from(
      `Long Decompress updated MSP payload ${new Date().toISOString()}\n`,
      'utf8',
    )
    writeFileSync(productV1Payload, extractOnlyPayload)
    writeFileSync(productV2Payload, updatedInstallerPayload)
    const productSource = path.join(root, 'tests', 'fixtures', 'minimal-product.wxs')
    const moduleSource = path.join(root, 'tests', 'fixtures', 'minimal-module.wxs')
    const patchSource = path.join(root, 'tests', 'fixtures', 'minimal-patch.wxs')

    for (const [version, source] of [
      ['1', productV1Payload],
      ['2', productV2Payload],
    ]) {
      const productVersion = version === '1' ? '1.0.0' : '1.0.1'
      runFixtureCommand(
        wix3Tools.candle,
        [
          '-nologo',
          `-dSourceFile=${source}`,
          `-dProductVersion=${productVersion}`,
          '-out',
          path.join(installerFixtureRoot, `product-v${version}.wixobj`),
          productSource,
        ],
        `MSI v${version} compile`,
      )
      runFixtureCommand(
        wix3Tools.light,
        [
          '-nologo',
          '-sval',
          '-out',
          path.join(installerFixtureRoot, `product-v${version}.msi`),
          path.join(installerFixtureRoot, `product-v${version}.wixobj`),
        ],
        `MSI v${version}`,
      )
    }

    runFixtureCommand(
      wix3Tools.candle,
      [
        '-nologo',
        `-dSourceFile=${productV1Payload}`,
        '-out',
        path.join(installerFixtureRoot, 'module.wixobj'),
        moduleSource,
      ],
      'MSM compile',
    )
    runFixtureCommand(
      wix3Tools.light,
      [
        '-nologo',
        '-sval',
        '-out',
        path.join(installerFixtureRoot, 'fixture.msm'),
        path.join(installerFixtureRoot, 'module.wixobj'),
      ],
      'MSM',
    )
    runFixtureCommand(
      wix3Tools.torch,
      [
        '-nologo',
        '-p',
        '-xi',
        path.join(installerFixtureRoot, 'product-v1.wixpdb'),
        path.join(installerFixtureRoot, 'product-v2.wixpdb'),
        '-out',
        path.join(installerFixtureRoot, 'fixture.wixmst'),
      ],
      'MSP transform',
    )
    runFixtureCommand(
      wix3Tools.candle,
      [
        '-nologo',
        '-out',
        path.join(installerFixtureRoot, 'patch.wixobj'),
        patchSource,
      ],
      'MSP compile',
    )
    runFixtureCommand(
      wix3Tools.light,
      [
        '-nologo',
        '-sval',
        '-out',
        path.join(installerFixtureRoot, 'patch.wixmsp'),
        path.join(installerFixtureRoot, 'patch.wixobj'),
      ],
      'MSP link',
    )
    runFixtureCommand(
      wix3Tools.pyro,
      [
        '-nologo',
        path.join(installerFixtureRoot, 'patch.wixmsp'),
        '-out',
        path.join(installerFixtureRoot, 'fixture.msp'),
        '-t',
        'RTM',
        path.join(installerFixtureRoot, 'fixture.wixmst'),
      ],
      'MSP',
    )

    addExtractOnlyCase(
      'msi',
      path.join(installerFixtureRoot, 'product-v1.msi'),
      'PayloadFile',
    )
    addExtractOnlyCase(
      'msm',
      path.join(installerFixtureRoot, 'fixture.msm'),
      'PayloadFile.719C727A_2D5C_4ED6_A487_F2BEA6D8094F',
    )
    addExtractOnlyCase(
      'msp',
      path.join(installerFixtureRoot, 'fixture.msp'),
      'PayloadFile',
      updatedInstallerPayload,
    )
    console.log('[desktop-e2e] generated real MSI, MSM and MSP containers with known payloads')
  } else {
    recordMissingFullFormatCapability('MSI/MSM/MSP generators', 'npm run test:tools:wix3')
  }

  const wslDiskLayoutProbe = spawnSync(
    'wsl.exe',
    ['-d', 'Ubuntu', '--', 'sh', '-lc', 'command -v sfdisk >/dev/null && command -v dd >/dev/null'],
    { encoding: 'utf8', timeout: 30_000, windowsHide: true },
  )
  if (ext4Archive && wslDiskLayoutProbe.status === 0) {
    for (const layout of ['gpt', 'mbr']) {
      const diskImage = path.join(fixtureDirectory, `extract-only.${layout}`)
      const wslDiskImage = toWslMountPath(diskImage)
      const wslPartitionImage = toWslMountPath(ext4Archive)
      runFixtureCommand(
        'wsl.exe',
        [
          '-d',
          'Ubuntu',
          '--',
          'bash',
          '-lc',
          [
            'set -euo pipefail',
            `truncate -s 20M '${wslDiskImage}'`,
            `printf '2048,32768,L\\n' | sfdisk --label ${layout === 'gpt' ? 'gpt' : 'dos'} '${wslDiskImage}' >/dev/null`,
            `dd if='${wslPartitionImage}' of='${wslDiskImage}' bs=512 seek=2048 conv=notrunc status=none`,
          ].join('; '),
        ],
        layout.toUpperCase(),
        { timeout: 120_000 },
      )
      addExtractOnlyCase(layout, diskImage, 'extract-only-payload.txt')
    }
    console.log('[desktop-e2e] generated real GPT and MBR disk images with EXT4 payloads')
  } else {
    recordMissingFullFormatCapability(
      'GPT/MBR generators',
      'install util-linux in the Ubuntu WSL distribution',
    )
  }

  const wslCramFsProbe = spawnSync(
    'wsl.exe',
    ['-d', 'Ubuntu', '--', 'test', '-x', '/usr/sbin/mkfs.cramfs'],
    { encoding: 'utf8', timeout: 30_000, windowsHide: true },
  )
  if (wslCramFsProbe.status === 0) {
    const cramFsSourceDirectory = path.join(fixtureDirectory, 'cramfs-source')
    const cramFsArchive = path.join(fixtureDirectory, 'extract-only.cramfs')
    mkdirSync(cramFsSourceDirectory, { recursive: true })
    copyFileSync(
      extractOnlySource,
      path.join(cramFsSourceDirectory, 'extract-only-payload.txt'),
    )
    runFixtureCommand(
      'wsl.exe',
      [
        '-d',
        'Ubuntu',
        '--',
        '/usr/sbin/mkfs.cramfs',
        toWslMountPath(cramFsSourceDirectory),
        toWslMountPath(cramFsArchive),
      ],
      'CRAMFS',
    )
    addExtractOnlyCase('cramfs', cramFsArchive, 'extract-only-payload.txt')
  } else {
    recordMissingFullFormatCapability(
      'CRAMFS generator',
      'install cramfsprogs in the Ubuntu WSL distribution',
    )
  }

  const ihexArchive = path.join(fixtureDirectory, 'extract-only.ihex')
  writeFileSync(ihexArchive, ':0500000048656C6C6F07\n:00000001FF', 'ascii')
  addExtractOnlyCase('ihex', ihexArchive, 'extract-only', Buffer.from('Hello', 'ascii'))

  if (existsSync(nsisFixture)) {
    addExtractOnlyCase(
      'nsis',
      nsisFixture,
      path.join('resources', 'archive-engine', '7-Zip-License.txt'),
      readFileSync(path.join(root, 'src-tauri', 'resources', 'archive-engine', '7-Zip-License.txt')),
    )
  } else {
    recordMissingFullFormatCapability(
      'NSIS installer fixture',
      'build the current release installer or set NSIS_FIXTURE_PATH',
    )
  }

  for (const [label, archive, extractedName, expectedPayload = extractOnlyPayload] of extractOnlyMatrix) {
    const output = path.join(fixtureDirectory, `extract-only-${label}-output`)
    await callDesktopBridge('extractArchive', archive, output)
    assert.deepEqual(
      readFileSync(path.join(output, extractedName)),
      expectedPayload,
      `${label} extraction must reproduce the real sample byte-for-byte`,
    )
  }
  await callDesktopBridge('clearTasks')

  if (existsSync(ovmfFirmware)) {
    console.log('[desktop-e2e] verifying a pinned Ubuntu OVMF UEFI firmware image')
    const firmwareFixture = path.join(fixtureDirectory, 'extract-only.uefif')
    copyFileSync(ovmfFirmware, firmwareFixture)
    const firmwareOutput = path.join(fixtureDirectory, 'uefi-firmware-output')
    await callDesktopBridge('extractArchive', firmwareFixture, firmwareOutput)
    const peiCore = path.join(
      firmwareOutput,
      '9E21FD93',
      'EE4E5898',
      'VOLUME',
      'PeiCore',
      '1.efi',
    )
    assert.equal(
      fileSha256(peiCore),
      'bb229cf4e15c4d96e67dff30770f5ca47e2e513f496b5d09c0daf96a53c12e9d',
      'UEFI firmware extraction must reproduce the pinned PeiCore module',
    )
    verifiedDeclaredExtensions.add('uefif')
    await callDesktopBridge('clearTasks')
  } else {
    recordMissingFullFormatCapability('UEFI firmware fixture', 'npm run test:fixtures:ovmf')
  }

  console.log('[desktop-e2e] verifying a real Debian package container')
  const debianBinary = Buffer.from('2.0\n', 'ascii')
  const controlSource = path.join(fixtureDirectory, 'control.txt')
  const controlTar = path.join(fixtureDirectory, 'control.tar')
  const dataTar = path.join(fixtureDirectory, 'data.tar')
  writeFileSync(controlSource, 'Package: long-decompress-e2e\nVersion: 1.0\n', 'utf8')
  runFixtureCommand(
    'tar.exe',
    ['-cf', controlTar, '--format', 'pax', path.basename(controlSource)],
    'DEB control.tar',
  )
  runFixtureCommand(
    'tar.exe',
    ['-cf', dataTar, '--format', 'pax', path.basename(extractOnlySource)],
    'DEB data.tar',
  )
  const debArchive = path.join(fixtureDirectory, 'extract-only.deb')
  createArEntries(debArchive, [
    ['debian-binary', debianBinary],
    ['control.tar', readFileSync(controlTar)],
    ['data.tar', readFileSync(dataTar)],
  ])
  const udebArchive = path.join(fixtureDirectory, 'extract-only.udeb')
  copyFileSync(debArchive, udebArchive)
  for (const [extension, archive] of [['deb', debArchive], ['udeb', udebArchive]]) {
    const debOutput = path.join(fixtureDirectory, `extract-only-${extension}-output`)
    await callDesktopBridge('extractArchive', archive, debOutput)
    const debPayloadOutput = path.join(
      fixtureDirectory,
      `extract-only-${extension}-payload-output`,
    )
    await callDesktopBridge('extractArchive', path.join(debOutput, 'data.tar'), debPayloadOutput)
    assert.deepEqual(
      readFileSync(path.join(debPayloadOutput, 'extract-only-payload.txt')),
      extractOnlyPayload,
      `${extension} data archive must reproduce the package payload byte-for-byte`,
    )
    verifiedDeclaredExtensions.add(extension)
  }
  await callDesktopBridge('clearTasks')

  console.log('[desktop-e2e] verifying pinned upstream RAR, LHA, RPM and DMG/HFS samples')
  runFixtureCommand(
    process.execPath,
    [path.join(root, 'scripts', 'fetch-archive-test-fixtures.mjs')],
    'external archive',
  )
  const upstreamMatrix = [
    [
      'rar5',
      'libarchive-rar5-stored.rar',
      'helloworld.txt',
      'fef9ad8cf601b43f76c6320075f62267c6e5c0a526d750a70b80c919a4a0aad8',
    ],
    [
      'lha',
      'libarchive-lha-lh0.lzh',
      'file1',
      'd0c504f06bbd64d183524eb35e5482ee5d966d456b905a24147165b2904d301b',
    ],
    [
      'rpm',
      'libarchive-cpio-svr4-gzip.rpm',
      'rpmsample-1.0.0-1.noarch.cpio',
      '0e74cd48811782ad214e89ddeb478ebdcd17f2274f2a86e580fc6d1ac0e6d67d',
    ],
    [
      'dmg-hfs',
      'qemu-simple-hfs.dmg',
      path.join('qemu-iotest', 'simple'),
      '42eb54fc42befa10ed033996f1c15295751f22993c18dd0a7e4bf7c75b6acae3',
    ],
  ]
  for (const [label, fixtureName, extractedName, expectedSha256] of upstreamMatrix) {
    const archive = path.join(externalFixtureDirectory, fixtureName)
    const output = path.join(fixtureDirectory, `upstream-${label}-output`)
    await callDesktopBridge('extractArchive', archive, output)
    assert.equal(
      fileSha256(path.join(output, extractedName)),
      expectedSha256.toLowerCase(),
      `${label} upstream sample output must match its known SHA-256`,
    )
    if (label === 'rar5') {
      verifiedDeclaredExtensions.add('rar')
    } else if (label === 'lha') {
      verifiedDeclaredExtensions.add('lzh')
      const lhaAlias = path.join(fixtureDirectory, 'extract-only.lha')
      copyFileSync(archive, lhaAlias)
      const lhaOutput = path.join(fixtureDirectory, 'upstream-lha-alias-output')
      await callDesktopBridge('extractArchive', lhaAlias, lhaOutput)
      assert.equal(
        fileSha256(path.join(lhaOutput, extractedName)),
        expectedSha256.toLowerCase(),
        'lha alias extraction must reproduce the pinned output',
      )
      verifiedDeclaredExtensions.add('lha')
    } else if (label === 'rpm') {
      verifiedDeclaredExtensions.add('rpm')
    } else if (label === 'dmg-hfs') {
      verifiedDeclaredExtensions.add('dmg')
    }
  }
  await callDesktopBridge('clearTasks')

  const encryptedRar = path.join(
    externalFixtureDirectory,
    'libarchive-rar-encrypted.rar',
  )
  if (existsSync(encryptedRar)) {
    console.log('[desktop-e2e] verifying encrypted RAR wrong-password rejection')
    const wrongPasswordStartedAt = Date.now()
    const wrongPasswordOutput = path.join(fixtureDirectory, 'rar-encrypted-wrong-password')
    const wrongPasswordError = await callDesktopBridgeFailure(
      'extractArchive',
      encryptedRar,
      wrongPasswordOutput,
      'wrong-password',
    )
    assert.match(
      wrongPasswordError,
      /password|encrypted|decrypt|checksum|crc|密码|解密/i,
      `encrypted RAR must report a password-related failure: ${wrongPasswordError}`,
    )
    assert.equal(
      existsSync(path.join(wrongPasswordOutput, 'foo.txt')),
      false,
      'wrong RAR password must not publish decrypted output',
    )
    assert.ok(
      Date.now() - wrongPasswordStartedAt < 60_000,
      'wrong RAR password rejection must complete within 60 seconds',
    )
    await callDesktopBridge('clearTasks')

    console.log('[desktop-e2e] verifying encrypted RAR correct-password extraction')
    const encryptedRarOutput = path.join(fixtureDirectory, 'rar-encrypted-correct-password')
    await callDesktopBridge('extractArchive', encryptedRar, encryptedRarOutput, '12345678')
    assert.equal(
      fileSha256(path.join(encryptedRarOutput, 'foo.txt')),
      '325d7b459b439684cad8825cbf2e488de15518103de09c56a42d6b1875081ee7',
      'encrypted RAR foo.txt must match the pinned plaintext',
    )
    assert.equal(
      fileSha256(path.join(encryptedRarOutput, 'bar.txt')),
      '7113d093a90b4a5cbac15a3bc8e85efbac50556c2a1f58f70a283cb2c373f1d5',
      'encrypted RAR bar.txt must match the pinned plaintext',
    )
    await callDesktopBridge('clearTasks')
  } else {
    recordMissingFullFormatCapability(
      'encrypted RAR fixture',
      'npm run test:fixtures:archives',
    )
  }
  const declaredExtensions = [
    ...capabilitySource.matchAll(/extensions:\s*\[([^\]]+)\]/g),
  ].flatMap((match) => [...match[1].matchAll(/'([^']+)'/g)].map((entry) => entry[1]))
  const unverifiedDeclaredExtensions = [...new Set(declaredExtensions)]
    .filter((extension) => !verifiedDeclaredExtensions.has(extension))
    .sort()
  for (const extension of unverifiedDeclaredExtensions) {
    recordMissingFullFormatCapability(
      `declared .${extension} extraction`,
      'add a non-empty real fixture and byte-for-byte desktop assertion',
    )
  }
  assertFullFormatMatrixReady()

  navigation = await driver.findElements(By.css('aside nav > button'))
  await navigation[navigation.length - 1].click()
  await driver.wait(async () => (await driver.getCurrentUrl()).includes('#/settings'), 30_000)
  assert.ok(await waitForNonEmptyText('main h1'), 'the settings heading is empty')

  const cancellableOutput = path.join(fixtureDirectory, 'cancelled-task.partial')
  console.log('[desktop-e2e] verifying cancellable task cleanup')
  const cancellableTaskId = await callDesktopBridge('startCancellableTask', cancellableOutput)
  await waitForNonEmptyFile(cancellableOutput)
  console.log('[desktop-e2e] cancellable output is active')
  await driver.executeScript("document.querySelector('.progress-summary')?.click()")
  await waitForElement('.progress-panel button[data-testid="cancel-task"]')
  console.log('[desktop-e2e] cancel action is visible')
  await driver.executeScript(
    "document.querySelector('.progress-panel button[data-testid=\"cancel-task\"]')?.click()",
  )
  await driver.wait(
    async () => (await callDesktopBridge('taskStatus', cancellableTaskId)) === 'cancelled',
    30_000,
  )
  console.log('[desktop-e2e] task store observed cancellation')
  await driver.wait(() => !existsSync(cancellableOutput), 30_000)
  console.log('[desktop-e2e] partial output was removed')
  await callDesktopBridge('clearTasks')

  console.log('[desktop-e2e] verifying active-task exit confirmation')
  await callDesktopBridge('setCloseToTray', false)
  await callDesktopBridge('seedActiveTask')
  assert.deepEqual(
    await callDesktopBridge('desktopBehaviorState'),
    { close_to_tray: false, has_active_tasks: true },
    'the native close handler must observe the active task before a close request',
  )
  assert.equal(
    await callDesktopBridge('requestExitConfirmation'),
    true,
    'the native close decision must request confirmation for an active task',
  )
  const exitDialog = await waitForElement('[role="dialog"]')
  assert.ok(
    (await exitDialog.findElements(By.css('button'))).length >= 3,
    'active-task exit confirmation must provide cancel, background, and stop-and-exit actions',
  )
  assert.equal(
    await callDesktopBridge('isWindowVisible'),
    true,
    'the window must remain visible while active-task exit confirmation is open',
  )
  const exitButtons = await exitDialog.findElements(By.css('button'))
  await exitButtons[0].click()
  await driver.wait(async () => (await driver.findElements(By.css('[role="dialog"]'))).length === 0, 30_000)
  await callDesktopBridge('clearTasks')

  console.log('[desktop-e2e] verifying update blocking while a task is active')
  await callDesktopBridge('seedActiveTask')
  await callDesktopBridge('showAvailableUpdate')
  const updateDialog = await waitForElement('[role="dialog"]')
  assert.ok(
    (await updateDialog.findElements(By.css('button:disabled'))).length > 0,
    'the install action must be disabled while a desktop task is active',
  )
  await callDesktopBridge('clearTasks')
  await driver.wait(
    async () => (await updateDialog.findElements(By.css('button:disabled'))).length === 0,
    30_000,
  )
  await callDesktopBridge('reset')
  await callDesktopBridge('setCloseToTray', true)

  console.log('[desktop-e2e] verifying close-to-tray and second-instance restore')
  assert.deepEqual(
    await callDesktopBridge('desktopBehaviorState'),
    { close_to_tray: true, has_active_tasks: false },
    'the native close handler must be configured to hide an idle window to the tray',
  )
  const hiddenMarker = path.join(fixtureDirectory, 'window-hidden.marker')
  const restoredMarker = path.join(fixtureDirectory, 'window-restored.marker')
  await hideDesktopWindow(hiddenMarker)
  await waitForLocalFileContent(hiddenMarker, 'hidden')
  forwardContextAction('--desktop-e2e-restore', [restoredMarker])
  await waitForLocalFileContent(restoredMarker, 'visible')

  completedSuccessfully = true
  console.log('Real Windows Tauri desktop archive and lifecycle tests passed.')
  }
  }
  }
  }
  }
  }
  }
} catch (error) {
  driverOutput += `\nTest failure: ${error?.stack || error}\n`
  await captureFailure()
  throw error
} finally {
  if (autoStartOnly && autoStartRegistryOwnedByTest) {
    removeAutoStartRegistryValue()
  }
  if (devToolsPortMirror) clearInterval(devToolsPortMirror)
  if (driver) {
    try {
      await driver.quit()
    } catch {
      // Continue with process-tree cleanup below.
    }
  }
  terminateProcessTree(tauriDriverProcess?.pid)
  if (completedSuccessfully && fixtureDirectory) {
    const expectedPrefix = `${path.resolve(tmpdir())}${path.sep}`
    const resolvedFixtureDirectory = path.resolve(fixtureDirectory)
    if (resolvedFixtureDirectory.startsWith(expectedPrefix)) {
      rmSync(resolvedFixtureDirectory, { recursive: true, force: true })
    }
  }
}
