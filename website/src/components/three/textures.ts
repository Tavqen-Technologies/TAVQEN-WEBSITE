import { useEffect, useMemo } from 'react'
import * as THREE from 'three'

/**
 * Procedural interface artwork for screens and panels, drawn once into a
 * canvas (no image downloads). Abstract and text-free: bars stand in for copy,
 * so no real product UI or data is implied. Brand palette only.
 */
const C = {
  bg: '#ffffff',
  mist: '#f4f8fa',
  ice: '#eaf4f8',
  line: '#e5edf2',
  lineStrong: '#d4e0e8',
  ocean: '#1261a0',
  oceanSoft: '#7fb0d9',
  cyan: '#00cfe8',
  cyanSoft: '#bfeff6',
  cyanDeep: '#00a9c4',
  ink: '#17212b',
  ink2: '#52616d',
  ink3: '#9aa8b3',
}

type Ctx = CanvasRenderingContext2D

function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill?: string, stroke?: string, lw = 2) {
  const rad = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.arcTo(x + w, y, x + w, y + h, rad)
  ctx.arcTo(x + w, y + h, x, y + h, rad)
  ctx.arcTo(x, y + h, x, y, rad)
  ctx.arcTo(x, y, x + w, y, rad)
  ctx.closePath()
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill()
  }
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = lw
    ctx.stroke()
  }
}

/** A "line of text" placeholder. */
function bar(ctx: Ctx, x: number, y: number, w: number, h: number, color = C.lineStrong) {
  rr(ctx, x, y, w, h, h / 2, color)
}

function card(ctx: Ctx, x: number, y: number, w: number, h: number, r = 14) {
  ctx.save()
  ctx.shadowColor = 'rgba(18,97,160,0.10)'
  ctx.shadowBlur = 18
  ctx.shadowOffsetY = 6
  rr(ctx, x, y, w, h, r, C.bg)
  ctx.restore()
  rr(ctx, x, y, w, h, r, undefined, C.line, 1.5)
}

/** Smooth area chart. */
function areaChart(ctx: Ctx, x: number, y: number, w: number, h: number, values: number[], stroke = C.ocean, fillTop = 'rgba(18,97,160,0.18)') {
  const pts = values.map((v, i) => [x + (i / (values.length - 1)) * w, y + h - v * h] as const)
  const path = () => {
    ctx.moveTo(pts[0][0], pts[0][1])
    for (let i = 1; i < pts.length; i++) {
      const [px, py] = pts[i - 1]
      const [cx, cy] = pts[i]
      const mx = (px + cx) / 2
      ctx.bezierCurveTo(mx, py, mx, cy, cx, cy)
    }
  }
  const g = ctx.createLinearGradient(0, y, 0, y + h)
  g.addColorStop(0, fillTop)
  g.addColorStop(1, 'rgba(18,97,160,0)')
  ctx.beginPath()
  path()
  ctx.lineTo(x + w, y + h)
  ctx.lineTo(x, y + h)
  ctx.closePath()
  ctx.fillStyle = g
  ctx.fill()
  ctx.beginPath()
  path()
  ctx.strokeStyle = stroke
  ctx.lineWidth = Math.max(2, w / 160)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.stroke()
  const [lx, ly] = pts[pts.length - 1]
  ctx.beginPath()
  ctx.arc(lx, ly, Math.max(4, w / 70), 0, Math.PI * 2)
  ctx.fillStyle = C.bg
  ctx.fill()
  ctx.lineWidth = Math.max(2, w / 180)
  ctx.strokeStyle = C.cyan
  ctx.stroke()
}

function bars(ctx: Ctx, x: number, y: number, w: number, h: number, values: number[], accentIndex = -1) {
  const gap = w / values.length
  const bw = gap * 0.56
  values.forEach((v, i) => {
    const bh = v * h
    rr(ctx, x + i * gap + (gap - bw) / 2, y + h - bh, bw, bh, Math.min(6, bw / 2), i === accentIndex ? C.cyan : i % 2 ? C.oceanSoft : C.ocean)
  })
}

function donut(ctx: Ctx, cx: number, cy: number, r: number, parts: [number, string][]) {
  let a = -Math.PI / 2
  ctx.lineWidth = r * 0.32
  ctx.lineCap = 'butt'
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.strokeStyle = C.ice
  ctx.stroke()
  for (const [v, color] of parts) {
    ctx.beginPath()
    ctx.arc(cx, cy, r, a + 0.04, a + v * Math.PI * 2 - 0.04)
    ctx.strokeStyle = color
    ctx.stroke()
    a += v * Math.PI * 2
  }
}

function avatar(ctx: Ctx, cx: number, cy: number, r: number, color: string) {
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fillStyle = color
  ctx.fill()
}

/* ------------------------------------------------------------------ */

export function drawDashboard(ctx: Ctx, W: number, H: number) {
  ctx.fillStyle = C.mist
  ctx.fillRect(0, 0, W, H)
  const s = W / 1280
  // Sidebar
  ctx.fillStyle = C.bg
  ctx.fillRect(0, 0, 220 * s, H)
  ctx.fillStyle = C.line
  ctx.fillRect(220 * s, 0, 1.5 * s, H)
  rr(ctx, 28 * s, 30 * s, 34 * s, 34 * s, 9 * s, C.ocean)
  rr(ctx, 40 * s, 40 * s, 10 * s, 14 * s, 2 * s, C.cyan)
  bar(ctx, 74 * s, 40 * s, 90 * s, 12 * s, C.ink3)
  for (let i = 0; i < 7; i++) {
    const y = (110 + i * 50) * s
    if (i === 1) rr(ctx, 16 * s, y - 14 * s, 188 * s, 40 * s, 10 * s, C.ice)
    rr(ctx, 30 * s, y - 2 * s, 16 * s, 16 * s, 4 * s, i === 1 ? C.ocean : C.lineStrong)
    bar(ctx, 58 * s, y + 1 * s, (i === 1 ? 104 : 70 + ((i * 23) % 50)) * s, 10 * s, i === 1 ? C.ocean : C.lineStrong)
  }
  // Top bar
  bar(ctx, 252 * s, 34 * s, 220 * s, 18 * s, C.ink)
  bar(ctx, 252 * s, 62 * s, 320 * s, 10 * s, C.ink3)
  rr(ctx, W - 300 * s, 30 * s, 180 * s, 38 * s, 10 * s, C.bg, C.line, 1.5 * s)
  rr(ctx, W - 104 * s, 30 * s, 72 * s, 38 * s, 10 * s, C.ocean)
  // KPI cards
  const kx = 252 * s
  const kw = (W - kx - 32 * s - 3 * 20 * s) / 4
  for (let i = 0; i < 4; i++) {
    const x = kx + i * (kw + 20 * s)
    card(ctx, x, 100 * s, kw, 118 * s, 14 * s)
    bar(ctx, x + 20 * s, 122 * s, kw * 0.42, 9 * s, C.ink3)
    bar(ctx, x + 20 * s, 148 * s, kw * 0.55, 22 * s, C.ink)
    rr(ctx, x + 20 * s, 186 * s, 46 * s, 14 * s, 7 * s, i === 2 ? C.cyanSoft : C.ice)
    bar(ctx, x + 74 * s, 189 * s, kw * 0.3, 8 * s)
  }
  // Main chart
  const cy = 240 * s
  const cw = (W - kx - 32 * s) * 0.64
  const ch = H - cy - 32 * s
  card(ctx, kx, cy, cw, ch, 16 * s)
  bar(ctx, kx + 24 * s, cy + 24 * s, 160 * s, 14 * s, C.ink)
  bar(ctx, kx + 24 * s, cy + 48 * s, 240 * s, 9 * s, C.ink3)
  ctx.strokeStyle = C.line
  ctx.lineWidth = 1.5 * s
  for (let i = 0; i < 4; i++) {
    const y = cy + 90 * s + i * ((ch - 130 * s) / 3)
    ctx.beginPath()
    ctx.moveTo(kx + 24 * s, y)
    ctx.lineTo(kx + cw - 24 * s, y)
    ctx.stroke()
  }
  areaChart(ctx, kx + 24 * s, cy + 90 * s, cw - 48 * s, ch - 130 * s, [0.28, 0.4, 0.34, 0.52, 0.47, 0.62, 0.58, 0.74, 0.69, 0.86])
  // Side panel
  const sx = kx + cw + 20 * s
  const sw = W - sx - 32 * s
  card(ctx, sx, cy, sw, ch, 16 * s)
  bar(ctx, sx + 22 * s, cy + 24 * s, sw * 0.5, 14 * s, C.ink)
  donut(ctx, sx + sw / 2, cy + 150 * s, 62 * s, [
    [0.46, C.ocean],
    [0.28, C.cyan],
    [0.16, C.oceanSoft],
  ])
  for (let i = 0; i < 3; i++) {
    const y = cy + 250 * s + i * 34 * s
    avatar(ctx, sx + 30 * s, y + 6 * s, 6 * s, [C.ocean, C.cyan, C.oceanSoft][i])
    bar(ctx, sx + 46 * s, y, sw * 0.42, 10 * s)
    bar(ctx, sx + sw - 70 * s, y, 44 * s, 10 * s, C.ink3)
  }
}

export function drawTabletUI(ctx: Ctx, W: number, H: number) {
  const s = W / 768
  ctx.fillStyle = C.mist
  ctx.fillRect(0, 0, W, H)
  // Header
  bar(ctx, 40 * s, 48 * s, 220 * s, 22 * s, C.ink)
  bar(ctx, 40 * s, 82 * s, 300 * s, 12 * s, C.ink3)
  avatar(ctx, W - 64 * s, 64 * s, 22 * s, C.ice)
  avatar(ctx, W - 64 * s, 64 * s, 12 * s, C.ocean)
  // Hero card (ocean)
  const g = ctx.createLinearGradient(0, 130 * s, W, 380 * s)
  g.addColorStop(0, C.ocean)
  g.addColorStop(1, '#2a86c8')
  rr(ctx, 40 * s, 128 * s, W - 80 * s, 250 * s, 22 * s, undefined)
  ctx.fillStyle = g
  ctx.fill()
  bar(ctx, 72 * s, 166 * s, 180 * s, 14 * s, 'rgba(255,255,255,0.65)')
  bar(ctx, 72 * s, 196 * s, 260 * s, 30 * s, '#ffffff')
  ctx.save()
  ctx.globalAlpha = 0.9
  areaChart(ctx, 72 * s, 250 * s, W - 144 * s, 100 * s, [0.2, 0.35, 0.3, 0.5, 0.42, 0.66, 0.6, 0.8], '#ffffff', 'rgba(255,255,255,0.28)')
  ctx.restore()
  // Tile grid
  const cols = 2
  const tw = (W - 80 * s - 24 * s) / cols
  for (let i = 0; i < 4; i++) {
    const x = 40 * s + (i % cols) * (tw + 24 * s)
    const y = 404 * s + Math.floor(i / cols) * 196 * s
    card(ctx, x, y, tw, 172 * s, 18 * s)
    rr(ctx, x + 22 * s, y + 22 * s, 44 * s, 44 * s, 12 * s, i === 1 ? C.cyanSoft : C.ice)
    rr(ctx, x + 36 * s, y + 36 * s, 16 * s, 16 * s, 4 * s, i === 1 ? C.cyan : C.ocean)
    bar(ctx, x + 22 * s, y + 88 * s, tw * 0.5, 12 * s, C.ink)
    bar(ctx, x + 22 * s, y + 112 * s, tw * 0.7, 9 * s, C.ink3)
    bar(ctx, x + 22 * s, y + 132 * s, tw * 0.4, 9 * s, C.ink3)
  }
  // List
  card(ctx, 40 * s, 804 * s, W - 80 * s, H - 844 * s, 18 * s)
  for (let i = 0; i < 3; i++) {
    const y = 834 * s + i * 52 * s
    avatar(ctx, 76 * s, y + 10 * s, 14 * s, [C.ice, C.cyanSoft, C.ice][i])
    bar(ctx, 104 * s, y + 2 * s, 220 * s, 11 * s, C.ink2)
    bar(ctx, 104 * s, y + 20 * s, 140 * s, 8 * s, C.ink3)
    rr(ctx, W - 150 * s, y, 74 * s, 22 * s, 11 * s, i === 0 ? C.cyanSoft : C.ice)
  }
}

export function drawPhoneUI(ctx: Ctx, W: number, H: number) {
  const s = W / 540
  ctx.fillStyle = C.bg
  ctx.fillRect(0, 0, W, H)
  // Status bar
  bar(ctx, 44 * s, 34 * s, 54 * s, 14 * s, C.ink)
  bar(ctx, W - 110 * s, 34 * s, 66 * s, 14 * s, C.ink)
  // Greeting
  bar(ctx, 40 * s, 120 * s, 150 * s, 14 * s, C.ink3)
  bar(ctx, 40 * s, 148 * s, 290 * s, 30 * s, C.ink)
  // Balance card
  const g = ctx.createLinearGradient(0, 210 * s, W, 450 * s)
  g.addColorStop(0, C.ocean)
  g.addColorStop(1, '#1f7fc4')
  rr(ctx, 32 * s, 210 * s, W - 64 * s, 230 * s, 28 * s)
  ctx.fillStyle = g
  ctx.fill()
  ctx.beginPath()
  ctx.arc(W - 70 * s, 250 * s, 120 * s, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(0,207,232,0.18)'
  ctx.fill()
  bar(ctx, 64 * s, 248 * s, 120 * s, 12 * s, 'rgba(255,255,255,0.6)')
  bar(ctx, 64 * s, 276 * s, 230 * s, 34 * s, '#ffffff')
  ctx.save()
  areaChart(ctx, 64 * s, 330 * s, W - 128 * s, 84 * s, [0.3, 0.42, 0.36, 0.6, 0.52, 0.78], '#ffffff', 'rgba(255,255,255,0.3)')
  ctx.restore()
  // Quick actions
  for (let i = 0; i < 4; i++) {
    const x = 40 * s + i * ((W - 80 * s) / 4) + 8 * s
    rr(ctx, x, 476 * s, 96 * s, 96 * s, 26 * s, i === 0 ? C.cyanSoft : C.ice)
    rr(ctx, x + 34 * s, 510 * s, 28 * s, 28 * s, 8 * s, i === 0 ? C.cyan : C.ocean)
  }
  // List
  bar(ctx, 40 * s, 620 * s, 160 * s, 16 * s, C.ink)
  for (let i = 0; i < 4; i++) {
    const y = 664 * s + i * 92 * s
    rr(ctx, 32 * s, y, W - 64 * s, 76 * s, 20 * s, C.mist)
    avatar(ctx, 76 * s, y + 38 * s, 20 * s, i % 2 ? C.cyanSoft : C.ice)
    bar(ctx, 110 * s, y + 24 * s, 180 * s, 12 * s, C.ink2)
    bar(ctx, 110 * s, y + 44 * s, 110 * s, 9 * s, C.ink3)
    bar(ctx, W - 130 * s, y + 30 * s, 70 * s, 14 * s, i === 0 ? C.ocean : C.ink3)
  }
  // Tab bar
  ctx.fillStyle = C.bg
  ctx.fillRect(0, H - 120 * s, W, 120 * s)
  ctx.fillStyle = C.line
  ctx.fillRect(0, H - 120 * s, W, 1.5 * s)
  for (let i = 0; i < 4; i++) {
    const x = (i + 0.5) * (W / 4)
    rr(ctx, x - 14 * s, H - 94 * s, 28 * s, 28 * s, 8 * s, i === 0 ? C.ocean : C.lineStrong)
  }
  bar(ctx, W / 2 - 70 * s, H - 26 * s, 140 * s, 8 * s, C.ink)
}

/** Floating interface card: KPI with sparkline. */
export function drawKpiCard(ctx: Ctx, W: number, H: number) {
  const s = W / 512
  ctx.clearRect(0, 0, W, H)
  rr(ctx, 4 * s, 4 * s, W - 8 * s, H - 8 * s, 34 * s, 'rgba(255,255,255,0.94)', 'rgba(18,97,160,0.12)', 2 * s)
  rr(ctx, 36 * s, 36 * s, 56 * s, 56 * s, 16 * s, C.ice)
  rr(ctx, 54 * s, 54 * s, 20 * s, 20 * s, 5 * s, C.ocean)
  bar(ctx, 110 * s, 44 * s, 150 * s, 13 * s, C.ink3)
  bar(ctx, 110 * s, 70 * s, 100 * s, 11 * s, C.lineStrong)
  bar(ctx, 36 * s, 128 * s, 210 * s, 40 * s, C.ink)
  rr(ctx, 262 * s, 134 * s, 86 * s, 28 * s, 14 * s, C.cyanSoft)
  areaChart(ctx, 36 * s, 196 * s, W - 72 * s, H - 236 * s, [0.25, 0.4, 0.32, 0.56, 0.5, 0.7, 0.64, 0.9])
}

/** Floating interface card: bar chart + legend. */
export function drawChartCard(ctx: Ctx, W: number, H: number) {
  const s = W / 512
  ctx.clearRect(0, 0, W, H)
  rr(ctx, 4 * s, 4 * s, W - 8 * s, H - 8 * s, 34 * s, 'rgba(255,255,255,0.94)', 'rgba(18,97,160,0.12)', 2 * s)
  bar(ctx, 36 * s, 40 * s, 180 * s, 16 * s, C.ink)
  bar(ctx, 36 * s, 68 * s, 120 * s, 10 * s, C.ink3)
  rr(ctx, W - 116 * s, 36 * s, 80 * s, 32 * s, 10 * s, C.ice)
  bars(ctx, 36 * s, 108 * s, W - 72 * s, H - 176 * s, [0.42, 0.66, 0.5, 0.82, 0.6, 0.94, 0.72], 5)
  for (let i = 0; i < 3; i++) {
    avatar(ctx, (44 + i * 120) * s, H - 42 * s, 7 * s, [C.ocean, C.oceanSoft, C.cyan][i])
    bar(ctx, (58 + i * 120) * s, H - 47 * s, 64 * s, 10 * s, C.lineStrong)
  }
}

/* ------------------------------------------------------------------ */
/* Developer and product artwork                                       */
/* ------------------------------------------------------------------ */

/** Window chrome: title bar with three dots and an optional tab strip. */
function windowChrome(ctx: Ctx, W: number, s: number, tabs = 0, bg = C.bg) {
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, 44 * s)
  ctx.fillStyle = C.line
  ctx.fillRect(0, 44 * s, W, 1.5 * s)
  ;[C.lineStrong, C.lineStrong, C.lineStrong].forEach((c, i) => avatar(ctx, (24 + i * 20) * s, 22 * s, 6 * s, c))
  for (let i = 0; i < tabs; i++) {
    const x = (100 + i * 150) * s
    if (i === 0) rr(ctx, x, 9 * s, 138 * s, 35 * s, 8 * s, C.mist)
    rr(ctx, x + 14 * s, 21 * s, 12 * s, 12 * s, 3 * s, i === 0 ? C.ocean : C.lineStrong)
    bar(ctx, x + 34 * s, 23 * s, (i === 0 ? 80 : 64) * s, 8 * s, i === 0 ? C.ink2 : C.ink3)
  }
}

/**
 * Indented "source code": coloured token runs stand in for characters, so the
 * editor reads as code at a glance without any real language or text.
 */
const CODE: [number, [string, number][]][] = [
  [0, [['k', 46], ['f', 90], ['p', 18], ['v', 60], ['p', 18]]],
  [1, [['k', 36], ['v', 70], ['p', 12], ['s', 120]]],
  [1, [['k', 36], ['v', 54], ['p', 12], ['f', 96], ['p', 14], ['v', 40], ['p', 14]]],
  [1, []],
  [1, [['c', 230]]],
  [1, [['k', 24], ['p', 12], ['v', 50], ['o', 14], ['n', 26], ['p', 12]]],
  [2, [['v', 60], ['p', 10], ['f', 80], ['p', 14], ['s', 92], ['p', 14]]],
  [2, [['k', 50], ['v', 44], ['o', 14], ['v', 76]]],
  [1, [['p', 12]]],
  [1, []],
  [1, [['k', 52], ['p', 12], ['v', 44], ['p', 10], ['v', 60], ['p', 12]]],
  [0, [['p', 12]]],
  [0, []],
  [0, [['k', 46], ['v', 70], ['o', 14], ['f', 108], ['p', 14], ['s', 84], ['p', 14]]],
  [0, [['c', 180]]],
  [0, [['k', 46], ['f', 72], ['p', 18], ['p', 18]]],
  [1, [['f', 64], ['p', 12], ['v', 38], ['p', 12]]],
  [0, [['p', 12]]],
]

function codeBlock(ctx: Ctx, x: number, y: number, s: number, lineH: number, rows: number, highlight = 6, gutter = true) {
  const colors: Record<string, string> = { k: C.ocean, f: '#2a86c8', v: C.ink2, s: C.cyanDeep, n: C.cyan, o: C.ink3, p: C.ink3, c: '#c4d2dc' }
  for (let r = 0; r < rows; r++) {
    const [indent, tokens] = CODE[r % CODE.length]
    const ly = y + r * lineH
    if (r === highlight) rr(ctx, x - (gutter ? 56 : 12) * s, ly - lineH * 0.28, 2000 * s, lineH, 0, 'rgba(0,207,232,0.08)')
    if (gutter) bar(ctx, x - 44 * s, ly, (r + 1 > 9 ? 18 : 10) * s, 7 * s, r === highlight ? C.ocean : C.lineStrong)
    let tx = x + indent * 34 * s
    for (const [kind, w] of tokens) {
      bar(ctx, tx, ly, w * s * 0.92, 9 * s, colors[kind])
      tx += w * s + 7 * s
    }
    if (r === highlight) rr(ctx, tx + 2 * s, ly - 5 * s, 3 * s, 19 * s, 1, C.ocean)
  }
}

/** Code editor: file tree, tabs, gutter, syntax-coloured code, minimap. */
export function drawCodeEditor(ctx: Ctx, W: number, H: number) {
  const s = W / 1280
  ctx.fillStyle = C.bg
  ctx.fillRect(0, 0, W, H)
  windowChrome(ctx, W, s, 3)
  // Activity bar + file tree
  ctx.fillStyle = C.mist
  ctx.fillRect(0, 45 * s, 236 * s, H)
  ctx.fillStyle = C.line
  ctx.fillRect(236 * s, 45 * s, 1.5 * s, H)
  for (let i = 0; i < 12; i++) {
    const y = (78 + i * 34) * s
    const depth = [0, 1, 1, 2, 2, 2, 1, 1, 2, 0, 1, 1][i]
    if (i === 4) rr(ctx, 10 * s, y - 11 * s, 216 * s, 30 * s, 7 * s, C.ice)
    rr(ctx, (22 + depth * 18) * s, y - 2 * s, 12 * s, 12 * s, 3 * s, depth === 0 ? C.oceanSoft : i === 4 ? C.ocean : C.lineStrong)
    bar(ctx, (42 + depth * 18) * s, y, (60 + ((i * 37) % 70)) * s, 8 * s, i === 4 ? C.ocean : C.ink3)
  }
  // Code
  codeBlock(ctx, 300 * s, 92 * s, s, 30 * s, Math.floor((H - 160 * s) / (30 * s)))
  // Minimap
  ctx.fillStyle = C.mist
  ctx.fillRect(W - 110 * s, 45 * s, 110 * s, H)
  for (let i = 0; i < 40; i++) bar(ctx, W - 96 * s + ((i * 13) % 3) * 8 * s, (60 + i * 11) * s, (30 + ((i * 29) % 46)) * s, 4 * s, i % 5 === 0 ? C.oceanSoft : C.lineStrong)
  rr(ctx, W - 104 * s, 120 * s, 98 * s, 110 * s, 6 * s, 'rgba(18,97,160,0.07)')
  // Status bar
  ctx.fillStyle = C.ocean
  ctx.fillRect(0, H - 30 * s, W, 30 * s)
  bar(ctx, 18 * s, H - 19 * s, 90 * s, 8 * s, 'rgba(255,255,255,0.75)')
  bar(ctx, W - 220 * s, H - 19 * s, 70 * s, 8 * s, 'rgba(255,255,255,0.6)')
  bar(ctx, W - 130 * s, H - 19 * s, 100 * s, 8 * s, 'rgba(255,255,255,0.6)')
}

/** Floating code card: a compact editor window. */
export function drawCodeCard(ctx: Ctx, W: number, H: number) {
  const s = W / 512
  ctx.clearRect(0, 0, W, H)
  rr(ctx, 4 * s, 4 * s, W - 8 * s, H - 8 * s, 30 * s, 'rgba(255,255,255,0.95)', 'rgba(18,97,160,0.12)', 2 * s)
  ;[C.lineStrong, C.lineStrong, C.lineStrong].forEach((c, i) => avatar(ctx, (34 + i * 18) * s, 34 * s, 5.5 * s, c))
  bar(ctx, W - 120 * s, 30 * s, 84 * s, 9 * s, C.ink3)
  ctx.fillStyle = C.line
  ctx.fillRect(4 * s, 58 * s, W - 8 * s, 1.5 * s)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 60 * s, W - 24 * s, H - 70 * s)
  ctx.clip()
  codeBlock(ctx, 80 * s, 88 * s, s * 0.8, 24 * s, Math.floor((H - 110 * s) / (24 * s)), 4)
  ctx.restore()
}

/** Terminal: prompts, build output and a passing check. Light theme. */
export function drawTerminal(ctx: Ctx, W: number, H: number) {
  const s = W / 512
  ctx.clearRect(0, 0, W, H)
  rr(ctx, 4 * s, 4 * s, W - 8 * s, H - 8 * s, 30 * s, 'rgba(244,248,250,0.97)', 'rgba(18,97,160,0.14)', 2 * s)
  ;[C.lineStrong, C.lineStrong, C.lineStrong].forEach((c, i) => avatar(ctx, (34 + i * 18) * s, 34 * s, 5.5 * s, c))
  ctx.fillStyle = C.line
  ctx.fillRect(4 * s, 58 * s, W - 8 * s, 1.5 * s)
  const rows = Math.floor((H - 110 * s) / (30 * s))
  const widths = [180, 260, 220, 140, 300, 0, 160]
  for (let r = 0; r < rows; r++) {
    const y = 90 * s + r * 30 * s
    const prompt = r === 0 || r === 4 || r === rows - 1
    if (prompt) {
      ctx.beginPath()
      ctx.moveTo(34 * s, y - 2 * s)
      ctx.lineTo(44 * s, y + 4.5 * s)
      ctx.lineTo(34 * s, y + 11 * s)
      ctx.strokeStyle = C.ocean
      ctx.lineWidth = 3 * s
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.stroke()
    }
    const x = prompt ? 58 * s : 40 * s
    if (r === rows - 1) {
      rr(ctx, x, y - 3 * s, 12 * s, 16 * s, 2 * s, C.ocean)
    } else if (r === rows - 2) {
      // Success line with a check
      ctx.beginPath()
      ctx.moveTo(40 * s, y + 4 * s)
      ctx.lineTo(46 * s, y + 10 * s)
      ctx.lineTo(57 * s, y - 2 * s)
      ctx.strokeStyle = C.cyanDeep
      ctx.lineWidth = 3.5 * s
      ctx.stroke()
      bar(ctx, 68 * s, y, 200 * s, 9 * s, C.cyanDeep)
    } else {
      const w = widths[r % widths.length]
      if (w) bar(ctx, x, y, w * s, 9 * s, prompt ? C.ink2 : C.ink3)
      if (!prompt && r % 3 === 1) bar(ctx, x + w * s + 10 * s, y, 60 * s, 9 * s, C.oceanSoft)
    }
  }
}

/** Web application inside a browser window. */
export function drawBrowserApp(ctx: Ctx, W: number, H: number) {
  const s = W / 1280
  ctx.fillStyle = C.mist
  ctx.fillRect(0, 0, W, H)
  windowChrome(ctx, W, s, 2)
  // Address bar
  ctx.fillStyle = C.bg
  ctx.fillRect(0, 46 * s, W, 50 * s)
  rr(ctx, 120 * s, 56 * s, W - 240 * s, 30 * s, 15 * s, C.mist)
  rr(ctx, 136 * s, 65 * s, 12 * s, 12 * s, 3 * s, C.cyanDeep)
  bar(ctx, 158 * s, 67 * s, 220 * s, 8 * s, C.ink3)
  // Page nav
  ctx.fillStyle = C.bg
  ctx.fillRect(0, 97 * s, W, 70 * s)
  rr(ctx, 60 * s, 118 * s, 30 * s, 30 * s, 8 * s, C.ocean)
  bar(ctx, 100 * s, 128 * s, 90 * s, 10 * s, C.ink)
  for (let i = 0; i < 4; i++) bar(ctx, (W - 560 + i * 100) * s, 129 * s, 64 * s, 8 * s, C.ink3)
  rr(ctx, W - 160 * s, 116 * s, 100 * s, 34 * s, 9 * s, C.ocean)
  // Hero
  bar(ctx, 60 * s, 230 * s, 470 * s, 40 * s, C.ink)
  bar(ctx, 60 * s, 284 * s, 380 * s, 40 * s, C.ink)
  bar(ctx, 60 * s, 350 * s, 420 * s, 12 * s, C.ink3)
  bar(ctx, 60 * s, 374 * s, 360 * s, 12 * s, C.ink3)
  rr(ctx, 60 * s, 418 * s, 150 * s, 46 * s, 11 * s, C.ocean)
  rr(ctx, 224 * s, 418 * s, 150 * s, 46 * s, 11 * s, C.bg, C.lineStrong, 2 * s)
  // Product card in hero
  card(ctx, 640 * s, 210 * s, W - 700 * s, 300 * s, 18 * s)
  areaChart(ctx, 670 * s, 300 * s, W - 760 * s, 170 * s, [0.3, 0.45, 0.4, 0.62, 0.55, 0.76, 0.7, 0.9])
  bar(ctx, 670 * s, 240 * s, 160 * s, 14 * s, C.ink)
  bar(ctx, 670 * s, 264 * s, 100 * s, 9 * s, C.ink3)
  // Feature row
  for (let i = 0; i < 3; i++) {
    const x = (60 + i * ((W - 120) / 3)) * s
    const w = ((W - 120) / 3 - 24) * s
    card(ctx, x, 560 * s, w, H - 590 * s, 16 * s)
    rr(ctx, x + 22 * s, 584 * s, 40 * s, 40 * s, 11 * s, i === 1 ? C.cyanSoft : C.ice)
    bar(ctx, x + 78 * s, 594 * s, w * 0.45, 12 * s, C.ink2)
  }
}

/** Desktop software: native window with sidebar, toolbar and a data table. */
export function drawDesktopApp(ctx: Ctx, W: number, H: number) {
  const s = W / 1280
  ctx.fillStyle = C.bg
  ctx.fillRect(0, 0, W, H)
  windowChrome(ctx, W, s, 0, C.mist)
  bar(ctx, W / 2 - 80 * s, 18 * s, 160 * s, 9 * s, C.ink3)
  // Sidebar
  ctx.fillStyle = C.mist
  ctx.fillRect(0, 46 * s, 250 * s, H)
  for (let i = 0; i < 9; i++) {
    const y = (86 + i * 44) * s
    if (i === 2) rr(ctx, 14 * s, y - 14 * s, 222 * s, 38 * s, 9 * s, C.bg, C.line, 1.5 * s)
    rr(ctx, 30 * s, y - 2 * s, 16 * s, 16 * s, 4 * s, i === 2 ? C.ocean : C.lineStrong)
    bar(ctx, 58 * s, y + 1 * s, (70 + ((i * 31) % 60)) * s, 9 * s, i === 2 ? C.ink : C.ink3)
  }
  // Toolbar
  for (let i = 0; i < 5; i++) rr(ctx, (280 + i * 54) * s, 66 * s, 40 * s, 36 * s, 9 * s, i === 0 ? C.ice : C.mist)
  rr(ctx, W - 300 * s, 66 * s, 270 * s, 36 * s, 9 * s, C.mist)
  // Preview + inspector
  const px = 280 * s
  const pw = W - px - 330 * s
  rr(ctx, px, 128 * s, pw, 330 * s, 14 * s, C.ice)
  const g = ctx.createLinearGradient(px, 128 * s, px + pw, 458 * s)
  g.addColorStop(0, 'rgba(18,97,160,0.85)')
  g.addColorStop(1, 'rgba(0,207,232,0.6)')
  ctx.beginPath()
  ctx.moveTo(px + pw * 0.1, 430 * s)
  ctx.lineTo(px + pw * 0.38, 230 * s)
  ctx.lineTo(px + pw * 0.56, 340 * s)
  ctx.lineTo(px + pw * 0.7, 270 * s)
  ctx.lineTo(px + pw * 0.92, 430 * s)
  ctx.closePath()
  ctx.fillStyle = g
  ctx.fill()
  const ix = W - 300 * s
  for (let i = 0; i < 6; i++) {
    bar(ctx, ix, (140 + i * 54) * s, 90 * s, 8 * s, C.ink3)
    rr(ctx, ix, (156 + i * 54) * s, 270 * s, 24 * s, 6 * s, C.mist)
    if (i === 3) rr(ctx, ix, (156 + i * 54) * s, 160 * s, 24 * s, 6 * s, C.oceanSoft)
  }
  // Table
  for (let r = 0; r < 5; r++) {
    const y = (490 + r * 46) * s
    if (y > H - 30 * s) break
    ctx.fillStyle = r === 0 ? C.mist : C.line
    ctx.fillRect(px, y, pw, r === 0 ? 36 * s : 1.5 * s)
    for (let c = 0; c < 4; c++) bar(ctx, px + 20 * s + c * (pw / 4), y + 14 * s, pw / 4 - 70 * s, 8 * s, r === 0 ? C.ink2 : C.ink3)
  }
}

/** Game: a stylised side-scrolling level with platforms, collectibles and HUD. */
export function drawGameScene(ctx: Ctx, W: number, H: number) {
  const s = W / 600
  const sky = ctx.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, '#d6ecf7')
  sky.addColorStop(1, '#f4f8fa')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, W, H)
  // Far hills
  const hill = (base: number, amp: number, color: string, phase: number) => {
    ctx.beginPath()
    ctx.moveTo(0, H)
    for (let x = 0; x <= W; x += 10 * s) ctx.lineTo(x, base * s - Math.sin(x / (W / 2.4) + phase) * amp * s - Math.sin(x / (W / 7) + phase * 2) * amp * 0.3 * s)
    ctx.lineTo(W, H)
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
  }
  hill(380, 40, '#bcdcee', 0.6)
  hill(450, 30, '#8fc1e3', 2.1)
  // Ground
  ctx.fillStyle = C.ocean
  ctx.fillRect(0, 510 * s, W, H - 510 * s)
  ctx.fillStyle = '#2a86c8'
  ctx.fillRect(0, 510 * s, W, 14 * s)
  // Floating platforms
  const plat = (x: number, y: number, w: number) => {
    rr(ctx, x * s, y * s, w * s, 26 * s, 8 * s, C.bg)
    rr(ctx, x * s, (y + 18) * s, w * s, 10 * s, 5 * s, C.oceanSoft)
  }
  plat(70, 380, 140)
  plat(270, 300, 120)
  plat(430, 220, 120)
  // Collectibles
  ;[
    [120, 340],
    [160, 340],
    [310, 260],
    [350, 260],
    [470, 180],
    [510, 180],
  ].forEach(([x, y]) => {
    ctx.beginPath()
    ctx.arc(x * s, y * s, 10 * s, 0, Math.PI * 2)
    ctx.fillStyle = C.cyan
    ctx.fill()
    ctx.lineWidth = 3 * s
    ctx.strokeStyle = C.bg
    ctx.stroke()
  })
  // Hero character
  rr(ctx, 98 * s, 446 * s, 44 * s, 64 * s, 14 * s, C.bg)
  rr(ctx, 110 * s, 460 * s, 26 * s, 14 * s, 7 * s, C.ocean)
  avatar(ctx, 129 * s, 467 * s, 3.5 * s, C.cyan)
  // Goal flag
  ctx.fillStyle = C.ink2
  ctx.fillRect(520 * s, 120 * s, 5 * s, 100 * s)
  ctx.beginPath()
  ctx.moveTo(525 * s, 122 * s)
  ctx.lineTo(570 * s, 138 * s)
  ctx.lineTo(525 * s, 154 * s)
  ctx.fillStyle = C.cyan
  ctx.fill()
  // HUD
  rr(ctx, 24 * s, 24 * s, 170 * s, 40 * s, 20 * s, 'rgba(255,255,255,0.85)')
  for (let i = 0; i < 3; i++) avatar(ctx, (48 + i * 26) * s, 44 * s, 8 * s, i < 2 ? C.ocean : C.lineStrong)
  bar(ctx, 130 * s, 39 * s, 50 * s, 10 * s, C.ink2)
  rr(ctx, W - 124 * s, 24 * s, 100 * s, 40 * s, 20 * s, 'rgba(255,255,255,0.85)')
  rr(ctx, W - 108 * s, 36 * s, 16 * s, 16 * s, 4 * s, C.cyan)
  bar(ctx, W - 84 * s, 39 * s, 46 * s, 10 * s, C.ink2)
}

/** Document page (PDF): heading, paragraphs, a figure and a highlight. */
export function drawDocumentPage(ctx: Ctx, W: number, H: number) {
  const s = W / 420
  ctx.fillStyle = C.bg
  ctx.fillRect(0, 0, W, H)
  bar(ctx, 40 * s, 52 * s, 210 * s, 20 * s, C.ink)
  bar(ctx, 40 * s, 84 * s, 140 * s, 10 * s, C.ink3)
  ctx.fillStyle = C.line
  ctx.fillRect(40 * s, 112 * s, W - 80 * s, 2 * s)
  let y = 138 * s
  for (let i = 0; i < 5; i++, y += 22 * s) bar(ctx, 40 * s, y, i === 4 ? 200 * s : W - 80 * s, 8 * s, C.lineStrong)
  rr(ctx, 40 * s, y + 6 * s, W - 80 * s, 120 * s, 10 * s, C.ice)
  bars(ctx, 64 * s, y + 24 * s, W - 128 * s, 86 * s, [0.4, 0.62, 0.5, 0.86, 0.7], 3)
  y += 150 * s
  for (let i = 0; i < 6; i++, y += 22 * s) {
    if (i === 2) rr(ctx, 36 * s, y - 6 * s, 230 * s, 20 * s, 4 * s, 'rgba(0,207,232,0.22)')
    bar(ctx, 40 * s, y, i === 5 ? 160 * s : W - 80 * s, 8 * s, C.lineStrong)
  }
}

/** A video frame: soft landscape still, play state and timeline. */
export function drawVideoFrame(ctx: Ctx, W: number, H: number) {
  const s = W / 640
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, '#bfe0f1')
  g.addColorStop(0.62, '#eaf4f8')
  g.addColorStop(0.62, '#7fb0d9')
  g.addColorStop(1, '#1261a0')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  ctx.beginPath()
  ctx.arc(470 * s, 120 * s, 46 * s, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(255,255,255,0.9)'
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(0, H * 0.62)
  ctx.lineTo(160 * s, 150 * s)
  ctx.lineTo(300 * s, H * 0.62)
  ctx.closePath()
  ctx.fillStyle = '#4f97d6'
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(200 * s, H * 0.62)
  ctx.lineTo(380 * s, 190 * s)
  ctx.lineTo(560 * s, H * 0.62)
  ctx.closePath()
  ctx.fillStyle = '#2a86c8'
  ctx.fill()
  // Controls
  const cy = H - 46 * s
  const shade = ctx.createLinearGradient(0, H - 110 * s, 0, H)
  shade.addColorStop(0, 'rgba(14,82,137,0)')
  shade.addColorStop(1, 'rgba(14,82,137,0.55)')
  ctx.fillStyle = shade
  ctx.fillRect(0, H - 110 * s, W, 110 * s)
  rr(ctx, 30 * s, cy, W - 60 * s, 8 * s, 4 * s, 'rgba(255,255,255,0.4)')
  rr(ctx, 30 * s, cy, (W - 60 * s) * 0.42, 8 * s, 4 * s, C.cyan)
  avatar(ctx, 30 * s + (W - 60 * s) * 0.42, cy + 4 * s, 10 * s, '#ffffff')
}

/** A photograph being edited: landscape with crop marks and a histogram chip. */
export function drawPhotoEdit(ctx: Ctx, W: number, H: number) {
  const s = W / 600
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, '#d6ecf7')
  g.addColorStop(1, '#ffffff')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  ctx.beginPath()
  ctx.arc(420 * s, 150 * s, 54 * s, 0, Math.PI * 2)
  ctx.fillStyle = C.cyan
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(0, H)
  ctx.lineTo(0, 380 * s)
  ctx.lineTo(180 * s, 200 * s)
  ctx.lineTo(320 * s, 340 * s)
  ctx.lineTo(420 * s, 260 * s)
  ctx.lineTo(W, 400 * s)
  ctx.lineTo(W, H)
  ctx.closePath()
  ctx.fillStyle = C.ocean
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(0, H)
  ctx.lineTo(0, 470 * s)
  ctx.lineTo(240 * s, 380 * s)
  ctx.lineTo(W, 480 * s)
  ctx.lineTo(W, H)
  ctx.closePath()
  ctx.fillStyle = '#4f97d6'
  ctx.fill()
  // Rule-of-thirds overlay
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'
  ctx.lineWidth = 2 * s
  for (let i = 1; i < 3; i++) {
    ctx.beginPath()
    ctx.moveTo((W * i) / 3, 0)
    ctx.lineTo((W * i) / 3, H)
    ctx.moveTo(0, (H * i) / 3)
    ctx.lineTo(W, (H * i) / 3)
    ctx.stroke()
  }
}

/** Project "canvases" for the gallery: web, mobile, desktop software and a game. */
export function drawProjectCanvas(variant: number) {
  return (ctx: Ctx, W: number, H: number) => {
    const s = W / 600
    const v = variant % 4
    if (v === 0) {
      drawBrowserApp(ctx, W, H)
    } else if (v === 1) {
      // Mobile: three phones
      ctx.fillStyle = C.ice
      ctx.fillRect(0, 0, W, H)
      for (let i = 0; i < 3; i++) {
        const x = (70 + i * 170) * s
        const y = (i === 1 ? 50 : 90) * s
        const w = 150 * s
        const h = H - (i === 1 ? 100 : 180) * s
        ctx.save()
        ctx.shadowColor = 'rgba(18,97,160,0.18)'
        ctx.shadowBlur = 30 * s
        ctx.shadowOffsetY = 12 * s
        rr(ctx, x, y, w, h, 26 * s, C.bg)
        ctx.restore()
        rr(ctx, x + 14 * s, y + 40 * s, w - 28 * s, 90 * s, 16 * s, i === 1 ? C.ocean : C.ice)
        for (let k = 0; k < 4; k++) bar(ctx, x + 16 * s, y + (150 + k * 34) * s, (w - 32 * s) * (k % 2 ? 0.6 : 0.85), 12 * s, k === 0 ? C.ink2 : C.lineStrong)
        rr(ctx, x + 16 * s, y + h - 60 * s, w - 32 * s, 36 * s, 12 * s, i === 1 ? C.cyan : C.ocean)
      }
    } else if (v === 2) {
      drawDesktopApp(ctx, W, H)
    } else {
      drawGameScene(ctx, W, H)
    }
  }
}

/* ------------------------------------------------------------------ */

export function makeCanvasTexture(draw: (ctx: Ctx, w: number, h: number) => void, width: number, height: number, maxAnisotropy = 8): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  draw(ctx, width, height)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = maxAnisotropy
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  return tex
}

/** Canvas texture created once per mount and disposed on unmount. */
export function useCanvasTexture(draw: (ctx: Ctx, w: number, h: number) => void, width: number, height: number, key: unknown = null): THREE.CanvasTexture {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const tex = useMemo(() => makeCanvasTexture(draw, width, height), [width, height, key])
  useEffect(() => () => tex.dispose(), [tex])
  return tex
}

/**
 * Lit-screen material: the UI is emissive (true colours, unaffected by tone
 * mapping) while the black cover glass still picks up studio reflections.
 */
export function useScreenMaterial(tex: THREE.Texture, intensity = 0.96): THREE.MeshStandardMaterial {
  const mat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#000000',
        emissive: '#ffffff',
        emissiveMap: tex,
        emissiveIntensity: intensity,
        roughness: 0.14,
        metalness: 0,
        toneMapped: false,
      }),
    [tex, intensity],
  )
  useEffect(() => () => mat.dispose(), [mat])
  return mat
}

/** Unlit textured card material (floating panels). */
export function useCardMaterial(tex: THREE.Texture, opacity = 0.97): THREE.MeshBasicMaterial {
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, toneMapped: false, depthWrite: false, side: THREE.DoubleSide }), [tex, opacity])
  useEffect(() => () => mat.dispose(), [mat])
  return mat
}
