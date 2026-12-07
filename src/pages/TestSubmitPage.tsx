import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { BookCover } from '../components/BookCover.tsx'
import { useQuery } from '../lib/hooks.ts'
import { useStudentSession } from '../lib/studentSession.tsx'
import { firebaseConfigured, store } from '../lib/store.ts'
import type { DemoBook, Difficulty, Question } from '../types.ts'

export function TestSubmitPage() {
  const [name, setName] = useState('')
  const [prompt, setPrompt] = useState('')
  const [answer, setAnswer] = useState('')
  const [difficulty, setDifficulty] = useState<Difficulty>('regular')
  const [bookId, setBookId] = useState('general-trivia')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const student = useStudentSession()
  const shelf = useQuery<DemoBook>('demoBooks', [])
  const books = shelf.loading
    ? []
    : shelf.data.slice().sort((a, b) => a.orderIndex - b.orderIndex || a.title.localeCompare(b.title))
  const selected = books.find((item) => item.id === bookId)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!prompt.trim() || !answer.trim()) {
      setError('A test question needs both a question and an answer.')
      return
    }
    if (shelf.loading) {
      setError('The book list is still loading.')
      return
    }
    setSaving(true)
    setError(null)
    const book = books.find((item) => item.id === bookId)
    const question: Question = {
      id: crypto.randomUUID(),
      bookId: book?.id ?? 'general-trivia',
      bookTitle: book?.title ?? 'General Trivia',
      authorUid: 'public',
      authorName: name.trim() || 'Library club',
      question: prompt.trim(),
      answer: answer.trim(),
      difficulty,
      mode: 'demo',
      usedInTournament: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }
    try {
      if (firebaseConfigured) {
        const token = await student.token()
        if (!token) throw new Error(student.error || 'This Chromebook is still connecting. Try again in a moment.')
        const response = await fetch('/.netlify/functions/submit-demo-question', {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
          body: JSON.stringify({
            name: name.trim(),
            question: prompt.trim(),
            answer: answer.trim(),
            difficulty,
            bookId: book?.id ?? 'general-trivia',
          }),
        })
        const body = (await response.json().catch(() => ({}))) as { error?: string }
        if (!response.ok) throw new Error(body.error || 'That question did not save.')
      } else {
        await store.save('questions', question)
      }
      setPrompt('')
      setAnswer('')
      setMessage('It’s in the demo bank. The host can draw it the next time a demo match starts.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'That question did not save.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="mx-auto max-w-2xl space-y-4">
      <p className="text-sm uppercase tracking-[0.18em] text-teal">Demo mode only</p>
      <h1 className="font-display text-5xl">Drop in a practice question</h1>
      <p className="text-ink/75">
        Library club submissions stay marked <strong>demo</strong>. They never land in the live 22-book bank the tournament will use.
        Each Chromebook can add up to 500 practice questions here. To load a larger trivia bank at once, the program owner can paste questions on the Question bank page.
      </p>
      <div className="space-y-2">
        <Label htmlFor="club-name">Your name</Label>
        <Input id="club-name" value={name} onChange={(event) => setName(event.target.value)} className="h-11" placeholder="Optional" />
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium" id="book-label">Tag it to a book, or leave it as general trivia</p>
        {shelf.loading ? <p role="status">Loading the book list…</p> : null}
        {!shelf.loading && books.length === 0 ? (
          <p className="text-sm text-ink/70">No demo books are active yet, so this one will stay general trivia. The program owner can add demo titles in Settings.</p>
        ) : null}
        <div className="grid gap-2 sm:grid-cols-2" role="group" aria-labelledby="book-label">
          <button
            type="button"
            aria-pressed={bookId === 'general-trivia'}
            className={`border px-3 py-3 text-left ${bookId === 'general-trivia' ? 'border-[#56007f] bg-[#56007f] text-white' : 'border-black/10 bg-white'}`}
            onClick={() => setBookId('general-trivia')}
          >
            General trivia
          </button>
          {books.map((book) => (
            <button
              key={book.id}
              type="button"
              aria-pressed={bookId === book.id}
              className={`flex items-center gap-3 rounded-2xl border px-3 py-2 text-left ${bookId === book.id ? 'border-ink bg-white' : 'border-ink/10 bg-white'}`}
              onClick={() => setBookId(book.id)}
            >
              <BookCover title={book.title} imageUrl={book.imageUrl} className="h-12 w-9" />
              <span>{book.title}</span>
            </button>
          ))}
        </div>
        {selected ? (
          <p className="flex items-center gap-2 text-sm text-ink/70">
            <BookCover title={selected.title} imageUrl={selected.imageUrl} className="h-8 w-6" />
            <span>Filing this under {selected.title}.</span>
          </p>
        ) : null}
      </div>
      <div className="space-y-2">
        <Label htmlFor="prompt">Question</Label>
        <Textarea id="prompt" value={prompt} onChange={(event) => setPrompt(event.target.value)} rows={4} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="answer">Answer</Label>
        <Input id="answer" value={answer} onChange={(event) => setAnswer(event.target.value)} className="h-11" />
      </div>
      <div className="flex flex-wrap gap-2">
        {(['easy', 'regular', 'difficult'] as const).map((level) => (
          <Button key={level} type="button" variant={difficulty === level ? 'default' : 'outline'} onClick={() => setDifficulty(level)}>
            {level}
          </Button>
        ))}
      </div>
      {error ? <p className="text-sm text-coral">{error}</p> : null}
      {message ? <p className="text-sm text-teal">{message}</p> : null}
      <Button type="submit" className="h-11" disabled={saving}>{saving ? 'Saving…' : 'Submit demo question'}</Button>
    </form>
  )
}
