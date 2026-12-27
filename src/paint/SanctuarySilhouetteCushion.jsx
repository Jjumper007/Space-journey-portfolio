import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { getGameState, worldRef } from '../state/gameState.js'
import { paintRuntimeRef } from './paintStyleStore.js'
import {
  getSanctuaryDioramaYaw,
  isSealedBehindEntryPortal,
} from './sanctuaryFanMath.js'
import {
  createStrokeCloudMaterial,
  syncStrokeMaterialUniforms,
} from './strokeCloud.js'
import {
  CUSHION_DEFAULT_OPACITY,
  CUSHION_RELIEF,
  buildSanctuaryCushionData,
} from './sanctuaryCushionBuilder.js'

// Non-interfering raycast handler so atmospheric cushions never intercept pointer picking
export const NOOP_RAYCAST = () => null

export const CUSHION_FOCUS_OPACITY_LIFT = 1.2
export const CUSHION_MAX_EFFECTIVE_OPACITY = 0.72

/**
 * Computes effective atmospheric silhouette cushion opacity across all 5 Paint Styles,
 * lifting opacity modestly (~20%, clamped <= 0.72) behind the focused Sanctuary to
 * strengthen figure-ground legibility for active Sanctuary Page typography.
 */
export function computeEffectiveCushionOpacity({
  baseOpacity = CUSHION_DEFAULT_OPACITY,
  washAmt = 0,
  isFocused = false,
} = {}) {
  const safeBase = Number.isFinite(baseOpacity) ? Math.max(0, baseOpacity) : CUSHION_DEFAULT_OPACITY
  const safeWash = Number.isFinite(washAmt) ? Math.max(0, Math.min(1, washAmt)) : 0
  const washScaled = safeBase * (1.0 - safeWash * 0.22)
  const lifted = isFocused ? washScaled * CUSHION_FOCUS_OPACITY_LIFT : washScaled
  return Math.max(0, Math.min(CUSHION_MAX_EFFECTIVE_OPACITY, lifted))
}

function getEffectiveApertureRadius(stateRef) {
  if (!stateRef) return 9999
  if (stateRef.cameraOverride) {
    const ap = stateRef.portalAperture || 0
    if (ap <= 0.01) return 0
    if (ap >= 0.99) return 9999
    return (
      stateRef.portalApertureWorldRadius ||
      THREE.MathUtils.lerp(0.5, 12.2, Math.min(1, ap / 0.38))
    )
  }
  const ap = stateRef.portalAperture || 0
  if (ap >= 0.99) return 9999
  if (ap <= 0.002 && (stateRef.portalApertureWorldRadius || 0) <= 0.05) return 0
  return stateRef.portalApertureWorldRadius || 0
}

/**
 * Creates a translucent, depthWrite-free, low-relief StrokeCloud material tuned for
 * 3D Sanctuary atmospheric silhouette cushions.
 */
export function createSanctuaryCushionMaterial({
  opacity = CUSHION_DEFAULT_OPACITY,
  relief = CUSHION_RELIEF,
  brushAtlas = null,
} = {}) {
  const mat = createStrokeCloudMaterial({
    mode: 'translucent',
    brushAtlas,
    awaken: 1.0,
    opacity,
    depthTest: true,
    depthWrite: false,
  })
  mat.transparent = true
  mat.depthWrite = false
  mat.uniforms.uRelief.value = relief
  mat.uniforms.uHeight.value = relief
  mat.uniforms.uGloss.value = 0.0
  mat.uniforms.uMicro.value = 0.04
  mat.uniforms.uInkLine.value = 0.0
  if (mat.uniforms.uPointerInfluence) {
    mat.uniforms.uPointerInfluence.value = 0.0
  }
  mat.userData.isSilhouetteCushion = true
  mat.userData.portalClip = true
  mat.userData.isDome = true
  mat.userData.soft = true
  mat.userData.relief = relief
  return mat
}

/**
 * Renders a subtle 3D atmospheric brushstroke cushion strictly behind a Sanctuary
 * along its diorama back axis (-Z when rotated by dioramaYaw) to quiet high-frequency
 * directional sky texture behind the Sanctuary's silhouette without Depth-of-Field blur.
 */
export function SanctuarySilhouetteCushion({
  node,
  stateRef = worldRef,
  dioramaYaw = undefined,
  options = undefined,
}) {
  const nodeId = node?.id || 'origins'
  const resolvedYaw =
    dioramaYaw !== undefined
      ? dioramaYaw
      : node?.dioramaYaw !== undefined
        ? node.dioramaYaw
        : getSanctuaryDioramaYaw(nodeId)

  const groupRef = useRef()
  const opacityRef = useRef(null)

  const assets = useMemo(() => {
    const data = buildSanctuaryCushionData(node, {
      ...options,
      dioramaYaw: resolvedYaw,
    })
    const geometry = data.buildGeometry()
    const material = createSanctuaryCushionMaterial({
      opacity: data.materialConfig.opacity,
      relief: data.materialConfig.relief,
    })
    return {
      data,
      geometry,
      material,
      baseOpacity: data.materialConfig.opacity,
      relief: data.materialConfig.relief,
    }
  }, [node?.id, node?.boundingRadius, resolvedYaw, options])

  useEffect(() => {
    opacityRef.current = null
    return () => {
      assets.geometry.dispose()
      assets.material.dispose()
    }
  }, [assets])

  useFrame((state, delta) => {
    const camZ = state.camera.position.z
    const apertureRadius = getEffectiveApertureRadius(stateRef)
    const sealed = isSealedBehindEntryPortal(camZ, apertureRadius)

    if (groupRef.current) {
      groupRef.current.visible = !sealed
    }
    if (sealed) return

    const washAmt = paintRuntimeRef.strokeUniforms?.uWash || 0
    const isFocused = getGameState().focusedNodeId === nodeId
    const targetOpacity = computeEffectiveCushionOpacity({
      baseOpacity: assets.baseOpacity,
      washAmt,
      isFocused,
    })

    if (opacityRef.current === null || stateRef?.cameraOverride) {
      opacityRef.current = targetOpacity
    } else {
      const dt = Math.min(0.1, Math.max(0, delta || 0))
      const alpha = 1 - Math.exp(-6.0 * dt)
      opacityRef.current += (targetOpacity - opacityRef.current) * alpha
    }

    const effectiveOpacity = Math.max(
      0,
      Math.min(CUSHION_MAX_EFFECTIVE_OPACITY, opacityRef.current)
    )

    syncStrokeMaterialUniforms(assets.material, {
      awaken: 1.0,
      awakenAge: 10.0,
      opacity: effectiveOpacity,
      portalCamZ: camZ,
      portalApertureRadius: apertureRadius,
    })

    // Lock calm flat atmospheric finish across all 5 Paint Styles (no gloss, no charcoal outline, ~0.08 relief, zero pointer drift)
    const u = assets.material.uniforms
    u.uRelief.value = assets.relief
    u.uHeight.value = assets.relief
    u.uGloss.value = 0.0
    u.uMicro.value = 0.04
    u.uTwoTone.value = 0.12
    u.uStreak.value = 0.10
    u.uGoldBoost.value = 0.0
    u.uInkLine.value = 0.0
    u.uPointerInfluence.value = 0.0
    u.uPortalClipActive.value = camZ > 0.25 ? 1.0 : paintRuntimeRef.portalClipActive
  })

  return (
    <group
      ref={groupRef}
      name={`sanctuary-cushion-${nodeId}`}
      rotation={[0, resolvedYaw, 0]}
    >
      <mesh
        geometry={assets.geometry}
        material={assets.material}
        frustumCulled={false}
        renderOrder={-1}
        raycast={NOOP_RAYCAST}
      />
    </group>
  )
}

export default SanctuarySilhouetteCushion
