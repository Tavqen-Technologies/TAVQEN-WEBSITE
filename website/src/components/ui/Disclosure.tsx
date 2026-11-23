import { AnimatePresence, motion } from 'framer-motion'
import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react'

import { useReducedMotion } from '../../lib/hooks'
import { Icon } from './Icon'

/* ------------------------------------------------------------------
   Accordion — for secondary information (FAQs, service details on mobile).
   ------------------------------------------------------------------ */
export function AccordionItem({
  id,
  title,
  meta,
  open,
  onToggle,
  children,
  level = 3,
  className = '',
}: {
  id?: string
  title: ReactNode
  meta?: ReactNode
  open: boolean
  onToggle: () => void
  children: ReactNode
  level?: 2 | 3 | 4
  className?: string
}) {
  const uid = useId()
  const reduced = useReducedMotion()
  const H = `h${level}` as 'h3'
  return (
    <div id={id} className={`scroll-mt-24 border-t border-line ${className}`}>
      <H className="font-sans text-base">
        <button
          type="button"
          id={`${uid}-btn`}
          aria-expanded={open}
          aria-controls={`${uid}-panel`}
          onClick={onToggle}
          className="group flex w-full items-center gap-5 py-5 text-left"
        >
          {meta}
          <span className={`flex-1 font-display text-[1.0625rem] font-semibold tracking-tight transition-colors ${open ? 'text-accent' : 'text-ink group-hover:text-accent'}`}>{title}</span>
          <span
            className={`flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border transition-all duration-300 ${
              open ? 'border-accent bg-accent text-on-accent' : 'border-line text-ink-2 group-hover:border-line-strong'
            }`}
            aria-hidden="true"
          >
            <Icon name="plus" size={15} className={`transition-transform duration-300 ${open ? 'rotate-45' : ''}`} />
          </span>
        </button>
      </H>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={`${uid}-panel`}
            role="region"
            aria-labelledby={`${uid}-btn`}
            initial={reduced ? false : { height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={reduced ? undefined : { height: 0, opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div className="pb-7">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/* ------------------------------------------------------------------
   Tabs — WAI-ARIA tabs with roving tabindex (arrow keys, Home/End).
   ------------------------------------------------------------------ */
export interface TabItem {
  id: string
  label: ReactNode
  /** Optional leading element (number, icon). */
  meta?: ReactNode
  /** Short supporting line under the label (vertical tabs only). */
  hint?: ReactNode
}

export function Tabs({
  items,
  value,
  onChange,
  label,
  orientation = 'horizontal',
  className = '',
}: {
  items: TabItem[]
  value: string
  onChange: (id: string) => void
  label: string
  orientation?: 'horizontal' | 'vertical'
  className?: string
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const vertical = orientation === 'vertical'
  const onKey = (e: KeyboardEvent, i: number) => {
    const next = vertical ? ['ArrowDown'] : ['ArrowRight']
    const prev = vertical ? ['ArrowUp'] : ['ArrowLeft']
    let j = -1
    if (next.includes(e.key)) j = (i + 1) % items.length
    else if (prev.includes(e.key)) j = (i - 1 + items.length) % items.length
    else if (e.key === 'Home') j = 0
    else if (e.key === 'End') j = items.length - 1
    if (j < 0) return
    e.preventDefault()
    refs.current[j]?.focus()
    onChange(items[j].id)
  }
  return (
    <div role="tablist" aria-label={label} aria-orientation={orientation} className={`${vertical ? 'flex flex-col gap-1.5' : 'flex flex-wrap gap-2.5'} ${className}`}>
      {items.map((t, i) => {
        const active = t.id === value
        return (
          <button
            key={t.id}
            ref={(el) => {
              refs.current[i] = el
            }}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={active}
            aria-controls={`panel-${t.id}`}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(t.id)}
            onKeyDown={(e) => onKey(e, i)}
            className={
              vertical
                ? `group relative flex w-full items-start gap-4 rounded-[var(--radius-md)] px-4 py-3.5 text-left transition-colors ${
                    active ? 'bg-raised text-ink' : 'text-ink-2 hover:bg-paper hover:text-ink'
                  }`
                : `relative inline-flex h-11 items-center gap-2 rounded-[var(--radius-md)] border px-5 text-sm font-semibold transition-colors ${
                    active ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-paper text-ink-2 hover:border-line-strong hover:text-ink'
                  }`
            }
          >
            {vertical && (
              <span aria-hidden="true" className={`absolute top-3 bottom-3 left-0 w-[3px] rounded-full transition-colors ${active ? 'bg-accent' : 'bg-transparent'}`} />
            )}
            {t.meta}
            <span className="min-w-0">
              <span className={`block ${vertical ? 'font-display text-[0.9875rem] font-semibold tracking-tight' : ''}`}>{t.label}</span>
              {vertical && t.hint && <span className="mt-1 line-clamp-1 block text-xs text-ink-3">{t.hint}</span>}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export function TabPanel({ id, children, className = '' }: { id: string; children: ReactNode; className?: string }) {
  return (
    <div role="tabpanel" id={`panel-${id}`} aria-labelledby={`tab-${id}`} tabIndex={0} className={`focus-visible:outline-offset-4 ${className}`}>
      {children}
    </div>
  )
}
