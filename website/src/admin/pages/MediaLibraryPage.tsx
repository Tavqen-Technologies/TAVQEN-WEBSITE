import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'

import { Button } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { ConfirmDialog, Modal } from '../../components/ui/Modal'
import { Pagination } from '../../components/ui/Navigation'
import { ErrorState } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { useDebounced } from '../../lib/hooks'
import { api, request } from '../../lib/api'
import type { Media, Paginated } from '../../lib/types'
import { can, useAuth } from '../auth'
import { FieldShell, inputCls } from '../fields'
import { PageHeader, errorMessage, formatDate } from '../ui'

interface Asset extends Media {
  title: string
  original_filename: string
  mime_type: string
  size_bytes: number
  created_at: string
}

const PAGE_SIZE = 30
const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif'

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

function AssetEditor({ asset, onClose }: { asset: Asset; onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const { user } = useAuth()
  const [title, setTitle] = useState(asset.title)
  const [alt, setAlt] = useState(asset.alt_text)
  const [caption, setCaption] = useState(asset.caption)
  const [confirm, setConfirm] = useState(false)
  const replaceInput = useRef<HTMLInputElement>(null)

  const save = useMutation({
    mutationFn: () => api.patch<Asset>(`/admin/media/${asset.id}/`, { title, alt_text: alt, caption }),
    onSuccess: () => {
      toast.success('Image details saved')
      qc.invalidateQueries({ queryKey: ['admin', 'media'] })
      onClose()
    },
    onError: (e) => toast.error('Could not save', errorMessage(e)),
  })
  const replace = useMutation({
    mutationFn: (file: File) => {
      const fd = new FormData()
      fd.append('file', file)
      return request<Asset>(`/admin/media/${asset.id}/`, { method: 'PATCH', body: fd })
    },
    onSuccess: () => {
      toast.success('Image replaced')
      qc.invalidateQueries({ queryKey: ['admin', 'media'] })
      onClose()
    },
    onError: (e) => toast.error('Replace failed', errorMessage(e)),
  })
  const remove = useMutation({
    mutationFn: () => api.delete(`/admin/media/${asset.id}/`),
    onSuccess: () => {
      toast.success('Image deleted')
      qc.invalidateQueries({ queryKey: ['admin', 'media'] })
      onClose()
    },
    onError: (e) => toast.error('Delete failed', errorMessage(e)),
  })

  return (
    <Modal
      open
      onClose={onClose}
      title="Image details"
      size="lg"
      footer={
        <>
          {can(user, 'media.delete') && (
            <Button variant="danger" size="sm" className="mr-auto" onClick={() => setConfirm(true)}>
              Delete
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={() => replaceInput.current?.click()} loading={replace.isPending}>
            Replace file
          </Button>
          <Button size="sm" onClick={() => save.mutate()} loading={save.isPending}>
            Save
          </Button>
        </>
      }
    >
      <input ref={replaceInput} type="file" accept={ACCEPT} className="hidden" onChange={(e) => e.target.files?.[0] && replace.mutate(e.target.files[0])} />
      <div className="grid gap-7 md:grid-cols-2">
        <div>
          <img src={asset.url} alt={asset.alt_text} className="w-full rounded-lg border border-line bg-mist object-contain" />
          <dl className="mt-3 grid grid-cols-2 gap-1 text-xs text-ink-2">
            <dt>Dimensions</dt>
            <dd>{asset.width}×{asset.height}</dd>
            <dt>Size</dt>
            <dd>{formatBytes(asset.size_bytes)}</dd>
            <dt>Type</dt>
            <dd>{asset.mime_type}</dd>
            <dt>Original</dt>
            <dd className="truncate">{asset.original_filename}</dd>
            <dt>Uploaded</dt>
            <dd>{formatDate(asset.created_at)}</dd>
          </dl>
        </div>
        <div className="space-y-5">
          <FieldShell label="Title" htmlFor="m-title">
            <input id="m-title" className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} />
          </FieldShell>
          <FieldShell label="Alt text" htmlFor="m-alt" help="Describe the image for people using screen readers. Leave empty only for decorative images.">
            <textarea id="m-alt" rows={3} className={inputCls} value={alt} onChange={(e) => setAlt(e.target.value)} />
          </FieldShell>
          <FieldShell label="Caption" htmlFor="m-cap">
            <input id="m-cap" className={inputCls} value={caption} onChange={(e) => setCaption(e.target.value)} />
          </FieldShell>
        </div>
      </div>
      <ConfirmDialog open={confirm} title="Delete image?" body="Content using this image will no longer show it. This cannot be undone." confirmLabel="Delete" loading={remove.isPending} onConfirm={() => remove.mutate()} onClose={() => setConfirm(false)} />
    </Modal>
  )
}

/** Media grid used both as a full page and as the picker inside forms. */
export function MediaLibrary({ picker = false, onPick }: { picker?: boolean; onPick?: (m: Media) => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<Asset | null>(null)
  const [uploading, setUploading] = useState(0)
  const fileInput = useRef<HTMLInputElement>(null)
  const q = useDebounced(search, 300)

  const list = useQuery({
    queryKey: ['admin', 'media', { q, page }],
    queryFn: () => api.get<Paginated<Asset>>('/admin/media/', { search: q, page, page_size: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  })

  const upload = async (files: FileList | File[]) => {
    const arr = Array.from(files)
    setUploading(arr.length)
    let ok = 0
    let last: Asset | null = null
    for (const f of arr) {
      const fd = new FormData()
      fd.append('file', f)
      try {
        last = await request<Asset>('/admin/media/', { method: 'POST', body: fd })
        ok++
      } catch (e) {
        toast.error(`Could not upload ${f.name}`, errorMessage(e))
      }
      setUploading((n) => n - 1)
    }
    if (ok) {
      toast.success(`${ok} image${ok > 1 ? 's' : ''} uploaded`, 'Remember to add alt text.')
      qc.invalidateQueries({ queryKey: ['admin', 'media'] })
      if (picker && last && arr.length === 1) onPick?.(last)
    }
  }

  return (
    <div>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <input type="search" aria-label="Search media" placeholder="Search by title, alt text or filename…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} className={`${inputCls} sm:w-80`} />
        <Button size="sm" icon="plus" onClick={() => fileInput.current?.click()} loading={uploading > 0}>
          {uploading > 0 ? `Uploading ${uploading}…` : 'Upload images'}
        </Button>
        <input ref={fileInput} type="file" multiple accept={ACCEPT} className="hidden" aria-label="Upload images" onChange={(e) => { if (e.target.files?.length) upload(e.target.files); e.target.value = '' }} />
      </div>
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          if (e.dataTransfer.files.length) upload(e.dataTransfer.files)
        }}
        className="min-h-[200px] rounded-xl border border-dashed border-line-strong bg-paper p-3"
      >
        {list.isError ? (
          <ErrorState onRetry={() => list.refetch()} />
        ) : list.isLoading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="aspect-square animate-pulse rounded-lg bg-mist" />
            ))}
          </div>
        ) : !list.data?.results.length ? (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <Icon name="upload" size={28} className="text-ink-3" />
            <p className="mt-3 font-medium">{q ? 'No images match your search.' : 'No images yet.'}</p>
            <p className="mt-1 text-sm text-ink-2">Drag images here or use “Upload images”. JPG, PNG, WebP or GIF up to 10 MB — converted to optimized WebP automatically.</p>
          </div>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {list.data.results.map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => (picker ? onPick?.(a) : setEditing(a))}
                  className="group block w-full overflow-hidden rounded-lg border border-line bg-mist text-left focus-visible:outline-2 focus-visible:outline-accent"
                  aria-label={picker ? `Select ${a.title || a.original_filename}` : `Edit ${a.title || a.original_filename}`}
                >
                  <img src={a.url} alt={a.alt_text} loading="lazy" className="aspect-square w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                </button>
                <p className="mt-1 truncate text-xs text-ink-2">{a.title || a.original_filename}</p>
                {!a.alt_text && <p className="text-[0.6875rem] text-warning">Missing alt text</p>}
              </li>
            ))}
          </ul>
        )}
      </div>
      {(list.data?.count ?? 0) > PAGE_SIZE && (
        <div className="mt-4">
          <Pagination page={page} count={list.data!.count} pageSize={PAGE_SIZE} onChange={setPage} />
        </div>
      )}
      {editing && <AssetEditor asset={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

export default function MediaLibraryPage() {
  return (
    <>
      <PageHeader title="Media library" description="Reusable, optimized images. Click an image to edit its alt text, replace or delete it." />
      <MediaLibrary />
    </>
  )
}
