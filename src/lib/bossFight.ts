/** Starting health for each team avatar in Boss Rush. */
export const BOSS_MAX_HP = 100

/** Base damage as a percent of max HP before team-size scaling. */
export const BOSS_HIT_PERCENT = 5

/** Chromebook lockout after two wrong answers in a row. */
export const BOSS_FREEZE_MS = 10_000

/**
 * Damage for one answer, scaled so larger teams hit softer.
 * Solo player: 5% of max HP. Team of 5: 1% each.
 */
export function bossHitDamage(teamSize: number, maxHp = BOSS_MAX_HP, hitPercent = BOSS_HIT_PERCENT) {
  const count = Math.max(1, Math.floor(teamSize) || 1)
  return maxHp * (hitPercent / 100) / count
}

/** Points awarded for a correct Boss Rush hit (same amount subtracted on a miss). */
export function bossAnswerPoints(teamSize: number) {
  const count = Math.max(1, Math.floor(teamSize) || 1)
  return 100 / count
}

/** Apply a Boss Rush score delta; miss penalties never go below zero. */
export function applyBossScoreDelta(score: number, delta: number) {
  return Math.max(0, score + delta)
}

/** How long the punch sprite stays up after a successful hit. */
export const FIGHTER_PUNCH_MS = 400

/** How long the self-kick sprite stays up after a misfire. */
export const FIGHTER_KICK_MS = 450

export type FighterPose = 'idle' | 'punch' | 'kick'

export type FighterHitCue = {
  at: number
  kind?: 'hit' | 'miss'
  targetSide?: 'A' | 'B'
}

/**
 * Pick the projector sprite for one side from the latest hit ticker cue.
 * Hit → attacker punches. Miss → the side that hurt itself self-kicks.
 */
export function fighterPoseForSide(
  side: 'A' | 'B',
  latest: FighterHitCue | null | undefined,
  now: number,
  punchMs = FIGHTER_PUNCH_MS,
  kickMs = FIGHTER_KICK_MS,
): FighterPose {
  if (!latest?.kind || !latest.targetSide) return 'idle'
  const age = now - latest.at
  if (latest.kind === 'hit') {
    const attacker: 'A' | 'B' = latest.targetSide === 'A' ? 'B' : 'A'
    if (attacker === side && age < punchMs) return 'punch'
    return 'idle'
  }
  if (latest.kind === 'miss' && latest.targetSide === side && age < kickMs) return 'kick'
  return 'idle'
}
