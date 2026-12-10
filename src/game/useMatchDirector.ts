import { useEffect, useRef, useState } from 'react'
import { applyMatchResult, standingsFromTeams } from '../lib/bracket.ts'
import { adoptBookLabels } from '../lib/bookTitleSync.ts'
import { pickBossVillain } from '../lib/bosses.ts'
import { applyBossScoreDelta, BOSS_FREEZE_MS, BOSS_MAX_HP, bossAnswerPoints, bossHitDamage } from '../lib/bossFight.ts'
import { BOOK_TITLES } from '../lib/books.ts'
import {
  ACT2_MS,
  HEIST_FLASH_MS,
  POINTS,
  SABOTAGE_CHARGE_READY,
  SABOTAGE_MS,
  SCRAMBLE_MS,
  SHOT_CLOCK_MS,
  WAGER_ANSWER_MS,
} from '../lib/constants.ts'
import {
  buildChromebookRapidPool,
  chromebookRapidShortageMessage,
  minigameMarksQuestionsUsed,
  pickSpread,
  relayAssignments,
} from '../lib/pick.ts'
import { loadSecrets, saveSecrets, type HostSecrets, type PendingHostQuestion } from '../lib/secrets.ts'
import { emptyPhase } from '../lib/phase.ts'
import { applySideResult, bumpExclusiveStreak, clearStreaks } from '../lib/streak.ts'
import { store } from '../lib/store.ts'
import { majorityPercent, upsertSubmission } from '../lib/wagerVote.ts'
import type { ActiveSabotage, AnswerDoc, Book, Match, Minigame, Question, SabotageType, Team } from '../types.ts'
import { shouldAdoptStoreMatch } from './matchDirectorSync.ts'

export type HostQuestionPreview = {
  text: string
  answer: string
  bookTitle: string
  showBook: boolean
  staged: boolean
}

function playersFor(match: Match, teamId: string | null) {
  if (!teamId) return []
  return Object.entries(match.connectedPlayers)
    .filter(([, player]) => player.teamId === teamId)
    .map(([id]) => id)
}

function activeCount(match: Match, teams: Team[], teamId: string | null) {
  if (!teamId) return 1
  const connected = playersFor(match, teamId).length
  if (connected > 0) return connected
  return Math.max(1, teams.find((team) => team.id === teamId)?.memberCount ?? 1)
}

function cribFor(question: Pick<Question, 'bookTitle' | 'answer'>) {
  if (question.answer.trim().toLowerCase() === question.bookTitle.trim().toLowerCase()) return question.bookTitle
  return `${question.bookTitle} — ${question.answer}`
}

function previewFromSecrets(secrets: HostSecrets): HostQuestionPreview | null {
  const pending = secrets.pending
  if (!pending) return null
  return {
    text: pending.question,
    answer: cribFor(pending),
    bookTitle: pending.bookTitle,
    showBook: pending.answer.trim().toLowerCase() !== pending.bookTitle.trim().toLowerCase(),
    staged: true,
  }
}

function publicQuestion(question: Question, showBook: boolean) {
  return {
    id: question.id,
    text: question.question,
    bookTitle: question.bookTitle,
    difficulty: question.difficulty,
    showBook,
  }
}

export function useMatchDirector(
  match: Match | null,
  bank: Question[],
  teams: Team[],
  matches: Match[],
  books: Book[],
) {
  const liveRef = useRef<Match | null>(match)
  const bankRef = useRef(bank)
  const teamsRef = useRef(teams)
  const matchesRef = useRef(matches)
  const booksRef = useRef(books)
  const secretsRef = useRef<HostSecrets>({ usedIds: [], crib: '', graded: [] })
  const dirtyRef = useRef(false)
  const outstandingRef = useRef(0)
  const chainRef = useRef(Promise.resolve())
  const timerRef = useRef<number | null>(null)
  const syncEpochRef = useRef(0)
  const wagerTimerRef = useRef<number | null>(null)
  /** True once a side is awarded on the current Act 1/3 question. Skip only clears streaks when false. */
  const awardedThisQuestionRef = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const [crib, setCrib] = useState('')
  const [preview, setPreview] = useState<HostQuestionPreview | null>(null)
  const [shotClock, setShotClock] = useState(true)
  const [stealArmed, setStealArmed] = useState(false)
  const [busy, setBusy] = useState(false)

  function abandonPendingWrites() {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    dirtyRef.current = false
    syncEpochRef.current += 1
  }

  bankRef.current = bank
  teamsRef.current = teams
  matchesRef.current = matches
  booksRef.current = books
  const syncAction = shouldAdoptStoreMatch(liveRef.current, match, dirtyRef.current)
  if (syncAction === 'clear') {
    if (liveRef.current !== null || dirtyRef.current || timerRef.current) abandonPendingWrites()
    liveRef.current = null
  } else if (syncAction === 'adopt' && match) {
    if (liveRef.current?.id !== match.id || liveRef.current?.roomCode !== match.roomCode) {
      abandonPendingWrites()
    }
    liveRef.current = match
  } else if (match && liveRef.current) {
    liveRef.current = {
      ...liveRef.current,
      connectedPlayers: match.connectedPlayers,
      status: match.status,
      roomCode: match.roomCode,
      phaseState: adoptBookLabels(liveRef.current.phaseState, match.phaseState),
    }
  }

  useEffect(() => () => {
    if (wagerTimerRef.current) window.clearTimeout(wagerTimerRef.current)
  }, [])

  useEffect(() => {
    if (!match) return
    awardedThisQuestionRef.current = false
    const secrets = loadSecrets(match.id)
    secretsRef.current = secrets
    setCrib(secrets.crib)
    setPreview(previewFromSecrets(secrets))
    let cancelled = false
    void store.readMatchSecret(match.id).then((remote) => {
      if (cancelled || !remote) return
      const current = secretsRef.current
      if (current.crib || current.relayAnswer || current.bossKeys || current.sabotageKeys || current.wager || current.pending) return
      const merged = {
        ...current,
        ...remote,
        usedIds: current.usedIds.length ? current.usedIds : ((remote.usedIds as string[] | undefined) ?? []),
        graded: current.graded,
        crib: typeof remote.crib === 'string' ? remote.crib : current.crib,
        pending: current.pending ?? ((remote.pending as HostSecrets['pending']) ?? null),
      }
      secretsRef.current = merged
      saveSecrets(match.id, merged)
      setCrib(merged.crib)
      setPreview(previewFromSecrets(merged))
    })
    return () => {
      cancelled = true
    }
  }, [match?.id])

  useEffect(() => {
    if (!match || match.status !== 'active') return
    if (match.phaseState.question || match.phaseState.wager) return
    if (match.phaseState.act !== 1 && match.phaseState.act !== 3) return
    if (match.phaseState.act === 1 && match.phaseState.act1Index >= match.phaseState.act1Total) return
    if (match.phaseState.act === 3 && match.phaseState.act3Index >= match.phaseState.act3Total) return
    stageNextQuestion(match.phaseState.act)
  }, [
    match?.id,
    match?.status,
    match?.phaseState.act,
    match?.phaseState.question?.id,
    match?.phaseState.wager,
    match?.phaseState.act1Index,
    match?.phaseState.act3Index,
    bank.length,
  ])

  useEffect(() => {
    if (!match) return
    const questionId = match.phaseState.question?.id
    if (questionId && questionId !== 'wager') {
      const source = bank.find((item) => item.id === questionId)
      if (source && match.phaseState.question?.bookTitle === source.bookTitle) {
        const nextCrib = cribFor(source)
        if (secretsRef.current.crib !== nextCrib) {
          secretsRef.current.crib = nextCrib
          saveSecrets(match.id, secretsRef.current)
          setCrib(nextCrib)
        }
        const live = liveRef.current
        const reveal = live?.phaseState.answerReveal
        if (live?.phaseState.question?.id === questionId && reveal && reveal !== nextCrib) {
          live.phaseState = {
            ...live.phaseState,
            question: { ...live.phaseState.question, bookTitle: source.bookTitle },
            answerReveal: nextCrib,
          }
        }
      }
    }
    const wagerTitle = match.phaseState.wager?.bookTitle
    const wagerAnswer = secretsRef.current.wager?.answer
    if (!wagerTitle || !wagerAnswer) return
    const nextCrib = wagerAnswer.trim().toLowerCase() === wagerTitle.trim().toLowerCase() ? wagerTitle : `${wagerTitle} — ${wagerAnswer}`
    if (secretsRef.current.crib !== nextCrib) {
      secretsRef.current.crib = nextCrib
      saveSecrets(match.id, secretsRef.current)
      setCrib(nextCrib)
    }
    const live = liveRef.current
    if (!live?.phaseState.wager) return
    const reveal = live.phaseState.answerReveal
    if (live.phaseState.wager.bookTitle === wagerTitle && (!reveal || reveal === nextCrib)) return
    live.phaseState = {
      ...live.phaseState,
      wager: {
        ...live.phaseState.wager,
        bookTitle: wagerTitle,
        question: live.phaseState.wager.question
          ? { ...live.phaseState.wager.question, bookTitle: wagerTitle }
          : live.phaseState.wager.question,
      },
      answerReveal: reveal ? nextCrib : reveal,
    }
  }, [bank, match])

  useEffect(() => {
    if (!match || match.status !== 'active') return
    let primed = false
    const seen = new Set(loadSecrets(match.id).graded)
    return store.subscribeAnswers(match.id, (docs) => {
      if (!primed) {
        docs.forEach((doc) => seen.add(doc.id))
        primed = true
        secretsRef.current.graded = [...seen]
        saveSecrets(match.id, secretsRef.current)
        return
      }
      for (const doc of docs) {
        if (seen.has(doc.id)) continue
        seen.add(doc.id)
        grade(doc)
      }
      secretsRef.current.graded = [...seen]
      saveSecrets(match.id, secretsRef.current)
    })
  }, [match?.id, match?.status])

  function remember(next: HostSecrets, publish = false) {
    secretsRef.current = next
    if (match) saveSecrets(match.id, next)
    if (publish && match) {
      void store.writeMatchSecret(match.id, { ...next }).catch(() => undefined)
    }
    setCrib(next.crib)
    setPreview(previewFromSecrets(next))
  }

  function excludeSet() {
    return new Set(secretsRef.current.usedIds)
  }

  function toPending(question: Question): PendingHostQuestion {
    return {
      id: question.id,
      question: question.question,
      answer: question.answer,
      bookTitle: question.bookTitle,
      difficulty: question.difficulty,
    }
  }

  function resolvePendingQuestion(pending: PendingHostQuestion | null | undefined) {
    if (!pending) return null
    const fromBank = bankRef.current.find((item) => item.id === pending.id)
    if (!fromBank || fromBank.usedInTournament || excludeSet().has(fromBank.id)) return null
    return fromBank
  }

  function stageNextQuestion(act: 1 | 3) {
    const secrets = secretsRef.current
    const existing = resolvePendingQuestion(secrets.pending)
    if (existing) {
      secrets.pending = toPending(existing)
      secrets.crib = cribFor(existing)
      remember(secrets)
      return existing
    }
    const options =
      act === 3
        ? { difficulty: 'difficult' as const, plotOnly: true, exclude: excludeSet() }
        : { exclude: excludeSet() }
    const [question] = pickSpread(bankRef.current, 1, options)
    if (!question) {
      secrets.pending = null
      remember(secrets)
      return null
    }
    secrets.pending = toPending(question)
    secrets.crib = cribFor(question)
    remember(secrets)
    return question
  }

  function clearPending(message?: string) {
    const secrets = secretsRef.current
    secrets.pending = null
    if (message !== undefined) secrets.crib = message
    remember(secrets)
  }

  function schedule(immediate: boolean) {
    if (timerRef.current) window.clearTimeout(timerRef.current)
    const epoch = syncEpochRef.current
    const matchId = liveRef.current?.id
    const run = () => {
      if (epoch !== syncEpochRef.current) {
        if (outstandingRef.current === 0 && !timerRef.current) dirtyRef.current = false
        return
      }
      const current = liveRef.current
      if (!current || !matchId || current.id !== matchId) {
        dirtyRef.current = false
        return
      }
      const payload = {
        scoreA: current.scoreA,
        scoreB: current.scoreB,
        streakA: current.streakA ?? 0,
        streakB: current.streakB ?? 0,
        phaseState: current.phaseState,
        currentAct: current.currentAct,
        status: current.status,
        winnerId: current.winnerId,
        loserId: current.loserId,
        roomCode: current.roomCode,
      }
      outstandingRef.current += 1
      chainRef.current = chainRef.current
        .then(() => {
          if (epoch !== syncEpochRef.current) return
          if (liveRef.current?.id !== matchId) return
          return store.patch('matches', matchId, payload)
        })
        .finally(() => {
          outstandingRef.current = Math.max(0, outstandingRef.current - 1)
          if (outstandingRef.current === 0 && !timerRef.current) dirtyRef.current = false
        })
    }
    if (immediate) {
      run()
      return
    }
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      run()
    }, 280)
  }

  function edit(mutator: (next: Match) => void, immediate = true) {
    const current = liveRef.current
    if (!current) return
    const next = structuredClone(current)
    mutator(next)
    liveRef.current = next
    dirtyRef.current = true
    schedule(immediate)
  }

  async function consume(questions: Question[]) {
    const secrets = secretsRef.current
    const ids = questions.map((question) => question.id)
    secrets.usedIds = [...new Set([...secrets.usedIds, ...ids])]
    remember(secrets)
    await Promise.all(
      questions.map((question) =>
        store.patch('questions', question.id, { usedInTournament: true, updatedAt: Date.now() }),
      ),
    )
  }

  function grade(answer: AnswerDoc) {
    const current = liveRef.current
    if (!current) return
    const secrets = secretsRef.current
    const phase = current.phaseState
    const pair = `${answer.playerId}:${answer.key}`

    if (answer.kind === 'relay' && phase.act === 2 && phase.relay && !phase.relay.locked && answer.choice === secrets.relayAnswer) {
      secrets.graded = [...secrets.graded, pair]
      remember(secrets)
      edit((next) => {
        if (answer.teamId === next.teamAId) {
          next.scoreA += POINTS.relay
          bumpExclusiveStreak(next, 'A')
        } else {
          next.scoreB += POINTS.relay
          bumpExclusiveStreak(next, 'B')
        }
        if (next.phaseState.relay) {
          next.phaseState.relay.locked = true
          next.phaseState.relay.winnerTeamId = answer.teamId
        }
      })
      const endsAt = liveRef.current?.phaseState.minigameEndsAt ?? 0
      if (endsAt > Date.now() + 2800) {
        window.setTimeout(() => {
          const still = liveRef.current
          if (!still?.phaseState.relay?.locked) return
          if ((still.phaseState.minigameEndsAt ?? 0) <= Date.now()) return
          advanceRelayRound()
        }, 2500)
      }
      return
    }

    if ((answer.kind === 'boss' || answer.kind === 'sabotage') && phase.act === 2 && answer.choiceIndex !== null) {
      const keys = answer.kind === 'boss' ? secrets.bossKeys : secrets.sabotageKeys
      if (!keys || keys[answer.key] === undefined) return
      const correct = keys[answer.key] === answer.choiceIndex
      const count = activeCount(current, teamsRef.current, answer.teamId)

      if (answer.kind === 'boss' && phase.boss) {
        if (phase.boss.winnerSide) return
        const frozenUntil = phase.boss.frozenUntil?.[answer.playerId] ?? 0
        if (frozenUntil > Date.now()) return
        const hit = bossHitDamage(count, phase.boss.maxHp || BOSS_MAX_HP)
        const points = bossAnswerPoints(count)
        if (correct) {
          if (secrets.graded.includes(pair)) return
          secrets.graded = [...secrets.graded, pair]
          remember(secrets)
          edit((next) => {
            const boss = next.phaseState.boss
            if (!boss || boss.winnerSide) return
            const onA = answer.teamId === next.teamAId
            if (onA) {
              next.scoreA = applyBossScoreDelta(next.scoreA, points)
              bumpExclusiveStreak(next, 'A')
              boss.hpB = Math.max(0, boss.hpB - hit)
            } else {
              next.scoreB = applyBossScoreDelta(next.scoreB, points)
              bumpExclusiveStreak(next, 'B')
              boss.hpA = Math.max(0, boss.hpA - hit)
            }
            boss.damageA = Math.max(0, boss.maxHp - boss.hpA)
            boss.damageB = Math.max(0, boss.maxHp - boss.hpB)
            boss.missStreak = { ...(boss.missStreak ?? {}), [answer.playerId]: 0 }
            const teamName = (onA ? next.teamAName : next.teamBName) || (onA ? 'Team A' : 'Team B')
            const targetSide: 'A' | 'B' = onA ? 'B' : 'A'
            boss.lastHits = [
              {
                playerName: answer.playerName,
                teamId: answer.teamId,
                teamName,
                amount: hit,
                at: Date.now(),
                kind: 'hit' as const,
                targetSide,
              },
              ...(boss.lastHits ?? []),
            ].slice(0, 8)
            if (boss.hpA <= 0 || boss.hpB <= 0) {
              boss.winnerSide = boss.hpA <= 0 ? 'B' : 'A'
              next.phaseState.minigameEndsAt = Date.now()
              next.phaseState.timerEndsAt = null
            }
          }, false)
        } else {
          edit((next) => {
            const boss = next.phaseState.boss
            if (!boss || boss.winnerSide) return
            const onA = answer.teamId === next.teamAId
            if (onA) {
              next.scoreA = applyBossScoreDelta(next.scoreA, -points)
              boss.hpA = Math.max(0, boss.hpA - hit)
            } else {
              next.scoreB = applyBossScoreDelta(next.scoreB, -points)
              boss.hpB = Math.max(0, boss.hpB - hit)
            }
            boss.damageA = Math.max(0, boss.maxHp - boss.hpA)
            boss.damageB = Math.max(0, boss.maxHp - boss.hpB)
            const streak = (boss.missStreak?.[answer.playerId] ?? 0) + 1
            const missStreak = { ...(boss.missStreak ?? {}), [answer.playerId]: streak }
            const frozenUntilMap = { ...(boss.frozenUntil ?? {}) }
            if (streak >= 2) {
              missStreak[answer.playerId] = 0
              frozenUntilMap[answer.playerId] = Date.now() + BOSS_FREEZE_MS
            }
            boss.missStreak = missStreak
            boss.frozenUntil = frozenUntilMap
            const teamName = (onA ? next.teamAName : next.teamBName) || (onA ? 'Team A' : 'Team B')
            const targetSide: 'A' | 'B' = onA ? 'A' : 'B'
            boss.lastHits = [
              {
                playerName: answer.playerName,
                teamId: answer.teamId,
                teamName,
                amount: hit,
                at: Date.now(),
                kind: 'miss' as const,
                targetSide,
              },
              ...(boss.lastHits ?? []),
            ].slice(0, 8)
            if (boss.hpA <= 0 || boss.hpB <= 0) {
              boss.winnerSide = boss.hpA <= 0 ? 'B' : 'A'
              next.phaseState.minigameEndsAt = Date.now()
              next.phaseState.timerEndsAt = null
            }
          }, false)
        }
        return
      }

      if (!correct) return
      if (secrets.graded.includes(pair)) return
      secrets.graded = [...secrets.graded, pair]
      remember(secrets)
      const gain = 100 / count
      edit((next) => {
        const onA = answer.teamId === next.teamAId
        if (onA) {
          next.scoreA += gain
          bumpExclusiveStreak(next, 'A')
        } else {
          next.scoreB += gain
          bumpExclusiveStreak(next, 'B')
        }
        if (answer.kind === 'sabotage' && next.phaseState.sabotage) {
          const sabotage = next.phaseState.sabotage
          const meters = { ...(sabotage.playerMeters ?? {}) }
          meters[answer.playerId] = Math.min(SABOTAGE_CHARGE_READY, (meters[answer.playerId] ?? 0) + 1)
          sabotage.playerMeters = meters
          // Keep legacy team meters as a rough “ready players” signal for the host strip.
          const teamPlayers = Object.entries(next.connectedPlayers).filter(([, player]) => player.teamId === answer.teamId)
          const charged = teamPlayers.filter(([id]) => (meters[id] ?? 0) >= SABOTAGE_CHARGE_READY).length
          const teamFill = teamPlayers.length
            ? Math.min(100, Math.round((charged / teamPlayers.length) * 100))
            : Math.min(100, Math.round(((meters[answer.playerId] ?? 0) / SABOTAGE_CHARGE_READY) * 100))
          if (onA) sabotage.meterA = teamFill
          else sabotage.meterB = teamFill
        }
      }, false)
      return
    }

    if (answer.kind === 'power' && phase.act === 2 && phase.sabotage) {
      const onA = answer.teamId === current.teamAId
      const charge = phase.sabotage.playerMeters?.[answer.playerId] ?? 0
      if (charge < SABOTAGE_CHARGE_READY) return
      const type = answer.choice as SabotageType
      if (!['blizzard', 'scramble', 'heist'].includes(type)) return
      const againstTeamId = onA ? current.teamBId : current.teamAId
      if (!againstTeamId) return
      if (type !== 'heist') {
        const targetId = answer.targetPlayerId
        if (!targetId) return
        const target = current.connectedPlayers[targetId]
        if (!target || target.teamId !== againstTeamId) return
      }
      secrets.graded = [...secrets.graded, pair]
      remember(secrets)
      edit((next) => {
        const sabotage = next.phaseState.sabotage
        if (!sabotage) return
        const meters = { ...(sabotage.playerMeters ?? {}) }
        meters[answer.playerId] = 0
        sabotage.playerMeters = meters
        const teamPlayers = Object.entries(next.connectedPlayers).filter(([, player]) => player.teamId === answer.teamId)
        const charged = teamPlayers.filter(([id]) => (meters[id] ?? 0) >= SABOTAGE_CHARGE_READY).length
        const teamFill = teamPlayers.length ? Math.min(100, Math.round((charged / teamPlayers.length) * 100)) : 0
        if (onA) sabotage.meterA = teamFill
        else sabotage.meterB = teamFill

        const against = onA ? next.teamBId : next.teamAId
        if (!against) return
        let heistAmount: number | null = null
        if (type === 'heist') {
          if (onA) {
            heistAmount = Math.round(next.scoreB * 0.15)
            next.scoreB = Math.max(0, next.scoreB - heistAmount)
            next.scoreA += heistAmount
          } else {
            heistAmount = Math.round(next.scoreA * 0.15)
            next.scoreA = Math.max(0, next.scoreA - heistAmount)
            next.scoreB += heistAmount
          }
        }
        const effect: ActiveSabotage = {
          againstTeamId: against,
          againstPlayerId: type === 'heist' ? null : (answer.targetPlayerId ?? null),
          againstPlayerName: type === 'heist' ? null : (answer.targetPlayerName ?? null),
          type,
          endsAt: Date.now() + (type === 'heist' ? HEIST_FLASH_MS : type === 'scramble' ? SCRAMBLE_MS : SABOTAGE_MS),
          byName: answer.playerName,
          byPlayerId: answer.playerId,
          heistAmount,
        }
        const now = Date.now()
        sabotage.effects = [...(sabotage.effects ?? []).filter((item) => item.endsAt > now), effect]
        sabotage.active = effect
      })
    }

    if (answer.kind === 'wager' && phase.wager && secrets.wager && (answer.key === 'wager-text' || answer.key === 'wager-lock')) {
      if (!phase.wager.questionRevealed || phase.wager.resolved || phase.wager.answersRevealed) return
      const side = answer.teamId === current.teamAId ? 'A' : answer.teamId === current.teamBId ? 'B' : null
      if (!side) return
      if ((side === 'A' && phase.wager.answerLockedA) || (side === 'B' && phase.wager.answerLockedB)) return
      const expired = phase.wager.answerEndsAt !== null && answer.at > phase.wager.answerEndsAt + 750
      if (expired && answer.key === 'wager-text') return
      edit((next) => {
        const wager = next.phaseState.wager
        if (!wager || wager.resolved || wager.answersRevealed) return
        if ((side === 'A' && wager.answerLockedA) || (side === 'B' && wager.answerLockedB)) return
        const list = side === 'A' ? wager.submissionsA : wager.submissionsB
        const nextList = upsertSubmission(list ?? [], {
          playerId: answer.playerId,
          playerName: answer.playerName,
          text: answer.choice,
          at: answer.at,
        })
        if (side === 'A') {
          wager.submissionsA = nextList
          wager.answerTextA = answer.choice
          wager.answerByA = answer.playerName
          wager.answerAtA = answer.at
        } else {
          wager.submissionsB = nextList
          wager.answerTextB = answer.choice
          wager.answerByB = answer.playerName
          wager.answerAtB = answer.at
        }
      })
      return
    }

    if (answer.kind === 'wager' && phase.wager && secrets.wager && answer.wagerPercent !== null) {
      if (phase.wager.questionRevealed || phase.wager.resolved) return
      const percent = Math.max(0, Math.min(50, Math.round(answer.wagerPercent)))
      edit((next) => {
        const wager = next.phaseState.wager
        if (!wager || wager.questionRevealed) return
        if (answer.teamId === next.teamAId) {
          wager.votesA = { ...(wager.votesA ?? {}), [answer.playerId]: percent }
          wager.percentA = majorityPercent(wager.votesA)
        }
        if (answer.teamId === next.teamBId) {
          wager.votesB = { ...(wager.votesB ?? {}), [answer.playerId]: percent }
          wager.percentB = majorityPercent(wager.votesB)
        }
      })
    }
  }

  function dealRelayPrompt() {
    const current = liveRef.current
    if (!current) return false
    const fromBooks = [...new Set(booksRef.current.map((book) => book.title.trim()).filter(Boolean))]
    const titles = fromBooks.length > 0 ? fromBooks : BOOK_TITLES
    const [question] = pickSpread(bankRef.current, 1, { exclude: excludeSet() })
    if (!question) {
      setError('Book Relay needs another unused question.')
      return false
    }
    const secrets = secretsRef.current
    secrets.relayAnswer = question.bookTitle
    secrets.crib = `Relay answer: ${question.bookTitle}`
    remember(secrets, true)
    if (minigameMarksQuestionsUsed('relay')) void consume([question])
    const assignments = {
      ...relayAssignments(playersFor(current, current.teamAId), question.bookTitle, titles),
      ...relayAssignments(playersFor(current, current.teamBId), question.bookTitle, titles),
    }
    const priorRound = current.phaseState.relay?.round ?? 0
    edit((next) => {
      next.phaseState.minigame = 'relay'
      next.phaseState.minigameStarted = true
      next.phaseState.wheelSpinning = false
      next.phaseState.relay = {
        prompt: question.question,
        assignments,
        winnerTeamId: null,
        locked: false,
        round: priorRound + 1,
      }
    })
    return true
  }

  function advanceRelayRound() {
    const current = liveRef.current
    if (!current || current.phaseState.minigame !== 'relay') return
    if ((current.phaseState.minigameEndsAt ?? 0) <= Date.now()) return
    dealRelayPrompt()
  }

  return {
    error,
    setError,
    crib,
    preview,
    shotClock,
    setShotClock,
    stealArmed,
    busy,
    clearError() {
      setError(null)
    },
    toggleSteal() {
      setStealArmed((value) => !value)
    },
    revealAct1() {
      const current = liveRef.current
      if (!current) return
      if (current.phaseState.act1Index >= current.phaseState.act1Total) return
      const question = stageNextQuestion(1)
      if (!question) {
        setError('No unused questions left in this mode. Reset the used flags or add more.')
        return
      }
      setError(null)
      awardedThisQuestionRef.current = false
      const showBook = question.answer.trim().toLowerCase() !== question.bookTitle.trim().toLowerCase()
      const secrets = secretsRef.current
      secrets.pending = null
      secrets.crib = cribFor(question)
      remember(secrets, true)
      void consume([question])
      edit((next) => {
        next.currentAct = 1
        next.phaseState.act = 1
        next.phaseState.question = publicQuestion(question, showBook)
        next.phaseState.answerReveal = null
        next.phaseState.timerEndsAt = shotClock ? Date.now() + SHOT_CLOCK_MS : null
      })
    },
    award(side: 'A' | 'B', act: 1 | 3) {
      const points = act === 3 ? POINTS.act3 : stealArmed ? POINTS.steal : POINTS.act1
      setStealArmed(false)
      awardedThisQuestionRef.current = true
      edit((next) => {
        if (side === 'A') next.scoreA += points
        else next.scoreB += points
        bumpExclusiveStreak(next, side)
        next.phaseState.answerReveal = secretsRef.current.crib
      })
    },
    bonus(side: 'A' | 'B') {
      edit((next) => {
        if (side === 'A') next.scoreA += 1
        else next.scoreB += 1
      })
    },
    skip() {
      const brokeStreak = !awardedThisQuestionRef.current
      awardedThisQuestionRef.current = false
      edit((next) => {
        if (brokeStreak) clearStreaks(next)
        next.phaseState.answerReveal = secretsRef.current.crib || next.phaseState.answerReveal
        next.phaseState.question = null
        next.phaseState.timerEndsAt = null
        if (next.phaseState.act === 1) next.phaseState.act1Index += 1
        if (next.phaseState.act === 3 && !next.phaseState.wager) next.phaseState.act3Index += 1
      })
      const current = liveRef.current
      if (current && (current.phaseState.act === 1 || current.phaseState.act === 3) && !current.phaseState.wager) {
        window.setTimeout(() => stageNextQuestion(current.phaseState.act === 3 ? 3 : 1), 0)
      }
    },
    startAct2() {
      clearPending('Act 2 is on the Chromebooks. Spin the wheel, then start the minigame.')
      edit((next) => {
        next.currentAct = 2
        next.phaseState.act = 2
        next.phaseState.question = null
        next.phaseState.answerReveal = null
        next.phaseState.timerEndsAt = null
        next.phaseState.wheelSpinning = false
        next.phaseState.wheelResult = null
        next.phaseState.minigame = null
        next.phaseState.minigameStarted = false
      })
    },
    /** Spin the projector wheel. Pass a minigame to force the landing (still animates). */
    spinWheel(forced?: Minigame) {
      const choices = ['relay', 'boss', 'sabotage'] as const
      const result: Minigame = forced && choices.includes(forced) ? forced : choices[Math.floor(Math.random() * 3)]
      edit((next) => {
        next.phaseState.wheelSpinning = true
        next.phaseState.wheelResult = result
        next.phaseState.spinStartedAt = Date.now()
        next.phaseState.minigameStarted = false
        next.phaseState.minigame = null
      })
    },
    nextRelay() {
      advanceRelayRound()
    },
    startMinigame() {
      const current = liveRef.current
      if (!current?.phaseState.wheelResult) return
      const result = current.phaseState.wheelResult
      if (result === 'relay') {
        edit((next) => {
          next.phaseState.minigameEndsAt = Date.now() + ACT2_MS.relay
          next.phaseState.relay = null
        })
        if (!dealRelayPrompt()) return
        return
      }
      // Chromebook-only: draw from the full short-answer bank, including Act 1 usedIds.
      const built = buildChromebookRapidPool(bankRef.current, 12)
      if (built.pool.length < 4) {
        setError(chromebookRapidShortageMessage(bankRef.current))
        return
      }
      const secrets = secretsRef.current
      if (result === 'boss') secrets.bossKeys = built.keys
      else secrets.sabotageKeys = built.keys
      secrets.crib = 'Chromebooks grade themselves. Each button is the real answer or another answer from that book.'
      remember(secrets, true)
      // Boss / Plot Twist: minigameMarksQuestionsUsed is false — do not consume into usedIds.
      if (minigameMarksQuestionsUsed(result)) {
        const served = new Set(built.pool.map((item) => item.key.slice(0, item.key.lastIndexOf('#'))))
        void consume(
          bankRef.current.filter((question) => served.has(question.id)),
        )
      }
      edit((next) => {
        next.phaseState.minigame = result
        next.phaseState.minigameStarted = true
        next.phaseState.wheelSpinning = false
        next.phaseState.minigameEndsAt = Date.now() + ACT2_MS[result]
        if (result === 'boss') {
          const villain = pickBossVillain(Date.now())
          next.phaseState.boss = {
            pool: built.pool,
            hpA: BOSS_MAX_HP,
            hpB: BOSS_MAX_HP,
            maxHp: BOSS_MAX_HP,
            damageA: 0,
            damageB: 0,
            bossName: villain.name,
            bossId: villain.id,
            winnerSide: null,
            missStreak: {},
            frozenUntil: {},
            lastHits: [],
          }
        } else {
          next.phaseState.sabotage = {
            pool: built.pool,
            meterA: 0,
            meterB: 0,
            playerMeters: {},
            effects: [],
            active: null,
          }
        }
      })
    },
    endMinigame() {
      edit((next) => {
        next.currentAct = 3
        next.phaseState.act = 3
        next.phaseState.minigame = null
        next.phaseState.minigameStarted = false
        next.phaseState.minigameEndsAt = null
        next.phaseState.relay = null
        next.phaseState.boss = null
        next.phaseState.sabotage = null
        next.phaseState.wheelSpinning = false
        next.phaseState.wheelResult = null
        next.phaseState.spinStartedAt = null
        next.phaseState.question = null
        next.phaseState.answerReveal = null
        next.phaseState.timerEndsAt = null
      })
      window.setTimeout(() => stageNextQuestion(3), 0)
    },
    /** History mode only: finish the current Act 2 game and spin again without leaving Act 2. */
    anotherMinigame() {
      const current = liveRef.current
      if (!current || current.mode !== 'history') return
      if (current.phaseState.act !== 2 || !current.phaseState.minigameStarted) return
      const secrets = secretsRef.current
      secrets.relayAnswer = undefined
      secrets.bossKeys = undefined
      secrets.sabotageKeys = undefined
      secrets.graded = []
      secrets.crib = 'Spin again for another History minigame. Scores from the last game stay.'
      remember(secrets, true)
      clearPending('History class: spin again for another minigame, or Continue to Act 3 when you are done.')
      edit((next) => {
        next.currentAct = 2
        next.phaseState.act = 2
        next.phaseState.minigame = null
        next.phaseState.minigameStarted = false
        next.phaseState.minigameEndsAt = null
        next.phaseState.relay = null
        next.phaseState.boss = null
        next.phaseState.sabotage = null
        next.phaseState.wheelSpinning = false
        next.phaseState.wheelResult = null
        next.phaseState.spinStartedAt = null
        next.phaseState.question = null
        next.phaseState.answerReveal = null
        next.phaseState.timerEndsAt = null
      })
    },
    revealAct3() {
      const current = liveRef.current
      if (!current) return
      if (current.phaseState.act3Index >= current.phaseState.act3Total) return
      const question = stageNextQuestion(3)
      if (!question) {
        setError('No unused difficult plot questions left.')
        return
      }
      setError(null)
      awardedThisQuestionRef.current = false
      const secrets = secretsRef.current
      secrets.pending = null
      secrets.crib = cribFor(question)
      remember(secrets, true)
      void consume([question])
      edit((next) => {
        next.phaseState.question = publicQuestion(question, true)
        next.phaseState.answerReveal = null
        next.phaseState.timerEndsAt = shotClock ? Date.now() + SHOT_CLOCK_MS : null
      })
    },
    beginWager() {
      clearPending()
      const [question] = pickSpread(bankRef.current, 1, {
        difficulty: 'difficult',
        plotOnly: true,
        exclude: excludeSet(),
      })
      if (!question) {
        setError('The final wager needs one unused difficult question.')
        return
      }
      setError(null)
      const secrets = secretsRef.current
      secrets.pending = null
      secrets.wager = { prompt: question.question, answer: question.answer, percentA: null, percentB: null }
      secrets.crib = cribFor(question)
      remember(secrets, true)
      void consume([question])
      edit((next) => {
        next.phaseState.question = null
        next.phaseState.answerReveal = null
        next.phaseState.timerEndsAt = null
        next.phaseState.wager = {
          bookTitle: question.bookTitle,
          question: null,
          questionRevealed: false,
          answersRevealed: false,
          lockedA: false,
          lockedB: false,
          resolved: false,
          percentA: null,
          percentB: null,
          votesA: {},
          votesB: {},
          correctA: null,
          correctB: null,
          deltaA: null,
          deltaB: null,
          submissionsA: [],
          submissionsB: [],
          answerTextA: '',
          answerTextB: '',
          answerAtA: null,
          answerAtB: null,
          answerByA: null,
          answerByB: null,
          answerLockedA: false,
          answerLockedB: false,
          answerEndsAt: null,
        }
      })
    },
    revealWager() {
      const secrets = secretsRef.current
      if (!secrets.wager) return
      const current = liveRef.current?.phaseState.wager
      const frozenA = majorityPercent(current?.votesA) ?? current?.percentA ?? 0
      const frozenB = majorityPercent(current?.votesB) ?? current?.percentB ?? 0
      secrets.wager.percentA = frozenA
      secrets.wager.percentB = frozenB
      remember(secrets, true)
      const endsAt = Date.now() + WAGER_ANSWER_MS
      if (wagerTimerRef.current) window.clearTimeout(wagerTimerRef.current)
      wagerTimerRef.current = window.setTimeout(() => {
        edit((next) => {
          const wager = next.phaseState.wager
          if (!wager || !wager.questionRevealed || wager.resolved) return
          next.phaseState.timerEndsAt = null
        })
      }, WAGER_ANSWER_MS + 400)
      edit((next) => {
        if (!next.phaseState.wager) return
        next.phaseState.timerEndsAt = endsAt
        next.phaseState.wager.answerEndsAt = endsAt
        next.phaseState.wager.questionRevealed = true
        next.phaseState.wager.lockedA = true
        next.phaseState.wager.lockedB = true
        next.phaseState.wager.percentA = frozenA
        next.phaseState.wager.percentB = frozenB
        next.phaseState.wager.question = {
          id: 'wager',
          text: secrets.wager?.prompt ?? '',
          bookTitle: next.phaseState.wager.bookTitle,
          difficulty: 'difficult',
          showBook: true,
        }
      })
    },
    /** Publish every Chromebook submission to the projector, earliest first. */
    revealWagerAnswers() {
      const current = liveRef.current?.phaseState.wager
      if (!current?.questionRevealed || current.answersRevealed) return
      if (wagerTimerRef.current) {
        window.clearTimeout(wagerTimerRef.current)
        wagerTimerRef.current = null
      }
      edit((next) => {
        const wager = next.phaseState.wager
        if (!wager?.questionRevealed || wager.answersRevealed) return
        wager.answersRevealed = true
        wager.answerLockedA = true
        wager.answerLockedB = true
        next.phaseState.timerEndsAt = null
        wager.answerEndsAt = null
      })
    },
    gradeWager(side: 'A' | 'B', correct: boolean) {
      const secrets = secretsRef.current
      if (!secrets.wager) return
      const already = liveRef.current?.phaseState.wager
      if (!already?.questionRevealed) return
      if (side === 'A' && already.correctA !== null) return
      if (side === 'B' && already.correctB !== null) return
      edit((next) => {
        const wager = next.phaseState.wager
        if (!wager) return
        if (side === 'A') {
          wager.correctA = correct
          wager.percentA = secrets.wager?.percentA ?? wager.percentA ?? 0
        } else {
          wager.correctB = correct
          wager.percentB = secrets.wager?.percentB ?? wager.percentB ?? 0
        }
        if (wager.correctA === null || wager.correctB === null) return
        const baseA = next.scoreA
        const baseB = next.scoreB
        const deltaA = Math.round((baseA * (wager.percentA ?? 0)) / 100)
        const deltaB = Math.round((baseB * (wager.percentB ?? 0)) / 100)
        next.scoreA = wager.correctA ? baseA + deltaA : Math.max(0, baseA - deltaA)
        next.scoreB = wager.correctB ? baseB + deltaB : Math.max(0, baseB - deltaB)
        applySideResult(next, 'A', Boolean(wager.correctA))
        applySideResult(next, 'B', Boolean(wager.correctB))
        wager.deltaA = wager.correctA ? deltaA : -deltaA
        wager.deltaB = wager.correctB ? deltaB : -deltaB
        wager.resolved = true
        wager.answersRevealed = true
        wager.answerLockedA = true
        wager.answerLockedB = true
        next.phaseState.answerReveal = secrets.crib
        next.phaseState.timerEndsAt = null
      })
    },
    async endMatch() {
      const current = liveRef.current
      if (!current?.teamAId || !current.teamBId) return
      if (Math.round(current.scoreA) === Math.round(current.scoreB)) {
        setError('Scores are tied. Give one team a bonus point, then end the match.')
        return
      }
      setBusy(true)
      setError(null)
      try {
        const winnerId = current.scoreA > current.scoreB ? current.teamAId : current.teamBId
        const merged = matchesRef.current.map((item) =>
          item.id === current.id ? { ...item, scoreA: current.scoreA, scoreB: current.scoreB } : item,
        )
        const result = applyMatchResult(merged, standingsFromTeams(teamsRef.current), current.id, winnerId)
        const finished = result.matches.find((item) => item.id === current.id)
        if (finished) finished.phaseState = current.phaseState
        await store.saveMany('matches', result.matches)
        const nextTeams = teamsRef.current.map((team) => {
          const standing = result.standings.find((item) => item.id === team.id)
          return standing ? { ...team, ...standing } : team
        })
        await store.saveMany('teams', nextTeams)
        const session = await store.getDoc<{ id: 'live'; mode: Match['mode'] }>('session', 'live')
        await store.save('session', {
          id: 'live',
          mode: session?.mode ?? current.mode,
          activeMatchId: current.id,
          scene: 'victory',
          updatedAt: Date.now(),
        })
        liveRef.current = result.matches.find((item) => item.id === current.id) ?? current
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'The bracket did not advance.')
      } finally {
        setBusy(false)
      }
    },
    async cancelMatch() {
      const current = liveRef.current
      if (!current) return
      setBusy(true)
      try {
        // Drop in-flight score/phase patches so they cannot rewrite this match after reset/launch.
        abandonPendingWrites()
        liveRef.current = null
        await store.patch('matches', current.id, {
          status: 'pending',
          roomCode: null,
          scoreA: 0,
          scoreB: 0,
          streakA: 0,
          streakB: 0,
          winnerId: null,
          loserId: null,
          connectedPlayers: {},
          phaseState: emptyPhase(current.phaseState.act1Total, current.phaseState.act3Total),
          currentAct: 1,
        })
        const session = await store.getDoc<{ mode: Match['mode'] }>('session', 'live')
        await store.save('session', {
          id: 'live',
          mode: session?.mode ?? current.mode,
          activeMatchId: null,
          scene: 'bracket',
          updatedAt: Date.now(),
        })
      } finally {
        setBusy(false)
      }
    },
  }
}
