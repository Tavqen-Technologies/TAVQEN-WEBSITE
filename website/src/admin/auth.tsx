import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

import { ApiError, api, ensureCsrf, onSessionLost } from '../lib/api'

export type Role = 'SUPER_ADMIN' | 'ADMIN' | 'EDITOR' | 'SEO_TEAM' | 'SALES_TEAM' | 'CONTENT_TEAM' | 'SUPPORT_TEAM'

export interface Me {
  id: number
  email: string
  first_name: string
  last_name: string
  role: Role
  role_label?: string
  /** Effective permissions ("resource.action") enforced by the server; the UI only mirrors them. */
  grants: string[]
  /** Coarse legacy flags (derived from `grants` on the server). Prefer `can()`. */
  permissions: { publish: boolean; delete: boolean; submissions: boolean; settings: boolean; users: boolean; seo_publish?: boolean; seo_admin?: boolean; clients?: boolean; crm?: boolean }
  last_login: string | null
}

/** A permission requirement: one code, or a list where any one is enough. */
export type Need = string | readonly string[]

/** The single place the UI decides what to offer. The server enforces the same rules. */
export function can(user: Pick<Me, 'grants'> | null | undefined, need: Need | undefined): boolean {
  if (!need) return true
  const grants = user?.grants ?? []
  return (typeof need === 'string' ? [need] : need).some((code) => grants.includes(code))
}

/** `const allowed = useCan(); allowed('leads.edit')` */
export function useCan(): (need: Need | undefined) => boolean {
  const { user } = useAuth()
  return (need) => can(user, need)
}

interface AuthState {
  user: Me | null
  loading: boolean
  /** True after the server ended the session while the CMS was open. */
  expired: boolean
  login: (email: string, password: string) => Promise<Me>
  logout: () => Promise<void>
  refresh: () => void
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [expired, setExpired] = useState(false)

  // If the server says the session is gone, drop the cached user and CMS data.
  // RequireAuth then redirects to sign-in (remembering the current page), so the
  // CMS never sits on screens that can only fail. Guarded so it runs once per loss.
  useEffect(
    () =>
      onSessionLost(() => {
        if (!qc.getQueryData(['auth', 'me'])) return
        setExpired(true)
        qc.removeQueries({ queryKey: ['admin'] })
        qc.setQueryData(['auth', 'me'], null)
      }),
    [qc],
  )

  const me = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      try {
        return await api.get<Me>('/auth/me/')
      } catch (err) {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) return null
        throw err
      }
    },
    staleTime: 60_000,
    retry: false,
    // Re-check the session when an idle CMS tab regains focus (the app disables this globally).
    refetchOnWindowFocus: true,
  })

  const value: AuthState = {
    user: me.data ?? null,
    loading: me.isLoading,
    expired,
    login: async (email, password) => {
      await ensureCsrf(true)
      const user = await api.post<Me>('/auth/login/', { email, password })
      // Django rotates the CSRF token on login.
      await ensureCsrf(true)
      // Data cached under a previous session (possibly another user) must not leak into this one.
      qc.removeQueries({ queryKey: ['admin'] })
      qc.setQueryData(['auth', 'me'], user)
      setExpired(false)
      return user
    },
    logout: async () => {
      await api.post('/auth/logout/')
      qc.clear()
      qc.setQueryData(['auth', 'me'], null)
    },
    refresh: () => void me.refetch(),
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth outside AuthProvider')
  return ctx
}

export const roleLabel: Record<Role, string> = {
  SUPER_ADMIN: 'Super admin',
  ADMIN: 'Admin',
  EDITOR: 'Editor',
  SEO_TEAM: 'SEO team',
  SALES_TEAM: 'Sales team',
  CONTENT_TEAM: 'Content team',
  SUPPORT_TEAM: 'Support team',
}
