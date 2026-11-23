import { useFrame } from '@react-three/fiber'
import { useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'

import { FitCamera, Parallax, SoftShadow, Stage, ease, useMaterials, type SceneProps } from '../common'
import { bodyGeometry, discGeometry, frameGeometry, normalizeUVs, panelGeometry, pedestalGeometry, useGeometry } from '../geometry'
import { drawDocumentPage, drawPhotoEdit, drawVideoFrame, useCanvasTexture, useScreenMaterial } from '../textures'

/**
 * PRODUCTS — "Product presentation".
 * A launch stage presenting Tavqen's own product families as sculpted
 * objects on pedestals: a fanned stack of document pages (PDF), a media
 * display with a play control (video player), a photograph in a crop frame
 * (image tool) and a lacquered shield with a padlock (privacy / VPN).
 * Generic iconography only: no product screenshots, names or features are
 * implied. Objects turn slowly; hovering one brings it round to face you.
 */
type Kind = 'document' | 'media' | 'image' | 'shield'

const PRODUCTS: { kind: Kind; pos: [number, number, number]; h: number; phase: number }[] = [
  { kind: 'document', pos: [-2.8, 0, 0.3], h: 0.72, phase: 0 },
  { kind: 'media', pos: [-0.93, 0, -0.3], h: 1.02, phase: 1.1 },
  { kind: 'image', pos: [0.93, 0, -0.3], h: 1.02, phase: 2.2 },
  { kind: 'shield', pos: [2.8, 0, 0.3], h: 0.72, phase: 3.3 },
]

/* ------------------------------------------------------------------ */
/* Objects (each roughly 1 × 1, centred on its own origin)              */
/* ------------------------------------------------------------------ */

const PAGE = { w: 0.8, h: 1.04, ear: 0.2 }

/** Page outline with a dog-eared top-right corner. */
function pageShape(): THREE.Shape {
  const { w, h, ear } = PAGE
  const r = 0.035
  const s = new THREE.Shape()
  s.moveTo(-w / 2 + r, -h / 2)
  s.lineTo(w / 2 - r, -h / 2)
  s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r)
  s.lineTo(w / 2, h / 2 - ear)
  s.lineTo(w / 2 - ear, h / 2)
  s.lineTo(-w / 2 + r, h / 2)
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r)
  s.lineTo(-w / 2, -h / 2 + r)
  s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2)
  return s
}

function DocumentStack() {
  const m = useMaterials()
  const sheet = useGeometry(() => {
    const g = new THREE.ExtrudeGeometry(pageShape(), { depth: 0.012, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: 6 })
    g.translate(0, 0, -0.012)
    return g
  }, [])
  const face = useGeometry(() => normalizeUVs(new THREE.ShapeGeometry(pageShape(), 6)), [])
  const ear = useGeometry(() => {
    const { w, h, ear: e } = PAGE
    const s = new THREE.Shape([new THREE.Vector2(w / 2 - e, h / 2), new THREE.Vector2(w / 2 - e, h / 2 - e + 0.012), new THREE.Vector2(w / 2 - 0.012, h / 2 - e)])
    return new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2 })
  }, [])
  const tab = useGeometry(() => bodyGeometry(0.1, 0.3, 0.03, 0.03, 0.008), [])
  const tex = useCanvasTexture(drawDocumentPage, 420, 546, 'doc')
  const page = useScreenMaterial(tex, 0.94)
  return (
    <group>
      {/* Pages fanned back */}
      <mesh geometry={sheet} position={[0.12, 0.05, -0.12]} rotation-z={-0.1} material={m.ice} castShadow receiveShadow />
      <mesh geometry={sheet} position={[0.06, 0.025, -0.06]} rotation-z={-0.05} material={m.gloss} castShadow receiveShadow />
      <group>
        <mesh geometry={sheet} material={m.gloss} castShadow receiveShadow />
        <mesh geometry={face} position-z={0.0065} material={page} />
        <mesh geometry={ear} position-z={0.008} material={m.ice} castShadow />
        {/* Ocean bookmark tab */}
        <mesh geometry={tab} position={[-PAGE.w / 2 - 0.02, 0.22, -0.02]} material={m.ocean} castShadow />
      </group>
    </group>
  )
}

function MediaDisplay({ quality }: { quality: SceneProps['quality'] }) {
  const m = useMaterials()
  const W = 1.34
  const H = 0.84
  const body = useGeometry(() => bodyGeometry(W, H, 0.07, 0.09, 0.02, quality === 'high' ? 10 : 6), [quality])
  const glass = useGeometry(() => panelGeometry(W - 0.03, H - 0.03, 0.075), [])
  const screenGeo = useGeometry(() => panelGeometry(W - 0.12, H - 0.12, 0.03), [])
  const disc = useGeometry(() => discGeometry(0.2, 0.07, 0.03, 64).rotateX(Math.PI / 2), [])
  const play = useGeometry(() => {
    const s = new THREE.Shape([new THREE.Vector2(-0.055, -0.08), new THREE.Vector2(0.09, 0), new THREE.Vector2(-0.055, 0.08)])
    return new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 3 })
  }, [])
  const stand = useGeometry(() => bodyGeometry(0.42, 0.24, 0.05, 0.06, 0.012), [])
  const tex = useCanvasTexture(drawVideoFrame, 640, 400, 'video')
  const screen = useScreenMaterial(tex)
  return (
    <group>
      <mesh geometry={body} material={m.aluminum} castShadow receiveShadow />
      <mesh geometry={glass} position-z={0.0358} material={m.graphite} />
      <mesh geometry={screenGeo} position-z={0.0366} material={screen} />
      {/* Floating play control */}
      <group position={[0, 0.03, 0.2]}>
        <mesh geometry={disc} material={m.ocean} castShadow />
        <mesh geometry={play} position={[0.01, 0, 0.075]} material={m.gloss} castShadow />
      </group>
      <mesh geometry={stand} position={[0, -H / 2 - 0.1, -0.02]} rotation-x={-Math.PI / 2} material={m.brushed} castShadow />
      <mesh position={[0, -H / 2 - 0.04, -0.02]} material={m.brushed} castShadow>
        <boxGeometry args={[0.08, 0.1, 0.04]} />
      </mesh>
    </group>
  )
}

function CroppedPhoto() {
  const m = useMaterials()
  const W = 1.1
  const H = 0.86
  const frame = useGeometry(() => frameGeometry(W, H, 0.06, 0.07, 0.03, 0.012), [])
  const print = useGeometry(() => panelGeometry(W - 0.1, H - 0.1, 0.01), [])
  const backing = useGeometry(() => bodyGeometry(W - 0.02, H - 0.02, 0.03, 0.03, 0.008), [])
  /** One L-shaped crop handle; mirrored to the four corners. */
  const corner = useGeometry(() => {
    const a = 0.2
    const t = 0.035
    const s = new THREE.Shape()
    s.moveTo(0, 0)
    s.lineTo(a, 0)
    s.lineTo(a, -t)
    s.lineTo(-t, -t)
    s.lineTo(-t, a)
    s.lineTo(0, a)
    s.closePath()
    return new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2 })
  }, [])
  const tex = useCanvasTexture(drawPhotoEdit, 600, 470, 'photo')
  const photo = useScreenMaterial(tex, 0.95)
  const cx = W / 2 - 0.02
  const cy = H / 2 - 0.02
  return (
    <group>
      <mesh geometry={backing} position-z={-0.02} material={m.matte} castShadow />
      <mesh geometry={print} position-z={0.0} material={photo} />
      <mesh geometry={frame} position-z={0.01} material={m.gloss} castShadow />
      {/* Crop handles float just in front of the print */}
      {[
        [-1, 1],
        [1, 1],
        [1, -1],
        [-1, -1],
      ].map(([sx, sy]) => (
        <mesh key={`${sx}${sy}`} geometry={corner} position={[sx * cx, sy * cy, 0.1]} scale={[-sx, -sy, 1]} material={m.cyan} castShadow />
      ))}
    </group>
  )
}

function shieldShape(scale = 1): THREE.Shape {
  const s = new THREE.Shape()
  const k = scale
  s.moveTo(0, 0.56 * k)
  s.bezierCurveTo(0.16 * k, 0.47 * k, 0.32 * k, 0.45 * k, 0.44 * k, 0.45 * k)
  s.lineTo(0.44 * k, 0.04 * k)
  s.bezierCurveTo(0.44 * k, -0.26 * k, 0.22 * k, -0.44 * k, 0, -0.56 * k)
  s.bezierCurveTo(-0.22 * k, -0.44 * k, -0.44 * k, -0.26 * k, -0.44 * k, 0.04 * k)
  s.lineTo(-0.44 * k, 0.45 * k)
  s.bezierCurveTo(-0.32 * k, 0.45 * k, -0.16 * k, 0.47 * k, 0, 0.56 * k)
  return s
}

function Shield() {
  const m = useMaterials()
  const outer = useGeometry(() => {
    const g = new THREE.ExtrudeGeometry(shieldShape(1), { depth: 0.08, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 5, curveSegments: 24 })
    g.translate(0, 0, -0.04)
    return g
  }, [])
  const inner = useGeometry(() => {
    const g = new THREE.ExtrudeGeometry(shieldShape(0.84), { depth: 0.06, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 5, curveSegments: 24 })
    g.translate(0, 0, 0.02)
    return g
  }, [])
  const lockBody = useGeometry(() => bodyGeometry(0.3, 0.24, 0.08, 0.05, 0.02), [])
  return (
    <group>
      <mesh geometry={outer} material={m.brushed} castShadow receiveShadow />
      <mesh geometry={inner} material={m.ocean} castShadow receiveShadow />
      {/* Padlock */}
      <group position={[0, -0.04, 0.15]}>
        <mesh geometry={lockBody} material={m.gloss} castShadow />
        <mesh position={[0, 0.12, 0]} material={m.chrome} castShadow>
          <torusGeometry args={[0.09, 0.022, 14, 32, Math.PI]} />
        </mesh>
        <mesh position={[0, -0.01, 0.042]} material={m.cyan}>
          <circleGeometry args={[0.028, 24]} />
        </mesh>
      </group>
    </group>
  )
}

const OBJECTS: Record<Kind, (p: { quality: SceneProps['quality'] }) => ReactNode> = {
  document: () => <DocumentStack />,
  media: ({ quality }) => <MediaDisplay quality={quality} />,
  image: () => <CroppedPhoto />,
  shield: () => <Shield />,
}

/* ------------------------------------------------------------------ */

function Showcase({ index, reducedMotion, quality }: { index: number; reducedMotion: boolean; quality: SceneProps['quality'] }) {
  const m = useMaterials()
  const p = PRODUCTS[index]
  const objRef = useRef<THREE.Group>(null)
  const [hover, setHover] = useState(false)
  const pedestal = useGeometry(() => pedestalGeometry(0.62, 0.7, p.h, 0.05, quality === 'high' ? 96 : 64), [p.h, quality])
  const cap = useGeometry(() => discGeometry(0.66, 0.035, 0.015, 96), [])
  const hoverY = p.h + 0.86

  useFrame((state, delta) => {
    const g = objRef.current
    if (!g) return
    const t = state.clock.elapsedTime
    const facing = -p.pos[0] * 0.1 // turn slightly toward the centre
    const turn = hover ? facing : facing + (reducedMotion ? 0 : Math.sin(t * 0.4 + p.phase) * 0.38)
    g.rotation.y = ease(g.rotation.y, turn, hover ? 5 : 2, delta, reducedMotion)
    g.rotation.x = ease(g.rotation.x, hover ? -0.04 : -0.1, 3, delta, reducedMotion)
    g.position.y = ease(g.position.y, hoverY + (hover ? 0.12 : 0) + (reducedMotion ? 0 : Math.sin(t * 0.8 + p.phase) * 0.05), 4, delta, reducedMotion)
  })

  return (
    <group position={p.pos}>
      <mesh geometry={pedestal} material={m.matte} castShadow receiveShadow />
      <mesh geometry={cap} position-y={p.h - 0.012} material={m.brushed} receiveShadow />
      <mesh position-y={p.h + 0.025} rotation-x={-Math.PI / 2} material={m.inlay}>
        <ringGeometry args={[0.52, 0.532, 96]} />
      </mesh>
      <group
        ref={objRef}
        position-y={hoverY}
        onPointerOver={(e) => {
          e.stopPropagation()
          setHover(true)
        }}
        onPointerOut={() => setHover(false)}
      >
        {OBJECTS[p.kind]({ quality })}
      </group>
      {quality === 'high' && <SoftShadow quality={quality} y={p.h + 0.03} scale={1.5} opacity={0.3} blur={2.2} far={1.4} />}
    </group>
  )
}

function Presentation({ progress, reducedMotion, quality }: Pick<SceneProps, 'progress' | 'reducedMotion' | 'quality'>) {
  const m = useMaterials()
  const group = useRef<THREE.Group>(null)
  const stage = useGeometry(() => bodyGeometry(7.8, 2.9, 0.14, 0.7, 0.04, 16), [])
  const plinth = useGeometry(() => bodyGeometry(7.5, 2.6, 0.1, 0.6, 0.03, 16), [])
  useFrame((state, delta) => {
    if (!group.current) return
    const t = state.clock.elapsedTime
    group.current.rotation.y = ease(group.current.rotation.y, (reducedMotion ? 0 : Math.sin(t * 0.14) * 0.07) - progress.current * 0.35, 2, delta, reducedMotion)
  })
  return (
    <group ref={group}>
      <mesh geometry={plinth} rotation-x={-Math.PI / 2} position-y={-0.19} material={m.brushed} castShadow receiveShadow />
      <mesh geometry={stage} rotation-x={-Math.PI / 2} position-y={-0.07} material={m.matte} receiveShadow />
      {PRODUCTS.map((_, i) => (
        <Showcase key={i} index={i} reducedMotion={reducedMotion} quality={quality} />
      ))}
      <SoftShadow quality={quality} y={0.002} scale={8.2} opacity={0.4} blur={2.4} far={1.2} />
    </group>
  )
}

export default function ProductsScene({ frameloop, quality, progress, reducedMotion }: SceneProps) {
  return (
    <Stage
      frameloop={frameloop}
      quality={quality}
      fov={30}
      shadowExtent={5}
      label="Four product objects on white pedestals — a stack of document pages, a media display with a play button, a photo in a crop frame and a shield with a padlock — representing Tavqen's own products"
    >
      <FitCamera width={8.1} height={3.6} target={[0, 1.1, 0]} pitch={0.2} margin={1.02} />
      <Parallax reducedMotion={reducedMotion} strength={0.12}>
        <Presentation progress={progress} reducedMotion={reducedMotion} quality={quality} />
      </Parallax>
      <SoftShadow quality={quality} y={-0.24} scale={10.5} opacity={0.22} blur={2.8} far={0.8} frames={1} />
    </Stage>
  )
}
