import { describe, expect, it } from 'vitest'
import { parseDemoQuestionBank } from './demoQuestionImport.ts'

describe('parseDemoQuestionBank', () => {
  it('parses pipe-separated rows with optional difficulty', () => {
    const result = parseDemoQuestionBank(`
# practice bank
What house is Harry sorted into? | Gryffindor
easy | Who is Harry's owl? | Hedwig
Where do demigods train? | Camp Half-Blood | difficult
`)
    expect(result.error).toBeUndefined()
    expect(result.rows).toEqual([
      { question: 'What house is Harry sorted into?', answer: 'Gryffindor', difficulty: 'regular' },
      { question: "Who is Harry's owl?", answer: 'Hedwig', difficulty: 'easy' },
      { question: 'Where do demigods train?', answer: 'Camp Half-Blood', difficulty: 'difficult' },
    ])
  })

  it('parses blank-line paired question and answer blocks', () => {
    const result = parseDemoQuestionBank(`What color is grass?
Green

difficult
Who invented frindle?
Nick Allen
`)
    expect(result.error).toBeUndefined()
    expect(result.rows).toEqual([
      { question: 'What color is grass?', answer: 'Green', difficulty: 'regular' },
      { question: 'Who invented frindle?', answer: 'Nick Allen', difficulty: 'difficult' },
    ])
  })

  it('rejects empty paste and oversized banks', () => {
    expect(parseDemoQuestionBank('   ').error).toMatch(/at least one/i)
    const huge = Array.from({ length: 201 }, (_, i) => `Q${i} | A${i}`).join('\n')
    expect(parseDemoQuestionBank(huge).error).toMatch(/200/)
  })
})
