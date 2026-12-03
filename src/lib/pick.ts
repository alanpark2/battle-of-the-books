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
  options?: { difficulty?: Difficulty; plotOnly?: boolean; exclude?: Set<string> },
): Question[] {
  const exclude = options?.exclude ?? new Set<string>()
  let pool = bank.filter((question) => !question.usedInTournament && !exclude.has(question.id))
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
  for (const playerId of playerIds) {
    if (playerId === lucky) {
      assignments[playerId] = { options: bookChoices(correct, titles, rand) }
      continue
    }
    const options = wrongPool.filter((title) => title !== correct).slice(0, 4)
    const filler = [...options]
    while (filler.length < 4) filler.push(`Unshelved ${filler.length + 1}`)
    assignments[playerId] = { options: shuffle(filler, rand) }
  }
  return assignments
}

export function toPool(
  questions: Question[],
  titles: string[],
  rand: () => number = Math.random,
): { pool: PoolQuestion[]; keys: Record<string, number> } {
  const pool: PoolQuestion[] = []
  const keys: Record<string, number> = {}
  questions.forEach((question, index) => {
    const key = `${question.id}:${index}`
    const choices = bookChoices(question.bookTitle, titles, rand)
    keys[key] = choices.indexOf(question.bookTitle)
    pool.push({ key, text: question.question, choices })
  })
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
