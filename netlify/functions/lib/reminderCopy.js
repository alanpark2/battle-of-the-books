export function siteBase(env = process.env) {
  const raw = env.SITE_URL || env.URL || env.DEPLOY_PRIME_URL || ''
  return String(raw).replace(/\/$/, '')
}

export function pickBookForReminder(books) {
  if (!books.length) return null
  const incomplete = books.filter((book) => book.questionCount < 20)
  if (incomplete.length) {
    return [...incomplete].sort((a, b) => a.questionCount - b.questionCount || a.title.localeCompare(b.title))[0]
  }
  return [...books].sort((a, b) => b.questionCount - a.questionCount || a.title.localeCompare(b.title))[0]
}

export function buildReminder({ count, bookTitle, bookId, siteUrl, token }) {
  const base = String(siteUrl || '').replace(/\/$/, '')
  const opt = `${base}/opt-out?t=${token}`
  if (count < 20) {
    return `Battle of the Books check-in! You've written ${count}/20 questions for ${bookTitle}. Jump back in here: ${base}/teachers/book/${bookId} — Pause reminders: ${opt}`
  }
  return `Awesome work! You hit ${count}/20 questions for ${bookTitle}! Want to claim another book to read? ${base}/teachers — All done for the year? Tap here to stop texts: ${opt}`
}

export function claimNudge({ siteUrl, token }) {
  const base = String(siteUrl || '').replace(/\/$/, '')
  return `Battle of the Books check-in! You haven't claimed a book yet. Pick one to read and write questions for: ${base}/teachers — Pause reminders: ${base}/opt-out?t=${token}`
}
