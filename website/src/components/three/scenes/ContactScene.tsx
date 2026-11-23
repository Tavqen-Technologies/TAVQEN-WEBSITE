import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'

import { FitCamera, Parallax, SoftShadow, Stage, ease, palette, useMaterials, type SceneProps } from '../common'
import { bodyGeometry, discGeometry, useGeometry } from '../geometry'

/**
 * CONTACT — "Conversation".
 * Two speech bubbles — yours in porcelain with a typing indicator, ours in
 * ocean lacquer with a reply — float above a quiet plinth. A fine signal arc
 * links them and a pulse travels across; each arrival sends a soft ripple
 * across the plinth. Minimal and calm: one conversation.
 */
const RIPPLES = 3
const YOU: [number, number, number] = [-0.95, 1.2, 0.25]
const US: [number, number, number] = [1.05, 2.25, -0.35]

/** Rounded speech-bubble outline with a tail on the bottom edge (single path, so faces never overlap). */
function bubbleShape(w: number, h: number, r: number, tail: 'left' | 'right'): THREE.Shape {
  const x0 = -w / 2
  const y0 = -h / 2
  const pts: [number, number][] = []
  const arc = (cx: number, cy: number, a0: number, a1: number) => {
    for (let i = 0; i <= 8; i++) {
      const a = a0 + ((a1 - a0) * i) / 8
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
    }
  }
  pts.push([x0 + r, y0])
  pts.push([x0 + w * 0.2, y0])
  pts.push([x0 + w * 0.1, y0 - h * 0.3])
  pts.push([x0 + w * 0.38, y0])
  pts.push([x0 + w - r, y0])
  arc(x0 + w - r, y0 + r, -Math.PI / 2, 0)
  arc(x0 + w - r, y0 + h - r, 0, Math.PI / 2)
  arc(x0 + r, y0 + h - r, Math.PI / 2, Math.PI)
  arc(x0 + r, y0 + r, Math.PI, Math.PI * 1.5)
  const flip = tail === 'right' ? -1 : 1
  const v = pts.map(([x, y]) => new THREE.Vector2(x * flip, y))
  if (flip < 0) v.reverse()
  return new THREE.Shape(v)
}

function bubbleGeometry(w: number, h: number, r: number, depth: number, tail: 'left' | 'right') {
  const bevel = depth * 0.32
  const g = new THREE.ExtrudeGeometry(bubbleShape(w - bevel * 2, h - bevel * 2, r - bevel, tail), {
    depth: depth - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 6,
    curveSegments: 12,
  })
  g.translate(0, 0, -(depth - bevel * 2) / 2)
  g.computeVertexNormals()
  return g
}

function Ripples({ reducedMotion, phase }: { reducedMotion: boolean; phase: React.RefObject<number> }) {
  const refs = useRef<(THREE.Mesh | null)[]>([])
  const mats = useMemo(
    () => Array.from({ length: RIPPLES }, () => new THREE.MeshBasicMaterial({ color: palette.cyanDeep, transparent: true, opacity: 0, depthWrite: false })),
    [],
  )
  useEffect(() => () => mats.forEach((mat) => mat.dispose()), [mats])
  useFrame(() => {
    const t = reducedMotion ? 0.35 : phase.current
    refs.current.forEach((mesh, i) => {
      if (!mesh) return
      const k = (t + i / RIPPLES) % 1
      mesh.scale.setScalar(0.35 + k * 1.25)
      mats[i].opacity = (1 - k) * 0.32
    })
  })
  return (
    <group position-y={0.004}>
      {mats.map((mat, i) => (
        <mesh
          key={i}
          ref={(el) => {
            refs.current[i] = el
          }}
          rotation-x={-Math.PI / 2}
          material={mat}
        >
          <ringGeometry args={[0.97, 1.0, 128]} />
        </mesh>
      ))}
    </group>
  )
}

function Conversation({ progress, reducedMotion, quality }: Pick<SceneProps, 'progress' | 'reducedMotion' | 'quality'>) {
  const m = useMaterials()
  const root = useRef<THREE.Group>(null)
  const you = useRef<THREE.Group>(null)
  const us = useRef<THREE.Group>(null)
  const dots = useRef<(THREE.Mesh | null)[]>([])
  const pulse = useRef<THREE.Mesh>(null)
  const ripplePhase = useRef(0)

  const youGeo = useGeometry(() => bubbleGeometry(1.9, 1.22, 0.44, 0.34, 'left'), [])
  const usGeo = useGeometry(() => bubbleGeometry(1.5, 0.96, 0.36, 0.28, 'right'), [])
  const lineA = useGeometry(() => bodyGeometry(0.86, 0.11, 0.05, 0.055, 0.015), [])
  const lineB = useGeometry(() => bodyGeometry(0.56, 0.11, 0.05, 0.055, 0.015), [])
  const plinth = useGeometry(() => discGeometry(2.05, 0.14, 0.05, quality === 'high' ? 128 : 72), [quality])
  const plinthTop = useGeometry(() => discGeometry(1.84, 0.06, 0.03, quality === 'high' ? 128 : 72), [quality])

  const { curve, tube } = useMemo(() => {
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(YOU[0] + 0.7, YOU[1] + 0.62, YOU[2]),
      new THREE.Vector3(-0.1, 2.75, 0.05),
      new THREE.Vector3(US[0] - 0.62, US[1] + 0.25, US[2]),
    ])
    return { curve: c, tube: new THREE.TubeGeometry(c, 80, 0.008, 8, false) }
  }, [])
  useEffect(() => () => tube.dispose(), [tube])

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime
    const k = reducedMotion ? 0.6 : (t * 0.28) % 1
    ripplePhase.current = reducedMotion ? 0.35 : t * 0.3
    if (pulse.current) {
      pulse.current.position.copy(curve.getPointAt(k))
      pulse.current.scale.setScalar(0.5 + Math.sin(k * Math.PI) * 0.7)
    }
    if (you.current) {
      you.current.position.y = ease(you.current.position.y, YOU[1] + (reducedMotion ? 0 : Math.sin(t * 0.8) * 0.05), 4, delta, reducedMotion)
      you.current.rotation.y = ease(you.current.rotation.y, 0.28 + (reducedMotion ? 0 : Math.sin(t * 0.4) * 0.06), 3, delta, reducedMotion)
    }
    if (us.current) {
      const arrive = reducedMotion ? 0 : Math.max(0, 1 - Math.abs(k - 0.98) * 12)
      us.current.position.y = ease(us.current.position.y, US[1] + (reducedMotion ? 0 : Math.sin(t * 0.8 + 1.6) * 0.05), 4, delta, reducedMotion)
      us.current.rotation.y = ease(us.current.rotation.y, -0.3 + (reducedMotion ? 0 : Math.sin(t * 0.4 + 1) * 0.06), 3, delta, reducedMotion)
      us.current.scale.setScalar(ease(us.current.scale.x, 1 + arrive * 0.04, 8, delta, reducedMotion))
    }
    dots.current.forEach((d, i) => {
      if (!d) return
      d.position.y = reducedMotion ? 0 : Math.max(0, Math.sin(t * 5 - i * 0.7)) * 0.06
    })
    if (root.current) root.current.rotation.y = ease(root.current.rotation.y, -progress.current * 0.4, 2, delta, reducedMotion)
  })

  return (
    <group ref={root}>
      <group position-y={-0.2}>
        <mesh geometry={plinth} material={m.brushed} castShadow receiveShadow />
        <mesh geometry={plinthTop} position-y={0.14} material={m.matte} receiveShadow />
      </group>
      <Ripples reducedMotion={reducedMotion} phase={ripplePhase} />

      <group ref={you} position={YOU}>
        <mesh geometry={youGeo} material={m.gloss} castShadow receiveShadow />
        {[-0.38, 0, 0.38].map((x, i) => (
          <group key={x} position={[x, 0.04, 0.17]}>
            <mesh
              ref={(el) => {
                dots.current[i] = el
              }}
              material={i === 2 ? m.cyan : m.ocean}
              castShadow
            >
              <sphereGeometry args={[0.1, 32, 32]} />
            </mesh>
          </group>
        ))}
      </group>

      <group ref={us} position={US}>
        <mesh geometry={usGeo} material={m.ocean} castShadow receiveShadow />
        <mesh geometry={lineA} position={[-0.08, 0.13, 0.14]} material={m.gloss} />
        <mesh geometry={lineB} position={[-0.23, -0.11, 0.14]} material={m.gloss} />
        <mesh position={[0.42, -0.11, 0.14]} material={m.cyan}>
          <sphereGeometry args={[0.065, 24, 24]} />
        </mesh>
      </group>

      <mesh geometry={tube} material={m.line} />
      <mesh ref={pulse} material={m.glow}>
        <sphereGeometry args={[0.05, 20, 20]} />
      </mesh>
      <SoftShadow quality={quality} y={0.002} scale={4} opacity={0.36} blur={2.6} far={3} />
    </group>
  )
}

export default function ContactScene({ frameloop, quality, progress, reducedMotion }: SceneProps) {
  return (
    <Stage
      frameloop={frameloop}
      quality={quality}
      fov={30}
      shadowExtent={4}
      label="Two speech bubbles, one typing and one replying, linked by a signal arc above a white plinth, representing conversation"
    >
      <FitCamera width={4.9} height={3.6} target={[0, 1.45, 0]} pitch={0.16} margin={1.02} />
      <Parallax reducedMotion={reducedMotion} strength={0.14}>
        <Conversation progress={progress} reducedMotion={reducedMotion} quality={quality} />
      </Parallax>
      <SoftShadow quality={quality} y={-0.2} scale={6} opacity={0.2} blur={2.6} far={0.5} frames={1} />
    </Stage>
  )
}
