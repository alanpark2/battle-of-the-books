import { getAuth } from 'firebase/auth'
import { initializeApp } from 'firebase/app'
import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore'
import { DEMO_QUESTIONS, DEMO_ROSTERS, DEMO_TEAMS } from './demoData.ts'
import { BOOKS, bookCreatePayload, claimUpdate } from './books.ts'
import { SEED_VERSION } from './constants.ts'
import { defaultSession } from './phase.ts'
import type {
  AnswerDoc,
  Book,
  DataStore,
  Filter,
  Match,
  MetaDoc,
  Mode,
  Question,
  SessionDoc,
  Teacher,
  Team,
} from '../types.ts'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyCjNdqhVLAfhQxETBqBIYXkxPu4LLQTUvM',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'battle-of-the-books-33a7c.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'battle-of-the-books-33a7c',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'battle-of-the-books-33a7c.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '661967350726',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:661967350726:web:de457745d21c9a3f3a20c7',
}

export const firebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId,
)

export const firebaseApp = firebaseConfigured ? initializeApp(firebaseConfig) : null

type Table = Record<string, { id: string }>

interface LocalDB {
  meta: { seed: MetaDoc }
  books: Table
  demoBooks: Table
  historyBooks: Table
  questions: Table
  teams: Table
  matches: Table
  approvedTeachers: Table
  session: { live: SessionDoc }
  answers: Record<string, Record<string, AnswerDoc>>
  rosters: Record<string, { members: string[] }>
  revision: number
}

const LOCAL_KEY = 'botb-db-v1'

function emptyDb(): LocalDB {
  return {
    meta: { seed: { id: 'seed', seedVersion: 0 } },
    books: {},
    demoBooks: {},
    historyBooks: {},
    questions: {},
    teams: {},
    matches: {},
    approvedTeachers: {},
    session: { live: defaultSession() },
    answers: {},
    rosters: {},
    revision: 0,
  }
}

function seedLocal(db: LocalDB) {
  for (const book of BOOKS) {
    if (!db.books[book.id]) db.books[book.id] = structuredClone(book)
  }
  if (db.meta.seed.seedVersion < SEED_VERSION) {
    for (const item of DEMO_QUESTIONS) {
      if (!db.questions[item.id]) db.questions[item.id] = structuredClone(item)
    }
    const demoTeams = Object.values(db.teams).filter((team) => (team as Team).mode === 'demo')
    if (demoTeams.length === 0) {
      for (const team of DEMO_TEAMS) db.teams[team.id] = structuredClone(team)
    }
    db.meta.seed = { id: 'seed', seedVersion: SEED_VERSION }
  }
  if (!db.rosters) db.rosters = {}
  for (const [teamId, members] of Object.entries(DEMO_ROSTERS)) {
    if (!db.rosters[teamId]) db.rosters[teamId] = { members: [...members] }
  }
  for (const team of Object.values(db.teams) as Team[]) {
    if (typeof team.memberCount !== 'number') team.memberCount = db.rosters[team.id]?.members.length ?? 0
    if (!team.createdByUid) team.createdByUid = 'library-seed'
  }
  if (!db.session.live) db.session.live = defaultSession()
}

function matchesFilter(doc: { id: string }, filters: Filter[]) {
  return filters.every((filter) => (doc as unknown as Record<string, unknown>)[filter.field] === filter.value)
}

function applyFields(target: Record<string, unknown>, fields: Record<string, unknown>) {
  for (const [key, value] of Object.entries(fields)) {
    if (!key.includes('.')) {
      target[key] = value
      continue
    }
    const parts = key.split('.')
    let cursor: Record<string, unknown> = target
    for (let index = 0; index < parts.length - 1; index += 1) {
      const part = parts[index]
      const next = cursor[part]
      if (typeof next !== 'object' || next === null) cursor[part] = {}
      cursor = cursor[part] as Record<string, unknown>
    }
    cursor[parts[parts.length - 1]] = value
  }
}

function createLocalStore(): DataStore {
  let memory: LocalDB = emptyDb()
  try {
    const raw = localStorage.getItem(LOCAL_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as LocalDB
      memory = { ...emptyDb(), ...parsed, rosters: { ...(parsed.rosters ?? {}) } }
    }
  } catch {
    memory = emptyDb()
  }
  seedLocal(memory)
  const listeners = new Set<() => void>()
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('botb-db-v1') : null

  const persist = () => {
    memory.revision += 1
    localStorage.setItem(LOCAL_KEY, JSON.stringify(memory))
    channel?.postMessage({ revision: memory.revision, memory })
    listeners.forEach((listener) => listener())
  }
  persist()

  channel?.addEventListener('message', (event) => {
    const data = event.data as { revision: number; memory: LocalDB } | undefined
    if (!data || data.revision <= memory.revision) return
    memory = data.memory
    localStorage.setItem(LOCAL_KEY, JSON.stringify(memory))
    listeners.forEach((listener) => listener())
  })

  const table = (col: string): Table => {
    if (col === 'session') return memory.session as unknown as Table
    if (col === 'meta') return memory.meta as unknown as Table
    if (!(col in memory)) (memory as unknown as Record<string, Table>)[col] = {}
    return (memory as unknown as Record<string, Table>)[col]
  }

  const subscribe = (fn: () => void) => {
    listeners.add(fn)
    fn()
    return () => listeners.delete(fn)
  }

  return {
    kind: 'local',
    ready: Promise.resolve(),
    subscribeDoc(col, id, cb) {
      return subscribe(() => {
        const value = table(col)[id]
        cb(value ? (structuredClone(value) as never) : null)
      })
    },
    subscribeQuery(col, filters, cb) {
      return subscribe(() => {
        const docs = Object.values(table(col)).filter((item) => matchesFilter(item, filters))
        cb(structuredClone(docs) as never)
      })
    },
    subscribeAnswers(matchId, cb) {
      return subscribe(() => {
        cb(structuredClone(Object.values(memory.answers[matchId] ?? {})))
      })
    },
    async getDoc(col, id) {
      const value = table(col)[id]
      return value ? (structuredClone(value) as never) : null
    },
    async list(col, filters = []) {
      return structuredClone(Object.values(table(col)).filter((item) => matchesFilter(item, filters))) as never
    },
    async save(col, doc) {
      table(col)[doc.id] = structuredClone(doc)
      persist()
    },
    async saveMany(col, docs) {
      const target = table(col)
      for (const item of docs) target[item.id] = structuredClone(item)
      persist()
    },
    async patch(col, id, fields) {
      const current = table(col)[id]
      if (!current) return
      applyFields(current as unknown as Record<string, unknown>, structuredClone(fields))
      persist()
    },
    async remove(col, id) {
      delete table(col)[id]
      if (col === 'matches') delete memory.answers[id]
      persist()
    },
    async addAnswer(matchId, answer) {
      memory.answers[matchId] = { ...(memory.answers[matchId] ?? {}), [answer.id]: answer }
      persist()
    },
    async claimBook(bookId, teacher) {
      const book = memory.books[bookId] as Book | undefined
      if (!book) return false
      Object.assign(book, claimUpdate(book, teacher))
      persist()
      return true
    },
    async optOutByToken(token) {
      const teacher = Object.values(memory.approvedTeachers).find(
        (item) => (item as Teacher).optOutToken === token,
      ) as Teacher | undefined
      if (!teacher) return 'missing'
      teacher.smsOptIn = false
      persist()
      return 'ok'
    },
    async replaceModeMatches(mode, matches) {
      for (const [id, match] of Object.entries(memory.matches)) {
        if ((match as Match).mode === mode) {
          delete memory.matches[id]
          delete memory.answers[id]
        }
      }
      for (const match of matches) memory.matches[match.id] = structuredClone(match)
      persist()
    },
    async resetTeamRecords(mode) {
      for (const team of Object.values(memory.teams) as Team[]) {
        if (team.mode !== mode) continue
        team.wins = 0
        team.losses = 0
        team.bracketStatus = 'winners'
        team.isChampion = false
      }
      persist()
    },
    async saveRoster(teamId, members) {
      memory.rosters[teamId] = { members: [...members] }
      persist()
    },
    async listRosters(teamIds) {
      const result: Record<string, string[]> = {}
      for (const teamId of teamIds) result[teamId] = memory.rosters[teamId]?.members ?? []
      return result
    },
    async writeMatchSecret(matchId, secret) {
      localStorage.setItem(`botb-secret-${matchId}`, JSON.stringify(secret))
    },
    async readMatchSecret(matchId) {
      const raw = localStorage.getItem(`botb-secret-${matchId}`)
      if (!raw) return null
      return JSON.parse(raw) as Record<string, unknown>
    },
    async seedLibrary() {},
  }
}

function stripUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function wholeNumber(value: unknown, max = 100) {
  const number = typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : 0
  return Math.min(max, Math.max(0, number))
}

async function repairLockedShapes(db: Firestore, uid: string) {
  const teams = await getDocs(collection(db, 'teams'))
  for (const item of teams.docs) {
    const data = item.data()
    const hasRosterField = Array.isArray(data.members)
    const shaped = typeof data.memberCount === 'number' && typeof data.createdByUid === 'string' && !hasRosterField
    if (shaped) continue
    const members = hasRosterField
      ? data.members.filter((name: unknown) => typeof name === 'string' && name.trim().length > 0).map((name: string) => name.trim().slice(0, 40)).slice(0, 10)
      : []
    if (members.length >= 2) {
      const rosterRef = doc(db, 'teams', item.id, 'private', 'roster')
      const roster = await getDoc(rosterRef)
      if (!roster.exists()) await setDoc(rosterRef, { members })
    }
    const mode = data.mode === 'live' ? 'live' : data.mode === 'history' ? 'history' : 'demo'
    const rawCount = Number(data.memberCount) || 0
    const memberCount =
      mode === 'history'
        ? Math.min(500, Math.max(0, Math.floor(rawCount) || members.length || 0))
        : members.length >= 2
          ? members.length
          : Math.min(10, Math.max(2, rawCount || 2))
    const status = data.bracketStatus === 'redemption' || data.bracketStatus === 'eliminated' ? data.bracketStatus : 'winners'
    await setDoc(doc(db, 'teams', item.id), {
      id: item.id,
      name: String(data.name || 'Team').slice(0, 60),
      mode,
      bracketStatus: status,
      wins: wholeNumber(data.wins),
      losses: wholeNumber(data.losses),
      seed: wholeNumber(data.seed, 500),
      isChampion: data.isChampion === true,
      memberCount,
      createdByUid: typeof data.createdByUid === 'string' && data.createdByUid ? data.createdByUid.slice(0, 128) : uid,
    })
  }
  const matches = await getDocs(collection(db, 'matches'))
  for (const item of matches.docs) {
    if (Object.prototype.hasOwnProperty.call(item.data(), 'answer')) {
      await updateDoc(item.ref, { answer: deleteField() })
    }
  }
}

async function ensureMissingBooks(db: Firestore) {
  for (const book of BOOKS) {
    const ref = doc(db, 'books', book.id)
    const snap = await getDoc(ref)
    if (!snap.exists()) await setDoc(ref, bookCreatePayload(book))
  }
}

async function ensureFirebaseSeed(db: Firestore) {
  const uid = firebaseApp ? getAuth(firebaseApp).currentUser?.uid : null
  if (!uid) throw new Error('Sign in again, then reopen the adult reader board.')
  await ensureMissingBooks(db)
  try {
    await repairLockedShapes(db, uid)
    await seedDemoContent(db, uid)
  } catch {
    // Sample questions and demo teams are optional. The shelf is already saved.
  }
}

async function seedDemoContent(db: Firestore, uid: string) {
  const metaRef = doc(db, 'meta', 'seed')
  const metaSnap = await getDoc(metaRef)
  const version = metaSnap.exists() ? Number((metaSnap.data() as MetaDoc).seedVersion || 0) : 0
  if (version >= SEED_VERSION) return
  for (const item of DEMO_QUESTIONS) {
    const ref = doc(db, 'questions', item.id)
    const snap = await getDoc(ref)
    if (!snap.exists()) await setDoc(ref, item)
  }
  const teamSnap = await getDocs(query(collection(db, 'teams'), where('mode', '==', 'demo')))
  if (teamSnap.empty) {
    for (const team of DEMO_TEAMS) {
      await setDoc(doc(db, 'teams', team.id), { ...team, createdByUid: uid })
      const members = DEMO_ROSTERS[team.id] ?? []
      if (members.length >= 2) await setDoc(doc(db, 'teams', team.id, 'private', 'roster'), { members })
    }
  }
  const sessionRef = doc(db, 'session', 'live')
  const sessionSnap = await getDoc(sessionRef)
  if (!sessionSnap.exists()) await setDoc(sessionRef, defaultSession())
  await setDoc(metaRef, { id: 'seed', seedVersion: SEED_VERSION })
}

function createFirebaseStore(): DataStore {
  if (!firebaseApp) throw new Error('Firebase is not configured.')
  const db = getFirestore(firebaseApp)
  const ready = Promise.resolve()

  const colRef = (col: string) => {
    if (col === 'approvedTeachers') return collection(db, 'approvedTeachers')
    return collection(db, col)
  }

  const filtered = (col: string, filters: Filter[]) => {
    const base = colRef(col)
    if (filters.length === 0) return query(base)
    return query(base, ...filters.map((filter) => where(filter.field, '==', filter.value)))
  }

  return {
    kind: 'firebase',
    ready,
    subscribeDoc(col, id, cb, onError) {
      return onSnapshot(
        doc(db, col, id),
        (snap) => {
          cb(snap.exists() ? ({ id: snap.id, ...snap.data() } as never) : null)
        },
        (reason) => {
          onError?.(reason.message || 'That document could not be loaded.')
        },
      )
    },
    subscribeQuery(col, filters, cb, onError) {
      return onSnapshot(
        filtered(col, filters),
        (snap) => {
          cb(snap.docs.map((item) => ({ id: item.id, ...item.data() }) as never))
        },
        (reason) => {
          onError?.(reason.message || 'That list could not be loaded.')
          cb([] as never)
        },
      )
    },
    subscribeAnswers(matchId, cb, onError) {
      return onSnapshot(
        collection(db, 'matches', matchId, 'answers'),
        (snap) => {
          cb(snap.docs.map((item) => ({ id: item.id, ...item.data() }) as AnswerDoc))
        },
        (reason) => {
          onError?.(reason.message || 'Those answers could not be loaded.')
          cb([])
        },
      )
    },
    async getDoc(col, id) {
      const snap = await getDoc(doc(db, col, id))
      return snap.exists() ? ({ id: snap.id, ...snap.data() } as never) : null
    },
    async list(col, filters = []) {
      const snap = await getDocs(filtered(col, filters))
      return snap.docs.map((item) => ({ id: item.id, ...item.data() })) as never
    },
    async save(col, value) {
      await setDoc(doc(db, col, value.id), stripUndefined(value))
    },
    async saveMany(col, docs) {
      const batch = writeBatch(db)
      for (const value of docs) batch.set(doc(db, col, value.id), stripUndefined(value))
      await batch.commit()
    },
    async patch(col, id, fields) {
      await updateDoc(doc(db, col, id), stripUndefined(fields))
    },
    async remove(col, id) {
      if (col === 'matches') {
        const answers = await getDocs(collection(db, 'matches', id, 'answers'))
        const batch = writeBatch(db)
        answers.docs.forEach((item) => batch.delete(item.ref))
        batch.delete(doc(db, col, id))
        await batch.commit()
        return
      }
      await deleteDoc(doc(db, col, id))
    },
    async addAnswer(matchId, answer) {
      const { id, ...rest } = answer
      if (id) await setDoc(doc(db, 'matches', matchId, 'answers', id), stripUndefined(rest))
      else await addDoc(collection(db, 'matches', matchId, 'answers'), stripUndefined(rest))
    },
    async claimBook(bookId, teacher) {
      const bookRef = doc(db, 'books', bookId)
      return runTransaction(db, async (tx) => {
        const bookSnap = await tx.get(bookRef)
        if (!bookSnap.exists()) return false
        const book = bookSnap.data() as Book
        tx.update(bookRef, claimUpdate(book, teacher))
        return true
      })
    },
    async optOutByToken(token) {
      const response = await fetch('/.netlify/functions/opt-out', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token }),
      })
      if (response.status === 404) return 'missing'
      if (!response.ok) throw new Error('The opt-out service could not update Firestore.')
      return 'ok'
    },
    async replaceModeMatches(mode, matches) {
      const existing = await getDocs(query(collection(db, 'matches'), where('mode', '==', mode)))
      const batch = writeBatch(db)
      for (const item of existing.docs) {
        const answers = await getDocs(collection(db, 'matches', item.id, 'answers'))
        answers.docs.forEach((answer) => batch.delete(answer.ref))
        batch.delete(item.ref)
      }
      for (const match of matches) {
        batch.set(doc(db, 'matches', match.id), stripUndefined(match))
      }
      await batch.commit()
    },
    async resetTeamRecords(mode) {
      const snap = await getDocs(query(collection(db, 'teams'), where('mode', '==', mode)))
      const batch = writeBatch(db)
      snap.docs.forEach((item) => {
        batch.update(item.ref, { wins: 0, losses: 0, bracketStatus: 'winners', isChampion: false })
      })
      await batch.commit()
    },
    async saveRoster(teamId, members) {
      await setDoc(doc(db, 'teams', teamId, 'private', 'roster'), { members })
    },
    async listRosters(teamIds) {
      const pairs = await Promise.all(
        teamIds.map(async (teamId) => {
          const snap = await getDoc(doc(db, 'teams', teamId, 'private', 'roster'))
          const members = snap.exists() ? ((snap.data().members as string[]) ?? []) : []
          return [teamId, members] as const
        }),
      )
      return Object.fromEntries(pairs)
    },
    async writeMatchSecret(matchId, secret) {
      await setDoc(doc(db, 'matches', matchId, 'secret', 'currentAnswer'), stripUndefined(secret))
    },
    async readMatchSecret(matchId) {
      const snap = await getDoc(doc(db, 'matches', matchId, 'secret', 'currentAnswer'))
      return snap.exists() ? (snap.data() as Record<string, unknown>) : null
    },
    async seedLibrary() {
      await ensureFirebaseSeed(db)
    },
  }
}

export const store: DataStore = firebaseConfigured ? createFirebaseStore() : createLocalStore()

export async function recountBook(bookId: string) {
  const questions = await store.list<Question>('questions', [{ field: 'bookId', value: bookId }])
  const live = questions.filter((question) => question.mode === 'live')
  await store.patch('books', bookId, { questionCount: live.length })
  return live.length
}

export type { Mode }
