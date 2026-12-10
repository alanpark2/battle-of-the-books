export const POINTS = {
  act1: 100,
  steal: 150,
  relay: 150,
  act3: 200,
} as const

export const ACT2_MS = {
  relay: 90_000,
  /** Safety cap; Boss Rush usually ends earlier on KO. */
  boss: 120_000,
  sabotage: 90_000,
} as const

export const SHOT_CLOCK_MS = 45_000
export const SABOTAGE_MS = 10_000
/** Scramble lasts longer so the chaos can land before the meter fills again. */
export const SCRAMBLE_MS = 14_000
/** Plot Twist: correct answers needed on one Chromebook before casting a power. */
export const SABOTAGE_CHARGE_READY = 3
/** How long the projector/play heist flight banner stays up. */
export const HEIST_FLASH_MS = 4_500
export const WAGER_MAX = 50
export const WAGER_ANSWER_MS = 25_000
export const RAPID_ANSWER_MAX = 65
export const QUESTION_GOAL = 20
export const READER_GOAL = 3
export const SEED_VERSION = 1
export const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ'

export const MINIGAME_LABEL: Record<'relay' | 'boss' | 'sabotage', string> = {
  relay: 'Book Relay',
  boss: 'Boss Rush',
  sabotage: 'Plot Twist',
}

export function minigameLabel(kind: 'relay' | 'boss' | 'sabotage', topicMode = false) {
  if (kind === 'relay' && topicMode) return 'Topic Relay'
  return MINIGAME_LABEL[kind]
}
