import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { BookCover, coverForTitle } from '../components/BookCover.tsx'
import { BOSS_HIT_PERCENT } from '../lib/bossFight.ts'
import { booksForMode, shelfNoun, usesTopics } from '../lib/books.ts'
import { useCountdown, useDoc, useQuery } from '../lib/hooks.ts'
import { useStudentSession } from '../lib/studentSession.tsx'
import { store } from '../lib/store.ts'
import { majorityPercent } from '../lib/wagerVote.ts'
import type { AnswerDoc, Book, DemoBook, HistoryTopic, Match, SabotageType } from '../types.ts'

export function PlayPage() {
  const [params] = useSearchParams()
  const [code, setCode] = useState((params.get('room') ?? '').toUpperCase())
  const [matchId, setMatchId] = useState<string | null>(null)
  const [name, setName] = useState(sessionStorage.getItem('botb-player-name') ?? '')
  const [joined, setJoined] = useState(false)
  const [teamId, setTeamId] = useState<string | null>(sessionStorage.getItem('botb-player-team'))
  const [error, setError] = useState<string | null>(null)
  const [lookup, setLookup] = useState(false)
  const student = useStudentSession()
  const match = useDoc<Match>('matches', matchId)

  async function findRoom() {
    setLookup(true)
    setError(null)
    try {
      const found = await store.list<Match>('matches', [{ field: 'roomCode', value: code.trim().toUpperCase() }])
      const live = found.find((item) => item.status === 'active') ?? found[0]
      if (!live) {
        setError('No room uses that code.')
        setMatchId(null)
        return
      }
      setMatchId(live.id)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not look up that room.')
    } finally {
      setLookup(false)
    }
  }

  async function join(nextTeam: string) {
    if (!match.data || !name.trim()) {
      setError('Type your name first.')
      return
    }
    if (!student.uid) {
      setError(student.error || 'This Chromebook is still connecting.')
      return
    }
    const id = student.uid
    setError(null)
    await store.patch('matches', match.data.id, {
      [`connectedPlayers.${id}`]: { name: name.trim(), teamId: nextTeam, joinedAt: Date.now() },
    })
    sessionStorage.setItem('botb-player-name', name.trim())
    sessionStorage.setItem('botb-player-team', nextTeam)
    setTeamId(nextTeam)
    setJoined(true)
  }

  return (
    <div className="stage min-h-screen px-4 py-8 text-paper">
      <div className="mx-auto max-w-xl">
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Chromebook</p>
        <h1 className="mt-2 font-display text-5xl">
          {joined && match.data ? (teamId === match.data.teamAId ? match.data.teamAName : match.data.teamBName) : 'Join the room'}
        </h1>
        {student.error ? <p className="mt-4 text-sm text-coral">{student.error}</p> : null}
        {!student.ready ? <p className="mt-4 text-sm text-paper/70">Connecting this Chromebook…</p> : null}
        {!matchId || !match.data ? (
          <div className="mt-6 space-y-3">
            <Input
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase().slice(0, 4))}
              className="h-16 bg-white text-center font-display text-3xl tracking-[0.3em] text-ink"
              aria-label="Room code"
              maxLength={4}
            />
            <Button className="h-12 w-full bg-gold text-ink hover:bg-gold-2" disabled={lookup || code.length < 4} onClick={() => void findRoom()}>
              {lookup ? 'Looking…' : 'Find room'}
            </Button>
            {error ? <p className="text-sm text-coral">{error}</p> : null}
          </div>
        ) : !joined || !teamId ? (
          <div className="mt-6 space-y-3">
            <p className="text-lg">{match.data.teamAName} vs {match.data.teamBName}</p>
            <Input value={name} onChange={(event) => setName(event.target.value)} className="h-12 bg-white text-ink" placeholder="Your name" aria-label="Your name" />
            <div className="grid gap-2 sm:grid-cols-2">
              <Button
                className="h-14 whitespace-normal bg-gold px-3 text-base font-semibold text-ink hover:bg-gold-2"
                onClick={() => void join(match.data!.teamAId || '')}
                disabled={!match.data.teamAId}
              >
                {match.data.teamAName || 'Team A'}
              </Button>
              <Button
                className="h-14 whitespace-normal bg-gold px-3 text-base font-semibold text-ink hover:bg-gold-2"
                onClick={() => void join(match.data!.teamBId || '')}
                disabled={!match.data.teamBId}
              >
                {match.data.teamBName || 'Team B'}
              </Button>
            </div>
            {error ? <p className="text-sm text-coral">{error}</p> : null}
          </div>
        ) : student.uid ? (
          <Live match={match.data} teamId={teamId} name={name.trim()} playerId={student.uid} />
        ) : (
          <p className="mt-4">Connecting this Chromebook…</p>
        )}
      </div>
    </div>
  )
}

function Live({ match, teamId, name, playerId }: { match: Match; teamId: string; name: string; playerId: string }) {
  const phase = match.phaseState
  const [index, setIndex] = useState(0)
  const [sent, setSent] = useState<string | null>(null)
  const [sentKey, setSentKey] = useState<string | null>(null)
  const [wager, setWager] = useState(10)
  const [cleared, setCleared] = useState(0)
  const [scrambleTick, setScrambleTick] = useState(0)
  const remaining = useCountdown(phase.minigameEndsAt)
  const id = playerId
  const books = useQuery<Book>('books', [])
  const demoBooks = useQuery<DemoBook>('demoBooks', [])
  const historyTopics = useQuery<HistoryTopic>('historyBooks', [])
  const shelf = booksForMode(books.data, demoBooks.data, match.mode, historyTopics.data)
  const topicish = usesTopics(match.mode)
  const noun = shelfNoun(match.mode)
  const assignment = phase.relay?.assignments[id]
  const pool = phase.minigame === 'boss' ? phase.boss?.pool : phase.sabotage?.pool
  const question = pool?.[index]
  const activeSabotage = phase.sabotage?.active
  const now = Date.now()
  const againstMe = Boolean(activeSabotage && activeSabotage.againstTeamId === teamId && activeSabotage.endsAt > now)
  const frosted = Boolean(againstMe && activeSabotage?.type === 'blizzard' && cleared !== activeSabotage.endsAt)
  const scrambled = Boolean(againstMe && activeSabotage?.type === 'scramble')
  const bossFrozenUntil = phase.boss?.frozenUntil?.[id] ?? 0
  const bossFrozen = Boolean(phase.minigame === 'boss' && bossFrozenUntil > now)
  const bossFreezeLeft = useCountdown(bossFrozen ? bossFrozenUntil : null)
  const bossKo = Boolean(phase.boss?.winnerSide)

  useEffect(() => {
    setIndex(0)
    setSent(null)
  }, [phase.minigame, phase.minigameEndsAt, phase.relay?.round])

  useEffect(() => {
    if (!scrambled) {
      setScrambleTick(0)
      return
    }
    const timer = window.setInterval(() => setScrambleTick((value) => value + 1), 700)
    return () => window.clearInterval(timer)
  }, [scrambled, activeSabotage?.endsAt])

  async function send(partial: Omit<AnswerDoc, 'id' | 'playerId' | 'playerName' | 'teamId' | 'at'>) {
    const answer: AnswerDoc = {
      id: crypto.randomUUID(),
      playerId: id,
      playerName: name,
      teamId,
      at: Date.now(),
      ...partial,
    }
    await store.addAnswer(match.id, answer)
    if (partial.key === 'wager-text') return
    if (partial.key === 'wager') setSent('Wager locked. The question comes next.')
    else if (partial.key === 'wager-lock') setSent('Answer locked. The host will judge it.')
    else setSent('Sent. Watch the score on the big screen.')
    setSentKey(partial.key)
  }

  const teammates = Object.values(match.connectedPlayers).filter((player) => player.teamId === teamId).length || 1

  return (
    <div className="relative mt-6">
      {frosted && activeSabotage ? (
        <button className="frost-screen absolute inset-0 z-20 rounded-3xl text-ink" onClick={() => setCleared(activeSabotage.endsAt)}>
          <span className="block px-6 py-16 font-display text-4xl">Blizzard. Tap to clear the frost.</span>
        </button>
      ) : null}
      {bossFrozen ? (
        <div className="absolute inset-0 z-30 grid place-items-center rounded-3xl bg-[#1a0508]/95 px-6 text-center text-paper">
          <div>
            <p className="text-sm uppercase tracking-[0.2em] text-coral">Fatal wound</p>
            <p className="mt-3 font-display text-7xl tabular-nums text-coral">
              {bossFreezeLeft === null ? '…' : Math.max(1, Math.ceil(bossFreezeLeft / 1000))}
            </p>
            <p className="mt-3 text-xl">Two misses in a row. This Chromebook is down.</p>
          </div>
        </div>
      ) : null}
      {match.status === 'completed' ? (
        <p className="font-display text-4xl">Match over. Watch the bracket on the big screen.</p>
      ) : null}
      {match.status === 'active' && phase.act === 1 ? (
        <Waiting title="Eyes on the big screen" copy="Buzzer round. Use the Eggspert. This Chromebook stays quiet until Act 2." />
      ) : null}
      {phase.act === 2 && !phase.minigameStarted ? (
        <Waiting title="Wheel’s spinning" copy="Watch the projector. Your buttons unlock when the minigame starts." />
      ) : null}
      {phase.act === 2 && phase.minigame === 'relay' && phase.relay ? (
        <div className={scrambled ? 'scramble' : ''}>
          {scrambled ? <p className="scramble-banner">Scramble! Answers keep jumping</p> : null}
          <p className="text-sm uppercase tracking-[0.16em] text-gold">
            {topicish ? `${noun[0].toUpperCase()}${noun.slice(1)} Relay` : 'Book Relay'} · round {phase.relay.round || 1}
            {remaining ? ` · ${Math.ceil(remaining / 1000)}s` : ''}
          </p>
          <h2 className={`mt-2 font-display text-3xl ${scrambled ? 'scramble-glitch' : ''}`}>{phase.relay.prompt || 'Who has the book?'}</h2>
          {phase.relay.locked ? (
            <p className="mt-4 text-lg text-gold">
              Locked by {phase.relay.winnerTeamId === match.teamAId ? match.teamAName : match.teamBName}. Next prompt coming while the timer runs…
            </p>
          ) : assignment ? (
            <DualChoiceBoard
              key={`relay-${phase.relay.round}-${phase.relay.prompt}`}
              scrambled={scrambled}
              scrambleTick={scrambleTick}
              seed={activeSabotage?.endsAt ?? phase.relay.round}
              options={assignment.options}
              correctOption={null}
              cover
              books={shelf}
              onPick={(option) => void send({ kind: 'relay', key: `relay-${phase.relay?.round || 1}`, choice: option, choiceIndex: null, wagerPercent: null })}
            />
          ) : (
            <p className="mt-4">You joined after the relay was dealt. Help your team talk it through.</p>
          )}
        </div>
      ) : null}
      {phase.act === 2 && bossKo ? (
        <Waiting title="K.O." copy="Eyes on the big screen. Your host will continue to Act 3." />
      ) : null}
      {phase.act === 2 && question && !bossKo && (phase.minigame === 'boss' || phase.minigame === 'sabotage') ? (
        <div className={scrambled ? 'scramble space-y-3' : 'space-y-3'}>
          {scrambled ? <p className="scramble-banner">Scramble! Buttons scatter and keep moving</p> : null}
          <p className="text-sm uppercase tracking-[0.16em] text-gold">
            {phase.minigame === 'boss' ? 'Boss Rush' : 'Plot Twist'} {remaining ? `· ${Math.ceil(remaining / 1000)}s` : ''}
          </p>
          <h2 className={`font-display text-3xl ${scrambled ? 'scramble-glitch' : ''}`}>{question.text}</h2>
          <p className="text-sm text-paper/70">
            {phase.minigame === 'boss'
              ? `Two answers at a time. Correct deals ~${(BOSS_HIT_PERCENT / teammates).toFixed(1)}% HP to the other fighter and scores ${Math.max(1, Math.round(100 / teammates))}. A miss hurts your own fighter; two misses freeze this Chromebook.`
              : `Two answers at a time. A miss brings in the next choice. Correct is worth ${Math.max(1, Math.round(100 / teammates))} for a team of ${teammates}.`}
          </p>
          <DualChoiceBoard
            key={question.key}
            scrambled={scrambled}
            scrambleTick={scrambleTick}
            seed={(activeSabotage?.endsAt ?? 1) + index}
            options={question.choices}
            correctOption={question.choices[question.correctIndex] ?? null}
            onPick={(label, choiceIndex) => {
              if (bossFrozen || bossKo) return
              void send({
                kind: phase.minigame === 'boss' ? 'boss' : 'sabotage',
                key: question.key,
                choice: label,
                choiceIndex,
                wagerPercent: null,
              })
              if (choiceIndex === question.correctIndex) setIndex((value) => value + 1)
            }}
          />
          {phase.minigame === 'sabotage' && phase.sabotage ? (
            <Power
              meter={teamId === match.teamAId ? phase.sabotage.meterA : phase.sabotage.meterB}
              disabled={Boolean(againstMe)}
              onCast={(type) => void send({ kind: 'power', key: `${type}-${Date.now()}`, choice: type, choiceIndex: null, wagerPercent: null })}
            />
          ) : null}
        </div>
      ) : null}
      {phase.act === 2 && phase.minigameStarted && pool && !question && (phase.minigame === 'boss' || phase.minigame === 'sabotage') ? (
        <Waiting title="Stack cleared" copy="Eyes on the big screen. Your teammates can keep tapping." />
      ) : null}
      {phase.act === 3 && !phase.wager ? <Waiting title="Boss round" copy="Eyes on the big screen for the double-point questions." /> : null}
      {phase.wager ? (
        <FinalWager match={match} books={shelf} teamId={teamId} wagerPercent={wager} onWagerPercent={setWager} onSend={send} />
      ) : null}
      {againstMe && activeSabotage?.type === 'heist' ? <p className="mt-4 text-xl text-gold">Point Heist — 15% of your score just changed hands.</p> : null}
      {sent && ((sentKey === 'wager' && !phase.wager?.questionRevealed) || sentKey === 'wager-lock' || (phase.act === 2 && (sentKey === 'relay' || sentKey === question?.key || sentKey?.startsWith('blizzard') || sentKey?.startsWith('scramble') || sentKey?.startsWith('heist')))) ? (
        <p className="mt-4 text-sm text-tide">{sent}</p>
      ) : null}
    </div>
  )
}

function FinalWager({
  match,
  books,
  teamId,
  wagerPercent,
  onWagerPercent,
  onSend,
}: {
  match: Match
  books: Book[]
  teamId: string
  wagerPercent: number
  onWagerPercent: (value: number) => void
  onSend: (partial: Omit<AnswerDoc, 'id' | 'playerId' | 'playerName' | 'teamId' | 'at'>) => Promise<void>
}) {
  const wager = match.phaseState.wager
  const mine = teamId === match.teamAId
  const votes = (mine ? wager?.votesA : wager?.votesB) ?? {}
  const teamPercent = majorityPercent(votes)
  const votingClosed = Boolean(mine ? wager?.lockedA : wager?.lockedB) || Boolean(wager?.questionRevealed)
  const [draft, setDraft] = useState('')
  const [voted, setVoted] = useState(false)
  const draftRef = useRef(draft)
  const sendRef = useRef(onSend)
  draftRef.current = draft
  sendRef.current = onSend
  const remaining = useCountdown(wager?.questionRevealed && !wager.resolved ? wager.answerEndsAt : null)
  const seconds = remaining === null ? null : Math.ceil(remaining / 1000)

  useEffect(() => {
    if (!wager?.questionRevealed || wager.resolved) return
    if (remaining === null || remaining > 0) return
    if (!draftRef.current.trim()) return
    void sendRef.current({ kind: 'wager', key: 'wager-text', choice: draftRef.current, choiceIndex: null, wagerPercent: null })
  }, [remaining, wager?.questionRevealed, wager?.resolved])

  if (!wager) return null
  const voteCount = Object.keys(votes).length

  return (
    <div className="space-y-3">
      <p className="text-sm uppercase tracking-[0.16em] text-gold">Final wager</p>
      <h2 className="flex items-center gap-3 font-display text-4xl">
        <BookCover title={wager.bookTitle} imageUrl={coverForTitle(books, wager.bookTitle)} className="h-16 w-12" />
        <span>{wager.bookTitle}</span>
      </h2>
      {!wager.questionRevealed ? (
        <>
          <p className="text-lg">
            Team wager so far:{' '}
            <strong>{teamPercent === null ? 'no votes yet' : `${teamPercent}%`}</strong>
            {voteCount ? ` · ${voteCount} vote${voteCount === 1 ? '' : 's'}` : ''}
          </p>
          {votingClosed ? (
            <p>Voting is closed. Wait for the plot question.</p>
          ) : (
            <>
              <label className="block text-sm" htmlFor="wager">Your vote: {wagerPercent}% of your score</label>
              <input id="wager" type="range" min={0} max={50} value={wagerPercent} onChange={(event) => onWagerPercent(Number(event.target.value))} className="w-full" />
              <Button
                className="h-12 bg-gold text-ink"
                onClick={() => {
                  setVoted(true)
                  void onSend({ kind: 'wager', key: 'wager', choice: `${wagerPercent}%`, choiceIndex: null, wagerPercent })
                }}
              >
                {voted ? 'Update my wager vote' : 'Submit my wager vote'}
              </Button>
              <p className="text-sm text-paper/70">Everyone on the team votes. Chromebooks show the most common percent. The host freezes that number when revealing the question.</p>
            </>
          )}
        </>
      ) : (
        <>
          <p className="font-display text-5xl">{wager.resolved ? 'Judged' : seconds}</p>
          <p className="text-sm text-gold">Team wager locked at {mine ? wager.percentA : wager.percentB}%</p>
          <p className="text-xl">{wager.question?.text}</p>
          <label className="block text-sm" htmlFor="team-answer">Your answer (everyone can submit)</label>
          <Textarea
            id="team-answer"
            value={draft}
            maxLength={180}
            readOnly={wager.resolved}
            className="min-h-24 bg-white text-lg text-ink"
            placeholder="Type your answer"
            onChange={(event) => {
              setDraft(event.target.value)
              draftRef.current = event.target.value
            }}
          />
          <p className="text-sm text-paper/70">Submit your own answer. The host sees every submission in order and can credit the first good one.</p>
          {wager.resolved ? (
            <p>Judged. Eyes on the big screen for the score.</p>
          ) : (
            <Button
              className="h-12 bg-gold text-ink"
              disabled={!draft.trim()}
              onClick={() => void onSend({ kind: 'wager', key: 'wager-text', choice: draft.trim(), choiceIndex: null, wagerPercent: null })}
            >
              Submit my answer
            </Button>
          )}
        </>
      )}
    </div>
  )
}

function DualChoiceBoard({
  options,
  onPick,
  scrambled,
  scrambleTick,
  seed,
  correctOption,
  cover,
  books,
}: {
  options: string[]
  onPick: (option: string, choiceIndex: number) => void
  scrambled: boolean
  scrambleTick: number
  seed: number
  correctOption: string | null
  cover?: boolean
  books?: Book[]
}) {
  const [queue, setQueue] = useState(() => seededOrder(options.length, seed || 1))
  useEffect(() => {
    setQueue(seededOrder(options.length, seed || 1))
  }, [options.join('|'), seed])

  const visible = queue.slice(0, 2)
  const scatter = useMemo(() => {
    if (!scrambled) return visible.map(() => ({ top: 0, left: 0 }))
    return visible.map((_, slot) => {
      const wobble = scrambleTick + slot * 3
      return {
        top: 8 + ((wobble * 37) % 55),
        left: 4 + ((wobble * 53 + slot * 17) % 60),
      }
    })
  }, [scrambled, scrambleTick, visible])

  return (
    <div className={scrambled ? 'relative mt-4 min-h-64' : 'mt-4 grid gap-2'}>
      {visible.map((choiceIndex, slot) => {
        const option = options[choiceIndex]
        if (!option) return null
        const style = scrambled
          ? {
              position: 'absolute' as const,
              top: `${scatter[slot]?.top ?? 10}%`,
              left: `${scatter[slot]?.left ?? 10}%`,
              width: 'min(70%, 16rem)',
              transition: 'top 0.65s ease, left 0.65s ease',
              zIndex: 2 + slot,
            }
          : undefined
        return (
          <Button
            key={`${option}-${choiceIndex}-${slot}`}
            style={style}
            className="h-auto min-h-14 justify-start gap-3 whitespace-normal bg-white py-3 text-left text-lg text-ink"
            onClick={() => {
              onPick(option, choiceIndex)
              // Keep the correct answer on-screen until the next prompt. Wrong picks slide the next option in.
              if (correctOption !== null && option === correctOption) return
              setQueue((current) => current.filter((item) => item !== choiceIndex))
            }}
          >
            {cover && books ? <BookCover title={option} imageUrl={coverForTitle(books, option)} className="h-12 w-9" /> : null}
            <span className={scrambled ? 'scramble-glitch' : undefined}>{option}</span>
          </Button>
        )
      })}
    </div>
  )
}

function Waiting({ title, copy }: { title: string; copy: string }) {
  return (
    <div>
      <h2 className="font-display text-5xl">{title}</h2>
      <p className="mt-3 text-lg text-paper/80">{copy}</p>
    </div>
  )
}

function Power({ meter, onCast, disabled }: { meter: number; onCast: (type: SabotageType) => void; disabled: boolean }) {
  const ready = meter >= 100 && !disabled
  return (
    <div className="rounded-2xl bg-white/10 p-3">
      <p className="text-sm">Team power {Math.round(meter)}%</p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
        <div className="h-full bg-gold" style={{ width: `${Math.min(100, meter)}%` }} />
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {(['blizzard', 'scramble', 'heist'] as const).map((type) => (
          <Button key={type} disabled={!ready} className="bg-gold text-ink" onClick={() => onCast(type)}>
            {type}
          </Button>
        ))}
      </div>
    </div>
  )
}

function seededOrder(length: number, seed: number) {
  const order = Array.from({ length }, (_, index) => index)
  let state = seed || 1
  for (let index = order.length - 1; index > 0; index -= 1) {
    state = (state * 16807) % 2147483647
    const swap = state % (index + 1)
    const current = order[index]
    order[index] = order[swap]
    order[swap] = current
  }
  return order
}
