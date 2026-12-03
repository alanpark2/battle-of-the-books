import { describe, expect, it } from 'vitest'
import { retitlePhaseState, retitleSecret } from './bookTitleSync.js'

describe('server book title sync', () => {
  it('keeps the client and server renamers on the same labels', () => {
    const phase = {
      question: { bookTitle: 'Holes' },
      answerReveal: 'Holes — Stanley',
      wager: { bookTitle: 'Holes', question: { bookTitle: 'Holes' } },
      relay: { assignments: { p1: { options: ['Holes', 'Wonder'] } } },
    }
    const { phase: next, changed } = retitlePhaseState(phase, 'Holes', 'Holes (Sachar)')
    expect(changed).toBe(true)
    expect(next.question.bookTitle).toBe('Holes (Sachar)')
    expect(next.answerReveal).toBe('Holes (Sachar) — Stanley')
    expect(next.wager.question.bookTitle).toBe('Holes (Sachar)')
    expect(next.relay.assignments.p1.options).toEqual(['Holes', 'Wonder'])
    expect(phase.question.bookTitle).toBe('Holes')
    const secret = retitleSecret({ crib: 'Holes', relayAnswer: 'Holes' }, 'Holes', 'Holes (Sachar)')
    expect(secret.changed).toBe(true)
    expect(secret.secret.crib).toBe('Holes (Sachar)')
    expect(secret.secret.relayAnswer).toBe('Holes')
  })
})
