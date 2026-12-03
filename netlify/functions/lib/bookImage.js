export const MAX_IMAGE_BYTES = 1_500_000
export const MAX_DATA_URL_CHARS = 600_000

const TYPES = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

export function normalizedImageType(contentType) {
  const type = String(contentType || '').toLowerCase()
  if (!TYPES[type]) return null
  return { ext: TYPES[type], contentType: type === 'image/jpg' ? 'image/jpeg' : type }
}

export function imageMagicOk(buffer, contentType) {
  if (!buffer || buffer.length < 12) return false
  if (contentType === 'image/png') {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47
  }
  if (contentType === 'image/webp') {
    return buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP'
  }
  return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
}

export function decodeImagePayload(contentType, data) {
  const normalized = normalizedImageType(contentType)
  if (!normalized) return { error: 'Use a JPEG, PNG, or WebP image.' }
  const cleaned = String(data || '').replace(/^data:[^;]+;base64,/, '').replace(/\s/g, '')
  if (!cleaned) return { error: 'The image data was empty.' }
  const buffer = Buffer.from(cleaned, 'base64')
  if (buffer.length > MAX_IMAGE_BYTES) return { error: 'That image is over 1.5 MB. Choose a smaller file.' }
  if (buffer.length < 16 || !imageMagicOk(buffer, normalized.contentType)) {
    return { error: 'That file does not match a JPEG, PNG, or WebP image.' }
  }
  return { buffer, base64: cleaned, ext: normalized.ext, contentType: normalized.contentType }
}
