import { describe, expect, it } from 'vitest'
import { BOSS_HIT_PERCENT, BOSS_MAX_HP, bossHitDamage } from './bossFight.ts'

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
