import { describe, expect, it } from 'vitest'
import {
  applyBossScoreDelta,
  BOSS_HIT_PERCENT,
  BOSS_MAX_HP,
  FIGHTER_KICK_MS,
  FIGHTER_PUNCH_MS,
  bossAnswerPoints,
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

describe('bossAnswerPoints', () => {
  it('awards 100 points for a solo hit', () => {
    expect(bossAnswerPoints(1)).toBe(100)
  })

  it('splits points across teammates', () => {
    expect(bossAnswerPoints(4)).toBe(25)
    expect(bossAnswerPoints(2)).toBe(50)
  })

  it('treats missing team size as solo', () => {
    expect(bossAnswerPoints(0)).toBe(100)
  })
})

describe('applyBossScoreDelta', () => {
  it('adds hit points and subtracts miss points', () => {
    const hit = bossAnswerPoints(2)
    expect(applyBossScoreDelta(200, hit)).toBe(250)
    expect(applyBossScoreDelta(250, -hit)).toBe(200)
  })

  it('clamps miss penalties at zero so spam cannot go negative', () => {
    expect(applyBossScoreDelta(30, -bossAnswerPoints(1))).toBe(0)
    expect(applyBossScoreDelta(0, -25)).toBe(0)
  })

  it('makes equal hits and misses score-neutral (no die-but-win-on-points spam)', () => {
    let score = 0
    const points = bossAnswerPoints(1)
    // 10 hits then 20 misses: net −10 hits worth, floored at 0 — cannot farm a lead while self-KOing
    for (let i = 0; i < 10; i += 1) score = applyBossScoreDelta(score, points)
    expect(score).toBe(1000)
    for (let i = 0; i < 20; i += 1) score = applyBossScoreDelta(score, -points)
    expect(score).toBe(0)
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
