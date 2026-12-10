import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, FlaskConical, MonitorPlay, Swords, Users } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '../lib/auth.tsx'
import { useQuery } from '../lib/hooks.ts'
import { canOpenProgramSettings } from '../lib/programSettings.ts'
import { useStudentSession } from '../lib/studentSession.tsx'
import { firebaseConfigured, store } from '../lib/store.ts'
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
  const auth = useAuth()
  const showTestTrivia = auth.ready && canOpenProgramSettings(auth.user?.email, firebaseConfigured)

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
    if (mode === 'history') {
      // History teams are host-generated; allow a named team with any roster size, including empty.
    } else if (roster.length < 2 || roster.length > 10) {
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
        memberCount: mode === 'history' ? Math.max(roster.length, 100) : roster.length,
        mode,
        bracketStatus: 'winners',
        wins: 0,
        losses: 0,
        seed,
        isChampion: false,
        createdByUid: student.uid,
      }
      await store.save('teams', team)
      if (mode !== 'history' || roster.length >= 2) await store.saveRoster(team.id, roster)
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
      <section className={`grid gap-4 md:grid-cols-2 ${showTestTrivia ? 'xl:grid-cols-4' : 'xl:grid-cols-3'}`}>
        {([
          [Users, 'Register a team', 'Two to ten readers split the twenty-two books.', '#register'],
          [Swords, 'Join the live game', 'Enter the four-letter room code from a Chromebook.', '/play'],
          [BookOpen, 'Adult readers', 'Teachers and parents claim a book and stock it with 20 questions.', '/teachers'],
          ...(showTestTrivia
            ? [[FlaskConical, 'Test trivia', 'Admin settings, shelves, and the Demo/History question bank.', '/test-trivia'] as const]
            : []),
        ] as const).map(([Icon, title, copy, href]) => (
          <Link key={String(title)} to={String(href)} className="border border-black/10 border-l-4 border-l-[#56007f] bg-white p-5 hover:bg-[#f7f2fa]">
            <Icon className="size-5 text-[#56007f]" aria-hidden />
            <h2 className="mt-4 font-display text-2xl uppercase">{title}</h2>
            <p className="mt-2 text-sm text-ink/70">{copy}</p>
          </Link>
        ))}
      </section>

      <section id="register" className="grid min-w-0 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">
        <form onSubmit={(event) => void submit(event)} className="min-w-0 space-y-4 rounded-3xl border border-ink/10 bg-white p-6">
          <h2 className="font-display text-4xl uppercase">Register a team</h2>
          <div className="flex flex-wrap gap-2">
            {([
              ['demo', 'Demo mode'],
              ['history', 'History mode'],
              ['live', 'Live tournament'],
            ] as const).map(([value, label]) => (
              <Button key={value} type="button" variant={mode === value ? 'default' : 'outline'} onClick={() => setMode(value)}>
                {label}
              </Button>
            ))}
          </div>
          {mode === 'history' ? (
            <p className="rounded-2xl bg-[#f3e6fb] px-3 py-2 text-sm text-ink/80">
              History teams are usually created by the host as Team A / Team B / … with no name list. Students join at{' '}
              <Link className="underline underline-offset-2" to="/play">/play</Link> with the room code and pick a side. Team size is uncapped.
            </p>
          ) : null}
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
            <div className="flex flex-wrap gap-2">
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
        <aside className="min-w-0 space-y-3">
          <h2 className="font-display text-3xl uppercase">
            {mode === 'demo' ? 'Demo roster' : mode === 'history' ? 'History roster' : 'Live roster'}
          </h2>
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
          <article key={act} className="border border-black/10 border-l-4 border-l-[#56007f] bg-[#f4f4f4] p-5">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#56007f]">{act}</p>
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
