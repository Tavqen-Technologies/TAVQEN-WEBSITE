/**
 * Small, dependency-free charts for the CRM overview. Every value comes from the
 * API (no estimates). Each chart has a hover tooltip and a table view, marks are
 * thin with 4px rounded data-ends, and text always uses text tokens (never the
 * series colour). Light theme only, like the rest of the CMS.
 *
 * Colours: single-series charts use Ocean (#1261A0). Won vs lost uses Ocean +
 * orange (#eb6834), validated for colour-vision deficiency (worst ΔE 22.1) and
 * ≥3:1 contrast on white; a legend and direct totals carry identity too.
 */
import { useId, useState, type ReactNode } from 'react'

export const SERIES = { primary: '#1261A0', secondary: '#eb6834' }

export function ChartCard({ title, subtitle, children, table, legend }: { title: string; subtitle?: string; children: ReactNode; table: ReactNode; legend?: ReactNode }) {
  const [showTable, setShowTable] = useState(false)
  const id = useId()
  return (
    <section className="rounded-xl border border-line bg-paper p-5" aria-labelledby={id}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={id} className="text-sm font-semibold text-ink">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-ink-3">{subtitle}</p>}
        </div>
        <button type="button" onClick={() => setShowTable((v) => !v)} className="text-xs font-medium text-accent hover:underline" aria-pressed={showTable}>
          {showTable ? 'Show chart' : 'Show table'}
        </button>
      </div>
      {legend && !showTable && <div className="mb-3">{legend}</div>}
      {showTable ? <div className="overflow-x-auto">{table}</div> : children}
    </section>
  )
}

function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <table className="w-full text-left text-sm">
      <thead className="text-xs text-ink-2">
        <tr>{head.map((h, i) => <th key={h} className={`py-1.5 font-medium ${i ? 'text-right' : ''}`}>{h}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={String(r[0])} className="border-t border-line">
            {r.map((c, i) => <td key={i} className={`py-1.5 ${i ? 'text-right tabular-nums' : ''}`}>{c}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/* ---------------------------------------------------------------- Bar list */

export function BarList({ title, subtitle, rows, emptyText = 'No data yet.' }: { title: string; subtitle?: string; rows: { key: string; label: string; value: number }[]; emptyText?: string }) {
  const max = Math.max(0, ...rows.map((r) => r.value))
  const total = rows.reduce((s, r) => s + r.value, 0)
  const [hover, setHover] = useState<string | null>(null)
  return (
    <ChartCard title={title} subtitle={subtitle} table={<DataTable head={['Category', 'Leads', 'Share']} rows={rows.map((r) => [r.label, r.value, total ? `${Math.round((r.value / total) * 100)}%` : '0%'])} />}>
      {total === 0 ? (
        <p className="py-8 text-center text-sm text-ink-2">{emptyText}</p>
      ) : (
        <ul className="space-y-2.5" role="list">
          {rows.map((r) => {
            const pct = max ? (r.value / max) * 100 : 0
            const share = total ? Math.round((r.value / total) * 100) : 0
            return (
              <li
                key={r.key}
                className="relative grid grid-cols-[minmax(7rem,10rem)_1fr] items-center gap-3 text-xs"
                onMouseEnter={() => setHover(r.key)}
                onMouseLeave={() => setHover(null)}
                tabIndex={0}
                onFocus={() => setHover(r.key)}
                onBlur={() => setHover(null)}
                aria-label={`${r.label}: ${r.value} (${share}%)`}
              >
                <span className="truncate text-ink-2">{r.label}</span>
                <span className="flex items-center gap-2">
                  <span className="h-3.5 rounded-r-[4px]" style={{ width: `max(${r.value ? 2 : 0}px, ${pct * 0.85}%)`, background: SERIES.primary, opacity: hover && hover !== r.key ? 0.45 : 1 }} />
                  <span className="tabular-nums text-ink">{r.value}</span>
                </span>
                {hover === r.key && (
                  <span role="tooltip" className="pointer-events-none absolute -top-8 left-40 z-10 rounded-md border border-line bg-paper px-2.5 py-1 text-xs whitespace-nowrap text-ink shadow-sm">
                    {r.label}: <strong className="tabular-nums">{r.value}</strong> · {share}% of leads
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </ChartCard>
  )
}

/* ------------------------------------------------------------- Column chart */

export function periodLabel(iso: string, unit: string, long = false) {
  const d = new Date(`${iso}T00:00:00`)
  if (unit === 'month') return d.toLocaleDateString(undefined, { month: 'short', year: long ? 'numeric' : '2-digit' })
  const day = d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
  return unit === 'week' && long ? `Week of ${day}` : day
}

function niceMax(v: number) {
  if (v <= 4) return Math.max(1, Math.ceil(v))
  const p = 10 ** Math.floor(Math.log10(v))
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p
  return 10 * p
}

/** Column path with a 4px rounded top and a square base. */
function colPath(x: number, w: number, base: number, h: number) {
  if (h <= 0) return ''
  const r = Math.min(4, h, w / 2)
  const y = base - h
  return `M${x},${base}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${base}Z`
}

interface Series {
  key: string
  label: string
  color: string
  values: number[]
}

export function Columns({ title, subtitle, periods, unit, series }: { title: string; subtitle?: string; periods: string[]; unit: string; series: Series[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 640
  const H = 200
  const pad = { l: 34, r: 8, t: 10, b: 26 }
  const plotW = W - pad.l - pad.r
  const plotH = H - pad.t - pad.b
  const max = niceMax(Math.max(0, ...series.flatMap((s) => s.values)))
  const band = plotW / Math.max(1, periods.length)
  const gap = 2
  const colW = Math.max(2, Math.min(24, (band * 0.7 - gap * (series.length - 1)) / series.length))
  const groupW = colW * series.length + gap * (series.length - 1)
  const base = pad.t + plotH
  const ticks = max >= 2 ? [0, max / 2, max] : [0, max]
  const totals = series.map((s) => s.values.reduce((a, b) => a + b, 0))
  const xLabels = new Set([0, Math.floor((periods.length - 1) / 2), periods.length - 1])
  const multi = series.length > 1

  const legend = multi ? (
    <ul className="flex flex-wrap gap-4 text-xs text-ink-2" aria-label="Legend">
      {series.map((s, i) => (
        <li key={s.key} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: s.color }} aria-hidden="true" />
          {s.label} <span className="font-semibold tabular-nums text-ink">{totals[i]}</span>
        </li>
      ))}
    </ul>
  ) : undefined

  return (
    <ChartCard
      title={title}
      subtitle={subtitle}
      legend={legend}
      table={<DataTable head={['Period', ...series.map((s) => s.label)]} rows={periods.map((p, i) => [periodLabel(p, unit, true), ...series.map((s) => s.values[i])])} />}
    >
      {totals.every((t) => t === 0) ? (
        <p className="py-8 text-center text-sm text-ink-2">Nothing recorded in this period.</p>
      ) : (
        <div className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${title}. ${series.map((s, i) => `${s.label}: ${totals[i]} in total`).join('. ')}. Use “Show table” for every value.`}>
            {ticks.map((t) => {
              const y = base - (t / max) * plotH
              return (
                <g key={t}>
                  <line x1={pad.l} x2={W - pad.r} y1={y} y2={y} stroke="#E5EDF2" strokeWidth={1} />
                  <text x={pad.l - 6} y={y + 3.5} textAnchor="end" fontSize={10} fill="#66757F">{Number.isInteger(t) ? t : t.toFixed(1)}</text>
                </g>
              )
            })}
            {periods.map((p, i) => {
              const gx = pad.l + band * i + (band - groupW) / 2
              return (
                <g key={p} opacity={hover !== null && hover !== i ? 0.45 : 1}>
                  {series.map((s, si) => (
                    <path key={s.key} d={colPath(gx + si * (colW + gap), colW, base, (s.values[i] / max) * plotH)} fill={s.color} />
                  ))}
                  {xLabels.has(i) && (
                    <text x={pad.l + band * i + band / 2} y={H - 8} textAnchor="middle" fontSize={10} fill="#66757F">{periodLabel(p, unit)}</text>
                  )}
                  <rect
                    x={pad.l + band * i}
                    y={pad.t}
                    width={band}
                    height={plotH}
                    fill="transparent"
                    onMouseEnter={() => setHover(i)}
                    onMouseLeave={() => setHover(null)}
                  />
                </g>
              )
            })}
          </svg>
          {hover !== null && (
            <div
              role="tooltip"
              className="pointer-events-none absolute top-0 z-10 rounded-md border border-line bg-paper px-2.5 py-1.5 text-xs text-ink shadow-sm"
              style={{ left: `clamp(0px, calc(${((pad.l + band * hover + band / 2) / W) * 100}% - 60px), calc(100% - 140px))` }}
            >
              <p className="font-medium">{periodLabel(periods[hover], unit, true)}</p>
              {series.map((s) => (
                <p key={s.key} className="flex items-center gap-1.5 text-ink-2">
                  {multi && <span className="size-2 rounded-sm" style={{ background: s.color }} aria-hidden="true" />}
                  {s.label}: <strong className="tabular-nums text-ink">{s.values[hover]}</strong>
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </ChartCard>
  )
}
