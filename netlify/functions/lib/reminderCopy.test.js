import { describe, expect, it } from 'vitest'
import { denverWeekday } from './denverDay.js'
import { buildReminder, claimNudge, pickBookForReminder } from './reminderCopy.js'
import { last10, phonesMatch } from './phone.js'

describe('reminder copy', () => {
  it('names the weekday in Mountain Time', () => {
    expect(denverWeekday(new Date('2026-12-03T18:00:00Z'))).toBe('Thursday')
    expect(denverWeekday(new Date('2026-12-04T07:30:00Z'))).toBe('Friday')
  })

  it('matches the check-in and completion texts', () => {
    expect(
      buildReminder({
        count: 12,
        bookTitle: 'Holes',
        bookId: 'holes',
        siteUrl: 'https://books.example',
        token: 'abc',
      }),
    ).toBe(
      "Battle of the Books check-in! You've written 12/20 questions for Holes. Jump back in here: https://books.example/teachers/book/holes — Pause reminders: https://books.example/opt-out?t=abc",
    )
    expect(
      buildReminder({
        count: 20,
        bookTitle: 'Wonder',
        bookId: 'wonder',
        siteUrl: 'https://books.example/',
        token: 'xyz',
      }),
    ).toBe(
      'Awesome work! You hit 20/20 questions for Wonder! Want to claim another book to read? https://books.example/teachers — All done for the year? Tap here to stop texts: https://books.example/opt-out?t=xyz',
    )
    expect(claimNudge({ siteUrl: 'https://books.example', token: 't' })).toContain('/teachers')
  })

  it('picks the book furthest from the goal', () => {
    const chosen = pickBookForReminder([
      { id: 'a', title: 'A', questionCount: 18 },
      { id: 'b', title: 'B', questionCount: 4 },
    ])
    expect(chosen.id).toBe('b')
    const done = pickBookForReminder([
      { id: 'a', title: 'A', questionCount: 20 },
      { id: 'b', title: 'B', questionCount: 24 },
    ])
    expect(done.id).toBe('b')
  })

  it('compares the last ten phone digits', () => {
    expect(last10('(303) 555-0199')).toBe('3035550199')
    expect(phonesMatch('+1 303-555-0199', '3035550199')).toBe(true)
    expect(phonesMatch('3035550100', '3035550199')).toBe(false)
    expect(phonesMatch('555', '555')).toBe(false)
  })
})
