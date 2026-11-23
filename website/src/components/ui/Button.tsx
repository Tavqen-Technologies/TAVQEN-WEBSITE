import { forwardRef, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { Magnetic } from '../motion/Magnetic'
import { Icon } from './Icon'

type Variant = 'primary' | 'secondary' | 'ghost' | 'accent' | 'danger'
type Size = 'sm' | 'md' | 'lg'

const base =
  'group relative inline-flex items-center justify-center gap-2.5 whitespace-nowrap font-semibold transition-[background-color,color,border-color,box-shadow,transform] duration-300 ease-[var(--ease-out-expo)] disabled:pointer-events-none disabled:opacity-50 select-none'

// Ocean Blue carries the primary action; cyan appears only as hover/focus detail.
const variants: Record<Variant, string> = {
  primary:
    'bg-accent text-on-accent hover:bg-accent-hover shadow-[0_8px_20px_-12px_color-mix(in_oklab,var(--color-ocean)_80%,transparent)] hover:shadow-[0_10px_24px_-12px_color-mix(in_oklab,var(--color-ocean)_80%,transparent),inset_0_-2px_0_var(--color-cyan)]',
  accent: 'bg-accent text-on-accent hover:bg-accent-hover',
  secondary: 'border border-accent/10 bg-accent-soft text-accent hover:border-highlight/70 hover:bg-cyan-soft',
  ghost: 'text-ink hover:bg-raised hover:text-accent',
  danger: 'bg-danger text-white hover:opacity-90',
}

const sizes: Record<Size, string> = {
  sm: 'h-10 px-4 text-[0.8125rem] rounded-[var(--radius-md)]',
  md: 'h-11 px-[1.375rem] text-sm rounded-[var(--radius-md)]',
  lg: 'h-[3.25rem] px-7 text-[0.9375rem] rounded-[var(--radius-md)]',
}

export function buttonClass(variant: Variant = 'primary', size: Size = 'md', extra = '') {
  return `${base} ${variants[variant]} ${sizes[size]} ${extra}`
}

interface CommonProps {
  variant?: Variant
  size?: Size
  icon?: 'arrowRight' | 'arrowUpRight' | 'download' | 'plus' | 'external' | 'arrowLeft'
  magnetic?: boolean
  children: ReactNode
}

function Inner({ children, icon }: { children: ReactNode; icon?: CommonProps['icon'] }) {
  return (
    <>
      {icon === 'arrowLeft' && <Icon name="arrowLeft" size={16} className="transition-transform duration-300 group-hover:-translate-x-0.5" />}
      <span>{children}</span>
      {icon && icon !== 'arrowLeft' && (
        <Icon
          name={icon}
          size={16}
          className="transition-transform duration-300 group-hover:translate-x-0.5 group-hover:[&]:translate-x-0.5"
        />
      )}
    </>
  )
}

type ButtonProps = CommonProps & ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', icon, magnetic, loading, className = '', children, disabled, ...rest },
  ref,
) {
  const btn = (
    <button
      ref={ref}
      className={buttonClass(variant, size, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? (
        <>
          <span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true" />
          <span>{children}</span>
        </>
      ) : (
        <Inner icon={icon}>{children}</Inner>
      )}
    </button>
  )
  return magnetic ? <Magnetic>{btn}</Magnetic> : btn
})

type LinkButtonProps = CommonProps & AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }

/** Router-aware link styled as a button. External URLs open safely. */
export function LinkButton({ to, variant = 'primary', size = 'md', icon, magnetic, className = '', children, ...rest }: LinkButtonProps) {
  const cls = buttonClass(variant, size, className)
  const external = /^(https?:|mailto:|tel:)/.test(to)
  const el = external ? (
    <a href={to} className={cls} target={to.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer" {...rest}>
      <Inner icon={icon}>{children}</Inner>
    </a>
  ) : to.startsWith('#') ? (
    <a href={to} className={cls} {...rest}>
      <Inner icon={icon}>{children}</Inner>
    </a>
  ) : (
    <Link to={to} className={cls} {...rest}>
      <Inner icon={icon}>{children}</Inner>
    </Link>
  )
  return magnetic ? <Magnetic>{el}</Magnetic> : el
}

/** Inline text link with animated underline. */
export function TextLink({ to, children, className = '' }: { to: string; children: ReactNode; className?: string }) {
  const cls = `group inline-flex items-center gap-2 text-sm font-semibold text-accent hover:text-accent-hover ${className}`
  const content = (
    <>
      <span className="bg-[linear-gradient(currentColor,currentColor)] bg-[length:0%_1px] bg-left-bottom bg-no-repeat pb-0.5 transition-[background-size] duration-500 ease-[var(--ease-out-expo)] group-hover:bg-[length:100%_1px]">
        {children}
      </span>
      <Icon name="arrowRight" size={15} className="transition-transform duration-300 group-hover:translate-x-1" />
    </>
  )
  if (/^https?:/.test(to))
    return (
      <a href={to} className={cls} target="_blank" rel="noopener noreferrer">
        {content}
      </a>
    )
  return (
    <Link to={to} className={cls}>
      {content}
    </Link>
  )
}
