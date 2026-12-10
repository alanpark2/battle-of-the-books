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
