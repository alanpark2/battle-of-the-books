import { describe, expect, it } from 'vitest'
import { BOOKS, bookCreatePayload, bookDetailsLine, bookReaders, claimUpdate, readPageCount, readerHasBook } from './books.ts'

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

  it('lets more than one adult sign up for the same book', () => {
    const first = claimUpdate({ claimedByUid: null, claimedByName: null }, { uid: 'alan', name: 'Alan Park' })
    expect(first).toEqual({
      readers: { alan: 'Alan Park' },
      claimedByUid: 'alan',
      claimedByName: 'Alan Park',
    })
    const second = claimUpdate(
      { claimedByUid: 'alan', claimedByName: 'Alan Park', readers: { alan: 'Alan Park' } },
      { uid: 'jordan', name: 'Jordan Lee' },
    )
    expect(second.claimedByUid).toBeUndefined()
    expect(second.readers).toEqual({ alan: 'Alan Park', jordan: 'Jordan Lee' })
    const readers = bookReaders({
      claimedByUid: 'alan',
      claimedByName: 'Alan Park',
      readers: { jordan: 'Jordan Lee' },
    })
    expect(readers.map((reader) => reader.name)).toEqual(['Alan Park', 'Jordan Lee'])
    expect(readerHasBook({ claimedByUid: 'alan', claimedByName: 'Alan Park' }, 'alan')).toBe(true)
    expect(readerHasBook({ claimedByUid: 'alan', claimedByName: 'Alan Park' }, 'jordan')).toBe(false)
  })

  it('keeps a cover that is already a real address', () => {
    const payload = bookCreatePayload({ ...BOOKS[1], imageUrl: 'https://example.com/cover.jpg' })
    expect(payload.imageUrl).toBe('https://example.com/cover.jpg')
  })
})
