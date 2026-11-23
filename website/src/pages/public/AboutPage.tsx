import { CtaBand, PageHero, RichText, sec } from '../../components/content/blocks'
import { TeamCard } from '../../components/content/cards'
import { Seo } from '../../components/layout/Seo'
import { Reveal } from '../../components/motion/Reveal'
import { CardSkeletons, EmptyState } from '../../components/ui/States'
import { useTeam } from '../../lib/queries'
import { usePageContent } from './usePageContent'

export default function AboutPage() {
  const { page, hero } = usePageContent('about')
  const team = useTeam()
  const members = team.data ?? []
  const founders = members.filter((m) => m.is_founder)
  const others = members.filter((m) => !m.is_founder)
  const intro = sec(page, 'introduction')
  const story = sec(page, 'story')
  const mission = sec(page, 'mission')
  const vision = sec(page, 'vision')
  const values = sec(page, 'values')
  const philosophy = sec(page, 'philosophy')
  const teamSec = sec(page, 'team')
  const journey = sec(page, 'journey')

  return (
    <>
      <Seo title={hero.seo_title || hero.title} description={hero.seo_description || hero.hero_subtitle} />

      <PageHero reverse eyebrow={hero.hero_eyebrow} title={hero.hero_title} subtitle={hero.hero_subtitle} scene="about" />

      {/* Who we are + our story */}
      {(intro || story) && (
        <section className="container-page section" aria-label="Who we are">
          {/* Editorial columns: a reading layout, not two boxed cards */}
          <div className="grid gap-12 lg:grid-cols-2 lg:gap-20">
            {[intro, story].filter(Boolean).map((s, i) => (
              <Reveal key={s!.key} delay={i * 0.06} className="border-t-2 border-ink pt-7">
                <p className="eyebrow mb-4">{s!.eyebrow}</p>
                <h2 className="text-display-sm">{s!.title}</h2>
                <RichText text={s!.body} className="mt-5 max-w-[60ch] text-[1.0625rem] leading-relaxed text-ink-2" />
              </Reveal>
            ))}
          </div>
        </section>
      )}

      {/* Mission, vision and values */}
      {(mission || vision || values) && (
        <section className="section border-y border-line bg-mist/60" aria-labelledby="values-heading">
          <div className="container-page">
            <div className="grid gap-6 md:grid-cols-2 lg:gap-8">
              {[mission, vision].filter(Boolean).map((s, i) => (
                <Reveal key={s!.key} delay={i * 0.06} className={`relative overflow-hidden rounded-[var(--radius-xl)] border p-7 md:p-10 ${i === 0 ? 'border-cyan/40 bg-[linear-gradient(135deg,var(--color-cyan-soft),var(--color-ice))]' : 'border-line bg-paper'}`}>
                  <p className="eyebrow mb-4">{s!.eyebrow}</p>
                  <h2 className="text-[clamp(1.25rem,1.05rem+0.8vw,1.75rem)] leading-snug font-bold tracking-[-0.02em]">{s!.title}</h2>
                  {s!.body && <p className="mt-4 leading-relaxed text-ink-2">{s!.body}</p>}
                </Reveal>
              ))}
            </div>
            {values && (
              <div className="mt-16">
                <Reveal className="mb-8 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
                  <div>
                    <p className="eyebrow mb-4">{values.eyebrow}</p>
                    <h2 id="values-heading" className="text-display-md">
                      {values.title}
                    </h2>
                  </div>
                </Reveal>
                <ul className={`grid gap-x-10 sm:grid-cols-2 ${values.items.length % 3 === 0 ? 'lg:grid-cols-3' : values.items.length >= 4 ? 'lg:grid-cols-4' : ''}`}>
                  {values.items.map((v, i) => (
                    <Reveal as="li" key={v.title} delay={i * 0.04} className="border-t border-line-strong py-6">
                      <h3 className="text-[1.125rem] font-semibold tracking-tight">{v.title}</h3>
                      {v.description && <p className="mt-2 text-[0.9375rem] leading-relaxed text-ink-2">{v.description}</p>}
                    </Reveal>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Technology philosophy — one statement */}
      {philosophy && (
        <section className="container-page section" aria-labelledby="philosophy-heading">
          <div className="grid gap-6 md:grid-cols-12 md:gap-12">
            <Reveal className="md:col-span-4">
              <p className="eyebrow">{philosophy.eyebrow}</p>
            </Reveal>
            <Reveal delay={0.05} className="md:col-span-8">
              <h2 id="philosophy-heading" className="text-display-md">
                {philosophy.title}
              </h2>
              <RichText text={philosophy.body} className="mt-5 max-w-2xl text-[1rem] leading-relaxed text-ink-2" />
            </Reveal>
          </div>
        </section>
      )}

      {/* Team + journey */}
      <section className="container-page section pt-0" aria-labelledby="team-heading">
        <div className={`grid gap-14 ${members.length === 0 ? 'lg:grid-cols-2 lg:gap-16' : ''}`}>
          <div>
            <Reveal className="mb-8">
              <p className="eyebrow mb-4">{teamSec?.eyebrow ?? 'Team'}</p>
              <h2 id="team-heading" className="text-display-sm">
                {teamSec?.title ?? 'The people behind Tavqen.'}
              </h2>
            </Reveal>
            {team.isLoading ? (
              <CardSkeletons count={3} className="lg:grid-cols-4" />
            ) : members.length === 0 ? (
              <EmptyState compact align="left" title="Team profiles coming soon." body={teamSec?.body} />
            ) : (
              <div className="space-y-12">
                {founders.length > 0 && (
                  <div>
                    <h3 className="mb-5 text-xs font-semibold tracking-[0.16em] text-ocean-light uppercase">Founding team</h3>
                    <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                      {founders.map((m) => (
                        <li key={m.id}>
                          <TeamCard member={m} />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {others.length > 0 && (
                  <div>
                    {founders.length > 0 && <h3 className="mb-5 text-xs font-semibold tracking-[0.16em] text-ocean-light uppercase">Team</h3>}
                    <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                      {others.map((m) => (
                        <li key={m.id}>
                          <TeamCard member={m} />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>

          {journey && (
            <div aria-labelledby="journey-heading" role="region">
              <Reveal className="mb-8">
                <p className="eyebrow mb-4">{journey.eyebrow}</p>
                <h2 id="journey-heading" className="text-display-sm">
                  {journey.title}
                </h2>
              </Reveal>
              {journey.items.length > 0 ? (
                <ol className={`relative grid gap-x-10 border-line ${members.length ? 'md:grid-cols-2 lg:grid-cols-4' : ''}`}>
                  {journey.items.map((m) => (
                    <Reveal as="li" key={m.title} className="relative border-l-2 border-line py-4 pl-6">
                      <span className="absolute top-5 -left-[7px] size-3 rounded-full border-2 border-canvas bg-accent" aria-hidden="true" />
                      <h3 className="text-[1.0625rem] font-semibold">{m.title}</h3>
                      {m.description && <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{m.description}</p>}
                    </Reveal>
                  ))}
                </ol>
              ) : (
                <EmptyState compact align="left" title="Our journey is just being written." body={journey.body} />
              )}
            </div>
          )}
        </div>
      </section>

      <CtaBand section={sec(page, 'cta')} />
    </>
  )
}
