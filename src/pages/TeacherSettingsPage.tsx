import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { BookCover } from '../components/BookCover.tsx'
import { TeacherGate } from '../components/TeacherGate.tsx'
import { useAuth } from '../lib/auth.tsx'
import { useQuery } from '../lib/hooks.ts'
import { readPageCount } from '../lib/books.ts'
import { canOpenProgramSettings, saveAccessCode, saveBookAuthor, saveBookCover, saveBookFacts, saveBookTitle } from '../lib/programSettings.ts'
import { firebaseConfigured } from '../lib/store.ts'
import { useEnsureShelf } from '../lib/useEnsureShelf.ts'
import type { Book } from '../types.ts'

export function TeacherSettingsPage() {
  return (
    <TeacherGate>
      <Settings />
    </TeacherGate>
  )
}

function Settings() {
  const auth = useAuth()
  const books = useQuery<Book>('books', [])
  const [code, setCode] = useState('')
  const [codeState, setCodeState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [codeError, setCodeError] = useState<string | null>(null)
  const shelf = useEnsureShelf(auth.teacher?.id ?? null, auth.user?.email ?? null)

  if (!auth.user) return null
  if (!canOpenProgramSettings(auth.user.email, firebaseConfigured)) {
    return (
      <div className="max-w-xl space-y-3">
        <Link to="/teachers" className="text-sm underline-offset-4 hover:underline">All 22 books</Link>
        <h1 className="font-display text-4xl">Settings stay with the program owner</h1>
        <p className="text-ink/75">
          This Google account can claim a book and write questions. The access code, titles, page counts, genres, and covers are changed from the owner account.
        </p>
      </div>
    )
  }

  const ordered = books.data.slice().sort((a, b) => a.orderIndex - b.orderIndex)

  async function saveCode() {
    setCodeState('saving')
    setCodeError(null)
    try {
      await saveAccessCode(code)
      setCode('')
      setCodeState('saved')
    } catch (reason) {
      setCodeError(reason instanceof Error ? reason.message : 'The access code did not save.')
      setCodeState('error')
    }
  }

  return (
    <div className="space-y-10">
      <div>
        <Link to="/teachers" className="text-sm underline-offset-4 hover:underline">All 22 books</Link>
        <p className="mt-3 text-sm uppercase tracking-[0.18em] text-teal">Program owner</p>
        <h1 className="font-display text-5xl">Settings</h1>
        <p className="mt-3 max-w-2xl text-lg text-ink/75">
          Change the adult reader access code, a book’s title, author, page count, genre, or cover.
        </p>
      </div>

      <section className="max-w-xl space-y-3 rounded-3xl border border-ink/10 bg-white p-4 sm:p-6">
        <h2 className="font-display text-3xl">Adult reader access code</h2>
        {firebaseConfigured ? (
          <>
            <p className="text-sm text-ink/75">
              A new adult reader types this once after Google sign-in. Teachers and parents use the same code. It is stored where the browser cannot read it. People who are already approved stay approved.
            </p>
            <div className="space-y-2">
              <Label htmlFor="new-access-code">New access code</Label>
              <Input
                id="new-access-code"
                value={code}
                autoComplete="off"
                className="h-11"
                onChange={(event) => {
                  setCode(event.target.value)
                  if (codeState !== 'idle') setCodeState('idle')
                }}
              />
            </div>
            {codeState === 'idle' && !code.trim() ? <p className="text-sm text-ink/60">The current code stays hidden. Type a replacement to save it.</p> : null}
            {codeState === 'saving' ? <p role="status" className="text-sm text-ink/70">Saving code…</p> : null}
            {codeState === 'saved' ? <p role="status" className="text-sm text-teal">The new code is in place. Share it with adult readers who have not been approved yet.</p> : null}
            {codeState === 'error' && codeError ? <p role="alert" className="text-sm text-coral">{codeError}</p> : null}
            <Button className="h-11 w-full sm:w-auto" disabled={codeState === 'saving'} onClick={() => void saveCode()}>
              {codeState === 'saving' ? 'Saving code…' : 'Save access code'}
            </Button>
          </>
        ) : (
          <p className="text-sm text-ink/75">
            This practice portal does not ask for an access code. Save a code here after the site is connected to Firebase.
          </p>
        )}
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="font-display text-3xl">Titles and covers</h2>
          <p className="mt-2 max-w-2xl text-sm text-ink/75">
            These 22 slots are this year’s list. Replace each title, author, page count, and genre with the books you are using. A new title shows on the adult reader board, in a live match, on the projector, on Chromebooks, and on the trivia form. Questions already filed under that slot keep the new name.
          </p>
        </div>
        {shelf.working ? <p role="status">Creating the 22 book slots…</p> : null}
        {books.loading && !shelf.working ? <p role="status">Loading the shelf…</p> : null}
        {!books.loading && !shelf.working && ordered.length === 0 ? (
          <p role="alert" className="text-sm text-coral">{shelf.error ?? 'The book list did not save.'}</p>
        ) : null}
        <div className="grid gap-3 lg:grid-cols-2">
          {ordered.map((book) => (
            <BookSettingsRow key={book.id} book={book} />
          ))}
        </div>
      </section>
    </div>
  )
}

function BookSettingsRow({ book }: { book: Book }) {
  const [title, setTitle] = useState(book.title)
  const [author, setAuthor] = useState(book.author)
  const [pages, setPages] = useState(book.pages ? String(book.pages) : '')
  const [genre, setGenre] = useState(book.genre ?? '')
  const [titleState, setTitleState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [titleError, setTitleError] = useState<string | null>(null)
  const [imageState, setImageState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [imageError, setImageError] = useState<string | null>(null)

  useEffect(() => {
    setTitle(book.title)
  }, [book.title])

  useEffect(() => {
    setAuthor(book.author)
  }, [book.author])

  useEffect(() => {
    setPages(book.pages ? String(book.pages) : '')
  }, [book.pages])

  useEffect(() => {
    setGenre(book.genre ?? '')
  }, [book.genre])

  async function saveDetails() {
    setTitleState('saving')
    setTitleError(null)
    try {
      const pageCount = readPageCount(pages)
      await saveBookTitle(book.id, title)
      await saveBookAuthor(book.id, author)
      await saveBookFacts(book.id, pageCount, genre)
      setTitleState('saved')
    } catch (reason) {
      setTitleError(reason instanceof Error ? reason.message : 'The book did not save.')
      setTitleState('error')
    }
  }

  async function upload(file: File) {
    setImageState('saving')
    setImageError(null)
    try {
      await saveBookCover(book.id, file)
      setImageState('saved')
    } catch (reason) {
      setImageError(reason instanceof Error ? reason.message : 'The cover did not upload.')
      setImageState('error')
    }
  }

  return (
    <article className="rounded-3xl border border-ink/10 bg-white p-4">
      <div className="flex gap-3">
        <div className="grid h-20 w-14 shrink-0 place-items-center overflow-hidden rounded-md bg-ink/5">
          {book.imageUrl ? (
            <BookCover title={book.title} imageUrl={book.imageUrl} className="h-20 w-14" />
          ) : (
            <span className="px-1 text-center text-[10px] uppercase tracking-wide text-ink/40">No cover</span>
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <Label htmlFor={`title-${book.id}`}>Title</Label>
          <Input
            id={`title-${book.id}`}
            value={title}
            className="h-11"
            onChange={(event) => {
              setTitle(event.target.value)
              if (titleState !== 'idle') setTitleState('idle')
            }}
          />
          <Label htmlFor={`author-${book.id}`}>Author</Label>
          <Input
            id={`author-${book.id}`}
            value={author}
            className="h-11"
            onChange={(event) => {
              setAuthor(event.target.value)
              if (titleState !== 'idle') setTitleState('idle')
            }}
          />
          <Label htmlFor={`pages-${book.id}`}>Pages</Label>
          <Input
            id={`pages-${book.id}`}
            value={pages}
            inputMode="numeric"
            className="h-11"
            placeholder="248"
            onChange={(event) => {
              setPages(event.target.value)
              if (titleState !== 'idle') setTitleState('idle')
            }}
          />
          <Label htmlFor={`genre-${book.id}`}>Genre</Label>
          <Input
            id={`genre-${book.id}`}
            value={genre}
            className="h-11"
            placeholder="Fantasy"
            onChange={(event) => {
              setGenre(event.target.value)
              if (titleState !== 'idle') setTitleState('idle')
            }}
          />
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button className="h-10 w-full sm:w-auto" disabled={titleState === 'saving'} onClick={() => void saveDetails()}>
              {titleState === 'saving' ? 'Saving…' : 'Save book'}
            </Button>
          </div>
          {!title.trim() && titleState === 'idle' ? <p className="text-xs text-ink/60">A book needs a title before it can be saved.</p> : null}
          {titleState === 'saving' ? <p role="status" className="text-xs text-ink/70">Saving…</p> : null}
          {titleState === 'saved' ? <p role="status" className="text-xs text-teal">Saved. The sign-up board now shows this title, page count, and genre.</p> : null}
          {titleState === 'error' && titleError ? <p role="alert" className="text-xs text-coral">{titleError}</p> : null}
          <div className="space-y-1">
            <Label htmlFor={`cover-${book.id}`}>Cover image</Label>
            <input
              id={`cover-${book.id}`}
              type="file"
              accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              aria-label={`Cover image for ${book.title}`}
              disabled={imageState === 'saving'}
              className="block w-full text-sm file:mr-3 file:rounded-sm file:border-0 file:bg-[#56007f] file:px-3 file:py-2 file:text-sm file:text-white"
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) void upload(file)
              }}
            />
          </div>
          {imageState === 'idle' && !book.imageUrl ? <p className="text-xs text-ink/60">JPEG, PNG, or WebP, up to 1.5 MB.</p> : null}
          {imageState === 'saving' ? <p role="status" className="text-xs text-ink/70">Uploading cover…</p> : null}
          {imageState === 'saved' ? <p role="status" className="text-xs text-teal">Cover saved.</p> : null}
          {imageState === 'error' && imageError ? <p role="alert" className="text-xs text-coral">{imageError}</p> : null}
        </div>
      </div>
    </article>
  )
}
