import { describe, expect, it } from 'vitest'
import { shelfBooks } from './shelf.js'

describe('shelfBooks', () => {
  it('keeps a short list of slots', () => {
    const parsed = shelfBooks([
      { id: 'wonder', title: 'Wonder', author: 'R.J. Palacio', orderIndex: 0 },
      { id: 'holes', title: ' Holes ', author: 'Louis Sachar', orderIndex: 1 },
    ])
    expect(parsed.books).toEqual([
      { id: 'wonder', title: 'Wonder', author: 'R.J. Palacio', orderIndex: 0 },
      { id: 'holes', title: 'Holes', author: 'Louis Sachar', orderIndex: 1 },
    ])
  })

  it('rejects a repeated slot', () => {
    const parsed = shelfBooks([
      { id: 'wonder', title: 'Wonder', author: 'R.J. Palacio', orderIndex: 0 },
      { id: 'wonder', title: 'Wonder', author: 'R.J. Palacio', orderIndex: 1 },
    ])
    expect(parsed.error).toMatch(/repeats/)
  })
})
