import { MARK_PATHS, markFills } from '../../lib/brand'
import type { SceneName } from './SceneFrame'

/**
 * Static, lightweight SVG compositions that mirror each 3D scene. Shown while
 * the scene loads, when WebGL is unavailable, or if rendering fails — so they
 * match the 3D composition closely to avoid a visible jump.
 */
const P = '#00CFE8' // cyan
const L = '#1261A0' // ocean
const W = '#F4F8FA' // porcelain
const S = '#C9D6E0' // soft grey edge
const AL = '#D3DCE4' // aluminium
const AD = '#AEBBC7' // aluminium shade
const G = '#1B232B' // display glass
const I = '#0E5289' // deep ocean (darkest form colour; no navy)
const SH = '#1B4B72' // shadow tint (used at low opacity)
const LN = '#4F97D6' // connector lines

function Shadow({ cx, cy, rx, ry, o = 0.14 }: { cx: number; cy: number; rx: number; ry: number; o?: number }) {
  return (
    <>
      <defs>
        <radialGradient id={`sh-${cx}-${cy}`}>
          <stop offset="0" stopColor={SH} stopOpacity={o} />
          <stop offset="1" stopColor={SH} stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={`url(#sh-${cx}-${cy})`} />
    </>
  )
}

/** Mini interface (screens). */
function Ui({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={Math.min(w, h) * 0.04} fill="#F4F8FA" />
      <rect x={x + w * 0.05} y={y + h * 0.1} width={w * 0.34} height={h * 0.06} rx={h * 0.03} fill="#17212B" opacity=".8" />
      <rect x={x + w * 0.05} y={y + h * 0.24} width={w * 0.9} height={h * 0.34} rx={h * 0.04} fill="#FFFFFF" stroke="#E5EDF2" />
      <path d={`M${x + w * 0.09} ${y + h * 0.5} C ${x + w * 0.3} ${y + h * 0.36}, ${x + w * 0.5} ${y + h * 0.48}, ${x + w * 0.9} ${y + h * 0.3}`} stroke={L} strokeWidth={Math.max(1, w * 0.012)} fill="none" />
      <rect x={x + w * 0.05} y={y + h * 0.66} width={w * 0.42} height={h * 0.24} rx={h * 0.04} fill="#FFFFFF" stroke="#E5EDF2" />
      <rect x={x + w * 0.53} y={y + h * 0.66} width={w * 0.42} height={h * 0.24} rx={h * 0.04} fill="#EAF4F8" />
    </g>
  )
}

/** Mini code editor (monitor screen). */
function Code({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  const rows = [
    [0, 0.3, 0.2],
    [1, 0.22, 0.34],
    [1, 0.4, 0.18],
    [2, 0.26, 0.2],
    [2, 0.18, 0.3],
    [1, 0.12, 0],
    [0, 0.34, 0.16],
    [1, 0.24, 0.28],
  ]
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={2} fill="#FFFFFF" />
      <rect x={x} y={y} width={w * 0.2} height={h} fill="#F4F8FA" />
      <rect x={x} y={y + h - h * 0.06} width={w} height={h * 0.06} fill={L} />
      {rows.map(([ind, a, b], i) => {
        const ry = y + h * 0.12 + i * h * 0.095
        const rx = x + w * 0.25 + ind * w * 0.05
        return (
          <g key={i}>
            <rect x={rx} y={ry} width={w * a} height={h * 0.035} rx={h * 0.017} fill={i % 3 === 0 ? L : '#52616D'} opacity={i % 3 === 0 ? 1 : 0.55} />
            {b > 0 && <rect x={rx + w * a + w * 0.02} y={ry} width={w * b} height={h * 0.035} rx={h * 0.017} fill={i % 2 ? '#00A9C4' : '#7FB0D9'} />}
          </g>
        )
      })}
    </g>
  )
}

function HomeFallback() {
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full">
      <Shadow cx={200} cy={322} rx={192} ry={30} o={0.16} />
      {/* Platform */}
      <ellipse cx="200" cy="304" rx="182" ry="44" fill={AD} />
      <ellipse cx="200" cy="296" rx="182" ry="44" fill={AL} />
      <ellipse cx="200" cy="290" rx="168" ry="39" fill="#FAFCFD" stroke={S} strokeWidth=".8" />
      <ellipse cx="200" cy="290" rx="152" ry="34" fill="none" stroke={P} strokeWidth=".8" opacity=".8" />
      {/* Floating terminal + chart */}
      <rect x="22" y="70" width="80" height="56" rx="8" fill="#F4F8FA" stroke="#DCE7EE" />
      <path d="M32 90 l5 4 l-5 4" stroke={L} strokeWidth="2" fill="none" strokeLinecap="round" />
      <rect x="42" y="91" width="40" height="5" rx="2.5" fill="#52616D" opacity=".6" />
      <rect x="32" y="104" width="54" height="5" rx="2.5" fill="#9AA8B3" />
      <rect x="32" y="114" width="36" height="5" rx="2.5" fill="#00A9C4" />
      <rect x="298" y="84" width="80" height="56" rx="8" fill="#FFFFFF" stroke="#DCE7EE" />
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} x={308 + i * 13} y={130 - (12 + ((i * 7) % 20))} width="7" height={12 + ((i * 7) % 20)} rx="2" fill={i === 3 ? P : L} />
      ))}
      {/* Monitor */}
      <rect x="186" y="200" width="28" height="60" rx="4" fill={AD} />
      <ellipse cx="200" cy="262" rx="34" ry="7" fill={AL} />
      <rect x="110" y="96" width="180" height="108" rx="6" fill={AL} />
      <rect x="113" y="99" width="174" height="102" rx="4" fill={G} />
      <Code x={117} y={103} w={166} h={94} />
      {/* Laptop (front left) */}
      <path d="M86 266 L196 266 L210 282 L72 282 Z" fill={AL} />
      <path d="M72 282 L210 282 L210 286 L72 286 Z" fill={AD} />
      <rect x="94" y="190" width="96" height="74" rx="5" fill={AL} />
      <rect x="97" y="193" width="90" height="68" rx="3" fill={G} />
      <Ui x={100} y={196} w={84} h={60} />
      {/* Tablet (right) */}
      <rect x="276" y="186" width="58" height="80" rx="7" fill={AL} transform="rotate(4 305 226)" />
      <rect x="279" y="189" width="52" height="74" rx="5" fill={G} transform="rotate(4 305 226)" />
      <g transform="rotate(4 305 226)">
        <Ui x={282} y={192} w={46} h={68} />
      </g>
      <rect x="272" y="266" width="66" height="6" rx="3" fill={AD} />
      {/* Phone (front) */}
      <rect x="226" y="236" width="28" height="54" rx="6" fill={AL} transform="rotate(3 240 263)" />
      <rect x="228" y="238" width="24" height="50" rx="5" fill={G} transform="rotate(3 240 263)" />
      <g transform="rotate(3 240 263)">
        <Ui x={230} y={241} w={20} h={44} />
      </g>
      <rect x="222" y="288" width="36" height="7" rx="3" fill={AD} />
    </svg>
  )
}

/** Exploded architecture stack in isometric view. */
function BuildFallback() {
  const tier = (y: number, fill: string, stroke = S) => <path d={`M200 ${y} L340 ${y + 52} L200 ${y + 104} L60 ${y + 52} Z`} fill={fill} stroke={stroke} strokeWidth=".8" />
  const block = (cx: number, cy: number, s: number, h: number, fill: string) => (
    <g>
      <path d={`M${cx} ${cy - h} l${s} ${s * 0.37} l-${s} ${s * 0.37} l-${s} -${s * 0.37} z`} fill={fill} stroke={S} strokeWidth=".6" />
      <path d={`M${cx - s} ${cy - h + s * 0.37} l${s} ${s * 0.37} v${h} l-${s} -${s * 0.37} z`} fill={fill} opacity=".82" />
      <path d={`M${cx + s} ${cy - h + s * 0.37} l-${s} ${s * 0.37} v${h} l${s} -${s * 0.37} z`} fill={fill} opacity=".66" />
    </g>
  )
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full">
      <Shadow cx={200} cy={346} rx={160} ry={26} />
      {[230, 140].map((y) => (
        <g key={y}>
          {[90, 200, 310].map((x) => (
            <line key={x} x1={x} y1={y + 52} x2={x} y2={y + 142} stroke={LN} strokeWidth="1" opacity=".7" />
          ))}
        </g>
      ))}
      {tier(240, AL)}
      {[[150, 286], [200, 304], [250, 286], [200, 268]].map(([x, y], i) => block(x, y, 22, 16, i === 1 ? '#FFFFFF' : '#F9FBFC'))}
      {tier(150, '#FAFCFD')}
      {[[140, 196], [200, 218], [260, 196], [200, 174]].map(([x, y], i) => block(x, y, 20, 22, i === 1 ? L : i === 3 ? P : W))}
      {tier(60, 'rgba(216,236,245,.75)')}
      {/* Interface screens standing on the glass tier */}
      <path d="M128 112 L184 132 L184 92 L128 72 Z" fill="#FFFFFF" stroke="#DCE7EE" />
      <path d="M136 106 C 150 98, 162 108, 178 96" stroke={L} strokeWidth="2" fill="none" />
      <path d="M212 132 L272 110 L272 66 L212 88 Z" fill="#FFFFFF" stroke="#DCE7EE" />
      {[0, 1, 2, 3].map((i) => (
        <path key={i} d={`M${222 + i * 12} ${124 - i * 4.4} l6 -2.2 v-${12 + i * 6} l-6 2.2 z`} fill={i === 3 ? P : L} />
      ))}
      <circle cx="200" cy="232" r="3.5" fill={P} />
      <circle cx="310" cy="148" r="3.5" fill={P} />
    </svg>
  )
}

/** Four product objects on pedestals: document stack, media display, cropped photo, shield. */
function ProductsFallback() {
  const ped = (x: number, top: number, w: number) => (
    <g>
      <path d={`M${x - w} ${top} L${x - w - 3} 300 L${x + w + 3} 300 L${x + w} ${top} Z`} fill="#FAFCFD" stroke={S} strokeWidth=".8" />
      <ellipse cx={x} cy={top} rx={w} ry={w * 0.22} fill={AL} />
      <ellipse cx={x} cy={top - 1} rx={w * 0.8} ry={w * 0.17} fill="none" stroke={P} strokeWidth=".8" />
    </g>
  )
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full">
      <Shadow cx={200} cy={312} rx={186} ry={22} />
      <rect x="16" y="294" width="368" height="16" rx="8" fill={AL} />
      <rect x="22" y="288" width="356" height="12" rx="6" fill="#FAFCFD" stroke={S} strokeWidth=".8" />
      {ped(62, 240, 28)}
      {ped(154, 222, 30)}
      {ped(246, 222, 30)}
      {ped(338, 240, 28)}
      {/* Document stack */}
      <g>
        <path d="M46 152 h28 l12 12 v42 h-40 z" fill="#EAF4F8" stroke={S} transform="rotate(-6 66 180)" />
        <path d="M42 156 h28 l12 12 v42 h-40 z" fill="#FFFFFF" stroke={S} />
        <path d="M70 156 v12 h12 z" fill="#EAF4F8" stroke={S} strokeWidth=".6" />
        {[0, 1, 2, 3, 4].map((i) => (
          <rect key={i} x="48" y={176 + i * 6} width={i === 4 ? 16 : 28} height="2.4" rx="1.2" fill={i === 2 ? P : '#C9D6E0'} />
        ))}
        <rect x="38" y="164" width="5" height="16" rx="2" fill={L} />
      </g>
      {/* Media display with play control */}
      <g>
        <rect x="120" y="150" width="68" height="44" rx="5" fill={AL} />
        <rect x="123" y="153" width="62" height="38" rx="3" fill="#7FB0D9" />
        <path d="M123 178 L140 162 L156 178 Z" fill={L} opacity=".7" />
        <rect x="127" y="185" width="54" height="2.5" rx="1.2" fill="#FFFFFF" opacity=".6" />
        <rect x="127" y="185" width="22" height="2.5" rx="1.2" fill={P} />
        <circle cx="154" cy="170" r="11" fill={L} />
        <path d="M151 164 L160 170 L151 176 Z" fill="#FFFFFF" />
        <rect x="150" y="194" width="8" height="8" fill={AD} />
      </g>
      {/* Cropped photo */}
      <g>
        <rect x="216" y="152" width="60" height="46" rx="3" fill="#FFFFFF" stroke={S} />
        <rect x="220" y="156" width="52" height="38" fill="#D6ECF7" />
        <path d="M220 194 L220 182 L236 168 L248 180 L258 174 L272 184 L272 194 Z" fill={L} />
        <circle cx="262" cy="166" r="5" fill={P} />
        {[
          [214, 150, 1, 1],
          [278, 150, -1, 1],
          [214, 200, 1, -1],
          [278, 200, -1, -1],
        ].map(([x, y, sx, sy], i) => (
          <path key={i} d={`M${x} ${y + sy * 12} V${y} H${x + sx * 12}`} stroke={P} strokeWidth="3" fill="none" strokeLinecap="round" />
        ))}
      </g>
      {/* Shield */}
      <g>
        <path d="M338 148 C346 152 354 154 362 154 V176 C362 192 350 202 338 208 C326 202 314 192 314 176 V154 C322 154 330 152 338 148 Z" fill={AL} />
        <path d="M338 154 C345 157 351 159 357 159 V176 C357 189 348 197 338 202 C328 197 319 189 319 176 V159 C325 159 331 157 338 154 Z" fill={L} />
        <rect x="330" y="174" width="16" height="13" rx="3" fill="#FFFFFF" />
        <path d="M333 174 v-4 a5 5 0 0 1 10 0 v4" stroke="#DFE7EE" strokeWidth="2.4" fill="none" />
        <circle cx="338" cy="180" r="1.8" fill={P} />
      </g>
    </svg>
  )
}

function ProjectsFallback() {
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full">
      <path d="M0 330 L400 330" stroke={S} />
      {Array.from({ length: 5 }).map((_, i) => {
        const s = 1 - i * 0.16
        const tall = i % 2 === 0
        const w = (tall ? 92 : 108) * s
        const h = (tall ? 118 : 84) * s
        const x = 200 + (i % 2 === 0 ? -1 : 1) * (70 - i * 8) - w / 2
        const stand = (tall ? 40 : 62) * s
        const y = 330 - stand - h - i * 14
        return (
          <g key={i} opacity={1 - i * 0.14}>
            <ellipse cx={x + w / 2} cy={330 - i * 14} rx={20 * s} ry={4 * s} fill={AL} />
            <rect x={x + w / 2 - 2 * s} y={y + h} width={4 * s} height={stand} fill={AD} />
            <rect x={x} y={y} width={w} height={h} rx={3 * s} fill={i === 0 ? I : i % 3 === 1 ? AL : '#FFFFFF'} stroke={S} strokeWidth=".8" />
            <rect x={x + 5 * s} y={y + 5 * s} width={w - 10 * s} height={h - 10 * s} rx={2 * s} fill={i % 2 ? '#EAF4F8' : W} />
            <rect x={x + 12 * s} y={y + 14 * s} width={(w - 24 * s) * 0.6} height={6 * s} rx={3 * s} fill="#17212B" opacity=".7" />
            <rect x={x + 12 * s} y={y + 28 * s} width={w - 24 * s} height={h * 0.4} rx={3 * s} fill={i === 2 ? P : i % 3 === 0 ? L : '#FFFFFF'} opacity={i === 2 ? 0.7 : 1} />
          </g>
        )
      }).reverse()}
    </svg>
  )
}

/** The TQ mark with a faux-extrusion depth layer above a plinth, matching the 3D scene. */
function AboutFallback() {
  const parts = Object.keys(MARK_PATHS) as (keyof typeof MARK_PATHS)[]
  const fills = markFills('color-light')
  return (
    <svg viewBox="-160 -120 1340 1340" className="h-full w-full">
      <Shadow cx={505} cy={1120} rx={520} ry={70} o={0.18} />
      <ellipse cx="505" cy="1110" rx="470" ry="70" fill={AD} />
      <ellipse cx="505" cy="1092" rx="470" ry="70" fill={AL} />
      <ellipse cx="505" cy="1080" rx="410" ry="58" fill="#FAFCFD" stroke={S} strokeWidth="2" />
      <g transform="translate(505 470) scale(.78) translate(-505 -470)">
        <g transform="translate(22 16)">
          {parts.map((k) => (
            <path key={k} d={MARK_PATHS[k]} fill={k === 'ring' || k === 'tail' ? '#7D93A7' : '#00A9C4'} />
          ))}
        </g>
        {parts.map((k) => (
          <path key={k} d={MARK_PATHS[k]} fill={fills[k]} />
        ))}
      </g>
    </svg>
  )
}

/** Shared developer workstation: desk, two displays, chairs and a plant. */
function CareersFallback() {
  const chair = (x: number, fill: string, turned: boolean) => (
    <g>
      <line x1={x} y1="252" x2={x} y2="292" stroke={AD} strokeWidth="4" />
      <path d={`M${x - 22} 300 L${x} 292 L${x + 22} 300`} stroke={AL} strokeWidth="4" fill="none" strokeLinecap="round" />
      <rect x={x - 24} y="244" width="48" height="12" rx="6" fill={fill} />
      {turned ? <rect x={x - 20} y="200" width="40" height="40" rx="12" fill={fill} opacity=".85" /> : <rect x={x - 21} y="208" width="42" height="34" rx="12" fill={fill} />}
    </g>
  )
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full">
      <Shadow cx={200} cy={322} rx={180} ry={26} />
      <ellipse cx="200" cy="306" rx="172" ry="36" fill={AD} />
      <ellipse cx="200" cy="300" rx="172" ry="36" fill={AL} />
      <ellipse cx="200" cy="294" rx="158" ry="31" fill="#FAFCFD" stroke={S} strokeWidth=".8" />
      {/* Desk */}
      <rect x="92" y="196" width="10" height="92" fill={AD} />
      <rect x="298" y="196" width="10" height="92" fill={AD} />
      <rect x="60" y="186" width="280" height="12" rx="4" fill="#FBFDFE" stroke={S} strokeWidth=".8" />
      {/* Displays */}
      {[
        [80, 'code'],
        [210, 'web'],
      ].map(([x, kind]) => (
        <g key={x as number}>
          <rect x={(x as number) + 50} y="160" width="10" height="26" fill={AD} />
          <rect x={(x as number) + 38} y="182" width="34" height="5" rx="2" fill={AL} />
          <rect x={x as number} y="100" width="110" height="66" rx="4" fill={AL} />
          <rect x={(x as number) + 2} y="102" width="106" height="62" rx="3" fill={G} />
          {kind === 'code' ? (
            <g>
              <rect x="84" y="105" width="102" height="56" rx="2" fill="#FFFFFF" />
              <rect x="84" y="105" width="20" height="56" fill="#F4F8FA" />
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <rect key={i} x={110 + (i % 3) * 6} y={112 + i * 7.5} width={20 + ((i * 13) % 34)} height="3" rx="1.5" fill={i % 3 === 0 ? L : '#7FB0D9'} />
              ))}
            </g>
          ) : (
            <Ui x={214} y={105} w={102} h={56} />
          )}
        </g>
      ))}
      {/* Keyboards, mug, plant */}
      <rect x="110" y="180" width="50" height="5" rx="2" fill={AL} />
      <rect x="240" y="180" width="50" height="5" rx="2" fill={AL} />
      <rect x="196" y="172" width="9" height="12" rx="2" fill="#FFFFFF" stroke={S} strokeWidth=".6" />
      <path d="M318 184 h16 l-2 -14 h-12 z" fill="#E6E2DA" />
      <path d="M326 170 c-6 -10 -10 -14 -12 -20 M326 170 c2 -10 4 -16 2 -24 M326 170 c6 -8 10 -12 14 -16" stroke="#5E8C6A" strokeWidth="3" fill="none" strokeLinecap="round" />
      {/* Chairs: one tucked in, one turned out in welcome */}
      {chair(268, L, false)}
      {chair(118, '#D9E8F1', true)}
    </svg>
  )
}

/** Two speech bubbles linked by a signal arc. */
function ContactFallback() {
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full">
      <Shadow cx={200} cy={330} rx={160} ry={22} />
      <ellipse cx="200" cy="324" rx="150" ry="26" fill={AL} />
      <ellipse cx="200" cy="316" rx="134" ry="22" fill="#FAFCFD" stroke={S} strokeWidth=".8" />
      <ellipse cx="200" cy="316" rx="90" ry="14" fill="none" stroke={P} opacity=".35" />
      <path d="M170 168 C 190 100, 250 92, 268 118" fill="none" stroke={LN} strokeWidth="1.6" />
      <circle cx="226" cy="104" r="4" fill={P} />
      {/* You */}
      <path d="M84 170 h96 a30 30 0 0 1 30 30 v24 a30 30 0 0 1 -30 30 h-62 l-26 22 l6 -22 h-14 a30 30 0 0 1 -30 -30 v-24 a30 30 0 0 1 30 -30 z" fill="#FFFFFF" stroke={S} />
      <circle cx="108" cy="214" r="8" fill={L} />
      <circle cx="134" cy="214" r="8" fill={L} />
      <circle cx="160" cy="214" r="8" fill={P} />
      {/* Us */}
      <path d="M244 104 h70 a24 24 0 0 1 24 24 v18 a24 24 0 0 1 -24 24 h-6 l6 18 l-22 -18 h-48 a24 24 0 0 1 -24 -24 v-18 a24 24 0 0 1 24 -24 z" fill={L} />
      <rect x="244" y="124" width="56" height="8" rx="4" fill="#FFFFFF" />
      <rect x="244" y="142" width="36" height="8" rx="4" fill="#FFFFFF" />
      <circle cx="306" cy="146" r="5" fill={P} />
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
    // Projects: the WebGL camera frames the gallery right of the headline; the still matches.
    <div className={`flex h-full w-full items-center ${name === 'projects' ? 'justify-end opacity-80 max-lg:opacity-40 lg:pr-[4%]' : 'justify-center'}`} aria-hidden="true">
      <div className="aspect-square h-full max-h-full max-w-full">
        <C />
      </div>
    </div>
  )
}
