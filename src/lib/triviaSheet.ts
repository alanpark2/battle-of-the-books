import type { Difficulty, Mode } from '../types.ts'
import { DEMO_QUESTION_IMPORT_MAX } from './demoQuestionImport.ts'

export type TriviaSheetBook = {
  id: string
  title: string
}

export type ParsedTriviaSheetRow = {
  question: string
  answer: string
  difficulty: Difficulty
  bookId: string
  bookTitle: string
}

const DIFFICULTIES = new Set(['easy', 'regular', 'difficult'])
const HEADER = ['question', 'answer', 'difficulty', 'book'] as const

function clean(value: string) {
  return value.replace(/\s+/g, ' ').trim()
}

function asDifficulty(value: string): Difficulty | null {
  const key = clean(value).toLowerCase()
  return DIFFICULTIES.has(key) ? (key as Difficulty) : null
}

/** Minimal CSV parser that understands quotes and commas. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const input = text.replace(/^\uFEFF/, '')

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i]
    const next = input[i + 1]
    if (quoted) {
      if (ch === '"' && next === '"') {
        cell += '"'
        i += 1
      } else if (ch === '"') {
        quoted = false
      } else {
        cell += ch
      }
      continue
    }
    if (ch === '"') {
      quoted = true
      continue
    }
    if (ch === ',') {
      row.push(cell)
      cell = ''
      continue
    }
    if (ch === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
      continue
    }
    if (ch === '\r') continue
    cell += ch
  }
  if (cell.length || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((item) => item.some((part) => clean(part)))
}

function csvEscape(value: string) {
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`
  return value
}

function normalizeHeader(value: string) {
  return clean(value).toLowerCase().replace(/[\s_]+/g, '')
}

function headerIndex(headers: string[], aliases: string[]) {
  const normalized = headers.map(normalizeHeader)
  for (const alias of aliases) {
    const index = normalized.indexOf(normalizeHeader(alias))
    if (index >= 0) return index
  }
  return -1
}

function resolveBook(
  raw: string,
  mode: Mode,
  books: TriviaSheetBook[],
): { bookId: string; bookTitle: string } | { error: string } {
  const value = clean(raw)
  if (!value) {
    return mode === 'demo'
      ? { bookId: 'general-trivia', bookTitle: 'General Trivia' }
      : { error: 'Live rows need a book title or id from the tournament shelf.' }
  }
  if (mode === 'demo' && /^(general[-\s]?trivia|general)$/i.test(value)) {
    return { bookId: 'general-trivia', bookTitle: 'General Trivia' }
  }
  const byId = books.find((book) => book.id === value)
  if (byId) return { bookId: byId.id, bookTitle: byId.title }
  const lower = value.toLowerCase()
  const matches = books.filter((book) => book.title.toLowerCase() === lower)
  if (matches.length === 1) return { bookId: matches[0].id, bookTitle: matches[0].title }
  if (matches.length > 1) return { error: `More than one shelf book is titled “${value}”. Use the book id instead.` }
  const partial = books.filter((book) => book.title.toLowerCase().includes(lower) || lower.includes(book.title.toLowerCase()))
  if (partial.length === 1) return { bookId: partial[0].id, bookTitle: partial[0].title }
  return {
    error: mode === 'demo'
      ? `No demo book matches “${value}”. Use a demo shelf title, or General Trivia.`
      : `No live book matches “${value}”. Use an exact title from the 22-book shelf.`,
  }
}

/** CSV template users can open in Google Sheets or Excel. */
export function triviaSheetTemplateCsv(mode: Mode, books: TriviaSheetBook[]) {
  const sampleBook = books[0]
  const bookLabel = mode === 'demo'
    ? (sampleBook?.title || 'General Trivia')
    : (sampleBook?.title || 'Wonder')
  const rows = [
    HEADER.join(','),
    [
      csvEscape('What house is Harry sorted into?'),
      csvEscape('Gryffindor'),
      'regular',
      csvEscape(bookLabel),
    ].join(','),
    [
      csvEscape("Who is Harry's owl?"),
      csvEscape('Hedwig'),
      'easy',
      csvEscape(mode === 'demo' ? 'General Trivia' : bookLabel),
    ].join(','),
  ]
  if (mode === 'demo') {
    rows.push([
      csvEscape('Replace these sample rows with your questions. Difficulty must be easy, regular, or difficult. Book can be a demo title or General Trivia.'),
      csvEscape('Sample answer'),
      'regular',
      'General Trivia',
    ].join(','))
  } else {
    rows.push([
      csvEscape('Replace these sample rows with your questions. Difficulty must be easy, regular, or difficult. Book must match a live shelf title.'),
      csvEscape('Sample answer'),
      'regular',
      csvEscape(bookLabel),
    ].join(','))
  }
  return `${rows.join('\n')}\n`
}

export function triviaSheetFilename(mode: Mode) {
  return mode === 'demo' ? 'botb-demo-trivia-template.csv' : 'botb-live-trivia-template.csv'
}

export function downloadTriviaSheetTemplate(mode: Mode, books: TriviaSheetBook[]) {
  const csv = triviaSheetTemplateCsv(mode, books)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = triviaSheetFilename(mode)
  anchor.click()
  URL.revokeObjectURL(url)
}

/** Parse an uploaded/exported Google Sheet or Excel CSV into import rows. */
export function parseTriviaSheetCsv(
  text: string,
  mode: Mode,
  books: TriviaSheetBook[],
): { rows: ParsedTriviaSheetRow[]; error?: string } {
  const table = parseCsv(text)
  if (!table.length) return { rows: [], error: 'That spreadsheet is empty.' }

  const headers = table[0].map((cell) => clean(cell))
  const looksLikeHeader = headerIndex(headers, ['question']) >= 0 && headerIndex(headers, ['answer']) >= 0
  const dataRows = looksLikeHeader ? table.slice(1) : table
  const questionIndex = looksLikeHeader ? headerIndex(headers, ['question', 'prompt']) : 0
  const answerIndex = looksLikeHeader ? headerIndex(headers, ['answer']) : 1
  const difficultyIndex = looksLikeHeader ? headerIndex(headers, ['difficulty', 'level']) : 2
  const bookIndex = looksLikeHeader ? headerIndex(headers, ['book', 'booktitle', 'title', 'bookid']) : 3

  if (questionIndex < 0 || answerIndex < 0) {
    return { rows: [], error: 'The spreadsheet needs question and answer columns.' }
  }

  const rows: ParsedTriviaSheetRow[] = []
  for (let index = 0; index < dataRows.length; index += 1) {
    const line = dataRows[index]
    const question = clean(line[questionIndex] || '')
    const answer = clean(line[answerIndex] || '')
    const difficultyRaw = difficultyIndex >= 0 ? line[difficultyIndex] || 'regular' : 'regular'
    const bookRaw = bookIndex >= 0 ? line[bookIndex] || '' : ''
    if (!question && !answer) continue
    if (question.toLowerCase().startsWith('replace these sample rows')) continue
    if (!question || question.length > 800) {
      return { rows: [], error: `Row ${index + 1}: keep each question between 1 and 800 characters.` }
    }
    if (!answer || answer.length > 400) {
      return { rows: [], error: `Row ${index + 1}: keep each answer between 1 and 400 characters.` }
    }
    const difficulty = asDifficulty(difficultyRaw)
    if (!difficulty) {
      return { rows: [], error: `Row ${index + 1}: difficulty must be easy, regular, or difficult.` }
    }
    const book = resolveBook(bookRaw, mode, books)
    if ('error' in book) return { rows: [], error: `Row ${index + 1}: ${book.error}` }
    rows.push({
      question,
      answer,
      difficulty,
      bookId: book.bookId,
      bookTitle: book.bookTitle,
    })
  }

  if (!rows.length) return { rows: [], error: 'Add at least one question row before uploading.' }
  if (rows.length > DEMO_QUESTION_IMPORT_MAX) {
    return { rows: [], error: `Import up to ${DEMO_QUESTION_IMPORT_MAX} questions at a time.` }
  }
  return { rows }
}
