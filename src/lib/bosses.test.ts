import { describe, expect, it } from 'vitest'
import { BOSS_VILLAINS, bossVillainById, pickBossVillain } from './bosses.ts'

describe('bosses', () => {
  it('keeps ten unique villains', () => {
    expect(BOSS_VILLAINS).toHaveLength(10)
    expect(new Set(BOSS_VILLAINS.map((boss) => boss.id)).size).toBe(10)
  })

  it('picks and resolves villains stably', () => {
    expect(pickBossVillain(0).id).toBe(BOSS_VILLAINS[0].id)
    expect(bossVillainById('darth-reader').name).toBe('Darth Reader')
    expect(bossVillainById('missing').name).toBe(BOSS_VILLAINS[0].name)
  })
})
