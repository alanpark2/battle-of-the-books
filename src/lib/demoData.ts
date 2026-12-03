import { BOOKS, bookById } from './books.ts'
import type { Difficulty, Question, Team } from '../types.ts'

const STAMP = Date.UTC(2026, 8, 1)

function question(
  id: string,
  bookId: string,
  difficulty: Difficulty,
  prompt: string,
  answer: string,
): Question {
  const book = bookById(bookId)
  if (!book) throw new Error(`Unknown book ${bookId}`)
  return {
    id,
    bookId,
    bookTitle: book.title,
    authorUid: 'library-seed',
    authorName: 'Library seed',
    question: prompt,
    answer,
    difficulty,
    mode: 'demo',
    usedInTournament: false,
    createdAt: STAMP,
    updatedAt: STAMP,
  }
}

const WHICH: Array<[string, string, string]> = [
  ['wonder', 'A boy with a facial difference starts fifth grade at Beecher Prep and asks his classmates to choose kind.', 'Wonder'],
  ['holes', 'A boy named Stanley is sent to a desert camp where the boys dig holes every day.', 'Holes'],
  ['the-giver', 'Jonas is chosen to receive memories the rest of his community is not allowed to keep.', 'The Giver'],
  ['number-the-stars', 'Annemarie helps her best friend hide from soldiers in occupied Copenhagen.', 'Number the Stars'],
  ['hatchet', 'After a small plane crashes, Brian has to survive alone with the hatchet his mother gave him.', 'Hatchet'],
  ['lightning-thief', 'Percy Jackson learns he is a demigod and is accused of stealing Zeus\'s lightning bolt.', 'The Lightning Thief'],
  ['sorcerers-stone', 'An orphan who lives under the stairs receives a letter inviting him to a school of magic.', "Harry Potter and the Sorcerer's Stone"],
  ['watsons', 'A family drives from Michigan toward Alabama in the summer of 1963.', 'The Watsons Go to Birmingham — 1963'],
  ['esperanza', 'After her father dies, a girl leaves a Mexican ranch to work in the California fields.', 'Esperanza Rising'],
  ['bud-not-buddy', 'An orphan carries a suitcase of clues and searches for the jazz musician he thinks is his father.', 'Bud, Not Buddy'],
  ['winn-dixie', 'Opal adopts a stray dog in a grocery store and names it after the store.', 'Because of Winn-Dixie'],
  ['ivan', 'A gorilla who lives in a shopping-mall display decides a baby elephant deserves the wild.', 'The One and Only Ivan'],
  ['refugee', 'Three children flee three different countries in three different decades.', 'Refugee'],
  ['restart', 'A middle-school football star wakes up with no memory of the bully he used to be.', 'Restart'],
  ['fish-in-a-tree', 'Ally would rather get in trouble than let anyone watch her struggle to read.', 'Fish in a Tree'],
  ['out-of-my-mind', 'A brilliant girl who cannot speak finds a machine that lets her voice into the classroom.', 'Out of My Mind'],
  ['wrinkle', 'Meg travels by tesseract with her brother to rescue their father.', 'A Wrinkle in Time'],
  ['westing', 'Sixteen heirs are invited to play a game for Samuel Westing\'s fortune.', 'The Westing Game'],
  ['terabithia', 'Jesse and Leslie invent a kingdom in the woods across the creek.', 'Bridge to Terabithia'],
  ['charlottes-web', 'A spider writes words in her web to keep a pig from being slaughtered.', "Charlotte's Web"],
  ['frindle', 'Nick Allen invents a new word for pen and refuses to give it up.', 'Frindle'],
  ['narnia', 'Four siblings step through a wardrobe into a land trapped in winter.', 'The Lion, the Witch and the Wardrobe'],
]

const EASY: Array<[string, string]> = [
  ['holes', 'A palindromic curse follows a boy whose name is the same forward and backward.'],
  ['wonder', 'August Pullman\'s classmates learn that choosing kind can be louder than staring.'],
  ['hatchet', 'The only tool a stranded boy trusts is the one hanging from his belt.'],
  ['charlottes-web', 'Wilbur the pig is saved by friendship, a web, and the words SOME PIG.'],
  ['narnia', 'A faun with an umbrella meets a girl who arrived through a wardrobe.'],
  ['frindle', 'A fifth-grade prank turns into a word the whole country starts using.'],
  ['winn-dixie', 'A lonely girl and a dog with a big smile shake up a small Florida town.'],
  ['ivan', 'The narrator introduces himself as a gorilla and an artist.'],
]

const HARD: Array<[string, string, string]> = [
  ['holes', 'What is the name of the camp where Stanley has to dig holes?', 'Camp Green Lake'],
  ['holes', 'What is Stanley accused of stealing?', 'A pair of sneakers'],
  ['wonder', 'What is the name of Auggie\'s dog?', 'Daisy'],
  ['the-giver', 'What assignment does the community give Jonas?', 'Receiver of Memory'],
  ['the-giver', 'What is the first color Jonas learns to see?', 'Red'],
  ['lightning-thief', 'What is the English name of Percy\'s pen-sword?', 'Riptide'],
  ['lightning-thief', 'Where do the demigods train?', 'Camp Half-Blood'],
  ['sorcerers-stone', 'What is the name of Harry\'s owl?', 'Hedwig'],
  ['sorcerers-stone', 'Which house is Harry sorted into?', 'Gryffindor'],
  ['number-the-stars', 'What is the name of Annemarie\'s best friend who must hide?', 'Ellen Rosen'],
  ['esperanza', 'What does the name Esperanza mean?', 'Hope'],
  ['bud-not-buddy', 'What does Bud pack his belongings in?', 'A suitcase'],
  ['winn-dixie', 'What is Opal\'s father\'s job?', 'Preacher'],
  ['ivan', 'What kind of animal is Stella?', 'An elephant'],
  ['refugee', 'How many young refugees does the book follow?', 'Three'],
  ['restart', 'What is the first name of the boy who loses his memory?', 'Chase'],
  ['fish-in-a-tree', 'What learning difference does Ally discover she has?', 'Dyslexia'],
  ['out-of-my-mind', 'What condition does Melody have?', 'Cerebral palsy'],
  ['wrinkle', 'What is the name of Meg\'s youngest brother?', 'Charles Wallace'],
  ['westing', 'Which heir is known for kicking people in the shin?', 'Turtle Wexler'],
  ['terabithia', 'What is Leslie\'s last name?', 'Burke'],
  ['charlottes-web', 'What is the pig\'s name?', 'Wilbur'],
  ['frindle', 'What object does the invented word frindle replace?', 'Pen'],
  ['narnia', 'What does Lucy find in the spare room?', 'A wardrobe'],
  ['watsons', 'Which Michigan city do the Watsons leave from?', 'Flint'],
  ['hatchet', 'What tool does Brian still have after the plane crash?', 'A hatchet'],
]

export const DEMO_QUESTIONS: Question[] = [
  ...WHICH.map(([bookId, prompt, answer], index) =>
    question(`demo-which-${index + 1}`, bookId, 'regular', `In which book does this happen? ${prompt}`, answer),
  ),
  ...EASY.map(([bookId, prompt], index) =>
    question(`demo-easy-${index + 1}`, bookId, 'easy', `In which book does this happen? ${prompt}`, bookById(bookId)?.title ?? ''),
  ),
  ...HARD.map(([bookId, prompt, answer], index) =>
    question(`demo-hard-${index + 1}`, bookId, 'difficult', prompt, answer),
  ),
]

const DEMO_ROSTER_ROWS: Array<[string, string, string[], number]> = [
  ['demo-page-turners', 'The Page Turners', ['Maya', 'Jonah', 'Priya', 'Eli'], 1],
  ['demo-plot-twisters', 'Plot Twisters', ['Sam', 'Noor', 'Chris'], 2],
  ['demo-dewey', "Dewey's Decimals", ['Ava', 'Leo', 'June', 'Omar', 'Bea'], 3],
  ['demo-bookworms', 'The Bookworms', ['Tess', 'Malik'], 4],
  ['demo-chapter', 'Chapter Chasers', ['Imani', 'Theo', 'Rosa'], 5],
  ['demo-spines', 'Spine Tinglers', ['Hank', 'Lila', 'Dev', 'Cora'], 6],
  ['demo-margins', 'Margin Bandits', ['Piper', 'Nico'], 7],
  ['demo-cliffs', 'The Cliffhangers', ['Jade', 'Omar', 'Sasha', 'Ben', 'Ruth'], 8],
]

export const DEMO_ROSTERS: Record<string, string[]> = Object.fromEntries(
  DEMO_ROSTER_ROWS.map(([id, , members]) => [id, members]),
)

export const DEMO_TEAMS: Team[] = DEMO_ROSTER_ROWS.map(([id, name, members, seed]) => ({
  id,
  name,
  memberCount: members.length,
  mode: 'demo' as const,
  bracketStatus: 'winners' as const,
  wins: 0,
  losses: 0,
  seed,
  isChampion: false,
  createdByUid: 'library-seed',
}))

export const SEEDED_BOOKS = BOOKS
