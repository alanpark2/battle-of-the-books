import { getAuth } from 'firebase/auth'
import { adultRosterEntry, compareAdultReaders, type AdultRosterEntry } from './adultApproval.ts'
import { demoBookIdFromTitle, historyTopicIdFromTitle } from './books.ts'
import { prepareCover } from './coverFile.ts'
import type { ParsedDemoQuestion } from './demoQuestionImport.ts'
import { retitlePhaseState, retitleSecret } from './bookTitleSync.ts'
import { firebaseApp, store } from './store.ts'
import type { ParsedTriviaSheetRow } from './triviaSheet.ts'
import type { Book, DemoBook, HistoryTopic, Match, Mode, Question, Teacher } from '../types.ts'

export type { AdultRosterEntry }

export const SUPER_ADMIN_EMAIL = 'alan.park@besd.net'

export function isSuperAdminEmail(email: string | null | undefined) {
  return (email ?? '').trim().toLowerCase() === SUPER_ADMIN_EMAIL
}

export function canOpenProgramSettings(email: string | null | undefined, firebaseOn: boolean) {
  if (!firebaseOn) return true
  return isSuperAdminEmail(email)
}

async function postAdmin(body: Record<string, unknown>) {
  if (!firebaseApp) throw new Error('Sign in again to change settings.')
  const token = await getAuth(firebaseApp).currentUser?.getIdToken()
  if (!token) throw new Error('Sign in again to change settings.')
  const response = await fetch('/.netlify/functions/admin-settings', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  })
  const payload = (await response.json().catch(() => ({}))) as {
    error?: string
    adults?: unknown
    created?: number
    removedQuestions?: number
  }
  if (!response.ok) throw new Error(payload.error || 'That setting did not save.')
  return payload
}

export async function listAdultReaders(): Promise<AdultRosterEntry[]> {
  if (store.kind !== 'firebase') {
    const teachers = await store.list<Teacher>('approvedTeachers')
    return teachers.map((teacher) => adultRosterEntry(teacher.id, teacher)).sort(compareAdultReaders)
  }
  const payload = await postAdmin({ action: 'listAdults' })
  if (!Array.isArray(payload.adults)) throw new Error('The adult reader list could not be loaded.')
  return payload.adults
    .map((item, index) => {
      const record = item && typeof item === 'object' ? (item as Record<string, unknown>) : {}
      const id = typeof record.id === 'string' && record.id ? record.id : String(index)
      return adultRosterEntry(id, record)
    })
    .sort(compareAdultReaders)
}

export async function ensureBookShelf(books: Book[]) {
  if (store.kind !== 'firebase') return
  await postAdmin({
    action: 'ensureShelf',
    books: books.map((book) => ({
      id: book.id,
      title: book.title,
      author: book.author,
      orderIndex: book.orderIndex,
    })),
  })
}

export async function saveBookFacts(bookId: string, pages: number | null, genre: string) {
  const trimmed = genre.trim()
  if (trimmed.length > 40) throw new Error('Keep the genre under 40 characters.')
  const book = await store.getDoc<Book>('books', bookId)
  if (!book) throw new Error('That book is not on the shelf.')
  if ((book.pages ?? null) === pages && (book.genre ?? '') === trimmed) return
  if (store.kind === 'firebase') {
    await postAdmin({ action: 'bookFacts', bookId, pages, genre: trimmed })
    return
  }
  await store.patch('books', bookId, { pages, genre: trimmed || null })
}

export async function saveBookAuthor(bookId: string, author: string) {
  const trimmed = author.trim()
  if (!trimmed) throw new Error('Type an author before saving.')
  if (trimmed.length > 80) throw new Error('Keep the author under 80 characters.')
  const book = await store.getDoc<Book>('books', bookId)
  if (!book) throw new Error('That book is not on the shelf.')
  if (book.author === trimmed) return
  await store.patch('books', bookId, { author: trimmed })
}

async function retitleModeLocally(bookId: string, previous: string, title: string, mode: Mode) {
  if (previous === title) return
  const questions = await store.list<Question>('questions', [{ field: 'bookId', value: bookId }])
  const now = Date.now()
  await Promise.all(
    questions
      .filter((question) => question.mode === mode)
      .map((question) => {
        const fields: Partial<Question> = { bookTitle: title, updatedAt: now }
        if (question.answer.trim() === previous) fields.answer = title
        return store.patch('questions', question.id, fields)
      }),
  )
  const matches = await store.list<Match>('matches')
  for (const match of matches) {
    if (match.mode !== mode) continue
    if (match.status !== 'active' && match.status !== 'pending') continue
    const retitled = retitlePhaseState(match.phaseState, previous, title)
    if (retitled.changed) await store.patch('matches', match.id, { phaseState: retitled.phase })
    const secret = await store.readMatchSecret(match.id)
    if (!secret) continue
    const nextSecret = retitleSecret(secret, previous, title)
    if (nextSecret.changed && nextSecret.secret) await store.writeMatchSecret(match.id, nextSecret.secret)
  }
}

export async function saveBookTitle(bookId: string, title: string) {
  const trimmed = title.trim()
  if (!trimmed) throw new Error('Type a title before saving.')
  if (trimmed.length > 120) throw new Error('Keep the title under 120 characters.')
  const book = await store.getDoc<Book>('books', bookId)
  if (!book) throw new Error('That book is not on the shelf.')
  if (book.title === trimmed) return
  if (store.kind === 'firebase') {
    await postAdmin({ action: 'renameBook', bookId, title: trimmed })
    return
  }
  await retitleModeLocally(bookId, book.title, trimmed, 'live')
  await store.patch('books', bookId, { title: trimmed })
}

export async function saveBookCover(bookId: string, file: File) {
  const prepared = await prepareCover(file)
  const book = await store.getDoc<Book>('books', bookId)
  if (!book) throw new Error('That book is not on the shelf.')
  if (store.kind === 'firebase') {
    await postAdmin({
      action: 'bookImage',
      bookId,
      contentType: prepared.contentType,
      data: prepared.base64,
    })
    return
  }
  await store.patch('books', bookId, { imageUrl: prepared.dataUrl })
}

export async function createDemoBook(input: { title: string; author?: string }) {
  const title = input.title.trim()
  const author = (input.author ?? '').trim() || 'Demo shelf'
  if (!title) throw new Error('Type a demo title before adding the book.')
  if (title.length > 120) throw new Error('Keep the title under 120 characters.')
  if (author.length > 80) throw new Error('Keep the author under 80 characters.')
  const existing = await store.list<DemoBook>('demoBooks')
  const orderIndex = existing.reduce((max, book) => Math.max(max, book.orderIndex), -1) + 1
  const id = demoBookIdFromTitle(title)
  if (store.kind === 'firebase') {
    await postAdmin({ action: 'createDemoBook', id, title, author, orderIndex })
    return id
  }
  await store.save('demoBooks', { id, title, author, orderIndex, imageUrl: null })
  return id
}

export async function saveDemoBookDetails(bookId: string, input: { title: string; author: string }) {
  const title = input.title.trim()
  const author = input.author.trim() || 'Demo shelf'
  if (!title) throw new Error('Type a demo title before saving.')
  if (title.length > 120) throw new Error('Keep the title under 120 characters.')
  if (author.length > 80) throw new Error('Keep the author under 80 characters.')
  const book = await store.getDoc<DemoBook>('demoBooks', bookId)
  if (!book) throw new Error('That demo book is not on the shelf.')
  if (book.title === title && book.author === author) return
  if (store.kind === 'firebase') {
    await postAdmin({ action: 'updateDemoBook', bookId, title, author })
    return
  }
  await retitleModeLocally(bookId, book.title, title, 'demo')
  await store.patch('demoBooks', bookId, { title, author })
}

export async function removeDemoBook(bookId: string) {
  const book = await store.getDoc<DemoBook>('demoBooks', bookId)
  if (!book) return
  if (store.kind === 'firebase') {
    await postAdmin({ action: 'removeDemoBook', bookId })
    return
  }
  await store.remove('demoBooks', bookId)
}

/** Move one or more demo questions onto an active demo book (or general trivia). */
export async function assignDemoQuestions(questionIds: string[], bookId: string) {
  if (!questionIds.length) return
  const now = Date.now()
  let bookTitle = 'General Trivia'
  if (bookId !== 'general-trivia') {
    const book = await store.getDoc<DemoBook>('demoBooks', bookId)
    if (!book) throw new Error('Add that book to the demo shelf before assigning questions.')
    bookTitle = book.title
  }
  if (store.kind === 'firebase') {
    await postAdmin({ action: 'assignDemoQuestions', questionIds, bookId, bookTitle })
    return
  }
  for (const id of questionIds) {
    const question = await store.getDoc<Question>('questions', id)
    if (!question || question.mode !== 'demo') continue
    const fields: Partial<Question> = { bookId, bookTitle, updatedAt: now }
    if (question.answer.trim() === question.bookTitle.trim()) fields.answer = bookTitle
    await store.patch('questions', id, fields)
  }
}

/** Owner bulk import for the demo question bank (bypasses the Chromebook submit cap). */
export async function importDemoQuestions(bookId: string, rows: ParsedDemoQuestion[]) {
  if (!rows.length) return 0
  let bookTitle = 'General Trivia'
  if (bookId !== 'general-trivia') {
    const book = await store.getDoc<DemoBook>('demoBooks', bookId)
    if (!book) throw new Error('Add that book to the demo shelf before importing questions.')
    bookTitle = book.title
  }
  const result = await importTriviaSheetRows(
    'demo',
    rows.map((row) => ({
      ...row,
      bookId,
      bookTitle,
    })),
  )
  return result.created
}

export type TriviaImportResult = {
  created: number
  topicsCreated: number
}

/** Create any missing history topics named in the sheet, then rewrite row bookIds. */
async function ensureHistoryTopicsForRows(rows: ParsedTriviaSheetRow[]): Promise<{ rows: ParsedTriviaSheetRow[]; topicsCreated: number }> {
  const existing = await store.list<HistoryTopic>('historyBooks')
  const byLower = new Map(existing.map((topic) => [topic.title.trim().toLowerCase(), topic]))
  let topicsCreated = 0
  const titles = [...new Set(rows.map((row) => row.bookTitle.trim()).filter(Boolean))]
  for (const title of titles) {
    const key = title.toLowerCase()
    if (byLower.has(key)) continue
    const id = await createHistoryTopic({ title })
    byLower.set(key, { id, title, author: '', orderIndex: 0, imageUrl: null })
    topicsCreated += 1
  }
  const nextRows = rows.map((row) => {
    const topic = byLower.get(row.bookTitle.trim().toLowerCase())
    if (!topic) throw new Error(`Could not create or find history topic “${row.bookTitle}”.`)
    return { ...row, bookId: topic.id, bookTitle: topic.title }
  })
  return { rows: nextRows, topicsCreated }
}

/** Owner spreadsheet import for demo, history, or live trivia (additive; never overwrites). */
export async function importTriviaSheetRows(mode: Mode, rows: ParsedTriviaSheetRow[]): Promise<TriviaImportResult> {
  if (!rows.length) return { created: 0, topicsCreated: 0 }
  const now = Date.now()
  const authorName = mode === 'live' ? 'Live bank' : mode === 'history' ? 'History bank' : 'Demo bank'
  let prepared = rows
  let topicsCreated = 0
  if (mode === 'history') {
    const ensured = await ensureHistoryTopicsForRows(rows)
    prepared = ensured.rows
    topicsCreated = ensured.topicsCreated
  }
  if (store.kind === 'firebase') {
    const payload = await postAdmin({
      action: 'importTriviaSheet',
      mode,
      authorName,
      questions: prepared,
    })
    return {
      created: typeof payload.created === 'number' ? payload.created : prepared.length,
      topicsCreated,
    }
  }
  const liveDelta = new Map<string, number>()
  for (const row of prepared) {
    if (mode === 'demo' && row.bookId !== 'general-trivia') {
      const book = await store.getDoc<DemoBook>('demoBooks', row.bookId)
      if (!book) throw new Error('Add that topic to the demo shelf before importing questions.')
    }
    if (mode === 'history') {
      const topic = await store.getDoc<HistoryTopic>('historyBooks', row.bookId)
      if (!topic) throw new Error('Add that topic to the history shelf before importing questions.')
    }
    if (mode === 'live') {
      const book = await store.getDoc<Book>('books', row.bookId)
      if (!book) throw new Error('That live book is not on the shelf.')
      liveDelta.set(row.bookId, (liveDelta.get(row.bookId) || 0) + 1)
    }
    const id = crypto.randomUUID()
    await store.save('questions', {
      id,
      bookId: row.bookId,
      bookTitle: row.bookTitle,
      authorUid: mode === 'live' ? 'live-bank' : mode === 'history' ? 'history-bank' : 'demo-bank',
      authorName,
      question: row.question,
      answer: row.answer,
      difficulty: row.difficulty,
      mode,
      usedInTournament: false,
      createdAt: now,
      updatedAt: now,
    })
  }
  for (const [bookId, delta] of liveDelta.entries()) {
    const book = await store.getDoc<Book>('books', bookId)
    if (!book) continue
    await store.patch('books', bookId, { questionCount: Math.max(0, (book.questionCount || 0) + delta) })
  }
  return { created: prepared.length, topicsCreated }
}

export async function createHistoryTopic(input: { title: string }) {
  const title = input.title.trim()
  if (!title) throw new Error('Type a topic title before adding it.')
  if (title.length > 120) throw new Error('Keep the title under 120 characters.')
  const existing = await store.list<HistoryTopic>('historyBooks')
  const orderIndex = existing.reduce((max, topic) => Math.max(max, topic.orderIndex), -1) + 1
  const id = historyTopicIdFromTitle(title)
  if (store.kind === 'firebase') {
    await postAdmin({ action: 'createHistoryBook', id, title, author: '', orderIndex })
    return id
  }
  await store.save('historyBooks', { id, title, author: '', orderIndex, imageUrl: null })
  return id
}

export async function saveHistoryTopicDetails(topicId: string, input: { title: string }) {
  const title = input.title.trim()
  if (!title) throw new Error('Type a topic title before saving.')
  if (title.length > 120) throw new Error('Keep the title under 120 characters.')
  const topic = await store.getDoc<HistoryTopic>('historyBooks', topicId)
  if (!topic) throw new Error('That history topic is not on the shelf.')
  if (topic.title === title) return
  if (store.kind === 'firebase') {
    await postAdmin({ action: 'updateHistoryBook', bookId: topicId, title, author: '' })
    return
  }
  await retitleModeLocally(topicId, topic.title, title, 'history')
  await store.patch('historyBooks', topicId, { title })
}

/** Delete history questions by id (client store or local memory). */
export async function removeHistoryQuestions(questionIds: string[]) {
  const ids = [...new Set(questionIds.filter(Boolean))]
  if (!ids.length) return 0
  await Promise.all(ids.map((id) => store.remove('questions', id)))
  return ids.length
}

/**
 * Remove a history topic and every history question filed under it.
 * Use before re-uploading a revised CSV for that topic.
 */
export async function removeHistoryTopic(topicId: string) {
  const topic = await store.getDoc<HistoryTopic>('historyBooks', topicId)
  if (!topic) return { removedQuestions: 0 }
  if (store.kind === 'firebase') {
    const payload = await postAdmin({ action: 'removeHistoryBook', bookId: topicId })
    const removedQuestions = typeof payload.removedQuestions === 'number' ? payload.removedQuestions : 0
    return { removedQuestions }
  }
  const rows = await store.list<Question>('questions', [{ field: 'bookId', value: topicId }])
  const historyRows = rows.filter((question) => question.mode === 'history')
  await Promise.all(historyRows.map((question) => store.remove('questions', question.id)))
  await store.remove('historyBooks', topicId)
  return { removedQuestions: historyRows.length }
}

export async function saveHistoryTopicCover(topicId: string, file: File) {
  const prepared = await prepareCover(file)
  const topic = await store.getDoc<HistoryTopic>('historyBooks', topicId)
  if (!topic) throw new Error('That history topic is not on the shelf.')
  if (store.kind === 'firebase') {
    await postAdmin({
      action: 'historyBookImage',
      bookId: topicId,
      contentType: prepared.contentType,
      data: prepared.base64,
    })
    return
  }
  await store.patch('historyBooks', topicId, { imageUrl: prepared.dataUrl })
}

export async function saveDemoBookCover(bookId: string, file: File) {
  const prepared = await prepareCover(file)
  const book = await store.getDoc<DemoBook>('demoBooks', bookId)
  if (!book) throw new Error('That demo book is not on the shelf.')
  if (store.kind === 'firebase') {
    await postAdmin({
      action: 'demoBookImage',
      bookId,
      contentType: prepared.contentType,
      data: prepared.base64,
    })
    return
  }
  await store.patch('demoBooks', bookId, { imageUrl: prepared.dataUrl })
}

/** One-time move of old live-slot demo overlays into the separate demoBooks shelf. */
export async function migrateLegacyDemoOverlays() {
  if (store.kind === 'firebase') {
    await postAdmin({ action: 'migrateDemoShelf' })
    return
  }
  const live = await store.list<Book & { demoTitle?: string | null; demoImageUrl?: string | null }>('books')
  for (const book of live) {
    const title = book.demoTitle?.trim()
    if (!title) continue
    const existing = await store.getDoc<DemoBook>('demoBooks', book.id)
    if (!existing) {
      await store.save('demoBooks', {
        id: book.id,
        title,
        author: book.author || 'Demo shelf',
        orderIndex: book.orderIndex,
        imageUrl: book.demoImageUrl ?? null,
      })
    }
    await store.patch('books', book.id, { demoTitle: null, demoImageUrl: null })
  }
}
