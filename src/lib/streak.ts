import type { Match } from '../types.ts'

/** Consecutive correct answers for a side. Missing fields (older matches) count as 0. */
export function streakOf(match: Pick<Match, 'streakA' | 'streakB'> | null | undefined, side: 'A' | 'B'): number {
  if (!match) return 0
  const value = side === 'A' ? match.streakA : match.streakB
  return typeof value === 'number' && value > 0 ? value : 0
}

/** Fire glow starts at 2 in a row; intensity steps climb through 5+. */
export function fireLevel(streak: number): 0 | 1 | 2 | 3 | 4 {
  if (streak < 2) return 0
  if (streak === 2) return 1
  if (streak === 3) return 2
  if (streak === 4) return 3
  return 4
}

/** One team scored this question — grow their streak, clear the other. */
export function bumpExclusiveStreak(match: Match, side: 'A' | 'B') {
  if (side === 'A') {
    match.streakA = streakOf(match, 'A') + 1
    match.streakB = 0
  } else {
    match.streakB = streakOf(match, 'B') + 1
    match.streakA = 0
  }
}

/** Simultaneous outcomes (final wager): each side updates independently. */
export function applySideResult(match: Match, side: 'A' | 'B', correct: boolean) {
  if (side === 'A') match.streakA = correct ? streakOf(match, 'A') + 1 : 0
  else match.streakB = correct ? streakOf(match, 'B') + 1 : 0
}

export function clearStreaks(match: Match) {
  match.streakA = 0
  match.streakB = 0
}
