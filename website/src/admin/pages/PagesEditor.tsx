import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { ErrorState, Spinner } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { api } from '../../lib/api'
import type { Paginated } from '../../lib/types'
import { can, useAuth } from '../auth'
import { toFormValue, toPayloadValue } from '../fields'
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
}

export function PagesListPage() {
  const list = useQuery({ queryKey: ['admin', 'pages'], queryFn: () => api.get<Paginated<Row>>('/admin/pages/', { page_size: 50 }) })
  return (
    <>
      <PageHeader title="Pages & sections" description="Edit the hero, section copy and SEO for each of the seven public pages." />
      {list.isLoading ? (
        <Spinner />
      ) : list.isError ? (
        <ErrorState body={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {list.data!.results.map((p) => (
            <li key={p.id}>
              <Link to={`/admin/pages/${p.id}`} className="block rounded-xl border border-line bg-paper p-5 transition-shadow hover:shadow-[var(--shadow-soft)]">
                <div className="flex items-center justify-between">
                  <span className="font-display text-lg font-semibold">{String(p.title)}</span>
                  <StatusBadge status={String(p.status)} />
                </div>
                <p className="mt-2 line-clamp-2 text-sm text-ink-2">{String(p.hero_title || '—')}</p>
                <p className="mt-4 text-xs text-ink-3">
                  {ROUTES[String(p.key)]} · {String(p.section_count)} sections · updated {formatDate(p.updated_at)}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

/** Home → featured_products lists real product records instead of free-text items. */
function isProductSection(section: Row) {
  return section.page_key === 'home' && section.key === 'featured_products'
}

function SectionEditor({ section, pageLocked }: { section: Row; pageLocked: boolean }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState<Row>(section)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const productSection = isProductSection(section)
  // The text "items" are not used by the product section; they stay stored, untouched.
  const fields = productSection ? SECTION_FIELDS.filter((f) => f.name !== 'items') : SECTION_FIELDS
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
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between gap-5 px-6 py-5 text-left">
        <span>
          <span className="font-mono text-xs text-ink-3">{String(section.key)}</span>
          <span className="block font-medium">{String(section.title || section.eyebrow || section.key)}</span>
        </span>
        <span className="flex items-center gap-3">
          {!section.is_visible && <span className="text-xs text-ink-3">Hidden</span>}
          <Icon name={open ? 'minus' : 'plus'} size={16} />
        </span>
      </button>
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
          <FieldGrid fields={fields} values={values} errors={errors} disabled={pageLocked} onChange={(n, v) => setValues((s) => ({ ...s, [n]: v }))} />
          {!pageLocked && (
            <div className="mt-5 flex justify-end">
              <Button size="sm" onClick={() => save.mutate()} loading={save.isPending}>
                Save section
              </Button>
            </div>
          )}
        </div>
      )}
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

  return (
    <>
      <PageHeader
        back={
          <Link to="/admin/pages" className="mb-3 inline-flex items-center gap-1.5 text-xs text-ink-2 hover:text-ink">
            <Icon name="arrowLeft" size={14} /> Pages
          </Link>
        }
        title={String(page.data.title)}
        description={route}
        actions={
          <>
            <a href={`${route}?preview=1`} target="_blank" rel="noopener" className="inline-flex h-9 items-center rounded-full border border-line bg-paper px-3.5 text-[0.8125rem] font-medium hover:border-ink/30">
              Preview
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
                Save page
              </Button>
            )}
          </>
        }
      />
      {locked && <p className="mb-6 rounded-lg border border-warning/30 bg-warning-soft px-5 py-3.5 text-sm text-warning">This page is live. Editors can only edit draft pages.</p>}
      <div className="space-y-7">
        {groupFields(PAGE_FIELDS).map((g) => (
          <Card key={g.name} className="p-6 md:p-8">
            <h2 className="mb-6 text-sm font-semibold tracking-wide text-ink-2 uppercase">{g.name === 'General' ? 'Hero' : g.name}</h2>
            <FieldGrid fields={g.fields} values={values} errors={errors} disabled={locked} onChange={(n, v) => setValues((s) => ({ ...s, [n]: v }))} />
          </Card>
        ))}
        <div>
          <h2 className="mb-4 text-sm font-semibold tracking-wide text-ink-2 uppercase">Sections</h2>
          {sections.isLoading ? (
            <Spinner />
          ) : (
            <ul className="space-y-4">
              {(sections.data?.results ?? []).map((s) => (
                <SectionEditor key={s.id} section={s} pageLocked={locked} />
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  )
}
