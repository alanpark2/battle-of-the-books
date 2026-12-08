export type BossVillain = {
  id: string
  name: string
  blurb: string
}

/** Middle-school-safe pop-culture villains (pun names, original silhouettes). */
export const BOSS_VILLAINS: BossVillain[] = [
  { id: 'darth-reader', name: 'Darth Reader', blurb: 'A shadow from a galaxy far, far overdue.' },
  { id: 'lord-foldemort', name: 'Lord Foldemort', blurb: 'He-Who-Must-Not-Be-Dog-Eared.' },
  { id: 'shelf-gollum', name: 'Shelf Gollum', blurb: 'My precious… library card.' },
  { id: 'captain-hookmark', name: 'Captain Hookmark', blurb: 'Leaves a mark on every chapter.' },
  { id: 'the-bookinator', name: 'The Bookinator', blurb: 'I’ll be bookmark.' },
  { id: 'wicked-witch-of-the-stacks', name: 'Wicked Witch of the Stacks', blurb: 'Melted by overdue fines and water.' },
  { id: 'dr-doompage', name: 'Dr. Doompage', blurb: 'Rules the footnotes from the shadows.' },
  { id: 'lex-librarian', name: 'Lex Librarian', blurb: 'Quietly plotting against every hero.' },
  { id: 'voldemark', name: 'Voldemark', blurb: 'A highlighter scar across the dark.' },
  { id: 'sauron-of-the-shelves', name: 'Sauron of the Shelves', blurb: 'One eye to find them all.' },
]

export function pickBossVillain(seed = Date.now()): BossVillain {
  const index = Math.abs(Math.floor(seed)) % BOSS_VILLAINS.length
  return BOSS_VILLAINS[index] ?? BOSS_VILLAINS[0]
}

export function bossVillainById(id: string | null | undefined): BossVillain {
  return BOSS_VILLAINS.find((boss) => boss.id === id) ?? BOSS_VILLAINS[0]
}
