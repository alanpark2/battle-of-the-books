import { denverWeekday } from './lib/denverDay.js'
import { getDb } from './lib/firebaseAdmin.js'
import { buildReminder, claimNudge, pickBookForReminder, siteBase } from './lib/reminderCopy.js'
import { keysMatch, readApiKey } from './lib/secretKey.js'
import { denverDateKey, pickReminderRecipients } from './lib/smsOnce.js'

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

function reminderBook(doc) {
  const book = doc.data()
  return {
    id: doc.id,
    title: book.title || 'your book',
    questionCount: Number(book.questionCount || 0),
  }
}

async function booksForTeacher(db, teacherId) {
  const snap = await db.collection('books').get()
  return snap.docs
    .filter((doc) => {
      const book = doc.data()
      const readers = book.readers && typeof book.readers === 'object' ? book.readers : {}
      return book.claimedByUid === teacherId || Boolean(readers[teacherId])
    })
    .map(reminderBook)
}

export async function handler(event) {
  if (event.httpMethod !== 'GET' && event.httpMethod !== 'POST') return json(405, { error: 'Use GET.' })
  const secret = process.env.REMINDER_API_KEY
  if (!secret || !keysMatch(readApiKey(event), secret)) return json(401, { error: 'Unauthorized' })

  try {
    const db = getDb()
    const day = denverWeekday()
    const today = denverDateKey()
    const snap = await db
      .collection('approvedTeachers')
      .where('smsOptIn', '==', true)
      .where('reminderDay', '==', day)
      .get()
    const recipients = pickReminderRecipients(
      snap.docs.map((doc) => ({ id: doc.id, ...doc.data() })),
      today,
    )
    const base = siteBase()
    const messages = []
    for (const teacher of recipients) {
      const books = await booksForTeacher(db, teacher.id)
      const chosen = pickBookForReminder(books)
      const message = chosen
        ? buildReminder({
            count: chosen.questionCount,
            bookTitle: chosen.title,
            bookId: chosen.id,
            siteUrl: base,
            token: teacher.optOutToken,
          })
        : claimNudge({ siteUrl: base, token: teacher.optOutToken })
      const logRef = db.collection('smsLog').doc(`${teacher.phone}_${today}`)
      const claimed = await db.runTransaction(async (tx) => {
        const log = await tx.get(logRef)
        if (log.exists) return false
        tx.set(logRef, { phone: teacher.phone, date: today, teacherId: teacher.id })
        tx.update(db.collection('approvedTeachers').doc(teacher.id), { lastSmsSentDate: today })
        return true
      })
      if (!claimed) continue
      messages.push({ phone: teacher.phone, message })
    }
    return json(200, messages)
  } catch {
    return json(500, { error: 'Reminder lookup failed' })
  }
}
