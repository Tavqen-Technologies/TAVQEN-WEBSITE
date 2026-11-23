import { AnimatePresence, motion } from 'framer-motion'
import { useSearchParams } from 'react-router-dom'

import { CtaBand, sec } from '../../components/content/blocks'
import { ProjectCard, kindStyle } from '../../components/content/cards'
import { Seo } from '../../components/layout/Seo'
import { Reveal } from '../../components/motion/Reveal'
import { SplitHeading } from '../../components/motion/SplitHeading'
import { SceneFrame } from '../../components/three/SceneFrame'
import { Button } from '../../components/ui/Button'
import { FilterChips, Pagination, SearchInput } from '../../components/ui/Navigation'
import { CardSkeletons, EmptyState, ErrorState } from '../../components/ui/States'
import { useDebounced } from '../../lib/hooks'
import { useProjectCategories, useProjects } from '../../lib/queries'
import { usePageContent } from './usePageContent'

const KINDS = [
  { value: '', label: 'All work' },
  { value: 'client', label: 'Client' },
  { value: 'internal', label: 'Internal' },
  { value: 'experimental', label: 'Experimental' },
]
const PROGRESS = [
  { value: '', label: 'Any stage' },
  { value: 'completed', label: 'Completed' },
  { value: 'in_development', label: 'In development' },
]

export default function ProjectsPage() {
  const { page, hero } = usePageContent('projects')
  const [params, setParams] = useSearchParams()
  const search = params.get('q') ?? ''
  const kind = params.get('type') ?? ''
  const progress = params.get('stage') ?? ''
  const category = params.get('category') ?? ''
  const pageNum = Number(params.get('page') ?? 1) || 1
  const debounced = useDebounced(search, 300)
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    if (key !== 'page') next.delete('page')
    setParams(next, { replace: true, preventScrollReset: true })
  }
  const projects = useProjects({ search: debounced, kind, progress, category, page: pageNum })
  const categories = useProjectCategories()
  const list = projects.data?.results ?? []
  const total = projects.data?.count ?? 0
  const filtered = !!(debounced || kind || progress || category)
  const featured = !filtered && pageNum === 1 ? list.find((p) => p.is_featured) : undefined
  const rest = featured ? list.filter((p) => p.id !== featured.id) : list
  const empty = sec(page, 'empty')
  const cats = (categories.data ?? []).filter((c) => (c.project_count ?? 0) > 0)

  return (
    <>
      <Seo title={hero.seo_title || hero.title} description={hero.seo_description || hero.hero_subtitle} />

      {/* Hero — full-bleed gallery, statement and kind legend anchored bottom-left */}
      <section className="relative h-[min(78svh,640px)] min-h-[540px] overflow-hidden" aria-labelledby="hero-heading">
        <SceneFrame name="projects" className="absolute inset-0" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-canvas via-canvas/70 to-transparent max-lg:via-canvas/85" aria-hidden="true" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-canvas to-transparent" aria-hidden="true" />
        <div className="container-page relative flex h-full flex-col justify-end pb-12 md:pb-16">
          <div className="max-w-2xl">
            <Reveal>
              <p className="eyebrow">{hero.hero_eyebrow}</p>
            </Reveal>
            <SplitHeading text={hero.hero_title} id="hero-heading" className="mt-6 text-display-xl" />
            <Reveal delay={0.3}>
              <p className="mt-6 max-w-[34rem] text-lead text-ink-2">{hero.hero_subtitle}</p>
            </Reveal>
            <Reveal delay={0.4}>
              <ul className="mt-9 flex flex-wrap gap-x-8 gap-y-3 text-sm" aria-label="Project types">
                {(['client', 'internal', 'experimental'] as const).map((k) => (
                  <li key={k} className="flex items-center gap-2.5 text-ink-2">
                    <span className={`h-[3px] w-5 rounded-full ${kindStyle[k].bar}`} aria-hidden="true" />
                    <span className="font-medium text-ink capitalize">{k}</span>
                    <span className="hidden text-ink-3 sm:inline">— {kindStyle[k].note}</span>
                  </li>
                ))}
              </ul>
            </Reveal>
          </div>
        </div>
      </section>

      {featured && (
        <section className="container-page section-sm pb-0" aria-label="Featured project">
          <p className="eyebrow mb-6">Featured</p>
          <Reveal>
            <ProjectCard project={featured} size="lg" />
          </Reveal>
        </section>
      )}

      <section className="container-page section-sm" aria-labelledby="directory-heading">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
          <div>
            <h2 id="directory-heading" className="text-display-sm">
              All projects
            </h2>
            <p className="mt-2 text-sm text-ink-2" aria-live="polite">
              {projects.isLoading ? 'Loading projects…' : `${total} ${total === 1 ? 'project' : 'projects'}${filtered ? ' match your filters' : ''}`}
            </p>
          </div>
          <SearchInput value={search} onChange={(v) => update('q', v)} label="Search projects" className="w-full lg:w-96" />
        </div>
        <div className="mt-8 flex flex-col gap-4 border-b border-line pb-7 lg:flex-row lg:items-center lg:justify-between lg:gap-8">
          <FilterChips label="Filter by project type" value={kind} onChange={(v) => update('type', v)} options={KINDS} />
          <FilterChips label="Filter by stage" value={progress} onChange={(v) => update('stage', v)} options={PROGRESS} />
        </div>
        {cats.length > 0 && (
          <div className="mt-5">
            <FilterChips
              label="Filter by category"
              value={category}
              onChange={(v) => update('category', v)}
              options={[{ value: '', label: 'All categories' }, ...cats.map((c) => ({ value: c.slug, label: c.name, count: c.project_count }))]}
            />
          </div>
        )}

        <div className="mt-10">
          {projects.isLoading ? (
            <CardSkeletons count={4} className="lg:grid-cols-2" />
          ) : projects.isError ? (
            <ErrorState onRetry={() => projects.refetch()} />
          ) : total === 0 && !filtered ? (
            <EmptyState title={empty?.title ?? 'Case studies are on their way.'} body={empty?.body} />
          ) : rest.length === 0 && total === 0 ? (
            <EmptyState
              compact
              title="No projects match your filters."
              body="Try another combination or clear the filters."
              action={
                <Button variant="secondary" size="sm" onClick={() => setParams({}, { replace: true })}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <>
              <motion.ul layout className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 lg:gap-7">
                <AnimatePresence mode="popLayout">
                  {rest.map((p) => (
                    <motion.li
                      key={p.id}
                      layout
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                    >
                      <ProjectCard project={p} />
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

      <CtaBand section={sec(page, 'cta')} />
    </>
  )
}
