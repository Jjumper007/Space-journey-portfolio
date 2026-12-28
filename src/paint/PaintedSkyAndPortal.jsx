import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import {
  STROKE_BODY,
  STROKE_FACING,
  STROKE_MOTION,
  StrokeBuilder,
  createStrokeCloudMaterial,
  syncStrokeMaterialUniforms,
} from './strokeCloud.js'
import {
  createSeededRng,
  scatterCurveStrokes,
  scatterDomeStrokes,
  scatterRingStrokes,
  scatterSphereStrokes,
  scatterSurfaceStrokes,
} from './strokeScatter.js'
import { paintRuntimeRef } from './paintStyleStore.js'
import {
  CELESTIAL_BODIES,
  PAINTED_SKY_DOME_RADIUS,
  isSealedBehindEntryPortal,
} from './sanctuaryFanMath.js'
import {
  buildInnerPaintedSkyDomeData,
  computeSkyThresholdState,
} from './paintedSkyDomeBuilder.js'
import { worldRef } from '../state/gameState.js'

function dampOpacity(current, target, rate, delta, immediate = false) {
  if (immediate) return target
  const dt = Math.min(Math.max(delta || 0, 0), 0.05)
  const next = THREE.MathUtils.lerp(current, target, 1 - Math.exp(-rate * dt))
  return Math.abs(next - target) < 0.002 ? target : next
}

// Canonical 8 volcanic Anchor Monoliths framing the Entry Portal around ringRadius (~13.6)
export const PORTAL_ANCHOR_MONOLITHS = [
  { id: 'anchor-monolith-top', pos: [-0.25, 11.45, -0.55], scale: [2.5, 2.8, 2.05], rot: [0.12, 0.06, -0.05], seed: 1103 },
  { id: 'anchor-monolith-top-right', pos: [9.55, 8.75, 0.95], scale: [2.62, 2.28, 2.05], rot: [0.1, -0.18, -0.18], seed: 2207 },
  { id: 'anchor-monolith-mid-right', pos: [13.45, 0.45, 0.55], scale: [2.58, 3.12, 2.15], rot: [0.06, -0.22, 0.06], seed: 3313 },
  { id: 'anchor-monolith-bottom-right', pos: [9.65, -8.55, -0.35], scale: [2.72, 2.42, 2.08], rot: [-0.1, -0.16, 0.22], seed: 4421 },
  { id: 'anchor-monolith-bottom', pos: [0.35, -11.05, -0.45], scale: [2.58, 2.28, 2.02], rot: [-0.12, -0.05, 0.06], seed: 5527 },
  { id: 'anchor-monolith-bottom-left', pos: [-9.25, -8.7, 0.85], scale: [2.36, 2.74, 2.0], rot: [-0.08, 0.18, -0.16], seed: 6637 },
  { id: 'anchor-monolith-mid-left', pos: [-13.45, -0.3, 0.65], scale: [2.68, 3.22, 2.18], rot: [-0.06, 0.22, -0.08], seed: 7741 },
  { id: 'anchor-monolith-top-left', pos: [-9.45, 8.7, -0.25], scale: [2.62, 2.52, 2.08], rot: [0.1, 0.16, 0.2], seed: 8849 },
]

// 8 minimalist angular runic polyline motifs carved onto the front (+Z) stone tablet of each monolith
const MONOLITH_RUNE_STROKES = [
  [[[0, -0.52], [0, 0.54]], [[-0.28, -0.18], [0, -0.46], [0.28, -0.18]], [[-0.24, 0.2], [0, 0.44], [0.24, 0.2]]],
  [[[-0.3, -0.36], [0.3, -0.36], [-0.26, 0.36], [0.3, 0.36]], [[-0.18, 0], [0.22, 0]]],
  [[[0, -0.52], [0.3, -0.1], [0, 0.52], [-0.3, -0.1], [0, -0.52]], [[-0.22, -0.1], [0.22, -0.1]]],
  [[[-0.26, -0.44], [0.24, -0.1], [-0.24, 0.2], [0.26, 0.44]], [[-0.32, 0.34], [0.32, 0.34]]],
  [[[-0.32, -0.34], [0.3, -0.34], [0.16, 0.02], [0.32, 0.36], [-0.3, 0.36]], [[0, -0.16], [0.14, 0], [0, 0.16], [-0.14, 0], [0, -0.16]]],
  [[[0, -0.56], [0, 0.54]], [[0, -0.42], [0.22, -0.14], [0, 0.14], [-0.22, -0.14], [0, -0.42]], [[-0.24, 0.28], [0.24, 0.12]]],
  [[[-0.28, -0.52], [-0.1, -0.22], [-0.26, 0.02], [-0.08, 0.34], [-0.22, 0.54]], [[0.14, -0.26], [0.32, -0.06], [0.28, 0.2], [0.08, 0.3], [-0.08, 0.12], [0.14, -0.26]]],
  [[[-0.34, -0.34], [0.34, -0.34], [0.34, 0.3], [0.06, 0.3], [0.06, -0.08]], [[-0.34, -0.02], [-0.08, -0.02], [-0.08, 0.34], [-0.34, 0.34]]],
]

function createFacetedMonolithGeometry(seed) {
  const rng = createSeededRng(seed)
  const geo = new THREE.IcosahedronGeometry(1, 2)
  const pos = geo.attributes.position
  const planes = []
  for (let i = 0; i < 12; i++) {
    const u = rng() * 2 - 1
    const th = rng() * Math.PI * 2
    const s = Math.sqrt(Math.max(0, 1 - u * u))
    planes.push({
      nx: i === 0 ? (rng() - 0.5) * 0.18 : s * Math.cos(th),
      ny: i === 0 ? (rng() - 0.5) * 0.18 : u,
      nz: i === 0 ? 1.0 : s * Math.sin(th),
      dist: i === 0 ? 0.62 : 0.64 + rng() * 0.24,
    })
  }
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize()
    let r = 1.05
    for (let p = 0; p < planes.length; p++) {
      const pl = planes[p]
      const proj = v.x * pl.nx + v.y * pl.ny + v.z * pl.nz
      if (proj > 0.18) {
        r = Math.min(r, pl.dist / proj)
      }
    }
    r = Math.max(0.48, Math.min(1.06, r))
    pos.setXYZ(i, v.x * r, v.y * r, v.z * r)
  }
  pos.needsUpdate = true
  geo.computeVertexNormals()
  return geo
}

/**
 * 1. Dual-Threshold Painted Sky Dome:
 * - Exterior sparse vault (skyPortalMode = 1): visible in the Entry Corridor over dark tinted canvas,
 *   cleanly masked OUT inside the open Entry Portal iris, and smoothly faded/culled after crossing z <= 0.25.
 * - Inner dense vault (skyPortalMode = 2): 100% brushstroke coverage (Fibonacci under-weave + ~7,800 fine
 *   1°–2° coherent directional strokes + nebula filaments + star halos) in rich nocturnal pigments;
 *   clipped strictly to the open portal iris while camera.position.z > 0.25 and full 360° after crossing.
 */
export function PaintedSkyDome({ radius = PAINTED_SKY_DOME_RADIUS, portalStateRef = null, focusedNodeId = null }) {
  const skyAssets = useMemo(() => {
    const solidBuilder = new StrokeBuilder(2400)
    const addBuilder = new StrokeBuilder(900)
    const corridorBuilder = new StrokeBuilder(120)

    scatterDomeStrokes(solidBuilder, {
      radius,
      skyCount: 1550,
      nebulaCount: 320,
      starCount: 180,
      haloStarCount: 28,
      seed: 5051,
      additiveBuilder: addBuilder,
    })

    // Warm crimson-umber painted nebula wisps framing the Entry Portal from the +Z Entry Corridor side
    const rng = createSeededRng(7721)
    for (let i = 0; i < 95; i++) {
      const ang = rng() * Math.PI * 2
      const r = 16 + Math.pow(rng(), 0.72) * 30
      const x = Math.cos(ang) * r * 1.15
      const y = Math.sin(ang) * r * 0.88
      const z = -12 - rng() * 16
      corridorBuilder.addStroke({
        pos: [x, y, z],
        dir: [-Math.sin(ang), Math.cos(ang), 0],
        normal: [0, 0, 1],
        len: 5.5 + rng() * 8.5,
        wid: 2.2 + rng() * 3.8,
        color: rng() > 0.45 ? '#7c1812' : '#b82e16',
        emit: 0.42,
        brush: i % 2 === 0 ? 'wash' : 'fan',
        facing: STROKE_FACING.BILLBOARD,
        unlit: true,
        nofog: true,
        motion: STROKE_MOTION.SWIRL,
        bend: (rng() - 0.5) * 0.35,
        sway: 0.14 + rng() * 0.16,
        aux: ang,
        seed: rng(),
        delay: 0.01,
      })
    }

    // Inner dense 100%-covered Painted Sky Dome (beyond Entry Portal)
    const innerData = buildInnerPaintedSkyDomeData({
      radius,
      celestialBodies: CELESTIAL_BODIES,
    })

    return {
      domeGeo: solidBuilder.buildGeometry(),
      glowGeo: addBuilder.buildGeometry(),
      corridorGeo: corridorBuilder.buildGeometry(),
      innerDomeGeo: innerData.solidBuilder.buildGeometry(),
      innerGlowGeo: innerData.additiveBuilder.buildGeometry(),
      domeMat: createStrokeCloudMaterial({
        mode: 'opaque',
        awaken: 1.0,
        depthWrite: false,
        skyPortalMode: 1.0,
      }),
      glowMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 1.0,
        depthWrite: false,
        skyPortalMode: 1.0,
      }),
      corridorMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 1.0,
        depthWrite: false,
      }),
      innerDomeMat: createStrokeCloudMaterial({
        mode: 'opaque',
        awaken: 1.0,
        depthWrite: false,
        skyPortalMode: 2.0,
        skyPaletteTint: 0.24,
      }),
      innerGlowMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 1.0,
        depthWrite: false,
        skyPortalMode: 2.0,
      }),
    }
  }, [radius])

  const exteriorDomeRef = useRef()
  const exteriorGlowRef = useRef()
  const innerDomeRef = useRef()
  const innerGlowRef = useRef()
  const corridorRef = useRef()
  const pointerScratch = useMemo(
    () => ({
      ndc: new THREE.Vector2(0, 0),
      vel: new THREE.Vector2(0, 0),
    }),
    []
  )

  useEffect(() => {
    return () => {
      skyAssets.domeGeo.dispose()
      skyAssets.glowGeo.dispose()
      skyAssets.corridorGeo.dispose()
      skyAssets.innerDomeGeo.dispose()
      skyAssets.innerGlowGeo.dispose()
      skyAssets.domeMat.dispose()
      skyAssets.glowMat.dispose()
      skyAssets.corridorMat.dispose()
      skyAssets.innerDomeMat.dispose()
      skyAssets.innerGlowMat.dispose()
    }
  }, [skyAssets])

  useFrame((state) => {
    const dockedInProject =
      focusedNodeId === 'valenhack' ||
      focusedNodeId === 'datahelper' ||
      focusedNodeId === 'aya'
    const camZ = state.camera.position.z
    const activeStateRef = portalStateRef || worldRef
    const apertureR = activeStateRef?.cameraOverride
      ? (activeStateRef.portalAperture || 0) >= 0.05
        ? Math.max(activeStateRef.portalApertureWorldRadius || 0, 13.6 * (activeStateRef.portalAperture || 1))
        : 0
      : Math.max(0, activeStateRef?.portalApertureWorldRadius || 0)

    const ptr = activeStateRef?.pointer
    const pointerDisabled = Boolean(activeStateRef?.cameraOverride || !ptr || ptr.suppressed)
    if (pointerDisabled) {
      pointerScratch.ndc.set(0, 0)
      pointerScratch.vel.set(0, 0)
    } else {
      pointerScratch.ndc.set(ptr.ndcX || 0, ptr.ndcY || 0)
      pointerScratch.vel.set(ptr.velX || 0, ptr.velY || 0)
    }
    const pointerInfluence = pointerDisabled ? 0 : ptr.influence || 0

    const skyState = computeSkyThresholdState(camZ, apertureR, { dockedInProject })

    if (exteriorDomeRef.current) exteriorDomeRef.current.visible = skyState.exteriorVisible
    if (exteriorGlowRef.current) exteriorGlowRef.current.visible = skyState.exteriorVisible
    if (innerDomeRef.current) innerDomeRef.current.visible = skyState.innerVisible
    if (innerGlowRef.current) innerGlowRef.current.visible = skyState.innerVisible
    if (corridorRef.current) corridorRef.current.visible = skyState.corridorGlowOpacity > 0.005

    const sharedSkyUniforms = {
      portalCamZ: camZ,
      portalApertureRadius: apertureR,
      pointerNdc: pointerScratch.ndc,
      pointerVel: pointerScratch.vel,
      pointerInfluence,
    }

    if (skyState.exteriorVisible) {
      syncStrokeMaterialUniforms(skyAssets.domeMat, {
        ...sharedSkyUniforms,
        opacity: skyState.exteriorOpacity,
        skyPortalMode: 1.0,
      })
      syncStrokeMaterialUniforms(skyAssets.glowMat, {
        ...sharedSkyUniforms,
        opacity: skyState.exteriorGlowOpacity,
        skyPortalMode: 1.0,
      })
    }

    if (skyState.innerVisible) {
      syncStrokeMaterialUniforms(skyAssets.innerDomeMat, {
        ...sharedSkyUniforms,
        opacity: skyState.innerOpacity,
        skyPortalMode: 2.0,
        skyPaletteTint: 0.24,
      })
      syncStrokeMaterialUniforms(skyAssets.innerGlowMat, {
        ...sharedSkyUniforms,
        opacity: skyState.innerGlowOpacity,
        skyPortalMode: 2.0,
      })
    }

    if (skyState.corridorGlowOpacity > 0.005) {
      syncStrokeMaterialUniforms(skyAssets.corridorMat, {
        opacity: skyState.corridorGlowOpacity,
      })
    }
  })

  return (
    <group name="painted-sky-dome">
      <mesh
        ref={innerDomeRef}
        name="painted-sky-dome-inner"
        geometry={skyAssets.innerDomeGeo}
        material={skyAssets.innerDomeMat}
        frustumCulled={false}
        renderOrder={-11}
      />
      <mesh
        ref={exteriorDomeRef}
        name="painted-sky-dome-exterior"
        geometry={skyAssets.domeGeo}
        material={skyAssets.domeMat}
        frustumCulled={false}
        renderOrder={-10}
      />
      <mesh
        ref={innerGlowRef}
        name="painted-sky-dome-inner-glow"
        geometry={skyAssets.innerGlowGeo}
        material={skyAssets.innerGlowMat}
        frustumCulled={false}
        renderOrder={-9}
      />
      <mesh
        ref={exteriorGlowRef}
        name="painted-sky-dome-exterior-glow"
        geometry={skyAssets.glowGeo}
        material={skyAssets.glowMat}
        frustumCulled={false}
        renderOrder={-8}
      />
      <mesh
        ref={corridorRef}
        name="painted-sky-dome-corridor"
        geometry={skyAssets.corridorGeo}
        material={skyAssets.corridorMat}
        frustumCulled={false}
        renderOrder={-7}
      />
    </group>
  )
}

/**
 * 2. Painted Celestial Bodies — Ringed World (behind Origins) + Distant Banded Giant (opposite flank)
 * composed entirely of layered banded brushstrokes and concentric Halo rings.
 */
export function PaintedCelestialBodies({
  ringedPosition = CELESTIAL_BODIES.originsRingedWorld.worldPosition,
  ringedRadius = CELESTIAL_BODIES.originsRingedWorld.radius,
  giantPosition = CELESTIAL_BODIES.bandedGiant.worldPosition,
  giantRadius = CELESTIAL_BODIES.bandedGiant.radius,
  portalStateRef = null,
  focusedNodeId = null,
}) {
  const groupRef = useRef()
  const { bodyGeo, haloGeo, bodyMat, haloMat } = useMemo(() => {
    const bodyBuilder = new StrokeBuilder(2800)
    const haloBuilder = new StrokeBuilder(420)

    // A. Backlit Ringed Celestial Body framing Origins & the Sanctuary Fan
    scatterSphereStrokes(bodyBuilder, {
      center: ringedPosition,
      radius: ringedRadius,
      count: 920,
      seed: 3109,
      palette: ['#1a2138', '#2c3858', '#524b6b', '#a86e56', '#e6b17a', '#f7dec0'],
      brush: ['flat', 'round2', 'knife'],
      lengthRange: [4.8, 9.6],
      widthRatio: 0.42,
      bandFreq: 9.0,
      tilt: [0.24, 0.15, -0.34],
      unlit: false,
      nofog: true,
      portalClip: true,
      emit: 0.14,
      goldChance: 0.08,
      passes: { under: true, top: false, underScale: 1.55 },
    })

    // Layered brushstroke planetary rings around Ringed World
    scatterRingStrokes(bodyBuilder, {
      center: ringedPosition,
      innerRadius: ringedRadius * 1.32,
      outerRadius: ringedRadius * 2.18,
      count: 520,
      seed: 3191,
      palette: ['#d9b892', '#8f6c54', '#f2d9b6', '#564c62', '#e89d60'],
      brush: ['flat', 'dryFlat', 'liner'],
      lengthRange: [5.5, 13.0],
      widthRange: [0.85, 2.2],
      tilt: [1.26, 0.22, -0.26],
      thickness: 0.8,
      emit: 0.22,
      unlit: true,
      nofog: true,
      portalClip: true,
      goldChance: 0.12,
    })

    haloBuilder.addHaloRing({
      center: ringedPosition,
      radius: ringedRadius * 1.24,
      count: 22,
      color: '#ffd79e',
      emit: 0.55,
      brush: 'dryRound',
      width: 2.6,
      arcFill: 0.62,
      speed: 0.05,
      seed: 0.21,
      dome: true,
      portalClip: true,
      body: STROKE_BODY.GOLD_LEAF,
    })

    // B. Distant Banded Celestial Giant framing the opposite flank behind the Sanctuary Fan
    scatterSphereStrokes(bodyBuilder, {
      center: giantPosition,
      radius: giantRadius,
      count: 780,
      seed: 4481,
      palette: ['#1e1d2e', '#6e2b20', '#b84f26', '#e0893e', '#f5c784'],
      brush: ['flat2', 'round2', 'knife'],
      lengthRange: [4.2, 8.6],
      widthRatio: 0.42,
      bandFreq: 11.0,
      tilt: [-0.18, 0.28, 0.26],
      unlit: false,
      nofog: true,
      portalClip: true,
      emit: 0.2,
      goldChance: 0.14,
      passes: { under: true, top: false, underScale: 1.5 },
    })

    haloBuilder.addHaloRing({
      center: giantPosition,
      radius: giantRadius * 1.28,
      count: 18,
      color: '#ff9c54',
      emit: 0.58,
      brush: 'round',
      width: 2.4,
      arcFill: 0.56,
      speed: -0.06,
      seed: 0.53,
      dome: true,
      portalClip: true,
      body: STROKE_BODY.GOLD_LEAF,
    })

    haloBuilder.addHaloRing({
      center: giantPosition,
      radius: giantRadius * 1.62,
      count: 24,
      color: '#b84224',
      emit: 0.34,
      brush: 'dryFlat',
      width: 1.8,
      arcFill: 0.46,
      speed: 0.04,
      seed: 0.77,
      dome: true,
      portalClip: true,
    })

    return {
      bodyGeo: bodyBuilder.buildGeometry(),
      haloGeo: haloBuilder.buildGeometry(),
      bodyMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: 1.0 }),
      haloMat: createStrokeCloudMaterial({ mode: 'additive', awaken: 1.0 }),
    }
  }, [
    ringedPosition[0],
    ringedPosition[1],
    ringedPosition[2],
    ringedRadius,
    giantPosition[0],
    giantPosition[1],
    giantPosition[2],
    giantRadius,
  ])

  useEffect(() => {
    return () => {
      bodyGeo.dispose()
      haloGeo.dispose()
      bodyMat.dispose()
      haloMat.dispose()
    }
  }, [bodyGeo, haloGeo, bodyMat, haloMat])

  const projectDimRef = useRef(
    focusedNodeId === 'valenhack' ||
      focusedNodeId === 'datahelper' ||
      focusedNodeId === 'aya'
      ? 1.0
      : 0.0
  )

  useFrame((state, rawDelta) => {
    const isDeterministic = Boolean(portalStateRef?.cameraOverride)
    const apertureR = isDeterministic
      ? (portalStateRef.portalAperture || 0) >= 0.05
        ? 900
        : 0
      : portalStateRef?.portalApertureWorldRadius || 0
    const sealed = isSealedBehindEntryPortal(state.camera.position.z, apertureR)
    if (groupRef.current) {
      groupRef.current.visible = !sealed
    }
    if (sealed) return

    const dockedInProject =
      focusedNodeId === 'valenhack' ||
      focusedNodeId === 'datahelper' ||
      focusedNodeId === 'aya'
    projectDimRef.current = dampOpacity(
      projectDimRef.current,
      dockedInProject ? 1.0 : 0.0,
      4.5,
      rawDelta,
      isDeterministic
    )
    const dim = projectDimRef.current
    syncStrokeMaterialUniforms(bodyMat, { opacity: THREE.MathUtils.lerp(1.0, 0.55, dim) })
    syncStrokeMaterialUniforms(haloMat, { opacity: THREE.MathUtils.lerp(0.85, 0.25, dim) })
  })

  return (
    <group ref={groupRef} name="painted-celestial-bodies">
      <mesh geometry={bodyGeo} material={bodyMat} frustumCulled={false} renderOrder={-6} />
      <mesh geometry={haloGeo} material={haloMat} frustumCulled={false} renderOrder={-5} />
    </group>
  )
}

/**
 * 3. Painted Entry Portal — Carved Anchor Monoliths, Spiral Event Horizon with Reversible Iris Dilation,
 * Perimeter Electric Plasma Arcs, and Retracting Collimated Alignment Beams rendered purely as Stroke Clouds.
 */
export function PaintedEntryPortal({
  monoliths = PORTAL_ANCHOR_MONOLITHS,
  ringRadius = 13.6,
  portalStateRef = null,
  focusedNodeId = null,
}) {
  const vortexRef = useRef()
  const plasmaRef = useRef()
  const beamRef = useRef()
  const groupRef = useRef()

  const assets = useMemo(() => {
    // A. Carved Volcanic Anchor Monoliths (knife rock planes + molten-amber / Gold Leaf runic glyphs)
    const rockBuilder = new StrokeBuilder(2800)
    const runeBuilder = new StrokeBuilder(520)
    const mat4 = new THREE.Matrix4()
    const quat = new THREE.Quaternion()
    const posV = new THREE.Vector3()
    const sclV = new THREE.Vector3()
    const euler = new THREE.Euler()

    for (let idx = 0; idx < monoliths.length; idx++) {
      const m = monoliths[idx]
      const stoneGeo = createFacetedMonolithGeometry(m.seed)
      posV.set(m.pos[0], m.pos[1], m.pos[2])
      euler.set(m.rot[0], m.rot[1], m.rot[2])
      quat.setFromEuler(euler)
      sclV.set(m.scale[0], m.scale[1], m.scale[2])
      mat4.compose(posV, quat, sclV)

      scatterSurfaceStrokes(rockBuilder, stoneGeo, {
        count: 195,
        seed: m.seed + 37,
        palette: ['#1a1e29', '#252a38', '#343b4d', '#47363a', '#181820'],
        brush: ['knife', 'knife2', 'flat'],
        underBrush: 'flat',
        lengthRange: [0.85, 1.85],
        widthRatio: 0.48,
        facing: STROKE_FACING.SURFACE,
        flowMode: 'contour',
        passes: { under: true, top: false, underScale: 1.65 },
        transform: mat4,
        origin: [0, 0, 0],
        frontRadius: 18,
        lift: 0.04,
        colorFn: (p, n, rng) => {
          // Warm crimson-amber bounce on faces aimed inward toward the fiery Event Horizon
          const radialLen = Math.hypot(p.x, p.y) || 1
          const inwardDot = -(p.x / radialLen) * n.x - (p.y / radialLen) * n.y
          if (inwardDot > 0.35 && rng() < 0.65) {
            return rng() > 0.45 ? '#8f2918' : '#c4461d'
          }
          if (n.y > 0.45 && rng() < 0.4) return '#424b60'
          return rng() > 0.5 ? '#232836' : '#181c26'
        },
      })
      stoneGeo.dispose()

      // Carved molten-amber & Gold Leaf runic glyph lines on the front (+Z) stone tablet face
      const motif = MONOLITH_RUNE_STROKES[idx % MONOLITH_RUNE_STROKES.length]
      const pA = new THREE.Vector3()
      const pB = new THREE.Vector3()
      const mid = new THREE.Vector3()
      const dir = new THREE.Vector3()
      const frontNorm = new THREE.Vector3(0, 0, 1).applyQuaternion(quat).normalize()

      for (let s = 0; s < motif.length; s++) {
        const poly = motif[s]
        for (let k = 0; k < poly.length - 1; k++) {
          pA.set(poly[k][0] * 1.15, poly[k][1] * 1.15, 0.72).applyMatrix4(mat4)
          pB.set(poly[k + 1][0] * 1.15, poly[k + 1][1] * 1.15, 0.72).applyMatrix4(mat4)
          mid.addVectors(pA, pB).multiplyScalar(0.5)
          dir.subVectors(pB, pA)
          const segLen = Math.max(0.15, dir.length())
          dir.divideScalar(segLen)

          // Carved Gold Leaf base stroke
          rockBuilder.addStroke({
            pos: [mid.x, mid.y, mid.z],
            dir: [dir.x, dir.y, dir.z],
            normal: [frontNorm.x, frontNorm.y, frontNorm.z],
            len: segLen * 1.08,
            wid: 0.16,
            color: '#f5b046',
            emit: 1.15,
            brush: 'liner',
            facing: STROKE_FACING.SURFACE,
            unlit: true,
            body: STROKE_BODY.GOLD_LEAF,
            lift: 0.08,
            seed: (idx * 0.13 + k * 0.27) % 1,
          })

          // Additive molten rune glow stroke
          runeBuilder.addStroke({
            pos: [mid.x, mid.y, mid.z],
            dir: [dir.x, dir.y, dir.z],
            normal: [frontNorm.x, frontNorm.y, frontNorm.z],
            len: segLen * 1.16,
            wid: 0.34,
            color: '#ff6420',
            emit: 1.4,
            brush: 'round',
            facing: STROKE_FACING.RIBBON,
            unlit: true,
            seed: (idx * 0.19 + s * 0.31) % 1,
          })
        }
      }
    }

    // B. Spiral Event Horizon Vortex (layered swirling dark indigo cosmic pockets + fiery crimson/amber vortex arms)
    const vortexBuilder = new StrokeBuilder(1600)
    const vortexRng = createSeededRng(88421)

    // Deep cosmic indigo-obsidian background vortex swirls
    scatterRingStrokes(vortexBuilder, {
      center: [0, 0, -0.24],
      innerRadius: 1.2,
      outerRadius: ringRadius * 0.96,
      count: 420,
      seed: 88422,
      palette: ['#0d091c', '#1c1238', '#15244a', '#2c112b', '#120b1e'],
      brush: ['flat', 'wash', 'round2'],
      lengthRange: [2.2, 5.4],
      widthRange: [0.95, 2.25],
      tilt: [0, 0, 0],
      thickness: 0.22,
      spiralPitch: 0.42,
      emit: 0.12,
      unlit: true,
      nofog: true,
      facing: STROKE_FACING.SURFACE,
      motion: STROKE_MOTION.SWIRL,
    })

    // Fiery 3-arm and 5-arm logarithmic crimson-vermilion-amber spiral arms
    for (let i = 0; i < 640; i++) {
      const rn = Math.pow(vortexRng(), 0.78)
      const r = 0.6 + rn * (ringRadius * 0.98)
      const armIdx = i % 3
      const baseAng = (armIdx / 3) * Math.PI * 2 + Math.log(r + 0.65) * 2.55
      const ang = baseAng + (vortexRng() - 0.5) * (0.46 + rn * 0.52)
      const x = Math.cos(ang) * r
      const y = Math.sin(ang) * r
      const z = -0.14 + (vortexRng() - 0.5) * 0.18

      // Inward logarithmic spiral tangent
      const tx = -Math.sin(ang) - Math.cos(ang) * 0.45
      const ty = Math.cos(ang) - Math.sin(ang) * 0.45
      const tLen = Math.hypot(tx, ty) || 1

      const isHotCore = rn < 0.34
      const color = isHotCore
        ? vortexRng() > 0.45
          ? '#ff9d42'
          : '#ffdf9e'
        : vortexRng() > 0.5
          ? '#e83414'
          : '#9c140c'

      vortexBuilder.addStroke({
        pos: [x, y, z],
        dir: [tx / tLen, ty / tLen, 0],
        normal: [0, 0, 1],
        len: 1.45 + rn * 3.2 + vortexRng() * 1.4,
        wid: 0.42 + rn * 0.85,
        color,
        emit: isHotCore ? 1.35 : 0.72,
        brush: isHotCore ? 'round' : i % 3 === 0 ? 'dryFlat' : 'flat2',
        facing: STROKE_FACING.SURFACE,
        unlit: true,
        nofog: true,
        motion: STROKE_MOTION.SWIRL,
        body: isHotCore && i % 4 === 0 ? STROKE_BODY.GOLD_LEAF : STROKE_BODY.STANDARD,
        bend: 0.24 + vortexRng() * 0.18,
        sway: 0.42 + (1 - rn) * 0.55,
        seed: vortexRng(),
      })
    }

    // Tiny painted star specks nestled inside the outer cosmic vortex pockets
    for (let i = 0; i < 65; i++) {
      const ang = vortexRng() * Math.PI * 2
      const r = 3.2 + vortexRng() * (ringRadius * 0.64)
      vortexBuilder.addStroke({
        pos: [Math.cos(ang) * r, Math.sin(ang) * r, -0.1],
        dir: [1, 0, 0],
        normal: [0, 0, 1],
        len: 0.26 + vortexRng() * 0.36,
        wid: 0.26 + vortexRng() * 0.36,
        color: vortexRng() > 0.4 ? '#dce8ff' : '#ffe3b0',
        emit: 1.25,
        brush: 'dot',
        facing: STROKE_FACING.BILLBOARD,
        unlit: true,
        nofog: true,
        seed: vortexRng(),
      })
    }

    // C. Perimeter Electric Plasma Arcs & Jumping Sparks linking all 8 Anchor Monoliths
    const plasmaBuilder = new StrokeBuilder(950)
    const anchorPts = monoliths.map((m) => new THREE.Vector3(m.pos[0], m.pos[1], m.pos[2] * 0.65))
    const ringCurve = new THREE.CatmullRomCurve3(anchorPts, true, 'catmullrom', 0.5)

    // Primary electric core arc strokes
    scatterCurveStrokes(plasmaBuilder, ringCurve, {
      count: 220,
      seed: 9101,
      palette: ['#ff4a1c', '#ff9638', '#ffe4a8', '#ff3c14'],
      brush: 'liner',
      lengthScale: 1.85,
      width: 0.26,
      jitterRadius: 0.18,
      facing: STROKE_FACING.RIBBON,
      emit: 1.55,
      unlit: true,
      nofog: true,
      motion: STROKE_MOTION.PULSE,
      body: STROKE_BODY.GOLD_LEAF,
      bendAmp: 0.22,
      sway: 0.85,
    })

    // Forked outer plasma corona strokes
    scatterCurveStrokes(plasmaBuilder, ringCurve, {
      count: 140,
      seed: 9109,
      palette: ['#c91e0c', '#ff521c', '#ff802e'],
      brush: ['dryFlat', 'liner'],
      lengthScale: 2.2,
      width: 0.72,
      jitterRadius: 0.55,
      facing: STROKE_FACING.RIBBON,
      emit: 0.85,
      unlit: true,
      nofog: true,
      motion: STROKE_MOTION.PULSE,
      bendAmp: 0.32,
      sway: 1.2,
    })

    // Jumping electric paint sparks around perimeter
    const sparkRng = createSeededRng(44921)
    const pt = new THREE.Vector3()
    for (let i = 0; i < 160; i++) {
      ringCurve.getPointAt(sparkRng(), pt)
      const rLen = Math.hypot(pt.x, pt.y) || 1
      const rx = pt.x / rLen
      const ry = pt.y / rLen
      const kick = (sparkRng() - 0.3) * 2.2
      plasmaBuilder.addStroke({
        pos: [pt.x + rx * kick, pt.y + ry * kick, pt.z + (sparkRng() - 0.5) * 1.4],
        dir: [rx, ry, (sparkRng() - 0.5) * 0.4],
        normal: [0, 0, 1],
        len: 0.35 + sparkRng() * 0.75,
        wid: 0.14 + sparkRng() * 0.22,
        color: sparkRng() > 0.45 ? '#ffb254' : '#ff4618',
        emit: 1.5,
        brush: i % 3 === 0 ? 'splat' : 'dot',
        facing: STROKE_FACING.BILLBOARD,
        unlit: true,
        nofog: true,
        motion: STROKE_MOTION.PULSE,
        sway: 0.9 + sparkRng() * 0.8,
        seed: sparkRng(),
      })
    }

    // D. Collimated Vertical & Horizontal Alignment Beams + Central Diffraction Halo
    const beamBuilder = new StrokeBuilder(420)
    const addBeamAxis = (isHorizontal, halfLen) => {
      const steps = 68
      for (let i = 0; i < steps; i++) {
        const t = (i + 0.5) / steps
        const coord = (t * 2 - 1) * halfLen
        const absNorm = Math.abs(coord) / halfLen
        const pos = isHorizontal ? [coord, 0, 0.08] : [0, coord, 0.08]
        const dir = isHorizontal ? [1, 0, 0] : [0, 1, 0]
        const segLen = (halfLen * 2) / steps

        // Crisp hot filament core
        beamBuilder.addStroke({
          pos,
          dir,
          normal: [0, 0, 1],
          len: segLen * 1.55,
          wid: 0.16 * (1.0 - absNorm * 0.55),
          color: absNorm < 0.35 ? '#fff0d4' : '#ff5624',
          emit: 1.45 * (1.0 - absNorm * 0.7),
          brush: 'liner',
          facing: STROKE_FACING.RIBBON,
          unlit: true,
          nofog: true,
          body: STROKE_BODY.GOLD_LEAF,
          seed: (i * 0.17) % 1,
        })

        // Soft crimson outer sheath
        if (i % 2 === 0) {
          beamBuilder.addStroke({
            pos,
            dir,
            normal: [0, 0, 1],
            len: segLen * 3.1,
            wid: 1.15 * (1.0 - absNorm * 0.65),
            color: '#c91b0c',
            emit: 0.55 * (1.0 - absNorm * 0.72),
            brush: 'wash',
            facing: STROKE_FACING.RIBBON,
            unlit: true,
            nofog: true,
            seed: (i * 0.29) % 1,
          })
        }
      }
    }

    addBeamAxis(false, 22)
    addBeamAxis(true, 28)

    // Concentric gravitational Halo ripples framing the portal singularity & monolith perimeter
    beamBuilder.addHaloRing({
      center: [0, 0, 0.12],
      radius: 2.2,
      count: 14,
      color: '#ffbe70',
      emit: 1.25,
      brush: 'liner',
      width: 0.24,
      arcFill: 0.55,
      speed: 0.32,
      seed: 0.12,
      body: STROKE_BODY.GOLD_LEAF,
    })

    beamBuilder.addHaloRing({
      center: [0, 0, 0.1],
      radius: ringRadius + 1.8,
      count: 28,
      color: '#d92812',
      emit: 0.45,
      brush: 'dryRound',
      width: 0.45,
      arcFill: 0.44,
      speed: -0.09,
      seed: 0.41,
    })

    return {
      rockGeo: rockBuilder.buildGeometry(),
      runeGeo: runeBuilder.buildGeometry(),
      vortexGeo: vortexBuilder.buildGeometry(),
      plasmaGeo: plasmaBuilder.buildGeometry(),
      beamGeo: beamBuilder.buildGeometry(),
      rockMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: 1.0 }),
      runeMat: createStrokeCloudMaterial({ mode: 'additive', awaken: 1.0 }),
      vortexMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: 1.0 }),
      plasmaMat: createStrokeCloudMaterial({ mode: 'additive', awaken: 1.0 }),
      beamMat: createStrokeCloudMaterial({ mode: 'additive', awaken: 1.0 }),
    }
  }, [monoliths, ringRadius])

  useEffect(() => {
    return () => {
      assets.rockGeo.dispose()
      assets.runeGeo.dispose()
      assets.vortexGeo.dispose()
      assets.plasmaGeo.dispose()
      assets.beamGeo.dispose()
      assets.rockMat.dispose()
      assets.runeMat.dispose()
      assets.vortexMat.dispose()
      assets.plasmaMat.dispose()
      assets.beamMat.dispose()
    }
  }, [assets])

  const focusOpacityRef = useRef(focusedNodeId ? 0.0 : 1.0)

  useFrame((state, rawDelta) => {
    const isDeterministic = Boolean(portalStateRef?.cameraOverride)
    const targetFocusVis = focusedNodeId ? 0.0 : 1.0
    focusOpacityRef.current = dampOpacity(
      focusOpacityRef.current,
      targetFocusVis,
      5.2,
      rawDelta,
      isDeterministic
    )

    const camDist = state.camera.position.length()
    const distFade = THREE.MathUtils.clamp(1.0 - THREE.MathUtils.smoothstep(camDist, 96, 158), 0, 1)
    const combinedFade = distFade * focusOpacityRef.current
    const portalVisible = combinedFade > 0.004 && camDist < 165

    const apertureWorldR = Math.max(0, portalStateRef?.portalApertureWorldRadius || 0)
    const beamOpen = THREE.MathUtils.clamp(portalStateRef?.portalBeamOpenness || 0, 0, 1)
    const irisProgress = THREE.MathUtils.clamp(portalStateRef?.portalIrisProgress || 0, 0, 1)

    // Populate point light #0 with the Entry Portal fiery core so nearby Anchor Monolith strokes glow warmly
    paintRuntimeRef.pointLightPos[0].set(0, 0, 0.8, 1.0 / (28 * 28))
    paintRuntimeRef.pointLightCol[0].set(1.0, 0.34, 0.14, (2.2 + irisProgress * 0.6) * combinedFade)

    if (groupRef.current) {
      groupRef.current.visible = portalVisible
    }
    if (!portalVisible) return

    const clampedIrisR = Math.min(apertureWorldR, 15.2)
    const vortexFade =
      apertureWorldR < 16.5
        ? combinedFade * (1.0 - THREE.MathUtils.smoothstep(apertureWorldR, 12.6, 16.2))
        : 0.0

    syncStrokeMaterialUniforms(assets.rockMat, { opacity: combinedFade })
    syncStrokeMaterialUniforms(assets.runeMat, { opacity: combinedFade * (0.85 + irisProgress * 0.35) })
    syncStrokeMaterialUniforms(assets.vortexMat, {
      irisRadius: clampedIrisR,
      opacity: vortexFade,
    })
    syncStrokeMaterialUniforms(assets.plasmaMat, {
      opacity: combinedFade * (0.9 + irisProgress * 0.35),
    })
    syncStrokeMaterialUniforms(assets.beamMat, {
      retractRadius: beamOpen * 18.0,
      opacity: combinedFade * (1.0 - THREE.MathUtils.smoothstep(beamOpen, 0.62, 0.98)),
    })

    if (vortexRef.current) {
      vortexRef.current.visible = vortexFade > 0.005
      if (!isDeterministic) {
        vortexRef.current.rotation.z = -paintRuntimeRef.time * 0.16
      }
    }
    if (plasmaRef.current) {
      plasmaRef.current.visible = combinedFade > 0.005
    }
    if (beamRef.current) {
      beamRef.current.visible = beamOpen < 0.97 && combinedFade > 0.005
    }
  })

  return (
    <group ref={groupRef} name="painted-entry-portal">
      <mesh geometry={assets.rockGeo} material={assets.rockMat} frustumCulled={false} renderOrder={0} />
      <mesh geometry={assets.runeGeo} material={assets.runeMat} frustumCulled={false} renderOrder={2} />
      <mesh
        ref={vortexRef}
        name="painted-event-horizon-vortex"
        geometry={assets.vortexGeo}
        material={assets.vortexMat}
        frustumCulled={false}
        renderOrder={1}
      />
      <mesh
        ref={plasmaRef}
        name="painted-perimeter-plasma"
        geometry={assets.plasmaGeo}
        material={assets.plasmaMat}
        frustumCulled={false}
        renderOrder={3}
      />
      <mesh
        ref={beamRef}
        name="painted-alignment-beams"
        geometry={assets.beamGeo}
        material={assets.beamMat}
        frustumCulled={false}
        renderOrder={4}
      />
    </group>
  )
}

/**
 * 4. Painted One Thread — Luminous brushstroke filaments branching out from Origins across the Sanctuary Fan.
 */
export function PaintedOneThread({
  curves = {},
  nodes = [],
  recommendedNodeId = 'tech',
  tourCurve = null,
  originsArcU = 0.18,
  portalStateRef = null,
  focusedNodeId = null,
}) {
  const groupRef = useRef()

  const branches = useMemo(() => {
    return nodes
      .filter((n) => Boolean(curves[n.id]))
      .map((node, idx) => {
        const curve = curves[node.id]
        const isRecommended = node.id === recommendedNodeId || Boolean(node.isRecommended)

        const builder = new StrokeBuilder(isRecommended ? 320 : 210)

        // Core liner brushstroke filament
        scatterCurveStrokes(builder, curve, {
          count: isRecommended ? 140 : 95,
          seed: 6100 + idx * 137,
          palette: isRecommended
            ? ['#ffb85c', '#ffd98a', '#fff2cf', node.accentColor || '#3cc8b4']
            : ['#ff5e36', '#ff8e52', node.accentColor || '#ffb067'],
          brush: 'liner',
          lengthScale: 1.85,
          width: isRecommended ? 0.24 : 0.15,
          jitterRadius: 0.04,
          facing: STROKE_FACING.RIBBON,
          emit: isRecommended ? 1.45 : 1.05,
          unlit: true,
          nofog: false,
          motion: STROKE_MOTION.SWIRL,
          body: isRecommended ? STROKE_BODY.GOLD_LEAF : STROKE_BODY.STANDARD,
          portalClip: true,
          bendAmp: 0.08,
          sway: 0.28,
        })

        // Soft luminous outer painterly brush sheath
        scatterCurveStrokes(builder, curve, {
          count: isRecommended ? 72 : 48,
          seed: 6500 + idx * 173,
          palette: isRecommended
            ? ['#ff983c', '#ffd07a', node.accentColor || '#3cc8b4']
            : ['#c92e14', node.accentColor || '#ff6836'],
          brush: 'wash',
          lengthScale: 2.35,
          width: isRecommended ? 0.72 : 0.46,
          jitterRadius: 0.14,
          facing: STROKE_FACING.RIBBON,
          emit: 0.55,
          unlit: true,
          nofog: false,
          motion: STROKE_MOTION.SWIRL,
          portalClip: true,
          bendAmp: 0.12,
          sway: 0.22,
        })

        return {
          id: node.id,
          isRecommended,
          geo: builder.buildGeometry(),
          mat: createStrokeCloudMaterial({ mode: 'additive', awaken: 1.0 }),
        }
      })
  }, [curves, nodes, recommendedNodeId])

  const tourGuide = useMemo(() => {
    if (!tourCurve) return null
    const builder = new StrokeBuilder(160)
    const rng = createSeededRng(7321)
    const count = 130
    const pt = new THREE.Vector3()
    const tan = new THREE.Vector3()
    const totalLen = tourCurve.getLength()
    const segLen = (totalLen / count) * 1.55

    for (let i = 0; i < count; i++) {
      const u = (i + 0.5) / count
      if (u < originsArcU) continue
      tourCurve.getPointAt(u, pt)
      tourCurve.getTangentAt(u, tan).normalize()
      builder.addStroke({
        pos: [pt.x, pt.y, pt.z],
        partId: (u - originsArcU) / Math.max(0.01, 1 - originsArcU),
        dir: [tan.x, tan.y, tan.z],
        normal: [0, 1, 0],
        len: segLen,
        wid: 0.12,
        color: '#d9c9b2',
        emit: 0.52,
        brush: 'liner',
        facing: STROKE_FACING.RIBBON,
        unlit: true,
        motion: STROKE_MOTION.SWIRL,
        portalClip: true,
        sway: 0.18,
        seed: rng(),
      })
    }

    return {
      geo: builder.buildGeometry(),
      mat: createStrokeCloudMaterial({ mode: 'additive', awaken: 1.0 }),
    }
  }, [tourCurve, originsArcU])

  useEffect(() => {
    return () => {
      branches.forEach((b) => {
        b.geo.dispose()
        b.mat.dispose()
      })
      if (tourGuide) {
        tourGuide.geo.dispose()
        tourGuide.mat.dispose()
      }
    }
  }, [branches, tourGuide])

  const focusOpacityRef = useRef(focusedNodeId ? 0.0 : 1.0)
  const recommendedOpacityRef = useRef(focusedNodeId ? 0.16 : 0.48)
  const secondaryOpacityRef = useRef(focusedNodeId ? 0.12 : 0.34)

  useFrame((_, rawDelta) => {
    const isDeterministic = Boolean(portalStateRef?.cameraOverride)
    const targetFocusVis = focusedNodeId ? 0.0 : 1.0
    const targetRecommended = focusedNodeId ? 0.16 : 0.48
    const targetSecondary = focusedNodeId ? 0.12 : 0.34

    focusOpacityRef.current = dampOpacity(
      focusOpacityRef.current,
      targetFocusVis,
      5.5,
      rawDelta,
      isDeterministic
    )
    recommendedOpacityRef.current = dampOpacity(
      recommendedOpacityRef.current,
      targetRecommended,
      5.5,
      rawDelta,
      isDeterministic
    )
    secondaryOpacityRef.current = dampOpacity(
      secondaryOpacityRef.current,
      targetSecondary,
      5.5,
      rawDelta,
      isDeterministic
    )

    const globalIgnition = isDeterministic
      ? portalStateRef?.openExplorationUnlocked
        ? 1.0
        : 0.0
      : THREE.MathUtils.clamp(portalStateRef?.oneThreadIgnition || 0, 0, 1)

    const effectiveVis =
      globalIgnition * Math.max(recommendedOpacityRef.current, secondaryOpacityRef.current)
    const show = effectiveVis > 0.004
    if (groupRef.current) {
      groupRef.current.visible = show
    }
    if (!show) return

    for (let i = 0; i < branches.length; i++) {
      const b = branches[i]
      const awaken = portalStateRef?.nodeAwakening?.[b.id] || 0
      const head = Math.max(globalIgnition * 1.15, b.isRecommended ? globalIgnition * 1.25 : 0)
      const baseOp = b.isRecommended ? recommendedOpacityRef.current : secondaryOpacityRef.current
      const op = baseOp * (0.72 + awaken * 0.28) * globalIgnition
      syncStrokeMaterialUniforms(b.mat, {
        revealHead: head,
        opacity: Math.min(0.65, op),
      })
    }

    if (tourGuide) {
      syncStrokeMaterialUniforms(tourGuide.mat, {
        revealHead: globalIgnition * 1.2,
        opacity: secondaryOpacityRef.current * 0.6 * globalIgnition,
      })
    }
  })

  return (
    <group ref={groupRef} name="painted-one-thread" visible={false}>
      {branches.map((b) => (
        <mesh
          key={b.id}
          name={`painted-thread-${b.id}`}
          geometry={b.geo}
          material={b.mat}
          frustumCulled={false}
          renderOrder={3}
        />
      ))}
      {tourGuide && (
        <mesh
          name="painted-tour-guide"
          geometry={tourGuide.geo}
          material={tourGuide.mat}
          frustumCulled={false}
          renderOrder={2}
        />
      )}
    </group>
  )
}
