import type { ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth.tsx'
import { canOpenProgramSettings } from '../lib/programSettings.ts'
import { firebaseConfigured } from '../lib/store.ts'

export function Shell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const auth = useAuth()
  const isAdmin = auth.ready && canOpenProgramSettings(auth.user?.email, firebaseConfigured)
  const adultPage = pathname === '/teachers' || pathname.startsWith('/teachers/')
  const testTriviaPage = pathname === '/test-trivia' || pathname.startsWith('/test-trivia/')
  // Adult readers keep a quiet header for non-admins. Test trivia is admin-only and always shows nav for the owner.
  const showMenu = testTriviaPage ? isAdmin : !adultPage || isAdmin
  const links: Array<[string, string]> = [
    ['/', 'Lobby'],
    ['/play', 'Join game'],
    ['/teachers', 'Adult readers'],
  ]
  if (isAdmin) links.push(['/test-trivia', 'Test trivia'])

  const brand = (
    <>
      <img src="/crossed-swords.gif" alt="" width={638} height={321} className="h-16 w-auto shrink-0 sm:h-24" />
      <span className="min-w-0">
        <span className="block text-lg font-black leading-tight text-[#56007f] sm:text-2xl">Box Elder Middle School</span>
        <span className="block text-xs font-bold leading-snug sm:text-sm">Empowering All Students to Succeed</span>
        <span className="mt-0.5 block text-[11px] font-black uppercase tracking-[0.14em] text-[#56007f] sm:hidden">Battle of the Books</span>
      </span>
    </>
  )
  return (
    <div className="min-h-screen bg-white text-ink">
      <header>
        {showMenu ? (
          <div className="bg-[#56007f] text-white">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-end gap-x-4 gap-y-1 px-4 py-2 text-xs font-semibold uppercase tracking-[0.08em] sm:text-sm">
              <a className="hover:underline" href="https://www.bems.besd.net/">School site</a>
              <Link className="hover:underline" to="/host">Host</Link>
              <Link className="hover:underline" to="/display">Projector</Link>
            </div>
          </div>
        ) : null}
        <div className="border-b border-black/10 bg-white">
          <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:py-4">
            {showMenu ? (
              <Link to="/" className="flex min-w-0 items-center gap-3">{brand}</Link>
            ) : (
              <div className="flex min-w-0 items-center gap-3">{brand}</div>
            )}
            <p className="ml-auto hidden shrink-0 text-sm font-black uppercase tracking-[0.16em] text-[#56007f] sm:block">Battle of the Books</p>
          </div>
        </div>
        {showMenu ? (
          <nav className="bg-[#56007f] text-white">
            <div className="mx-auto grid max-w-6xl grid-cols-2 text-sm font-bold uppercase tracking-[0.08em] sm:flex sm:gap-x-1 sm:px-2 sm:tracking-[0.12em]">
              {links.map(([href, label]) => (
                <NavLink
                  key={href}
                  to={href}
                  end={href === '/'}
                  className={({ isActive }) =>
                    `px-2 py-3 hover:bg-white/10 sm:px-3 ${isActive || (href === '/test-trivia' && testTriviaPage) ? 'underline decoration-2 underline-offset-8' : ''}`
                  }
                >
                  {label}
                </NavLink>
              ))}
            </div>
          </nav>
        ) : null}
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
      <footer className="border-t border-black/10">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 sm:grid-cols-2">
          <div>
            <h2 className="text-2xl font-black uppercase">Find us</h2>
            <p className="mt-3 text-sm leading-6">
              Box Elder Middle School<br />
              18 S. 500 E.<br />
              Brigham City, UT 84302<br />
              P: (435) 734-4880<br />
              F: (435) 734-4885
            </p>
          </div>
          <p className="text-sm text-ink/70 sm:text-right">
            {firebaseConfigured ? 'Connected to Cloud Firestore.' : 'Practice database on this browser.'}
          </p>
        </div>
      </footer>
    </div>
  )
}
