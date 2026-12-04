import type { Book } from '../types.ts'

export const BOOKS: Book[] = [
  ['wonder', 'Wonder', 'R.J. Palacio'],
  ['holes', 'Holes', 'Louis Sachar'],
  ['the-giver', 'The Giver', 'Lois Lowry'],
  ['number-the-stars', 'Number the Stars', 'Lois Lowry'],
  ['hatchet', 'Hatchet', 'Gary Paulsen'],
  ['lightning-thief', 'The Lightning Thief', 'Rick Riordan'],
  ['sorcerers-stone', "Harry Potter and the Sorcerer's Stone", 'J.K. Rowling'],
  ['watsons', 'The Watsons Go to Birmingham — 1963', 'Christopher Paul Curtis'],
  ['esperanza', 'Esperanza Rising', 'Pam Muñoz Ryan'],
  ['bud-not-buddy', 'Bud, Not Buddy', 'Christopher Paul Curtis'],
  ['winn-dixie', 'Because of Winn-Dixie', 'Kate DiCamillo'],
  ['ivan', 'The One and Only Ivan', 'Katherine Applegate'],
  ['refugee', 'Refugee', 'Alan Gratz'],
  ['restart', 'Restart', 'Gordon Korman'],
  ['fish-in-a-tree', 'Fish in a Tree', 'Lynda Mullaly Hunt'],
  ['out-of-my-mind', 'Out of My Mind', 'Sharon M. Draper'],
  ['wrinkle', 'A Wrinkle in Time', 'Madeleine L\'Engle'],
  ['westing', 'The Westing Game', 'Ellen Raskin'],
  ['terabithia', 'Bridge to Terabithia', 'Katherine Paterson'],
  ['charlottes-web', "Charlotte's Web", 'E.B. White'],
  ['frindle', 'Frindle', 'Andrew Clements'],
  ['narnia', 'The Lion, the Witch and the Wardrobe', 'C.S. Lewis'],
].map(([id, title, author], orderIndex) => ({
  id,
  title,
  author,
  orderIndex,
  claimedByUid: null,
  claimedByName: null,
  questionCount: 0,
  imageUrl: null,
}))

export const BOOK_TITLES = BOOKS.map((book) => book.title)

export function bookById(id: string): Book | undefined {
  return BOOKS.find((book) => book.id === id)
}

/** Fields written when a slot is first created. A null cover is left off so older security rules still accept the document. */
export function bookCreatePayload(book: Book) {
  const payload: Omit<Book, 'imageUrl'> & { imageUrl?: string } = {
    id: book.id,
    title: book.title,
    author: book.author,
    orderIndex: book.orderIndex,
    claimedByUid: null,
    claimedByName: null,
    questionCount: book.questionCount,
  }
  if (book.imageUrl) payload.imageUrl = book.imageUrl
  return payload
}
