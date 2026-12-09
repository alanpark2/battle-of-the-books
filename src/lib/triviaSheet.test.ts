import { describe, expect, it } from 'vitest'
import { parseCsv, parseTriviaSheetCsv, triviaSheetTemplateCsv } from './triviaSheet.ts'

const demoBooks = [
  { id: 'hp', title: "Harry Potter and the Sorcerer's Stone" },
  { id: 'shrek', title: 'Shrek' },
]

const liveBooks = [
  { id: 'wonder', title: 'Wonder' },
  { id: 'holes', title: 'Holes' },
]

describe('triviaSheet', () => {
  it('parses quoted CSV cells', () => {
    expect(parseCsv('a,"b, c",d\n1,2,3')).toEqual([
      ['a', 'b, c', 'd'],
      ['1', '2', '3'],
    ])
  })

  it('parses a Google Sheets style demo template', () => {
    const csv = triviaSheetTemplateCsv('demo', demoBooks)
    const parsed = parseTriviaSheetCsv(csv, 'demo', demoBooks)
    expect(parsed.error).toBeUndefined()
    expect(parsed.rows.length).toBe(2)
    expect(parsed.rows[0].bookTitle).toBe("Harry Potter and the Sorcerer's Stone")
    expect(parsed.rows[1].bookId).toBe('general-trivia')
    expect(parsed.rows[1].difficulty).toBe('easy')
  })

  it('parses a history topic template', () => {
    const topics = [{ id: 'hist-civil', title: 'Civil War' }]
    const csv = triviaSheetTemplateCsv('history', topics)
    expect(csv.split('\n')[0]).toBe('question,answer,difficulty,topic')
    const parsed = parseTriviaSheetCsv(csv, 'history', topics)
    expect(parsed.error).toBeUndefined()
    expect(parsed.rows[0].bookTitle).toBe('Civil War')
    expect(parsed.rows[0].bookId).toBe('hist-civil')
  })

  it('accepts new history topics and medium difficulty from a blank shelf', () => {
    const csv =
      'question,answer,difficulty,topic\nWhat is an igloo?,A snow house,Easy,Arctic\nWhy build tunnels?,Warmth,Medium,Arctic\n'
    const parsed = parseTriviaSheetCsv(csv, 'history', [])
    expect(parsed.error).toBeUndefined()
    expect(parsed.rows).toHaveLength(2)
    expect(parsed.rows[0]).toMatchObject({ bookId: '', bookTitle: 'Arctic', difficulty: 'easy' })
    expect(parsed.rows[1].difficulty).toBe('regular')
  })

  it('resolves live books by title and rejects unknown titles', () => {
    const ok = parseTriviaSheetCsv(
      'question,answer,difficulty,book\nWho is Auggie?,August Pullman,regular,Wonder\n',
      'live',
      liveBooks,
    )
    expect(ok.rows[0]).toMatchObject({ bookId: 'wonder', difficulty: 'regular' })

    const bad = parseTriviaSheetCsv(
      'question,answer,difficulty,book\nWho?,X,regular,Not A Real Book\n',
      'live',
      liveBooks,
    )
    expect(bad.error).toMatch(/No live book/i)
  })
})
