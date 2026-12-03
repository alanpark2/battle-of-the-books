import { last10 } from './phone.js'

export function denverDateKey(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Denver',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

export function pickReminderRecipients(teachers, today) {
  const seen = new Set()
  const chosen = []
  for (const teacher of teachers) {
    const phone = last10(teacher.phone)
    if (!phone || !teacher.optOutToken) continue
    if (teacher.lastSmsSentDate === today || seen.has(phone)) {
      seen.add(phone)
      continue
    }
    seen.add(phone)
    chosen.push({ ...teacher, phone })
  }
  return chosen
}
