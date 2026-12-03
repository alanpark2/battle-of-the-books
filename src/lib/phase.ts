import type { PhaseState } from '../types.ts'

export function emptyPhase(act1Total = 7): PhaseState {
  return {
    act: 1,
    act1Total,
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
    act3Total: 3,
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
