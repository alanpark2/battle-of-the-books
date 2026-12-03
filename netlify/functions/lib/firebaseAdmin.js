import admin from 'firebase-admin'

export function getAdminApp() {
  if (admin.apps.length) return admin.app()
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT
  if (raw) {
    const parsed = JSON.parse(raw)
    if (parsed.private_key) parsed.private_key = parsed.private_key.replace(/\\n/g, '\n')
    return admin.initializeApp({ credential: admin.credential.cert(parsed) })
  }
  const projectId = process.env.FIREBASE_PROJECT_ID
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n')
  if (!projectId || !clientEmail || !privateKey) {
    throw new Error('Set FIREBASE_SERVICE_ACCOUNT or FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY.')
  }
  return admin.initializeApp({
    credential: admin.credential.cert({ projectId, clientEmail, privateKey }),
  })
}

export function getDb() {
  getAdminApp()
  return admin.firestore()
}

export function getAuth() {
  getAdminApp()
  return admin.auth()
}

export function getBucket() {
  const bucketName = process.env.FIREBASE_STORAGE_BUCKET?.trim()
  if (!bucketName) return null
  getAdminApp()
  return admin.storage().bucket(bucketName)
}
