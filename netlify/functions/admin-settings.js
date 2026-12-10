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

async function createDemoBook(body) {
  const id = String(body.id || '')
  const title = String(body.title || '').trim()
  const author = String(body.author || '').trim() || 'Demo shelf'
  const orderIndex = Number(body.orderIndex)
  if (!BOOK_ID.test(id)) return json(400, { error: 'That demo book id is not valid.' })
  if (!title) return json(400, { error: 'Type a demo title before adding the book.' })
  if (title.length > 120) return json(400, { error: 'Keep the title under 120 characters.' })
  if (author.length > 80) return json(400, { error: 'Keep the author under 80 characters.' })
  if (!Number.isFinite(orderIndex) || orderIndex < 0 || orderIndex > 500) {
    return json(400, { error: 'That demo shelf order could not be saved.' })
  }
  const db = getDb()
  const bookRef = db.collection('demoBooks').doc(id)
  if ((await bookRef.get()).exists) return json(409, { error: 'That demo book already exists.' })
  await bookRef.set({ id, title, author, orderIndex, imageUrl: null })
  return json(200, { ok: true, id })
}

async function updateDemoBook(body) {
  const bookId = String(body.bookId || '')
  const title = String(body.title || '').trim()
  const author = String(body.author || '').trim() || 'Demo shelf'
  if (!BOOK_ID.test(bookId)) return json(400, { error: 'That demo book is not on the shelf.' })
  if (!title) return json(400, { error: 'Type a demo title before saving.' })
  if (title.length > 120) return json(400, { error: 'Keep the title under 120 characters.' })
  if (author.length > 80) return json(400, { error: 'Keep the author under 80 characters.' })
  const db = getDb()
  const bookRef = db.collection('demoBooks').doc(bookId)
  const bookSnap = await bookRef.get()
  if (!bookSnap.exists) return json(404, { error: 'That demo book is not on the shelf.' })
  const previous = String(bookSnap.get('title') || '')
  if (previous !== title) await retitleModeQuestionsAndMatches(db, bookId, previous, title, 'demo')
  await bookRef.update({ title, author })
  return json(200, { ok: true })
}

async function removeDemoBook(body) {
  const bookId = String(body.bookId || '')
  if (!BOOK_ID.test(bookId)) return json(400, { error: 'That demo book is not on the shelf.' })
  const db = getDb()
  const bookRef = db.collection('demoBooks').doc(bookId)
  const bookSnap = await bookRef.get()
  if (!bookSnap.exists) return json(200, { ok: true })
  await bookRef.delete()
  return json(200, { ok: true })
}

async function assignDemoQuestions(body) {
  const bookId = String(body.bookId || '')
  const bookTitle = String(body.bookTitle || '').trim()
  const questionIds = Array.isArray(body.questionIds) ? body.questionIds.map((id) => String(id || '')).filter(Boolean) : []
  if (!questionIds.length) return json(400, { error: 'Pick at least one question to assign.' })
  if (questionIds.length > 200) return json(400, { error: 'Assign up to 200 questions at a time.' })
  if (bookId !== 'general-trivia' && !BOOK_ID.test(bookId)) return json(400, { error: 'That demo book is not on the shelf.' })
  if (!bookTitle || bookTitle.length > 120) return json(400, { error: 'That demo book needs a title.' })
  const db = getDb()
  if (bookId !== 'general-trivia') {
    const bookSnap = await db.collection('demoBooks').doc(bookId).get()
    if (!bookSnap.exists) return json(404, { error: 'Add that book to the demo shelf before assigning questions.' })
  }
  const now = Date.now()
  const writes = []
  for (const id of questionIds) {
    const ref = db.collection('questions').doc(id)
    const snap = await ref.get()
    if (!snap.exists) continue
    if (snap.get('mode') !== 'demo') continue
    const fields = { bookId, bookTitle, updatedAt: now }
    if (String(snap.get('answer') || '').trim() === String(snap.get('bookTitle') || '').trim()) {
      fields.answer = bookTitle
    }
    writes.push({ ref, fields })
  }
  await commitUpdates(db, writes)
  return json(200, { ok: true, updated: writes.length })
}

async function importDemoQuestions(body, owner) {
  const bookId = String(body.bookId || 'general-trivia')
  const bookTitle = String(body.bookTitle || '').trim() || 'General Trivia'
  const authorName = String(body.authorName || '').trim().slice(0, 80) || 'Demo bank'
  const rows = Array.isArray(body.questions) ? body.questions : []
  if (!rows.length) return json(400, { error: 'Paste at least one question and answer.' })
  if (rows.length > 200) return json(400, { error: 'Import up to 200 questions at a time.' })
  if (bookId !== 'general-trivia' && !BOOK_ID.test(bookId)) return json(400, { error: 'That demo book is not on the shelf.' })
  if (bookTitle.length > 120) return json(400, { error: 'That demo book needs a title.' })
  return importTriviaSheet({
    mode: 'demo',
    authorName,
    questions: rows.map((row) => ({
      ...row,
      bookId: row?.bookId || bookId,
      bookTitle: row?.bookTitle || bookTitle,
    })),
  }, owner)
}

async function importTriviaSheet(body, owner) {
  const mode = body.mode === 'live' ? 'live' : body.mode === 'history' ? 'history' : 'demo'
  const authorName = String(body.authorName || '').trim().slice(0, 80)
    || (mode === 'live' ? 'Live bank' : mode === 'history' ? 'History bank' : 'Demo bank')
  const rows = Array.isArray(body.questions) ? body.questions : []
  if (!rows.length) return json(400, { error: 'Upload at least one question and answer.' })
  if (rows.length > 200) return json(400, { error: 'Import up to 200 questions at a time.' })
  const db = getDb()
  const shelfCollection = mode === 'demo' ? 'demoBooks' : mode === 'history' ? 'historyBooks' : 'books'
  const shelfSnap = await db.collection(shelfCollection).get()
  const shelfIds = new Set(shelfSnap.docs.map((item) => item.id))
  const now = Date.now()
  let batch = db.batch()
  let count = 0
  let created = 0
  const liveCountDelta = new Map()

  for (const row of rows) {
    const question = String(row?.question || '').trim()
    const answer = String(row?.answer || '').trim()
    const difficulty = String(row?.difficulty || 'regular')
    const bookId = String(row?.bookId || '').trim()
    const bookTitle = String(row?.bookTitle || '').trim()
    if (!question || question.length > 800 || !answer || answer.length > 400) {
      return json(400, { error: 'Keep each question and answer within the length limit.' })
    }
    if (!['easy', 'regular', 'difficult'].includes(difficulty)) {
      return json(400, { error: 'Difficulty must be easy, regular, or difficult.' })
    }
    if (!bookTitle || bookTitle.length > 120) {
      return json(400, { error: mode === 'live' ? 'Each row needs a book title.' : 'Each row needs a topic title.' })
    }
    if (mode === 'demo') {
      if (bookId !== 'general-trivia' && !BOOK_ID.test(bookId)) {
        return json(400, { error: 'That demo topic is not on the shelf.' })
      }
      if (bookId !== 'general-trivia' && !shelfIds.has(bookId)) {
        return json(404, { error: 'Add that topic to the demo shelf before importing questions.' })
      }
    } else if (mode === 'history') {
      if (!BOOK_ID.test(bookId) || !shelfIds.has(bookId)) {
        return json(404, { error: 'Add that topic to the history shelf before importing questions.' })
      }
    } else {
      if (!BOOK_ID.test(bookId) || !shelfIds.has(bookId)) {
        return json(404, { error: 'That live book is not on the shelf.' })
      }
      liveCountDelta.set(bookId, (liveCountDelta.get(bookId) || 0) + 1)
    }

    const ref = db.collection('questions').doc()
    batch.set(ref, {
      id: ref.id,
      bookId: mode === 'demo' && bookId === 'general-trivia' ? 'general-trivia' : bookId,
      bookTitle: mode === 'demo' && bookId === 'general-trivia' ? 'General Trivia' : bookTitle,
      authorUid: owner.uid,
      authorName,
      question,
      answer,
      difficulty,
      mode,
      usedInTournament: false,
      createdAt: now,
      updatedAt: now,
    })
    count += 1
    created += 1
    if (count === 400) {
      await batch.commit()
      batch = db.batch()
      count = 0
    }
  }
  if (count) await batch.commit()

  if (mode === 'live' && liveCountDelta.size) {
    let recountBatch = db.batch()
    let recountCount = 0
    for (const [bookId, delta] of liveCountDelta.entries()) {
      const bookRef = db.collection('books').doc(bookId)
      const snap = await bookRef.get()
      if (!snap.exists) continue
      const next = Math.max(0, Number(snap.get('questionCount') || 0) + delta)
      recountBatch.update(bookRef, { questionCount: next })
      recountCount += 1
      if (recountCount === 400) {
        await recountBatch.commit()
        recountBatch = db.batch()
        recountCount = 0
      }
    }
    if (recountCount) await recountBatch.commit()
  }

  return json(200, { ok: true, created })
}

async function migrateDemoShelf() {
  const db = getDb()
  const live = await db.collection('books').get()
  let created = 0
  for (const item of live.docs) {
    const title = String(item.get('demoTitle') || '').trim()
    if (!title) continue
    const demoRef = db.collection('demoBooks').doc(item.id)
    if (!(await demoRef.get()).exists) {
      await demoRef.set({
        id: item.id,
        title,
        author: String(item.get('author') || 'Demo shelf').slice(0, 80) || 'Demo shelf',
        orderIndex: Number(item.get('orderIndex') || 0),
        imageUrl: item.get('demoImageUrl') || null,
      })
      created += 1
    }
    await item.ref.update({ demoTitle: null, demoImageUrl: null })
  }
  return json(200, { ok: true, created })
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

async function setBookImage(body) {
  const bookId = String(body.bookId || '')
  if (!BOOK_ID.test(bookId)) return json(400, { error: 'That book is not on the shelf.' })
  const image = decodeImagePayload(body.contentType, body.data)
  if (image.error) return json(400, { error: image.error })
  const db = getDb()
  const bookRef = db.collection('books').doc(bookId)
  const bookSnap = await bookRef.get()
  if (!bookSnap.exists) return json(404, { error: 'That book is not on the shelf.' })
  const imageUrl = await uploadCover(bookId, image)
  await bookRef.update({ imageUrl })
  return json(200, { ok: true })
}

async function setDemoBookImage(body) {
  const bookId = String(body.bookId || '')
  if (!BOOK_ID.test(bookId)) return json(400, { error: 'That demo book is not on the shelf.' })
  const image = decodeImagePayload(body.contentType, body.data)
  if (image.error) return json(400, { error: image.error })
  const db = getDb()
  const bookRef = db.collection('demoBooks').doc(bookId)
  const bookSnap = await bookRef.get()
  if (!bookSnap.exists) return json(404, { error: 'That demo book is not on the shelf.' })
  const imageUrl = await uploadCover(bookId, image, { demo: true })
  await bookRef.update({ imageUrl })
  return json(200, { ok: true })
}

async function createHistoryBook(body) {
  const id = String(body.id || '')
  const title = String(body.title || '').trim()
  const author = String(body.author || '').trim()
  const orderIndex = Number(body.orderIndex)
  if (!BOOK_ID.test(id)) return json(400, { error: 'That history topic id is not valid.' })
  if (!title) return json(400, { error: 'Type a topic title before adding it.' })
  if (title.length > 120) return json(400, { error: 'Keep the title under 120 characters.' })
  if (author.length > 80) return json(400, { error: 'Keep the author under 80 characters.' })
  if (!Number.isFinite(orderIndex) || orderIndex < 0 || orderIndex > 500) {
    return json(400, { error: 'That history shelf order could not be saved.' })
  }
  const db = getDb()
  const bookRef = db.collection('historyBooks').doc(id)
  if ((await bookRef.get()).exists) return json(409, { error: 'That history topic already exists.' })
  await bookRef.set({ id, title, author, orderIndex, imageUrl: null })
  return json(200, { ok: true, id })
}

async function updateHistoryBook(body) {
  const bookId = String(body.bookId || '')
  const title = String(body.title || '').trim()
  const author = String(body.author || '').trim()
  if (!BOOK_ID.test(bookId)) return json(400, { error: 'That history topic is not on the shelf.' })
  if (!title) return json(400, { error: 'Type a topic title before saving.' })
  if (title.length > 120) return json(400, { error: 'Keep the title under 120 characters.' })
  if (author.length > 80) return json(400, { error: 'Keep the author under 80 characters.' })
  const db = getDb()
  const bookRef = db.collection('historyBooks').doc(bookId)
  const bookSnap = await bookRef.get()
  if (!bookSnap.exists) return json(404, { error: 'That history topic is not on the shelf.' })
  const previous = String(bookSnap.get('title') || '')
  if (previous !== title) await retitleModeQuestionsAndMatches(db, bookId, previous, title, 'history')
  await bookRef.update({ title, author })
  return json(200, { ok: true })
}

async function removeHistoryBook(body) {
  const bookId = String(body.bookId || '')
  if (!BOOK_ID.test(bookId)) return json(400, { error: 'That history topic is not on the shelf.' })
  const db = getDb()
  const bookRef = db.collection('historyBooks').doc(bookId)
  const bookSnap = await bookRef.get()
  if (!bookSnap.exists) return json(200, { ok: true, removedQuestions: 0 })

  // Cascade: drop every history question filed under this topic so a revised CSV can replace it.
  const questionSnap = await db.collection('questions').where('bookId', '==', bookId).get()
  const historyDocs = questionSnap.docs.filter((doc) => String(doc.get('mode') || '') === 'history')
  for (let index = 0; index < historyDocs.length; index += 400) {
    const chunk = historyDocs.slice(index, index + 400)
    const batch = db.batch()
    for (const doc of chunk) batch.delete(doc.ref)
    await batch.commit()
  }

  await bookRef.delete()
  return json(200, { ok: true, removedQuestions: historyDocs.length })
}

async function setHistoryBookImage(body) {
  const bookId = String(body.bookId || '')
  if (!BOOK_ID.test(bookId)) return json(400, { error: 'That history topic is not on the shelf.' })
  const image = decodeImagePayload(body.contentType, body.data)
  if (image.error) return json(400, { error: image.error })
  const db = getDb()
  const bookRef = db.collection('historyBooks').doc(bookId)
  const bookSnap = await bookRef.get()
  if (!bookSnap.exists) return json(404, { error: 'That history topic is not on the shelf.' })
  const imageUrl = await uploadCover(bookId, image, { demo: true })
  await bookRef.update({ imageUrl })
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
    if (body.action === 'createDemoBook') return await createDemoBook(body)
    if (body.action === 'updateDemoBook') return await updateDemoBook(body)
    if (body.action === 'removeDemoBook') return await removeDemoBook(body)
    if (body.action === 'createHistoryBook') return await createHistoryBook(body)
    if (body.action === 'updateHistoryBook') return await updateHistoryBook(body)
    if (body.action === 'removeHistoryBook') return await removeHistoryBook(body)
    if (body.action === 'assignDemoQuestions') return await assignDemoQuestions(body)
    if (body.action === 'importDemoQuestions') return await importDemoQuestions(body, owner.decoded)
    if (body.action === 'importTriviaSheet') return await importTriviaSheet(body, owner.decoded)
    if (body.action === 'migrateDemoShelf') return await migrateDemoShelf()
    if (body.action === 'bookFacts') return await setBookFacts(body)
    if (body.action === 'bookImage') return await setBookImage(body)
    if (body.action === 'demoBookImage') return await setDemoBookImage(body)
    if (body.action === 'historyBookImage') return await setHistoryBookImage(body)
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
