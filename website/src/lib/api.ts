/**
 * Thin fetch wrapper for the Django API.
 * - Same-origin session auth (cookies) with Django CSRF token header.
 * - Normalises the backend error envelope into ApiError.
 * - Detects a lost session (see onSessionLost) and retries once on a stale CSRF token.
 */

export const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? '/api/v1'

export type FieldErrors = Record<string, string[] | string>

export class ApiError extends Error {
  status: number
  code: string
  fields: FieldErrors

  constructor(status: number, message: string, code = 'error', fields: FieldErrors = {}) {
    super(message)
    this.status = status
    this.code = code
    this.fields = fields
  }

  fieldMessage(name: string): string | undefined {
    const v = this.fields?.[name]
    if (!v) return undefined
    return Array.isArray(v) ? String(v[0]) : typeof v === 'string' ? v : JSON.stringify(v)
  }
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null
  const match = document.cookie.split('; ').find((row) => row.startsWith(`${name}=`))
  return match ? decodeURIComponent(match.split('=')[1]) : null
}

let csrfPromise: Promise<void> | null = null
export async function ensureCsrf(force = false): Promise<void> {
  if (!force && readCookie('csrftoken')) return
  if (!csrfPromise || force) {
    csrfPromise = fetch(`${API_BASE}/auth/csrf/`, { credentials: 'same-origin' }).then(() => undefined)
  }
  return csrfPromise
}

/*
 * Session loss. The CMS authenticates with a Django session cookie (HttpOnly,
 * never readable here). If that session ends while a CMS tab is open —
 * it expires, the user signs out in another tab, or signs in to /django-admin/
 * as someone else — the server answers every CMS request with
 * "Authentication credentials were not provided." Listeners (the CMS
 * AuthProvider) are told once per occurrence so they can send the user back
 * to the sign-in page instead of showing a broken screen.
 */
const SESSION_LOST_CODES = new Set(['not_authenticated', 'authentication_failed'])
const sessionListeners = new Set<() => void>()

export function onSessionLost(listener: () => void): () => void {
  sessionListeners.add(listener)
  return () => {
    sessionListeners.delete(listener)
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  signal?: AbortSignal
  query?: Record<string, string | number | boolean | undefined | null>
  /** Internal: set on the single automatic retry after a CSRF token refresh. */
  csrfRetried?: boolean
}

export function buildUrl(path: string, query?: RequestOptions['query']): string {
  const url = path.startsWith('http') ? path : `${API_BASE}${path.startsWith('/') ? '' : '/'}${path}`
  if (!query) return url
  const params = new URLSearchParams()
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== '') params.set(k, String(v))
  }
  const qs = params.toString()
  return qs ? `${url}${url.includes('?') ? '&' : '?'}${qs}` : url
}

export async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const method = opts.method ?? 'GET'
  const headers: Record<string, string> = { Accept: 'application/json' }
  let body: BodyInit | undefined
  if (opts.body instanceof FormData) {
    body = opts.body
  } else if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(opts.body)
  }
  if (method !== 'GET') {
    await ensureCsrf()
    const token = readCookie('csrftoken')
    if (token) headers['X-CSRFToken'] = token
  }

  let res: Response
  try {
    res = await fetch(buildUrl(path, opts.query), {
      method,
      headers,
      body,
      credentials: 'same-origin',
      signal: opts.signal,
    })
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err
    throw new ApiError(0, 'Unable to reach the server. Check your connection and try again.', 'network')
  }

  if (res.status === 204) return undefined as T
  const isJson = res.headers.get('content-type')?.includes('application/json')
  const data = isJson ? await res.json().catch(() => null) : null
  if (!res.ok) {
    const err = data?.error
    if (res.status === 429) {
      throw new ApiError(429, 'Too many requests. Please wait a little and try again.', 'throttled')
    }
    if (res.status === 401 || res.status === 403) {
      // Stale CSRF token (Django rotates it on sign-in, possibly in another tab):
      // fetch a fresh one and retry the write exactly once.
      if (method !== 'GET' && !opts.csrfRetried && /csrf/i.test(String(err?.message ?? ''))) {
        await ensureCsrf(true)
        return request<T>(path, { ...opts, csrfRetried: true })
      }
      // The session is gone. Role-based refusals ("permission_denied") are not session loss.
      if (SESSION_LOST_CODES.has(String(err?.code ?? ''))) {
        sessionListeners.forEach((fn) => fn())
        throw new ApiError(res.status, 'Your session has ended. Please sign in again.', 'session_expired')
      }
    }
    throw new ApiError(
      res.status,
      err?.message ?? (res.status >= 500 ? 'Something went wrong on our side. Please try again.' : 'Request failed.'),
      err?.code ?? 'error',
      err?.fields ?? {},
    )
  }
  return data as T
}

export const api = {
  get: <T>(path: string, query?: RequestOptions['query'], signal?: AbortSignal) =>
    request<T>(path, { query, signal }),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PUT', body }),
  delete: <T = void>(path: string) => request<T>(path, { method: 'DELETE' }),
}
