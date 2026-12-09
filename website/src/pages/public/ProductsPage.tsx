import { Navigate, useSearchParams } from 'react-router-dom'

import { sec } from '../../components/content/blocks'
import { CustomSections } from '../../components/content/CustomSections'
import { Seo } from '../../components/layout/Seo'
import { ProductRow } from '../../components/sections/home'
import { EditorialTimeline, LifecycleStrip, ProductsOrbit } from '../../components/sections/products'
import { CtaBanner, SectionHeading } from '../../components/site/primitives'
import { Icon } from '../../components/ui/Icon'
import { Pagination } from '../../components/ui/Navigation'
import { ErrorState, Skeleton } from '../../components/ui/States'
import { useDebounced } from '../../lib/hooks'
import { useProductCategories, useProducts } from '../../lib/queries'
import { useUiText, type UiTextKey } from '../../lib/uiText'
import { usePageContent } from './usePageContent'

const LIFECYCLES: { value: string; label: UiTextKey }[] = [
  { value: '', label: 'products.status_all' },
  { value: 'available', label: 'products.status_available' },
  { value: 'coming_soon', label: 'products.status_coming_soon' },
  { value: 'in_development', label: 'products.status_in_development' },
  { value: 'discontinued', label: 'products.status_discontinued' },
]

function ChipGroup({ label, value, options, onChange }: { label: string; value: string; options: { value: string; label: string; count?: number }[]; onChange: (v: string) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = value === o.value
        return (
          <button
            key={o.value || 'all'}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors ${on ? 'bg-[#0B132B] border-[#0B132B] text-white' : 'bg-white border-[#CBD5E1] text-[#475569] hover:border-[#0088CC] hover:text-[#007DBC]'}`}
          >
            {o.label}
            {o.count !== undefined && <span className={`rounded-full px-1.5 text-[10px] ${on ? 'bg-white/20' : 'bg-[#F1F5F9]'}`}>{o.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

/**
 * Products (/products). Design: orbit hero -> product rows -> principles timeline ->
 * lifecycle strip -> CTA. The existing search / status / category filters and
 * pagination (URL params q, status, category, page) are kept on the product list.
 */
export default function ProductsPage() {
  const t = useUiText()
  const { page, hero } = usePageContent('products')
  const [params, setParams] = useSearchParams()
  const search = params.get('q') ?? ''
  const category = params.get('category') ?? ''
  const lifecycle = params.get('status') ?? ''
  const pageNum = Number(params.get('page') ?? 1) || 1
  const debounced = useDebounced(search, 300)

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    if (key !== 'page') next.delete('page')
    setParams(next, { replace: true, preventScrollReset: true })
  }

  const all = useProducts({})
  const products = useProducts({ search: debounced, category, lifecycle, page: pageNum })
  const categories = useProductCategories()
  const total = products.data?.count ?? 0
  const filtered = !!(debounced || category || lifecycle)
  const overview = sec(page, 'overview')
  const empty = sec(page, 'empty')
  const cta = sec(page, 'cta')
  const cats = (categories.data ?? []).filter((c) => (c.product_count ?? 0) > 0)
  const suite = all.data?.results ?? []

  // Legacy design links (/product?id=imagetool → 301 → /products?id=imagetool) open the
  // matching published product. In the design build these all showed Tavqen PDF (defect).
  const legacyId = (params.get('id') ?? '').toLowerCase().replace(/[^a-z0-9-]/g, '')
  const legacyMatch = legacyId ? suite.find((p) => p.slug === legacyId || p.slug === `tavqen-${legacyId}` || p.slug.endsWith(legacyId)) : undefined
  if (legacyMatch) return <Navigate to={`/products/${legacyMatch.slug}`} replace />

  return (
    <>
      <Seo title={hero.seo_title || hero.title} description={hero.seo_description || hero.hero_subtitle} />
      <ProductsOrbit hero={hero} products={suite} categories={categories.data ?? []} />

      <section id="products" aria-labelledby="products-heading" className="relative bg-white border-t border-[#E2E8F0] py-10 sm:py-16 scroll-mt-24">
        <div className="w-full max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHeading id="products-heading" eyebrow={overview?.eyebrow || t('default.products_eyebrow')} title={overview?.title || t('default.products_list_title')} highlight={overview?.highlight} description={overview?.body} />

          <div className="mb-8 sm:mb-10 rounded-[20px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:p-5 flex flex-col gap-4">
            <div className="flex flex-col md:flex-row md:items-center gap-3 md:justify-between">
              <label className="relative w-full md:w-80">
                <span className="sr-only">{t('products.search_label')}</span>
                <Icon name="search" size={15} strokeWidth={2} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B]" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => update('q', e.target.value)}
                  placeholder={t('products.search_placeholder')}
                  className="w-full rounded-full border border-[#7C8BA0] bg-white pl-10 pr-4 py-2.5 text-[13.5px] text-[#0B132B] placeholder:text-[#64748B] focus:outline-none focus:border-[#007DBC] focus:ring-4 focus:ring-[#00C4FF]/15"
                />
              </label>
              <p className="text-[12.5px] text-[#475569]" aria-live="polite">
                {products.isLoading ? t('products.loading') : t(filtered ? (total === 1 ? 'products.count_filtered_one' : 'products.count_filtered_other') : total === 1 ? 'products.count_one' : 'products.count_other', { count: total })}
              </p>
            </div>
            <ChipGroup label={t('products.filter_status')} value={lifecycle} onChange={(v) => update('status', v)} options={LIFECYCLES.map((l) => ({ value: l.value, label: t(l.label) }))} />
            {cats.length > 0 && (
              <ChipGroup
                label={t('products.filter_category')}
                value={category}
                onChange={(v) => update('category', v)}
                options={[{ value: '', label: t('products.all_categories') }, ...cats.map((c) => ({ value: c.slug, label: c.name, count: c.product_count }))]}
              />
            )}
          </div>

          {products.isLoading ? (
            <div className="space-y-6" role="status" aria-label="Loading products">
              <Skeleton className="h-[260px] w-full rounded-3xl" />
              <Skeleton className="h-[260px] w-full rounded-3xl" />
            </div>
          ) : products.isError ? (
            <ErrorState onRetry={() => products.refetch()} />
          ) : total === 0 ? (
            <div className="rounded-[24px] border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-6 py-12 text-center">
              <h3 className="text-[18px] font-bold text-[#0B132B]">{filtered ? t('products.no_match') : (empty?.title ?? t('products.empty_title'))}</h3>
              <p className="mt-2 text-[13.5px] text-[#64748B]">{filtered ? t('products.no_match_hint') : empty?.body}</p>
              {filtered && (
                <button type="button" onClick={() => setParams({}, { replace: true })} className="mt-5 rounded-full border border-[#CBD5E1] bg-white px-4 py-2 text-[13px] font-semibold text-[#0B132B] hover:border-[#0088CC] hover:text-[#007DBC]">
                  {t('common.clear_filters')}
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="space-y-6 sm:space-y-10">
                {products.data!.results.map((p) => (
                  <ProductRow key={p.id} product={p} />
                ))}
              </div>
              <div className="mt-10">
                <Pagination page={pageNum} count={total} pageSize={24} onChange={(p) => update('page', String(p))} />
              </div>
            </>
          )}
        </div>
      </section>

      <EditorialTimeline section={sec(page, 'principles')} />
      <LifecycleStrip section={sec(page, 'lifecycle')} />
      <CustomSections page={page} />
      <CtaBanner
        variant="heading"
        eyebrow={cta?.eyebrow}
        title={cta?.title}
        highlight={cta?.highlight}
        body={cta?.body}
        cta={cta?.cta_label ? { label: cta.cta_label, to: cta.cta_url || '/contact' } : undefined}
        secondary={cta?.secondary_label ? { label: cta.secondary_label, to: cta.secondary_url || '/what-we-build' } : undefined}
        note={cta?.note}
      />
    </>
  )
}
