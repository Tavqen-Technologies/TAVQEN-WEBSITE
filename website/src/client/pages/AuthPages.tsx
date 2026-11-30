import { useMutation, useQuery } from '@tanstack/react-query'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'

import { LogoMark } from '../../components/layout/Logo'
import { Button } from '../../components/ui/Button'
import { api, ensureCsrf } from '../../lib/api'
import { useClientAuth } from '../auth'
import type { ClientSession } from '../types'
import { Field, Loading, clientInputCls, fieldError, formatWhen, friendlyError } from '../ui'

function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-mist">
      <main className="flex flex-1 items-center justify-center px-5 py-12">
        <div className="w-full max-w-[26rem]">
          <div className="mb-7 flex items-center gap-3">
            <LogoMark size={36} />
            <div className="leading-tight">
              <p className="font-display text-base font-bold text-ink">Tavqen Technology</p>
              <p className="text-[0.6875rem] tracking-[0.14em] text-ocean uppercase">Client Portal</p>
            </div>
          </div>
          <div className="rounded-2xl border border-line bg-paper p-7 shadow-[var(--shadow-soft)] sm:p-8">
            <h1 className="font-display text-xl font-semibold tracking-tight text-ink">{title}</h1>
            {subtitle && <div className="mt-1.5 text-sm leading-relaxed text-ink-2">{subtitle}</div>}
            <div className="mt-6">{children}</div>
          </div>
          {footer && <div className="mt-5 text-center text-sm text-ink-2">{footer}</div>}
        </div>
      </main>
      <footer className="pb-6 text-center text-xs text-ink-3">
        <a href="/" className="hover:text-accent">tavqen.com</a> · Access is by invitation from Tavqen Technology.
      </footer>
    </div>
  )
}

function FormError({ message }: { message?: string }) {
  if (!message) return null
  return (
    <p role="alert" className="mb-4 rounded-lg border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
      {message}
    </p>
  )
}

export function ClientLoginPage() {
  const { session, login, expired } = useClientAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const submit = useMutation({
    mutationFn: () => login(email.trim(), password),
    onSuccess: () => navigate(from && from.startsWith('/client/') ? from : '/client/dashboard', { replace: true }),
  })
  if (session) return <Navigate to="/client/dashboard" replace />
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    submit.mutate()
  }
  return (
    <AuthShell
      title="Sign in"
      subtitle="Follow your projects, documents, approvals and support with Tavqen."
      footer={<>Tavqen staff? <a href="/admin/login" className="font-medium text-accent hover:underline">Use the CMS sign-in</a></>}
    >
      {expired && <p className="mb-4 rounded-lg bg-warning-soft px-3.5 py-2.5 text-sm text-warning">Your session ended. Please sign in again.</p>}
      <FormError message={submit.isError ? friendlyError(submit.error, 'We couldn’t sign you in. Please try again.') : undefined} />
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="Email" htmlFor="cl-email">
          <input id="cl-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={clientInputCls} />
        </Field>
        <Field label="Password" htmlFor="cl-password">
          <input id="cl-password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={clientInputCls} />
        </Field>
        <div className="flex justify-end">
          <Link to="/client/forgot-password" className="text-xs font-medium text-accent hover:underline">
            Forgot your password?
          </Link>
        </div>
        <Button type="submit" className="w-full" loading={submit.isPending} disabled={!email || !password}>
          Sign in
        </Button>
      </form>
    </AuthShell>
  )
}

interface InvitationInfo {
  organization_name: string
  email: string
  role_label: string
  expires_at: string
  has_account: boolean
}

export function AcceptInvitationPage() {
  const { token = '' } = useParams()
  const { setSession } = useClientAuth()
  const navigate = useNavigate()
  const info = useQuery({
    queryKey: ['client-invitation', token],
    queryFn: () => api.post<InvitationInfo>('/client/invitations/verify/', { token }),
    retry: false,
    staleTime: Infinity,
  })
  const [first, setFirst] = useState('')
  const [last, setLast] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [agree, setAgree] = useState(false)
  const accept = useMutation({
    mutationFn: async () => {
      await ensureCsrf()
      const s = await api.post<ClientSession>('/client/invitations/accept/', { token, first_name: first, last_name: last, password, accept_terms: agree })
      await ensureCsrf(true)
      return s
    },
    onSuccess: (s) => {
      setSession(s)
      navigate('/client/dashboard', { replace: true })
    },
  })

  if (info.isLoading) return <AuthShell title="Checking your invitation"><Loading label="Checking" /></AuthShell>
  if (info.isError || !info.data)
    return (
      <AuthShell title="This invitation can’t be used" subtitle={friendlyError(info.error, 'This invitation link is invalid or has expired.')}>
        <p className="text-sm text-ink-2">Invitation links work once and expire for your security. Ask your Tavqen contact or your organization owner to send a new invitation.</p>
        <Link to="/client/login" className="mt-6 inline-block text-sm font-medium text-accent hover:underline">Go to sign in</Link>
      </AuthShell>
    )
  const inv = info.data
  const mismatch = !inv.has_account && confirm.length > 0 && confirm !== password
  return (
    <AuthShell
      title={`Join ${inv.organization_name}`}
      subtitle={<>You’ve been invited as <strong className="font-semibold text-ink">{inv.role_label}</strong>. This invitation expires {formatWhen(inv.expires_at)}.</>}
    >
      <FormError message={accept.isError ? friendlyError(accept.error) : undefined} />
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          accept.mutate()
        }}
      >
        <Field label="Email" htmlFor="inv-email" hint="Your sign-in address. It was verified when you opened this link.">
          <input id="inv-email" value={inv.email} readOnly className={`${clientInputCls} bg-canvas text-ink-2`} />
        </Field>
        {inv.has_account ? (
          <Field label="Your existing password" htmlFor="inv-pass" hint="You already have a Tavqen client account. Sign in to add this organization." error={fieldError(accept.error, 'password')}>
            <input id="inv-pass" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={clientInputCls} />
          </Field>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="First name" htmlFor="inv-first" error={fieldError(accept.error, 'first_name')}>
                <input id="inv-first" autoComplete="given-name" value={first} onChange={(e) => setFirst(e.target.value)} className={clientInputCls} />
              </Field>
              <Field label="Last name" htmlFor="inv-last">
                <input id="inv-last" autoComplete="family-name" value={last} onChange={(e) => setLast(e.target.value)} className={clientInputCls} />
              </Field>
            </div>
            <Field label="Create a password" htmlFor="inv-new" hint="At least 10 characters. Avoid common words and your name." error={fieldError(accept.error, 'password')}>
              <input id="inv-new" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={clientInputCls} />
            </Field>
            <Field label="Confirm password" htmlFor="inv-confirm" error={mismatch ? 'The passwords do not match.' : undefined}>
              <input id="inv-confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={clientInputCls} />
            </Field>
          </>
        )}
        <label className="flex items-start gap-2.5 text-sm text-ink-2">
          <input type="checkbox" className="mt-1" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>I am {inv.email} and I want to join {inv.organization_name} on the Tavqen Client Portal.</span>
        </label>
        <Button type="submit" className="w-full" loading={accept.isPending} disabled={!agree || !password || (!inv.has_account && (!first.trim() || confirm !== password))}>
          {inv.has_account ? 'Join organization' : 'Create my account'}
        </Button>
      </form>
    </AuthShell>
  )
}

/** Email ownership is verified by the single-use invitation link itself. */
export function VerifyEmailPage() {
  const [params] = useSearchParams()
  const token = params.get('token')
  if (token) return <Navigate to={`/client/accept-invitation/${encodeURIComponent(token)}`} replace />
  return (
    <AuthShell title="Verify your email" subtitle="Your email address is verified when you open the invitation link Tavqen sent to it.">
      <p className="text-sm text-ink-2">Open the most recent invitation email from Tavqen Technology and choose “Accept invitation”. If the link has expired, ask your Tavqen contact to resend it.</p>
      <Link to="/client/login" className="mt-6 inline-block text-sm font-medium text-accent hover:underline">Back to sign in</Link>
    </AuthShell>
  )
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const send = useMutation({ mutationFn: async () => { await ensureCsrf(); return api.post('/client/auth/password/reset/', { email: email.trim() }) } })
  return (
    <AuthShell title="Reset your password" subtitle="Enter your sign-in email. If it belongs to an active client account, we’ll email a reset link." footer={<Link to="/client/login" className="font-medium text-accent hover:underline">Back to sign in</Link>}>
      {send.isSuccess ? (
        <p role="status" className="rounded-lg bg-success-soft px-4 py-3 text-sm text-success">If an account exists for {email}, a reset link is on its way. It expires soon, so use it shortly.</p>
      ) : (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); send.mutate() }} noValidate>
          <FormError message={send.isError ? friendlyError(send.error) : undefined} />
          <Field label="Email" htmlFor="fp-email">
            <input id="fp-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={clientInputCls} />
          </Field>
          <Button type="submit" className="w-full" loading={send.isPending} disabled={!email.includes('@')}>Send reset link</Button>
        </form>
      )}
    </AuthShell>
  )
}

export function ResetPasswordPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const reset = useMutation({
    mutationFn: async () => { await ensureCsrf(); return api.post('/client/auth/password/reset/confirm/', { uid: params.get('uid'), token: params.get('token'), new_password: password }) },
    onSuccess: () => navigate('/client/login', { replace: true, state: { reset: true } }),
  })
  if (!params.get('uid') || !params.get('token'))
    return (
      <AuthShell title="This reset link is incomplete">
        <Link to="/client/forgot-password" className="text-sm font-medium text-accent hover:underline">Request a new link</Link>
      </AuthShell>
    )
  return (
    <AuthShell title="Choose a new password">
      <FormError message={reset.isError ? friendlyError(reset.error) : undefined} />
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); reset.mutate() }} noValidate>
        <Field label="New password" htmlFor="rp-new" hint="At least 10 characters." error={fieldError(reset.error, 'new_password')}>
          <input id="rp-new" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={clientInputCls} />
        </Field>
        <Field label="Confirm new password" htmlFor="rp-confirm" error={confirm && confirm !== password ? 'The passwords do not match.' : undefined}>
          <input id="rp-confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={clientInputCls} />
        </Field>
        <Button type="submit" className="w-full" loading={reset.isPending} disabled={!password || confirm !== password}>Set new password</Button>
      </form>
    </AuthShell>
  )
}
