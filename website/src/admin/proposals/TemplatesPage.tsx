import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { Button } from '../../components/ui/Button'
import { ConfirmDialog, Modal } from '../../components/ui/Modal'
import { ErrorState, Spinner } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { api } from '../../lib/api'
import type { Paginated } from '../../lib/types'
import { inputCls } from '../fields'
import { useCan } from '../auth'
import { PageHeader, errorMessage } from '../ui'
import { EmptyRow, FieldMessage, Labeled, Table, fieldError, formatDay, useCrmOptions } from '../crm/shared'
import { ContentEditor, EMPTY_CONTENT } from './ContentEditor'
import type { Content, Template } from './shared'

interface Form {
  name: string
  description: string
  service_type: string
  is_active: boolean
  content: Content
}

const EMPTY: Form = { name: '', description: '', service_type: '', is_active: true, content: EMPTY_CONTENT }

export function TemplatesPage() {
  const allowed = useCan()
  const toast = useToast()
  const qc = useQueryClient()
  const [editing, setEditing] = useState<Template | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Template | null>(null)
  const q = useQuery({ queryKey: ['admin', 'crm', 'templates'], queryFn: () => api.get<Paginated<Template>>('/admin/proposals/templates/', { page_size: 200, ordering: 'name' }) })
  const act = useMutation({
    mutationFn: ({ t, action }: { t: Template; action: 'duplicate' | 'toggle' | 'delete' }) =>
      action === 'duplicate' ? api.post(`/admin/proposals/templates/${t.id}/duplicate/`) : action === 'delete' ? api.delete(`/admin/proposals/templates/${t.id}/`) : api.patch(`/admin/proposals/templates/${t.id}/`, { is_active: !t.is_active }),
    onSuccess: (_d, v) => {
      toast.success({ duplicate: 'Template duplicated (inactive copy)', toggle: v.t.is_active ? 'Template deactivated' : 'Template activated', delete: 'Template deleted' }[v.action])
      setDeleting(null)
      qc.invalidateQueries({ queryKey: ['admin', 'crm'] })
    },
    onError: (e) => toast.error('Could not update the template', errorMessage(e)),
  })
  return (
    <>
      <PageHeader title="Proposal templates" description="Reusable starting points. Using a template copies its content into a new draft; later template edits never change existing proposals." actions={allowed('proposal_templates.create') ? <Button size="sm" icon="plus" onClick={() => setEditing('new')}>New template</Button> : undefined} />
      {q.isLoading ? <Spinner /> : q.isError ? <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /> : (
        <Table head={['Template', 'Service', 'Status', 'Updated', '']} minWidth={720}>
          {q.data!.results.length === 0 && <EmptyRow cols={5} text="No templates yet. Create one, or save a finished proposal as a template." />}
          {q.data!.results.map((t) => (
            <tr key={t.id} className="border-t border-line">
              <td className="px-4 py-3"><button type="button" onClick={() => setEditing(t)} className="font-medium hover:text-accent">{t.name}</button>{t.description && <p className="text-xs text-ink-3">{t.description}</p>}</td>
              <td className="px-4 py-3 text-xs text-ink-2">{t.service_type_label || '—'}</td>
              <td className="px-4 py-3 text-xs">{t.is_active ? <span className="text-success">Active</span> : <span className="text-ink-3">Inactive</span>}</td>
              <td className="px-4 py-3 text-xs text-ink-2">{formatDay(t.updated_at)}{t.updated_by ? ` · ${t.updated_by.name}` : ''}</td>
              <td className="px-4 py-3 text-right text-xs font-medium whitespace-nowrap">
                <span className="flex justify-end gap-3">
                  <button type="button" className="text-accent hover:underline" onClick={() => setEditing(t)}>Edit</button>
                  <button type="button" className="text-accent hover:underline" onClick={() => act.mutate({ t, action: 'duplicate' })}>Duplicate</button>
                  <button type="button" className="text-accent hover:underline" onClick={() => act.mutate({ t, action: 'toggle' })}>{t.is_active ? 'Deactivate' : 'Activate'}</button>
                  <button type="button" className="text-ink-2 hover:underline" onClick={() => setDeleting(t)}>Delete</button>
                </span>
              </td>
            </tr>
          ))}
        </Table>
      )}
      <TemplateEditor template={editing} onClose={() => setEditing(null)} />
      <ConfirmDialog open={!!deleting} title={`Delete “${deleting?.name}”?`} body="Proposals created from it are not affected (they hold their own copy)." confirmLabel="Delete template" loading={act.isPending} onConfirm={() => act.mutate({ t: deleting!, action: 'delete' })} onClose={() => setDeleting(null)} />
    </>
  )
}

function TemplateEditor({ template, onClose }: { template: Template | 'new' | null; onClose: () => void }) {
  const toast = useToast()
  const qc = useQueryClient()
  const crm = useCrmOptions()
  const [form, setForm] = useState<Form>(EMPTY)
  useEffect(() => {
    if (template === 'new') setForm(EMPTY)
    else if (template) setForm({ name: template.name, description: template.description, service_type: template.service_type, is_active: template.is_active, content: { ...EMPTY_CONTENT, ...template.content } })
  }, [template])
  const m = useMutation({
    mutationFn: () => (template === 'new' ? api.post('/admin/proposals/templates/', form) : api.patch(`/admin/proposals/templates/${(template as Template).id}/`, form)),
    onSuccess: () => { toast.success('Template saved'); qc.invalidateQueries({ queryKey: ['admin', 'crm'] }); onClose() },
    onError: (e) => toast.error('Could not save the template', errorMessage(e)),
  })
  return (
    <Modal open={!!template} onClose={onClose} title={template === 'new' ? 'New template' : 'Edit template'} size="xl"
      footer={<><Button variant="secondary" size="sm" onClick={onClose}>Cancel</Button><Button size="sm" loading={m.isPending} disabled={!form.name.trim()} onClick={() => m.mutate()}>Save template</Button></>}>
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Labeled label="Template name" htmlFor="t-name">
            <input id="t-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} maxLength={120} />
            <FieldMessage error={fieldError(m.error, 'name')} />
          </Labeled>
          <Labeled label="Service type" htmlFor="t-service">
            <select id="t-service" value={form.service_type} onChange={(e) => setForm({ ...form, service_type: e.target.value })} className={inputCls}>
              <option value="">Any</option>
              {crm.data?.service_interests.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </Labeled>
          <div className="sm:col-span-2">
            <Labeled label="Description (optional)" htmlFor="t-desc"><input id="t-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputCls} maxLength={300} /></Labeled>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Active (offered when creating proposals)</label>
        </div>
        <p className="rounded-lg bg-mist px-4 py-2.5 text-xs text-ink-2">Only write content you can stand behind — no invented credentials, case studies or guarantees.</p>
        <ContentEditor value={form.content} onChange={(content) => setForm({ ...form, content })} error={m.error} mode="template" />
      </div>
    </Modal>
  )
}
