import React, { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import {
  computeSanctuaryWeights,
  paintRuntimeRef,
  paintStyleActions,
  stepPaintRuntime,
} from './paintStyleStore.js'
import { SANCTUARY_FAN_LAYOUT } from './sanctuaryFanMath.js'
import { resolveDominantSanctuaryId } from './worlds/originsStrokes.js'

const DEFAULT_SANCTUARY_ANCHORS = Object.values(SANCTUARY_FAN_LAYOUT).map((spec) => ({
  id: spec.id,
  position: spec.position,
}))

/**
 * Smoothly interpolates Three.js atmospheric sun/hemisphere lights, scene fog pigment,
 * sky tint, and canvas ground toward the nearest/focused Sanctuary Palette during flight.
 * Syncs with `paintRuntimeRef` and updates `paintStyleActions.setActiveSanctuary` with
 * hysteresis so HUD palette labels never flicker at Sanctuary boundaries.
 */
export function AtmosphereController({
  sanctuaryAnchors = null,
  focusedSanctuaryId = null,
  portalStateRef = null,
  driveRuntime = false,
}) {
  const { scene, camera } = useThree()

  const sunLightRef = useRef()
  const hemiLightRef = useRef()
  const ambientLightRef = useRef()
  const dominantIdRef = useRef('entry-portal')

  const anchors = useMemo(
    () => (Array.isArray(sanctuaryAnchors) && sanctuaryAnchors.length > 0 ? sanctuaryAnchors : DEFAULT_SANCTUARY_ANCHORS),
    [sanctuaryAnchors]
  )

  useFrame((state, rawDelta) => {
    const delta = Math.min(Math.max(rawDelta || 0, 0), 0.1)
    const isDeterministic = Boolean(portalStateRef?.cameraOverride)

    if (driveRuntime) {
      stepPaintRuntime(delta, camera.position, anchors, focusedSanctuaryId, isDeterministic)
    }

    // Track dominant Sanctuary Palette with hysteresis for UI/editorial chrome
    const weights = computeSanctuaryWeights(camera.position, anchors, focusedSanctuaryId)
    const nextDominant = resolveDominantSanctuaryId(weights, dominantIdRef.current, 0.14)
    if (nextDominant !== dominantIdRef.current) {
      dominantIdRef.current = nextDominant
      paintStyleActions.setActiveSanctuary(nextDominant)
    }

    // Sync scene directional sun light & hemisphere bounce for transitional 3D meshes (Glider, Companion Robot)
    const warmPaper = paintRuntimeRef.compositeUniforms?.uWarmPaper || 0
    if (sunLightRef.current) {
      sunLightRef.current.position.set(
        camera.position.x + paintRuntimeRef.sunDir.x * 85,
        camera.position.y + paintRuntimeRef.sunDir.y * 85,
        camera.position.z + paintRuntimeRef.sunDir.z * 85
      )
      sunLightRef.current.color.copy(paintRuntimeRef.sunColor)
      sunLightRef.current.intensity = 1.45 + warmPaper * 0.28
    }

    if (hemiLightRef.current) {
      hemiLightRef.current.color.copy(paintRuntimeRef.skyColor)
      hemiLightRef.current.groundColor.copy(paintRuntimeRef.groundColor)
      hemiLightRef.current.intensity = 0.82 + warmPaper * 0.32
    }

    if (ambientLightRef.current) {
      ambientLightRef.current.color.copy(paintRuntimeRef.canvasColor)
      ambientLightRef.current.intensity = 0.24 + warmPaper * 0.22
    }

    // Smoothly keep Three.js scene fog pigment aligned with the active Sanctuary Palette
    if (scene.fog) {
      scene.fog.color.copy(paintRuntimeRef.fogColor)
      if (scene.fog.isFogExp2) {
        scene.fog.density = paintRuntimeRef.fogDensity
      }
    }
  })

  return (
    <group name="sanctuary-atmosphere-controller">
      <directionalLight
        ref={sunLightRef}
        position={[-40, 56, 62]}
        color="#ff9658"
        intensity={1.45}
      />
      <hemisphereLight
        ref={hemiLightRef}
        color="#26141a"
        groundColor="#120a0d"
        intensity={0.82}
      />
      <ambientLight ref={ambientLightRef} color="#140c0f" intensity={0.24} />
    </group>
  )
}

export default AtmosphereController
