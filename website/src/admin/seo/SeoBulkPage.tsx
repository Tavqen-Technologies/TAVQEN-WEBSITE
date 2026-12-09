import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { useToast } from '../../components/ui/Toast'
import { API_BASE, api } from '../../lib/api'
import { PageHeader, errorMessage } from '../ui'
import { Panel, useSeoPerms } from './shared'

interface PlanRow { line: number; path: string; label: string; changes: Record<string, { from: unknown; to: unknown }>; errors: string[]; skipped: string[]; warnings?: string[] }
interface Plan { mode: string; rows: PlanRow[]; summary: { rows: number; with_changes: number; errors: number }; csv: string }

const show = (v: unknown) => (Array.isArray(v) ? v.join('; ') : typeof v === 'boolean' ? (v ? 'yes' : 'no') : String(v ?? '')) || '∅'

export function SeoBulkPage() {
  const perms = useSeoPerms()
  const qc = useQueryClient()
  const toast = useToast()
  const [file, setFile] = useState<File | null>(null)
  const [mode, setMode] = useState<'fill_empty' | 'replace'>('fill_empty')
  const [plan, setPlan] = useState<Plan | null>(null)
  const [selected, setSelected] = useState<string[]>([])

  const preview = useMutation({
    mutationFn: () => {
      const fd = new FormData()
      fd.append('file', file!)
      fd.append('mode', mode)
      return api.post<Plan>('/admin/seo/bulk/preview/', fd)
    },
    onSuccess: (d) => {
      setPlan(d)
      setSelected(d.rows.filter((r) => !r.errors.length && Object.keys(r.changes).length).map((r) => r.path))
    },
    onError: (e) => toast.error('Could not read the file', errorMessage(e)),
  })
  const apply = useMutation({
    mutationFn: () => api.post<{ count: number }>('/admin/seo/bulk/apply/', { csv: plan!.csv, mode: plan!.mode, paths: selected, confirm: true }),
    onSuccess: (d) => {
      toast.success(`${d.count} pages updated`, 'Saved as SEO changes awaiting review — publish them from each page.')
      setPlan(null)
      setFile(null)
      qc.invalidateQueries({ queryKey: ['admin', 'seo'] })
    },
    onError: (e) => toast.error('Import failed', errorMessage(e)),
  })

  return (
    <>
      <PageHeader
        back={
          <Link to="/admin/seo/pages" className="mb-3 inline-flex items-center gap-1.5 text-xs text-ink-2 hover:text-ink">
            <Icon name="arrowLeft" size={14} /> Page optimization
          </Link>
        }
        title="Bulk SEO import & export"
        description="Export every page’s SEO to a spreadsheet, edit it, and import the approved changes. Nothing is saved until you review the preview and confirm."
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="1. Export">
          <p className="text-sm text-ink-2">Download all pages with their current SEO values. Use it as the import template.</p>
          <a href={`${API_BASE}/admin/seo/bulk/export/`} className="mt-4 inline-flex h-9 items-center rounded-full border border-line bg-paper px-4 text-[0.8125rem] font-medium hover:border-accent">
            Download CSV
          </a>
        </Panel>
        <Panel title="2. Upload changes" className="lg:col-span-2" description="Columns: path (required), seo_title, meta_description, canonical_url, focus_keyword, secondary_keywords (separated by ;), og_title, og_description, noindex, nofollow, notes. Blank cells never change anything; write [clear] to empty a field.">
          {!perms.publish && <p className="mb-4 rounded-lg bg-mist px-3.5 py-2.5 text-xs text-ink-2">You can preview a file; an administrator applies imports.</p>}
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label htmlFor="bulk-file" className="mb-1.5 block text-[0.8125rem] font-medium">CSV file (UTF-8)</label>
              <input id="bulk-file" type="file" accept=".csv,text/csv" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setPlan(null) }} className="text-xs" />
            </div>
            <fieldset>
              <legend className="mb-1.5 text-[0.8125rem] font-medium">Existing values</legend>
              <label className="mr-4 text-sm"><input type="radio" checked={mode === 'fill_empty'} onChange={() => setMode('fill_empty')} /> Only fill empty fields</label>
              <label className="text-sm"><input type="radio" checked={mode === 'replace'} onChange={() => setMode('replace')} /> Replace with file values</label>
            </fieldset>
            <Button size="sm" disabled={!file} loading={preview.isPending} onClick={() => preview.mutate()}>Preview changes</Button>
          </div>
        </Panel>
      </div>

      {plan && (
        <Panel
          title="3. Review and confirm"
          className="mt-6"
          description={`${plan.summary.rows} rows · ${plan.summary.with_changes} with changes · ${plan.summary.errors} with errors. Imported values become SEO drafts marked “Needs review”; nothing goes live until published.`}
          actions={
            perms.publish ? (
              <Button size="sm" disabled={!selected.length} loading={apply.isPending} onClick={() => apply.mutate()}>
                Apply {selected.length} page{selected.length === 1 ? '' : 's'}
              </Button>
            ) : undefined
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="text-xs text-ink-2">
                <tr className="border-b border-line">
                  <th className="w-8 py-2" />
                  <th className="py-2 pr-3 font-medium">Line / page</th>
                  <th className="py-2 font-medium">Changes</th>
                </tr>
              </thead>
              <tbody>
                {plan.rows.map((r) => {
                  const ok = !r.errors.length && Object.keys(r.changes).length > 0
                  return (
                    <tr key={`${r.line}-${r.path}`} className="border-b border-line/70 align-top">
                      <td className="py-2.5">
                        <input type="checkbox" disabled={!ok || !perms.publish} checked={selected.includes(r.path)} onChange={(e) => setSelected((s) => (e.target.checked ? [...s, r.path] : s.filter((p) => p !== r.path)))} aria-label={`Apply ${r.path}`} />
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className="text-xs text-ink-3">#{r.line}</span> <span className="font-mono text-xs">{r.path || '—'}</span>
                        {r.label && <p className="text-xs text-ink-2">{r.label}</p>}
                      </td>
                      <td className="py-2.5 text-xs">
                        {r.errors.map((e) => <p key={e} className="text-danger">{e}</p>)}
                        {(r.warnings ?? []).map((w) => <p key={w} className="text-warning">{w}</p>)}
                        {Object.entries(r.changes).map(([k, c]) => (
                          <p key={k}><span className="text-ink-3">{k}:</span> <del className="text-ink-3">{show(c.from)}</del> → <ins className="no-underline text-ink">{show(c.to)}</ins></p>
                        ))}
                        {r.skipped.length > 0 && <p className="text-ink-3">Kept: {r.skipped.join(', ')}</p>}
                        {!r.errors.length && !Object.keys(r.changes).length && <p className="text-ink-3">No changes</p>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </>
  )
}
