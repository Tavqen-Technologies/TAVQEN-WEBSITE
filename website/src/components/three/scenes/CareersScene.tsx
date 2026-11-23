import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'

import { FitCamera, Parallax, SoftShadow, Stage, ease, type SceneProps } from '../common'
import { ASSETS, Asset } from '../models/assets'
import { Desk, DeskKeyboard, Monitor, Mouse, Mug, OfficeChair, Phone, Platform } from '../models/devices'
import { drawBrowserApp, drawCodeEditor } from '../textures'

/**
 * CAREERS — "Shared workstation".
 * A two-person developer desk on a white platform: one display open in a code
 * editor, the other on the web app being built, keyboards, a phone, a mug and
 * a potted succulent (Poly Haven, CC0). One chair is tucked in at its desk;
 * the other has been pulled out and turned toward you — a seat waiting for
 * the next person to join. On load the displays wake one after another and the
 * empty chair rolls into place.
 *
 * Furniture is modelled at real proportions (1 unit ≈ 10 cm) and scaled into
 * the platform's world units.
 */
const K = 0.25
const DESK_H = 7.3

function useFabric(color: string, sheen: number) {
  const mat = useMemo(
    () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.86, sheen, sheenRoughness: 0.6, sheenColor: new THREE.Color('#ffffff') }),
    [color, sheen],
  )
  useEffect(() => () => mat.dispose(), [mat])
  return mat
}

function Workstation({ progress, reducedMotion, quality }: Pick<SceneProps, 'progress' | 'reducedMotion' | 'quality'>) {
  const root = useRef<THREE.Group>(null)
  const chair = useRef<THREE.Group>(null)
  const powerA = useRef(reducedMotion ? 1 : 0)
  const powerB = useRef(reducedMotion ? 1 : 0)
  const start = useRef<number | null>(null)
  const ice = useFabric('#d9e8f1', 0.9)
  const ocean = useFabric('#1a68a6', 0.5)

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime
    if (start.current === null) start.current = t
    const since = t - start.current
    powerA.current = ease(powerA.current, since > 0.5 ? 1 : 0, 3, delta, reducedMotion)
    powerB.current = ease(powerB.current, since > 1.1 ? 1 : 0, 3, delta, reducedMotion)
    if (chair.current) {
      chair.current.position.z = ease(chair.current.position.z, 4.9, 2.2, delta, reducedMotion)
      chair.current.rotation.y = ease(chair.current.rotation.y, 0.55, 2.2, delta, reducedMotion)
    }
    if (root.current) {
      const sway = reducedMotion ? 0 : Math.sin(t * 0.14) * 0.09
      root.current.rotation.y = ease(root.current.rotation.y, -0.32 + sway - progress.current * 0.4, 2, delta, reducedMotion)
    }
  })

  return (
    <group ref={root}>
      <Platform radius={3.05} quality={quality} />
      <group scale={K} position-z={0.1}>
        <group position-z={-1.2}>
          <Desk quality={quality} />
          {/* Left station: code editor */}
          <group position={[-3.45, DESK_H, -1.4]} rotation-y={0.1}>
            <Monitor draw={drawCodeEditor} artKey="editor" quality={quality} powerRef={powerA} />
          </group>
          <group position={[-3.45, DESK_H, 1.25]}>
            <DeskKeyboard quality={quality} />
          </group>
          <group position={[-1.3, DESK_H, 1.35]} rotation-y={-0.12}>
            <Mouse />
          </group>
          {/* Right station: the web app being built */}
          <group position={[3.45, DESK_H, -1.4]} rotation-y={-0.1}>
            <Monitor draw={drawBrowserApp} artKey="browser" quality={quality} powerRef={powerB} />
          </group>
          <group position={[3.45, DESK_H, 1.25]}>
            <DeskKeyboard quality={quality} />
          </group>
          <group position={[5.6, DESK_H, 1.4]} rotation-y={0.1}>
            <Mouse />
          </group>
          {/* Shared middle: phone under test and a mug */}
          <group position={[0.2, DESK_H + 0.04, 0.9]} rotation={[-Math.PI / 2, 0, -0.35]}>
            <Phone quality={quality} docked={false} />
          </group>
          <group position={[-0.25, DESK_H, -1.9]}>
            <Mug />
          </group>
          {/* Pre-built asset: potted succulent (desktop only; mobile keeps the scene light). */}
          {quality === 'high' && <Asset url={ASSETS.pottedSucculent} position={[6.25, DESK_H, -2.7]} scale={10} rotation-y={0.6} />}
        </group>
        {/* Tucked-in chair at the right station */}
        <group position={[3.5, 0, 3.4]} rotation-y={Math.PI - 0.08}>
          <OfficeChair quality={quality} fabric={ocean} />
        </group>
        {/* The empty chair, pulled out and turned toward the viewer */}
        <group ref={chair} position={[-4.4, 0, reducedMotion ? 4.9 : 2.6]} rotation-y={reducedMotion ? 0.55 : Math.PI - 0.1}>
          <OfficeChair quality={quality} fabric={ice} />
        </group>
      </group>
      <SoftShadow quality={quality} y={0.002} scale={6.2} opacity={0.5} blur={2.2} far={2.4} frames={quality === 'low' ? 200 : undefined} />
    </group>
  )
}

export default function CareersScene({ frameloop, quality, progress, reducedMotion }: SceneProps) {
  return (
    <Stage
      frameloop={frameloop}
      quality={quality}
      fov={30}
      shadowExtent={4.5}
      label="A shared developer workstation: two displays showing code and a web app, keyboards, office chairs and a plant, with one chair turned out in welcome"
    >
      <FitCamera width={6.6} height={3.9} target={[0, 1.3, 0]} pitch={0.34} margin={1.02} />
      <Parallax reducedMotion={reducedMotion} strength={0.12}>
        <Workstation progress={progress} reducedMotion={reducedMotion} quality={quality} />
      </Parallax>
      <SoftShadow quality={quality} y={-0.3} scale={8.4} opacity={0.24} blur={2.8} far={1} frames={1} />
    </Stage>
  )
}
