import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { BookCover, coverForTitle } from '../components/BookCover.tsx'
import { booksForMode } from '../lib/books.ts'
import { useCountdown, useDoc, useQuery } from '../lib/hooks.ts'
import { useStudentSession } from '../lib/studentSession.tsx'
import { store } from '../lib/store.ts'
import type { AnswerDoc, Book, DemoBook, Match, SabotageType } from '../types.ts'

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
  const shelf = booksForMode(books.data, demoBooks.data, match.mode)
  const assignment = phase.relay?.assignments[id]
  const pool = phase.minigame === 'boss' ? phase.boss?.pool : phase.sabotage?.pool
  const question = pool?.[index]
  const activeSabotage = phase.sabotage?.active
  const now = Date.now()
  const againstMe = Boolean(activeSabotage && activeSabotage.againstTeamId === teamId && activeSabotage.endsAt > now)
  const frosted = Boolean(againstMe && activeSabotage?.type === 'blizzard' && cleared !== activeSabotage.endsAt)
  const scrambled = Boolean(againstMe && activeSabotage?.type === 'scramble')
  const order = useMemo(() => {
    if (!question) return []
    if (!scrambled || !activeSabotage) return question.choices.map((_, choice) => choice)
    return seededOrder(question.choices.length, activeSabotage.endsAt + index + scrambleTick * 97)
  }, [question, scrambled, activeSabotage, index, scrambleTick])

  useEffect(() => {
    setIndex(0)
    setSent(null)
  }, [phase.minigame, phase.minigameEndsAt])

  useEffect(() => {
    if (!scrambled) {
      setScrambleTick(0)
      return
    }
    const timer = window.setInterval(() => setScrambleTick((value) => value + 1), 650)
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
          <p className="text-sm uppercase tracking-[0.16em] text-gold">Book Relay {remaining ? `· ${Math.ceil(remaining / 1000)}s` : ''}</p>
          <h2 className={`mt-2 font-display text-3xl ${scrambled ? 'scramble-glitch' : ''}`}>Who has the book?</h2>
          {assignment ? (
            <div className="mt-4 grid gap-2">
              {(scrambled
                ? seededOrder(assignment.options.length, (activeSabotage?.endsAt ?? 0) + scrambleTick * 91).map((slot) => assignment.options[slot])
                : assignment.options
              ).map((option) => (
                <Button key={`${option}-${scrambleTick}`} className="h-auto min-h-14 justify-start gap-3 whitespace-normal bg-white py-3 text-left text-lg text-ink" onClick={() => void send({ kind: 'relay', key: 'relay', choice: option, choiceIndex: null, wagerPercent: null })}>
                  <BookCover title={option} imageUrl={coverForTitle(shelf, option)} className="h-12 w-9" />
                  <span className={scrambled ? 'scramble-glitch' : undefined}>{option}</span>
                </Button>
              ))}
            </div>
          ) : (
            <p className="mt-4">You joined after the relay was dealt. Help your team talk it through.</p>
          )}
          {phase.relay.locked ? <p className="mt-3">Locked. Eyes up.</p> : null}
        </div>
      ) : null}
      {phase.act === 2 && question && (phase.minigame === 'boss' || phase.minigame === 'sabotage') ? (
        <div className={scrambled ? 'scramble space-y-3' : 'space-y-3'}>
          {scrambled ? <p className="scramble-banner">Scramble! Buttons reshuffle — stay sharp</p> : null}
          <p className="text-sm uppercase tracking-[0.16em] text-gold">
            {phase.minigame === 'boss' ? 'Boss Rush' : 'Plot Twist'} {remaining ? `· ${Math.ceil(remaining / 1000)}s` : ''}
          </p>
          <h2 className={`font-display text-3xl ${scrambled ? 'scramble-glitch' : ''}`}>{question.text}</h2>
          <p className="text-sm text-paper/70">A correct answer is worth {Math.max(1, Math.round(100 / teammates))} for a team of {teammates}.</p>
          <div className="grid gap-2">
            {order.map((choice) => (
              <Button
                key={`${question.key}-${choice}-${scrambleTick}`}
                className="h-auto min-h-14 whitespace-normal bg-white py-3 text-left text-base text-ink"
                onClick={() => {
                  void send({
                    kind: phase.minigame === 'boss' ? 'boss' : 'sabotage',
                    key: question.key,
                    choice: question.choices[choice],
                    choiceIndex: choice,
                    wagerPercent: null,
                  })
                  setIndex((value) => value + 1)
                }}
              >
                <span className={scrambled ? 'scramble-glitch' : undefined}>{question.choices[choice]}</span>
              </Button>
            ))}
          </div>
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
  const remote = (mine ? wager?.answerTextA : wager?.answerTextB) ?? ''
  const by = mine ? wager?.answerByA : wager?.answerByB
  const textLocked = Boolean(mine ? wager?.answerLockedA : wager?.answerLockedB)
  const percentLocked = Boolean(mine ? wager?.lockedA : wager?.lockedB)
  const percent = mine ? wager?.percentA : wager?.percentB
  const [draft, setDraft] = useState(remote)
  const [focused, setFocused] = useState(false)
  const draftRef = useRef(draft)
  const timer = useRef<number | null>(null)
  const lockedSent = useRef(false)
  const sendRef = useRef(onSend)
  draftRef.current = draft
  sendRef.current = onSend
  const remaining = useCountdown(wager?.questionRevealed && !wager.resolved ? wager.answerEndsAt : null)
  const seconds = remaining === null ? null : Math.ceil(remaining / 1000)

  useEffect(() => {
    if (textLocked || !focused) setDraft(remote)
  }, [remote, focused, textLocked])

  useEffect(() => {
    if (!wager?.questionRevealed || textLocked || lockedSent.current) return
    if (remaining === null || remaining > 0) return
    lockedSent.current = true
    if (timer.current) window.clearTimeout(timer.current)
    void sendRef.current({ kind: 'wager', key: 'wager-lock', choice: draftRef.current, choiceIndex: null, wagerPercent: null })
  }, [remaining, textLocked, wager?.questionRevealed])

  if (!wager) return null

  function publish(value: string, lock: boolean) {
    if (timer.current) {
      window.clearTimeout(timer.current)
      timer.current = null
    }
    if (lock) lockedSent.current = true
    void sendRef.current({
      kind: 'wager',
      key: lock ? 'wager-lock' : 'wager-text',
      choice: value,
      choiceIndex: null,
      wagerPercent: null,
    })
  }

  return (
    <div className="space-y-3">
      <p className="text-sm uppercase tracking-[0.16em] text-gold">Final wager</p>
      <h2 className="flex items-center gap-3 font-display text-4xl">
        <BookCover title={wager.bookTitle} imageUrl={coverForTitle(books, wager.bookTitle)} className="h-16 w-12" />
        <span>{wager.bookTitle}</span>
      </h2>
      {!wager.questionRevealed ? (
        percentLocked ? (
          <p>Your team locked {percent ?? 0}%. When the question appears, write one answer together.</p>
        ) : (
          <>
            <label className="block text-sm" htmlFor="wager">Wager {wagerPercent}% of your score</label>
            <input id="wager" type="range" min={0} max={50} value={wagerPercent} onChange={(event) => onWagerPercent(Number(event.target.value))} className="w-full" />
            <Button className="h-12 bg-gold text-ink" onClick={() => void onSend({ kind: 'wager', key: 'wager', choice: `${wagerPercent}%`, choiceIndex: null, wagerPercent })}>
              Lock wager
            </Button>
            <p className="text-sm text-paper/70">Lock the percent before the question. Then the whole team shares one typed answer.</p>
          </>
        )
      ) : (
        <>
          <p className="font-display text-5xl">{wager.resolved ? 'Judged' : seconds}</p>
          <p className="text-xl">{wager.question?.text}</p>
          <label className="block text-sm" htmlFor="team-answer">One answer for the whole team</label>
          <Textarea
            id="team-answer"
            value={textLocked ? remote : draft}
            maxLength={180}
            readOnly={textLocked || wager.resolved}
            className="min-h-24 bg-white text-lg text-ink"
            placeholder="Type the team's answer"
            onFocus={() => setFocused(true)}
            onBlur={() => {
              setFocused(false)
              if (!textLocked && !wager.resolved && draftRef.current !== remote) publish(draftRef.current, false)
            }}
            onChange={(event) => {
              const value = event.target.value
              setDraft(value)
              draftRef.current = value
              if (textLocked || wager.resolved) return
              if (timer.current) window.clearTimeout(timer.current)
              timer.current = window.setTimeout(() => {
                timer.current = null
                void sendRef.current({
                  kind: 'wager',
                  key: 'wager-text',
                  choice: value,
                  choiceIndex: null,
                  wagerPercent: null,
                })
              }, 400)
            }}
          />
          <p className="text-sm text-paper/70">
            {textLocked
              ? 'Locked. The host can accept a partial name or a typo.'
              : by
                ? `${by} is writing. Anyone on your team can change it until you lock.`
                : 'Anyone on your team can type. Teammates see it as you go.'}
          </p>
          {textLocked || wager.resolved ? null : (
            <Button className="h-12 bg-gold text-ink" onClick={() => publish(draftRef.current, true)}>Lock team answer</Button>
          )}
          {wager.resolved ? <p>Judged. Eyes on the big screen for the score.</p> : null}
        </>
      )}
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
