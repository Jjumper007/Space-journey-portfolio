import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { NODES } from '../data/portfolioData.js'
import { useGameSelector, worldRef } from '../state/gameState.js'
import { CELESTIAL_BODIES, PAINTED_SKY_DOME_RADIUS } from '../paint/sanctuaryFanMath.js'
import { PaintedCelestialBodies, PaintedSkyDome } from '../paint/PaintedSkyAndPortal.jsx'
import { SANCTUARY_PALETTES, paintRuntimeRef } from '../paint/paintStyleStore.js'

const RINGED_WORLD = CELESTIAL_BODIES.originsRingedWorld
const BANDED_GIANT = CELESTIAL_BODIES.bandedGiant

export function SpaceBackdrop() {
  const focusedNodeId = useGameSelector((s) => s.focusedNodeId)
  const sanctuaryLightRefs = useRef([])
  const awakenSmoothRef = useRef(Object.fromEntries(NODES.map((n) => [n.id, 0])))

  const tempVec = useMemo(() => new THREE.Vector3(), [])
  const tempColor = useMemo(() => new THREE.Color(), [])
  const dormantColor = useMemo(() => new THREE.Color('#7f8da8'), [])

  const sanctuaryLightSpecs = useMemo(
    () =>
      NODES.map((node) => {
        const pal = SANCTUARY_PALETTES[node.id]
        return {
          id: node.id,
          center: new THREE.Vector3(...node.position),
          accent: new THREE.Color(pal?.accent || node.accentColor),
          isProject: node.kind === 'project',
        }
      }),
    []
  )

  useFrame((state, delta) => {
    const isDeterministicShot = Boolean(worldRef.cameraOverride)
    const lerpFactor = isDeterministicShot ? 1.0 : Math.min(1, 1 - Math.exp(-delta * 3.8))
    const camPos = state.camera.position
    const portalAperture = THREE.MathUtils.clamp(worldRef.portalAperture || 0, 0, 1)

    // Update per-sanctuary localized lights (slots 1..6 in paintRuntimeRef for Stroke Clouds + Three.js pointLights for transitional meshes)
    for (let i = 0; i < sanctuaryLightSpecs.length; i++) {
      const spec = sanctuaryLightSpecs[i]
      const targetAwaken = worldRef.nodeAwakening[spec.id] || 0
      const prevAwaken = awakenSmoothRef.current[spec.id] || 0
      const currAwaken = prevAwaken + (targetAwaken - prevAwaken) * lerpFactor
      awakenSmoothRef.current[spec.id] = currAwaken

      tempVec.subVectors(spec.center, camPos)
      const dNode = tempVec.length()
      const originsPortalGate =
        spec.id === 'origins' ? THREE.MathUtils.smoothstep(portalAperture, 0.04, 0.36) : 1.0

      const lightVis = THREE.MathUtils.clamp((110 - dNode) / 42, 0, 1) * originsPortalGate
      const baseInt = spec.isProject ? 4.0 : 5.5
      const awakeInt = spec.isProject ? 11.0 : 15.0
      const intensity = THREE.MathUtils.lerp(baseInt, awakeInt, currAwaken) * lightVis
      tempColor.copy(dormantColor).lerp(spec.accent, currAwaken * 0.9)

      const light = sanctuaryLightRefs.current[i]
      if (light) {
        light.intensity = intensity
        light.color.copy(tempColor)
      }

      const slot = i + 1
      if (slot < 8) {
        paintRuntimeRef.pointLightPos[slot].set(
          spec.center.x,
          spec.center.y + 6.0,
          spec.center.z,
          lightVis > 0.01 ? 1.0 / (56 * 56) : 0.0
        )
        paintRuntimeRef.pointLightCol[slot].set(
          tempColor.r,
          tempColor.g,
          tempColor.b,
          (0.65 + currAwaken * 1.15) * lightVis
        )
      }
    }
  })

  return (
    <group name="space-backdrop">
      {/* Studio key/fill lights kept for transitional Three.js meshes until Tickets 04-06 complete */}
      <ambientLight intensity={0.28} color="#929cb4" />
      <hemisphereLight args={['#b8c6df', '#181a24', 0.38]} />
      <directionalLight position={[-26, 40, 56]} intensity={0.72} color="#e2e8f5" />
      <directionalLight position={[42, -18, -36]} intensity={0.34} color="#ffab76" />

      {/* Ticket 03: Pure Stroke Cloud Painted Sky Dome (swirling sky brushwork, painted nebulae, concentric Halo star rings) */}
      <PaintedSkyDome radius={PAINTED_SKY_DOME_RADIUS} portalStateRef={worldRef} focusedNodeId={focusedNodeId} />

      {/* Ticket 03: Pure Stroke Cloud Celestial Bodies aligned to Sanctuary Fan sightlines */}
      <PaintedCelestialBodies
        ringedPosition={RINGED_WORLD.worldPosition}
        ringedRadius={RINGED_WORLD.radius}
        giantPosition={BANDED_GIANT.worldPosition}
        giantRadius={BANDED_GIANT.radius}
        portalStateRef={worldRef}
        focusedNodeId={focusedNodeId}
      />

      {/* Per-sanctuary localized lighting anchors */}
      <group name="sanctuary-lights">
        {sanctuaryLightSpecs.map((spec, idx) => (
          <pointLight
            key={spec.id}
            ref={(el) => {
              sanctuaryLightRefs.current[idx] = el
            }}
            position={[spec.center.x, spec.center.y + 6.0, spec.center.z]}
            intensity={0}
            distance={56}
            decay={1.9}
          />
        ))}
      </group>
    </group>
  )
}
