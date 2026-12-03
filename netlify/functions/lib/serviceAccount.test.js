import { describe, expect, it } from 'vitest'
import { describeFirebaseSetupFailure, parseServiceAccount } from './serviceAccount.js'

const sample = {
  type: 'service_account',
  project_id: 'battle-of-the-books-33a7c',
  private_key: '-----BEGIN PRIVATE KEY-----\\nline\\n-----END PRIVATE KEY-----\\n',
  client_email: 'firebase-adminsdk@battle-of-the-books-33a7c.iam.gserviceaccount.com',
}

describe('parseServiceAccount', () => {
  it('reads a normal service-account file', () => {
    const parsed = parseServiceAccount(JSON.stringify(sample))
    expect(parsed.client_email).toBe(sample.client_email)
    expect(parsed.private_key).toContain('\nline\n')
  })

  it('accepts a value wrapped in extra quotes', () => {
    const parsed = parseServiceAccount(JSON.stringify(JSON.stringify(sample)))
    expect(parsed.project_id).toBe(sample.project_id)
  })

  it('says when the function cannot see the variable', () => {
    expect(describeFirebaseSetupFailure(new Error('missing'), undefined)).toMatch(/cannot see/)
  })

  it('rejects a file that is missing the private key', () => {
    expect(() => parseServiceAccount(JSON.stringify({ client_email: 'a@b.c' }))).toThrow(/incomplete/)
  })
})
