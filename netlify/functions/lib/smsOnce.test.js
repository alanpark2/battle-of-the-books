import { describe, expect, it } from 'vitest'
import { denverDateKey, pickReminderRecipients } from './smsOnce.js'

describe('reminder send lock', () => {
  it('formats the Denver calendar date', () => {
    expect(denverDateKey(new Date('2026-12-03T07:30:00Z'))).toBe('2026-12-03')
    expect(denverDateKey(new Date('2026-12-03T06:30:00Z'))).toBe('2026-12-02')
  })

  it('sends each phone number at most once per day', () => {
    const today = '2026-12-03'
    const chosen = pickReminderRecipients(
      [
        { id: 'a', phone: '(303) 555-0199', optOutToken: 't1', lastSmsSentDate: null },
        { id: 'b', phone: '3035550199', optOutToken: 't2', lastSmsSentDate: null },
        { id: 'c', phone: '3035550100', optOutToken: 't3', lastSmsSentDate: today },
        { id: 'd', phone: '7205550101', optOutToken: 't4', lastSmsSentDate: '2026-12-02' },
      ],
      today,
    )
    expect(chosen.map((teacher) => teacher.id)).toEqual(['a', 'd'])
  })
})
