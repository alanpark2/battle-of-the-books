import { useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { BookCover } from '../components/BookCover.tsx'
import { TeacherGate } from '../components/TeacherGate.tsx'
import { TestTriviaNav } from '../components/TestTriviaNav.tsx'
import { useAuth } from '../lib/auth.tsx'
import { parseDemoQuestionBank } from '../lib/demoQuestionImport.ts'
import { useQuery } from '../lib/hooks.ts'
import {
  assignDemoQuestions,
  canOpenProgramSettings,
  importDemoQuestions,
  importTriviaSheetRows,
  removeHistoryQuestions,
  removeHistoryTopic,
} from '../lib/programSettings.ts'
import { firebaseConfigured, store } from '../lib/store.ts'
import {
  downloadTriviaSheetTemplate,
  parseTriviaSheetCsv,
  type TriviaSheetBook,
} from '../lib/triviaSheet.ts'
import type { Book, DemoBook, HistoryTopic, Mode, Question } from '../types.ts'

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
  const demoBooksQuery = useQuery<DemoBook>('demoBooks', [])
  const historyTopicsQuery = useQuery<HistoryTopic>('historyBooks', [])
  const questions = useQuery<Question>('questions', [])
  const [editing, setEditing] = useState<Question | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [historySelected, setHistorySelected] = useState<Set<string>>(() => new Set())
  const [bulkBookId, setBulkBookId] = useState('general-trivia')
  const [assigning, setAssigning] = useState(false)
  const [deletingHistory, setDeletingHistory] = useState(false)
  const [importText, setImportText] = useState('')
  const [importBookId, setImportBookId] = useState('general-trivia')
  const [importing, setImporting] = useState(false)
  const [uploadingMode, setUploadingMode] = useState<Mode | null>(null)

  const orderedBooks = useMemo(
    () => books.data.slice().sort((a, b) => a.orderIndex - b.orderIndex),
    [books.data],
  )
  const demoBooks = useMemo(
    () => demoBooksQuery.data.slice().sort((a, b) => a.orderIndex - b.orderIndex || a.title.localeCompare(b.title)),
    [demoBooksQuery.data],
  )
  const historyTopics = useMemo(
    () => historyTopicsQuery.data.slice().sort((a, b) => a.orderIndex - b.orderIndex || a.title.localeCompare(b.title)),
    [historyTopicsQuery.data],
  )
  const liveQuestions = useMemo(
    () => questions.data.filter((question) => question.mode === 'live'),
    [questions.data],
  )
  const demoQuestions = useMemo(
    () => questions.data.filter((question) => question.mode === 'demo'),
    [questions.data],
  )
  const historyQuestions = useMemo(
    () => questions.data.filter((question) => question.mode === 'history'),
    [questions.data],
  )
  const historyByTopic = useMemo(() => groupByBook(historyQuestions), [historyQuestions])
  const demoActiveIds = useMemo(() => new Set(demoBooks.map((book) => book.id)), [demoBooks])

  const liveByBook = useMemo(() => groupByBook(liveQuestions), [liveQuestions])
  const demoByBook = useMemo(() => groupByBook(demoQuestions), [demoQuestions])
  const unassignedDemo = useMemo(
    () =>
      demoQuestions
        .filter((question) => question.bookId !== 'general-trivia' && !demoActiveIds.has(question.bookId))
        .sort((a, b) => a.createdAt - b.createdAt || a.question.localeCompare(b.question)),
    [demoQuestions, demoActiveIds],
  )
  const generalDemo = useMemo(
    () =>
      (demoByBook.get('general-trivia') ?? []).slice().sort((a, b) => a.createdAt - b.createdAt || a.question.localeCompare(b.question)),
    [demoByBook],
  )

  if (!auth.user) return null
  if (!canOpenProgramSettings(auth.user.email, firebaseConfigured)) {
    return (
      <div className="max-w-xl space-y-3">
        <Link to="/test-trivia" className="text-sm underline-offset-4 hover:underline">Test trivia</Link>
        <h1 className="font-display text-4xl">Question bank stays with the program owner</h1>
        <p className="text-ink/75">
          This Google account can claim a book and write questions under Adult readers. Bulk Demo/History/Live review stays on the owner account in Test trivia.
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
      if (question.mode === 'live') {
        const book = books.data.find((item) => item.id === question.bookId)
        await store.patch('books', question.bookId, {
          questionCount: Math.max(0, (book?.questionCount ?? 1) - 1),
        })
      }
      setSelected((current) => {
        if (!current.has(question.id)) return current
        const next = new Set(current)
        next.delete(question.id)
        return next
      })
      setHistorySelected((current) => {
        if (!current.has(question.id)) return current
        const next = new Set(current)
        next.delete(question.id)
        return next
      })
      if (editing?.id === question.id) setEditing(null)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'That question could not be deleted.')
    }
  }

  async function assignSelected() {
    if (!selected.size) return
    setAssigning(true)
    setError(null)
    setMessage(null)
    try {
      await assignDemoQuestions([...selected], bulkBookId)
      setSelected(new Set())
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Those questions could not be assigned.')
    } finally {
      setAssigning(false)
    }
  }

  async function importBank() {
    const parsed = parseDemoQuestionBank(importText)
    if (parsed.error) {
      setError(parsed.error)
      setMessage(null)
      return
    }
    setImporting(true)
    setError(null)
    setMessage(null)
    try {
      const created = await importDemoQuestions(importBookId, parsed.rows)
      setImportText('')
      setMessage(`Added ${created} demo question${created === 1 ? '' : 's'} to the bank.`)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'That trivia bank could not be imported.')
    } finally {
      setImporting(false)
    }
  }

  async function uploadSheet(mode: Mode, file: File, shelf: TriviaSheetBook[]) {
    setUploadingMode(mode)
    setError(null)
    setMessage(null)
    try {
      const text = await file.text()
      const parsed = parseTriviaSheetCsv(text, mode, shelf)
      if (parsed.error) throw new Error(parsed.error)
      const result = await importTriviaSheetRows(mode, parsed.rows)
      const topicNote =
        mode === 'history' && result.topicsCreated > 0
          ? ` Created ${result.topicsCreated} new topic${result.topicsCreated === 1 ? '' : 's'}.`
          : ''
      setMessage(
        `Added ${result.created} ${mode} question${result.created === 1 ? '' : 's'} from “${file.name}”.${topicNote} Existing questions were left alone.`,
      )
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'That spreadsheet could not be imported.')
    } finally {
      setUploadingMode(null)
    }
  }

  async function assignOne(question: Question, bookId: string) {
    if (question.bookId === bookId) return
    setError(null)
    try {
      await assignDemoQuestions([question.id], bookId)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'That question could not be assigned.')
    }
  }

  function toggleSelected(id: string, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  function selectMany(rows: Question[], checked: boolean) {
    setSelected((current) => {
      const next = new Set(current)
      for (const row of rows) {
        if (checked) next.add(row.id)
        else next.delete(row.id)
      }
      return next
    })
  }

  function toggleHistorySelected(id: string, checked: boolean) {
    setHistorySelected((current) => {
      const next = new Set(current)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  function selectHistoryMany(rows: Question[], checked: boolean) {
    setHistorySelected((current) => {
      const next = new Set(current)
      for (const row of rows) {
        if (checked) next.add(row.id)
        else next.delete(row.id)
      }
      return next
    })
  }

  async function deleteSelectedHistory() {
    if (!historySelected.size) return
    const ids = [...historySelected]
    const count = ids.length
    if (
      !window.confirm(
        `Delete ${count} selected history question${count === 1 ? '' : 's'}?\n\nThen upload a revised CSV to add replacements. Existing questions are never overwritten by CSV upload.`,
      )
    ) {
      return
    }
    setDeletingHistory(true)
    setError(null)
    setMessage(null)
    try {
      const removed = await removeHistoryQuestions(ids)
      setHistorySelected(new Set())
      if (editing && ids.includes(editing.id)) setEditing(null)
      setMessage(`Deleted ${removed} history question${removed === 1 ? '' : 's'}. Upload a CSV when you are ready to replace them.`)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Those history questions could not be deleted.')
    } finally {
      setDeletingHistory(false)
    }
  }

  async function deleteHistoryTopic(topic: HistoryTopic, questionCount: number) {
    if (
      !window.confirm(
        `Remove topic “${topic.title}” and its ${questionCount} question${questionCount === 1 ? '' : 's'}?\n\nThen upload a revised History CSV to recreate the topic and questions.`,
      )
    ) {
      return
    }
    setDeletingHistory(true)
    setError(null)
    setMessage(null)
    try {
      const rows = historyByTopic.get(topic.id) ?? []
      const result = await removeHistoryTopic(topic.id)
      setHistorySelected((current) => {
        if (!rows.some((row) => current.has(row.id))) return current
        const next = new Set(current)
        for (const row of rows) next.delete(row.id)
        return next
      })
      if (editing && rows.some((row) => row.id === editing.id)) setEditing(null)
      const removed = result.removedQuestions || questionCount
      setMessage(
        `Removed “${topic.title}” and ${removed} question${removed === 1 ? '' : 's'}. Upload a History CSV to replace them.`,
      )
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'That history topic could not be removed.')
    } finally {
      setDeletingHistory(false)
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm uppercase tracking-[0.18em] text-teal">Test trivia</p>
        <h1 className="font-display text-5xl">Question bank</h1>
        <p className="mt-2 max-w-2xl text-ink/75">
          Live tournament questions stay on the live shelf. Demo and History questions are assigned onto their own topic shelves. Use CSV or paste here — there is no separate public submit form.
        </p>
        <div className="mt-4">
          <TestTriviaNav />
        </div>
        <p className="mt-3 text-sm text-ink/60">
          {questions.loading || demoBooksQuery.loading || historyTopicsQuery.loading
            ? 'Loading questions…'
            : `${liveQuestions.length} live · ${demoQuestions.length} demo · ${historyQuestions.length} history · ${historyTopics.length} history topic${historyTopics.length === 1 ? '' : 's'}`}
        </p>
      </div>
      {error ? <p role="alert" className="text-sm text-coral">{error}</p> : null}
      {message ? <p role="status" className="text-sm text-teal">{message}</p> : null}

      <Tabs defaultValue="demo">
        <TabsList>
          <TabsTrigger value="demo">Demo questions</TabsTrigger>
          <TabsTrigger value="history">History questions</TabsTrigger>
          <TabsTrigger value="live">Live questions</TabsTrigger>
        </TabsList>

        <TabsContent value="history" className="space-y-8">
          <TriviaSheetPanel
            mode="history"
            books={historyTopics}
            uploading={uploadingMode === 'history'}
            onDownload={() => downloadTriviaSheetTemplate('history', historyTopics)}
            onUpload={(file) => void uploadSheet('history', file, historyTopics)}
          />
          <p className="rounded-2xl border border-teal/30 bg-teal/5 px-4 py-3 text-sm text-ink/80">
            CSV uploads only <strong>add</strong> rows. To replace a teacher’s revised sheet: check questions (or remove a whole topic), delete them, then upload the new CSV.
          </p>
          {historyTopics.length === 0 ? (
            <p className="rounded-2xl border border-ink/10 bg-white p-4 text-sm text-ink/70">
              No history topics yet. Upload a History CSV above (topics are created from the sheet), or add topics in{' '}
              <Link className="underline-offset-4 hover:underline" to="/test-trivia/settings">Settings</Link> for covers.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink/10 bg-white p-4">
                <p className="text-sm text-ink/70">
                  {historySelected.size
                    ? `${historySelected.size} question${historySelected.size === 1 ? '' : 's'} selected`
                    : 'Select questions below, or remove a whole topic to clear it before re-upload.'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {historySelected.size ? (
                    <Button
                      variant="outline"
                      className="h-11"
                      disabled={deletingHistory}
                      onClick={() => setHistorySelected(new Set())}
                    >
                      Clear selection
                    </Button>
                  ) : null}
                  <Button
                    className="h-11"
                    disabled={!historySelected.size || deletingHistory}
                    onClick={() => void deleteSelectedHistory()}
                  >
                    {deletingHistory ? 'Deleting…' : `Delete selected${historySelected.size ? ` (${historySelected.size})` : ''}`}
                  </Button>
                </div>
              </div>
              {historyTopics.map((topic) => {
                const rows = (historyByTopic.get(topic.id) ?? [])
                  .slice()
                  .sort((a, b) => a.createdAt - b.createdAt || a.question.localeCompare(b.question))
                return (
                  <HistoryQuestionGroup
                    key={topic.id}
                    topic={topic}
                    rows={rows}
                    selected={historySelected}
                    editing={editing}
                    busy={deletingHistory}
                    onToggle={toggleHistorySelected}
                    onSelectAll={(checked) => selectHistoryMany(rows, checked)}
                    onEdit={setEditing}
                    onCancelEdit={() => setEditing(null)}
                    onSaveEdit={() => void saveEdit()}
                    onChangeEdit={setEditing}
                    onDelete={(question) => void removeQuestion(question)}
                    onRemoveTopic={() => void deleteHistoryTopic(topic, rows.length)}
                  />
                )
              })}
            </>
          )}
        </TabsContent>

        <TabsContent value="demo" className="space-y-8">
          <TriviaSheetPanel
            mode="demo"
            books={demoBooks}
            uploading={uploadingMode === 'demo'}
            onDownload={() => downloadTriviaSheetTemplate('demo', demoBooks)}
            onUpload={(file) => void uploadSheet('demo', file, demoBooks)}
          />

          <section className="space-y-3 rounded-2xl border border-ink/10 bg-white p-4">
            <div>
              <h2 className="font-display text-2xl leading-tight">Or paste a quick demo list</h2>
              <p className="mt-1 text-sm text-ink/70">
                For a short list, paste <code className="text-xs">question | answer</code> lines here.
                Optional difficulty: <code className="text-xs">easy | question | answer</code>.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-[minmax(12rem,16rem)_1fr]">
              <div className="space-y-1">
                <Label htmlFor="import-book">File under</Label>
                <select
                  id="import-book"
                  value={importBookId}
                  onChange={(event) => setImportBookId(event.target.value)}
                  className="h-11 w-full rounded-lg border border-input bg-transparent px-3"
                >
                  <option value="general-trivia">General trivia</option>
                  {demoBooks.map((book) => (
                    <option key={book.id} value={book.id}>{book.title}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1 sm:col-span-1">
                <Label htmlFor="import-bank">Trivia bank</Label>
                <Textarea
                  id="import-bank"
                  value={importText}
                  onChange={(event) => setImportText(event.target.value)}
                  rows={6}
                  placeholder={'What house is Harry sorted into? | Gryffindor\nWho is Harry\'s owl? | Hedwig | easy'}
                />
              </div>
            </div>
            <Button className="h-11" disabled={!importText.trim() || importing} onClick={() => void importBank()}>
              {importing ? 'Importing…' : 'Add pasted demo questions'}
            </Button>
          </section>

          {demoBooks.length === 0 ? (
            <p className="rounded-2xl border border-ink/10 bg-white p-4 text-sm text-ink/70">
              No demo books yet. Open <Link className="underline-offset-4 hover:underline" to="/test-trivia/settings">Settings</Link> and add books to the demo shelf.
            </p>
          ) : (
            <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-ink/10 bg-white p-4">
              <div className="min-w-[14rem] flex-1 space-y-1">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink/50">Assign selected to</p>
                <select
                  value={bulkBookId}
                  onChange={(event) => setBulkBookId(event.target.value)}
                  className="h-11 w-full rounded-lg border border-input bg-transparent px-3"
                  aria-label="Demo book for selected questions"
                >
                  <option value="general-trivia">General trivia</option>
                  {demoBooks.map((book) => (
                    <option key={book.id} value={book.id}>{book.title}</option>
                  ))}
                </select>
              </div>
              <Button className="h-11" disabled={!selected.size || assigning} onClick={() => void assignSelected()}>
                {assigning ? 'Assigning…' : `Assign ${selected.size || ''}`.trim()}
              </Button>
              {selected.size ? (
                <Button className="h-11" variant="outline" onClick={() => setSelected(new Set())}>Clear selection</Button>
              ) : null}
            </div>
          )}

          {unassignedDemo.length > 0 ? (
            <DemoQuestionGroup
              title="Needs a demo book"
              subtitle="These practice questions are not on the current demo shelf yet."
              rows={unassignedDemo}
              demoBooks={demoBooks}
              selected={selected}
              editing={editing}
              onToggle={toggleSelected}
              onSelectAll={(checked) => selectMany(unassignedDemo, checked)}
              onEdit={setEditing}
              onCancelEdit={() => setEditing(null)}
              onSaveEdit={() => void saveEdit()}
              onChangeEdit={setEditing}
              onDelete={(question) => void removeQuestion(question)}
              onAssign={(question, bookId) => void assignOne(question, bookId)}
            />
          ) : null}

          {generalDemo.length > 0 ? (
            <DemoQuestionGroup
              title="General trivia"
              subtitle="Not tagged to a specific demo book."
              rows={generalDemo}
              demoBooks={demoBooks}
              selected={selected}
              editing={editing}
              onToggle={toggleSelected}
              onSelectAll={(checked) => selectMany(generalDemo, checked)}
              onEdit={setEditing}
              onCancelEdit={() => setEditing(null)}
              onSaveEdit={() => void saveEdit()}
              onChangeEdit={setEditing}
              onDelete={(question) => void removeQuestion(question)}
              onAssign={(question, bookId) => void assignOne(question, bookId)}
            />
          ) : null}

          {demoBooks.map((book) => {
            const rows = demoByBook.get(book.id) ?? []
            return (
              <DemoQuestionGroup
                key={book.id}
                title={book.title}
                subtitle={book.author}
                cover={<BookCover title={book.title} imageUrl={book.imageUrl} className="h-16 w-12" />}
                rows={rows}
                demoBooks={demoBooks}
                selected={selected}
                editing={editing}
                onToggle={toggleSelected}
                onSelectAll={(checked) => selectMany(rows, checked)}
                onEdit={setEditing}
                onCancelEdit={() => setEditing(null)}
                onSaveEdit={() => void saveEdit()}
                onChangeEdit={setEditing}
                onDelete={(question) => void removeQuestion(question)}
                onAssign={(question, bookId) => void assignOne(question, bookId)}
              />
            )
          })}

          {!questions.loading && demoQuestions.length === 0 ? (
            <p className="text-sm text-ink/70">No demo questions yet. Upload a spreadsheet above, paste a short list, use Test Trivia, or seed from the host console.</p>
          ) : null}
        </TabsContent>

        <TabsContent value="live" className="space-y-8">
          <TriviaSheetPanel
            mode="live"
            books={orderedBooks}
            uploading={uploadingMode === 'live'}
            onDownload={() => downloadTriviaSheetTemplate('live', orderedBooks)}
            onUpload={(file) => void uploadSheet('live', file, orderedBooks)}
          />

          {orderedBooks.map((book) => {
            const rows = liveByBook.get(book.id) ?? []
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
                  <p className="rounded-2xl border border-ink/10 bg-white p-4 text-sm text-ink/70">No live questions yet for this book.</p>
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
          {!questions.loading && !books.loading && orderedBooks.length === 0 ? (
            <p className="text-sm text-ink/70">The book shelf is empty. Open Settings to create the 22 slots.</p>
          ) : null}
        </TabsContent>
      </Tabs>
    </div>
  )
}

function groupByBook(questions: Question[]) {
  const map = new Map<string, Question[]>()
  for (const question of questions) {
    const list = map.get(question.bookId) ?? []
    list.push(question)
    map.set(question.bookId, list)
  }
  for (const list of map.values()) {
    list.sort((a, b) => a.createdAt - b.createdAt || a.question.localeCompare(b.question))
  }
  return map
}

function HistoryQuestionGroup({
  topic,
  rows,
  selected,
  editing,
  busy,
  onToggle,
  onSelectAll,
  onEdit,
  onCancelEdit,
  onSaveEdit,
  onChangeEdit,
  onDelete,
  onRemoveTopic,
}: {
  topic: HistoryTopic
  rows: Question[]
  selected: Set<string>
  editing: Question | null
  busy: boolean
  onToggle: (id: string, checked: boolean) => void
  onSelectAll: (checked: boolean) => void
  onEdit: (question: Question) => void
  onCancelEdit: () => void
  onSaveEdit: () => void
  onChangeEdit: (question: Question) => void
  onDelete: (question: Question) => void
  onRemoveTopic: () => void
}) {
  const allSelected = rows.length > 0 && rows.every((row) => selected.has(row.id))
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <BookCover title={topic.title} imageUrl={topic.imageUrl} className="h-14 w-10" />
          <div>
            <h2 className="font-display text-3xl leading-tight">{topic.title}</h2>
            <p className="mt-1 text-sm text-ink/60">{rows.length} question{rows.length === 1 ? '' : 's'}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {rows.length > 0 ? (
            <label className="flex items-center gap-2 text-sm text-ink/70">
              <input
                type="checkbox"
                checked={allSelected}
                disabled={busy}
                onChange={(event) => onSelectAll(event.target.checked)}
              />
              Select all
            </label>
          ) : null}
          <Button variant="outline" className="h-10" disabled={busy} onClick={onRemoveTopic}>
            Remove topic & questions
          </Button>
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="rounded-2xl border border-ink/10 bg-white p-4 text-sm text-ink/70">
          No questions under this topic yet. Upload a History CSV, or remove the empty topic above.
        </p>
      ) : (
        <ul className="space-y-2">
          {rows.map((question) => (
            <li key={question.id} className="rounded-2xl border border-ink/10 bg-white p-4">
              {editing?.id === question.id ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">{question.difficulty}</Badge>
                    <Badge variant="outline">{question.bookTitle}</Badge>
                  </div>
                  <Input
                    value={editing.question}
                    onChange={(event) => onChangeEdit({ ...editing, question: event.target.value })}
                    className="h-11"
                    aria-label="Question text"
                  />
                  <Input
                    value={editing.answer}
                    onChange={(event) => onChangeEdit({ ...editing, answer: event.target.value })}
                    className="h-11"
                    aria-label="Answer text"
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={onSaveEdit}>Save</Button>
                    <Button variant="outline" onClick={onCancelEdit}>Cancel</Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={selected.has(question.id)}
                      disabled={busy}
                      onChange={(event) => onToggle(question.id, event.target.checked)}
                      aria-label={`Select history question: ${question.question}`}
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary">{question.difficulty}</Badge>
                        <Badge variant="outline">{question.bookTitle}</Badge>
                      </div>
                      <p className="font-medium">{question.question}</p>
                      <p className="text-sm text-ink/70">{question.answer}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" disabled={busy} onClick={() => onEdit(question)}>Edit</Button>
                    <Button variant="ghost" disabled={busy} onClick={() => onDelete(question)}>Delete</Button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function DemoQuestionGroup({
  title,
  subtitle,
  cover,
  rows,
  demoBooks,
  selected,
  editing,
  onToggle,
  onSelectAll,
  onEdit,
  onCancelEdit,
  onSaveEdit,
  onChangeEdit,
  onDelete,
  onAssign,
}: {
  title: string
  subtitle?: string
  cover?: ReactNode
  rows: Question[]
  demoBooks: DemoBook[]
  selected: Set<string>
  editing: Question | null
  onToggle: (id: string, checked: boolean) => void
  onSelectAll: (checked: boolean) => void
  onEdit: (question: Question) => void
  onCancelEdit: () => void
  onSaveEdit: () => void
  onChangeEdit: (question: Question) => void
  onDelete: (question: Question) => void
  onAssign: (question: Question, bookId: string) => void
}) {
  const allSelected = rows.length > 0 && rows.every((row) => selected.has(row.id))
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          {cover}
          <div>
            <h2 className="font-display text-3xl leading-tight">{title}</h2>
            {subtitle ? <p className="mt-1 text-sm text-ink/60">{subtitle}</p> : null}
            <p className="mt-1 text-sm text-ink/60">{rows.length} question{rows.length === 1 ? '' : 's'}</p>
          </div>
        </div>
        {rows.length > 0 ? (
          <label className="flex items-center gap-2 text-sm text-ink/70">
            <input type="checkbox" checked={allSelected} onChange={(event) => onSelectAll(event.target.checked)} />
            Select all
          </label>
        ) : null}
      </div>
      {rows.length === 0 ? (
        <p className="rounded-2xl border border-ink/10 bg-white p-4 text-sm text-ink/70">No demo questions here yet.</p>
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
                    onChange={(event) => onChangeEdit({ ...editing, question: event.target.value })}
                    className="h-11"
                    aria-label="Question text"
                  />
                  <Input
                    value={editing.answer}
                    onChange={(event) => onChangeEdit({ ...editing, answer: event.target.value })}
                    className="h-11"
                    aria-label="Answer text"
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={onSaveEdit}>Save</Button>
                    <Button variant="outline" onClick={onCancelEdit}>Cancel</Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={selected.has(question.id)}
                      onChange={(event) => onToggle(question.id, event.target.checked)}
                      aria-label={`Select question by ${question.authorName || 'unknown author'}`}
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink/50">
                          By {question.authorName || 'Unknown author'}
                        </p>
                        <Badge variant="secondary">{question.difficulty}</Badge>
                        <Badge variant="outline">{question.bookTitle}</Badge>
                      </div>
                      <p className="font-medium">{question.question}</p>
                      <p className="text-sm text-ink/70">{question.answer}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={demoActiveValue(question, demoBooks)}
                      onChange={(event) => onAssign(question, event.target.value)}
                      className="h-10 rounded-lg border border-input bg-transparent px-2 text-sm"
                      aria-label="Assign to demo book"
                    >
                      {!demoBooks.some((book) => book.id === question.bookId) && question.bookId !== 'general-trivia' ? (
                        <option value={question.bookId}>Keep current</option>
                      ) : null}
                      <option value="general-trivia">General trivia</option>
                      {demoBooks.map((book) => (
                        <option key={book.id} value={book.id}>{book.title}</option>
                      ))}
                    </select>
                    <Button variant="outline" onClick={() => onEdit(question)}>Edit</Button>
                    <Button variant="ghost" onClick={() => onDelete(question)}>Delete</Button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function TriviaSheetPanel({
  mode,
  books,
  uploading,
  onDownload,
  onUpload,
}: {
  mode: Mode
  books: TriviaSheetBook[]
  uploading: boolean
  onDownload: () => void
  onUpload: (file: File) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const isDemo = mode === 'demo'
  const isHistory = mode === 'history'
  const shelfColumn = mode === 'live' ? 'book' : 'topic'
  const heading = isDemo
    ? 'Upload a demo trivia spreadsheet'
    : isHistory
      ? 'Upload a history trivia spreadsheet'
      : 'Upload live tournament trivia'
  const shelfHint = isDemo
    ? ' (a demo shelf title, or General Trivia).'
    : isHistory
      ? ' (topic titles — new topics are created automatically from the CSV).'
      : ' (exact title from the live 22-book shelf).'
  const uploadLabel = isDemo ? 'Upload demo CSV' : isHistory ? 'Upload history CSV' : 'Upload live CSV'
  return (
    <section className="space-y-3 rounded-2xl border border-ink/10 bg-white p-4">
      <div>
        <h2 className="font-display text-3xl leading-tight">{heading}</h2>
        <p className="mt-1 text-sm text-ink/70">
          Download the CSV template, open it in Google Sheets (File → Import → Upload), fill in
          {' '}<code className="text-xs">question</code>, <code className="text-xs">answer</code>,
          {' '}<code className="text-xs">difficulty</code> (easy / regular/medium / difficult), and
          {' '}<code className="text-xs">{shelfColumn}</code>
          {shelfHint}
          {' '}Export as CSV and upload here. New rows are added only — nothing already in the bank is overwritten.
          {isHistory
            ? ' To replace a topic, delete its questions (or the whole topic) below, then upload the revised sheet.'
            : ''}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="h-11" onClick={onDownload}>
          Download Google Sheets template
        </Button>
        <Button
          type="button"
          className="h-11"
          disabled={uploading || (mode === 'live' && books.length === 0)}
          onClick={() => inputRef.current?.click()}
        >
          {uploading ? 'Uploading…' : uploadLabel}
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) onUpload(file)
          }}
        />
      </div>
      {mode === 'live' && books.length === 0 ? (
        <p className="text-sm text-ink/70">The live shelf is still loading, so live uploads are paused.</p>
      ) : null}
      {isHistory && books.length === 0 ? (
        <p className="text-sm text-ink/70">No topics yet — upload a CSV and topics will be created from the topic column.</p>
      ) : null}
    </section>
  )
}

function demoActiveValue(question: Question, demoBooks: DemoBook[]) {
  if (question.bookId === 'general-trivia') return 'general-trivia'
  if (demoBooks.some((book) => book.id === question.bookId)) return question.bookId
  return question.bookId
}
