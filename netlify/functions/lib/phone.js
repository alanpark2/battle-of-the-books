export function last10(input) {
  const digits = String(input ?? '').replace(/\D/g, '')
  if (digits.length < 10) return null
  return digits.slice(-10)
}

export function phonesMatch(a, b) {
  const left = last10(a)
  const right = last10(b)
  return Boolean(left && right && left === right)
}
