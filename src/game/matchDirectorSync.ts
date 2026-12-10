import type { Match } from '../types.ts'

/** How the host director should reconcile the live working copy with the store match. */
export function shouldAdoptStoreMatch(
  live: Pick<Match, 'id' | 'roomCode'> | null,
  storeMatch: Pick<Match, 'id' | 'roomCode' | 'status'> | null,
  dirty: boolean,
): 'clear' | 'adopt' | 'merge-presence' {
  if (!storeMatch) return 'clear'
  if (!live || live.id !== storeMatch.id) return 'adopt'
  // Same bracket slot relaunched (Cancel → Open, or Generate then Open first): new room code wins.
  if (storeMatch.status === 'active' && storeMatch.roomCode && storeMatch.roomCode !== live.roomCode) {
    return 'adopt'
  }
  if (!dirty) return 'adopt'
  return 'merge-presence'
}
