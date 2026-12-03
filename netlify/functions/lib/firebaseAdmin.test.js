import { generateKeyPairSync } from 'node:crypto'
import { afterEach, describe, expect, it } from 'vitest'
import { deleteApp, getApps } from 'firebase-admin/app'
import { getAdminApp, getBucket } from './firebaseAdmin.js'

const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
})

function accountJson() {
  return JSON.stringify({
    type: 'service_account',
    project_id: 'battle-of-the-books-33a7c',
    private_key: privateKey,
    client_email: 'firebase-adminsdk@battle-of-the-books-33a7c.iam.gserviceaccount.com',
  })
}

afterEach(async () => {
  await Promise.all(getApps().map((app) => deleteApp(app)))
  delete process.env.FIREBASE_SERVICE_ACCOUNT
  delete process.env.FIREBASE_PROJECT_ID
  delete process.env.FIREBASE_CLIENT_EMAIL
  delete process.env.FIREBASE_PRIVATE_KEY
  delete process.env.FIREBASE_STORAGE_BUCKET
})

describe('getAdminApp', () => {
  it('names the missing setting instead of crashing on the admin namespace', () => {
    expect(() => getAdminApp()).toThrow(/FIREBASE_SERVICE_ACCOUNT/)
  })

  it('opens the app from the service-account JSON', () => {
    process.env.FIREBASE_SERVICE_ACCOUNT = accountJson()
    const app = getAdminApp()
    expect(app.options.projectId).toBe('battle-of-the-books-33a7c')
    expect(getApps()).toHaveLength(1)
  })

  it('opens the app from the three separate settings', () => {
    process.env.FIREBASE_PROJECT_ID = 'battle-of-the-books-33a7c'
    process.env.FIREBASE_CLIENT_EMAIL = 'firebase-adminsdk@battle-of-the-books-33a7c.iam.gserviceaccount.com'
    process.env.FIREBASE_PRIVATE_KEY = privateKey.replace(/\n/g, '\\n')
    expect(getAdminApp().options.projectId).toBe('battle-of-the-books-33a7c')
  })

  it('returns no bucket until a storage bucket is set', () => {
    process.env.FIREBASE_SERVICE_ACCOUNT = accountJson()
    expect(getBucket()).toBeNull()
  })
})
