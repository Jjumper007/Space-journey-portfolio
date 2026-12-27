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
  scatterCurveStrokes,
  scatterSurfaceStrokes,
} from '../strokeScatter.js'

export const WILDFIRE_ISLAND_R = 19.2
export const DATA_SCIENCE_DIORAMA_OFFSET_Y = -2.4
export const MINOR_CONTOUR_INTERVAL = 0.52
export const MAJOR_CONTOUR_INTERVAL = 2.08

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

function ridged3(x, y, z, octaves = 3) {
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

export function sampleWildfireRimScale(ang, seed = 91) {
  const c = Math.cos(ang)
  const s = Math.sin(ang)
  const lobe1 = Math.sin(ang * 3.0 + seed * 0.7) * 0.11
  const lobe2 = Math.cos(ang * 5.0 - seed * 1.1) * 0.065
  const crag = (fbm3(c * 2.1 + seed * 0.6, 0.35, s * 2.1 - seed * 0.4, 3) - 0.48) * 0.28
  return 0.92 + lobe1 + lobe2 + crag
}

/**
 * C-infinity smooth asymmetric alpine massif macro heightfield (West Summit ~6.7u, East Shoulder ~4.1u).
 * Used for clean dual-weight topographic contour extraction.
 */
export function sampleSmoothWildfireMacro(x, z, R = WILDFIRE_ISLAND_R) {
  const rNorm = Math.hypot(x, z) / R
  if (rNorm >= 1.06) return 0

  const rimFade = 1.0 - smoothstep(0.68, 1.0, rNorm)

  // 1. Towering Asymmetric West-Central Alpine Summit (~6.7u)
  const wx = x + 4.5
  const wz = z + 2.3
  const ca = Math.cos(0.42)
  const sa = Math.sin(0.42)
  const wu = wx * ca + wz * sa
  const wv = -wx * sa + wz * ca
  const wAlong = wu / 6.1
  const wAcross = wv / 3.95
  const peakWestMain = 6.18 * Math.exp(-(wAlong * wAlong * 0.72 + wAcross * wAcross * 0.96))

  // Smooth NW shoulder
  const bx = (x + 8.4) / 3.9
  const bz = (z + 4.1) / 3.7
  const nwShoulder = 2.05 * Math.exp(-(bx * bx + bz * bz))

  // 2. Lower East Shoulder (~4.1u) angled asymmetrically across valley saddle
  const ex = x - 7.0
  const ez = z + 1.5
  const cb = Math.cos(-0.52)
  const sb = Math.sin(-0.52)
  const eu = ex * cb + ez * sb
  const ev = -ex * sb + ez * cb
  const eAlong = eu / 4.9
  const eAcross = ev / 3.55
  const peakEast = 3.78 * Math.exp(-(eAlong * eAlong * 0.76 + eAcross * eAcross * 1.02))

  // 3. Glacial valley saddle & gentle front valley indentation
  const cx = (x - 1.6) / 3.5
  const cz = (z + 0.5) / 4.9
  const cirqueSaddle = 1.48 * Math.exp(-(cx * cx + cz * cz))

  const vx = (x + 1.8) / 4.2
  const vz = (z - 2.6) / 3.6
  const frontValley = 0.48 * Math.exp(-(vx * vx + vz * vz))

  // 4. Broad foreground emerald meadow bench
  const fx = (x + 2.8) / 6.2
  const fz = (z - 6.8) / 4.6
  const frontBench = 0.88 * Math.exp(-(fx * fx + fz * fz))

  const rawH =
    0.72 +
    peakWestMain +
    nwShoulder * 0.54 +
    peakEast +
    frontBench -
    cirqueSaddle -
    frontValley
  return Math.max(0, rawH * rimFade)
}

/**
 * Physical eroded alpine terrain heightfield: smooth massif + stepped granite ledges + erosion gullies.
 */
export function sampleWildfireTerrain(x, z, R = WILDFIRE_ISLAND_R) {
  const macro = sampleSmoothWildfireMacro(x, z, R)
  if (macro <= 0.001) return 0
  const rNorm = Math.hypot(x, z) / R
  const rimFade = 1.0 - smoothstep(0.68, 1.0, rNorm)
  const ridgeMask = smoothstep(1.35, 3.8, macro)
  const summitMask = smoothstep(3.0, 5.9, macro)

  const faultWarp = (fbm3(x * 0.22, 0.4, z * 0.22, 3) - 0.5) * 0.72
  const strataPhase = macro * 0.94 + x * 0.052 - z * 0.036 + faultWarp
  const strataLedge =
    (Math.sin(strataPhase * Math.PI * 2.0) * 0.24 - Math.sin(strataPhase * Math.PI * 4.0) * 0.09) *
    smoothstep(1.15, 3.4, macro)

  const angWest = Math.atan2(z + 2.3, x + 4.5)
  const radWest = Math.hypot(x + 4.5, z + 2.3)
  const gullyW =
    (ridged3(Math.cos(angWest) * 4.2 + radWest * 0.14, 0.7, Math.sin(angWest) * 4.2 - radWest * 0.14, 2) - 0.54) *
    0.72 *
    smoothstep(1.0, 4.6, radWest) *
    (1.0 - smoothstep(7.5, 11.5, radWest))

  const angEast = Math.atan2(z + 1.5, x - 7.0)
  const radEast = Math.hypot(x - 7.0, z + 1.5)
  const gullyE =
    (ridged3(Math.cos(angEast) * 3.8 + radEast * 0.14, 1.9, Math.sin(angEast) * 3.8 + radEast * 0.12, 2) - 0.54) *
    0.54 *
    smoothstep(0.9, 3.8, radEast) *
    (1.0 - smoothstep(6.2, 9.8, radEast))

  const cragCoarse = ridged3(x * 0.30 - 1.4, 1.1, z * 0.30 + 2.3, 3)
  const cragMed = ridged3(x * 0.56 + 4.2, 2.3, z * 0.56 - 3.1, 2)
  const alpineCrags =
    ((cragCoarse - 0.44) * 1.72 + (cragMed - 0.44) * 0.68) * ridgeMask +
    (cragMed - 0.45) * 0.52 * summitMask +
    (gullyW + gullyE) * ridgeMask

  const micro =
    (fbm3(x * 0.22 + 3.1, 0.5, z * 0.22 - 1.7, 3) - 0.46) * 0.60 + strataLedge + alpineCrags
  return Math.max(0, macro + micro * rimFade)
}

export function sampleWildfireGradient(x, z, eps = 0.42) {
  const hx1 = sampleWildfireTerrain(x + eps, z)
  const hx0 = sampleWildfireTerrain(x - eps, z)
  const hz1 = sampleWildfireTerrain(x, z + eps)
  const hz0 = sampleWildfireTerrain(x, z - eps)
  return { gx: (hx1 - hx0) / (2 * eps), gz: (hz1 - hz0) / (2 * eps) }
}

function sampleWildfireNormal(x, z) {
  const { gx, gz } = sampleWildfireGradient(x, z, 0.45)
  const inv = 1 / Math.hypot(gx, 1, gz)
  return [-gx * inv, inv, -gz * inv]
}

function computeThermalRisk(x, z, macroH) {
  const elevRisk = smoothstep(2.15, 5.5, macroH)
  const dWest = Math.hypot((x + 4.5) * 0.82, z + 2.3)
  const radialRisk = 1.0 - smoothstep(2.6, 10.6, dWest)
  return Math.max(0, Math.min(1, elevRisk * 0.84 + radialRisk * elevRisk * 0.46))
}

function createMassifTemplateGeometry(radius = WILDFIRE_ISLAND_R, bottomDepth = 7.2, cliffSeed = 91) {
  const topRings = 34
  const cliffRings = 12
  const angularSegs = 84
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
      const rimMul = sampleWildfireRimScale(ang, cliffSeed)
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
        y = sampleWildfireTerrain(x, z, radius) - rimDrop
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
          sampleWildfireTerrain(cosA * radius * rimMul, sinA * radius * rimMul, radius) - edgeDrop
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
 * Extracts crisp marching-squares level-set contour segments from sampleSmoothWildfireMacro
 * and paints them as draped 3D topographic brushstrokes over the eroded massif.
 */
function buildTopographicContourStrokes(solidBuilder, additiveBuilder, rng, origin, frontRadius, portalClip) {
  const gridN = 54
  const span = WILDFIRE_ISLAND_R * 1.84
  const half = span * 0.5
  const cell = span / gridN

  const field = new Float32Array((gridN + 1) * (gridN + 1))
  for (let gz = 0; gz <= gridN; gz++) {
    const z = -half + gz * cell
    for (let gx = 0; gx <= gridN; gx++) {
      const x = -half + gx * cell
      field[gz * (gridN + 1) + gx] = sampleSmoothWildfireMacro(x, z, WILDFIRE_ISLAND_R)
    }
  }

  const levels = []
  for (let k = 1; k <= 12; k++) {
    const h = k * MINOR_CONTOUR_INTERVAL
    const isMajor = k % 4 === 0
    levels.push({ h, isMajor })
  }

  const lerpEdge = (x0, z0, v0, x1, z1, v1, level) => {
    const denom = v1 - v0
    const t = Math.abs(denom) < 1e-6 ? 0.5 : Math.max(0, Math.min(1, (level - v0) / denom))
    return [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t]
  }

  let minorCount = 0
  let majorCount = 0

  for (let lIdx = 0; lIdx < levels.length; lIdx++) {
    const { h: level, isMajor } = levels[lIdx]
    const stride = isMajor ? 1 : 2 // denser on major contours, clean painterly dashes on minor

    for (let gz = 0; gz < gridN; gz++) {
      for (let gx = 0; gx < gridN; gx++) {
        if (!isMajor && (gx + gz) % stride !== 0) continue

        const i00 = gz * (gridN + 1) + gx
        const v00 = field[i00]
        const v10 = field[i00 + 1]
        const v11 = field[i00 + (gridN + 1) + 1]
        const v01 = field[i00 + (gridN + 1)]

        const c0 = v00 >= level ? 1 : 0
        const c1 = v10 >= level ? 1 : 0
        const c2 = v11 >= level ? 1 : 0
        const c3 = v01 >= level ? 1 : 0
        const mask = c0 | (c1 << 1) | (c2 << 2) | (c3 << 3)
        if (mask === 0 || mask === 15) continue

        const x0 = -half + gx * cell
        const z0 = -half + gz * cell
        const x1 = x0 + cell
        const z1 = z0 + cell

        const pts = []
        if (c0 !== c1) pts.push(lerpEdge(x0, z0, v00, x1, z0, v10, level))
        if (c1 !== c2) pts.push(lerpEdge(x1, z0, v10, x1, z1, v11, level))
        if (c2 !== c3) pts.push(lerpEdge(x1, z1, v11, x0, z1, v01, level))
        if (c3 !== c0) pts.push(lerpEdge(x0, z1, v01, x0, z0, v00, level))

        if (pts.length < 2) continue

        const mx = (pts[0][0] + pts[1][0]) * 0.5
        const mz = (pts[0][1] + pts[1][1]) * 0.5
        const ang = Math.atan2(mz, mx)
        const localR = WILDFIRE_ISLAND_R * sampleWildfireRimScale(ang, 91)
        if (Math.hypot(mx, mz) > localR * 0.87) continue

        const ySurf = sampleWildfireTerrain(mx, mz, WILDFIRE_ISLAND_R)
        const y0 = sampleWildfireTerrain(pts[0][0], pts[0][1], WILDFIRE_ISLAND_R)
        const y1 = sampleWildfireTerrain(pts[1][0], pts[1][1], WILDFIRE_ISLAND_R)

        const dx = pts[1][0] - pts[0][0]
        const dy = y1 - y0
        const dz = pts[1][1] - pts[0][1]
        const segLen = Math.hypot(dx, dy, dz)
        if (segLen < 0.08) continue

        const norm = sampleWildfireNormal(mx, mz)
        const risk = computeThermalRisk(mx, mz, level)
        const delay = frontAt([mx, ySurf, mz], rng(), origin, frontRadius)

        if (isMajor) {
          majorCount++
          const majorCol =
            risk > 0.62 ? '#ffba5c' : risk > 0.25 ? '#ff6a28' : '#3ee66f'
          // Bold luminous painted major index contour
          solidBuilder.addStroke({
            pos: [mx, ySurf + 0.14, mz],
            dir: [dx / segLen, dy / segLen, dz / segLen],
            normal: norm,
            len: Math.max(0.52, segLen * 1.48),
            wid: 0.16 + risk * 0.07,
            color: majorCol,
            emit: 0.95 + risk * 0.65,
            brush: 'liner',
            facing: STROKE_FACING.SURFACE,
            unlit: true,
            body: risk > 0.4 ? STROKE_BODY.GOLD_LEAF : STROKE_BODY.STANDARD,
            portalClip,
            lift: 0.09,
            delay,
            seed: rng(),
          })

          // Warm firelight / emerald contour halo glow along major index ridges
          additiveBuilder.addStroke({
            pos: [mx, ySurf + 0.18, mz],
            dir: [dx / segLen, dy / segLen, dz / segLen],
            normal: norm,
            len: Math.max(0.68, segLen * 1.85),
            wid: 0.42 + risk * 0.18,
            color: risk > 0.35 ? '#ff5c1c' : '#28d462',
            emit: 0.85 + risk * 0.55,
            brush: 'wash',
            facing: STROKE_FACING.SURFACE,
            unlit: true,
            portalClip,
            lift: 0.06,
            delay,
            seed: rng(),
          })
        } else {
          minorCount++
          const minorCol = risk > 0.45 ? '#e8823c' : '#2fb858'
          solidBuilder.addStroke({
            pos: [mx, ySurf + 0.10, mz],
            dir: [dx / segLen, dy / segLen, dz / segLen],
            normal: norm,
            len: Math.max(0.45, segLen * 1.42),
            wid: 0.085,
            color: minorCol,
            emit: 0.42 + risk * 0.28,
            brush: 'liner',
            facing: STROKE_FACING.SURFACE,
            unlit: true,
            portalClip,
            lift: 0.06,
            delay,
            seed: rng(),
          })
        }
      }
    }
  }

  return { minorCount, majorCount }
}

/**
 * Generates the 16 terrain-deflected aerodynamic wind curves over the asymmetric alpine massif.
 */
export function buildWildfireWindCurves() {
  const curves = []
  const STREAMLINE_COUNT = 16

  for (let i = 0; i < STREAMLINE_COUNT; i++) {
    const frac = i / (STREAMLINE_COUNT - 1)
    const zStart = (frac - 0.5) * (WILDFIRE_ISLAND_R * 1.32)
    const xSpanMax = Math.sqrt(
      Math.max(16, WILDFIRE_ISLAND_R * WILDFIRE_ISLAND_R * 0.86 - zStart * zStart)
    )
    let px = -xSpanMax * 0.92
    let pz = zStart
    const baseClearance = 0.56 + (i % 3) * 0.34
    const pts = []

    const steps = 36
    const stepSize = (xSpanMax * 1.84) / steps

    for (let s = 0; s <= steps; s++) {
      const ang = Math.atan2(pz, px)
      const localR = WILDFIRE_ISLAND_R * sampleWildfireRimScale(ang, 91)
      const curR = Math.hypot(px, pz)
      if (s > 8 && curR > localR * 0.99) break

      const h = sampleWildfireTerrain(px, pz, WILDFIRE_ISLAND_R)
      const { gx, gz } = sampleWildfireGradient(px, pz, 0.5)
      const ridgeLift = h * 0.12
      pts.push(new THREE.Vector3(px, h + baseClearance + ridgeLift, pz))

      let vx = 1.0 - Math.max(0, gx) * 0.18
      let vz = 0.08 - gz * 0.72

      // Deflection around towering West Summit (-4.5, -2.3)
      const wx = px + 4.5
      const wz = pz + 2.3
      const wD2 = wx * wx + wz * wz + 5.6
      vz += (wz / wD2) * 4.2

      // Deflection around lower East Shoulder (7.0, -1.5)
      const ex = px - 7.0
      const ez = pz + 1.5
      const eD2 = ex * ex + ez * ez + 5.6
      vz += (ez / eD2) * 3.0

      const vLen = Math.hypot(vx, vz) || 1.0
      px += (vx / vLen) * stepSize
      pz += (vz / vLen) * stepSize
    }

    if (pts.length >= 4) {
      curves.push(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5))
    }
  }

  return curves
}

/**
 * Pure deterministic Stroke Cloud generator for the Data Science Wildfire Sanctuary:
 * - Asymmetric eroded alpine massif & underside cliffs (opaque terrain + contours)
 * - Dual-weight topographic contour strokes (0.52u minor + 2.08u luminous coral-amber major)
 * - Nocturnal alpine spruce conifers, compact woodland shrubs, wild grass tufts, and mossy outcrops
 * - 16 terrain-deflected aerodynamic wind ribbons + painted emerald/amber atmosphere spores
 */
export function buildDataScienceStrokeClouds({ seed = 9101, portalClip = true } = {}) {
  const rng = createSeededRng(seed)
  const terrainBuilder = new StrokeBuilder(5600)
  const foliageBuilder = new StrokeBuilder(4200)
  const windBuilder = new StrokeBuilder(1600)

  const origin = [-4.5, 4.5, -2.3] // Paint Front sweeps outward from the West thermal summit
  const frontRadius = 25.0

  // 1. Asymmetric Eroded Alpine Massif & Cliff Underside
  const massifGeo = createMassifTemplateGeometry(WILDFIRE_ISLAND_R, 7.2, 91)
  scatterSurfaceStrokes(terrainBuilder, massifGeo, {
    count: 1750,
    seed: seed + 13,
    brush: ['knife', 'knife2', 'flat', 'dryFlat'],
    underBrush: 'flat',
    topBrush: 'dab',
    lengthRange: [1.15, 2.45],
    widthRatio: 0.46,
    facing: STROKE_FACING.SURFACE,
    flowMode: 'contour',
    passes: { under: true, top: true, underScale: 1.78, topScale: 0.52 },
    origin,
    frontRadius,
    portalClip,
    lift: 0.03,
    bendRange: [-0.14, 0.14],
    aoRange: [0.62, 1.12],
    colorFn: (p, n, r) => {
      if (p.y < -0.5) {
        return r() > 0.45 ? '#121a19' : '#1b2421'
      }
      const macroH = sampleSmoothWildfireMacro(p.x, p.z, WILDFIRE_ISLAND_R)
      const risk = computeThermalRisk(p.x, p.z, macroH)
      const steep = 1.0 - Math.max(0, n.y)

      // Exposed alpine granite ridges with warm firelight crevice reflections near West summit
      if (macroH > 2.6 || steep > 0.48) {
        if (risk > 0.55 && r() < 0.32) return r() > 0.5 ? '#5e2c1c' : '#803d20'
        return r() > 0.5 ? '#2b3430' : '#3a453f'
      }
      // Damp organic forest-moss emerald lowlands & foreground meadow soil
      if (p.z > 3.5 && r() < 0.25) return '#1d2b1b'
      return r() > 0.5 ? '#153821' : r() > 0.3 ? '#1e4d2c' : '#265c36'
    },
  })
  massifGeo.dispose()

  // 2. Dual-Weight Topographic Contour Strokes (0.52u minor + 2.08u major thermal coral-amber)
  const contourCounts = buildTopographicContourStrokes(
    terrainBuilder,
    windBuilder,
    rng,
    origin,
    frontRadius,
    portalClip
  )

  const isInsideIsland = (x, z, margin = 0.87) => {
    const ang = Math.atan2(z, x)
    const localR = WILDFIRE_ISLAND_R * sampleWildfireRimScale(ang, 91)
    return Math.hypot(x, z) < localR * margin
  }

  // 3. Nocturnal Alpine Conifers (~132 spruces sculpted from bark trunks + tiered blade/fan pine whorls)
  let coniferCount = 0
  let attempts = 0
  while (coniferCount < 132 && attempts < 3400) {
    attempts++
    const x = (rng() - 0.5) * WILDFIRE_ISLAND_R * 1.98
    const z = (rng() - 0.5) * WILDFIRE_ISLAND_R * 1.98
    if (!isInsideIsland(x, z, 0.88)) continue
    const h = sampleWildfireTerrain(x, z, WILDFIRE_ISLAND_R)
    const { gx, gz } = sampleWildfireGradient(x, z)
    const slope = Math.hypot(gx, gz)
    if (h < 0.35 || h > 3.65 || slope > 0.84) continue

    const grove = fbm3(x * 0.20 + 1.8, 0.4, z * 0.20 - 1.2, 2)
    if (grove < 0.26 && rng() > 0.35) continue

    const rRatio = Math.hypot(x, z) / WILDFIRE_ISLAND_R
    const rimTaper = rRatio > 0.72 ? 0.78 : 1.0
    const elevTaper = h > 2.65 ? 0.68 : 1.0
    const treeH = (1.65 + Math.pow(rng(), 0.85) * 2.15) * rimTaper * elevTaper
    const baseW = (0.72 + rng() * 0.42) * rimTaper * elevTaper
    const delay = frontAt([x, h, z], rng(), origin, frontRadius)
    const thermal = computeThermalRisk(x, z, h)

    // Bark trunk stroke
    foliageBuilder.addStroke({
      pos: [x, h + treeH * 0.36, z],
      dir: [(rng() - 0.5) * 0.08, 1, (rng() - 0.5) * 0.08],
      normal: [0, 0, 1],
      len: treeH * 0.78,
      wid: 0.14 * baseW,
      color: '#1b1a16',
      brush: 'flat',
      facing: STROKE_FACING.RIBBON,
      body: STROKE_BODY.FOLIAGE,
      motion: STROKE_MOTION.WIND,
      portalClip,
      sway: 0.22,
      delay,
      ao: 0.65,
      seed: rng(),
    })

    // 4-5 tiered alpine pine bough brushstroke clusters stepping cleanly to a conifer spire apex
    const tiers = 5
    for (let t = 0; t < tiers; t++) {
      const frac = t / (tiers - 1)
      const tierY = h + 0.36 + frac * (treeH - 0.25)
      const tierR = baseW * (1.0 - frac * 0.74)
      const boughs = t === tiers - 1 ? 2 : 3
      for (let b = 0; b < boughs; b++) {
        const bAng = (b / boughs) * Math.PI * 2 + t * 1.15 + rng() * 0.5
        const bx = x + Math.cos(bAng) * tierR * 0.38
        const bz = z + Math.sin(bAng) * tierR * 0.38
        const isHotTip = frac > 0.65 && thermal > 0.42 && rng() < 0.45
        const col = isHotTip
          ? '#c94c20'
          : frac > 0.65
            ? rng() > 0.4
              ? '#1e5c31'
              : '#2a7540'
            : rng() > 0.5
              ? '#0e2b18'
              : '#153d22'

        foliageBuilder.addStroke({
          pos: [bx, tierY, bz],
          dir: [Math.cos(bAng) * 0.85, -0.35 + frac * 0.75, Math.sin(bAng) * 0.85],
          normal: [Math.cos(bAng) * 0.4, 0.9, Math.sin(bAng) * 0.4],
          len: Math.max(0.32, tierR * 1.25),
          wid: Math.max(0.22, tierR * 0.72),
          color: col,
          emit: isHotTip ? 0.38 : 0.0,
          brush: b % 2 === 0 ? 'fan' : 'blade',
          facing: STROKE_FACING.BILLBOARD,
          body: STROKE_BODY.FOLIAGE,
          motion: STROKE_MOTION.WIND,
          portalClip,
          bend: 0.18,
          sway: 0.35 + frac * 0.45,
          aux: bAng,
          delay,
          ao: 0.62 + frac * 0.45,
          seed: rng(),
        })
      }
    }
    coniferCount++
  }

  // 4. Compact Nocturnal Woodland Shrubs (~52 understory dabs)
  let shrubCount = 0
  attempts = 0
  while (shrubCount < 52 && attempts < 1800) {
    attempts++
    const x = (rng() - 0.5) * WILDFIRE_ISLAND_R * 1.85
    const z = (rng() - 0.5) * WILDFIRE_ISLAND_R * 1.85
    if (!isInsideIsland(x, z, 0.84)) continue
    const h = sampleWildfireTerrain(x, z, WILDFIRE_ISLAND_R)
    const { gx, gz } = sampleWildfireGradient(x, z)
    if (h < 0.35 || h > 2.25 || Math.hypot(gx, gz) > 0.65) continue

    const delay = frontAt([x, h, z], rng(), origin, frontRadius)
    for (let k = 0; k < 4; k++) {
      const ang = (k / 4) * Math.PI * 2 + rng() * 0.6
      const rad = 0.22 + rng() * 0.36
      foliageBuilder.addStroke({
        pos: [x + Math.cos(ang) * rad, h + 0.16 + rng() * 0.32, z + Math.sin(ang) * rad],
        dir: [Math.cos(ang), 0.35, Math.sin(ang)],
        normal: [0, 1, 0],
        len: 0.58 + rng() * 0.42,
        wid: 0.44 + rng() * 0.32,
        color: rng() > 0.45 ? '#154224' : '#215931',
        brush: k % 2 === 0 ? 'dab' : 'dab2',
        facing: STROKE_FACING.BILLBOARD,
        body: STROKE_BODY.FOLIAGE,
        motion: STROKE_MOTION.WIND,
        portalClip,
        sway: 0.32,
        delay,
        ao: 0.72 + rng() * 0.28,
        seed: rng(),
      })
    }
    shrubCount++
  }

  // 5. Clustered Foreground Wild-Grass Blade Strokes (~420 wind-swept blades)
  let grassCount = 0
  attempts = 0
  while (grassCount < 420 && attempts < 3600) {
    attempts++
    const x = (rng() - 0.5) * WILDFIRE_ISLAND_R * 1.86
    const z = grassCount < 210 ? 1.5 + rng() * (WILDFIRE_ISLAND_R * 0.8) : (rng() - 0.5) * WILDFIRE_ISLAND_R * 1.84
    if (!isInsideIsland(x, z, 0.88)) continue
    const h = sampleWildfireTerrain(x, z, WILDFIRE_ISLAND_R)
    if (h < 0.2 || h > 4.2) continue

    const delay = frontAt([x, h, z], rng(), origin, frontRadius)
    const leanAng = rng() * Math.PI * 2
    foliageBuilder.addStroke({
      pos: [x, h + 0.32, z],
      dir: [Math.cos(leanAng) * 0.22, 0.96, Math.sin(leanAng) * 0.22],
      normal: [0, 0, 1],
      len: 0.65 + rng() * 0.68,
      wid: 0.14 + rng() * 0.10,
      color: z > 4.0 ? '#11301a' : rng() > 0.45 ? '#1c4f2b' : '#2b6e3d',
      brush: 'blade',
      facing: STROKE_FACING.RIBBON,
      body: STROKE_BODY.FOLIAGE,
      motion: STROKE_MOTION.WIND,
      portalClip,
      bend: 0.22 + rng() * 0.22,
      sway: 0.55 + rng() * 0.45,
      delay,
      ao: 0.74 + rng() * 0.26,
      seed: rng(),
    })
    grassCount++
  }

  // 6. Mossy Chiseled Foreground Boulders & Mountain-Base Talus Outcrops (~72 outcrops sculpted in Stroke Cloud)
  const fgClusterCenters = [
    { x: -7.0, z: 6.8, r: 3.2 },
    { x: -2.0, z: 8.6, r: 3.4 },
    { x: 3.8, z: 7.4, r: 3.2 },
    { x: 8.4, z: 5.4, r: 2.9 },
    { x: -10.2, z: 4.8, r: 2.8 },
    { x: 0.4, z: 11.2, r: 3.2 },
  ]
  const rockGeo = new THREE.IcosahedronGeometry(1.0, 1)
  const rMat4 = new THREE.Matrix4()
  const rQuat = new THREE.Quaternion()
  const rPos = new THREE.Vector3()
  const rScl = new THREE.Vector3()
  const rEul = new THREE.Euler()

  let outcropCount = 0
  let outcropAttempts = 0
  while (outcropCount < 64 && outcropAttempts < 420) {
    outcropAttempts++
    let x = 0
    let z = 0
    let s = 0.65
    if (outcropCount < 32) {
      const c = fgClusterCenters[outcropCount % fgClusterCenters.length]
      const ang = rng() * Math.PI * 2
      const rad = Math.pow(rng(), 0.72) * c.r
      x = c.x + Math.cos(ang) * rad
      z = c.z + Math.sin(ang) * rad
      s = outcropCount < 14 ? 0.68 + rng() * 0.58 : 0.34 + rng() * 0.38
    } else if (outcropCount < 52) {
      const useWest = rng() < 0.66
      const cx = useWest ? -4.5 : 7.0
      const cz = useWest ? -2.3 : -1.5
      const ang = rng() * Math.PI * 2
      const rad = (useWest ? 5.6 : 4.2) + rng() * (useWest ? 5.4 : 4.4)
      x = cx + Math.cos(ang) * rad
      z = cz + Math.sin(ang) * rad
      s = 0.52 + rng() * 0.56
    } else {
      const idx = outcropCount - 52
      const ang = (idx / 12) * Math.PI * 2 + (rng() - 0.5) * 0.32
      const localR = WILDFIRE_ISLAND_R * sampleWildfireRimScale(ang, 91)
      const rad = localR * (0.74 + rng() * 0.14)
      x = Math.cos(ang) * rad
      z = Math.sin(ang) * rad
      s = 0.58 + rng() * 0.62
    }

    if (!isInsideIsland(x, z, 0.88)) continue
    const h = sampleWildfireTerrain(x, z, WILDFIRE_ISLAND_R)
    if (h < 0.14 || h > 1.45) continue

    rPos.set(x, h - s * 0.24, z)
    rEul.set(rng() * 0.5, rng() * Math.PI * 2, rng() * 0.5)
    rQuat.setFromEuler(rEul)
    rScl.set(s * (0.94 + rng() * 0.42), s * (0.48 + rng() * 0.32), s * (0.88 + rng() * 0.4))
    rMat4.compose(rPos, rQuat, rScl)

    scatterSurfaceStrokes(terrainBuilder, rockGeo, {
      count: 14,
      seed: seed + 1200 + outcropCount * 17,
      brush: ['knife', 'dab'],
      lengthRange: [0.42, 0.88],
      widthRatio: 0.52,
      facing: STROKE_FACING.SURFACE,
      flowMode: 'contour',
      passes: { under: false, top: false },
      transform: rMat4,
      origin,
      frontRadius,
      portalClip,
      lift: 0.02,
      colorFn: (_p, n, r) => (n.y > 0.45 ? (r() > 0.4 ? '#234a28' : '#2d5c32') : '#29302e'),
    })
    outcropCount++
  }
  rockGeo.dispose()

  // 7. 16 Terrain-Deflected Aerodynamic Wind Ribbons (painterly sage-emerald brushstroke streams)
  const windCurves = buildWildfireWindCurves()
  for (let i = 0; i < windCurves.length; i++) {
    scatterCurveStrokes(windBuilder, windCurves[i], {
      count: 34,
      seed: seed + 2400 + i * 29,
      palette: ['#3cb862', '#6ee08d', '#c6fad0', '#48c868'],
      brush: ['liner', 'dryRound'],
      lengthScale: 1.55,
      width: 0.14,
      jitterRadius: 0.04,
      facing: STROKE_FACING.RIBBON,
      emit: 0.78,
      unlit: true,
      nofog: false,
      motion: STROKE_MOTION.SWIRL,
      portalClip,
      bendAmp: 0.08,
      sway: 0.42,
    })
  }

  // 8. Painted Emerald Valley Backlight & Warm Thermal Ember Spores (replaces legacy bokeh Points)
  for (let i = 0; i < 96; i++) {
    const isEmber = i >= 66
    let ex = 0
    let ey = 0
    let ez = 0
    if (isEmber) {
      const useWest = rng() < 0.74
      const cx = useWest ? -4.5 : 7.0
      const cz = useWest ? -2.3 : -1.5
      const ang = rng() * Math.PI * 2
      const rad = Math.sqrt(rng()) * 6.2
      ex = cx + Math.cos(ang) * rad
      ez = cz + Math.sin(ang) * rad
      ey = sampleWildfireTerrain(ex, ez, WILDFIRE_ISLAND_R) + 0.65 + rng() * 4.4
    } else {
      ex = (rng() - 0.5) * 26.0
      ez = (rng() - 0.5) * 22.0
      ey = sampleWildfireTerrain(ex, ez, WILDFIRE_ISLAND_R) + 0.8 + rng() * 6.5
    }
    const delay = frontAt([ex, ey, ez], rng(), origin, frontRadius)
    windBuilder.addStroke({
      pos: [ex, ey, ez],
      dir: [1, 0.35, 0],
      normal: [0, 0, 1],
      len: isEmber ? 0.28 + rng() * 0.32 : 0.65 + rng() * 1.15,
      wid: isEmber ? 0.24 + rng() * 0.26 : 0.58 + rng() * 0.92,
      color: isEmber ? (rng() > 0.45 ? '#ff7024' : '#ffb84d') : rng() > 0.45 ? '#2cc95a' : '#7ef29d',
      emit: isEmber ? 1.35 : 0.65,
      brush: isEmber ? 'dot' : 'wash',
      facing: STROKE_FACING.BILLBOARD,
      unlit: true,
      motion: STROKE_MOTION.WIND,
      body: isEmber ? STROKE_BODY.GOLD_LEAF : STROKE_BODY.STANDARD,
      portalClip,
      sway: 0.42 + rng() * 0.4,
      delay,
      seed: rng(),
    })
  }

  // 9. Dynamic Wind-Packet Brushstroke Buffer (glides continuously along the 16 deflected curves in useFrame)
  const WIND_PACKET_COUNT = 96
  const packetBuilder = new StrokeBuilder(WIND_PACKET_COUNT)
  const windPackets = []
  const tmpPt = new THREE.Vector3()
  const tmpTan = new THREE.Vector3()

  for (let i = 0; i < WIND_PACKET_COUNT; i++) {
    const curveIdx = i % windCurves.length
    const t0 = rng()
    const speed = 0.085 + rng() * 0.065
    const len = 0.72 + rng() * 0.55
    windCurves[curveIdx].getPointAt(t0, tmpPt)
    windCurves[curveIdx].getTangentAt(t0, tmpTan).normalize()
    windPackets.push({ curveIdx, t0, speed, len })

    packetBuilder.addStroke({
      pos: [tmpPt.x, tmpPt.y, tmpPt.z],
      dir: [tmpTan.x, tmpTan.y, tmpTan.z],
      normal: [0, 1, 0],
      len,
      wid: 0.14 + rng() * 0.08,
      color: i % 3 === 0 ? '#dffce4' : '#7ae898',
      emit: 1.25,
      brush: 'liner',
      facing: STROKE_FACING.RIBBON,
      unlit: true,
      portalClip,
      delay: 0.02,
      seed: rng(),
    })
  }

  const terrainGeo = terrainBuilder.buildGeometry()
  const foliageGeo = foliageBuilder.buildGeometry()
  const windGeo = windBuilder.buildGeometry()
  const packetGeo = packetBuilder.buildGeometry()

  return {
    terrainGeo,
    foliageGeo,
    windGeo,
    packetGeo,
    windCurves,
    windPackets,
    counts: {
      terrain: terrainBuilder.count,
      foliage: foliageBuilder.count,
      wind: windBuilder.count,
      packets: packetBuilder.count,
      minorContours: contourCounts.minorCount,
      majorContours: contourCounts.majorCount,
      conifers: coniferCount,
      shrubs: shrubCount,
      grasses: grassCount,
      outcrops: outcropCount,
      windCurveCount: windCurves.length,
      total: terrainBuilder.count + foliageBuilder.count + windBuilder.count + packetBuilder.count,
    },
  }
}
