import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { ErrorState, Spinner } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { api } from '../../lib/api'
import { inputCls } from '../fields'
import { PageHeader, errorMessage } from '../ui'
import { SeoEmpty, formatBytes, selectCls } from './shared'

interface ImageRow {
  id: number
  url: string
  title: string
  original_filename: string
  alt_text: string
  is_decorative: boolean
  width: number | null
  height: number | null
  size_bytes: number
  format: string
  usage: { label: string; path: string; admin_url: string; field: string; public: boolean }[]
  used_publicly: boolean
  flags: string[]
}

const FLAGS: Record<string, [string, string]> = {
  missing_alt: ['Missing alt text', 'bg-danger-soft text-danger'],
  generic_alt: ['Generic alt text', 'bg-warning-soft text-warning'],
  repeated_alt: ['Alt text repeated', 'bg-warning-soft text-warning'],
  large_file: ['Large file', 'bg-warning-soft text-warning'],
  unclear_filename: ['Unclear file name', 'bg-mist text-ink-2'],
  unused: ['Not used', 'bg-mist text-ink-3'],
}

function ImageCard({ img }: { img: ImageRow }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [alt, setAlt] = useState(img.alt_text)
  const [decorative, setDecorative] = useState(img.is_decorative)
  const dirty = alt !== img.alt_text || decorative !== img.is_decorative
  const save = useMutation({
    mutationFn: () => api.patch(`/admin/media/${img.id}/`, { alt_text: decorative ? '' : alt.trim(), is_decorative: decorative }),
    onSuccess: () => {
      toast.success('Image updated')
      qc.invalidateQueries({ queryKey: ['admin', 'seo', 'images'] })
      qc.invalidateQueries({ queryKey: ['admin', 'media'] })
    },
    onError: (e) => toast.error('Could not save', errorMessage(e)),
  })
  return (
    <li className="flex flex-col gap-4 rounded-xl border border-line bg-paper p-4 sm:flex-row">
      <div className="size-28 shrink-0 overflow-hidden rounded-lg border border-line bg-mist">
        <img src={img.url} alt="" className="h-full w-full object-cover" loading="lazy" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <p className="truncate text-sm font-medium">{img.original_filename || img.title || `Image #${img.id}`}</p>
          {img.flags.map((f) => (
            <span key={f} className={`rounded-full px-2 py-0.5 text-[0.6875rem] ${FLAGS[f]?.[1] ?? 'bg-mist'}`}>{FLAGS[f]?.[0] ?? f}</span>
          ))}
        </div>
        <p className="mt-0.5 text-xs text-ink-3">
          {img.format || '—'} · {img.width && img.height ? `${img.width} × ${img.height}` : 'unknown size'} · {formatBytes(img.size_bytes)}
        </p>
        <div className="mt-3 flex flex-col gap-2 lg:flex-row lg:items-center">
          <label className="sr-only" htmlFor={`alt-${img.id}`}>Alt text</label>
          <input
            id={`alt-${img.id}`}
            value={decorative ? '' : alt}
            disabled={decorative}
            onChange={(e) => setAlt(e.target.value)}
            maxLength={250}
            className={`${inputCls} lg:flex-1`}
            placeholder={decorative ? 'Decorative — announced with an empty alt' : 'Describe what the image shows and why it matters'}
          />
          <label className="flex shrink-0 items-center gap-2 text-xs text-ink-2">
            <input type="checkbox" checked={decorative} onChange={(e) => setDecorative(e.target.checked)} /> Decorative
          </label>
          <Button size="sm" disabled={!dirty} loading={save.isPending} onClick={() => save.mutate()}>Save</Button>
        </div>
        {img.usage.length > 0 && (
          <p className="mt-2 text-xs text-ink-3">
            Used on:{' '}
            {img.usage.map((u, i) => (
              <span key={i}>
                {i > 0 && ', '}
                <Link to={u.admin_url} className="hover:text-accent">{u.label}</Link> ({u.field.toLowerCase()}{u.public ? '' : ', not public'})
              </span>
            ))}
          </p>
        )}
      </div>
    </li>
  )
}

export function SeoImagesPage() {
  const q = useQuery({ queryKey: ['admin', 'seo', 'images'], queryFn: () => api.get<{ results: ImageRow[]; notes: string[] }>('/admin/seo/images/') })
  const [flag, setFlag] = useState('needs_work')
  const [search, setSearch] = useState('')
  const rows = useMemo(() => {
    const s = search.trim().toLowerCase()
    return (q.data?.results ?? []).filter((r) => {
      if (flag === 'needs_work' && !r.flags.some((f) => ['missing_alt', 'generic_alt', 'repeated_alt', 'large_file'].includes(f))) return false
      if (flag && flag !== 'needs_work' && flag !== 'public' && !r.flags.includes(flag)) return false
      if (flag === 'public' && !r.used_publicly) return false
      if (s && !`${r.original_filename} ${r.title} ${r.alt_text}`.toLowerCase().includes(s)) return false
      return true
    })
  }, [q.data, flag, search])

  return (
    <>
      <PageHeader
        title="Image SEO"
        description="Alt text, file size and usage for every image in the media library. Editing here updates the media item; files and their relationships are never changed."
      />
      <div className="mb-4 flex flex-wrap items-center gap-2.5">
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search file names or alt text" aria-label="Search images" className={`${selectCls} w-60`} />
        <select value={flag} onChange={(e) => setFlag(e.target.value)} className={selectCls} aria-label="Filter images">
          <option value="needs_work">Needs attention</option>
          <option value="">All images</option>
          <option value="public">Used on public pages</option>
          {Object.entries(FLAGS).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}
        </select>
        <span className="ml-auto text-xs text-ink-3">{rows.length} images</span>
      </div>
      {q.isLoading ? (
        <Spinner />
      ) : q.isError ? (
        <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : rows.length === 0 ? (
        <SeoEmpty title={flag === 'needs_work' ? 'No images need attention' : 'No images match'} />
      ) : (
        <ul className="space-y-3">
          {rows.map((img) => <ImageCard key={img.id} img={img} />)}
        </ul>
      )}
      <ul className="mt-5 list-disc space-y-1 pl-4 text-xs text-ink-3">
        {(q.data?.notes ?? []).map((n) => <li key={n}>{n}</li>)}
        <li>Good alt text describes the image’s content or purpose in context; it is not a place for keywords.</li>
      </ul>
    </>
  )
}
