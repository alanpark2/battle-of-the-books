import { getAuth, getDb } from './lib/firebaseAdmin.js'

const BOOKS = {
  wonder: 'Wonder',
  holes: 'Holes',
  'the-giver': 'The Giver',
  'number-the-stars': 'Number the Stars',
  hatchet: 'Hatchet',
  'lightning-thief': 'The Lightning Thief',
  'sorcerers-stone': "Harry Potter and the Sorcerer's Stone",
  watsons: 'The Watsons Go to Birmingham — 1963',
  esperanza: 'Esperanza Rising',
  'bud-not-buddy': 'Bud, Not Buddy',
  'winn-dixie': 'Because of Winn-Dixie',
  ivan: 'The One and Only Ivan',
  refugee: 'Refugee',
  restart: 'Restart',
  'fish-in-a-tree': 'Fish in a Tree',
  'out-of-my-mind': 'Out of My Mind',
  wrinkle: 'A Wrinkle in Time',
  westing: 'The Westing Game',
  terabithia: 'Bridge to Terabithia',
  'charlottes-web': "Charlotte's Web",
  frindle: 'Frindle',
  narnia: 'The Lion, the Witch and the Wardrobe',
  'general-trivia': 'General Trivia',
}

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
  if (bookId !== 'general-trivia' && !BOOKS[bookId]) return json(400, { error: 'Pick a book from the list.' })

  try {
    const decoded = await getAuth().verifyIdToken(idToken)
    const db = getDb()
    let bookTitle = bookId === 'general-trivia' ? 'General Trivia' : BOOKS[bookId]
    if (bookId !== 'general-trivia') {
      const bookSnap = await db.collection('books').doc(bookId).get()
      const liveTitle = bookSnap.exists ? String(bookSnap.get('title') || '').trim() : ''
      const demoTitle = bookSnap.exists ? String(bookSnap.get('demoTitle') || '').trim() : ''
      if (demoTitle) bookTitle = demoTitle
      else if (liveTitle) bookTitle = liveTitle
    }
    const existing = await db.collection('questions').where('authorUid', '==', decoded.uid).limit(31).get()
    if (existing.size >= 30) return json(429, { error: 'This Chromebook has already added 30 demo questions.' })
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
