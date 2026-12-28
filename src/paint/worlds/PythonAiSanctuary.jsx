import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { worldRef } from '../../state/gameState.js'
import {
  getPaintStyleState,
  resolveSanctuaryStyleId,
} from '../paintStyleStore.js'
import { getSanctuaryDioramaYaw, isSealedBehindEntryPortal } from '../sanctuaryFanMath.js'
import {
  STROKE_BODY,
  STROKE_FACING,
  STROKE_MOTION,
  StrokeBuilder,
  createStrokeCloudMaterial,
  syncStrokeMaterialUniforms,
} from '../strokeCloud.js'
import {
  buildGeometryFromBinaryLayer,
  useSanctuaryBinary,
} from '../sanctuaryBinaryLoader.js'
import {
  PYTHON_AI_DIORAMA_OFFSET_Y,
  PYTHON_AI_POOL_RADIUS,
} from './pythonAiStrokes.js'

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
  const band = (radius || 6.6) * 1.55 + 6.5
  const delta = Math.abs(dist - worldRef.pulseRadius)
  if (delta > band) return 0
  const norm = 1.0 - delta / band
  return norm * norm * worldRef.pulseStrength
}

function buildReactionRippleRingGeometry() {
  const builder = new StrokeBuilder(48)
  const count = 36
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2
    const tx = -Math.sin(a)
    const tz = Math.cos(a)
    builder.addStroke({
      pos: [Math.cos(a), 0.14, Math.sin(a)],
      dir: [tx, 0, tz],
      normal: [0, 1, 0],
      len: 0.34,
      wid: 0.09,
      color: i % 2 === 0 ? '#78d8ff' : '#e6f5ff',
      emit: 0.9,
      brush: 'liner',
      facing: STROKE_FACING.SURFACE,
      unlit: true,
      motion: STROKE_MOTION.SWIRL,
      body: STROKE_BODY.WATER,
      portalClip: true,
      delay: 0.02,
      layerPass: 2,
      seed: (i * 0.193) % 1,
    })
  }
  return builder.buildGeometry()
}

/**
 * Blender-sculpted, surface-conforming v2 Stroke Cloud implementation of the Python & AI Sanctuary
 * (stepped sapphire neural reflection pool, terrace, and rear synaptic pillar arches).
 * The companion robot layers from the same binary are rendered by PaintedCompanionRobot.
 */
export function PythonAiSanctuary({ node, dioramaYaw }) {
  const binary = useSanctuaryBinary('python-ai')

  const groupRef = useRef(null)
  const reactWaveRef = useRef(null)
  const awakenRef = useRef(worldRef.nodeAwakening[node?.id || 'python-ai'] || 0)
  const awakenAgeRef = useRef(awakenRef.current >= 0.99 ? 10.0 : 0.0)

  const resolvedYaw =
    typeof dioramaYaw === 'number' ? dioramaYaw : getSanctuaryDioramaYaw(node?.id || 'python-ai')

  const assets = useMemo(() => {
    if (!binary) return null
    const layers = binary.layers || {}
    const groupOffset = binary.meta?.groupOffset || [0, PYTHON_AI_DIORAMA_OFFSET_Y, 0]
    const initAwaken = worldRef.nodeAwakening[node?.id || 'python-ai'] || 0
    return {
      groupOffset,
      solidGeo: buildGeometryFromBinaryLayer(layers.terrace_solid),
      waterGeo: buildGeometryFromBinaryLayer(layers.pool_water),
      glintGeo: buildGeometryFromBinaryLayer(layers.pool_glint),
      reactWaveGeo: buildReactionRippleRingGeometry(),
      solidMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: initAwaken }),
      waterMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: initAwaken }),
      glintMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: initAwaken,
        depthWrite: false,
      }),
      reactWaveMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 1.0,
        opacity: 0.0,
        depthWrite: false,
      }),
    }
  }, [binary, node?.id])

  useEffect(() => {
    if (!assets) return undefined
    return () => {
      assets.solidGeo.dispose()
      assets.waterGeo.dispose()
      assets.glintGeo.dispose()
      assets.reactWaveGeo.dispose()
      assets.solidMat.dispose()
      assets.waterMat.dispose()
      assets.glintMat.dispose()
      assets.reactWaveMat.dispose()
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
    const t = worldRef.time
    const nodeId = node?.id || 'python-ai'
    const nodePos = node?.position || [112, 22, -288]
    const nodeRadius = node?.radius || 6.6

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

    const sinceReact = t - worldRef.robotReactionTime
    const isReacting = sinceReact >= 0 && sinceReact < 1.6
    const reactProgress = isReacting ? sinceReact / 1.6 : 0
    const reactEnv = isReacting ? Math.sin(reactProgress * Math.PI) : 0

    const paintStyle = getPaintStyleState()
    const syncOpts = {
      styleId: resolveSanctuaryStyleId('python-ai', paintStyle),
      inkContours: paintStyle.inkContours,
    }
    const ov = { awaken: effectiveAwaken, awakenAge: awakenAgeRef.current }

    syncStrokeMaterialUniforms(assets.solidMat, { ...ov, opacity: 1.0 }, syncOpts)
    syncStrokeMaterialUniforms(assets.waterMat, { ...ov, opacity: 1.0 }, syncOpts)

    const glintOpacity = Math.min(
      1.15,
      0.28 + effectiveAwaken * 0.68 + pulse * 0.35 + reactEnv * 0.45
    )
    syncStrokeMaterialUniforms(assets.glintMat, { ...ov, opacity: glintOpacity }, syncOpts)

    if (reactWaveRef.current) {
      if (isReacting) {
        const ringR = 0.7 + reactProgress * (PYTHON_AI_POOL_RADIUS - 0.8)
        reactWaveRef.current.visible = true
        reactWaveRef.current.scale.set(ringR, 1.0, ringR)
        reactWaveRef.current.rotation.y = t * 0.28
        syncStrokeMaterialUniforms(
          assets.reactWaveMat,
          { awaken: 1.0, opacity: Math.pow(1.0 - reactProgress, 1.3) * 0.95 },
          syncOpts
        )
      } else {
        reactWaveRef.current.visible = false
        syncStrokeMaterialUniforms(assets.reactWaveMat, { awaken: 1.0, opacity: 0.0 }, syncOpts)
      }
    }
  })

  if (!assets) return null

  return (
    <group
      ref={groupRef}
      name="painted-python-ai-sanctuary"
      position={assets.groupOffset}
      rotation={[0, resolvedYaw, 0]}
    >
      <mesh
        name="python-ai-terrace-strokes"
        geometry={assets.solidGeo}
        material={assets.solidMat}
        frustumCulled={false}
      />
      <mesh
        name="python-ai-pool-water-strokes"
        geometry={assets.waterGeo}
        material={assets.waterMat}
        frustumCulled={false}
        renderOrder={1}
      />
      <mesh
        name="python-ai-pool-glints-strokes"
        geometry={assets.glintGeo}
        material={assets.glintMat}
        frustumCulled={false}
        renderOrder={6}
      />
      <mesh
        ref={reactWaveRef}
        name="python-ai-pool-react-wave"
        geometry={assets.reactWaveGeo}
        material={assets.reactWaveMat}
        visible={false}
        frustumCulled={false}
        renderOrder={7}
      />
    </group>
  )
}
