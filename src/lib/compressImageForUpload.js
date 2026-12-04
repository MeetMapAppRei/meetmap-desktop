/**
 * Resize + re-encode images before upload to cut bandwidth.
 */
const DEFAULT_MAX_WIDTH = 1280
const DEFAULT_QUALITY = 0.82
const SKIP_IF_SMALLER_THAN = 180 * 1024 // bytes

function canTryCanvasCompress(file) {
  const type = file.type || ''
  if (type === 'image/svg+xml' || type === 'image/gif') return false
  if (type.startsWith('image/')) return true
  // Some desktop picks (especially dragged files) omit a MIME type.
  if (!type || type === 'application/octet-stream') {
    return /\.(jpe?g|png|webp|heic|heif|bmp|avif)$/i.test(file.name || '')
  }
  return false
}

export async function compressImageForUpload(file, options = {}) {
  if (!file || typeof file !== 'object') return file
  if (!canTryCanvasCompress(file)) return file
  if (!options.forceOutput && file.size > 0 && file.size < SKIP_IF_SMALLER_THAN) return file

  let bitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    return file
  }

  let { width, height } = bitmap
  if (width < 1 || height < 1) {
    bitmap.close?.()
    return file
  }

  const maxWidth = options.maxWidth ?? DEFAULT_MAX_WIDTH
  const quality = options.quality ?? DEFAULT_QUALITY
  if (width > maxWidth) {
    height = Math.round((height * maxWidth) / width)
    width = maxWidth
  }

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    bitmap.close?.()
    return file
  }

  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close?.()

  const blob = await new Promise((resolve) => {
    canvas.toBlob((b) => resolve(b), 'image/jpeg', quality)
  })
  if (!blob) return file
  // Don't replace if compression didn't help (unless caller needs a JPEG under a byte cap)
  if (!options.forceOutput && blob.size >= file.size * 0.95) return file

  const base = String(file.name || 'photo').replace(/\.[^.]+$/, '') || 'photo'
  return new File([blob], `${base}.jpg`, {
    type: 'image/jpeg',
    lastModified: Date.now(),
  })
}

/**
 * Shrink until under maxBytes. Base64 JSON uploads expand ~4/3, and Vercel
 * rejects request bodies over 4.5MB with HTTP 413.
 * @param {File|Blob} file
 * @param {number} [maxBytes]
 * @param {{ maxWidth?: number, quality?: number }} [seed]
 */
export async function compressImageForUploadUnder(file, maxBytes = 2_200_000, seed = {}) {
  if (!file || typeof file !== 'object') return file
  if (file.size > 0 && file.size <= maxBytes) return file

  let w = seed.maxWidth ?? 1400
  let q = seed.quality ?? 0.72
  let cur = file

  for (let pass = 0; pass < 10; pass++) {
    const next = await compressImageForUpload(cur, {
      maxWidth: w,
      quality: q,
      forceOutput: true,
    })
    cur = next
    if (cur.size > 0 && cur.size <= maxBytes) return cur
    w = Math.max(480, Math.floor(w * 0.85))
    q = Math.max(0.4, +(q - 0.08).toFixed(2))
  }
  return cur
}
