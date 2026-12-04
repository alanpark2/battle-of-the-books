import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { store } from '../lib/store.ts'

export function OptOutPage() {
  const [params] = useSearchParams()
  const token = params.get('t')
  const [state, setState] = useState<'working' | 'ok' | 'missing' | 'error'>('working')
  const [detail, setDetail] = useState<string | null>(null)

  useEffect(() => {
    if (!token) {
      setState('missing')
      return
    }
    let cancelled = false
    store
      .optOutByToken(token)
      .then((result) => {
        if (!cancelled) setState(result === 'ok' ? 'ok' : 'missing')
      })
      .catch((reason: unknown) => {
        if (cancelled) return
        setState('error')
        setDetail(reason instanceof Error ? reason.message : 'Could not update the reminder setting.')
      })
    return () => {
      cancelled = true
    }
  }, [token])

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="font-display text-5xl">Weekly texts</h1>
      {state === 'working' ? <p>Updating your reminder preference…</p> : null}
      {state === 'ok' ? (
        <p className="text-lg">You’re unsubscribed. Weekly Battle of the Books texts will stop. You can turn them back on from the adult reader page anytime.</p>
      ) : null}
      {state === 'missing' ? <p>That opt-out link doesn’t match an adult reader. It may have been typed wrong.</p> : null}
      {state === 'error' ? <p className="text-coral">{detail}</p> : null}
      <Link to="/teachers" className="inline-block text-sm underline-offset-4 hover:underline">Back to adult readers</Link>
    </div>
  )
}
