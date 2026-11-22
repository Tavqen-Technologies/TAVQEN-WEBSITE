import { AnimatePresence, motion } from 'framer-motion'
import { useSearchParams } from 'react-router-dom'

import { CtaBand, sec } from '../../components/content/blocks'
import { ProjectCard } from '../../components/content/cards'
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

      {/* Hero — full-bleed gallery, statement anchored bottom-left */}
      <section className="relative h-[92svh] min-h-[600px] overflow-hidden" aria-labelledby="hero-heading">
        <SceneFrame name="projects" className="absolute inset-0" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[50%] bg-gradient-to-t from-canvas via-canvas/80 to-transparent lg:hidden" aria-hidden="true" />
        <div className="container-page relative flex h-full flex-col justify-end pb-14 md:pb-20">
          <div className="max-w-3xl">
            <Reveal>
              <p className="eyebrow">{hero.hero_eyebrow}</p>
            </Reveal>
            <SplitHeading text={hero.hero_title} id="hero-heading" className="mt-6 text-display-xl" />
            <Reveal delay={0.3}>
              <p className="mt-6 max-w-xl text-lead text-ink-2">{hero.hero_subtitle}</p>
            </Reveal>
          </div>
        </div>
      </section>

      {featured && (
        <section className="container-page py-16 md:py-24" aria-label="Featured project">
          <p className="eyebrow mb-8">Featured</p>
          <Reveal>
            <ProjectCard project={featured} size="lg" />
          </Reveal>
        </section>
      )}

      <section className="container-page py-14 md:py-20" aria-labelledby="directory-heading">
        <div className="flex flex-col gap-6 border-b border-line pb-8 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 id="directory-heading" className="text-display-md">
              All projects
            </h2>
            <p className="mt-2 text-sm text-ink-2" aria-live="polite">
              {projects.isLoading ? 'Loading projects…' : `${total} ${total === 1 ? 'project' : 'projects'}${filtered ? ' match your filters' : ''}`}
            </p>
          </div>
          <SearchInput value={search} onChange={(v) => update('q', v)} label="Search projects" className="w-full md:w-80" />
        </div>
        <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <FilterChips label="Filter by project type" value={kind} onChange={(v) => update('type', v)} options={KINDS} />
          <FilterChips label="Filter by stage" value={progress} onChange={(v) => update('stage', v)} options={PROGRESS} />
        </div>
        {cats.length > 0 && (
          <div className="mt-3">
            <FilterChips
              label="Filter by category"
              value={category}
              onChange={(v) => update('category', v)}
              options={[{ value: '', label: 'All categories' }, ...cats.map((c) => ({ value: c.slug, label: c.name, count: c.project_count }))]}
            />
          </div>
        )}

        <div className="mt-12">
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
              <motion.ul layout className="grid gap-x-8 gap-y-16 md:grid-cols-2">
                <AnimatePresence mode="popLayout">
                  {rest.map((p, i) => (
                    <motion.li
                      key={p.id}
                      layout
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                      className={i % 2 === 1 ? 'md:mt-20' : ''}
                    >
                      <ProjectCard project={p} />
                    </motion.li>
                  ))}
                </AnimatePresence>
              </motion.ul>
              <div className="mt-16">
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
