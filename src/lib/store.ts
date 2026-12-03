import { initializeApp } from 'firebase/app'
import {
  addDoc,
  collection,
  deleteDoc,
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
import { DEMO_QUESTIONS, DEMO_TEAMS } from './demoData.ts'
import { BOOKS } from './books.ts'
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
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

export const firebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId,
)

export const firebaseApp = firebaseConfigured ? initializeApp(firebaseConfig) : null

export const teacherAccessCode = import.meta.env.VITE_TEACHER_ACCESS_CODE || 'BOOKS2026'

type Table = Record<string, { id: string }>

interface LocalDB {
  meta: { seed: MetaDoc }
  books: Table
  questions: Table
  teams: Table
  matches: Table
  approvedTeachers: Table
  session: { live: SessionDoc }
  answers: Record<string, Record<string, AnswerDoc>>
  revision: number
}

const LOCAL_KEY = 'botb-db-v1'

function emptyDb(): LocalDB {
  return {
    meta: { seed: { id: 'seed', seedVersion: 0 } },
    books: {},
    questions: {},
    teams: {},
    matches: {},
    approvedTeachers: {},
    session: { live: defaultSession() },
    answers: {},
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
    if (raw) memory = { ...emptyDb(), ...JSON.parse(raw) }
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
    return memory[col as 'books']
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
      if (book.claimedByUid && book.claimedByUid !== teacher.uid) return false
      book.claimedByUid = teacher.uid
      book.claimedByName = teacher.name
      const record = memory.approvedTeachers[teacher.uid] as Teacher | undefined
      if (record && !record.claimedBookIds.includes(bookId)) record.claimedBookIds = [...record.claimedBookIds, bookId]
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
  }
}

function stripUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

async function ensureFirebaseSeed(db: Firestore) {
  const metaRef = doc(db, 'meta', 'seed')
  const metaSnap = await getDoc(metaRef)
  const version = metaSnap.exists() ? Number((metaSnap.data() as MetaDoc).seedVersion || 0) : 0
  if (version >= SEED_VERSION) return
  for (const book of BOOKS) {
    const ref = doc(db, 'books', book.id)
    const snap = await getDoc(ref)
    if (!snap.exists()) await setDoc(ref, book)
  }
  for (const item of DEMO_QUESTIONS) {
    const ref = doc(db, 'questions', item.id)
    const snap = await getDoc(ref)
    if (!snap.exists()) await setDoc(ref, item)
  }
  const teamSnap = await getDocs(query(collection(db, 'teams'), where('mode', '==', 'demo')))
  if (teamSnap.empty) {
    for (const team of DEMO_TEAMS) await setDoc(doc(db, 'teams', team.id), team)
  }
  const sessionRef = doc(db, 'session', 'live')
  const sessionSnap = await getDoc(sessionRef)
  if (!sessionSnap.exists()) await setDoc(sessionRef, defaultSession())
  await setDoc(metaRef, { id: 'seed', seedVersion: SEED_VERSION })
}

function createFirebaseStore(): DataStore {
  if (!firebaseApp) throw new Error('Firebase is not configured.')
  const db = getFirestore(firebaseApp)
  const ready = ensureFirebaseSeed(db)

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
    subscribeDoc(col, id, cb) {
      return onSnapshot(doc(db, col, id), (snap) => {
        cb(snap.exists() ? ({ id: snap.id, ...snap.data() } as never) : null)
      })
    },
    subscribeQuery(col, filters, cb) {
      return onSnapshot(filtered(col, filters), (snap) => {
        cb(snap.docs.map((item) => ({ id: item.id, ...item.data() }) as never))
      })
    },
    subscribeAnswers(matchId, cb) {
      return onSnapshot(collection(db, 'matches', matchId, 'answers'), (snap) => {
        cb(snap.docs.map((item) => ({ id: item.id, ...item.data() }) as AnswerDoc))
      })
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
      const teacherRef = doc(db, 'approvedTeachers', teacher.uid)
      return runTransaction(db, async (tx) => {
        const bookSnap = await tx.get(bookRef)
        if (!bookSnap.exists()) return false
        const book = bookSnap.data() as Book
        if (book.claimedByUid && book.claimedByUid !== teacher.uid) return false
        tx.update(bookRef, { claimedByUid: teacher.uid, claimedByName: teacher.name })
        const teacherSnap = await tx.get(teacherRef)
        if (teacherSnap.exists()) {
          const ids = new Set<string>([...((teacherSnap.data().claimedBookIds as string[]) ?? []), bookId])
          tx.update(teacherRef, { claimedBookIds: [...ids] })
        }
        return true
      })
    },
    async optOutByToken(token) {
      const response = await fetch(`/.netlify/functions/sms-stop?t=${encodeURIComponent(token)}`)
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
