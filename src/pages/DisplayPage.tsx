import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Volume2, VolumeX } from 'lucide-react'
import { BookCover, coverForTitle } from '../components/BookCover.tsx'
import { BracketBoard } from '../components/BracketBoard.tsx'
import { Confetti } from '../components/Confetti.tsx'
import { booksForMode } from '../lib/books.ts'
import { MINIGAME_LABEL } from '../lib/constants.ts'
import { useCountdown, useDoc, useQuery } from '../lib/hooks.ts'
import { isMuted, playFanfare, playReveal, playTick, playWheel, resumeAudio, setMuted } from '../lib/sounds.ts'
import type { Book, DemoBook, Match, SessionDoc, Team } from '../types.ts'

export function DisplayPage() {
  const session = useDoc<SessionDoc>('session', 'live')
  const mode = session.data?.mode ?? 'demo'
  const matches = useQuery<Match>('matches', [{ field: 'mode', value: mode }])
  const teams = useQuery<Team>('teams', [{ field: 'mode', value: mode }])
  const books = useQuery<Book>('books', [])
  const demoBooks = useQuery<DemoBook>('demoBooks', [])
  const active = matches.data.find((match) => match.id === session.data?.activeMatchId) ?? null
  const [victory, setVictory] = useState(false)
  const [muted, setMutedState] = useState(isMuted())
  const [board, setBoard] = useState<Match[] | null>(null)
  const previous = useRef<string | null>(null)
  const snapshot = useRef<Match[] | null>(null)
  const lastSecond = useRef<number | null>(null)
  const remaining = useCountdown(clockOf(active))

  useEffect(() => {
    if (active?.status === 'active') snapshot.current = matches.data
  }, [active?.status, matches.data])

  useEffect(() => {
    if (!active) return
    const key = `${active.id}:${active.status}`
    if (active.status === 'completed' && previous.current === `${active.id}:active`) {
      setVictory(true)
      playFanfare()
      const timer = window.setTimeout(() => {
        setBoard(snapshot.current)
        setVictory(false)
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => setBoard(null))
        })
      }, 7000)
      previous.current = key
      return () => window.clearTimeout(timer)
    }
    previous.current = key
  }, [active?.id, active?.status])

  useEffect(() => {
    if (active?.phaseState.question?.id) playReveal()
  }, [active?.phaseState.question?.id])

  useEffect(() => {
    if (!active?.phaseState.wheelSpinning) return
    const pulse = window.setInterval(() => playWheel(), 160)
    const stop = window.setTimeout(() => window.clearInterval(pulse), 4200)
    return () => {
      window.clearInterval(pulse)
      window.clearTimeout(stop)
    }
  }, [active?.phaseState.spinStartedAt, active?.phaseState.wheelSpinning])

  useEffect(() => {
    if (remaining === null) return
    const second = Math.ceil(remaining / 1000)
    if (second <= 5 && second !== lastSecond.current) playTick()
    lastSecond.current = second
  }, [remaining])

  const showingMatch = active?.status === 'active'
  const shownMatches = board ?? matches.data

  return (
    <div className="stage relative min-h-screen overflow-hidden text-paper" onClick={() => resumeAudio()}>
      <button
        className="absolute top-4 right-4 z-40 rounded-full bg-white/10 p-3"
        onClick={(event) => {
          event.stopPropagation()
          const next = !muted
          setMuted(next)
          setMutedState(next)
          if (!next) resumeAudio()
        }}
        aria-label={muted ? 'Unmute projector' : 'Mute projector'}
      >
        {muted ? <VolumeX /> : <Volume2 />}
      </button>
      <Confetti show={victory} />
      {victory && active ? (
        <div className="relative z-20 grid min-h-screen place-items-center px-6 text-center">
          <div>
            <p className="text-sm uppercase tracking-[0.28em] text-gold">Victory</p>
            <h1 className="mt-3 font-display text-7xl sm:text-8xl">{teams.data.find((team) => team.id === active.winnerId)?.name ?? 'Winner'}</h1>
            <p className="mt-4 text-3xl">{Math.round(active.scoreA)} – {Math.round(active.scoreB)}</p>
          </div>
        </div>
      ) : null}
      {!victory && showingMatch && active ? <MatchStage match={active} teams={teams.data} books={booksForMode(books.data, demoBooks.data, mode)} remaining={remaining} /> : null}
      {!victory && !showingMatch ? (
        <div className="px-6 py-10">
          <p className="text-sm uppercase tracking-[0.22em] text-gold">Battle of the Books · {mode}</p>
          <h1 className="mt-2 font-display text-5xl">Double elimination</h1>
          <div className="mt-8">
            <BracketBoard matches={shownMatches} teams={teams.data} highlightId={active?.id} dark />
          </div>
        </div>
      ) : null}
    </div>
  )
}

function MatchStage({ match, teams, books, remaining }: { match: Match; teams: Team[]; books: Book[]; remaining: number | null }) {
  const phase = match.phaseState
  const seconds = remaining === null ? null : Math.ceil(remaining / 1000)
  const a = teams.find((team) => team.id === match.teamAId)?.name ?? match.teamAName ?? 'Team A'
  const b = teams.find((team) => team.id === match.teamBId)?.name ?? match.teamBName ?? 'Team B'
  return (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-6 py-8">
      <div className="flex items-start justify-between gap-6">
        <Score name={a} score={match.scoreA} />
        <div className="pt-4 text-center">
          <p className="text-xs uppercase tracking-[0.22em] text-gold">Room</p>
          <p className="font-display text-6xl tracking-[0.18em]">{match.roomCode}</p>
          {seconds !== null ? <p className={`mt-2 font-display text-5xl ${seconds <= 5 ? 'text-coral' : ''}`}>{seconds}</p> : null}
        </div>
        <Score name={b} score={match.scoreB} align="right" />
      </div>
      <div className="flex flex-1 items-center justify-center py-10">
        {phase.act === 1 || (phase.act === 3 && !phase.wager) ? (
          <QuestionReveal
            kicker={phase.act === 3 ? 'Double points' : 'Buzzer brawl'}
            text={phase.question?.text ?? 'Eyes up. The next question is coming.'}
            book={phase.question?.showBook ? phase.question.bookTitle : null}
            imageUrl={phase.question?.showBook ? coverForTitle(books, phase.question.bookTitle) : null}
            answer={phase.answerReveal}
          />
        ) : null}
        {phase.act === 2 && !phase.minigameStarted ? (
          <Wheel result={phase.wheelResult} spinning={phase.wheelSpinning} />
        ) : null}
        {phase.act === 2 && phase.minigame === 'relay' && phase.relay ? (
          <QuestionReveal kicker="Book Relay" text={phase.relay.prompt} book={phase.relay.locked ? 'Locked in' : 'Find the reader who has the book'} answer={phase.relay.locked ? 'The right book is in' : null} />
        ) : null}
        {phase.act === 2 && phase.minigame === 'boss' && phase.boss ? <BossPanel nameA={a} nameB={b} damageA={phase.boss.damageA} damageB={phase.boss.damageB} title={phase.boss.bossName} /> : null}
        {phase.act === 2 && phase.minigame === 'sabotage' && phase.sabotage ? (
          <div className="w-full max-w-3xl text-center">
            <p className="text-sm uppercase tracking-[0.2em] text-gold">Plot Twist</p>
            <h2 className="mt-3 font-display text-6xl">Fill the meter. Then sabotage.</h2>
            <div className="mt-8 grid grid-cols-2 gap-6">
              <Meter label={a} value={phase.sabotage.meterA} />
              <Meter label={b} value={phase.sabotage.meterB} />
            </div>
            {phase.sabotage.active && phase.sabotage.active.endsAt > Date.now() ? (
              <p className="mt-6 text-2xl">{phase.sabotage.active.byName} cast {phase.sabotage.active.type} on the other team.</p>
            ) : null}
          </div>
        ) : null}
        {phase.wager ? (
          <div className="max-w-3xl text-center">
            <p className="text-sm uppercase tracking-[0.2em] text-gold">Final wager</p>
            <h2 className="mt-3 flex flex-wrap items-center justify-center gap-4 font-display text-6xl">
              <BookCover title={phase.wager.bookTitle} imageUrl={coverForTitle(books, phase.wager.bookTitle)} className="h-24 w-16" />
              <span>{phase.wager.bookTitle}</span>
            </h2>
            {!phase.wager.questionRevealed ? (
              <p className="mt-4 text-xl">{phase.wager.lockedA ? `${a} locked a wager` : `${a} is wagering`} · {phase.wager.lockedB ? `${b} locked a wager` : `${b} is wagering`}</p>
            ) : null}
            {phase.wager.questionRevealed && !phase.wager.resolved ? (
              <p className="mt-4 text-xl">{phase.wager.answerLockedA ? `${a} locked an answer` : `${a} is writing`} · {phase.wager.answerLockedB ? `${b} locked an answer` : `${b} is writing`}</p>
            ) : null}
            {phase.wager.questionRevealed && phase.wager.question ? (
              <motion.p key={phase.wager.question.text} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="mt-8 font-display text-4xl">
                {phase.wager.question.text}
              </motion.p>
            ) : null}
            {phase.wager.resolved ? (
              <div className="mt-6 space-y-2 text-2xl">
                <p>{a}: “{(phase.wager.answerTextA ?? '').trim() || 'No answer'}” — {phase.wager.correctA ? 'correct' : 'incorrect'}</p>
                <p>{b}: “{(phase.wager.answerTextB ?? '').trim() || 'No answer'}” — {phase.wager.correctB ? 'correct' : 'incorrect'}</p>
                <p className="text-gold-2">{phase.answerReveal}</p>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}

function clockOf(match: Match | null) {
  if (!match || match.status !== 'active') return null
  const phase = match.phaseState
  if (phase.wager?.questionRevealed && !phase.wager.resolved && phase.wager.answerEndsAt) return phase.wager.answerEndsAt
  if (phase.wager) return null
  if (phase.timerEndsAt) return phase.timerEndsAt
  if (phase.minigameStarted) return phase.minigameEndsAt
  return null
}

function Score({ name, score, align = 'left' }: { name: string; score: number; align?: 'left' | 'right' }) {
  return (
    <div className={align === 'right' ? 'text-right' : ''}>
      <p className="max-w-64 text-lg">{name}</p>
      <p className="font-display text-7xl">{Math.round(score)}</p>
    </div>
  )
}

function QuestionReveal({ kicker, text, book, imageUrl, answer }: { kicker: string; text: string; book: string | null; imageUrl?: string | null; answer: string | null }) {
  return (
    <div className="max-w-4xl text-center">
      <p className="text-sm uppercase tracking-[0.22em] text-gold">{kicker}</p>
      {book ? (
        <p className="mt-3 flex items-center justify-center gap-3 text-xl text-tide">
          <BookCover title={book} imageUrl={imageUrl} className="h-14 w-10" />
          <span>{book}</span>
        </p>
      ) : null}
      <motion.h2 key={text} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} className="mt-4 font-display text-5xl leading-tight sm:text-6xl">
        {text}
      </motion.h2>
      {answer ? <p className="mt-6 text-2xl text-gold-2">{answer}</p> : null}
    </div>
  )
}

function Wheel({ result, spinning }: { result: Match['phaseState']['wheelResult']; spinning: boolean }) {
  const index = result === 'boss' ? 1 : result === 'sabotage' ? 2 : 0
  const center = index * 120 + 60
  const rotation = result ? 360 * 5 + (360 - center) : 0
  return (
    <div className="text-center">
      <p className="mb-6 text-sm uppercase tracking-[0.22em] text-gold">Chaos wheel</p>
      <div className="relative mx-auto size-72">
        <div className="absolute -top-4 left-1/2 z-10 -translate-x-1/2 text-5xl leading-none text-gold" aria-hidden>▼</div>
        <div className="absolute inset-0 overflow-hidden rounded-full">
          <motion.div
            className="size-full"
            style={{ background: 'conic-gradient(#ffffff 0 120deg, #d7b3ea 120deg 240deg, #2a0042 240deg 360deg)' }}
            animate={{ rotate: result ? rotation : 0 }}
            transition={{ duration: spinning ? 4.2 : 0.2, ease: [0.12, 0.7, 0.08, 1] }}
          />
        </div>
      </div>
      <div className="mt-6 flex flex-wrap justify-center gap-3 text-sm">
        <span className="rounded-full bg-white px-3 py-1 text-[#56007f]">Book Relay</span>
        <span className="rounded-full bg-[#d7b3ea] px-3 py-1 text-[#2a0042]">Boss Rush</span>
        <span className="rounded-full bg-[#2a0042] px-3 py-1 text-white">Plot Twist</span>
      </div>
      <p className="mt-4 font-display text-5xl">{result ? MINIGAME_LABEL[result] : 'Spin it'}</p>
    </div>
  )
}

function BossPanel({ nameA, nameB, damageA, damageB, title }: { nameA: string; nameB: string; damageA: number; damageB: number; title: string }) {
  const total = damageA + damageB
  const left = Math.max(6, 100 - Math.min(100, total / 3))
  return (
    <div className="w-full max-w-3xl text-center">
      <p className="text-sm uppercase tracking-[0.2em] text-gold">{title}</p>
      <p className="mt-2 text-lg">Questions are on the Chromebooks.</p>
      <div className="mx-auto mt-4 h-8 max-w-xl overflow-hidden rounded-full bg-white/10">
        <div className="h-full bg-white" style={{ width: `${left}%` }} />
      </div>
      <p className="mt-2 text-sm">Still standing</p>
      <div className="mt-8 grid grid-cols-2 gap-6">
        <Meter label={nameA} value={Math.min(100, damageA)} />
        <Meter label={nameB} value={Math.min(100, damageB)} />
      </div>
    </div>
  )
}

function Meter({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <p className="mb-2 text-sm">{label}</p>
      <div className="h-4 overflow-hidden rounded-full bg-white/10">
        <div className="h-full bg-gold" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
      </div>
    </div>
  )
}
