import { describe, expect, it } from 'vitest'
import { nextTeamLetterIndex, teamLetterName } from './teamLetters.ts'

describe('teamLetters', () => {
  it('names teams with spreadsheet-style letters', () => {
    expect(teamLetterName(0)).toBe('Team A')
    expect(teamLetterName(1)).toBe('Team B')
    expect(teamLetterName(25)).toBe('Team Z')
    expect(teamLetterName(26)).toBe('Team AA')
  })

  it('picks the next free letter index', () => {
    expect(nextTeamLetterIndex(['Team A', 'Team C'])).toBe(1)
    expect(nextTeamLetterIndex(['Team A', 'Team B'])).toBe(2)
  })
})
