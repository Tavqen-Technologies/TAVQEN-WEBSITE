import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'

import { SoftShadow, Stage, ease, useMaterials, type SceneProps } from '../common'
import { bodyGeometry, discGeometry, frameGeometry, panelGeometry, pedestalGeometry, useGeometry } from '../geometry'
import { ASSETS, Asset } from '../models/assets'
import { drawProjectCanvas, makeCanvasTexture } from '../textures'

/**
 * PROJECTS — "Exhibition gallery".
 * A curated exhibition: bevelled frames on slim stands recede along a gentle
 * curve, each presenting a kind of work Tavqen builds: a web application, a
 * mobile app, desktop software and a game. Beside the game piece a games
 * console (Poly Haven, CC0, re-finished in matte white) sits on a plinth.
 * Scrolling dollies the camera through the gallery; hovering a piece turns it
 * toward the viewer.
 */
const PIECES = 7

/** Four project canvases (web, mobile, desktop, game), shared by the seven pieces; disposed on unmount. */
const CANVAS_SIZE: [number, number][] = [
  [1024, 784],
  [600, 760],
  [1024, 784],
  [600, 760],
]

function usePieceMaterials() {
  const mats = useMemo(
    () =>
      Array.from({ length: 4 }, (_, i) => {
        const tex = makeCanvasTexture(drawProjectCanvas(i), CANVAS_SIZE[i][0], CANVAS_SIZE[i][1])
        return new THREE.MeshStandardMaterial({ color: '#000', emissive: '#fff', emissiveMap: tex, emissiveIntensity: 0.94, roughness: 0.4, toneMapped: false })
      }),
    [],
  )
  useEffect(
    () => () =>
      mats.forEach((mat) => {
        mat.emissiveMap?.dispose()
        mat.dispose()
      }),
    [mats],
  )
  return mats
}

function Piece({ index, material, reducedMotion }: { index: number; material: THREE.Material; reducedMotion: boolean }) {
  const m = useMaterials()
  const panel = useRef<THREE.Group>(null)
  const [hover, setHover] = useState(false)
  // Portrait frames for mobile and game pieces, landscape for web and desktop.
  const tall = index % 2 === 1
  const w = tall ? 1.5 : 1.7
  const h = tall ? 1.9 : 1.3
  const side = index % 2 === 0 ? -1 : 1
  const z = -index * 1.95
  const x = side * 1.2 + Math.sin(index * 0.7) * 0.25
  const standH = tall ? 0.55 : 0.9

  const frame = useGeometry(() => frameGeometry(w, h, 0.07, 0.08, 0.035, 0.014), [w, h])
  const mat = useGeometry(() => panelGeometry(w - 0.12, h - 0.12, 0.012), [w, h])
  const backing = useGeometry(() => bodyGeometry(w - 0.02, h - 0.02, 0.03, 0.03, 0.008), [w, h])
  const stem = useGeometry(() => bodyGeometry(0.06, standH, 0.06, 0.02, 0.01), [standH])
  const foot = useGeometry(() => discGeometry(0.34, 0.05, 0.02, 64), [])
  const frameMat = index === 0 ? m.deep : index % 3 === 1 ? m.brushed : m.gloss

  useFrame((state, delta) => {
    if (!panel.current) return
    const t = state.clock.elapsedTime
    const targetY = (hover ? -side * 0.6 : -side * 0.32) + (reducedMotion ? 0 : Math.sin(t * 0.45 + index) * 0.04)
    panel.current.rotation.y = ease(panel.current.rotation.y, targetY, 4, delta, reducedMotion)
    panel.current.position.y = ease(panel.current.position.y, standH + h / 2 + (hover ? 0.08 : 0), 4, delta, reducedMotion)
  })

  return (
    <group position={[x, -1.2, z]} rotation-y={-side * 0.3}>
      <mesh geometry={foot} material={m.brushed} castShadow receiveShadow />
      <mesh geometry={stem} position-y={standH / 2 + 0.04} material={m.aluminum} castShadow />
      <group ref={panel} position-y={standH + h / 2}>
        <group
          onPointerOver={(e) => {
            e.stopPropagation()
            setHover(true)
          }}
          onPointerOut={() => setHover(false)}
        >
          <mesh geometry={backing} position-z={-0.02} material={m.matte} castShadow />
          <mesh geometry={mat} position-z={0.0} material={material} />
          <mesh geometry={frame} position-z={0.012} material={frameMat} castShadow />
        </group>
      </group>
    </group>
  )
}

/** Matte-white games console on a plinth, presented beside the game piece. */
function ConsoleExhibit() {
  const m = useMaterials()
  const plinth = useGeometry(() => pedestalGeometry(0.56, 0.6, 0.62, 0.04, 72), [])
  const tune = useMemo(
    () => (mesh: THREE.Mesh) => {
      const mat = mesh.material as THREE.MeshStandardMaterial
      mat.color.set('#eef3f7')
      mat.roughness = 0.38
      mat.metalness = 0
      mat.emissive.set('#00cfe8')
      mat.emissiveIntensity = 1.4
    },
    [],
  )
  return (
    <group>
      <mesh geometry={plinth} material={m.matte} castShadow receiveShadow />
      <mesh position-y={0.625} rotation-x={-Math.PI / 2} material={m.inlay}>
        <ringGeometry args={[0.46, 0.47, 72]} />
      </mesh>
      <Asset url={ASSETS.gamingConsole} tune={tune} position={[0, 0.62, 0]} rotation-y={0.5} scale={2.9} />
    </group>
  )
}

function Rig({ progress, reducedMotion }: Pick<SceneProps, 'progress' | 'reducedMotion'>) {
  const { camera, size } = useThree()
  const narrow = size.width / Math.max(1, size.height) < 0.9
  useFrame((state, delta) => {
    const p = progress.current
    const baseZ = narrow ? 9.2 : 6.6
    const tz = baseZ - p * 6
    camera.position.z = ease(camera.position.z, tz, 3, delta, reducedMotion)
    // On wide screens the camera sits left of the gallery so the pieces
    // occupy the right of the frame and the headline stays clear.
    const offset = narrow ? 0 : -3.1
    camera.position.x = ease(camera.position.x, offset + (reducedMotion ? 0 : state.pointer.x * 0.45), 3, delta, reducedMotion)
    camera.position.y = ease(camera.position.y, 1.3 + (reducedMotion ? 0 : state.pointer.y * 0.18), 3, delta, reducedMotion)
    camera.lookAt(offset + 0.5, 0.1, camera.position.z - 7)
  })
  return null
}

export default function ProjectsScene({ frameloop, quality, progress, reducedMotion }: SceneProps) {
  const mats = usePieceMaterials()
  return (
    <Stage frameloop={frameloop} quality={quality} fov={40} shadowExtent={9} label="An exhibition of framed project pieces on slim stands — a web app, a mobile app, desktop software and a game, with a games console on a plinth — receding into a white gallery">
      {/* White fog matches the page so the gallery dissolves into it. */}
      <fog attach="fog" args={['#ffffff', 9, 22]} />
      <Rig progress={progress} reducedMotion={reducedMotion} />
      <group position={[0, 0, -1.5]}>
        {Array.from({ length: PIECES }).map((_, i) => (
          <Piece key={i} index={i} material={mats[i % mats.length]} reducedMotion={reducedMotion} />
        ))}
        {quality === 'high' && (
          <group position={[0.15, -1.2, -3 * 1.95 + 1.15]}>
            <ConsoleExhibit />
          </group>
        )}
      </group>
      <group position={[0, 0, -6]}>
        <SoftShadow quality={quality} y={-1.2} scale={22} opacity={0.26} blur={2.4} far={2} />
      </group>
    </Stage>
  )
}
