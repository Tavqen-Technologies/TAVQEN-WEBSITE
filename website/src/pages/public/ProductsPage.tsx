import { AnimatePresence, motion } from 'framer-motion'
import { useSearchParams } from 'react-router-dom'

import { CtaBand, PageHero, RichText, sec } from '../../components/content/blocks'
import { ProductCard } from '../../components/content/cards'
import { Seo } from '../../components/layout/Seo'
import { Reveal } from '../../components/motion/Reveal'
import { Button, LinkButton } from '../../components/ui/Button'
import { FilterChips, Pagination, SearchInput } from '../../components/ui/Navigation'
import { CardSkeletons, EmptyState, ErrorState } from '../../components/ui/States'
import { contactHref } from '../../lib/contact'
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
const DOT: Record<string, string> = { available: 'bg-success', coming_soon: 'bg-accent', in_development: 'bg-warning', discontinued: 'bg-ink-3' }
const MEANING: Record<string, string> = {
  available: 'Released and supported',
  coming_soon: 'Launch announced',
  in_development: 'Being built now',
  discontinued: 'No longer offered',
}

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

      <PageHero
        reverse
        eyebrow={hero.hero_eyebrow}
        title={hero.hero_title}
        subtitle={hero.hero_subtitle}
        scene="products"
        titleClassName="text-display-lg"
        actions={
          <>
            <LinkButton to="#directory" size="lg" icon="arrowRight">
              Browse products
            </LinkButton>
            <LinkButton to={contactHref({ topic: 'general' })} size="lg" variant="secondary">
              Ask about a product
            </LinkButton>
          </>
        }
      />

      {overview && (
        <section className="container-page" aria-labelledby="overview-heading">
          <Reveal className="grid gap-5 border-y border-line py-10 md:grid-cols-12 md:gap-12 md:py-12">
            <div className="md:col-span-4">
              <p className="eyebrow mb-3">{overview.eyebrow}</p>
              <h2 id="overview-heading" className="text-display-sm">
                {overview.title}
              </h2>
            </div>
            <RichText text={overview.body} className="text-[1rem] leading-relaxed text-ink-2 md:col-span-8" />
          </Reveal>
        </section>
      )}

      <section id="directory" className="container-page section scroll-mt-24" aria-labelledby="directory-heading">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
          <div>
            <h2 id="directory-heading" className="text-display-sm">
              All products
            </h2>
            <p className="mt-2 text-sm text-ink-2" aria-live="polite">
              {products.isLoading ? 'Loading products…' : `${total} ${total === 1 ? 'product' : 'products'}${filtered ? ' match your filters' : ''}`}
            </p>
          </div>
          <SearchInput value={search} onChange={(v) => update('q', v)} label="Search products" className="w-full lg:w-96" />
        </div>
        {/* What each status badge means, next to the products it describes */}
        <dl className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-xs text-ink-2" aria-label="What the product statuses mean">
          {LIFECYCLES.slice(1).map((l) => (
            <div key={l.value} className="flex items-center gap-2">
              <span className={`size-2 rounded-full ${DOT[l.value]}`} aria-hidden="true" />
              <dt className="font-medium text-ink">{l.label}</dt>
              <dd>— {MEANING[l.value].toLowerCase()}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-6 flex flex-col gap-4 border-b border-line pb-7">
          <FilterChips label="Filter by status" value={lifecycle} onChange={(v) => update('status', v)} options={LIFECYCLES} />
          {cats.length > 0 && (
            <FilterChips
              label="Filter by category"
              value={category}
              onChange={(v) => update('category', v)}
              options={[{ value: '', label: 'All categories' }, ...cats.map((c) => ({ value: c.slug, label: c.name, count: c.product_count }))]}
            />
          )}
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
              <motion.ul layout className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 lg:gap-7">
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

      <CtaBand section={sec(page, 'cta')} variant="quiet" />
    </>
  )
}
