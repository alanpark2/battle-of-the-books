import { type CSSProperties } from 'react'
import { motion } from 'framer-motion'
import { FIRE_SIZE_CAP_STREAK, fireLevel, fireProgress, streakOf } from '../lib/streak.ts'
import type { Match } from '../types.ts'

export function StreakScore({
  name,
  score,
  streak,
  leading = false,
  align = 'left',
  size = 'display',
}: {
  name?: string
  score: number
  streak: number
  /** True when this side currently has the higher score (ties = neither). */
  leading?: boolean
  align?: 'left' | 'right'
  size?: 'display' | 'host'
}) {
  const level = fireLevel(streak)
  const progress = fireProgress(streak)
  const burning = streak >= 2
  const display = size === 'display'
  const tone = display ? 'streak-fire-display' : 'streak-fire-host'
  // Extra punch when leading; fire growth still capped by progress.
  const scoreScale = display
    ? (leading ? 1.12 : 1) + (burning ? (progress - 0.22) * (0.7 / 0.78) : 0)
    : (leading ? 1.08 : 1) + (burning ? progress * 0.22 : 0)

  const style = burning
    ? ({
        '--fire-progress': String(progress),
      } as CSSProperties)
    : undefined

  return (
    <div
      className={[
        'streak-score-root',
        align === 'right' ? 'text-right' : '',
        burning ? `streak-fire ${tone}` : '',
        leading ? 'streak-leading' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-fire={level || undefined}
      data-align={align}
      style={style}
    >
      {name ? (
        <p
          className={[
            'streak-score-name relative z-[3]',
            display ? (leading ? 'text-2xl font-extrabold' : 'text-lg') : leading ? 'text-base font-extrabold' : 'text-sm',
          ].join(' ')}
        >
          {name}
        </p>
      ) : null}
      <div className={`streak-fire-pocket ${align === 'right' ? 'ml-auto' : ''}`}>
        <div className="streak-fire-stage">
          {burning ? (
            <>
              <span className="streak-blaze" aria-hidden />
              <span className="streak-flame streak-flame-back" aria-hidden />
              <span className="streak-flame streak-flame-left" aria-hidden />
              <span className="streak-flame streak-flame-right" aria-hidden />
              <span className="streak-flame streak-flame-core" aria-hidden />
              <span className="streak-ember" aria-hidden />
              <span className="streak-spark streak-spark-a" aria-hidden />
              <span className="streak-spark streak-spark-b" aria-hidden />
              <span className="streak-spark streak-spark-c" aria-hidden />
            </>
          ) : null}
          <motion.p
            key={`${Math.round(score)}:${Math.min(streak, FIRE_SIZE_CAP_STREAK)}:${leading ? 'L' : 'T'}`}
            className={[
              'relative z-[2] font-display',
              burning ? 'streak-fire-score' : '',
              leading ? 'streak-leading-score' : '',
              !display && !burning ? 'text-5xl' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            style={
              display
                ? {
                    fontSize: burning
                      ? `clamp(3.75rem, calc(4rem + ${progress * 6.5}vmin), 8.5rem)`
                      : leading
                        ? 'clamp(4.75rem, 7vmin, 6.5rem)'
                        : '4.5rem',
                    lineHeight: 0.95,
                    fontWeight: leading ? 900 : undefined,
                  }
                : leading
                  ? { fontSize: '3.35rem', fontWeight: 900, lineHeight: 0.95 }
                  : undefined
            }
            initial={burning || leading ? { scale: Math.max(0.9, scoreScale * 0.9), y: 8 } : false}
            animate={{ scale: scoreScale, y: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 16 }}
          >
            {Math.round(score)}
          </motion.p>
        </div>
      </div>
      {burning ? (
        <p className="streak-fire-label relative z-[3] mt-1 text-xs font-semibold uppercase tracking-[0.16em]">
          {streak} in a row
          {streak >= FIRE_SIZE_CAP_STREAK ? ' · max blaze' : ''}
        </p>
      ) : null}
    </div>
  )
}

export function HostStreakScores({ match }: { match: Match }) {
  const streakA = streakOf(match, 'A')
  const streakB = streakOf(match, 'B')
  const scoreA = Math.round(match.scoreA)
  const scoreB = Math.round(match.scoreB)
  const leadA = scoreA > scoreB
  const leadB = scoreB > scoreA
  return (
    <div className="flex flex-wrap items-end gap-4">
      <StreakScore score={match.scoreA} streak={streakA} leading={leadA} size="host" />
      <span className="pb-2 font-display text-5xl text-ink/30">–</span>
      <StreakScore score={match.scoreB} streak={streakB} leading={leadB} align="right" size="host" />
    </div>
  )
}
