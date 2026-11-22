import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, type ReactNode } from 'react'

import { ApiError, api, ensureCsrf } from '../lib/api'

export type Role = 'SUPER_ADMIN' | 'ADMIN' | 'EDITOR'

export interface Me {
  id: number
  email: string
  first_name: string
  last_name: string
  role: Role
  permissions: { publish: boolean; delete: boolean; submissions: boolean; settings: boolean; users: boolean }
  last_login: string | null
}

interface AuthState {
  user: Me | null
  loading: boolean
  login: (email: string, password: string) => Promise<Me>
  logout: () => Promise<void>
  refresh: () => void
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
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
  })

  const value: AuthState = {
    user: me.data ?? null,
    loading: me.isLoading,
    login: async (email, password) => {
      await ensureCsrf(true)
      const user = await api.post<Me>('/auth/login/', { email, password })
      // Django rotates the CSRF token on login.
      await ensureCsrf(true)
      qc.setQueryData(['auth', 'me'], user)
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

export const roleLabel: Record<Role, string> = { SUPER_ADMIN: 'Super admin', ADMIN: 'Admin', EDITOR: 'Editor' }
