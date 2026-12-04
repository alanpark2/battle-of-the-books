const BOOK_ID = /^[a-z0-9-]{1,40}$/

export function shelfBooks(input) {
  if (!Array.isArray(input) || input.length < 1 || input.length > 30) {
    return { error: 'Send the book list as 1 to 30 slots.' }
  }
  const books = []
  const seen = new Set()
  for (const item of input) {
    if (!item || typeof item !== 'object') return { error: 'One of the book slots could not be read.' }
    const id = String(item.id || '')
    const title = String(item.title || '').trim()
    const author = String(item.author || '').trim()
    const orderIndex = Number(item.orderIndex)
    if (!BOOK_ID.test(id)) return { error: 'One of the book slots has an invalid id.' }
    if (seen.has(id)) return { error: 'The book list repeats a slot.' }
    if (!title || title.length > 120) return { error: 'Each book needs a title under 120 characters.' }
    if (!author || author.length > 80) return { error: 'Each book needs an author under 80 characters.' }
    if (!Number.isInteger(orderIndex) || orderIndex < 0 || orderIndex > 40) {
      return { error: 'One of the book slots is out of order.' }
    }
    seen.add(id)
    books.push({ id, title, author, orderIndex })
  }
  return { books }
}
