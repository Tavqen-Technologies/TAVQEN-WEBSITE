/**
 * The approved section layouts as picture cards: a tiny wireframe, the layout's
 * name and what it is for. Used by "Add a section" and by each added section.
 */
import type { ReactNode } from 'react'

import { SECTION_LAYOUTS } from '../../lib/sectionKeys'

const bar = (w: string, tone = 'bg-ink/20') => <span className={`block h-1 rounded-full ${tone}`} style={{ width: w }} />
const box = (cls = '') => <span className={`block rounded-[3px] bg-accent/25 ${cls}`} />

const THUMBS: Record<string, ReactNode> = {
  text: (
    <span className="flex flex-col items-center gap-1">
      {bar('60%', 'bg-ink/40')}
      {bar('80%')}
      {bar('70%')}
      <span className="mt-1 block h-2 w-8 rounded-full bg-accent/50" />
    </span>
  ),
  image_text: (
    <span className="grid grid-cols-2 items-center gap-1.5">
      {box('h-9')}
      <span className="flex flex-col gap-1">{bar('90%', 'bg-ink/40')}{bar('100%')}{bar('70%')}</span>
    </span>
  ),
  text_image: (
    <span className="grid grid-cols-2 items-center gap-1.5">
      <span className="flex flex-col gap-1">{bar('90%', 'bg-ink/40')}{bar('100%')}{bar('70%')}</span>
      {box('h-9')}
    </span>
  ),
  cards: (
    <span className="grid grid-cols-3 gap-1">
      {[0, 1, 2].map((i) => (
        <span key={i} className="flex h-8 flex-col gap-0.5 rounded-[3px] border border-ink/15 p-1">{box('h-1.5 w-1.5')}{bar('90%')}{bar('60%')}</span>
      ))}
    </span>
  ),
  stats: (
    <span className="grid grid-cols-4 gap-1">
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className="flex h-7 flex-col items-center justify-center gap-0.5 rounded-[3px] border border-ink/15"><span className="block h-1.5 w-3 rounded bg-accent/60" />{bar('70%')}</span>
      ))}
    </span>
  ),
  steps: (
    <span className="flex flex-col gap-1 border-l-2 border-accent/50 pl-1.5">
      {[0, 1, 2].map((i) => (
        <span key={i} className="block h-2 rounded-[3px] border border-ink/15" />
      ))}
    </span>
  ),
  gallery: (
    <span className="grid grid-cols-3 gap-1">
      {[0, 1, 2, 3, 4, 5].map((i) => <span key={i}>{box('h-3.5')}</span>)}
    </span>
  ),
  logos: (
    <span className="flex items-center justify-center gap-1.5">
      {[0, 1, 2, 3].map((i) => <span key={i} className="block h-2 w-4 rounded-sm bg-ink/25" />)}
    </span>
  ),
  faq: (
    <span className="flex flex-col gap-1">
      {[0, 1, 2].map((i) => (
        <span key={i} className="flex h-2.5 items-center justify-between rounded-[3px] border border-ink/15 px-1">{bar('60%')}<span className="text-[7px] leading-none text-ink/40">+</span></span>
      ))}
    </span>
  ),
  cta: (
    <span className="flex flex-col items-center gap-1 rounded-[4px] bg-accent/10 py-1.5">
      {bar('60%', 'bg-ink/40')}
      <span className="block h-2 w-8 rounded-full bg-accent/50" />
    </span>
  ),
}

export function LayoutPicker({ value, onChange, disabled, name }: { value: string; onChange: (v: string) => void; disabled?: boolean; name: string }) {
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-2 text-sm font-medium">Layout</legend>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {SECTION_LAYOUTS.map((l) => {
          const on = value === l.value
          return (
            <label
              key={l.value}
              className={`flex cursor-pointer flex-col gap-2 rounded-lg border p-2.5 text-left transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-cyan/40 ${on ? 'border-accent bg-accent-soft' : 'border-line bg-paper hover:border-ink/30'}`}
            >
              <input type="radio" name={name} value={l.value} checked={on} onChange={() => onChange(l.value)} className="sr-only" />
              <span className="flex h-12 items-center rounded-md bg-mist px-2.5" aria-hidden="true">
                <span className="w-full">{THUMBS[l.value]}</span>
              </span>
              <span className="text-xs font-semibold">{l.label}</span>
              <span className="text-[0.6875rem] leading-snug text-ink-2">{l.hint}</span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
