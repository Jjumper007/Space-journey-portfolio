import * as THREE from 'three'
import { BRUSH_INDEX } from '../brushAtlas.js'
import { computePaintFrontState, frontAt } from '../paintStyleStore.js'
import {
  STROKE_BODY,
  STROKE_FACING,
  STROKE_MOTION,
  StrokeBuilder,
} from '../strokeCloud.js'
import {
  createSeededRng,
  scatterCurveStrokes,
  scatterSurfaceStrokes,
} from '../strokeScatter.js'

export const ORIGINS_ISLAND_R = 15.2
export const ORIGINS_CLIFF_SEED = 29
export const ORIGINS_FRONT_ORIGIN = Object.freeze([0, 1.5, -0.6])
export const ORIGINS_FRONT_RADIUS = 24.0

// 4 cascading waterfalls around the front & right mossy cliff ledges
export const ORIGINS_WATERFALLS = Object.freeze([
  { ang: 2.24, width: 1.55, drop: 14.8, speed: 0.62, phase: 0.1 },
  { ang: 1.86, width: 1.32, drop: 14.0, speed: 0.68, phase: 1.7 },
  { ang: 0.96, width: 2.15, drop: 15.6, speed: 0.56, phase: 3.2 },
  { ang: 0.36, width: 1.48, drop: 13.4, speed: 0.65, phase: 4.8 },
])

export const ORIGINS_ORBIT_CONFIGS = Object.freeze([
  { rx: 8.6, rz: 6.2, cy: 6.8, tiltX: 0.36, tiltY: 0.18, tiltZ: 0.34, speed: 0.38 },
  { rx: 9.2, rz: 6.6, cy: 5.9, tiltX: -0.44, tiltY: 0.72, tiltZ: -0.28, speed: -0.32 },
  { rx: 7.4, rz: 5.6, cy: 8.4, tiltX: 0.28, tiltY: -0.58, tiltZ: -0.46, speed: 0.44 },
  { rx: 6.4, rz: 5.0, cy: 10.6, tiltX: -0.22, tiltY: 1.25, tiltZ: 0.24, speed: -0.48 },
])

export const ORIGINS_HOVER_FRAGMENTS = Object.freeze([
  { r: 5.8, y: 9.8, ang0: 2.38, speed: 0.09, scale: [1.18, 1.02, 0.92], phase: 0.2 },
  { r: 7.4, y: 7.6, ang0: 2.86, speed: -0.07, scale: [0.88, 0.78, 0.82], phase: 1.4 },
  { r: 6.4, y: 6.1, ang0: 2.12, speed: 0.08, scale: [1.12, 0.92, 0.88], phase: 2.5 },
  { r: 4.8, y: 7.4, ang0: 1.78, speed: -0.1, scale: [0.95, 0.84, 0.76], phase: 3.6 },
  { r: 7.2, y: 9.4, ang0: 0.34, speed: 0.08, scale: [1.04, 0.82, 0.92], phase: 4.4 },
  { r: 9.2, y: 6.4, ang0: 0.08, speed: -0.06, scale: [1.42, 0.86, 1.08], phase: 5.1 },
  { r: 6.2, y: 5.2, ang0: 0.62, speed: 0.11, scale: [0.84, 0.68, 0.78], phase: 0.9 },
  { r: 8.6, y: 11.2, ang0: 4.2, speed: 0.07, scale: [0.96, 0.78, 0.86], phase: 2.9 },
])

// ============================================================================
// PURE DETERMINISTIC NOISE, PAINT FRONT CONTROLLER & ATMOSPHERE HELPERS
// ============================================================================
function hash3(x, y, z) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123
  return s - Math.floor(s)
}

export function noise3(x, y, z) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const iz = Math.floor(z)
  const fx = x - ix
  const fy = y - iy
  const fz = z - iz
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)
  const uz = fz * fz * (3 - 2 * fz)

  const n000 = hash3(ix, iy, iz)
  const n100 = hash3(ix + 1, iy, iz)
  const n010 = hash3(ix, iy + 1, iz)
  const n110 = hash3(ix + 1, iy + 1, iz)
  const n001 = hash3(ix, iy, iz + 1)
  const n101 = hash3(ix + 1, iy, iz + 1)
  const n011 = hash3(ix, iy + 1, iz + 1)
  const n111 = hash3(ix + 1, iy + 1, iz + 1)

  const nx00 = n000 + (n100 - n000) * ux
  const nx10 = n010 + (n110 - n010) * ux
  const nx01 = n001 + (n101 - n001) * ux
  const nx11 = n011 + (n111 - n011) * ux
  const nxy0 = nx00 + (nx10 - nx00) * uy
  const nxy1 = nx01 + (nx11 - nx01) * uy
  return nxy0 + (nxy1 - nxy0) * uz
}

export function fbm3(x, y, z, octaves = 3) {
  let sum = 0
  let amp = 0.5
  let freq = 1.0
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise3(x * freq, y * freq, z * freq)
    freq *= 2.06
    amp *= 0.5
  }
  return sum
}

export function ridged3(x, y, z, octaves = 3) {
  let sum = 0
  let amp = 0.55
  let freq = 1.0
  for (let i = 0; i < octaves; i++) {
    const n = 1.0 - Math.abs(noise3(x * freq, y * freq, z * freq) * 2.0 - 1.0)
    sum += amp * n * n
    freq *= 2.12
    amp *= 0.48
  }
  return sum
}

function smoothstep(edge0, edge1, x) {
  if (edge0 === edge1) return x < edge0 ? 0 : 1
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

/**
 * Stateful Paint Front controller shared by Origins & Technical Journey Sanctuaries.
 * Sweeps `awaken` from dormant Underpainting (0) to full pigment (1) while tracking
 * `awakenAge` in seconds so fresh paint glistens wet and dries smoothly over ~2.5s (`exp(-age / 2.5)`).
 */
export function createPaintFrontController(initialAwaken = 0) {
  const a = Math.max(0, Math.min(1, Number(initialAwaken) || 0))
  return {
    awaken: a,
    awakenAge: a >= 0.99 ? 10.0 : a > 0.02 ? a * 2.2 : 0.0,
    triggered: a > 0.02,
  }
}

export function stepPaintFrontController(
  state,
  targetAwaken,
  delta,
  { pulseBoost = 0, immediate = false, sweepSpeed = 0.58 } = {}
) {
  const dt = Math.min(Math.max(Number(delta) || 0, 0), 0.1)
  const target = Math.max(0, Math.min(1, (Number(targetAwaken) || 0) + (Number(pulseBoost) || 0) * 0.42))

  if (immediate) {
    state.awaken = target
    state.triggered = target > 0.02
    state.awakenAge = target >= 0.98 ? 10.0 : target > 0.02 ? target * 2.2 : 0.0
    return state
  }

  if (target > 0.02) {
    if (!state.triggered) {
      state.triggered = true
      state.awakenAge = 0
    }
    // Sweep front at controlled painterly velocity so the wet leading edge visibly paints across the Sanctuary
    const maxStep = Math.max(0.005, dt * sweepSpeed)
    if (state.awaken < target) {
      state.awaken = Math.min(target, state.awaken + Math.min(maxStep, (target - state.awaken) * Math.min(1, dt * 3.8 + 0.08)))
    } else {
      state.awaken = Math.max(target, state.awaken - maxStep * 0.5)
    }
    state.awakenAge += dt
  } else {
    state.awaken = Math.max(0, state.awaken - dt * 1.4)
    if (state.awaken <= 0.005) {
      state.awaken = 0
      state.awakenAge = 0
      state.triggered = false
    }
  }

  return state
}

/**
 * Evaluates a stroke's live Paint Front state directly from the controller state & stroke delay.
 */
export function sampleControllerStrokeFront(controllerState, strokeDelay, span = 0.18) {
  const ageFromStroke = Math.max(0, controllerState.awakenAge - strokeDelay * 2.2)
  return computePaintFrontState(controllerState.awaken, strokeDelay, ageFromStroke, span)
}

/**
 * Resolves the dominant Sanctuary Palette ID from a weight map with optional hysteresis
 * so UI/HUD active palette indicator never flickers near Sanctuary boundaries.
 */
export function resolveDominantSanctuaryId(weights, currentId = 'entry-portal', hysteresis = 0.12) {
  if (!weights || typeof weights !== 'object') return currentId
  let bestId = currentId
  let bestW = -1
  const currentW = Number(weights[currentId]) || 0

  for (const [id, rawW] of Object.entries(weights)) {
    const w = Number(rawW) || 0
    if (w > bestW) {
      bestW = w
      bestId = id
    }
  }

  if (bestW <= 0) return currentId
  if (bestId !== currentId && currentW > 0 && bestW < currentW * (1 + hysteresis)) {
    return currentId
  }
  return bestId
}

// ============================================================================
// ORIGINS ORGANIC FLOATING ISLAND & LANDMARK GEOMETRY HELPERS
// ============================================================================
export function sampleOriginsRimScale(ang, seed = ORIGINS_CLIFF_SEED) {
  const c = Math.cos(ang)
  const s = Math.sin(ang)
  const lobe1 = Math.sin(ang * 3.0 + seed * 0.7) * 0.11
  const lobe2 = Math.cos(ang * 5.0 - seed * 1.1) * 0.065
  const crag = (fbm3(c * 2.1 + seed * 0.6, 0.35, s * 2.1 - seed * 0.4, 3) - 0.48) * 0.28
  return 0.92 + lobe1 + lobe2 + crag
}

export function sampleOriginsHeight(x, z, rNorm = null) {
  const r2 = x * x + z * z
  const ang = Math.atan2(z, x)
  const rimMul = sampleOriginsRimScale(ang, ORIGINS_CLIFF_SEED)
  const rn = rNorm !== null ? rNorm : Math.min(1, Math.sqrt(r2) / Math.max(0.01, ORIGINS_ISLAND_R * rimMul))
  const dais = Math.exp(-r2 / 14.0) * 0.55
  const mounds =
    Math.sin(x * 0.28 + 0.6) * Math.cos(z * 0.26 - 0.4) * 0.55 +
    (fbm3(x * 0.24 + 2.1, 0.5, z * 0.24 - 1.4, 3) - 0.46) * 1.05

  let channelCarve = 0
  for (let w = 0; w < ORIGINS_WATERFALLS.length; w++) {
    let dAng = ang - ORIGINS_WATERFALLS[w].ang
    while (dAng > Math.PI) dAng -= Math.PI * 2
    while (dAng < -Math.PI) dAng += Math.PI * 2
    const streamMask = Math.exp(-(dAng * dAng) / 0.018) * smoothstep(0.32, 0.82, rn)
    channelCarve += streamMask * 0.34
  }
  const edgeFade = 1.0 - smoothstep(0.76, 1.0, rn)
  return dais + mounds * (0.45 + 0.55 * edgeFade) - channelCarve
}

function createTempFloatingIslandGeometry() {
  const radius = ORIGINS_ISLAND_R
  const bottomDepth = 8.8
  const topRings = 20
  const cliffRings = 16
  const angularSegs = 64
  const totalRings = topRings + cliffRings
  const stride = angularSegs + 1
  const vertCount = (totalRings + 1) * stride

  const positions = new Float32Array(vertCount * 3)
  let ptr = 0

  for (let rIdx = 0; rIdx <= totalRings; rIdx++) {
    const isTop = rIdx <= topRings
    const tRing = isTop ? rIdx / topRings : (rIdx - topRings) / cliffRings

    for (let aIdx = 0; aIdx <= angularSegs; aIdx++) {
      const ang = (aIdx / angularSegs) * Math.PI * 2
      const rimMul = sampleOriginsRimScale(ang, ORIGINS_CLIFF_SEED)
      const cosA = Math.cos(ang)
      const sinA = Math.sin(ang)

      let x = 0
      let y = 0
      let z = 0

      if (isTop) {
        const rad = tRing * radius * rimMul
        x = cosA * rad
        z = sinA * rad
        const rimDrop =
          smoothstep(0.86, 1.0, tRing) *
          (0.48 + ridged3(cosA * 4.2 + ORIGINS_CLIFF_SEED, 0.6, sinA * 4.2, 2) * 0.5)
        y = sampleOriginsHeight(x, z, tRing) - rimDrop
      } else {
        const profileR = Math.pow(Math.max(0.0, 1.0 - tRing), 0.58)
        const rockCrag =
          (ridged3(cosA * 3.4 + ORIGINS_CLIFF_SEED, tRing * 3.8, sinA * 3.4 - ORIGINS_CLIFF_SEED, 3) - 0.45) *
          radius *
          0.26 *
          Math.sin(tRing * Math.PI)
        const rad = Math.max(0.01, profileR * radius * rimMul + rockCrag)
        x = cosA * rad
        z = sinA * rad

        const edgeDrop = 0.48 + ridged3(cosA * 4.2 + ORIGINS_CLIFF_SEED, 0.6, sinA * 4.2, 2) * 0.5
        const rimEdgeY = sampleOriginsHeight(cosA * radius * rimMul, sinA * radius * rimMul, 1.0) - edgeDrop
        const drop = Math.pow(Math.max(0.0, tRing), 1.08) * bottomDepth
        const undersideNoise = (fbm3(x * 0.28 + ORIGINS_CLIFF_SEED, tRing * 2.8, z * 0.28, 3) - 0.5) * 1.35 * tRing
        y = rimEdgeY - drop + undersideNoise
      }

      positions[ptr++] = x
      positions[ptr++] = y
      positions[ptr++] = z
    }
  }

  const indices = []
  for (let rIdx = 0; rIdx < totalRings; rIdx++) {
    for (let aIdx = 0; aIdx < angularSegs; aIdx++) {
      const a = rIdx * stride + aIdx
      const b = a + 1
      const c = (rIdx + 1) * stride + aIdx
      const d = c + 1
      indices.push(a, b, c, b, d, c)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function createTempFacetedStoneGeometry(radius = 1.0, seed = 31, flattenY = 0.72) {
  const geo = new THREE.IcosahedronGeometry(radius, 2)
  const rng = createSeededRng(seed * 7919 + 101)
  const planes = []
  for (let p = 0; p < 9; p++) {
    const th = rng() * Math.PI * 2
    const ph = Math.acos(2 * rng() - 1)
    planes.push({
      nx: Math.sin(ph) * Math.cos(th),
      ny: Math.cos(ph),
      nz: Math.sin(ph) * Math.sin(th),
      d: radius * (0.60 + rng() * 0.22),
    })
  }
  const pos = geo.attributes.position
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const dir = v.clone().normalize()
    const crag = ridged3(dir.x * 2.6 + seed, dir.y * 2.6, dir.z * 2.6 - seed, 2)
    v.copy(dir).multiplyScalar(radius * (0.80 + crag * 0.28))
    for (let p = 0; p < planes.length; p++) {
      const pl = planes[p]
      const proj = v.x * pl.nx + v.y * pl.ny + v.z * pl.nz
      if (proj > pl.d) {
        const delta = (proj - pl.d) * 0.88
        v.x -= pl.nx * delta
        v.y -= pl.ny * delta
        v.z -= pl.nz * delta
      }
    }
    pos.setXYZ(i, v.x, v.y * flattenY, v.z)
  }
  pos.needsUpdate = true
  geo.computeVertexNormals()
  return geo
}

// Geometric ancestral rune motifs carved on the Origins Relic Monolith (in normalized [-1..1] panel coords)
const ANCESTRAL_RUNE_POLYLINES = [
  [[[0, -0.85], [0, 0.85]], [[-0.55, -0.25], [0, -0.75], [0.55, -0.25]], [[-0.45, 0.35], [0.45, 0.35]]],
  [[[0, -0.8], [0.6, 0], [0, 0.8], [-0.6, 0], [0, -0.8]], [[0, -0.35], [0, 0.35]]],
  [[[-0.55, -0.75], [0.55, -0.75], [-0.55, 0.75], [0.55, 0.75]], [[0, -0.85], [0, 0.85]]],
  [[[-0.6, 0.7], [0, -0.78], [0.6, 0.7]], [[-0.38, 0.15], [0.38, 0.15]], [[0, 0.15], [0, 0.8]]],
  [[[-0.55, -0.7], [0.55, -0.7], [0.55, 0.05], [-0.55, 0.05], [-0.55, 0.75], [0.55, 0.75]]],
  [[[-0.55, -0.75], [0.55, 0.75]], [[0.55, -0.75], [-0.55, 0.75]], [[-0.6, 0], [0.6, 0]]],
  [[[-0.55, -0.8], [0, -0.05], [0.55, -0.8]], [[0, -0.05], [0, 0.82]], [[-0.42, 0.48], [0.42, 0.48]]],
  [[[-0.5, -0.78], [-0.5, 0.78]], [[0.5, -0.78], [0.5, 0.78]], [[-0.5, -0.2], [0.5, 0.25]]],
]

function addMonolithBoxStrokes(
  builder,
  { size, pos, parentMat, count, seed, palette, brush, isCrown = false, hasInnerSpill = 0 }
) {
  const boxGeo = new THREE.BoxGeometry(size[0], size[1], size[2], 2, 4, 2)
  const localMat = new THREE.Matrix4().makeTranslation(pos[0], pos[1], pos[2])
  const worldMat = new THREE.Matrix4().multiplyMatrices(parentMat, localMat)

  scatterSurfaceStrokes(builder, boxGeo, {
    count,
    seed,
    palette,
    brush,
    underBrush: 'flat',
    topBrush: 'knife2',
    lengthRange: isCrown ? [0.42, 0.92] : [0.65, 1.55],
    widthRatio: 0.46,
    facing: STROKE_FACING.SURFACE,
    flowMode: isCrown ? 'contour' : 'up',
    passes: { under: true, top: true, underScale: 1.72, topScale: 0.54 },
    transform: worldMat,
    origin: ORIGINS_FRONT_ORIGIN,
    frontRadius: ORIGINS_FRONT_RADIUS,
    portalClip: true,
    lift: 0.035,
    colorFn: (p, n, rng) => {
      // Warm copper rim on rear faces catching the distant Ringed Celestial Body
      if (n.z < -0.35 && rng() < 0.65) {
        return rng() > 0.45 ? '#804524' : '#b86832'
      }
      // Golden inner beam spill on split-facing inner slab walls
      if (hasInnerSpill !== 0 && n.x * hasInnerSpill > 0.45 && rng() < 0.75) {
        return rng() > 0.4 ? '#d98a36' : '#ffbf64'
      }
      if (n.y > 0.5 && rng() < 0.5) return '#3c3a44'
      return palette[Math.floor(rng() * palette.length)]
    },
  })

  boxGeo.dispose()
}

function addGoldRuneSegments(solidBuilder, glowBuilder, polyline3D, normalVec, width = 0.095, seedBase = 0.1) {
  const mid = new THREE.Vector3()
  const dir = new THREE.Vector3()
  for (let i = 0; i < polyline3D.length - 1; i++) {
    const a = polyline3D[i]
    const b = polyline3D[i + 1]
    mid.addVectors(a, b).multiplyScalar(0.5)
    dir.subVectors(b, a)
    const segLen = dir.length()
    if (segLen < 0.02) continue
    dir.divideScalar(segLen)
    const seed = (seedBase + i * 0.173) % 1
    const delay = frontAt(mid, seed, ORIGINS_FRONT_ORIGIN, ORIGINS_FRONT_RADIUS)

    // Gold Leaf carved stroke (body == 3)
    solidBuilder.addStroke({
      pos: [mid.x, mid.y, mid.z],
      dir: [dir.x, dir.y, dir.z],
      normal: [normalVec.x, normalVec.y, normalVec.z],
      len: segLen * 1.12,
      wid: width,
      color: '#f5be58',
      emit: 1.05,
      brush: 'liner',
      facing: STROKE_FACING.SURFACE,
      unlit: false,
      body: STROKE_BODY.GOLD_LEAF,
      portalClip: true,
      lift: 0.075,
      delay,
      seed,
      ao: 1.0,
    })

    // Soft additive amber rune halo
    glowBuilder.addStroke({
      pos: [mid.x, mid.y, mid.z],
      dir: [dir.x, dir.y, dir.z],
      normal: [normalVec.x, normalVec.y, normalVec.z],
      len: segLen * 1.24,
      wid: width * 2.25,
      color: '#ff9634',
      emit: 1.35,
      brush: 'round',
      facing: STROKE_FACING.RIBBON,
      unlit: true,
      body: STROKE_BODY.GOLD_LEAF,
      portalClip: true,
      delay,
      seed: (seed + 0.37) % 1,
    })
  }
}

/**
 * Pure deterministic Stroke Cloud builder for the Origins Sanctuary ([0, 0, -56], local offset [0, -4.4, 0]).
 * Builds 100% volumetric world-space brushstrokes with zero underlying PBR meshes:
 * - solid: knife planar rock strata (under/main/top), mossy terrace, wind-swaying grass, boulders,
 *          stepped rune monolith + Gold Leaf runes, hanging roots, underside turquoise crystals, bioluminescent flora
 * - water: 4 animated cascading waterfalls + billowing void vapor mist
 * - glow: upward vertical core light beam, base Halo flare, golden rune & underside fissure radiance
 * - orbit: 4 intersecting golden orbital brushstroke ribbons + floating runic sparks + dust motes
 * - fragments: 8 suspended veined mineral fragments (chiseled knife stone + Gold Leaf veins)
 */
export function buildOriginsStrokeData(seed = 41093) {
  const rng = createSeededRng(seed)

  const solidBuilder = new StrokeBuilder(5200)
  const waterBuilder = new StrokeBuilder(720)
  const glowBuilder = new StrokeBuilder(560)
  const orbitBuilder = new StrokeBuilder(640)
  const fragBuilders = ORIGINS_HOVER_FRAGMENTS.map(() => new StrokeBuilder(48))

  // --------------------------------------------------------------------------
  // 1. FLOATING ROCK MASS & MOSSY TERRACE (Temporary geometry scattered & disposed)
  // --------------------------------------------------------------------------
  const tempIslandGeo = createTempFloatingIslandGeometry()

  // A. Cliff underside & rocky rim planes: knife / knife2 strata with under + main + top passes
  scatterSurfaceStrokes(solidBuilder, tempIslandGeo, {
    count: 980,
    seed: seed + 101,
    palette: ['#1a1922', '#26242d', '#38302c', '#4f3e32', '#232732'],
    brush: ['knife', 'knife2', 'flat'],
    underBrush: 'flat',
    topBrush: 'knife2',
    lengthRange: [1.35, 2.85],
    widthRatio: 0.48,
    facing: STROKE_FACING.SURFACE,
    flowMode: 'contour',
    passes: { under: true, top: true, underScale: 1.85, topScale: 0.56 },
    origin: ORIGINS_FRONT_ORIGIN,
    frontRadius: ORIGINS_FRONT_RADIUS,
    portalClip: true,
    lift: 0.04,
    colorFn: (p, n, r) => {
      // Upper terrace gets lush mossy olive-emerald impasto transition
      if (n.y > 0.42 && p.y > -0.75) {
        const distC = Math.hypot(p.x, p.z)
        if (distC < 6.8 && r() < 0.65) {
          return r() > 0.45 ? '#6d772c' : '#8e8438'
        }
        return r() > 0.5 ? '#2d5224' : '#40662a'
      }
      // Cliff strata rock planes
      if (p.y < -3.2 && r() < 0.35) return '#1c181d'
      if (n.z < -0.25 && r() < 0.45) return '#593c28' // copper backlight bounce
      return r() > 0.5 ? '#2a262c' : '#3a302b'
    },
  })
  tempIslandGeo.dispose()

  // B. Lush impasto/dab mossy terrace & sunlit turf around the plinth
  for (let i = 0; i < 420; i++) {
    const ang = rng() * Math.PI * 2
    const rimMul = sampleOriginsRimScale(ang, ORIGINS_CLIFF_SEED)
    const maxR = ORIGINS_ISLAND_R * rimMul * 0.92
    const rad = 1.6 + Math.sqrt(rng()) * (maxR - 1.6)
    const x = Math.cos(ang) * rad
    const z = Math.sin(ang) * rad
    const y = sampleOriginsHeight(x, z, rad / (ORIGINS_ISLAND_R * rimMul)) + 0.08
    const centerWarm = Math.exp(-(rad * rad) / 42.0)
    const col =
      centerWarm > 0.42 && rng() < 0.65
        ? rng() > 0.45
          ? '#8e8636'
          : '#b29b42'
        : rng() > 0.5
          ? '#325a27'
          : '#213f1c'

    const sSeed = rng()
    const delay = frontAt([x, y, z], sSeed, ORIGINS_FRONT_ORIGIN, ORIGINS_FRONT_RADIUS)
    const tangentAng = ang + (rng() - 0.5) * 1.4

    solidBuilder.addLayeredStroke(
      {
        pos: [x, y, z],
        dir: [Math.cos(tangentAng), 0.05, Math.sin(tangentAng)],
        normal: [0, 1, 0],
        len: 0.85 + rng() * 1.15,
        wid: 0.48 + rng() * 0.55,
        color: col,
        brush: i % 3 === 0 ? 'dab2' : 'dab',
        underBrush: 'flat2',
        topBrush: 'dab',
        facing: STROKE_FACING.SURFACE,
        body: STROKE_BODY.FOLIAGE,
        portalClip: true,
        bend: (rng() - 0.5) * 0.22,
        lift: 0.05,
        delay,
        seed: sSeed,
        ao: 0.78 + rng() * 0.3,
      },
      { under: i % 2 === 0, top: i % 4 === 0, underScale: 1.75, topScale: 0.55 }
    )
  }

  // C. Wind-swaying painted grass blades across the mossy terrace (clearing waterfall channels)
  for (let i = 0; i < 620; i++) {
    const ang = rng() * Math.PI * 2
    const rimMul = sampleOriginsRimScale(ang, ORIGINS_CLIFF_SEED)
    const maxR = ORIGINS_ISLAND_R * rimMul * 0.89
    const rad = 2.9 + Math.sqrt(rng()) * (maxR - 2.9)

    let inStream = false
    for (let w = 0; w < ORIGINS_WATERFALLS.length; w++) {
      let dAng = ang - ORIGINS_WATERFALLS[w].ang
      while (dAng > Math.PI) dAng -= Math.PI * 2
      while (dAng < -Math.PI) dAng += Math.PI * 2
      if (Math.abs(dAng) < 0.095 && rad > maxR * 0.46) {
        inStream = true
        break
      }
    }
    if (inStream) continue

    const x = Math.cos(ang) * rad
    const z = Math.sin(ang) * rad
    const y = sampleOriginsHeight(x, z, rad / (ORIGINS_ISLAND_R * rimMul)) + 0.35
    const leanAng = rng() * Math.PI * 2
    const lean = 0.22 + rng() * 0.38
    const centerProx = Math.exp(-(rad * rad) / 48.0)
    const col =
      centerProx > 0.35 && rng() < 0.55
        ? rng() > 0.45
          ? '#a89438'
          : '#c8ab48'
        : rng() > 0.45
          ? '#3b6b29'
          : '#254a1f'
    const sSeed = rng()
    const delay = frontAt([x, y, z], sSeed, ORIGINS_FRONT_ORIGIN, ORIGINS_FRONT_RADIUS)

    solidBuilder.addStroke({
      pos: [x, y, z],
      dir: [Math.cos(leanAng) * lean, 1.0, Math.sin(leanAng) * lean],
      normal: [Math.sin(leanAng), 0.25, -Math.cos(leanAng)],
      len: 0.72 + rng() * 0.92,
      wid: 0.12 + rng() * 0.14,
      color: col,
      brush: 'blade',
      facing: STROKE_FACING.RIBBON,
      motion: STROKE_MOTION.WIND,
      body: STROKE_BODY.FOLIAGE,
      portalClip: true,
      bend: 0.18 + rng() * 0.24,
      sway: 0.35 + rng() * 0.55,
      delay,
      seed: sSeed,
      ao: 0.8 + rng() * 0.3,
    })
  }

  // D. Golden underside energy fissures snaking down the lower rocky cliff faces
  const fissureAnchors = [
    [-5.4, -1.5, 7.6],
    [4.6, -1.6, 6.2],
    [0.8, -2.1, 3.2],
    [-2.8, -2.4, -5.2],
    [6.4, -1.8, -3.4],
  ]
  for (let f = 0; f < fissureAnchors.length; f++) {
    const base = fissureAnchors[f]
    const pts = []
    let cx = base[0]
    let cy = base[1]
    let cz = base[2]
    for (let s = 0; s <= 5; s++) {
      const frac = s / 5
      pts.push(new THREE.Vector3(cx, cy, cz))
      cx *= 1 - frac * 0.22
      cz *= 1 - frac * 0.22
      cx += (rng() - 0.5) * 1.15
      cz += (rng() - 0.5) * 1.15
      cy -= 1.05 + rng() * 0.45
    }
    const curve = new THREE.CatmullRomCurve3(pts)
    scatterCurveStrokes(solidBuilder, curve, {
      count: 14,
      seed: seed + 300 + f * 17,
      palette: ['#d97b26', '#ffbe55', '#f59c36'],
      brush: 'liner',
      lengthScale: 1.5,
      width: 0.18,
      jitterRadius: 0.08,
      facing: STROKE_FACING.RIBBON,
      emit: 1.15,
      unlit: true,
      motion: STROKE_MOTION.NONE,
      body: STROKE_BODY.GOLD_LEAF,
      portalClip: true,
    })
    scatterCurveStrokes(glowBuilder, curve, {
      count: 10,
      seed: seed + 340 + f * 17,
      palette: ['#ff8826', '#ffd275'],
      brush: 'round',
      lengthScale: 1.8,
      width: 0.42,
      jitterRadius: 0.12,
      facing: STROKE_FACING.RIBBON,
      emit: 1.25,
      unlit: true,
      motion: STROKE_MOTION.NONE,
      portalClip: true,
    })
  }

  // --------------------------------------------------------------------------
  // 2. MOSSY GROUND BOULDERS & 4 CARVED RUNE GROUND STONES
  // --------------------------------------------------------------------------
  const tempBoulderGeo = createTempFacetedStoneGeometry(1.0, 31, 0.68)
  const bMat = new THREE.Matrix4()
  const bPos = new THREE.Vector3()
  const bQuat = new THREE.Quaternion()
  const bScl = new THREE.Vector3()
  const bEuler = new THREE.Euler()

  for (let i = 0; i < 22; i++) {
    const ang = rng() * Math.PI * 2
    const rimMul = sampleOriginsRimScale(ang, ORIGINS_CLIFF_SEED)
    const dist = 4.0 + rng() * (ORIGINS_ISLAND_R * rimMul - 5.4)
    const x = Math.cos(ang) * dist
    const z = Math.sin(ang) * dist
    const y = sampleOriginsHeight(x, z, dist / (ORIGINS_ISLAND_R * rimMul)) - 0.08
    const s = 0.55 + Math.pow(rng(), 1.3) * 0.98

    bPos.set(x, y, z)
    bEuler.set(rng() * 0.4, rng() * Math.PI * 2, rng() * 0.4)
    bQuat.setFromEuler(bEuler)
    bScl.set(s * (0.85 + rng() * 0.45), s * (0.55 + rng() * 0.35), s * (0.85 + rng() * 0.45))
    bMat.compose(bPos, bQuat, bScl)

    scatterSurfaceStrokes(solidBuilder, tempBoulderGeo, {
      count: 10,
      seed: seed + 500 + i * 19,
      palette: ['#24232c', '#363235', '#4c4338'],
      brush: ['knife', 'dab'],
      lengthRange: [0.55, 1.05],
      widthRatio: 0.54,
      facing: STROKE_FACING.SURFACE,
      flowMode: 'contour',
      passes: { under: false, top: false },
      transform: bMat,
      origin: ORIGINS_FRONT_ORIGIN,
      frontRadius: ORIGINS_FRONT_RADIUS,
      portalClip: true,
      colorFn: (p, n, r) => (n.y > 0.42 ? (r() > 0.5 ? '#355c28' : '#4a702d') : r() > 0.5 ? '#2a2830' : '#3e3633'),
    })
  }
  tempBoulderGeo.dispose()

  const carvedGroundStones = [
    { pos: [-7.2, sampleOriginsHeight(-7.2, 1.8) + 0.42, 1.8], rot: [-0.18, 0.34, 0.14], scale: [1.05, 0.92, 1.0] },
    { pos: [8.8, sampleOriginsHeight(8.8, 4.6) + 0.52, 4.6], rot: [0.08, -0.45, -0.1], scale: [0.85, 1.18, 0.85] },
    { pos: [-4.9, sampleOriginsHeight(-4.9, 6.2) + 0.28, 6.2], rot: [-0.32, 0.52, 0.22], scale: [0.78, 0.72, 0.85] },
    { pos: [5.4, sampleOriginsHeight(5.4, -3.6) + 0.44, -3.6], rot: [0.12, -0.62, 0.08], scale: [0.92, 0.95, 0.9] },
  ]
  for (let i = 0; i < carvedGroundStones.length; i++) {
    const cs = carvedGroundStones[i]
    const csMat = new THREE.Matrix4().compose(
      new THREE.Vector3(...cs.pos),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...cs.rot)),
      new THREE.Vector3(...cs.scale)
    )
    addMonolithBoxStrokes(solidBuilder, {
      size: [1.35, 1.45, 0.55],
      pos: [0, 0, 0],
      parentMat: csMat,
      count: 26,
      seed: seed + 900 + i * 29,
      palette: ['#1c1d26', '#2a2933', '#3b3536'],
      brush: ['knife', 'flat'],
      isCrown: true,
    })
    // Gold rune etched on front face of each ground stone
    const motif = ANCESTRAL_RUNE_POLYLINES[i % ANCESTRAL_RUNE_POLYLINES.length]
    const fNorm = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(...cs.rot)).normalize()
    for (let m = 0; m < motif.length; m++) {
      const poly3 = motif[m].map(([rx, ry]) =>
        new THREE.Vector3(rx * 0.45, ry * 0.52, 0.31).applyMatrix4(csMat)
      )
      addGoldRuneSegments(solidBuilder, glowBuilder, poly3, fNorm, 0.075, (i * 0.21 + m * 0.13) % 1)
    }
  }

  // --------------------------------------------------------------------------
  // 3. STEPPED ANCESTRAL RELIC MONOLITH & GOLD LEAF RUNES (body == 3)
  // --------------------------------------------------------------------------
  const monolithRootMat = new THREE.Matrix4().compose(
    new THREE.Vector3(0, 0.15, -0.6),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0.03, -0.18, -0.02)),
    new THREE.Vector3(1, 1, 1)
  )
  const monolithNormalMat = new THREE.Matrix3().getNormalMatrix(monolithRootMat)
  const monoPalette = ['#171822', '#232430', '#312c32', '#42352f']

  // Stepped 2-tier obsidian-basalt base dais
  addMonolithBoxStrokes(solidBuilder, {
    size: [5.8, 0.78, 3.2],
    pos: [0, 0.25, 0],
    parentMat: monolithRootMat,
    count: 64,
    seed: seed + 1100,
    palette: monoPalette,
    brush: ['knife', 'flat'],
    isCrown: true,
  })
  addMonolithBoxStrokes(solidBuilder, {
    size: [4.6, 0.56, 2.45],
    pos: [0, 0.86, 0],
    parentMat: monolithRootMat,
    count: 48,
    seed: seed + 1120,
    palette: monoPalette,
    brush: ['knife', 'flat'],
    isCrown: true,
  })

  // Twin split Relic Monolith slabs framing the central light channel
  addMonolithBoxStrokes(solidBuilder, {
    size: [1.74, 11.3, 1.82],
    pos: [-1.04, 6.72, 0],
    parentMat: monolithRootMat,
    count: 155,
    seed: seed + 1200,
    palette: monoPalette,
    brush: ['knife', 'knife2', 'flat'],
    hasInnerSpill: 1,
  })
  addMonolithBoxStrokes(solidBuilder, {
    size: [1.74, 11.3, 1.82],
    pos: [1.04, 6.72, 0],
    parentMat: monolithRootMat,
    count: 155,
    seed: seed + 1250,
    palette: monoPalette,
    brush: ['knife', 'knife2', 'flat'],
    hasInnerSpill: -1,
  })

  // 3-Tier stepped ancestral crown
  const crownSpecs = [
    { size: [1.56, 0.82, 1.62], pos: [-0.95, 12.76, 0], count: 28 },
    { size: [1.56, 0.82, 1.62], pos: [0.95, 12.76, 0], count: 28 },
    { size: [1.06, 0.64, 1.34], pos: [-0.68, 13.46, 0], count: 20 },
    { size: [1.06, 0.64, 1.34], pos: [0.68, 13.46, 0], count: 20 },
    { size: [1.48, 0.48, 0.72], pos: [0, 14.02, -0.22], count: 18 },
  ]
  for (let c = 0; c < crownSpecs.length; c++) {
    addMonolithBoxStrokes(solidBuilder, {
      ...crownSpecs[c],
      parentMat: monolithRootMat,
      seed: seed + 1300 + c * 23,
      palette: monoPalette,
      brush: ['knife', 'flat'],
      isCrown: true,
    })
  }

  // Companion stele at lower-left of monolith
  const steleLocalMat = new THREE.Matrix4().compose(
    new THREE.Vector3(-3.38, 2.02, 1.48),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.14, 0.36, 0.16)),
    new THREE.Vector3(1, 1, 1)
  )
  const steleWorldMat = new THREE.Matrix4().multiplyMatrices(monolithRootMat, steleLocalMat)
  addMonolithBoxStrokes(solidBuilder, {
    size: [1.64, 4.35, 0.68],
    pos: [0, 0, 0],
    parentMat: steleWorldMat,
    count: 58,
    seed: seed + 1450,
    palette: monoPalette,
    brush: ['knife', 'flat'],
  })

  // Carved Gold Leaf (body == 3) ancestral runes, spiral volutes & trim along twin monolith slabs
  const frontNorm = new THREE.Vector3(0, 0, 1).applyMatrix3(monolithNormalMat).normalize()
  for (let side = -1; side <= 1; side += 2) {
    const slabCenterX = side * 1.04
    // Vertical rune columns on front face (+Z) of left & right monolith slabs
    for (let row = 0; row < 7; row++) {
      const cy = 2.25 + row * 1.32
      const motif = ANCESTRAL_RUNE_POLYLINES[(row + (side > 0 ? 3 : 0)) % ANCESTRAL_RUNE_POLYLINES.length]
      for (let m = 0; m < motif.length; m++) {
        const poly3 = motif[m].map(([rx, ry]) =>
          new THREE.Vector3(slabCenterX + rx * 0.44, cy + ry * 0.44, 0.96).applyMatrix4(monolithRootMat)
        )
        addGoldRuneSegments(solidBuilder, glowBuilder, poly3, frontNorm, 0.088, (row * 0.11 + (side + 2) * 0.19) % 1)
      }
    }

    // Upper spiral volute scroll on each monolith slab
    const spiralPts = []
    const steps = 16
    for (let s = 0; s <= steps; s++) {
      const f = s / steps
      const ang = f * Math.PI * 3.2 * -side
      const rad = 0.56 * (1.0 - f * 0.78)
      spiralPts.push(
        new THREE.Vector3(slabCenterX + Math.cos(ang) * rad, 11.25 + Math.sin(ang) * rad, 0.97).applyMatrix4(
          monolithRootMat
        )
      )
    }
    addGoldRuneSegments(solidBuilder, glowBuilder, spiralPts, frontNorm, 0.082, side > 0 ? 0.62 : 0.27)

    // Luminous Gold Leaf vertical inner-split edge trim
    const trimPts = [
      new THREE.Vector3(side * 0.24, 1.35, 0.92).applyMatrix4(monolithRootMat),
      new THREE.Vector3(side * 0.24, 12.15, 0.92).applyMatrix4(monolithRootMat),
    ]
    addGoldRuneSegments(solidBuilder, glowBuilder, trimPts, frontNorm, 0.11, side > 0 ? 0.41 : 0.83)
  }

  // Carved Gold Leaf runes on the Companion Stele front face
  const steleFrontNorm = new THREE.Vector3(0, 0, 1).applyMatrix3(new THREE.Matrix3().getNormalMatrix(steleWorldMat)).normalize()
  for (let row = 0; row < 3; row++) {
    const motif = ANCESTRAL_RUNE_POLYLINES[(row * 2 + 1) % ANCESTRAL_RUNE_POLYLINES.length]
    const cy = -1.1 + row * 1.1
    for (let m = 0; m < motif.length; m++) {
      const poly3 = motif[m].map(([rx, ry]) =>
        new THREE.Vector3(rx * 0.42, cy + ry * 0.36, 0.38).applyMatrix4(steleWorldMat)
      )
      addGoldRuneSegments(solidBuilder, glowBuilder, poly3, steleFrontNorm, 0.078, (0.33 + row * 0.21) % 1)
    }
  }

  // --------------------------------------------------------------------------
  // 4. UPWARD VERTICAL CORE LIGHT BEAM & BASE HALO FLARE
  // --------------------------------------------------------------------------
  const beamSteps = 34
  const beamBase = new THREE.Vector3(0, 1.1, 0.08)
  const beamTop = new THREE.Vector3(0, 27.5, 0.08)
  const beamP = new THREE.Vector3()
  const beamDir = new THREE.Vector3(0, 1, 0).applyMatrix3(monolithNormalMat).normalize()

  for (let i = 0; i < beamSteps; i++) {
    const f = (i + 0.5) / beamSteps
    beamP.lerpVectors(beamBase, beamTop, f).applyMatrix4(monolithRootMat)
    const fade = smoothstep(0.0, 0.08, f) * (1.0 - smoothstep(0.65, 1.0, f))
    const segLen = (26.4 / beamSteps) * 1.65
    const sSeed = rng()
    const delay = frontAt(beamP, sSeed, ORIGINS_FRONT_ORIGIN, ORIGINS_FRONT_RADIUS)

    // Hot ivory-gold inner beam filament
    glowBuilder.addStroke({
      pos: [beamP.x, beamP.y, beamP.z],
      dir: [beamDir.x, beamDir.y, beamDir.z],
      normal: [0, 0, 1],
      len: segLen,
      wid: 0.36 + (1.0 - f) * 0.18,
      color: f < 0.45 ? '#fff3cf' : '#ffcf7d',
      emit: 1.55 * fade,
      brush: 'liner',
      facing: STROKE_FACING.RIBBON,
      unlit: true,
      motion: STROKE_MOTION.PULSE,
      body: STROKE_BODY.GOLD_LEAF,
      portalClip: true,
      sway: 0.25,
      delay,
      seed: sSeed,
    })

    // Soft golden volumetric aura sheath
    if (i % 2 === 0) {
      glowBuilder.addStroke({
        pos: [beamP.x, beamP.y, beamP.z],
        dir: [beamDir.x, beamDir.y, beamDir.z],
        normal: [0, 0, 1],
        len: segLen * 1.9,
        wid: 1.85 + f * 1.35,
        color: '#ff9c3b',
        emit: 0.72 * fade,
        brush: 'wash',
        facing: STROKE_FACING.RIBBON,
        unlit: true,
        motion: STROKE_MOTION.SWIRL,
        portalClip: true,
        sway: 0.18,
        delay,
        seed: (sSeed + 0.43) % 1,
      })
    }
  }

  // Radiant concentric Halo rings framing the plinth beam ignition & crown apex
  const baseFlareCenter = new THREE.Vector3(0, 1.85, 0.85).applyMatrix4(monolithRootMat)
  glowBuilder.addHaloRing({
    center: [baseFlareCenter.x, baseFlareCenter.y, baseFlareCenter.z],
    radius: 2.15,
    count: 14,
    color: '#ffd485',
    emit: 1.25,
    brush: 'liner',
    width: 0.26,
    arcFill: 0.58,
    speed: 0.26,
    seed: 0.18,
    portalClip: true,
    body: STROKE_BODY.GOLD_LEAF,
  })
  const crownHaloCenter = new THREE.Vector3(0, 14.3, 0.05).applyMatrix4(monolithRootMat)
  glowBuilder.addHaloRing({
    center: [crownHaloCenter.x, crownHaloCenter.y, crownHaloCenter.z],
    radius: 2.85,
    count: 16,
    color: '#ffae52',
    emit: 0.92,
    brush: 'dryRound',
    width: 0.24,
    arcFill: 0.52,
    speed: -0.22,
    seed: 0.64,
    portalClip: true,
    body: STROKE_BODY.GOLD_LEAF,
  })

  // --------------------------------------------------------------------------
  // 5. 4 INTERSECTING GOLDEN ORBITAL BRUSHSTROKE RIBBONS & FLOATING SPARKS
  // --------------------------------------------------------------------------
  for (let i = 0; i < ORIGINS_ORBIT_CONFIGS.length; i++) {
    const oc = ORIGINS_ORBIT_CONFIGS[i]
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(oc.tiltX, oc.tiltY, oc.tiltZ))
    const pts = []
    const segs = 32
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2
      const v = new THREE.Vector3(Math.cos(a) * oc.rx, Math.sin(a * 2.0) * 0.28, Math.sin(a) * oc.rz)
      v.applyQuaternion(q)
      v.y += oc.cy
      v.z -= 0.4
      pts.push(v)
    }
    const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.5)

    // Crisp Gold Leaf core orbital ribbon
    scatterCurveStrokes(orbitBuilder, curve, {
      count: 72,
      seed: seed + 2100 + i * 37,
      palette: ['#ffae45', '#ffd784', '#fff0c2', '#f29534'],
      brush: 'liner',
      lengthScale: 1.75,
      width: 0.16,
      jitterRadius: 0.05,
      facing: STROKE_FACING.RIBBON,
      emit: 1.35,
      unlit: true,
      motion: STROKE_MOTION.SWIRL,
      body: STROKE_BODY.GOLD_LEAF,
      portalClip: true,
      bendAmp: 0.12,
      sway: 0.36,
    })

    // Painterly dry-brush golden halo ribbon
    scatterCurveStrokes(orbitBuilder, curve, {
      count: 34,
      seed: seed + 2300 + i * 37,
      palette: ['#d97422', '#ffa640', '#ffca6b'],
      brush: 'dryRound',
      lengthScale: 2.1,
      width: 0.42,
      jitterRadius: 0.18,
      facing: STROKE_FACING.RIBBON,
      emit: 0.72,
      unlit: true,
      motion: STROKE_MOTION.SWIRL,
      portalClip: true,
      bendAmp: 0.18,
      sway: 0.28,
    })
  }

  // Floating golden runic sparks & warm/turquoise magic dust motes orbiting the monolith
  for (let i = 0; i < 140; i++) {
    const ang = rng() * Math.PI * 2
    const rad = 2.4 + Math.sqrt(rng()) * 10.6
    const x = Math.cos(ang) * rad
    const y = 1.2 + rng() * 13.0
    const z = Math.sin(ang) * rad
    const isTurq = rng() > 0.82
    const sSeed = rng()
    const delay = frontAt([x, y, z], sSeed, ORIGINS_FRONT_ORIGIN, ORIGINS_FRONT_RADIUS)

    orbitBuilder.addStroke({
      pos: [x, y, z],
      dir: [1, 0, 0],
      normal: [0, 0, 1],
      len: isTurq ? 0.24 + rng() * 0.24 : 0.28 + rng() * 0.36,
      wid: isTurq ? 0.24 + rng() * 0.24 : 0.28 + rng() * 0.36,
      color: isTurq ? '#4ef2e4' : rng() > 0.45 ? '#ffd67a' : '#ff9d42',
      emit: 1.35,
      brush: i % 3 === 0 ? 'dab' : 'dot',
      facing: STROKE_FACING.BILLBOARD,
      unlit: true,
      motion: STROKE_MOTION.SWIRL,
      body: isTurq ? STROKE_BODY.STANDARD : STROKE_BODY.GOLD_LEAF,
      portalClip: true,
      sway: 0.45 + rng() * 0.55,
      delay,
      seed: sSeed,
    })
  }

  // --------------------------------------------------------------------------
  // 6. 8 SUSPENDED VEINED MINERAL FRAGMENTS (Each built as its own Stroke Cloud)
  // --------------------------------------------------------------------------
  const tempFragGeo = createTempFacetedStoneGeometry(1.0, 47, 0.82)
  for (let i = 0; i < ORIGINS_HOVER_FRAGMENTS.length; i++) {
    const hd = ORIGINS_HOVER_FRAGMENTS[i]
    const fb = fragBuilders[i]
    const scaleMat = new THREE.Matrix4().makeScale(hd.scale[0], hd.scale[1], hd.scale[2])
    scatterSurfaceStrokes(fb, tempFragGeo, {
      count: 26,
      seed: seed + 3000 + i * 41,
      palette: ['#1d1c24', '#2d2830', '#44362e'],
      brush: ['knife', 'knife2'],
      lengthRange: [0.55, 1.15],
      widthRatio: 0.52,
      facing: STROKE_FACING.SURFACE,
      flowMode: 'contour',
      passes: { under: false, top: false },
      transform: scaleMat,
      origin: [0, 0, 0],
      frontRadius: 4.0,
      portalClip: true,
      colorFn: (p, n, r) => (r() < 0.22 ? '#f5b84c' : r() > 0.5 ? '#292630' : '#40342e'),
    })
    // Molten Gold Leaf mineral veins wrapping each floating fragment
    for (let v = 0; v < 6; v++) {
      const va = (v / 6) * Math.PI * 2 + i * 0.7
      const vy = (rng() - 0.5) * 0.75 * hd.scale[1]
      const vx = Math.cos(va) * 0.72 * hd.scale[0]
      const vz = Math.sin(va) * 0.72 * hd.scale[2]
      fb.addStroke({
        pos: [vx, vy, vz],
        dir: [-Math.sin(va), 0.55, Math.cos(va)],
        normal: [Math.cos(va), 0.15, Math.sin(va)],
        len: 0.65 + rng() * 0.45,
        wid: 0.11,
        color: '#ffc65c',
        emit: 1.25,
        brush: 'liner',
        facing: STROKE_FACING.SURFACE,
        body: STROKE_BODY.GOLD_LEAF,
        portalClip: true,
        lift: 0.08,
        delay: 0.35 + i * 0.05,
        seed: rng(),
      })
    }
  }
  tempFragGeo.dispose()

  // --------------------------------------------------------------------------
  // 7. 4 ANIMATED CASCADING WATERFALLS & VOID VAPOR MIST PLUMES
  // --------------------------------------------------------------------------
  for (let w = 0; w < ORIGINS_WATERFALLS.length; w++) {
    const wf = ORIGINS_WATERFALLS[w]
    const cosA = Math.cos(wf.ang)
    const sinA = Math.sin(wf.ang)
    const tanX = -sinA
    const tanZ = cosA
    const rimMul = sampleOriginsRimScale(wf.ang, ORIGINS_CLIFF_SEED)
    const rimR = ORIGINS_ISLAND_R * rimMul * 0.97
    const edgeX = cosA * rimR
    const edgeZ = sinA * rimR
    const startY = sampleOriginsHeight(edgeX, edgeZ, 0.96) - 0.16

    // Multiple parallel falling water ribbons per waterfall
    const lanes = 5
    for (let lane = 0; lane < lanes; lane++) {
      const uAcross = (lane + 0.5) / lanes - 0.5
      const pts = []
      const steps = 12
      for (let s = 0; s <= steps; s++) {
        const v = s / steps
        let radialDist
        let y
        let curW
        if (v <= 0.22) {
          const f = v / 0.22
          radialDist = rimR - 3.4 + f * 3.55
          y = startY + (1.0 - f) * 0.26 - f * f * 0.22
          curW = wf.width * (0.48 + f * 0.52)
        } else {
          const f = (v - 0.22) / 0.78
          radialDist = rimR + 0.15 + Math.pow(f, 0.56) * 2.15
          y = startY - 0.22 - Math.pow(f, 1.38) * wf.drop
          curW = wf.width * (1.0 + f * 0.42)
        }
        const across = uAcross * curW
        pts.push(new THREE.Vector3(cosA * radialDist + tanX * across, y, sinA * radialDist + tanZ * across))
      }

      const fallCurve = new THREE.CatmullRomCurve3(pts)
      scatterCurveStrokes(waterBuilder, fallCurve, {
        count: 18,
        seed: seed + 4100 + w * 97 + lane * 13,
        palette: ['#8eb8c8', '#c8e4ec', '#f2e8d4', '#a8d0dc'],
        brush: lane % 2 === 0 ? 'flat2' : 'dryFlat',
        lengthScale: 1.95,
        width: (wf.width / lanes) * 1.45,
        jitterRadius: 0.14,
        facing: STROKE_FACING.RIBBON,
        emit: 0.28,
        unlit: false,
        motion: STROKE_MOTION.PULSE,
        body: STROKE_BODY.WATER,
        portalClip: true,
        bendAmp: 0.14,
        sway: wf.speed * 1.4,
      })
    }

    // Bright frothy painted crest foam right at the cliff lip
    for (let f = 0; f < 10; f++) {
      const across = (rng() - 0.5) * wf.width * 1.15
      const fx = cosA * (rimR + 0.22) + tanX * across
      const fy = startY - 0.1 + (rng() - 0.5) * 0.35
      const fz = sinA * (rimR + 0.22) + tanZ * across
      const sSeed = rng()
      waterBuilder.addStroke({
        pos: [fx, fy, fz],
        dir: [cosA, -0.35, sinA],
        normal: [cosA, 0.8, sinA],
        len: 0.65 + rng() * 0.65,
        wid: 0.42 + rng() * 0.45,
        color: '#f7efe0',
        emit: 0.48,
        brush: f % 2 === 0 ? 'splat' : 'dab',
        facing: STROKE_FACING.BILLBOARD,
        motion: STROKE_MOTION.PULSE,
        body: STROKE_BODY.WATER,
        portalClip: true,
        sway: 0.75,
        delay: frontAt([fx, fy, fz], sSeed, ORIGINS_FRONT_ORIGIN, ORIGINS_FRONT_RADIUS),
        seed: sSeed,
      })
    }

    // Billowing painted void vapor mist washes around the waterfall base
    for (let m = 0; m < 16; m++) {
      const tier = m / 16
      const rad = rimR + 1.2 + tier * 1.4 + (rng() - 0.5) * 1.8
      const mx = cosA * rad + tanX * (rng() - 0.5) * (wf.width * 2.4)
      const my = startY - wf.drop * (0.45 + tier * 0.55) + (rng() - 0.5) * 1.6
      const mz = sinA * rad + tanZ * (rng() - 0.5) * (wf.width * 2.4)
      const sSeed = rng()
      waterBuilder.addStroke({
        pos: [mx, my, mz],
        dir: [tanX, 0.2, tanZ],
        normal: [0, 0, 1],
        len: 2.8 + rng() * 3.2,
        wid: 1.9 + rng() * 2.4,
        color: m % 3 === 0 ? '#cbb18d' : '#7f96a6',
        emit: 0.16,
        brush: m % 2 === 0 ? 'wash' : 'fan',
        facing: STROKE_FACING.BILLBOARD,
        motion: STROKE_MOTION.SWIRL,
        body: STROKE_BODY.WATER,
        portalClip: true,
        sway: 0.22 + rng() * 0.25,
        delay: frontAt([mx, my, mz], sSeed, ORIGINS_FRONT_ORIGIN, ORIGINS_FRONT_RADIUS),
        seed: sSeed,
      })
    }
  }

  // --------------------------------------------------------------------------
  // 8. HANGING ORGANIC ROOTS & VINES OFF THE OUTER RIM
  // --------------------------------------------------------------------------
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2 + (rng() - 0.5) * 0.18
    const rimMul = sampleOriginsRimScale(ang, ORIGINS_CLIFF_SEED)
    const rad = ORIGINS_ISLAND_R * rimMul * (0.86 + rng() * 0.14)
    const sx = Math.cos(ang) * rad
    const sz = Math.sin(ang) * rad
    const sy = sampleOriginsHeight(sx, sz, 0.95) - 0.55 - rng() * 0.65
    const len = 2.8 + rng() * 4.4
    const pts = []
    let cx = sx
    let cy = sy
    let cz = sz
    for (let s = 0; s <= 4; s++) {
      const f = s / 4
      cx += Math.cos(ang + (rng() - 0.5) * 1.3) * 0.34 * (1.0 - f * 0.35)
      cz += Math.sin(ang + (rng() - 0.5) * 1.3) * 0.34 * (1.0 - f * 0.35)
      cy = sy - f * len
      pts.push(new THREE.Vector3(cx, cy, cz))
    }
    const rootCurve = new THREE.CatmullRomCurve3(pts)
    scatterCurveStrokes(solidBuilder, rootCurve, {
      count: 11,
      seed: seed + 5100 + i * 19,
      palette: ['#261d14', '#382a1c', '#4a3520', '#211811'],
      brush: i % 2 === 0 ? 'liner' : 'blade',
      lengthScale: 1.55,
      width: 0.14 + rng() * 0.08,
      jitterRadius: 0.04,
      facing: STROKE_FACING.RIBBON,
      emit: 0,
      unlit: false,
      motion: STROKE_MOTION.WIND,
      body: STROKE_BODY.FOLIAGE,
      portalClip: true,
      bendAmp: 0.18,
      sway: 0.42 + rng() * 0.35,
    })
  }

  // --------------------------------------------------------------------------
  // 9. BIOLUMINESCENT FLORA & UNDERSIDE TURQUOISE CRYSTAL POCKETS
  // --------------------------------------------------------------------------
  // 140 Turquoise & warm-gold bioluminescent wildflowers across the terrace
  for (let i = 0; i < 140; i++) {
    const ang = rng() * Math.PI * 2
    const rimMul = sampleOriginsRimScale(ang, ORIGINS_CLIFF_SEED)
    const maxR = ORIGINS_ISLAND_R * rimMul * 0.88
    const rad = 3.5 + Math.pow(rng(), 0.72) * (maxR - 3.5)
    const x = Math.cos(ang) * rad
    const z = Math.sin(ang) * rad
    const baseY = sampleOriginsHeight(x, z, rad / (ORIGINS_ISLAND_R * rimMul))
    const isGold = rad < maxR * 0.58 ? rng() < 0.65 : rng() < 0.34
    const stemH = 0.42 + rng() * 0.42
    const sSeed = rng()
    const delay = frontAt([x, baseY + stemH, z], sSeed, ORIGINS_FRONT_ORIGIN, ORIGINS_FRONT_RADIUS)

    // Slender stem blade
    solidBuilder.addStroke({
      pos: [x, baseY + stemH * 0.5, z],
      dir: [(rng() - 0.5) * 0.25, 1.0, (rng() - 0.5) * 0.25],
      normal: [0, 0, 1],
      len: stemH,
      wid: 0.08,
      color: '#23522b',
      brush: 'blade',
      facing: STROKE_FACING.RIBBON,
      motion: STROKE_MOTION.WIND,
      body: STROKE_BODY.FOLIAGE,
      portalClip: true,
      sway: 0.45,
      delay,
      seed: sSeed,
    })

    // Bioluminescent blossom dab
    const bloomCol = isGold
      ? rng() > 0.45
        ? '#ffd468'
        : '#ffaa3e'
      : rng() > 0.45
        ? '#3cece0'
        : '#7cf7ee'
    solidBuilder.addStroke({
      pos: [x, baseY + stemH + 0.08, z],
      dir: [1, 0, 0],
      normal: [0, 1, 0],
      len: 0.32 + rng() * 0.26,
      wid: 0.32 + rng() * 0.26,
      color: bloomCol,
      emit: 1.05,
      brush: i % 3 === 0 ? 'splat' : 'dab',
      facing: STROKE_FACING.BILLBOARD,
      motion: STROKE_MOTION.WIND,
      body: isGold ? STROKE_BODY.GOLD_LEAF : STROKE_BODY.FOLIAGE,
      pop: true,
      portalClip: true,
      sway: 0.5,
      delay: Math.min(0.96, delay + 0.04),
      seed: (sSeed + 0.29) % 1,
    })
  }

  // 6 Underside turquoise bioluminescent crystal pockets nestled beneath cliff overhangs
  const crystalPockets = [
    [-5.6, -2.15, 8.9],
    [-6.4, -2.55, 8.1],
    [6.6, -2.35, 8.0],
    [2.8, -4.15, 5.5],
    [-2.4, -3.9, 6.4],
    [9.4, -1.9, 4.2],
  ]
  for (let p = 0; p < crystalPockets.length; p++) {
    const pc = crystalPockets[p]
    for (let c = 0; c < 14; c++) {
      const ox = pc[0] + (rng() - 0.5) * 1.8
      const oy = pc[1] + (rng() - 0.5) * 0.9
      const oz = pc[2] + (rng() - 0.5) * 1.6
      const sSeed = rng()
      const delay = frontAt([ox, oy, oz], sSeed, ORIGINS_FRONT_ORIGIN, ORIGINS_FRONT_RADIUS)
      solidBuilder.addStroke({
        pos: [ox, oy, oz],
        dir: [(rng() - 0.5) * 0.7, -0.85 - rng() * 0.4, (rng() - 0.5) * 0.7],
        normal: [ox, -0.4, oz],
        len: 0.58 + rng() * 0.68,
        wid: 0.18 + rng() * 0.14,
        color: c % 2 === 0 ? '#32e0d4' : '#7efbf2',
        emit: 1.18,
        brush: 'knife',
        facing: STROKE_FACING.RIBBON,
        portalClip: true,
        delay,
        seed: sSeed,
      })
    }
  }

  const solid = solidBuilder.toArrays()
  const water = waterBuilder.toArrays()
  const glow = glowBuilder.toArrays()
  const orbit = orbitBuilder.toArrays()
  const fragments = fragBuilders.map((b) => b.toArrays())

  return {
    solidBuilder,
    waterBuilder,
    glowBuilder,
    orbitBuilder,
    fragBuilders,
    counts: {
      solid: solid.count,
      water: water.count,
      glow: glow.count,
      orbit: orbit.count,
      fragments: fragments.reduce((acc, f) => acc + f.count, 0),
      total:
        solid.count +
        water.count +
        glow.count +
        orbit.count +
        fragments.reduce((acc, f) => acc + f.count, 0),
    },
    arrays: { solid, water, glow, orbit, fragments },
    meta: {
      origin: ORIGINS_FRONT_ORIGIN,
      frontRadius: ORIGINS_FRONT_RADIUS,
      islandRadius: ORIGINS_ISLAND_R,
      knifeBrushIndex: BRUSH_INDEX.knife,
    },
  }
}

export function buildOriginsStrokeGeometries(seed = 41093) {
  const data = buildOriginsStrokeData(seed)
  return {
    solidGeo: data.solidBuilder.buildGeometry(),
    waterGeo: data.waterBuilder.buildGeometry(),
    glowGeo: data.glowBuilder.buildGeometry(),
    orbitGeo: data.orbitBuilder.buildGeometry(),
    fragmentGeos: data.fragBuilders.map((b) => b.buildGeometry()),
    counts: data.counts,
  }
}
