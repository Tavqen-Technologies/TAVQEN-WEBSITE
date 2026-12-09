import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { ProposalDocument, formatAmount, type ClientDocument } from '../../components/proposal/ProposalDocument'
import { Button } from '../../components/ui/Button'
import { TabPanel, Tabs } from '../../components/ui/Disclosure'
import { ConfirmDialog, Modal } from '../../components/ui/Modal'
import { ErrorState, Spinner } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { API_BASE, api } from '../../lib/api'
import { inputCls } from '../fields'
import { PageHeader, errorMessage } from '../ui'
import { Dl, FieldMessage, Labeled, Section, fieldError, formatDay, formatWhen } from '../crm/shared'
import { ContentEditor, EMPTY_CONTENT } from './ContentEditor'
import { ProposalStatusBadge, type Delivery, type DraftForm, type ProposalDetail } from './shared'

function toDraft(p: ProposalDetail): DraftForm {
  const v = p.current_version!
  return { ...EMPTY_CONTENT, ...v.content, client_name: v.client_name, client_company: v.client_company, client_email: v.client_email, valid_until: v.valid_until ?? '' }
}

export const pdfUrl = (id: number, version?: number) => `${API_BASE}/admin/proposals/proposals/${id}/pdf/${version ? `?version=${version}` : ''}`

export function ProposalPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const qc = useQueryClient()
  const key = ['admin', 'crm', 'proposal', id]
  const q = useQuery({ queryKey: key, queryFn: () => api.get<ProposalDetail>(`/admin/proposals/proposals/${id}/`) })
  const [tab, setTab] = useState('edit')
  const [form, setForm] = useState<DraftForm | null>(null)
  const [saved, setSaved] = useState('')
  const [dialog, setDialog] = useState<'' | 'send' | 'revise' | 'withdraw' | 'delete' | 'template' | 'transition'>('')
  const [pendingTransition, setPendingTransition] = useState<{ value: string; label: string } | null>(null)
  const [delivery, setDelivery] = useState<Delivery | null>(null)

  useEffect(() => {
    if (!q.data?.current_version) return
    const d = toDraft(q.data)
    setForm(d)
    setSaved(JSON.stringify(d))
    if (!q.data.actions.can_edit && tab === 'edit') setTab('preview')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.data])
  const dirty = useMemo(() => !!form && JSON.stringify(form) !== saved, [form, saved])

  const apply = (p: ProposalDetail) => {
    qc.setQueryData(key, p)
    qc.invalidateQueries({ queryKey: ['admin', 'crm'], predicate: (qq) => JSON.stringify(qq.queryKey) !== JSON.stringify(key) })
  }
  const save = useMutation({
    mutationFn: () => api.put<ProposalDetail>(`/admin/proposals/proposals/${id}/draft/`, form),
    onSuccess: (p) => {
      apply(p)
      toast.success('Draft saved', `Total ${formatAmount(p.current_version!.pricing.total, p.current_version!.pricing.currency)} (calculated by the server).`)
    },
    onError: (e) => toast.error('Could not save the draft', errorMessage(e)),
  })
  const transition = useMutation({
    mutationFn: ({ to, reason }: { to: string; reason?: string }) => api.post<ProposalDetail>(`/admin/proposals/proposals/${id}/transition/`, { to_status: to, reason }),
    onSuccess: (p) => {
      apply(p)
      setDialog('')
      toast.success(`Proposal is now ${p.status_label.toLowerCase()}`)
    },
    onError: (e) => toast.error('Could not change the status', errorMessage(e)),
  })
  const remove = useMutation({
    mutationFn: () => api.delete(`/admin/proposals/proposals/${id}/`),
    onSuccess: () => {
      toast.success('Draft deleted')
      qc.invalidateQueries({ queryKey: ['admin', 'crm'] })
      navigate('/admin/crm/proposals')
    },
    onError: (e) => toast.error('Could not delete', errorMessage(e)),
  })

  if (q.isLoading) return <Spinner label="Loading proposal" />
  if (q.isError || !q.data) return <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} />
  const p = q.data
  const v = p.current_version!
  const tabs = [
    ...(p.actions.can_edit ? [{ id: 'edit', label: 'Edit draft' }] : []),
    { id: 'preview', label: 'Client preview' },
    { id: 'versions', label: `Versions (${p.versions.length})` },
    { id: 'access', label: 'Client access & responses' },
    { id: 'history', label: 'History & notes' },
  ]

  return (
    <>
      <PageHeader
        back={<Link to="/admin/crm/proposals" className="mb-2 inline-block text-xs font-medium text-accent hover:underline">← All proposals</Link>}
        title={p.title}
        description={`${p.proposal_number} · version ${v.version_number} · for ${p.lead.contact_name}${p.lead.company_name ? ` (${p.lead.company_name})` : ''}`}
        actions={
          <>
            {p.actions.can_edit && <Button size="sm" loading={save.isPending} disabled={!dirty} onClick={() => save.mutate()}>Save draft</Button>}
            {p.actions.transitions.filter((t) => t.value !== 'WITHDRAWN').map((t) => (
              <Button key={t.value} size="sm" variant={p.actions.can_edit ? 'secondary' : 'primary'} disabled={dirty} loading={transition.isPending && pendingTransition?.value === t.value}
                onClick={() => { setPendingTransition(t); if (t.value === 'APPROVED' || t.value === 'INTERNAL_REVIEW') setDialog('transition'); else transition.mutate({ to: t.value }) }}>
                {{ INTERNAL_REVIEW: 'Submit for review', APPROVED: 'Approve to send', DRAFT: 'Back to draft' }[t.value] ?? t.label}
              </Button>
            ))}
            {p.actions.can_send && <Button size="sm" onClick={() => setDialog('send')}>Send to client</Button>}
            {p.actions.can_revise && <Button size="sm" variant="secondary" onClick={() => setDialog('revise')}>Create revision</Button>}
            <a href={pdfUrl(p.id)} className="inline-flex h-9 items-center rounded-full border border-line bg-paper px-4 text-[0.8125rem] font-semibold text-ink hover:border-line-strong">Download PDF</a>
            {p.actions.transitions.some((t) => t.value === 'WITHDRAWN') && <Button size="sm" variant="ghost" onClick={() => setDialog('withdraw')}>Withdraw</Button>}
            {p.actions.can_delete && <Button size="sm" variant="ghost" onClick={() => setDialog('delete')}>Delete draft</Button>}
          </>
        }
      />
      <div className="mb-5 flex flex-wrap items-center gap-3 text-xs text-ink-2">
        <ProposalStatusBadge status={p.status} label={p.status_label} />
        <span>Lead <Link to={`/admin/crm/leads/${p.lead.id}`} className="font-medium text-accent hover:underline">{p.lead.lead_number}</Link> ({p.lead.status_label})</span>
        <span>Total <strong className="font-semibold text-ink tabular-nums">{formatAmount(v.pricing.total, v.pricing.currency)}</strong></span>
        <span>Valid until {formatDay(v.valid_until)}</span>
        {v.locked_at && <span className="rounded-full bg-mist px-2.5 py-1">Version {v.version_number} is locked{v.sent_at ? ` (sent ${formatWhen(v.sent_at)})` : ''}</span>}
        {dirty && <span className="rounded-full bg-warning-soft px-2.5 py-1 font-medium text-warning">Unsaved changes</span>}
      </div>
      {p.readiness.length > 0 && p.status === 'DRAFT' && (
        <div role="status" className="mb-5 rounded-xl border border-warning/25 bg-warning-soft px-5 py-3 text-sm">
          <p className="font-medium text-ink">Before review and sending:</p>
          <ul className="mt-1 list-disc pl-5 text-ink-2">{p.readiness.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
      )}
      {p.status === 'ACCEPTED' && (
        <div role="status" className="mb-5 rounded-xl border border-success/25 bg-success-soft px-5 py-4 text-sm">
          <p className="font-medium text-ink">Accepted by the client. Onboarding is manual.</p>
          <p className="mt-1 text-ink-2">Review and confirm the engagement, then create or link the client organization and send the invitation in Client Management. Nothing was created automatically.</p>
          <Link to={`/admin/crm/leads/${p.lead.id}#onboarding`} className="mt-2 inline-block font-medium text-accent hover:underline">Open client onboarding for this lead</Link>
        </div>
      )}

      <Tabs items={tabs} value={tabs.some((t) => t.id === tab) ? tab : 'preview'} onChange={setTab} label="Proposal sections" className="mb-5" />
      <TabPanel id={tab}>
        {tab === 'edit' && p.actions.can_edit && form && (
          <div className="grid gap-5 xl:grid-cols-[1fr_20rem]">
            <ContentEditor value={form} onChange={setForm} error={save.error} mode="draft" />
            <aside className="xl:sticky xl:top-6 xl:self-start">
              <Section title="Totals (last saved)">
                <TotalsSummary p={p} />
                <p className="mt-3 text-xs text-ink-3">{dirty ? 'You have unsaved changes. Save the draft to recalculate.' : 'Calculated on the server with exact decimal arithmetic.'}</p>
                <Button size="sm" className="mt-3 w-full" loading={save.isPending} disabled={!dirty} onClick={() => save.mutate()}>Save draft</Button>
              </Section>
            </aside>
          </div>
        )}
        {tab === 'preview' && <PreviewTab id={p.id} version={v.version_number} draft={!v.locked_at} dirty={dirty} />}
        {tab === 'versions' && <VersionsTab p={p} />}
        {tab === 'access' && <AccessTab p={p} onDelivery={setDelivery} apply={apply} />}
        {tab === 'history' && <HistoryTab p={p} apply={apply} />}
      </TabPanel>

      <TransitionDialog target={dialog === 'transition' ? pendingTransition : null} loading={transition.isPending} onClose={() => setDialog('')} onConfirm={() => transition.mutate({ to: pendingTransition!.value })} />
      <SendModal open={dialog === 'send'} p={p} onClose={() => setDialog('')} onSent={(d, np) => { apply(np); setDelivery(d); setDialog('') }} />
      <ReasonModal open={dialog === 'revise'} title="Create a revision" description={`Version ${v.version_number} stays exactly as the client received it. A new draft version is created and every client link is revoked.`} confirm="Create revision" url={`/admin/proposals/proposals/${p.id}/revise/`} required onClose={() => setDialog('')} onDone={(np) => { apply(np); setDialog(''); setTab('edit'); toast.success(`Version ${np.current_version!.version_number} created`) }} />
      <ReasonModal open={dialog === 'withdraw'} title="Withdraw proposal" description="Every client link stops working immediately. You can create a revision later." confirm="Withdraw" danger required url={`/admin/proposals/proposals/${p.id}/transition/`} extra={{ to_status: 'WITHDRAWN' }} onClose={() => setDialog('')} onDone={(np) => { apply(np); setDialog(''); toast.success('Proposal withdrawn') }} />
      <SaveTemplateModal open={dialog === 'template'} id={p.id} onClose={() => setDialog('')} />
      <ConfirmDialog open={dialog === 'delete'} title="Delete this draft?" body="Only drafts that were never sent can be deleted. This cannot be undone." confirmLabel="Delete draft" loading={remove.isPending} onConfirm={() => remove.mutate()} onClose={() => setDialog('')} />
      <DeliveryResult delivery={delivery} onClose={() => setDelivery(null)} />
      {p.actions.can_save_template && <div className="mt-8 text-right"><button type="button" className="text-xs font-medium text-accent hover:underline" onClick={() => setDialog('template')}>Save this content as a template</button></div>}
    </>
  )
}

function TotalsSummary({ p }: { p: ProposalDetail }) {
  const pr = p.current_version!.pricing
  const s = p.current_version!.schedule
  const row = (k: string, v: string, strong = false) => (
    <div className={`flex justify-between gap-3 ${strong ? 'font-semibold' : ''}`}><dt className={strong ? '' : 'text-ink-2'}>{k}</dt><dd className="tabular-nums">{v}</dd></div>
  )
  return (
    <dl className="space-y-1.5 text-sm">
      {row('Subtotal', formatAmount(pr.subtotal, pr.currency))}
      {Number(pr.discount_amount) > 0 && row('Discount', `−${formatAmount(pr.discount_amount, pr.currency)}`)}
      {pr.taxes.map((t) => <div key={t.name}>{row(`${t.name} (${t.rate}%)`, formatAmount(t.amount, pr.currency))}</div>)}
      {row('Total', formatAmount(pr.total, pr.currency), true)}
      {s.mode !== 'none' && (
        <p className={`pt-2 text-xs ${s.balanced ? 'text-success' : 'text-warning'}`}>
          Payment schedule: {s.mode === 'percentage' ? `${s.percent_total}%` : formatAmount(s.allocated, pr.currency)} allocated{s.balanced ? ' ✓' : ' (must match the total)'}
        </p>
      )}
    </dl>
  )
}

function TransitionDialog({ target, loading, onClose, onConfirm }: { target: { value: string; label: string } | null; loading: boolean; onClose: () => void; onConfirm: () => void }) {
  const approve = target?.value === 'APPROVED'
  return (
    <ConfirmDialog
      open={!!target}
      title={approve ? 'Approve this proposal to send?' : 'Submit for internal review?'}
      body={approve ? 'Approved proposals cannot be edited without moving them back to draft. Sending locks the version permanently.' : 'Reviewers can approve it or send it back to draft.'}
      confirmLabel={approve ? 'Approve' : 'Submit'}
      tone="primary"
      loading={loading}
      onConfirm={onConfirm}
      onClose={onClose}
    />
  )
}

function PreviewTab({ id, version, draft, dirty }: { id: number; version: number; draft: boolean; dirty: boolean }) {
  const q = useQuery({ queryKey: ['admin', 'crm', 'proposal', String(id), 'preview', version], queryFn: () => api.get<ClientDocument>(`/admin/proposals/proposals/${id}/preview/`, { version }) })
  return (
    <>
      <p className="mb-4 rounded-lg bg-mist px-4 py-2.5 text-xs text-ink-2">
        This is exactly what the client sees (internal notes, CRM activity and staff details are never included).{dirty ? ' It shows the last saved draft, not unsaved changes.' : ''}
      </p>
      {q.isLoading ? <Spinner /> : q.isError ? <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /> : <div className="mx-auto max-w-4xl"><ProposalDocument doc={q.data!} draft={draft} /></div>}
    </>
  )
}

function VersionsTab({ p }: { p: ProposalDetail }) {
  return (
    <ul className="space-y-3">
      {p.versions.map((ver) => (
        <li key={ver.id} className="rounded-xl border border-line bg-paper px-5 py-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-medium">Version {ver.version_number}{ver.version_number === p.current_version?.version_number ? ' (current)' : ver.is_superseded ? ' (superseded)' : ''}</p>
              <p className="text-xs text-ink-3">Created {formatWhen(ver.created_at)}{ver.created_by ? ` by ${ver.created_by.name}` : ''} · {ver.sent_at ? `sent ${formatWhen(ver.sent_at)}` : ver.locked_at ? 'locked (never sent)' : 'draft'}</p>
              {ver.revision_reason && <p className="mt-1 text-sm text-ink-2">Reason: {ver.revision_reason}</p>}
              {ver.response && <p className="mt-1 text-sm"><strong className="font-medium">{ver.response.decision_label}</strong> by {ver.response.responder_name} ({ver.response.responder_email}) on {formatWhen(ver.response.created_at)}{ver.response.comment ? ` — “${ver.response.comment}”` : ''}</p>}
            </div>
            <div className="text-right">
              <p className="font-semibold tabular-nums">{formatAmount(ver.total, ver.currency)}</p>
              <a href={pdfUrl(p.id, ver.version_number)} className="text-xs font-medium text-accent hover:underline">{ver.has_pdf ? 'Download sent PDF' : 'Download draft PDF'}</a>
            </div>
          </div>
        </li>
      ))}
    </ul>
  )
}

function AccessTab({ p, onDelivery, apply }: { p: ProposalDetail; onDelivery: (d: Delivery) => void; apply: (p: ProposalDetail) => void }) {
  const toast = useToast()
  const [revoking, setRevoking] = useState<number | null>(null)
  const act = useMutation({
    mutationFn: ({ linkId, action }: { linkId: number; action: 'rotate' | 'revoke' }) => api.post<ProposalDetail>(`/admin/proposals/proposals/${p.id}/links/${linkId}/${action}/`, {}),
    onSuccess: (np, vars) => {
      apply(np)
      setRevoking(null)
      if (vars.action === 'rotate' && np.delivery) onDelivery(np.delivery)
      else toast.success('Link revoked')
    },
    onError: (e) => toast.error('Could not update the link', errorMessage(e)),
  })
  const response = p.versions.find((x) => x.version_number === p.current_version?.version_number)?.response
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Section title="Client links">
        {p.links.length === 0 ? <p className="text-sm text-ink-2">No links yet. A secure link is created when the proposal is sent.</p> : (
          <ul className="divide-y divide-line text-sm">
            {p.links.map((l) => (
              <li key={l.id} className="py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{l.recipient_email} <span className="text-xs font-normal text-ink-3">· version {l.version_number}</span></p>
                    <p className="text-xs text-ink-3">{l.is_active ? `Active until ${formatWhen(l.expires_at)}` : l.revoked_at ? `Revoked ${formatWhen(l.revoked_at)}${l.revoke_reason ? ` (${l.revoke_reason})` : ''}` : 'Expired'}</p>
                    <p className="text-xs text-ink-3">{l.delivery_label} · sent {l.send_count}× · opened {l.view_count}×{l.last_viewed_at ? `, last ${formatWhen(l.last_viewed_at)}` : ''}</p>
                    {l.email && (
                      <p className={`text-xs ${['bounced', 'complained', 'rejected', 'failed', 'suppressed'].includes(l.email.status) ? 'font-medium text-danger' : 'text-ink-3'}`}>
                        Email: {l.email.label.toLowerCase()} {formatWhen(l.email.at)}{l.email.attached_pdf ? ' · PDF attached' : ''}{l.email.error ? ` — ${l.email.error}` : ''}
                      </p>
                    )}
                  </div>
                  {l.is_active && (p.actions.can_resend || p.actions.can_edit || p.actions.can_revise) && (
                    <div className="flex gap-3 text-xs font-medium">
                      {p.actions.can_resend && <button type="button" className="text-accent hover:underline" onClick={() => act.mutate({ linkId: l.id, action: 'rotate' })}>Resend new link</button>}
                      <button type="button" className="text-ink-2 hover:underline" onClick={() => setRevoking(l.id)}>Revoke</button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-ink-3">“Opened” counts loads of the proposal page, which some email security scanners can trigger. “Resend new link” issues a fresh link; the previous one stops working.</p>
      </Section>
      <div className="space-y-5">
        <Section title="Client response (current version)">
          {response ? (
            <Dl items={[['Decision', response.decision_label], ['By', `${response.responder_name} (${response.responder_email})`], ['When', formatWhen(response.created_at)], ['Comment', response.comment]]} />
          ) : <p className="text-sm text-ink-2">No response yet.</p>}
          <p className="mt-3 text-xs text-ink-3">An online acceptance is a recorded business response, not a digital signature.</p>
        </Section>
        <Section title={`Client comments (${p.comments.length})`}>
          {p.comments.length === 0 ? <p className="text-sm text-ink-2">No comments.</p> : (
            <ul className="divide-y divide-line text-sm">
              {p.comments.map((c) => (
                <li key={c.id} className="py-2.5">
                  <p className="whitespace-pre-line">{c.message}</p>
                  <p className="text-xs text-ink-3">{c.name} ({c.email}) · v{c.version_number} · {formatWhen(c.created_at)}</p>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
      <ConfirmDialog open={revoking !== null} title="Revoke this link?" body="The client will no longer be able to open or respond through it." confirmLabel="Revoke link" loading={act.isPending} onConfirm={() => act.mutate({ linkId: revoking!, action: 'revoke' })} onClose={() => setRevoking(null)} />
    </div>
  )
}

function HistoryTab({ p, apply }: { p: ProposalDetail; apply: (p: ProposalDetail) => void }) {
  const toast = useToast()
  const [notes, setNotes] = useState(p.internal_notes)
  const save = useMutation({
    mutationFn: () => api.patch<ProposalDetail>(`/admin/proposals/proposals/${p.id}/`, { internal_notes: notes }),
    onSuccess: (np) => { apply(np); toast.success('Internal notes saved') },
    onError: (e) => toast.error('Could not save', errorMessage(e)),
  })
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Section title="Status history">
        <ul className="divide-y divide-line text-sm">
          {p.status_history.map((s) => (
            <li key={s.id} className="py-2.5">
              <p><strong className="font-medium">{s.to_label}</strong>{s.version_number ? <span className="text-xs text-ink-3"> · v{s.version_number}</span> : null}</p>
              <p className="text-xs text-ink-3">{formatWhen(s.created_at)} · {s.changed_by?.name ?? (s.actor_label || 'System')}</p>
              {s.reason && <p className="mt-0.5 text-xs whitespace-pre-line text-ink-2">{s.reason}</p>}
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Internal notes">
        <Labeled label="Staff only" htmlFor="p-notes" hint="Never shown to the client, in previews, PDFs or emails.">
          <textarea id="p-notes" rows={8} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} />
        </Labeled>
        <Button size="sm" className="mt-3" loading={save.isPending} disabled={notes === p.internal_notes} onClick={() => save.mutate()}>Save notes</Button>
      </Section>
    </div>
  )
}

function SendModal({ open, p, onClose, onSent }: { open: boolean; p: ProposalDetail; onClose: () => void; onSent: (d: Delivery, p: ProposalDetail) => void }) {
  const toast = useToast()
  const [recipient, setRecipient] = useState('')
  const [message, setMessage] = useState('')
  const [confirm, setConfirm] = useState(false)
  useEffect(() => {
    if (open) { setRecipient(p.current_version?.client_email ?? ''); setMessage(''); setConfirm(false) }
  }, [open, p])
  const m = useMutation({
    mutationFn: () => api.post<ProposalDetail>(`/admin/proposals/proposals/${p.id}/send/`, { recipient_email: recipient, message }),
    onSuccess: (np) => onSent(np.delivery!, np),
    onError: (e) => toast.error('Could not send', errorMessage(e)),
  })
  const v = p.current_version!
  return (
    <Modal open={open} onClose={onClose} title="Send proposal to the client"
      description={`Version ${v.version_number} (${formatAmount(v.pricing.total, v.pricing.currency)}) will be locked, its PDF stored, and a secure personal link created.`}
      footer={<><Button variant="secondary" size="sm" onClick={onClose}>Cancel</Button><Button size="sm" loading={m.isPending} disabled={!recipient || !confirm} onClick={() => m.mutate()}>Send proposal</Button></>}>
      <div className="space-y-4">
        <Labeled label="Recipient email" htmlFor="send-to" hint="Defaults to the client email on the proposal. Make sure it is the verified contact.">
          <input id="send-to" type="email" value={recipient} onChange={(e) => setRecipient(e.target.value)} className={inputCls} />
          <FieldMessage error={fieldError(m.error, 'recipient_email')} />
        </Labeled>
        <Labeled label="Message (optional)" htmlFor="send-msg" hint="Included in the email.">
          <textarea id="send-msg" rows={3} value={message} onChange={(e) => setMessage(e.target.value)} className={inputCls} maxLength={2000} />
        </Labeled>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} className="mt-1" />
          I have reviewed the client preview. After sending, this version cannot be changed — changes need a new revision.
        </label>
      </div>
    </Modal>
  )
}

function DeliveryResult({ delivery, onClose }: { delivery: Delivery | null; onClose: () => void }) {
  const toast = useToast()
  return (
    <Modal open={!!delivery} onClose={onClose} title={delivery?.emailed ? 'Proposal sent' : 'Proposal ready to share'} size="md"
      footer={<Button size="sm" onClick={onClose}>Done</Button>}>
      {delivery?.emailed ? (
        <p className="text-sm text-ink-2">The email was accepted by the mail service{delivery.attached_pdf ? ' with the PDF attached' : ''}. That is not proof of delivery: the delivery, bounce or complaint status appears under “Client links” once the provider reports it.</p>
      ) : (
        <div className="space-y-3 text-sm text-ink-2">
          <p>{delivery?.email_configured ? `The email could not be sent${delivery.error ? ` (${delivery.error})` : ''}.` : 'Email sending is not enabled on this server, so nothing was emailed.'} Share this personal link with the client yourself. It is shown only now.</p>
          <div className="flex gap-2">
            <input readOnly value={delivery?.manual_link ?? ''} className={`${inputCls} font-mono text-xs`} aria-label="Proposal link" onFocus={(e) => e.target.select()} />
            <Button size="sm" variant="secondary" onClick={() => { navigator.clipboard?.writeText(delivery?.manual_link ?? ''); toast.success('Link copied') }}>Copy</Button>
          </div>
          <p className="text-xs text-ink-3">Anyone with this link can view and respond to the proposal. Revoke it from “Client access” if it was shared by mistake.</p>
        </div>
      )}
    </Modal>
  )
}

function ReasonModal({ open, title, description, confirm, url, extra, required, danger, onClose, onDone }: {
  open: boolean; title: string; description: string; confirm: string; url: string; extra?: Record<string, string>; required?: boolean; danger?: boolean
  onClose: () => void; onDone: (p: ProposalDetail) => void
}) {
  const toast = useToast()
  const [reason, setReason] = useState('')
  useEffect(() => { if (open) setReason('') }, [open])
  const m = useMutation({
    mutationFn: () => api.post<ProposalDetail>(url, { ...extra, reason }),
    onSuccess: onDone,
    onError: (e) => toast.error('Could not complete', errorMessage(e)),
  })
  return (
    <Modal open={open} onClose={onClose} title={title} description={description} size="sm"
      footer={<><Button variant="secondary" size="sm" onClick={onClose}>Cancel</Button><Button size="sm" variant={danger ? 'danger' : 'primary'} loading={m.isPending} disabled={required && !reason.trim()} onClick={() => m.mutate()}>{confirm}</Button></>}>
      <Labeled label={`Reason${required ? '' : ' (optional)'}`} htmlFor="reason-text">
        <textarea id="reason-text" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} />
        <FieldMessage error={fieldError(m.error, 'reason')} />
      </Labeled>
    </Modal>
  )
}

function SaveTemplateModal({ open, id, onClose }: { open: boolean; id: number; onClose: () => void }) {
  const toast = useToast()
  const qc = useQueryClient()
  const [name, setName] = useState('')
  const m = useMutation({
    mutationFn: () => api.post(`/admin/proposals/proposals/${id}/save-as-template/`, { name }),
    onSuccess: () => { toast.success('Template saved'); qc.invalidateQueries({ queryKey: ['admin', 'crm'] }); setName(''); onClose() },
    onError: (e) => toast.error('Could not save the template', errorMessage(e)),
  })
  return (
    <Modal open={open} onClose={onClose} title="Save as template" description="Copies the current version's sections, items, schedule and terms. Client details are not included." size="sm"
      footer={<><Button variant="secondary" size="sm" onClick={onClose}>Cancel</Button><Button size="sm" loading={m.isPending} disabled={!name.trim()} onClick={() => m.mutate()}>Save template</Button></>}>
      <Labeled label="Template name" htmlFor="tpl-name"><input id="tpl-name" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} maxLength={120} /></Labeled>
    </Modal>
  )
}
