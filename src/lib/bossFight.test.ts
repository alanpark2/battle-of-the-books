import { describe, expect, it } from 'vitest'
import {
  BOSS_HIT_PERCENT,
  BOSS_MAX_HP,
  FIGHTER_KICK_MS,
  FIGHTER_PUNCH_MS,
  bossHitDamage,
  fighterPoseForSide,
} from './bossFight.ts'

describe('bossHitDamage', () => {
  it('deals 5% of max HP for a solo player', () => {
    expect(bossHitDamage(1)).toBe(BOSS_MAX_HP * (BOSS_HIT_PERCENT / 100))
    expect(bossHitDamage(1)).toBe(5)
  })

  it('scales down for larger teams', () => {
    expect(bossHitDamage(5)).toBe(1)
    expect(bossHitDamage(2)).toBe(2.5)
  })

  it('treats missing team size as solo', () => {
    expect(bossHitDamage(0)).toBe(5)
  })
})

describe('fighterPoseForSide', () => {
  const now = 10_000

  it('shows punch on the attacker after a hit', () => {
    const hit = { at: now - 100, kind: 'hit' as const, targetSide: 'B' as const }
    expect(fighterPoseForSide('A', hit, now)).toBe('punch')
    expect(fighterPoseForSide('B', hit, now)).toBe('idle')
  })

  it('shows self-kick on the side that misfired', () => {
    const miss = { at: now - 100, kind: 'miss' as const, targetSide: 'A' as const }
    expect(fighterPoseForSide('A', miss, now)).toBe('kick')
    expect(fighterPoseForSide('B', miss, now)).toBe('idle')
  })

  it('returns to idle after punch and kick windows', () => {
    const hit = { at: now - FIGHTER_PUNCH_MS, kind: 'hit' as const, targetSide: 'A' as const }
    const miss = { at: now - FIGHTER_KICK_MS, kind: 'miss' as const, targetSide: 'B' as const }
    expect(fighterPoseForSide('B', hit, now)).toBe('idle')
    expect(fighterPoseForSide('B', miss, now)).toBe('idle')
  })
})
