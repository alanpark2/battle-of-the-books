import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { BookCover } from '../components/BookCover.tsx'
import { TeacherGate } from '../components/TeacherGate.tsx'
import { useAuth } from '../lib/auth.tsx'
import { useQuery } from '../lib/hooks.ts'
import { canOpenProgramSettings } from '../lib/programSettings.ts'
import { firebaseConfigured, store } from '../lib/store.ts'
import type { Book, Question } from '../types.ts'

export function TeacherQuestionBankPage() {
  return (
    <TeacherGate>
      <Bank />
    </TeacherGate>
  )
}

function Bank() {
  const auth = useAuth()
  const books = useQuery<Book>('books', [])
  const questions = useQuery<Question>('questions', [])
  const [editing, setEditing] = useState<Question | null>(null)
  const [error, setError] = useState<string | null>(null)

  const orderedBooks = useMemo(
    () => books.data.slice().sort((a, b) => a.orderIndex - b.orderIndex),
    [books.data],
  )

  const byBook = useMemo(() => {
    const map = new Map<string, Question[]>()
    for (const question of questions.data) {
      const list = map.get(question.bookId) ?? []
      list.push(question)
      map.set(question.bookId, list)
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.createdAt - b.createdAt || a.question.localeCompare(b.question))
    }
    return map
  }, [questions.data])

  if (!auth.user) return null
  if (!canOpenProgramSettings(auth.user.email, firebaseConfigured)) {
    return (
      <div className="max-w-xl space-y-3">
        <Link to="/teachers" className="text-sm underline-offset-4 hover:underline">All 22 books</Link>
        <h1 className="font-display text-4xl">Question bank stays with the program owner</h1>
        <p className="text-ink/75">
          This Google account can claim a book and write questions. Reviewing every submitted question is reserved for the owner account.
        </p>
      </div>
    )
  }

  async function saveEdit() {
    if (!editing) return
    const question = editing.question.trim()
    const answer = editing.answer.trim()
    if (!question || !answer) {
      setError('Both the question and the answer need text before saving.')
      return
    }
    setError(null)
    try {
      await store.patch('questions', editing.id, {
        question,
        answer,
        updatedAt: Date.now(),
      })
      setEditing(null)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'That question could not be saved.')
    }
  }

  async function removeQuestion(question: Question) {
    setError(null)
    try {
      await store.remove('questions', question.id)
      const book = books.data.find((item) => item.id === question.bookId)
      await store.patch('books', question.bookId, {
        questionCount: Math.max(0, (book?.questionCount ?? 1) - 1),
      })
      if (editing?.id === question.id) setEditing(null)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'That question could not be deleted.')
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <Link to="/teachers" className="text-sm underline-offset-4 hover:underline">All 22 books</Link>
        <p className="mt-3 text-sm uppercase tracking-[0.18em] text-teal">Program owner</p>
        <h1 className="font-display text-5xl">Question bank</h1>
        <p className="mt-2 max-w-2xl text-ink/75">
          Every submitted question, grouped by book. Edit the wording or remove a question that should not stay in the pool.
        </p>
        <p className="mt-2 text-sm text-ink/60">
          {questions.loading ? 'Loading questions…' : `${questions.data.length} question${questions.data.length === 1 ? '' : 's'} total`}
        </p>
      </div>
      {error ? <p role="alert" className="text-sm text-coral">{error}</p> : null}
      <div className="space-y-8">
        {orderedBooks.map((book) => {
          const rows = byBook.get(book.id) ?? []
          return (
            <section key={book.id} className="space-y-3">
              <div className="flex items-start gap-3">
                <BookCover title={book.title} imageUrl={book.imageUrl} className="h-16 w-12" />
                <div>
                  <p className="text-xs uppercase tracking-[0.16em] text-ink/50">{book.author}</p>
                  <h2 className="font-display text-3xl leading-tight">{book.title}</h2>
                  <p className="mt-1 text-sm text-ink/60">{rows.length} question{rows.length === 1 ? '' : 's'}</p>
                </div>
              </div>
              {rows.length === 0 ? (
                <p className="rounded-2xl border border-ink/10 bg-white p-4 text-sm text-ink/70">No questions yet for this book.</p>
              ) : (
                <ul className="space-y-2">
                  {rows.map((question) => (
                    <li key={question.id} className="rounded-2xl border border-ink/10 bg-white p-4">
                      {editing?.id === question.id ? (
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink/50">
                              By {question.authorName || 'Unknown author'}
                            </p>
                            <Badge variant="secondary">{question.difficulty}</Badge>
                          </div>
                          <Input
                            value={editing.question}
                            onChange={(event) => setEditing({ ...editing, question: event.target.value })}
                            className="h-11"
                            aria-label="Question text"
                          />
                          <Input
                            value={editing.answer}
                            onChange={(event) => setEditing({ ...editing, answer: event.target.value })}
                            className="h-11"
                            aria-label="Answer text"
                          />
                          <div className="flex flex-wrap gap-2">
                            <Button onClick={() => void saveEdit()}>Save</Button>
                            <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink/50">
                                By {question.authorName || 'Unknown author'}
                              </p>
                              <Badge variant="secondary">{question.difficulty}</Badge>
                            </div>
                            <p className="font-medium">{question.question}</p>
                            <p className="text-sm text-ink/70">{question.answer}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button variant="outline" onClick={() => setEditing(question)}>Edit</Button>
                            <Button variant="ghost" onClick={() => void removeQuestion(question)}>Delete</Button>
                          </div>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )
        })}
      </div>
      {!questions.loading && !books.loading && orderedBooks.length === 0 ? (
        <p className="text-sm text-ink/70">The book shelf is empty. Open Settings to create the 22 slots.</p>
      ) : null}
    </div>
  )
}
