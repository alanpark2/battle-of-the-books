import { useState, type FormEvent, type ReactNode } from 'react'
import { getAuth } from 'firebase/auth'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '../lib/auth.tsx'
import { firebaseApp, firebaseConfigured } from '../lib/store.ts'

export function TeacherGate({ children }: { children: ReactNode }) {
  const auth = useAuth()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  if (!auth.ready) return <p className="text-sm text-ink/70">Checking the sign-in sheet…</p>
  if (!auth.user) {
    return (
      <div className="max-w-md space-y-4 rounded-3xl border border-ink/10 bg-white p-6">
        <h2 className="font-display text-3xl">Adult reader sign-in</h2>
        {firebaseConfigured ? (
          <>
            <p className="text-sm text-ink/75">
              Teachers and parents sign in with Google, then enter the access code. The code is checked on the server.
            </p>
            <Button className="h-11" onClick={() => void auth.signInGoogle().catch((reason) => setError(reason.message))}>
              Continue with Google
            </Button>
          </>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-ink/75">
              This browser keeps a practice adult reader on this device. There is no access code in the practice portal.
            </p>
            <Button className="h-11" onClick={auth.signInDemo}>
              Enter as a practice reader
            </Button>
          </div>
        )}
        {error ? <p className="text-sm text-coral">{error}</p> : null}
      </div>
    )
  }
  if (!auth.teacher) {
    if (!firebaseConfigured) return <p className="text-sm text-ink/70">Opening the practice portal…</p>
    async function submit(event: FormEvent) {
      event.preventDefault()
      if (!auth.user) return
      setSaving(true)
      setError(null)
      try {
        if (!firebaseApp) throw new Error('Adult reader approval needs the server.')
        const token = await getAuth(firebaseApp).currentUser?.getIdToken()
        if (!token) throw new Error('Sign in again, then enter the access code.')
        const response = await fetch('/.netlify/functions/verify-teacher', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ accessCode: code.trim() }),
        })
        const body = (await response.json().catch(() => ({}))) as { error?: string }
        if (!response.ok) throw new Error(body.error || 'That access code does not match.')
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'Could not approve this adult reader account.')
      } finally {
        setSaving(false)
      }
    }
    return (
      <form onSubmit={(event) => void submit(event)} className="max-w-md space-y-4 rounded-3xl border border-ink/10 bg-white p-6">
        <h2 className="font-display text-3xl">One-time access code</h2>
        <p className="text-sm text-ink/75">Signed in as {auth.user.email || auth.user.name}. The code is checked on the server. After that, this Google account stays approved.</p>
        <div className="space-y-2">
          <Label htmlFor="access-code">Adult reader access code</Label>
          <Input id="access-code" value={code} onChange={(event) => setCode(event.target.value)} className="h-11" autoComplete="off" />
        </div>
        {error ? <p className="text-sm text-coral">{error}</p> : null}
        <Button type="submit" className="h-11" disabled={saving}>
          {saving ? 'Saving…' : 'Unlock adult readers'}
        </Button>
        <button type="button" className="text-sm underline-offset-4 hover:underline" onClick={() => void auth.signOutUser()}>
          Use a different Google account
        </button>
      </form>
    )
  }
  return <>{children}</>
}
