import { LayoutGroup, motion } from 'framer-motion'
import { groupRounds } from '../lib/bracket.ts'
import type { BracketName, Match, Team } from '../types.ts'

function nameOf(teams: Team[], id: string | null) {
  if (!id) return 'Open slot'
  return teams.find((team) => team.id === id)?.name ?? 'Team'
}

function Slot({
  match,
  teamId,
  side,
  teams,
  dark,
}: {
  match: Match
  teamId: string | null
  side: 'A' | 'B'
  teams: Team[]
  dark: boolean
}) {
  const winner = match.winnerId && match.winnerId === teamId
  const live = match.status !== 'completed' && Boolean(teamId)
  const label = teamId ? nameOf(teams, teamId) : side === 'A' ? 'Waiting' : 'Waiting'
  const className = `truncate rounded-full px-3 py-1.5 text-sm font-semibold ${
    winner
      ? dark
        ? 'bg-white text-[#56007f]'
        : 'bg-[#56007f] text-white'
      : dark
        ? 'bg-white/10 text-paper'
        : 'bg-ink text-paper'
  } ${!teamId ? 'opacity-40' : ''}`
  if (live && teamId) {
    return (
      <motion.div layoutId={`pill-${match.mode}-${teamId}`} className={className}>
        {label}
      </motion.div>
    )
  }
  return <div className={className}>{label}</div>
}

function Card({ match, teams, highlightId, dark }: { match: Match; teams: Team[]; highlightId?: string | null; dark: boolean }) {
  const live = match.id === highlightId
  return (
    <article
      className={`w-56 rounded-2xl border p-3 ${
        dark ? 'border-white/10 bg-white/5 text-paper' : 'border-ink/10 bg-white text-ink'
      } ${live ? (dark ? 'ring-2 ring-white' : 'ring-2 ring-[#56007f]') : ''}`}
    >
      <p className="mb-2 flex items-center justify-between text-[11px] uppercase tracking-[0.16em] opacity-70">
        <span>{match.label}</span>
        {match.isBye ? <span>Bye</span> : match.status === 'active' ? <span>Live</span> : null}
      </p>
      <div className="space-y-1.5">
        <Slot match={match} teamId={match.teamAId} side="A" teams={teams} dark={dark} />
        <Slot match={match} teamId={match.teamBId} side="B" teams={teams} dark={dark} />
      </div>
      {match.status === 'completed' && !match.isBye ? (
        <p className="mt-2 text-xs opacity-70">
          {Math.round(match.scoreA)} – {Math.round(match.scoreB)}
        </p>
      ) : null}
    </article>
  )
}

function Columns({
  title,
  matches,
  teams,
  highlightId,
  dark,
  bracket,
}: {
  title: string
  matches: Match[]
  teams: Team[]
  highlightId?: string | null
  dark: boolean
  bracket: BracketName
}) {
  const rounds = groupRounds(matches, bracket).map((round) => ({
    ...round,
    matches: round.matches.filter((match) => match.kind !== 'bracket-reset' || match.teamAId || match.teamBId),
  }))
  if (rounds.every((round) => round.matches.length === 0)) return null
  return (
    <section className="space-y-3">
      <h3 className={`font-display text-2xl ${dark ? 'text-gold-2' : 'text-ink'}`}>{title}</h3>
      <div className="flex gap-4 overflow-x-auto pb-2">
        {rounds.map((round) => (
          <div key={`${bracket}-${round.round}`} className="flex min-w-56 flex-col justify-around gap-3">
            {round.matches.map((match) => (
              <Card key={match.id} match={match} teams={teams} highlightId={highlightId} dark={dark} />
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}

export function BracketBoard({
  matches,
  teams,
  highlightId,
  dark = false,
}: {
  matches: Match[]
  teams: Team[]
  highlightId?: string | null
  dark?: boolean
}) {
  const champion = teams.find((team) => team.isChampion)
  if (matches.length === 0) {
    return (
      <div className={`rounded-3xl border border-dashed p-8 ${dark ? 'border-white/20 text-paper' : 'border-ink/20'}`}>
        <p className="font-display text-3xl">The bracket is still a blank page.</p>
        <p className="mt-2 max-w-lg text-sm opacity-80">
          {teams.length >= 2
            ? `${teams.length} teams are registered. Generate the bracket on the host console. Losers drop into the Redemption Bracket instead of going home after one loss.`
            : 'Register at least two teams, then generate the double-elimination bracket. Losers drop into the Redemption Bracket instead of going home after one loss.'}
        </p>
      </div>
    )
  }
  return (
    <LayoutGroup>
      <div>
        {champion ? (
          <p className={`mb-4 font-display text-3xl ${dark ? 'text-gold' : 'text-ink'}`}>Champion: {champion.name}</p>
        ) : null}
        <div className="space-y-8">
          <Columns title="Winners bracket" bracket="winners" matches={matches} teams={teams} highlightId={highlightId} dark={dark} />
          <Columns title="Redemption bracket" bracket="redemption" matches={matches} teams={teams} highlightId={highlightId} dark={dark} />
          <Columns title="Finals" bracket="finals" matches={matches} teams={teams} highlightId={highlightId} dark={dark} />
        </div>
      </div>
    </LayoutGroup>
  )
}
