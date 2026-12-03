export function last10(input: string) {
  const digits = input.replace(/\D/g, '')
  if (digits.length < 10) return null
  return digits.slice(-10)
}

export function makeToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(18))
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}
