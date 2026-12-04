import { useState, type FormEvent, type ReactNode } from 'react'
import { getAuth } from 'firebase/auth'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { parseAdultApproval, type AdultApproval } from '../lib/adultApproval.ts'
import { useAuth, type SessionUser } from '../lib/auth.tsx'
import { firebaseApp, firebaseConfigured, store } from '../lib/store.ts'
import type { AdultRole, Teacher } from '../types.ts'

function suggestedName(user: SessionUser) {
  const name = user.name.trim()
  const generic = name.toLowerCase() === 'adult reader' || name.toLowerCase() === 'practice reader'
  if (!name || name === user.email || generic) return ''
  return name
}

export function TeacherGate({ children }: { children: ReactNode }) {
  const auth = useAuth()
  const [error, setError] = useState<string | null>(null)

  if (!auth.ready || (auth.user && !auth.teacherLoaded)) {
    return <p className="text-sm text-ink/70">Checking the sign-in sheet…</p>
  }
  if (!auth.user) {
    return (
      <div className="max-w-md space-y-4 rounded-3xl border border-ink/10 bg-white p-6">
        <h2 className="font-display text-3xl">Adult reader sign-in</h2>
        {firebaseConfigured ? (
          <>
            <p className="text-sm text-ink/75">
              Teachers and parents at Box Elder Middle School sign in with Google. The first time, you’ll give your name, say whether you teach at BEMS or have a child there, and agree to keep the book titles private until the end of January — including from your own children.
            </p>
            <Button className="h-11" onClick={() => void auth.signInGoogle().catch((reason) => setError(reason.message))}>
              Continue with Google
            </Button>
          </>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-ink/75">
              This browser keeps a practice adult reader on this device. The first time, you’ll give your name, say whether you teach at Box Elder Middle School or have a child there, and agree to keep the book titles private until the end of January.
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
    return <AdultConfirm user={auth.user} onSignOut={() => void auth.signOutUser()} />
  }
  return <>{children}</>
}

function AdultConfirm({ user, onSignOut }: { user: SessionUser; onSignOut: () => void }) {
  const [name, setName] = useState(() => suggestedName(user))
  const [role, setRole] = useState<AdultRole | ''>('')
  const [pledge, setPledge] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    const parsed = parseAdultApproval({ name, role, pledgeAccepted: pledge })
    if ('error' in parsed) {
      setError(parsed.error)
      return
    }
    setSaving(true)
    setError(null)
    try {
      if (store.kind !== 'firebase') {
        await savePracticeReader(user, parsed)
      } else {
        await saveApprovedReader(parsed)
      }
      setDone(true)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save this confirmation.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <p className="text-sm text-ink/70">Confirm who you are to open the book list.</p>
      <Dialog open onOpenChange={() => undefined}>
        <DialogContent
          showCloseButton={false}
          className="max-h-[calc(100dvh-2rem)] overflow-y-auto bg-white text-ink sm:max-w-lg"
          onEscapeKeyDown={(event) => event.preventDefault()}
          onPointerDownOutside={(event) => event.preventDefault()}
          onInteractOutside={(event) => event.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle className="font-display text-3xl">Before you see the books</DialogTitle>
            <DialogDescription className="text-sm text-ink/75">
              {firebaseConfigured
                ? 'You only do this once. Next time, this Google account opens the book sign-up board.'
                : 'You only do this once on this device. Next time, the practice reader opens the book sign-up board.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => void submit(event)} className="space-y-4">
            <p className="text-sm text-ink/75">
              {user.email ? `Signed in as ${user.email}.` : 'Signed in with Google.'}
            </p>
            <div className="space-y-2">
              <Label htmlFor="adult-name">Your name</Label>
              <Input
                id="adult-name"
                value={name}
                autoComplete="name"
                className="h-11"
                maxLength={80}
                onChange={(event) => {
                  setName(event.target.value)
                  if (error) setError(null)
                }}
              />
            </div>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Which one describes you?</legend>
              <RoleChoice
                value="teacher"
                selected={role === 'teacher'}
                onSelect={() => {
                  setRole('teacher')
                  if (error) setError(null)
                }}
              >
                I am a teacher at Box Elder Middle School (BEMS).
              </RoleChoice>
              <RoleChoice
                value="parent"
                selected={role === 'parent'}
                onSelect={() => {
                  setRole('parent')
                  if (error) setError(null)
                }}
              >
                I am a parent of a child at Box Elder Middle School (BEMS).
              </RoleChoice>
            </fieldset>
            <p className="text-sm text-ink/75">
              The book titles stay private until the end of January. Do not share them with any students, even your own children.
            </p>
            <label className="flex items-start gap-3 rounded-2xl border border-ink/10 p-3 text-sm leading-6">
              <input
                type="checkbox"
                className="mt-1 size-4 shrink-0 accent-[#56007f]"
                checked={pledge}
                onChange={(event) => {
                  setPledge(event.target.checked)
                  if (error) setError(null)
                }}
              />
              <span>I agree. I will not share the book titles with any students, including my own children.</span>
            </label>
            {error ? <p role="alert" className="text-sm text-coral">{error}</p> : null}
            {done ? (
              <p role="status" className="text-sm text-ink/70">Opening the book list…</p>
            ) : (
              <Button type="submit" className="h-11 w-full" disabled={saving}>
                {saving ? 'Saving…' : 'Continue to the book list'}
              </Button>
            )}
            <button type="button" className="text-sm underline-offset-4 hover:underline" onClick={onSignOut}>
              Use a different account
            </button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}

function RoleChoice({
  value,
  selected,
  onSelect,
  children,
}: {
  value: AdultRole
  selected: boolean
  onSelect: () => void
  children: ReactNode
}) {
  return (
    <label className={`flex items-start gap-3 rounded-2xl border p-3 text-sm leading-6 ${selected ? 'border-[#56007f] bg-[#56007f]/5' : 'border-ink/10'}`}>
      <input type="radio" name="bems-role" value={value} checked={selected} onChange={onSelect} className="mt-1 size-4 shrink-0 accent-[#56007f]" />
      <span>{children}</span>
    </label>
  )
}

async function savePracticeReader(user: SessionUser, approval: AdultApproval) {
  const record: Teacher = {
    id: user.uid,
    name: approval.name,
    email: user.email,
    phone: '',
    reminderDay: null,
    smsOptIn: false,
    optOutToken: crypto.randomUUID().replace(/-/g, ''),
    claimedBookIds: [],
    role: approval.role,
    pledgeAccepted: true,
    pledgeAcceptedAt: Date.now(),
  }
  await store.save('approvedTeachers', record)
}

async function saveApprovedReader(approval: AdultApproval) {
  if (!firebaseApp) throw new Error('Adult reader approval needs the server.')
  const token = await getAuth(firebaseApp).currentUser?.getIdToken()
  if (!token) throw new Error('Sign in again, then submit the form.')
  const response = await fetch('/.netlify/functions/verify-teacher', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      name: approval.name,
      role: approval.role,
      pledgeAccepted: true,
    }),
  })
  const body = (await response.json().catch(() => ({}))) as { error?: string }
  if (!response.ok) throw new Error(body.error || 'Could not save this confirmation.')
}
