import { createHash, timingSafeEqual } from 'node:crypto'

export function readApiKey(event) {
  const headers = event.headers || {}
  return headers['x-api-key'] || headers['X-Api-Key'] || ''
}

export function keysMatch(input, expected) {
  if (!expected || input == null || input === '') return false
  const left = createHash('sha256').update(String(input)).digest()
  const right = createHash('sha256').update(String(expected)).digest()
  return timingSafeEqual(left, right)
}
