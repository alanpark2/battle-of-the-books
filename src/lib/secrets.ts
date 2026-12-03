export interface HostSecrets {
  usedIds: string[]
  crib: string
  relayAnswer?: string
  bossKeys?: Record<string, number>
  sabotageKeys?: Record<string, number>
  graded: string[]
  wager?: {
    prompt: string
    answer: string
    percentA: number | null
    percentB: number | null
  }
}

const empty = (): HostSecrets => ({ usedIds: [], crib: '', graded: [] })

export function loadSecrets(matchId: string): HostSecrets {
  try {
    const raw = sessionStorage.getItem(`botb-secrets-${matchId}`)
    if (!raw) return empty()
    const parsed = JSON.parse(raw) as HostSecrets
    return { ...empty(), ...parsed, usedIds: parsed.usedIds ?? [], graded: parsed.graded ?? [] }
  } catch {
    return empty()
  }
}

export function saveSecrets(matchId: string, secrets: HostSecrets) {
  sessionStorage.setItem(`botb-secrets-${matchId}`, JSON.stringify(secrets))
}
