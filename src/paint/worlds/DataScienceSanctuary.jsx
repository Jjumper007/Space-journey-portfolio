import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { worldRef } from '../../state/gameState.js'
import {
  getPaintStyleState,
  paintRuntimeRef,
  resolveSanctuaryStyleId,
} from '../paintStyleStore.js'
import { getSanctuaryDioramaYaw, isSealedBehindEntryPortal } from '../sanctuaryFanMath.js'
import {
  createStrokeCloudMaterial,
  syncStrokeMaterialUniforms,
} from '../strokeCloud.js'
import {
  buildGeometryFromBinaryLayer,
  useSanctuaryBinary,
} from '../sanctuaryBinaryLoader.js'
import { DATA_SCIENCE_DIORAMA_OFFSET_Y } from './dataScienceStrokes.js'

const _thermalLocal = new THREE.Vector3(-4.5, 5.4, -2.3)
const _thermalWorld = new THREE.Vector3()

function stepAwakening(current, nodeId, delta) {
  const target = worldRef.nodeAwakening[nodeId] || 0
  if (worldRef.cameraOverride) return target
  const rate = Math.min(1, delta * 4.2)
  return current + (target - current) * rate
}

function computePulseBoost(nodePos, radius) {
  if (!worldRef.pulseActive || worldRef.pulseStrength <= 0.01) return 0
  const dx = worldRef.pulseOrigin.x - nodePos[0]
  const dy = worldRef.pulseOrigin.y - nodePos[1]
  const dz = worldRef.pulseOrigin.z - nodePos[2]
  const dist = Math.hypot(dx, dy, dz)
  const band = (radius || 7.4) * 1.55 + 6.5
  const delta = Math.abs(dist - worldRef.pulseRadius)
  if (delta > band) return 0
  const norm = 1.0 - delta / band
  return norm * norm * worldRef.pulseStrength
}

/**
 * Blender-sculpted, surface-conforming v2 Stroke Cloud implementation of Data Science:
 * snow-capped twin-peak Alpine Mountain massif with golden-hour Alpenglow Sanctuary Palette,
 * 88 multi-species tiered conifers (spruce, pine, autumn larch), wildflowers, turquoise glacial
 * tarn lake, meltwater cascade & cliff waterfall, subtle topographic contours, and alpine wind ribbons.
 */
export function DataScienceSanctuary({ node, dioramaYaw }) {
  const binary = useSanctuaryBinary('data-science')

  const groupRef = useRef(null)
  const awakenRef = useRef(worldRef.nodeAwakening[node?.id || 'data-science'] || 0)
  const awakenAgeRef = useRef(awakenRef.current >= 0.99 ? 10.0 : 0.0)

  const resolvedYaw =
    typeof dioramaYaw === 'number' ? dioramaYaw : getSanctuaryDioramaYaw(node?.id || 'data-science')

  const assets = useMemo(() => {
    if (!binary) return null
    const layers = binary.layers || {}
    const groupOffset = binary.meta?.groupOffset || [0, DATA_SCIENCE_DIORAMA_OFFSET_Y, 0]
    const initAwaken = worldRef.nodeAwakening[node?.id || 'data-science'] || 0
    return {
      groupOffset,
      terrainGeo: buildGeometryFromBinaryLayer(layers.terrain),
      foliageGeo: buildGeometryFromBinaryLayer(layers.foliage),
      windGeo: buildGeometryFromBinaryLayer(layers.wind),
      packetGeo: buildGeometryFromBinaryLayer(layers.packets),
      terrainMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: initAwaken }),
      foliageMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: initAwaken }),
      windMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: initAwaken,
        depthWrite: false,
      }),
      packetMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: initAwaken,
        depthWrite: false,
      }),
    }
  }, [binary, node?.id])

  useEffect(() => {
    if (!assets) return undefined
    return () => {
      assets.terrainGeo.dispose()
      assets.foliageGeo.dispose()
      assets.windGeo.dispose()
      assets.packetGeo.dispose()
      assets.terrainMat.dispose()
      assets.foliageMat.dispose()
      assets.windMat.dispose()
      assets.packetMat.dispose()
    }
  }, [assets])

  useFrame((state, rawDelta) => {
    if (!assets) return
    const effectiveApertureR =
      (worldRef.portalAperture || 0) >= 0.99 ? 999 : worldRef.portalApertureWorldRadius || 0
    const sealed = isSealedBehindEntryPortal(state.camera.position.z, effectiveApertureR)
    if (groupRef.current) {
      groupRef.current.visible = !sealed
    }
    if (sealed) return

    const delta = Math.min(rawDelta, 0.05)
    const nodeId = node?.id || 'data-science'
    const nodePos = node?.position || [-190, -10, -200]
    const nodeRadius = node?.radius || 7.4

    awakenRef.current = stepAwakening(awakenRef.current, nodeId, delta)
    const a = awakenRef.current
    if (worldRef.cameraOverride) {
      awakenAgeRef.current = a >= 0.95 ? 10.0 : a * 2.2
    } else if (a > 0.01) {
      awakenAgeRef.current = Math.min(20.0, awakenAgeRef.current + delta)
    } else {
      awakenAgeRef.current = 0.0
    }

    const pulse = computePulseBoost(nodePos, nodeRadius)
    const effectiveAwaken = Math.min(1.0, a + pulse * 0.45)

    const camDist = Math.hypot(
      state.camera.position.x - nodePos[0],
      state.camera.position.y - nodePos[1],
      state.camera.position.z - nodePos[2]
    )
    const additiveFade = 1.0 - THREE.MathUtils.smoothstep(camDist, 68, 128)

    if (camDist < 62 && groupRef.current) {
      _thermalWorld.copy(_thermalLocal)
      groupRef.current.localToWorld(_thermalWorld)
      paintRuntimeRef.pointLightPos[6].set(
        _thermalWorld.x,
        _thermalWorld.y,
        _thermalWorld.z,
        1.0 / (24 * 24)
      )
      paintRuntimeRef.pointLightCol[6].set(
        1.0,
        0.58,
        0.26,
        (0.35 + effectiveAwaken * 0.85 + pulse * 0.55) * additiveFade
      )
    }

    const paintStyle = getPaintStyleState()
    const syncOpts = {
      styleId: resolveSanctuaryStyleId('data-science', paintStyle),
      inkContours: paintStyle.inkContours,
    }
    const ov = { awaken: effectiveAwaken, awakenAge: awakenAgeRef.current }

    syncStrokeMaterialUniforms(assets.terrainMat, { ...ov, opacity: 1.0 }, syncOpts)
    syncStrokeMaterialUniforms(assets.foliageMat, { ...ov, opacity: 1.0 }, syncOpts)
    syncStrokeMaterialUniforms(
      assets.windMat,
      { ...ov, opacity: (0.28 + effectiveAwaken * 0.60) * additiveFade },
      syncOpts
    )
    syncStrokeMaterialUniforms(
      assets.packetMat,
      { ...ov, opacity: (0.20 + effectiveAwaken * 0.76) * additiveFade },
      syncOpts
    )
  })

  if (!assets) return null

  return (
    <group
      ref={groupRef}
      name="painted-data-science-sanctuary"
      position={assets.groupOffset}
      rotation={[0, resolvedYaw, 0]}
    >
      <mesh
        name="data-science-massif-contours"
        geometry={assets.terrainGeo}
        material={assets.terrainMat}
        frustumCulled={false}
      />
      <mesh
        name="data-science-alpine-foliage"
        geometry={assets.foliageGeo}
        material={assets.foliageMat}
        frustumCulled={false}
        renderOrder={1}
      />
      <mesh
        name="data-science-wind-ribbons"
        geometry={assets.windGeo}
        material={assets.windMat}
        frustumCulled={false}
        renderOrder={5}
      />
      <mesh
        name="data-science-wind-packets"
        geometry={assets.packetGeo}
        material={assets.packetMat}
        frustumCulled={false}
        renderOrder={6}
      />
    </group>
  )
}
