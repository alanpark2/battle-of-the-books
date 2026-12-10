import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { BookCover } from '../components/BookCover.tsx'
import { TeacherGate } from '../components/TeacherGate.tsx'
import { TestTriviaNav } from '../components/TestTriviaNav.tsx'
import { useAuth } from '../lib/auth.tsx'
import { useQuery } from '../lib/hooks.ts'
import { readPageCount } from '../lib/books.ts'
import type { AdultRosterEntry } from '../lib/adultApproval.ts'
import {
  canOpenProgramSettings,
  createDemoBook,
  createHistoryTopic,
  listAdultReaders,
  migrateLegacyDemoOverlays,
  removeDemoBook,
  removeHistoryTopic,
  saveBookAuthor,
  saveBookCover,
  saveBookFacts,
  saveBookTitle,
  saveDemoBookCover,
  saveDemoBookDetails,
  saveHistoryTopicCover,
  saveHistoryTopicDetails,
} from '../lib/programSettings.ts'
import { firebaseConfigured } from '../lib/store.ts'
import { useEnsureShelf } from '../lib/useEnsureShelf.ts'
import type { Book, DemoBook, HistoryTopic } from '../types.ts'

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
  const demoBooks = useQuery<DemoBook>('demoBooks', [])
  const historyTopics = useQuery<HistoryTopic>('historyBooks', [])
  const shelf = useEnsureShelf(auth.teacher?.id ?? null, auth.user?.email ?? null)
  const [migrating, setMigrating] = useState(false)
  const [migrateNote, setMigrateNote] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void migrateLegacyDemoOverlays()
      .then(() => {
        if (!cancelled) setMigrateNote(null)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  if (!auth.user) return null
  if (!canOpenProgramSettings(auth.user.email, firebaseConfigured)) {
    return (
      <div className="max-w-xl space-y-3">
        <Link to="/test-trivia" className="text-sm underline-offset-4 hover:underline">Test trivia</Link>
        <h1 className="font-display text-4xl">Settings stay with the program owner</h1>
        <p className="text-ink/75">
          This Google account can claim a book and write questions under Adult readers. Titles, shelves, and covers are changed from the owner account in Test trivia.
        </p>
      </div>
    )
  }

  const ordered = books.data.slice().sort((a, b) => a.orderIndex - b.orderIndex)
  const orderedDemo = demoBooks.data.slice().sort((a, b) => a.orderIndex - b.orderIndex || a.title.localeCompare(b.title))
  const orderedHistory = historyTopics.data.slice().sort((a, b) => a.orderIndex - b.orderIndex || a.title.localeCompare(b.title))

  async function runMigrate() {
    setMigrating(true)
    setMigrateNote(null)
    try {
      await migrateLegacyDemoOverlays()
      setMigrateNote('Any leftover live-slot demo overlays were moved onto the demo shelf.')
    } catch (reason) {
      setMigrateNote(reason instanceof Error ? reason.message : 'The demo shelf could not be migrated.')
    } finally {
      setMigrating(false)
    }
  }

  return (
    <div className="space-y-10">
      <div>
        <p className="text-sm uppercase tracking-[0.18em] text-teal">Test trivia</p>
        <h1 className="font-display text-5xl">Settings</h1>
        <p className="mt-3 max-w-2xl text-lg text-ink/75">
          Adult roster, this year’s live shelf, Demo topics for practice, and History topics for class-period brackets.
        </p>
        <div className="mt-4">
          <TestTriviaNav />
        </div>
      </div>

      <AdultRoster />

      <section className="space-y-4">
        <div>
          <h2 className="font-display text-3xl">Live titles and covers</h2>
          <p className="mt-2 max-w-2xl text-sm text-ink/75">
            These 22 slots are this year’s list. Replace each title, author, page count, and genre with the books you are using. A new title shows on the adult reader board, in a live match, on the projector, and on Chromebooks.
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

      <section className="space-y-4">
        <div>
          <h2 className="font-display text-3xl">Demo topics</h2>
          <p className="mt-2 max-w-2xl text-sm text-ink/75">
            A separate practice list. Add only the topics you want for Demo mode and Test Trivia. Deleting a demo topic never changes the live shelf.
          </p>
          <p className="mt-2 text-sm text-ink/60">
            {orderedDemo.length} demo topic{orderedDemo.length === 1 ? '' : 's'}
          </p>
        </div>
        <AddDemoBookForm />
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="h-10" disabled={migrating} onClick={() => void runMigrate()}>
            {migrating ? 'Checking…' : 'Move old demo overlays here'}
          </Button>
        </div>
        {migrateNote ? <p className="text-sm text-ink/70">{migrateNote}</p> : null}
        {demoBooks.loading ? <p role="status">Loading the demo shelf…</p> : null}
        {demoBooks.error ? (
          <p role="alert" className="rounded-2xl border border-coral/30 bg-white p-4 text-sm text-coral">
            The demo shelf could not load. Deploy the latest Firestore rules (they need a public-read `demoBooks` collection), then refresh this page.
          </p>
        ) : null}
        {!demoBooks.loading && !demoBooks.error && orderedDemo.length === 0 ? (
          <p className="rounded-2xl border border-ink/10 bg-white p-4 text-sm text-ink/70">No demo topics yet. Add one above.</p>
        ) : null}
        <div className="grid gap-3 lg:grid-cols-2">
          {orderedDemo.map((book) => (
            <DemoBookSettingsRow key={book.id} book={book} />
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="font-display text-3xl">History topics</h2>
          <p className="mt-2 max-w-2xl text-sm text-ink/75">
            Flexible topic shelf for History mode. No author needed. Upload a cover image per topic, then load questions from the History CSV template in the question bank.
          </p>
          <p className="mt-2 text-sm text-ink/60">
            {orderedHistory.length} history topic{orderedHistory.length === 1 ? '' : 's'}
          </p>
        </div>
        <AddHistoryTopicForm />
        {historyTopics.loading ? <p role="status">Loading the history shelf…</p> : null}
        {historyTopics.error ? (
          <p role="alert" className="rounded-2xl border border-coral/30 bg-white p-4 text-sm text-coral">
            The history shelf could not load. Deploy the latest Firestore rules (they need a public-read `historyBooks` collection), then refresh this page.
          </p>
        ) : null}
        {!historyTopics.loading && !historyTopics.error && orderedHistory.length === 0 ? (
          <p className="rounded-2xl border border-ink/10 bg-white p-4 text-sm text-ink/70">No history topics yet. Add one above.</p>
        ) : null}
        <div className="grid gap-3 lg:grid-cols-2">
          {orderedHistory.map((topic) => (
            <HistoryTopicSettingsRow key={topic.id} topic={topic} />
          ))}
        </div>
      </section>
    </div>
  )
}

function AdultRoster() {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [adults, setAdults] = useState<AdultRosterEntry[]>([])
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    setStatus('loading')
    setError(null)
    listAdultReaders()
      .then((next) => {
        if (cancelled) return
        setAdults(next)
        setStatus('ready')
      })
      .catch((reason: unknown) => {
        if (cancelled) return
        setError(reason instanceof Error ? reason.message : 'The adult reader list could not be loaded.')
        setStatus('error')
      })
    return () => {
      cancelled = true
    }
  }, [attempt])

  return (
    <section className="space-y-3">
      <h2 className="font-display text-3xl">Adult readers</h2>
      <p className="max-w-2xl text-sm text-ink/75">
        Everyone who has signed in. Use this list to confirm they are adults. New sign-ins include the name they typed, whether they are a teacher or a parent at Box Elder Middle School, and that they accepted the pledge not to share book titles — even with their own children — until the end of January.
      </p>
      {status === 'loading' ? <p role="status">Loading the adult reader list…</p> : null}
      {status === 'error' && error ? (
        <div className="space-y-3">
          <p role="alert" className="text-sm text-coral">{error}</p>
          <Button variant="outline" className="h-10" onClick={() => setAttempt((value) => value + 1)}>Try again</Button>
        </div>
      ) : null}
      {status === 'ready' && adults.length === 0 ? (
        <p className="rounded-3xl border border-ink/10 bg-white p-4 text-sm text-ink/75">No adult readers have signed in yet.</p>
      ) : null}
      {status === 'ready' && adults.length > 0 ? (
        <div className="overflow-x-auto rounded-3xl border border-ink/10 bg-white">
          <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
            <caption className="sr-only">Adult readers who have signed in</caption>
            <thead className="border-b border-ink/10 text-xs uppercase tracking-[0.14em] text-ink/60">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">Name</th>
                <th scope="col" className="px-4 py-3 font-medium">Email</th>
                <th scope="col" className="px-4 py-3 font-medium">Role</th>
                <th scope="col" className="px-4 py-3 font-medium">No-sharing pledge</th>
              </tr>
            </thead>
            <tbody>
              {adults.map((adult) => (
                <tr key={adult.id} className="border-b border-ink/5 last:border-0">
                  <th scope="row" className="px-4 py-3 font-medium">{adult.name}</th>
                  <td className="px-4 py-3 break-all">{adult.email || 'No email'}</td>
                  <td className="px-4 py-3">{roleLabel(adult.role)}</td>
                  <td className="px-4 py-3">{pledgeLabel(adult)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  )
}

function roleLabel(role: AdultRosterEntry['role']) {
  if (role === 'teacher') return 'Teacher'
  if (role === 'parent') return 'Parent'
  return 'Not recorded'
}

function pledgeLabel(adult: AdultRosterEntry) {
  if (!adult.pledgeAccepted) return 'Not recorded'
  if (adult.pledgeAcceptedAt == null) return 'Accepted'
  const formatted = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Denver',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(adult.pledgeAcceptedAt))
  return `Accepted ${formatted}`
}

function AddHistoryTopicForm() {
  const [title, setTitle] = useState('')
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [error, setError] = useState<string | null>(null)

  async function add() {
    setState('saving')
    setError(null)
    try {
      await createHistoryTopic({ title })
      setTitle('')
      setState('saved')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'That history topic could not be added.')
      setState('error')
    }
  }

  return (
    <div className="rounded-3xl border border-ink/10 bg-white p-4">
      <p className="text-sm font-medium">Add a history topic</p>
      <div className="mt-3 space-y-1">
        <Label htmlFor="new-history-title">Topic title</Label>
        <Input
          id="new-history-title"
          value={title}
          className="h-11"
          placeholder="Civil War"
          onChange={(event) => {
            setTitle(event.target.value)
            if (state !== 'idle') setState('idle')
          }}
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button className="h-10" disabled={state === 'saving'} onClick={() => void add()}>
          {state === 'saving' ? 'Adding…' : 'Add to history shelf'}
        </Button>
        {state === 'saved' ? <p className="text-sm text-teal">Added.</p> : null}
        {error ? <p className="text-sm text-coral">{error}</p> : null}
      </div>
    </div>
  )
}

function HistoryTopicSettingsRow({ topic }: { topic: HistoryTopic }) {
  const [title, setTitle] = useState(topic.title)
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setTitle(topic.title)
  }, [topic.title])

  async function save() {
    setState('saving')
    setError(null)
    try {
      await saveHistoryTopicDetails(topic.id, { title })
      setState('saved')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'That topic could not be saved.')
      setState('error')
    }
  }

  async function remove() {
    if (
      !window.confirm(
        `Remove “${topic.title}” and all of its history questions?\n\nYou can re-upload a revised CSV afterward to replace them.`,
      )
    ) {
      return
    }
    setState('saving')
    setError(null)
    try {
      await removeHistoryTopic(topic.id)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'That topic could not be removed.')
      setState('error')
    }
  }

  async function onCover(file: File | null) {
    if (!file) return
    setState('saving')
    setError(null)
    try {
      await saveHistoryTopicCover(topic.id, file)
      setState('saved')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'That cover could not be saved.')
      setState('error')
    }
  }

  return (
    <div className="rounded-3xl border border-ink/10 bg-white p-4">
      <div className="flex items-start gap-3">
        <BookCover title={topic.title} imageUrl={topic.imageUrl} className="h-16 w-12" />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="space-y-1">
            <Label htmlFor={`history-title-${topic.id}`}>Topic</Label>
            <Input
              id={`history-title-${topic.id}`}
              value={title}
              className="h-11"
              onChange={(event) => {
                setTitle(event.target.value)
                if (state !== 'idle') setState('idle')
              }}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button className="h-10" disabled={state === 'saving'} onClick={() => void save()}>
              {state === 'saving' ? 'Saving…' : 'Save topic'}
            </Button>
            <Label className="inline-flex h-10 cursor-pointer items-center rounded-md border border-input px-3 text-sm">
              Upload cover
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(event) => void onCover(event.target.files?.[0] ?? null)}
              />
            </Label>
            <Button className="h-10" variant="outline" disabled={state === 'saving'} onClick={() => void remove()}>
              Remove
            </Button>
          </div>
          {state === 'saved' ? <p className="text-sm text-teal">Saved.</p> : null}
          {error ? <p className="text-sm text-coral">{error}</p> : null}
        </div>
      </div>
    </div>
  )
}

function AddDemoBookForm() {
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [error, setError] = useState<string | null>(null)

  async function add() {
    setState('saving')
    setError(null)
    try {
      await createDemoBook({ title, author })
      setTitle('')
      setAuthor('')
      setState('saved')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'That demo topic could not be added.')
      setState('error')
    }
  }

  return (
    <div className="rounded-3xl border border-ink/10 bg-white p-4">
      <p className="text-sm font-medium">Add a demo topic</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="new-demo-title">Title</Label>
          <Input
            id="new-demo-title"
            value={title}
            className="h-11"
            placeholder="Shrek"
            onChange={(event) => {
              setTitle(event.target.value)
              if (state !== 'idle') setState('idle')
            }}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="new-demo-author">Author</Label>
          <Input
            id="new-demo-author"
            value={author}
            className="h-11"
            placeholder="William Steig"
            onChange={(event) => {
              setAuthor(event.target.value)
              if (state !== 'idle') setState('idle')
            }}
          />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button className="h-10" disabled={state === 'saving'} onClick={() => void add()}>
          {state === 'saving' ? 'Adding…' : 'Add to demo shelf'}
        </Button>
        {state === 'saved' ? <p className="text-xs text-teal">Added.</p> : null}
        {state === 'error' && error ? <p className="text-xs text-coral">{error}</p> : null}
      </div>
    </div>
  )
}

function DemoBookSettingsRow({ book }: { book: DemoBook }) {
  const [title, setTitle] = useState(book.title)
  const [author, setAuthor] = useState(book.author)
  const [titleState, setTitleState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [titleError, setTitleError] = useState<string | null>(null)
  const [imageState, setImageState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [imageError, setImageError] = useState<string | null>(null)
  const [removing, setRemoving] = useState(false)

  useEffect(() => {
    setTitle(book.title)
  }, [book.title])

  useEffect(() => {
    setAuthor(book.author)
  }, [book.author])

  async function saveDetails() {
    setTitleState('saving')
    setTitleError(null)
    try {
      await saveDemoBookDetails(book.id, { title, author })
      setTitleState('saved')
    } catch (reason) {
      setTitleError(reason instanceof Error ? reason.message : 'The demo book did not save.')
      setTitleState('error')
    }
  }

  async function remove() {
    setRemoving(true)
    setTitleError(null)
    try {
      await removeDemoBook(book.id)
    } catch (reason) {
      setTitleError(reason instanceof Error ? reason.message : 'That demo book could not be deleted.')
      setTitleState('error')
      setRemoving(false)
    }
  }

  async function upload(file: File) {
    setImageState('saving')
    setImageError(null)
    try {
      await saveDemoBookCover(book.id, file)
      setImageState('saved')
    } catch (reason) {
      setImageError(reason instanceof Error ? reason.message : 'The demo cover did not upload.')
      setImageState('error')
    }
  }

  return (
    <article className="rounded-3xl border border-teal/40 bg-white p-4">
      <div className="flex gap-3">
        <div className="grid h-20 w-14 shrink-0 place-items-center overflow-hidden rounded-md bg-ink/5">
          {book.imageUrl ? (
            <BookCover title={book.title} imageUrl={book.imageUrl} className="h-20 w-14" />
          ) : (
            <span className="px-1 text-center text-[10px] uppercase tracking-wide text-ink/40">No cover</span>
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <Label htmlFor={`demo-title-${book.id}`}>Title</Label>
          <Input
            id={`demo-title-${book.id}`}
            value={title}
            className="h-11"
            onChange={(event) => {
              setTitle(event.target.value)
              if (titleState !== 'idle') setTitleState('idle')
            }}
          />
          <Label htmlFor={`demo-author-${book.id}`}>Author</Label>
          <Input
            id={`demo-author-${book.id}`}
            value={author}
            className="h-11"
            onChange={(event) => {
              setAuthor(event.target.value)
              if (titleState !== 'idle') setTitleState('idle')
            }}
          />
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button className="h-10 w-full sm:w-auto" disabled={titleState === 'saving'} onClick={() => void saveDetails()}>
              {titleState === 'saving' ? 'Saving…' : 'Save demo book'}
            </Button>
            <Button className="h-10 w-full sm:w-auto" variant="outline" disabled={removing} onClick={() => void remove()}>
              {removing ? 'Deleting…' : 'Delete from demo shelf'}
            </Button>
          </div>
          {titleState === 'saved' ? <p role="status" className="text-xs text-teal">Saved on the demo shelf only.</p> : null}
          {titleState === 'error' && titleError ? <p role="alert" className="text-xs text-coral">{titleError}</p> : null}
          <div className="space-y-1">
            <Label htmlFor={`demo-cover-${book.id}`}>Cover image</Label>
            <input
              id={`demo-cover-${book.id}`}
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
            {imageState === 'idle' && !book.imageUrl ? <p className="text-xs text-ink/60">JPEG, PNG, or WebP, up to 1.5 MB.</p> : null}
            {imageState === 'saving' ? <p role="status" className="text-xs text-ink/70">Uploading cover…</p> : null}
            {imageState === 'saved' ? <p role="status" className="text-xs text-teal">Cover saved.</p> : null}
            {imageState === 'error' && imageError ? <p role="alert" className="text-xs text-coral">{imageError}</p> : null}
          </div>
        </div>
      </div>
    </article>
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
