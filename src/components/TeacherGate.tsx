import { useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '../lib/auth.tsx'
import { makeToken } from '../lib/phone.ts'
import { firebaseConfigured, store, teacherAccessCode } from '../lib/store.ts'
import type { Teacher } from '../types.ts'

export function TeacherGate({ children }: { children: ReactNode }) {
  const auth = useAuth()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  if (!auth.ready) return <p className="text-sm text-ink/70">Checking the sign-in sheet…</p>
  if (!auth.user) {
    return (
      <div className="max-w-md space-y-4 rounded-3xl border border-ink/10 bg-white p-6">
        <h2 className="font-display text-3xl">Teacher sign-in</h2>
        <p className="text-sm text-ink/75">
          Google sign-in keeps the live question bank tied to a real teacher. The access code after that is the library’s lock on the door.
        </p>
        {firebaseConfigured ? (
          <Button className="h-11" onClick={() => void auth.signInGoogle().catch((reason) => setError(reason.message))}>
            Continue with Google
          </Button>
        ) : (
          <div className="space-y-3">
            <p className="rounded-2xl bg-gold/30 px-3 py-2 text-sm">
              Firebase isn’t configured, so this browser is using a demo teacher. The practice access code is <strong>{teacherAccessCode}</strong>.
            </p>
            <Button className="h-11" onClick={auth.signInDemo}>
              Enter as demo teacher
            </Button>
          </div>
        )}
        {error ? <p className="text-sm text-coral">{error}</p> : null}
      </div>
    )
  }
  if (!auth.teacher) {
    async function submit(event: FormEvent) {
      event.preventDefault()
      if (!auth.user) return
      if (code.trim() !== teacherAccessCode) {
        setError('That access code does not match the one set for this school.')
        return
      }
      setSaving(true)
      setError(null)
      const teacher: Teacher = {
        id: auth.user.uid,
        name: auth.user.name,
        email: auth.user.email,
        phone: '',
        reminderDay: null,
        smsOptIn: false,
        optOutToken: makeToken(),
        claimedBookIds: [],
      }
      try {
        await store.save('approvedTeachers', teacher)
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'Could not save the teacher record.')
      } finally {
        setSaving(false)
      }
    }
    return (
      <form onSubmit={(event) => void submit(event)} className="max-w-md space-y-4 rounded-3xl border border-ink/10 bg-white p-6">
        <h2 className="font-display text-3xl">One-time access code</h2>
        <p className="text-sm text-ink/75">Signed in as {auth.user.name}. Enter the teacher code once. After this, your account stays approved.</p>
        {!firebaseConfigured ? <p className="text-sm">Demo code: {teacherAccessCode}</p> : null}
        <div className="space-y-2">
          <Label htmlFor="access-code">Teacher access code</Label>
          <Input id="access-code" value={code} onChange={(event) => setCode(event.target.value)} className="h-11" autoComplete="off" />
        </div>
        {error ? <p className="text-sm text-coral">{error}</p> : null}
        <Button type="submit" className="h-11" disabled={saving}>
          {saving ? 'Saving…' : 'Unlock the teacher portal'}
        </Button>
      </form>
    )
  }
  return <>{children}</>
}
