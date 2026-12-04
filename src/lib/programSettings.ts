import { getAuth } from 'firebase/auth'
import { prepareCover } from './coverFile.ts'
import { retitlePhaseState, retitleSecret } from './bookTitleSync.ts'
import { firebaseApp, store } from './store.ts'
import type { Book, Match, Question } from '../types.ts'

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
  const payload = (await response.json().catch(() => ({}))) as { error?: string }
  if (!response.ok) throw new Error(payload.error || 'That setting did not save.')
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

export async function saveAccessCode(code: string) {
  const trimmed = code.trim()
  if (!trimmed) throw new Error('Enter the new access code.')
  if (trimmed.length > 80) throw new Error('Keep the access code under 80 characters.')
  if (store.kind !== 'firebase') {
    throw new Error('The practice portal has no access code. This change applies once Firebase is connected.')
  }
  await postAdmin({ action: 'accessCode', code: trimmed })
}

async function renameBookLocally(bookId: string, previous: string, title: string) {
  const questions = await store.list<Question>('questions', [{ field: 'bookId', value: bookId }])
  const now = Date.now()
  await Promise.all(questions.map((question) => store.patch('questions', question.id, { bookTitle: title, updatedAt: now })))
  if (previous !== title) {
    const matches = await store.list<Match>('matches')
    for (const match of matches) {
      if (match.status !== 'active' && match.status !== 'pending') continue
      const retitled = retitlePhaseState(match.phaseState, previous, title)
      if (retitled.changed) await store.patch('matches', match.id, { phaseState: retitled.phase })
      const secret = await store.readMatchSecret(match.id)
      if (!secret) continue
      const nextSecret = retitleSecret(secret, previous, title)
      if (nextSecret.changed && nextSecret.secret) await store.writeMatchSecret(match.id, nextSecret.secret)
    }
  }
  await store.patch('books', bookId, { title })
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
  await renameBookLocally(bookId, book.title, trimmed)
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
