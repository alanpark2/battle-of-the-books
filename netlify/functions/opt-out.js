import { getDb } from './lib/firebaseAdmin.js'

function allowedOrigin() {
  return (process.env.URL || process.env.SITE_URL || '').replace(/\/$/, '')
}

function headers() {
  const origin = allowedOrigin()
  return {
    'content-type': 'application/json',
    'cache-control': 'no-store',
    'vary': 'Origin',
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
  }
}

function json(statusCode, body) {
  return { statusCode, headers: headers(), body: JSON.stringify(body) }
}

function originAllowed(event) {
  const allowed = allowedOrigin()
  if (!allowed) return false
  const origin = event.headers.origin || event.headers.Origin || ''
  if (!origin) return false
  return origin.replace(/\/$/, '') === allowed
}

export async function handler(event) {
  if (!originAllowed(event)) return json(403, { ok: false, error: 'This opt-out page is not on the school site.' })
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: headers(), body: '' }
  if (event.httpMethod !== 'POST') return json(405, { ok: false, error: 'Use POST.' })

  let token = ''
  try {
    token = String(JSON.parse(event.body || '{}').token || '')
  } catch {
    return json(400, { ok: false, error: 'The opt-out token was missing.' })
  }
  if (!/^[a-f0-9]{20,64}$/i.test(token)) return json(400, { ok: false, error: 'That opt-out link is not valid.' })

  try {
    const snap = await getDb().collection('approvedTeachers').where('optOutToken', '==', token).limit(5).get()
    if (snap.empty) return json(404, { ok: false, error: 'Unknown opt-out link' })
    const batch = getDb().batch()
    snap.docs.forEach((doc) => batch.update(doc.ref, { smsOptIn: false }))
    await batch.commit()
    return json(200, { ok: true, updated: snap.size })
  } catch {
    return json(500, { ok: false, error: 'The opt-out service could not update the reminder setting.' })
  }
}
