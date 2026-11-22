import { useId } from 'react'
import { Link } from 'react-router-dom'

import { Icon } from './Icon'

export function Breadcrumbs({ items }: { items: { label: string; to?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-sm text-ink-2">
      <ol className="flex flex-wrap items-center gap-1.5">
        {items.map((item, i) => (
          <li key={item.label} className="flex items-center gap-1.5">
            {item.to ? (
              <Link to={item.to} className="transition-colors hover:text-ink">
                {item.label}
              </Link>
            ) : (
              <span aria-current="page" className="text-ink">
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
    'inline-flex size-10 items-center justify-center rounded-full border text-sm transition-colors disabled:opacity-40'
  return (
    <nav aria-label="Pagination" className="flex items-center justify-center gap-2">
      <button className={`${btn} border-line hover:border-ink/30`} disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Previous page">
        <Icon name="arrowLeft" size={16} />
      </button>
      {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
        <button
          key={p}
          className={`${btn} ${p === page ? 'border-ink bg-ink text-white' : 'border-line hover:border-ink/30'}`}
          aria-current={p === page ? 'page' : undefined}
          onClick={() => onChange(p)}
        >
          {p}
        </button>
      ))}
      <button className={`${btn} border-line hover:border-ink/30`} disabled={page >= pages} onClick={() => onChange(page + 1)} aria-label="Next page">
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
      <Icon name="search" size={18} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink-3" />
      <input
        id={id}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? label}
        className="h-11 w-full rounded-full border border-line bg-paper pr-4 pl-11 text-sm text-ink placeholder:text-ink-3 transition-colors hover:border-line-strong focus:border-accent focus:outline-none focus-visible:outline-2 focus-visible:outline-accent/30"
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
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value || 'all'}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={`inline-flex h-9 items-center gap-2 rounded-full border px-4 text-[0.8125rem] font-medium transition-all duration-300 ${
              active ? 'border-ink bg-ink text-white' : 'border-line bg-paper text-ink-2 hover:border-ink/30 hover:text-ink'
            }`}
          >
            {o.label}
            {o.count !== undefined && (
              <span className={`text-xs ${active ? 'text-white/60' : 'text-ink-3'}`}>{o.count}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}
