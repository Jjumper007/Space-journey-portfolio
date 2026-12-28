import React, { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { ENTRY_PORTAL, NODES, RECOMMENDED_NODE_ID } from '../data/portfolioData.js'
import { ONE_THREAD_CURVES, TOUR_SPLINE, useGameSelector, worldRef } from '../state/gameState.js'
import { MAIN_FLIGHT_CURVE } from '../state/flightCurve.js'
import { ANCHOR_MONOLITHS } from './AsteroidField.jsx'
import { PaintedEntryPortal, PaintedOneThread } from '../paint/PaintedSkyAndPortal.jsx'
import { PaintedMainFlightLine } from '../paint/PaintedMainFlightLine.jsx'

// Ticket 03: Pure Stroke Cloud Entry Portal (carved Anchor Monoliths, Spiral Event Horizon with
// reversible iris dilation, perimeter electric arcs, alignment beams) & One Thread filaments.
export function CoreLaserCross() {
  const focusedNodeId = useGameSelector((s) => s.focusedNodeId)
  const portalLightRef = useRef()
  const focusFadeRef = useRef(focusedNodeId ? 0.0 : 1.0)

  useFrame((state, rawDelta) => {
    if (!portalLightRef.current) return
    const isDeterministic = Boolean(worldRef.cameraOverride)
    const targetFade = focusedNodeId ? 0.0 : 1.0
    if (isDeterministic) {
      focusFadeRef.current = targetFade
    } else {
      const dt = Math.min(Math.max(rawDelta || 0, 0), 0.05)
      const nextFade = THREE.MathUtils.lerp(focusFadeRef.current, targetFade, 1 - Math.exp(-5.2 * dt))
      focusFadeRef.current = Math.abs(nextFade - targetFade) < 0.002 ? targetFade : nextFade
    }
    const t = isDeterministic ? 3.5 : state.clock.elapsedTime
    const irisProgress = THREE.MathUtils.clamp(worldRef.portalIrisProgress || 0, 0, 1)
    const camDist = state.camera.position.length()
    const distFade = THREE.MathUtils.clamp(1.0 - THREE.MathUtils.smoothstep(camDist, 96, 158), 0, 1)
    const breathe = isDeterministic ? 1.0 : 1.0 + Math.sin(t * 2.4) * 0.04
    portalLightRef.current.intensity =
      34 * breathe * (1.0 + irisProgress * 0.2) * distFade * focusFadeRef.current
  })

  return (
    <group name="entry-portal-core" position={ENTRY_PORTAL.position}>
      {/* Warm portal core light for nearby transitional meshes (e.g., Glider on corridor approach) */}
      <pointLight
        ref={portalLightRef}
        position={[0, 0, 0.8]}
        color="#f03c14"
        intensity={34}
        distance={30}
        decay={1.85}
      />

      <PaintedEntryPortal
        monoliths={ANCHOR_MONOLITHS}
        ringRadius={ENTRY_PORTAL.ringRadius}
        portalStateRef={worldRef}
        focusedNodeId={focusedNodeId}
      />

      <PaintedMainFlightLine
        flightCurve={MAIN_FLIGHT_CURVE}
        portalStateRef={worldRef}
        focusedNodeId={focusedNodeId}
      />

      <PaintedOneThread
        curves={ONE_THREAD_CURVES}
        nodes={NODES}
        recommendedNodeId={RECOMMENDED_NODE_ID}
        tourCurve={TOUR_SPLINE.curve}
        originsArcU={TOUR_SPLINE.stopArcU?.[1] ?? 0.18}
        portalStateRef={worldRef}
        focusedNodeId={focusedNodeId}
      />
    </group>
  )
}
