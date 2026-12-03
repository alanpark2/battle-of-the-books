import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useCountdown, useDoc } from '../lib/hooks.ts'
import { store } from '../lib/store.ts'
import type { AnswerDoc, Match, SabotageType } from '../types.ts'

function playerId() {
  const existing = sessionStorage.getItem('botb-player-id')
  if (existing) return existing
  const id = crypto.randomUUID()
  sessionStorage.setItem('botb-player-id', id)
  return id
}

export function PlayPage() {
  const [params] = useSearchParams()
  const [code, setCode] = useState((params.get('room') ?? '').toUpperCase())
  const [matchId, setMatchId] = useState<string | null>(null)
  const [name, setName] = useState(sessionStorage.getItem('botb-player-name') ?? '')
  const [joined, setJoined] = useState(false)
  const [teamId, setTeamId] = useState<string | null>(sessionStorage.getItem('botb-player-team'))
  const [error, setError] = useState<string | null>(null)
  const [lookup, setLookup] = useState(false)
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
    const id = playerId()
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
              <Button className="h-14 bg-white text-ink" onClick={() => void join(match.data!.teamAId || '')} disabled={!match.data.teamAId}>{match.data.teamAName}</Button>
              <Button className="h-14 bg-white text-ink" onClick={() => void join(match.data!.teamBId || '')} disabled={!match.data.teamBId}>{match.data.teamBName}</Button>
            </div>
            {error ? <p className="text-sm text-coral">{error}</p> : null}
          </div>
        ) : (
          <Live match={match.data} teamId={teamId} name={name.trim()} />
        )}
      </div>
    </div>
  )
}

function Live({ match, teamId, name }: { match: Match; teamId: string; name: string }) {
  const phase = match.phaseState
  const [index, setIndex] = useState(0)
  const [sent, setSent] = useState<string | null>(null)
  const [sentKey, setSentKey] = useState<string | null>(null)
  const [wager, setWager] = useState(10)
  const [cleared, setCleared] = useState(0)
  const remaining = useCountdown(phase.minigameEndsAt)
  const id = playerId()
  const assignment = phase.relay?.assignments[id]
  const pool = phase.minigame === 'boss' ? phase.boss?.pool : phase.sabotage?.pool
  const question = pool?.[index]
  const activeSabotage = phase.sabotage?.active
  const now = Date.now()
  const againstMe = Boolean(activeSabotage && activeSabotage.againstTeamId === teamId && activeSabotage.endsAt > now)
  const frosted = Boolean(againstMe && activeSabotage?.type === 'blizzard' && cleared !== activeSabotage.endsAt)
  const order = useMemo(() => {
    if (!question) return []
    if (!(againstMe && activeSabotage?.type === 'scramble')) return question.choices.map((_, choice) => choice)
    return seededOrder(question.choices.length, activeSabotage.endsAt + index)
  }, [question, againstMe, activeSabotage, index])

  useEffect(() => {
    setIndex(0)
    setSent(null)
  }, [phase.minigame, phase.minigameEndsAt])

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
    setSent(partial.kind === 'wager' ? 'Wager locked. Eyes on the big screen.' : 'Sent. Watch the score on the big screen.')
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
      {phase.minigame === 'relay' && phase.relay ? (
        <div className={againstMe && activeSabotage?.type === 'scramble' ? 'scramble' : ''}>
          <p className="text-sm uppercase tracking-[0.16em] text-gold">Book Relay {remaining ? `· ${Math.ceil(remaining / 1000)}s` : ''}</p>
          <h2 className="mt-2 font-display text-3xl">Who has the book?</h2>
          {assignment ? (
            <div className="mt-4 grid gap-2">
              {assignment.options.map((option) => (
                <Button key={option} className="h-14 bg-white text-lg text-ink" onClick={() => void send({ kind: 'relay', key: 'relay', choice: option, choiceIndex: null, wagerPercent: null })}>
                  {option}
                </Button>
              ))}
            </div>
          ) : (
            <p className="mt-4">You joined after the relay was dealt. Help your team talk it through.</p>
          )}
          {phase.relay.locked ? <p className="mt-3">Locked. Eyes up.</p> : null}
        </div>
      ) : null}
      {question && (phase.minigame === 'boss' || phase.minigame === 'sabotage') ? (
        <div className={againstMe && activeSabotage?.type === 'scramble' ? 'scramble space-y-3' : 'space-y-3'}>
          <p className="text-sm uppercase tracking-[0.16em] text-gold">
            {phase.minigame === 'boss' ? 'Boss Rush' : 'Plot Twist'} {remaining ? `· ${Math.ceil(remaining / 1000)}s` : ''}
          </p>
          <h2 className="font-display text-3xl">{question.text}</h2>
          <p className="text-sm text-paper/70">A correct answer is worth {Math.max(1, Math.round(100 / teammates))} for a team of {teammates}.</p>
          <div className="grid gap-2">
            {order.map((choice) => (
              <Button
                key={`${question.key}-${choice}`}
                className="h-14 bg-white text-ink"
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
                {question.choices[choice]}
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
      {phase.act === 3 && !phase.wager ? <Waiting title="Boss round" copy="Eyes on the big screen for the double-point questions." /> : null}
      {phase.wager ? (
        <div className="space-y-3">
          <p className="text-sm uppercase tracking-[0.16em] text-gold">Final wager</p>
          <h2 className="font-display text-4xl">{phase.wager.bookTitle}</h2>
          {(teamId === match.teamAId ? phase.wager.lockedA : phase.wager.lockedB) ? (
            <p>Your team’s wager is locked. Wait for the question on the projector.</p>
          ) : (
            <>
              <label className="block text-sm" htmlFor="wager">Wager {wager}% of your score</label>
              <input id="wager" type="range" min={0} max={50} value={wager} onChange={(event) => setWager(Number(event.target.value))} className="w-full" />
              <Button className="h-12 bg-gold text-ink" onClick={() => void send({ kind: 'wager', key: 'wager', choice: `${wager}%`, choiceIndex: null, wagerPercent: wager })}>
                Lock wager
              </Button>
            </>
          )}
          {phase.wager.questionRevealed ? <p>The question is on the big screen. No more buttons — the host judges it.</p> : null}
        </div>
      ) : null}
      {againstMe && activeSabotage?.type === 'heist' ? <p className="mt-4 text-xl text-gold">Point Heist — 15% of your score just changed hands.</p> : null}
      {sent && (sentKey === 'relay' || sentKey === 'wager' || sentKey === question?.key || sentKey?.startsWith('blizzard') || sentKey?.startsWith('scramble') || sentKey?.startsWith('heist')) ? (
        <p className="mt-4 text-sm text-tide">{sent}</p>
      ) : null}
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
