import type { PhaseState } from '../types.ts'

export function emptyPhase(act1Total = 7, act3Total = 3): PhaseState {
  const act1 = Math.min(9, Math.max(3, Math.round(act1Total) || 7))
  const act3 = Math.min(9, Math.max(3, Math.round(act3Total) || 3))
  return {
    act: 1,
    act1Total: act1,
    act1Index: 0,
    question: null,
    answerReveal: null,
    timerEndsAt: null,
    wheelSpinning: false,
    wheelResult: null,
    spinStartedAt: null,
    minigame: null,
    minigameEndsAt: null,
    minigameStarted: false,
    relay: null,
    boss: null,
    sabotage: null,
    act3Index: 0,
    act3Total: act3,
    wager: null,
  }
}

export function defaultSession() {
  return {
    id: 'live' as const,
    mode: 'demo' as const,
    activeMatchId: null,
    scene: 'bracket' as const,
    updatedAt: Date.now(),
  }
}
