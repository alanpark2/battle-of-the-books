import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth'
import { store, firebaseApp, firebaseConfigured } from './store.ts'
import type { Teacher } from '../types.ts'

export interface SessionUser {
  uid: string
  name: string
  email: string
}

interface AuthValue {
  ready: boolean
  user: SessionUser | null
  teacher: Teacher | null
  configured: boolean
  signInGoogle: () => Promise<void>
  signInDemo: () => void
  signOutUser: () => Promise<void>
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [user, setUser] = useState<SessionUser | null>(null)
  const [teacher, setTeacher] = useState<Teacher | null>(null)

  useEffect(() => {
    if (!firebaseConfigured || !firebaseApp) {
      const raw = sessionStorage.getItem('botb-demo-user')
      if (raw) setUser(JSON.parse(raw) as SessionUser)
      setReady(true)
      return
    }
    const auth = getAuth(firebaseApp)
    return onAuthStateChanged(auth, (next) => {
      const googleUser = next && !next.isAnonymous ? next : null
      setUser(
        googleUser
          ? {
              uid: googleUser.uid,
              name: googleUser.displayName || googleUser.email || 'Adult reader',
              email: googleUser.email || '',
            }
          : null,
      )
      setReady(true)
    })
  }, [])

  useEffect(() => {
    if (!user) {
      setTeacher(null)
      return
    }
    return store.subscribeDoc<Teacher>('approvedTeachers', user.uid, setTeacher)
  }, [user])

  const value = useMemo<AuthValue>(
    () => ({
      ready,
      user,
      teacher,
      configured: firebaseConfigured,
      async signInGoogle() {
        if (!firebaseApp) return
        const auth = getAuth(firebaseApp)
        if (auth.currentUser?.isAnonymous) await signOut(auth)
        await signInWithPopup(auth, new GoogleAuthProvider())
      },
      signInDemo() {
        const demo = {
          uid: 'demo-teacher',
          name: 'Practice reader',
          email: 'demo.teacher@books.school',
        }
        sessionStorage.setItem('botb-demo-user', JSON.stringify(demo))
        setUser(demo)
        void store.save('approvedTeachers', {
          id: demo.uid,
          name: demo.name,
          email: demo.email,
          phone: '',
          reminderDay: null,
          smsOptIn: false,
          optOutToken: crypto.randomUUID().replace(/-/g, ''),
          claimedBookIds: [],
        })
      },
      async signOutUser() {
        sessionStorage.removeItem('botb-demo-user')
        if (firebaseApp) await signOut(getAuth(firebaseApp))
        setUser(null)
      },
    }),
    [ready, teacher, user],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}
