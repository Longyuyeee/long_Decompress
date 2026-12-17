import type { BatchConfigPatch } from '@/types/batchConfig'
import type { ConversionPatch } from '@/types/archiveConversion'
export interface BatchSubject { name: string; path?: string; format?: string; encrypted?: boolean; split?: boolean }
/** Describe only the staged patch. Never include credential values. */
export function batchConfigSummary(patch: BatchConfigPatch | ConversionPatch, english = false): string[] {
  const rows: string[] = []
  const tr = (zh:string, en:string) => english ? en : zh
  if (patch.format !== undefined) rows.push(`${tr('格式：','Format · ')}${patch.format.toUpperCase()}`)
  if (patch.level !== undefined) rows.push(`${tr('压缩强度：','Level · ')}${patch.level}`)
  if(patch.sevenZipFilter !== undefined) rows.push(`${tr('7Z 预处理：','7Z filter · ')}${patch.sevenZipFilter === 'delta' ? 'Delta' : patch.sevenZipFilter === 'bcj_x86' ? 'x86 BCJ' : patch.sevenZipFilter === 'bcj_arm32' ? 'ARM32 BCJ' : patch.sevenZipFilter === 'bcj_arm_thumb' ? 'ARM Thumb BCJ' : patch.sevenZipFilter === 'bcj_arm64' ? 'ARM64 BCJ' : patch.sevenZipFilter === 'bcj_riscv' ? 'RISC-V BCJ' : tr('关闭','Off')}`)
  if(patch.sevenZipDeltaDistance !== undefined) rows.push(`${tr('Delta 距离：','Delta distance · ')}${patch.sevenZipDeltaDistance}`)
  if (patch.sevenZipMethod !== undefined) rows.push(`${tr('7Z 方法：','7Z method · ')}${patch.sevenZipMethod === 'bzip2' ? 'Bzip2' : patch.sevenZipMethod.toUpperCase()}`)
  if (patch.zipMethod !== undefined) rows.push(`${tr('ZIP 方法：','ZIP method · ')}${({store:tr('仅存储（Store）','Store'),deflate:'Deflate',zstd:'Zstandard',bzip2:'BZip2',ppmd:'PPMd',lzma:'LZMA'})[patch.zipMethod]}`)
  if (patch.wimMethod !== undefined) rows.push(`${tr('WIM/SWM 方法：','WIM/SWM method · ')}${patch.wimMethod === 'store' ? tr('仅存储','Store') : patch.wimMethod === 'solid' ? tr('LZMS 固实','Solid LZMS') : patch.wimMethod.toUpperCase()}`)
  if (patch.outputDirectory !== undefined) rows.push(`${tr('输出目录：','Output · ')}${patch.outputDirectory || tr('各自源文件目录','Next to source')}`)
  if (patch.password !== undefined) rows.push(patch.password ? tr('新包密码：统一设置','Set output password') : tr('新包密码：关闭加密','Disable encryption'))
  if ('sourcePassword' in patch && patch.sourcePassword !== undefined) rows.push(patch.sourcePassword ? tr('原包密码：统一填写','Set source password') : tr('原包密码：清空','Clear source password'))
  if (patch.encryptFilenames !== undefined) rows.push(`${tr('文件名加密：','Name encryption · ')}${patch.encryptFilenames ? tr('启用','On') : tr('关闭','Off')}`)
  if ('splitArchive' in patch && patch.splitArchive !== undefined) rows.push(`${tr('分卷：','Volumes · ')}${patch.splitArchive ? `${patch.splitSize} MiB` : tr('关闭','Off')}`)
  if ('splitMiB' in patch && patch.splitMiB !== undefined) rows.push(`${tr('分卷：','Volumes · ')}${patch.splitMiB ? `${patch.splitMiB} MiB` : tr('关闭','Off')}`)
  if (patch.zipSplitMode !== undefined) rows.push(`${tr('ZIP 卷型：','ZIP volumes · ')}${patch.zipSplitMode === 'standard' ? tr('标准分卷','Standard') : tr('数字切卷','Numbered')}`)
  if (patch.rarRecoveryPercent !== undefined) rows.push(`${tr('RAR 恢复保护：','RAR recovery · ')}${patch.rarRecoveryPercent}%`)
  if (patch.rarRecoveryVolumes !== undefined) rows.push(`${tr('RAR 恢复卷：','Recovery files · ')}${patch.rarRecoveryVolumes}`)
  if ('extractToSubfolder' in patch && patch.extractToSubfolder !== undefined) rows.push(`${tr('文件放置：','Folder layout · ')}${patch.extractToSubfolder ? tr('创建同名子文件夹','Folder per archive') : tr('直接放入输出目录','Directly in destination')}`)
  if (patch.zipPasswordEncoding !== undefined) rows.push(`${tr('ZIP 密码编码：','Password encoding · ')}${patch.zipPasswordEncoding === 'auto' ? tr('自动兼容','Automatic') : patch.zipPasswordEncoding.toUpperCase()}`)
  if ('sourceZipPasswordEncoding' in patch) rows.push(`${tr('原包读取编码：','Source encoding · ')}${patch.sourceZipPasswordEncoding?.toUpperCase() || tr('格式默认值','Default')}`)
  return rows
}
