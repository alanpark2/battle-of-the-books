import { getDb } from './lib/firebaseAdmin.js'
import { phonesMatch } from './lib/phone.js'
import { keysMatch, readApiKey } from './lib/secretKey.js'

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

function readPhone(event) {
  const params = event.queryStringParameters || {}
  if (params.phone) return String(params.phone)
  if (!event.body) return ''
  try {
    const parsed = JSON.parse(event.body)
    return String(parsed.phone || '')
  } catch {
    return ''
  }
}

export async function handler(event) {
  if (event.httpMethod !== 'GET' && event.httpMethod !== 'POST') return json(405, { error: 'Use POST.' })
  const secret = process.env.REMINDER_API_KEY
  if (!secret || !keysMatch(readApiKey(event), secret)) return json(401, { error: 'Unauthorized' })
  const phone = readPhone(event)
  if (!phone || phone.length > 20) return json(400, { error: 'Missing phone' })

  try {
    const db = getDb()
    const snap = await db.collection('approvedTeachers').where('smsOptIn', '==', true).get()
    const matches = snap.docs.filter((doc) => phonesMatch(doc.data().phone, phone))
    if (matches.length === 0) return json(200, { ok: true, updated: 0 })
    const batch = db.batch()
    matches.forEach((doc) => batch.update(doc.ref, { smsOptIn: false }))
    await batch.commit()
    return json(200, { ok: true, updated: matches.length })
  } catch {
    return json(500, { error: 'Opt-out failed' })
  }
}
