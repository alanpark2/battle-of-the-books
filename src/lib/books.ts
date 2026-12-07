import type { Book, Mode } from '../types.ts'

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

/** A slot is in the demo shelf only when it has an explicit demo title. */
export function isDemoBook(book: Pick<Book, 'demoTitle'>) {
  return Boolean(book.demoTitle?.trim())
}

/** Title shown for a mode. Demo can override without changing the live shelf. */
export function bookDisplayTitle(book: Pick<Book, 'title' | 'demoTitle'>, mode: Mode = 'live') {
  if (mode === 'demo') {
    const demo = book.demoTitle?.trim()
    if (demo) return demo
  }
  return book.title
}

/** Cover shown for a mode. Demo can override without changing the live shelf. */
export function bookDisplayImage(book: Pick<Book, 'imageUrl' | 'demoImageUrl'>, mode: Mode = 'live') {
  if (mode === 'demo' && book.demoImageUrl) return book.demoImageUrl
  return book.imageUrl ?? null
}

/**
 * Shelf for a mode. Demo returns only slots with a demo title, with overlays applied
 * as title/imageUrl. Live returns the full tournament shelf.
 */
export function booksForMode(books: Book[], mode: Mode): Book[] {
  if (mode !== 'demo') return books
  return books
    .filter((book) => isDemoBook(book))
    .map((book) => ({
      ...book,
      title: bookDisplayTitle(book, 'demo'),
      imageUrl: bookDisplayImage(book, 'demo'),
    }))
}

/** Demo questions that belong to an active demo book (or general trivia). */
export function demoQuestionsForShelf<T extends { bookId: string; mode: Mode }>(questions: T[], demoBooks: Array<{ id: string }>) {
  const active = new Set(demoBooks.map((book) => book.id))
  active.add('general-trivia')
  return questions.filter((question) => question.mode === 'demo' && active.has(question.bookId))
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
