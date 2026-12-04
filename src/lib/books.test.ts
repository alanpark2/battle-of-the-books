import { describe, expect, it } from 'vitest'
import { BOOKS, bookCreatePayload, bookDetailsLine, readPageCount } from './books.ts'

describe('bookCreatePayload', () => {
  it('leaves a null cover off the new document', () => {
    const payload = bookCreatePayload(BOOKS[0])
    expect(payload).not.toHaveProperty('imageUrl')
    expect(payload.claimedByUid).toBeNull()
    expect(payload.title).toBe(BOOKS[0].title)
  })

  it('joins the page count and genre for the sign-up card', () => {
    expect(bookDetailsLine({ pages: 1234, genre: 'Fantasy' })).toBe('1,234 pages · Fantasy')
    expect(bookDetailsLine({ pages: null, genre: '  ' })).toBe('')
    expect(readPageCount('')).toBeNull()
    expect(readPageCount('248')).toBe(248)
    expect(() => readPageCount('12.5')).toThrow(/whole number/)
  })

  it('keeps a cover that is already a real address', () => {
    const payload = bookCreatePayload({ ...BOOKS[1], imageUrl: 'https://example.com/cover.jpg' })
    expect(payload.imageUrl).toBe('https://example.com/cover.jpg')
  })
})
