import { RAPID_ANSWER_MAX } from './constants.ts'
import type { Difficulty, PoolQuestion, Question, RelayAssignment } from '../types.ts'

export function shuffle<T>(items: T[], rand: () => number = Math.random): T[] {
  const copy = [...items]
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(rand() * (index + 1))
    const current = copy[index]
    copy[index] = copy[swap]
    copy[swap] = current
  }
  return copy
}

export function pickSpread(
  bank: Question[],
  count: number,
  options?: {
    difficulty?: Difficulty
    plotOnly?: boolean
    exclude?: Set<string>
    /** When true, ignore usedInTournament (Chromebook minigames reuse the full bank). */
    includeUsed?: boolean
  },
): Question[] {
  const exclude = options?.exclude ?? new Set<string>()
  let pool = bank.filter((question) => {
    if (exclude.has(question.id)) return false
    if (!options?.includeUsed && question.usedInTournament) return false
    return true
  })
  if (options?.difficulty) {
    const narrowed = pool.filter((question) => question.difficulty === options.difficulty)
    if (narrowed.length >= Math.min(count, narrowed.length) && narrowed.length > 0) {
      if (narrowed.length >= count) pool = narrowed
    }
  }
  if (options?.plotOnly) {
    const plots = pool.filter(
      (question) => question.answer.trim().toLowerCase() !== question.bookTitle.trim().toLowerCase(),
    )
    if (plots.length > 0) pool = plots
  }
  const picked: Question[] = []
  const recent: string[] = []
  const available = [...pool]
  while (picked.length < count && available.length > 0) {
    const spread = available.filter((question) => !recent.includes(question.bookId))
    const choices = spread.length > 0 ? spread : available
    const question = choices[Math.floor(Math.random() * choices.length)]
    picked.push(question)
    recent.push(question.bookId)
    if (recent.length > 2) recent.shift()
    available.splice(available.indexOf(question), 1)
  }
  return picked
}

export function bookChoices(correct: string, titles: string[], rand: () => number = Math.random): string[] {
  const wrong = shuffle(
    titles.filter((title) => title !== correct),
    rand,
  ).slice(0, 3)
  while (wrong.length < 3) wrong.push(`Shelf ${wrong.length + 2}`)
  return shuffle([correct, ...wrong], rand)
}

export function relayAssignments(
  playerIds: string[],
  correct: string,
  titles: string[],
  rand: () => number = Math.random,
): Record<string, RelayAssignment> {
  if (playerIds.length === 0) return {}
  const lucky = playerIds[Math.floor(rand() * playerIds.length)]
  const wrongPool = shuffle(
    titles.filter((title) => title !== correct),
    rand,
  )
  const assignments: Record<string, RelayAssignment> = {}
  playerIds.forEach((playerId, index) => {
    if (playerId === lucky) {
      assignments[playerId] = { options: bookChoices(correct, titles, rand) }
      return
    }
    const options: string[] = []
    for (let step = 0; options.length < 4 && step < wrongPool.length; step += 1) {
      const title = wrongPool[(index + step) % wrongPool.length]
      if (!options.includes(title)) options.push(title)
    }
    while (options.length < 4) options.push(`Unshelved ${options.length + 1}`)
    assignments[playerId] = { options: shuffle(options, rand) }
  })
  return assignments
}

function answerKey(answer: string) {
  return answer.trim().toLowerCase()
}

function usableAnswer(answer: string) {
  return answer.trim().length > 0 && answer.length <= RAPID_ANSWER_MAX
}

function takeDistinct(source: Question[], count: number, rand: () => number) {
  const pool = [...source]
  const picked: string[] = []
  const seen = new Set<string>()
  while (picked.length < count && pool.length > 0) {
    const index = Math.floor(rand() * pool.length)
    const [question] = pool.splice(index, 1)
    const key = answerKey(question.answer)
    if (seen.has(key)) continue
    seen.add(key)
    picked.push(question.answer.trim())
  }
  return picked
}

export function answerChoices(
  question: Question,
  bank: Question[],
  rand: () => number = Math.random,
): string[] | null {
  if (!usableAnswer(question.answer)) return null
  const correct = answerKey(question.answer)
  const others = bank.filter(
    (item) => item.id !== question.id && usableAnswer(item.answer) && answerKey(item.answer) !== correct,
  )
  const bookCount = bank.filter((item) => item.bookId === question.bookId).length
  const sameBook = others.filter((item) => item.bookId === question.bookId)
  const sameMode = others.filter((item) => item.mode === question.mode)
  const preferred = bookCount >= 4 ? sameBook : sameMode
  const picked = takeDistinct(preferred, 3, rand)
  if (picked.length < 3) {
    const have = new Set(picked.map((answer) => answerKey(answer)))
    const extra = takeDistinct(
      sameMode.filter((item) => !have.has(answerKey(item.answer))),
      3 - picked.length,
      rand,
    )
    picked.push(...extra)
  }
  if (picked.length < 3) return null
  return shuffle([question.answer.trim(), ...picked.slice(0, 3)], rand)
}

export function rapidQuestions(bank: Question[]) {
  return bank.filter((question) => answerChoices(question, bank) !== null)
}

/**
 * Whether starting this Act 2 mode should mark picked questions used in the shared bank.
 * Relay consumes (one shared projector prompt). Boss Rush / Plot Twist do not — each
 * Chromebook walks the same pool independently without depleting Act 1/3 stock.
 */
export function minigameMarksQuestionsUsed(minigame: 'relay' | 'boss' | 'sabotage') {
  return minigame === 'relay'
}

/** Host guidance when Chromebook rapid pools cannot be built from the bank. */
export function chromebookRapidShortageMessage(bank: Question[]): string {
  const shortAnswers = bank.filter((question) => usableAnswer(question.answer)).length
  const usable = rapidQuestions(bank).length
  if (usable >= 4) {
    return `Could not build this Chromebook minigame pool. Need at least 4 short answers (≤${RAPID_ANSWER_MAX} characters) that each have 3 other short answers for choices.`
  }
  return (
    `Boss Rush / Plot Twist need at least 4 answers of ${RAPID_ANSWER_MAX} characters or fewer, ` +
    `each with 3 other short answers for multiple-choice buttons. ` +
    `This bank has ${shortAnswers} short answer(s) and ${usable} that can form choices. ` +
    `Add more short answers (especially several per book).`
  )
}

/**
 * Build Boss Rush / Plot Twist pools from the full rapid bank, including questions
 * already used in Act 1. Does not consult usedIds / usedInTournament.
 */
export function buildChromebookRapidPool(
  bank: Question[],
  count: number,
  rand: () => number = Math.random,
): { pool: PoolQuestion[]; keys: Record<string, number>; candidateCount: number } {
  const candidates = rapidQuestions(bank)
  const questions = pickSpread(candidates, count, { includeUsed: true })
  const built = toPool(questions, bank, rand)
  return { ...built, candidateCount: candidates.length }
}

export function toPool(
  questions: Question[],
  bank: Question[],
  rand: () => number = Math.random,
): { pool: PoolQuestion[]; keys: Record<string, number> } {
  const pool: PoolQuestion[] = []
  const keys: Record<string, number> = {}
  for (const question of questions) {
    const choices = answerChoices(question, bank, rand)
    if (!choices) continue
    const key = `${question.id}#${pool.length}`
    const correctIndex = choices.findIndex((choice) => answerKey(choice) === answerKey(question.answer))
    keys[key] = correctIndex
    pool.push({ key, text: question.question, choices, correctIndex })
  }
  return { pool, keys }
}

export function makeRoomCode(used: Iterable<string>): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const taken = new Set(used)
  for (let attempt = 0; attempt < 30; attempt += 1) {
    let code = ''
    for (let index = 0; index < 4; index += 1) {
      code += alphabet[Math.floor(Math.random() * alphabet.length)]
    }
    if (!taken.has(code)) return code
  }
  return 'BOOK'
}
