import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/Modal'
import { ErrorState, Spinner } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { ApiError, api } from '../../lib/api'
import type { Media } from '../../lib/types'
import { MediaPicker, inputCls } from '../fields'
import { PageHeader, errorMessage } from '../ui'
import { Help, Panel } from './shared'

type Site = { site_name: string; default_seo_title: string; default_seo_description: string; default_og_image: Media | null; google_site_verification: string; social_links: { label?: string; url: string }[] }
type Seo = {
  canonical_domain: string; title_template: string; default_max_snippet: number | null; default_max_image_preview: string; default_max_video_preview: number | null
  discourage_indexing: boolean; organization_name: string; organization_legal_name: string; organization_description: string; organization_logo: Media | null
  include_contact_point: boolean; twitter_site: string; bing_site_verification: string; google_analytics_id: string
  sitemap_include_products: boolean; sitemap_include_projects: boolean; sitemap_include_jobs: boolean; sitemap_include_legal: boolean; redirect_allowed_hosts: string[]
}
interface Data { site: Site; seo: Seo; effective_base_url: string; env_site_url: string; can_edit: boolean }

function Field({ id, label, children, help, error }: { id?: string; label: string; children: React.ReactNode; help?: React.ReactNode; error?: string }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[0.8125rem] font-medium">{label}</label>
      {children}
      {help && <Help>{help}</Help>}
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  )
}

export function SeoSettingsPage() {
  const qc = useQueryClient()
  const toast = useToast()
  const q = useQuery({ queryKey: ['admin', 'seo', 'settings'], queryFn: () => api.get<Data>('/admin/seo/settings/') })
  const [site, setSite] = useState<Site | null>(null)
  const [seo, setSeo] = useState<Seo | null>(null)
  const [hosts, setHosts] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [confirmNoindex, setConfirmNoindex] = useState('')

  useEffect(() => {
    if (q.data) {
      setSite(q.data.site)
      setSeo(q.data.seo)
      setHosts(q.data.seo.redirect_allowed_hosts.join('\n'))
    }
  }, [q.data])

  const save = useMutation({
    mutationFn: (confirm: boolean) =>
      api.patch<Data>('/admin/seo/settings/', {
        confirm,
        site: { site_name: site!.site_name, default_seo_title: site!.default_seo_title, default_seo_description: site!.default_seo_description, default_og_image: site!.default_og_image?.id ?? null, google_site_verification: site!.google_site_verification },
        seo: { ...seo!, organization_logo: seo!.organization_logo?.id ?? null, redirect_allowed_hosts: hosts.split(/[\s,]+/).filter(Boolean) },
      }),
    onSuccess: (d) => {
      setErrors({})
      qc.setQueryData(['admin', 'seo', 'settings'], d)
      qc.invalidateQueries({ queryKey: ['admin', 'seo'] })
      toast.success('SEO settings saved', 'The public site uses them immediately.')
    },
    onError: (e) => {
      if (e instanceof ApiError && e.code === 'confirmation_required') {
        setConfirmNoindex(e.message)
        return
      }
      const f: Record<string, string> = {}
      if (e instanceof ApiError) for (const [k, v] of Object.entries(e.fields ?? {})) f[k] = Array.isArray(v) ? String(v[0]) : String(v)
      setErrors(f)
      toast.error('Not saved', errorMessage(e))
    },
  })

  if (q.isLoading || !site || !seo) return q.isError ? <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /> : <Spinner />
  const ro = !q.data!.can_edit
  const s = <K extends keyof Seo>(k: K, v: Seo[K]) => setSeo({ ...seo, [k]: v })
  const e = (k: string) => errors[k]

  return (
    <>
      <PageHeader
        title="SEO settings"
        description="Site-wide defaults used whenever a page has no value of its own. Use only verified company information."
        actions={!ro ? <Button size="sm" onClick={() => save.mutate(false)} loading={save.isPending}>Save settings</Button> : undefined}
      />
      {ro && <p className="-mt-3 mb-5 rounded-lg bg-mist px-4 py-3 text-xs text-ink-2">Only a super administrator can change SEO settings.</p>}
      <fieldset disabled={ro} className="space-y-6">
        <Panel title="Website identity & defaults">
          <div className="grid gap-5 md:grid-cols-2">
            <Field id="st-domain" label="Canonical domain" help={<>Used for canonical URLs, the sitemap and social tags. Currently: <code>{q.data!.effective_base_url}</code>{!seo.canonical_domain && ' (from the server’s SITE_URL)'}.</>} error={e('seo.canonical_domain')}>
              <input id="st-domain" value={seo.canonical_domain} onChange={(ev) => s('canonical_domain', ev.target.value)} className={inputCls} placeholder={q.data!.env_site_url} />
            </Field>
            <Field id="st-name" label="Website name" error={e('site.site_name')}>
              <input id="st-name" value={site.site_name} onChange={(ev) => setSite({ ...site, site_name: ev.target.value })} className={inputCls} />
            </Field>
            <Field id="st-template" label="Title template" help="{title} is the page title, {site_name} the website name. Applied when the title does not already contain the site name." error={e('seo.title_template')}>
              <input id="st-template" value={seo.title_template} onChange={(ev) => s('title_template', ev.target.value)} className={inputCls} />
            </Field>
            <Field id="st-title" label="Default SEO title (home page)" error={e('site.default_seo_title')}>
              <input id="st-title" value={site.default_seo_title} onChange={(ev) => setSite({ ...site, default_seo_title: ev.target.value })} className={inputCls} maxLength={70} />
            </Field>
            <div className="md:col-span-2">
              <Field id="st-desc" label="Default meta description" help="Used only when a page has no description of its own — the audit flags pages that rely on it." error={e('site.default_seo_description')}>
                <textarea id="st-desc" rows={2} value={site.default_seo_description} onChange={(ev) => setSite({ ...site, default_seo_description: ev.target.value })} className={inputCls} maxLength={180} />
              </Field>
            </div>
            <Field label="Default social sharing image" help="1200 × 630 px recommended.">
              <MediaPicker value={site.default_og_image} onChange={(m) => setSite({ ...site, default_og_image: m })} />
            </Field>
          </div>
        </Panel>

        <Panel title="Default robots settings" description="Applied to every indexable page unless the page overrides them.">
          <div className="grid gap-5 md:grid-cols-3">
            <Field id="st-snip" label="Max snippet" help="-1 no limit, 0 none. Empty: search engine decides.">
              <input id="st-snip" type="number" min={-1} value={seo.default_max_snippet ?? ''} onChange={(ev) => s('default_max_snippet', ev.target.value === '' ? null : Number(ev.target.value))} className={inputCls} />
            </Field>
            <Field id="st-img" label="Max image preview">
              <select id="st-img" value={seo.default_max_image_preview} onChange={(ev) => s('default_max_image_preview', ev.target.value)} className={inputCls}>
                <option value="">Search engine decides</option>
                <option value="none">None</option>
                <option value="standard">Standard</option>
                <option value="large">Large (recommended)</option>
              </select>
            </Field>
            <Field id="st-vid" label="Max video preview" help="Seconds; -1 no limit.">
              <input id="st-vid" type="number" min={-1} value={seo.default_max_video_preview ?? ''} onChange={(ev) => s('default_max_video_preview', ev.target.value === '' ? null : Number(ev.target.value))} className={inputCls} />
            </Field>
          </div>
          <label className="mt-6 flex items-start gap-3 rounded-lg border border-danger/30 bg-danger-soft/40 p-4">
            <input type="checkbox" className="mt-1" checked={seo.discourage_indexing} onChange={(ev) => s('discourage_indexing', ev.target.checked)} />
            <span>
              <span className="text-sm font-medium text-danger">Discourage search engines from indexing this site</span>
              <Help>Adds noindex to every page. For staging copies only — never on the production site. Turning it on asks for confirmation.</Help>
            </span>
          </label>
        </Panel>

        <Panel title="Organization structured data" description="Output as Organization JSON-LD on the home page. Leave fields empty rather than guessing — addresses, phone numbers and registrations are not published from here." actions={<Link to="/admin/seo/structured-data" className="text-xs font-medium text-accent hover:underline">Preview</Link>}>
          <div className="grid gap-5 md:grid-cols-2">
            <Field id="st-org" label="Organization name" help="Defaults to the website name.">
              <input id="st-org" value={seo.organization_name} onChange={(ev) => s('organization_name', ev.target.value)} className={inputCls} placeholder={site.site_name} />
            </Field>
            <Field id="st-legal" label="Legal name (only if registered)">
              <input id="st-legal" value={seo.organization_legal_name} onChange={(ev) => s('organization_legal_name', ev.target.value)} className={inputCls} />
            </Field>
            <div className="md:col-span-2">
              <Field id="st-orgdesc" label="Description">
                <textarea id="st-orgdesc" rows={2} value={seo.organization_description} onChange={(ev) => s('organization_description', ev.target.value)} className={inputCls} />
              </Field>
            </div>
            <Field label="Logo" help="Square image. Defaults to the built-in Tavqen icon.">
              <MediaPicker value={seo.organization_logo} onChange={(m) => s('organization_logo', m)} />
            </Field>
            <div className="space-y-4">
              <label className="flex items-start gap-3 text-sm">
                <input type="checkbox" className="mt-1" checked={seo.include_contact_point} onChange={(ev) => s('include_contact_point', ev.target.checked)} />
                <span>Publish the site contact email as a ContactPoint<Help>Uses the contact email from Site settings.</Help></span>
              </label>
              <div>
                <p className="text-[0.8125rem] font-medium">Social profiles (sameAs)</p>
                <p className="mt-1 text-xs text-ink-2">
                  {site.social_links.filter((l) => l.url?.startsWith('https://')).map((l) => l.url).join(', ') || 'None yet.'}{' '}
                  <Link to="/admin/settings" className="text-accent underline">Edit in Site settings</Link>
                </p>
              </div>
            </div>
          </div>
        </Panel>

        <Panel title="Sitemap">
          <div className="grid gap-3 sm:grid-cols-2">
            {([
              ['sitemap_include_products', 'Include product pages'],
              ['sitemap_include_projects', 'Include project pages'],
              ['sitemap_include_jobs', 'Include job openings'],
              ['sitemap_include_legal', 'Include legal pages'],
            ] as const).map(([k, label]) => (
              <label key={k} className="flex items-center gap-2.5 text-sm">
                <input type="checkbox" checked={seo[k]} onChange={(ev) => s(k, ev.target.checked)} /> {label}
              </label>
            ))}
          </div>
          <Help>Static pages are always included when published. Excluding a type does not noindex it.</Help>
        </Panel>

        <Panel title="Verification & analytics" description="Only the token values are stored — never account passwords or API keys.">
          <div className="grid gap-5 md:grid-cols-3">
            <Field id="st-gsc" label="Google Search Console token" help={<>The <code>content</code> value of the google-site-verification meta tag.</>} error={e('site.google_site_verification')}>
              <input id="st-gsc" value={site.google_site_verification} onChange={(ev) => setSite({ ...site, google_site_verification: ev.target.value })} className={inputCls} />
            </Field>
            <Field id="st-bing" label="Bing Webmaster token" error={e('seo.bing_site_verification')}>
              <input id="st-bing" value={seo.bing_site_verification} onChange={(ev) => s('bing_site_verification', ev.target.value)} className={inputCls} />
            </Field>
            <Field id="st-ga" label="Google Analytics 4 measurement ID" help="e.g. G-AB12CD34EF. When set, the standard GA4 tag is added to public pages. Check your cookie-consent obligations first." error={e('seo.google_analytics_id')}>
              <input id="st-ga" value={seo.google_analytics_id} onChange={(ev) => s('google_analytics_id', ev.target.value)} className={inputCls} />
            </Field>
            <Field id="st-x" label="X (Twitter) handle" error={e('seo.twitter_site')}>
              <input id="st-x" value={seo.twitter_site} onChange={(ev) => s('twitter_site', ev.target.value)} className={inputCls} placeholder="@tavqen" />
            </Field>
          </div>
        </Panel>

        <Panel title="Redirect safety" description="External hosts a redirect may point to. Redirects to any other external site are refused.">
          <Field id="st-hosts" label="Allowed redirect hosts" help="One host per line, e.g. docs.tavqen.com (no https://)." error={e('seo.redirect_allowed_hosts')}>
            <textarea id="st-hosts" rows={3} value={hosts} onChange={(ev) => setHosts(ev.target.value)} className={`${inputCls} font-mono text-[0.8125rem]`} />
          </Field>
        </Panel>
      </fieldset>
      <ConfirmDialog
        open={!!confirmNoindex}
        title="Remove the whole site from search?"
        body={confirmNoindex}
        confirmLabel="Yes, noindex every page"
        onClose={() => setConfirmNoindex('')}
        onConfirm={() => {
          setConfirmNoindex('')
          save.mutate(true)
        }}
      />
    </>
  )
}
