import type { ReactNode } from 'react'
import { BookOpen, MonitorPlay, Swords } from 'lucide-react'
import { Link, NavLink } from 'react-router-dom'
import { firebaseConfigured } from '../lib/store.ts'

const links = [
  ['/', 'Lobby'],
  ['/play', 'Join game'],
  ['/teachers', 'Adult readers'],
  ['/test-submit', 'Test trivia'],
]

export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="border-b border-ink/10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <Link to="/" className="flex items-center gap-2 font-display text-xl">
            <BookOpen className="size-5" aria-hidden />
            Battle of the Books
          </Link>
          <nav className="flex flex-wrap gap-1 text-sm">
            {links.map(([href, label]) => (
              <NavLink
                key={href}
                to={href}
                end={href === '/'}
                className={({ isActive }) =>
                  `rounded-full px-3 py-1.5 ${isActive ? 'bg-ink text-paper' : 'hover:bg-ink/5'}`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-8 text-sm text-ink/70">
        <p>{firebaseConfigured ? 'Connected to Cloud Firestore.' : 'Demo database on this browser. Open host, display, and play as tabs on this device.'}</p>
        <div className="flex gap-3">
          <Link to="/host" className="inline-flex items-center gap-1 underline-offset-4 hover:underline">
            <Swords className="size-4" aria-hidden /> Host
          </Link>
          <Link to="/display" className="inline-flex items-center gap-1 underline-offset-4 hover:underline">
            <MonitorPlay className="size-4" aria-hidden /> Projector
          </Link>
        </div>
      </footer>
    </div>
  )
}
