import { useId } from 'react'
import { Link } from 'react-router-dom'

import { Icon } from './Icon'

/** Breadcrumb trail; "Home" is always the first step. */
export function Breadcrumbs({ items: trail }: { items: { label: string; to?: string }[] }) {
  const items = [{ label: 'Home', to: '/' }, ...trail]
  return (
    <nav aria-label="Breadcrumb" className="text-sm text-ink-2">
      <ol className="flex flex-wrap items-center gap-2">
        {items.map((item, i) => (
          <li key={`${i}-${item.label}`} className="flex min-w-0 items-center gap-2">
            {item.to ? (
              <Link to={item.to} className="transition-colors hover:text-accent">
                {item.label}
              </Link>
            ) : (
              <span aria-current="page" className="text-ink line-clamp-1">
                {item.label}
              </span>
            )}
            {i < items.length - 1 && <span aria-hidden="true" className="text-ink-3">/</span>}
          </li>
        ))}
      </ol>
    </nav>
  )
}

export function Pagination({
  page,
  count,
  pageSize,
  onChange,
}: {
  page: number
  count: number
  pageSize: number
  onChange: (page: number) => void
}) {
  const pages = Math.max(1, Math.ceil(count / pageSize))
  if (pages <= 1) return null
  const btn =
    'inline-flex size-10 items-center justify-center rounded-[var(--radius-md)] border text-sm font-medium transition-colors disabled:opacity-40'
  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-center gap-2.5">
      <button className={`${btn} border-line text-ink-2 hover:border-line-strong hover:bg-raised hover:text-ink`} disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Previous page">
        <Icon name="arrowLeft" size={16} />
      </button>
      {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
        <button
          key={p}
          className={`${btn} ${p === page ? 'border-accent bg-accent text-on-accent' : 'border-line text-ink-2 hover:border-line-strong hover:bg-raised hover:text-ink'}`}
          aria-current={p === page ? 'page' : undefined}
          onClick={() => onChange(p)}
        >
          {p}
        </button>
      ))}
      <button className={`${btn} border-line text-ink-2 hover:border-line-strong hover:bg-raised hover:text-ink`} disabled={page >= pages} onClick={() => onChange(page + 1)} aria-label="Next page">
        <Icon name="arrowRight" size={16} />
      </button>
    </nav>
  )
}

export function SearchInput({
  value,
  onChange,
  label,
  placeholder,
  className = '',
}: {
  value: string
  onChange: (v: string) => void
  label: string
  placeholder?: string
  className?: string
}) {
  const id = useId()
  return (
    <div className={`relative ${className}`}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Icon name="search" size={18} className="pointer-events-none absolute top-1/2 left-[1.125rem] -translate-y-1/2 text-ink-3" />
      <input
        id={id}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? label}
        className="h-12 w-full rounded-[var(--radius-md)] border border-line bg-paper pr-4 pl-12 text-sm text-ink placeholder:text-ink-3 transition-[border-color,box-shadow] hover:border-line-strong focus:border-accent focus:shadow-[0_0_0_3px_color-mix(in_oklab,var(--color-accent)_22%,transparent)] focus:outline-none"
      />
    </div>
  )
}

export interface FilterOption {
  value: string
  label: string
  count?: number
}

export function FilterChips({
  options,
  value,
  onChange,
  label,
}: {
  options: FilterOption[]
  value: string
  onChange: (v: string) => void
  label: string
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2.5">
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value || 'all'}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={`inline-flex h-10 items-center gap-2 rounded-full border px-4 text-[0.8125rem] font-medium transition-all duration-300 ${
              active ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-paper text-ink-2 hover:border-line-strong hover:text-ink'
            }`}
          >
            {o.label}
            {o.count !== undefined && (
              <span className={`text-xs tabular-nums ${active ? 'text-accent/80' : 'text-ink-3'}`}>{o.count}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}
