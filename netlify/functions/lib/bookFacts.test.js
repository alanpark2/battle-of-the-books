import { describe, expect, it } from 'vitest'
import { parseBookFacts } from './bookFacts.js'

describe('parseBookFacts', () => {
  it('keeps a page count and genre', () => {
    expect(parseBookFacts('248', ' Fantasy ')).toEqual({ pages: 248, genre: 'Fantasy' })
  })

  it('allows either detail to be blank', () => {
    expect(parseBookFacts('', '')).toEqual({ pages: null, genre: null })
    expect(parseBookFacts(null, 'Mystery')).toEqual({ pages: null, genre: 'Mystery' })
  })

  it('rejects a decimal page count', () => {
    expect(parseBookFacts('12.5', 'Mystery').error).toMatch(/whole number/)
  })
})
