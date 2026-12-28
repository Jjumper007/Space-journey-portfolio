import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { worldRef } from '../../../src/state/gameState.js'
import { paintRuntimeRef, usePaintStyle } from '../../../src/paint/paintStyleStore.js'
import {
  PROTO_PAINT_STYLES,
  protoPaintRuntimeRef,
} from '../paint/protoPaintStyles.js'
import {
  createCodeGlyphAtlasTexture,
  createCodeGlyphPassMaterial,
  buildTechJourneyStrokeGeometries,
} from '../../../src/paint/worlds/techJourneyStrokes.js'
import {
  buildGeometryFromStrokeList,
  compilePaletteOverride,
  createStrokeCloudMaterial,
  syncSanctuaryMaterial,
  applyCompiledPaletteToRuntime,
} from './strokeJsonRuntime.js'
import {
  DEFAULT_AYA_ARBITER_PIVOTS,
  createAyaArbiterKineticState,
  stepAyaArbiterKinematics,
} from '../../../src/paint/worlds/ayaArbiterKinematics.js'
import { DATA_SCIENCE_NATURAL_PALETTE } from './data-science/palette.js'

import originsData from './origins/strokes.json'
import techData from './tech/strokes.json'
import pythonAiData from './python-ai/strokes.json'
import ayaData from './aya/strokes.json'
import datahelperData from './datahelper/strokes.json'
import valenhackData from './valenhack/strokes.json'
import dataScienceData from './data-science/strokes.json'

export const RECOMMENDED_SANCTUARY_STYLES = Object.freeze({
  origins: 'gold-leaf',
  tech: 'palette-knife',
  'python-ai': 'impasto',
  aya: 'gold-leaf',
  'data-science': 'impasto',
  valenhack: 'swirl',
  datahelper: 'palette-knife',
})

export const COMPILED_DATA_SCIENCE_PALETTE = compilePaletteOverride(DATA_SCIENCE_NATURAL_PALETTE)

function resolveStyleId(sanctuaryId, perSanctuaryStyle, globalStyleId) {
  if (perSanctuaryStyle && RECOMMENDED_SANCTUARY_STYLES[sanctuaryId]) {
    return RECOMMENDED_SANCTUARY_STYLES[sanctuaryId]
  }
  return globalStyleId || 'impasto'
}

// ============================================================================
// 1. ORIGINS SANCTUARY (Blender-sculpted Monolith on Floating Island)
// ============================================================================
export function BlenderOriginsSanctuary({ node, perSanctuaryStyle = true }) {
  const { styleId: globalStyleId, inkContours } = usePaintStyle()
  const orbitRef = useRef()
  const fragRefs = useRef([])
  const awakenRef = useRef(worldRef.nodeAwakening.origins ?? 1)
  const awakenAgeRef = useRef(10.0)

  const assets = useMemo(() => {
    const layers = originsData.layers || {}
    const fragOffsets = originsData.meta?.fragmentOffsets || [
      [-14.6, 1.6, 5.2],
      [14.8, 2.4, 4.4],
      [-13.2, -3.2, -6.5],
      [13.6, -2.6, -5.8],
      [-8.2, 6.2, -10.2],
      [8.8, 5.8, -9.6],
      [-11.2, -5.8, 6.8],
      [11.4, -5.2, 6.2],
    ]
    const fragmentGeos = []
    for (let i = 0; i < 8; i++) {
      fragmentGeos.push(buildGeometryFromStrokeList(layers[`fragment_${i}`] || []))
    }
    return {
      solidGeo: buildGeometryFromStrokeList(layers.solid || []),
      waterGeo: buildGeometryFromStrokeList(layers.water || []),
      glowGeo: buildGeometryFromStrokeList(layers.glow || []),
      orbitGeo: buildGeometryFromStrokeList(layers.orbit || []),
      fragmentGeos,
      fragOffsets,
      solidMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: 1.0 }),
      waterMat: createStrokeCloudMaterial({ mode: 'translucent', awaken: 1.0, opacity: 0.88 }),
      glowMat: createStrokeCloudMaterial({ mode: 'additive', awaken: 1.0, depthWrite: false }),
      orbitMat: createStrokeCloudMaterial({ mode: 'additive', awaken: 1.0, depthWrite: false }),
    }
  }, [])

  useEffect(() => {
    return () => {
      assets.solidGeo.dispose()
      assets.waterGeo.dispose()
      assets.glowGeo.dispose()
      assets.orbitGeo.dispose()
      assets.fragmentGeos.forEach((g) => g.dispose())
      assets.solidMat.dispose()
      assets.waterMat.dispose()
      assets.glowMat.dispose()
      assets.orbitMat.dispose()
    }
  }, [assets])

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    const t = worldRef.time
    const targetAwaken = worldRef.nodeAwakening[node?.id || 'origins'] ?? 1
    awakenRef.current += (targetAwaken - awakenRef.current) * Math.min(1, dt * 4.5)
    awakenAgeRef.current = awakenRef.current > 0.02 ? Math.min(20, awakenAgeRef.current + dt) : 0

    const effStyle = resolveStyleId('origins', perSanctuaryStyle, globalStyleId)
    const syncOpts = { styleId: effStyle, inkContours }
    const ov = { awaken: awakenRef.current, awakenAge: awakenAgeRef.current }

    syncSanctuaryMaterial(assets.solidMat, ov, syncOpts)
    syncSanctuaryMaterial(assets.waterMat, { ...ov, opacity: 0.86 }, syncOpts)
    syncSanctuaryMaterial(assets.glowMat, { ...ov, opacity: 0.92 }, syncOpts)
    syncSanctuaryMaterial(assets.orbitMat, { ...ov, opacity: 0.94 }, syncOpts)

    if (orbitRef.current) {
      orbitRef.current.rotation.y = Math.sin(t * 0.22) * 0.06
    }
    for (let i = 0; i < assets.fragOffsets.length; i++) {
      const grp = fragRefs.current[i]
      if (!grp) continue
      const base = assets.fragOffsets[i]
      grp.position.set(
        base[0],
        base[1] + Math.sin(t * (0.75 + i * 0.11) + i * 1.4) * 0.42,
        base[2]
      )
      grp.rotation.y = t * (0.14 + (i % 3) * 0.05) * (i % 2 === 0 ? 1 : -1)
    }
  })

  return (
    <group name="blender-origins-sanctuary">
      <mesh geometry={assets.solidGeo} material={assets.solidMat} frustumCulled={false} />
      <mesh geometry={assets.waterGeo} material={assets.waterMat} frustumCulled={false} renderOrder={4} />
      <mesh geometry={assets.glowGeo} material={assets.glowMat} frustumCulled={false} renderOrder={6} />
      <group ref={orbitRef}>
        <mesh geometry={assets.orbitGeo} material={assets.orbitMat} frustumCulled={false} renderOrder={5} />
      </group>
      {assets.fragmentGeos.map((geo, idx) => (
        <group
          key={idx}
          ref={(el) => {
            fragRefs.current[idx] = el
          }}
          position={assets.fragOffsets[idx]}
        >
          <mesh geometry={geo} material={assets.solidMat} frustumCulled={false} />
        </group>
      ))}
    </group>
  )
}

// ============================================================================
// 2. TECHNICAL JOURNEY SANCTUARY (Uniform Ground + Rich Math & Code)
// ============================================================================
const _techTmpVec = new THREE.Vector3()
const _techTmpTan = new THREE.Vector3()
const _techTmpObj = new THREE.Object3D()

export function BlenderTechJourneySanctuary({ node, perSanctuaryStyle = true }) {
  const { styleId: globalStyleId, inkContours } = usePaintStyle()
  const mathGroupRef = useRef()
  const codeGroupRef = useRef()
  const glyphMeshRef = useRef()
  const awakenRef = useRef(worldRef.nodeAwakening.tech ?? 1)
  const awakenAgeRef = useRef(10.0)

  const groupOffset = techData.meta?.groupOffset || [0, -4.2, 0]

  const assets = useMemo(() => {
    const layers = techData.layers || {}
    // Reuse crisp MRT-bypass code glyph particles along the braided stream from src/ read-only!
    const refTech = buildTechJourneyStrokeGeometries(8831)
    const glyphAtlas = createCodeGlyphAtlasTexture()
    const glyphMat = createCodeGlyphPassMaterial(glyphAtlas)

    // Dispose unused baseline stroke geometries immediately; keep only glyphGeo & curve
    refTech.solidGeo?.dispose()
    refTech.washGeo?.dispose()
    refTech.glowGeo?.dispose()

    return {
      solidGeo: buildGeometryFromStrokeList(layers.solid || []),
      washGeo: buildGeometryFromStrokeList(layers.wash || []),
      glowGeo: buildGeometryFromStrokeList(layers.glow || []),
      mathGeo: buildGeometryFromStrokeList(layers.math || []),
      codeGeo: buildGeometryFromStrokeList(layers.code || []),
      glyphGeo: refTech.glyphGeo,
      glyphSpecs: refTech.glyphSpecs || [],
      codeStreamCurve: refTech.codeStreamCurve,
      glyphAtlas,
      glyphMat,
      solidMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: 1.0 }),
      washMat: createStrokeCloudMaterial({ mode: 'translucent', awaken: 1.0, opacity: 0.85 }),
      glowMat: createStrokeCloudMaterial({ mode: 'additive', awaken: 1.0, depthWrite: false }),
      mathMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: 1.0 }),
      codeMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: 1.0 }),
    }
  }, [])

  useEffect(() => {
    return () => {
      assets.solidGeo.dispose()
      assets.washGeo.dispose()
      assets.glowGeo.dispose()
      assets.mathGeo.dispose()
      assets.codeGeo.dispose()
      assets.glyphGeo?.dispose()
      assets.glyphAtlas?.dispose()
      assets.glyphMat?.dispose()
      assets.solidMat.dispose()
      assets.washMat.dispose()
      assets.glowMat.dispose()
      assets.mathMat.dispose()
      assets.codeMat.dispose()
    }
  }, [assets])

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    const t = worldRef.time
    const targetAwaken = worldRef.nodeAwakening[node?.id || 'tech'] ?? 1
    awakenRef.current += (targetAwaken - awakenRef.current) * Math.min(1, dt * 4.5)
    awakenAgeRef.current = awakenRef.current > 0.02 ? Math.min(20, awakenAgeRef.current + dt) : 0

    const effStyle = resolveStyleId('tech', perSanctuaryStyle, globalStyleId)
    const syncOpts = { styleId: effStyle, inkContours }
    const ov = { awaken: awakenRef.current, awakenAge: awakenAgeRef.current }

    syncSanctuaryMaterial(assets.solidMat, ov, syncOpts)
    syncSanctuaryMaterial(assets.washMat, { ...ov, opacity: 0.82 }, syncOpts)
    syncSanctuaryMaterial(assets.glowMat, { ...ov, opacity: 0.94 }, syncOpts)
    syncSanctuaryMaterial(assets.mathMat, ov, syncOpts)
    syncSanctuaryMaterial(assets.codeMat, ov, syncOpts)

    if (mathGroupRef.current) {
      mathGroupRef.current.position.y = Math.sin(t * 0.85) * 0.22
    }
    if (codeGroupRef.current) {
      codeGroupRef.current.position.y = Math.sin(t * 0.72 + 1.2) * 0.14
    }

    // Animate crisp MRT-bypass code glyph cards gliding along the braided code stream
    const mesh = glyphMeshRef.current
    const curve = assets.codeStreamCurve
    const specs = assets.glyphSpecs
    if (mesh && curve && specs.length > 0) {
      for (let i = 0; i < specs.length; i++) {
        const sp = specs[i]
        const u = (((sp.t0 + t * sp.speed) % 1) + 1) % 1
        curve.getPointAt(u, _techTmpVec)
        curve.getTangentAt(u, _techTmpTan)
        _techTmpObj.position.set(
          _techTmpVec.x,
          _techTmpVec.y + sp.offsetY + Math.sin(t * 1.6 + sp.phase) * 0.12,
          _techTmpVec.z + sp.offsetZ
        )
        _techTmpObj.rotation.set(0, Math.atan2(_techTmpTan.x, _techTmpTan.z) * 0.25, 0)
        const s = (sp.scale || 1.0) * (0.25 + 0.75 * awakenRef.current)
        _techTmpObj.scale.set(s, s, s)
        _techTmpObj.updateMatrix()
        mesh.setMatrixAt(i, _techTmpObj.matrix)
      }
      mesh.instanceMatrix.needsUpdate = true
    }
  })

  return (
    <group position={groupOffset} name="blender-tech-sanctuary">
      <mesh geometry={assets.solidGeo} material={assets.solidMat} frustumCulled={false} />
      <mesh geometry={assets.washGeo} material={assets.washMat} frustumCulled={false} renderOrder={4} />
      <mesh geometry={assets.glowGeo} material={assets.glowMat} frustumCulled={false} renderOrder={6} />
      <group ref={mathGroupRef}>
        <mesh geometry={assets.mathGeo} material={assets.mathMat} frustumCulled={false} renderOrder={3} />
      </group>
      <group ref={codeGroupRef}>
        <mesh geometry={assets.codeGeo} material={assets.codeMat} frustumCulled={false} renderOrder={3} />
      </group>
      {assets.glyphGeo && assets.glyphSpecs.length > 0 && (
        <instancedMesh
          ref={glyphMeshRef}
          args={[assets.glyphGeo, assets.glyphMat, assets.glyphSpecs.length]}
          frustumCulled={false}
          renderOrder={12}
        />
      )}
    </group>
  )
}

// ============================================================================
// 3. PYTHON & AI SANCTUARY + SOLID COMPANION ROBOT
// ============================================================================
const _robLookDir = new THREE.Vector3()
const _robWorld = new THREE.Vector3()

export function BlenderPythonAiSanctuary({ node, perSanctuaryStyle = true }) {
  const { styleId: globalStyleId, inkContours } = usePaintStyle()
  const chassisRef = useRef()
  const headRef = useRef()
  const leftArmRef = useRef()
  const rightArmRef = useRef()
  const waveRefs = useRef([])
  const awakenRef = useRef(worldRef.nodeAwakening['python-ai'] ?? 1)
  const awakenAgeRef = useRef(10.0)

  const groupOffset = pythonAiData.meta?.groupOffset || [0, -3.55, 0]
  const robotScale = pythonAiData.meta?.robotScale || 1.48
  const robotRootY = pythonAiData.meta?.robotRootY ?? 0.95

  const assets = useMemo(() => {
    const layers = pythonAiData.layers || {}
    return {
      terraceGeo: buildGeometryFromStrokeList(layers.terrace_solid || []),
      poolGeo: buildGeometryFromStrokeList(layers.pool_water || []),
      glintGeo: buildGeometryFromStrokeList(layers.pool_glint || []),
      headSolidGeo: buildGeometryFromStrokeList(layers.robot_head_solid || []),
      headGlowGeo: buildGeometryFromStrokeList(layers.robot_head_glow || []),
      torsoSolidGeo: buildGeometryFromStrokeList(layers.robot_torso_solid || []),
      torsoGlowGeo: buildGeometryFromStrokeList(layers.robot_torso_glow || []),
      leftArmGeo: buildGeometryFromStrokeList(layers.robot_left_arm || []),
      rightArmGeo: buildGeometryFromStrokeList(layers.robot_right_arm || []),
      waveGeos: [
        buildGeometryFromStrokeList(layers.robot_hover_wave_0 || []),
        buildGeometryFromStrokeList(layers.robot_hover_wave_1 || []),
        buildGeometryFromStrokeList(layers.robot_hover_wave_2 || []),
      ],
      solidMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: 1.0 }),
      poolMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: 1.0 }),
      glowMat: createStrokeCloudMaterial({ mode: 'additive', awaken: 1.0, depthWrite: false }),
      robotBodyMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: 1.0 }),
      robotGlowMat: createStrokeCloudMaterial({ mode: 'additive', awaken: 1.0, depthWrite: false }),
      waveMats: [0, 1, 2].map(() =>
        createStrokeCloudMaterial({ mode: 'additive', awaken: 1.0, depthWrite: false })
      ),
    }
  }, [])

  useEffect(() => {
    return () => {
      assets.terraceGeo.dispose()
      assets.poolGeo.dispose()
      assets.glintGeo.dispose()
      assets.headSolidGeo.dispose()
      assets.headGlowGeo.dispose()
      assets.torsoSolidGeo.dispose()
      assets.torsoGlowGeo.dispose()
      assets.leftArmGeo.dispose()
      assets.rightArmGeo.dispose()
      assets.waveGeos.forEach((g) => g.dispose())
      assets.solidMat.dispose()
      assets.poolMat.dispose()
      assets.glowMat.dispose()
      assets.robotBodyMat.dispose()
      assets.robotGlowMat.dispose()
      assets.waveMats.forEach((m) => m.dispose())
    }
  }, [assets])

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    const t = worldRef.time
    const targetAwaken = worldRef.nodeAwakening[node?.id || 'python-ai'] ?? 1
    awakenRef.current += (targetAwaken - awakenRef.current) * Math.min(1, dt * 4.5)
    awakenAgeRef.current = awakenRef.current > 0.02 ? Math.min(20, awakenAgeRef.current + dt) : 0

    const effStyle = resolveStyleId('python-ai', perSanctuaryStyle, globalStyleId)
    const syncOpts = { styleId: effStyle, inkContours }
    const ov = { awaken: awakenRef.current, awakenAge: awakenAgeRef.current }

    syncSanctuaryMaterial(assets.solidMat, ov, syncOpts)
    syncSanctuaryMaterial(assets.poolMat, ov, syncOpts)
    syncSanctuaryMaterial(assets.glowMat, { ...ov, opacity: 0.94 }, syncOpts)
    syncSanctuaryMaterial(assets.robotBodyMat, ov, syncOpts)
    syncSanctuaryMaterial(assets.robotGlowMat, { ...ov, opacity: 0.98 }, syncOpts)

    // Smooth hovering & friendly gaze tracking toward orbit camera
    const bob = Math.sin(t * 1.45) * 0.30
    if (chassisRef.current) {
      chassisRef.current.position.y = robotRootY + bob
      chassisRef.current.getWorldPosition(_robWorld)
      _robLookDir.subVectors(state.camera.position, _robWorld)
      const hLen = Math.hypot(_robLookDir.x, _robLookDir.z)
      if (hLen > 0.1) {
        const yaw = THREE.MathUtils.clamp(Math.atan2(_robLookDir.x, _robLookDir.z), -0.95, 0.95)
        const pitch = THREE.MathUtils.clamp(-Math.atan2(_robLookDir.y, hLen) * 0.25, -0.18, 0.18)
        chassisRef.current.rotation.y += (yaw - chassisRef.current.rotation.y) * Math.min(1, dt * 4.0)
        chassisRef.current.rotation.x += (pitch - chassisRef.current.rotation.x) * Math.min(1, dt * 4.0)
        chassisRef.current.rotation.z = Math.sin(t * 0.9) * 0.035
      }
    }
    if (headRef.current) {
      headRef.current.rotation.z = Math.sin(t * 1.15) * 0.055
      headRef.current.rotation.y = Math.sin(t * 0.65) * 0.08
    }
    if (leftArmRef.current) {
      leftArmRef.current.rotation.set(0.06 + Math.sin(t * 1.5) * 0.08, 0.12, -0.24 - Math.sin(t * 1.2) * 0.06)
    }
    if (rightArmRef.current) {
      rightArmRef.current.rotation.set(0.06 - Math.sin(t * 1.5) * 0.08, -0.12, 0.24 + Math.sin(t * 1.2) * 0.06)
    }
    for (let i = 0; i < 3; i++) {
      const wg = waveRefs.current[i]
      const phase = ((t * 0.65 + i / 3) % 1)
      if (wg) {
        const sc = 0.78 + phase * 0.55
        wg.scale.set(sc, 1, sc)
        wg.position.y = -1.48 - phase * 0.85
      }
      syncSanctuaryMaterial(assets.waveMats[i], { ...ov, opacity: (1 - phase) * 0.9 }, syncOpts)
    }
  })

  return (
    <group name="blender-python-ai-sanctuary">
      <group position={groupOffset}>
        <mesh geometry={assets.terraceGeo} material={assets.solidMat} frustumCulled={false} />
        <mesh geometry={assets.poolGeo} material={assets.poolMat} frustumCulled={false} />
        <mesh geometry={assets.glintGeo} material={assets.glowMat} frustumCulled={false} renderOrder={6} />
      </group>

      <group ref={chassisRef} position={[0, robotRootY, 0]} scale={[robotScale, robotScale, robotScale]}>
        <mesh geometry={assets.torsoSolidGeo} material={assets.robotBodyMat} frustumCulled={false} />
        <mesh geometry={assets.torsoGlowGeo} material={assets.robotGlowMat} frustumCulled={false} renderOrder={7} />

        <group ref={headRef} position={[0, 1.62, 0]}>
          <mesh geometry={assets.headSolidGeo} material={assets.robotBodyMat} frustumCulled={false} />
          <mesh geometry={assets.headGlowGeo} material={assets.robotGlowMat} frustumCulled={false} renderOrder={7} />
        </group>

        <group ref={leftArmRef} position={[-1.36, 0.12, 0.08]}>
          <mesh geometry={assets.leftArmGeo} material={assets.robotBodyMat} frustumCulled={false} />
        </group>
        <group ref={rightArmRef} position={[1.36, 0.12, 0.08]}>
          <mesh geometry={assets.rightArmGeo} material={assets.robotBodyMat} frustumCulled={false} />
        </group>

        {assets.waveGeos.map((geo, idx) => (
          <group
            key={idx}
            ref={(el) => {
              waveRefs.current[idx] = el
            }}
            position={[0, -1.56 - idx * 0.36, 0]}
          >
            <mesh geometry={geo} material={assets.waveMats[idx]} frustumCulled={false} renderOrder={6} />
          </group>
        ))}
      </group>
    </group>
  )
}

// ============================================================================
// 4 & 5. DATAHELPER & VALENHACK PROJECT SANCTUARY BASES
// ============================================================================
function BlenderProjectBase({ sanctuaryId, data, perSanctuaryStyle = true }) {
  const { styleId: globalStyleId, inkContours } = usePaintStyle()
  const awakenRef = useRef(worldRef.nodeAwakening[sanctuaryId] ?? 1)
  const awakenAgeRef = useRef(10.0)

  const assets = useMemo(() => {
    const layers = data.layers || {}
    return {
      opaqueGeo: buildGeometryFromStrokeList(layers.opaque || []),
      translucentGeo: buildGeometryFromStrokeList(layers.translucent || []),
      additiveGeo: buildGeometryFromStrokeList(layers.additive || []),
      opaqueMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: 1.0 }),
      translucentMat: createStrokeCloudMaterial({ mode: 'translucent', awaken: 1.0, opacity: 0.86 }),
      additiveMat: createStrokeCloudMaterial({ mode: 'additive', awaken: 1.0, depthWrite: false }),
    }
  }, [data])

  useEffect(() => {
    return () => {
      assets.opaqueGeo.dispose()
      assets.translucentGeo.dispose()
      assets.additiveGeo.dispose()
      assets.opaqueMat.dispose()
      assets.translucentMat.dispose()
      assets.additiveMat.dispose()
    }
  }, [assets])

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    const targetAwaken = worldRef.nodeAwakening[sanctuaryId] ?? 1
    awakenRef.current += (targetAwaken - awakenRef.current) * Math.min(1, dt * 4.5)
    awakenAgeRef.current = awakenRef.current > 0.02 ? Math.min(20, awakenAgeRef.current + dt) : 0

    const effStyle = resolveStyleId(sanctuaryId, perSanctuaryStyle, globalStyleId)
    const syncOpts = { styleId: effStyle, inkContours }
    const ov = { awaken: awakenRef.current, awakenAge: awakenAgeRef.current }

    syncSanctuaryMaterial(assets.opaqueMat, ov, syncOpts)
    syncSanctuaryMaterial(assets.translucentMat, { ...ov, opacity: 0.86 }, syncOpts)
    syncSanctuaryMaterial(assets.additiveMat, { ...ov, opacity: 0.92 }, syncOpts)
  })

  return (
    <group name={`blender-${sanctuaryId}-base`}>
      <mesh geometry={assets.opaqueGeo} material={assets.opaqueMat} frustumCulled={false} />
      <mesh geometry={assets.translucentGeo} material={assets.translucentMat} frustumCulled={false} renderOrder={4} />
      <mesh geometry={assets.additiveGeo} material={assets.additiveMat} frustumCulled={false} renderOrder={5} />
    </group>
  )
}

export function BlenderDataHelperBase({ perSanctuaryStyle = true }) {
  return (
    <BlenderProjectBase
      sanctuaryId="datahelper"
      data={datahelperData}
      perSanctuaryStyle={perSanctuaryStyle}
    />
  )
}

export function BlenderValenHackBase({ perSanctuaryStyle = true }) {
  return (
    <BlenderProjectBase
      sanctuaryId="valenhack"
      data={valenhackData}
      perSanctuaryStyle={perSanctuaryStyle}
    />
  )
}

// ============================================================================
// 4B. AYA PROJECT SANCTUARY (Cold Nordic Concentric Timber Pavilion & Arbiter Balance)
// ============================================================================
const AYA_TIER_KEYS = Object.freeze([
  'tier_glow_1',
  'tier_glow_2',
  'tier_glow_3',
  'tier_glow_4',
  'tier_glow_5',
  'tier_glow_6',
])

const _debugAyaWorld = new THREE.Vector3()
const _debugAyaColor = new THREE.Color()

export function BlenderAyaSanctuary({ node, caseId = null, perSanctuaryStyle = true }) {
  const { styleId: globalStyleId, inkContours } = usePaintStyle()
  const rootRef = useRef()
  const beamRef = useRef()
  const oldPanRef = useRef()
  const newPanRef = useRef()
  const sweepRef = useRef()
  const lightRef = useRef()
  const awakenRef = useRef(worldRef.nodeAwakening.aya ?? 1)
  const awakenAgeRef = useRef(10.0)
  const kineticRef = useRef(
    createAyaArbiterKineticState(caseId || worldRef.selectedAyaCaseId, DEFAULT_AYA_ARBITER_PIVOTS)
  )

  const assets = useMemo(() => {
    const layers = ayaData.layers || {}
    const meta = ayaData.meta || {}
    const pivots = {
      beamPivot: meta.beamPivot || DEFAULT_AYA_ARBITER_PIVOTS.beamPivot,
      oldPanPivot: meta.oldPanPivot || DEFAULT_AYA_ARBITER_PIVOTS.oldPanPivot,
      newPanPivot: meta.newPanPivot || DEFAULT_AYA_ARBITER_PIVOTS.newPanPivot,
      armHalfSpan: Number(meta.armHalfSpan ?? DEFAULT_AYA_ARBITER_PIVOTS.armHalfSpan),
      panDrop: Number(meta.panDrop ?? DEFAULT_AYA_ARBITER_PIVOTS.panDrop),
      sweepCrownCenter: meta.sweepCrownCenter || DEFAULT_AYA_ARBITER_PIVOTS.sweepCrownCenter,
      signoffStoneAnchor:
        meta.signoffStoneAnchor || DEFAULT_AYA_ARBITER_PIVOTS.signoffStoneAnchor,
      tierAnchors: meta.tierAnchors || DEFAULT_AYA_ARBITER_PIVOTS.tierAnchors,
    }
    return {
      pivots,
      solidGeo: buildGeometryFromStrokeList(layers.solid || []),
      signoffGeo: buildGeometryFromStrokeList(layers.signoff_stone || []),
      beamGeo: buildGeometryFromStrokeList(layers.beam || []),
      oldPanGeo: buildGeometryFromStrokeList(layers.old_pan || []),
      newPanGeo: buildGeometryFromStrokeList(layers.new_pan || []),
      waterGeo: buildGeometryFromStrokeList(layers.water || []),
      glowGeo: buildGeometryFromStrokeList(layers.glow || []),
      sweepGeo: buildGeometryFromStrokeList(layers.sweep_stream || []),
      tierGeos: AYA_TIER_KEYS.map((k) => buildGeometryFromStrokeList(layers[k] || [])),
      opaqueMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: 1.0 }),
      newPanMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: 1.0 }),
      waterMat: createStrokeCloudMaterial({ mode: 'translucent', awaken: 1.0, opacity: 0.86 }),
      glowMat: createStrokeCloudMaterial({ mode: 'additive', awaken: 1.0, depthWrite: false }),
      sweepMat: createStrokeCloudMaterial({ mode: 'additive', awaken: 1.0, depthWrite: false }),
      tierMats: AYA_TIER_KEYS.map(() =>
        createStrokeCloudMaterial({ mode: 'additive', awaken: 1.0, depthWrite: false })
      ),
    }
  }, [])

  useEffect(() => {
    return () => {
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
      assets.waterMat.dispose()
      assets.glowMat.dispose()
      assets.sweepMat.dispose()
      assets.tierMats.forEach((m) => m.dispose())
    }
  }, [assets])

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    const t = worldRef.time
    const targetAwaken = worldRef.nodeAwakening[node?.id || 'aya'] ?? 1
    awakenRef.current += (targetAwaken - awakenRef.current) * Math.min(1, dt * 4.5)
    awakenAgeRef.current = awakenRef.current > 0.02 ? Math.min(20, awakenAgeRef.current + dt) : 0

    const k = stepAyaArbiterKinematics(kineticRef.current, {
      caseId: caseId || worldRef.selectedAyaCaseId,
      actIndex: 1,
      delta: dt,
      time: t,
      pivots: assets.pivots,
      immediate: false,
    })

    const effStyle = resolveStyleId('aya', perSanctuaryStyle, globalStyleId)
    const syncOpts = { styleId: effStyle, inkContours }
    const ov = { awaken: awakenRef.current, awakenAge: awakenAgeRef.current }

    syncSanctuaryMaterial(assets.opaqueMat, ov, syncOpts)
    syncSanctuaryMaterial(assets.newPanMat, ov, syncOpts)
    const baseGold = assets.opaqueMat.uniforms.uGoldBoost.value
    assets.newPanMat.uniforms.uGoldBoost.value = Math.min(1.65, baseGold * (1.0 + k.alarmBlend * 0.42))

    syncSanctuaryMaterial(assets.waterMat, { ...ov, opacity: 0.86 }, syncOpts)
    syncSanctuaryMaterial(assets.glowMat, { ...ov, opacity: 0.86 }, syncOpts)
    syncSanctuaryMaterial(assets.sweepMat, { ...ov, opacity: k.sweepOpacity }, syncOpts)
    for (let i = 0; i < assets.tierMats.length; i++) {
      const tierLevel = k.tierOpacities[i] ?? 0.08
      const tierMat = assets.tierMats[i]
      syncSanctuaryMaterial(tierMat, { ...ov, opacity: 0.1 + tierLevel * 1.12 }, syncOpts)
      tierMat.uniforms.uGoldBoost.value = baseGold * (0.62 + tierLevel * 0.72)
    }

    if (beamRef.current) beamRef.current.rotation.z = k.beamRotationZ
    if (oldPanRef.current) {
      oldPanRef.current.position.set(k.oldPanPosition[0], k.oldPanPosition[1], k.oldPanPosition[2])
      oldPanRef.current.rotation.set(0, 0, 0)
    }
    if (newPanRef.current) {
      newPanRef.current.position.set(k.newPanPosition[0], k.newPanPosition[1], k.newPanPosition[2])
      newPanRef.current.rotation.set(0, 0, 0)
    }
    if (sweepRef.current) {
      const crownY = assets.pivots.sweepCrownCenter[1]
      sweepRef.current.scale.set(1, k.sweepScaleY, 1)
      sweepRef.current.position.set(0, crownY * (1 - k.sweepScaleY), 0)
    }

    if (lightRef.current) {
      lightRef.current.position.set(k.lightPosition[0], k.lightPosition[1], k.lightPosition[2])
      _debugAyaColor.setRGB(k.lightColorSrgb[0], k.lightColorSrgb[1], k.lightColorSrgb[2])
      lightRef.current.color.copy(_debugAyaColor)
      lightRef.current.intensity = (2.4 + k.lightIntensity * 2.2) * awakenRef.current
    }

    if (rootRef.current) {
      rootRef.current.getWorldPosition(_debugAyaWorld)
      const camDist = state.camera.position.distanceTo(_debugAyaWorld)
      if (camDist < 78) {
        const falloff = THREE.MathUtils.clamp((78 - camDist) / 28, 0, 1)
        paintRuntimeRef.pointLightPos[4].set(
          _debugAyaWorld.x + k.lightPosition[0],
          _debugAyaWorld.y + k.lightPosition[1],
          _debugAyaWorld.z + k.lightPosition[2],
          1.0 / (28 * 28)
        )
        paintRuntimeRef.pointLightCol[4].set(
          k.lightColorLinear[0],
          k.lightColorLinear[1],
          k.lightColorLinear[2],
          (0.9 + k.lightIntensity * 1.1) * falloff * awakenRef.current
        )
      }
    }
  })

  return (
    <group ref={rootRef} name="blender-aya-sanctuary">
      <pointLight
        ref={lightRef}
        position={[0, 4.7, 0.4]}
        color="#ff6e48"
        intensity={0}
        distance={26}
        decay={1.6}
      />
      <mesh geometry={assets.solidGeo} material={assets.opaqueMat} frustumCulled={false} />
      <mesh geometry={assets.signoffGeo} material={assets.opaqueMat} frustumCulled={false} />
      <group ref={beamRef} position={assets.pivots.beamPivot}>
        <mesh geometry={assets.beamGeo} material={assets.opaqueMat} frustumCulled={false} />
      </group>
      <group ref={oldPanRef} position={assets.pivots.oldPanPivot}>
        <mesh geometry={assets.oldPanGeo} material={assets.opaqueMat} frustumCulled={false} />
      </group>
      <group ref={newPanRef} position={assets.pivots.newPanPivot}>
        <mesh geometry={assets.newPanGeo} material={assets.newPanMat} frustumCulled={false} />
      </group>
      <mesh geometry={assets.waterGeo} material={assets.waterMat} frustumCulled={false} renderOrder={4} />
      <mesh geometry={assets.glowGeo} material={assets.glowMat} frustumCulled={false} renderOrder={5} />
      <group ref={sweepRef}>
        <mesh geometry={assets.sweepGeo} material={assets.sweepMat} frustumCulled={false} renderOrder={6} />
      </group>
      {assets.tierGeos.map((geo, idx) => (
        <mesh
          key={AYA_TIER_KEYS[idx]}
          geometry={geo}
          material={assets.tierMats[idx]}
          frustumCulled={false}
          renderOrder={6}
        />
      ))}
    </group>
  )
}

// ============================================================================
// 6. DATA SCIENCE SANCTUARY (Alpine Mountain + Living Nature + Fixed Alpenglow Palette)
// ============================================================================
export function BlenderDataScienceSanctuary({
  node,
  perSanctuaryStyle = true,
  isFocused = false,
  fogEnabled = false,
}) {
  const { styleId: globalStyleId, inkContours } = usePaintStyle()
  const awakenRef = useRef(worldRef.nodeAwakening['data-science'] ?? 1)
  const awakenAgeRef = useRef(10.0)
  const groupOffset = dataScienceData.meta?.groupOffset || [0, -2.4, 0]

  const assets = useMemo(() => {
    const layers = dataScienceData.layers || {}
    return {
      terrainGeo: buildGeometryFromStrokeList(layers.terrain || []),
      foliageGeo: buildGeometryFromStrokeList(layers.foliage || []),
      windGeo: buildGeometryFromStrokeList(layers.wind || []),
      packetsGeo: buildGeometryFromStrokeList(layers.packets || []),
      terrainMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: 1.0 }),
      foliageMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: 1.0 }),
      windMat: createStrokeCloudMaterial({ mode: 'additive', awaken: 1.0, depthWrite: false }),
      packetsMat: createStrokeCloudMaterial({ mode: 'additive', awaken: 1.0, depthWrite: false }),
    }
  }, [])

  useEffect(() => {
    return () => {
      assets.terrainGeo.dispose()
      assets.foliageGeo.dispose()
      assets.windGeo.dispose()
      assets.packetsGeo.dispose()
      assets.terrainMat.dispose()
      assets.foliageMat.dispose()
      assets.windMat.dispose()
      assets.packetsMat.dispose()
    }
  }, [assets])

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    const targetAwaken = worldRef.nodeAwakening[node?.id || 'data-science'] ?? 1
    awakenRef.current += (targetAwaken - awakenRef.current) * Math.min(1, dt * 4.5)
    awakenAgeRef.current = awakenRef.current > 0.02 ? Math.min(20, awakenAgeRef.current + dt) : 0

    // Override the broken neon mint-green atmosphere in paintRuntimeRef whenever focused on Data Science!
    if (isFocused) {
      applyCompiledPaletteToRuntime(COMPILED_DATA_SCIENCE_PALETTE, fogEnabled)
      const styleDef = PROTO_PAINT_STYLES[resolveStyleId('data-science', perSanctuaryStyle, globalStyleId)]
      if (styleDef) {
        const sc = styleDef.composite.uCanvas
        const cg = COMPILED_DATA_SCIENCE_PALETTE.canvasGroundObj
        const mix = 0.55 * (1.0 - (styleDef.composite.uWarmPaper || 0) * 0.72)
        const r = sc[0] * (1 - mix) + cg.r * mix
        const g = sc[1] * (1 - mix) + cg.g * mix
        const b = sc[2] * (1 - mix) + cg.b * mix
        paintRuntimeRef.canvasColor.setRGB(r, g, b)
        protoPaintRuntimeRef.canvasColor.setRGB(r, g, b)
      }
    }

    const effStyle = resolveStyleId('data-science', perSanctuaryStyle, globalStyleId)
    const syncOpts = {
      styleId: effStyle,
      compiledPalette: COMPILED_DATA_SCIENCE_PALETTE,
      inkContours,
    }
    const ov = { awaken: awakenRef.current, awakenAge: awakenAgeRef.current }

    syncSanctuaryMaterial(assets.terrainMat, ov, syncOpts)
    syncSanctuaryMaterial(assets.foliageMat, ov, syncOpts)
    syncSanctuaryMaterial(assets.windMat, { ...ov, opacity: 0.88 }, syncOpts)
    syncSanctuaryMaterial(assets.packetsMat, { ...ov, opacity: 0.96 }, syncOpts)
  })

  return (
    <group position={groupOffset} name="blender-data-science-sanctuary">
      <mesh geometry={assets.terrainGeo} material={assets.terrainMat} frustumCulled={false} />
      <mesh geometry={assets.foliageGeo} material={assets.foliageMat} frustumCulled={false} />
      <mesh geometry={assets.windGeo} material={assets.windMat} frustumCulled={false} renderOrder={5} />
      <mesh geometry={assets.packetsGeo} material={assets.packetsMat} frustumCulled={false} renderOrder={6} />
    </group>
  )
}
