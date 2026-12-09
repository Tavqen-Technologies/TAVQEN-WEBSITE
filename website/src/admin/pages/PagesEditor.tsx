import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { ConfirmDialog } from '../../components/ui/Modal'
import { ErrorState, Spinner } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { api } from '../../lib/api'
import { CustomSection } from '../../components/content/CustomSections'
import type { SlotArea } from '../../lib/imageSlots'
import { PAGE_DESCRIPTIONS, pageName } from '../../lib/pageNames'
import { SECTION_LAYOUTS, isBuiltInSection, sectionName, sectionRank } from '../../lib/sectionKeys'
import type { Media, PageSection } from '../../lib/types'
import { LayoutPicker } from './SectionLayouts'
import { ImageSlotList } from './WebsiteImagesPage'
import type { Paginated } from '../../lib/types'
import { can, useAuth } from '../auth'
import { inputCls, toFormValue, toPayloadValue } from '../fields'
import { PAGE_FIELDS, SECTION_FIELDS } from '../resources'
import { Card, PageHeader, StatusBadge, errorMessage, formatDate } from '../ui'
import { FeaturedProductsPicker } from './FeaturedProductsPicker'
import { FieldGrid, fieldErrors, groupFields } from './ResourceEditPage'

type Row = Record<string, unknown> & { id: number }

const ROUTES: Record<string, string> = {
  home: '/',
  'what-we-build': '/what-we-build',
  products: '/products',
  projects: '/projects',
  about: '/about',
  careers: '/careers',
  contact: '/contact',
  // Any unknown address shows the 404 page.
  'not-found': '/page-not-found-preview',
}

const PAGE_ORDER = ['home', 'about', 'what-we-build', 'products', 'projects', 'careers', 'contact', 'not-found']

export function PagesListPage() {
  const list = useQuery({ queryKey: ['admin', 'pages'], queryFn: () => api.get<Paginated<Row>>('/admin/pages/', { page_size: 50 }) })
  return (
    <>
      <PageHeader title="Website pages" description="Choose a page to edit everything on it: the top of the page, each section, its images and how it appears in search results." />
      {list.isLoading ? (
        <Spinner />
      ) : list.isError ? (
        <ErrorState body={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {[...list.data!.results].sort((a, b) => PAGE_ORDER.indexOf(String(a.key)) - PAGE_ORDER.indexOf(String(b.key))).map((p) => (
            <li key={p.id}>
              <Link to={`/admin/pages/${p.id}`} className="block rounded-xl border border-line bg-paper p-5 transition-shadow hover:shadow-[var(--shadow-soft)]">
                <div className="flex items-center justify-between">
                  <span className="font-display text-lg font-semibold">{pageName(String(p.key), String(p.title))}</span>
                  <StatusBadge status={String(p.status)} />
                </div>
                <p className="mt-2 line-clamp-2 text-sm text-ink-2">{PAGE_DESCRIPTIONS[String(p.key)] ?? String(p.hero_title || '')}</p>
                <p className="mt-4 text-xs text-ink-3">
                  {ROUTES[String(p.key)]} · {String(p.status) === 'published' ? 'live' : 'not live'} · updated {formatDate(p.updated_at)}
                </p>
              </Link>
            </li>
          ))}
          <li>
            <Link to="/admin/legal" className="block h-full rounded-xl border border-dashed border-line-strong bg-paper p-5 transition-shadow hover:shadow-[var(--shadow-soft)]">
              <span className="font-display text-lg font-semibold">Legal pages</span>
              <p className="mt-2 text-sm text-ink-2">Privacy policy, terms and other legal text.</p>
              <p className="mt-4 text-xs text-ink-3">Opens the legal pages list</p>
            </Link>
          </li>
        </ul>
      )}
    </>
  )
}

/** Home → featured_products lists real product records instead of free-text items. */
function isProductSection(section: Row) {
  return section.page_key === 'home' && section.key === 'featured_products'
}

interface SectionControls {
  pageKey: string
  canUp: boolean
  canDown: boolean
  onMove: (dir: -1 | 1) => void
  moving: boolean
}

/** Form values shaped like the public section, for the live preview. */
function toPreview(section: Row, v: Row): PageSection {
  const gallery = ((v.media as { media: Media; caption?: string }[] | undefined) ?? []).filter((g) => g?.media)
  return {
    ...(section as unknown as PageSection),
    ...(v as unknown as PageSection),
    key: String(section.key),
    layout: String(v.layout ?? '') as PageSection['layout'],
    items: Array.isArray(v.items) ? (v.items as PageSection['items']).filter((i) => i && i.title) : [],
    media: gallery.map((g, i) => ({ id: i, media: g.media, caption: g.caption ?? '' })) as unknown as PageSection['media'],
    image: (v.image as Media | null) ?? null,
    mobile_image: (v.mobile_image as Media | null) ?? null,
  }
}

function SectionEditor({ section, pageLocked, controls }: { section: Row; pageLocked: boolean; controls: SectionControls }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const builtIn = isBuiltInSection(controls.pageKey, String(section.key))
  const layout = String(section.layout ?? '')
  const shown = builtIn || !!layout
  const remove = useMutation({
    mutationFn: () => api.delete(`/admin/page-sections/${section.id}/`),
    onSuccess: () => {
      toast.success('Section deleted')
      qc.invalidateQueries({ queryKey: ['admin', 'page-sections'] })
    },
    onError: (e) => {
      setConfirmDelete(false)
      toast.error('Could not delete section', errorMessage(e))
    },
  })
  const [values, setValues] = useState<Row>(section)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const productSection = isProductSection(section)
  // The text "items" are not used by the product section; they stay stored, untouched.
  // The layout is chosen with picture cards (added sections only); designed sections have none.
  const fields = SECTION_FIELDS.filter((f) => !(productSection && f.name === 'items') && f.name !== 'layout')
  const layoutField = SECTION_FIELDS.find((f) => f.name === 'layout')!
  const [preview, setPreview] = useState(false)
  const thumb = (section.image as Media | null | undefined) ?? ((section.media_items as { media?: Media }[] | undefined)?.[0]?.media ?? null)
  const legacyItems = productSection ? ((section.items as { title?: string }[] | undefined) ?? []).filter((i) => i?.title) : []
  useEffect(() => {
    const v = { ...section } as Row
    for (const f of SECTION_FIELDS) v[f.name] = toFormValue(f, section)
    v.product_ids = Array.isArray(section.product_ids) ? section.product_ids : []
    setValues(v)
  }, [section])
  const save = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = {}
      for (const f of fields) body[f.name] = toPayloadValue(f, values[f.name])
      if (!builtIn) body.layout = toPayloadValue(layoutField, values.layout)
      if (productSection) body.product_ids = values.product_ids
      return api.patch<Row>(`/admin/page-sections/${section.id}/`, body)
    },
    onSuccess: () => {
      setErrors({})
      toast.success(productSection ? 'Featured products saved' : 'Section saved')
      qc.invalidateQueries({ queryKey: ['admin', 'page-sections'] })
      // The selection also updates each product's "Featured" flag.
      if (productSection) qc.invalidateQueries({ queryKey: ['admin', 'products'] })
    },
    onError: (e) => {
      setErrors(fieldErrors(e))
      toast.error('Could not save section', errorMessage(e))
    },
  })
  return (
    <li className="rounded-xl border border-line bg-paper">
      <div className="flex items-center gap-2 pr-3">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-4 px-5 py-4 text-left">
          <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-mist text-ink-3" aria-hidden="true">
            {thumb?.url ? <img src={thumb.url} alt="" className="h-full w-full object-cover" /> : <Icon name="file" size={16} />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{sectionName(controls.pageKey, String(section.key), String(section.title ?? ''))}</span>
            <span className="block truncate text-xs text-ink-2">{String(section.title || section.eyebrow || section.body || 'No text yet')}</span>
          </span>
          <span className="flex shrink-0 items-center gap-2">
            <span className="hidden rounded bg-mist px-1.5 py-0.5 text-[0.6875rem] text-ink-2 sm:inline">
              {builtIn ? 'Designed section' : layout ? SECTION_LAYOUTS.find((l) => l.value === layout)?.label ?? 'Added section' : 'Not shown — choose a layout'}
            </span>
            <span className={`rounded px-1.5 py-0.5 text-[0.6875rem] font-medium ${section.is_visible && shown ? 'bg-success-soft text-success' : 'bg-mist text-ink-3'}`}>
              {section.is_visible && shown ? 'Shown' : 'Hidden'}
            </span>
            <Icon name={open ? 'minus' : 'plus'} size={16} />
          </span>
        </button>
        {!pageLocked && !builtIn && (
          <span className="flex shrink-0 items-center gap-1">
            <button type="button" aria-label="Move section up" disabled={!controls.canUp || controls.moving} onClick={() => controls.onMove(-1)} className="rounded p-1.5 text-ink-2 hover:bg-mist disabled:opacity-30">
              <Icon name="arrowUp" size={15} />
            </button>
            <button type="button" aria-label="Move section down" disabled={!controls.canDown || controls.moving} onClick={() => controls.onMove(1)} className="rounded p-1.5 text-ink-2 hover:bg-mist disabled:opacity-30">
              <Icon name="arrowDown" size={15} />
            </button>
          </span>
        )}
      </div>
      {open && (
        <div className="border-t border-line p-5">
          {productSection && (
            <div className="mb-7 border-b border-line pb-7">
              <FeaturedProductsPicker
                value={(values.product_ids as number[]) ?? []}
                onChange={(ids) => setValues((s) => ({ ...s, product_ids: ids }))}
                disabled={pageLocked}
                error={errors.product_ids}
              />
              {legacyItems.length > 0 && (
                <p className="mt-4 rounded-lg bg-mist px-3.5 py-2.5 text-xs leading-relaxed text-ink-2">
                  Earlier text entries in this section ({legacyItems.map((i) => i.title).join(', ')}) are kept but not shown on the site. Select the matching products above instead.
                </p>
              )}
            </div>
          )}
          {builtIn ? (
            <p className="mb-5 text-xs text-ink-2">This section is part of the page design: its position and look are fixed, and you can change its wording, images and visibility. Fields this section does not use are simply ignored.</p>
          ) : (
            <div className="mb-6">
              {!String(values.layout ?? '') && <p className="mb-3 rounded-lg bg-warning-soft px-3.5 py-2.5 text-xs text-warning">This section is not shown on the site until you choose a layout.</p>}
              <LayoutPicker name={`layout-${section.id}`} value={String(values.layout ?? '')} onChange={(v) => setValues((s) => ({ ...s, layout: v }))} disabled={pageLocked} />
            </div>
          )}
          <FieldGrid fields={fields} values={values} errors={errors} disabled={pageLocked} onChange={(n, v) => setValues((s) => ({ ...s, [n]: v }))} />
          {!builtIn && String(values.layout ?? '') && (
            <div className="mt-6 rounded-lg border border-line">
              <button type="button" onClick={() => setPreview((p) => !p)} aria-expanded={preview} className="flex w-full items-center justify-between px-4 py-3 text-sm font-medium">
                Preview (unsaved changes included)
                <Icon name={preview ? 'minus' : 'plus'} size={14} />
              </button>
              {preview && (
                <div className="max-h-[560px] overflow-auto border-t border-line bg-[#F8FAFC]">
                  <CustomSection section={toPreview(section, values)} />
                </div>
              )}
            </div>
          )}
          {!pageLocked && (
            <div className="mt-5 flex justify-end gap-2">
              {!builtIn && (
                <Button size="sm" variant="danger" className="mr-auto" onClick={() => setConfirmDelete(true)}>
                  Delete section
                </Button>
              )}
              <Button size="sm" onClick={() => save.mutate()} loading={save.isPending}>
                Save section
              </Button>
            </div>
          )}
        </div>
      )}
      <ConfirmDialog
        open={confirmDelete}
        title="Delete this section?"
        body="Its text and image choices are removed. Images stay in the media library. This cannot be undone."
        confirmLabel="Delete section"
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
        onClose={() => setConfirmDelete(false)}
      />
    </li>
  )
}

export function PageEditPage() {
  const { id } = useParams()
  const qc = useQueryClient()
  const toast = useToast()
  const { user } = useAuth()
  const [values, setValues] = useState<Row>({ id: 0 })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const page = useQuery({ queryKey: ['admin', 'pages', 'detail', id], queryFn: () => api.get<Row>(`/admin/pages/${id}/`) })
  const pageKey = page.data ? String(page.data.key) : undefined
  const sections = useQuery({
    queryKey: ['admin', 'page-sections', pageKey],
    queryFn: () => api.get<Paginated<Row>>('/admin/page-sections/', { page__key: pageKey, page_size: 100 }),
    enabled: !!pageKey,
  })
  useEffect(() => {
    if (page.data) {
      const v = { ...page.data } as Row
      for (const f of PAGE_FIELDS) v[f.name] = toFormValue(f, page.data)
      setValues(v)
    }
  }, [page.data])
  const save = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = {}
      for (const f of PAGE_FIELDS) body[f.name] = toPayloadValue(f, values[f.name])
      return api.patch<Row>(`/admin/pages/${id}/`, body)
    },
    onSuccess: (d) => {
      setErrors({})
      qc.setQueryData(['admin', 'pages', 'detail', id], d)
      qc.invalidateQueries({ queryKey: ['admin', 'pages'] })
      toast.success('Page saved')
    },
    onError: (e) => {
      setErrors(fieldErrors(e))
      toast.error('Could not save', errorMessage(e))
    },
  })
  const sectionRows = sections.data?.results ?? []
  const pk = String(page.data?.key ?? '')
  // Designed sections in the order the page shows them; added sections in their own order.
  const designed = sectionRows.filter((s) => isBuiltInSection(pk, String(s.key))).sort((a, b) => sectionRank(pk, String(a.key)) - sectionRank(pk, String(b.key)))
  const added = sectionRows.filter((s) => !isBuiltInSection(pk, String(s.key)))
  const reorder = useMutation({
    mutationFn: (ids: number[]) => api.post<Row[]>('/admin/page-sections/reorder/', { page: id ? Number(id) : page.data?.id, ids }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'page-sections'] }),
    onError: (e) => toast.error('Could not reorder', errorMessage(e)),
  })
  const move = (index: number, dir: -1 | 1) => {
    const ids = added.map((s) => s.id)
    const j = index + dir
    if (j < 0 || j >= ids.length) return
    ;[ids[index], ids[j]] = [ids[j], ids[index]]
    reorder.mutate([...designed.map((s) => s.id), ...ids])
  }
  const [newName, setNewName] = useState('')
  const [newLayout, setNewLayout] = useState<string>('text')
  const addSection = useMutation({
    mutationFn: () => {
      // The section's internal key is made from its name; the administrator never types it.
      const base = (newName.trim().toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'section').slice(0, 50)
      const taken = new Set(sectionRows.map((s) => String(s.key)))
      let key = base
      for (let n = 2; taken.has(key); n++) key = `${base}-${n}`
      return api.post<Row>('/admin/page-sections/', {
        page: page.data?.id,
        key,
        title: newName.trim().slice(0, 200),
        layout: newLayout,
        is_visible: true,
        display_order: sectionRows.reduce((m, s) => Math.max(m, Number(s.display_order) || 0), 0) + 1,
      })
    },
    onSuccess: () => {
      setNewName('')
      toast.success('Section added', 'Open it in “Sections you added” to fill in its content.')
      qc.invalidateQueries({ queryKey: ['admin', 'page-sections'] })
    },
    onError: (e) => toast.error('Could not add section', errorMessage(e)),
  })
  const workflow = useMutation({
    mutationFn: (act: 'publish' | 'unpublish') => api.post<Row>(`/admin/pages/${id}/${act}/`),
    onSuccess: (d) => {
      qc.setQueryData(['admin', 'pages', 'detail', id], d)
      qc.invalidateQueries({ queryKey: ['admin', 'pages'] })
      toast.success('Status updated')
    },
    onError: (e) => toast.error('Action failed', errorMessage(e)),
  })

  if (page.isLoading)
    return (
      <div className="flex justify-center py-20">
        <Spinner />
      </div>
    )
  if (page.isError || !page.data) return <ErrorState body={errorMessage(page.error)} onRetry={() => page.refetch()} />
  const status = String(page.data.status)
  const locked = (!can(user, 'pages.publish') && status !== 'draft') || !can(user, 'pages.edit')
  const route = ROUTES[String(page.data.key)]
  const groups = groupFields(PAGE_FIELDS)
  const hero = groups.find((g) => g.name === 'General')
  const rest = groups.filter((g) => g !== hero)
  const area = PAGE_AREA[pk]
  const onField = (n: string, v: unknown) => setValues((s) => ({ ...s, [n]: v }))
  const heading = (n: number, title: string, text?: string) => (
    <div className="mb-4">
      <h2 className="text-sm font-semibold tracking-wide text-ink-2 uppercase">
        <span className="mr-2 text-accent">{n}</span>
        {title}
      </h2>
      {text && <p className="mt-1 text-xs text-ink-2">{text}</p>}
    </div>
  )

  return (
    <>
      <PageHeader
        back={
          <Link to="/admin/pages" className="mb-3 inline-flex items-center gap-1.5 text-xs text-ink-2 hover:text-ink">
            <Icon name="arrowLeft" size={14} /> Website pages
          </Link>
        }
        title={pageName(pk, String(page.data.title))}
        description={`${PAGE_DESCRIPTIONS[pk] ?? ''} ${route} · ${status === 'published' ? 'Live on the site' : 'Not live (draft)'}`.trim()}
        actions={
          <>
            <a href={`${route}?preview=1`} target="_blank" rel="noopener" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-paper px-3.5 text-[0.8125rem] font-medium hover:border-ink/30" title="Opens the real page in a new tab, including saved changes that are not live yet.">
              <Icon name="external" size={13} /> Preview page
            </a>
            {can(user, 'pages.publish') &&
              (status === 'published' ? (
                <Button size="sm" variant="secondary" onClick={() => workflow.mutate('unpublish')}>
                  Unpublish
                </Button>
              ) : (
                <Button size="sm" variant="secondary" onClick={() => workflow.mutate('publish')}>
                  Publish
                </Button>
              ))}
            {!locked && (
              <Button size="sm" onClick={() => save.mutate()} loading={save.isPending}>
                Save top of page
              </Button>
            )}
          </>
        }
      />
      {locked && <p className="mb-6 rounded-lg border border-warning/30 bg-warning-soft px-5 py-3.5 text-sm text-warning">This page is live. Editors can only edit draft pages.</p>}
      <div className="space-y-9">
        {hero && (
          <section>
            {heading(1, 'Top of the page', 'The first thing visitors see: heading, description and buttons. Saved with “Save top of page”.')}
            <Card className="p-6 md:p-8">
              <FieldGrid fields={hero.fields} values={values} errors={errors} disabled={locked} onChange={onField} />
            </Card>
          </section>
        )}
        <section>
          {heading(2, 'Page sections', 'In the order they appear on the page. Open a section to edit it; each section has its own Save button.')}
          {sections.isLoading ? (
            <Spinner />
          ) : (
            <ul className="space-y-3">
              {designed.map((s) => (
                <SectionEditor key={s.id} section={s} pageLocked={locked} controls={{ pageKey: pk, canUp: false, canDown: false, onMove: () => {}, moving: false }} />
              ))}
            </ul>
          )}
          {(added.length > 0 || !locked) && (
            <div className="mt-7">
              <h3 className="mb-1 text-sm font-semibold">Sections you added</h3>
              <p className="mb-3 text-xs text-ink-2">Shown after the page’s own content, in this order. Use the arrows to reorder.</p>
              {added.length > 0 && (
                <ul className="space-y-3">
                  {added.map((s, i) => (
                    <SectionEditor
                      key={s.id}
                      section={s}
                      pageLocked={locked}
                      controls={{ pageKey: pk, canUp: i > 0, canDown: i < added.length - 1, onMove: (dir) => move(i, dir), moving: reorder.isPending }}
                    />
                  ))}
                </ul>
              )}
              {!locked && (
                <Card className="mt-4 p-5">
                  <h4 className="text-sm font-semibold">Add a section</h4>
                  <p className="mt-1 mb-4 text-xs text-ink-2">Pick a layout and give the section a name. You can fill in its content right after.</p>
                  <form
                    className="space-y-4"
                    onSubmit={(e) => {
                      e.preventDefault()
                      if (newName.trim()) addSection.mutate()
                    }}
                  >
                    <LayoutPicker name="new-section-layout" value={newLayout} onChange={setNewLayout} />
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                      <label className="flex-1 text-sm font-medium">
                        Section name
                        <input className={`${inputCls} mt-1`} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Our partners" required maxLength={120} />
                      </label>
                      <Button type="submit" size="sm" icon="plus" loading={addSection.isPending}>
                        Add section
                      </Button>
                    </div>
                  </form>
                </Card>
              )}
            </div>
          )}
        </section>
        {area && (
          <section>
            {heading(3, 'Images on this page', 'Illustrations, backgrounds and default pictures used on this page. Each change is saved on its own and goes live immediately.')}
            <ImageSlotList areas={[area]} compact />
          </section>
        )}
        {rest.map((g, i) => (
          <section key={g.name}>
            {heading((area ? 4 : 3) + i, g.name === 'SEO' ? 'Search engines & sharing' : g.name, g.name === 'SEO' ? 'How the page appears in Google and when shared. Saved with “Save top of page”.' : undefined)}
            <Card className="p-6 md:p-8">
              <FieldGrid fields={g.fields} values={values} errors={errors} disabled={locked} onChange={onField} />
            </Card>
          </section>
        ))}
      </div>
    </>
  )
}

const PAGE_AREA: Record<string, SlotArea> = {
  home: 'Home',
  'what-we-build': 'Services',
  products: 'Products',
  projects: 'Our Work',
  about: 'Company',
  careers: 'Careers',
  contact: 'Start a Project',
  'not-found': 'Page not found',
}
