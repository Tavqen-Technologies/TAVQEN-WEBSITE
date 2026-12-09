import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { api } from '../../lib/api'
import type { Paginated } from '../../lib/types'
import { inputCls } from '../fields'
import { errorMessage } from '../ui'
import { Labeled, formatWhen, type StaffApproval, type StaffDocument } from './shared'

/** Every recorded client decision, oldest first (append-only on the server). */
export function ApprovalHistory({ approval }: { approval: StaffApproval }) {
  if (!approval.history?.length) return null
  return (
    <ol className="mt-2 space-y-1.5 border-l-2 border-line pl-3 text-xs text-ink-2">
      {approval.history.map((h) => (
        <li key={h.id}>
          <span className={`font-medium ${h.decision === 'APPROVED' ? 'text-success' : 'text-danger'}`}>Round {h.round}: {h.decision_label}</span>
          {' '}by {h.responded_by ? `${h.responded_by.name} (${h.responded_by.email})` : 'a former member'} · {formatWhen(h.created_at)}
          {h.document_version ? ` · document v${h.document_version}` : ''}
          {h.comment && <span className="block text-ink">“{h.comment}”</span>}
        </li>
      ))}
    </ol>
  )
}

/** Start a new round after the client requested changes. Earlier decisions stay in the history. */
export function ResubmitApprovalModal({ approval, onClose }: { approval: StaffApproval; onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [message, setMessage] = useState('')
  const [document, setDocument] = useState(approval.document ? String(approval.document) : '')
  const docs = useQuery({
    queryKey: ['admin', 'clients', 'documents', 'project', approval.project],
    queryFn: () => api.get<Paginated<StaffDocument>>('/admin/clients/documents/', { project: approval.project, page_size: 100 }),
  })
  const send = useMutation({
    mutationFn: () => api.post(`/admin/clients/approvals/${approval.id}/resubmit/`, { message, document: document ? Number(document) : null }),
    onSuccess: () => {
      toast.success('Sent back for approval', 'The client has been notified.')
      qc.invalidateQueries({ queryKey: ['admin', 'clients'] })
      onClose()
    },
    onError: (e) => toast.error('Not sent', errorMessage(e)),
  })
  const latest = approval.history?.[approval.history.length - 1]
  return (
    <Modal open onClose={onClose} title={`Resubmit “${approval.title}”`} description="Starts a new approval round. The client’s earlier decisions stay in the history." size="lg">
      {latest?.comment && (
        <p className="mb-4 rounded-lg bg-mist px-3.5 py-2.5 text-sm text-ink-2"><span className="font-medium text-ink">Requested changes:</span> “{latest.comment}”</p>
      )}
      <div className="space-y-4">
        <Labeled label="Document to approve" htmlFor="rs-doc" hint="Upload a new version first if the file changed. Only documents shared with the client are listed.">
          <select id="rs-doc" value={document} onChange={(e) => setDocument(e.target.value)} className={inputCls}>
            <option value="">No document</option>
            {(docs.data?.results ?? []).filter((d) => d.visibility !== 'STAFF').map((d) => (
              <option key={d.id} value={d.id}>{d.title} (v{d.version_number})</option>
            ))}
          </select>
        </Labeled>
        <Labeled label="What changed (shown to the client)" htmlFor="rs-msg">
          <textarea id="rs-msg" rows={4} value={message} onChange={(e) => setMessage(e.target.value)} className={inputCls} />
        </Labeled>
      </div>
      <div className="mt-6 flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button size="sm" loading={send.isPending} onClick={() => send.mutate()}>Send for approval</Button>
      </div>
    </Modal>
  )
}
