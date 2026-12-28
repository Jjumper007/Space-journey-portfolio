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
  SANCTUARY_FAN_LAYOUT,
  getSanctuaryDioramaYaw,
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
import {
  TECH_HERO_PORTAL_POS,
  TECH_HORIZON_SUN_POS,
  createCodeGlyphAtlasTexture,
  createCodeGlyphItems,
  createCodeGlyphPassMaterial,
  createTechCodeStreamCurves,
} from './techJourneyStrokes.js'

const _tmpVec = new THREE.Vector3()
const _tmpTan = new THREE.Vector3()
const _tmpObj = new THREE.Object3D()
const _tmpWorldSun = new THREE.Vector3()
const _tmpWorldPortal = new THREE.Vector3()

function wrapUnit(u) {
  return ((u % 1.0) + 1.0) % 1.0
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
 * Blender-sculpted, surface-conforming v2 Stroke Cloud implementation of Technical Journey.
 * Features seamless phyllotaxis astrolabe courtyard, scholar promenade, Hero Crystal Portal,
 * armillary sphere, colonnade, developer lectern, syntax steles, 4 floating syntax-highlighted
 * code terminal slates, 3D math/code sculptures, and 105 crisp MRT-pass code glyph cards.
 */
export function TechJourneySanctuary({
  node = null,
  dioramaYaw = undefined,
  stateRef = worldRef,
  seed = 8831,
}) {
  const binary = useSanctuaryBinary('tech')

  const nodeId = node?.id || 'tech'
  const fanSpec = SANCTUARY_FAN_LAYOUT[nodeId] || SANCTUARY_FAN_LAYOUT.tech
  const nodePos = node?.position || fanSpec.position
  const nodeRadius = node?.radius || fanSpec.radius
  const resolvedYaw = dioramaYaw !== undefined ? dioramaYaw : getSanctuaryDioramaYaw(nodeId)

  const rootRef = useRef()
  const mathGroupRef = useRef()
  const codeGroupRef = useRef()
  const glyphMeshRef = useRef()
  const frontRef = useRef(
    createPaintFrontController(stateRef?.nodeAwakening?.[nodeId] || 0)
  )

  const assets = useMemo(() => {
    if (!binary) return null
    const layers = binary.layers || {}
    const groupOffset = binary.meta?.groupOffset || [0, -4.2, 0]

    const streamCurves = createTechCodeStreamCurves()
    const glyphData = createCodeGlyphItems(105, seed + 11588)
    const glyphGeo = new THREE.PlaneGeometry(1.22, 0.62)
    glyphGeo.setAttribute('aTileUv', new THREE.InstancedBufferAttribute(glyphData.tileUvs, 2))
    glyphGeo.setAttribute('aColorMix', new THREE.InstancedBufferAttribute(glyphData.colorMixes, 1))
    const glyphAtlas = createCodeGlyphAtlasTexture()
    const glyphMat = createCodeGlyphPassMaterial(glyphAtlas)

    const initAwaken = stateRef?.nodeAwakening?.[nodeId] || 0
    return {
      groupOffset,
      solidGeo: buildGeometryFromBinaryLayer(layers.solid),
      washGeo: buildGeometryFromBinaryLayer(layers.wash),
      glowGeo: buildGeometryFromBinaryLayer(layers.glow),
      mathGeo: buildGeometryFromBinaryLayer(layers.math),
      codeGeo: buildGeometryFromBinaryLayer(layers.code),
      glyphGeo,
      glyphItems: glyphData.items,
      streamCurves,
      glyphAtlas,
      glyphMat,
      solidMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: initAwaken }),
      washMat: createStrokeCloudMaterial({ mode: 'translucent', awaken: initAwaken, opacity: 0.85 }),
      glowMat: createStrokeCloudMaterial({ mode: 'additive', awaken: initAwaken, depthWrite: false }),
      mathMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: initAwaken }),
      codeMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: initAwaken }),
    }
  }, [binary, nodeId, seed, stateRef])

  useEffect(() => {
    if (!assets) return undefined
    return () => {
      assets.solidGeo.dispose()
      assets.washGeo.dispose()
      assets.glowGeo.dispose()
      assets.mathGeo.dispose()
      assets.codeGeo.dispose()
      assets.glyphGeo.dispose()
      assets.solidMat.dispose()
      assets.washMat.dispose()
      assets.glowMat.dispose()
      assets.mathMat.dispose()
      assets.codeMat.dispose()
      assets.glyphMat.dispose()
      if (assets.glyphAtlas) assets.glyphAtlas.dispose()
    }
  }, [assets])

  useFrame((state, rawDelta) => {
    if (!assets) return
    const delta = Math.min(rawDelta, 0.05)
    const isDeterministic = Boolean(stateRef?.cameraOverride)
    const t = isDeterministic ? 3.5 : (stateRef?.time ?? state.clock.elapsedTime)

    const apertureRadius = getEffectiveApertureRadius(stateRef)
    const sealed = isSealedBehindEntryPortal(state.camera.position.z, apertureRadius)
    if (rootRef.current) {
      rootRef.current.visible = !sealed
    }
    if (sealed) {
      paintRuntimeRef.pointLightCol[2].w = 0
      paintRuntimeRef.pointLightCol[7].w = 0
      return
    }

    const storedAwaken = stateRef?.nodeAwakening?.[nodeId] || 0
    const pulse = computePulseBoost(stateRef, nodePos, nodeRadius)
    const front = stepPaintFrontController(frontRef.current, storedAwaken, delta, {
      pulseBoost: pulse,
      immediate: isDeterministic,
      sweepSpeed: 0.56,
    })

    const camDist = Math.hypot(
      state.camera.position.x - nodePos[0],
      state.camera.position.y - nodePos[1],
      state.camera.position.z - nodePos[2]
    )
    const detailFade = 1.0 - THREE.MathUtils.smoothstep(camDist, 64, 128)
    const awakenVis = THREE.MathUtils.smoothstep(front.awaken, 0.04, 0.58)
    const pulseLift = 1.0 + pulse * 0.42

    const paintStyle = getPaintStyleState()
    const syncOpts = {
      styleId: resolveSanctuaryStyleId('tech', paintStyle),
      inkContours: paintStyle.inkContours,
    }
    const ov = { awaken: front.awaken, awakenAge: front.awakenAge }

    syncStrokeMaterialUniforms(assets.solidMat, { ...ov, opacity: 1.0 }, syncOpts)
    syncStrokeMaterialUniforms(
      assets.washMat,
      { ...ov, opacity: (0.28 + awakenVis * 0.54) * (0.35 + 0.65 * detailFade) },
      syncOpts
    )
    syncStrokeMaterialUniforms(
      assets.glowMat,
      { ...ov, opacity: Math.min(1.25, (0.06 + awakenVis * 0.88) * pulseLift * detailFade) },
      syncOpts
    )
    syncStrokeMaterialUniforms(assets.mathMat, { ...ov, opacity: 1.0 }, syncOpts)
    syncStrokeMaterialUniforms(assets.codeMat, { ...ov, opacity: 1.0 }, syncOpts)

    if (mathGroupRef.current) {
      mathGroupRef.current.position.y = Math.sin(t * 0.85) * 0.22
    }
    if (codeGroupRef.current) {
      codeGroupRef.current.position.y = Math.sin(t * 0.72 + 1.2) * 0.14
    }

    assets.glyphMat.uniforms.uAwaken.value = Math.min(1.2, front.awaken + pulse * 0.4)
    assets.glyphMat.uniforms.uDistFade.value = detailFade

    if (glyphMeshRef.current) {
      const showGlyphs = detailFade > 0.02 && front.awaken > 0.08
      glyphMeshRef.current.visible = showGlyphs
      if (showGlyphs) {
        const items = assets.glyphItems
        const curves = assets.streamCurves
        for (let i = 0; i < items.length; i++) {
          const item = items[i]
          const u = wrapUnit(item.t0 + t * item.speed)
          const curve = curves[item.curveIdx]
          curve.getPointAt(u, _tmpVec)
          curve.getTangentAt(u, _tmpTan)

          const endFade =
            THREE.MathUtils.smoothstep(u, 0.02, 0.14) *
            (1.0 - THREE.MathUtils.smoothstep(u, 0.86, 0.98))
          const wobbleY = Math.sin(t * 1.35 + item.wobblePhase) * 0.08
          const spread = 0.34 + Math.abs(u - 0.5) * 0.58

          _tmpObj.position.set(
            _tmpVec.x,
            _tmpVec.y + item.lateralY * spread + wobbleY,
            _tmpVec.z + item.lateralZ * spread
          )
          const flowYaw = Math.atan2(_tmpTan.x, Math.abs(_tmpTan.z) + 2.4) * 0.24
          const flowRoll = _tmpTan.y * 0.24
          _tmpObj.rotation.set(0.04, flowYaw, flowRoll)
          _tmpObj.scale.setScalar(item.scale * endFade)
          _tmpObj.updateMatrix()
          glyphMeshRef.current.setMatrixAt(i, _tmpObj.matrix)
        }
        glyphMeshRef.current.instanceMatrix.needsUpdate = true
      }
    }

    const cosY = Math.cos(resolvedYaw)
    const sinY = Math.sin(resolvedYaw)
    _tmpWorldSun.set(
      nodePos[0] + TECH_HORIZON_SUN_POS[0] * cosY + TECH_HORIZON_SUN_POS[2] * sinY,
      nodePos[1] + assets.groupOffset[1] + TECH_HORIZON_SUN_POS[1] + 1.2,
      nodePos[2] - TECH_HORIZON_SUN_POS[0] * sinY + TECH_HORIZON_SUN_POS[2] * cosY
    )
    _tmpWorldPortal.set(
      nodePos[0] + TECH_HERO_PORTAL_POS[0] * cosY + TECH_HERO_PORTAL_POS[2] * sinY,
      nodePos[1] + assets.groupOffset[1] + 2.6,
      nodePos[2] - TECH_HERO_PORTAL_POS[0] * sinY + TECH_HERO_PORTAL_POS[2] * cosY
    )

    paintRuntimeRef.pointLightPos[2].set(
      _tmpWorldSun.x,
      _tmpWorldSun.y,
      _tmpWorldSun.z,
      1.0 / (54 * 54)
    )
    paintRuntimeRef.pointLightCol[2].set(
      1.0,
      0.48,
      0.18,
      (0.28 + front.awaken * 0.95) * detailFade
    )

    paintRuntimeRef.pointLightPos[7].set(
      _tmpWorldPortal.x,
      _tmpWorldPortal.y,
      _tmpWorldPortal.z,
      1.0 / (28 * 28)
    )
    paintRuntimeRef.pointLightCol[7].set(
      0.28,
      0.86,
      0.78,
      (0.22 + front.awaken * 0.72 + pulse * 0.45) * detailFade
    )
  })

  if (!assets) return null

  return (
    <group
      ref={rootRef}
      name="tech-journey-stroke-sanctuary"
      position={assets.groupOffset}
      rotation={[0, resolvedYaw, 0]}
    >
      <mesh
        name="tech-solid-strokes"
        geometry={assets.solidGeo}
        material={assets.solidMat}
        frustumCulled={false}
        renderOrder={0}
      />

      <mesh
        name="tech-wash-strokes"
        geometry={assets.washGeo}
        material={assets.washMat}
        frustumCulled={false}
        renderOrder={4}
      />

      <mesh
        name="tech-glow-strokes"
        geometry={assets.glowGeo}
        material={assets.glowMat}
        frustumCulled={false}
        renderOrder={6}
      />

      <group ref={mathGroupRef} name="tech-math-sculptures">
        <mesh
          geometry={assets.mathGeo}
          material={assets.mathMat}
          frustumCulled={false}
          renderOrder={3}
        />
      </group>

      <group ref={codeGroupRef} name="tech-code-terminals">
        <mesh
          geometry={assets.codeGeo}
          material={assets.codeMat}
          frustumCulled={false}
          renderOrder={3}
        />
      </group>

      <instancedMesh
        ref={glyphMeshRef}
        name="tech-code-glyphs-pass"
        args={[assets.glyphGeo, assets.glyphMat, assets.glyphItems.length]}
        frustumCulled={false}
        renderOrder={12}
      />
    </group>
  )
}

export default TechJourneySanctuary
