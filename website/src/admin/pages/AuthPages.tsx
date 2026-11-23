import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'

import { LogoMark, Wordmark } from '../../components/layout/Logo'
import { Seo } from '../../components/layout/Seo'
import { Button } from '../../components/ui/Button'
import { ApiError, api } from '../../lib/api'
import { useAuth } from '../auth'
import { FieldShell, inputCls } from '../fields'

function AuthShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen bg-canvas lg:grid-cols-2">
      <Seo title={title} noindex />
      <div className="relative hidden overflow-hidden border-r border-line bg-mist lg:block">
        <div className="grid-lines absolute inset-0 [mask-image:radial-gradient(ellipse_80%_70%_at_60%_60%,#000,transparent)]" aria-hidden="true" />
        <div className="hero-glow absolute inset-0" aria-hidden="true" />
        <LogoMark size={520} className="absolute -right-20 -bottom-16 opacity-[0.14]" />
        <div className="relative flex h-full flex-col justify-between p-12 text-ink">
          <div className="flex items-center gap-3">
            <Wordmark size="lg" />
            <span className="ml-2 rounded-full border border-line-strong bg-paper px-2.5 py-0.5 text-[0.6875rem] font-semibold tracking-[0.14em] text-ocean uppercase">CMS</span>
          </div>
          <div>
            <span className="mb-5 block h-[3px] w-10 rounded-full bg-highlight" />
            <p className="max-w-sm font-display text-3xl leading-tight font-semibold tracking-tight">Manage everything the world sees about Tavqen — carefully.</p>
          </div>
        </div>
      </div>
      <main className="flex items-center justify-center bg-canvas p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2 lg:hidden">
            <Wordmark />
            <span className="ml-1 text-xs font-semibold tracking-[0.14em] text-ink-3 uppercase">CMS</span>
          </div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">{title}</h1>
          {children}
        </div>
      </main>
    </div>
  )
}

export function LoginPage() {
  const { user, login, expired } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [forgot, setForgot] = useState(false)
  const [sent, setSent] = useState(false)
  const from = (location.state as { from?: string } | null)?.from ?? '/admin'
  if (user) return <Navigate to={from} replace />

  if (forgot) {
    return (
      <AuthShell title="Reset your password">
        {sent ? (
          <p role="status" className="mt-6 rounded-lg border border-line bg-accent-soft p-4 text-sm text-ink-2">
            If an account exists for that email, we’ve sent a reset link. Check your inbox.
          </p>
        ) : (
          <form
            className="mt-6 space-y-4"
            onSubmit={async (e) => {
              e.preventDefault()
              setBusy(true)
              try {
                await api.post('/auth/password/reset/', { email })
                setSent(true)
              } catch (err) {
                setError(err instanceof ApiError ? err.message : 'Something went wrong.')
              } finally {
                setBusy(false)
              }
            }}
          >
            <FieldShell label="Email" htmlFor="fp-email">
              <input id="fp-email" type="email" autoComplete="email" required className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} />
            </FieldShell>
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            <Button type="submit" className="w-full" loading={busy}>
              Send reset link
            </Button>
          </form>
        )}
        <button className="mt-6 text-sm text-accent hover:underline" onClick={() => { setForgot(false); setSent(false); setError(null) }}>
          Back to sign in
        </button>
      </AuthShell>
    )
  }

  return (
    <AuthShell title="Sign in">
      <p className="mt-2 text-sm text-ink-2">Use your Tavqen administrator account.</p>
      {expired && (
        <p role="status" className="mt-5 rounded-lg border border-line bg-accent-soft px-3.5 py-2.5 text-sm text-ink-2">
          Your session has ended, so you’ve been signed out. Sign in again to continue where you left off.
        </p>
      )}
      <form
        className="mt-8 space-y-4"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          setError(null)
          try {
            await login(email, password)
            navigate(from, { replace: true })
          } catch (err) {
            setError(err instanceof ApiError ? err.message : 'Unable to sign in.')
          } finally {
            setBusy(false)
          }
        }}
      >
        <FieldShell label="Email" htmlFor="login-email">
          <input id="login-email" type="email" autoComplete="username" required className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} />
        </FieldShell>
        <FieldShell label="Password" htmlFor="login-password">
          <input id="login-password" type="password" autoComplete="current-password" required className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} />
        </FieldShell>
        {error && (
          <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full" loading={busy}>
          Sign in
        </Button>
      </form>
      <div className="mt-6 flex justify-between text-sm">
        <button className="text-accent hover:underline" onClick={() => setForgot(true)}>
          Forgot password?
        </button>
        <Link to="/" className="text-ink-2 hover:text-ink">
          ← Website
        </Link>
      </div>
    </AuthShell>
  )
}

export function ResetPasswordPage() {
  const [params] = useSearchParams()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  return (
    <AuthShell title="Choose a new password">
      {done ? (
        <div className="mt-6">
          <p role="status" className="text-sm text-ink-2">Your password has been updated.</p>
          <Link to="/admin/login" className="mt-4 inline-block text-sm text-accent hover:underline">
            Sign in
          </Link>
        </div>
      ) : (
        <form
          className="mt-6 space-y-4"
          onSubmit={async (e) => {
            e.preventDefault()
            if (pw !== pw2) return setError('Passwords do not match.')
            setBusy(true)
            setError(null)
            try {
              await api.post('/auth/password/reset/confirm/', { uid: params.get('uid'), token: params.get('token'), new_password: pw })
              setDone(true)
            } catch (err) {
              setError(err instanceof ApiError ? (err.fieldMessage('token') ?? err.fieldMessage('new_password') ?? err.message) : 'Something went wrong.')
            } finally {
              setBusy(false)
            }
          }}
        >
          <FieldShell label="New password" htmlFor="rp-1" help="At least 10 characters.">
            <input id="rp-1" type="password" autoComplete="new-password" required className={inputCls} value={pw} onChange={(e) => setPw(e.target.value)} />
          </FieldShell>
          <FieldShell label="Confirm password" htmlFor="rp-2">
            <input id="rp-2" type="password" autoComplete="new-password" required className={inputCls} value={pw2} onChange={(e) => setPw2(e.target.value)} />
          </FieldShell>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <Button type="submit" className="w-full" loading={busy}>
            Update password
          </Button>
        </form>
      )}
    </AuthShell>
  )
}
