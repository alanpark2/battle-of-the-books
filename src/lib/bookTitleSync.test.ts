import { describe, expect, it } from 'vitest'
import { adoptBookLabels, replaceLeadingTitle, retitlePhaseState, retitleSecret } from './bookTitleSync.ts'
import { emptyPhase } from './phase.ts'

describe('book title sync', () => {
  it('replaces a stored title without touching a longer sentence', () => {
    expect(replaceLeadingTitle('Holes', 'Holes', 'Holes (Sachar)')).toBe('Holes (Sachar)')
    expect(replaceLeadingTitle('Holes — Camp Green Lake', 'Holes', 'Holes (Sachar)')).toBe('Holes (Sachar) — Camp Green Lake')
    expect(replaceLeadingTitle('Relay answer: Holes', 'Holes', 'Holes (Sachar)')).toBe('Relay answer: Holes')
    expect(replaceLeadingTitle('The boys dig holes every day.', 'Holes', 'Holes (Sachar)')).toBe('The boys dig holes every day.')
  })

  it('updates bookTitle fields on an in-progress match and leaves relay choices', () => {
    const phase = emptyPhase()
    phase.question = {
      id: 'q1',
      text: 'Which book?',
      bookTitle: 'Holes',
      difficulty: 'easy',
      showBook: true,
    }
    phase.answerReveal = 'Holes — Stanley'
    phase.wager = {
      bookTitle: 'Holes',
      question: { id: 'wager', text: 'Name the camp.', bookTitle: 'Holes', difficulty: 'difficult', showBook: true },
      questionRevealed: true,
      answersRevealed: false,
      lockedA: true,
      lockedB: true,
      resolved: false,
      percentA: 10,
      percentB: 20,
      votesA: {},
      votesB: {},
      correctA: null,
      correctB: null,
      deltaA: null,
      deltaB: null,
      submissionsA: [],
      submissionsB: [],
      answerTextA: '',
      answerTextB: '',
      answerAtA: null,
      answerAtB: null,
      answerByA: null,
      answerByB: null,
      answerLockedA: false,
      answerLockedB: false,
      answerEndsAt: null,
    }
    phase.relay = {
      prompt: 'Who has the book?',
      assignments: { p1: { options: ['Holes', 'Wonder', 'Hatchet', 'Frindle'] } },
      winnerTeamId: null,
      locked: false,
      round: 1,
    }
    const { phase: next, changed } = retitlePhaseState(phase, 'Holes', 'Holes (Sachar)')
    expect(changed).toBe(true)
    expect(next.question?.bookTitle).toBe('Holes (Sachar)')
    expect(next.answerReveal).toBe('Holes (Sachar) — Stanley')
    expect(next.wager?.bookTitle).toBe('Holes (Sachar)')
    expect(next.wager?.question?.bookTitle).toBe('Holes (Sachar)')
    expect(next.relay?.assignments.p1.options[0]).toBe('Holes')
    expect(phase.question?.bookTitle).toBe('Holes')
  })

  it('updates the judge crib and adopts a renamed label onto the host copy', () => {
    const { secret, changed } = retitleSecret({ crib: 'Wonder — Daisy', relayAnswer: 'Wonder' }, 'Wonder', 'Wonder, Palacio')
    expect(changed).toBe(true)
    expect(secret?.crib).toBe('Wonder, Palacio — Daisy')
    expect(secret?.relayAnswer).toBe('Wonder')

    const local = emptyPhase()
    local.question = { id: 'q1', text: 'Dog?', bookTitle: 'Wonder', difficulty: 'easy', showBook: true }
    const remote = emptyPhase()
    remote.question = { id: 'q1', text: 'Dog?', bookTitle: 'Wonder, Palacio', difficulty: 'easy', showBook: true }
    const adopted = adoptBookLabels(local, remote)
    expect(adopted.question?.bookTitle).toBe('Wonder, Palacio')
    expect(local.question?.bookTitle).toBe('Wonder')
  })
})
