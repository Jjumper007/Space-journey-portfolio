import * as THREE from 'three'
import { frontAt } from '../paintStyleStore.js'
import {
  STROKE_BODY,
  STROKE_FACING,
  STROKE_MOTION,
  StrokeBuilder,
} from '../strokeCloud.js'
import {
  createSeededRng,
  scatterRingStrokes,
  scatterSurfaceStrokes,
} from '../strokeScatter.js'

export const PYTHON_AI_ISLAND_RADIUS = 9.6
export const PYTHON_AI_POOL_RADIUS = 5.35
export const PYTHON_AI_DIORAMA_OFFSET_Y = -3.55

export const PYTHON_AI_PEDESTALS = Object.freeze(
  [-2.55, -1.9, -1.2, 0.55, 1.25, 1.95].map((ang, i) => {
    const dist = 6.55 + (i % 2) * 0.65
    return Object.freeze({
      ang,
      dist,
      pos: Object.freeze([Math.cos(ang) * dist, 0.48 + (i % 2) * 0.24, Math.sin(ang) * dist]),
      rotY: -ang,
      radius: 0.78 + (i % 3) * 0.14,
      height: 0.55 + (i % 2) * 0.45,
    })
  })
)

export const PYTHON_AI_STELES = Object.freeze([
  Object.freeze({ ang: 0.9, dist: 7.6, height: 5.2 }),
  Object.freeze({ ang: 0.32, dist: 8.1, height: 6.4 }),
  Object.freeze({ ang: -0.28, dist: 7.7, height: 5.0 }),
])

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function hash3(x, y, z) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123
  return s - Math.floor(s)
}

function noise3(x, y, z) {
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

function fbm3(x, y, z, octaves = 3) {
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

function ridged3(x, y, z, octaves = 2) {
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

export function samplePythonAiRimScale(ang, seed = 63) {
  const c = Math.cos(ang)
  const s = Math.sin(ang)
  const lobe1 = Math.sin(ang * 3.0 + seed * 0.7) * 0.11
  const lobe2 = Math.cos(ang * 5.0 - seed * 1.1) * 0.065
  const crag = (fbm3(c * 2.1 + seed * 0.6, 0.35, s * 2.1 - seed * 0.4, 3) - 0.48) * 0.28
  return 0.92 + lobe1 + lobe2 + crag
}

export function samplePythonAiTerraceHeight(x, z, radius = PYTHON_AI_ISLAND_RADIUS) {
  const r = Math.hypot(x, z)
  const rNorm = Math.min(1, r / Math.max(0.001, radius))
  const rimLip = smoothstep(5.0, 6.4, r) * 0.42
  const outerFall = 1.0 - smoothstep(0.84, 1.0, rNorm)
  const subtleWave =
    (fbm3(x * 0.28 + 1.5, 0.2, z * 0.28 - 1.1, 3) - 0.5) * 0.22 * smoothstep(5.4, 7.2, r)
  return (rimLip + subtleWave) * outerFall
}

function createTerraceTemplateGeometry(radius = PYTHON_AI_ISLAND_RADIUS, bottomDepth = 4.5, cliffSeed = 63) {
  const topRings = 20
  const cliffRings = 12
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
      const rimMul = samplePythonAiRimScale(ang, cliffSeed)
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
          smoothstep(0.86, 1.0, tRing) * (0.48 + ridged3(cosA * 4.2 + cliffSeed, 0.6, sinA * 4.2, 2) * 0.5)
        y = samplePythonAiTerraceHeight(x, z, radius) - rimDrop
      } else {
        const profileR = Math.pow(Math.max(0.0, 1.0 - tRing), 0.58)
        const rockCrag =
          (ridged3(cosA * 3.4 + cliffSeed, tRing * 3.8, sinA * 3.4 - cliffSeed, 2) - 0.45) *
          radius *
          0.26 *
          Math.sin(tRing * Math.PI)
        const rad = Math.max(0.001, profileR * radius * rimMul + rockCrag)
        x = cosA * rad
        z = sinA * rad
        const edgeDrop = 0.48 + ridged3(cosA * 4.2 + cliffSeed, 0.6, sinA * 4.2, 2) * 0.5
        const rimEdgeY =
          samplePythonAiTerraceHeight(cosA * radius * rimMul, sinA * radius * rimMul, radius) - edgeDrop
        const drop = Math.pow(Math.max(0.0, tRing), 1.08) * bottomDepth
        const undersideNoise = (fbm3(x * 0.28 + cliffSeed, tRing * 2.8, z * 0.28, 3) - 0.5) * 1.35 * tRing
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

/**
 * Pure deterministic Stroke Cloud generator for the Python & AI Sanctuary:
 * - Stone terrace & carved cliff underside + ceramic pool coping + stepped pedestals & steles (opaque)
 * - Reflective concentric ripple pool surface (water)
 * - Animated concentric water reflections, glints, and stele light strips (additive)
 * - Concentric reaction ripple ring strokes (reactWave)
 */
export function buildPythonAiStrokeClouds({ seed = 6301, portalClip = true } = {}) {
  const rng = createSeededRng(seed)
  const solidBuilder = new StrokeBuilder(3400)
  const waterBuilder = new StrokeBuilder(900)
  const glintBuilder = new StrokeBuilder(720)
  const reactWaveBuilder = new StrokeBuilder(120)

  const origin = [0, 0.2, 0]
  const frontRadius = 14.5

  // 1. Floating stone sanctuary terrace & sculpted underside cliffs (pure Stroke Cloud, zero PBR mesh)
  const terraceGeo = createTerraceTemplateGeometry(PYTHON_AI_ISLAND_RADIUS, 4.5, 63)
  scatterSurfaceStrokes(solidBuilder, terraceGeo, {
    count: 1180,
    seed: seed + 17,
    brush: ['knife', 'knife2', 'flat', 'dryFlat'],
    underBrush: 'flat',
    topBrush: 'dab',
    lengthRange: [0.85, 1.95],
    widthRatio: 0.48,
    facing: STROKE_FACING.SURFACE,
    flowMode: 'contour',
    passes: { under: true, top: true, underScale: 1.72, topScale: 0.54 },
    origin,
    frontRadius,
    portalClip,
    lift: 0.03,
    bendRange: [-0.14, 0.14],
    aoRange: [0.68, 1.12],
    colorFn: (p, n, r) => {
      const rad = Math.hypot(p.x, p.z)
      if (p.y < -0.55) {
        // Deep slate-indigo mineral cliff underside with subtle warm-cool cleavage facets
        if (r() < 0.25) return '#1c2436'
        return r() > 0.45 ? '#263147' : '#313d56'
      }
      if (rad < 5.1) {
        // Dark submerged pool basin floor beneath translucent water strokes
        return r() > 0.5 ? '#101c2d' : '#16273d'
      }
      if (rad >= 5.15 && rad <= 5.95 && n.y > 0.55) {
        // Warm bone-ceramic sanctuary rim framing the mirror pool
        return r() > 0.4 ? '#dfd8cc' : '#cbc4b8'
      }
      // Matte slate-cerulean terrace flagstones with sunlit mineral specks
      if (n.y > 0.65 && r() < 0.22) return '#4d5c78'
      return r() > 0.5 ? '#2e384c' : '#3b4760'
    },
  })
  terraceGeo.dispose()

  // 2. Crisp bone-ceramic stone coping ring around the reflective pool (r = 5.25..5.75, y = 0.26)
  scatterRingStrokes(solidBuilder, {
    center: [0, 0.26, 0],
    innerRadius: 5.22,
    outerRadius: 5.82,
    count: 150,
    seed: seed + 41,
    palette: ['#eae3d6', '#d8d0c3', '#c8c0b4', '#f2ece1'],
    brush: ['knife', 'flat'],
    lengthRange: [0.75, 1.35],
    widthRange: [0.24, 0.42],
    tilt: [Math.PI / 2, 0, 0],
    thickness: 0.08,
    emit: 0.04,
    unlit: false,
    nofog: false,
    portalClip,
    facing: STROKE_FACING.SURFACE,
    motion: STROKE_MOTION.NONE,
  })

  // 3. Six stepped stone & ceramic pedestals framing the Companion Robot
  const mat4 = new THREE.Matrix4()
  const quat = new THREE.Quaternion()
  const posV = new THREE.Vector3()
  const sclV = new THREE.Vector3(1, 1, 1)
  const euler = new THREE.Euler()

  for (let idx = 0; idx < PYTHON_AI_PEDESTALS.length; idx++) {
    const cfg = PYTHON_AI_PEDESTALS[idx]
    // Slate base drum
    const baseGeo = new THREE.CylinderGeometry(cfg.radius, cfg.radius * 1.12, cfg.height, 20)
    posV.set(cfg.pos[0], cfg.pos[1], cfg.pos[2])
    euler.set(0, cfg.rotY, 0)
    quat.setFromEuler(euler)
    mat4.compose(posV, quat, sclV)
    scatterSurfaceStrokes(solidBuilder, baseGeo, {
      count: 42,
      seed: seed + 100 + idx * 19,
      palette: ['#2c3548', '#384359', '#485570'],
      brush: ['knife', 'flat'],
      lengthRange: [0.42, 0.82],
      widthRatio: 0.44,
      facing: STROKE_FACING.SURFACE,
      flowMode: 'contour',
      passes: { under: true, top: false, underScale: 1.55 },
      transform: mat4,
      origin,
      frontRadius,
      portalClip,
      lift: 0.025,
    })
    baseGeo.dispose()

    // Warm bone-ceramic top cap plinth
    const capGeo = new THREE.CylinderGeometry(cfg.radius * 0.86, cfg.radius * 0.92, 0.24, 20)
    posV.set(cfg.pos[0], cfg.pos[1] + cfg.height * 0.5 + 0.11, cfg.pos[2])
    mat4.compose(posV, quat, sclV)
    scatterSurfaceStrokes(solidBuilder, capGeo, {
      count: 34,
      seed: seed + 220 + idx * 23,
      palette: ['#e9e3d8', '#ddd6ca', '#f4efe6', '#c6d9e8'],
      brush: ['flat', 'dab'],
      lengthRange: [0.34, 0.66],
      widthRatio: 0.46,
      facing: STROKE_FACING.SURFACE,
      flowMode: 'contour',
      passes: { under: true, top: true, underScale: 1.48, topScale: 0.52 },
      transform: mat4,
      origin,
      frontRadius,
      portalClip,
      lift: 0.025,
    })
    capGeo.dispose()
  }

  // 4. Three monolithic stepped sanctuary steles with luminous cyan/Gold-Leaf vertical inlays
  for (let idx = 0; idx < PYTHON_AI_STELES.length; idx++) {
    const sc = PYTHON_AI_STELES[idx]
    const sx = Math.cos(sc.ang) * sc.dist
    const sz = Math.sin(sc.ang) * sc.dist
    const rotY = -sc.ang + Math.PI * 0.5

    const steleGeo = new THREE.BoxGeometry(0.96, sc.height, 0.48, 2, 6, 1)
    posV.set(sx, sc.height * 0.5, sz)
    euler.set(0, rotY, 0)
    quat.setFromEuler(euler)
    mat4.compose(posV, quat, sclV)
    scatterSurfaceStrokes(solidBuilder, steleGeo, {
      count: 72,
      seed: seed + 340 + idx * 31,
      palette: ['#2e384d', '#3a465e', '#4b5a78', '#232b3d'],
      brush: ['knife', 'knife2', 'flat'],
      lengthRange: [0.58, 1.25],
      widthRatio: 0.42,
      facing: STROKE_FACING.SURFACE,
      flowMode: 'up',
      passes: { under: true, top: false, underScale: 1.6 },
      transform: mat4,
      origin,
      frontRadius,
      portalClip,
      lift: 0.03,
    })
    steleGeo.dispose()

    // Ceramic crown cap
    const crownGeo = new THREE.BoxGeometry(1.02, 0.24, 0.54)
    posV.set(sx, sc.height + 0.12, sz)
    mat4.compose(posV, quat, sclV)
    scatterSurfaceStrokes(solidBuilder, crownGeo, {
      count: 24,
      seed: seed + 420 + idx * 29,
      palette: ['#ebe5da', '#dcd5c9', '#f6f1e8'],
      brush: ['knife', 'flat'],
      lengthRange: [0.35, 0.65],
      widthRatio: 0.46,
      facing: STROKE_FACING.SURFACE,
      flowMode: 'contour',
      passes: { under: false, top: true, topScale: 0.55 },
      transform: mat4,
      origin,
      frontRadius,
      portalClip,
      lift: 0.025,
    })
    crownGeo.dispose()

    // Luminous vertical cyan-ivory channel inlaid along the inward-facing stele spine
    const frontNorm = new THREE.Vector3(0, 0, 1).applyQuaternion(quat).normalize()
    const stripSteps = 14
    const stripHeight = sc.height * 0.76
    const segLen = (stripHeight / stripSteps) * 1.45
    for (let k = 0; k < stripSteps; k++) {
      const u = (k + 0.5) / stripSteps
      const ly = sc.height * 0.14 + u * stripHeight
      const px = sx + frontNorm.x * 0.28
      const pz = sz + frontNorm.z * 0.28
      const d = frontAt([px, ly, pz], rng(), origin, frontRadius)

      // Solid Gold-Leaf / cyan enamel core stroke
      solidBuilder.addStroke({
        pos: [px, ly, pz],
        dir: [0, 1, 0],
        normal: [frontNorm.x, frontNorm.y, frontNorm.z],
        len: segLen,
        wid: 0.11,
        color: u > 0.72 ? '#e6f7ff' : '#5ab8e8',
        emit: 1.15,
        brush: 'liner',
        facing: STROKE_FACING.SURFACE,
        unlit: true,
        body: STROKE_BODY.GOLD_LEAF,
        portalClip,
        lift: 0.04,
        delay: d,
        seed: rng(),
      })

      // Soft additive luminous aura stroke
      glintBuilder.addStroke({
        pos: [px + frontNorm.x * 0.05, ly, pz + frontNorm.z * 0.05],
        dir: [0, 1, 0],
        normal: [frontNorm.x, frontNorm.y, frontNorm.z],
        len: segLen * 1.3,
        wid: 0.34,
        color: u > 0.6 ? '#bfeaff' : '#5ab8e8',
        emit: 1.25,
        brush: 'round',
        facing: STROKE_FACING.RIBBON,
        unlit: true,
        motion: STROKE_MOTION.SWIRL,
        portalClip,
        sway: 0.22,
        delay: d,
        seed: rng(),
      })
    }
  }

  // 5. Concentric Reflective Ripple Pool (pure Stroke Cloud water surface: r <= 5.35, y = 0.16)
  // Deep indigo-cerulean watercolour/oil mirror strokes arranged in concentric circular rings
  const poolRings = 11
  for (let rIdx = 0; rIdx < poolRings; rIdx++) {
    const rFrac = (rIdx + 0.5) / poolRings
    const ringR = 0.45 + rFrac * (PYTHON_AI_POOL_RADIUS - 0.6)
    const strokesInRing = Math.max(10, Math.round(ringR * 8.5))
    const arcLen = ((Math.PI * 2 * ringR) / strokesInRing) * 1.42

    for (let j = 0; j < strokesInRing; j++) {
      const ang = (j / strokesInRing) * Math.PI * 2 + (rng() - 0.5) * 0.18
      const jitterR = ringR + (rng() - 0.5) * 0.26
      const px = Math.cos(ang) * jitterR
      const pz = Math.sin(ang) * jitterR
      const tx = -Math.sin(ang)
      const tz = Math.cos(ang)

      const isOuter = rFrac > 0.72
      const col =
        rFrac < 0.28
          ? rng() > 0.45
            ? '#22597d'
            : '#337ca3'
          : isOuter
            ? rng() > 0.5
              ? '#112238'
              : '#19314d'
            : rng() > 0.5
              ? '#183754'
              : '#224a6e'

      const delay = frontAt([px, 0.16, pz], rng(), origin, frontRadius)
      waterBuilder.addStroke({
        pos: [px, 0.15 + (rng() - 0.5) * 0.03, pz],
        dir: [tx, 0, tz],
        normal: [0, 1, 0],
        len: arcLen * (0.85 + rng() * 0.35),
        wid: 0.48 + rng() * 0.34,
        color: col,
        emit: rFrac < 0.35 ? 0.22 : 0.08,
        brush: j % 3 === 0 ? 'wash' : j % 2 === 0 ? 'flat' : 'round',
        facing: STROKE_FACING.SURFACE,
        body: STROKE_BODY.WATER,
        motion: STROKE_MOTION.SWIRL,
        portalClip,
        bend: 0.16 + rng() * 0.14,
        lift: 0.02,
        sway: 0.28 + (1 - rFrac) * 0.32,
        delay,
        ao: 0.92 + (1 - rFrac) * 0.18,
        seed: rng(),
      })
    }
  }

  // 6. Animated Luminous Concentric Water Ripples & Shimmering Sky/Robot Reflections (additive Stroke Cloud)
  const rippleRadii = [0.95, 1.72, 2.55, 3.45, 4.35, 4.98]
  for (let rIdx = 0; rIdx < rippleRadii.length; rIdx++) {
    const rad = rippleRadii[rIdx]
    const segCount = Math.max(12, Math.round(rad * 6.5))
    const dashLen = ((Math.PI * 2 * rad) / segCount) * 0.72
    const isInner = rIdx < 2

    for (let j = 0; j < segCount; j++) {
      const ang = (j / segCount) * Math.PI * 2 + rIdx * 0.37 + (rng() - 0.5) * 0.14
      const px = Math.cos(ang) * rad
      const pz = Math.sin(ang) * rad
      const tx = -Math.sin(ang)
      const tz = Math.cos(ang)
      const delay = frontAt([px, 0.2, pz], rng(), origin, frontRadius)

      glintBuilder.addStroke({
        pos: [px, 0.21 + rIdx * 0.004, pz],
        dir: [tx, 0, tz],
        normal: [0, 1, 0],
        len: dashLen * (0.8 + rng() * 0.36),
        wid: isInner ? 0.14 + rng() * 0.08 : 0.09 + rng() * 0.07,
        color: isInner ? '#dff4ff' : rng() > 0.32 ? '#6cc7f2' : '#f5e6d3',
        emit: isInner ? 1.05 : 0.72,
        brush: j % 2 === 0 ? 'liner' : 'dryRound',
        facing: STROKE_FACING.SURFACE,
        unlit: true,
        body: STROKE_BODY.WATER,
        motion: STROKE_MOTION.SWIRL,
        portalClip,
        bend: 0.14,
        lift: 0.03,
        sway: (rIdx % 2 === 0 ? 1 : -1) * (0.35 + rng() * 0.25),
        delay,
        seed: rng(),
      })
    }
  }

  // Painted water specular reflection glints & ivory-cyan light dabs floating on the mirror pool
  for (let i = 0; i < 84; i++) {
    const r = Math.sqrt(rng()) * (PYTHON_AI_POOL_RADIUS - 0.45)
    const ang = rng() * Math.PI * 2
    const px = Math.cos(ang) * r
    const pz = Math.sin(ang) * r
    const isCenterGlow = r < 2.1
    const delay = frontAt([px, 0.22, pz], rng(), origin, frontRadius)

    glintBuilder.addStroke({
      pos: [px, 0.23, pz],
      dir: [-Math.sin(ang), 0, Math.cos(ang)],
      normal: [0, 1, 0],
      len: isCenterGlow ? 0.45 + rng() * 0.55 : 0.26 + rng() * 0.42,
      wid: isCenterGlow ? 0.16 + rng() * 0.14 : 0.09 + rng() * 0.09,
      color: isCenterGlow ? (rng() > 0.4 ? '#fff3df' : '#9ee0ff') : rng() > 0.5 ? '#7ed0f7' : '#f5e6d3',
      emit: isCenterGlow ? 1.15 : 0.85,
      brush: i % 3 === 0 ? 'dab' : i % 2 === 0 ? 'dot' : 'liner',
      facing: STROKE_FACING.SURFACE,
      unlit: true,
      body: i % 4 === 0 ? STROKE_BODY.GOLD_LEAF : STROKE_BODY.WATER,
      motion: STROKE_MOTION.SWIRL,
      portalClip,
      sway: 0.45 + rng() * 0.45,
      delay,
      seed: rng(),
    })
  }

  // 7. Expanding Q&A Reaction Ripple Ring on the Mirror Pool (unit radius 1.0, scaled in useFrame)
  const reactSegs = 44
  for (let i = 0; i < reactSegs; i++) {
    const ang = (i / reactSegs) * Math.PI * 2
    const px = Math.cos(ang)
    const pz = Math.sin(ang)
    reactWaveBuilder.addStroke({
      pos: [px, 0.25, pz],
      dir: [-Math.sin(ang), 0, Math.cos(ang)],
      normal: [0, 1, 0],
      len: ((Math.PI * 2) / reactSegs) * 1.35,
      wid: 0.16,
      color: i % 2 === 0 ? '#f7eedc' : '#8ce0ff',
      emit: 1.45,
      brush: i % 3 === 0 ? 'round' : 'liner',
      facing: STROKE_FACING.SURFACE,
      unlit: true,
      body: STROKE_BODY.WATER,
      portalClip,
      bend: 0.1,
      delay: 0.02,
      seed: (i * 0.173) % 1,
    })
  }

  const solidGeo = solidBuilder.buildGeometry()
  const waterGeo = waterBuilder.buildGeometry()
  const glintGeo = glintBuilder.buildGeometry()
  const reactWaveGeo = reactWaveBuilder.buildGeometry()

  return {
    solidGeo,
    waterGeo,
    glintGeo,
    reactWaveGeo,
    counts: {
      solid: solidBuilder.count,
      water: waterBuilder.count,
      glint: glintBuilder.count,
      reactWave: reactWaveBuilder.count,
      total: solidBuilder.count + waterBuilder.count + glintBuilder.count + reactWaveBuilder.count,
    },
  }
}
