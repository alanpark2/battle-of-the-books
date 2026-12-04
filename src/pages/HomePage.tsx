import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, FlaskConical, MonitorPlay, Swords, Users } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useQuery } from '../lib/hooks.ts'
import { useStudentSession } from '../lib/studentSession.tsx'
import { store } from '../lib/store.ts'
import type { Mode, Team } from '../types.ts'

export function HomePage() {
  const [mode, setMode] = useState<Mode>('demo')
  const [name, setName] = useState('')
  const [members, setMembers] = useState(['', ''])
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const teams = useQuery<Team>('teams', [{ field: 'mode', value: mode }])
  const student = useStudentSession()

  function updateMember(index: number, value: string) {
    setMembers((current) => current.map((member, memberIndex) => (memberIndex === index ? value : member)))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const roster = members.map((member) => member.trim()).filter(Boolean)
    if (!name.trim()) {
      setError('Give the team a name.')
      return
    }
    if (roster.length < 2 || roster.length > 10) {
      setError('A team needs between 2 and 10 readers.')
      return
    }
    if (!student.uid) {
      setError(student.error || 'This Chromebook is still connecting. Try again in a moment.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const existing = teams.data
      const seed = existing.reduce((max, team) => Math.max(max, team.seed), 0) + 1
      const team: Team = {
        id: crypto.randomUUID(),
        name: name.trim(),
        memberCount: roster.length,
        mode,
        bracketStatus: 'winners',
        wins: 0,
        losses: 0,
        seed,
        isChampion: false,
        createdByUid: student.uid,
      }
      await store.save('teams', team)
      await store.saveRoster(team.id, roster)
      setName('')
      setMembers(['', ''])
      setMessage(`${team.name} is registered for the ${mode} bracket.`)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Registration did not save.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-12">
      <section className="grid items-end gap-8 lg:grid-cols-[1.4fr_0.8fr]">
        <div>
          <p className="text-sm uppercase tracking-[0.22em] text-teal">Middle school show night</p>
          <h1 className="mt-3 max-w-3xl font-display text-5xl leading-none sm:text-7xl">
            Twenty-two books. One bracket. Buzzers up.
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-ink/75">
            Battle of the Books runs like a live game show: Eggspert buzzers in act one, Chromebook chaos in act two, and a wager that can swing the match. Losers fall into the Redemption Bracket and fight their way back.
          </p>
        </div>
        <div className="rounded-3xl bg-ink p-6 text-paper">
          <p className="font-display text-3xl text-gold">Tonight’s doors</p>
          <div className="mt-4 grid gap-2 text-sm">
            <Link className="rounded-2xl bg-white/10 px-4 py-3 hover:bg-white/15" to="/play">Join a live room from a Chromebook</Link>
            <Link className="rounded-2xl bg-white/10 px-4 py-3 hover:bg-white/15" to="/host">Open the host console</Link>
            <Link className="rounded-2xl bg-white/10 px-4 py-3 hover:bg-white/15" to="/display">Open the projector</Link>
          </div>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {[
          [Users, 'Register a team', 'Two to ten readers split the twenty-two books.', '#register'],
          [Swords, 'Join the live game', 'Enter the four-letter room code on /play.', '/play'],
          [BookOpen, 'Adult readers', 'Teachers and parents claim a book and stock it with 20 questions.', '/teachers'],
          [FlaskConical, 'Test trivia', 'Library club dummy questions stay in demo mode.', '/test-submit'],
        ].map(([Icon, title, copy, href]) => (
          <Link key={String(title)} to={String(href)} className="rounded-3xl border border-ink/10 bg-white p-5 hover:border-ink/30">
            <Icon className="size-5" aria-hidden />
            <h2 className="mt-4 font-display text-2xl">{title as string}</h2>
            <p className="mt-2 text-sm text-ink/70">{copy as string}</p>
          </Link>
        ))}
      </section>

      <section id="register" className="grid gap-8 lg:grid-cols-[1fr_0.8fr]">
        <form onSubmit={(event) => void submit(event)} className="space-y-4 rounded-3xl border border-ink/10 bg-white p-6">
          <h2 className="font-display text-4xl">Register a team</h2>
          <div className="flex gap-2">
            {(['demo', 'live'] as const).map((value) => (
              <Button key={value} type="button" variant={mode === value ? 'default' : 'outline'} onClick={() => setMode(value)}>
                {value === 'demo' ? 'Demo mode' : 'Live tournament'}
              </Button>
            ))}
          </div>
          <div className="space-y-2">
            <Label htmlFor="team-name">Team name</Label>
            <Input id="team-name" value={name} onChange={(event) => setName(event.target.value)} className="h-11" placeholder="The Page Turners" />
          </div>
          <div className="space-y-2">
            <Label>Readers ({members.length})</Label>
            {members.map((member, index) => (
              <Input
                key={index}
                value={member}
                onChange={(event) => updateMember(index, event.target.value)}
                className="h-11"
                placeholder={`Reader ${index + 1}`}
                aria-label={`Reader ${index + 1}`}
              />
            ))}
            <div className="flex gap-2">
              <Button type="button" variant="outline" disabled={members.length >= 10} onClick={() => setMembers((current) => [...current, ''])}>
                Add a reader
              </Button>
              <Button type="button" variant="outline" disabled={members.length <= 2} onClick={() => setMembers((current) => current.slice(0, -1))}>
                Remove last
              </Button>
            </div>
          </div>
          {error ? <p className="text-sm text-coral">{error}</p> : null}
          {message ? <p className="text-sm text-teal">{message}</p> : null}
          <Button type="submit" className="h-11" disabled={saving}>{saving ? 'Saving…' : 'Save team'}</Button>
        </form>
        <aside className="space-y-3">
          <h2 className="font-display text-3xl">{mode === 'demo' ? 'Demo roster' : 'Live roster'}</h2>
          {teams.loading ? <p>Loading teams…</p> : null}
          {!teams.loading && teams.data.length === 0 ? <p className="text-sm text-ink/70">No teams in this mode yet.</p> : null}
          <ul className="space-y-2">
            {teams.data
              .slice()
              .sort((a, b) => a.seed - b.seed)
              .map((team) => (
                <li key={team.id} className="rounded-2xl border border-ink/10 bg-white px-4 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-semibold">{team.name}</p>
                    <Badge variant="secondary">{team.memberCount || 0} readers</Badge>
                  </div>
                </li>
              ))}
          </ul>
        </aside>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        {[
          ['Act 1', 'Buzzer brawl', 'Six to eight questions on the projector. Physical Eggspert buzzers. The host awards the point or the steal.'],
          ['Act 2', 'Chaos round', 'A wheel picks Book Relay, Boss Rush, or Plot Twist. Chromebooks tap short choices, and team size never decides the match.'],
          ['Act 3', 'Boss round', 'Three double-point questions, then a secret wager. The team types one answer and the host judges it.'],
        ].map(([act, title, copy]) => (
          <article key={act} className="rounded-3xl bg-paper-2 p-5">
            <p className="text-xs uppercase tracking-[0.18em] text-teal">{act}</p>
            <h3 className="mt-2 font-display text-3xl">{title}</h3>
            <p className="mt-2 text-sm text-ink/75">{copy}</p>
          </article>
        ))}
      </section>
      <p className="flex items-center gap-2 text-sm text-ink/60">
        <MonitorPlay className="size-4" aria-hidden /> Put /display on the gym projector and /host on the judge’s laptop before doors open.
      </p>
    </div>
  )
}
