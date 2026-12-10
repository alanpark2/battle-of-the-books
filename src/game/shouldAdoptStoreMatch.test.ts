import { describe, expect, it } from 'vitest'
import { shouldAdoptStoreMatch } from './matchDirectorSync.ts'

describe('shouldAdoptStoreMatch', () => {
  it('clears when the store has no active match', () => {
    expect(shouldAdoptStoreMatch({ id: 'm1', roomCode: 'ABCD' }, null, true)).toBe('clear')
  })

  it('adopts a brand-new match id even while dirty', () => {
    expect(
      shouldAdoptStoreMatch({ id: 'm1', roomCode: 'ABCD' }, { id: 'm2', roomCode: 'WXYZ', status: 'active' }, true),
    ).toBe('adopt')
  })

  it('adopts a same-id relaunch with a new room code while dirty (prevents stale scores)', () => {
    expect(
      shouldAdoptStoreMatch({ id: 'm1', roomCode: 'OLD1' }, { id: 'm1', roomCode: 'NEW2', status: 'active' }, true),
    ).toBe('adopt')
  })

  it('merges presence only while dirty on the same live room', () => {
    expect(
      shouldAdoptStoreMatch({ id: 'm1', roomCode: 'ABCD' }, { id: 'm1', roomCode: 'ABCD', status: 'active' }, true),
    ).toBe('merge-presence')
  })

  it('adopts store state when clean', () => {
    expect(
      shouldAdoptStoreMatch({ id: 'm1', roomCode: 'ABCD' }, { id: 'm1', roomCode: 'ABCD', status: 'active' }, false),
    ).toBe('adopt')
  })
})
