import { getAuth, getDb } from './lib/firebaseAdmin.js'

const BOOK_ID = /^[a-z0-9-]{1,40}$/

function json(statusCode, body) {
  return {
    statusCode,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    body: JSON.stringify(body),
  }
}

export async function handler(event) {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Use POST.' })
  const header = event.headers.authorization || event.headers.Authorization || ''
  const idToken = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!idToken) return json(401, { error: 'This Chromebook is still connecting.' })

  let body
  try {
    body = JSON.parse(event.body || '{}')
  } catch {
    return json(400, { error: 'The question could not be read.' })
  }
  const prompt = String(body.question || '').trim()
  const answer = String(body.answer || '').trim()
  const difficulty = String(body.difficulty || '')
  const bookId = String(body.bookId || 'general-trivia')
  const name = String(body.name || '').trim().slice(0, 40) || 'Library club'
  if (prompt.length < 1 || prompt.length > 800 || answer.length < 1 || answer.length > 400) {
    return json(400, { error: 'Keep the question and answer within the length limit.' })
  }
  if (!['easy', 'regular', 'difficult'].includes(difficulty)) return json(400, { error: 'Pick a difficulty.' })
  if (bookId !== 'general-trivia' && !BOOK_ID.test(bookId)) return json(400, { error: 'Pick a book from the demo list.' })

  try {
    const decoded = await getAuth().verifyIdToken(idToken)
    const db = getDb()
    let bookTitle = 'General Trivia'
    if (bookId !== 'general-trivia') {
      const bookSnap = await db.collection('demoBooks').doc(bookId).get()
      if (!bookSnap.exists) return json(400, { error: 'Pick a book from the demo list.' })
      bookTitle = String(bookSnap.get('title') || '').trim()
      if (!bookTitle) return json(400, { error: 'Pick a book from the demo list.' })
    }
    // Soft anti-spam cap per anonymous Chromebook session. Owner bulk paste on
    // Question bank bypasses this path entirely.
    const DEMO_SUBMIT_CAP = 500
    const existing = await db.collection('questions').where('authorUid', '==', decoded.uid).limit(DEMO_SUBMIT_CAP + 1).get()
    if (existing.size >= DEMO_SUBMIT_CAP) {
      return json(429, {
        error: `This Chromebook has already added ${DEMO_SUBMIT_CAP} demo questions. Paste a larger bank on the owner Question bank page, or use another device.`,
      })
    }
    const now = Date.now()
    const ref = db.collection('questions').doc()
    await ref.set({
      bookId,
      bookTitle,
      authorUid: decoded.uid,
      authorName: name,
      question: prompt,
      answer,
      difficulty,
      mode: 'demo',
      usedInTournament: false,
      createdAt: now,
      updatedAt: now,
    })
    return json(200, { ok: true, id: ref.id })
  } catch {
    return json(401, { error: 'The sign-in could not be verified.' })
  }
}
