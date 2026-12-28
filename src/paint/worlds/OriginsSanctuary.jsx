import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { worldRef } from '../../state/gameState.js'
import {
  getPaintStyleState,
  paintRuntimeRef,
  resolveSanctuaryStyleId,
} from '../paintStyleStore.js'
import {
  ORIGINS_ANCHOR,
  isSealedBehindEntryPortal,
} from '../sanctuaryFanMath.js'
import {
  createStrokeCloudMaterial,
  syncStrokeMaterialUniforms,
} from '../strokeCloud.js'
import {
  buildGeometryFromBinaryLayer,
  useSanctuaryBinary,
} from '../sanctuaryBinaryLoader.js'
import {
  createPaintFrontController,
  stepPaintFrontController,
} from './originsStrokes.js'

const DEFAULT_FRAGMENT_OFFSETS = [
  [-14.6, 1.6, 5.2],
  [14.8, 2.4, 4.4],
  [-13.2, -3.2, -6.5],
  [13.6, -2.6, -5.8],
  [-8.2, 6.2, -10.2],
  [8.8, 5.8, -9.6],
  [-11.2, -5.8, 6.8],
  [11.4, -5.2, 6.2],
]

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

function computePulseBoost(stateRef, nodePos, radius) {
  if (!stateRef?.pulseActive || (stateRef.pulseStrength || 0) <= 0.01) return 0
  const dx = stateRef.pulseOrigin.x - nodePos[0]
  const dy = stateRef.pulseOrigin.y - nodePos[1]
  const dz = stateRef.pulseOrigin.z - nodePos[2]
  const dist = Math.hypot(dx, dy, dz)
  const delta = Math.abs(dist - stateRef.pulseRadius)
  const band = radius * 1.55 + 6.5
  if (delta > band) return 0
  const norm = 1.0 - delta / band
  return norm * norm * stateRef.pulseStrength
}

/**
 * Blender-sculpted, surface-conforming v2 Stroke Cloud implementation of the Origins Sanctuary.
 * Features monumental chamfered slate-obsidian monolith, levitating split capstone, carved gold-leaf
 * runes, 3-tier travertine dais & promenade, sanctuary olive trees, unobstructed solar halo,
 * faceted floating-island keel with side waterfalls, and 8 floating mineral fragments.
 */
export function OriginsSanctuary({
  node = null,
  stateRef = worldRef,
}) {
  const binary = useSanctuaryBinary('origins')

  const nodeId = node?.id || 'origins'
  const nodePos = node?.position || ORIGINS_ANCHOR.position
  const nodeRadius = node?.radius || ORIGINS_ANCHOR.radius

  const rootRef = useRef()
  const orbitGroupRef = useRef()
  const waterRef = useRef()
  const fragmentRefs = useRef([])
  const frontRef = useRef(
    createPaintFrontController(stateRef?.nodeAwakening?.[nodeId] || 0)
  )

  const assets = useMemo(() => {
    if (!binary) return null
    const layers = binary.layers || {}
    const fragOffsets = binary.meta?.fragmentOffsets || DEFAULT_FRAGMENT_OFFSETS
    const groupOffset = binary.meta?.groupOffset || [0, 0, 0]
    const fragmentGeos = []
    for (let i = 0; i < fragOffsets.length; i++) {
      fragmentGeos.push(buildGeometryFromBinaryLayer(layers[`fragment_${i}`]))
    }

    const initAwaken = stateRef?.nodeAwakening?.[nodeId] || 0
    return {
      groupOffset,
      fragOffsets,
      solidGeo: buildGeometryFromBinaryLayer(layers.solid),
      waterGeo: buildGeometryFromBinaryLayer(layers.water),
      glowGeo: buildGeometryFromBinaryLayer(layers.glow),
      orbitGeo: buildGeometryFromBinaryLayer(layers.orbit),
      fragmentGeos,
      solidMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: initAwaken }),
      waterMat: createStrokeCloudMaterial({ mode: 'translucent', awaken: initAwaken, opacity: 0.88 }),
      glowMat: createStrokeCloudMaterial({ mode: 'additive', awaken: initAwaken, depthWrite: false }),
      orbitMat: createStrokeCloudMaterial({ mode: 'additive', awaken: initAwaken, depthWrite: false }),
    }
  }, [binary, nodeId, stateRef])

  useEffect(() => {
    if (!assets) return undefined
    return () => {
      assets.solidGeo.dispose()
      assets.waterGeo.dispose()
      assets.glowGeo.dispose()
      assets.orbitGeo.dispose()
      for (let i = 0; i < assets.fragmentGeos.length; i++) {
        assets.fragmentGeos[i].dispose()
      }
      assets.solidMat.dispose()
      assets.waterMat.dispose()
      assets.glowMat.dispose()
      assets.orbitMat.dispose()
    }
  }, [assets])

  useFrame((state, rawDelta) => {
    if (!assets) return
    const delta = Math.min(rawDelta, 0.05)
    const isDeterministic = Boolean(stateRef?.cameraOverride)
    const t = isDeterministic ? 3.5 : (stateRef?.time ?? state.clock.elapsedTime)

    // Strict Entry Portal Euclidean aperture culling when sealed on +Z corridor
    const apertureRadius = getEffectiveApertureRadius(stateRef)
    const sealed = isSealedBehindEntryPortal(state.camera.position.z, apertureRadius)
    if (rootRef.current) {
      rootRef.current.visible = !sealed
    }
    if (sealed) {
      paintRuntimeRef.pointLightCol[1].w = 0
      return
    }

    // Paint Front awakening: triggered upon crossing Entry Portal into Origins or via proximity/harmonic pulse
    const storedAwaken = stateRef?.nodeAwakening?.[nodeId] || 0
    let targetAwaken = storedAwaken
    if (!isDeterministic && stateRef) {
      const crossing = stateRef.portalCrossingProgress || 0
      if (crossing > 0.52 || stateRef.shipPosition?.z < -1.5) {
        const portalWave = THREE.MathUtils.smoothstep(crossing, 0.52, 0.92)
        targetAwaken = Math.max(targetAwaken, portalWave)
      }
    }

    const pulse = computePulseBoost(stateRef, nodePos, nodeRadius)
    const front = stepPaintFrontController(frontRef.current, targetAwaken, delta, {
      pulseBoost: pulse,
      immediate: isDeterministic,
      sweepSpeed: 0.54,
    })

    const awakenVis = THREE.MathUtils.smoothstep(front.awaken, 0.04, 0.58)
    const pulseLift = 1.0 + pulse * 0.45
    const paintStyle = getPaintStyleState()
    const syncOpts = {
      styleId: resolveSanctuaryStyleId('origins', paintStyle),
      inkContours: paintStyle.inkContours,
    }

    syncStrokeMaterialUniforms(
      assets.solidMat,
      { awaken: front.awaken, awakenAge: front.awakenAge, opacity: 1.0 },
      syncOpts
    )
    syncStrokeMaterialUniforms(
      assets.waterMat,
      { awaken: front.awaken, awakenAge: front.awakenAge, opacity: 0.36 + awakenVis * 0.52 },
      syncOpts
    )
    syncStrokeMaterialUniforms(
      assets.glowMat,
      {
        awaken: front.awaken,
        awakenAge: front.awakenAge,
        opacity: Math.min(1.25, (0.08 + awakenVis * 0.86) * pulseLift),
      },
      syncOpts
    )
    syncStrokeMaterialUniforms(
      assets.orbitMat,
      {
        awaken: front.awaken,
        awakenAge: front.awakenAge,
        opacity: Math.min(1.2, (0.06 + awakenVis * 0.88) * pulseLift),
      },
      syncOpts
    )

    if (orbitGroupRef.current) {
      orbitGroupRef.current.rotation.y = Math.sin(t * 0.22) * 0.06
    }

    if (waterRef.current) {
      waterRef.current.position.y = Math.sin(t * 2.4) * 0.04
    }

    for (let i = 0; i < assets.fragOffsets.length; i++) {
      const grp = fragmentRefs.current[i]
      if (!grp) continue
      const base = assets.fragOffsets[i]
      grp.position.set(
        base[0],
        base[1] + Math.sin(t * (0.75 + i * 0.11) + i * 1.4) * 0.42,
        base[2]
      )
      grp.rotation.y = t * (0.14 + (i % 3) * 0.05) * (i % 2 === 0 ? 1 : -1)
    }

    // Feed Origins monolith golden core into shared Stroke Cloud point light slot #1
    const camDist = Math.hypot(
      state.camera.position.x - nodePos[0],
      state.camera.position.y - nodePos[1],
      state.camera.position.z - nodePos[2]
    )
    const lightFade = 1.0 - THREE.MathUtils.smoothstep(camDist, 56, 128)
    paintRuntimeRef.pointLightPos[1].set(
      nodePos[0],
      nodePos[1] + assets.groupOffset[1] + 5.2,
      nodePos[2] - 0.6,
      1.0 / (34 * 34)
    )
    paintRuntimeRef.pointLightCol[1].set(
      1.0,
      0.72,
      0.34,
      (0.35 + front.awaken * 0.95 + pulse * 0.55) * lightFade
    )
  })

  if (!assets) return null

  return (
    <group ref={rootRef} name="origins-stroke-sanctuary" position={assets.groupOffset}>
      <mesh
        name="origins-solid-strokes"
        geometry={assets.solidGeo}
        material={assets.solidMat}
        frustumCulled={false}
        renderOrder={0}
      />

      {assets.fragmentGeos.map((geo, idx) => (
        <group
          key={idx}
          ref={(el) => {
            fragmentRefs.current[idx] = el
          }}
          position={assets.fragOffsets[idx]}
        >
          <mesh geometry={geo} material={assets.solidMat} frustumCulled={false} renderOrder={0} />
        </group>
      ))}

      <mesh
        ref={waterRef}
        name="origins-waterfall-strokes"
        geometry={assets.waterGeo}
        material={assets.waterMat}
        frustumCulled={false}
        renderOrder={4}
      />

      <mesh
        name="origins-glow-strokes"
        geometry={assets.glowGeo}
        material={assets.glowMat}
        frustumCulled={false}
        renderOrder={6}
      />

      <group ref={orbitGroupRef} name="origins-orbital-ribbons">
        <mesh
          geometry={assets.orbitGeo}
          material={assets.orbitMat}
          frustumCulled={false}
          renderOrder={5}
        />
      </group>
    </group>
  )
}

export default OriginsSanctuary
