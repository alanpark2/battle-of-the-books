import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { BookCover, coverForTitle } from '../components/BookCover.tsx'
import { BracketBoard } from '../components/BracketBoard.tsx'
import { HostStreakScores } from '../components/StreakScore.tsx'
import { TeacherGate } from '../components/TeacherGate.tsx'
import { useMatchDirector } from '../game/useMatchDirector.ts'
import { generateDoubleElim, isPlayableMatch } from '../lib/bracket.ts'
import { bookReaders, booksForMode, demoQuestionsForShelf, historyQuestionsForShelf, shelfNoun, usesTopics } from '../lib/books.ts'
import { emptyPhase } from '../lib/phase.ts'
import { makeRoomCode } from '../lib/pick.ts'
import { firebaseConfigured, store } from '../lib/store.ts'
import { useDoc, useQuery } from '../lib/hooks.ts'
import { minigameLabel, QUESTION_GOAL } from '../lib/constants.ts'
import { nextTeamLetterIndex, teamLetterName } from '../lib/teamLetters.ts'
import { rankSubmissionsByArrival } from '../lib/wagerVote.ts'
import { useStudentSession } from '../lib/studentSession.tsx'
import type { Book, DemoBook, HistoryTopic, Match, Mode, Question, SessionDoc, Team } from '../types.ts'

const ACT_LENGTH_OPTIONS = [3, 4, 5, 6, 7, 8, 9] as const
type ActLength = (typeof ACT_LENGTH_OPTIONS)[number]

export function HostPage() {
  if (firebaseConfigured) {
    return (
      <div className="min-h-screen bg-paper px-4 py-6 text-ink">
        <TeacherGate>
          <Console />
        </TeacherGate>
      </div>
    )
  }
  return (
    <div className="min-h-screen bg-paper px-4 py-6 text-ink">
      <Console />
    </div>
  )
}

function Console() {
  const session = useDoc<SessionDoc>('session', 'live')
  const mode = session.data?.mode ?? 'demo'
  const matches = useQuery<Match>('matches', [{ field: 'mode', value: mode }])
  const teams = useQuery<Team>('teams', [{ field: 'mode', value: mode }])
  const books = useQuery<Book>('books', [])
  const demoBooks = useQuery<DemoBook>('demoBooks', [])
  const historyTopics = useQuery<HistoryTopic>('historyBooks', [])
  const shelf = booksForMode(books.data, demoBooks.data, mode, historyTopics.data)
  const [bank, setBank] = useState<Question[]>([])
  const [bankNote, setBankNote] = useState<string | null>(null)
  const [act1Length, setAct1Length] = useState<ActLength>(7)
  const [act3Length, setAct3Length] = useState<ActLength>(3)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [resettingClass, setResettingClass] = useState(false)
  const [rosters, setRosters] = useState<Record<string, string[]>>({})
  const student = useStudentSession()
  const active = matches.data.find((match) => match.id === session.data?.activeMatchId && match.status === 'active') ?? null
  const director = useMatchDirector(active, bank, teams.data, matches.data, shelf)
  const topicMode = usesTopics(mode)
  const noun = shelfNoun(mode)
  const nouns = shelfNoun(mode, true)

  useEffect(() => {
    let cancel = false
    void store.listRosters(teams.data.map((team) => team.id)).then((rows) => {
      if (!cancel) setRosters(rows)
    }).catch(() => undefined)
    return () => {
      cancel = true
    }
  }, [teams.data])

  const shelfKey = shelf.map((book) => `${book.id}:${book.title}`).join('|')
  useEffect(() => {
    let cancel = false
    const load = async () => {
      if (firebaseConfigured) await store.seedLibrary().catch(() => undefined)
      const rows = await store.list<Question>('questions', [{ field: 'mode', value: mode }])
      const bankRows =
        mode === 'demo'
          ? demoQuestionsForShelf(rows, shelf)
          : mode === 'history'
            ? historyQuestionsForShelf(rows, shelf)
            : rows
      if (!cancel) setBank(bankRows)
    }
    load().catch((reason: unknown) => {
      if (!cancel) setBankNote(reason instanceof Error ? reason.message : 'Could not load the question bank.')
    })
    return () => {
      cancel = true
    }
  }, [mode, shelfKey])

  useEffect(() => {
    if (session.data?.scene !== 'victory') return
    const timer = window.setTimeout(() => {
      void store.patch('session', 'live', { scene: 'bracket', updatedAt: Date.now() })
    }, 7500)
    return () => window.clearTimeout(timer)
  }, [session.data?.scene])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const tag = (event.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (!active) return
      const key = event.key.toLowerCase()
      if (key === 's') director.toggleSteal()
      if (key === 'a' && active.phaseState.act !== 2 && !active.phaseState.wager) director.award('A', active.phaseState.act === 3 ? 3 : 1)
      if (key === 'b' && active.phaseState.act !== 2 && !active.phaseState.wager) director.award('B', active.phaseState.act === 3 ? 3 : 1)
      if (key === 'n') director.skip()
      if (key === 'r' && active.phaseState.act === 1) director.revealAct1()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, director])

  useEffect(() => {
    setNote(null)
  }, [mode])

  async function setMode(next: Mode) {
    if (active) return
    await store.save('session', {
      id: 'live',
      mode: next,
      activeMatchId: null,
      scene: 'bracket',
      updatedAt: Date.now(),
    })
  }

  async function launch(match: Match) {
    const code = makeRoomCode(matches.data.map((item) => item.roomCode).filter((item): item is string => Boolean(item)))
    const teamA = teams.data.find((team) => team.id === match.teamAId)
    const teamB = teams.data.find((team) => team.id === match.teamBId)
    const next: Match = {
      ...match,
      status: 'active',
      roomCode: code,
      teamAName: teamA?.name ?? null,
      teamBName: teamB?.name ?? null,
      scoreA: 0,
      scoreB: 0,
      streakA: 0,
      streakB: 0,
      winnerId: null,
      loserId: null,
      currentAct: 1,
      phaseState: emptyPhase(act1Length, act3Length),
      connectedPlayers: {},
    }
    await store.save('matches', next)
    await store.save('session', { id: 'live', mode, activeMatchId: match.id, scene: 'match', updatedAt: Date.now() })
  }

  async function addLetteredTeam() {
    if (mode !== 'history') return
    if (!student.uid && firebaseConfigured) {
      setError(student.error || 'Sign in or wait for this Chromebook to connect before adding teams.')
      return
    }
    setError(null)
    const index = nextTeamLetterIndex(teams.data.map((team) => team.name))
    const seed = teams.data.reduce((max, team) => Math.max(max, team.seed), 0) + 1
    const team: Team = {
      id: crypto.randomUUID(),
      name: teamLetterName(index),
      memberCount: 100,
      mode: 'history',
      bracketStatus: 'winners',
      wins: 0,
      losses: 0,
      seed,
      isChampion: false,
      createdByUid: student.uid || 'history-host',
    }
    await store.save('teams', team)
  }

  async function generate(options?: { shuffleSeeds?: boolean }) {
    if (teams.data.length < 2) {
      setError(mode === 'history' ? 'Add at least two history teams first (Team A, Team B…).' : 'Register at least two teams in this mode first.')
      return
    }
    setError(null)
    let ordered = teams.data.slice().sort((a, b) => a.seed - b.seed)
    if (options?.shuffleSeeds) {
      for (let index = ordered.length - 1; index > 0; index -= 1) {
        const swap = Math.floor(Math.random() * (index + 1))
        const current = ordered[index]
        ordered[index] = ordered[swap]
        ordered[swap] = current
      }
      await Promise.all(ordered.map((team, seed) => store.patch('teams', team.id, { seed: seed + 1 })))
      ordered = ordered.map((team, seed) => ({ ...team, seed: seed + 1 }))
    }
    const fresh = ordered.map((team) => ({ ...team, wins: 0, losses: 0, bracketStatus: 'winners' as const, isChampion: false }))
    await store.resetTeamRecords(mode)
    await store.replaceModeMatches(mode, generateDoubleElim(fresh, mode))
    await store.save('session', { id: 'live', mode, activeMatchId: null, scene: 'bracket', updatedAt: Date.now() })
  }

  /** Between class periods: close the room, reshuffle the bracket, reuse history questions. Keeps teams and topics. */
  async function resetHistoryClass() {
    if (mode !== 'history') return
    if (teams.data.length < 2) {
      setError('Add at least two history teams first (Team A, Team B…).')
      return
    }
    const ok = window.confirm(
      'Reset History mode for the next class?\n\nThis will:\n• Close any open room and kick Chromebooks off the match\n• Clear wins/losses and rebuild a fresh bracket (same Team A/B/C… names, new pairings)\n• Mark all history questions unused again\n\nTopics and lettered teams stay. Demo/Live are not touched.',
    )
    if (!ok) return
    setResettingClass(true)
    setError(null)
    setNote(null)
    try {
      const used = bank.filter((question) => question.usedInTournament)
      if (used.length) {
        setBank((current) => current.map((question) => ({ ...question, usedInTournament: false })))
        await Promise.all(used.map((question) => store.patch('questions', question.id, { usedInTournament: false, updatedAt: Date.now() })))
      }
      await generate({ shuffleSeeds: true })
      setNote('Ready for the next class. Open the first match when the new group is seated, then share the room code.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The class reset did not finish.')
    } finally {
      setResettingClass(false)
    }
  }

  const playable = matches.data.filter(isPlayableMatch)
  const players = Object.values(active?.connectedPlayers ?? {})

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-teal">Host console</p>
          <h1 className="font-display text-4xl">Judge’s table</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant={mode === 'demo' ? 'default' : 'outline'} disabled={Boolean(active)} onClick={() => void setMode('demo')}>Demo mode</Button>
          <Button variant={mode === 'history' ? 'default' : 'outline'} disabled={Boolean(active)} onClick={() => void setMode('history')}>History mode</Button>
          <Button variant={mode === 'live' ? 'default' : 'outline'} disabled={Boolean(active)} onClick={() => void setMode('live')}>Live tournament (22 books)</Button>
          <Button asChild variant="outline"><Link to="/display" target="_blank">Open projector</Link></Button>
        </div>
      </header>
      {!firebaseConfigured ? (
        <p className="rounded-2xl bg-[#f3e6fb] px-4 py-3 text-sm">
          This browser is the tournament database until Firebase env vars are set. Keep host, projector, and Chromebook views as tabs on this device. Demo questions are already loaded.
        </p>
      ) : null}
      {error || director.error ? <p className="text-sm text-coral">{error || director.error}</p> : null}
      {bankNote ? <p className="text-sm text-coral">{bankNote}</p> : null}
      {note ? <p className="text-sm text-teal">{note}</p> : null}
      {mode === 'history' ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal/40 bg-teal/10 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-teal">Between classes</p>
            <p className="mt-1 text-sm text-ink/80">
              One-click reset for the next period: closes the room, rebuilds the bracket with new pairings, and reopens the history question bank. Teams and topics stay.
            </p>
          </div>
          <Button
            className="h-12 bg-teal text-paper hover:bg-teal/90"
            disabled={resettingClass || director.busy || teams.data.length < 2}
            onClick={() => void resetHistoryClass()}
          >
            {resettingClass ? 'Resetting…' : 'Reset for next class'}
          </Button>
        </div>
      ) : null}

      {active ? (
        <section className="space-y-4 rounded-3xl border border-ink/10 bg-white p-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.16em] text-ink/50">{active.label} · Act {active.phaseState.act}</p>
              <h2 className="font-display text-4xl">{active.teamAName} vs {active.teamBName}</h2>
              <HostStreakScores match={active} />
            </div>
            <div className="text-right">
              <p className="text-xs uppercase tracking-[0.16em]">Room</p>
              <p className="font-display text-5xl tracking-[0.2em]">{active.roomCode}</p>
              <a className="text-sm underline" href={`/play?room=${active.roomCode}`} target="_blank" rel="noreferrer">Open a Chromebook</a>
            </div>
          </div>
          <ActBriefing
            act={active.phaseState.act}
            wager={Boolean(active.phaseState.wager)}
            minigame={active.phaseState.minigame ?? active.phaseState.wheelResult}
            mode={mode}
          />
          <div className="flex min-h-52 flex-col rounded-2xl bg-[#f3e6fb] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs uppercase tracking-[0.16em]">Judge’s answer — not on the projector</p>
              {!active.phaseState.question && director.preview?.staged ? (
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-teal">Ready to reveal</p>
              ) : null}
            </div>
            {(active.phaseState.question?.showBook || (!active.phaseState.question && director.preview?.showBook)) ? (
              <p className="mt-3 flex items-center gap-2 text-sm text-ink/70">
                <BookCover
                  title={(active.phaseState.question?.bookTitle || director.preview?.bookTitle) ?? ''}
                  imageUrl={coverForTitle(shelf, active.phaseState.question?.bookTitle || director.preview?.bookTitle || '')}
                  className="h-10 w-8"
                />
                <span>{active.phaseState.question?.bookTitle || director.preview?.bookTitle}</span>
              </p>
            ) : null}
            <div className="mt-auto space-y-4 pt-6">
              {(active.phaseState.question?.text || director.preview?.text) ? (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink/50">Question</p>
                  <p className="mt-1 text-2xl font-bold leading-snug sm:text-3xl">
                    {active.phaseState.question?.text || director.preview?.text}
                  </p>
                </div>
              ) : null}
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink/50">Answer</p>
                <p className="mt-1 text-2xl font-bold leading-snug sm:text-3xl">
                  {active.phaseState.question
                    ? (director.crib || 'Waiting for the answer key.')
                    : (director.preview?.answer || director.crib || 'Loading the next question…')}
                </p>
              </div>
            </div>
          </div>
          <p className="text-sm text-ink/70">
            {players.length} Chromebook{players.length === 1 ? '' : 's'} joined
            {players.length ? `: ${players.map((player) => player.name).join(', ')}` : '.'}
            {active.phaseState.act === 1 ? ' Keys: R reveal, A/B award, S arm steal, N next.' : null}
          </p>
          {active.phaseState.act === 1 ? (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Button className="h-12" onClick={director.revealAct1} disabled={Boolean(active.phaseState.question) || active.phaseState.act1Index >= active.phaseState.act1Total}>
                  {active.phaseState.question
                    ? `Question ${active.phaseState.act1Index + 1} of ${active.phaseState.act1Total} is up`
                    : `Reveal question ${Math.min(active.phaseState.act1Total, active.phaseState.act1Index + 1)} of ${active.phaseState.act1Total}`}
                </Button>
                <Button className="h-12" variant="outline" onClick={director.skip}>Next question</Button>
                <Button className="h-12" variant="outline" onClick={() => director.setShotClock(!director.shotClock)}>
                  Shot clock {director.shotClock ? 'on' : 'off'}
                </Button>
                <Button className="h-12 bg-teal text-paper hover:bg-teal/90" onClick={director.startAct2}>Start Act 2</Button>
              </div>
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-ink/50">
                  Award points · mirrored for a host facing the teams (B left, A right)
                </p>
                <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
                  <AwardPad
                    name={active.teamBName || 'Team B'}
                    points={director.stealArmed ? '+150' : '+100'}
                    onAward={() => director.award('B', 1)}
                  />
                  <Button className="h-12" variant={director.stealArmed ? 'default' : 'outline'} onClick={director.toggleSteal}>
                    Steal
                  </Button>
                  <AwardPad
                    name={active.teamAName || 'Team A'}
                    points={director.stealArmed ? '+150' : '+100'}
                    onAward={() => director.award('A', 1)}
                  />
                </div>
              </div>
            </div>
          ) : null}
          {active.phaseState.act === 2 ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Button className="h-12" onClick={() => director.spinWheel()} disabled={active.phaseState.minigameStarted}>
                  Spin the wheel
                </Button>
                <Button className="h-12" onClick={director.startMinigame} disabled={!active.phaseState.wheelResult || active.phaseState.minigameStarted}>
                  Start {active.phaseState.wheelResult ? minigameLabel(active.phaseState.wheelResult, topicMode) : 'minigame'}
                </Button>
                {active.phaseState.minigame === 'relay' ? (
                  <Button className="h-12" variant="outline" onClick={director.nextRelay} disabled={!active.phaseState.minigameStarted}>
                    Next relay question
                  </Button>
                ) : null}
                {mode === 'history' ? (
                  <Button
                    className="h-12 bg-teal text-paper hover:bg-teal/90"
                    disabled={!active.phaseState.minigameStarted}
                    onClick={director.anotherMinigame}
                  >
                    Another minigame
                  </Button>
                ) : null}
                <Button className="h-12" variant="outline" onClick={director.endMinigame}>Continue to Act 3</Button>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink/50">
                  Pick for testing · projector still spins to that result
                </p>
                <div className="flex flex-wrap gap-2">
                  {([
                    ['relay', topicMode ? 'Topic Relay' : 'Book Relay'],
                    ['boss', 'Boss Rush'],
                    ['sabotage', 'Plot Twist'],
                  ] as const).map(([kind, label]) => (
                    <Button
                      key={kind}
                      className="h-11"
                      variant={active.phaseState.wheelResult === kind && !active.phaseState.minigameStarted ? 'default' : 'outline'}
                      disabled={active.phaseState.minigameStarted}
                      onClick={() => director.spinWheel(kind)}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              </div>
              {mode === 'history' ? (
                <p className="text-sm text-ink/70">
                  History only: when this minigame is finished, tap <strong>Another minigame</strong> to spin again and keep Act 2 scores, or <strong>Continue to Act 3</strong> when the class is ready for difficult questions.
                </p>
              ) : null}
              {active.phaseState.boss ? (
                <p className="text-sm">
                  Fighter HP {Math.round(active.phaseState.boss.hpA ?? 100)} – {Math.round(active.phaseState.boss.hpB ?? 100)}.
                  Correct hits deal 5% ÷ players on that team to the other avatar; misses hurt your own.
                  {active.phaseState.boss.winnerSide
                    ? ` K.O. — Team ${active.phaseState.boss.winnerSide} wins.`
                    : active.phaseState.boss.lastHits?.[0]
                      ? ` Latest: ${active.phaseState.boss.lastHits[0].playerName} (${active.phaseState.boss.lastHits[0].kind === 'miss' ? 'misfire' : 'hit'}).`
                      : ''}
                </p>
              ) : null}
              {active.phaseState.sabotage ? (
                <p className="text-sm">
                  Plot Twist: each Chromebook needs 3 correct answers for a personal power. Blizzard/Scramble pick one opponent; Heist steals 15% team score.
                  Team ready signal {Math.round(active.phaseState.sabotage.meterA)}% – {Math.round(active.phaseState.sabotage.meterB)}%.
                  {active.phaseState.sabotage.active && active.phaseState.sabotage.active.endsAt > Date.now()
                    ? ` Latest: ${active.phaseState.sabotage.active.byName} → ${active.phaseState.sabotage.active.type}${
                        active.phaseState.sabotage.active.againstPlayerName
                          ? ` on ${active.phaseState.sabotage.active.againstPlayerName}`
                          : ''
                      }.`
                    : ''}
                </p>
              ) : null}
              {active.phaseState.relay ? (
                <p className="text-sm">
                  Relay round {active.phaseState.relay.round || 1}.
                  {active.phaseState.relay.locked
                    ? ` Locked by ${active.phaseState.relay.winnerTeamId === active.teamAId ? active.teamAName : active.teamBName}. Next prompt auto-deals while time remains, or tap Next relay question.`
                    : ' First team to find the real book title scores +150.'}
                </p>
              ) : null}
            </div>
          ) : null}
          {active.phaseState.act === 3 ? (
            <div className="space-y-4">
              {!active.phaseState.wager ? (
                <>
                  <div className="flex flex-wrap gap-2">
                    <Button className="h-12" onClick={director.revealAct3} disabled={active.phaseState.act3Index >= active.phaseState.act3Total}>
                      Reveal Difficult Question ({active.phaseState.act3Index}/{active.phaseState.act3Total})
                    </Button>
                    <Button className="h-12" variant="outline" onClick={director.skip}>Next</Button>
                    <Button
                      className="h-12 bg-teal text-paper hover:bg-teal/90"
                      onClick={director.beginWager}
                      disabled={active.phaseState.act3Index < active.phaseState.act3Total}
                    >
                      Final wager
                    </Button>
                  </div>
                  <p className="text-sm text-ink/70">
                    Finish all {active.phaseState.act3Total} difficult questions first (Reveal → award → Next). Then Final wager starts the percent vote and plot question.
                  </p>
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-ink/50">
                      Award points · mirrored for a host facing the teams (B left, A right)
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <AwardPad
                        name={active.teamBName || 'Team B'}
                        points="+200"
                        onAward={() => director.award('B', 3)}
                      />
                      <AwardPad
                        name={active.teamAName || 'Team A'}
                        points="+200"
                        onAward={() => director.award('A', 3)}
                      />
                    </div>
                  </div>
                </>
              ) : (
                <div className="w-full space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <Button className="h-12" onClick={director.revealWager} disabled={active.phaseState.wager.questionRevealed}>
                      Reveal the plot question
                    </Button>
                    <Button
                      className="h-12"
                      variant="outline"
                      onClick={director.revealWagerAnswers}
                      disabled={
                        !active.phaseState.wager.questionRevealed ||
                        Boolean(active.phaseState.wager.answersRevealed) ||
                        active.phaseState.wager.resolved
                      }
                    >
                      Reveal team answers
                    </Button>
                  </div>
                  <p className="flex flex-wrap items-center gap-2 text-sm text-ink/70">
                    {active.phaseState.wager.answersRevealed || active.phaseState.wager.resolved ? (
                      'Answers are on the projector in arrival order. Mark each team Correct/Incorrect — scores change only after both teams are judged.'
                    ) : active.phaseState.wager.questionRevealed ? (
                      'Players submit their own answers for 25 seconds. The private list below is arrival order across both teams. When you are ready, Reveal team answers puts that same order on the projector, then mark each team.'
                    ) : (
                      <>
                        <BookCover
                          title={active.phaseState.wager.bookTitle}
                          imageUrl={coverForTitle(shelf, active.phaseState.wager.bookTitle)}
                          className="h-10 w-8"
                        />
                        <span>
                          {topicMode ? 'Topic' : 'Book'} on screen: {active.phaseState.wager.bookTitle}. Wait while teammates vote a percent
                          (shown as the majority). Then reveal the question to freeze those percents.
                        </span>
                      </>
                    )}
                  </p>
                  {active.phaseState.wager.resolved ? (
                    <p className="text-sm font-semibold text-teal">
                      Wager resolved: {active.teamBName} {active.phaseState.wager.deltaB && active.phaseState.wager.deltaB > 0 ? '+' : ''}
                      {active.phaseState.wager.deltaB ?? 0}, {active.teamAName}{' '}
                      {active.phaseState.wager.deltaA && active.phaseState.wager.deltaA > 0 ? '+' : ''}
                      {active.phaseState.wager.deltaA ?? 0}.
                    </p>
                  ) : active.phaseState.wager.questionRevealed ? (
                    <p className="text-sm text-ink/70">
                      {(active.phaseState.wager.correctA === null || active.phaseState.wager.correctB === null)
                        ? 'Scores stay put until you judge both teams.'
                        : null}
                    </p>
                  ) : null}
                  <WagerArrivalBoard
                    revealed={active.phaseState.wager.questionRevealed}
                    teamA={active.teamAName ?? 'Team A'}
                    teamB={active.teamBName ?? 'Team B'}
                    submissionsA={active.phaseState.wager.submissionsA ?? []}
                    submissionsB={active.phaseState.wager.submissionsB ?? []}
                  />
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink/50">
                    Mark each team · mirrored for a host facing the teams (B left, A right)
                  </p>
                  <div className="grid gap-3 md:grid-cols-2">
                    <Judgment
                      label="Team B"
                      team={active.teamBName ?? 'Team B'}
                      percent={active.phaseState.wager.percentB}
                      votes={Object.keys(active.phaseState.wager.votesB ?? {}).length}
                      percentLocked={active.phaseState.wager.lockedB}
                      judged={active.phaseState.wager.correctB}
                      revealed={active.phaseState.wager.questionRevealed}
                      onCorrect={() => director.gradeWager('B', true)}
                      onIncorrect={() => director.gradeWager('B', false)}
                    />
                    <Judgment
                      label="Team A"
                      team={active.teamAName ?? 'Team A'}
                      percent={active.phaseState.wager.percentA}
                      votes={Object.keys(active.phaseState.wager.votesA ?? {}).length}
                      percentLocked={active.phaseState.wager.lockedA}
                      judged={active.phaseState.wager.correctA}
                      revealed={active.phaseState.wager.questionRevealed}
                      onCorrect={() => director.gradeWager('A', true)}
                      onIncorrect={() => director.gradeWager('A', false)}
                    />
                  </div>
                </div>
              )}
            </div>
          ) : null}
          <div className="space-y-3 border-t border-ink/10 pt-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <Button variant="outline" onClick={() => director.bonus('B')}>
                Bonus point · {active.teamBName || 'Team B'}
              </Button>
              <Button variant="outline" onClick={() => director.bonus('A')}>
                Bonus point · {active.teamAName || 'Team A'}
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button className="bg-coral text-paper hover:bg-coral/90" disabled={director.busy} onClick={() => void director.endMatch()}>End match and advance bracket</Button>
              <Button variant="ghost" disabled={director.busy} onClick={() => void director.cancelMatch()}>Cancel room</Button>
            </div>
          </div>
        </section>
      ) : (
        <Tabs defaultValue="bracket">
          <TabsList>
            <TabsTrigger value="bracket">Bracket</TabsTrigger>
            <TabsTrigger value="books">
              {mode === 'demo' ? 'Demo topics' : mode === 'history' ? 'History topics' : '22 books'}
            </TabsTrigger>
            <TabsTrigger value="teams">Teams</TabsTrigger>
            <TabsTrigger value="bank">Question bank</TabsTrigger>
          </TabsList>
          <TabsContent value="bracket" className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm">Act 1 questions</span>
              {ACT_LENGTH_OPTIONS.map((count) => (
                <Button key={`a1-${count}`} size="sm" variant={act1Length === count ? 'default' : 'outline'} onClick={() => setAct1Length(count)}>{count}</Button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm">Act 3 questions</span>
              {ACT_LENGTH_OPTIONS.map((count) => (
                <Button key={`a3-${count}`} size="sm" variant={act3Length === count ? 'default' : 'outline'} onClick={() => setAct3Length(count)}>{count}</Button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={() => void generate()}>Generate / reset bracket</Button>
              {mode === 'history' ? (
                <Button
                  variant="outline"
                  disabled={resettingClass || director.busy || teams.data.length < 2}
                  onClick={() => void resetHistoryClass()}
                >
                  {resettingClass ? 'Resetting…' : 'Reset for next class'}
                </Button>
              ) : null}
              {playable[0] ? <Button className="bg-teal text-paper hover:bg-teal/90" onClick={() => void launch(playable[0])}>Open first match</Button> : null}
            </div>
            {mode === 'history' ? (
              <p className="text-sm text-ink/70">
                Class-hour tip: after each period, tap <strong>Reset for next class</strong>, then <strong>Open first match</strong> and share the new room code. Students pick Team A/B on /play — no names to clear.
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {playable.map((match) => (
                <Button key={match.id} variant="outline" onClick={() => void launch(match)}>
                  {match.label}: {teams.data.find((team) => team.id === match.teamAId)?.name} vs {teams.data.find((team) => team.id === match.teamBId)?.name}
                </Button>
              ))}
            </div>
            <BracketBoard matches={matches.data} teams={teams.data} />
          </TabsContent>
          <TabsContent value="books" className="space-y-3">
            {mode === 'demo' ? (
              <p className="text-sm text-ink/70">
                Demo topics come from the separate demo shelf in <Link className="underline-offset-4 hover:underline" to="/test-trivia/settings">Test trivia → Settings</Link>. They are not linked to the live tournament list.
              </p>
            ) : null}
            {mode === 'history' ? (
              <p className="text-sm text-ink/70">
                History topics are managed in <Link className="underline-offset-4 hover:underline" to="/test-trivia/settings">Test trivia → Settings</Link>. Upload covers there, then load questions from the History CSV template in the question bank.
              </p>
            ) : null}
            {(mode === 'demo' || mode === 'history') && shelf.length === 0 ? (
              <p className="rounded-2xl border border-ink/10 bg-white p-4 text-sm text-ink/70">No {nouns} yet. Add some in Settings.</p>
            ) : null}
            <div className="grid gap-3 md:grid-cols-2">
              {shelf.slice().sort((a, b) => a.orderIndex - b.orderIndex).map((book) => (
                <BookEditor key={book.id} book={book} editable={mode === 'live'} topicLabel={topicMode} />
              ))}
            </div>
          </TabsContent>
          <TabsContent value="teams" className="space-y-2">
            {mode === 'history' ? (
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-ink/10 bg-white px-3 py-2">
                <p className="flex-1 text-sm text-ink/70">
                  Pre-generate lettered teams with no name list. Students join at /play with the room code and pick a side. Team size is uncapped.
                </p>
                <Button onClick={() => void addLetteredTeam()}>
                  Add {teamLetterName(nextTeamLetterIndex(teams.data.map((team) => team.name)))}
                </Button>
              </div>
            ) : null}
            {teams.data.slice().sort((a, b) => a.seed - b.seed).map((team) => (
              <div key={team.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-ink/10 bg-white px-3 py-2">
                <div>
                  <p className="font-semibold">{team.name}</p>
                  <p className="text-xs text-ink/60">
                    {mode === 'history'
                      ? 'Open join · no roster required'
                      : (rosters[team.id] ?? []).join(', ') || `${team.memberCount} readers`}
                    {' · '}{team.wins}-{team.losses} · {team.bracketStatus}
                  </p>
                </div>
                <div className="flex gap-1">
                  <Button size="sm" variant="outline" onClick={() => void swapSeed(team, teams.data, -1)}>Up</Button>
                  <Button size="sm" variant="outline" onClick={() => void swapSeed(team, teams.data, 1)}>Down</Button>
                  <Button size="sm" variant="ghost" onClick={() => void store.remove('teams', team.id)}>Delete</Button>
                </div>
              </div>
            ))}
          </TabsContent>
          <TabsContent value="bank" className="space-y-3">
            <p>
              {bank.length} questions in {mode} mode. {bank.filter((question) => question.usedInTournament).length} already used.
              {mode === 'live' ? ` Goal is ${QUESTION_GOAL} per book.` : ` Load more from the ${noun} CSV template in the question bank.`}
            </p>
            <Button
              variant="outline"
              onClick={() => {
                setBank((current) => current.map((question) => ({ ...question, usedInTournament: false })))
                void Promise.all(bank.map((question) => store.patch('questions', question.id, { usedInTournament: false })))
              }}
            >
              Reset used flags
            </Button>
            <ul className="grid gap-2 md:grid-cols-2">
              {shelf.slice().sort((a, b) => a.orderIndex - b.orderIndex).map((book) => {
                const count = bank.filter((question) => question.bookId === book.id).length
                return (
                  <li key={book.id} className="flex items-center gap-2 rounded-2xl bg-white px-3 py-2 text-sm">
                    <BookCover title={book.title} imageUrl={book.imageUrl} className="h-10 w-8" />
                    <span>{book.title}</span>
                    <Badge variant="secondary">{count}</Badge>
                  </li>
                )
              })}
            </ul>
          </TabsContent>
        </Tabs>
      )}
    </div>
  )
}

function AwardPad({
  name,
  points,
  onAward,
}: {
  name: string
  points: string
  onAward: () => void
}) {
  return (
    <div className="flex min-w-[10rem] flex-col gap-1">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink/50">{name}</p>
      <Button className="h-12 w-full" onClick={onAward}>
        Correct {points}
      </Button>
    </div>
  )
}

function actBriefing(act: 1 | 2 | 3, wager: boolean, minigame: string | null, mode: Mode) {
  const noun = shelfNoun(mode)
  const topicish = usesTopics(mode)
  if (act === 1) {
    return {
      title: 'Act 1 · Buzzer round',
      device: 'Physical buzzer (not Chromebooks)',
      answer: 'Teams buzz in and say the answer out loud. You award Correct / Steal.',
      teamwork: 'Team effort — anyone on the team may buzz; the team shares the answer.',
      host: 'Reveal → listen for the buzz → award Correct (or Steal) → Next. Shot clock optional.',
    }
  }
  if (act === 2) {
    if (minigame === 'relay') {
      return {
        title: topicish ? `Act 2 · ${noun[0].toUpperCase()}${noun.slice(1)} Relay` : 'Act 2 · Book Relay',
        device: topicish ? `Chromebooks — tap ${noun} covers` : 'Chromebooks — tap book covers',
        answer: `Players tap ${noun} titles on their screens. No typing. No buzzer.`,
        teamwork: `Team race — first teammate to tap the real ${noun} title scores for the whole team (+150).`,
        host:
          mode === 'history'
            ? 'Spin → Start. When finished, Another minigame spins again (scores keep), or Continue to Act 3.'
            : 'Spin → Start. Next prompt auto-deals after a lock; use Next relay question anytime. Continue to Act 3 when the timer ends.',
      }
    }
    if (minigame === 'boss') {
      return {
        title: 'Act 2 · Boss Rush',
        device: 'Chromebooks — tap answer buttons',
        answer: 'Two choices at a time. Wrong answers hurt your own fighter and subtract the same points a hit would award. Two misses in a row freeze that Chromebook for 10 seconds.',
        teamwork: 'Street Fighter duel: each team has an avatar with equal HP. Correct answers score points and damage the other avatar (5% ÷ team size). Misses cost those same points. First to KO wins the round.',
        host:
          mode === 'history'
            ? 'Spin → Start. Watch the HP bars. When finished, Another minigame spins again (scores keep), or Continue to Act 3.'
            : 'Spin → Start. Watch the HP bars. Round ends on K.O. (or the safety timer). Continue to Act 3 when ready.',
      }
    }
    if (minigame === 'sabotage') {
      return {
        title: 'Act 2 · Plot Twist',
        device: 'Chromebooks — tap answer buttons',
        answer: 'Four answers on screen; only one is correct. No typing. No buzzer.',
        teamwork:
          'Each Chromebook fills its own power bar (3 corrects). Blizzard/Scramble hit one chosen opponent; Heist steals 15% of the other team’s score.',
        host:
          mode === 'history'
            ? 'Spin → Start. Chromebooks grade themselves. When finished, Another minigame spins again (scores keep), or Continue to Act 3.'
            : 'Spin → Start. Chromebooks grade themselves. Continue to Act 3 when ready.',
      }
    }
    return {
      title: 'Act 2 · Wheel minigame',
      device: 'Chromebooks (after you Start)',
      answer: topicish
        ? `Depends on the spin: ${noun} Relay taps titles; Boss / Plot Twist tap short answers. No buzzer.`
        : 'Depends on the spin: Book Relay taps titles; Boss / Plot Twist tap short answers. No buzzer.',
      teamwork: 'Relay is a team race. Boss and Plot Twist are every player on their own Chromebook for the team score.',
      host:
        mode === 'history'
          ? 'Spin randomly, or pick Relay / Boss / Plot Twist (wheel still spins). Then Start. When finished, Another minigame spins again (scores keep), or Continue to Act 3.'
          : 'Spin randomly, or pick Relay / Boss / Plot Twist (wheel still spins on the projector). Then Start. Continue to Act 3 when the round is over.',
    }
  }
  if (wager) {
    return {
      title: 'Final wager',
      device: 'Chromebooks — vote a percent, then type an answer',
      answer: 'Each player votes a wager %, then types their own answer. No buzzer.',
      teamwork: 'Percent uses the team majority. Answers are individual — the arrival-order list shows who answered first across both teams.',
      host: 'Wait for votes → Reveal the plot question → Reveal team answers (projector, earliest first) → mark each team Correct/Incorrect. Scores update only after both teams are judged.',
    }
  }
  return {
    title: 'Act 3 · Difficult questions',
    device: 'Physical buzzer (not Chromebooks)',
    answer: 'Teams buzz in and say the answer out loud. You award Correct (+200).',
    teamwork: 'Team effort — anyone may buzz; the team shares the answer.',
    host: 'Reveal → award → Next. After this act’s questions, tap Final wager.',
  }
}

function ActBriefing({
  act,
  wager,
  minigame,
  mode,
}: {
  act: 1 | 2 | 3
  wager: boolean
  minigame: string | null
  mode: Mode
}) {
  const brief = actBriefing(act, wager, minigame, mode)
  return (
    <div className="rounded-2xl border border-teal/40 bg-teal/10 px-4 py-3 text-ink">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal">Read to the room · host instructions</p>
      <p className="mt-1 font-display text-2xl leading-tight">{brief.title}</p>
      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        <div className="rounded-xl bg-white/70 px-3 py-2">
          <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-ink/50">Device</dt>
          <dd className="mt-1 font-medium leading-snug">{brief.device}</dd>
        </div>
        <div className="rounded-xl bg-white/70 px-3 py-2">
          <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-ink/50">How they answer</dt>
          <dd className="mt-1 font-medium leading-snug">{brief.answer}</dd>
        </div>
        <div className="rounded-xl bg-white/70 px-3 py-2 sm:col-span-2">
          <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-ink/50">Solo or team</dt>
          <dd className="mt-1 font-medium leading-snug">{brief.teamwork}</dd>
        </div>
        <div className="rounded-xl bg-white/70 px-3 py-2 sm:col-span-2">
          <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-ink/50">Your steps</dt>
          <dd className="mt-1 font-medium leading-snug">{brief.host}</dd>
        </div>
      </dl>
    </div>
  )
}

function WagerArrivalBoard({
  revealed,
  teamA,
  teamB,
  submissionsA,
  submissionsB,
}: {
  revealed: boolean
  teamA: string
  teamB: string
  submissionsA: Array<{ playerId: string; playerName: string; text: string; at: number }>
  submissionsB: Array<{ playerId: string; playerName: string; text: string; at: number }>
}) {
  const ranked = rankSubmissionsByArrival(submissionsA, submissionsB, teamA, teamB)
  return (
    <div className="rounded-2xl border border-ink/10 bg-paper p-3">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink/50">
        Answers in arrival order · both teams
      </p>
      {!revealed ? (
        <p className="mt-2 text-lg text-ink/50">Answers open after Reveal</p>
      ) : ranked.length === 0 ? (
        <p className="mt-2 text-lg text-ink/50">No answers yet</p>
      ) : (
        <ol className="mt-2 space-y-2">
          {ranked.map((entry) => (
            <li key={`${entry.side}-${entry.playerId}`} className="rounded-xl bg-white/80 px-3 py-2">
              <p className="text-xs uppercase tracking-[0.12em] text-ink/45">
                #{entry.rank} · {entry.team} · {entry.playerName}
              </p>
              <p className="text-lg">“{entry.text.trim() || '…'}”</p>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

function Judgment({
  label,
  team,
  percent,
  votes,
  percentLocked,
  judged,
  revealed,
  onCorrect,
  onIncorrect,
}: {
  label: string
  team: string
  percent: number | null
  votes: number
  percentLocked: boolean
  judged: boolean | null
  revealed: boolean
  onCorrect: () => void
  onIncorrect: () => void
}) {
  return (
    <div className="rounded-2xl border border-ink/10 bg-paper p-3">
      <p className="font-semibold">{label}: {team}</p>
      <p className="text-sm text-ink/60">
        {percentLocked
          ? `${percent ?? 0}% wager locked${votes ? ` · ${votes} vote${votes === 1 ? '' : 's'}` : ''}`
          : votes
            ? `Leading vote ${percent ?? 0}% · ${votes} vote${votes === 1 ? '' : 's'}`
            : 'Waiting for percent votes'}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button className="h-12" disabled={!revealed || judged !== null} onClick={onCorrect}>{label} Correct</Button>
        <Button className="h-12" variant="outline" disabled={!revealed || judged !== null} onClick={onIncorrect}>{label} Incorrect</Button>
      </div>
      {judged === null ? null : <p className="mt-2 text-sm">{judged ? 'Marked correct' : 'Marked incorrect'}</p>}
    </div>
  )
}

function readerLine(book: Book) {
  const readers = bookReaders(book)
  return readers.length ? `Reading: ${readers.map((reader) => reader.name).join(', ')}` : 'Unclaimed'
}

function BookEditor({ book, editable, topicLabel }: { book: Book; editable: boolean; topicLabel?: boolean }) {
  const [author, setAuthor] = useState(book.author)
  useEffect(() => {
    setAuthor(book.author)
  }, [book.author])
  return (
    <div className="rounded-2xl border border-ink/10 bg-white p-3">
      <div className="flex items-center gap-3">
        <BookCover title={book.title} imageUrl={book.imageUrl} className="h-14 w-10" />
        <h3 className="font-display text-2xl leading-tight">{book.title}</h3>
      </div>
      {topicLabel ? null : editable ? (
        <Input value={author} onChange={(event) => setAuthor(event.target.value)} onBlur={() => void store.patch('books', book.id, { author })} className="mt-2 h-10" aria-label={`${book.title} author`} />
      ) : (
        <p className="mt-2 text-sm text-ink/70">{book.author}</p>
      )}
      <p className="mt-2 text-xs text-ink/60">
        {editable ? `${readerLine(book)} · ${book.questionCount}/20` : topicLabel ? 'Topic shelf' : 'Demo shelf'}
      </p>
    </div>
  )
}

async function swapSeed(team: Team, teams: Team[], direction: -1 | 1) {
  const ordered = teams.slice().sort((a, b) => a.seed - b.seed)
  const index = ordered.findIndex((item) => item.id === team.id)
  const other = ordered[index + direction]
  if (!other) return
  await store.patch('teams', team.id, { seed: other.seed })
  await store.patch('teams', other.id, { seed: team.seed })
}
