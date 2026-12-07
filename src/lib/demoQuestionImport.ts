import type { Difficulty } from '../types.ts'

export type ParsedDemoQuestion = {
  question: string
  answer: string
  difficulty: Difficulty
}

const DIFFICULTIES = new Set(['easy', 'regular', 'difficult'])
const MAX_ROWS = 200

function asDifficulty(value: string | undefined): Difficulty | null {
  const key = (value || '').trim().toLowerCase()
  return DIFFICULTIES.has(key) ? (key as Difficulty) : null
}

function cleanPart(value: string) {
  return value.replace(/\s+/g, ' ').trim()
}

function splitDelimited(line: string) {
  if (line.includes('\t')) return line.split('\t').map(cleanPart).filter(Boolean)
  if (line.includes('|')) return line.split('|').map(cleanPart).filter(Boolean)
  return null
}

function rowFromParts(parts: string[]): ParsedDemoQuestion | { error: string } {
  if (parts.length < 2) return { error: 'Each row needs a question and an answer.' }
  if (parts.length > 3) return { error: 'Use question | answer, or question | answer | difficulty.' }

  let difficulty: Difficulty = 'regular'
  let question = ''
  let answer = ''

  if (parts.length === 2) {
    question = parts[0]
    answer = parts[1]
  } else {
    const first = asDifficulty(parts[0])
    const last = asDifficulty(parts[2])
    if (first && !last) {
      difficulty = first
      question = parts[1]
      answer = parts[2]
    } else if (last && !first) {
      difficulty = last
      question = parts[0]
      answer = parts[1]
    } else if (first && last) {
      return { error: 'Put difficulty in only one column.' }
    } else {
      return { error: 'Difficulty must be easy, regular, or difficult.' }
    }
  }

  if (!question || question.length > 800) return { error: 'Keep each question between 1 and 800 characters.' }
  if (!answer || answer.length > 400) return { error: 'Keep each answer between 1 and 400 characters.' }
  return { question, answer, difficulty }
}

function parseDelimited(lines: string[]) {
  const rows: ParsedDemoQuestion[] = []
  for (let index = 0; index < lines.length; index += 1) {
    const parts = splitDelimited(lines[index])
    if (!parts) return { error: `Line ${index + 1} needs a | or tab between the question and answer.` }
    const parsed = rowFromParts(parts)
    if ('error' in parsed) return { error: `Line ${index + 1}: ${parsed.error}` }
    rows.push(parsed)
  }
  return { rows }
}

function parsePaired(lines: string[]) {
  const rows: ParsedDemoQuestion[] = []
  let index = 0
  while (index < lines.length) {
    const first = lines[index]
    const maybeDifficulty = asDifficulty(first)
    if (maybeDifficulty) {
      if (index + 2 >= lines.length) {
        return { error: `Near “${first}”: add a question line and an answer line after the difficulty.` }
      }
      const question = cleanPart(lines[index + 1])
      const answer = cleanPart(lines[index + 2])
      const parsed = rowFromParts([maybeDifficulty, question, answer])
      if ('error' in parsed) return { error: parsed.error }
      rows.push(parsed)
      index += 3
      continue
    }
    if (index + 1 >= lines.length) {
      return { error: `Near “${first}”: every question needs an answer on the next line.` }
    }
    const parsed = rowFromParts([first, lines[index + 1]])
    if ('error' in parsed) return { error: parsed.error }
    rows.push(parsed)
    index += 2
  }
  return { rows }
}

/** Parse a pasted demo trivia bank into question rows. */
export function parseDemoQuestionBank(text: string): { rows: ParsedDemoQuestion[]; error?: string } {
  const lines = text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))

  if (!lines.length) return { rows: [], error: 'Paste at least one question and answer.' }

  const delimited = lines.filter((line) => line.includes('|') || line.includes('\t')).length
  const parsed = delimited >= Math.ceil(lines.length / 2) ? parseDelimited(lines) : parsePaired(lines)
  if ('error' in parsed && parsed.error) return { rows: [], error: parsed.error }
  const rows = parsed.rows || []
  if (!rows.length) return { rows: [], error: 'Paste at least one question and answer.' }
  if (rows.length > MAX_ROWS) return { rows: [], error: `Import up to ${MAX_ROWS} questions at a time.` }
  return { rows }
}

export const DEMO_QUESTION_IMPORT_MAX = MAX_ROWS
