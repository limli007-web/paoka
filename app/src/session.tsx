import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, ApiError, setOnExpired, TOKEN_KEY } from './api'
import { stopNearby } from './nearby'
import { storage } from './storage'
import type { User } from './types'

type Session = {
  user: User | null
  signIn: (result: { token: string; user: User }) => Promise<void>
  signOut: () => Promise<void>
}
const Context = createContext<Session | null>(null)
export const useSession = () => useContext(Context)!

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)

  async function clear() {
    setUser(null)
    await storage.set(TOKEN_KEY, null)
    await stopNearby()
  }
  useEffect(() => {
    setOnExpired(() => void clear())
    void (async () => {
      if (!(await storage.get(TOKEN_KEY))) return
      // 沒網路時保留登入資料，下次再試
      await api<User>('GET', '/me').then(setUser, (e) => { if (!(e instanceof ApiError)) throw e })
    })()
  }, [])

  return (
    <Context value={{
      user,
      signIn: async ({ token, user }) => { await storage.set(TOKEN_KEY, token); setUser(user) },
      signOut: async () => { await api('POST', '/auth/logout', {}).catch(() => {}); await clear() },
    }}>{children}</Context>
  )
}
