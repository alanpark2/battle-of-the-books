import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { BookCover } from '../components/BookCover.tsx'
import { bookDetailsLine, bookReaders, readerHasBook } from '../lib/books.ts'
import { TeacherGate } from '../components/TeacherGate.tsx'
import { useAuth } from '../lib/auth.tsx'
import { QUESTION_GOAL, READER_GOAL } from '../lib/constants.ts'
import { useQuery } from '../lib/hooks.ts'
import { last10 } from '../lib/phone.ts'
import { canOpenProgramSettings } from '../lib/programSettings.ts'
import { firebaseConfigured, store } from '../lib/store.ts'
import { useEnsureShelf } from '../lib/useEnsureShelf.ts'
import type { Book, Question, Weekday } from '../types.ts'

const DAYS: Weekday[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']

export function TeachersPage() {
  return (
    <TeacherGate>
      <Portal />
    </TeacherGate>
  )
}

function Portal() {
  const auth = useAuth()
  const navigate = useNavigate()
  const books = useQuery<Book>('books', [])
  const mine = useQuery<Question>('questions', auth.user ? [{ field: 'authorUid', value: auth.user.uid }] : [])
  const teacher = auth.teacher
  const [claiming, setClaiming] = useState<Book | null>(null)
  const [step, setStep] = useState<'choice' | 'sms'>('choice')
  const [phone, setPhone] = useState(teacher?.phone ?? '')
  const [day, setDay] = useState<Weekday>(teacher?.reminderDay ?? 'Monday')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [editing, setEditing] = useState<Question | null>(null)
  const shelf = useEnsureShelf(teacher?.id ?? null, auth.user?.email ?? null)

  if (!teacher || !auth.user) return null
  const readerName = teacher.name
  const ordered = books.data.slice().sort((a, b) => a.orderIndex - b.orderIndex)

  async function claim(book: Book) {
    setError(null)
    let ok = false
    try {
      ok = await store.claimBook(book.id, { uid: auth.user!.uid, name: readerName })
    } catch {
      setError(`Could not sign you up for ${book.title}. Try again.`)
      return
    }
    if (!ok) {
      setError(`${book.title} is no longer on the shelf.`)
      return
    }
    setClaiming(book)
    setStep('choice')
    setPhone(teacher?.phone ?? '')
    setDay(teacher?.reminderDay ?? 'Monday')
  }

  async function saveSms() {
    if (!teacher) return
    const digits = last10(phone)
    if (!digits) {
      setError('Enter a 10-digit cell number.')
      return
    }
    setError(null)
    await store.patch('approvedTeachers', teacher.id, {
      phone: digits,
      reminderDay: day,
      smsOptIn: true,
    })
    setClaiming(null)
    setNotice(`Weekly texts are on for ${day}.`)
  }

  async function toggleSms(checked: boolean) {
    if (!teacher) return
    if (checked && (!teacher.phone || !teacher.reminderDay)) {
      setClaiming(null)
      setStep('sms')
      setPhone(teacher.phone)
      setDay(teacher.reminderDay ?? 'Monday')
      return
    }
    await store.patch('approvedTeachers', teacher.id, { smsOptIn: checked })
  }

  async function saveEdit() {
    if (!editing) return
    if (!editing.question.trim() || !editing.answer.trim()) return
    await store.patch('questions', editing.id, {
      question: editing.question.trim(),
      answer: editing.answer.trim(),
      difficulty: editing.difficulty,
      updatedAt: Date.now(),
    })
    setEditing(null)
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm uppercase tracking-[0.18em] text-teal">Adult reader sign-up</p>
          <h1 className="font-display text-5xl">Which book are you reading?</h1>
        </div>
        <div className="rounded-2xl border border-ink/10 bg-white px-4 py-3 text-sm">
          {canOpenProgramSettings(auth.user.email, firebaseConfigured) ? (
            <div className="mb-3 flex gap-2">
              <Button asChild variant="outline" className="h-10 flex-1">
                <Link to="/teachers/settings">Settings</Link>
              </Button>
              <Button asChild variant="outline" className="h-10 flex-1">
                <Link to="/teachers/question-bank">Question bank</Link>
              </Button>
            </div>
          ) : null}
          <p className="font-semibold">Would you like to be reminded?</p>
          <p className="mt-1">Weekly SMS reminders: {teacher.smsOptIn ? 'ON' : 'OFF'}</p>
          <Button className="mt-2" variant={teacher.smsOptIn ? 'default' : 'outline'} onClick={() => void toggleSms(!teacher.smsOptIn)}>
            Turn {teacher.smsOptIn ? 'off' : 'on'}
          </Button>
          <button className="mt-2 block text-xs underline-offset-4 hover:underline" onClick={() => void auth.signOutUser()}>
            Sign out {teacher.name}
          </button>
        </div>
      </div>
      {notice ? <p className="text-sm text-teal">{notice}</p> : null}
      {error ? <p className="text-sm text-coral">{error}</p> : null}
      {shelf.working ? <p role="status">Creating the 22 book slots…</p> : null}
      {books.loading && !shelf.working ? <p role="status">Loading the shelves…</p> : null}
      {!books.loading && !shelf.working && ordered.length === 0 ? (
        <p role="alert" className="text-sm text-coral">{shelf.error ?? 'The book list did not save. Open Settings and try again.'}</p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {ordered.map((book) => {
          const mineCount = book.questionCount
          const readers = bookReaders(book)
          const mineBook = readerHasBook(book, teacher.id)
          const details = bookDetailsLine(book)
          return (
            <article key={book.id} className="flex h-full flex-col rounded-3xl border border-ink/10 bg-white p-4">
              <div className="flex items-start gap-3">
                <BookCover title={book.title} imageUrl={book.imageUrl} className="h-20 w-14" />
                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-[0.16em] text-ink/50">{book.author}</p>
                  <h2 className="mt-1 font-display text-2xl leading-tight">{book.title}</h2>
                  {details ? <p className="mt-1 text-sm text-ink/70">{details}</p> : null}
                </div>
              </div>
              <div className="mt-3 space-y-1">
                <Progress value={Math.min(100, (mineCount / QUESTION_GOAL) * 100)} className="h-2" />
                <p className="text-xs">{mineCount} / {QUESTION_GOAL} questions</p>
                <p className="text-xs text-ink/70">{readers.length}/{READER_GOAL} readers</p>
              </div>
              <div className="mt-auto space-y-3 pt-4">
                {readers.length > 0 ? (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink/50">Reading this book</p>
                    <ul className="mt-1 text-sm text-ink/75">
                      {readers.map((reader) => <li key={reader.uid}>{reader.name}</li>)}
                    </ul>
                  </div>
                ) : null}
                {mineBook ? (
                  <Button asChild className="h-10"><Link to={`/teachers/book/${book.id}`}>Enter questions</Link></Button>
                ) : (
                  <Button className="h-10" variant="outline" onClick={() => void claim(book)}>
                    Sign up for this book
                  </Button>
                )}
              </div>
            </article>
          )
        })}
      </div>

      <section className="space-y-3">
        <h2 className="font-display text-3xl">My questions</h2>
        {mine.data.length === 0 ? <p className="text-sm text-ink/70">You haven’t saved a question yet.</p> : null}
        <ul className="space-y-2">
          {mine.data.map((question) => (
            <li key={question.id} className="rounded-2xl border border-ink/10 bg-white p-4">
              {editing?.id === question.id ? (
                <div className="space-y-2">
                  <Input value={editing.question} onChange={(event) => setEditing({ ...editing, question: event.target.value })} className="h-11" />
                  <Input value={editing.answer} onChange={(event) => setEditing({ ...editing, answer: event.target.value })} className="h-11" />
                  <div className="flex gap-2">
                    <Button onClick={() => void saveEdit()}>Save</Button>
                    <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-medium">{question.question}</p>
                    <p className="text-sm text-ink/70">{question.answer}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <BookCover
                      title={question.bookTitle}
                      imageUrl={books.data.find((book) => book.id === question.bookId)?.imageUrl}
                      className="h-8 w-6"
                    />
                    <Badge variant="secondary">{question.bookTitle}</Badge>
                    <Button variant="outline" onClick={() => setEditing(question)}>Edit</Button>
                    <Button
                      variant="ghost"
                      onClick={() => void store.remove('questions', question.id).then(() => store.patch('books', question.bookId, { questionCount: Math.max(0, (books.data.find((book) => book.id === question.bookId)?.questionCount ?? 1) - 1) }))}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      <Dialog open={Boolean(claiming) || step === 'sms'} onOpenChange={(open) => { if (!open) { setClaiming(null); if (!claiming) setStep('choice') } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              <span className="flex items-center gap-3">
                {claiming ? <BookCover title={claiming.title} imageUrl={claiming.imageUrl} className="h-12 w-9" /> : null}
                <span>{step === 'sms' && !claiming ? 'Weekly text reminders' : `You claimed ${claiming?.title ?? 'a book'}`}</span>
              </span>
            </DialogTitle>
            <DialogDescription>
              {step === 'choice'
                ? 'Write questions now, or pick a weekday and we’ll text you a nudge until the book has 20.'
                : 'MacroDroid sends one text on the morning you pick. The message always includes an opt-out link.'}
            </DialogDescription>
          </DialogHeader>
          {step === 'choice' && claiming ? (
            <div className="flex flex-col gap-2">
              <Button className="h-11" onClick={() => navigate(`/teachers/book/${claiming.id}`)}>Enter questions now</Button>
              <Button className="h-11" variant="outline" onClick={() => setStep('sms')}>Remind me weekly via text</Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-2">
                <Label htmlFor="cell">Cell number</Label>
                <Input id="cell" value={phone} onChange={(event) => setPhone(event.target.value)} className="h-11" placeholder="(303) 555-0199" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="day">Day of the week</Label>
                <select id="day" value={day} onChange={(event) => setDay(event.target.value as Weekday)} className="h-11 w-full rounded-lg border border-input bg-transparent px-3">
                  {DAYS.map((value) => <option key={value}>{value}</option>)}
                </select>
              </div>
              <Button className="h-11" onClick={() => void saveSms()}>Save reminder</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
