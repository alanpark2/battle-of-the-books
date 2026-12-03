export function denverWeekday(date = new Date()) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Denver',
    weekday: 'long',
  }).format(date)
}

export function isReminderWeekday(day) {
  return ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].includes(day)
}
