import { describe, expect, it } from 'vitest'
import { BOOK_TITLES } from './books.ts'
import { DEMO_QUESTIONS } from './demoData.ts'
import { bookChoices, pickSpread, relayAssignments } from './pick.ts'

describe('question picking', () => {
  it('mixes books instead of repeating the same title three times', () => {
    const picked = pickSpread(DEMO_QUESTIONS, 9)
    expect(picked.length).toBeGreaterThanOrEqual(9)
    const books = new Set(picked.map((question) => question.bookId))
    expect(books.size).toBeGreaterThan(4)
    for (let index = 1; index < picked.length; index += 1) {
      expect(picked[index].bookId).not.toBe(picked[index - 1].bookId)
    }
  })

  it('gives the correct book to exactly one teammate', () => {
    for (let attempt = 0; attempt < 25; attempt += 1) {
      const players = ['p1', 'p2', 'p3', 'p4']
      const assignments = relayAssignments(players, BOOK_TITLES[0], BOOK_TITLES)
      const lucky = players.filter((player) => assignments[player].options.includes(BOOK_TITLES[0]))
      expect(lucky).toHaveLength(1)
      for (const player of players) expect(new Set(assignments[player].options).size).toBe(4)
    }
  })

  it('builds four unique choices that include the answer', () => {
    const choices = bookChoices('Holes', BOOK_TITLES)
    expect(choices).toHaveLength(4)
    expect(new Set(choices).size).toBe(4)
    expect(choices).toContain('Holes')
  })
})
