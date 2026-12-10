import { emptyPhase } from './phase.ts'
import type {
  BracketName,
  Match,
  MatchKind,
  Mode,
  Slot,
  Team,
} from '../types.ts'

export interface Standing {
  id: string
  wins: number
  losses: number
  bracketStatus: Team['bracketStatus']
  isChampion: boolean
}

export function nextPowerOfTwo(n: number): number {
  let size = 1
  while (size < n) size *= 2
  return size
}

/** Ready to open: both sides filled, not a bye, still pending. */
export function isPlayableMatch(match: Pick<Match, 'status' | 'teamAId' | 'teamBId' | 'isBye'>): boolean {
  return match.status === 'pending' && Boolean(match.teamAId && match.teamBId) && !match.isBye
}

export function bracketSeedPositions(size: number): number[] {
  let seeds = [1, 2]
  while (seeds.length < size) {
    const next: number[] = []
    const sum = seeds.length * 2 + 1
    for (const seed of seeds) next.push(seed, sum - seed)
    seeds = next
  }
  return seeds
}

function blankMatch(input: {
  id: string
  mode: Mode
  bracket: BracketName
  kind: MatchKind
  roundNumber: number
  matchIndex: number
  label: string
  teamAId?: string | null
  teamBId?: string | null
}): Match {
  return {
    id: input.id,
    mode: input.mode,
    bracket: input.bracket,
    kind: input.kind,
    roundNumber: input.roundNumber,
    matchIndex: input.matchIndex,
    label: input.label,
    nextWinMatchId: null,
    nextLossMatchId: null,
    winSlot: null,
    lossSlot: null,
    roomCode: null,
    teamAId: input.teamAId ?? null,
    teamBId: input.teamBId ?? null,
    teamAName: null,
    teamBName: null,
    scoreA: 0,
    scoreB: 0,
    streakA: 0,
    streakB: 0,
    status: 'pending',
    currentAct: 1,
    phaseState: emptyPhase(),
    connectedPlayers: {},
    winnerId: null,
    loserId: null,
    isBye: false,
  }
}

function byId(matches: Match[], id: string): Match {
  const match = matches.find((item) => item.id === id)
  if (!match) throw new Error(`Missing match ${id}`)
  return match
}

function place(matches: Match[], matchId: string | null, slot: Slot | null, teamId: string | null) {
  if (!matchId || !slot || !teamId) return
  const match = matches.find((item) => item.id === matchId)
  if (!match || match.status === 'completed') return
  if (slot === 'A') match.teamAId = teamId
  else match.teamBId = teamId
}

export function resolveByes(matches: Match[]): Match[] {
  let guard = 0
  let changed = true
  while (changed && guard < matches.length * 3) {
    changed = false
    guard += 1
    for (const match of matches) {
      if (match.status === 'completed') continue
      const feeders = matches.filter(
        (item) => item.nextWinMatchId === match.id || item.nextLossMatchId === match.id,
      )
      const pending = feeders.some((item) => item.status !== 'completed')
      if (pending) continue
      const hasA = Boolean(match.teamAId)
      const hasB = Boolean(match.teamBId)
      if (hasA && hasB) continue
      if (!hasA && !hasB) {
        if (feeders.length === 0) continue
        match.status = 'completed'
        match.isBye = true
        match.winnerId = null
        match.loserId = null
        changed = true
        continue
      }
      const winnerId = match.teamAId ?? match.teamBId
      match.status = 'completed'
      match.isBye = true
      match.winnerId = winnerId
      match.loserId = null
      place(matches, match.nextWinMatchId, match.winSlot, winnerId)
      changed = true
    }
  }
  return matches
}

export function generateDoubleElim(teams: Team[], mode: Mode): Match[] {
  if (teams.length < 2) throw new Error('Register at least two teams first.')
  const ordered = [...teams].sort((a, b) => a.seed - b.seed || a.name.localeCompare(b.name))
  if (ordered.length === 2) {
    return [
      blankMatch({
        id: `${mode}-championship`,
        mode,
        bracket: 'finals',
        kind: 'championship',
        roundNumber: 1,
        matchIndex: 0,
        label: 'Championship',
        teamAId: ordered[0].id,
        teamBId: ordered[1].id,
      }),
    ]
  }

  const size = nextPowerOfTwo(ordered.length)
  const rounds = Math.log2(size)
  const slots: (string | null)[] = Array.from({ length: size }, () => null)
  bracketSeedPositions(size).forEach((seed, index) => {
    if (seed <= ordered.length) slots[index] = ordered[seed - 1].id
  })

  const matches: Match[] = []
  const winners: string[][] = []
  for (let round = 0; round < rounds; round += 1) {
    const count = size / 2 ** (round + 1)
    const ids: string[] = []
    for (let index = 0; index < count; index += 1) {
      const id = `${mode}-wb-r${round + 1}-m${index}`
      ids.push(id)
      matches.push(
        blankMatch({
          id,
          mode,
          bracket: 'winners',
          kind: 'standard',
          roundNumber: round + 1,
          matchIndex: index,
          label: round === rounds - 1 ? 'Winners Final' : `Winners Round ${round + 1}`,
          teamAId: round === 0 ? slots[index * 2] : null,
          teamBId: round === 0 ? slots[index * 2 + 1] : null,
        }),
      )
    }
    winners.push(ids)
  }

  for (let round = 0; round < winners.length - 1; round += 1) {
    winners[round].forEach((id, index) => {
      const match = byId(matches, id)
      match.nextWinMatchId = winners[round + 1][Math.floor(index / 2)]
      match.winSlot = index % 2 === 0 ? 'A' : 'B'
    })
  }

  const redemption: string[][] = []
  const addRedemption = (count: number, label: string) => {
    const roundNumber = redemption.length + 1
    const ids: string[] = []
    for (let index = 0; index < count; index += 1) {
      const id = `${mode}-lb-r${roundNumber}-m${index}`
      ids.push(id)
      matches.push(
        blankMatch({
          id,
          mode,
          bracket: 'redemption',
          kind: 'standard',
          roundNumber,
          matchIndex: index,
          label,
        }),
      )
    }
    redemption.push(ids)
    return ids
  }

  const first = addRedemption(winners[0].length / 2, 'Redemption Round 1')
  winners[0].forEach((id, index) => {
    const match = byId(matches, id)
    match.nextLossMatchId = first[Math.floor(index / 2)]
    match.lossSlot = index % 2 === 0 ? 'A' : 'B'
  })

  let previous = first
  for (let round = 1; round < winners.length; round += 1) {
    const dropping = winners[round]
    const last = round === winners.length - 1
    const drop = addRedemption(
      dropping.length,
      last ? 'Redemption Final' : `Redemption Round ${redemption.length + 1}`,
    )
    previous.forEach((id, index) => {
      const match = byId(matches, id)
      match.nextWinMatchId = drop[index]
      match.winSlot = 'A'
    })
    dropping.forEach((id, index) => {
      const match = byId(matches, id)
      match.nextLossMatchId = drop[index]
      match.lossSlot = 'B'
    })
    if (!last) {
      const consol = addRedemption(drop.length / 2, `Redemption Round ${redemption.length + 1}`)
      drop.forEach((id, index) => {
        const match = byId(matches, id)
        match.nextWinMatchId = consol[Math.floor(index / 2)]
        match.winSlot = index % 2 === 0 ? 'A' : 'B'
      })
      previous = consol
    } else {
      previous = drop
    }
  }

  const grandId = `${mode}-grand-final`
  matches.push(
    blankMatch({
      id: grandId,
      mode,
      bracket: 'finals',
      kind: 'grand-final',
      roundNumber: 1,
      matchIndex: 0,
      label: 'Grand Final',
    }),
  )
  const winnersFinal = byId(matches, winners[winners.length - 1][0])
  winnersFinal.nextWinMatchId = grandId
  winnersFinal.winSlot = 'A'
  const redemptionFinal = byId(matches, previous[0])
  redemptionFinal.nextWinMatchId = grandId
  redemptionFinal.winSlot = 'B'

  matches.push(
    blankMatch({
      id: `${mode}-bracket-reset`,
      mode,
      bracket: 'finals',
      kind: 'bracket-reset',
      roundNumber: 2,
      matchIndex: 1,
      label: 'Bracket Reset',
    }),
  )

  return resolveByes(matches)
}

function bump(
  standings: Standing[],
  id: string | null,
  kind: 'win' | 'loss' | 'crown' | 'eliminate',
) {
  if (!id) return
  const team = standings.find((item) => item.id === id)
  if (!team) return
  if (kind === 'win' || kind === 'crown') team.wins += 1
  if (kind === 'loss' || kind === 'eliminate') team.losses += 1
  if (kind === 'crown') team.isChampion = true
  if (kind === 'eliminate') {
    team.isChampion = false
    team.bracketStatus = 'eliminated'
    return
  }
  team.bracketStatus = team.losses >= 2 ? 'eliminated' : team.losses === 1 ? 'redemption' : 'winners'
  if (team.bracketStatus === 'eliminated') team.isChampion = false
}

export function applyMatchResult(
  matches: Match[],
  standings: Standing[],
  matchId: string,
  winnerId: string,
): { matches: Match[]; standings: Standing[] } {
  const nextMatches = structuredClone(matches)
  const nextStandings = structuredClone(standings)
  const match = nextMatches.find((item) => item.id === matchId)
  if (!match) throw new Error('That match is no longer on the bracket.')
  if (match.winnerId) return { matches: nextMatches, standings: nextStandings }
  if (winnerId !== match.teamAId && winnerId !== match.teamBId) {
    throw new Error('The winner has to be one of the two teams.')
  }

  const loserId = winnerId === match.teamAId ? match.teamBId : match.teamAId
  match.status = 'completed'
  match.isBye = false
  match.winnerId = winnerId
  match.loserId = loserId

  if (match.kind === 'grand-final' && winnerId === match.teamBId) {
    bump(nextStandings, winnerId, 'win')
    bump(nextStandings, loserId, 'loss')
    const reset = nextMatches.find((item) => item.kind === 'bracket-reset' && item.mode === match.mode)
    if (reset) {
      reset.status = 'pending'
      reset.teamAId = match.teamAId
      reset.teamBId = winnerId
      reset.winnerId = null
      reset.loserId = null
      reset.isBye = false
    }
  } else if (match.kind === 'grand-final' || match.kind === 'bracket-reset' || match.kind === 'championship') {
    bump(nextStandings, winnerId, 'crown')
    bump(nextStandings, loserId, 'eliminate')
  } else {
    bump(nextStandings, winnerId, 'win')
    bump(nextStandings, loserId, 'loss')
    place(nextMatches, match.nextWinMatchId, match.winSlot, winnerId)
    place(nextMatches, match.nextLossMatchId, match.lossSlot, loserId)
  }

  resolveByes(nextMatches)
  return { matches: nextMatches, standings: nextStandings }
}

export function groupRounds(matches: Match[], bracket: BracketName) {
  const rows = matches
    .filter((match) => match.bracket === bracket)
    .sort((a, b) => a.roundNumber - b.roundNumber || a.matchIndex - b.matchIndex)
  const grouped = new Map<number, Match[]>()
  for (const match of rows) {
    const list = grouped.get(match.roundNumber) ?? []
    list.push(match)
    grouped.set(match.roundNumber, list)
  }
  return [...grouped.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([round, roundMatches]) => ({ round, matches: roundMatches }))
}

export function standingsFromTeams(teams: Team[]): Standing[] {
  return teams.map((team) => ({
    id: team.id,
    wins: team.wins,
    losses: team.losses,
    bracketStatus: team.bracketStatus,
    isChampion: team.isChampion,
  }))
}
