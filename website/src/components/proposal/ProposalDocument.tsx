/**
 * The client-facing proposal, rendered from the API's `client_document` shape.
 * Used by the staff preview and by the public /proposal/:token page, so what
 * staff preview is exactly what the client sees. It never receives internal
 * notes, CRM data or staff details (the backend does not send them).
 *
 * The order of sections comes from `doc.outline` (backend/apps/proposals/outline.py),
 * the same list the PDF is built from.
 */
import type { ReactNode } from 'react'

import { Wordmark } from '../layout/Logo'

export interface PricedItem {
  name: string
  description: string
  category: string
  category_label: string
  quantity: string
  unit: string
  unit_price: string
  discount_percent?: string
  is_optional?: boolean
  billing?: string
  billing_label?: string
  line_total: string
}

export type OutlineBlock =
  | { type: 'text'; key: string; title: string; text: string }
  | { type: 'deliverables' | 'phases' | 'pricing' | 'schedule'; key: string; title: string }

export interface ClientDocument {
  outline?: OutlineBlock[]
  proposal_number: string
  version_number: number
  title: string
  issued_on: string | null
  valid_until: string | null
  client: { name: string; company: string; email: string }
  sections: { key: string; text: string }[]
  deliverables: { title: string; description: string; quantity: string }[]
  phases: { name: string; description: string; duration: string; sequence: string }[]
  pricing: {
    currency: string
    /** Items that make up the total. Recurring and optional items are listed separately. */
    line_items: PricedItem[]
    recurring_items?: PricedItem[]
    recurring_totals?: { billing: string; label: string; amount: string }[]
    optional_items?: PricedItem[]
    tax_note?: string
    subtotal: string
    discount_type: string
    discount_value: string
    discount_amount: string
    taxable_amount: string
    taxes: { name: string; rate: string; amount: string }[]
    tax_total: string
    total: string
    payment_schedule: { description: string; percentage: string | null; amount: string; due_condition: string }[]
  }
  payment_terms: string
  terms_and_conditions: string
  company: { name: string; legal_name?: string; tax_id?: string; email: string; phone: string; address: string; website: string }
  acknowledgement_text: string
}

const FALLBACK_TITLES: Record<string, string> = {
  project_description: 'Project overview',
  scope_of_work: 'Scope of work',
  technical_approach: 'Technology and approach',
  assumptions: 'Assumptions',
  client_responsibilities: 'Client responsibilities',
  timeline_summary: 'Timeline',
}

export function formatAmount(amount: string, currency: string) {
  const n = Number(amount)
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : undefined, { style: 'currency', currency, minimumFractionDigits: 2 }).format(n)
  } catch {
    return `${currency} ${n.toFixed(2)}`
  }
}

export function formatDate(iso: string | null) {
  if (!iso) return '—'
  return new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
}

const BULLET = /^\s*[-*•]\s+/

/** Plain text with paragraphs and "- " bullet lines. Never HTML. */
function Text({ text }: { text: string }) {
  const out: ReactNode[] = []
  text.split(/\n\s*\n/).filter((p) => p.trim()).forEach((para, pi) => {
    let bullets: string[] = []
    let lines: string[] = []
    const flush = (k: string) => {
      if (lines.length) out.push(<p key={`p${k}`} className="whitespace-pre-line">{lines.join('\n')}</p>)
      if (bullets.length) out.push(<ul key={`u${k}`} className="list-disc space-y-1 pl-5">{bullets.map((b, i) => <li key={i}>{b}</li>)}</ul>)
      lines = []
      bullets = []
    }
    para.split('\n').forEach((line, li) => {
      if (BULLET.test(line)) {
        if (lines.length) flush(`${pi}-${li}a`)
        bullets.push(line.replace(BULLET, ''))
      } else {
        if (bullets.length) flush(`${pi}-${li}b`)
        lines.push(line)
      }
    })
    flush(`${pi}-end`)
  })
  return <div className="space-y-3 text-[0.9375rem] leading-relaxed text-ink-2">{out}</div>
}

function H({ n, children }: { n: number; children: string }) {
  return (
    <h2 className="mb-3 flex items-baseline gap-3 border-b border-line pb-2 font-display text-lg font-semibold tracking-tight text-ink">
      <span className="text-sm text-ocean tabular-nums">{String(n).padStart(2, '0')}</span>
      {children}
    </h2>
  )
}

function ItemsTable({ items, cur, amountLabel = 'Amount', showBilling }: { items: PricedItem[]; cur: string; amountLabel?: string; showBilling?: boolean }) {
  const discounts = items.some((i) => Number(i.discount_percent ?? 0) > 0)
  return (
    <div className="overflow-x-auto rounded-lg border border-line">
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead className="bg-mist text-xs text-ink-2">
          <tr>
            <th scope="col" className="px-4 py-2.5 font-medium">Item</th>
            <th scope="col" className="px-4 py-2.5 text-right font-medium">Qty</th>
            <th scope="col" className="px-4 py-2.5 font-medium">Unit</th>
            <th scope="col" className="px-4 py-2.5 text-right font-medium">Unit price</th>
            {discounts && <th scope="col" className="px-4 py-2.5 text-right font-medium">Discount</th>}
            <th scope="col" className="px-4 py-2.5 text-right font-medium">{amountLabel}</th>
          </tr>
        </thead>
        <tbody>
          {items.length === 0 && <tr><td colSpan={discounts ? 6 : 5} className="px-4 py-6 text-center text-ink-3">No priced items yet.</td></tr>}
          {items.map((it, i) => (
            <tr key={i} className="border-t border-line align-top">
              <td className="px-4 py-3">
                <p className="font-medium text-ink">{it.name}{showBilling && it.billing_label && <span className="ml-2 text-xs font-normal text-ocean">{it.billing_label}</span>}</p>
                {it.description && <p className="mt-0.5 whitespace-pre-line text-xs text-ink-2">{it.description}</p>}
              </td>
              <td className="px-4 py-3 text-right tabular-nums">{Number(it.quantity)}</td>
              <td className="px-4 py-3 text-ink-2">{it.unit || '—'}</td>
              <td className="px-4 py-3 text-right tabular-nums">{formatAmount(it.unit_price, cur)}</td>
              {discounts && <td className="px-4 py-3 text-right tabular-nums">{Number(it.discount_percent ?? 0) > 0 ? `${Number(it.discount_percent)}%` : '—'}</td>}
              <td className="px-4 py-3 text-right tabular-nums">{formatAmount(it.line_total, cur)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Pricing({ doc }: { doc: ClientDocument }) {
  const pr = doc.pricing
  const cur = pr.currency
  const recurring = pr.recurring_items ?? []
  const optional = pr.optional_items ?? []
  return (
    <>
      {(pr.line_items.length > 0 || recurring.length === 0) && <ItemsTable items={pr.line_items} cur={cur} />}
      {(pr.line_items.length > 0 || recurring.length === 0) && (
        <dl className="mt-4 ml-auto max-w-xs space-y-1.5 text-sm">
          <div className="flex justify-between gap-4"><dt className="text-ink-2">Subtotal</dt><dd className="tabular-nums">{formatAmount(pr.subtotal, cur)}</dd></div>
          {Number(pr.discount_amount) > 0 && (
            <>
              <div className="flex justify-between gap-4"><dt className="text-ink-2">Discount{pr.discount_type === 'PERCENT' ? ` (${Number(pr.discount_value)}%)` : ''}</dt><dd className="tabular-nums">−{formatAmount(pr.discount_amount, cur)}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-ink-2">Taxable amount</dt><dd className="tabular-nums">{formatAmount(pr.taxable_amount, cur)}</dd></div>
            </>
          )}
          {pr.taxes.map((t) => (
            <div key={t.name} className="flex justify-between gap-4"><dt className="text-ink-2">{t.name} ({t.rate}%)</dt><dd className="tabular-nums">{formatAmount(t.amount, cur)}</dd></div>
          ))}
          <div className="flex justify-between gap-4 rounded-md bg-ice px-3 py-2 font-semibold"><dt>Total</dt><dd className="tabular-nums">{formatAmount(pr.total, cur)}</dd></div>
        </dl>
      )}
      {pr.tax_note?.trim() && <p className="mt-3 text-xs whitespace-pre-line text-ink-3">{pr.tax_note}</p>}

      {recurring.length > 0 && (
        <div className="mt-8">
          <h3 className="text-sm font-semibold text-ink">Recurring charges</h3>
          <p className="mt-0.5 mb-3 text-xs text-ink-3">Billed per period in addition to the total above, before applicable taxes.</p>
          <ItemsTable items={recurring} cur={cur} amountLabel="Amount / period" showBilling />
          <dl className="mt-3 ml-auto max-w-xs space-y-1.5 text-sm">
            {(pr.recurring_totals ?? []).map((t) => (
              <div key={t.billing} className="flex justify-between gap-4 rounded-md bg-ice px-3 py-2 font-semibold"><dt>Total {t.label.toLowerCase()}</dt><dd className="tabular-nums">{formatAmount(t.amount, cur)}</dd></div>
            ))}
          </dl>
        </div>
      )}

      {optional.length > 0 && (
        <div className="mt-8">
          <h3 className="text-sm font-semibold text-ink">Optional items</h3>
          <p className="mt-0.5 mb-3 text-xs text-ink-3">Available on request. Not included in the total above; amounts are before applicable taxes.</p>
          <ItemsTable items={optional} cur={cur} showBilling />
        </div>
      )}
    </>
  )
}

/** Documents from before the outline existed (or a stale cached response). */
function legacyOutline(doc: ClientDocument): OutlineBlock[] {
  const text = (key: string): OutlineBlock[] => {
    const s = doc.sections.find((x) => x.key === key)
    return s && s.text.trim() ? [{ type: 'text', key, title: FALLBACK_TITLES[key] ?? key, text: s.text }] : []
  }
  return [
    ...text('project_description'), ...text('scope_of_work'),
    ...(doc.deliverables.length ? [{ type: 'deliverables', key: 'deliverables', title: 'Deliverables' } as OutlineBlock] : []),
    ...text('technical_approach'),
    ...(doc.phases.length ? [{ type: 'phases', key: 'phases', title: 'Milestones and timeline' } as OutlineBlock] : []),
    ...text('timeline_summary'),
    { type: 'pricing', key: 'pricing', title: 'Investment' },
    ...(doc.pricing.payment_schedule.length ? [{ type: 'schedule', key: 'schedule', title: 'Payment schedule' } as OutlineBlock] : []),
    ...(doc.payment_terms.trim() ? [{ type: 'text', key: 'payment_terms', title: 'Payment terms', text: doc.payment_terms } as OutlineBlock] : []),
    ...text('assumptions'), ...text('client_responsibilities'),
    ...(doc.terms_and_conditions.trim() ? [{ type: 'text', key: 'terms_and_conditions', title: 'Terms and conditions', text: doc.terms_and_conditions } as OutlineBlock] : []),
  ]
}

export function ProposalDocument({ doc, draft }: { doc: ClientDocument; draft?: boolean }) {
  const cur = doc.pricing.currency
  const outline = doc.outline ?? legacyOutline(doc)
  const body = (b: OutlineBlock): ReactNode => {
    switch (b.type) {
      case 'text':
        return <Text text={b.text} />
      case 'deliverables':
        return (
          <ol className="divide-y divide-line rounded-lg border border-line">
            {doc.deliverables.map((d, i) => (
              <li key={i} className="flex gap-4 px-4 py-3 text-sm">
                <span className="w-5 shrink-0 text-ink-3 tabular-nums">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-ink">{d.title}</p>
                  {d.description && <p className="mt-0.5 whitespace-pre-line text-ink-2">{d.description}</p>}
                </div>
                {d.quantity && <span className="shrink-0 text-ink-2">{d.quantity}</span>}
              </li>
            ))}
          </ol>
        )
      case 'phases':
        return (
          <ol className="space-y-3">
            {doc.phases.map((p, i) => (
              <li key={i} className="rounded-lg border border-line border-l-2 border-l-cyan px-4 py-3 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-medium text-ink"><span className="mr-2 text-xs text-ocean tabular-nums">{String(i + 1).padStart(2, '0')}</span>{p.name}</p>
                  <p className="text-xs text-ink-3">{[p.sequence, p.duration].filter(Boolean).join(' · ')}</p>
                </div>
                {p.description && <p className="mt-1 whitespace-pre-line text-ink-2">{p.description}</p>}
              </li>
            ))}
          </ol>
        )
      case 'pricing':
        return <Pricing doc={doc} />
      case 'schedule':
        return (
          <ul className="divide-y divide-line rounded-lg border border-line text-sm">
            {doc.pricing.payment_schedule.map((s, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div><p className="font-medium text-ink">{s.description}</p>{s.due_condition && <p className="text-xs text-ink-3">{s.due_condition}</p>}</div>
                <p className="tabular-nums">{s.percentage ? <span className="mr-3 text-ink-3">{Number(s.percentage)}%</span> : null}<span className="font-medium">{formatAmount(s.amount, cur)}</span></p>
              </li>
            ))}
          </ul>
        )
    }
  }
  return (
    <article className="rounded-xl border border-line bg-paper shadow-sm" aria-label={`Proposal ${doc.proposal_number}`}>
      <header className="flex flex-col gap-6 border-b-2 border-cyan px-6 pt-7 pb-6 sm:flex-row sm:items-start sm:justify-between sm:px-10">
        <Wordmark />
        <address className="text-sm leading-relaxed text-ink-2 not-italic sm:text-right">
          <p className="font-medium text-ink">{doc.company.legal_name || doc.company.name}</p>
          {doc.company.tax_id && <p>Tax registration: {doc.company.tax_id}</p>}
          {doc.company.email && <p><a href={`mailto:${doc.company.email}`} className="hover:text-accent">{doc.company.email}</a></p>}
          {doc.company.phone && <p>{doc.company.phone}</p>}
          {doc.company.address && <p className="whitespace-pre-line">{doc.company.address}</p>}
        </address>
      </header>

      <div className="space-y-10 px-6 py-8 sm:px-10">
        <div>
          <p className="text-xs font-semibold tracking-[0.12em] text-ocean uppercase">Proposal{draft ? ' · draft preview' : ''}</p>
          <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{doc.title}</h1>
          <dl className="mt-5 grid grid-cols-2 gap-4 rounded-lg bg-ice px-5 py-4 text-sm sm:grid-cols-4">
            {[
              ['Proposal number', doc.proposal_number],
              ['Version', String(doc.version_number)],
              ['Date', doc.issued_on ? formatDate(doc.issued_on) : 'Not sent yet'],
              ['Valid until', formatDate(doc.valid_until)],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs text-ink-3">{k}</dt>
                <dd className="mt-0.5 font-semibold text-ink">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-6">
            <p className="text-xs font-semibold tracking-[0.12em] text-ocean uppercase">Prepared for</p>
            <p className="mt-1.5 text-sm leading-relaxed text-ink">
              {[doc.client.name, doc.client.company, doc.client.email].filter(Boolean).map((l) => <span key={l} className="block">{l}</span>)}
            </p>
          </div>
        </div>

        {outline.map((b, i) => <section key={b.key}><H n={i + 1}>{b.title}</H>{body(b)}</section>)}
      </div>
    </article>
  )
}
