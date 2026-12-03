import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getAuth as getAdminAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { getStorage } from 'firebase-admin/storage'
import { parseServiceAccount } from './serviceAccount.js'

function appOptions() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT
  if (raw) {
    const parsed = parseServiceAccount(raw)
    return { credential: cert(parsed), projectId: parsed.project_id }
  }
  const projectId = process.env.FIREBASE_PROJECT_ID
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n')
  if (!projectId || !clientEmail || !privateKey) {
    throw new Error(
      'Set FIREBASE_SERVICE_ACCOUNT or FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY.',
    )
  }
  return { credential: cert({ projectId, clientEmail, privateKey }), projectId }
}

export function getAdminApp() {
  const existing = getApps()
  if (existing.length) return existing[0]
  return initializeApp(appOptions())
}

export function getDb() {
  getAdminApp()
  return getFirestore()
}

export function getAuth() {
  getAdminApp()
  return getAdminAuth()
}

export function getBucket() {
  const bucketName = process.env.FIREBASE_STORAGE_BUCKET?.trim()
  if (!bucketName) return null
  getAdminApp()
  return getStorage().bucket(bucketName)
}
