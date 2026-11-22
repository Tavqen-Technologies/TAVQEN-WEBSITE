import type { SceneName } from './SceneFrame'

/**
 * Static, lightweight SVG compositions that mirror each 3D scene. Shown while
 * the scene loads, when WebGL is unavailable, or if rendering fails.
 */
const P = '#7354D8'
const L = '#EAE4FC'
const W = '#FFFFFF'
const S = '#D9D5E0'
const I = '#1C1B1F'

function HomeFallback() {
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full">
      <ellipse cx="200" cy="350" rx="110" ry="12" fill="#2b2140" opacity=".08" />
      {Array.from({ length: 9 }).map((_, i) => {
        const y = 300 - i * 26
        const skew = (i - 4) * 5
        const fill = i === 6 ? P : i === 2 ? I : i % 3 === 0 ? L : W
        return <rect key={i} x={130 + skew} y={y} width={140} height={22} rx={7} fill={fill} stroke={S} strokeWidth=".8" transform={`rotate(${(i - 4) * 2} 200 ${y + 11})`} />
      })}
      <ellipse cx="200" cy="190" rx="160" ry="44" fill="none" stroke={S} />
      <circle cx="358" cy="196" r="11" fill={P} />
    </svg>
  )
}

function BuildFallback() {
  const nodes: [number, number, number, string][] = [[200, 200, 46, P], [110, 220, 32, W], [290, 180, 36, W], [160, 120, 26, L], [250, 270, 28, L], [80, 140, 22, I], [330, 250, 26, W]]
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full">
      {[[0, 1], [0, 2], [0, 3], [0, 4], [1, 5], [2, 6], [3, 5], [4, 6]].map(([a, b], i) => (
        <path key={i} d={`M${nodes[a][0]} ${nodes[a][1]} Q ${(nodes[a][0] + nodes[b][0]) / 2} ${(nodes[a][1] + nodes[b][1]) / 2 - 24} ${nodes[b][0]} ${nodes[b][1]}`} stroke="#CFC7E8" fill="none" />
      ))}
      {nodes.map(([x, y, s, f], i) => (
        <rect key={i} x={x - s / 2} y={y - s / 2} width={s} height={s} rx={s * 0.16} fill={f} stroke={S} strokeWidth=".8" />
      ))}
    </svg>
  )
}

function ProductsFallback() {
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full">
      <ellipse cx="200" cy="318" rx="160" ry="22" fill={W} stroke={S} />
      <rect x="120" y="150" width="170" height="108" rx="6" fill="#3A3840" />
      <rect x="127" y="157" width="156" height="94" rx="3" fill="#F7F5FC" />
      <rect x="137" y="168" width="54" height="8" rx="2" fill={P} />
      <rect x="137" y="186" width="136" height="34" rx="3" fill={L} />
      <path d="M104 262h202l-12 14H116z" fill={W} stroke={S} />
      <rect x="44" y="140" width="76" height="102" rx="8" fill={W} stroke={S} />
      <rect x="51" y="147" width="62" height="88" rx="4" fill={L} />
      <rect x="300" y="160" width="42" height="84" rx="8" fill={I} />
      <rect x="304" y="166" width="34" height="72" rx="4" fill="#F7F5FC" />
      <rect x="308" y="172" width="16" height="5" rx="1.5" fill={P} />
      <circle cx="276" cy="104" r="10" fill={P} />
    </svg>
  )
}

function ProjectsFallback() {
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full">
      <path d="M0 330 L400 330" stroke={S} />
      {Array.from({ length: 5 }).map((_, i) => {
        const s = 1 - i * 0.16
        const x = 200 + (i % 2 === 0 ? -1 : 1) * (70 - i * 8) - 50 * s
        const h = (i % 2 === 0 ? 190 : 160) * s
        const w = 100 * s
        const y = 330 - h - i * 14
        return (
          <g key={i} opacity={1 - i * 0.14}>
            <rect x={x} y={y} width={6 * s} height={h} fill={W} stroke={S} strokeWidth=".8" />
            <rect x={x + w} y={y} width={6 * s} height={h} fill={W} stroke={S} strokeWidth=".8" />
            <rect x={x} y={y - 6 * s} width={w + 6 * s} height={6 * s} fill={i === 0 ? I : W} stroke={S} strokeWidth=".8" />
            <rect x={x + w * 0.18} y={y + h * 0.22} width={w * 0.7} height={h * 0.5} fill={i === 2 ? P : i % 3 === 0 ? L : W} stroke={S} strokeWidth=".8" />
          </g>
        )
      }).reverse()}
    </svg>
  )
}

function AboutFallback() {
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full">
      <ellipse cx="200" cy="320" rx="100" ry="10" fill="#2b2140" opacity=".08" />
      <rect x="128" y="214" width="62" height="62" rx="9" fill={W} stroke={S} />
      <path d="M240 280 l34 -70 l34 70z" fill={I} />
      <circle cx="205" cy="190" r="40" fill={P} />
      <circle cx="205" cy="112" r="28" fill="none" stroke={L} strokeWidth="12" />
      <rect x="140" y="130" width="34" height="58" rx="17" fill={W} stroke={S} />
      <rect x="248" y="140" width="48" height="50" rx="6" fill="#C9BBF5" />
    </svg>
  )
}

function CareersFallback() {
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full">
      <ellipse cx="200" cy="330" rx="150" ry="18" fill="none" stroke={S} />
      {Array.from({ length: 10 }).map((_, i) => {
        const x = 70 + i * 26
        const h = 24 + i * 18
        return <rect key={i} x={x} y={330 - h} width={22} height={h} rx={3} fill={i === 9 ? P : i % 4 === 1 ? L : i === 5 ? I : W} stroke={S} strokeWidth=".8" />
      })}
      <circle cx="303" cy="130" r="9" fill={P} />
    </svg>
  )
}

function ContactFallback() {
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full">
      <ellipse cx="90" cy="300" rx="60" ry="10" fill="none" stroke={P} opacity=".25" />
      <ellipse cx="310" cy="300" rx="60" ry="10" fill="none" stroke={P} opacity=".25" />
      <path d="M90 250 C 140 110, 260 110, 310 250" fill="none" stroke="#C9BBF5" strokeWidth="2" />
      <circle cx="200" cy="146" r="6" fill={P} />
      <circle cx="90" cy="262" r="34" fill={W} stroke={S} />
      <path d="M310 224 l32 36 l-32 36 l-32 -36z" fill={P} />
    </svg>
  )
}

const MAP: Record<SceneName, () => React.JSX.Element> = {
  home: HomeFallback,
  build: BuildFallback,
  products: ProductsFallback,
  projects: ProjectsFallback,
  about: AboutFallback,
  careers: CareersFallback,
  contact: ContactFallback,
}

export function SceneFallback({ name }: { name: SceneName }) {
  const C = MAP[name]
  return (
    <div className="flex h-full w-full items-center justify-center" aria-hidden="true">
      <div className="aspect-square h-full max-h-full max-w-full">
        <C />
      </div>
    </div>
  )
}
