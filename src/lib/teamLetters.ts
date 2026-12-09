/** Letter labels for pre-generated history teams: Team A, Team B, … Team Z, Team AA… */
export function teamLetterName(index: number): string {
  if (index < 0) return 'Team A'
  let n = index
  let label = ''
  while (n >= 0) {
    label = String.fromCharCode(65 + (n % 26)) + label
    n = Math.floor(n / 26) - 1
  }
  return `Team ${label}`
}

export function nextTeamLetterIndex(existingNames: string[]): number {
  const taken = new Set(existingNames.map((name) => name.trim().toLowerCase()))
  for (let index = 0; index < 200; index += 1) {
    const name = teamLetterName(index)
    if (!taken.has(name.toLowerCase())) return index
  }
  return existingNames.length
}
