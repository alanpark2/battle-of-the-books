import { useMemo } from 'react'
import { LayoutGroup, motion } from 'framer-motion'
import { groupRounds, isPlayableMatch } from '../lib/bracket.ts'
import type { BracketName, Match, Team } from '../types.ts'

function nameOf(teams: Team[], id: string | null) {
  if (!id) return 'Open slot'
  return teams.find((team) => team.id === id)?.name ?? 'Team'
}

function Slot({
  match,
  teamId,
  teams,
  dark,
  upNext,
}: {
  match: Match
  teamId: string | null
  teams: Team[]
  dark: boolean
  upNext: boolean
}) {
  const winner = Boolean(match.winnerId && match.winnerId === teamId && !match.isBye)
  const byeAdvance = Boolean(match.isBye && match.winnerId && match.winnerId === teamId)
  const live = match.status !== 'completed' && Boolean(teamId)
  const label = teamId ? nameOf(teams, teamId) : 'Waiting'

  let className: string
  if (!teamId) {
    className = dark
      ? 'truncate rounded-md border border-dashed border-white/20 px-3 py-1.5 text-sm font-semibold text-white/35'
      : 'truncate rounded-full px-3 py-1.5 text-sm font-semibold bg-ink/20 text-paper opacity-40'
  } else if (winner) {
    // Real match winners: gold outline, high contrast.
    className = dark
      ? 'truncate rounded-md border-2 border-[#ffd24a] bg-[#1a1408] px-3 py-1.5 text-sm font-extrabold text-[#ffe9a3] shadow-[0_0_0_1px_rgba(255,210,74,0.35)]'
      : 'truncate rounded-full px-3 py-1.5 text-sm font-semibold bg-[#56007f] text-white'
  } else if (byeAdvance) {
    // Bye advances stay quiet so they don't steal focus from up-next.
    className = dark
      ? 'truncate rounded-md border border-white/15 bg-white/5 px-3 py-1.5 text-sm font-medium text-white/55'
      : 'truncate rounded-full px-3 py-1.5 text-sm font-semibold bg-ink/40 text-paper'
  } else if (upNext) {
    className = dark
      ? 'truncate rounded-md border-2 border-white bg-[#0ea5e9]/20 px-3 py-1.5 text-sm font-extrabold text-white'
      : 'truncate rounded-full px-3 py-1.5 text-sm font-semibold bg-ink text-paper'
  } else {
    className = dark
      ? 'truncate rounded-md border border-white/20 bg-white/10 px-3 py-1.5 text-sm font-semibold text-white/85'
      : 'truncate rounded-full px-3 py-1.5 text-sm font-semibold bg-ink text-paper'
  }

  if (live && teamId) {
    return (
      <motion.div layoutId={`pill-${match.mode}-${teamId}`} className={className}>
        {label}
      </motion.div>
    )
  }
  return <div className={className}>{label}</div>
}

function Card({
  match,
  teams,
  highlightId,
  upNextIds,
  dark,
}: {
  match: Match
  teams: Team[]
  highlightId?: string | null
  upNextIds: Set<string>
  dark: boolean
}) {
  // Only a currently running match is "Live" — don't keep the ring after it completes
  // just because session.activeMatchId is still pointing at it.
  const live = match.status === 'active' && (!highlightId || match.id === highlightId)
  const upNext = !live && upNextIds.has(match.id)
  const bye = match.isBye

  let shell: string
  if (dark) {
    if (live) {
      shell = 'border-[#38bdf8] bg-[#0c4a6e]/55 ring-2 ring-[#7dd3fc] shadow-[0_0_24px_rgba(56,189,248,0.35)]'
    } else if (upNext) {
      shell = 'border-white bg-[#111827] ring-2 ring-white shadow-[0_0_20px_rgba(255,255,255,0.18)]'
    } else if (bye) {
      shell = 'border-white/10 bg-white/[0.03] opacity-45'
    } else if (match.status === 'completed') {
      shell = 'border-[#ffd24a]/35 bg-[#1a1408]/40'
    } else {
      shell = 'border-white/15 bg-black/35'
    }
  } else {
    shell = `border-ink/10 bg-white text-ink ${live ? 'ring-2 ring-[#56007f]' : ''}`
  }

  return (
    <article className={`w-56 rounded-2xl border p-3 ${dark ? 'text-white' : ''} ${shell}`}>
      <p className={`mb-2 flex items-center justify-between text-[11px] uppercase tracking-[0.16em] ${dark ? 'text-white/70' : 'opacity-70'}`}>
        <span>{match.label}</span>
        {live ? (
          <span className={dark ? 'font-bold text-[#7dd3fc]' : undefined}>Live</span>
        ) : upNext ? (
          <span className={dark ? 'font-bold text-white' : undefined}>Up next</span>
        ) : bye ? (
          <span>Bye</span>
        ) : null}
      </p>
      <div className="space-y-1.5">
        <Slot match={match} teamId={match.teamAId} teams={teams} dark={dark} upNext={upNext || live} />
        <Slot match={match} teamId={match.teamBId} teams={teams} dark={dark} upNext={upNext || live} />
      </div>
      {match.status === 'completed' && !match.isBye ? (
        <p className={`mt-2 text-xs ${dark ? 'text-[#ffe9a3]/80' : 'opacity-70'}`}>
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
  upNextIds,
  dark,
  bracket,
}: {
  title: string
  matches: Match[]
  teams: Team[]
  highlightId?: string | null
  upNextIds: Set<string>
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
      <h3 className={`font-display text-2xl ${dark ? 'text-[#ffe9a3]' : 'text-ink'}`}>{title}</h3>
      <div className="flex gap-4 overflow-x-auto pb-2">
        {rounds.map((round) => (
          <div key={`${bracket}-${round.round}`} className="flex min-w-56 flex-col justify-around gap-3">
            {round.matches.map((match) => (
              <Card
                key={match.id}
                match={match}
                teams={teams}
                highlightId={highlightId}
                upNextIds={upNextIds}
                dark={dark}
              />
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
  const upNextIds = useMemo(() => {
    if (!dark) return new Set<string>()
    return new Set(matches.filter(isPlayableMatch).map((match) => match.id))
  }, [dark, matches])

  if (matches.length === 0) {
    return (
      <div className={`rounded-3xl border border-dashed p-8 ${dark ? 'border-white/25 text-white' : 'border-ink/20'}`}>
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
          <p className={`mb-4 font-display text-3xl ${dark ? 'text-[#ffd24a]' : 'text-ink'}`}>Champion: {champion.name}</p>
        ) : null}
        {dark && upNextIds.size > 0 ? (
          <p className="mb-4 text-sm font-semibold uppercase tracking-[0.16em] text-[#7dd3fc]">
            Up next · {upNextIds.size} match{upNextIds.size === 1 ? '' : 'es'} ready
          </p>
        ) : null}
        <div className="space-y-8">
          <Columns title="Winners bracket" bracket="winners" matches={matches} teams={teams} highlightId={highlightId} upNextIds={upNextIds} dark={dark} />
          <Columns title="Redemption bracket" bracket="redemption" matches={matches} teams={teams} highlightId={highlightId} upNextIds={upNextIds} dark={dark} />
          <Columns title="Finals" bracket="finals" matches={matches} teams={teams} highlightId={highlightId} upNextIds={upNextIds} dark={dark} />
        </div>
      </div>
    </LayoutGroup>
  )
}
