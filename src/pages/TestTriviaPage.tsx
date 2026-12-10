import { Link } from 'react-router-dom'
import { BookMarked, Library, Settings2 } from 'lucide-react'
import { TeacherGate } from '../components/TeacherGate.tsx'
import { useAuth } from '../lib/auth.tsx'
import { canOpenProgramSettings } from '../lib/programSettings.ts'
import { firebaseConfigured } from '../lib/store.ts'
import { TestTriviaNav } from '../components/TestTriviaNav.tsx'

export function TestTriviaPage() {
  return (
    <TeacherGate>
      <Hub />
    </TeacherGate>
  )
}

function Hub() {
  const auth = useAuth()
  if (!auth.user) return null
  if (!canOpenProgramSettings(auth.user.email, firebaseConfigured)) {
    return (
      <div className="max-w-xl space-y-3">
        <h1 className="font-display text-4xl">Test trivia is for the program owner</h1>
        <p className="text-ink/75">
          Settings, the question bank, and practice shelves stay on the admin account. Adult readers claim live books under{' '}
          <Link className="underline-offset-4 hover:underline" to="/teachers">Adult readers</Link>.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm uppercase tracking-[0.18em] text-teal">Program owner</p>
        <h1 className="font-display text-5xl">Test trivia</h1>
        <p className="mt-3 max-w-2xl text-lg text-ink/75">
          Admin tools for Demo and History shelves, CSV question banks, and the adult-reader roster. Live tournament claims stay on Adult readers.
        </p>
      </div>

      <TestTriviaNav />

      <div className="grid gap-4 md:grid-cols-2">
        <Link
          to="/test-trivia/settings"
          className="rounded-3xl border border-ink/10 border-l-4 border-l-[#56007f] bg-white p-5 hover:bg-[#f7f2fa]"
        >
          <Settings2 className="size-5 text-[#56007f]" aria-hidden />
          <h2 className="mt-4 font-display text-2xl">Settings</h2>
          <p className="mt-2 text-sm text-ink/70">
            Adult roster, live book titles/covers, Demo topics, and History topics.
          </p>
        </Link>
        <Link
          to="/test-trivia/question-bank"
          className="rounded-3xl border border-ink/10 border-l-4 border-l-[#56007f] bg-white p-5 hover:bg-[#f7f2fa]"
        >
          <Library className="size-5 text-[#56007f]" aria-hidden />
          <h2 className="mt-4 font-display text-2xl">Question bank</h2>
          <p className="mt-2 text-sm text-ink/70">
            Upload or paste Demo and History questions, edit rows, and clear topics before a revised CSV.
          </p>
        </Link>
      </div>

      <section className="rounded-3xl border border-ink/10 bg-white p-5">
        <div className="flex items-start gap-3">
          <BookMarked className="mt-1 size-5 shrink-0 text-[#56007f]" aria-hidden />
          <div>
            <h2 className="font-display text-2xl">Demo questions</h2>
            <p className="mt-2 text-sm text-ink/70">
              Add practice questions from the Question bank Demo tab (CSV template or paste). The old public one-at-a-time submit form is gone so everything lives in one place.
            </p>
            <Link className="mt-3 inline-block text-sm font-semibold underline-offset-4 hover:underline" to="/test-trivia/question-bank">
              Open the Demo question bank
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
