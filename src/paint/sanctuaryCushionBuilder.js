import * as THREE from 'three'
import { SANCTUARY_PALETTES } from './paintStyleStore.js'
import { SANCTUARY_FAN_LAYOUT, getSanctuaryDioramaYaw } from './sanctuaryFanMath.js'
import {
  STROKE_BODY,
  STROKE_FACING,
  STROKE_MOTION,
  StrokeBuilder,
} from './strokeCloud.js'
import { createSeededRng } from './strokeScatter.js'

export const CUSHION_DEFAULT_STROKE_COUNT = 60
export const CUSHION_MIN_STROKE_COUNT = 48
export const CUSHION_MAX_STROKE_COUNT = 72
export const CUSHION_TARGET_LUMA_MIN = 0.08
export const CUSHION_TARGET_LUMA_MAX = 0.16
export const CUSHION_MAX_ALLOWED_LUMA = 0.22
export const CUSHION_RELIEF = 0.08
export const CUSHION_DEFAULT_OPACITY = 0.46

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))
const _tmpColA = new THREE.Color()
const _tmpColB = new THREE.Color()
const _tmpColC = new THREE.Color()

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v))
}

function hashStringToSeed(str) {
  let h = 2166136261 >>> 0
  const s = String(str || 'sanctuary')
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return (h % 999983) + 17
}

export function linearToSrgbChannel(c) {
  const v = clamp(c, 0, 1)
  if (v <= 0.0031308) return v * 12.92
  return 1.055 * Math.pow(v, 1 / 2.4) - 0.055
}

export function srgbToLinearChannel(c) {
  const v = clamp(c, 0, 1)
  if (v <= 0.04045) return v / 12.92
  return Math.pow((v + 0.055) / 1.055, 2.4)
}

/**
 * Computes perceived sRGB luminance in [0, 1] from a hex color string or [r, g, b] sRGB triplet.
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
 * Derives a calm, low-chroma nocturnal sRGB hex color tinted with the Sanctuary's palette
 * and normalized strictly into the target luminance band [CUSHION_TARGET_LUMA_MIN, CUSHION_TARGET_LUMA_MAX].
 */
export function deriveCushionToneHex(sanctuaryId, targetLuminance = 0.115, coolBias = 0.0) {
  const pal = SANCTUARY_PALETTES[sanctuaryId] || SANCTUARY_PALETTES.origins

  _tmpColA.set(pal.canvasGround || '#141822')
  _tmpColB.set(pal.fogColor || '#131b26')
  _tmpColC.set(pal.skyColor || '#192638')

  // Blend in sRGB space so nocturnal hue balance stays true to the Sanctuary Palette
  const sr =
    linearToSrgbChannel(_tmpColA.r) * 0.52 +
    linearToSrgbChannel(_tmpColB.r) * 0.30 +
    linearToSrgbChannel(_tmpColC.r) * 0.18
  const sg =
    linearToSrgbChannel(_tmpColA.g) * 0.52 +
    linearToSrgbChannel(_tmpColB.g) * 0.30 +
    linearToSrgbChannel(_tmpColC.g) * 0.18
  const sb =
    linearToSrgbChannel(_tmpColA.b) * 0.52 +
    linearToSrgbChannel(_tmpColB.b) * 0.30 +
    linearToSrgbChannel(_tmpColC.b) * 0.18

  // Desaturate slightly toward neutral nocturnal slate so the cushion never competes with foreground chroma
  const baseLuma = Math.max(0.005, 0.2126 * sr + 0.7152 * sg + 0.0722 * sb)
  const desat = 0.42
  let r = sr * (1 - desat) + baseLuma * desat
  let g = sg * (1 - desat) + baseLuma * desat
  let b = sb * (1 - desat) + baseLuma * desat

  // Subtle cool/warm micro-drift across layered brush strokes
  r = Math.max(0.004, r * (1 - coolBias * 0.08))
  g = Math.max(0.004, g * (1 + coolBias * 0.02))
  b = Math.max(0.004, b * (1 + coolBias * 0.10))

  const curLuma = Math.max(0.004, 0.2126 * r + 0.7152 * g + 0.0722 * b)
  const clampedTarget = clamp(targetLuminance, CUSHION_TARGET_LUMA_MIN, CUSHION_TARGET_LUMA_MAX)
  const scale = clampedTarget / curLuma

  const fr = clamp(Math.round(r * scale * 255), 4, 96)
  const fg = clamp(Math.round(g * scale * 255), 4, 96)
  const fb = clamp(Math.round(b * scale * 255), 6, 112)

  return (
    '#' +
    fr.toString(16).padStart(2, '0') +
    fg.toString(16).padStart(2, '0') +
    fb.toString(16).padStart(2, '0')
  )
}

/**
 * Pure deterministic builder for a Sanctuary's 3D atmospheric silhouette cushion.
 *
 * Geometry sits strictly behind the Sanctuary along its local diorama back axis (-Z when
 * rotated by getSanctuaryDioramaYaw(node.id), where +Z points toward the natural visitor approach).
 * Arranged as a shallow concave bowl of ~60 soft layered nocturnal brushstrokes ('wash' and 'fan')
 * that taper smoothly in width, length, and density toward the outer rim so there is never a hard
 * circular disk edge.
 */
export function buildSanctuaryCushionData(node, options = {}) {
  const nodeId = typeof node === 'string' ? node : node?.id || 'origins'
  const fanSpec = SANCTUARY_FAN_LAYOUT[nodeId] || SANCTUARY_FAN_LAYOUT.origins
  const boundingRadius = Number(options.boundingRadius ?? node?.boundingRadius ?? fanSpec?.boundingRadius ?? 12.0)
  const dioramaYaw = Number(options.dioramaYaw ?? node?.dioramaYaw ?? getSanctuaryDioramaYaw(nodeId))

  const strokeCount = clamp(
    Math.round(options.strokeCount ?? CUSHION_DEFAULT_STROKE_COUNT),
    CUSHION_MIN_STROKE_COUNT,
    CUSHION_MAX_STROKE_COUNT
  )
  const seed = Number(options.seed ?? hashStringToSeed(`cushion:${nodeId}`))
  const rng = createSeededRng(seed)

  // Strictly behind the Sanctuary core along local -Z
  const backOffset = -Math.abs(options.backOffset ?? boundingRadius * 1.18 + 3.2)
  const bowlDepth = Math.abs(options.bowlDepth ?? boundingRadius * 0.34)
  const radiusX = Number(options.radiusX ?? boundingRadius * 1.68)
  const radiusY = Number(options.radiusY ?? boundingRadius * 1.32)
  const centerY = Number(options.centerY ?? 0.9)

  // Three concentric soft layers: dense calm core -> mid-swirl bridge -> sparse feathered rim
  const coreCount = Math.round(strokeCount * 0.27)
  const midCount = Math.round(strokeCount * 0.40)
  const rimCount = strokeCount - coreCount - midCount

  const layers = [
    { name: 'core', count: coreCount, rMin: 0.04, rMax: 0.44, zBias: 0.0, lumaLo: 0.088, lumaHi: 0.118, scaleMul: 1.18 },
    { name: 'mid', count: midCount, rMin: 0.36, rMax: 0.76, zBias: -0.9, lumaLo: 0.102, lumaHi: 0.136, scaleMul: 0.96 },
    { name: 'rim', count: rimCount, rMin: 0.68, rMax: 1.0, zBias: -1.8, lumaLo: 0.116, lumaHi: 0.154, scaleMul: 0.68 },
  ]

  const builder = new StrokeBuilder(strokeCount)
  const strokes = []

  let globalIdx = 0
  let minLuma = Infinity
  let maxLuma = -Infinity
  let sumLuma = 0
  let minZ = Infinity
  let maxZ = -Infinity

  for (let li = 0; li < layers.length; li++) {
    const layer = layers[li]
    for (let i = 0; i < layer.count; i++) {
      const frac = (i + 0.5) / Math.max(1, layer.count)
      // Organic golden-angle spiral with seeded angular & radial feathering (prevents circular banding)
      const jitterR = (rng() - 0.5) * 0.14
      const rNorm = clamp(
        layer.rMin + (layer.rMax - layer.rMin) * Math.sqrt(frac) + jitterR,
        0.02,
        1.0
      )
      const angle = globalIdx * GOLDEN_ANGLE + (rng() - 0.5) * 0.42

      const lx = Math.cos(angle) * rNorm * radiusX
      const ly = centerY + Math.sin(angle) * rNorm * radiusY
      // Shallow concave bowl curving gently further into -Z toward the outer rim
      const lz = backOffset + layer.zBias - bowlDepth * rNorm * rNorm - rng() * 1.1

      // Tangential painterly sweep following the elliptical silhouette with gentle organic tilt
      const tx = -Math.sin(angle) * radiusX
      const ty = Math.cos(angle) * radiusY
      const tLen = Math.hypot(tx, ty) || 1
      const tilt = (rng() - 0.5) * 0.34
      const ct = Math.cos(tilt)
      const st = Math.sin(tilt)
      const ux = tx / tLen
      const uy = ty / tLen
      const dirX = ux * ct - uy * st
      const dirY = ux * st + uy * ct
      const dirZ = -0.06 * rNorm

      // Concave bowl normal pointing gently inward toward the Sanctuary (+Z)
      const nx = -Math.cos(angle) * rNorm * 0.24
      const ny = -Math.sin(angle) * rNorm * 0.20
      const nz = 1.0

      // Radial falloff: strokes narrow and shorten smoothly toward the feathered outer rim
      const radialFalloff = 1.0 - 0.48 * rNorm * rNorm
      const baseLen = boundingRadius * (0.64 + rng() * 0.32) * layer.scaleMul * radialFalloff
      const baseWid = boundingRadius * (0.34 + rng() * 0.16) * layer.scaleMul * radialFalloff

      const targetLuma = layer.lumaLo + (layer.lumaHi - layer.lumaLo) * rng()
      const coolBias = (rng() - 0.5) * 0.7
      const color = deriveCushionToneHex(nodeId, targetLuma, coolBias)
      const luminance = computeSrgbLuminance(color)

      // Soft feathered brushes (>= index 12 so Palette Knife mode never converts them to hard knife smears)
      const brush = layer.name === 'rim' && i % 2 === 1 ? 'fan' : 'wash'
      const bend = (rng() - 0.5) * 0.24
      const strokeSeed = rng()

      builder.addStroke({
        pos: [lx, ly, lz],
        dir: [dirX, dirY, dirZ],
        normal: [nx, ny, nz],
        len: baseLen,
        wid: baseWid,
        color,
        emit: 0.0,
        brush,
        facing: STROKE_FACING.SURFACE,
        unlit: true,
        nofog: true,
        motion: STROKE_MOTION.NONE,
        body: STROKE_BODY.STANDARD,
        dome: true,
        portalClip: true,
        pressure: 0.0,
        bend,
        lift: 0.0,
        sway: 0.0,
        aux: angle,
        seed: strokeSeed,
        delay: 0.01,
        grow: 0.05,
        ao: 1.0,
        layerPass: li,
      })

      strokes.push({
        pos: [lx, ly, lz],
        dir: [dirX, dirY, dirZ],
        normal: [nx, ny, nz],
        len: baseLen,
        wid: baseWid,
        color,
        luminance,
        rNorm,
        radialFalloff,
        layer: layer.name,
        brush,
        isDome: true,
        soft: true,
        portalClip: true,
      })

      if (luminance < minLuma) minLuma = luminance
      if (luminance > maxLuma) maxLuma = luminance
      sumLuma += luminance
      if (lz < minZ) minZ = lz
      if (lz > maxZ) maxZ = lz

      globalIdx++
    }
  }

  return {
    nodeId,
    seed,
    strokeCount: builder.count,
    dioramaYaw,
    boundingRadius,
    backOffset,
    bowlDepth,
    radiusX,
    radiusY,
    centerY,
    flags: Object.freeze({
      isDome: true,
      soft: true,
      portalClip: true,
      unlit: true,
      nofog: true,
    }),
    materialConfig: Object.freeze({
      mode: 'translucent',
      transparent: true,
      depthTest: true,
      depthWrite: false,
      opacity: options.opacity ?? CUSHION_DEFAULT_OPACITY,
      relief: options.relief ?? CUSHION_RELIEF,
      gloss: 0.0,
      height: CUSHION_RELIEF,
      portalClip: true,
      isDome: true,
      soft: true,
    }),
    luminanceRange: Object.freeze({
      min: minLuma,
      max: maxLuma,
      mean: builder.count > 0 ? sumLuma / builder.count : 0,
    }),
    zRange: Object.freeze({
      min: minZ,
      max: maxZ,
    }),
    strokes,
    arrays: builder.toArrays(),
    buildGeometry: () => builder.buildGeometry(),
  }
}

/**
 * Convenience helper that builds and returns the InstancedBufferGeometry for a Sanctuary cushion.
 */
export function createSanctuaryCushionGeometry(node, options = {}) {
  return buildSanctuaryCushionData(node, options).buildGeometry()
}
