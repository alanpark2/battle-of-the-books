import { describe, expect, it } from 'vitest'
import { BOOK_TITLES } from './books.ts'
import { DEMO_QUESTIONS } from './demoData.ts'
import { RAPID_ANSWER_MAX } from './constants.ts'
import {
  answerChoices,
  bookChoices,
  buildChromebookRapidPool,
  chromebookRapidShortageMessage,
  minigameMarksQuestionsUsed,
  pickSpread,
  rapidQuestions,
  relayAssignments,
  toPool,
} from './pick.ts'
import type { Question } from '../types.ts'

describe('minigameMarksQuestionsUsed', () => {
  it('marks relay prompts used but leaves Chromebook-only pools unmarked', () => {
    expect(minigameMarksQuestionsUsed('relay')).toBe(true)
    expect(minigameMarksQuestionsUsed('boss')).toBe(false)
    expect(minigameMarksQuestionsUsed('sabotage')).toBe(false)
  })
})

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

  it('skips used questions by default but includeUsed reopens the full bank', () => {
    const bank = DEMO_QUESTIONS.slice(0, 12).map((question, index) => ({
      ...question,
      usedInTournament: index < 10,
    }))
    expect(pickSpread(bank, 5)).toHaveLength(2)
    const reused = pickSpread(bank, 5, { includeUsed: true })
    expect(reused).toHaveLength(5)
    expect(reused.some((question) => question.usedInTournament)).toBe(true)
  })

  it('builds Chromebook rapid pools from Act 1 used questions', () => {
    const bank = DEMO_QUESTIONS.map((question) => ({ ...question, usedInTournament: true }))
    const exclude = new Set(bank.map((question) => question.id))
    expect(pickSpread(rapidQuestions(bank), 12, { exclude })).toHaveLength(0)
    const built = buildChromebookRapidPool(bank, 12, () => 0)
    expect(built.candidateCount).toBeGreaterThanOrEqual(4)
    expect(built.pool.length).toBeGreaterThanOrEqual(4)
    expect(built.pool.every((item) => item.choices.length === 4)).toBe(true)
  })

  it('explains a real short-answer shortage for the host', () => {
    const thin = [
      sample('1', 'holes', 'A'),
      sample('2', 'wonder', 'B'),
      sample('3', 'hatchet', 'C'),
    ]
    const message = chromebookRapidShortageMessage(thin)
    expect(message).toContain(String(RAPID_ANSWER_MAX))
    expect(message).toMatch(/Add more short answers/i)
    expect(message).not.toMatch(/unused/i)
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

  it('builds answer buttons from the same book and skips long answers', () => {
    const holes = [
      sample('1', 'holes', 'Wilbur'),
      sample('2', 'holes', 'Camp Green Lake'),
      sample('3', 'holes', 'Sneakers'),
      sample('4', 'holes', 'Stanley'),
    ]
    const bank = [...holes, sample('5', 'wonder', 'Daisy')]
    expect(answerChoices(sample('long', 'holes', 'x'.repeat(RAPID_ANSWER_MAX + 1)), bank)).toBeNull()
    const choices = answerChoices(holes[0], bank, () => 0)
    expect(choices).toHaveLength(4)
    expect(new Set(choices)).toEqual(new Set(['Wilbur', 'Camp Green Lake', 'Sneakers', 'Stanley']))
  })

  it('falls back to other answers in the same mode when a book has fewer than 4 questions', () => {
    const bank = [
      sample('1', 'holes', 'Wilbur', 'demo'),
      sample('2', 'wonder', 'Daisy', 'demo'),
      sample('3', 'hatchet', 'Riptide', 'demo'),
      sample('4', 'narnia', 'Lucy', 'live'),
      sample('5', 'frindle', 'Pen', 'demo'),
    ]
    const choices = answerChoices(bank[0], bank, () => 0)
    expect(new Set(choices)).toEqual(new Set(['Wilbur', 'Daisy', 'Riptide', 'Pen']))
  })

  it('serves rapid-fire buttons as short answers, not book titles', () => {
    const served = rapidQuestions(DEMO_QUESTIONS)
    expect(served.length).toBeGreaterThan(4)
    expect(served.every((question) => question.answer.length <= RAPID_ANSWER_MAX)).toBe(true)
    const { pool, keys } = toPool(served.slice(0, 8), DEMO_QUESTIONS, () => 0)
    expect(pool.length).toBeGreaterThan(0)
    for (const item of pool) {
      expect(item.choices).toHaveLength(4)
      expect(new Set(item.choices.map((choice) => choice.toLowerCase())).size).toBe(4)
      expect(keys[item.key]).toBeGreaterThanOrEqual(0)
      expect(item.choices[keys[item.key]].length).toBeLessThanOrEqual(RAPID_ANSWER_MAX)
    }
  })
})

function sample(id: string, bookId: string, answer: string, mode: Question['mode'] = 'demo'): Question {
  return {
    id,
    bookId,
    bookTitle: bookId,
    authorUid: 't',
    authorName: 't',
    question: `Question ${id}`,
    answer,
    difficulty: 'regular',
    mode,
    usedInTournament: false,
    createdAt: 0,
    updatedAt: 0,
  }
}
