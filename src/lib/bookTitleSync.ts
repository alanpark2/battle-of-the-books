import type { PhaseState } from '../types.ts'

/**
 * Rewrites stored bookTitle labels after a rename.
 * Relay choices are left alone: they are the answer key already dealt to Chromebooks,
 * and the host grades those exact strings.
 */
export function replaceLeadingTitle(text: string, from: string, to: string) {
  if (!from || from === to) return text
  if (text === from) return to
  const emDash = `${from} — `
  if (text.startsWith(emDash)) return `${to} — ${text.slice(emDash.length)}`
  const hyphen = `${from} - `
  if (text.startsWith(hyphen)) return `${to} - ${text.slice(hyphen.length)}`
  return text
}

export function retitlePhaseState<T>(phase: T, from: string, to: string): { phase: T; changed: boolean } {
  if (!phase || typeof phase !== 'object' || !from || from === to) return { phase, changed: false }
  const next = JSON.parse(JSON.stringify(phase)) as {
    question?: { bookTitle?: string } | null
    wager?: { bookTitle?: string; question?: { bookTitle?: string } | null } | null
    answerReveal?: string | null
  }
  let changed = false
  const swap = (value: string | undefined) => {
    if (value === from) {
      changed = true
      return to
    }
    return value
  }
  if (next.question) next.question.bookTitle = swap(next.question.bookTitle)
  if (next.wager) {
    next.wager.bookTitle = swap(next.wager.bookTitle)
    if (next.wager.question) next.wager.question.bookTitle = swap(next.wager.question.bookTitle)
  }
  if (typeof next.answerReveal === 'string') {
    const updated = replaceLeadingTitle(next.answerReveal, from, to)
    if (updated !== next.answerReveal) {
      next.answerReveal = updated
      changed = true
    }
  }
  return { phase: next as T, changed }
}

export function retitleSecret(secret: Record<string, unknown> | null, from: string, to: string) {
  if (!secret || !from || from === to) return { secret, changed: false }
  const next = JSON.parse(JSON.stringify(secret)) as Record<string, unknown>
  if (typeof next.crib !== 'string') return { secret: next, changed: false }
  const updated = replaceLeadingTitle(next.crib, from, to)
  if (updated === next.crib) return { secret: next, changed: false }
  next.crib = updated
  return { secret: next, changed: true }
}

export function adoptBookLabels(local: PhaseState, remote: PhaseState): PhaseState {
  let question = local.question
  let wager = local.wager
  let changed = false
  if (question && remote.question && question.id === remote.question.id && question.bookTitle !== remote.question.bookTitle) {
    question = { ...question, bookTitle: remote.question.bookTitle }
    changed = true
  }
  if (wager && remote.wager && wager.bookTitle !== remote.wager.bookTitle) {
    wager = {
      ...wager,
      bookTitle: remote.wager.bookTitle,
      question:
        wager.question && remote.wager.question
          ? { ...wager.question, bookTitle: remote.wager.question.bookTitle || remote.wager.bookTitle }
          : wager.question,
    }
    changed = true
  }
  if (!changed) return local
  return { ...local, question, wager }
}
