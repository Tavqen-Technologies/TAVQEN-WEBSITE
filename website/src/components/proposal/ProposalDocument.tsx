/**
 * The client-facing proposal, rendered from the API's `client_document` shape.
 * Used by the staff preview and by the public /proposal/:token page, so what
 * staff preview is exactly what the client sees. It never receives internal
 * notes, CRM data or staff details (the backend does not send them).
 */
import { Wordmark } from '../layout/Logo'

export interface ClientDocument {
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
    line_items: { name: string; description: string; category: string; category_label: string; quantity: string; unit: string; unit_price: string; line_total: string }[]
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
  company: { name: string; email: string; phone: string; address: string; website: string }
  acknowledgement_text: string
}

const SECTION_TITLES: Record<string, string> = {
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
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, minimumFractionDigits: 2 }).format(n)
  } catch {
    return `${currency} ${n.toFixed(2)}`
  }
}

export function formatDate(iso: string | null) {
  if (!iso) return '—'
  return new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
}

function Text({ text }: { text: string }) {
  return (
    <div className="space-y-3 text-[0.9375rem] leading-relaxed text-ink-2">
      {text.split(/\n\s*\n/).filter(Boolean).map((p, i) => <p key={i} className="whitespace-pre-line">{p}</p>)}
    </div>
  )
}

function H({ children }: { children: string }) {
  return <h2 className="mb-3 font-display text-lg font-semibold tracking-tight text-ink">{children}</h2>
}

export function ProposalDocument({ doc, draft }: { doc: ClientDocument; draft?: boolean }) {
  const cur = doc.pricing.currency
  const sections = doc.sections.filter((s) => s.text.trim())
  const before = sections.filter((s) => ['project_description', 'scope_of_work'].includes(s.key))
  const after = sections.filter((s) => !['project_description', 'scope_of_work', 'technical_approach'].includes(s.key))
  const approach = sections.find((s) => s.key === 'technical_approach')
  return (
    <article className="rounded-xl border border-line bg-paper shadow-sm" aria-label={`Proposal ${doc.proposal_number}`}>
      <header className="flex flex-col gap-6 border-b-2 border-cyan px-6 pt-7 pb-6 sm:flex-row sm:items-start sm:justify-between sm:px-10">
        <Wordmark />
        <address className="text-sm leading-relaxed text-ink-2 not-italic sm:text-right">
          <p className="font-medium text-ink">{doc.company.name}</p>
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

        {before.map((s) => <section key={s.key}><H>{SECTION_TITLES[s.key]}</H><Text text={s.text} /></section>)}

        {doc.deliverables.length > 0 && (
          <section>
            <H>Deliverables</H>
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
          </section>
        )}

        {approach && <section><H>{SECTION_TITLES.technical_approach}</H><Text text={approach.text} /></section>}

        {doc.phases.length > 0 && (
          <section>
            <H>Project phases</H>
            <ol className="space-y-3">
              {doc.phases.map((p, i) => (
                <li key={i} className="rounded-lg border border-line px-4 py-3 text-sm">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-medium text-ink">{p.name}</p>
                    <p className="text-xs text-ink-3">{[p.sequence, p.duration].filter(Boolean).join(' · ')}</p>
                  </div>
                  {p.description && <p className="mt-1 whitespace-pre-line text-ink-2">{p.description}</p>}
                </li>
              ))}
            </ol>
          </section>
        )}

        {after.map((s) => <section key={s.key}><H>{SECTION_TITLES[s.key]}</H><Text text={s.text} /></section>)}

        <section>
          <H>Pricing</H>
          <div className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="bg-mist text-xs text-ink-2">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-medium">Item</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Qty</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Unit</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Unit price</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {doc.pricing.line_items.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-ink-3">No priced items yet.</td></tr>}
                {doc.pricing.line_items.map((it, i) => (
                  <tr key={i} className="border-t border-line align-top">
                    <td className="px-4 py-3"><p className="font-medium text-ink">{it.name}</p>{it.description && <p className="mt-0.5 whitespace-pre-line text-xs text-ink-2">{it.description}</p>}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{Number(it.quantity)}</td>
                    <td className="px-4 py-3 text-ink-2">{it.unit || '—'}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatAmount(it.unit_price, cur)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatAmount(it.line_total, cur)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <dl className="mt-4 ml-auto max-w-xs space-y-1.5 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-ink-2">Subtotal</dt><dd className="tabular-nums">{formatAmount(doc.pricing.subtotal, cur)}</dd></div>
            {Number(doc.pricing.discount_amount) > 0 && (
              <>
                <div className="flex justify-between gap-4"><dt className="text-ink-2">Discount{doc.pricing.discount_type === 'PERCENT' ? ` (${Number(doc.pricing.discount_value)}%)` : ''}</dt><dd className="tabular-nums">−{formatAmount(doc.pricing.discount_amount, cur)}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-ink-2">Taxable amount</dt><dd className="tabular-nums">{formatAmount(doc.pricing.taxable_amount, cur)}</dd></div>
              </>
            )}
            {doc.pricing.taxes.map((t) => (
              <div key={t.name} className="flex justify-between gap-4"><dt className="text-ink-2">{t.name} ({t.rate}%)</dt><dd className="tabular-nums">{formatAmount(t.amount, cur)}</dd></div>
            ))}
            <div className="flex justify-between gap-4 rounded-md bg-ice px-3 py-2 font-semibold"><dt>Total</dt><dd className="tabular-nums">{formatAmount(doc.pricing.total, cur)}</dd></div>
          </dl>
        </section>

        {doc.pricing.payment_schedule.length > 0 && (
          <section>
            <H>Payment schedule</H>
            <ul className="divide-y divide-line rounded-lg border border-line text-sm">
              {doc.pricing.payment_schedule.map((s, i) => (
                <li key={i} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div><p className="font-medium text-ink">{s.description}</p>{s.due_condition && <p className="text-xs text-ink-3">{s.due_condition}</p>}</div>
                  <p className="tabular-nums">{s.percentage ? <span className="mr-3 text-ink-3">{Number(s.percentage)}%</span> : null}<span className="font-medium">{formatAmount(s.amount, cur)}</span></p>
                </li>
              ))}
            </ul>
          </section>
        )}
        {doc.payment_terms.trim() && <section><H>Payment terms</H><Text text={doc.payment_terms} /></section>}
        {doc.terms_and_conditions.trim() && <section><H>Terms and conditions</H><Text text={doc.terms_and_conditions} /></section>}
      </div>
    </article>
  )
}
