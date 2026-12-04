import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { BookCover } from '../components/BookCover.tsx'
import { bookDetailsLine } from '../lib/books.ts'
import { TeacherGate } from '../components/TeacherGate.tsx'
import { useAuth } from '../lib/auth.tsx'
import { QUESTION_GOAL } from '../lib/constants.ts'
import { useDoc, useQuery } from '../lib/hooks.ts'
import { recountBook, store } from '../lib/store.ts'
import type { Book, Difficulty, Question } from '../types.ts'

interface Row {
  key: string
  id?: string
  question: string
  answer: string
  difficulty: Difficulty
  state: 'idle' | 'saving' | 'saved' | 'error'
}

function blankRow(): Row {
  return { key: crypto.randomUUID(), question: '', answer: '', difficulty: 'regular', state: 'idle' }
}

function fromQuestion(question: Question): Row {
  return {
    key: question.id,
    id: question.id,
    question: question.question,
    answer: question.answer,
    difficulty: question.difficulty,
    state: 'saved',
  }
}

export function TeacherBookPage() {
  return (
    <TeacherGate>
      <Editor />
    </TeacherGate>
  )
}

function Editor() {
  const { bookId = '' } = useParams()
  const auth = useAuth()
  const book = useDoc<Book>('books', bookId)
  const shelf = useQuery<Book>('books', [])
  const questions = useQuery<Question>('questions', [{ field: 'bookId', value: bookId }])
  const mine = useQuery<Question>('questions', auth.user ? [{ field: 'authorUid', value: auth.user.uid }] : [])
  const [rows, setRows] = useState<Row[] | null>(null)
  const [rowsFor, setRowsFor] = useState(bookId)
  if (rowsFor !== bookId) {
    setRowsFor(bookId)
    setRows(null)
  }
  const rowsRef = useRef<Row[]>([])
  const timers = useRef<Record<string, number>>({})
  const hashes = useRef<Record<string, string>>({})
  const live = questions.data.filter((question) => question.mode === 'live')
  const count = live.length

  useEffect(() => {
    if (questions.loading || rows || !auth.user) return
    const own = live.filter((question) => question.authorUid === auth.user?.uid)
    const seeded = own
      .slice()
      .sort((a, b) => a.createdAt - b.createdAt)
      .map(fromQuestion)
    const blanks = Math.max(0, QUESTION_GOAL - live.length)
    while (seeded.length < own.length + blanks) seeded.push(blankRow())
    if (seeded.length === 0) seeded.push(blankRow())
    seeded.forEach((row) => {
      hashes.current[row.key] = hash(row)
    })
    rowsRef.current = seeded
    setRows(seeded)
  }, [questions.loading, rows, live, auth.user])

  function hash(row: Row) {
    return `${row.question.trim()}|${row.answer.trim()}|${row.difficulty}`
  }

  function update(key: string, patch: Partial<Row>, delay = true) {
    const next = rowsRef.current.map((row) => (row.key === key ? { ...row, ...patch } : row))
    rowsRef.current = next
    setRows(next)
    if (delay) schedule(key)
  }

  function schedule(key: string) {
    window.clearTimeout(timers.current[key])
    timers.current[key] = window.setTimeout(() => void persist(key), 2000)
  }

  async function persist(key: string) {
    window.clearTimeout(timers.current[key])
    const row = rowsRef.current.find((item) => item.key === key)
    const user = auth.user
    const currentBook = book.data
    if (!row || !user || !currentBook) return
    if (!row.question.trim() || !row.answer.trim()) return
    const nextHash = hash(row)
    if (hashes.current[key] === nextHash) return
    hashes.current[key] = nextHash
    mark(key, { state: 'saving' })
    try {
      if (row.id) {
        await store.patch('questions', row.id, {
          question: row.question.trim(),
          answer: row.answer.trim(),
          difficulty: row.difficulty,
          updatedAt: Date.now(),
        })
      } else {
        const id = crypto.randomUUID()
        const question: Question = {
          id,
          bookId: currentBook.id,
          bookTitle: currentBook.title,
          authorUid: user.uid,
          authorName: auth.teacher?.name || user.name,
          question: row.question.trim(),
          answer: row.answer.trim(),
          difficulty: row.difficulty,
          mode: 'live',
          usedInTournament: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        }
        await store.save('questions', question)
        const withId = rowsRef.current.map((item) => (item.key === key ? { ...item, id } : item))
        rowsRef.current = withId
        setRows(withId)
      }
      await recountBook(currentBook.id)
      mark(key, { state: 'saved' })
    } catch {
      hashes.current[key] = ''
      mark(key, { state: 'error' })
    }
  }

  function mark(key: string, patch: Partial<Row>) {
    const next = rowsRef.current.map((row) => (row.key === key ? { ...row, ...patch } : row))
    rowsRef.current = next
    setRows(next)
  }

  if (!book.data && !book.loading) {
    return <p>That book isn’t on the shelf. <Link to="/teachers" className="underline">Back to the board</Link></p>
  }

  return (
    <div className="space-y-6">
      <Link to="/teachers" className="text-sm underline-offset-4 hover:underline">All 22 books</Link>
      <div className="flex items-start gap-4">
        {book.data ? <BookCover title={book.data.title} imageUrl={book.data.imageUrl} className="mt-2 h-28 w-20" /> : null}
        <div>
        <p className="text-sm text-ink/60">{book.data?.author}</p>
        <h1 className="font-display text-5xl">{book.data?.title ?? 'Loading book…'}</h1>
        {book.data && bookDetailsLine(book.data) ? <p className="mt-1 text-sm text-ink/70">{bookDetailsLine(book.data)}</p> : null}
        <p className="mt-3 max-w-2xl text-lg">
          {count === 0
            ? `No questions saved yet. The goal is ${QUESTION_GOAL} — come back anytime.`
            : `${count}/${QUESTION_GOAL} questions saved! Come back anytime to add more.`}
        </p>
        <Progress value={Math.min(100, (count / QUESTION_GOAL) * 100)} className="mt-3 h-2 max-w-md" />
        </div>
      </div>
      <Tabs defaultValue="entry">
        <TabsList>
          <TabsTrigger value="entry">Enter questions</TabsTrigger>
          <TabsTrigger value="mine">My questions</TabsTrigger>
        </TabsList>
        <TabsContent value="entry" className="space-y-3">
          {!rows ? <p>Loading your slots…</p> : null}
          {rows?.map((row, index) => (
            <div key={row.key} className="grid gap-2 rounded-2xl border border-ink/10 bg-white p-3 md:grid-cols-[1fr_1fr_auto]">
              <Textarea
                value={row.question}
                aria-label={`Question ${index + 1}`}
                placeholder={`Question ${index + 1}`}
                rows={2}
                onChange={(event) => update(row.key, { question: event.target.value })}
                onBlur={() => void persist(row.key)}
              />
              <Input
                value={row.answer}
                aria-label={`Answer ${index + 1}`}
                placeholder="Answer"
                className="h-11"
                onChange={(event) => update(row.key, { answer: event.target.value })}
                onBlur={() => void persist(row.key)}
              />
              <div>
                <div className="flex flex-wrap gap-1">
                  {(['easy', 'regular', 'difficult'] as const).map((level) => (
                    <Button
                      key={level}
                      type="button"
                      size="sm"
                      variant={row.difficulty === level ? 'default' : 'outline'}
                      onClick={() => {
                        update(row.key, { difficulty: level }, false)
                        void persist(row.key)
                      }}
                    >
                      {level}
                    </Button>
                  ))}
                </div>
                <p className="mt-2 text-xs text-ink/60">
                  {row.state === 'saving' ? 'Saving…' : null}
                  {row.state === 'saved' ? 'Saved ✓' : null}
                  {row.state === 'error' ? 'Could not save' : null}
                  {row.state === 'idle' && (!row.question.trim() || !row.answer.trim()) ? 'Needs a question and an answer' : null}
                </p>
              </div>
            </div>
          ))}
          <Button
            variant="outline"
            onClick={() => {
              const extra = Array.from({ length: 10 }, blankRow)
              const next = [...rowsRef.current, ...extra]
              rowsRef.current = next
              setRows(next)
            }}
          >
            + Add 10 more slots
          </Button>
        </TabsContent>
        <TabsContent value="mine" className="space-y-2">
          {mine.data.length === 0 ? <p className="text-sm text-ink/70">Nothing saved under your name yet.</p> : null}
          {mine.data.map((question) => (
            <article key={question.id} className="rounded-2xl border border-ink/10 bg-white p-4">
              <p className="font-medium">{question.question}</p>
              <p className="flex items-center gap-2 text-sm text-ink/70">
                <BookCover title={question.bookTitle} imageUrl={shelf.data.find((item) => item.id === question.bookId)?.imageUrl} className="h-8 w-6" />
                <span>{question.bookTitle} · {question.answer}</span>
              </p>
              <Button
                className="mt-2"
                variant="ghost"
                onClick={() =>
                  void store.remove('questions', question.id).then(async () => {
                    await recountBook(question.bookId)
                    const next = rowsRef.current.filter((row) => row.id !== question.id)
                    while (next.length < 20) next.push(blankRow())
                    rowsRef.current = next
                    setRows(next)
                  })
                }
              >
                Delete
              </Button>
            </article>
          ))}
        </TabsContent>
      </Tabs>
    </div>
  )
}
