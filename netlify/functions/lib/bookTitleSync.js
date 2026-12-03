export function replaceLeadingTitle(text, from, to) {
  if (!from || from === to) return text
  if (text === from) return to
  const emDash = `${from} — `
  if (text.startsWith(emDash)) return `${to} — ${text.slice(emDash.length)}`
  const hyphen = `${from} - `
  if (text.startsWith(hyphen)) return `${to} - ${text.slice(hyphen.length)}`
  return text
}

export function retitlePhaseState(phase, from, to) {
  if (!phase || typeof phase !== 'object' || !from || from === to) return { phase, changed: false }
  const next = JSON.parse(JSON.stringify(phase))
  let changed = false
  const swap = (value) => {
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
  return { phase: next, changed }
}

export function retitleSecret(secret, from, to) {
  if (!secret || !from || from === to) return { secret, changed: false }
  const next = JSON.parse(JSON.stringify(secret))
  if (typeof next.crib !== 'string') return { secret: next, changed: false }
  const updated = replaceLeadingTitle(next.crib, from, to)
  if (updated === next.crib) return { secret: next, changed: false }
  next.crib = updated
  return { secret: next, changed: true }
}
