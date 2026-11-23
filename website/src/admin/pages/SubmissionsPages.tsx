import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { ConfirmDialog } from '../../components/ui/Modal'
import { Pagination } from '../../components/ui/Navigation'
import { ErrorState, Spinner } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { useDebounced } from '../../lib/hooks'
import { API_BASE, api } from '../../lib/api'
import type { Paginated } from '../../lib/types'
import { FieldShell, inputCls } from '../fields'
import { Card, EmptyRow, PageHeader, StatusBadge, TableSkeleton, errorMessage, formatDate, humanize } from '../ui'

type Row = Record<string, unknown> & { id: number; status: string; name: string; email: string; created_at: string }

interface Config {
  key: 'inquiries' | 'applications'
  title: string
  singular: string
  description: string
  statuses: { value: string; label: string }[]
  typeFilter?: { name: string; label: string; options: { value: string; label: string }[] }
  subtitle: (r: Row) => string
  detail: (r: Row) => [string, React.ReactNode][]
  body: (r: Row) => { label: string; text: string }
}

const INQUIRIES: Config = {
  key: 'inquiries',
  title: 'Inquiries',
  singular: 'inquiry',
  description: 'Messages from the contact page. Confidential — visible to administrators only.',
  statuses: [
    { value: 'new', label: 'New' },
    { value: 'in_progress', label: 'In progress' },
    { value: 'closed', label: 'Closed' },
    { value: 'spam', label: 'Spam' },
  ],
  typeFilter: {
    name: 'inquiry_type',
    label: 'Type',
    options: [
      { value: 'project', label: 'Project' },
      { value: 'general', label: 'General' },
      { value: 'collaboration', label: 'Collaboration' },
    ],
  },
  subtitle: (r) => String(r.inquiry_type_label ?? ''),
  detail: (r) => [
    ['Email', <a href={`mailto:${r.email}`} className="text-accent hover:underline">{String(r.email)}</a>],
    ['Phone', String(r.phone || '—')],
    ['Company', String(r.company || '—')],
    ['Type', String(r.inquiry_type_label)],
    ['Project type', String(r.project_type_label || '—')],
    ['Budget', String(r.budget_range || '—')],
    ['Timeline', String(r.timeline || '—')],
    ['Preferred contact', humanize(r.preferred_contact)],
    ['Reference', r.reference_url ? <a href={String(r.reference_url)} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-accent hover:underline">{String(r.reference_url)}</a> : '—'],
    ['Received', formatDate(r.created_at, true)],
  ],
  body: (r) => ({ label: 'Message', text: String(r.description ?? '') }),
}

const APPLICATIONS: Config = {
  key: 'applications',
  title: 'Applications',
  singular: 'application',
  description: 'Job applications and résumés. Confidential — visible to administrators only.',
  statuses: [
    { value: 'new', label: 'New' },
    { value: 'reviewing', label: 'Reviewing' },
    { value: 'shortlisted', label: 'Shortlisted' },
    { value: 'rejected', label: 'Not progressing' },
    { value: 'hired', label: 'Hired' },
  ],
  subtitle: (r) => String(r.position ?? ''),
  detail: (r) => [
    ['Email', <a href={`mailto:${r.email}`} className="text-accent hover:underline">{String(r.email)}</a>],
    ['Phone', String(r.phone || '—')],
    ['Position', String(r.position)],
    ['Portfolio', r.portfolio_url ? <a href={String(r.portfolio_url)} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-accent hover:underline">{String(r.portfolio_url)}</a> : '—'],
    ['LinkedIn', r.linkedin_url ? <a href={String(r.linkedin_url)} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-accent hover:underline">{String(r.linkedin_url)}</a> : '—'],
    ['Received', formatDate(r.created_at, true)],
  ],
  body: (r) => ({ label: 'Cover message', text: String(r.cover_message ?? '') }),
}

function SubmissionList({ cfg }: { cfg: Config }) {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [type, setType] = useState('')
  const [page, setPage] = useState(1)
  const q = useDebounced(search, 300)
  const list = useQuery({
    queryKey: ['admin', cfg.key, { q, status, type, page }],
    queryFn: () => api.get<Paginated<Row>>(`/admin/${cfg.key}/`, { search: q, status, page, page_size: 25, ...(cfg.typeFilter ? { [cfg.typeFilter.name]: type } : {}) }),
    placeholderData: keepPreviousData,
  })
  const rows = list.data?.results ?? []
  return (
    <>
      <PageHeader title={cfg.title} description={cfg.description} />
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <input type="search" aria-label={`Search ${cfg.title}`} placeholder="Search name, email…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} className={`${inputCls} sm:w-72`} />
        <select aria-label="Filter by status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} className={`${inputCls} sm:w-44`}>
          <option value="">All statuses</option>
          {cfg.statuses.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        {cfg.typeFilter && (
          <select aria-label={`Filter by ${cfg.typeFilter.label}`} value={type} onChange={(e) => { setType(e.target.value); setPage(1) }} className={`${inputCls} sm:w-44`}>
            <option value="">All types</option>
            {cfg.typeFilter.options.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        )}
      </div>
      {list.isError ? (
        <ErrorState onRetry={() => list.refetch()} body={errorMessage(list.error)} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-paper">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-raised text-xs font-semibold tracking-wide text-ink-2 uppercase">
                <tr>
                  <th scope="col" className="px-5 py-3.5">From</th>
                  <th scope="col" className="px-5 py-3.5">{cfg.key === 'inquiries' ? 'Type' : 'Position'}</th>
                  <th scope="col" className="px-5 py-3.5">Status</th>
                  <th scope="col" className="px-5 py-3.5">Received</th>
                </tr>
              </thead>
              <tbody>
                {list.isLoading ? (
                  <TableSkeleton cols={4} />
                ) : rows.length === 0 ? (
                  <EmptyRow colSpan={4} title={`No ${cfg.title.toLowerCase()} ${q || status || type ? 'match your filters' : 'yet'}.`} />
                ) : (
                  rows.map((r) => (
                    <tr key={r.id} className={`border-t border-line hover:bg-raised ${r.status === 'new' ? 'font-medium' : ''}`}>
                      <td className="px-5 py-3.5">
                        <Link to={`/admin/${cfg.key}/${r.id}`} className="hover:text-accent">
                          {r.name}
                          <span className="block text-xs font-normal text-ink-2">{r.email}</span>
                        </Link>
                      </td>
                      <td className="px-5 py-3.5 text-ink-2">{cfg.subtitle(r)}</td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="px-5 py-3.5 text-ink-2">{formatDate(r.created_at, true)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {(list.data?.count ?? 0) > 25 && (
            <div className="border-t border-line p-4">
              <Pagination page={page} count={list.data!.count} pageSize={25} onChange={setPage} />
            </div>
          )}
        </div>
      )}
    </>
  )
}

function SubmissionDetail({ cfg }: { cfg: Config }) {
  const { id } = useParams()
  const qc = useQueryClient()
  const toast = useToast()
  const navigate = useNavigate()
  const [status, setStatus] = useState('')
  const [notes, setNotes] = useState('')
  const [confirm, setConfirm] = useState(false)
  const rec = useQuery({ queryKey: ['admin', cfg.key, 'detail', id], queryFn: () => api.get<Row>(`/admin/${cfg.key}/${id}/`) })
  useEffect(() => {
    if (rec.data) {
      setStatus(rec.data.status)
      setNotes(String(rec.data.internal_notes ?? ''))
    }
  }, [rec.data])
  const save = useMutation({
    mutationFn: () => api.patch<Row>(`/admin/${cfg.key}/${id}/`, { status, internal_notes: notes }),
    onSuccess: (d) => {
      qc.setQueryData(['admin', cfg.key, 'detail', id], d)
      qc.invalidateQueries({ queryKey: ['admin', cfg.key] })
      qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
      toast.success('Saved')
    },
    onError: (e) => toast.error('Could not save', errorMessage(e)),
  })
  const remove = useMutation({
    mutationFn: () => api.delete(`/admin/${cfg.key}/${id}/`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', cfg.key] })
      toast.success('Deleted')
      navigate(`/admin/${cfg.key}`)
    },
    onError: (e) => toast.error('Delete failed', errorMessage(e)),
  })

  if (rec.isLoading)
    return (
      <div className="flex justify-center py-20">
        <Spinner />
      </div>
    )
  if (rec.isError || !rec.data) return <ErrorState body={errorMessage(rec.error)} onRetry={() => rec.refetch()} />
  const r = rec.data
  const body = cfg.body(r)
  return (
    <>
      <PageHeader
        back={
          <Link to={`/admin/${cfg.key}`} className="mb-3 inline-flex items-center gap-1.5 text-xs text-ink-2 hover:text-ink">
            <Icon name="arrowLeft" size={14} /> {cfg.title}
          </Link>
        }
        title={r.name}
        description={cfg.subtitle(r)}
        actions={<StatusBadge status={r.status} />}
      />
      <div className="grid gap-7 xl:grid-cols-[1fr_340px] xl:gap-8">
        <div className="space-y-7">
          <Card className="p-6 md:p-7">
            <dl className="grid gap-x-10 gap-y-4 text-sm sm:grid-cols-2">
              {cfg.detail(r).map(([k, v]) => (
                <div key={k} className="flex flex-col">
                  <dt className="text-xs text-ink-3">{k}</dt>
                  <dd className="mt-0.5">{v}</dd>
                </div>
              ))}
            </dl>
          </Card>
          <Card className="p-6 md:p-7">
            <h2 className="text-sm font-semibold tracking-wide text-ink-2 uppercase">{body.label}</h2>
            <p className="mt-3 text-[0.9375rem] leading-relaxed whitespace-pre-wrap">{body.text}</p>
          </Card>
          {cfg.key === 'applications' && r.has_resume ? (
            <Card className="flex items-center justify-between gap-6 p-6 md:p-7">
              <div className="flex items-center gap-3">
                <Icon name="file" size={22} className="text-accent" />
                <div>
                  <p className="text-sm font-medium">{String(r.resume_original_name || 'Résumé')}</p>
                  <p className="text-xs text-ink-2">Stored privately — only administrators can download it.</p>
                </div>
              </div>
              <a href={`${API_BASE}/admin/applications/${r.id}/resume/`} className="inline-flex h-9 items-center gap-2 rounded-[var(--radius-md)] bg-accent px-4 text-[0.8125rem] font-semibold text-on-accent hover:bg-accent-hover">
                <Icon name="download" size={14} /> Download
              </a>
            </Card>
          ) : null}
        </div>
        <aside className="space-y-5">
          <Card className="space-y-5 p-6">
            <FieldShell label="Status" htmlFor="sub-status">
              <select id="sub-status" value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>
                {cfg.statuses.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </FieldShell>
            <FieldShell label="Internal notes" htmlFor="sub-notes" help="Only visible to administrators.">
              <textarea id="sub-notes" rows={6} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} />
            </FieldShell>
            <Button size="sm" className="w-full" onClick={() => save.mutate()} loading={save.isPending}>
              Save changes
            </Button>
          </Card>
          <Card className="p-6">
            <Button size="sm" variant="danger" onClick={() => setConfirm(true)}>
              Delete {cfg.singular}
            </Button>
          </Card>
        </aside>
      </div>
      <ConfirmDialog open={confirm} title={`Delete this ${cfg.singular}?`} body="The submission and any attached files will be permanently removed." confirmLabel="Delete" loading={remove.isPending} onConfirm={() => remove.mutate()} onClose={() => setConfirm(false)} />
    </>
  )
}

export const InquiryList = () => <SubmissionList cfg={INQUIRIES} />
export const InquiryDetail = () => <SubmissionDetail cfg={INQUIRIES} />
export const ApplicationList = () => <SubmissionList cfg={APPLICATIONS} />
export const ApplicationDetail = () => <SubmissionDetail cfg={APPLICATIONS} />
