import { describe, expect, it } from 'vitest'
import {
  FIRE_SIZE_CAP_STREAK,
  applySideResult,
  bumpExclusiveStreak,
  clearStreaks,
  fireLevel,
  fireProgress,
  streakOf,
} from './streak.ts'
import type { Match } from '../types.ts'

function stub(partial: Partial<Match> = {}): Match {
  return {
    id: 'm1',
    mode: 'demo',
    bracket: 'winners',
    kind: 'standard',
    roundNumber: 1,
    matchIndex: 0,
    label: 'R1',
    nextWinMatchId: null,
    nextLossMatchId: null,
    winSlot: null,
    lossSlot: null,
    roomCode: null,
    teamAId: 'a',
    teamBId: 'b',
    teamAName: 'A',
    teamBName: 'B',
    scoreA: 0,
    scoreB: 0,
    streakA: 0,
    streakB: 0,
    status: 'active',
    currentAct: 1,
    phaseState: {} as Match['phaseState'],
    connectedPlayers: {},
    winnerId: null,
    loserId: null,
    isBye: false,
    ...partial,
  }
}

describe('streak helpers', () => {
  it('treats missing streak fields as zero', () => {
    const match = stub()
    delete (match as { streakA?: number }).streakA
    expect(streakOf(match, 'A')).toBe(0)
    expect(fireLevel(0)).toBe(0)
    expect(fireProgress(0)).toBe(0)
  })

  it('bumps one side and clears the other', () => {
    const match = stub({ streakA: 2, streakB: 0 })
    bumpExclusiveStreak(match, 'A')
    expect(match.streakA).toBe(3)
    expect(match.streakB).toBe(0)
    bumpExclusiveStreak(match, 'B')
    expect(match.streakA).toBe(0)
    expect(match.streakB).toBe(1)
  })

  it('applies simultaneous wager results independently', () => {
    const match = stub({ streakA: 1, streakB: 2 })
    applySideResult(match, 'A', true)
    applySideResult(match, 'B', false)
    expect(match.streakA).toBe(2)
    expect(match.streakB).toBe(0)
  })

  it('grows fire progress from streak 2 to the size cap, then plateaus', () => {
    expect(fireProgress(1)).toBe(0)
    expect(fireProgress(2)).toBeCloseTo(0.22, 5)
    expect(fireProgress(3)).toBeGreaterThan(fireProgress(2))
    expect(fireProgress(FIRE_SIZE_CAP_STREAK)).toBe(1)
    expect(fireProgress(FIRE_SIZE_CAP_STREAK + 4)).toBe(1)
    expect(fireLevel(2)).toBe(1)
    expect(fireLevel(FIRE_SIZE_CAP_STREAK)).toBe(4)
  })

  it('clears both streaks', () => {
    const match = stub({ streakA: 4, streakB: 2 })
    clearStreaks(match)
    expect(match.streakA).toBe(0)
    expect(match.streakB).toBe(0)
  })
})
