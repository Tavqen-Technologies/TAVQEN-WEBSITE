import { AnimatePresence, motion } from 'framer-motion'
import { useSearchParams } from 'react-router-dom'

import { CtaBand, RichText, sec } from '../../components/content/blocks'
import { ProductCard } from '../../components/content/cards'
import { Seo } from '../../components/layout/Seo'
import { Reveal } from '../../components/motion/Reveal'
import { SplitHeading } from '../../components/motion/SplitHeading'
import { SceneFrame } from '../../components/three/SceneFrame'
import { Button } from '../../components/ui/Button'
import { FilterChips, Pagination, SearchInput } from '../../components/ui/Navigation'
import { CardSkeletons, EmptyState, ErrorState } from '../../components/ui/States'
import { useDebounced } from '../../lib/hooks'
import { useProductCategories, useProducts } from '../../lib/queries'
import { usePageContent } from './usePageContent'

const LIFECYCLES = [
  { value: '', label: 'All' },
  { value: 'available', label: 'Available' },
  { value: 'coming_soon', label: 'Coming Soon' },
  { value: 'in_development', label: 'In Development' },
  { value: 'discontinued', label: 'Discontinued' },
]

export default function ProductsPage() {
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

  const products = useProducts({ search: debounced, category, lifecycle, page: pageNum })
  const categories = useProductCategories()
  const total = products.data?.count ?? 0
  const filtered = !!(debounced || category || lifecycle)
  const overview = sec(page, 'overview')
  const empty = sec(page, 'empty')
  const cats = (categories.data ?? []).filter((c) => (c.product_count ?? 0) > 0)

  return (
    <>
      <Seo title={hero.seo_title || hero.title} description={hero.seo_description || hero.hero_subtitle} />

      {/* Hero — scene on the left, statement on the right */}
      <section className="relative overflow-hidden pt-28 md:pt-32" aria-labelledby="hero-heading">
        <div className="container-page grid items-center gap-6 lg:grid-cols-12">
          <div className="relative order-2 h-[380px] sm:h-[460px] lg:order-1 lg:col-span-7 lg:h-[620px]">
            <div className="absolute inset-0 rounded-[32px] bg-gradient-to-b from-mist to-transparent" aria-hidden="true" />
            <SceneFrame name="products" className="h-full w-full" />
          </div>
          <div className="relative z-10 order-1 lg:order-2 lg:col-span-5">
            <Reveal>
              <p className="eyebrow">{hero.hero_eyebrow}</p>
            </Reveal>
            <SplitHeading text={hero.hero_title} id="hero-heading" className="mt-6 text-display-lg" />
            <Reveal delay={0.3}>
              <p className="mt-6 text-lead text-ink-2">{hero.hero_subtitle}</p>
            </Reveal>
            <Reveal delay={0.4}>
              <dl className="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-lg)] border border-line bg-line text-sm">
                {LIFECYCLES.slice(1).map((l) => (
                  <div key={l.value} className="bg-paper px-4 py-3">
                    <dt className="sr-only">Status</dt>
                    <dd className="flex items-center gap-2 text-ink-2">
                      <span
                        className={`size-2 rounded-full ${l.value === 'available' ? 'bg-success' : l.value === 'coming_soon' ? 'bg-accent' : l.value === 'in_development' ? 'bg-warning' : 'bg-ink-3'}`}
                      />
                      {l.label}
                    </dd>
                  </div>
                ))}
              </dl>
            </Reveal>
          </div>
        </div>
      </section>

      {/* Overview */}
      {overview && (
        <section className="container-page py-20 md:py-28" aria-labelledby="overview-heading">
          <div className="grid gap-8 border-t border-line pt-12 md:grid-cols-12">
            <Reveal className="md:col-span-4">
              <p className="eyebrow">{overview.eyebrow}</p>
            </Reveal>
            <Reveal delay={0.05} className="md:col-span-8">
              <h2 id="overview-heading" className="text-display-md">
                {overview.title}
              </h2>
              <RichText text={overview.body} className="mt-6 max-w-2xl text-lead text-ink-2" />
            </Reveal>
          </div>
        </section>
      )}

      {/* Directory */}
      <section id="directory" className="container-page scroll-mt-24 pb-10" aria-labelledby="directory-heading">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 id="directory-heading" className="text-display-sm">
              Product directory
            </h2>
            <p className="mt-1 text-sm text-ink-2" aria-live="polite">
              {products.isLoading ? 'Loading products…' : `${total} ${total === 1 ? 'product' : 'products'}${filtered ? ' match your filters' : ''}`}
            </p>
          </div>
          <SearchInput value={search} onChange={(v) => update('q', v)} label="Search products" className="w-full md:w-80" />
        </div>
        <div className="mt-8 flex flex-col gap-4">
          {cats.length > 0 && (
            <FilterChips
              label="Filter by category"
              value={category}
              onChange={(v) => update('category', v)}
              options={[{ value: '', label: 'All categories' }, ...cats.map((c) => ({ value: c.slug, label: c.name, count: c.product_count }))]}
            />
          )}
          <FilterChips label="Filter by status" value={lifecycle} onChange={(v) => update('status', v)} options={LIFECYCLES} />
        </div>

        <div className="mt-10">
          {products.isLoading ? (
            <CardSkeletons />
          ) : products.isError ? (
            <ErrorState onRetry={() => products.refetch()} />
          ) : total === 0 && !filtered ? (
            <EmptyState title={empty?.title ?? 'Our first products are in development.'} body={empty?.body} />
          ) : total === 0 ? (
            <EmptyState
              compact
              title="No products match your filters."
              body="Try a different search or clear the filters."
              action={
                <Button variant="secondary" size="sm" onClick={() => setParams({}, { replace: true })}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <>
              <motion.ul layout className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                <AnimatePresence mode="popLayout">
                  {products.data!.results.map((p) => (
                    <motion.li key={p.id} layout initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ duration: 0.35 }}>
                      <ProductCard product={p} />
                    </motion.li>
                  ))}
                </AnimatePresence>
              </motion.ul>
              <div className="mt-12">
                <Pagination page={pageNum} count={total} pageSize={24} onChange={(p) => update('page', String(p))} />
              </div>
            </>
          )}
        </div>
      </section>

      <CtaBand section={sec(page, 'cta')} variant="lavender" />
    </>
  )
}
