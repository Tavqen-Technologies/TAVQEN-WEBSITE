import { useQuery } from '@tanstack/react-query'
import { useId } from 'react'
import { Link } from 'react-router-dom'

import { Icon } from '../../components/ui/Icon'
import { api } from '../../lib/api'
import type { Media, Paginated } from '../../lib/types'
import { inputCls } from '../fields'
import { StatusBadge, humanize } from '../ui'

interface ProductOption {
  id: number
  name: string
  slug: string
  tagline: string
  summary: string
  status: string
  lifecycle: string
  category_name: string
  logo: Media | null
  cover: Media | null
}

/**
 * Chooses which real product records the home page features, in order.
 *
 * Featuring and publishing are separate: a product is listed here by choice,
 * but it only appears on the public site while its own status is Published.
 * Product details (name, description, images, category) are always read from
 * the product record, so editing a product updates the home page too.
 */
export function FeaturedProductsPicker({
  value,
  onChange,
  disabled,
  error,
}: {
  value: number[]
  onChange: (ids: number[]) => void
  disabled?: boolean
  error?: string
}) {
  const addId = useId()
  const products = useQuery({
    queryKey: ['admin', 'products', 'featured-picker'],
    queryFn: () => api.get<Paginated<ProductOption>>('/admin/products/', { page_size: 200, ordering: 'display_order' }),
    staleTime: 30_000,
  })
  const all = products.data?.results ?? []
  const byId = new Map(all.map((p) => [p.id, p]))
  const selected = value.map((id) => byId.get(id) ?? null)
  const available = all.filter((p) => !value.includes(p.id))
  // Published products first, so the usual choice is at the top of the list.
  available.sort((a, b) => Number(b.status === 'published') - Number(a.status === 'published'))

  const move = (i: number, d: number) => {
    const next = [...value]
    const [id] = next.splice(i, 1)
    next.splice(i + d, 0, id)
    onChange(next)
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
        <p className="text-[0.8125rem] font-medium text-ink">Products shown on the home page</p>
        <Link to="/admin/products" className="text-xs text-accent hover:underline">
          Manage products
        </Link>
      </div>
      <p className="mb-4 text-xs leading-relaxed text-ink-3">
        Pick existing products and put them in order. Names, descriptions, images and categories come from each product record. Only <strong className="font-semibold text-ink-2">published</strong> products appear on the site — removing one here
        keeps the product, it just stops being featured.
      </p>

      {products.isError ? (
        <p role="alert" className="rounded-lg bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
          Could not load products.{' '}
          <button type="button" className="font-medium underline" onClick={() => products.refetch()}>
            Try again
          </button>
        </p>
      ) : (
        <>
          {value.length === 0 ? (
            <p className="rounded-lg border border-dashed border-line-strong bg-canvas px-4 py-5 text-center text-sm text-ink-2">
              No products selected. The home page shows the “Products are on the way” message until you add one.
            </p>
          ) : (
            <ol className="space-y-2.5">
              {selected.map((p, i) => {
                const id = value[i]
                const thumb = p?.logo ?? p?.cover
                const live = p?.status === 'published'
                return (
                  <li key={id} className="flex items-center gap-3.5 rounded-lg border border-line bg-canvas p-3">
                    <span className="w-5 shrink-0 text-center font-display text-xs font-bold text-ink-3 tabular-nums">{i + 1}</span>
                    <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-md border border-line bg-mist font-display text-sm font-bold text-accent">
                      {thumb ? <img src={thumb.url} alt="" className="h-full w-full object-cover" /> : (p?.name.replace(/^Tavqen\s+/i, '')[0] ?? '?')}
                    </span>
                    <span className="min-w-0 flex-1">
                      {p ? (
                        <>
                          <span className="flex flex-wrap items-center gap-2">
                            <Link to={`/admin/products/${p.id}`} className="truncate text-sm font-semibold hover:text-accent">
                              {p.name}
                            </Link>
                            <StatusBadge status={p.status} />
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-ink-2">
                            {[p.category_name, humanize(p.lifecycle), p.tagline || p.summary].filter(Boolean).join(' · ')}
                          </span>
                          {!live && <span className="mt-1 block text-xs font-medium text-warning">Not shown on the site until this product is published.</span>}
                        </>
                      ) : (
                        <span className="text-sm text-ink-3">{products.isLoading ? 'Loading…' : `Product #${id} no longer exists`}</span>
                      )}
                    </span>
                    {!disabled && (
                      <span className="flex shrink-0 items-center gap-0.5">
                        <button type="button" disabled={i === 0} onClick={() => move(i, -1)} className="rounded p-1.5 text-ink-3 hover:bg-mist hover:text-ink disabled:opacity-30" aria-label={`Move ${p?.name ?? 'product'} up`}>
                          <Icon name="arrowRight" size={14} className="-rotate-90" />
                        </button>
                        <button type="button" disabled={i === value.length - 1} onClick={() => move(i, 1)} className="rounded p-1.5 text-ink-3 hover:bg-mist hover:text-ink disabled:opacity-30" aria-label={`Move ${p?.name ?? 'product'} down`}>
                          <Icon name="arrowRight" size={14} className="rotate-90" />
                        </button>
                        <button type="button" onClick={() => onChange(value.filter((v) => v !== id))} className="rounded p-1.5 text-ink-3 hover:bg-danger-soft hover:text-danger" aria-label={`Remove ${p?.name ?? 'product'} from the home page`}>
                          <Icon name="close" size={14} />
                        </button>
                      </span>
                    )}
                  </li>
                )
              })}
            </ol>
          )}

          {!disabled && (
            <div className="mt-3.5">
              <label htmlFor={addId} className="sr-only">
                Add a product to the home page
              </label>
              <select
                id={addId}
                value=""
                disabled={products.isLoading || available.length === 0}
                onChange={(e) => e.target.value && onChange([...value, Number(e.target.value)])}
                className={`${inputCls} sm:max-w-sm`}
              >
                <option value="">{products.isLoading ? 'Loading products…' : available.length ? '+ Add a product…' : all.length ? 'All products are already selected' : 'No products yet — create one in Products'}</option>
                {available.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.status !== 'published' ? ` (${humanize(p.status).toLowerCase()} — not shown until published)` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="mt-2 text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
