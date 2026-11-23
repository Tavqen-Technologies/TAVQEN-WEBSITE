import { useQuery } from '@tanstack/react-query'
import { useId, useState, type KeyboardEvent, type ReactNode } from 'react'

import { Icon } from '../components/ui/Icon'
import { Modal } from '../components/ui/Modal'
import { api } from '../lib/api'
import type { Media, Paginated } from '../lib/types'
import { MediaLibrary } from './pages/MediaLibraryPage'
import type { FieldDef } from './resources'

export const inputCls =
  'w-full rounded-lg border border-line bg-paper px-3.5 py-2.5 text-sm text-ink placeholder:text-muted transition hover:border-line-strong focus:border-accent focus:outline-none focus:ring-[3px] focus:ring-cyan/30 aria-[invalid=true]:border-danger'

export function FieldShell({ label, help, error, required, htmlFor, children }: { label: string; help?: string; error?: string; required?: boolean; htmlFor?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-2 block text-[0.8125rem] font-medium text-ink">
        {label}
        {required && <span className="text-accent"> *</span>}
      </label>
      {children}
      {help && !error && <p className="mt-1.5 text-xs leading-relaxed text-ink-3">{help}</p>}
      {error && (
        <p role="alert" className="mt-1.5 text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

function TagsInput({ id, value, onChange, placeholder }: { id: string; value: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  const [draft, setDraft] = useState('')
  const add = () => {
    const parts = draft.split(/,(?![^()]*\))/).map((s) => s.trim()).filter(Boolean)
    if (parts.length) onChange([...value, ...parts.filter((p) => !value.includes(p))])
    setDraft('')
  }
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      add()
    } else if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1))
  }
  return (
    <div className={`${inputCls} flex min-h-[44px] flex-wrap items-center gap-2 py-2`}>
      {value.map((v, i) => (
        <span key={`${v}-${i}`} className="inline-flex max-w-full items-center gap-1 rounded-md bg-mist px-2 py-0.5 text-xs">
          <span className="truncate">{v}</span>
          <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label={`Remove ${v}`} className="text-ink-3 hover:text-danger">
            <Icon name="close" size={12} />
          </button>
        </span>
      ))}
      <input id={id} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} onBlur={add} placeholder={value.length ? '' : (placeholder ?? 'Type and press Enter')} className="min-w-[120px] flex-1 bg-transparent py-0.5 outline-none" />
    </div>
  )
}

type Row = Record<string, unknown>

function Repeater({ value, onChange, columns, addLabel }: { value: Row[]; onChange: (v: Row[]) => void; columns: { key: string; label: string; type?: 'text' | 'textarea' | 'checkbox' | 'url' }[]; addLabel: string }) {
  const update = (i: number, key: string, v: unknown) => onChange(value.map((row, j) => (j === i ? { ...row, [key]: v } : row)))
  const move = (i: number, d: number) => {
    const next = [...value]
    const [r] = next.splice(i, 1)
    next.splice(i + d, 0, r)
    onChange(next)
  }
  return (
    <div className="space-y-3">
      {value.map((row, i) => (
        <div key={i} className="flex gap-3 rounded-lg border border-line bg-canvas p-3">
          <div className={`grid flex-1 gap-2.5 ${columns.length > 2 ? 'sm:grid-cols-[1fr_1fr_1.6fr_auto]' : columns.some((c) => c.type === 'textarea') ? '' : 'sm:grid-cols-2'}`}>
            {columns.map((c) =>
              c.type === 'checkbox' ? (
                <label key={c.key} className="flex items-center gap-2 text-xs whitespace-nowrap text-ink-2">
                  <input type="checkbox" checked={!!row[c.key]} onChange={(e) => update(i, c.key, e.target.checked)} className="size-4 accent-accent" />
                  {c.label}
                </label>
              ) : c.type === 'textarea' ? (
                <textarea key={c.key} aria-label={c.label} placeholder={c.label} rows={2} value={String(row[c.key] ?? '')} onChange={(e) => update(i, c.key, e.target.value)} className={inputCls} />
              ) : (
                <input key={c.key} aria-label={c.label} placeholder={c.label} type={c.type === 'url' ? 'url' : 'text'} value={String(row[c.key] ?? '')} onChange={(e) => update(i, c.key, e.target.value)} className={inputCls} />
              ),
            )}
          </div>
          <div className="flex flex-col gap-1">
            <button type="button" disabled={i === 0} onClick={() => move(i, -1)} className="rounded p-1 text-ink-3 hover:text-ink disabled:opacity-30" aria-label="Move up">
              <Icon name="arrowRight" size={14} className="-rotate-90" />
            </button>
            <button type="button" disabled={i === value.length - 1} onClick={() => move(i, 1)} className="rounded p-1 text-ink-3 hover:text-ink disabled:opacity-30" aria-label="Move down">
              <Icon name="arrowRight" size={14} className="rotate-90" />
            </button>
            <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="rounded p-1 text-ink-3 hover:text-danger" aria-label="Remove row">
              <Icon name="close" size={14} />
            </button>
          </div>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...value, {}])} className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-line-strong px-3 py-1.5 text-xs font-medium text-ink-2 hover:border-accent hover:text-accent">
        <Icon name="plus" size={14} /> {addLabel}
      </button>
    </div>
  )
}

export function MediaPicker({ value, onChange, multiple = false, onPickMany }: { value: Media | null; onChange: (m: Media | null) => void; multiple?: boolean; onPickMany?: (m: Media) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex items-center gap-3">
      {!multiple && value ? (
        <div className="relative size-20 overflow-hidden rounded-lg border border-line bg-mist">
          <img src={value.url} alt={value.alt_text} className="h-full w-full object-cover" />
        </div>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <button type="button" onClick={() => setOpen(true)} className="rounded-lg border border-line bg-paper px-3 py-1.5 text-xs font-medium hover:border-ink/30">
          {multiple ? 'Add from library' : value ? 'Replace image' : 'Choose image'}
        </button>
        {!multiple && value && (
          <button type="button" onClick={() => onChange(null)} className="text-left text-xs text-danger hover:underline">
            Remove
          </button>
        )}
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Media library" description="Choose an existing image or upload a new one." size="xl">
        <MediaLibrary
          picker
          onPick={(m) => {
            if (multiple) onPickMany?.(m)
            else onChange(m)
            setOpen(false)
          }}
        />
      </Modal>
    </div>
  )
}

function RelationSelect({ id, field, value, onChange, multi }: { id: string; field: FieldDef; value: unknown; onChange: (v: unknown) => void; multi?: boolean }) {
  const { data } = useQuery({
    queryKey: ['admin-options', field.endpoint],
    queryFn: () => api.get<Paginated<Row>>(field.endpoint!, { page_size: 200 }),
    staleTime: 60_000,
  })
  const opts = (data?.results ?? []).map((r) => ({ value: Number(r.id), label: String(r[field.labelKey ?? 'name'] ?? r.id) }))
  if (multi) {
    const selected = new Set((value as number[]) ?? [])
    return (
      <div className="max-h-48 overflow-y-auto rounded-lg border border-line bg-paper p-2">
        {opts.length === 0 && <p className="p-2 text-xs text-ink-3">Nothing to select yet.</p>}
        {opts.map((o) => (
          <label key={o.value} className="flex items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-mist">
            <input
              type="checkbox"
              className="size-4 accent-accent"
              checked={selected.has(o.value)}
              onChange={(e) => {
                const next = new Set(selected)
                if (e.target.checked) next.add(o.value)
                else next.delete(o.value)
                onChange([...next])
              }}
            />
            {o.label}
          </label>
        ))}
      </div>
    )
  }
  return (
    <select id={id} value={value == null ? '' : String(value)} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)} className={inputCls}>
      <option value="">— None —</option>
      {opts.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

interface FieldInputProps {
  field: FieldDef
  value: unknown
  onChange: (v: unknown) => void
  error?: string
  disabled?: boolean
}

export function FieldInput({ field, value, onChange, error, disabled }: FieldInputProps) {
  const id = useId()
  const common = { id, disabled, 'aria-invalid': !!error || undefined, className: inputCls }
  let control: ReactNode
  switch (field.type) {
    case 'textarea':
      control = <textarea {...common} rows={field.wide ? 5 : 3} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />
      break
    case 'number':
      control = <input {...common} type="number" value={value == null ? '' : String(value)} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))} />
      break
    case 'boolean':
      return (
        <label className="flex items-center gap-2.5 pt-6 text-sm">
          <input type="checkbox" checked={!!value} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-accent" />
          {field.label}
        </label>
      )
    case 'select':
      control = (
        <select {...common} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)}>
          {!field.required && <option value="">—</option>}
          {field.options?.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )
      break
    case 'date':
      control = <input {...common} type="date" value={String(value ?? '')} onChange={(e) => onChange(e.target.value || null)} />
      break
    case 'color':
      control = (
        <div className="flex items-center gap-3">
          <input type="color" aria-label={`${field.label} picker`} value={String(value || '#00cfe8')} onChange={(e) => onChange(e.target.value)} className="h-10 w-12 cursor-pointer rounded border border-line" />
          <input {...common} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} placeholder="#00CFE8" />
        </div>
      )
      break
    case 'tags':
      control = <TagsInput id={id} value={(value as string[]) ?? []} onChange={onChange} placeholder={field.placeholder} />
      break
    case 'items':
      control = <Repeater value={(value as Row[]) ?? []} onChange={onChange} addLabel="Add item" columns={[{ key: 'title', label: 'Title' }, { key: 'description', label: 'Description', type: 'textarea' }]} />
      break
    case 'links':
      control = <Repeater value={(value as Row[]) ?? []} onChange={onChange} addLabel="Add link" columns={[{ key: 'label', label: 'Platform (e.g. LinkedIn)' }, { key: 'url', label: 'Full profile URL, https://…', type: 'url' }]} />
      break
    case 'downloads':
      control = (
        <Repeater
          value={(value as Row[]) ?? []}
          onChange={onChange}
          addLabel="Add download"
          columns={[
            { key: 'platform', label: 'Platform' },
            { key: 'label', label: 'Button label' },
            { key: 'url', label: 'https://… official URL', type: 'url' },
            { key: 'verified', label: 'Verified', type: 'checkbox' },
          ]}
        />
      )
      break
    case 'media':
      control = <MediaPicker value={(value as Media) ?? null} onChange={onChange} />
      break
    case 'gallery': {
      const items = ((value as { media: Media; caption: string }[]) ?? []).filter((i) => i?.media)
      control = (
        <div className="space-y-3">
          {items.length > 0 && (
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((it, i) => (
                <li key={`${it.media.id}-${i}`} className="flex gap-2 rounded-lg border border-line bg-canvas p-2">
                  <img src={it.media.url} alt={it.media.alt_text} className="size-14 shrink-0 rounded object-cover" />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <input aria-label="Caption" placeholder="Caption" value={it.caption} onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, caption: e.target.value } : x)))} className={`${inputCls} py-1 text-xs`} />
                    <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} className="self-start text-xs text-danger hover:underline">
                      Remove
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <MediaPicker multiple value={null} onChange={() => {}} onPickMany={(m) => onChange([...items, { media: m, caption: '' }])} />
        </div>
      )
      break
    }
    case 'relation':
      control = <RelationSelect id={id} field={field} value={value} onChange={onChange} />
      break
    case 'relationMulti':
      control = <RelationSelect id={id} field={field} value={value} onChange={onChange} multi />
      break
    default:
      control = <input {...common} type={field.type === 'url' ? 'url' : field.type === 'email' ? 'email' : 'text'} value={String(value ?? '')} placeholder={field.placeholder} onChange={(e) => onChange(e.target.value)} />
  }
  return (
    <FieldShell label={field.label} help={field.help} error={error} required={field.required} htmlFor={id}>
      {control}
    </FieldShell>
  )
}

/** Convert API record values into what the form controls expect, and back. */
export function toFormValue(field: FieldDef, record: Row): unknown {
  if (field.type === 'gallery') return record[field.readKey ?? field.name] ?? []
  return record[field.name]
}

export function toPayloadValue(field: FieldDef, value: unknown): unknown {
  switch (field.type) {
    case 'media':
      return value ? (value as Media).id : null
    case 'gallery':
      return ((value as { media: Media; caption: string }[]) ?? []).map((i) => ({ media: i.media.id, caption: i.caption ?? '' }))
    case 'items':
      return ((value as Row[]) ?? []).filter((r) => String(r.title ?? '').trim()).map((r) => ({ title: String(r.title).trim(), description: String(r.description ?? '') }))
    case 'links':
      return ((value as Row[]) ?? []).filter((r) => String(r.url ?? '').trim())
    case 'downloads':
      return ((value as Row[]) ?? []).filter((r) => String(r.url ?? '').trim()).map((r) => ({ ...r, verified: !!r.verified }))
    case 'number':
      return value === '' || value === undefined ? null : value
    case 'date':
      return value || null
    case 'tags':
    case 'relationMulti':
      return value ?? []
    case 'boolean':
      return !!value
    case 'select':
      // Omit unset choices so the server applies the model default.
      return value === '' || value == null ? undefined : value
    default:
      return value ?? ''
  }
}
