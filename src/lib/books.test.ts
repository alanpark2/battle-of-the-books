import { describe, expect, it } from 'vitest'
import {
  BOOKS,
  bookCreatePayload,
  bookDetailsLine,
  bookReaders,
  booksForMode,
  claimUpdate,
  demoBookAsBook,
  demoBookIdFromTitle,
  demoQuestionsForShelf,
  historyQuestionsForShelf,
  historyTopicIdFromTitle,
  readPageCount,
  readerHasBook,
  shelfNoun,
} from './books.ts'
import type { DemoBook, HistoryTopic } from '../types.ts'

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

  it('keeps the demo shelf separate from the live shelf', () => {
    const demo: DemoBook = {
      id: 'demo-shrek-ab12',
      title: 'Shrek',
      author: 'William Steig',
      orderIndex: 0,
      imageUrl: 'https://example.com/shrek.jpg',
    }
    expect(demoBookAsBook(demo).title).toBe('Shrek')
    expect(booksForMode(BOOKS, [demo], 'live')).toEqual(BOOKS)
    expect(booksForMode(BOOKS, [demo], 'demo').map((book) => book.id)).toEqual([demo.id])
    expect(demoBookIdFromTitle('Harry Potter!')).toMatch(/^demo-harry-potter-[a-z0-9]+$/)
    expect(
      demoQuestionsForShelf(
        [
          { bookId: demo.id, mode: 'demo' },
          { bookId: 'holes', mode: 'demo' },
          { bookId: 'general-trivia', mode: 'demo' },
          { bookId: demo.id, mode: 'live' },
        ],
        [demo],
      ).map((question) => question.bookId),
    ).toEqual([demo.id, 'general-trivia'])
  })

  it('keeps the history topic shelf separate and labels topics', () => {
    const topic: HistoryTopic = {
      id: 'hist-civil-war-ab12',
      title: 'Civil War',
      author: '',
      orderIndex: 0,
      imageUrl: null,
    }
    expect(booksForMode(BOOKS, [], 'history', [topic]).map((book) => book.id)).toEqual([topic.id])
    expect(historyTopicIdFromTitle('Civil War!')).toMatch(/^hist-civil-war-[a-z0-9]+$/)
    expect(shelfNoun('history')).toBe('topic')
    expect(shelfNoun('demo', true)).toBe('topics')
    expect(shelfNoun('live')).toBe('book')
    expect(
      historyQuestionsForShelf(
        [
          { bookId: topic.id, mode: 'history' },
          { bookId: 'other', mode: 'history' },
          { bookId: topic.id, mode: 'demo' },
        ],
        [topic],
      ).map((question) => question.bookId),
    ).toEqual([topic.id])
  })
})
