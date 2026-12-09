import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/Modal'
import { ErrorState, Spinner } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { ApiError, api } from '../../lib/api'
import { inputCls } from '../fields'
import { PageHeader, errorMessage, formatDate } from '../ui'
import { Panel, editPath, useSeoPerms } from './shared'

interface SitemapData {
  url: string
  generated_at: string
  generation: string
  included: { path: string; label: string; kind: string; loc: string; lastmod: string | null }[]
  excluded: { path: string; label: string; kind: string; reason: string; admin_url: string }[]
  notes: string[]
}
interface RobotsData {
  url: string
  served: string
  content: string
  is_default: boolean
  default: string
  versions: { id: number; note: string; is_active: boolean; created_at: string; created_by: string; content: string }[]
  can_edit: boolean
}
interface Validation { errors: string[]; warnings: string[]; full_block: boolean; preview: string }

export function SeoSitemapPage() {
  const perms = useSeoPerms()
  const qc = useQueryClient()
  const toast = useToast()
  const sitemap = useQuery({ queryKey: ['admin', 'seo', 'sitemap'], queryFn: () => api.get<SitemapData>('/admin/seo/sitemap/') })
  const robots = useQuery({ queryKey: ['admin', 'seo', 'robots'], queryFn: () => api.get<RobotsData>('/admin/seo/robots/') })
  const [text, setText] = useState('')
  const [note, setNote] = useState('')
  const [check, setCheck] = useState<Validation | null>(null)
  const [confirmBlock, setConfirmBlock] = useState<null | (() => void)>(null)

  useEffect(() => {
    if (robots.data) setText(robots.data.content)
  }, [robots.data])

  useEffect(() => {
    const t = window.setTimeout(() => {
      api.post<Validation>('/admin/seo/robots/validate/', { content: text }).then(setCheck).catch(() => setCheck(null))
    }, 400)
    return () => window.clearTimeout(t)
  }, [text])

  const save = useMutation({
    mutationFn: (confirm: boolean) => api.post<{ warnings: string[] }>('/admin/seo/robots/', { content: text, note, confirm_full_block: confirm }),
    onSuccess: () => {
      toast.success('robots.txt published', 'Crawlers will see the new rules on their next visit.')
      setNote('')
      qc.invalidateQueries({ queryKey: ['admin', 'seo', 'robots'] })
    },
    onError: (e) => {
      if (e instanceof ApiError && e.code === 'confirmation_required') {
        setConfirmBlock(() => () => save.mutate(true))
        return
      }
      toast.error('Not saved', errorMessage(e))
    },
  })
  const restore = useMutation({
    mutationFn: ({ id, confirm }: { id: number | 'default'; confirm?: boolean }) => api.post('/admin/seo/robots/restore/', { version_id: id, confirm_full_block: confirm }),
    onSuccess: () => {
      toast.success('Version restored')
      qc.invalidateQueries({ queryKey: ['admin', 'seo', 'robots'] })
    },
    onError: (e, vars) => {
      if (e instanceof ApiError && e.code === 'confirmation_required') {
        setConfirmBlock(() => () => restore.mutate({ ...vars, confirm: true }))
        return
      }
      toast.error('Not restored', errorMessage(e))
    },
  })

  const canEdit = perms.admin

  return (
    <>
      <PageHeader title="Sitemap & robots" description="The XML sitemap is generated from published, indexable content. robots.txt controls which paths crawlers may request." />

      {sitemap.isLoading ? (
        <Spinner />
      ) : sitemap.isError ? (
        <ErrorState body={errorMessage(sitemap.error)} onRetry={() => sitemap.refetch()} />
      ) : (
        <Panel
          title="XML sitemap"
          description={sitemap.data!.generation}
          actions={
            <a href="/sitemap.xml" target="_blank" rel="noopener" className="inline-flex h-8 items-center rounded-full border border-line px-3 text-xs font-medium hover:border-accent">
              Open sitemap.xml
            </a>
          }
        >
          <dl className="mb-6 grid gap-4 text-sm sm:grid-cols-4">
            <div><dt className="text-xs text-ink-3">Sitemap URL</dt><dd className="mt-1 font-mono text-xs break-all">{sitemap.data!.url}</dd></div>
            <div><dt className="text-xs text-ink-3">Checked</dt><dd className="mt-1">{formatDate(sitemap.data!.generated_at, true)}</dd></div>
            <div><dt className="text-xs text-ink-3">Included URLs</dt><dd className="mt-1 font-display text-2xl font-semibold">{sitemap.data!.included.length}</dd></div>
            <div><dt className="text-xs text-ink-3">Excluded URLs</dt><dd className="mt-1 font-display text-2xl font-semibold">{sitemap.data!.excluded.length}</dd></div>
          </dl>
          <div className="grid gap-6 lg:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-semibold tracking-wide text-ink-2 uppercase">Included</p>
              <ul className="max-h-96 divide-y divide-line overflow-y-auto rounded-lg border border-line text-sm">
                {sitemap.data!.included.map((r) => (
                  <li key={r.path} className="flex items-center justify-between gap-3 px-3.5 py-2">
                    <Link to={editPath(r.path)} className="truncate font-mono text-xs hover:text-accent">{r.path}</Link>
                    <span className="shrink-0 text-xs text-ink-3">{r.lastmod ?? '—'}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold tracking-wide text-ink-2 uppercase">Excluded — and why</p>
              {sitemap.data!.excluded.length === 0 ? (
                <p className="text-sm text-ink-2">Nothing excluded.</p>
              ) : (
                <ul className="max-h-96 divide-y divide-line overflow-y-auto rounded-lg border border-line text-sm">
                  {sitemap.data!.excluded.map((r) => (
                    <li key={r.path} className="px-3.5 py-2">
                      <Link to={editPath(r.path)} className="font-mono text-xs hover:text-accent">{r.path}</Link>
                      <p className="text-xs text-ink-3">{r.reason}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          <ul className="mt-5 list-disc space-y-1 pl-4 text-xs text-ink-3">
            {sitemap.data!.notes.map((n) => <li key={n}>{n}</li>)}
            <li>Which content types are included is set in <Link to="/admin/seo/settings" className="text-accent underline">SEO settings</Link>.</li>
          </ul>
        </Panel>
      )}

      <div className="mt-6">
        {robots.isLoading ? (
          <Spinner />
        ) : robots.isError ? (
          <ErrorState body={errorMessage(robots.error)} onRetry={() => robots.refetch()} />
        ) : (
          <Panel
            title="robots.txt"
            description={
              <>
                robots.txt controls <strong>crawling</strong>, not indexing. A blocked page can still appear in results if other sites link to it — use noindex in Page optimization to remove a page, and never block a page you want removed (crawlers must see its noindex).
              </>
            }
            actions={
              <a href="/robots.txt" target="_blank" rel="noopener" className="inline-flex h-8 items-center rounded-full border border-line px-3 text-xs font-medium hover:border-accent">
                Open robots.txt
              </a>
            }
          >
            {!canEdit && <p className="mb-4 rounded-lg bg-mist px-3.5 py-2.5 text-xs text-ink-2">Only a super administrator can change robots.txt.</p>}
            <div className="grid gap-6 lg:grid-cols-2">
              <div>
                <label htmlFor="robots-text" className="mb-1.5 block text-[0.8125rem] font-medium">Rules {robots.data!.is_default && <span className="font-normal text-ink-3">(safe default)</span>}</label>
                <textarea id="robots-text" rows={14} value={text} onChange={(e) => setText(e.target.value)} disabled={!canEdit} spellCheck={false} className={`${inputCls} font-mono text-[0.8125rem]`} />
                {check && (
                  <div className="mt-3 space-y-1.5">
                    {check.errors.map((e) => <p key={e} className="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">{e}</p>)}
                    {check.warnings.map((w) => <p key={w} className={`rounded-lg px-3 py-2 text-xs ${check.full_block ? 'bg-danger-soft text-danger' : 'bg-warning-soft text-warning'}`}>{w}</p>)}
                    {!check.errors.length && !check.warnings.length && <p className="text-xs text-success">Valid. No public pages are blocked.</p>}
                  </div>
                )}
                {canEdit && (
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Change note (optional)" className={`${inputCls} max-w-xs`} maxLength={240} />
                    <Button size="sm" onClick={() => save.mutate(false)} loading={save.isPending} disabled={!!check?.errors.length}>
                      Save & publish
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setText(robots.data!.default)}>
                      Load safe default
                    </Button>
                  </div>
                )}
              </div>
              <div>
                <p className="mb-1.5 text-[0.8125rem] font-medium">Preview of what will be served</p>
                <pre className="max-h-80 overflow-auto rounded-lg border border-line bg-canvas p-4 font-mono text-[0.8125rem] leading-relaxed">{check?.preview ?? robots.data!.served}</pre>
                <p className="mt-2 text-xs text-ink-3">The sitemap line is added automatically. Admin, API and system paths stay protected by authentication and noindex regardless of these rules.</p>
              </div>
            </div>

            <div className="mt-8">
              <p className="mb-2 text-xs font-semibold tracking-wide text-ink-2 uppercase">Change history</p>
              {robots.data!.versions.length === 0 ? (
                <p className="text-sm text-ink-2">No saved versions — the safe default is served.</p>
              ) : (
                <ul className="divide-y divide-line rounded-lg border border-line text-sm">
                  {robots.data!.versions.map((v) => (
                    <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
                      <span>
                        <span className="font-medium">#{v.id}</span> {v.note && <span className="text-ink-2">— {v.note}</span>}
                        <span className="ml-2 text-xs text-ink-3">{formatDate(v.created_at, true)} · {v.created_by}</span>
                        {v.is_active && <span className="ml-2 rounded-full bg-success-soft px-2 py-0.5 text-[0.6875rem] text-success">Live</span>}
                      </span>
                      <span className="flex gap-3">
                        <button type="button" className="text-xs text-ink-2 hover:text-accent" onClick={() => setText(v.content)}>Load into editor</button>
                        {canEdit && !v.is_active && (
                          <button type="button" className="text-xs font-medium text-accent hover:underline" onClick={() => restore.mutate({ id: v.id })}>Restore</button>
                        )}
                      </span>
                    </li>
                  ))}
                  {canEdit && !robots.data!.is_default && (
                    <li className="px-4 py-2.5">
                      <button type="button" className="text-xs font-medium text-accent hover:underline" onClick={() => restore.mutate({ id: 'default' })}>Restore the safe default</button>
                    </li>
                  )}
                </ul>
              )}
            </div>
          </Panel>
        )}
      </div>

      <ConfirmDialog
        open={!!confirmBlock}
        title="Block the entire site from search engines?"
        body="These rules tell every crawler not to visit any page. Existing results will go stale and new pages will not be discovered. Only do this for a private staging site."
        confirmLabel="Yes, block crawling"
        onClose={() => setConfirmBlock(null)}
        onConfirm={() => {
          const run = confirmBlock
          setConfirmBlock(null)
          run?.()
        }}
      />
    </>
  )
}
