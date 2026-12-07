import { randomUUID } from 'node:crypto'
import { adultRosterEntry, compareAdultReaders } from '../../src/lib/adultApproval.ts'
import { isProgramOwner } from './lib/accessCode.js'
import { parseBookFacts } from './lib/bookFacts.js'
import { shelfBooks } from './lib/shelf.js'
import { decodeImagePayload, MAX_DATA_URL_CHARS } from './lib/bookImage.js'
import { retitlePhaseState, retitleSecret } from './lib/bookTitleSync.js'
import { getAuth, getBucket, getDb } from './lib/firebaseAdmin.js'

const BOOK_ID = /^[a-z0-9-]{1,40}$/

function json(statusCode, body) {
  return {
    statusCode,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
    },
    body: JSON.stringify(body),
  }
}

function readBody(event) {
  const raw = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : event.body || ''
  return JSON.parse(raw || '{}')
}

async function requireOwner(event) {
  const header = event.headers?.authorization || event.headers?.Authorization || ''
  const idToken = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!idToken) return { error: json(401, { error: 'Sign in again to change settings.' }) }
  try {
    const decoded = await getAuth().verifyIdToken(idToken)
    if (!isProgramOwner(decoded)) return { error: json(403, { error: 'That Google account cannot change program settings.' }) }
    return { decoded }
  } catch {
    return { error: json(401, { error: 'The sign-in could not be verified.' }) }
  }
}

async function commitUpdates(db, writes) {
  let batch = db.batch()
  let count = 0
  for (const write of writes) {
    batch.update(write.ref, write.fields)
    count += 1
    if (count === 400) {
      await batch.commit()
      batch = db.batch()
      count = 0
    }
  }
  if (count) await batch.commit()
}

async function ensureShelf(body) {
  const parsed = shelfBooks(body.books)
  if (parsed.error) return json(400, { error: parsed.error })
  const db = getDb()
  for (const book of parsed.books) {
    const ref = db.collection('books').doc(book.id)
    const snap = await ref.get()
    if (snap.exists) continue
    await ref.set({
      id: book.id,
      title: book.title,
      author: book.author,
      orderIndex: book.orderIndex,
      claimedByUid: null,
      claimedByName: null,
      questionCount: 0,
    })
  }
  return json(200, { ok: true })
}

async function listAdults() {
  const snap = await getDb().collection('approvedTeachers').get()
  const adults = snap.docs.map((item) => adultRosterEntry(item.id, item.data()))
  adults.sort(compareAdultReaders)
  return json(200, { adults })
}

async function retitleModeQuestionsAndMatches(db, bookId, previous, title, mode) {
  if (previous === title) return
  const questions = await db.collection('questions').where('bookId', '==', bookId).get()
  const now = Date.now()
  await commitUpdates(
    db,
    questions.docs
      .filter((item) => item.get('mode') === mode)
      .map((item) => {
        const fields = { bookTitle: title, updatedAt: now }
        if (String(item.get('answer') || '').trim() === previous) fields.answer = title
        return { ref: item.ref, fields }
      }),
  )
  const matches = await db.collection('matches').where('status', 'in', ['active', 'pending']).get()
  const matchWrites = []
  for (const item of matches.docs) {
    if (item.get('mode') !== mode) continue
    const retitled = retitlePhaseState(item.get('phaseState'), previous, title)
    if (retitled.changed) matchWrites.push({ ref: item.ref, fields: { phaseState: retitled.phase } })
    const secretRef = item.ref.collection('secret').doc('currentAnswer')
    const secretSnap = await secretRef.get()
    if (!secretSnap.exists) continue
    const secret = retitleSecret(secretSnap.data(), previous, title)
    if (secret.changed) matchWrites.push({ ref: secretRef, fields: { crib: secret.secret.crib } })
  }
  await commitUpdates(db, matchWrites)
}

async function renameBook(body) {
  const bookId = String(body.bookId || '')
  const title = String(body.title || '').trim()
  if (!BOOK_ID.test(bookId)) return json(400, { error: 'That book is not on the shelf.' })
  if (!title) return json(400, { error: 'Type a title before saving.' })
  if (title.length > 120) return json(400, { error: 'Keep the title under 120 characters.' })
  const db = getDb()
  const bookRef = db.collection('books').doc(bookId)
  const bookSnap = await bookRef.get()
  if (!bookSnap.exists) return json(404, { error: 'That book is not on the shelf.' })
  const previous = String(bookSnap.get('title') || '')
  if (previous !== title) {
    await retitleModeQuestionsAndMatches(db, bookId, previous, title, 'live')
    await bookRef.update({ title })
  }
  return json(200, { ok: true })
}

async function renameDemoBook(body) {
  const bookId = String(body.bookId || '')
  const title = String(body.title || '').trim()
  if (!BOOK_ID.test(bookId)) return json(400, { error: 'That book is not on the shelf.' })
  if (title.length > 120) return json(400, { error: 'Keep the title under 120 characters.' })
  const db = getDb()
  const bookRef = db.collection('books').doc(bookId)
  const bookSnap = await bookRef.get()
  if (!bookSnap.exists) return json(404, { error: 'That book is not on the shelf.' })
  const liveTitle = String(bookSnap.get('title') || '')
  const previousDemo = String(bookSnap.get('demoTitle') || '').trim()
  const previous = previousDemo || liveTitle
  const nextStored = title && title !== liveTitle ? title : null
  const nextShown = nextStored || liveTitle
  if ((previousDemo || null) === nextStored) return json(200, { ok: true })
  await retitleModeQuestionsAndMatches(db, bookId, previous, nextShown, 'demo')
  await bookRef.update({ demoTitle: nextStored })
  return json(200, { ok: true })
}

async function uploadCover(bookId, image, { demo = false } = {}) {
  const bucket = getBucket()
  if (bucket) {
    const token = randomUUID()
    const path = demo
      ? `book-covers/${bookId}/demo/${Date.now()}.${image.ext}`
      : `book-covers/${bookId}/${Date.now()}.${image.ext}`
    const file = bucket.file(path)
    await file.save(image.buffer, {
      resumable: false,
      metadata: {
        contentType: image.contentType,
        metadata: { firebaseStorageDownloadTokens: token },
      },
    })
    return `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(path)}?alt=media&token=${token}`
  }
  // Storage is preferred. When FIREBASE_STORAGE_BUCKET is unset, a modest data URL
  // is saved on the book document so the cover can still appear. A Firestore document
  // cannot hold a full-size photo, so anything past this cap is refused.
  const dataUrl = `data:${image.contentType};base64,${image.base64}`
  if (dataUrl.length > MAX_DATA_URL_CHARS) {
    const error = new Error('This image is too large to store without Firebase Storage. Set FIREBASE_STORAGE_BUCKET, or upload a smaller picture.')
    error.statusCode = 400
    throw error
  }
  return dataUrl
}

async function setBookFacts(body) {
  const bookId = String(body.bookId || '')
  if (!BOOK_ID.test(bookId)) return json(400, { error: 'That book is not on the shelf.' })
  const facts = parseBookFacts(body.pages, body.genre)
  if (facts.error) return json(400, { error: facts.error })
  const db = getDb()
  const bookRef = db.collection('books').doc(bookId)
  const bookSnap = await bookRef.get()
  if (!bookSnap.exists) return json(404, { error: 'That book is not on the shelf.' })
  await bookRef.update({ pages: facts.pages, genre: facts.genre })
  return json(200, { ok: true })
}

async function setBookImage(body, { demo = false } = {}) {
  const bookId = String(body.bookId || '')
  if (!BOOK_ID.test(bookId)) return json(400, { error: 'That book is not on the shelf.' })
  const image = decodeImagePayload(body.contentType, body.data)
  if (image.error) return json(400, { error: image.error })
  const db = getDb()
  const bookRef = db.collection('books').doc(bookId)
  const bookSnap = await bookRef.get()
  if (!bookSnap.exists) return json(404, { error: 'That book is not on the shelf.' })
  const imageUrl = await uploadCover(bookId, image, { demo })
  await bookRef.update(demo ? { demoImageUrl: imageUrl } : { imageUrl })
  return json(200, { ok: true })
}

export async function handler(event) {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Use POST.' })
  let body
  try {
    body = readBody(event)
  } catch {
    return json(400, { error: 'The settings could not be read.' })
  }
  const owner = await requireOwner(event)
  if (owner.error) return owner.error
  try {
    if (body.action === 'ensureShelf') return await ensureShelf(body)
    if (body.action === 'listAdults') return await listAdults()
    if (body.action === 'renameBook') return await renameBook(body)
    if (body.action === 'renameDemoBook') return await renameDemoBook(body)
    if (body.action === 'bookFacts') return await setBookFacts(body)
    if (body.action === 'bookImage') return await setBookImage(body)
    if (body.action === 'demoBookImage') return await setBookImage(body, { demo: true })
    return json(400, { error: 'That setting is not available.' })
  } catch (error) {
    const statusCode = error?.statusCode === 400 ? 400 : 500
    const message = statusCode === 400
      ? error.message
      : body.action === 'listAdults'
        ? 'The adult reader list could not be loaded. Check the Firebase service account.'
        : 'That setting did not save. Check the Firebase service account and, for covers, FIREBASE_STORAGE_BUCKET.'
    return json(statusCode, { error: message })
  }
}
