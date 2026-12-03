import { getDb } from './lib/firebaseAdmin.js'
import { phonesMatch } from './lib/phone.js'

function json(statusCode, body) {
  return {
    statusCode,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
      'access-control-allow-origin': '*',
    },
    body: JSON.stringify(body),
  }
}

async function readPhone(event) {
  const params = event.queryStringParameters || {}
  if (params.phone) return params.phone
  if (!event.body) return ''
  try {
    const parsed = JSON.parse(event.body)
    return parsed.phone || ''
  } catch {
    return event.body
  }
}

export async function handler(event) {
  if (event.httpMethod === 'OPTIONS') return json(204, {})
  const params = event.queryStringParameters || {}
  try {
    const db = getDb()
    if (params.t) {
      const snap = await db.collection('approvedTeachers').where('optOutToken', '==', params.t).limit(5).get()
      if (snap.empty) return json(404, { ok: false, error: 'Unknown opt-out link' })
      const batch = db.batch()
      snap.docs.forEach((doc) => batch.update(doc.ref, { smsOptIn: false }))
      await batch.commit()
      return json(200, { ok: true, updated: snap.size })
    }

    const secret = process.env.REMINDER_API_KEY
    if (!secret || params.key !== secret) return json(401, { error: 'Unauthorized' })
    const phone = await readPhone(event)
    if (!phone) return json(400, { error: 'Missing phone' })
    const snap = await db.collection('approvedTeachers').where('smsOptIn', '==', true).get()
    const matches = snap.docs.filter((doc) => phonesMatch(doc.data().phone, phone))
    if (matches.length === 0) return json(200, { ok: true, updated: 0 })
    const batch = db.batch()
    matches.forEach((doc) => batch.update(doc.ref, { smsOptIn: false }))
    await batch.commit()
    return json(200, { ok: true, updated: matches.length })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Opt-out failed'
    return json(500, { error: message })
  }
}
