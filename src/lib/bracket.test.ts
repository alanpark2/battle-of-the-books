import { describe, expect, it } from 'vitest'
import { applyMatchResult, bracketSeedPositions, generateDoubleElim, nextPowerOfTwo } from './bracket.ts'
import type { Match, Team } from '../types.ts'

function teams(count: number): Team[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `t${index + 1}`,
    name: `Team ${index + 1}`,
    memberCount: 2,
    mode: 'demo' as const,
    bracketStatus: 'winners' as const,
    wins: 0,
    losses: 0,
    seed: index + 1,
    isChampion: false,
    createdByUid: 'test',
  }))
}

function mulberry32(seed: number) {
  let value = seed
  return () => {
    value |= 0
    value = (value + 0x6d2b79f5) | 0
    let next = Math.imul(value ^ (value >>> 15), 1 | value)
    next = (next + Math.imul(next ^ (next >>> 7), 61 | next)) ^ next
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296
  }
}

function feedersOf(matches: Match[], id: string) {
  return matches.filter((match) => match.nextWinMatchId === id || match.nextLossMatchId === id)
}

function stuck(matches: Match[]) {
  return matches.filter((match) => {
    if (match.status === 'completed') return false
    const feeders = feedersOf(matches, match.id)
    const pending = feeders.some((item) => item.status !== 'completed')
    if (pending) return true
    if (match.teamAId && match.teamBId) return true
    if ((match.teamAId || match.teamBId) && match.kind !== 'bracket-reset') return true
    if (!match.teamAId && !match.teamBId && feeders.length > 0) return true
    return false
  })
}

function simulate(count: number, choose: (match: Match, random: () => number) => string | null, seed = 1) {
  const roster = teams(count)
  let matches = generateDoubleElim(roster, 'demo')
  let standings = roster.map((team) => ({
    id: team.id,
    wins: 0,
    losses: 0,
    bracketStatus: team.bracketStatus,
    isChampion: team.isChampion,
  }))
  const random = mulberry32(seed)
  for (let guard = 0; guard < 200; guard += 1) {
    const ready = matches.filter((match) => match.status !== 'completed' && match.teamAId && match.teamBId)
    if (ready.length === 0) break
    const match = ready[0]
    const winnerId = choose(match, random)
    if (!winnerId) throw new Error('A ready match is missing a team.')
    const result = applyMatchResult(matches, standings, match.id, winnerId)
    matches = result.matches
    standings = result.standings
  }
  return { matches, standings }
}

describe('double elimination', () => {
  it('builds classic seed positions', () => {
    expect(nextPowerOfTwo(5)).toBe(8)
    expect(bracketSeedPositions(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6])
  })

  it('places every team once in round one and keeps a reset slot', () => {
    for (const count of [4, 5, 6, 7, 8, 12]) {
      const matches = generateDoubleElim(teams(count), 'demo')
      const first = matches.filter((match) => match.bracket === 'winners' && match.roundNumber === 1)
      const ids = first.flatMap((match) => [match.teamAId, match.teamBId]).filter((id): id is string => Boolean(id))
      expect(new Set(ids).size).toBe(count)
      expect(matches.some((match) => match.kind === 'grand-final')).toBe(true)
      expect(matches.some((match) => match.kind === 'bracket-reset')).toBe(true)
      if (nextPowerOfTwo(count) === count) expect(matches).toHaveLength(count * 2 - 1)
    }
  })

  it('crowns exactly one champion for every roster size', () => {
    for (const count of [2, 3, 4, 5, 6, 7, 8, 9, 12]) {
      for (const [label, choose] of [
        ['random', (match: Match, random: () => number) => (random() < 0.5 ? match.teamAId : match.teamBId)],
        ['always-a', (match: Match) => match.teamAId],
        ['always-b', (match: Match) => match.teamBId],
      ] as const) {
        const { matches, standings } = simulate(count, choose, count * 17 + label.length)
        const open = stuck(matches)
        expect(open, `${count} ${label}`).toEqual([])
        const champs = standings.filter((team) => team.isChampion)
        expect(champs, `${count} ${label}`).toHaveLength(1)
        expect(champs[0].losses).toBeLessThan(2)
        for (const team of standings.filter((item) => !item.isChampion)) {
          expect(team.bracketStatus).toBe('eliminated')
          if (count === 2) expect(team.losses).toBe(1)
          else expect(team.losses).toBe(2)
        }
      }
    }
  })
})
