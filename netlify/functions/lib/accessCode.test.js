import { describe, expect, it } from 'vitest'
import { isProgramOwner, resolveTeacherAccessCode, SUPER_ADMIN_EMAIL } from './accessCode.js'

describe('program owner and access code', () => {
  it('accepts only the owner Google account, ignoring email case', () => {
    expect(isProgramOwner({ email: 'Alan.Park@BESD.net', firebase: { sign_in_provider: 'google.com' } })).toBe(true)
    expect(isProgramOwner({ email: SUPER_ADMIN_EMAIL, firebase: { sign_in_provider: 'password' } })).toBe(false)
    expect(isProgramOwner({ email: 'other@besd.net', firebase: { sign_in_provider: 'google.com' } })).toBe(false)
    expect(isProgramOwner(null)).toBe(false)
  })

  it('uses the Firestore code when the document exists and the env code only as a fallback', () => {
    expect(resolveTeacherAccessCode({ documentExists: true, storedCode: 'shelf-key', envCode: 'old' })).toBe('shelf-key')
    expect(resolveTeacherAccessCode({ documentExists: true, storedCode: '', envCode: 'old' })).toBe('')
    expect(resolveTeacherAccessCode({ documentExists: false, storedCode: undefined, envCode: 'old' })).toBe('old')
    expect(resolveTeacherAccessCode({ documentExists: false, storedCode: undefined, envCode: undefined })).toBe('')
  })
})
