import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'

const control =
  'w-full rounded-[var(--radius-md)] border bg-paper px-4 text-[0.9375rem] text-ink placeholder:text-muted transition-[border-color,box-shadow] duration-200 hover:border-line-strong focus:outline-none focus:border-accent focus:shadow-[0_0_0_3px_color-mix(in_oklab,var(--color-cyan)_28%,transparent)] disabled:bg-mist disabled:text-ink-3 aria-[invalid=true]:border-danger aria-[invalid=true]:focus:shadow-[0_0_0_3px_color-mix(in_oklab,var(--color-danger)_22%,transparent)]'

interface WrapperProps {
  label: string
  error?: string
  hint?: string
  optional?: boolean
  required?: boolean
  className?: string
  children: (ids: { id: string; describedBy: string | undefined; invalid: boolean }) => ReactNode
}

export function FieldWrapper({ label, error, hint, optional, required, className = '', children }: WrapperProps) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  const errId = error ? `${id}-err` : undefined
  const describedBy = [hintId, errId].filter(Boolean).join(' ') || undefined
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2.5 flex items-baseline justify-between gap-3 text-sm font-medium text-ink">
        <span>
          {label}
          {required && (
            <span className="ml-0.5 text-accent" aria-hidden="true">
              *
            </span>
          )}
        </span>
        {optional && <span className="text-xs font-normal text-ink-3">Optional</span>}
      </label>
      {children({ id, describedBy, invalid: !!error })}
      {hint && !error && (
        <p id={hintId} className="mt-2 text-xs leading-relaxed text-ink-2">
          {hint}
        </p>
      )}
      {error && (
        <p id={errId} role="alert" className="mt-2 text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string
  error?: string
  hint?: string
  optional?: boolean
  wrapperClassName?: string
}

export const TextField = forwardRef<HTMLInputElement, InputProps>(function TextField(
  { label, error, hint, optional, wrapperClassName, className = '', required, ...rest },
  ref,
) {
  return (
    <FieldWrapper label={label} error={error} hint={hint} optional={optional} required={required} className={wrapperClassName}>
      {({ id, describedBy, invalid }) => (
        <input
          ref={ref}
          id={id}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          aria-required={required || undefined}
          className={`${control} h-12 ${invalid ? 'border-danger' : 'border-line'} ${className}`}
          {...rest}
        />
      )}
    </FieldWrapper>
  )
})

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string
  error?: string
  hint?: string
  optional?: boolean
  wrapperClassName?: string
}

export const TextAreaField = forwardRef<HTMLTextAreaElement, TextareaProps>(function TextAreaField(
  { label, error, hint, optional, wrapperClassName, className = '', required, rows = 5, ...rest },
  ref,
) {
  return (
    <FieldWrapper label={label} error={error} hint={hint} optional={optional} required={required} className={wrapperClassName}>
      {({ id, describedBy, invalid }) => (
        <textarea
          ref={ref}
          id={id}
          rows={rows}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          aria-required={required || undefined}
          className={`${control} resize-y py-3 leading-relaxed ${invalid ? 'border-danger' : 'border-line'} ${className}`}
          {...rest}
        />
      )}
    </FieldWrapper>
  )
})

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label: string
  error?: string
  hint?: string
  optional?: boolean
  wrapperClassName?: string
  options: { value: string; label: string }[]
  placeholder?: string
}

export const SelectField = forwardRef<HTMLSelectElement, SelectProps>(function SelectField(
  { label, error, hint, optional, wrapperClassName, className = '', options, placeholder, required, ...rest },
  ref,
) {
  return (
    <FieldWrapper label={label} error={error} hint={hint} optional={optional} required={required} className={wrapperClassName}>
      {({ id, describedBy, invalid }) => (
        <div className="relative">
          <select
            ref={ref}
            id={id}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            aria-required={required || undefined}
            className={`${control} h-12 appearance-none pr-10 ${invalid ? 'border-danger' : 'border-line'} ${className}`}
            {...rest}
          >
            {placeholder !== undefined && <option value="">{placeholder}</option>}
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <svg className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-ink-2" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
            <path d="M2.5 4.5L6 8l3.5-3.5" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" />
          </svg>
        </div>
      )}
    </FieldWrapper>
  )
})

type CheckboxProps = InputHTMLAttributes<HTMLInputElement> & { label: ReactNode; error?: string }

export const CheckboxField = forwardRef<HTMLInputElement, CheckboxProps>(function CheckboxField(
  { label, error, className = '', ...rest },
  ref,
) {
  const id = useId()
  return (
    <div className={className}>
      <div className="flex items-start gap-3.5">
        <input
          ref={ref}
          id={id}
          type="checkbox"
          aria-invalid={!!error || undefined}
          aria-describedby={error ? `${id}-err` : undefined}
          className="mt-0.5 size-5 shrink-0 cursor-pointer rounded border-line accent-accent"
          {...rest}
        />
        <label htmlFor={id} className="cursor-pointer text-sm leading-relaxed text-ink-2">
          {label}
        </label>
      </div>
      {error && (
        <p id={`${id}-err`} role="alert" className="mt-1.5 text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  )
})

/** Segmented radio group (e.g. inquiry type, contact method). */
export function SegmentedField({
  label,
  name,
  value,
  onChange,
  options,
  error,
}: {
  label: string
  name: string
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string; description?: string }[]
  error?: string
}) {
  return (
    <fieldset>
      <legend className="mb-2.5 text-sm font-medium text-ink">{label}</legend>
      <div className="grid gap-3 sm:grid-cols-3">
        {options.map((o) => {
          const checked = o.value === value
          return (
            <label
              key={o.value}
              className={`relative flex cursor-pointer flex-col rounded-[var(--radius-md)] border px-4 py-3.5 transition-all duration-200 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus ${
                checked ? 'border-accent bg-accent-soft shadow-[0_0_0_1px_var(--color-accent)]' : 'border-line bg-paper hover:border-line-strong'
              }`}
            >
              <input
                type="radio"
                name={name}
                value={o.value}
                checked={checked}
                onChange={() => onChange(o.value)}
                className="sr-only"
              />
              <span className="text-sm font-semibold text-ink">{o.label}</span>
              {o.description && <span className="mt-0.5 text-xs text-ink-2">{o.description}</span>}
            </label>
          )
        })}
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </fieldset>
  )
}
