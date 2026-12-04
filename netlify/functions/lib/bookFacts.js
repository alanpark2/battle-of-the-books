export function parseBookFacts(pages, genre) {
  const cleanedGenre = String(genre ?? '').trim()
  if (cleanedGenre.length > 40) return { error: 'Keep the genre under 40 characters.' }
  const raw = pages === null || pages === undefined ? '' : String(pages).trim()
  if (!raw) return { pages: null, genre: cleanedGenre || null }
  if (!/^\d+$/.test(raw)) return { error: 'Enter the page count as a whole number from 1 to 5,000.' }
  const count = Number(raw)
  if (count < 1 || count > 5000) return { error: 'Enter the page count as a whole number from 1 to 5,000.' }
  return { pages: count, genre: cleanedGenre || null }
}
