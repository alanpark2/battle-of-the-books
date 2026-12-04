import { randomBytes } from 'node:crypto'
import { parseAdultApproval } from '../../src/lib/adultApproval.ts'
import { getAuth, getDb } from './lib/firebaseAdmin.js'
import { describeFirebaseSetupFailure } from './lib/serviceAccount.js'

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

function setupError(error) {
  return json(500, {
    error: describeFirebaseSetupFailure(error, process.env.FIREBASE_SERVICE_ACCOUNT),
  })
}

function isSetupFailure(error) {
  const message = String(error?.message || '')
  return /FIREBASE_|service account|private key|PEM|Unexpected token/i.test(message)
}

export async function handler(event) {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Use POST.' })

  let body
  try {
    body = JSON.parse(event.body || '{}')
  } catch {
    return json(400, { error: 'The confirmation could not be read.' })
  }

  const header = event.headers?.authorization || event.headers?.Authorization || ''
  const idToken = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!idToken) return json(401, { error: 'Sign in again, then submit the form.' })

  let decoded
  try {
    decoded = await getAuth().verifyIdToken(idToken)
  } catch (error) {
    if (isSetupFailure(error)) return setupError(error)
    return json(401, { error: 'The sign-in could not be verified.' })
  }

  if (decoded.firebase?.sign_in_provider !== 'google.com') {
    return json(403, { error: 'Use Google sign-in for an adult reader account.' })
  }

  try {
    const ref = getDb().collection('approvedTeachers').doc(decoded.uid)
    const existing = await ref.get()
    if (existing.exists) return json(200, { ok: true })

    const approval = parseAdultApproval(body)
    if ('error' in approval) return json(400, { error: approval.error })

    try {
      await ref.create({
        name: approval.name,
        email: typeof decoded.email === 'string' ? decoded.email.trim() : '',
        role: approval.role,
        pledgeAccepted: true,
        pledgeAcceptedAt: Date.now(),
        phone: '',
        reminderDay: null,
        smsOptIn: false,
        optOutToken: randomBytes(18).toString('hex'),
        claimedBookIds: [],
        lastSmsSentDate: null,
      })
    } catch (error) {
      const code = error?.code
      if (code === 6 || code === 'already-exists' || code === 'ALREADY_EXISTS') {
        return json(200, { ok: true })
      }
      throw error
    }
    return json(200, { ok: true })
  } catch (error) {
    return setupError(error)
  }
}
