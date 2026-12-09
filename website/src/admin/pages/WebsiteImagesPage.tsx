/**
 * Admin → Website images: every fixed picture of the public site (logos, hero
 * illustrations and backgrounds, default covers…) in one list, grouped by page.
 *
 * Each card shows what visitors currently see — the chosen picture or the built-in
 * default — inside a frame of the same shape as on the site, with the fit and focal
 * point applied, so the preview is how it will look. Nothing changes on the site
 * until "Save" is pressed; "Restore default" brings back the original picture and
 * the original fitting. Brand pictures are stored in the site settings, everything
 * else (and every fit/position choice) as image slots (/admin/image-slots/).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState, type MouseEvent } from 'react'
import { useSearchParams } from 'react-router-dom'

import { ServiceVisual, type VisualType } from '../../components/site/ServiceVisual'
import { Button } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { Modal } from '../../components/ui/Modal'
import { ErrorState, Spinner } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { api } from '../../lib/api'
import { IMAGE_SLOTS, SLOT_AREAS, fitStyle, type SlotArea, type SlotDef, type SlotFit, type SlotKey } from '../../lib/imageSlots'
import type { Media } from '../../lib/types'
import { can, useAuth } from '../auth'
import { inputCls } from '../fields'
import { Card, PageHeader, errorMessage } from '../ui'
import { MediaLibrary } from './MediaLibraryPage'

interface SlotRow {
  image: Media | null
  mobile_image: Media | null
  fit?: '' | SlotFit
  position?: string
}
type SlotMap = Record<string, SlotRow>
type Settings = Record<string, unknown>

const ENTRIES = Object.entries(IMAGE_SLOTS) as [SlotKey, SlotDef][]

const FIT_LABEL: Record<SlotFit, string> = {
  cover: 'Fill the frame (may crop the edges)',
  contain: 'Show the whole picture',
  natural: 'Natural size (never enlarged)',
}
const POSITIONS: { value: string; label: string }[] = [
  { value: 'center', label: 'Centre' },
  { value: 'top', label: 'Top' },
  { value: 'bottom', label: 'Bottom' },
  { value: 'left', label: 'Left' },
  { value: 'right', label: 'Right' },
]
const positionLabel = (p: string) => POSITIONS.find((x) => x.value === p)?.label ?? `Focal point ${p}`

function shapeLabel(ratio?: number) {
  if (!ratio) return 'Flexible'
  if (Math.abs(ratio - 1) < 0.05) return 'Square'
  if (ratio > 3) return 'Very wide (logo)'
  const known: [number, string][] = [[16 / 9, '16:9'], [16 / 10, '16:10'], [16 / 11, '16:11'], [4 / 3, '4:3'], [3 / 2, '3:2']]
  const hit = known.find(([r]) => Math.abs(r - ratio) < 0.04)
  return `${ratio > 1 ? 'Landscape' : 'Portrait'} ${hit ? hit[1] : ratio.toFixed(2)}`
}

/** Warning when the chosen picture's shape is far from the frame's. */
function shapeWarning(img: Media | null, def: SlotDef, fit: SlotFit) {
  if (!img?.width || !img?.height || !def.ratio) return null
  const r = img.width / img.height
  const diff = r / def.ratio
  if (diff > 0.8 && diff < 1.25) return null
  const wider = diff >= 1.25
  if (fit === 'cover') return `This picture is ${wider ? 'wider' : 'taller'} than the frame, so its ${wider ? 'left and right' : 'top and bottom'} edges will be cut off. Check the preview, move the focal point, or choose “Show the whole picture”.`
  return `This picture is ${wider ? 'wider' : 'taller'} than the frame, so there will be empty space ${wider ? 'above and below' : 'at the sides'}. Check the preview.`
}

/** What the slot shows when nothing is chosen, drawn with the site's own artwork where possible. */
function BuiltInPreview({ slotKey, def }: { slotKey: SlotKey; def: SlotDef }) {
  if (def.builtInSrc) return <img src={def.builtInSrc} alt="" className="h-full w-full object-contain p-3" />
  if (slotKey.startsWith('services.visual.')) {
    return (
      <div className="origin-top-left scale-[0.5]" style={{ width: '200%', height: '200%' }}>
        <ServiceVisual type={slotKey.split('.').pop() as VisualType} />
      </div>
    )
  }
  if (slotKey.endsWith('.background')) return <div className="h-full w-full bg-[radial-gradient(ellipse_at_50%_0%,rgba(0,196,255,0.25),rgba(155,227,223,0.18)_45%,#F8FAFC_75%)]" />
  return <div className="flex h-full w-full items-center justify-center p-4 text-center text-xs text-ink-3">{def.builtIn}</div>
}

/** The picture in a frame of the slot's shape. Click to set the focal point. */
function FramePreview({ img, def, fit, position, onFocal, children }: { img: Media | null; def: SlotDef; fit: SlotFit; position: string; onFocal?: (p: string) => void; children?: React.ReactNode }) {
  const pick = (e: MouseEvent<HTMLDivElement>) => {
    if (!onFocal || !img) return
    const r = e.currentTarget.getBoundingClientRect()
    const x = Math.round(((e.clientX - r.left) / r.width) * 100)
    const y = Math.round(((e.clientY - r.top) / r.height) * 100)
    onFocal(`${Math.min(100, Math.max(0, x))}% ${Math.min(100, Math.max(0, y))}%`)
  }
  const focal = /^(\d+)% (\d+)%$/.exec(position)
  return (
    <div
      className={`relative w-full overflow-hidden rounded-lg border border-line bg-[repeating-conic-gradient(#F1F5F9_0%_25%,#fff_0%_50%)] bg-[length:16px_16px] ${img && onFocal ? 'cursor-crosshair' : ''}`}
      // The real frame shape, at most 240 px tall, so the preview crops exactly like the site.
      style={{ aspectRatio: String(def.ratio ?? 1.6), width: `min(100%, ${Math.round(240 * (def.ratio ?? 1.6))}px)`, marginInline: 'auto' }}
      onClick={pick}
      title={img && onFocal ? 'Click the most important part of the picture to keep it in view' : undefined}
    >
      <div className="absolute inset-0">
        {img ? <img src={img.url} alt={img.alt_text} className="block h-full w-full" style={fitStyle(fit, position)} /> : children}
      </div>
      {img && focal && (
        <span className="pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-accent/70 shadow" style={{ left: `${focal[1]}%`, top: `${focal[2]}%` }} aria-hidden="true" />
      )}
    </div>
  )
}

function SlotCard({
  slotKey,
  def,
  value,
  canEdit,
  onSave,
  saving,
  highlight,
}: {
  slotKey: SlotKey
  def: SlotDef
  value: SlotRow
  canEdit: boolean
  onSave: (v: SlotRow) => void
  saving: boolean
  highlight: boolean
}) {
  const [image, setImage] = useState(value.image)
  const [mobile, setMobile] = useState(value.mobile_image)
  const [fit, setFit] = useState<'' | SlotFit>(value.fit ?? '')
  const [position, setPosition] = useState(value.position ?? '')
  const [picking, setPicking] = useState<null | 'image' | 'mobile'>(null)
  const reset = () => {
    setImage(value.image)
    setMobile(value.mobile_image)
    setFit(value.fit ?? '')
    setPosition(value.position ?? '')
  }
  useEffect(reset, [value.image, value.mobile_image, value.fit, value.position]) // eslint-disable-line react-hooks/exhaustive-deps
  const effFit = (fit || def.fit) as SlotFit
  const effPos = position || def.position || 'center'
  const dirty = (image?.id ?? null) !== (value.image?.id ?? null) || (mobile?.id ?? null) !== (value.mobile_image?.id ?? null) || fit !== (value.fit ?? '') || position !== (value.position ?? '')
  const custom = !!(value.image || value.mobile_image)
  const warning = shapeWarning(image, def, effFit)
  const isFocal = /%/.test(effPos)

  return (
    <li id={`slot-${slotKey}`} className={`rounded-xl border bg-paper p-5 ${highlight ? 'border-accent ring-2 ring-cyan/30' : 'border-line'}`}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-medium">{def.label}</h3>
          <p className="mt-0.5 text-xs text-ink-2">
            <span className="font-medium text-ink">{def.area}</span> · {def.where}
          </p>
        </div>
        <span className={`shrink-0 rounded px-1.5 py-0.5 text-[0.6875rem] font-medium ${custom ? 'bg-accent-soft text-accent' : 'bg-mist text-ink-2'}`}>{custom ? 'Your image' : 'Original design'}</span>
      </div>

      <FramePreview img={image} def={def} fit={effFit} position={effPos} onFocal={canEdit && effFit !== 'natural' ? setPosition : undefined}>
        <div className="pointer-events-none h-full w-full">
          <BuiltInPreview slotKey={slotKey} def={def} />
        </div>
      </FramePreview>
      {!image && <p className="mt-2 text-xs text-ink-2">Showing the original design: {def.builtIn}</p>}
      {warning && (
        <p className="mt-2 flex gap-2 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning" role="status">
          <Icon name="info" size={14} className="mt-0.5 shrink-0" />
          {warning}
        </p>
      )}

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
        <dt className="text-ink-3">Recommended</dt>
        <dd className="text-ink-2">{def.size}</dd>
        <dt className="text-ink-3">Frame shape</dt>
        <dd className="text-ink-2">{shapeLabel(def.ratio)}</dd>
        <dt className="text-ink-3">Fit</dt>
        <dd className="text-ink-2">
          {FIT_LABEL[effFit]}
          {!fit && ' (design default)'}
        </dd>
        <dt className="text-ink-3">Position</dt>
        <dd className="text-ink-2">
          {positionLabel(effPos)}
          {!position && ' (design default)'}
        </dd>
      </dl>

      {canEdit && (
        <div className="mt-4 space-y-4 border-t border-line pt-4">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => setPicking('image')}>
              {image ? 'Change image' : 'Choose image'}
            </Button>
            {(custom || image || fit || position) && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setImage(null)
                  setMobile(null)
                  setFit('')
                  setPosition('')
                }}
              >
                Restore default
              </Button>
            )}
          </div>
          {image && (
            <div className="grid gap-3">
              <label className="text-xs font-medium">
                Fit
                <select className={`${inputCls} mt-1`} value={fit} onChange={(e) => setFit(e.target.value as '' | SlotFit)}>
                  <option value="">Design default — {FIT_LABEL[def.fit].toLowerCase()}</option>
                  {(Object.keys(FIT_LABEL) as SlotFit[]).map((f) => (
                    <option key={f} value={f}>
                      {FIT_LABEL[f]}
                    </option>
                  ))}
                </select>
              </label>
              <div className="text-xs font-medium">
                Position
                <div className="mt-1 flex flex-wrap gap-1" role="group" aria-label="Image position">
                  {POSITIONS.map((p) => (
                    <button
                      key={p.value}
                      type="button"
                      aria-pressed={effPos === p.value}
                      onClick={() => setPosition(p.value === (def.position || 'center') ? '' : p.value)}
                      className={`rounded-full border px-2.5 py-1 text-[0.6875rem] ${effPos === p.value ? 'border-accent bg-accent-soft text-accent' : 'border-line hover:border-ink/30'}`}
                    >
                      {p.label}
                    </button>
                  ))}
                  {isFocal && <span className="rounded-full border border-accent bg-accent-soft px-2.5 py-1 text-[0.6875rem] text-accent">Custom</span>}
                </div>
                <p className="mt-1 font-normal text-ink-3">Or click the preview to set a custom focal point.</p>
              </div>
            </div>
          )}
          {def.mobile && image && (
            <div className="rounded-lg border border-line px-4 py-3">
              <p className="text-xs font-medium">Phone version (optional)</p>
              <p className="mt-0.5 mb-2 text-xs text-ink-2">Shown on screens narrower than 640 px instead of the picture above.</p>
              <div className="flex items-center gap-3">
                {mobile && <img src={mobile.url} alt={mobile.alt_text} className="h-14 w-20 rounded border border-line object-cover" />}
                <Button size="sm" variant="secondary" onClick={() => setPicking('mobile')}>
                  {mobile ? 'Change' : 'Add phone version'}
                </Button>
                {mobile && (
                  <button type="button" className="text-xs font-medium text-danger hover:underline" onClick={() => setMobile(null)}>
                    Remove
                  </button>
                )}
              </div>
            </div>
          )}
          {dirty && (
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="secondary" onClick={reset}>
                Cancel
              </Button>
              <Button size="sm" loading={saving} onClick={() => onSave({ image, mobile_image: def.mobile && image ? mobile : null, fit: image ? fit : '', position: image ? position : '' })}>
                {image ? 'Save' : 'Restore default'}
              </Button>
            </div>
          )}
        </div>
      )}
      <Modal open={!!picking} onClose={() => setPicking(null)} title={`Choose an image — ${def.label}`} description={`${def.where} Recommended: ${def.size} Nothing changes on the site until you save.`} size="xl">
        <MediaLibrary
          picker
          category={def.category}
          onPick={(m) => {
            if (picking === 'mobile') setMobile(m)
            else setImage(m)
            setPicking(null)
          }}
        />
      </Modal>
    </li>
  )
}

/** Image slots for some areas (used by this page and inside the page editor). */
export function ImageSlotList({ areas, compact = false }: { areas: readonly SlotArea[]; compact?: boolean }) {
  const { user } = useAuth()
  const qc = useQueryClient()
  const toast = useToast()
  const [params] = useSearchParams()
  const focus = params.get('slot')
  const canSlots = can(user, 'pages.publish')
  const canSettings = can(user, 'site_settings.manage_settings')
  const entries = ENTRIES.filter(([, d]) => areas.includes(d.area))
  const needsSettings = entries.some(([, d]) => d.setting)

  const slots = useQuery({ queryKey: ['admin', 'image-slots'], queryFn: () => api.get<{ slots: SlotMap }>('/admin/image-slots/') })
  const settings = useQuery({ queryKey: ['admin', 'settings'], queryFn: () => api.get<Settings>('/admin/settings/'), enabled: needsSettings, retry: false })

  const save = useMutation({
    mutationFn: async ({ key, v }: { key: SlotKey; v: SlotRow }) => {
      const def: SlotDef = IMAGE_SLOTS[key]
      if (def.setting) {
        // The picture lives in the site settings; its fit and position in the slot row.
        await api.patch('/admin/settings/', { [def.setting]: v.image?.id ?? null })
        return api.put('/admin/image-slots/', { key, image: null, mobile_image: null, fit: v.fit ?? '', position: v.position ?? '' })
      }
      return api.put('/admin/image-slots/', { key, image: v.image?.id ?? null, mobile_image: v.mobile_image?.id ?? null, fit: v.fit ?? '', position: v.position ?? '' })
    },
    onSuccess: (_d, { v }) => {
      qc.invalidateQueries({ queryKey: ['admin', 'image-slots'] })
      qc.invalidateQueries({ queryKey: ['admin', 'settings'] })
      qc.invalidateQueries({ queryKey: ['site-settings'] })
      qc.invalidateQueries({ queryKey: ['admin', 'media'] })
      toast.success(v.image || v.mobile_image ? 'Image saved' : 'Original design restored', 'The change is live on the site.')
    },
    onError: (e) => toast.error('Could not save image', errorMessage(e)),
  })

  useEffect(() => {
    if (focus && slots.data) document.getElementById(`slot-${focus}`)?.scrollIntoView({ block: 'center' })
  }, [focus, slots.data])

  const groups = useMemo(() => SLOT_AREAS.filter((a) => areas.includes(a)).map((a) => ({ area: a, rows: entries.filter(([, d]) => d.area === a) })).filter((g) => g.rows.length), [areas, entries])

  if (slots.isLoading) return <Spinner />
  if (slots.isError) return <ErrorState body={errorMessage(slots.error)} onRetry={() => slots.refetch()} />

  const valueFor = (key: SlotKey, def: SlotDef): SlotRow => {
    const row = slots.data?.slots[key]
    if (def.setting) return { image: (settings.data?.[def.setting] as Media | null) ?? null, mobile_image: null, fit: row?.fit ?? '', position: row?.position ?? '' }
    return row ?? { image: null, mobile_image: null, fit: '', position: '' }
  }

  return (
    <div className="space-y-7">
      {groups.map(({ area, rows }) => {
        const body = (
          <ul className="grid gap-4 xl:grid-cols-2">
            {rows.map(([key, def]) => (
              <SlotCard
                key={key}
                slotKey={key}
                def={def}
                value={valueFor(key, def)}
                canEdit={def.setting ? canSettings && canSlots && !settings.isError : canSlots}
                saving={save.isPending && save.variables?.key === key}
                onSave={(v) => save.mutate({ key, v })}
                highlight={focus === key}
              />
            ))}
          </ul>
        )
        return compact ? (
          <div key={area}>{body}</div>
        ) : (
          <Card key={area} className="p-6 md:p-8">
            <h2 className="mb-5 text-sm font-semibold tracking-wide text-ink-2 uppercase">{area}</h2>
            {area === 'Brand' && !canSettings && <p className="mb-4 text-xs text-ink-2">Only administrators can change brand images.</p>}
            {body}
          </Card>
        )
      })}
    </div>
  )
}

export default function WebsiteImagesPage() {
  const { user } = useAuth()
  const [area, setArea] = useState<SlotArea | ''>('')
  return (
    <>
      <PageHeader
        title="Website images"
        description="Logos, page illustrations, backgrounds and default pictures, grouped by page. Each preview shows the picture in the same frame shape as on the website. Choose “Change image” to use your own picture, adjust how it fits, or “Restore default” to bring back the original design."
      />
      {!can(user, 'pages.publish') && <p className="mb-6 rounded-lg border border-line bg-mist px-5 py-3.5 text-sm text-ink-2">Image changes go live immediately, so only users who can publish pages can change them.</p>}
      <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Filter by page">
        {(['', ...SLOT_AREAS] as const).map((a) => (
          <button
            key={a || 'all'}
            type="button"
            onClick={() => setArea(a)}
            aria-pressed={area === a}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-medium ${area === a ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-paper text-ink-2 hover:border-ink/30'}`}
          >
            {a || 'All pages'}
          </button>
        ))}
      </div>
      <ImageSlotList areas={area ? [area] : SLOT_AREAS} />
    </>
  )
}
