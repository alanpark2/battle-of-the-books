import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Volume2, VolumeX } from 'lucide-react'
import { BookCover, coverForTitle } from '../components/BookCover.tsx'
import { BracketBoard } from '../components/BracketBoard.tsx'
import { Confetti } from '../components/Confetti.tsx'
import { StreakScore } from '../components/StreakScore.tsx'
import { bossVillainById } from '../lib/bosses.ts'
import { booksForMode, shelfNoun, usesTopics } from '../lib/books.ts'
import { MINIGAME_LABEL } from '../lib/constants.ts'
import { useCountdown, useDoc, useQuery } from '../lib/hooks.ts'
import { isMuted, playFanfare, playReveal, playTick, playWheel, resumeAudio, setMuted } from '../lib/sounds.ts'
import { streakOf } from '../lib/streak.ts'
import { rankSubmissionsByArrival } from '../lib/wagerVote.ts'
import type { Book, DemoBook, HistoryTopic, Match, SessionDoc, Team } from '../types.ts'

export function DisplayPage() {
  const session = useDoc<SessionDoc>('session', 'live')
  const mode = session.data?.mode ?? 'demo'
  const matches = useQuery<Match>('matches', [{ field: 'mode', value: mode }])
  const teams = useQuery<Team>('teams', [{ field: 'mode', value: mode }])
  const books = useQuery<Book>('books', [])
  const demoBooks = useQuery<DemoBook>('demoBooks', [])
  const historyTopics = useQuery<HistoryTopic>('historyBooks', [])
  const shelf = booksForMode(books.data, demoBooks.data, mode, historyTopics.data)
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
    <div className="stage stage-projector relative min-h-screen overflow-hidden text-paper" onClick={() => resumeAudio()}>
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
      {!victory && showingMatch && active ? <MatchStage match={active} teams={teams.data} books={shelf} remaining={remaining} mode={mode} /> : null}
      {!victory && !showingMatch ? (
        <div className="px-6 py-10">
          <p className="text-sm uppercase tracking-[0.22em] text-gold">Battle of the Books · {mode}</p>
          <h1 className="mt-2 font-display text-5xl">Double elimination</h1>
          <div className="mt-8">
            <BracketBoard
              matches={shownMatches}
              teams={teams.data}
              highlightId={active?.status === 'active' ? active.id : null}
              dark
            />
          </div>
        </div>
      ) : null}
    </div>
  )
}

function MatchStage({
  match,
  teams,
  books,
  remaining,
  mode,
}: {
  match: Match
  teams: Team[]
  books: Book[]
  remaining: number | null
  mode: Match['mode']
}) {
  const phase = match.phaseState
  const seconds = remaining === null ? null : Math.ceil(remaining / 1000)
  const a = teams.find((team) => team.id === match.teamAId)?.name ?? match.teamAName ?? 'Team A'
  const b = teams.find((team) => team.id === match.teamBId)?.name ?? match.teamBName ?? 'Team B'
  const noun = shelfNoun(mode)
  const topicish = usesTopics(mode)
  const relayLabel = topicish ? `${noun[0].toUpperCase()}${noun.slice(1)} Relay` : 'Book Relay'
  return (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-6 py-8">
      <div className="relative z-10 flex items-start justify-between gap-4">
        <div className="relative z-10 w-[min(20vw,22vh)] shrink-0">
          <StreakScore
            name={a}
            score={match.scoreA}
            streak={streakOf(match, 'A')}
            leading={Math.round(match.scoreA) > Math.round(match.scoreB)}
          />
        </div>
        <div className="relative z-20 shrink-0 px-2 pt-4 text-center">
          <p className="text-xs uppercase tracking-[0.22em] text-gold">Room</p>
          <p className="font-display text-6xl tracking-[0.18em]">{match.roomCode}</p>
          {seconds !== null ? <p className={`mt-2 font-display text-5xl ${seconds <= 5 ? 'text-coral' : ''}`}>{seconds}</p> : null}
        </div>
        <div className="relative z-10 w-[min(20vw,22vh)] shrink-0">
          <StreakScore
            name={b}
            score={match.scoreB}
            streak={streakOf(match, 'B')}
            leading={Math.round(match.scoreB) > Math.round(match.scoreA)}
            align="right"
          />
        </div>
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
          <Wheel result={phase.wheelResult} spinning={phase.wheelSpinning} topicish={topicish} />
        ) : null}
        {phase.act === 2 && phase.minigame === 'relay' && phase.relay ? (
          <QuestionReveal
            kicker={relayLabel}
            text={phase.relay.prompt}
            book={phase.relay.locked ? 'Locked in' : topicish ? `Find the reader who has the ${noun}` : 'Find the reader who has the book'}
            answer={phase.relay.locked ? (topicish ? `The right ${noun} is in` : 'The right book is in') : null}
          />
        ) : null}
        {phase.act === 2 && phase.minigame === 'boss' && phase.boss ? (
          <BossPanel
            nameA={a}
            nameB={b}
            damageA={phase.boss.damageA}
            damageB={phase.boss.damageB}
            title={phase.boss.bossName}
            bossId={phase.boss.bossId}
            lastHits={phase.boss.lastHits ?? []}
          />
        ) : null}
        {phase.act === 2 && phase.minigame === 'sabotage' && phase.sabotage ? (
          <div className="w-full max-w-3xl text-center">
            <p className="text-sm uppercase tracking-[0.2em] text-gold">Plot Twist</p>
            <h2 className="mt-3 font-display text-6xl">Fill the meter. Then sabotage.</h2>
            <div className="mt-8 grid grid-cols-2 gap-6">
              <Meter label={a} value={phase.sabotage.meterA} />
              <Meter label={b} value={phase.sabotage.meterB} />
            </div>
            {phase.sabotage.active && phase.sabotage.active.endsAt > Date.now() ? (
              <p className={`mt-6 text-2xl ${phase.sabotage.active.type === 'scramble' ? 'scramble-glitch font-display text-4xl text-gold' : ''}`}>
                {phase.sabotage.active.byName} cast{' '}
                {phase.sabotage.active.type === 'scramble' ? 'SCRAMBLE' : phase.sabotage.active.type}{' '}
                on the other team.
              </p>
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
              <p className="mt-4 text-xl">
                {a}: {phase.wager.percentA === null ? 'voting…' : `${phase.wager.percentA}%`}
                {' · '}
                {b}: {phase.wager.percentB === null ? 'voting…' : `${phase.wager.percentB}%`}
              </p>
            ) : null}
            {phase.wager.questionRevealed && !phase.wager.answersRevealed && !phase.wager.resolved ? (
              <p className="mt-4 text-xl">
                {a}: {(phase.wager.submissionsA?.length ?? 0) || 'no'} answer{(phase.wager.submissionsA?.length ?? 0) === 1 ? '' : 's'}
                {' · '}
                {b}: {(phase.wager.submissionsB?.length ?? 0) || 'no'} answer{(phase.wager.submissionsB?.length ?? 0) === 1 ? '' : 's'}
                {' · '}
                Wagers locked at {phase.wager.percentA ?? 0}% / {phase.wager.percentB ?? 0}%
              </p>
            ) : null}
            {phase.wager.questionRevealed && phase.wager.question ? (
              <motion.p key={phase.wager.question.text} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="mt-8 font-display text-4xl">
                {phase.wager.question.text}
              </motion.p>
            ) : null}
            {phase.wager.answersRevealed || phase.wager.resolved ? (
              <WagerAnswerReveal
                teamA={a}
                teamB={b}
                submissionsA={phase.wager.submissionsA ?? []}
                submissionsB={phase.wager.submissionsB ?? []}
                resolved={phase.wager.resolved}
                correctA={phase.wager.correctA}
                correctB={phase.wager.correctB}
                officialAnswer={phase.wager.resolved ? phase.answerReveal : null}
              />
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}

function WagerAnswerReveal({
  teamA,
  teamB,
  submissionsA,
  submissionsB,
  resolved,
  correctA,
  correctB,
  officialAnswer,
}: {
  teamA: string
  teamB: string
  submissionsA: Array<{ playerId: string; playerName: string; text: string; at: number }>
  submissionsB: Array<{ playerId: string; playerName: string; text: string; at: number }>
  resolved: boolean
  correctA: boolean | null
  correctB: boolean | null
  officialAnswer: string | null
}) {
  const ranked = rankSubmissionsByArrival(submissionsA, submissionsB, teamA, teamB)
  const teamMark = (side: 'A' | 'B') => {
    const judged = side === 'A' ? correctA : correctB
    if (!resolved || judged === null) return null
    return judged ? 'correct' : 'incorrect'
  }
  return (
    <div className="mx-auto mt-8 w-full max-w-3xl text-left">
      <p className="text-center text-sm uppercase tracking-[0.2em] text-gold">Answers · earliest first</p>
      {ranked.length === 0 ? (
        <p className="mt-4 text-center text-2xl text-paper/70">No answers received</p>
      ) : (
        <ol className="mt-4 space-y-3">
          {ranked.map((entry, index) => {
            const mark = teamMark(entry.side)
            return (
              <motion.li
                key={`${entry.side}-${entry.playerId}`}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.08, duration: 0.28 }}
                className="rounded-2xl border border-white/15 bg-black/25 px-4 py-3"
              >
                <p className="text-xs uppercase tracking-[0.14em] text-gold/80">
                  #{entry.rank} · {entry.team} · {entry.playerName}
                  {mark ? ` · ${mark}` : ''}
                </p>
                <p className="mt-1 font-display text-3xl leading-snug">“{entry.text.trim() || '…'}”</p>
              </motion.li>
            )
          })}
        </ol>
      )}
      {resolved ? (
        <div className="mt-6 space-y-2 text-center text-2xl">
          <p>
            {teamA}: {correctA ? 'correct' : 'incorrect'}
            {' · '}
            {teamB}: {correctB ? 'correct' : 'incorrect'}
          </p>
          {officialAnswer ? <p className="text-gold-2">{officialAnswer}</p> : null}
        </div>
      ) : null}
    </div>
  )
}

function clockOf(match: Match | null) {
  if (!match || match.status !== 'active') return null
  const phase = match.phaseState
  if (phase.wager?.questionRevealed && !phase.wager.resolved && !phase.wager.answersRevealed && phase.wager.answerEndsAt) {
    return phase.wager.answerEndsAt
  }
  if (phase.wager) return null
  if (phase.timerEndsAt) return phase.timerEndsAt
  if (phase.minigameStarted) return phase.minigameEndsAt
  return null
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

function Wheel({
  result,
  spinning,
  topicish = false,
}: {
  result: Match['phaseState']['wheelResult']
  spinning: boolean
  topicish?: boolean
}) {
  const index = result === 'boss' ? 1 : result === 'sabotage' ? 2 : 0
  const center = index * 120 + 60
  const rotation = result ? 360 * 5 + (360 - center) : 0
  const relayLabel = topicish ? 'Topic Relay' : 'Book Relay'
  return (
    <div className="text-center">
      <p className="mb-6 text-sm uppercase tracking-[0.22em] text-gold">Chaos wheel</p>
      <div className="relative mx-auto size-72">
        <div className="absolute -top-4 left-1/2 z-10 -translate-x-1/2 text-5xl leading-none text-gold" aria-hidden>▼</div>
        <div className="absolute inset-0 overflow-hidden rounded-full">
          <motion.div
            className="size-full"
            style={{ background: 'conic-gradient(#f8fafc 0 120deg, #ffd24a 120deg 240deg, #0ea5e9 240deg 360deg)' }}
            animate={{ rotate: result ? rotation : 0 }}
            transition={{ duration: spinning ? 4.2 : 0.2, ease: [0.12, 0.7, 0.08, 1] }}
          />
        </div>
      </div>
      <div className="mt-6 flex flex-wrap justify-center gap-3 text-sm">
        <span className="rounded-full bg-white px-3 py-1 font-semibold text-[#0b1220]">{relayLabel}</span>
        <span className="rounded-full bg-[#ffd24a] px-3 py-1 font-semibold text-[#0b1220]">Boss Rush</span>
        <span className="rounded-full bg-[#0ea5e9] px-3 py-1 font-semibold text-[#0b1220]">Plot Twist</span>
      </div>
      <p className="mt-4 font-display text-5xl">
        {result ? (result === 'relay' && topicish ? relayLabel : MINIGAME_LABEL[result]) : 'Spin it'}
      </p>
    </div>
  )
}

function BossPanel({
  nameA,
  nameB,
  damageA,
  damageB,
  title,
  bossId,
  lastHits,
}: {
  nameA: string
  nameB: string
  damageA: number
  damageB: number
  title: string
  bossId?: string
  lastHits: Array<{ playerName: string; teamName: string; amount: number; at: number }>
}) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(timer)
  }, [])
  const total = damageA + damageB
  const left = Math.max(6, 100 - Math.min(100, total / 3))
  const villain = bossVillainById(bossId)
  const recent = lastHits.filter((hit) => now - hit.at < 8000).slice(0, 4)
  return (
    <div className="w-full max-w-4xl text-center">
      <p className="text-sm uppercase tracking-[0.2em] text-gold">{title || villain.name}</p>
      <p className="mt-1 text-sm text-paper/70">{villain.blurb}</p>
      <div className="relative mx-auto mt-4 flex max-w-xl flex-col items-center">
        <BossSilhouette bossId={villain.id} />
        <div className="pointer-events-none absolute inset-x-0 top-6 flex flex-col items-center gap-2">
          {recent.map((hit) => (
            <motion.p
              key={`${hit.at}-${hit.playerName}`}
              className="rounded-full bg-black/50 px-4 py-1 text-lg text-gold"
              initial={{ opacity: 0, y: 12, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
            >
              {hit.playerName} · {hit.teamName} · +{Math.round(hit.amount)}
            </motion.p>
          ))}
        </div>
      </div>
      <p className="mt-2 text-lg">Questions are on the Chromebooks.</p>
      <div className="mx-auto mt-4 h-8 max-w-xl overflow-hidden rounded-full bg-white/10">
        <div className="h-full bg-white transition-[width] duration-500" style={{ width: `${left}%` }} />
      </div>
      <p className="mt-2 text-sm">Still standing</p>
      <div className="mt-8 grid grid-cols-2 gap-6">
        <Meter label={nameA} value={Math.min(100, damageA)} />
        <Meter label={nameB} value={Math.min(100, damageB)} />
      </div>
    </div>
  )
}

function BossSilhouette({ bossId }: { bossId: string }) {
  // Distinct cloak / horn / hood outlines so each villain reads differently at gym distance.
  const shape =
    bossId === 'darth-reader' || bossId === 'dr-doompage'
      ? 'polygon(18% 92%, 28% 48%, 22% 28%, 38% 8%, 62% 8%, 78% 28%, 72% 48%, 82% 92%)'
      : bossId === 'lord-foldemort' || bossId === 'voldemark'
        ? 'polygon(22% 94%, 30% 52%, 18% 34%, 34% 12%, 50% 4%, 66% 12%, 82% 34%, 70% 52%, 78% 94%)'
        : bossId === 'shelf-gollum' || bossId === 'the-bookinator'
          ? 'polygon(26% 94%, 34% 58%, 24% 40%, 40% 18%, 60% 18%, 76% 40%, 66% 58%, 74% 94%)'
          : bossId === 'captain-hookmark' || bossId === 'lex-librarian'
            ? 'polygon(20% 94%, 28% 50%, 16% 30%, 42% 10%, 70% 16%, 84% 36%, 72% 54%, 80% 94%)'
            : 'polygon(24% 94%, 32% 54%, 20% 36%, 36% 14%, 64% 14%, 80% 36%, 68% 54%, 76% 94%)'

  return (
    <div className="relative h-56 w-56 sm:h-64 sm:w-64" aria-hidden>
      <div
        className="absolute inset-0 bg-gradient-to-b from-[#1a1024] via-[#05030a] to-black opacity-95"
        style={{ clipPath: shape, filter: 'drop-shadow(0 0 18px rgba(212, 175, 55, 0.25))' }}
      />
      <span className="boss-eye absolute top-[34%] left-[36%] size-4 rounded-full bg-[#ffd76a] shadow-[0_0_16px_#ffd76a]" />
      <span
        className="boss-eye absolute top-[34%] right-[36%] size-4 rounded-full bg-[#ffd76a] shadow-[0_0_16px_#ffd76a]"
        style={{ animationDelay: '0.35s' }}
      />
      <style>{`
        @keyframes boss-blink {
          0%, 92%, 100% { transform: scaleY(1); opacity: 1; }
          94%, 96% { transform: scaleY(0.12); opacity: 0.35; }
        }
        .boss-eye { animation: boss-blink 3.6s infinite; transform-origin: center; }
      `}</style>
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
