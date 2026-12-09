import { motion } from 'framer-motion'
import { fireLevel, streakOf } from '../lib/streak.ts'
import type { Match } from '../types.ts'

const SCALE = [1, 1.04, 1.08, 1.12, 1.16] as const

export function StreakScore({
  name,
  score,
  streak,
  align = 'left',
  size = 'display',
}: {
  name?: string
  score: number
  streak: number
  align?: 'left' | 'right'
  size?: 'display' | 'host'
}) {
  const level = fireLevel(streak)
  const burning = level > 0
  const scoreClass = size === 'display' ? 'font-display text-7xl' : 'font-display text-5xl'
  const tone = size === 'host' ? 'streak-fire-host' : 'streak-fire-stage-dark'

  return (
    <div
      className={`${align === 'right' ? 'text-right' : ''} ${burning ? `streak-fire ${tone}` : ''}`}
      data-fire={level || undefined}
    >
      {name ? <p className="max-w-64 text-lg">{name}</p> : null}
      <div className={`streak-fire-stage ${align === 'right' ? 'ml-auto' : ''}`}>
        {burning ? (
          <>
            <span className="streak-flame streak-flame-left" aria-hidden />
            <span className="streak-flame streak-flame-right" aria-hidden />
            <span className="streak-ember" aria-hidden />
          </>
        ) : null}
        <motion.p
          key={`${Math.round(score)}:${streak}`}
          className={`${burning ? 'streak-fire-score' : ''} relative z-[1] ${scoreClass}`}
          initial={burning ? { scale: 0.92, y: 6 } : false}
          animate={{ scale: SCALE[level], y: 0 }}
          transition={{ type: 'spring', stiffness: 420, damping: 18 }}
        >
          {Math.round(score)}
        </motion.p>
      </div>
      {burning ? (
        <p className="streak-fire-label mt-1 text-xs font-semibold uppercase tracking-[0.16em]">
          {streak} in a row
        </p>
      ) : null}
    </div>
  )
}

export function HostStreakScores({ match }: { match: Match }) {
  const streakA = streakOf(match, 'A')
  const streakB = streakOf(match, 'B')
  return (
    <div className="flex flex-wrap items-end gap-4">
      <StreakScore score={match.scoreA} streak={streakA} size="host" />
      <span className="pb-2 font-display text-5xl text-ink/30">–</span>
      <StreakScore score={match.scoreB} streak={streakB} align="right" size="host" />
    </div>
  )
}
