import { CtaBand, NumberedList, RichText, sec } from '../../components/content/blocks'
import { TeamCard } from '../../components/content/cards'
import { Seo } from '../../components/layout/Seo'
import { Reveal } from '../../components/motion/Reveal'
import { SplitHeading } from '../../components/motion/SplitHeading'
import { SceneFrame } from '../../components/three/SceneFrame'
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

      {/* Hero — editorial headline left, collaborative composition floating right */}
      <section className="relative overflow-hidden pt-32 pb-10 md:pt-40 lg:min-h-[760px]" aria-labelledby="hero-heading">
        <div className="container-page relative z-10">
          <Reveal>
            <p className="eyebrow">{hero.hero_eyebrow}</p>
          </Reveal>
          <SplitHeading text={hero.hero_title} id="hero-heading" className="mt-7 max-w-[14ch] text-display-xl" />
          <Reveal delay={0.3}>
            <p className="mt-8 max-w-lg text-lead text-ink-2">{hero.hero_subtitle}</p>
          </Reveal>
        </div>
        <div className="relative mt-4 h-[360px] sm:h-[440px] lg:absolute lg:top-24 lg:right-0 lg:bottom-0 lg:mt-0 lg:h-auto lg:w-[52%]">
          <SceneFrame name="about" className="h-full w-full" />
        </div>
      </section>

      {/* Introduction + story */}
      <section className="container-page py-20 md:py-28">
        <div className="grid gap-16 lg:grid-cols-2">
          {intro && (
            <Reveal>
              <p className="eyebrow">{intro.eyebrow}</p>
              <h2 className="mt-5 text-display-md">{intro.title}</h2>
              <RichText text={intro.body} className="mt-6 text-[1.0625rem] leading-relaxed text-ink-2" />
            </Reveal>
          )}
          {story && (
            <Reveal delay={0.08} className="lg:mt-24">
              <p className="eyebrow">{story.eyebrow}</p>
              <h2 className="mt-5 text-display-md">{story.title}</h2>
              <RichText text={story.body} className="mt-6 text-[1.0625rem] leading-relaxed text-ink-2" />
            </Reveal>
          )}
        </div>
      </section>

      {/* Mission & vision */}
      {(mission || vision) && (
        <section className="container-page pb-20 md:pb-28" aria-label="Mission and vision">
          <div className="grid gap-5 md:grid-cols-2">
            {[mission, vision].filter(Boolean).map((s, i) => (
              <Reveal key={s!.key} delay={i * 0.08} className={`flex min-h-[320px] flex-col justify-between rounded-[28px] p-8 md:p-12 ${i === 0 ? 'bg-ink text-white' : 'bg-lavender'}`}>
                <p className={`eyebrow ${i === 0 ? '!text-white/65' : ''}`}>{s!.eyebrow}</p>
                <div>
                  <h2 className={`text-display-sm md:text-[2rem] md:leading-tight ${i === 0 ? '!text-white' : ''}`}>{s!.title}</h2>
                  {s!.body && <p className={`mt-4 ${i === 0 ? 'text-white/65' : 'text-ink-2'}`}>{s!.body}</p>}
                </div>
              </Reveal>
            ))}
          </div>
        </section>
      )}

      {/* Values */}
      {values && (
        <section className="container-page py-16 md:py-24" aria-labelledby="values-heading">
          <div className="grid gap-10 lg:grid-cols-12">
            <Reveal className="lg:col-span-4">
              <p className="eyebrow">{values.eyebrow}</p>
              <h2 id="values-heading" className="mt-5 text-display-md">
                {values.title}
              </h2>
            </Reveal>
            <div className="lg:col-span-8">
              <NumberedList items={values.items} />
            </div>
          </div>
        </section>
      )}

      {/* Technology philosophy */}
      {philosophy && (
        <section className="relative overflow-hidden bg-mist py-24 md:py-32" aria-labelledby="philosophy-heading">
          <div className="container-page grid gap-10 md:grid-cols-12">
            <Reveal className="md:col-span-4">
              <p className="eyebrow">{philosophy.eyebrow}</p>
            </Reveal>
            <Reveal delay={0.05} className="md:col-span-8">
              <h2 id="philosophy-heading" className="text-display-lg">
                {philosophy.title}
              </h2>
              <RichText text={philosophy.body} className="mt-6 max-w-2xl text-lead text-ink-2" />
            </Reveal>
          </div>
        </section>
      )}

      {/* Founding team & team members */}
      <section className="container-page py-20 md:py-28" aria-labelledby="team-heading">
        <Reveal className="max-w-2xl">
          <p className="eyebrow">{teamSec?.eyebrow ?? 'Team'}</p>
          <h2 id="team-heading" className="mt-5 text-display-md">
            {teamSec?.title ?? 'The people behind Tavqen.'}
          </h2>
        </Reveal>
        <div className="mt-12">
          {team.isLoading ? (
            <CardSkeletons count={3} className="lg:grid-cols-4" />
          ) : members.length === 0 ? (
            <EmptyState compact title="Team profiles coming soon." body={teamSec?.body} />
          ) : (
            <div className="space-y-16">
              {founders.length > 0 && (
                <div>
                  <h3 className="mb-6 text-sm font-semibold tracking-[0.12em] text-ink-3 uppercase">Founding team</h3>
                  <ul className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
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
                  {founders.length > 0 && <h3 className="mb-6 text-sm font-semibold tracking-[0.12em] text-ink-3 uppercase">Team</h3>}
                  <ul className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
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
      </section>

      {/* Journey */}
      {journey && (
        <section className="container-page pb-10" aria-labelledby="journey-heading">
          <div className="grid gap-10 border-t border-line pt-14 lg:grid-cols-12">
            <Reveal className="lg:col-span-4">
              <p className="eyebrow">{journey.eyebrow}</p>
              <h2 id="journey-heading" className="mt-5 text-display-md">
                {journey.title}
              </h2>
            </Reveal>
            <div className="lg:col-span-8">
              {journey.items.length > 0 ? (
                <ol className="relative border-l border-line pl-8">
                  {journey.items.map((m) => (
                    <Reveal as="li" key={m.title} className="relative pb-10 last:pb-0">
                      <span className="absolute top-2 -left-[37px] size-2.5 rounded-full bg-accent ring-4 ring-canvas" />
                      <h3 className="text-lg font-semibold">{m.title}</h3>
                      {m.description && <p className="mt-1 text-ink-2">{m.description}</p>}
                    </Reveal>
                  ))}
                </ol>
              ) : (
                <EmptyState compact title="Our journey is just being written." body={journey.body} />
              )}
            </div>
          </div>
        </section>
      )}

      <CtaBand section={sec(page, 'cta')} />
    </>
  )
}
