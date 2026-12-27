import * as THREE from 'three'
import { CELESTIAL_BODIES, PAINTED_SKY_DOME_RADIUS } from './sanctuaryFanMath.js'
import { STROKE_BODY, STROKE_FACING, STROKE_MOTION, StrokeBuilder } from './strokeCloud.js'
import { createSeededRng } from './strokeScatter.js'

export const INNER_SKY_PORTAL_CROSSING_Z = 0.25
export const INNER_SKY_EXTERIOR_FADE_END_Z = -1.75
export const INNER_SKY_PORTAL_SEALED_RADIUS = 0.05

// Rich mid-dark nocturnal pigments (~12%–32% sRGB luminance) — deep cobalts, ultramarines,
// nocturnal teals, and muted violets well below illuminated Sanctuary highlights.
export const INNER_SKY_UNDERWEAVE_PALETTE = Object.freeze([
  '#142344', // abyssal indigo (13.4% sRGB luma)
  '#172a52', // deep cobalt (15.8%)
  '#1b2654', // midnight ultramarine (15.1%)
  '#143347', // deep nocturnal teal (17.7%)
  '#23214a', // deep nocturnal violet (14.4%)
  '#182d58', // nocturnal cobalt (17.0%)
])

export const INNER_SKY_BRUSHWORK_PALETTE = Object.freeze([
  '#18305c', // deep cobalt (18.0% sRGB luma)
  '#1c2d68', // midnight ultramarine (17.9%)
  '#243c7a', // rich ultramarine (23.3%)
  '#143a4c', // deep nocturnal teal (20.1%)
  '#1d4d5e', // nocturnal teal (26.7%)
  '#2e2658', // muted nocturnal violet (17.0%)
  '#3b3066', // dusk indigo-violet (21.2%)
  '#274f6e', // horizon cobalt-teal (28.5%)
  '#2e557d', // luminous horizon cobalt (31.2%)
])

export const INNER_SKY_NEBULA_PALETTE = Object.freeze([
  '#2a3d7a', // cobalt nebula veil (23.9%)
  '#215168', // nocturnal teal ribbon (28.5%)
  '#3e316e', // violet stardust current (21.9%)
  '#2c4c78', // twilight ultramarine mist (28.1%)
])

export const INNER_SKY_STAR_PALETTE = Object.freeze([
  '#ffe9c2',
  '#cde0ff',
  '#ffd09a',
  '#e2d4ff',
])

const _tmpColor = new THREE.Color()

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v))
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

/**
 * Computes perceived sRGB luminance in [0, 1] for a hex color string or [r, g, b] sRGB triplet.
 */
export function computeSrgbLuminance(hexOrRgb) {
  let r = 0
  let g = 0
  let b = 0
  if (typeof hexOrRgb === 'string') {
    const clean = hexOrRgb.replace('#', '')
    const full =
      clean.length === 3
        ? clean
            .split('')
            .map((ch) => ch + ch)
            .join('')
        : clean
    const num = parseInt(full, 16)
    r = ((num >> 16) & 255) / 255
    g = ((num >> 8) & 255) / 255
    b = (num & 255) / 255
  } else if (Array.isArray(hexOrRgb)) {
    r = hexOrRgb[0] ?? 0
    g = hexOrRgb[1] ?? 0
    b = hexOrRgb[2] ?? 0
  }
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/**
 * Converts a linear RGB channel (as stored in StrokeBuilder aColEmit) to sRGB [0, 1].
 */
export function linearChannelToSrgb(c) {
  const v = Math.max(0, c)
  if (v <= 0.0031308) return v * 12.92
  return 1.055 * Math.pow(v, 1 / 2.4) - 0.055
}

/**
 * Pure threshold-state controller for the dual Painted Sky Dome across the Entry Portal (z = 0.25).
 */
export function computeSkyThresholdState(
  cameraZ,
  apertureRadius = 0,
  { dockedInProject = false } = {}
) {
  const isCorridorSide = cameraZ > INNER_SKY_PORTAL_CROSSING_Z
  const portalOpen = apertureRadius > INNER_SKY_PORTAL_SEALED_RADIUS

  // Exterior sparse sky stays at 1.0 in the Entry Corridor (masked out inside the open portal iris)
  // and fades out smoothly to 0 as the camera crosses z = 0.25 -> -1.75 into the inner universe.
  const exteriorOpacity = isCorridorSide
    ? 1.0
    : smoothstep(INNER_SKY_EXTERIOR_FADE_END_Z, INNER_SKY_PORTAL_CROSSING_Z, cameraZ)
  const exteriorVisible = exteriorOpacity > 0.005

  // Inner dense sky previews through the open portal iris when on the Entry Corridor side,
  // stays hidden when the portal is sealed, and wraps 360° unclipped once cameraZ <= 0.25.
  const innerVisible = !isCorridorSide || portalOpen
  const innerOpacity = innerVisible ? 1.0 : 0.0
  const innerClipped = isCorridorSide && portalOpen
  const exteriorMaskedInIris = isCorridorSide && portalOpen

  // Corridor crimson wisps remain Entry-Corridor-only
  const corridorGlowOpacity = dockedInProject ? 0.0 : smoothstep(-6.0, 14.0, cameraZ) * 0.9

  return {
    isCorridorSide,
    portalOpen,
    exteriorVisible,
    exteriorOpacity,
    exteriorGlowOpacity: exteriorOpacity * (dockedInProject ? 0.38 : 0.92),
    innerVisible,
    innerOpacity,
    innerGlowOpacity: innerOpacity * (dockedInProject ? 0.42 : 0.88),
    innerClipped,
    exteriorMaskedInIris,
    corridorGlowOpacity,
  }
}

/**
 * Exact JS mirror of the STROKE_CLOUD_FRAGMENT dual-threshold sky portal-aperture gating math.
 * Returns true if the fragment survives (is rendered), false if discarded.
 */
export function evaluateSkyPortalFragmentGate({
  skyPortalMode = 0,
  portalCamZ = 36,
  portalApertureRadius = 0,
  cameraXY = [0, 0],
  worldPos = [0, 0, -100],
}) {
  if (skyPortalMode <= 0.5) return true
  const isExteriorSky = skyPortalMode < 1.5

  if (portalCamZ > INNER_SKY_PORTAL_CROSSING_Z) {
    const portalOpen = portalApertureRadius > INNER_SKY_PORTAL_SEALED_RADIUS
    const inFrontOfPortal = worldPos[2] < 0.0 && worldPos[2] < portalCamZ
    let insideIris = false
    if (portalOpen && inFrontOfPortal) {
      const denom = Math.max(0.0001, portalCamZ - worldPos[2])
      const tPlane = portalCamZ / denom
      const hitX = cameraXY[0] + (worldPos[0] - cameraXY[0]) * tPlane
      const hitY = cameraXY[1] + (worldPos[1] - cameraXY[1]) * tPlane
      insideIris = Math.hypot(hitX, hitY) <= portalApertureRadius
    }
    if (isExteriorSky && insideIris) return false
    if (!isExteriorSky && !insideIris) return false
  } else if (isExteriorSky && portalApertureRadius > INNER_SKY_PORTAL_SEALED_RADIUS && worldPos[2] < 0.0) {
    // Keep forward hemisphere clear of exterior sky during the brief post-crossing fade-out
    return false
  }

  return true
}

/**
 * Coherent low-turbulence directional flow field on the unit sky sphere:
 * sweeps cleanly across the horizon with gentle undulation and curls softly
 * around both Celestial Bodies (Ringed World and Banded Giant).
 */
export function computeSkyFlowTangent(dir, ringedDir, giantDir) {
  const [dx, dy, dz] = dir
  const horizLen = Math.hypot(dx, dz)

  // 1. Calm horizon-sweeping base current with gentle low-frequency vertical undulation
  let bx = 0
  let by = 0
  let bz = 0
  if (horizLen > 1e-4) {
    const az = Math.atan2(dx, -dz)
    const gentleWave = Math.sin(az * 2.0 + dy * 2.2) * 0.22 + Math.cos(az * 3.0 - dy * 1.8) * 0.1
    bx = -dz / horizLen
    by = gentleWave * (1.0 - Math.abs(dy) * 0.65)
    bz = dx / horizLen
  } else {
    bx = 1
    by = 0
    bz = 0
  }

  // 2. Gentle clockwise/counter-clockwise swirl around both Celestial Bodies
  let tx = bx
  let ty = by
  let tz = bz

  const applySwirl = (centerDir, spreadRad, weight, sign) => {
    if (!centerDir) return 0
    const d = clamp(dx * centerDir[0] + dy * centerDir[1] + dz * centerDir[2], -1, 1)
    const ang = Math.acos(d)
    const w = Math.exp(-Math.pow(ang / spreadRad, 2)) * weight
    if (w < 1e-4) return 0
    // cross(centerDir, dir) * sign is strictly tangent to the sphere and circulates around centerDir
    let sx = (centerDir[1] * dz - centerDir[2] * dy) * sign
    let sy = (centerDir[2] * dx - centerDir[0] * dz) * sign
    let sz = (centerDir[0] * dy - centerDir[1] * dx) * sign
    const sLen = Math.hypot(sx, sy, sz)
    if (sLen < 1e-5) return 0
    sx /= sLen
    sy /= sLen
    sz /= sLen
    tx = tx * (1 - w) + sx * w
    ty = ty * (1 - w) + sy * w
    tz = tz * (1 - w) + sz * w
    return w
  }

  applySwirl(ringedDir, 0.44, 0.86, 1)
  applySwirl(giantDir, 0.42, 0.84, -1)

  // 3. Project strictly onto the sphere tangent plane (perpendicular to dir)
  const radDot = tx * dx + ty * dy + tz * dz
  tx -= dx * radDot
  ty -= dy * radDot
  tz -= dz * radDot
  const tLen = Math.hypot(tx, ty, tz)
  if (tLen < 1e-6) {
    return horizLen > 1e-4 ? [-dz / horizLen, 0, dx / horizLen] : [1, 0, 0]
  }
  return [tx / tLen, ty / tLen, tz / tLen]
}

function normalizeVec3(v) {
  const len = Math.hypot(v[0], v[1], v[2])
  if (len < 1e-6) return [0, 0, -1]
  return [v[0] / len, v[1] / len, v[2] / len]
}

function pickPaletteColor(palette, t) {
  const idx = Math.floor(clamp(t, 0, 0.9999) * palette.length)
  return palette[idx]
}

/**
 * Builds the 100%-brushstroke-covered inner Painted Sky Dome:
 * - Layer 1 (Gap-sealing under-weave): Fibonacci-sphere overlapping solid directional dabs
 *   guaranteeing mathematically uniform coverage across all 4π steradians with zero bare gaps.
 * - Layer 2 (Crisp fine directional brushwork): ~7,800 fine (~1°–2° angular scale, 3x–4x smaller
 *   than exterior sparse sky strokes) directional brushstrokes following coherent low-turbulence
 *   currents around both Celestial Bodies and across the horizon.
 * - Layer 3 (Fine nocturnal nebula filaments + subtle star specks & concentric star halos).
 */
export function buildInnerPaintedSkyDomeData({
  radius = PAINTED_SKY_DOME_RADIUS,
  underweaveCount = 2800,
  fineStrokeCount = 7800,
  nebulaCount = 320,
  starCount = 190,
  haloStarCount = 24,
  seed = 6109,
  celestialBodies = CELESTIAL_BODIES,
} = {}) {
  const rng = createSeededRng(seed)
  const solidBuilder = new StrokeBuilder(underweaveCount + fineStrokeCount + nebulaCount + 64)
  const additiveBuilder = new StrokeBuilder(starCount + haloStarCount * 24 + 64)

  const ringedDir = celestialBodies?.originsRingedWorld?.worldPosition
    ? normalizeVec3(celestialBodies.originsRingedWorld.worldPosition)
    : normalizeVec3([-52, 118, -456])
  const giantDir = celestialBodies?.bandedGiant?.worldPosition
    ? normalizeVec3(celestialBodies.bandedGiant.worldPosition)
    : normalizeVec3([334, 148, -456])

  const goldenAngle = Math.PI * (3 - Math.sqrt(5))
  const degToRad = Math.PI / 180

  let underMinDeg = Infinity
  let underMaxDeg = -Infinity
  let underSumDeg = 0

  // Layer 1: Gap-sealing Fibonacci under-weave (drawn first, depthWrite=false -> zero bare uCanvas gaps)
  for (let i = 0; i < underweaveCount; i++) {
    const y = 1 - ((i + 0.5) / underweaveCount) * 2
    const rLat = Math.sqrt(Math.max(0, 1 - y * y))
    const theta = i * goldenAngle
    const dir = [Math.cos(theta) * rLat, y, Math.sin(theta) * rLat]
    const tang = computeSkyFlowTangent(dir, ringedDir, giantDir)

    const lenDeg = 12.6 + rng() * 2.2
    const widDeg = 9.8 + rng() * 1.4
    const len = radius * lenDeg * degToRad
    const wid = radius * widDeg * degToRad

    if (lenDeg < underMinDeg) underMinDeg = lenDeg
    if (lenDeg > underMaxDeg) underMaxDeg = lenDeg
    underSumDeg += lenDeg

    const elev = Math.abs(y)
    const azWave = 0.5 + 0.5 * Math.sin(theta * 2.0 + y * 3.1)
    const palT = clamp((1 - elev) * 0.55 + azWave * 0.25 + rng() * 0.2, 0, 0.999)
    const col = pickPaletteColor(INNER_SKY_UNDERWEAVE_PALETTE, palT)

    solidBuilder.addStroke({
      pos: [dir[0] * radius, dir[1] * radius, dir[2] * radius],
      dir: tang,
      normal: [-dir[0], -dir[1], -dir[2]],
      len,
      wid,
      color: col,
      emit: 0.02,
      brush: i % 2 === 0 ? 'flat' : 'flat2',
      facing: STROKE_FACING.SURFACE,
      unlit: true,
      nofog: true,
      dome: true,
      solid: true,
      motion: STROKE_MOTION.SWIRL,
      bend: (rng() - 0.5) * 0.14,
      sway: 0.04 + rng() * 0.05,
      seed: rng(),
      delay: 0.01,
      ao: 1.0,
      layerPass: 0,
    })
  }

  // Layer 2: Crisp fine directional brushwork (~1.1°–1.85° angular scale, 3x–4x smaller than exterior sky)
  let fineMinLenDeg = Infinity
  let fineMaxLenDeg = -Infinity
  let fineSumLenDeg = 0
  let fineMinWidDeg = Infinity
  let fineMaxWidDeg = -Infinity
  let fineSumWidDeg = 0

  for (let i = 0; i < fineStrokeCount; i++) {
    // Jittered Fibonacci sphere ensures uniform 360° density with organic hand-painted spacing
    const yBase = 1 - ((i + 0.5) / fineStrokeCount) * 2
    const y = clamp(yBase + (rng() - 0.5) * (2.6 / Math.sqrt(fineStrokeCount)), -0.999, 0.999)
    const rLat = Math.sqrt(Math.max(0, 1 - y * y))
    const theta = i * goldenAngle + (rng() - 0.5) * 0.08
    const dir = [Math.cos(theta) * rLat, y, Math.sin(theta) * rLat]
    const tang = computeSkyFlowTangent(dir, ringedDir, giantDir)

    const lenDeg = 1.08 + rng() * 0.78 // [1.08°, 1.86°], mean ~1.47° (~3.0x–3.8x smaller than exterior)
    const widDeg = lenDeg * (0.32 + rng() * 0.12) // crisp slender directional marks
    const r = radius - 6.0 - rng() * 8.0
    const len = r * lenDeg * degToRad
    const wid = r * widDeg * degToRad

    if (lenDeg < fineMinLenDeg) fineMinLenDeg = lenDeg
    if (lenDeg > fineMaxLenDeg) fineMaxLenDeg = lenDeg
    fineSumLenDeg += lenDeg
    if (widDeg < fineMinWidDeg) fineMinWidDeg = widDeg
    if (widDeg > fineMaxWidDeg) fineMaxWidDeg = widDeg
    fineSumWidDeg += widDeg

    // Rich nocturnal pigment variation: slightly brighter horizon cobalt-teals, deeper zenith ultramarine-violets,
    // and subtle luminous currents swirling around both Celestial Bodies
    const horizonBoost = Math.pow(1.0 - Math.abs(y), 1.45)
    const dRinged = clamp(dir[0] * ringedDir[0] + dir[1] * ringedDir[1] + dir[2] * ringedDir[2], -1, 1)
    const dGiant = clamp(dir[0] * giantDir[0] + dir[1] * giantDir[1] + dir[2] * giantDir[2], -1, 1)
    const celestialAura =
      Math.exp(-Math.pow(Math.acos(dRinged) / 0.38, 2)) * 0.22 +
      Math.exp(-Math.pow(Math.acos(dGiant) / 0.36, 2)) * 0.22
    const currentRibbon = 0.5 + 0.5 * Math.sin(theta * 2.5 + y * 4.0)
    const palT = clamp(
      horizonBoost * 0.42 + currentRibbon * 0.26 + celestialAura + rng() * 0.24,
      0,
      0.999
    )
    const col = pickPaletteColor(INNER_SKY_BRUSHWORK_PALETTE, palT)

    const brushChoice =
      i % 7 === 0 ? 'dryFlat' : i % 5 === 0 ? 'round2' : i % 3 === 0 ? 'flat' : 'flat2'

    solidBuilder.addStroke({
      pos: [dir[0] * r, dir[1] * r, dir[2] * r],
      dir: tang,
      normal: [-dir[0], -dir[1], -dir[2]],
      len,
      wid,
      color: col,
      emit: 0.03 + celestialAura * 0.08,
      brush: brushChoice,
      facing: STROKE_FACING.SURFACE,
      unlit: true,
      nofog: true,
      dome: true,
      solid: false,
      motion: STROKE_MOTION.SWIRL,
      bend: (rng() - 0.5) * 0.24,
      sway: 0.05 + rng() * 0.07,
      seed: rng(),
      delay: 0.01,
      ao: 1.0,
      layerPass: 1,
    })
  }

  // Layer 3: Fine nocturnal nebula filaments sweeping coherently along the sky flow currents
  const nebulaAnchors = [
    normalizeVec3([-0.36, 0.22, -0.9]),
    normalizeVec3([0.52, 0.19, -0.83]),
    normalizeVec3([0.04, 0.44, -0.89]),
    normalizeVec3([-0.68, -0.06, -0.73]),
    normalizeVec3([0.16, 0.14, 0.97]),
    normalizeVec3([-0.55, 0.18, 0.81]),
  ]

  for (let i = 0; i < nebulaCount; i++) {
    const anchor = nebulaAnchors[i % nebulaAnchors.length]
    const spread = 0.12 + rng() * 0.36
    const dir = normalizeVec3([
      anchor[0] + (rng() - 0.5) * spread,
      anchor[1] + (rng() - 0.5) * spread * 0.55,
      anchor[2] + (rng() - 0.5) * spread,
    ])
    const tang = computeSkyFlowTangent(dir, ringedDir, giantDir)
    const r = radius - 16.0 - rng() * 12.0
    const lenDeg = 1.65 + rng() * 1.45
    const widDeg = lenDeg * (0.36 + rng() * 0.16)
    const col = pickPaletteColor(INNER_SKY_NEBULA_PALETTE, rng())

    const isAdditiveWisp = i % 4 === 0
    const targetBuilder = isAdditiveWisp ? additiveBuilder : solidBuilder
    targetBuilder.addStroke({
      pos: [dir[0] * r, dir[1] * r, dir[2] * r],
      dir: tang,
      normal: [-dir[0], -dir[1], -dir[2]],
      len: r * lenDeg * degToRad,
      wid: r * widDeg * degToRad,
      color: col,
      emit: isAdditiveWisp ? 0.22 : 0.08,
      brush: i % 2 === 0 ? 'wash' : 'fan',
      facing: STROKE_FACING.SURFACE,
      unlit: true,
      nofog: true,
      dome: true,
      motion: STROKE_MOTION.SWIRL,
      bend: (rng() - 0.5) * 0.26,
      sway: 0.06 + rng() * 0.08,
      seed: rng(),
      delay: 0.01,
      layerPass: 2,
    })
  }

  // Layer 4: Delicate hand-painted star flecks & subtle concentric Starry Night halos
  for (let i = 0; i < starCount; i++) {
    const y = 1 - ((i + 0.5) / starCount) * 2
    const rLat = Math.sqrt(Math.max(0, 1 - y * y))
    const theta = i * goldenAngle + (rng() - 0.5) * 0.35
    const r = radius - 34.0 - rng() * 24.0
    const pos = [Math.cos(theta) * rLat * r, y * r, Math.sin(theta) * rLat * r]
    const col = pickPaletteColor(INNER_SKY_STAR_PALETTE, rng())
    const isMajor = i < haloStarCount
    const sz = isMajor ? 2.4 + rng() * 1.8 : 1.0 + rng() * 1.4

    additiveBuilder.addStroke({
      pos,
      dir: [1, 0, 0],
      normal: [0, 0, 1],
      len: sz,
      wid: sz,
      color: col,
      emit: isMajor ? 1.05 : 0.65,
      brush: isMajor ? 'dab' : 'dot',
      facing: STROKE_FACING.BILLBOARD,
      unlit: true,
      nofog: true,
      dome: true,
      body: isMajor ? STROKE_BODY.GOLD_LEAF : STROKE_BODY.STANDARD,
      seed: rng(),
      delay: 0.01,
    })

    if (isMajor) {
      const haloR1 = 5.2 + rng() * 3.2
      const haloColor = _tmpColor.set(col).multiplyScalar(0.68).getStyle()
      additiveBuilder.addHaloRing({
        center: pos,
        radius: haloR1,
        count: 9,
        color: haloColor,
        emit: 0.48,
        brush: 'round',
        width: 0.85 + rng() * 0.45,
        arcFill: 0.54,
        speed: (rng() > 0.5 ? 1 : -1) * (0.07 + rng() * 0.1),
        seed: rng(),
        dome: true,
        body: STROKE_BODY.GOLD_LEAF,
      })

      if (i < Math.floor(haloStarCount * 0.42)) {
        additiveBuilder.addHaloRing({
          center: pos,
          radius: haloR1 * 1.65,
          count: 12,
          color: haloColor,
          emit: 0.32,
          brush: 'dryRound',
          width: 0.72 + rng() * 0.38,
          arcFill: 0.46,
          speed: (rng() > 0.5 ? -1 : 1) * (0.05 + rng() * 0.08),
          seed: rng(),
          dome: true,
        })
      }
    }
  }

  return {
    solidBuilder,
    additiveBuilder,
    metrics: {
      radius,
      underweaveCount,
      fineStrokeCount,
      nebulaCount,
      starCount,
      haloStarCount,
      totalSolidStrokes: solidBuilder.count,
      totalGlowStrokes: additiveBuilder.count,
      underweaveAngularLengthDeg: {
        min: underMinDeg,
        max: underMaxDeg,
        mean: underSumDeg / Math.max(1, underweaveCount),
      },
      fineAngularLengthDeg: {
        min: fineMinLenDeg,
        max: fineMaxLenDeg,
        mean: fineSumLenDeg / Math.max(1, fineStrokeCount),
      },
      fineAngularWidthDeg: {
        min: fineMinWidDeg,
        max: fineMaxWidDeg,
        mean: fineSumWidDeg / Math.max(1, fineStrokeCount),
      },
    },
  }
}

/**
 * Verifies 100% spherical brushstroke coverage across sampled unit directions on the full 4π sphere
 * (including +Z behind the Entry Portal and both poles).
 * Uses a conservative inner opaque footprint (0.42 * len, 0.36 * wid) in each stroke's tangent frame.
 */
export function measureSphericalCoverage(
  arrays,
  { sampleCount = 1200, lenCoreFactor = 0.42, widCoreFactor = 0.36 } = {}
) {
  const { count, aPosPart, aDirLen, aNormWid } = arrays
  const strokes = new Array(count)
  for (let i = 0; i < count; i++) {
    const o = i * 4
    const px = aPosPart[o]
    const py = aPosPart[o + 1]
    const pz = aPosPart[o + 2]
    const r = Math.hypot(px, py, pz) || 1
    const ux = px / r
    const uy = py / r
    const uz = pz / r

    const tx = aDirLen[o]
    const ty = aDirLen[o + 1]
    const tz = aDirLen[o + 2]
    const len = aDirLen[o + 3]

    const nx = aNormWid[o]
    const ny = aNormWid[o + 1]
    const nz = aNormWid[o + 2]
    const wid = aNormWid[o + 3]

    // side = normalize(cross(normal, dir))
    let sx = ny * tz - nz * ty
    let sy = nz * tx - nx * tz
    let sz = nx * ty - ny * tx
    const sLen = Math.hypot(sx, sy, sz) || 1
    sx /= sLen
    sy /= sLen
    sz /= sLen

    const halfLenAng = (len * lenCoreFactor) / r
    const halfWidAng = (wid * widCoreFactor) / r
    const maxCos = Math.cos(Math.min(Math.PI * 0.49, Math.hypot(halfLenAng, halfWidAng)))

    strokes[i] = {
      ux,
      uy,
      uz,
      tx,
      ty,
      tz,
      sx,
      sy,
      sz,
      halfLenAng,
      halfWidAng,
      maxCos,
    }
  }

  // Build uniform Fibonacci test directions + canonical cardinal axes (+Z behind portal, -Z, ±X, ±Y)
  const testDirs = [
    [0, 0, 1],
    [0, 0, -1],
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
  ]
  const goldenAngle = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < sampleCount; i++) {
    const y = 1 - ((i + 0.5) / sampleCount) * 2
    const rLat = Math.sqrt(Math.max(0, 1 - y * y))
    const theta = i * goldenAngle + 0.37 // offset phase so test points don't coincide with under-weave centers
    testDirs.push([Math.cos(theta) * rLat, y, Math.sin(theta) * rLat])
  }

  let coveredSamples = 0
  const uncoveredDirections = []

  for (let d = 0; d < testDirs.length; d++) {
    const [dx, dy, dz] = testDirs[d]
    let covered = false
    for (let i = 0; i < count; i++) {
      const st = strokes[i]
      const dot = dx * st.ux + dy * st.uy + dz * st.uz
      if (dot < st.maxCos) continue
      // Project angular offset onto stroke tangent & bitangent
      const ox = dx - st.ux * dot
      const oy = dy - st.uy * dot
      const oz = dz - st.uz * dot
      const uProj = Math.abs(ox * st.tx + oy * st.ty + oz * st.tz)
      const vProj = Math.abs(ox * st.sx + oy * st.sy + oz * st.sz)
      if (uProj <= st.halfLenAng && vProj <= st.halfWidAng) {
        covered = true
        break
      }
    }
    if (covered) {
      coveredSamples++
    } else {
      uncoveredDirections.push([dx, dy, dz])
    }
  }

  return {
    totalSamples: testDirs.length,
    coveredSamples,
    coverageRatio: coveredSamples / Math.max(1, testDirs.length),
    uncoveredDirections,
  }
}
