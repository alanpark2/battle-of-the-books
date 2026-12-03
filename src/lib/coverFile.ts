const MAX_IMAGE_BYTES = 1_500_000
const MAX_DATA_URL_CHARS = 600_000

export interface PreparedCover {
  contentType: string
  base64: string
  dataUrl: string
}

function readDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('The image could not be read.'))
    reader.readAsDataURL(blob)
  })
}

async function shrinkCover(file: Blob) {
  const bitmap = await createImageBitmap(file)
  const maxEdge = 960
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height, 1))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('This browser could not prepare that image.')
  context.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82))
  if (!blob) throw new Error('This browser could not prepare that image.')
  return blob
}

export async function prepareCover(file: File): Promise<PreparedCover> {
  const type = file.type === 'image/jpg' ? 'image/jpeg' : file.type
  if (type !== 'image/jpeg' && type !== 'image/png' && type !== 'image/webp') {
    throw new Error('Use a JPEG, PNG, or WebP image.')
  }
  if (file.size > MAX_IMAGE_BYTES) throw new Error('That image is over 1.5 MB. Choose a smaller file.')
  if (file.size < 16) throw new Error('That file looks empty.')
  let blob: Blob = file
  let contentType = type
  if (file.size > 280_000) {
    const shrunk = await shrinkCover(file)
    if (shrunk.size > MAX_IMAGE_BYTES) throw new Error('That image is over 1.5 MB. Choose a smaller file.')
    blob = shrunk
    contentType = 'image/jpeg'
  }
  const dataUrl = await readDataUrl(blob)
  const marker = 'base64,'
  const splitAt = dataUrl.indexOf(marker)
  if (splitAt < 0) throw new Error('The image could not be read.')
  if (dataUrl.length > MAX_DATA_URL_CHARS) {
    throw new Error('That image is still too large. Choose a smaller picture.')
  }
  return { contentType, base64: dataUrl.slice(splitAt + marker.length), dataUrl }
}
