/**
 * Email delivery log: what the site tried to send and what the mail provider
 * reported back. "Accepted" means the provider took the message; only
 * "Delivered" means the recipient's mail server took it. Message bodies are
 * never stored.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { Pagination } from '../../components/ui/Navigation'
import { Badge, type BadgeTone } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { api } from '../../lib/api'
import type { Paginated } from '../../lib/types'
import { can, useAuth } from '../auth'
import { inputCls } from '../fields'
import { EmptyRow, PageHeader, TableSkeleton, errorMessage, formatDate, humanize } from '../ui'

interface EmailRow {
  id: number
  kind: string
  to_email: string
  subject: string
  status: string
  status_label: string
  is_problem: boolean
  is_suppressed: boolean
  has_attachment: boolean
  error: string
  created_at: string
}
interface EmailStatus {
  enabled: boolean
  provider: string
  from_email: string
  reply_to: string
  delivery_events: boolean
  last_30_days: { status: string; label: string; count: number }[]
  suppressed: number
  daily_limit?: number
  sent_last_24_hours?: number
}
interface Suppression {
  id: number
  email: string
  reason_label: string
  note: string
  created_at: string
}

const TONE: Record<string, BadgeTone> = {
  delivered: 'success', accepted: 'ocean', queued: 'muted', skipped: 'muted',
  bounced: 'danger', complained: 'danger', rejected: 'danger', failed: 'danger', suppressed: 'warning',
}

export function EmailLogPage() {
  const { user } = useAuth()
  const toast = useToast()
  const qc = useQueryClient()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [blockEmail, setBlockEmail] = useState('')
  const summary = useQuery({ queryKey: ['admin', 'email', 'status'], queryFn: () => api.get<EmailStatus>('/admin/email-status/') })
  const list = useQuery({
    queryKey: ['admin', 'email', 'log', { page, search, status }],
    queryFn: () => api.get<Paginated<EmailRow>>('/admin/email-log/', { page, search, status, page_size: 50 }),
    placeholderData: keepPreviousData,
  })
  const blocked = useQuery({ queryKey: ['admin', 'email', 'suppressions'], queryFn: () => api.get<Paginated<Suppression>>('/admin/email-suppressions/', { page_size: 100 }) })
  const release = useMutation({
    mutationFn: (id: number) => api.delete(`/admin/email-suppressions/${id}/`),
    onSuccess: () => { toast.success('Address released', 'Emails to it will be attempted again.'); qc.invalidateQueries({ queryKey: ['admin', 'email'] }) },
    onError: (e) => toast.error('Could not release the address', errorMessage(e)),
  })
  const block = useMutation({
    mutationFn: () => api.post('/admin/email-suppressions/', { email: blockEmail.trim(), note: 'Added by staff' }),
    onSuccess: () => { toast.success('Address blocked', 'The site will not email it again.'); setBlockEmail(''); qc.invalidateQueries({ queryKey: ['admin', 'email'] }) },
    onError: (e) => toast.error('Could not block the address', errorMessage(e)),
  })
  const s = summary.data
  const manage = can(user, 'email_log.manage_settings')
  return (
    <>
      <PageHeader title="Email delivery" description="Every email the site tried to send, and what the mail service reported. Message contents are not stored." />
      {s && (
        <div className="mb-6 rounded-xl border border-line bg-paper p-5 text-sm">
          <p className="text-ink">
            {s.enabled ? <>Sending is <strong className="font-semibold">on</strong> through <strong className="font-semibold">{s.provider.toUpperCase()}</strong> as {s.from_email}{s.reply_to ? ` (replies go to ${s.reply_to})` : ''}.</>
              : <>Sending is <strong className="font-semibold">off</strong> on this server: emails are recorded as skipped and nothing leaves.</>}
          </p>
          {s.enabled && !s.delivery_events && (
            <p className="mt-1 text-ink-2">
              This mail service does not report back to the site, so the furthest status shown is “Accepted”. That is not proof of delivery.
              {s.provider === 'gmail' && ' Undelivered messages come back to the mailbox as “Mail Delivery Subsystem” emails: check it, and block addresses that bounce using the list below.'}
            </p>
          )}
          {!!s.daily_limit && (
            <p className={`mt-1 ${(s.sent_last_24_hours ?? 0) >= s.daily_limit ? 'font-medium text-danger' : 'text-ink-2'}`}>
              {s.sent_last_24_hours ?? 0} of {s.daily_limit} emails used in the last 24 hours. At the limit the site stops sending, to keep the mailbox from being suspended.
            </p>
          )}
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-2">
            {s.last_30_days.filter((x) => x.count > 0).map((x) => <li key={x.status}>{x.label}: <span className="font-semibold text-ink tabular-nums">{x.count}</span></li>)}
            <li>Last 30 days</li>
          </ul>
        </div>
      )}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <input type="search" aria-label="Search emails" placeholder="Search recipient or subject…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} className={`${inputCls} sm:w-72`} />
        <select aria-label="Filter by status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} className={`${inputCls} sm:w-48`}>
          <option value="">All statuses</option>
          {(s?.last_30_days ?? []).map((x) => <option key={x.status} value={x.status}>{x.label}</option>)}
        </select>
      </div>
      <div className="overflow-hidden rounded-xl border border-line bg-paper">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-raised text-xs font-semibold tracking-wide text-ink-2 uppercase">
              <tr>
                <th scope="col" className="px-5 py-3.5">When</th>
                <th scope="col" className="px-5 py-3.5">To</th>
                <th scope="col" className="px-5 py-3.5">Email</th>
                <th scope="col" className="px-5 py-3.5">Status</th>
              </tr>
            </thead>
            <tbody>
              {list.isLoading ? <TableSkeleton cols={4} /> : list.isError ? <EmptyRow colSpan={4} title="Could not load the log." body={errorMessage(list.error)} /> : !list.data?.results.length ? <EmptyRow colSpan={4} title="No emails yet." /> : (
                list.data.results.map((e) => (
                  <tr key={e.id} className="border-t border-line align-top">
                    <td className="px-4 py-2.5 whitespace-nowrap text-ink-2">{formatDate(e.created_at, true)}</td>
                    <td className="px-4 py-2.5 break-all">{e.to_email}</td>
                    <td className="px-4 py-2.5">
                      <p>{e.subject}</p>
                      <p className="text-xs text-ink-3">{humanize(e.kind)}{e.has_attachment ? ' · attachment' : ''}</p>
                      {e.error && <p className="mt-0.5 text-xs text-danger">{e.error}</p>}
                    </td>
                    <td className="px-4 py-2.5"><Badge tone={TONE[e.status] ?? 'neutral'}>{e.status_label}</Badge></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {(list.data?.count ?? 0) > 50 && <div className="border-t border-line p-4"><Pagination page={page} count={list.data!.count} pageSize={50} onChange={setPage} /></div>}
      </div>

      <h2 className="mt-10 mb-1 text-base font-semibold text-ink">Addresses the site will not email</h2>
      <p className="mb-4 text-sm text-ink-2">Addresses that bounced or reported the email as spam. They are added automatically when the mail service reports it, or by hand here. Release an address only when you know it works again.</p>
      {manage && (
        <form className="mb-4 flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); if (blockEmail.trim()) block.mutate() }}>
          <input type="email" aria-label="Address to block" placeholder="address@example.com" value={blockEmail} onChange={(e) => setBlockEmail(e.target.value)} className={`${inputCls} sm:w-80`} />
          <button type="submit" disabled={!blockEmail.trim() || block.isPending} className="h-10 rounded-lg border border-line px-4 text-sm font-medium text-ink hover:border-line-strong disabled:opacity-50">Block address</button>
        </form>
      )}
      <div className="overflow-hidden rounded-xl border border-line bg-paper">
        <table className="w-full text-left text-sm">
          <tbody>
            {blocked.isLoading ? <TableSkeleton cols={3} rows={2} /> : !blocked.data?.results.length ? <EmptyRow colSpan={3} title="No blocked addresses." /> : (
              blocked.data.results.map((b) => (
                <tr key={b.id} className="border-t border-line first:border-t-0">
                  <td className="px-4 py-2.5 break-all">{b.email}</td>
                  <td className="px-4 py-2.5 text-ink-2">{b.reason_label} · {formatDate(b.created_at)}</td>
                  <td className="px-4 py-2.5 text-right">
                    {manage && <button type="button" className="text-xs font-medium text-accent hover:underline" disabled={release.isPending} onClick={() => release.mutate(b.id)}>Release</button>}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </>
  )
}
