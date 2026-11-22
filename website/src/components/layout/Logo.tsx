import { Link } from 'react-router-dom'

/** Tavqen wordmark: a geometric "T" mark with an accent wedge. */
export function LogoMark({ size = 28, inverted = false }: { size?: number; inverted?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill={inverted ? '#FAFAF8' : '#171717'} />
      <path d="M16 20h32v7H35.5v21h-7V27H16z" fill={inverted ? '#171717' : '#FAFAF8'} />
      <path d="M38 34l10 0-10 14z" fill="#7354D8" />
    </svg>
  )
}

export function Logo({ name = 'Tavqen', inverted = false }: { name?: string; inverted?: boolean }) {
  return (
    <Link to="/" className="group inline-flex items-center gap-2.5" aria-label={`${name} — home`}>
      <LogoMark inverted={inverted} />
      <span className={`font-display text-[1.0625rem] font-bold tracking-[-0.02em] ${inverted ? 'text-white' : 'text-ink'}`}>
        {name}
        <span className="text-accent">.</span>
      </span>
    </Link>
  )
}
