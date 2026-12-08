import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { BookCover, coverForTitle } from '../components/BookCover.tsx'
import { BracketBoard } from '../components/BracketBoard.tsx'
import { TeacherGate } from '../components/TeacherGate.tsx'
import { useMatchDirector } from '../game/useMatchDirector.ts'
import { generateDoubleElim } from '../lib/bracket.ts'
import { bookReaders, booksForMode, demoQuestionsForShelf } from '../lib/books.ts'
import { emptyPhase } from '../lib/phase.ts'
import { makeRoomCode } from '../lib/pick.ts'
import { firebaseConfigured, store } from '../lib/store.ts'
import { useDoc, useQuery } from '../lib/hooks.ts'
import { MINIGAME_LABEL, QUESTION_GOAL } from '../lib/constants.ts'
import type { Book, DemoBook, Match, Mode, Question, SessionDoc, Team } from '../types.ts'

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
  const shelf = booksForMode(books.data, demoBooks.data, mode)
  const [bank, setBank] = useState<Question[]>([])
  const [bankNote, setBankNote] = useState<string | null>(null)
  const [actLength, setActLength] = useState<6 | 7 | 8>(7)
  const [error, setError] = useState<string | null>(null)
  const [rosters, setRosters] = useState<Record<string, string[]>>({})
  const active = matches.data.find((match) => match.id === session.data?.activeMatchId && match.status === 'active') ?? null
  const director = useMatchDirector(active, bank, teams.data, matches.data, shelf)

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
      const bankRows = mode === 'demo' ? demoQuestionsForShelf(rows, shelf) : rows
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
      winnerId: null,
      loserId: null,
      currentAct: 1,
      phaseState: emptyPhase(actLength),
      connectedPlayers: {},
    }
    await store.save('matches', next)
    await store.save('session', { id: 'live', mode, activeMatchId: match.id, scene: 'match', updatedAt: Date.now() })
  }

  async function generate() {
    if (teams.data.length < 2) {
      setError('Register at least two teams in this mode first.')
      return
    }
    setError(null)
    const fresh = teams.data.map((team) => ({ ...team, wins: 0, losses: 0, bracketStatus: 'winners' as const, isChampion: false }))
    await store.resetTeamRecords(mode)
    await store.replaceModeMatches(mode, generateDoubleElim(fresh, mode))
    await store.save('session', { id: 'live', mode, activeMatchId: null, scene: 'bracket', updatedAt: Date.now() })
  }

  const playable = matches.data.filter((match) => match.status === 'pending' && match.teamAId && match.teamBId && !match.isBye)
  const players = Object.values(active?.connectedPlayers ?? {})

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-teal">Host console</p>
          <h1 className="font-display text-4xl">Judge’s table</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant={mode === 'demo' ? 'default' : 'outline'} disabled={Boolean(active)} onClick={() => void setMode('demo')}>Demo mode (testing)</Button>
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

      {active ? (
        <section className="space-y-4 rounded-3xl border border-ink/10 bg-white p-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.16em] text-ink/50">{active.label} · Act {active.phaseState.act}</p>
              <h2 className="font-display text-4xl">{active.teamAName} vs {active.teamBName}</h2>
              <p className="font-display text-5xl">{Math.round(active.scoreA)} <span className="text-ink/30">–</span> {Math.round(active.scoreB)}</p>
            </div>
            <div className="text-right">
              <p className="text-xs uppercase tracking-[0.16em]">Room</p>
              <p className="font-display text-5xl tracking-[0.2em]">{active.roomCode}</p>
              <a className="text-sm underline" href={`/play?room=${active.roomCode}`} target="_blank" rel="noreferrer">Open a Chromebook</a>
            </div>
          </div>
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
                <Button className="h-12" onClick={director.spinWheel} disabled={active.phaseState.minigameStarted}>Spin the wheel</Button>
                <Button className="h-12" onClick={director.startMinigame} disabled={!active.phaseState.wheelResult || active.phaseState.minigameStarted}>
                  Start {active.phaseState.wheelResult ? MINIGAME_LABEL[active.phaseState.wheelResult] : 'minigame'}
                </Button>
                <Button className="h-12" variant="outline" onClick={director.endMinigame}>Continue to Act 3</Button>
              </div>
              {active.phaseState.boss ? (
                <p className="text-sm">
                  {active.phaseState.boss.bossName}: damage {Math.round(active.phaseState.boss.damageA)} – {Math.round(active.phaseState.boss.damageB)}.
                  A correct answer deals 100 ÷ players on that team.
                  {active.phaseState.boss.lastHits?.[0]
                    ? ` Latest hit: ${active.phaseState.boss.lastHits[0].playerName} (${active.phaseState.boss.lastHits[0].teamName}).`
                    : ''}
                </p>
              ) : null}
              {active.phaseState.sabotage ? <p className="text-sm">Power meters {Math.round(active.phaseState.sabotage.meterA)}% – {Math.round(active.phaseState.sabotage.meterB)}%. Full meter unlocks Blizzard, Scramble, or a 15% Point Heist.</p> : null}
              {active.phaseState.relay?.locked ? <p className="text-sm">Relay locked by {active.phaseState.relay.winnerTeamId === active.teamAId ? active.teamAName : active.teamBName}.</p> : null}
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
                    <Button className="h-12 bg-teal text-paper hover:bg-teal/90" onClick={director.beginWager}>Final wager</Button>
                  </div>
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
                  <Button className="h-12" onClick={director.revealWager} disabled={active.phaseState.wager.questionRevealed}>Reveal the plot question</Button>
                  <p className="flex flex-wrap items-center gap-2 text-sm text-ink/70">
                    {active.phaseState.wager.questionRevealed ? (
                      'Teams have 25 seconds to type one shared answer. A partial name such as “harry p.” can still be correct. Projector scores stay put until both teams are judged.'
                    ) : (
                      <>
                        <BookCover
                          title={active.phaseState.wager.bookTitle}
                          imageUrl={coverForTitle(shelf, active.phaseState.wager.bookTitle)}
                          className="h-10 w-8"
                        />
                        <span>Book on screen: {active.phaseState.wager.bookTitle}. Teams lock a secret percent, then you reveal the question.</span>
                      </>
                    )}
                  </p>
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink/50">
                    Judge answers · mirrored for a host facing the teams (B left, A right)
                  </p>
                  <div className="grid gap-3 md:grid-cols-2">
                    <Judgment
                      label="Team B"
                      team={active.teamBName ?? 'Team B'}
                      percent={active.phaseState.wager.percentB}
                      percentLocked={active.phaseState.wager.lockedB}
                      text={active.phaseState.wager.answerTextB}
                      by={active.phaseState.wager.answerByB}
                      locked={active.phaseState.wager.answerLockedB}
                      judged={active.phaseState.wager.correctB}
                      revealed={active.phaseState.wager.questionRevealed}
                      onCorrect={() => director.gradeWager('B', true)}
                      onIncorrect={() => director.gradeWager('B', false)}
                    />
                    <Judgment
                      label="Team A"
                      team={active.teamAName ?? 'Team A'}
                      percent={active.phaseState.wager.percentA}
                      percentLocked={active.phaseState.wager.lockedA}
                      text={active.phaseState.wager.answerTextA}
                      by={active.phaseState.wager.answerByA}
                      locked={active.phaseState.wager.answerLockedA}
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
            <TabsTrigger value="books">{mode === 'demo' ? 'Demo books' : '22 books'}</TabsTrigger>
            <TabsTrigger value="teams">Teams</TabsTrigger>
            <TabsTrigger value="bank">Question bank</TabsTrigger>
          </TabsList>
          <TabsContent value="bracket" className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm">Act 1 length</span>
              {([6, 7, 8] as const).map((count) => (
                <Button key={count} size="sm" variant={actLength === count ? 'default' : 'outline'} onClick={() => setActLength(count)}>{count}</Button>
              ))}
              <Button onClick={() => void generate()}>Generate / reset bracket</Button>
              {playable[0] ? <Button className="bg-teal text-paper hover:bg-teal/90" onClick={() => void launch(playable[0])}>Open first match</Button> : null}
            </div>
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
                Demo books come from the separate demo shelf in <Link className="underline-offset-4 hover:underline" to="/teachers/settings">Settings</Link>. They are not linked to the live tournament list.
              </p>
            ) : null}
            {mode === 'demo' && shelf.length === 0 ? (
              <p className="rounded-2xl border border-ink/10 bg-white p-4 text-sm text-ink/70">No demo books yet. Add some in Settings.</p>
            ) : null}
            <div className="grid gap-3 md:grid-cols-2">
              {shelf.slice().sort((a, b) => a.orderIndex - b.orderIndex).map((book) => (
                <BookEditor key={book.id} book={book} editable={mode === 'live'} />
              ))}
            </div>
          </TabsContent>
          <TabsContent value="teams" className="space-y-2">
            {teams.data.slice().sort((a, b) => a.seed - b.seed).map((team) => (
              <div key={team.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-ink/10 bg-white px-3 py-2">
                <div>
                  <p className="font-semibold">{team.name}</p>
                  <p className="text-xs text-ink/60">{(rosters[team.id] ?? []).join(', ') || `${team.memberCount} readers`} · {team.wins}-{team.losses} · {team.bracketStatus}</p>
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
            <p>{bank.length} questions in {mode} mode. {bank.filter((question) => question.usedInTournament).length} already used. Goal is {QUESTION_GOAL} per book.</p>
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

function Judgment({
  label,
  team,
  percent,
  percentLocked,
  text,
  by,
  locked,
  judged,
  revealed,
  onCorrect,
  onIncorrect,
}: {
  label: string
  team: string
  percent: number | null
  percentLocked: boolean
  text: string
  by: string | null
  locked: boolean
  judged: boolean | null
  revealed: boolean
  onCorrect: () => void
  onIncorrect: () => void
}) {
  return (
    <div className="rounded-2xl border border-ink/10 bg-paper p-3">
      <p className="font-semibold">{label}: {team}</p>
      <p className="text-sm text-ink/60">{percentLocked ? `${percent ?? 0}% wager locked` : 'Percent still open'}</p>
      <p className="mt-2 min-h-12 text-lg">“{(text ?? '').trim() || 'No answer yet'}”</p>
      <p className="text-sm text-ink/60">{locked ? 'Answer locked' : by ? `${by} is typing` : 'Waiting for an answer'}</p>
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

function BookEditor({ book, editable }: { book: Book; editable: boolean }) {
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
      {editable ? (
        <Input value={author} onChange={(event) => setAuthor(event.target.value)} onBlur={() => void store.patch('books', book.id, { author })} className="mt-2 h-10" aria-label={`${book.title} author`} />
      ) : (
        <p className="mt-2 text-sm text-ink/70">{book.author}</p>
      )}
      <p className="mt-2 text-xs text-ink/60">{editable ? `${readerLine(book)} · ${book.questionCount}/20` : 'Demo shelf'}</p>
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
