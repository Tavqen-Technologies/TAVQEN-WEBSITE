import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'

import { FitCamera, Parallax, SoftShadow, Stage, ease, type SceneProps } from '../common'
import { InterfacePanel, Laptop, Monitor, Phone, Platform, Tablet } from '../models/devices'
import { drawCodeEditor } from '../textures'

/**
 * HOME — "Digital ecosystem".
 * A product-render composition of everything Tavqen builds for: a desktop
 * display open in a code editor (where the work happens), a laptop running a
 * web dashboard, a tablet on a stand and a docked phone, grounded on a
 * two-tier platform. A terminal and an analytics card float behind, tying the
 * devices into one system. On load the display wakes and the laptop lid
 * opens; afterwards the platform turns very slowly, scroll tilts it away and
 * the pointer steers it gently.
 */
const OPEN = 0.26 // final lid lean (radians back from vertical)
const CLOSED = -1.25

function Ecosystem({ progress, reducedMotion, quality }: Pick<SceneProps, 'progress' | 'reducedMotion' | 'quality'>) {
  const group = useRef<THREE.Group>(null)
  const lid = useRef<number>(reducedMotion || quality === 'low' ? OPEN : CLOSED)
  const start = useRef<number | null>(null)
  const power = useRef(reducedMotion ? 1 : 0)

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime
    if (start.current === null) start.current = t
    const since = t - start.current
    // Lid opens after a short beat.
    power.current = ease(power.current, since > 0.2 ? 1 : 0, 2.4, delta, reducedMotion)
    if (since > 0.35) lid.current = ease(lid.current, OPEN, 2.6, delta, reducedMotion)
    const p = progress.current
    if (group.current) {
      const sway = reducedMotion ? 0 : Math.sin(t * 0.16) * 0.1
      group.current.rotation.y = ease(group.current.rotation.y, -0.16 + sway - p * 0.35, 2, delta, reducedMotion)
      group.current.rotation.x = ease(group.current.rotation.x, p * 0.12, 2, delta, reducedMotion)
      group.current.position.y = ease(group.current.position.y, p * 0.35, 2, delta, reducedMotion)
    }
  })

  return (
    <group ref={group}>
      <Platform radius={4.05} quality={quality} />
      <group position={[0.15, 0, -1.75]}>
        <Monitor draw={drawCodeEditor} artKey="editor" quality={quality} width={5.0} height={2.95} lift={1.5} powerRef={power} />
      </group>
      <group position={[-1.45, 0, 0.75]} rotation-y={0.32}>
        <Laptop openRef={lid} quality={quality} />
      </group>
      <group position={[2.55, 0, 0.15]} rotation-y={-0.48}>
        <Tablet quality={quality} />
      </group>
      <group position={[1.05, 0, 1.75]} rotation-y={-0.22}>
        <Phone quality={quality} />
      </group>
      <InterfacePanel kind="terminal" width={1.5} height={1.04} position={[-3.05, 3.85, -2.1]} rotation-y={0.34} floatPhase={0} reducedMotion={reducedMotion} />
      <InterfacePanel kind="chart" width={1.4} height={1.0} position={[3.2, 3.55, -1.85]} rotation-y={-0.34} floatPhase={1.7} reducedMotion={reducedMotion} />
      {/* Contact shadow on the platform's top face; rotates with the composition. */}
      <SoftShadow quality={quality} y={0.002} scale={8.2} opacity={0.5} blur={2} far={1.6} frames={quality === 'low' ? 2 : undefined} />
    </group>
  )
}

export default function HomeScene({ frameloop, quality, progress, reducedMotion }: SceneProps) {
  return (
    <Stage
      frameloop={frameloop}
      quality={quality}
      fov={30}
      shadowExtent={5}
      label="A desktop display showing a code editor, a laptop, a tablet on a stand and a docked phone on a white and silver platform, with a floating terminal and analytics card: Tavqen's digital ecosystem"
    >
      <FitCamera width={8.5} height={5.5} target={[0, 2.0, 0]} pitch={0.28} margin={1.02} />
      <Parallax reducedMotion={reducedMotion} strength={0.14}>
        <Ecosystem progress={progress} reducedMotion={reducedMotion} quality={quality} />
      </Parallax>
      {/* The platform is round, so its own ground shadow never needs re-rendering. */}
      <SoftShadow quality={quality} y={-0.3} scale={11} opacity={0.28} blur={2.8} far={1.2} frames={1} />
    </Stage>
  )
}
