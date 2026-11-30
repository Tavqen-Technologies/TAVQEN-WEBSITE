/**
 * Public proposal page (/proposal/:token). No account needed: the personal
 * link is the credential. The page is noindex (the server also excludes it
 * from robots and analytics) and shows only client-facing content.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useParams } from 'react-router-dom'

import { ProposalDocument, formatAmount, formatDate, type ClientDocument } from '../../components/proposal/ProposalDocument'
import { Seo } from '../../components/layout/Seo'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { BrandLoader } from '../../components/ui/States'
import { ApiError, API_BASE, api } from '../../lib/api'

interface State {
  status: string
  can_respond: boolean
  reason: string
  link_expires_at: string
  response: { decision: 'ACCEPTED' | 'REJECTED'; decision_label: string; responder_name: string; created_at: string } | null
}

const inputCls =
  'w-full rounded-lg border border-line bg-paper px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-3 transition hover:border-line-strong focus:border-accent focus:outline-none focus:ring-[3px] focus:ring-cyan/30 aria-[invalid=true]:border-danger'

function fieldMsg(err: unknown, name: string) {
  return err instanceof ApiError ? err.fieldMessage(name) : undefined
}

export default function ProposalViewPage() {
  const { token = '' } = useParams()
  const qc = useQueryClient()
  const key = ['proposal-access', token]
  const q = useQuery({
    queryKey: key,
    queryFn: () => api.get<{ document: ClientDocument; state: State }>(`/proposal-access/${encodeURIComponent(token)}/`),
    retry: false,
    staleTime: Infinity,
  })
  const [decision, setDecision] = useState<'ACCEPTED' | 'REJECTED' | null>(null)
  const [asking, setAsking] = useState(false)

  if (q.isLoading) {
    return <div className="flex min-h-screen items-center justify-center bg-mist"><Seo title="Proposal" noindex /><BrandLoader label="Loading proposal" /></div>
  }
  if (q.isError || !q.data) {
    const notFound = q.error instanceof ApiError && q.error.status === 404
    return (
      <main className="flex min-h-screen items-center justify-center bg-mist px-5">
        <Seo title="Proposal" noindex />
        <div className="max-w-md rounded-xl border border-line bg-paper p-8 text-center">
          <h1 className="font-display text-xl font-semibold">{notFound ? 'This proposal link is not available' : 'We couldn’t load this proposal'}</h1>
          <p className="mt-3 text-sm text-ink-2">
            {notFound ? 'It may have expired, been replaced by a newer version or been withdrawn. Please contact Tavqen Technology for a current link.' : q.error instanceof ApiError ? q.error.message : 'Please try again in a moment.'}
          </p>
          {!notFound && <Button size="sm" variant="secondary" className="mt-5" onClick={() => q.refetch()}>Try again</Button>}
        </div>
      </main>
    )
  }

  const { document: doc, state } = q.data
  const pdf = `${API_BASE}/proposal-access/${encodeURIComponent(token)}/pdf/`
  return (
    <main className="min-h-screen bg-mist px-4 py-8 sm:px-6 sm:py-12">
      <Seo title={`Proposal ${doc.proposal_number}`} noindex />
      <div className="mx-auto max-w-4xl space-y-5">
        <StatusPanel doc={doc} state={state} pdf={pdf} onDecide={setDecision} onAsk={() => setAsking(true)} />
        <ProposalDocument doc={doc} />
        {state.can_respond && (
          <section className="rounded-xl border border-line bg-paper p-6 text-center" aria-label="Respond">
            <p className="font-medium text-ink">Ready to respond?</p>
            <p className="mt-1 text-sm text-ink-2">Your response applies to version {doc.version_number} of this proposal.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              <Button onClick={() => setDecision('ACCEPTED')}>Accept proposal</Button>
              <Button variant="secondary" onClick={() => setDecision('REJECTED')}>Decline</Button>
            </div>
          </section>
        )}
        <p className="pb-4 text-center text-xs text-ink-3">This is a private link from {doc.company.name}. Please do not forward it.</p>
      </div>
      <RespondModal token={token} doc={doc} decision={decision} onClose={() => setDecision(null)} onDone={(s) => { qc.setQueryData(key, { document: doc, state: s }); setDecision(null) }} />
      <AskModal token={token} open={asking} onClose={() => setAsking(false)} />
    </main>
  )
}

function StatusPanel({ doc, state, pdf, onDecide, onAsk }: { doc: ClientDocument; state: State; pdf: string; onDecide: (d: 'ACCEPTED' | 'REJECTED') => void; onAsk: () => void }) {
  let tone = 'border-line bg-paper'
  let title = `Proposal ${doc.proposal_number} · ${formatAmount(doc.pricing.total, doc.pricing.currency)}`
  let body = `Valid until ${formatDate(doc.valid_until)}. Review it below, download the PDF, then accept or decline.`
  if (state.response) {
    tone = state.response.decision === 'ACCEPTED' ? 'border-success/25 bg-success-soft' : 'border-line bg-paper'
    title = state.response.decision === 'ACCEPTED' ? 'You accepted this proposal' : 'You declined this proposal'
    body = `Recorded on ${new Date(state.response.created_at).toLocaleString()} for ${state.response.responder_name}. ${state.response.decision === 'ACCEPTED' ? 'Tavqen Technology will contact you about the next steps.' : 'Thank you for letting us know.'}`
  } else if (state.reason === 'expired') {
    tone = 'border-warning/25 bg-warning-soft'
    title = 'This proposal has expired'
    body = `It was valid until ${formatDate(doc.valid_until)}. Please contact Tavqen Technology if you would like an updated proposal.`
  } else if (!state.can_respond) {
    title = 'This proposal is no longer open for a response'
    body = 'Please contact Tavqen Technology for an updated proposal.'
  }
  return (
    <section className={`rounded-xl border px-5 py-4 ${tone}`} aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-lg font-semibold text-ink">{title}</h1>
          <p className="mt-1 text-sm text-ink-2">{body}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={pdf} className="inline-flex h-9 items-center rounded-full border border-line bg-paper px-4 text-[0.8125rem] font-semibold text-ink hover:border-line-strong">Download PDF</a>
          {state.can_respond && <Button size="sm" onClick={() => onDecide('ACCEPTED')}>Accept</Button>}
          {state.can_respond && <Button size="sm" variant="secondary" onClick={() => onDecide('REJECTED')}>Decline</Button>}
          {(state.can_respond || state.response) && <Button size="sm" variant="ghost" onClick={onAsk}>Ask a question</Button>}
        </div>
      </div>
    </section>
  )
}

function RespondModal({ token, doc, decision, onClose, onDone }: { token: string; doc: ClientDocument; decision: 'ACCEPTED' | 'REJECTED' | null; onClose: () => void; onDone: (s: State) => void }) {
  const [name, setName] = useState(doc.client.name)
  const [email, setEmail] = useState(doc.client.email)
  const [comment, setComment] = useState('')
  const [ack, setAck] = useState(false)
  const accept = decision === 'ACCEPTED'
  const m = useMutation({
    mutationFn: () => api.post<{ state: State }>(`/proposal-access/${encodeURIComponent(token)}/respond/`, { decision, name, email, comment, acknowledged: accept && ack }),
    onSuccess: (r) => onDone(r.state),
  })
  return (
    <Modal
      open={!!decision}
      onClose={onClose}
      title={accept ? 'Accept this proposal' : 'Decline this proposal'}
      description={`Proposal ${doc.proposal_number}, version ${doc.version_number}: ${formatAmount(doc.pricing.total, doc.pricing.currency)}. Your response is recorded and cannot be changed online.`}
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>Back</Button>
          <Button size="sm" variant={accept ? 'primary' : 'danger'} loading={m.isPending} disabled={name.trim().length < 2 || !email.trim() || (accept && !ack)} onClick={() => m.mutate()}>
            {accept ? 'Confirm acceptance' : 'Confirm decline'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {m.isError && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{m.error instanceof ApiError ? (m.error.fieldMessage('detail') ?? m.error.message) : 'Something went wrong.'}</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-[0.8125rem] font-medium text-ink">Your name
            <input value={name} onChange={(e) => setName(e.target.value)} className={`${inputCls} mt-1.5`} autoComplete="name" aria-invalid={!!fieldMsg(m.error, 'name')} />
            {fieldMsg(m.error, 'name') && <span className="mt-1 block text-xs text-danger">{fieldMsg(m.error, 'name')}</span>}
          </label>
          <label className="text-[0.8125rem] font-medium text-ink">Your email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={`${inputCls} mt-1.5`} autoComplete="email" aria-invalid={!!fieldMsg(m.error, 'email')} />
            {fieldMsg(m.error, 'email') && <span className="mt-1 block text-xs text-danger">{fieldMsg(m.error, 'email')}</span>}
          </label>
        </div>
        <label className="block text-[0.8125rem] font-medium text-ink">{accept ? 'Comment (optional)' : 'Reason or comment (optional)'}
          <textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} className={`${inputCls} mt-1.5`} maxLength={5000} />
        </label>
        {accept && (
          <label className="flex items-start gap-2.5 rounded-lg bg-mist px-3 py-3 text-sm text-ink-2">
            <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-1" />
            <span>{doc.acknowledgement_text}</span>
          </label>
        )}
      </div>
    </Modal>
  )
}

function AskModal({ token, open, onClose }: { token: string; open: boolean; onClose: () => void }) {
  const [form, setForm] = useState({ name: '', email: '', message: '' })
  const m = useMutation({ mutationFn: () => api.post(`/proposal-access/${encodeURIComponent(token)}/comments/`, form) })
  const close = () => {
    m.reset()
    onClose()
  }
  return (
    <Modal open={open} onClose={close} title="Ask a question" description="Your message goes to the Tavqen team handling this proposal."
      footer={m.isSuccess ? <Button size="sm" onClick={close}>Close</Button> : <><Button variant="secondary" size="sm" onClick={close}>Cancel</Button><Button size="sm" loading={m.isPending} disabled={form.name.trim().length < 2 || !form.email || form.message.trim().length < 2} onClick={() => m.mutate()}>Send</Button></>}>
      {m.isSuccess ? <p className="text-sm text-ink-2">Thank you. Your message has been sent to the team.</p> : (
        <div className="space-y-4">
          {m.isError && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{m.error instanceof ApiError ? m.error.message : 'Something went wrong.'}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-[0.8125rem] font-medium text-ink">Your name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={`${inputCls} mt-1.5`} /></label>
            <label className="text-[0.8125rem] font-medium text-ink">Your email<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={`${inputCls} mt-1.5`} /></label>
          </div>
          <label className="block text-[0.8125rem] font-medium text-ink">Message<textarea rows={4} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className={`${inputCls} mt-1.5`} maxLength={5000} /></label>
        </div>
      )}
    </Modal>
  )
}
