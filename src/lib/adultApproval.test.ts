import { describe, expect, it } from 'vitest'
import { adultRosterEntry, compareAdultReaders, parseAdultApproval } from './adultApproval.ts'

describe('parseAdultApproval', () => {
  it('accepts a teacher or a parent who agrees to the pledge', () => {
    expect(parseAdultApproval({
      name: '  Ada   Park ',
      role: 'teacher',
      pledgeAccepted: true,
      accessCode: 'not-used',
    })).toEqual({ name: 'Ada Park', role: 'teacher', pledgeAccepted: true })
    expect(parseAdultApproval({ name: 'Bea Kim', role: 'parent', pledgeAccepted: true })).toEqual({
      name: 'Bea Kim',
      role: 'parent',
      pledgeAccepted: true,
    })
  })

  it('requires a name of reasonable length', () => {
    expect(parseAdultApproval({ name: '   ', role: 'teacher', pledgeAccepted: true })).toEqual({ error: 'Type your name.' })
    expect(parseAdultApproval({ name: 12, role: 'teacher', pledgeAccepted: true })).toEqual({ error: 'Type your name.' })
    expect(parseAdultApproval({ name: 'A'.repeat(80), role: 'teacher', pledgeAccepted: true })).toMatchObject({ name: 'A'.repeat(80) })
    expect(parseAdultApproval({ name: 'A'.repeat(81), role: 'teacher', pledgeAccepted: true })).toEqual({
      error: 'Keep your name under 80 characters.',
    })
  })

  it('accepts only the two BEMS roles and an explicit true pledge', () => {
    expect(parseAdultApproval({ name: 'Ada Park', role: 'Teacher', pledgeAccepted: true })).toMatchObject({ error: expect.stringMatching(/teacher/i) })
    expect(parseAdultApproval({ name: 'Ada Park', role: 'guardian', pledgeAccepted: true })).toMatchObject({ error: expect.stringMatching(/parent/i) })
    expect(parseAdultApproval({ name: 'Ada Park', pledgeAccepted: true })).toMatchObject({ error: expect.stringMatching(/Choose/) })
    expect(parseAdultApproval({ name: 'Ada Park', role: 'teacher', pledgeAccepted: false })).toMatchObject({ error: expect.stringMatching(/share/) })
    expect(parseAdultApproval({ name: 'Ada Park', role: 'teacher', pledgeAccepted: 'true' })).toMatchObject({ error: expect.stringMatching(/share/) })
    expect(parseAdultApproval({ name: 'Ada Park', role: 'parent' })).toMatchObject({ error: expect.stringMatching(/share/) })
  })
})

describe('adultRosterEntry', () => {
  it('keeps the owner list to name, email, role, and the pledge', () => {
    const entry = adultRosterEntry('uid-1', {
      name: ' Ada ',
      email: ' ada@school.edu ',
      role: 'parent',
      pledgeAccepted: true,
      pledgeAcceptedAt: 1_700_000_000_000,
      phone: '3035550199',
      optOutToken: 'secret',
      smsOptIn: true,
    })
    expect(entry).toEqual({
      id: 'uid-1',
      name: 'Ada',
      email: 'ada@school.edu',
      role: 'parent',
      pledgeAccepted: true,
      pledgeAcceptedAt: 1_700_000_000_000,
    })
    expect(entry).not.toHaveProperty('phone')
    expect(entry).not.toHaveProperty('optOutToken')
  })

  it('leaves role and pledge blank when an older record has neither', () => {
    expect(adultRosterEntry('uid-2', { name: '', email: '', role: 'guardian', pledgeAccepted: 'yes' })).toEqual({
      id: 'uid-2',
      name: 'Adult reader',
      email: '',
      role: null,
      pledgeAccepted: false,
      pledgeAcceptedAt: null,
    })
  })

  it('sorts the roster by name, then email', () => {
    const ada = adultRosterEntry('1', { name: 'Ada', email: 'b@school.edu', role: 'teacher', pledgeAccepted: true })
    const adaEarlier = adultRosterEntry('2', { name: 'ada', email: 'a@school.edu', role: 'teacher', pledgeAccepted: true })
    const bea = adultRosterEntry('3', { name: 'Bea', email: 'c@school.edu', role: 'parent', pledgeAccepted: true })
    expect([bea, ada, adaEarlier].sort(compareAdultReaders).map((item) => item.email)).toEqual([
      'a@school.edu',
      'b@school.edu',
      'c@school.edu',
    ])
  })
})
