import type { Match } from '../types.ts'

/** Consecutive correct answers for a side. Missing fields (older matches) count as 0. */
export function streakOf(match: Pick<Match, 'streakA' | 'streakB'> | null | undefined, side: 'A' | 'B'): number {
  if (!match) return 0
  const value = side === 'A' ? match.streakA : match.streakB
  return typeof value === 'number' && value > 0 ? value : 0
}

/**
 * Streak length where the corner blaze hits its size cap (~20% of the screen).
 * Further correct answers keep the streak count but do not grow the fire.
 */
export const FIRE_SIZE_CAP_STREAK = 6

/**
 * 0 = no fire (streak &lt; 2).
 * Just-ignited (streak 2) starts ~22% of the corner pocket; climbs to 1 at FIRE_SIZE_CAP_STREAK.
 */
export function fireProgress(streak: number): number {
  if (streak < 2) return 0
  const span = FIRE_SIZE_CAP_STREAK - 2
  if (span <= 0) return 1
  const t = Math.min(1, (streak - 2) / span)
  return 0.22 + 0.78 * t
}

/** Discrete fire tier for CSS data attributes (0 = off). */
export function fireLevel(streak: number): 0 | 1 | 2 | 3 | 4 {
  if (streak < 2) return 0
  const progress = fireProgress(streak)
  if (progress < 0.25) return 1
  if (progress < 0.5) return 2
  if (progress < 0.75) return 3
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
