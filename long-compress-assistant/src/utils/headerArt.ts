// Keep the image out of the general settings JSON sent to Rust on every change.
const key = 'app-header-art-v1'
export type HeaderMode = 'theme' | 'custom' | 'hidden'

export function loadHeaderArt() {
  try {
    const image = localStorage.getItem(key)
    if (image && /^data:image\/webp;base64,[a-zA-Z0-9+/]+=*$/.test(image)) return image
  } catch { /* Fall back to the theme in a read-only WebView. */ }
  return ''
}

export function storeHeaderArt(image: string) {
  if (image) localStorage.setItem(key, image)
  else localStorage.removeItem(key)
}

// Retain enough height to let users reposition a photo without saving the original.
export async function prepareHeaderArt(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
    throw Error('请选择 JPG、PNG 或 WebP 图片')
  if (file.size > 32 * 1024 * 1024) throw Error('请选择小于 32 MB 的图片')
  const bitmap = await createImageBitmap(file).catch(() => { throw Error('无法打开这张图片，请换一张') })
  try {
    const canvas = document.createElement('canvas')
    const ratio = Math.min(1, 1600 / bitmap.width, 1280 / bitmap.height)
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio))
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw Error('图片加载失败，请重试')
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const image = canvas.toDataURL('image/webp', .88)
    if (!image.startsWith('data:image/webp;')) throw Error('图片保存失败，请换一张')
    return image
  } finally {
    bitmap.close()
  }
}
