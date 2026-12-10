import { NavLink } from 'react-router-dom'

const links = [
  ['/test-trivia', 'Overview', true],
  ['/test-trivia/settings', 'Settings', false],
  ['/test-trivia/question-bank', 'Question bank', false],
] as const

export function TestTriviaNav() {
  return (
    <nav className="flex flex-wrap gap-2" aria-label="Test trivia">
      {links.map(([href, label, end]) => (
        <NavLink
          key={href}
          to={href}
          end={end}
          className={({ isActive }) =>
            `rounded-full border px-3 py-1.5 text-sm font-semibold ${
              isActive ? 'border-[#56007f] bg-[#56007f] text-white' : 'border-ink/15 bg-white text-ink hover:bg-[#f7f2fa]'
            }`
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  )
}
