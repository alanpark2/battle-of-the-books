import type { Book, DemoBook, HistoryTopic, Mode } from '../types.ts'

export const BOOKS: Book[] = [
  ['wonder', 'Wonder', 'R.J. Palacio'],
  ['holes', 'Holes', 'Louis Sachar'],
  ['the-giver', 'The Giver', 'Lois Lowry'],
  ['number-the-stars', 'Number the Stars', 'Lois Lowry'],
  ['hatchet', 'Hatchet', 'Gary Paulsen'],
  ['lightning-thief', 'The Lightning Thief', 'Rick Riordan'],
  ['sorcerers-stone', "Harry Potter and the Sorcerer's Stone", 'J.K. Rowling'],
  ['watsons', 'The Watsons Go to Birmingham — 1963', 'Christopher Paul Curtis'],
  ['esperanza', 'Esperanza Rising', 'Pam Muñoz Ryan'],
  ['bud-not-buddy', 'Bud, Not Buddy', 'Christopher Paul Curtis'],
  ['winn-dixie', 'Because of Winn-Dixie', 'Kate DiCamillo'],
  ['ivan', 'The One and Only Ivan', 'Katherine Applegate'],
  ['refugee', 'Refugee', 'Alan Gratz'],
  ['restart', 'Restart', 'Gordon Korman'],
  ['fish-in-a-tree', 'Fish in a Tree', 'Lynda Mullaly Hunt'],
  ['out-of-my-mind', 'Out of My Mind', 'Sharon M. Draper'],
  ['wrinkle', 'A Wrinkle in Time', 'Madeleine L\'Engle'],
  ['westing', 'The Westing Game', 'Ellen Raskin'],
  ['terabithia', 'Bridge to Terabithia', 'Katherine Paterson'],
  ['charlottes-web', "Charlotte's Web", 'E.B. White'],
  ['frindle', 'Frindle', 'Andrew Clements'],
  ['narnia', 'The Lion, the Witch and the Wardrobe', 'C.S. Lewis'],
].map(([id, title, author], orderIndex) => ({
  id,
  title,
  author,
  orderIndex,
  claimedByUid: null,
  claimedByName: null,
  questionCount: 0,
  imageUrl: null,
}))

export const BOOK_TITLES = BOOKS.map((book) => book.title)

export function bookById(id: string): Book | undefined {
  return BOOKS.find((book) => book.id === id)
}

export interface BookReader {
  uid: string
  name: string
}

type ClaimSource = {
  claimedByUid?: string | null
  claimedByName?: string | null
  readers?: Record<string, string> | null
}

/** Everyone signed up for a book, earliest claim first. Older books only stored the first reader. */
export function bookReaders(book: ClaimSource): BookReader[] {
  const stored = book.readers ?? {}
  const readers: BookReader[] = []
  const seen = new Set<string>()
  function add(uid: string | null | undefined, name: unknown) {
    if (!uid || seen.has(uid) || typeof name !== 'string' || !name.trim()) return
    seen.add(uid)
    readers.push({ uid, name: name.trim() })
  }
  add(book.claimedByUid, book.claimedByName)
  for (const [uid, name] of Object.entries(stored)) add(uid, name)
  return readers
}

export function readerHasBook(book: ClaimSource, uid: string) {
  return bookReaders(book).some((reader) => reader.uid === uid)
}

/** Fields to write when another adult signs up. The first reader also fills claimedByUid. */
export function claimUpdate(book: ClaimSource, teacher: { uid: string; name: string }) {
  const name = teacher.name.trim()
  const readers = { ...(book.readers ?? {}) }
  readers[teacher.uid] = name
  const fields: { readers: Record<string, string>; claimedByUid?: string; claimedByName?: string } = { readers }
  if (!book.claimedByUid) {
    fields.claimedByUid = teacher.uid
    fields.claimedByName = name
  }
  return fields
}

/** Project a demo/history shelf entry into the Book shape game surfaces already expect. */
export function demoBookAsBook(book: DemoBook | HistoryTopic): Book {
  return {
    id: book.id,
    title: book.title,
    author: book.author || '',
    orderIndex: book.orderIndex,
    claimedByUid: null,
    claimedByName: null,
    questionCount: 0,
    imageUrl: book.imageUrl ?? null,
  }
}

/** Live tournament uses `books`; demo/history use their own shelves. */
export function booksForMode(
  liveBooks: Book[],
  demoBooks: DemoBook[],
  mode: Mode,
  historyTopics: HistoryTopic[] = [],
): Book[] {
  if (mode === 'demo') {
    return demoBooks
      .slice()
      .sort((a, b) => a.orderIndex - b.orderIndex || a.title.localeCompare(b.title))
      .map(demoBookAsBook)
  }
  if (mode === 'history') {
    return historyTopics
      .slice()
      .sort((a, b) => a.orderIndex - b.orderIndex || a.title.localeCompare(b.title))
      .map(demoBookAsBook)
  }
  return liveBooks
}

/** Demo questions that belong to an active demo book (or general trivia). */
export function demoQuestionsForShelf<T extends { bookId: string; mode: Mode }>(questions: T[], demoBooks: Array<{ id: string }>) {
  const active = new Set(demoBooks.map((book) => book.id))
  active.add('general-trivia')
  return questions.filter((question) => question.mode === 'demo' && active.has(question.bookId))
}

/** History questions that belong to an active topic. */
export function historyQuestionsForShelf<T extends { bookId: string; mode: Mode }>(
  questions: T[],
  topics: Array<{ id: string }>,
) {
  const active = new Set(topics.map((topic) => topic.id))
  return questions.filter((question) => question.mode === 'history' && active.has(question.bookId))
}

export function demoBookIdFromTitle(title: string) {
  const slug = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28)
  const suffix = Math.random().toString(36).slice(2, 6)
  return `demo-${slug || 'book'}-${suffix}`.slice(0, 40)
}

export function historyTopicIdFromTitle(title: string) {
  const slug = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28)
  const suffix = Math.random().toString(36).slice(2, 6)
  return `hist-${slug || 'topic'}-${suffix}`.slice(0, 40)
}

/** UI noun for the shelf item in this mode. */
export function shelfNoun(mode: Mode, plural = false) {
  if (mode === 'live') return plural ? 'books' : 'book'
  return plural ? 'topics' : 'topic'
}

export function usesTopics(mode: Mode) {
  return mode === 'demo' || mode === 'history'
}

export function bookDetailsLine(book: { pages?: number | null; genre?: string | null }) {
  const parts: string[] = []
  if (typeof book.pages === 'number' && book.pages > 0) parts.push(`${book.pages.toLocaleString('en-US')} pages`)
  const genre = book.genre?.trim()
  if (genre) parts.push(genre)
  return parts.join(' · ')
}

export function readPageCount(value: string): number | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  if (!/^\d+$/.test(trimmed)) throw new Error('Enter the page count as a whole number from 1 to 5,000.')
  const pages = Number(trimmed)
  if (pages < 1 || pages > 5000) throw new Error('Enter the page count as a whole number from 1 to 5,000.')
  return pages
}

/** Fields written when a slot is first created. A null cover is left off so older security rules still accept the document. */
export function bookCreatePayload(book: Book) {
  const payload: Omit<Book, 'imageUrl'> & { imageUrl?: string } = {
    id: book.id,
    title: book.title,
    author: book.author,
    orderIndex: book.orderIndex,
    claimedByUid: null,
    claimedByName: null,
    questionCount: book.questionCount,
  }
  if (book.imageUrl) payload.imageUrl = book.imageUrl
  return payload
}
