import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

import { ApiError, api, ensureCsrf, onSessionLost } from '../lib/api'
import type { Capability, ClientSession } from './types'

interface ClientAuthState {
  session: ClientSession | null
  loading: boolean
  expired: boolean
  can: (cap: Capability) => boolean
  login: (email: string, password: string) => Promise<ClientSession>
  logout: () => Promise<void>
  setSession: (s: ClientSession) => void
  switchOrganization: (id: number) => Promise<void>
  refresh: () => void
}

const Ctx = createContext<ClientAuthState | null>(null)
const KEY = ['client', 'session']

/**
 * Client Portal session. The server decides everything (role, organization,
 * capabilities) on every request; this only mirrors it for the UI.
 */
export function ClientAuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [expired, setExpired] = useState(false)

  useEffect(
    () =>
      onSessionLost(() => {
        if (!qc.getQueryData(KEY)) return
        setExpired(true)
        qc.removeQueries({ queryKey: ['client'] })
        qc.setQueryData(KEY, null)
      }),
    [qc],
  )

  const me = useQuery({
    queryKey: KEY,
    queryFn: async () => {
      try {
        return await api.get<ClientSession>('/client/auth/me/')
      } catch (err) {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) return null
        throw err
      }
    },
    staleTime: 60_000,
    retry: false,
    refetchOnWindowFocus: true,
  })

  const reset = (s: ClientSession | null) => {
    qc.removeQueries({ queryKey: ['client'], predicate: (q) => q.queryKey[1] !== 'session' })
    qc.setQueryData(KEY, s)
  }

  const value: ClientAuthState = {
    session: me.data ?? null,
    loading: me.isLoading,
    expired,
    can: (cap) => !!me.data?.membership.capabilities.includes(cap),
    login: async (email, password) => {
      await ensureCsrf(true)
      const s = await api.post<ClientSession>('/client/auth/login/', { email, password })
      await ensureCsrf(true) // Django rotates the CSRF token on login
      reset(s)
      setExpired(false)
      return s
    },
    logout: async () => {
      await api.post('/client/auth/logout/')
      qc.clear()
      qc.setQueryData(KEY, null)
    },
    setSession: (s) => {
      reset(s)
      setExpired(false)
    },
    switchOrganization: async (id) => {
      const s = await api.post<ClientSession>('/client/auth/switch-organization/', { organization_id: id })
      reset(s)
    },
    refresh: () => void me.refetch(),
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useClientAuth(): ClientAuthState {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useClientAuth outside ClientAuthProvider')
  return ctx
}
