import React, { useCallback, useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { NODES } from '../../data/portfolioData.js'
import { gameActions, getGameState, worldRef } from '../../state/gameState.js'
import { soundEngine } from '../../audio/soundEngine.js'
import {
  getPaintStyleState,
  paintRuntimeRef,
  resolveSanctuaryStyleId,
} from '../paintStyleStore.js'
import {
  computeLocalToWorldPoint,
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
  DEFAULT_AYA_ARBITER_PIVOTS,
  createAyaArbiterKineticState,
  resolveAya3DPickCaseId,
  stepAyaArbiterKinematics,
} from './ayaArbiterKinematics.js'

function getEffectivePortalApertureRadius() {
  if (worldRef.cameraOverride) {
    const ap = worldRef.portalAperture || 0
    if (ap <= 0.01) return 0
    if (ap >= 0.99) return 9999
    return (
      worldRef.portalApertureWorldRadius ||
      THREE.MathUtils.lerp(0.5, 12.2, Math.min(1, ap / 0.38))
    )
  }
  const ap = worldRef.portalAperture || 0
  if (ap >= 0.99) return 9999
  if (ap <= 0.002 && (worldRef.portalApertureWorldRadius || 0) <= 0.05) return 0
  return worldRef.portalApertureWorldRadius || 0
}

/**
 * Blender-sculpted, surface-conforming v2 Stroke Cloud sanctuary base for ValenHack
 * (Mediterranean Floating Civic Citadel & Turia Agora) and DataHelper (Knowledge-Graph
 * & SQL Observatory Base). Aligns 1:1 with the 20-node interactive 3D graphs via dioramaYaw.
 */
function ProjectSanctuaryBase({ node }) {
  const binary = useSanctuaryBinary(node.id)
  const groupRef = useRef()
  const awakenRef = useRef(worldRef.nodeAwakening[node.id] || 0)
  const awakenAgeRef = useRef(worldRef.nodeAwakening[node.id] >= 0.95 ? 8.0 : 0.0)

  const dioramaYaw = useMemo(() => getSanctuaryDioramaYaw(node.id), [node.id])

  const assets = useMemo(() => {
    if (!binary) return null
    const layers = binary.layers || {}
    const initAwaken = worldRef.nodeAwakening[node.id] || 0
    return {
      opaqueGeo: buildGeometryFromBinaryLayer(layers.opaque),
      translucentGeo: buildGeometryFromBinaryLayer(layers.translucent),
      additiveGeo: buildGeometryFromBinaryLayer(layers.additive),
      opaqueMat: createStrokeCloudMaterial({
        mode: 'opaque',
        awaken: initAwaken,
        opacity: 1.0,
      }),
      translucentMat: createStrokeCloudMaterial({
        mode: 'translucent',
        awaken: initAwaken,
        opacity: 0.86,
      }),
      additiveMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: initAwaken,
        opacity: 0.92,
        depthWrite: false,
      }),
    }
  }, [binary, node.id])

  useEffect(() => {
    if (!assets) return undefined
    return () => {
      assets.opaqueGeo.dispose()
      assets.translucentGeo.dispose()
      assets.additiveGeo.dispose()
      assets.opaqueMat.dispose()
      assets.translucentMat.dispose()
      assets.additiveMat.dispose()
    }
  }, [assets])

  useFrame((state, rawDelta) => {
    if (!assets) return
    const delta = Math.min(rawDelta, 0.05)
    const targetAwaken = worldRef.nodeAwakening[node.id] || 0
    if (worldRef.cameraOverride) {
      awakenRef.current = targetAwaken
      awakenAgeRef.current = targetAwaken >= 0.5 ? 8.0 : 0.0
    } else {
      awakenRef.current += (targetAwaken - awakenRef.current) * Math.min(1, delta * 4.2)
      if (awakenRef.current > 0.02) {
        awakenAgeRef.current = Math.min(20, awakenAgeRef.current + delta)
      } else {
        awakenAgeRef.current = 0
      }
    }

    const sealed = isSealedBehindEntryPortal(
      state.camera.position.z,
      getEffectivePortalApertureRadius()
    )
    if (groupRef.current) {
      groupRef.current.visible = !sealed
      if (sealed) return
    }

    const paintStyle = getPaintStyleState()
    const syncOpts = {
      styleId: resolveSanctuaryStyleId(node.id, paintStyle),
      inkContours: paintStyle.inkContours,
    }
    const ov = { awaken: awakenRef.current, awakenAge: awakenAgeRef.current }

    syncStrokeMaterialUniforms(assets.opaqueMat, { ...ov, opacity: 1.0 }, syncOpts)
    syncStrokeMaterialUniforms(assets.translucentMat, { ...ov, opacity: 0.86 }, syncOpts)
    syncStrokeMaterialUniforms(
      assets.additiveMat,
      { ...ov, opacity: 0.35 + awakenRef.current * 0.57 },
      syncOpts
    )
  })

  if (!assets) return null

  return (
    <group
      ref={groupRef}
      rotation={[0, dioramaYaw, 0]}
      name={`${node.id}-painted-sanctuary-base`}
    >
      <mesh geometry={assets.opaqueGeo} material={assets.opaqueMat} frustumCulled={false} />
      <mesh
        geometry={assets.translucentGeo}
        material={assets.translucentMat}
        frustumCulled={false}
        renderOrder={4}
      />
      <mesh
        geometry={assets.additiveGeo}
        material={assets.additiveMat}
        frustumCulled={false}
        renderOrder={5}
      />
    </group>
  )
}

const AYA_TIER_KEYS = Object.freeze([
  'tier_glow_1',
  'tier_glow_2',
  'tier_glow_3',
  'tier_glow_4',
  'tier_glow_5',
  'tier_glow_6',
])

const _ayaNodeWorld = new THREE.Vector3()
const _ayaLightColorTmp = new THREE.Color()

/**
 * Blender-sculpted Cold Nordic Concentric Timber Sanctuary & Articulated Kinetic Arbiter Balance
 * for AYA (Junction 2026 · Tieto Challenge). Renders all 14 articulated SCB1 layers from aya.bin
 * with exact rigid-body local pivots (`beam`, `old_pan`, `new_pan`), 6 independent Tier Monolith
 * glow layers (`tier_glow_1..6`), 60fps zero-re-render kinetic physics, direct 3D raycast picking,
 * zero 3D graphs, Entry Portal sealing, and Paint Front awakening.
 */
export function AyaSanctuaryBase({ node }) {
  const binary = useSanctuaryBinary('aya')
  const groupRef = useRef()
  const beamRef = useRef()
  const oldPanRef = useRef()
  const newPanRef = useRef()
  const sweepRef = useRef()
  const arbiterLightRef = useRef()
  const awakenRef = useRef(worldRef.nodeAwakening.aya || 0)
  const awakenAgeRef = useRef(worldRef.nodeAwakening.aya >= 0.95 ? 8.0 : 0.0)
  const kineticRef = useRef(
    createAyaArbiterKineticState(worldRef.selectedAyaCaseId, DEFAULT_AYA_ARBITER_PIVOTS)
  )

  const dioramaYaw = useMemo(() => getSanctuaryDioramaYaw('aya'), [])

  const assets = useMemo(() => {
    if (!binary) return null
    const layers = binary.layers || {}
    const meta = binary.meta || {}
    const initAwaken = worldRef.nodeAwakening.aya || 0
    const pivots = {
      beamPivot: meta.beamPivot || DEFAULT_AYA_ARBITER_PIVOTS.beamPivot,
      oldPanPivot: meta.oldPanPivot || DEFAULT_AYA_ARBITER_PIVOTS.oldPanPivot,
      newPanPivot: meta.newPanPivot || DEFAULT_AYA_ARBITER_PIVOTS.newPanPivot,
      armHalfSpan: Number(meta.armHalfSpan ?? DEFAULT_AYA_ARBITER_PIVOTS.armHalfSpan),
      panDrop: Number(meta.panDrop ?? DEFAULT_AYA_ARBITER_PIVOTS.panDrop),
      sweepCrownCenter: meta.sweepCrownCenter || DEFAULT_AYA_ARBITER_PIVOTS.sweepCrownCenter,
      signoffStoneAnchor:
        meta.signoffStoneAnchor || DEFAULT_AYA_ARBITER_PIVOTS.signoffStoneAnchor,
      tierAnchors:
        Array.isArray(meta.tierAnchors) && meta.tierAnchors.length === 6
          ? meta.tierAnchors
          : DEFAULT_AYA_ARBITER_PIVOTS.tierAnchors,
    }
    return {
      pivots,
      solidGeo: buildGeometryFromBinaryLayer(layers.solid),
      signoffGeo: buildGeometryFromBinaryLayer(layers.signoff_stone),
      beamGeo: buildGeometryFromBinaryLayer(layers.beam),
      oldPanGeo: buildGeometryFromBinaryLayer(layers.old_pan),
      newPanGeo: buildGeometryFromBinaryLayer(layers.new_pan),
      waterGeo: buildGeometryFromBinaryLayer(layers.water),
      glowGeo: buildGeometryFromBinaryLayer(layers.glow),
      sweepGeo: buildGeometryFromBinaryLayer(layers.sweep_stream),
      tierGeos: AYA_TIER_KEYS.map((k) => buildGeometryFromBinaryLayer(layers[k])),
      opaqueMat: createStrokeCloudMaterial({
        mode: 'opaque',
        awaken: initAwaken,
        opacity: 1.0,
      }),
      newPanMat: createStrokeCloudMaterial({
        mode: 'opaque',
        awaken: initAwaken,
        opacity: 1.0,
      }),
      signoffMat: createStrokeCloudMaterial({
        mode: 'opaque',
        awaken: initAwaken,
        opacity: 1.0,
      }),
      waterMat: createStrokeCloudMaterial({
        mode: 'translucent',
        awaken: initAwaken,
        opacity: 0.86,
      }),
      glowMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: initAwaken,
        opacity: 0.92,
        depthWrite: false,
      }),
      sweepMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: initAwaken,
        opacity: 0.94,
        depthWrite: false,
      }),
      tierMats: AYA_TIER_KEYS.map(() =>
        createStrokeCloudMaterial({
          mode: 'additive',
          awaken: initAwaken,
          opacity: 0.9,
          depthWrite: false,
        })
      ),
    }
  }, [binary])

  useEffect(() => {
    if (!assets) return undefined
    return () => {
      if (typeof document !== 'undefined' && document.body.style.cursor === 'pointer') {
        document.body.style.cursor = 'auto'
      }
      assets.solidGeo.dispose()
      assets.signoffGeo.dispose()
      assets.beamGeo.dispose()
      assets.oldPanGeo.dispose()
      assets.newPanGeo.dispose()
      assets.waterGeo.dispose()
      assets.glowGeo.dispose()
      assets.sweepGeo.dispose()
      assets.tierGeos.forEach((g) => g.dispose())
      assets.opaqueMat.dispose()
      assets.newPanMat.dispose()
      assets.signoffMat.dispose()
      assets.waterMat.dispose()
      assets.glowMat.dispose()
      assets.sweepMat.dispose()
      assets.tierMats.forEach((m) => m.dispose())
    }
  }, [assets])

  const handle3DPick = useCallback(
    (targetKind) => (e) => {
      e.stopPropagation()
      if ((e?.delta ?? 0) > 6) return
      const st = getGameState()
      if (!st.started) return
      const nextCaseId = resolveAya3DPickCaseId(targetKind, worldRef.selectedAyaCaseId)
      gameActions.selectAyaCase(nextCaseId)
      if (st.focusedNodeId !== 'aya' || st.sanctuaryAct !== 1) {
        gameActions.scrollToChapter('aya', 1)
      }
      soundEngine.stageStep?.(1)
    },
    []
  )

  const handlePointerOver = useCallback((e) => {
    e.stopPropagation()
    if (getGameState().focusedNodeId === 'aya' && typeof document !== 'undefined') {
      document.body.style.cursor = 'pointer'
    }
  }, [])

  const handlePointerOut = useCallback((e) => {
    e.stopPropagation()
    if (typeof document !== 'undefined' && document.body.style.cursor === 'pointer') {
      document.body.style.cursor = 'auto'
    }
  }, [])

  useFrame((state, rawDelta) => {
    if (!assets) return
    const delta = Math.min(rawDelta, 0.05)
    const isDeterministic = Boolean(worldRef.cameraOverride)
    const targetAwaken = worldRef.nodeAwakening.aya || 0
    if (isDeterministic) {
      awakenRef.current = targetAwaken
      awakenAgeRef.current = targetAwaken >= 0.5 ? 8.0 : 0.0
    } else {
      awakenRef.current += (targetAwaken - awakenRef.current) * Math.min(1, delta * 4.2)
      if (awakenRef.current > 0.02) {
        awakenAgeRef.current = Math.min(20, awakenAgeRef.current + delta)
      } else {
        awakenAgeRef.current = 0
      }
    }

    const sealed = isSealedBehindEntryPortal(
      state.camera.position.z,
      getEffectivePortalApertureRadius()
    )
    if (groupRef.current) {
      groupRef.current.visible = !sealed
    }
    if (sealed) {
      if (arbiterLightRef.current) arbiterLightRef.current.intensity = 0
      return
    }

    const gameState = getGameState()
    const actIndex = gameState.focusedNodeId === 'aya' ? gameState.sanctuaryAct : 1
    const k = stepAyaArbiterKinematics(kineticRef.current, {
      caseId: worldRef.selectedAyaCaseId,
      actIndex,
      delta,
      time: isDeterministic ? 0 : worldRef.time || 0,
      pivots: assets.pivots,
      immediate: isDeterministic,
    })

    const paintStyle = getPaintStyleState()
    const syncOpts = {
      styleId: resolveSanctuaryStyleId('aya', paintStyle),
      inkContours: paintStyle.inkContours,
    }
    const ov = { awaken: awakenRef.current, awakenAge: awakenAgeRef.current }
    const addOpacity = 0.25 + awakenRef.current * 0.75

    syncStrokeMaterialUniforms(assets.opaqueMat, { ...ov, opacity: 1.0 }, syncOpts)
    syncStrokeMaterialUniforms(assets.newPanMat, { ...ov, opacity: 1.0 }, syncOpts)
    syncStrokeMaterialUniforms(assets.signoffMat, { ...ov, opacity: 1.0 }, syncOpts)

    // Subtle gilt-specular response on New Pan (regression alarm) and Sign-Off Stone (Act 3)
    const baseGold = assets.opaqueMat.uniforms.uGoldBoost.value
    assets.newPanMat.uniforms.uGoldBoost.value = Math.min(
      1.65,
      baseGold * (1.0 + k.alarmBlend * 0.42)
    )
    assets.signoffMat.uniforms.uGoldBoost.value = Math.min(
      1.55,
      baseGold * (0.95 + k.signoffGlow * 0.45)
    )

    syncStrokeMaterialUniforms(
      assets.waterMat,
      { ...ov, opacity: 0.34 + awakenRef.current * 0.52 },
      syncOpts
    )
    syncStrokeMaterialUniforms(
      assets.glowMat,
      { ...ov, opacity: addOpacity * (0.78 + k.signoffGlow * 0.18) },
      syncOpts
    )
    syncStrokeMaterialUniforms(
      assets.sweepMat,
      { ...ov, opacity: addOpacity * k.sweepOpacity },
      syncOpts
    )

    for (let i = 0; i < assets.tierMats.length; i++) {
      const tierLevel = k.tierOpacities[i] ?? 0.08
      const tierMat = assets.tierMats[i]
      // Dormant tiers stay subtly readable (~0.18); active tiers blaze vividly (~1.22)
      const tierOpacity = addOpacity * (0.1 + tierLevel * 1.12)
      syncStrokeMaterialUniforms(tierMat, { ...ov, opacity: tierOpacity }, syncOpts)
      tierMat.uniforms.uGoldBoost.value = baseGold * (0.62 + tierLevel * 0.72)
    }

    // Apply exact rigid-body yoke transforms (crucibles stay strictly upright under gravity)
    if (beamRef.current) {
      beamRef.current.rotation.z = k.beamRotationZ
    }
    if (oldPanRef.current) {
      oldPanRef.current.position.set(
        k.oldPanPosition[0],
        k.oldPanPosition[1],
        k.oldPanPosition[2]
      )
      oldPanRef.current.rotation.set(0, 0, 0)
    }
    if (newPanRef.current) {
      newPanRef.current.position.set(
        k.newPanPosition[0],
        k.newPanPosition[1],
        k.newPanPosition[2]
      )
      newPanRef.current.rotation.set(0, 0, 0)
    }
    if (sweepRef.current) {
      const crownY = assets.pivots.sweepCrownCenter[1]
      sweepRef.current.scale.set(1, k.sweepScaleY, 1)
      sweepRef.current.position.set(0, crownY * (1 - k.sweepScaleY), 0)
    }

    // Reactive local point light + Stroke Cloud pointLight slot #4 enrichment
    const lightGain = awakenRef.current * (0.6 + 0.4 * k.lightIntensity)
    if (arbiterLightRef.current) {
      arbiterLightRef.current.position.set(
        k.lightPosition[0],
        k.lightPosition[1],
        k.lightPosition[2]
      )
      _ayaLightColorTmp.setRGB(
        k.lightColorSrgb[0],
        k.lightColorSrgb[1],
        k.lightColorSrgb[2]
      )
      arbiterLightRef.current.color.copy(_ayaLightColorTmp)
      arbiterLightRef.current.intensity = (2.8 + k.lightIntensity * 2.4) * awakenRef.current
    }

    if (node) {
      _ayaNodeWorld.set(...node.position)
      const camDist = state.camera.position.distanceTo(_ayaNodeWorld)
      if (camDist < 78) {
        const lightWorld = computeLocalToWorldPoint(
          node.position,
          dioramaYaw,
          k.lightPosition
        )
        const falloff = THREE.MathUtils.clamp((78 - camDist) / 28, 0, 1)
        paintRuntimeRef.pointLightPos[4].set(
          lightWorld[0],
          lightWorld[1],
          lightWorld[2],
          1.0 / (28 * 28)
        )
        paintRuntimeRef.pointLightCol[4].set(
          k.lightColorLinear[0],
          k.lightColorLinear[1],
          k.lightColorLinear[2],
          (0.9 + lightGain * 1.45) * falloff
        )
      }
    }
  })

  if (!node || !assets) return null

  return (
    <group
      ref={groupRef}
      rotation={[0, dioramaYaw, 0]}
      name="aya-painted-sanctuary-base"
    >
      <pointLight
        ref={arbiterLightRef}
        position={[0, 4.7, 0.4]}
        color="#ff6e48"
        intensity={0}
        distance={26}
        decay={1.6}
      />

      <mesh geometry={assets.solidGeo} material={assets.opaqueMat} frustumCulled={false} />
      <mesh geometry={assets.signoffGeo} material={assets.signoffMat} frustumCulled={false} />

      <group ref={beamRef} position={assets.pivots.beamPivot} name="aya-arbiter-beam">
        <mesh geometry={assets.beamGeo} material={assets.opaqueMat} frustumCulled={false} />
      </group>

      <group ref={oldPanRef} position={assets.pivots.oldPanPivot} name="aya-arbiter-old-pan">
        <mesh geometry={assets.oldPanGeo} material={assets.opaqueMat} frustumCulled={false} />
        <mesh
          name="aya-hit-old-pan"
          visible={false}
          position={[0, 0.75, 0]}
          onClick={handle3DPick('old_pan')}
          onPointerOver={handlePointerOver}
          onPointerOut={handlePointerOut}
        >
          <cylinderGeometry args={[1.35, 1.25, 2.6, 10]} />
          <meshBasicMaterial />
        </mesh>
      </group>

      <group ref={newPanRef} position={assets.pivots.newPanPivot} name="aya-arbiter-new-pan">
        <mesh geometry={assets.newPanGeo} material={assets.newPanMat} frustumCulled={false} />
        <mesh
          name="aya-hit-new-pan"
          visible={false}
          position={[0, 0.75, 0]}
          onClick={handle3DPick('new_pan')}
          onPointerOver={handlePointerOver}
          onPointerOut={handlePointerOut}
        >
          <cylinderGeometry args={[1.35, 1.25, 2.6, 10]} />
          <meshBasicMaterial />
        </mesh>
      </group>

      {/* Invisible non-MRT-polluting raycast hitboxes for Tier 1-4 Monoliths */}
      {assets.pivots.tierAnchors.slice(0, 4).map((anchor, idx) => {
        const topY = anchor[1] + 0.35
        const baseY = 1.45
        const height = Math.max(2.2, topY - baseY)
        return (
          <mesh
            key={`tier-hit-${idx + 1}`}
            name={`aya-hit-tier-${idx + 1}`}
            visible={false}
            position={[anchor[0], baseY + height * 0.5, anchor[2]]}
            onClick={handle3DPick(`tier_${idx + 1}`)}
            onPointerOver={handlePointerOver}
            onPointerOut={handlePointerOut}
          >
            <boxGeometry args={[1.3, height, 1.3]} />
            <meshBasicMaterial />
          </mesh>
        )
      })}

      <mesh
        geometry={assets.waterGeo}
        material={assets.waterMat}
        frustumCulled={false}
        renderOrder={4}
      />
      <mesh
        geometry={assets.glowGeo}
        material={assets.glowMat}
        frustumCulled={false}
        renderOrder={5}
      />
      <group ref={sweepRef} name="aya-sweep-stream">
        <mesh
          geometry={assets.sweepGeo}
          material={assets.sweepMat}
          frustumCulled={false}
          renderOrder={6}
        />
      </group>
      {assets.tierGeos.map((geo, idx) => (
        <mesh
          key={AYA_TIER_KEYS[idx]}
          name={`aya-${AYA_TIER_KEYS[idx]}`}
          geometry={geo}
          material={assets.tierMats[idx]}
          frustumCulled={false}
          renderOrder={6}
        />
      ))}
    </group>
  )
}

export function ValenHackSanctuaryBase({ node }) {
  if (!node) return null
  return <ProjectSanctuaryBase node={node} />
}

export function DataHelperSanctuaryBase({ node }) {
  if (!node) return null
  return <ProjectSanctuaryBase node={node} />
}

export function PaintedProjectSanctuaries() {
  const ayaNode = useMemo(() => NODES.find((n) => n.id === 'aya'), [])
  const valenNode = useMemo(() => NODES.find((n) => n.id === 'valenhack'), [])
  const dataNode = useMemo(() => NODES.find((n) => n.id === 'datahelper'), [])

  return (
    <group name="painted-project-sanctuaries">
      {ayaNode && (
        <group position={ayaNode.position}>
          <AyaSanctuaryBase node={ayaNode} />
        </group>
      )}
      {valenNode && (
        <group position={valenNode.position}>
          <ValenHackSanctuaryBase node={valenNode} />
        </group>
      )}
      {dataNode && (
        <group position={dataNode.position}>
          <DataHelperSanctuaryBase node={dataNode} />
        </group>
      )}
    </group>
  )
}
