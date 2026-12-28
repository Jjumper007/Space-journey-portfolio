import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useGameSelector, worldRef } from '../state/gameState.js'
import { PORTAL_ANCHOR_MONOLITHS } from '../paint/PaintedSkyAndPortal.jsx'
import { isSealedBehindEntryPortal } from '../paint/sanctuaryFanMath.js'
import {
  STROKE_BODY,
  STROKE_FACING,
  STROKE_MOTION,
  StrokeBuilder,
  createStrokeCloudMaterial,
  syncStrokeMaterialUniforms,
} from '../paint/strokeCloud.js'
import { createSeededRng, scatterSurfaceStrokes } from '../paint/strokeScatter.js'

// Re-export canonical 8 Anchor Monolith descriptors for CoreLaserCross / Entry Portal parity
export const ANCHOR_MONOLITHS = PORTAL_ANCHOR_MONOLITHS

function createShardGeometry(seed) {
  const rng = createSeededRng(seed)
  const geo = new THREE.IcosahedronGeometry(1, 1)
  const pos = geo.attributes.position
  const v = new THREE.Vector3()
  const sx = 0.72 + rng() * 0.56
  const sy = 0.68 + rng() * 0.62
  const sz = 0.65 + rng() * 0.55

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const n = 0.76 + rng() * 0.42
    pos.setXYZ(i, v.x * sx * n, v.y * sy * n, v.z * sz * n)
  }
  pos.needsUpdate = true
  geo.computeVertexNormals()
  return geo
}

/**
 * Ticket 03: Pure Stroke Cloud Entry Corridor marker stones & painterly wayfinding wisps
 * (replaces all legacy PBR basalt InstancedMesh boulders and procedural rune atlases;
 * the 8 Anchor Monoliths themselves are rendered in Stroke Cloud by PaintedEntryPortal).
 */
export function AsteroidField() {
  const focusedNodeId = useGameSelector((s) =>
    s.focusedNodeId === 'valenhack' || s.focusedNodeId === 'datahelper' || s.focusedNodeId === 'aya'
      ? s.focusedNodeId
      : null
  )
  const corridorRef = useRef()
  const innerRef = useRef()

  const assets = useMemo(() => {
    const corridorSolid = new StrokeBuilder(900)
    const corridorGlow = new StrokeBuilder(320)
    const innerSolid = new StrokeBuilder(650)

    const rng = createSeededRng(52917)
    const mat4 = new THREE.Matrix4()
    const posV = new THREE.Vector3()
    const quat = new THREE.Quaternion()
    const euler = new THREE.Euler()
    const sclV = new THREE.Vector3()

    // 1. Entry Corridor (+Z approach z in [8..42]) flanking sculpted stone markers keeping flight tunnel rXY >= 13.5 clear
    const corridorMarkerCount = 16
    for (let i = 0; i < corridorMarkerCount; i++) {
      const side = i % 2 === 0 ? 1 : -1
      const z = 8.5 + (i / corridorMarkerCount) * 32.0 + (rng() - 0.5) * 2.4
      const radial = 14.5 + rng() * 14.0
      const ang = (side > 0 ? 0 : Math.PI) + (rng() - 0.5) * 1.15
      const x = Math.cos(ang) * radial
      const y = Math.sin(ang) * radial * 0.72 + (rng() - 0.5) * 4.5
      const sc = 0.85 + rng() * 1.35

      const shardGeo = createShardGeometry(8101 + i * 97)
      posV.set(x, y, z)
      euler.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI)
      quat.setFromEuler(euler)
      sclV.set(sc, sc * (0.8 + rng() * 0.5), sc * 0.9)
      mat4.compose(posV, quat, sclV)

      scatterSurfaceStrokes(corridorSolid, shardGeo, {
        count: 34,
        seed: 8500 + i * 71,
        palette: ['#1a1d28', '#252a38', '#39323a', '#59332b'],
        brush: ['knife', 'flat', 'dryFlat'],
        lengthRange: [0.65, 1.35],
        widthRatio: 0.46,
        facing: STROKE_FACING.SURFACE,
        passes: { under: true, top: false, underScale: 1.55 },
        transform: mat4,
        origin: [0, 0, 0],
        frontRadius: 48,
        lift: 0.03,
        colorFn: (p, n, localRng) => {
          // Warm crimson-amber glow on facets turned toward the Entry Portal [0, 0, 0]
          const len = Math.hypot(p.x, p.y, p.z) || 1
          const portalFace = (-p.x * n.x - p.y * n.y - p.z * n.z) / len
          if (portalFace > 0.35 && localRng() < 0.6) {
            return localRng() > 0.5 ? '#b3381c' : '#e0642c'
          }
          return localRng() > 0.5 ? '#222736' : '#313748'
        },
      })
      shardGeo.dispose()

      // Subtle gilded/amber brushstroke accent drifting beside each corridor marker
      corridorGlow.addStroke({
        pos: [x * 0.92, y + sc * 0.55, z - 0.4],
        dir: [-x * 0.03, 0.25, -1],
        normal: [0, 1, 0],
        len: 1.8 + rng() * 2.2,
        wid: 0.22 + rng() * 0.24,
        color: rng() > 0.4 ? '#ff7c3a' : '#ffd28a',
        emit: 0.85,
        brush: 'liner',
        facing: STROKE_FACING.RIBBON,
        unlit: true,
        motion: STROKE_MOTION.WIND,
        body: i % 3 === 0 ? STROKE_BODY.GOLD_LEAF : STROKE_BODY.STANDARD,
        bend: (rng() - 0.5) * 0.3,
        sway: 0.35 + rng() * 0.3,
        seed: rng(),
      })
    }

    // Painterly drifting ember & charcoal-gold corridor flow strokes guiding the eye toward [0, 0, 0]
    for (let i = 0; i < 140; i++) {
      const ang = rng() * Math.PI * 2
      const rad = 11.5 + Math.pow(rng(), 0.72) * 20.0
      const z = 4.0 + rng() * 38.0
      corridorGlow.addStroke({
        pos: [Math.cos(ang) * rad, Math.sin(ang) * rad * 0.78, z],
        dir: [-Math.cos(ang) * 0.12, -Math.sin(ang) * 0.1, -1],
        normal: [0, 1, 0],
        len: 1.4 + rng() * 3.2,
        wid: 0.12 + rng() * 0.22,
        color: rng() > 0.65 ? '#ffae62' : rng() > 0.3 ? '#e03e1c' : '#8a98b8',
        emit: 0.72,
        brush: i % 4 === 0 ? 'dot' : 'liner',
        facing: i % 4 === 0 ? STROKE_FACING.BILLBOARD : STROKE_FACING.RIBBON,
        unlit: true,
        motion: STROKE_MOTION.SWIRL,
        bend: (rng() - 0.5) * 0.25,
        sway: 0.22 + rng() * 0.35,
        seed: rng(),
      })
    }

    // 2. Outer perimeter painted stone shards beyond the Entry Portal (-Z inner universe, strictly portalClip: true)
    const outerShardSpecs = [
      { pos: [-34, 10, -76], sc: 2.2 },
      { pos: [36, 9, -78], sc: 2.0 },
      { pos: [-56, 16, -104], sc: 2.6 },
      { pos: [58, 14, -102], sc: 2.5 },
      { pos: [-26, -16, -98], sc: 1.9 },
      { pos: [28, -15, -96], sc: 2.1 },
      { pos: [-106, 14, -152], sc: 3.1 },
      { pos: [108, 16, -154], sc: 3.0 },
      { pos: [-68, -20, -148], sc: 2.4 },
      { pos: [66, -18, -146], sc: 2.4 },
      { pos: [-18, 28, -144], sc: 2.3 },
      { pos: [22, 26, -142], sc: 2.2 },
    ]

    for (let i = 0; i < outerShardSpecs.length; i++) {
      const s = outerShardSpecs[i]
      const shardGeo = createShardGeometry(9401 + i * 113)
      posV.set(s.pos[0], s.pos[1], s.pos[2])
      euler.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI)
      quat.setFromEuler(euler)
      sclV.set(s.sc, s.sc * (0.75 + rng() * 0.45), s.sc * 0.85)
      mat4.compose(posV, quat, sclV)

      scatterSurfaceStrokes(innerSolid, shardGeo, {
        count: 42,
        seed: 9800 + i * 83,
        palette: ['#1d2332', '#2c3548', '#465269', '#5a5048'],
        brush: ['knife', 'flat', 'dryFlat'],
        lengthRange: [0.85, 1.85],
        widthRatio: 0.48,
        facing: STROKE_FACING.SURFACE,
        passes: { under: true, top: false, underScale: 1.6 },
        transform: mat4,
        origin: [0, 0, -56],
        frontRadius: 140,
        portalClip: true,
        lift: 0.04,
      })
      shardGeo.dispose()
    }

    return {
      corridorSolidGeo: corridorSolid.buildGeometry(),
      corridorGlowGeo: corridorGlow.buildGeometry(),
      innerSolidGeo: innerSolid.buildGeometry(),
      corridorSolidMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: 1.0 }),
      corridorGlowMat: createStrokeCloudMaterial({ mode: 'additive', awaken: 1.0 }),
      innerSolidMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: 1.0 }),
    }
  }, [])

  useEffect(() => {
    return () => {
      assets.corridorSolidGeo.dispose()
      assets.corridorGlowGeo.dispose()
      assets.innerSolidGeo.dispose()
      assets.corridorSolidMat.dispose()
      assets.corridorGlowMat.dispose()
      assets.innerSolidMat.dispose()
    }
  }, [assets])

  useFrame((state) => {
    const camZ = state.camera.position.z
    const dockedInProject =
      focusedNodeId === 'valenhack' ||
      focusedNodeId === 'datahelper' ||
      focusedNodeId === 'aya'

    // Corridor markers fade cleanly once deep into the inner universe
    const corridorVis = dockedInProject ? 0.0 : THREE.MathUtils.smoothstep(camZ, -22.0, 10.0)
    if (corridorRef.current) {
      corridorRef.current.visible = corridorVis > 0.005
    }
    if (corridorVis > 0.005) {
      syncStrokeMaterialUniforms(assets.corridorSolidMat, { opacity: corridorVis })
      syncStrokeMaterialUniforms(assets.corridorGlowMat, { opacity: corridorVis * 0.85 })
    }

    // Inner-universe perimeter shards stay sealed behind the closed Entry Portal
    const apertureR = worldRef.cameraOverride
      ? (worldRef.portalAperture || 0) >= 0.05
        ? 900
        : 0
      : worldRef.portalApertureWorldRadius || 0
    const innerVisible = !dockedInProject && !isSealedBehindEntryPortal(camZ, apertureR)
    if (innerRef.current) {
      innerRef.current.visible = innerVisible
    }
    if (innerVisible) {
      syncStrokeMaterialUniforms(assets.innerSolidMat, { opacity: 1.0 })
    }
  })

  return (
    <group name="painted-corridor-field">
      <group ref={corridorRef} name="entry-corridor-markers">
        <mesh
          geometry={assets.corridorSolidGeo}
          material={assets.corridorSolidMat}
          frustumCulled={false}
          renderOrder={0}
        />
        <mesh
          geometry={assets.corridorGlowGeo}
          material={assets.corridorGlowMat}
          frustumCulled={false}
          renderOrder={2}
        />
      </group>
      <group ref={innerRef} name="inner-horizon-shards">
        <mesh
          geometry={assets.innerSolidGeo}
          material={assets.innerSolidMat}
          frustumCulled={false}
          renderOrder={0}
        />
      </group>
    </group>
  )
}
