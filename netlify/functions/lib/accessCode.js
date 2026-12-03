export const SUPER_ADMIN_EMAIL = 'alan.park@besd.net'

export function isProgramOwner(decoded) {
  const provider = decoded?.firebase?.sign_in_provider
  const email = String(decoded?.email || '').trim().toLowerCase()
  return provider === 'google.com' && email === SUPER_ADMIN_EMAIL
}

export function resolveTeacherAccessCode({ documentExists, storedCode, envCode }) {
  if (!documentExists) return typeof envCode === 'string' ? envCode : ''
  return typeof storedCode === 'string' ? storedCode : ''
}
