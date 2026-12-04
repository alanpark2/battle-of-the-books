import { getAuth, getDb } from './lib/firebaseAdmin.js'
import { describeFirebaseSetupFailure } from './lib/serviceAccount.js'
import { resolveTeacherAccessCode } from './lib/accessCode.js'
import { keysMatch } from './lib/secretKey.js'
import { randomBytes } from 'node:crypto'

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
  if (event.httpMethod !== 'POST') return json(405, { error: 'Use POST.' })
  let expected = ''
  try {
    const snap = await getDb().collection('adminConfig').doc('access').get()
    expected = resolveTeacherAccessCode({
      documentExists: snap.exists,
      storedCode: snap.exists ? snap.get('code') : undefined,
      envCode: process.env.TEACHER_ACCESS_CODE,
    })
  } catch (error) {
    return json(500, {
      error: describeFirebaseSetupFailure(error, process.env.FIREBASE_SERVICE_ACCOUNT),
    })
  }
  if (!expected) {
    return json(500, {
      error: 'TEACHER_ACCESS_CODE is empty on Netlify. Set it for Functions and Production, then redeploy.',
    })
  }

  const header = event.headers.authorization || event.headers.Authorization || ''
  const idToken = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!idToken) return json(401, { error: 'Sign in again, then enter the access code.' })

  let accessCode = ''
  try {
    accessCode = String(JSON.parse(event.body || '{}').accessCode || '')
  } catch {
    return json(400, { error: 'The access code was missing.' })
  }
  if (!keysMatch(accessCode, expected)) return json(403, { error: 'That access code does not match.' })

  try {
    const decoded = await getAuth().verifyIdToken(idToken)
    if (decoded.firebase?.sign_in_provider !== 'google.com') {
      return json(403, { error: 'Use Google sign-in for an adult reader account.' })
    }
    const ref = getDb().collection('approvedTeachers').doc(decoded.uid)
    const existing = await ref.get()
    if (!existing.exists) {
      await ref.set({
        name: decoded.name || 'Adult reader',
        email: decoded.email || '',
        phone: '',
        reminderDay: null,
        smsOptIn: false,
        optOutToken: randomBytes(18).toString('hex'),
        claimedBookIds: [],
        lastSmsSentDate: null,
      })
    }
    return json(200, { ok: true })
  } catch {
    return json(401, { error: 'The sign-in could not be verified.' })
  }
}
