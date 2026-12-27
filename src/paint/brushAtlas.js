import * as THREE from 'three'

export const ATLAS_COLS = 4
export const ATLAS_ROWS = 4
export const CELL_WIDTH = 512
export const CELL_HEIGHT = 256
export const ATLAS_WIDTH = ATLAS_COLS * CELL_WIDTH
export const ATLAS_HEIGHT = ATLAS_ROWS * CELL_HEIGHT

export const BRUSH_NAMES = [
  'round',
  'round2',
  'flat',
  'flat2',
  'dryFlat',
  'dryRound',
  'dab',
  'dab2',
  'knife',
  'knife2',
  'liner',
  'blade',
  'fan',
  'splat',
  'wash',
  'dot',
]

export const BRUSH_INDEX = Object.freeze(
  Object.fromEntries(BRUSH_NAMES.map((name, idx) => [name, idx]))
)

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x
}

function smoothstep(e0, e1, x) {
  if (e0 === e1) return x < e0 ? 0 : 1
  const t = clamp01((x - e0) / (e1 - e0))
  return t * t * (3 - 2 * t)
}

function hash1(n, seed) {
  let x = (Math.imul(n | 0, 374761393) + Math.imul(seed | 0, 668265263)) | 0
  x = Math.imul(x ^ (x >>> 13), 1274126177)
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296
}

function hash2(ix, iy, seed) {
  let x =
    (Math.imul(ix | 0, 374761393) +
      Math.imul(iy | 0, 668265263) +
      Math.imul(seed | 0, 2147483647)) |
    0
  x = Math.imul(x ^ (x >>> 13), 1274126177)
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296
}

function noise1(x, seed) {
  const i = Math.floor(x)
  const f = x - i
  const u = f * f * (3 - 2 * f)
  const a = hash1(i, seed)
  const b = hash1(i + 1, seed)
  return a + (b - a) * u
}

function noise2(x, y, seed) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)
  const n00 = hash2(ix, iy, seed)
  const n10 = hash2(ix + 1, iy, seed)
  const n01 = hash2(ix, iy + 1, seed)
  const n11 = hash2(ix + 1, iy + 1, seed)
  const nx0 = n00 + (n10 - n00) * ux
  const nx1 = n01 + (n11 - n01) * ux
  return nx0 + (nx1 - nx0) * uy
}

function fbm2(x, y, seed, octaves = 3) {
  let sum = 0
  let amp = 0.5
  let freq = 1
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2(x * freq, y * freq, seed + i * 79)
    freq *= 2.02
    amp *= 0.5
  }
  return sum
}

/**
 * Per-Brush-Tip physical profile descriptors.
 * All 16 Brush Tips produce binary 0/1 core coverage (later smoothed strictly by a 3x3 [1,2,1]
 * edge anti-aliasing kernel + 5-texel cell border fade) so ~98% of the stroke interior has
 * alpha == 1.0, eliminating 4x MSAA alphaToCoverage screen-door dithering.
 */
function getBrushProfile(brushIdx) {
  switch (brushIdx) {
    case 0: // round
      return {
        kind: 'bristle',
        nb: 22,
        halfWidth: 0.78,
        startBase: 0.06,
        endBase: 0.93,
        tipTaperStart: 0.24,
        tipTaperEnd: 0.28,
        taperPow: 0.44,
        grooveDepth: 0.09,
        lipPower: 0.20,
        lipExp: 5,
        endBeadPower: 0.18,
        ragStart: 0.035,
        ragEnd: 0.055,
        streakContrast: 0.48,
      }
    case 1: // round2 (expressive painter's round)
      return {
        kind: 'bristle',
        nb: 16,
        halfWidth: 0.80,
        startBase: 0.06,
        endBase: 0.93,
        tipTaperStart: 0.22,
        tipTaperEnd: 0.30,
        taperPow: 0.46,
        grooveDepth: 0.13,
        lipPower: 0.24,
        lipExp: 5,
        endBeadPower: 0.22,
        ragStart: 0.055,
        ragEnd: 0.085,
        streakContrast: 0.62,
      }
    case 2: // flat (creamy hog-bristle flat)
      return {
        kind: 'bristle',
        nb: 24,
        halfWidth: 0.86,
        startBase: 0.045,
        endBase: 0.945,
        tipTaperStart: 0.08,
        tipTaperEnd: 0.10,
        taperPow: 0.26,
        grooveDepth: 0.11,
        lipPower: 0.30,
        lipExp: 5,
        endBeadPower: 0.16,
        ragStart: 0.035,
        ragEnd: 0.055,
        streakContrast: 0.56,
      }
    case 3: // flat2 (broad painterly flat)
      return {
        kind: 'bristle',
        nb: 18,
        halfWidth: 0.88,
        startBase: 0.05,
        endBase: 0.94,
        tipTaperStart: 0.09,
        tipTaperEnd: 0.13,
        taperPow: 0.24,
        grooveDepth: 0.14,
        lipPower: 0.34,
        lipExp: 5,
        endBeadPower: 0.20,
        ragStart: 0.05,
        ragEnd: 0.075,
        streakContrast: 0.66,
      }
    case 4: // dryFlat (solid-core multi-ribbon split bristle flat, zero porous holes)
      return {
        kind: 'ribbon',
        nb: 20,
        ribbons: 5,
        splitStart: 0.50,
        gapRatio: 0.22,
        halfWidth: 0.85,
        startBase: 0.05,
        endBase: 0.94,
        tipTaperStart: 0.09,
        tipTaperEnd: 0.16,
        taperPow: 0.28,
        grooveDepth: 0.14,
        lipPower: 0.26,
        lipExp: 5,
        endBeadPower: 0.12,
        ragStart: 0.05,
        ragEnd: 0.10,
        streakContrast: 0.68,
      }
    case 5: // dryRound (solid-core multi-ribbon tapered round, zero porous holes)
      return {
        kind: 'ribbon',
        nb: 16,
        ribbons: 4,
        splitStart: 0.48,
        gapRatio: 0.24,
        halfWidth: 0.78,
        startBase: 0.06,
        endBase: 0.93,
        tipTaperStart: 0.20,
        tipTaperEnd: 0.26,
        taperPow: 0.44,
        grooveDepth: 0.14,
        lipPower: 0.20,
        lipExp: 5,
        endBeadPower: 0.12,
        ragStart: 0.055,
        ragEnd: 0.11,
        streakContrast: 0.66,
      }
    case 6: // dab (thick creamy impasto tache)
      return {
        kind: 'bristle',
        nb: 16,
        halfWidth: 0.82,
        startBase: 0.14,
        endBase: 0.86,
        tipTaperStart: 0.28,
        tipTaperEnd: 0.28,
        taperPow: 0.48,
        grooveDepth: 0.08,
        lipPower: 0.28,
        lipExp: 5,
        endBeadPower: 0.28,
        ragStart: 0.04,
        ragEnd: 0.055,
        streakContrast: 0.52,
      }
    case 7: // dab2 (loaded sculpted touch)
      return {
        kind: 'bristle',
        nb: 14,
        halfWidth: 0.84,
        startBase: 0.15,
        endBase: 0.85,
        tipTaperStart: 0.30,
        tipTaperEnd: 0.25,
        taperPow: 0.46,
        grooveDepth: 0.10,
        lipPower: 0.32,
        lipExp: 5,
        endBeadPower: 0.32,
        ragStart: 0.05,
        ragEnd: 0.065,
        streakContrast: 0.60,
      }
    case 8: // knife (creamy planar palette-knife smear with crisp |v|^9 impasto lip)
      return {
        kind: 'knife',
        nb: 10,
        halfWidth: 0.86,
        startBase: 0.04,
        endBase: 0.95,
        tipTaperStart: 0.045,
        tipTaperEnd: 0.06,
        taperPow: 0.16,
        grooveDepth: 0.025,
        lipPower: 0.40,
        lipExp: 9,
        endBeadPower: 0.26,
        ragStart: 0.015,
        ragEnd: 0.025,
        streakContrast: 0.72,
        bevelAngle: 0.025,
      }
    case 9: // knife2 (angled planar palette-knife blade, solid core)
      return {
        kind: 'knife',
        nb: 12,
        halfWidth: 0.84,
        startBase: 0.045,
        endBase: 0.94,
        tipTaperStart: 0.05,
        tipTaperEnd: 0.09,
        taperPow: 0.18,
        grooveDepth: 0.04,
        lipPower: 0.38,
        lipExp: 9,
        endBeadPower: 0.24,
        ragStart: 0.025,
        ragEnd: 0.045,
        streakContrast: 0.76,
        bevelAngle: -0.055,
      }
    case 10: // liner (clean calligraphic rigger)
      return {
        kind: 'bristle',
        nb: 12,
        halfWidth: 0.42,
        startBase: 0.035,
        endBase: 0.965,
        tipTaperStart: 0.18,
        tipTaperEnd: 0.22,
        taperPow: 0.44,
        grooveDepth: 0.06,
        lipPower: 0.16,
        lipExp: 5,
        endBeadPower: 0.12,
        ragStart: 0.02,
        ragEnd: 0.03,
        streakContrast: 0.40,
      }
    case 11: // blade (tapering lancet for cypresses, grasses, petals)
      return {
        kind: 'blade',
        nb: 16,
        halfWidth: 0.80,
        startBase: 0.04,
        endBase: 0.955,
        tipTaperStart: 0.14,
        tipTaperEnd: 0.62,
        taperPow: 0.42,
        grooveDepth: 0.08,
        lipPower: 0.20,
        lipExp: 5,
        endBeadPower: 0.10,
        ragStart: 0.025,
        ragEnd: 0.035,
        streakContrast: 0.50,
      }
    case 12: // fan (splayed solid-core bristle fingers)
      return {
        kind: 'fan',
        nb: 18,
        ribbons: 7,
        splitStart: 0.36,
        gapRatio: 0.30,
        halfWidth: 0.88,
        startBase: 0.07,
        endBase: 0.94,
        tipTaperStart: 0.18,
        tipTaperEnd: 0.24,
        taperPow: 0.36,
        grooveDepth: 0.12,
        lipPower: 0.18,
        lipExp: 5,
        endBeadPower: 0.12,
        ragStart: 0.04,
        ragEnd: 0.09,
        streakContrast: 0.62,
      }
    case 13:
      return { kind: 'splat' }
    case 14:
      return { kind: 'wash' }
    case 15:
      return { kind: 'dot' }
    default:
      return getBrushProfile(0)
  }
}

function buildCellBuffers(brushIdx, seed) {
  const bSeed = seed + brushIdx * 997
  const profile = getBrushProfile(brushIdx)
  const count = CELL_WIDTH * CELL_HEIGHT

  const rawH = new Float32Array(count)
  const rawA = new Float32Array(count)
  const rawB = new Float32Array(count)

  // Special non-linear organic tips (splat, wash, dot) — all strictly binary 0/1 core
  if (profile.kind === 'splat' || profile.kind === 'wash' || profile.kind === 'dot') {
    const sats = []
    if (profile.kind === 'splat') {
      for (let d = 0; d < 7; d++) {
        const da = hash1(d * 13 + 1, bSeed) * Math.PI * 2
        const dr = 0.62 + hash1(d * 17 + 3, bSeed) * 0.42
        const dRad = 0.08 + hash1(d * 23 + 5, bSeed) * 0.11
        sats.push({
          x: Math.cos(da) * dr * 1.22,
          y: Math.sin(da) * dr * 0.82,
          r: dRad,
        })
      }
    }

    for (let cy = 0; cy < CELL_HEIGHT; cy++) {
      const vNorm = ((cy + 0.5) / CELL_HEIGHT) * 2.0 - 1.0
      const rowOff = cy * CELL_WIDTH
      for (let cx = 0; cx < CELL_WIDTH; cx++) {
        const u = (cx + 0.5) / CELL_WIDTH
        const i = rowOff + cx

        if (profile.kind === 'splat') {
          const x = (u - 0.5) * 2.2
          const y = vNorm * 1.15
          const ang = Math.atan2(y, x)
          const rad = Math.hypot(x, y)
          const lobe =
            0.62 +
            0.20 * noise1(ang * 3.1 + 4.0, bSeed) +
            0.10 * noise1(ang * 6.8, bSeed + 17)
          let inside = rad <= lobe
          let radialNorm = clamp01(rad / Math.max(0.05, lobe))
          if (!inside) {
            for (let d = 0; d < sats.length; d++) {
              const s = sats[d]
              const dr = Math.hypot(x - s.x, y - s.y)
              if (dr <= s.r) {
                inside = true
                radialNorm = clamp01(dr / s.r)
                break
              }
            }
          }
          const gran = fbm2(u * 6.5, vNorm * 3.5, bSeed + 51, 2)
          rawA[i] = inside ? 1.0 : 0.0
          if (inside) {
            const B = clamp01(1.0 - radialNorm)
            const dome =
              0.55 +
              0.45 * Math.pow(Math.sin(Math.PI * clamp01(0.5 * (1.0 + (1.0 - radialNorm)))), 0.6)
            const rim = Math.pow(radialNorm, 5) * 0.24
            rawH[i] = clamp01((dome * (0.76 + 0.14 * gran) + rim) * 0.92 + 0.04 * B)
          }
          rawB[i] = clamp01(0.32 + 0.44 * gran)
        } else if (profile.kind === 'wash') {
          const x = (u - 0.5) * 2.04
          const y = vNorm * 1.08
          const warp = (fbm2(u * 4.2, vNorm * 2.8, bSeed + 11, 2) - 0.5) * 0.22
          const rad = Math.hypot(x, y) + warp
          const limit = 0.84
          const inside = rad <= limit
          const radialNorm = clamp01(rad / limit)
          const gran = fbm2(u * 7.0, vNorm * 3.8, bSeed + 37, 2)
          rawA[i] = inside ? 1.0 : 0.0
          if (inside) {
            const rimPool = Math.pow(radialNorm, 5) * 0.30
            rawH[i] = clamp01(0.28 + 0.16 * gran + rimPool)
          }
          rawB[i] = clamp01(0.24 + 0.54 * gran + 0.12 * Math.pow(radialNorm, 3))
        } else {
          // dot
          const x = (u - 0.5) * 2.12
          const y = vNorm * 1.08
          const warp = (noise2(u * 5.0, vNorm * 3.5, bSeed + 19) - 0.5) * 0.09
          const rad = Math.hypot(x, y) + warp
          const limit = 0.84
          const inside = rad <= limit
          const radialNorm = clamp01(rad / limit)
          const softVar = noise2(u * 6.0, vNorm * 4.0, bSeed + 41)
          rawA[i] = inside ? 1.0 : 0.0
          if (inside) {
            const dome =
              0.55 +
              0.45 * Math.pow(Math.sin(Math.PI * clamp01(0.5 * (1.0 - radialNorm) + 0.5)), 0.6)
            const rim = Math.pow(radialNorm, 5) * 0.20
            rawH[i] = clamp01(dome * 0.82 + rim)
          }
          rawB[i] = clamp01(0.36 + 0.36 * softVar + 0.14 * (1.0 - radialNorm))
        }
      }
    }
    return { rawH, rawA, rawB }
  }

  // Precompute nb discrete bristles for bristle / ribbon / blade / fan / knife tips
  const nb = profile.nb
  const bristleStart = new Float32Array(nb)
  const bristleEnd = new Float32Array(nb)
  const bristleTone = new Float32Array(nb)
  const bristleGroove = new Float32Array(nb)

  for (let b = 0; b < nb; b++) {
    const r0 = hash1(b * 19 + 3, bSeed + 11)
    const r1 = hash1(b * 29 + 7, bSeed + 23)
    const r2 = hash1(b * 37 + 13, bSeed + 41)
    const r3 = hash1(b * 43 + 17, bSeed + 59)
    const vCenter = ((b + 0.5) / nb) * 2.0 - 1.0
    const edgeRound = vCenter * vCenter * (profile.kind === 'knife' ? 0.008 : 0.035)
    const bevelShift = profile.bevelAngle ? vCenter * profile.bevelAngle : 0.0

    bristleStart[b] = clamp01(
      profile.startBase + edgeRound + (r0 - 0.45) * profile.ragStart - bevelShift * 0.5
    )
    bristleEnd[b] = clamp01(
      profile.endBase - edgeRound - (1.0 - r1) * profile.ragEnd + bevelShift
    )
    bristleTone[b] = 0.5 + (r2 - 0.5) * (0.75 + profile.streakContrast * 0.55)
    bristleGroove[b] = 0.72 + 0.56 * r3
  }

  for (let cy = 0; cy < CELL_HEIGHT; cy++) {
    const vNorm = ((cy + 0.5) / CELL_HEIGHT) * 2.0 - 1.0
    const rowOff = cy * CELL_WIDTH

    for (let cx = 0; cx < CELL_WIDTH; cx++) {
      const u = (cx + 0.5) / CELL_WIDTH
      const idx = rowOff + cx

      let widthEnv = 1.0
      if (profile.kind === 'blade') {
        const baseIn = smoothstep(0.0, profile.tipTaperStart, u)
        const tipOut = Math.pow(clamp01(1.0 - smoothstep(0.20, 0.96, u)), 1.22)
        widthEnv = Math.max(0.055, baseIn * (0.10 + 0.90 * tipOut))
      } else if (profile.kind === 'fan') {
        widthEnv = 0.40 + 0.60 * smoothstep(0.04, 0.84, u)
      } else {
        const sIn = smoothstep(0.0, profile.tipTaperStart, u)
        const eOut = 1.0 - smoothstep(1.0 - profile.tipTaperEnd, 1.0, u)
        widthEnv = Math.pow(clamp01(sIn * eOut), profile.taperPow)
      }

      const edgeWave =
        profile.kind === 'knife'
          ? 0.0
          : (noise1(u * 4.5 + (vNorm >= 0 ? 11.3 : 27.1), bSeed + 83) - 0.5) * 0.055
      const effHalfW = Math.max(0.03, (profile.halfWidth + edgeWave) * widthEnv)
      const vLocal = vNorm / effHalfW
      const avLocal = Math.abs(vLocal)

      if (avLocal > 1.0) {
        rawA[idx] = 0.0
        rawH[idx] = 0.0
        rawB[idx] = 0.5
        continue
      }

      const bCoord = clamp01(0.5 * (vLocal + 1.0)) * nb
      const bi = Math.min(nb - 1, Math.max(0, Math.floor(bCoord)))
      const bFrac = bCoord - bi

      const bStart = bristleStart[bi]
      const bEnd = Math.max(bStart + 0.08, bristleEnd[bi])

      let inside = u >= bStart && u <= bEnd

      if (inside && (profile.kind === 'ribbon' || profile.kind === 'fan')) {
        const splitAmt = smoothstep(profile.splitStart, 0.96, u)
        if (splitAmt > 0.02) {
          const ribbons = profile.ribbons
          const rCoord = clamp01(0.5 * (vLocal + 1.0)) * ribbons
          const ri = Math.min(ribbons - 1, Math.floor(rCoord))
          const rFrac = rCoord - ri
          const rJitter = (hash1(ri * 31 + 5, bSeed + 107) - 0.5) * 0.08
          const halfGap = profile.gapRatio * 0.5 * splitAmt
          const distToSeam = Math.min(rFrac, 1.0 - rFrac)
          if (ri > 0 && rFrac + rJitter < halfGap) inside = false
          if (ri < ribbons - 1 && 1.0 - rFrac - rJitter < halfGap) inside = false
          if (distToSeam < halfGap * 0.45 && ri > 0 && ri < ribbons - 1 && splitAmt > 0.65) {
            inside = false
          }
        }
      }

      const alongVar = (noise1(u * 3.0 + bi * 1.9, bSeed + 149) - 0.5) * 0.16
      const streak =
        profile.kind === 'knife'
          ? 0.5 +
            (fbm2(u * 2.8 + vNorm * 0.6, vNorm * 3.6, bSeed + 131, 2) - 0.5) *
              (0.75 + profile.streakContrast * 0.5)
          : bristleTone[bi] + alongVar
      rawB[idx] = clamp01(streak)

      if (!inside) {
        rawA[idx] = 0.0
        rawH[idx] = 0.0
        continue
      }

      rawA[idx] = 1.0

      const B = clamp01(0.5 * (vLocal + 1.0))
      const sinB = Math.max(0.0, Math.sin(Math.PI * B))
      const roundedCross = 0.55 + 0.45 * Math.pow(sinB, 0.6)

      const grooveWave = Math.sin(Math.PI * bFrac)
      const internalGroove = 1.0 - profile.grooveDepth * bristleGroove[bi] * (1.0 - grooveWave)

      let patchLoad = 1.0
      if (profile.kind === 'knife') {
        const patch = fbm2(u * 3.0, vNorm * 2.2, bSeed + 173, 2)
        patchLoad = 0.84 + 0.20 * patch
      }

      const perimLip = Math.pow(avLocal, profile.lipExp) * profile.lipPower

      const uLocal = clamp01((u - bStart) / Math.max(0.05, bEnd - bStart))
      const sinU = Math.max(0.0, Math.sin(Math.PI * uLocal))
      const longBody = 0.78 + 0.22 * Math.pow(sinU, 0.42)
      const endBead =
        Math.exp(-Math.pow((uLocal - 0.90) / 0.075, 2)) *
        profile.endBeadPower *
        (0.60 + 0.40 * roundedCross)

      const h = roundedCross * internalGroove * patchLoad * longBody * 0.76 + perimLip + endBead
      rawH[idx] = clamp01(h)
    }
  }

  return { rawH, rawA, rawB }
}

/**
 * Separable 3x3 [1, 2, 1] edge anti-aliasing kernel (~1.5 texels).
 * Any interior pixel whose 3x3 neighborhood is 1.0 remains identically 1.0 (~98% solid core).
 */
function blur3x3Kernel121(src, width, height) {
  const tmp = new Float32Array(width * height)
  const dst = new Float32Array(width * height)

  for (let y = 0; y < height; y++) {
    const row = y * width
    for (let x = 0; x < width; x++) {
      const xm = x > 0 ? x - 1 : 0
      const xp = x < width - 1 ? x + 1 : width - 1
      tmp[row + x] = (src[row + xm] + src[row + x] * 2.0 + src[row + xp]) * 0.25
    }
  }

  for (let y = 0; y < height; y++) {
    const ym = (y > 0 ? y - 1 : 0) * width
    const y0 = y * width
    const yp = (y < height - 1 ? y + 1 : height - 1) * width
    for (let x = 0; x < width; x++) {
      dst[y0 + x] = (tmp[ym + x] + tmp[y0 + x] * 2.0 + tmp[yp + x]) * 0.25
    }
  }

  return dst
}

/**
 * Deterministically synthesizes the 2048x1024 (4x4 grid of 512x256 cells) solid-core creamy Brush Tip atlas.
 * Channels:
 * - R: creamy rounded impasto height + coherent micro-grooves + outer perimeter lip
 * - G: solid-core binary coverage smoothed only by 3x3 [1,2,1] AA + 5-texel cell border fade
 * - B: per-bristle coherent tone/streak variation (0..1)
 * - A: 255
 */
export function generateBrushAtlasData(seed = 2048) {
  const data = new Uint8Array(ATLAS_WIDTH * ATLAS_HEIGHT * 4)

  for (let brushIdx = 0; brushIdx < 16; brushIdx++) {
    const col = brushIdx % ATLAS_COLS
    const row = Math.floor(brushIdx / ATLAS_COLS)
    const x0 = col * CELL_WIDTH
    const y0 = row * CELL_HEIGHT

    const { rawH, rawA, rawB } = buildCellBuffers(brushIdx, seed)
    const aaA = blur3x3Kernel121(rawA, CELL_WIDTH, CELL_HEIGHT)
    const aaH = blur3x3Kernel121(rawH, CELL_WIDTH, CELL_HEIGHT)

    for (let cy = 0; cy < CELL_HEIGHT; cy++) {
      const py = y0 + cy
      const atlasRowOff = py * ATLAS_WIDTH
      const cellRowOff = cy * CELL_WIDTH
      const distY = Math.min(cy, CELL_HEIGHT - 1 - cy)

      for (let cx = 0; cx < CELL_WIDTH; cx++) {
        const distX = Math.min(cx, CELL_WIDTH - 1 - cx)
        const edgeDist = Math.min(distX, distY)
        const borderFade = edgeDist >= 5 ? 1.0 : smoothstep(0, 5, edgeDist)

        const ci = cellRowOff + cx
        const g = clamp01(aaA[ci] * borderFade)
        const r = clamp01(aaH[ci] * borderFade * (g >= 0.99 ? 1.0 : Math.min(1.0, g * 1.15)))
        const b = clamp01(rawB[ci])

        const ai = (atlasRowOff + x0 + cx) * 4
        data[ai] = Math.round(r * 255)
        data[ai + 1] = Math.round(g * 255)
        data[ai + 2] = Math.round(b * 255)
        data[ai + 3] = 255
      }
    }
  }

  return {
    data,
    width: ATLAS_WIDTH,
    height: ATLAS_HEIGHT,
    cols: ATLAS_COLS,
    rows: ATLAS_ROWS,
    cellWidth: CELL_WIDTH,
    cellHeight: CELL_HEIGHT,
  }
}

export function createBrushAtlasTexture(seed = 2048) {
  const { data, width, height } = generateBrushAtlasData(seed)
  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.UnsignedByteType)
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = 8
  tex.colorSpace = THREE.NoColorSpace
  tex.flipY = false
  tex.needsUpdate = true
  return tex
}

let sharedBrushAtlas = null

export function getSharedBrushAtlas() {
  if (!sharedBrushAtlas) {
    sharedBrushAtlas = createBrushAtlasTexture(2048)
  }
  return sharedBrushAtlas
}

export function disposeSharedBrushAtlas() {
  if (sharedBrushAtlas) {
    sharedBrushAtlas.dispose()
    sharedBrushAtlas = null
  }
}

/**
 * Generates a tileable 512x512 procedural plain-weave linen canvas texture.
 * - R: woven thread height (warp over/under weft + natural slub variation)
 * - G: fine cotton/linen fiber micro-grain
 * - B: warm cold-press paper granulation (used by Watercolour style)
 * - A: 255
 */
export function generateCanvasWeaveData(size = 512, seed = 4201) {
  const data = new Uint8Array(size * size * 4)
  const threadPairs = 64
  const twoPi = Math.PI * 2

  for (let y = 0; y < size; y++) {
    const ty = y / size
    const wy = ty * threadPairs
    const weftIdx = Math.floor(wy)
    const weftSlub = 0.88 + 0.24 * hash1(weftIdx % threadPairs, seed + 17)
    const rowOff = y * size

    for (let x = 0; x < size; x++) {
      const tx = x / size
      const wx = tx * threadPairs
      const warpIdx = Math.floor(wx)
      const warpSlub = 0.88 + 0.24 * hash1(warpIdx % threadPairs, seed + 53)

      const warpProfile = Math.pow(Math.abs(Math.sin(wx * Math.PI)), 0.72) * warpSlub
      const weftProfile = Math.pow(Math.abs(Math.sin(wy * Math.PI)), 0.72) * weftSlub
      const overUnder = Math.cos(wx * Math.PI) * Math.cos(wy * Math.PI)

      const warpH = warpProfile * (0.56 + 0.34 * overUnder)
      const weftH = weftProfile * (0.56 - 0.34 * overUnder)
      const baseWeave = Math.max(warpH, weftH)

      const macro =
        0.5 +
        0.22 * Math.sin(tx * twoPi * 3 + ty * twoPi * 2 + 0.7) +
        0.16 * Math.cos(tx * twoPi * 5 - ty * twoPi * 4 + 1.9) +
        0.12 * Math.sin(tx * twoPi * 7 + ty * twoPi * 6 + 3.1)

      const grain = hash2(x, y, seed + 101) * 0.55 + hash2(x >> 1, y >> 1, seed + 197) * 0.45

      const paper =
        0.5 +
        0.24 * Math.sin(tx * twoPi * 11 + Math.cos(ty * twoPi * 9)) +
        0.18 * Math.cos(ty * twoPi * 13 - Math.sin(tx * twoPi * 8)) +
        0.14 * (grain - 0.5)

      const h = clamp01(baseWeave * 0.76 + macro * 0.16 + grain * 0.08)
      const idx = (rowOff + x) * 4
      data[idx] = Math.round(h * 255)
      data[idx + 1] = Math.round(clamp01(grain) * 255)
      data[idx + 2] = Math.round(clamp01(paper) * 255)
      data[idx + 3] = 255
    }
  }

  return { data, width: size, height: size }
}

export function createCanvasWeaveTexture(size = 512, seed = 4201) {
  const { data, width, height } = generateCanvasWeaveData(size, seed)
  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.UnsignedByteType)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.generateMipmaps = true
  tex.colorSpace = THREE.NoColorSpace
  tex.flipY = false
  tex.needsUpdate = true
  return tex
}
