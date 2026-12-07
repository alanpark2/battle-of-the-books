import { useEffect, useState } from 'react'
import { store } from './store.ts'
import type { Filter } from '../types.ts'

export function useStoreReady() {
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    store.ready
      .then(() => {
        if (!cancelled) setReady(true)
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : 'The library database did not open.')
      })
    return () => {
      cancelled = true
    }
  }, [])
  return { ready, error }
}

export function useDoc<T extends { id: string }>(collection: string, id: string | null) {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(Boolean(id))
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!id) {
      setData(null)
      setLoading(false)
      setError(null)
      return
    }
    setLoading(true)
    setError(null)
    return store.subscribeDoc<T>(
      collection,
      id,
      (doc) => {
        setData(doc)
        setLoading(false)
        setError(null)
      },
      (message) => {
        setData(null)
        setLoading(false)
        setError(message)
      },
    )
  }, [collection, id])
  return { data, loading, error }
}

export function useQuery<T extends { id: string }>(collection: string, filters: Filter[]) {
  const key = JSON.stringify(filters)
  const [state, setState] = useState<{ key: string; data: T[]; loading: boolean; error: string | null }>({
    key,
    data: [],
    loading: true,
    error: null,
  })
  if (state.key !== key) setState({ key, data: [], loading: true, error: null })
  useEffect(() => {
    const parsed = JSON.parse(key) as Filter[]
    return store.subscribeQuery<T>(
      collection,
      parsed,
      (docs) => {
        setState({ key, data: docs, loading: false, error: null })
      },
      (message) => {
        setState({ key, data: [], loading: false, error: message })
      },
    )
  }, [collection, key])
  return { data: state.data, loading: state.loading, error: state.error }
}

export function useCountdown(endsAt: number | null) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!endsAt) return
    const id = window.setInterval(() => setNow(Date.now()), 200)
    return () => window.clearInterval(id)
  }, [endsAt])
  if (!endsAt) return null
  return Math.max(0, endsAt - now)
}
