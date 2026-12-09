import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { ConfirmDialog } from '../../components/ui/Modal'
import { ErrorState, Spinner } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { ApiError, api } from '../../lib/api'
import type { Media } from '../../lib/types'
import { MediaPicker, inputCls } from '../fields'
import { PageHeader, StatusBadge, errorMessage, formatDate, humanize } from '../ui'
import { CharGuide, Help, Panel, SearchPreview, SeverityBadge, SocialPreview, WorkflowBadge, editPath, useSeoPerms } from './shared'

type MediaRef = { id: number; url: string; alt_text?: string } | null

interface Values {
  title: string
  description: string
  canonical_url: string
  og_image: MediaRef
  focus_keyword: string
  secondary_keywords: string[]
  notes: string
  noindex: boolean
  nofollow: boolean
  max_snippet: number | null
  max_image_preview: string
  max_video_preview: number | null
  og_title: string
  og_description: string
  og_type: string
  twitter_card: string
  twitter_title: string
  twitter_description: string
  twitter_image: MediaRef
  custom_json_ld: string
}

const EMPTY: Values = {
  title: '', description: '', canonical_url: '', og_image: null, focus_keyword: '', secondary_keywords: [], notes: '',
  noindex: false, nofollow: false, max_snippet: null, max_image_preview: '', max_video_preview: null, og_title: '',
  og_description: '', og_type: '', twitter_card: '', twitter_title: '', twitter_description: '', twitter_image: null, custom_json_ld: '',
}

interface LinkRef { from: string; from_label: string; to: string; where: string; edit_url: string; reason?: string }
interface Meta { title: string; description: string; canonical: string; robots: string; noindex_reason: string; directives: { noindex: boolean }; sources: Record<string, string> }
interface Detail {
  entry: { path: string; kind: string; kind_label: string; label: string; status: string; public: boolean; admin_url: string; slug: string; h1: string; updated_at: string; url: string }
  defaults: {
    title: string; title_source: string; description: string; description_source: string; image: MediaRef; site_name: string
    title_template: string; site_description: string; site_image: MediaRef; fallback_image: string; base_url: string
    robots_defaults: { max_snippet: number | null; max_image_preview: string; max_video_preview: number | null; discourage_indexing: boolean }
  }
  record: (Record<string, unknown> & { id: number; workflow_status: string; has_unpublished_changes: boolean; is_live: boolean; assigned_to: { name: string } | null; updated_by: { name: string } | null; approved_by: { name: string } | null; published_by: { name: string } | null; published_at: string | null; approved_at: string | null; submitted_at: string | null; updated_at: string }) | null
  live: Meta
  working: Meta
  structured_data: { blocks: Record<string, unknown>[]; warnings: string[]; conflicts: string[] }
  duplicate_title_paths: string[]
  links: { inbound: LinkRef[]; outbound: LinkRef[]; broken: LinkRef[]; suggestions: { path: string; label: string; kind: string; why: string }[] }
  issues: { id: number; code: string; severity: string; message: string; status: string; check: { title: string; why: string; fix: string; category: string } }[]
  history: { id: number; actor_email: string; action: string; action_label: string; changes: Record<string, unknown>; created_at: string }[]
  permissions: { publish: boolean; technical: boolean }
}

const TABS = [
  { id: 'search', label: 'Search appearance' },
  { id: 'keywords', label: 'Keywords & guidance' },
  { id: 'indexing', label: 'Indexing' },
  { id: 'social', label: 'Social sharing' },
  { id: 'canonical', label: 'Canonical & URL' },
  { id: 'schema', label: 'Structured data' },
  { id: 'links', label: 'Internal linking' },
  { id: 'issues', label: 'Audit findings' },
  { id: 'history', label: 'Revision history' },
] as const
type TabId = (typeof TABS)[number]['id']

function fromRecord(rec: Detail['record']): Values {
  if (!rec) return EMPTY
  const v = { ...EMPTY }
  for (const k of Object.keys(EMPTY) as (keyof Values)[]) {
    if (k in rec && rec[k] !== undefined) (v as Record<string, unknown>)[k] = rec[k] ?? EMPTY[k]
  }
  v.custom_json_ld = rec.custom_json_ld ? JSON.stringify(rec.custom_json_ld, null, 2) : ''
  return v
}

function applyTemplate(title: string, site: string, template: string) {
  if (!title) return ''
  if (site && title.toLowerCase().includes(site.toLowerCase())) return title
  return (template || '{title} | {site_name}').replace('{title}', title).replace('{site_name}', site)
}

function NumberField({ value, onChange, disabled, id }: { value: number | null; onChange: (v: number | null) => void; disabled?: boolean; id: string }) {
  return (
    <input id={id} type="number" min={-1} value={value ?? ''} disabled={disabled} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))} className={`${inputCls} max-w-[10rem]`} placeholder="Default" />
  )
}

function Label({ htmlFor, children, hint }: { htmlFor?: string; children: React.ReactNode; hint?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 flex items-baseline justify-between gap-3 text-[0.8125rem] font-medium text-ink">
      <span>{children}</span>
      {hint && <span className="text-[0.6875rem] font-normal text-ink-3">{hint}</span>}
    </label>
  )
}

export function SeoPageEditor() {
  const [params] = useSearchParams()
  const path = params.get('path') || '/'
  const perms = useSeoPerms()
  const qc = useQueryClient()
  const toast = useToast()
  const [tab, setTab] = useState<TabId>('search')
  const [values, setValues] = useState<Values>(EMPTY)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [confirm, setConfirm] = useState<{ items: string[]; run: () => void } | null>(null)
  const [schemaPreview, setSchemaPreview] = useState<Detail['structured_data'] | null>(null)
  const q = useQuery({ queryKey: ['admin', 'seo', 'page', path], queryFn: () => api.get<Detail>('/admin/seo/pages/detail/', { path }) })

  useEffect(() => {
    if (q.data) {
      setValues(fromRecord(q.data.record))
      setSchemaPreview(null)
    }
  }, [q.data])

  const set = <K extends keyof Values>(k: K, v: Values[K]) => setValues((s) => ({ ...s, [k]: v }))
  const technicalLocked = !perms.publish

  const payload = (extra: Record<string, unknown>) => ({
    path,
    ...values,
    og_image: values.og_image?.id ?? null,
    twitter_image: values.twitter_image?.id ?? null,
    custom_json_ld: values.custom_json_ld.trim() || null,
    ...extra,
  })

  const onDone = (msg: string) => {
    setErrors({})
    toast.success(msg)
    qc.invalidateQueries({ queryKey: ['admin', 'seo'] })
  }

  const handleError = (e: unknown, retry: () => void) => {
    if (e instanceof ApiError && e.code === 'confirmation_required') {
      const items = (e.fields?.confirm as string[] | undefined) ?? [e.message]
      setConfirm({ items: Array.isArray(items) ? items : [String(items)], run: retry })
      return
    }
    const f: Record<string, string> = {}
    if (e instanceof ApiError) for (const [k, v] of Object.entries(e.fields ?? {})) f[k] = Array.isArray(v) ? String(v[0]) : String(v)
    setErrors(f)
    toast.error('Could not save', errorMessage(e))
  }

  const save = useMutation({
    mutationFn: (vars: { intent: 'save' | 'submit' | 'publish'; confirm?: boolean }) => api.post('/admin/seo/pages/save/', payload(vars)),
    onSuccess: (_d, vars) => onDone(vars.intent === 'publish' ? 'SEO published — the live site now uses these values' : vars.intent === 'submit' ? 'Submitted for review' : 'Draft saved (not live yet)'),
    onError: (e, vars) => handleError(e, () => save.mutate({ ...vars, confirm: true })),
  })

  const transition = useMutation({
    mutationFn: (vars: { action: string; confirm?: boolean }) => api.post('/admin/seo/pages/transition/', { path, ...vars }),
    onSuccess: (_d, vars) => onDone(
      { publish: 'Published', approve: 'Approved', request_changes: 'Sent back to draft', discard: 'Changes discarded', unpublish: 'Reverted to content defaults', submit: 'Submitted for review' }[vars.action] ?? 'Updated',
    ),
    onError: (e, vars) => handleError(e, () => transition.mutate({ ...vars, confirm: true })),
  })

  const previewSchema = useMutation({
    mutationFn: () => api.post<{ structured_data: Detail['structured_data']; errors: Record<string, string[]> }>('/admin/seo/pages/preview/', payload({})),
    onSuccess: (d) => {
      setSchemaPreview(d.structured_data)
      setErrors((s) => ({ ...s, custom_json_ld: d.errors.custom_json_ld ? String(d.errors.custom_json_ld[0] ?? d.errors.custom_json_ld) : '' }))
    },
  })

  if (q.isLoading) return <Spinner label="Loading page SEO" />
  if (q.isError || !q.data) return <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} />
  const d = q.data
  const rec = d.record
  const def = d.defaults

  // Live previews (client side, mirrors the server's fallback order).
  const rawTitle = values.title.trim() || def.title
  const fullTitle = rawTitle ? applyTemplate(rawTitle, def.site_name, def.title_template) : d.working.title
  const description = values.description.trim() || def.description || def.site_description
  const image = values.og_image?.url || def.image?.url || def.site_image?.url || def.fallback_image
  const ogTitle = values.og_title.trim() || fullTitle
  const ogDesc = values.og_description.trim() || description
  const twImage = values.twitter_image?.url || image
  const twTitle = values.twitter_title.trim() || ogTitle
  const twDesc = values.twitter_description.trim() || ogDesc
  const canonicalElsewhere = !!values.canonical_url.trim() && values.canonical_url.trim().replace(/\/$/, '') !== d.entry.url.replace(/\/$/, '')
  const busy = save.isPending || transition.isPending
  const status = rec?.workflow_status ?? ''

  return (
    <>
      <PageHeader
        back={
          <Link to="/admin/seo/pages" className="mb-3 inline-flex items-center gap-1.5 text-xs text-ink-2 hover:text-ink">
            <Icon name="arrowLeft" size={14} /> Page optimization
          </Link>
        }
        title={d.entry.label}
        description={`${d.entry.kind_label} · ${d.entry.path}`}
        actions={
          <>
            {d.entry.public && (
              <a href={d.entry.path} target="_blank" rel="noopener" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-paper px-3.5 text-[0.8125rem] font-medium hover:border-ink/30">
                View page <Icon name="external" size={13} />
              </a>
            )}
            {d.entry.admin_url && (
              <Link to={d.entry.admin_url} className="inline-flex h-9 items-center rounded-full border border-line bg-paper px-3.5 text-[0.8125rem] font-medium hover:border-ink/30">
                Edit content
              </Link>
            )}
          </>
        }
      />

      {/* Workflow bar */}
      <div className="mb-6 flex flex-col gap-4 rounded-xl border border-line bg-paper px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-ink-2">
          <span className="flex items-center gap-2">SEO status <WorkflowBadge status={status} /></span>
          {d.entry.status !== 'unknown' && <span className="flex items-center gap-2">Content <StatusBadge status={d.entry.status} /></span>}
          {rec?.has_unpublished_changes && <span className="font-medium text-warning">Changes not live yet</span>}
          {rec?.assigned_to && <span>Assigned to {rec.assigned_to.name}</span>}
          {rec?.published_at && <span>Published {formatDate(rec.published_at, true)}{rec.published_by ? ` by ${rec.published_by.name}` : ''}</span>}
          {!rec && <span>Using content defaults — nothing saved yet.</span>}
        </div>
        <div className="flex flex-wrap gap-2">
          {rec && status !== 'published' && (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => transition.mutate({ action: 'discard' })}>
              Discard changes
            </Button>
          )}
          <Button size="sm" variant="secondary" disabled={busy} loading={save.isPending && save.variables?.intent === 'save'} onClick={() => save.mutate({ intent: 'save' })}>
            Save draft
          </Button>
          {status !== 'needs_review' && (
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => save.mutate({ intent: 'submit' })}>
              Submit for review
            </Button>
          )}
          {perms.publish && status === 'needs_review' && (
            <>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => transition.mutate({ action: 'request_changes' })}>
                Request changes
              </Button>
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => transition.mutate({ action: 'approve' })}>
                Approve
              </Button>
            </>
          )}
          {perms.publish && (
            <Button size="sm" disabled={busy} loading={save.isPending && save.variables?.intent === 'publish'} onClick={() => save.mutate({ intent: 'publish' })}>
              Save & publish
            </Button>
          )}
        </div>
      </div>
      {!perms.publish && (
        <p className="mb-6 rounded-lg border border-line bg-mist px-4 py-3 text-xs text-ink-2">
          You can edit and submit SEO changes. An administrator reviews and publishes them; nothing you save reaches the live site until then.
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-[13rem_1fr]">
        <nav aria-label="SEO sections" className="xl:sticky xl:top-24 xl:self-start">
          <ul className="flex gap-1 overflow-x-auto pb-2 xl:flex-col xl:pb-0">
            {TABS.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => setTab(t.id)}
                  aria-current={tab === t.id ? 'page' : undefined}
                  className={`w-full rounded-lg px-3 py-2 text-left text-[0.8125rem] whitespace-nowrap transition-colors ${tab === t.id ? 'bg-accent-soft font-semibold text-accent' : 'text-ink-2 hover:bg-raised hover:text-ink'}`}
                >
                  {t.label}
                  {t.id === 'issues' && d.issues.length > 0 && <span className="ml-1.5 rounded-full bg-warning-soft px-1.5 text-[0.6875rem] text-warning">{d.issues.length}</span>}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 space-y-6">
          {tab === 'search' && (
            <>
              <Panel title="Search appearance" description="What searchers see in results. Leave a field empty to use the content’s own value shown under it.">
                <div className="space-y-6">
                  <div>
                    <Label htmlFor="seo-title" hint={`Template: ${def.title_template}`}>SEO title</Label>
                    <input id="seo-title" value={values.title} onChange={(e) => set('title', e.target.value)} className={inputCls} placeholder={def.title || 'Site default title'} maxLength={200} />
                    <CharGuide value={fullTitle} low={30} high={60} kind="title" />
                    <Help>
                      Fallback: “{def.title || '—'}” <span className="text-ink-3">({def.title_source || 'site default'})</span>. The full title including the site name is counted.
                    </Help>
                    {errors.title && <p className="mt-1 text-xs text-danger">{errors.title}</p>}
                    {d.duplicate_title_paths.length > 0 && (
                      <p className="mt-2 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">
                        The saved title is also used by {d.duplicate_title_paths.slice(0, 4).join(', ')}. Make it specific to this page.
                      </p>
                    )}
                  </div>
                  <div>
                    <Label htmlFor="seo-desc">Meta description</Label>
                    <textarea id="seo-desc" rows={3} value={values.description} onChange={(e) => set('description', e.target.value)} className={inputCls} placeholder={def.description || def.site_description} maxLength={400} />
                    <CharGuide value={description} low={70} high={160} kind="description" />
                    <Help>
                      Fallback: {def.description ? `“${def.description.slice(0, 120)}${def.description.length > 120 ? '…' : ''}” (${def.description_source})` : <strong className="text-warning">none — the site default description would be used, which duplicates other pages.</strong>}
                    </Help>
                    {errors.description && <p className="mt-1 text-xs text-danger">{errors.description}</p>}
                  </div>
                </div>
              </Panel>
              <Panel title="Search result preview" description="Updates as you type.">
                <SearchPreview siteName={def.site_name} url={values.canonical_url.trim() || d.entry.url} title={fullTitle} description={description} noindex={values.noindex || !d.entry.public} />
              </Panel>
            </>
          )}

          {tab === 'keywords' && (
            <Panel title="Keywords & content guidance" description="Planning fields for the team. They are never output as a meta keywords tag and do not affect the page by themselves.">
              <div className="space-y-6">
                <div>
                  <Label htmlFor="seo-focus">Focus query</Label>
                  <input id="seo-focus" value={values.focus_keyword} onChange={(e) => set('focus_keyword', e.target.value)} className={inputCls} placeholder="e.g. pdf editor for windows" maxLength={120} />
                  <Help>The main search this page should answer.</Help>
                </div>
                <div>
                  <Label htmlFor="seo-secondary" hint="Comma separated">Secondary queries or topics</Label>
                  <input
                    id="seo-secondary"
                    defaultValue={values.secondary_keywords.join(', ')}
                    key={values.secondary_keywords.join('|')}
                    onBlur={(e) => set('secondary_keywords', e.target.value.split(',').map((s) => s.trim()).filter(Boolean))}
                    className={inputCls}
                  />
                </div>
                <div>
                  <Label htmlFor="seo-notes">Team notes</Label>
                  <textarea id="seo-notes" rows={4} value={values.notes} onChange={(e) => set('notes', e.target.value)} className={inputCls} placeholder="Context, decisions, open questions…" />
                  <Help>Internal only — never shown on the website.</Help>
                </div>
                {values.focus_keyword.trim() && (
                  <div className="rounded-lg bg-mist p-4 text-xs leading-relaxed text-ink-2">
                    <p className="font-semibold text-ink">Editorial check for “{values.focus_keyword.trim()}”</p>
                    <ul className="mt-2 space-y-1">
                      {[
                        ['SEO title', fullTitle],
                        ['Meta description', description],
                        ['Main heading (H1)', d.entry.h1],
                      ].map(([label, text]) => {
                        const words = values.focus_keyword.toLowerCase().split(/\s+/).filter((w) => w.length > 2)
                        const hit = words.length > 0 && words.every((w) => (text || '').toLowerCase().includes(w))
                        return (
                          <li key={label}>
                            {hit ? '✓' : '○'} {label} {hit ? 'mentions the topic' : 'does not mention every word of the topic'}
                          </li>
                        )
                      })}
                    </ul>
                    <p className="mt-2 text-ink-3">A writing aid only: write naturally for people. Repeating words does not improve rankings.</p>
                  </div>
                )}
              </div>
            </Panel>
          )}

          {tab === 'indexing' && (
            <Panel
              title="Indexing & crawling"
              description={
                <>
                  Controls the page’s robots meta tag. <strong>Indexing</strong> decides whether the page can appear in results; robots.txt only controls <em>crawling</em> and is not a way to remove a page.
                </>
              }
            >
              {technicalLocked && <p className="mb-5 rounded-lg bg-mist px-3.5 py-2.5 text-xs text-ink-2">Only administrators can change indexing settings.</p>}
              {!d.entry.public && (
                <p className="mb-5 rounded-lg bg-warning-soft px-3.5 py-2.5 text-xs text-warning">
                  This content is {d.entry.status} — it is always noindex and not in the sitemap until it is published.
                </p>
              )}
              {def.robots_defaults.discourage_indexing && (
                <p className="mb-5 rounded-lg bg-danger-soft px-3.5 py-2.5 text-xs text-danger">Site-wide indexing is disabled in SEO settings, so every page is noindex.</p>
              )}
              <div className="space-y-5">
                <label className="flex items-start gap-3">
                  <input type="checkbox" className="mt-1" checked={!values.noindex} disabled={technicalLocked} onChange={(e) => set('noindex', !e.target.checked)} />
                  <span>
                    <span className="text-sm font-medium">Allow search engines to show this page (index)</span>
                    <Help>Turning this off adds “noindex”: the page is removed from search results and from the sitemap. Publishing that change asks for confirmation.</Help>
                  </span>
                </label>
                <label className="flex items-start gap-3">
                  <input type="checkbox" className="mt-1" checked={!values.nofollow} disabled={technicalLocked} onChange={(e) => set('nofollow', !e.target.checked)} />
                  <span>
                    <span className="text-sm font-medium">Let search engines follow links on this page (follow)</span>
                    <Help>“nofollow” stops link signals from this page. Rarely needed on your own site.</Help>
                  </span>
                </label>
                <div className="grid gap-5 sm:grid-cols-3">
                  <div>
                    <Label htmlFor="seo-snippet">Max snippet</Label>
                    <NumberField id="seo-snippet" value={values.max_snippet} disabled={technicalLocked} onChange={(v) => set('max_snippet', v)} />
                    <Help>Characters of text in results. -1 no limit, 0 none. Default: {def.robots_defaults.max_snippet ?? 'search engine decides'}.</Help>
                  </div>
                  <div>
                    <Label htmlFor="seo-imgprev">Max image preview</Label>
                    <select id="seo-imgprev" value={values.max_image_preview} disabled={technicalLocked} onChange={(e) => set('max_image_preview', e.target.value)} className={inputCls}>
                      <option value="">Default ({def.robots_defaults.max_image_preview || 'search engine decides'})</option>
                      <option value="none">None</option>
                      <option value="standard">Standard</option>
                      <option value="large">Large</option>
                    </select>
                    <Help>“Large” allows big image previews (e.g. Google Discover).</Help>
                  </div>
                  <div>
                    <Label htmlFor="seo-vidprev">Max video preview</Label>
                    <NumberField id="seo-vidprev" value={values.max_video_preview} disabled={technicalLocked} onChange={(v) => set('max_video_preview', v)} />
                    <Help>Seconds. -1 no limit.</Help>
                  </div>
                </div>
                <div className="rounded-lg border border-line bg-canvas px-4 py-3 text-xs">
                  <p className="text-ink-3">Live robots tag now</p>
                  <code className="mt-1 block font-mono text-[0.75rem] text-ink">&lt;meta name="robots" content="{d.live.robots}"&gt;</code>
                  {d.live.noindex_reason && <p className="mt-1.5 text-warning">Excluded: {d.live.noindex_reason}</p>}
                </div>
              </div>
            </Panel>
          )}

          {tab === 'social' && (
            <>
              <Panel title="Social sharing" description="How the page looks when shared on LinkedIn, X, Slack, WhatsApp and similar. Empty fields fall back to the search title, description and the content image.">
                <div className="grid gap-6 lg:grid-cols-2">
                  <div className="space-y-5">
                    <p className="text-xs font-semibold tracking-wide text-ink-2 uppercase">Open Graph</p>
                    <div>
                      <Label htmlFor="og-title">Title</Label>
                      <input id="og-title" value={values.og_title} onChange={(e) => set('og_title', e.target.value)} className={inputCls} placeholder={fullTitle} maxLength={200} />
                    </div>
                    <div>
                      <Label htmlFor="og-desc">Description</Label>
                      <textarea id="og-desc" rows={3} value={values.og_description} onChange={(e) => set('og_description', e.target.value)} className={inputCls} placeholder={description} maxLength={400} />
                    </div>
                    <div>
                      <Label>Image</Label>
                      <MediaPicker value={values.og_image as Media | null} onChange={(m) => set('og_image', m ? { id: m.id, url: m.url, alt_text: m.alt_text } : null)} />
                      <Help>Recommended 1200 × 630 px. Fallback: {def.image ? 'the content’s cover image' : def.site_image ? 'the site default social image' : 'the built-in Tavqen image'}.</Help>
                    </div>
                    <div>
                      <Label htmlFor="og-type">Type</Label>
                      <select id="og-type" value={values.og_type} onChange={(e) => set('og_type', e.target.value)} className={inputCls}>
                        <option value="">Default ({['product', 'project', 'job'].includes(d.entry.kind) ? 'article' : 'website'})</option>
                        <option value="website">website</option>
                        <option value="article">article</option>
                      </select>
                    </div>
                  </div>
                  <div className="space-y-5">
                    <p className="text-xs font-semibold tracking-wide text-ink-2 uppercase">X (Twitter)</p>
                    <div>
                      <Label htmlFor="tw-card">Card type</Label>
                      <select id="tw-card" value={values.twitter_card} onChange={(e) => set('twitter_card', e.target.value)} className={inputCls}>
                        <option value="">Default (large image)</option>
                        <option value="summary_large_image">Summary with large image</option>
                        <option value="summary">Summary (small image)</option>
                      </select>
                    </div>
                    <div>
                      <Label htmlFor="tw-title">Title</Label>
                      <input id="tw-title" value={values.twitter_title} onChange={(e) => set('twitter_title', e.target.value)} className={inputCls} placeholder={ogTitle} maxLength={200} />
                    </div>
                    <div>
                      <Label htmlFor="tw-desc">Description</Label>
                      <textarea id="tw-desc" rows={3} value={values.twitter_description} onChange={(e) => set('twitter_description', e.target.value)} className={inputCls} placeholder={ogDesc} maxLength={400} />
                    </div>
                    <div>
                      <Label>Image</Label>
                      <MediaPicker value={values.twitter_image as Media | null} onChange={(m) => set('twitter_image', m ? { id: m.id, url: m.url, alt_text: m.alt_text } : null)} />
                      <Help>Leave empty to reuse the Open Graph image.</Help>
                    </div>
                  </div>
                </div>
              </Panel>
              <Panel title="Share previews" description="Approximate — each platform crops and caches differently.">
                <div className="grid gap-6 md:grid-cols-2">
                  <SocialPreview label="LinkedIn / Facebook / Slack" image={image} title={ogTitle} description={ogDesc} url={d.entry.url} />
                  <SocialPreview label="X" image={twImage} title={twTitle} description={twDesc} url={d.entry.url} large={values.twitter_card !== 'summary'} />
                </div>
              </Panel>
            </>
          )}

          {tab === 'canonical' && (
            <Panel title="Canonical & URL" description="The canonical URL tells search engines which address to index when the same content is reachable at more than one URL.">
              <div className="space-y-6">
                <div>
                  <Label>Page URL</Label>
                  <p className="rounded-lg border border-line bg-canvas px-3.5 py-2.5 font-mono text-[0.8125rem]">{d.entry.url}</p>
                  {d.entry.slug && d.entry.kind !== 'page' && (
                    <Help>
                      The slug “{d.entry.slug}” is edited on the {d.entry.kind_label.toLowerCase()} itself (<Link to={d.entry.admin_url} className="text-accent underline">edit content</Link>). When you change it there, you’ll be offered a 301 redirect from the old URL, and this SEO record moves with the page.
                    </Help>
                  )}
                </div>
                <div>
                  <Label htmlFor="seo-canonical">Custom canonical URL</Label>
                  <input id="seo-canonical" type="url" value={values.canonical_url} disabled={technicalLocked} onChange={(e) => set('canonical_url', e.target.value)} className={inputCls} placeholder={`Automatic: ${d.entry.url}`} />
                  <Help>Leave empty — every page already gets a correct self-referencing canonical. Set this only if this page duplicates another one.</Help>
                  {errors.canonical_url && <p className="mt-1 text-xs text-danger">{errors.canonical_url}</p>}
                  {canonicalElsewhere && (
                    <p className="mt-2 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">
                      This page will ask search engines to index {values.canonical_url} instead, and it will be left out of the sitemap.
                    </p>
                  )}
                </div>
                <div className="rounded-lg border border-line bg-canvas px-4 py-3 text-xs">
                  <p className="text-ink-3">Live canonical now</p>
                  <code className="mt-1 block font-mono text-[0.75rem] text-ink">&lt;link rel="canonical" href="{d.live.canonical}"&gt;</code>
                </div>
              </div>
            </Panel>
          )}

          {tab === 'schema' && (
            <Panel
              title="Structured data (JSON-LD)"
              description="Generated automatically from the page’s real content. Add custom JSON-LD only for information that is true and visible on the page."
              actions={
                <Button size="sm" variant="secondary" loading={previewSchema.isPending} onClick={() => previewSchema.mutate()}>
                  Validate & preview
                </Button>
              }
            >
              {(() => {
                const sd = schemaPreview ?? d.structured_data
                return (
                  <div className="space-y-5">
                    {sd.conflicts.length > 0 && (
                      <p className="rounded-lg bg-warning-soft px-3.5 py-2.5 text-xs text-warning">
                        Your custom schema replaces the generated {sd.conflicts.join(', ')} block. Make sure it is complete.
                      </p>
                    )}
                    {sd.warnings.map((w) => (
                      <p key={w} className="rounded-lg bg-mist px-3.5 py-2.5 text-xs text-ink-2">{w}</p>
                    ))}
                    {sd.blocks.length === 0 ? (
                      <p className="text-sm text-ink-2">No structured data — this page is not public.</p>
                    ) : (
                      sd.blocks.map((b, i) => (
                        <details key={i} className="rounded-lg border border-line" open={i === 0}>
                          <summary className="cursor-pointer px-4 py-2.5 text-sm font-medium">
                            {String(b['@type'])} <span className="ml-2 text-xs font-normal text-ink-3">{String(b._source) === 'custom' ? 'custom' : 'generated'}</span>
                          </summary>
                          <pre className="max-h-80 overflow-auto border-t border-line bg-canvas p-4 text-[0.75rem] leading-relaxed">{JSON.stringify(Object.fromEntries(Object.entries(b).filter(([k]) => k !== '_source')), null, 2)}</pre>
                        </details>
                      ))
                    )}
                    <div>
                      <Label htmlFor="seo-jsonld">Custom JSON-LD</Label>
                      <textarea
                        id="seo-jsonld"
                        rows={8}
                        value={values.custom_json_ld}
                        disabled={technicalLocked}
                        onChange={(e) => set('custom_json_ld', e.target.value)}
                        className={`${inputCls} font-mono text-[0.75rem]`}
                        placeholder='{"@type": "FAQPage", "mainEntity": [...]}'
                        spellCheck={false}
                      />
                      <Help>
                        An object or list of objects with an @type. It is validated and safely escaped; it cannot add scripts or HTML. A block with the same @type as a generated one replaces it. {technicalLocked && 'Only administrators can edit custom schema.'}
                      </Help>
                      {errors.custom_json_ld && <p className="mt-1 text-xs text-danger">{errors.custom_json_ld}</p>}
                    </div>
                  </div>
                )
              })()}
            </Panel>
          )}

          {tab === 'links' && (
            <>
              <Panel title="Links pointing here" description="Found in navigation, buttons, section links, listings and related records. Free-text bodies on this site are plain text, so they contain no links to count.">
                {d.links.inbound.length === 0 ? (
                  <p className="text-sm text-warning">No internal links point to this page{d.entry.path === '/' ? ' (the home page is reached via the logo)' : ''}.</p>
                ) : (
                  <ul className="divide-y divide-line text-sm">
                    {d.links.inbound.map((l, i) => (
                      <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-2">
                        <span>
                          {l.from === '*' ? <span className="font-medium">{l.from_label}</span> : <Link to={editPath(l.from)} className="font-medium hover:text-accent">{l.from_label}</Link>}
                          <span className="ml-2 text-xs text-ink-3">{l.where}</span>
                        </span>
                        <Link to={l.edit_url} className="text-xs text-accent hover:underline">Edit link</Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
              <Panel title="Links from this page">
                {d.links.outbound.length === 0 && d.links.broken.length === 0 ? (
                  <p className="text-sm text-ink-2">No internal links found in this page’s CMS fields.</p>
                ) : (
                  <ul className="divide-y divide-line text-sm">
                    {d.links.broken.map((l, i) => (
                      <li key={`b${i}`} className="flex flex-wrap items-center justify-between gap-2 py-2">
                        <span className="text-danger">
                          Broken: {l.to} <span className="text-xs">({l.where}, {l.reason})</span>
                        </span>
                        <Link to={l.edit_url} className="text-xs text-accent hover:underline">Fix</Link>
                      </li>
                    ))}
                    {d.links.outbound.map((l, i) => (
                      <li key={i} className="flex items-center justify-between gap-2 py-2">
                        <Link to={editPath(l.to)} className="font-mono text-xs hover:text-accent">{l.to}</Link>
                        <span className="text-xs text-ink-3">{l.where}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
              <Panel title="Linking opportunities" description="Real relationships between records. Nothing is inserted automatically — add links where they help the reader, with descriptive anchor text.">
                {d.links.suggestions.length === 0 ? (
                  <p className="text-sm text-ink-2">No related published pages found.</p>
                ) : (
                  <ul className="divide-y divide-line text-sm">
                    {d.links.suggestions.map((s) => (
                      <li key={s.path} className="flex flex-wrap items-center justify-between gap-2 py-2">
                        <span>
                          <span className="font-medium">{s.label}</span> <span className="font-mono text-xs text-ink-3">{s.path}</span>
                        </span>
                        <span className="text-xs text-ink-2">{s.why}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            </>
          )}

          {tab === 'issues' && (
            <Panel title="Audit findings for this page" description="From the last saved audit." actions={<Link to={`/admin/seo/audit?path=${encodeURIComponent(path)}`} className="text-xs font-medium text-accent hover:underline">Manage in Content audit</Link>}>
              {d.issues.length === 0 ? (
                <p className="text-sm text-ink-2">No open findings.</p>
              ) : (
                <ul className="space-y-3">
                  {d.issues.map((i) => (
                    <li key={i.id} className="rounded-lg border border-line p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <SeverityBadge severity={i.severity} />
                        <span className="text-sm font-semibold">{i.check.title}</span>
                        <span className="text-xs text-ink-3">{humanize(i.status)} · {i.check.category}</span>
                      </div>
                      <p className="mt-2 text-sm text-ink">{i.message}</p>
                      <p className="mt-1.5 text-xs text-ink-2"><strong>Why it matters:</strong> {i.check.why}</p>
                      <p className="mt-1 text-xs text-ink-2"><strong>How to fix:</strong> {i.check.fix}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          )}

          {tab === 'history' && (
            <Panel title="Revision history" description="Every save, review step and publication of this page’s SEO.">
              {rec && (
                <dl className="mb-5 grid gap-3 text-xs sm:grid-cols-4">
                  <div><dt className="text-ink-3">Last edited</dt><dd>{formatDate(rec.updated_at, true)}{rec.updated_by ? ` · ${rec.updated_by.name}` : ''}</dd></div>
                  <div><dt className="text-ink-3">Submitted</dt><dd>{formatDate(rec.submitted_at, true)}</dd></div>
                  <div><dt className="text-ink-3">Approved</dt><dd>{formatDate(rec.approved_at, true)}{rec.approved_by ? ` · ${rec.approved_by.name}` : ''}</dd></div>
                  <div><dt className="text-ink-3">Published</dt><dd>{formatDate(rec.published_at, true)}{rec.published_by ? ` · ${rec.published_by.name}` : ''}</dd></div>
                </dl>
              )}
              {d.history.length === 0 ? (
                <p className="text-sm text-ink-2">No changes recorded yet.</p>
              ) : (
                <ol className="space-y-3">
                  {d.history.map((h) => (
                    <li key={h.id} className="rounded-lg border border-line px-4 py-3 text-sm">
                      <p>
                        <span className="font-medium">{h.actor_email || 'System'}</span> <span className="text-ink-2">{h.action_label.toLowerCase()}</span>
                        <span className="ml-2 text-xs text-ink-3">{formatDate(h.created_at, true)}</span>
                      </p>
                      {Object.keys(h.changes).length > 0 && (
                        <ul className="mt-1.5 space-y-0.5 text-xs text-ink-2">
                          {Object.entries(h.changes).map(([k, v]) => (
                            <li key={k}>
                              <span className="text-ink-3">{humanize(k)}:</span> {typeof v === 'string' ? v : JSON.stringify(v)}
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </Panel>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={!!confirm}
        title="Confirm a high-impact SEO change"
        body={(confirm?.items ?? []).join(' ')}
        confirmLabel="Yes, publish it"
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          const run = confirm?.run
          setConfirm(null)
          run?.()
        }}
      />
    </>
  )
}
