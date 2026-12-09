import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { ErrorState, Spinner } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { api } from '../../lib/api'
import { inputCls } from '../fields'
import { PageHeader, errorMessage } from '../ui'
import { EmptyRow, FieldMessage, Labeled, Section, Table, fieldError } from '../crm/shared'
import type { ProposalSettings, TaxRate } from './shared'

export function ProposalSettingsPage() {
  return (
    <>
      <PageHeader title="Proposal settings" description="Defaults for new proposals and the taxes staff can apply. Nothing is assumed: add only taxes that genuinely apply to your clients." />
      <div className="grid gap-6 xl:grid-cols-2">
        <Defaults />
        <Taxes />
      </div>
    </>
  )
}

function Defaults() {
  const toast = useToast()
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['admin', 'crm', 'proposal-settings'], queryFn: () => api.get<ProposalSettings>('/admin/proposals/settings/') })
  const [form, setForm] = useState<ProposalSettings | null>(null)
  useEffect(() => {
    if (q.data) setForm(q.data)
  }, [q.data])
  const m = useMutation({
    mutationFn: () => api.patch<ProposalSettings>('/admin/proposals/settings/', form),
    onSuccess: () => {
      toast.success('Settings saved')
      qc.invalidateQueries({ queryKey: ['admin', 'crm'] })
    },
    onError: (e) => toast.error('Could not save settings', errorMessage(e)),
  })
  if (q.isError) return <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} />
  if (q.isLoading || !form) return <Spinner />
  return (
    <Section title="Defaults for new proposals">
      <div className="grid gap-4 sm:grid-cols-3">
        <Labeled label="Default currency" htmlFor="s-cur">
          <input id="s-cur" value={form.default_currency} onChange={(e) => setForm({ ...form, default_currency: e.target.value.toUpperCase().slice(0, 3) })} className={`${inputCls} uppercase`} />
          <FieldMessage error={fieldError(m.error, 'default_currency')} />
        </Labeled>
        <Labeled label="Valid for (days)" htmlFor="s-valid">
          <input id="s-valid" type="number" min={1} max={365} value={form.default_validity_days} onChange={(e) => setForm({ ...form, default_validity_days: Number(e.target.value) })} className={inputCls} />
          <FieldMessage error={fieldError(m.error, 'default_validity_days')} />
        </Labeled>
        <Labeled label="Client link works for (days)" htmlFor="s-link">
          <input id="s-link" type="number" min={1} max={180} value={form.link_expiry_days} onChange={(e) => setForm({ ...form, link_expiry_days: Number(e.target.value) })} className={inputCls} />
          <FieldMessage error={fieldError(m.error, 'link_expiry_days')} />
        </Labeled>
      </div>
      <p className="mt-2 text-xs text-ink-3">A client can open a link until it expires. Accepting or rejecting also requires the proposal’s valid-until date not to have passed.</p>
      <div className="mt-4 space-y-4">
        <Labeled label="Default payment terms" htmlFor="s-pay">
          <textarea id="s-pay" rows={3} value={form.default_payment_terms} onChange={(e) => setForm({ ...form, default_payment_terms: e.target.value })} className={inputCls} />
        </Labeled>
        <Labeled label="Default terms and conditions" htmlFor="s-terms" hint="Have legal terms reviewed before using them with clients.">
          <textarea id="s-terms" rows={6} value={form.default_terms_and_conditions} onChange={(e) => setForm({ ...form, default_terms_and_conditions: e.target.value })} className={inputCls} />
        </Labeled>
      </div>
      <h3 className="mt-6 text-sm font-semibold text-ink">Registration details on proposals (optional)</h3>
      <p className="mt-1 text-xs text-ink-3">Leave these empty unless the business is formally registered. Proposals then show the brand name only and no tax registration. Enter real, verified details only; have tax wording checked by an accountant.</p>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <Labeled label="Registered name (only once registered)" htmlFor="s-legal">
          <input id="s-legal" value={form.company_legal_name ?? ''} onChange={(e) => setForm({ ...form, company_legal_name: e.target.value })} className={inputCls} maxLength={160} />
          <FieldMessage error={fieldError(m.error, 'company_legal_name')} />
        </Labeled>
        <Labeled label="Tax registration number (only if held)" htmlFor="s-taxid" hint="For example a GSTIN, once issued.">
          <input id="s-taxid" value={form.company_tax_id ?? ''} onChange={(e) => setForm({ ...form, company_tax_id: e.target.value })} className={inputCls} maxLength={60} />
          <FieldMessage error={fieldError(m.error, 'company_tax_id')} />
        </Labeled>
      </div>
      <div className="mt-4 space-y-4">
        <Labeled label="Tax note under the price table" htmlFor="s-taxnote" hint="Optional. For example how tax is applied or that prices exclude tax.">
          <textarea id="s-taxnote" rows={2} value={form.tax_note ?? ''} onChange={(e) => setForm({ ...form, tax_note: e.target.value })} className={inputCls} maxLength={300} />
          <FieldMessage error={fieldError(m.error, 'tax_note')} />
        </Labeled>
        <label className="flex items-start gap-2 text-sm text-ink-2">
          <input type="checkbox" className="mt-1" checked={form.attach_pdf ?? true} onChange={(e) => setForm({ ...form, attach_pdf: e.target.checked })} />
          <span>Attach the proposal PDF to the email. The secure link is always included; a PDF that is too large to attach is left out automatically.</span>
        </label>
      </div>
      <Button size="sm" className="mt-4" loading={m.isPending} onClick={() => m.mutate()}>Save defaults</Button>
    </Section>
  )
}

function Taxes() {
  const toast = useToast()
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['admin', 'crm', 'taxes'], queryFn: () => api.get<TaxRate[]>('/admin/proposals/taxes/') })
  const [editing, setEditing] = useState<TaxRate | 'new' | null>(null)
  const toggle = useMutation({
    mutationFn: (t: TaxRate) => api.patch(`/admin/proposals/taxes/${t.id}/`, { is_active: !t.is_active }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'crm'] })
      toast.success('Tax updated')
    },
    onError: (e) => toast.error('Could not update', errorMessage(e)),
  })
  return (
    <Section title="Taxes" action={<Button size="sm" variant="secondary" icon="plus" onClick={() => setEditing('new')}>Add tax</Button>}>
      <p className="mb-3 text-xs text-ink-3">Each proposal chooses which taxes apply. Sent versions keep the name, rate and amount used at the time, even if a tax changes later. Taxes are deactivated rather than deleted.</p>
      {q.isLoading ? <Spinner /> : q.isError ? <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /> : (
        <Table head={['Tax', 'Rate', 'Status', '']} minWidth={420}>
          {(q.data ?? []).length === 0 && <EmptyRow cols={4} text="No taxes configured." />}
          {(q.data ?? []).map((t) => (
            <tr key={t.id} className="border-t border-line">
              <td className="px-4 py-3"><p className="font-medium">{t.name}</p>{t.description && <p className="text-xs text-ink-3">{t.description}</p>}</td>
              <td className="px-4 py-3 tabular-nums">{Number(t.rate)}%</td>
              <td className="px-4 py-3 text-xs">{t.is_active ? <span className="text-success">Active</span> : <span className="text-ink-3">Inactive</span>}</td>
              <td className="px-4 py-3 text-right text-xs font-medium whitespace-nowrap">
                <span className="flex justify-end gap-3">
                  <button type="button" className="text-accent hover:underline" onClick={() => setEditing(t)}>Edit</button>
                  <button type="button" className="text-accent hover:underline" onClick={() => toggle.mutate(t)}>{t.is_active ? 'Deactivate' : 'Activate'}</button>
                </span>
              </td>
            </tr>
          ))}
        </Table>
      )}
      <TaxModal tax={editing} onClose={() => setEditing(null)} />
    </Section>
  )
}

function TaxModal({ tax, onClose }: { tax: TaxRate | 'new' | null; onClose: () => void }) {
  const toast = useToast()
  const qc = useQueryClient()
  const [form, setForm] = useState({ name: '', rate: '', description: '' })
  useEffect(() => {
    if (tax === 'new') setForm({ name: '', rate: '', description: '' })
    else if (tax) setForm({ name: tax.name, rate: String(Number(tax.rate)), description: tax.description })
  }, [tax])
  const m = useMutation({
    mutationFn: () => (tax === 'new' ? api.post('/admin/proposals/taxes/', form) : api.patch(`/admin/proposals/taxes/${(tax as TaxRate).id}/`, form)),
    onSuccess: () => {
      toast.success('Tax saved')
      qc.invalidateQueries({ queryKey: ['admin', 'crm'] })
      onClose()
    },
    onError: (e) => toast.error('Could not save the tax', errorMessage(e)),
  })
  return (
    <Modal
      open={!!tax}
      onClose={onClose}
      title={tax === 'new' ? 'Add tax' : 'Edit tax'}
      description={tax !== 'new' ? 'Changes apply to drafts saved from now on. Sent versions are never changed.' : undefined}
      size="sm"
      footer={<><Button variant="secondary" size="sm" onClick={onClose}>Cancel</Button><Button size="sm" loading={m.isPending} disabled={!form.name.trim() || form.rate === ''} onClick={() => m.mutate()}>Save</Button></>}
    >
      <div className="space-y-4">
        <Labeled label="Name" htmlFor="tax-name">
          <input id="tax-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} maxLength={80} placeholder="e.g. GST, VAT" />
          <FieldMessage error={fieldError(m.error, 'name')} />
        </Labeled>
        <Labeled label="Rate (%)" htmlFor="tax-rate">
          <input id="tax-rate" inputMode="decimal" value={form.rate} onChange={(e) => setForm({ ...form, rate: e.target.value })} className={inputCls} />
          <FieldMessage error={fieldError(m.error, 'rate')} />
        </Labeled>
        <Labeled label="Description (optional)" htmlFor="tax-desc">
          <input id="tax-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputCls} maxLength={240} />
        </Labeled>
      </div>
    </Modal>
  )
}
