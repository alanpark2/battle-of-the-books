import { describe, expect, it } from 'vitest'
import { majorityPercent, upsertSubmission } from './wagerVote.ts'

describe('wagerVote', () => {
  it('picks the majority percent', () => {
    expect(majorityPercent({ a: 10, b: 20, c: 10 })).toBe(10)
    expect(majorityPercent({})).toBeNull()
  })

  it('keeps first-received order when upserting submissions', () => {
    const first = upsertSubmission([], { playerId: '1', playerName: 'Ann', text: 'Hedwig', at: 100 })
    const second = upsertSubmission(first, { playerId: '2', playerName: 'Bo', text: 'Owl', at: 120 })
    const updated = upsertSubmission(second, { playerId: '1', playerName: 'Ann', text: 'Hedwig!', at: 140 })
    expect(updated.map((row) => row.playerId)).toEqual(['1', '2'])
    expect(updated[0].text).toBe('Hedwig!')
    expect(updated[0].at).toBe(100)
  })
})
