import { forwardRef, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { Magnetic } from '../motion/Magnetic'
import { Icon } from './Icon'

type Variant = 'primary' | 'secondary' | 'ghost' | 'accent' | 'danger'
type Size = 'sm' | 'md' | 'lg'

const base =
  'group relative inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-[background-color,color,border-color,box-shadow,transform] duration-300 ease-[var(--ease-out-expo)] disabled:pointer-events-none disabled:opacity-50 select-none'

const variants: Record<Variant, string> = {
  primary: 'bg-ink text-white hover:bg-[#2a2a2a] shadow-[0_1px_0_rgb(255_255_255/0.08)_inset]',
  accent: 'bg-accent text-white hover:bg-accent-hover',
  secondary: 'bg-paper text-ink border border-line hover:border-ink/30',
  ghost: 'text-ink hover:bg-mist',
  danger: 'bg-danger text-white hover:bg-[#912018]',
}

const sizes: Record<Size, string> = {
  sm: 'h-9 px-3.5 text-[0.8125rem] rounded-full',
  md: 'h-11 px-5 text-sm rounded-full',
  lg: 'h-13 px-7 text-[0.9375rem] rounded-full',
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
  const cls = `group inline-flex items-center gap-1.5 text-sm font-medium text-ink ${className}`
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
