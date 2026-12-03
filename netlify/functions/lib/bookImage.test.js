import { describe, expect, it } from 'vitest'
import { decodeImagePayload, MAX_IMAGE_BYTES } from './bookImage.js'

function payload(bytes, type) {
  return decodeImagePayload(type, Buffer.from(bytes).toString('base64'))
}

describe('book cover uploads', () => {
  it('accepts a real jpeg, png, or webp and rejects everything else', () => {
    const jpeg = Buffer.alloc(32, 0)
    jpeg[0] = 0xff
    jpeg[1] = 0xd8
    jpeg[2] = 0xff
    expect(payload(jpeg, 'image/jpeg').ext).toBe('jpg')

    const png = Buffer.alloc(32, 0)
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    expect(payload(png, 'image/png').contentType).toBe('image/png')

    const webp = Buffer.alloc(32, 0)
    webp.write('RIFF', 0, 'ascii')
    webp.write('WEBP', 8, 'ascii')
    expect(payload(webp, 'image/webp').ext).toBe('webp')

    expect(payload(Buffer.from('%PDF-1.7 more bytes here'), 'application/pdf').error).toMatch(/JPEG, PNG, or WebP/)
    expect(payload(Buffer.from('not an image but long'), 'image/png').error).toMatch(/does not match/)
  })

  it('rejects a cover over 1.5 MB', () => {
    const jpeg = Buffer.alloc(MAX_IMAGE_BYTES + 1, 0)
    jpeg[0] = 0xff
    jpeg[1] = 0xd8
    jpeg[2] = 0xff
    expect(payload(jpeg, 'image/jpeg').error).toMatch(/1\.5 MB/)
  })
})
