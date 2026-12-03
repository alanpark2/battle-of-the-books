import { denverWeekday } from './lib/denverDay.js'
import { getDb } from './lib/firebaseAdmin.js'
import { buildReminder, claimNudge, pickBookForReminder, siteBase } from './lib/reminderCopy.js'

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

export async function handler(event) {
  const params = event.queryStringParameters || {}
  const secret = process.env.REMINDER_API_KEY
  if (!secret || params.key !== secret) return json(401, { error: 'Unauthorized' })

  try {
    const db = getDb()
    const day = denverWeekday()
    const snap = await db
      .collection('approvedTeachers')
      .where('smsOptIn', '==', true)
      .where('reminderDay', '==', day)
      .get()
    const base = siteBase()
    const messages = []
    for (const doc of snap.docs) {
      const teacher = doc.data()
      if (!teacher.phone || !teacher.optOutToken) continue
      const claimed = Array.isArray(teacher.claimedBookIds) ? teacher.claimedBookIds : []
      if (claimed.length === 0) {
        messages.push({ phone: teacher.phone, message: claimNudge({ siteUrl: base, token: teacher.optOutToken }) })
        continue
      }
      const books = []
      for (const bookId of claimed) {
        const bookSnap = await db.collection('books').doc(bookId).get()
        if (!bookSnap.exists) continue
        const book = bookSnap.data()
        books.push({
          id: bookId,
          title: book.title || 'your book',
          questionCount: Number(book.questionCount || 0),
        })
      }
      const chosen = pickBookForReminder(books)
      if (!chosen) {
        messages.push({ phone: teacher.phone, message: claimNudge({ siteUrl: base, token: teacher.optOutToken }) })
        continue
      }
      messages.push({
        phone: teacher.phone,
        message: buildReminder({
          count: chosen.questionCount,
          bookTitle: chosen.title,
          bookId: chosen.id,
          siteUrl: base,
          token: teacher.optOutToken,
        }),
      })
    }
    return json(200, messages)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Reminder lookup failed'
    return json(500, { error: message })
  }
}
