// A transient choice for one ZIP listing. It must not be copied into a
// password profile, a batch default, or a new archive in the same pane.
export type ZipNameEncoding = 'cp936' | 'cp950' | 'cp932' | 'cp949' | 'utf8'
export interface ZipNameChoice {
  encoding: ZipNameEncoding
  revision: string
}

export interface ZipNamePreview {
  total: number
  changed: number
  conflicts: number
  invalidPath: number
  undecodable: number
  samples: Array<{ index: number; current: string; candidate: string }>
  choice: ZipNameChoice | null
}

export const zipNameEncodings = [
  ['cp936', '简体中文（GBK）', 'Simplified Chinese (GBK)'],
  ['cp950', '繁体中文（Big5）', 'Traditional Chinese (Big5)'],
  ['cp932', '日文（Shift-JIS）', 'Japanese (Shift-JIS)'],
  ['cp949', '韩文（CP949）', 'Korean (CP949)'],
  ['utf8', 'UTF-8', 'UTF-8'],
] as const
