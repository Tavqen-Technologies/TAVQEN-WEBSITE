import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'

import { ErrorState, Spinner } from '../../components/ui/States'
import { api } from '../../lib/api'
import { PageHeader, errorMessage } from '../ui'
import { Panel, editPath, selectCls } from './shared'

interface PageSchema {
  path: string
  label: string
  kind: string
  kind_label: string
  types: (string | string[])[]
  blocks: Record<string, unknown>[]
  warnings: string[]
  conflicts: string[]
  has_custom: boolean
}

const strip = (b: Record<string, unknown>) => Object.fromEntries(Object.entries(b).filter(([k]) => k !== '_source'))

export function SeoStructuredDataPage() {
  const q = useQuery({ queryKey: ['admin', 'seo', 'structured-data'], queryFn: () => api.get<{ organization: Record<string, unknown>; pages: PageSchema[]; rules: string[] }>('/admin/seo/structured-data/') })
  const [open, setOpen] = useState<string | null>(null)
  const [filter, setFilter] = useState('')

  if (q.isLoading) return <Spinner />
  if (q.isError || !q.data) return <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} />
  const pages = q.data.pages.filter((p) => !filter || (filter === 'warnings' ? p.warnings.length : filter === 'custom' ? p.has_custom : p.kind === filter))

  return (
    <>
      <PageHeader
        title="Structured data"
        description="JSON-LD the site outputs for each published page, generated from CMS records. Inspect it here; add custom blocks per page in Page optimization → Structured data."
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Rules" className="lg:col-span-1">
          <ul className="list-disc space-y-2 pl-4 text-sm text-ink-2">
            {q.data.rules.map((r) => <li key={r}>{r}</li>)}
          </ul>
          <p className="mt-4 text-xs text-ink-3">
            Validate the live output with Google’s Rich Results Test or the Schema.org validator after publishing.
          </p>
        </Panel>
        <Panel title="Organization (home page)" description="Edit these values in SEO settings. Only verified information is used." className="lg:col-span-2" actions={<Link to="/admin/seo/settings" className="text-xs font-medium text-accent hover:underline">SEO settings</Link>}>
          <pre className="max-h-72 overflow-auto rounded-lg border border-line bg-canvas p-4 text-[0.75rem] leading-relaxed">{JSON.stringify(q.data.organization, null, 2)}</pre>
        </Panel>
      </div>

      <div className="mt-6 mb-3 flex items-center gap-3">
        <select value={filter} onChange={(e) => setFilter(e.target.value)} className={selectCls} aria-label="Filter pages">
          <option value="">All published pages</option>
          <option value="warnings">With notes</option>
          <option value="custom">With custom schema</option>
          <option value="page">Pages</option>
          <option value="product">Products</option>
          <option value="project">Projects</option>
          <option value="job">Job openings</option>
          <option value="legal">Legal pages</option>
        </select>
        <span className="text-xs text-ink-3">{pages.length} pages</span>
      </div>
      <ul className="space-y-3">
        {pages.map((p) => (
          <li key={p.path} className="rounded-xl border border-line bg-paper">
            <button type="button" onClick={() => setOpen(open === p.path ? null : p.path)} aria-expanded={open === p.path} className="flex w-full flex-wrap items-center justify-between gap-3 px-5 py-4 text-left">
              <span>
                <span className="font-medium">{p.label}</span> <span className="ml-1 font-mono text-xs text-ink-3">{p.path}</span>
              </span>
              <span className="flex flex-wrap items-center gap-1.5">
                {p.types.map((t, i) => (
                  <span key={i} className="rounded-full bg-mist px-2 py-0.5 text-[0.6875rem] text-ink-2">{Array.isArray(t) ? t.join(', ') : t}</span>
                ))}
                {p.has_custom && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[0.6875rem] text-accent">custom</span>}
                {p.warnings.length > 0 && <span className="rounded-full bg-warning-soft px-2 py-0.5 text-[0.6875rem] text-warning">{p.warnings.length} note{p.warnings.length > 1 ? 's' : ''}</span>}
              </span>
            </button>
            {open === p.path && (
              <div className="space-y-3 border-t border-line px-5 py-4">
                {p.conflicts.length > 0 && <p className="rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">Custom schema replaces the generated {p.conflicts.join(', ')} block.</p>}
                {p.warnings.map((w) => <p key={w} className="rounded-lg bg-mist px-3 py-2 text-xs text-ink-2">{w}</p>)}
                {p.blocks.map((b, i) => (
                  <div key={i}>
                    <p className="mb-1 text-xs text-ink-3">{String(b['@type'])} · {String(b._source)}</p>
                    <pre className="max-h-72 overflow-auto rounded-lg border border-line bg-canvas p-4 text-[0.75rem] leading-relaxed">{JSON.stringify(strip(b), null, 2)}</pre>
                  </div>
                ))}
                <Link to={editPath(p.path)} className="inline-block text-xs font-medium text-accent hover:underline">Edit this page’s SEO →</Link>
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}
