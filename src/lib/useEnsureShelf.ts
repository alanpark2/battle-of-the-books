import { useEffect, useState } from 'react'
import type { Book } from '../types.ts'
import { BOOKS } from './books.ts'
import { canOpenProgramSettings, ensureBookShelf } from './programSettings.ts'
import { firebaseConfigured, store } from './store.ts'

function message(reason: unknown) {
  return reason instanceof Error ? reason.message : 'The book list did not save.'
}

export function useEnsureShelf(teacherId: string | null, email: string | null) {
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!teacherId) return
    let cancelled = false
    setWorking(true)
    setError(null)
    void (async () => {
      let clientError: string | null = null
      try {
        await store.seedLibrary()
      } catch (reason) {
        clientError = message(reason)
      }
      try {
        const existing = await store.list<Book>('books')
        const owner = canOpenProgramSettings(email, firebaseConfigured)
        if (existing.length < BOOKS.length && owner) await ensureBookShelf(BOOKS)
        else if (existing.length === 0 && !cancelled) setError(clientError ?? 'The book list has not been created yet.')
      } catch (reason) {
        if (!cancelled) setError(message(reason))
      } finally {
        if (!cancelled) setWorking(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [teacherId, email])

  return { working, error }
}
