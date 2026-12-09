/**
 * Editor for proposal content (drafts and templates). It never calculates
 * money: totals shown next to it come from the server's last save.
 */
import type { ReactNode } from 'react'

import { Icon } from '../../components/ui/Icon'
import { inputCls } from '../fields'
import { FieldMessage, Labeled, fieldError } from '../crm/shared'
import { useProposalOptions, type Content, type Deliverable, type DraftForm, type LineItem, type Phase, type ScheduleRow } from './shared'

export const EMPTY_CONTENT: Content = {
  title: '', project_description: '', scope_of_work: '', technical_approach: '', assumptions: '', client_responsibilities: '',
  timeline_summary: '', payment_terms: '', terms_and_conditions: '', sections: {}, currency: '', discount_type: 'NONE', discount_value: '0',
  line_items: [], deliverables: [], phases: [], payment_schedule: [], tax_rates: [],
}

const NEW_ITEM: LineItem = { name: '', description: '', category: 'SERVICE', quantity: '1', unit: '', unit_price: '0', discount_percent: '0', is_optional: false, billing: 'ONE_TIME' }
const NEW_DELIVERABLE: Deliverable = { title: '', description: '', quantity: '' }
const NEW_PHASE: Phase = { name: '', description: '', duration: '', sequence: '' }

function Block({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="rounded-xl border border-line bg-paper p-5">
      <legend className="px-1 text-sm font-semibold text-ink">{title}</legend>
      {hint && <p className="-mt-1 mb-4 text-xs text-ink-3">{hint}</p>}
      <div className="space-y-4">{children}</div>
    </fieldset>
  )
}

function RowTools({ i, n, onMove, onRemove, label }: { i: number; n: number; onMove: (from: number, to: number) => void; onRemove: () => void; label: string }) {
  const btn = 'inline-flex size-8 items-center justify-center rounded-md border border-line text-ink-2 hover:border-line-strong hover:text-ink disabled:opacity-30'
  return (
    <div className="flex shrink-0 gap-1.5">
      <button type="button" className={btn} onClick={() => onMove(i, i - 1)} disabled={i === 0} aria-label={`Move ${label} up`}><Icon name="arrowLeft" size={14} className="rotate-90" /></button>
      <button type="button" className={btn} onClick={() => onMove(i, i + 1)} disabled={i === n - 1} aria-label={`Move ${label} down`}><Icon name="arrowRight" size={14} className="rotate-90" /></button>
      <button type="button" className={`${btn} hover:text-danger`} onClick={onRemove} aria-label={`Remove ${label}`}><Icon name="close" size={14} /></button>
    </div>
  )
}

function move<T>(arr: T[], from: number, to: number): T[] {
  if (to < 0 || to >= arr.length) return arr
  const next = [...arr]
  const [x] = next.splice(from, 1)
  next.splice(to, 0, x)
  return next
}

function AddButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline">
      <Icon name="plus" size={14} /> {children}
    </button>
  )
}

type Editable = Content | DraftForm

export function ContentEditor<T extends Editable>({ value, onChange, error, mode }: { value: T; onChange: (v: T) => void; error: unknown; mode: 'draft' | 'template' }) {
  const opts = useProposalOptions()
  const set = <K extends keyof T>(k: K, v: T[K]) => onChange({ ...value, [k]: v })
  const draft = mode === 'draft' ? (value as DraftForm) : null
  const text = (k: keyof Content & string, label: string, rows = 4, hint?: string) => (
    <Labeled label={label} htmlFor={`pc-${k}`} hint={hint}>
      <textarea id={`pc-${k}`} rows={rows} value={String(value[k] ?? '')} onChange={(e) => set(k as keyof T, e.target.value as T[keyof T])} className={inputCls} maxLength={20000} />
      <FieldMessage error={fieldError(error, k)} />
    </Labeled>
  )
  const sections = value.sections ?? {}
  /** An optional section: left out of the proposal and the PDF while empty. */
  const extra = (k: string, rows = 3) => {
    const meta = opts.data?.sections?.find((s) => s.key === k)
    if (!meta) return null
    return (
      <Labeled label={`${meta.title} (optional)`} htmlFor={`pc-x-${k}`} hint={meta.hint}>
        <textarea id={`pc-x-${k}`} rows={rows} value={sections[k] ?? ''} onChange={(e) => set('sections' as keyof T, { ...sections, [k]: e.target.value } as T[keyof T])} className={inputCls} maxLength={20000} />
        <FieldMessage error={fieldError(error, `sections.${k}`) ?? undefined} />
      </Labeled>
    )
  }
  const schedulePct = value.payment_schedule.length === 0 || value.payment_schedule.every((s) => s.percentage !== null)

  return (
    <div className="space-y-5">
      <Block title="Basic information" hint={mode === 'draft' ? 'Shown to the client.' : 'Client details and validity are set per proposal.'}>
        <Labeled label={mode === 'draft' ? 'Proposal title' : 'Default proposal title (optional)'} htmlFor="pc-title">
          <input id="pc-title" value={value.title} onChange={(e) => set('title', e.target.value as T['title'])} className={inputCls} maxLength={200} aria-invalid={!!fieldError(error, 'title')} />
          <FieldMessage error={fieldError(error, 'title')} />
        </Labeled>
        {draft && (
          <div className="grid gap-4 sm:grid-cols-3">
            {(['client_name', 'client_company', 'client_email'] as const).map((k) => (
              <Labeled key={k} label={{ client_name: 'Client name', client_company: 'Company', client_email: 'Client email' }[k]} htmlFor={`pc-${k}`}>
                <input id={`pc-${k}`} type={k === 'client_email' ? 'email' : 'text'} value={draft[k]} onChange={(e) => onChange({ ...value, [k]: e.target.value })} className={inputCls} aria-invalid={!!fieldError(error, k)} />
                <FieldMessage error={fieldError(error, k)} />
              </Labeled>
            ))}
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          {draft && (
            <Labeled label="Valid until" htmlFor="pc-valid">
              <input id="pc-valid" type="date" value={draft.valid_until} onChange={(e) => onChange({ ...value, valid_until: e.target.value })} className={inputCls} aria-invalid={!!fieldError(error, 'valid_until')} />
              <FieldMessage error={fieldError(error, 'valid_until')} />
            </Labeled>
          )}
          <Labeled label="Currency" htmlFor="pc-currency" hint="3-letter code, e.g. INR, USD, EUR.">
            <input id="pc-currency" value={value.currency} onChange={(e) => set('currency', e.target.value.toUpperCase().slice(0, 3) as T['currency'])} className={`${inputCls} uppercase`} maxLength={3} placeholder={opts.data?.settings.default_currency} aria-invalid={!!fieldError(error, 'currency')} />
            <FieldMessage error={fieldError(error, 'currency')} />
          </Labeled>
        </div>
      </Block>

      <Block title="Summary and scope" hint="Optional sections appear in the proposal only when filled in. Start a line with “- ” for a bullet point.">
        {extra('executive_summary', 4)}
        {text('project_description', 'Client requirements and project overview', 5)}
        {extra('client_understanding')}
        {extra('objectives')}
        {extra('proposed_solution', 4)}
        {text('scope_of_work', 'Scope of work', 5)}
        {extra('features', 5)}
      </Block>

      <Block title="Deliverables">
        {value.deliverables.length === 0 && <p className="text-sm text-ink-3">No deliverables yet.</p>}
        {value.deliverables.map((d, i) => (
          <div key={i} className="rounded-lg border border-line p-3">
            <div className="flex gap-3">
              <div className="grid flex-1 gap-3 sm:grid-cols-[1fr_12rem]">
                <input aria-label={`Deliverable ${i + 1} title`} placeholder="Title" value={d.title} onChange={(e) => set('deliverables', value.deliverables.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) as T['deliverables'])} className={inputCls} />
                <input aria-label={`Deliverable ${i + 1} quantity or scope`} placeholder="Quantity / scope (optional)" value={d.quantity} onChange={(e) => set('deliverables', value.deliverables.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)) as T['deliverables'])} className={inputCls} />
                <textarea aria-label={`Deliverable ${i + 1} description`} placeholder="Description (optional)" rows={2} value={d.description} onChange={(e) => set('deliverables', value.deliverables.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)) as T['deliverables'])} className={`${inputCls} sm:col-span-2`} />
              </div>
              <RowTools i={i} n={value.deliverables.length} label={`deliverable ${i + 1}`} onMove={(a, b) => set('deliverables', move(value.deliverables, a, b) as T['deliverables'])} onRemove={() => set('deliverables', value.deliverables.filter((_, j) => j !== i) as T['deliverables'])} />
            </div>
            <FieldMessage error={fieldError(error, `deliverables.${i}.title`)} />
          </div>
        ))}
        <AddButton onClick={() => set('deliverables', [...value.deliverables, { ...NEW_DELIVERABLE }] as T['deliverables'])}>Add deliverable</AddButton>
      </Block>

      <Block title="Technology and approach">
        {text('technical_approach', 'Proposed technologies and development approach', 4)}
        {extra('design_approach')}
        {extra('team')}
      </Block>

      <Block title="Assumptions and boundaries" hint="Stating what is not included, and how changes are handled, prevents most project disputes.">
        {text('assumptions', 'Assumptions', 3)}
        {extra('dependencies')}
        {text('client_responsibilities', 'Client responsibilities', 3)}
        {extra('out_of_scope', 4)}
        {extra('change_requests')}
      </Block>

      <Block title="Quality, handover and support">
        {extra('quality_assurance')}
        {extra('deployment_handover')}
        {extra('support')}
        {extra('warranty')}
      </Block>

      <Block title="Timeline and phases">
        {value.phases.length === 0 && <p className="text-sm text-ink-3">No phases yet.</p>}
        {value.phases.map((p, i) => (
          <div key={i} className="rounded-lg border border-line p-3">
            <div className="flex gap-3">
              <div className="grid flex-1 gap-3 sm:grid-cols-3">
                <input aria-label={`Phase ${i + 1} name`} placeholder="Phase name" value={p.name} onChange={(e) => set('phases', value.phases.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) as T['phases'])} className={inputCls} />
                <input aria-label={`Phase ${i + 1} start or sequence`} placeholder="Start / order, e.g. Week 3" value={p.sequence} onChange={(e) => set('phases', value.phases.map((x, j) => (j === i ? { ...x, sequence: e.target.value } : x)) as T['phases'])} className={inputCls} />
                <input aria-label={`Phase ${i + 1} duration`} placeholder="Duration, e.g. 2 weeks" value={p.duration} onChange={(e) => set('phases', value.phases.map((x, j) => (j === i ? { ...x, duration: e.target.value } : x)) as T['phases'])} className={inputCls} />
                <textarea aria-label={`Phase ${i + 1} description`} placeholder="Description and milestones (optional)" rows={2} value={p.description} onChange={(e) => set('phases', value.phases.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)) as T['phases'])} className={`${inputCls} sm:col-span-3`} />
              </div>
              <RowTools i={i} n={value.phases.length} label={`phase ${i + 1}`} onMove={(a, b) => set('phases', move(value.phases, a, b) as T['phases'])} onRemove={() => set('phases', value.phases.filter((_, j) => j !== i) as T['phases'])} />
            </div>
            <FieldMessage error={fieldError(error, `phases.${i}.name`)} />
          </div>
        ))}
        <AddButton onClick={() => set('phases', [...value.phases, { ...NEW_PHASE }] as T['phases'])}>Add phase</AddButton>
        {text('timeline_summary', 'Timeline summary (optional)', 2, 'Overall duration and expected delivery dates.')}
      </Block>

      <Block title="Pricing" hint="Totals, discount, tax and payment amounts are calculated by the server when you save. Optional and recurring items are listed separately in the proposal and are never added to the total.">
        {value.line_items.length === 0 && <p className="text-sm text-ink-3">No priced items yet.</p>}
        {value.line_items.map((it, i) => {
          const upd = (patch: Partial<LineItem>) => set('line_items', value.line_items.map((x, j) => (j === i ? { ...x, ...patch } : x)) as T['line_items'])
          const err = (f: string) => fieldError(error, `line_items.${i}.${f}`)
          return (
            <div key={i} className="rounded-lg border border-line p-3">
              <div className="flex gap-3">
                <div className="grid flex-1 gap-3 sm:grid-cols-6">
                  <input aria-label={`Item ${i + 1} name`} placeholder="Item name" value={it.name} onChange={(e) => upd({ name: e.target.value })} className={`${inputCls} sm:col-span-3`} aria-invalid={!!err('name')} />
                  <select aria-label={`Item ${i + 1} category`} value={it.category} onChange={(e) => upd({ category: e.target.value })} className={`${inputCls} sm:col-span-3`}>
                    {(opts.data?.line_item_categories ?? []).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                  <label className="text-xs text-ink-2 sm:col-span-2">Quantity<input inputMode="decimal" value={it.quantity} onChange={(e) => upd({ quantity: e.target.value })} className={`${inputCls} mt-1`} aria-invalid={!!err('quantity')} /></label>
                  <label className="text-xs text-ink-2 sm:col-span-2">Unit<input placeholder="day, page, month…" value={it.unit} onChange={(e) => upd({ unit: e.target.value })} className={`${inputCls} mt-1`} /></label>
                  <label className="text-xs text-ink-2 sm:col-span-2">Unit price<input inputMode="decimal" value={it.unit_price} onChange={(e) => upd({ unit_price: e.target.value })} className={`${inputCls} mt-1`} aria-invalid={!!err('unit_price')} /></label>
                  <label className="text-xs text-ink-2 sm:col-span-2">Line discount (%)<input inputMode="decimal" value={it.discount_percent ?? '0'} onChange={(e) => upd({ discount_percent: e.target.value })} className={`${inputCls} mt-1`} aria-invalid={!!err('discount_percent')} /></label>
                  <label className="text-xs text-ink-2 sm:col-span-2">Billing
                    <select value={it.billing ?? 'ONE_TIME'} onChange={(e) => upd({ billing: e.target.value })} className={`${inputCls} mt-1`}>
                      {(opts.data?.billing_options ?? [{ value: 'ONE_TIME', label: 'One-time' }]).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                    </select>
                  </label>
                  <label className="flex items-center gap-2 self-end pb-2.5 text-sm text-ink-2 sm:col-span-2">
                    <input type="checkbox" checked={!!it.is_optional} onChange={(e) => upd({ is_optional: e.target.checked })} />
                    Optional (not in total)
                  </label>
                  <textarea aria-label={`Item ${i + 1} description`} placeholder="Description (optional)" rows={2} value={it.description} onChange={(e) => upd({ description: e.target.value })} className={`${inputCls} sm:col-span-6`} />
                </div>
                <RowTools i={i} n={value.line_items.length} label={`item ${i + 1}`} onMove={(a, b) => set('line_items', move(value.line_items, a, b) as T['line_items'])} onRemove={() => set('line_items', value.line_items.filter((_, j) => j !== i) as T['line_items'])} />
              </div>
              <FieldMessage error={err('name') ?? err('quantity') ?? err('unit_price') ?? err('discount_percent')} />
            </div>
          )
        })}
        <AddButton onClick={() => set('line_items', [...value.line_items, { ...NEW_ITEM }] as T['line_items'])}>Add item</AddButton>
        {typeof fieldError(error, 'line_items') === 'string' && <FieldMessage error={fieldError(error, 'line_items')} />}

        <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
          <Labeled label="Discount" htmlFor="pc-discount-type">
            <div className="flex gap-2">
              <select id="pc-discount-type" value={value.discount_type} onChange={(e) => set('discount_type', e.target.value as T['discount_type'])} className={inputCls}>
                {(opts.data?.discount_types ?? []).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
              {value.discount_type !== 'NONE' && (
                <input aria-label={value.discount_type === 'PERCENT' ? 'Discount percent' : 'Discount amount'} inputMode="decimal" value={value.discount_value} onChange={(e) => set('discount_value', e.target.value as T['discount_value'])} className={`${inputCls} w-32`} />
              )}
            </div>
            <FieldMessage error={fieldError(error, 'discount_value')} />
          </Labeled>
          <fieldset>
            <legend className="mb-1.5 block text-[0.8125rem] font-medium text-ink">Taxes</legend>
            {(opts.data?.taxes ?? []).length === 0 ? (
              <p className="text-xs text-ink-3">No taxes configured. Add them under Proposal settings if they apply. Nothing is assumed.</p>
            ) : (
              <div className="space-y-1.5">
                {opts.data!.taxes.map((t) => (
                  <label key={t.id} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={value.tax_rates.includes(t.id)} onChange={(e) => set('tax_rates', (e.target.checked ? [...value.tax_rates, t.id] : value.tax_rates.filter((x) => x !== t.id)) as T['tax_rates'])} />
                    {t.name} ({Number(t.rate)}%)
                  </label>
                ))}
              </div>
            )}
            <FieldMessage error={fieldError(error, 'tax_rates')} />
          </fieldset>
        </div>
      </Block>

      <Block title="Payment schedule" hint="Use either percentages (they must add up to 100%) or fixed amounts (they must add up to the total) before the proposal can be reviewed or sent.">
        <div className="flex gap-2" role="group" aria-label="Schedule type">
          {[{ v: true, l: 'Percentages' }, { v: false, l: 'Fixed amounts' }].map((o) => (
            <button key={o.l} type="button" aria-pressed={schedulePct === o.v} onClick={() => set('payment_schedule', value.payment_schedule.map((s) => ({ ...s, percentage: o.v ? s.percentage ?? '0' : null, amount: o.v ? null : s.amount ?? '0' })) as T['payment_schedule'])}
              className={`h-8 rounded-full border px-3 text-xs font-medium ${schedulePct === o.v ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-paper text-ink-2'}`}>{o.l}</button>
          ))}
        </div>
        {value.payment_schedule.map((s, i) => {
          const upd = (patch: Partial<ScheduleRow>) => set('payment_schedule', value.payment_schedule.map((x, j) => (j === i ? { ...x, ...patch } : x)) as T['payment_schedule'])
          return (
            <div key={i} className="flex gap-3">
              <div className="grid flex-1 gap-3 sm:grid-cols-[1fr_1fr_9rem]">
                <input aria-label={`Payment ${i + 1} description`} placeholder="e.g. Advance" value={s.description} onChange={(e) => upd({ description: e.target.value })} className={inputCls} />
                <input aria-label={`Payment ${i + 1} due condition`} placeholder="Due: on signing, milestone…" value={s.due_condition} onChange={(e) => upd({ due_condition: e.target.value })} className={inputCls} />
                {schedulePct ? (
                  <input aria-label={`Payment ${i + 1} percent`} inputMode="decimal" placeholder="%" value={s.percentage ?? ''} onChange={(e) => upd({ percentage: e.target.value })} className={inputCls} />
                ) : (
                  <input aria-label={`Payment ${i + 1} amount`} inputMode="decimal" placeholder="Amount" value={s.amount ?? ''} onChange={(e) => upd({ amount: e.target.value })} className={inputCls} />
                )}
              </div>
              <RowTools i={i} n={value.payment_schedule.length} label={`payment ${i + 1}`} onMove={(a, b) => set('payment_schedule', move(value.payment_schedule, a, b) as T['payment_schedule'])} onRemove={() => set('payment_schedule', value.payment_schedule.filter((_, j) => j !== i) as T['payment_schedule'])} />
            </div>
          )
        })}
        <AddButton onClick={() => set('payment_schedule', [...value.payment_schedule, { description: '', due_condition: '', percentage: schedulePct ? '' : null, amount: schedulePct ? null : '' }] as T['payment_schedule'])}>Add payment</AddButton>
        <FieldMessage error={fieldError(error, 'payment_schedule') ?? fieldError(error, 'payment_schedule.0') ?? fieldError(error, 'payment_schedule.0.percentage')} />
      </Block>

      <Block title="Terms">
        {text('payment_terms', 'Payment terms', 3)}
        {extra('third_party_costs')}
        {extra('intellectual_property')}
        {extra('confidentiality')}
        {text('terms_and_conditions', 'Terms and conditions', 6, 'Have legal wording reviewed by a qualified adviser before sending it to clients.')}
        {extra('next_steps')}
      </Block>
    </div>
  )
}
