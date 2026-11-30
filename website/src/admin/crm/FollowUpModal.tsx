import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { api } from '../../lib/api'
import { inputCls } from '../fields'
import { errorMessage } from '../ui'
import { FieldMessage, Labeled, fieldError, fromLocalInput, toLocalInput, useCrmOptions, type FollowUp } from './shared'

function defaultDue() {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  d.setHours(10, 0, 0, 0)
  return toLocalInput(d.toISOString())
}

/** Create (leadId) or edit (followUp) a follow-up. Times are entered in the browser's time zone. */
export function FollowUpModal({ open, onClose, leadId, followUp, defaultAssignee }: { open: boolean; onClose: () => void; leadId?: number; followUp?: FollowUp | null; defaultAssignee?: number | null }) {
  const opts = useCrmOptions()
  const toast = useToast()
  const qc = useQueryClient()
  const [due, setDue] = useState('')
  const [description, setDescription] = useState('')
  const [assignee, setAssignee] = useState('')
  useEffect(() => {
    if (!open) return
    setDue(followUp ? toLocalInput(followUp.due_at) : defaultDue())
    setDescription(followUp?.description ?? '')
    setAssignee(String(followUp?.assigned_to?.id ?? defaultAssignee ?? ''))
  }, [open, followUp, defaultAssignee])
  const m = useMutation({
    mutationFn: () => {
      const body = { due_at: due ? fromLocalInput(due) : '', description, assigned_to: assignee ? Number(assignee) : null }
      return followUp ? api.patch<FollowUp>(`/admin/crm/follow-ups/${followUp.id}/`, body) : api.post<FollowUp>('/admin/crm/follow-ups/', { ...body, lead: leadId })
    },
    onSuccess: () => {
      toast.success(followUp ? 'Follow-up updated' : 'Follow-up scheduled')
      qc.invalidateQueries({ queryKey: ['admin', 'crm'] })
      onClose()
    },
    onError: (e) => toast.error('Could not save the follow-up', errorMessage(e)),
  })
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={followUp ? 'Edit follow-up' : 'Schedule a follow-up'}
      description="Due follow-ups appear on the sales overview. A reminder email is sent once if email is configured."
      footer={<><Button variant="secondary" size="sm" onClick={onClose}>Cancel</Button><Button size="sm" loading={m.isPending} disabled={!due || !description.trim()} onClick={() => m.mutate()}>Save</Button></>}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Labeled label="Due" htmlFor="fu-due" hint="Your local time.">
          <input id="fu-due" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} className={inputCls} required aria-invalid={!!fieldError(m.error, 'due_at')} />
          <FieldMessage error={fieldError(m.error, 'due_at')} />
        </Labeled>
        <Labeled label="Responsible" htmlFor="fu-assignee">
          <select id="fu-assignee" value={assignee} onChange={(e) => setAssignee(e.target.value)} className={inputCls}>
            <option value="">Nobody in particular</option>
            {(opts.data?.staff ?? []).map((s) => <option key={s.id} value={String(s.id)}>{s.name}</option>)}
          </select>
          <FieldMessage error={fieldError(m.error, 'assigned_to')} />
        </Labeled>
        <div className="sm:col-span-2">
          <Labeled label="What needs to happen" htmlFor="fu-desc">
            <textarea id="fu-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className={inputCls} required />
            <FieldMessage error={fieldError(m.error, 'description')} />
          </Labeled>
        </div>
      </div>
    </Modal>
  )
}

/** Complete or cancel with an optional note. */
export function FollowUpCloseModal({ followUp, action, onClose }: { followUp: FollowUp | null; action: 'complete' | 'cancel'; onClose: () => void }) {
  const toast = useToast()
  const qc = useQueryClient()
  const [note, setNote] = useState('')
  const m = useMutation({
    mutationFn: () => api.post<FollowUp>(`/admin/crm/follow-ups/${followUp!.id}/${action}/`, action === 'complete' ? { outcome: note } : { reason: note }),
    onSuccess: () => {
      toast.success(action === 'complete' ? 'Follow-up completed' : 'Follow-up cancelled')
      qc.invalidateQueries({ queryKey: ['admin', 'crm'] })
      setNote('')
      onClose()
    },
    onError: (e) => toast.error('Could not update the follow-up', errorMessage(e)),
  })
  return (
    <Modal
      open={!!followUp}
      onClose={onClose}
      title={action === 'complete' ? 'Complete follow-up' : 'Cancel follow-up'}
      description={followUp?.description}
      size="sm"
      footer={<><Button variant="secondary" size="sm" onClick={onClose}>Back</Button><Button size="sm" variant={action === 'cancel' ? 'danger' : 'primary'} loading={m.isPending} onClick={() => m.mutate()}>{action === 'complete' ? 'Mark complete' : 'Cancel follow-up'}</Button></>}
    >
      <Labeled label={action === 'complete' ? 'Outcome (optional)' : 'Reason (optional)'} htmlFor="fu-note">
        <textarea id="fu-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} />
      </Labeled>
    </Modal>
  )
}
