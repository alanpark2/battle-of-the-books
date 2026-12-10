export type Mode = 'demo' | 'live' | 'history'
export type Difficulty = 'easy' | 'regular' | 'difficult'
export type BracketName = 'winners' | 'redemption' | 'finals'
export type BracketStatus = 'winners' | 'redemption' | 'eliminated'
export type MatchStatus = 'pending' | 'active' | 'completed'
export type MatchKind = 'standard' | 'grand-final' | 'bracket-reset' | 'championship'
export type Minigame = 'relay' | 'boss' | 'sabotage'
export type SabotageType = 'blizzard' | 'scramble' | 'heist'
export type Weekday = 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday'
export type AdultRole = 'teacher' | 'parent'
export type Slot = 'A' | 'B'

export interface Book {
  id: string
  title: string
  author: string
  orderIndex: number
  claimedByUid: string | null
  claimedByName: string | null
  /** Other adults signed up for this book, keyed by their account id. The first reader may only be in claimedByUid. */
  readers?: Record<string, string> | null
  questionCount: number
  imageUrl?: string | null
  pages?: number | null
  genre?: string | null
}

/** Separate practice shelf. Demo matches never read live `books` documents. */
export interface DemoBook {
  id: string
  title: string
  author: string
  orderIndex: number
  imageUrl?: string | null
}

/** History topics (same shape as demo books; author is optional / unused). */
export interface HistoryTopic {
  id: string
  title: string
  author: string
  orderIndex: number
  imageUrl?: string | null
}

export interface Teacher {
  id: string
  name: string
  email: string
  phone: string
  reminderDay: Weekday | null
  smsOptIn: boolean
  optOutToken: string
  claimedBookIds: string[]
  role?: AdultRole | null
  pledgeAccepted?: boolean
  pledgeAcceptedAt?: number | null
}

export interface Question {
  id: string
  bookId: string
  bookTitle: string
  authorUid: string
  authorName: string
  question: string
  answer: string
  difficulty: Difficulty
  mode: Mode
  usedInTournament: boolean
  createdAt: number
  updatedAt: number
}

export interface Team {
  id: string
  name: string
  memberCount: number
  mode: Mode
  bracketStatus: BracketStatus
  wins: number
  losses: number
  seed: number
  isChampion: boolean
  createdByUid: string
}

export interface PlayerPresence {
  name: string
  teamId: string
  joinedAt: number
}

export interface PublicQuestion {
  id: string
  text: string
  bookTitle: string
  difficulty: Difficulty
  showBook: boolean
}

export interface PoolQuestion {
  key: string
  text: string
  choices: string[]
  /** Index of the correct choice in `choices` (used by Chromebooks to advance the two-button UI). */
  correctIndex: number
}

export interface RelayAssignment {
  options: string[]
}

export interface ActiveSabotage {
  againstTeamId: string
  /** Blizzard / Scramble hit one Chromebook. Heist is team-wide (null). */
  againstPlayerId: string | null
  againstPlayerName: string | null
  type: SabotageType
  endsAt: number
  byName: string
  byPlayerId: string
  /** Points stolen on a heist cast. */
  heistAmount?: number | null
}

export interface PhaseState {
  act: 1 | 2 | 3
  act1Total: number
  act1Index: number
  question: PublicQuestion | null
  answerReveal: string | null
  timerEndsAt: number | null
  wheelSpinning: boolean
  wheelResult: Minigame | null
  spinStartedAt: number | null
  minigame: Minigame | null
  minigameEndsAt: number | null
  minigameStarted: boolean
  relay: {
    prompt: string
    assignments: Record<string, RelayAssignment>
    winnerTeamId: string | null
    locked: boolean
    round: number
  } | null
  boss: {
    pool: PoolQuestion[]
    /** Remaining health for team A / B avatars (Street Fighter duel). */
    hpA: number
    hpB: number
    maxHp: number
    /** Damage taken meters (maxHp - hp). Kept for host summaries. */
    damageA: number
    damageB: number
    bossName: string
    bossId: string
    /** Set when one avatar hits 0 HP. */
    winnerSide: 'A' | 'B' | null
    /** Consecutive wrong answers per Chromebook player id. */
    missStreak: Record<string, number>
    /** Epoch ms until which that Chromebook is frozen after two misses. */
    frozenUntil: Record<string, number>
    lastHits: Array<{
      playerName: string
      teamId: string
      teamName: string
      amount: number
      at: number
      kind: 'hit' | 'miss'
      targetSide: 'A' | 'B'
    }>
  } | null
  sabotage: {
    pool: PoolQuestion[]
    /** Legacy team meters kept roughly in sync for older hosts/displays. */
    meterA: number
    meterB: number
    /** Correct-answer charge per Chromebook player id (0–3). Ready at 3. */
    playerMeters: Record<string, number>
    /** Live per-player Blizzard/Scramble effects (and a short heist banner entry). */
    effects: ActiveSabotage[]
    /** Latest cast, for projector banners. */
    active: ActiveSabotage | null
  } | null
  act3Index: number
  act3Total: number
  wager: {
    bookTitle: string
    question: PublicQuestion | null
    questionRevealed: boolean
    /** True once the host publishes every submission to the projector in arrival order. */
    answersRevealed: boolean
    /** True once the plot question is revealed and team percents are frozen. */
    lockedA: boolean
    lockedB: boolean
    resolved: boolean
    percentA: number | null
    percentB: number | null
    votesA: Record<string, number>
    votesB: Record<string, number>
    correctA: boolean | null
    correctB: boolean | null
    deltaA: number | null
    deltaB: number | null
    submissionsA: Array<{ playerId: string; playerName: string; text: string; at: number }>
    submissionsB: Array<{ playerId: string; playerName: string; text: string; at: number }>
    /** Legacy single-answer fields kept as the newest submission snapshot for older displays. */
    answerTextA: string
    answerTextB: string
    answerAtA: number | null
    answerAtB: number | null
    answerByA: string | null
    answerByB: string | null
    answerLockedA: boolean
    answerLockedB: boolean
    answerEndsAt: number | null
  } | null
}

export interface Match {
  id: string
  mode: Mode
  bracket: BracketName
  kind: MatchKind
  roundNumber: number
  matchIndex: number
  label: string
  nextWinMatchId: string | null
  nextLossMatchId: string | null
  winSlot: Slot | null
  lossSlot: Slot | null
  roomCode: string | null
  teamAId: string | null
  teamBId: string | null
  teamAName: string | null
  teamBName: string | null
  scoreA: number
  scoreB: number
  /** Consecutive correct answers for team A; fire glow starts at 2. */
  streakA: number
  /** Consecutive correct answers for team B; fire glow starts at 2. */
  streakB: number
  status: MatchStatus
  currentAct: 1 | 2 | 3
  phaseState: PhaseState
  connectedPlayers: Record<string, PlayerPresence>
  winnerId: string | null
  loserId: string | null
  isBye: boolean
}

export interface AnswerDoc {
  id: string
  playerId: string
  playerName: string
  teamId: string
  kind: 'relay' | 'boss' | 'sabotage' | 'power' | 'wager'
  key: string
  choice: string
  choiceIndex: number | null
  wagerPercent: number | null
  /** Plot Twist Blizzard/Scramble target Chromebook. Null for Heist. */
  targetPlayerId?: string | null
  targetPlayerName?: string | null
  at: number
}

export interface SessionDoc {
  id: 'live'
  mode: Mode
  activeMatchId: string | null
  scene: 'bracket' | 'match' | 'victory'
  updatedAt: number
}

export interface MetaDoc {
  id: 'seed'
  seedVersion: number
}

export interface Filter {
  field: string
  value: string | number | boolean | null
}

export interface DataStore {
  kind: 'local' | 'firebase'
  ready: Promise<void>
  subscribeDoc<T extends { id: string }>(
    col: string,
    id: string,
    cb: (doc: T | null) => void,
    onError?: (message: string) => void,
  ): () => void
  subscribeQuery<T extends { id: string }>(
    col: string,
    filters: Filter[],
    cb: (docs: T[]) => void,
    onError?: (message: string) => void,
  ): () => void
  subscribeAnswers(matchId: string, cb: (docs: AnswerDoc[]) => void, onError?: (message: string) => void): () => void
  getDoc<T>(col: string, id: string): Promise<T | null>
  list<T>(col: string, filters?: Filter[]): Promise<T[]>
  save<T extends { id: string }>(col: string, doc: T): Promise<void>
  saveMany<T extends { id: string }>(col: string, docs: T[]): Promise<void>
  patch(col: string, id: string, fields: Record<string, unknown>): Promise<void>
  remove(col: string, id: string): Promise<void>
  addAnswer(matchId: string, answer: AnswerDoc): Promise<void>
  claimBook(bookId: string, teacher: { uid: string; name: string }): Promise<boolean>
  optOutByToken(token: string): Promise<'ok' | 'missing'>
  replaceModeMatches(mode: Mode, matches: Match[]): Promise<void>
  resetTeamRecords(mode: Mode): Promise<void>
  saveRoster(teamId: string, members: string[]): Promise<void>
  listRosters(teamIds: string[]): Promise<Record<string, string[]>>
  writeMatchSecret(matchId: string, secret: Record<string, unknown>): Promise<void>
  readMatchSecret(matchId: string): Promise<Record<string, unknown> | null>
  seedLibrary(): Promise<void>
}
