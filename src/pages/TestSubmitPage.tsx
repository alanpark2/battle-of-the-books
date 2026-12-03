import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { BOOKS } from '../lib/books.ts'
import { useStudentSession } from '../lib/studentSession.tsx'
import { firebaseConfigured, store } from '../lib/store.ts'
import type { Difficulty, Question } from '../types.ts'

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

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!prompt.trim() || !answer.trim()) {
      setError('A test question needs both a question and an answer.')
      return
    }
    setSaving(true)
    setError(null)
    const book = BOOKS.find((item) => item.id === bookId)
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
      </p>
      <div className="space-y-2">
        <Label htmlFor="club-name">Your name</Label>
        <Input id="club-name" value={name} onChange={(event) => setName(event.target.value)} className="h-11" placeholder="Optional" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="book">Tag it to a book, or leave it as general trivia</Label>
        <select id="book" value={bookId} onChange={(event) => setBookId(event.target.value)} className="h-11 w-full rounded-lg border border-input bg-transparent px-3">
          <option value="general-trivia">General trivia</option>
          {BOOKS.map((book) => (
            <option key={book.id} value={book.id}>{book.title}</option>
          ))}
        </select>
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
