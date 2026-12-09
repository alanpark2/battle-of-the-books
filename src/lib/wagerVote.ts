/** Majority wager percent for a team. Ties break toward the median vote. */
export function majorityPercent(votes: Record<string, number> | null | undefined): number | null {
  const values = Object.values(votes ?? {})
    .map((value) => Math.max(0, Math.min(50, Math.round(Number(value) || 0))))
    .filter((value) => Number.isFinite(value))
  if (!values.length) return null
  const counts = new Map<number, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  let best = values[0]
  let bestCount = 0
  for (const [value, count] of counts.entries()) {
    if (count > bestCount || (count === bestCount && value > best)) {
      best = value
      bestCount = count
    }
  }
  return best
}

export type WagerSubmission = {
  playerId: string
  playerName: string
  text: string
  at: number
}

/** Upsert one player's submission while preserving first-received order. */
export function upsertSubmission(
  list: WagerSubmission[],
  entry: WagerSubmission,
): WagerSubmission[] {
  const existing = list.find((item) => item.playerId === entry.playerId)
  if (!existing) return [...list, entry].sort((a, b) => a.at - b.at || a.playerName.localeCompare(b.playerName))
  return list
    .map((item) => (item.playerId === entry.playerId ? { ...item, text: entry.text, playerName: entry.playerName } : item))
    .sort((a, b) => a.at - b.at || a.playerName.localeCompare(b.playerName))
}

export type RankedWagerSubmission = WagerSubmission & {
  team: string
  side: 'A' | 'B'
  rank: number
}

/** Merge both teams' submissions into one arrival-order list for the host. */
export function rankSubmissionsByArrival(
  sideA: WagerSubmission[],
  sideB: WagerSubmission[],
  teamA: string,
  teamB: string,
): RankedWagerSubmission[] {
  const merged = [
    ...sideA.map((entry) => ({ ...entry, team: teamA, side: 'A' as const })),
    ...sideB.map((entry) => ({ ...entry, team: teamB, side: 'B' as const })),
  ].sort(
    (a, b) =>
      a.at - b.at ||
      a.playerName.localeCompare(b.playerName) ||
      a.side.localeCompare(b.side),
  )
  return merged.map((entry, index) => ({ ...entry, rank: index + 1 }))
}
