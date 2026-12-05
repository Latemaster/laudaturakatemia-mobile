import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'

// A stand-in for real accounts: one button logs in and out, and the UI
// follows. Logged out, the app is a plain exercise bank (the problems and
// their answers, nothing saved); logged in, the progress tracking is on.
// Remembered across visits so a reload keeps the chosen state.
const STORAGE_KEY = 'la-fake-auth'

export interface FakeUser {
  name: string
}

const DEMO_USER: FakeUser = { name: 'Opiskelija' }

interface AuthState {
  user: FakeUser | null
  login: () => void
  logout: () => void
}

const AuthContext = createContext<AuthState>({ user: null, login: () => {}, logout: () => {} })

function loadLoggedIn(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

function saveLoggedIn(loggedIn: boolean) {
  try {
    if (loggedIn) localStorage.setItem(STORAGE_KEY, '1')
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Private mode: the state just isn't remembered.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loggedIn, setLoggedIn] = useState(loadLoggedIn)
  const login = useCallback(() => {
    setLoggedIn(true)
    saveLoggedIn(true)
  }, [])
  const logout = useCallback(() => {
    setLoggedIn(false)
    saveLoggedIn(false)
  }, [])
  const value = useMemo(() => ({ user: loggedIn ? DEMO_USER : null, login, logout }), [loggedIn, login, logout])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}

// Whether progress is tracked: points, answers, scoring, Osaaminen.
export function useTracking(): boolean {
  return useAuth().user !== null
}
