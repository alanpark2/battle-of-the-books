import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { getAuth, onAuthStateChanged, signInAnonymously } from 'firebase/auth'
import { firebaseApp, firebaseConfigured } from './store.ts'

function localUid() {
  const key = 'botb-local-uid'
  const existing = sessionStorage.getItem(key)
  if (existing) return existing
  const id = crypto.randomUUID()
  sessionStorage.setItem(key, id)
  return id
}

interface StudentSessionValue {
  ready: boolean
  uid: string | null
  error: string | null
  token: () => Promise<string | null>
}

const StudentContext = createContext<StudentSessionValue>({
  ready: true,
  uid: null,
  error: null,
  token: async () => null,
})

export function StudentSessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(!firebaseConfigured)
  const [uid, setUid] = useState<string | null>(firebaseConfigured ? null : localUid())
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!firebaseConfigured || !firebaseApp) return
    const auth = getAuth(firebaseApp)
    let cancelled = false
    const unsub = onAuthStateChanged(auth, (user) => {
      if (cancelled) return
      if (user) {
        setUid(user.uid)
        setError(null)
        setReady(true)
        return
      }
      signInAnonymously(auth).catch((reason: unknown) => {
        if (cancelled) return
        setError(reason instanceof Error ? reason.message : 'This Chromebook could not connect.')
        setReady(true)
      })
    })
    return () => {
      cancelled = true
      unsub()
    }
  }, [])

  return (
    <StudentContext.Provider
      value={{
        ready,
        uid,
        error,
        async token() {
          if (!firebaseApp) return null
          const user = getAuth(firebaseApp).currentUser
          if (!user) return null
          return user.getIdToken()
        },
      }}
    >
      {children}
    </StudentContext.Provider>
  )
}

export function useStudentSession() {
  return useContext(StudentContext)
}
