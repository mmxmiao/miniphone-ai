const DEFAULT_MAX_EDGE = 1280
const DEFAULT_QUALITY = 0.82

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error ?? new Error('读取图片失败'))
    reader.readAsDataURL(blob)
  })
}

/**
 * 把图片 Blob 转成可发给多模态模型的 data URL。
 * 长边超过 maxEdge 时会等比缩小并压成 JPEG，降低请求体积与 token 成本。
 */
export async function blobToDataUrl(
  blob: Blob,
  options?: { maxEdge?: number; quality?: number },
): Promise<string> {
  const maxEdge = options?.maxEdge ?? DEFAULT_MAX_EDGE
  const quality = options?.quality ?? DEFAULT_QUALITY

  if (typeof createImageBitmap !== 'function') {
    return readAsDataUrl(blob)
  }

  try {
    const bitmap = await createImageBitmap(blob)
    const longEdge = Math.max(bitmap.width, bitmap.height)
    const scale = longEdge > maxEdge ? maxEdge / longEdge : 1
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) {
      bitmap.close()
      return readAsDataUrl(blob)
    }
    context.drawImage(bitmap, 0, 0, width, height)
    bitmap.close()
    return canvas.toDataURL('image/jpeg', quality)
  } catch {
    return readAsDataUrl(blob)
  }
}
