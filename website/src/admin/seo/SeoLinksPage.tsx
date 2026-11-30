import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import { Badge, ErrorState, Spinner } from '../../components/ui/States'
import { api } from '../../lib/api'
import { PageHeader, errorMessage } from '../ui'
import { Metric, SourceTag } from './insights'
import { Panel, editPath, selectCls } from './shared'

interface LinkRow {
  path: string
  label: string
  kind: string
  kind_label: string
  inbound: number
  inbound_site_wide: number
  inbound_pages: number
  outbound: number
  broken: number
  orphan: boolean
  many_outbound: boolean
  suggestions: { path: string; label: string; why: string }[]
}
interface Links {
  pages: LinkRow[]
  summary: { pages: number; orphans: number; few_inbound: number; many_outbound: number; broken_links: number }
  rules: string[]
}

export function SeoLinksPage() {
  const q = useQuery({ queryKey: ['admin', 'seo', 'links'], queryFn: () => api.get<Links>('/admin/seo/links/') })
  const [filter, setFilter] = useState('')
  const [search, setSearch] = useState('')
  const rows = useMemo(() => {
    const s = search.trim().toLowerCase()
    return (q.data?.pages ?? []).filter((r) => {
      if (filter === 'orphan' && !r.orphan) return false
      if (filter === 'few' && !(r.inbound <= 1)) return false
      if (filter === 'many' && !r.many_outbound) return false
      if (filter === 'broken' && !r.broken) return false
      if (filter === 'suggestions' && !r.suggestions.length) return false
      return !s || `${r.label} ${r.path}`.toLowerCase().includes(s)
    })
  }, [q.data, filter, search])

  if (q.isLoading) return <Spinner label="Reading the link graph" />
  if (q.isError || !q.data) return <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} />
  const sum = q.data.summary

  return (
    <>
      <PageHeader title="Internal linking" description="How published pages link to each other, based on the links the CMS manages. Suggestions are for review; nothing is inserted into content automatically." />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Metric label="Published pages" value={sum.pages} />
        <Metric label="No incoming links" value={sum.orphans} tone={sum.orphans ? 'bad' : 'default'} hint="Excluding the home page" />
        <Metric label="One incoming link at most" value={sum.few_inbound} />
        <Metric label="Many outgoing links" value={sum.many_outbound} />
        <Metric label="Broken internal links" value={sum.broken_links} tone={sum.broken_links ? 'bad' : 'default'} to="/admin/seo/audit?code=broken_internal_link" />
      </div>

      <Panel title="Pages" actions={<SourceTag source="engine" />} className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center gap-2.5">
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search pages" aria-label="Search pages" className={`${selectCls} w-56`} />
          <select value={filter} onChange={(e) => setFilter(e.target.value)} className={selectCls} aria-label="Filter">
            <option value="">All pages</option>
            <option value="orphan">No incoming links</option>
            <option value="few">One incoming link at most</option>
            <option value="many">Many outgoing links</option>
            <option value="broken">With broken links</option>
            <option value="suggestions">With link suggestions</option>
          </select>
          <span className="ml-auto text-xs text-ink-3">{rows.length} pages</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-line text-xs text-ink-2">
              <tr>
                <th className="py-2.5 pr-3 font-medium">Page</th>
                <th className="py-2.5 pr-3 text-right font-medium">Incoming</th>
                <th className="py-2.5 pr-3 text-right font-medium">Outgoing</th>
                <th className="py-2.5 pr-3 font-medium">Notes</th>
                <th className="py-2.5 font-medium">Suggested links to review</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={5} className="py-10 text-center text-ink-2">No pages match.</td></tr>}
              {rows.map((r) => (
                <tr key={r.path} className="border-b border-line/70 align-top">
                  <td className="py-3 pr-3">
                    <Link to={`${editPath(r.path)}#links`} className="font-medium hover:text-accent">{r.label}</Link>
                    <p className="font-mono text-[0.6875rem] text-ink-3">{r.path} · {r.kind_label}</p>
                  </td>
                  <td className="py-3 pr-3 text-right tabular-nums">
                    {r.inbound}
                    {r.inbound > 0 && <p className="text-[0.6875rem] text-ink-3">{r.inbound_pages} page{r.inbound_pages === 1 ? '' : 's'}{r.inbound_site_wide ? ` · ${r.inbound_site_wide} site-wide` : ''}</p>}
                  </td>
                  <td className="py-3 pr-3 text-right tabular-nums">{r.outbound}</td>
                  <td className="py-3 pr-3">
                    <div className="flex flex-wrap gap-1">
                      {r.orphan && <Badge tone="warning">No incoming links</Badge>}
                      {r.many_outbound && <Badge tone="muted">Many outgoing</Badge>}
                      {r.broken > 0 && <Badge tone="danger">{r.broken} broken</Badge>}
                      {!r.orphan && !r.many_outbound && !r.broken && <span className="text-xs text-ink-3">—</span>}
                    </div>
                  </td>
                  <td className="py-3">
                    {r.suggestions.length === 0 ? <span className="text-xs text-ink-3">—</span> : (
                      <ul className="space-y-1">
                        {r.suggestions.map((s) => (
                          <li key={s.path} className="text-xs">
                            <Link to={editPath(s.path)} className="font-medium hover:text-accent">{s.label}</Link>
                            <span className="text-ink-3"> · {s.why}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel title="How this is worked out" className="mt-6">
        <ul className="list-disc space-y-1.5 pl-4 text-sm text-ink-2">
          {q.data.rules.map((r) => <li key={r}>{r}</li>)}
        </ul>
      </Panel>
    </>
  )
}
