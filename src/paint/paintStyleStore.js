import { useSyncExternalStore } from 'react'
import * as THREE from 'three'

export const PAINT_STYLE_IDS = Object.freeze([
  'impasto',
  'swirl',
  'palette-knife',
  'watercolour',
  'gold-leaf',
])

export const RECOMMENDED_SANCTUARY_STYLES = Object.freeze({
  origins: 'gold-leaf',
  tech: 'palette-knife',
  'python-ai': 'impasto',
  aya: 'gold-leaf',
  'data-science': 'impasto',
  valenhack: 'swirl',
  datahelper: 'palette-knife',
})

export const PAINT_STYLES = Object.freeze({
  impasto: {
    id: 'impasto',
    label: 'Impasto',
    shortLabel: 'Impasto',
    description: 'Creamy sculpted oil brushwork with cohesive bristle sheen and clean impasto catch-lights',
    stroke: {
      uHeight: 0.92,
      uRelief: 1.05,
      uMicro: 0.34,
      uGloss: 0.36,
      uTwoTone: 0.42,
      uStreak: 0.28,
      uWash: 0.0,
      uKnifeBias: 0.0,
      uSwirlAmp: 0.24,
      uGoldBoost: 0.14,
      uDabScale: 1.0,
      uInkLine: 0.22,
    },
    composite: {
      uCanvas: [0.068, 0.062, 0.072],
      uWeaveStrength: 0.26,
      uWeaveScale: 1.0,
      uImpastoRelief: 0.96,
      uCreviceAO: 0.26,
      uCompositeGloss: 0.24,
      uBloomStrength: 0.50,
      uRayStrength: 0.24,
      uContourStrength: 0.08,
      uSaturation: 1.12,
      uExposure: 1.05,
      uWarmPaper: 0.0,
    },
  },
  swirl: {
    id: 'swirl',
    label: 'Swirl',
    shortLabel: 'Swirl',
    description: 'Expressive flowing Van Gogh rhythm with smooth two-tone pigment splits and star halos',
    stroke: {
      uHeight: 1.02,
      uRelief: 1.18,
      uMicro: 0.38,
      uGloss: 0.34,
      uTwoTone: 0.62,
      uStreak: 0.42,
      uWash: 0.0,
      uKnifeBias: 0.0,
      uSwirlAmp: 0.85,
      uGoldBoost: 0.20,
      uDabScale: 1.03,
      uInkLine: 0.44,
    },
    composite: {
      uCanvas: [0.055, 0.062, 0.095],
      uWeaveStrength: 0.30,
      uWeaveScale: 1.08,
      uImpastoRelief: 1.10,
      uCreviceAO: 0.30,
      uCompositeGloss: 0.26,
      uBloomStrength: 0.60,
      uRayStrength: 0.30,
      uContourStrength: 0.18,
      uSaturation: 1.22,
      uExposure: 1.07,
      uWarmPaper: 0.0,
    },
  },
  'palette-knife': {
    id: 'palette-knife',
    label: 'Palette Knife',
    shortLabel: 'Knife',
    description: 'Bold planar palette-knife smears with crisp bevelled perimeter lips and clean chromatic splits',
    stroke: {
      uHeight: 1.14,
      uRelief: 1.26,
      uMicro: 0.36,
      uGloss: 0.46,
      uTwoTone: 0.76,
      uStreak: 0.48,
      uWash: 0.0,
      uKnifeBias: 1.0,
      uSwirlAmp: 0.10,
      uGoldBoost: 0.16,
      uDabScale: 1.05,
      uInkLine: 0.32,
    },
    composite: {
      uCanvas: [0.078, 0.068, 0.064],
      uWeaveStrength: 0.22,
      uWeaveScale: 0.94,
      uImpastoRelief: 1.24,
      uCreviceAO: 0.36,
      uCompositeGloss: 0.34,
      uBloomStrength: 0.44,
      uRayStrength: 0.20,
      uContourStrength: 0.14,
      uSaturation: 1.15,
      uExposure: 1.06,
      uWarmPaper: 0.0,
    },
  },
  watercolour: {
    id: 'watercolour',
    label: 'Watercolour',
    shortLabel: 'Wash',
    description: 'Soft pigment washes with drying-edge pooling and subtle cold-press paper tooth',
    stroke: {
      uHeight: 0.26,
      uRelief: 0.22,
      uMicro: 0.12,
      uGloss: 0.08,
      uTwoTone: 0.34,
      uStreak: 0.16,
      uWash: 1.0,
      uKnifeBias: 0.0,
      uSwirlAmp: 0.22,
      uGoldBoost: 0.04,
      uDabScale: 1.08,
      uInkLine: 0.68,
    },
    composite: {
      uCanvas: [0.22, 0.195, 0.162],
      uWeaveStrength: 0.48,
      uWeaveScale: 1.28,
      uImpastoRelief: 0.20,
      uCreviceAO: 0.12,
      uCompositeGloss: 0.04,
      uBloomStrength: 0.34,
      uRayStrength: 0.18,
      uContourStrength: 0.30,
      uSaturation: 1.08,
      uExposure: 1.10,
      uWarmPaper: 1.0,
    },
  },
  'gold-leaf': {
    id: 'gold-leaf',
    label: 'Gold Leaf',
    shortLabel: 'Gilt',
    description: 'Luminous metallic gilt leaf catching warm studio light across monoliths and reliefs',
    stroke: {
      uHeight: 1.00,
      uRelief: 1.12,
      uMicro: 0.34,
      uGloss: 0.64,
      uTwoTone: 0.48,
      uStreak: 0.32,
      uWash: 0.0,
      uKnifeBias: 0.22,
      uSwirlAmp: 0.26,
      uGoldBoost: 1.0,
      uDabScale: 1.0,
      uInkLine: 0.26,
    },
    composite: {
      uCanvas: [0.064, 0.052, 0.044],
      uWeaveStrength: 0.28,
      uWeaveScale: 1.02,
      uImpastoRelief: 1.04,
      uCreviceAO: 0.30,
      uCompositeGloss: 0.42,
      uBloomStrength: 0.64,
      uRayStrength: 0.34,
      uContourStrength: 0.12,
      uSaturation: 1.16,
      uExposure: 1.07,
      uWarmPaper: 0.0,
    },
  },
})

export const SANCTUARY_PALETTE_IDS = Object.freeze([
  'entry-portal',
  'origins',
  'tech',
  'python-ai',
  'aya',
  'data-science',
  'valenhack',
  'datahelper',
])

export const SANCTUARY_PALETTES = Object.freeze({
  'entry-portal': {
    id: 'entry-portal',
    name: 'Entry Portal',
    sunDir: [-0.42, 0.56, 0.71],
    sunColor: '#ff9658',
    skyColor: '#26141a',
    groundColor: '#120a0d',
    fogColor: '#190c10',
    fogDensity: 0.0024,
    fogHeight: 42.0,
    canvasGround: '#140c0f',
    underpaintingDark: '#1b1416',
    underpaintingLight: '#4d3a36',
    accent: '#ff4a24',
    secondary: '#ffb870',
    highlight: '#fff0d4',
    rayColor: '#ff6e36',
  },
  origins: {
    id: 'origins',
    name: 'Origins',
    sunDir: [-0.48, 0.62, -0.62],
    sunColor: '#ffbf76',
    skyColor: '#202b44',
    groundColor: '#1b1714',
    fogColor: '#191d2b',
    fogDensity: 0.0019,
    fogHeight: 48.0,
    canvasGround: '#161822',
    underpaintingDark: '#201e1c',
    underpaintingLight: '#665b4e',
    accent: '#ffb067',
    secondary: '#ffe3b8',
    highlight: '#fff4de',
    rayColor: '#ffae62',
  },
  tech: {
    id: 'tech',
    name: 'Technical Journey',
    sunDir: [0.52, 0.54, -0.66],
    sunColor: '#ffb16b',
    skyColor: '#183742',
    groundColor: '#1c1816',
    fogColor: '#13262e',
    fogDensity: 0.0021,
    fogHeight: 44.0,
    canvasGround: '#122026',
    underpaintingDark: '#192224',
    underpaintingLight: '#5a6868',
    accent: '#3cc8b4',
    secondary: '#e87e3c',
    highlight: '#bdf5ec',
    rayColor: '#f09448',
  },
  'python-ai': {
    id: 'python-ai',
    name: 'Python & AI',
    sunDir: [0.46, 0.64, -0.61],
    sunColor: '#9ed6ff',
    skyColor: '#182b46',
    groundColor: '#161a24',
    fogColor: '#132033',
    fogDensity: 0.0019,
    fogHeight: 48.0,
    canvasGround: '#121b28',
    underpaintingDark: '#1b2029',
    underpaintingLight: '#5d6775',
    accent: '#5ab8e8',
    secondary: '#f5e6d3',
    highlight: '#dff2ff',
    rayColor: '#76c4f0',
  },
  aya: {
    id: 'aya',
    name: 'AYA',
    sunDir: [-0.42, 0.62, -0.66],
    sunColor: '#b8e8ff',
    skyColor: '#16243d',
    groundColor: '#101622',
    fogColor: '#151929',
    fogDensity: 0.0018,
    fogHeight: 48.0,
    canvasGround: '#111624',
    underpaintingDark: '#161c28',
    underpaintingLight: '#58687c',
    accent: '#4ce0b3',
    secondary: '#ffd28a',
    highlight: '#dffcf3',
    rayColor: '#76dec6',
  },
  'data-science': {
    id: 'data-science',
    name: 'Data Science',
    sunDir: [-0.58, 0.56, -0.59],
    sunColor: '#ffd49e',
    skyColor: '#1b354a',
    groundColor: '#161f24',
    fogColor: '#132430',
    fogDensity: 0.0019,
    fogHeight: 44.0,
    canvasGround: '#111c24',
    underpaintingDark: '#19222a',
    underpaintingLight: '#6b757d',
    accent: '#56cfe1',
    secondary: '#ee7b44',
    highlight: '#fff3e6',
    rayColor: '#ffc88a',
  },
  valenhack: {
    id: 'valenhack',
    name: 'ValenHack',
    sunDir: [-0.36, 0.68, -0.64],
    sunColor: '#ff9c6e',
    skyColor: '#261a26',
    groundColor: '#171514',
    fogColor: '#1f1419',
    fogDensity: 0.0017,
    fogHeight: 52.0,
    canvasGround: '#191216',
    underpaintingDark: '#211b1c',
    underpaintingLight: '#685958',
    accent: '#ff5e3a',
    secondary: '#ffd6ba',
    highlight: '#ffe4cf',
    rayColor: '#ff7d52',
  },
  datahelper: {
    id: 'datahelper',
    name: 'DataHelper',
    sunDir: [0.38, 0.66, -0.65],
    sunColor: '#ffbd7c',
    skyColor: '#26202b',
    groundColor: '#191513',
    fogColor: '#1f1715',
    fogDensity: 0.0017,
    fogHeight: 52.0,
    canvasGround: '#1a1412',
    underpaintingDark: '#221d1a',
    underpaintingLight: '#6c5f54',
    accent: '#ff884d',
    secondary: '#ffead0',
    highlight: '#fff0db',
    rayColor: '#ffa463',
  },
})

function hexToLinearRgb(hex) {
  const c = new THREE.Color(hex)
  return [c.r, c.g, c.b]
}

const PRECOMPUTED_PALETTES = Object.fromEntries(
  Object.entries(SANCTUARY_PALETTES).map(([id, p]) => {
    const dir = new THREE.Vector3(...p.sunDir).normalize()
    return [
      id,
      {
        ...p,
        sunDirVec: [dir.x, dir.y, dir.z],
        sunColorRgb: hexToLinearRgb(p.sunColor),
        skyColorRgb: hexToLinearRgb(p.skyColor),
        groundColorRgb: hexToLinearRgb(p.groundColor),
        fogColorRgb: hexToLinearRgb(p.fogColor),
        canvasGroundRgb: hexToLinearRgb(p.canvasGround),
        underDarkRgb: hexToLinearRgb(p.underpaintingDark),
        underLightRgb: hexToLinearRgb(p.underpaintingLight),
        rayColorRgb: hexToLinearRgb(p.rayColor),
      },
    ]
  })
)

/**
 * Spatial Paint Front threshold function matching Painted Worlds:
 * Determines when a stroke at `pos` begins drawing as the awakening wave expands from `origin`.
 * Returns normalized reveal delay in [0.02, 0.96].
 */
export function frontAt(pos, seed = 0, origin = [0, 0, 0], radius = 24) {
  const px = Array.isArray(pos) ? pos[0] : pos.x
  const py = Array.isArray(pos) ? pos[1] : pos.y
  const pz = Array.isArray(pos) ? pos[2] : pos.z
  const ox = Array.isArray(origin) ? origin[0] : origin.x
  const oy = Array.isArray(origin) ? origin[1] : origin.y
  const oz = Array.isArray(origin) ? origin[2] : origin.z

  const dx = px - ox
  const dy = py - oy
  const dz = pz - oz
  const dist = Math.hypot(dx, dy, dz)
  const rNorm = dist / Math.max(0.001, radius)

  const verticalBias = (dy / Math.max(1.0, radius)) * 0.14
  const organic =
    (Math.sin(px * 0.31 + pz * 0.27 + seed * 12.566) * 0.5 +
      Math.cos(py * 0.43 - px * 0.19 + seed * 6.283) * 0.5) *
    0.09
  const jitter = ((seed - Math.floor(seed)) - 0.5) * 0.10

  const raw = rNorm * 0.76 + verticalBias + organic + jitter + 0.06
  return Math.max(0.02, Math.min(0.96, raw))
}

/**
 * Computes live Paint Front progress and glistening wet-paint decay (`wet = exp(-age / 2.5)`).
 */
export function computePaintFrontState(awakening, strokeDelay, ageSeconds = 0, span = 0.18) {
  const a = Math.max(0, Math.min(1, awakening))
  const s = Math.max(0.02, span)
  const head = a * (1.0 + s)
  const progress = Math.max(0, Math.min(1, (head - strokeDelay) / s))
  const wet = progress > 0.001 ? Math.exp(-Math.max(0, ageSeconds) / 2.5) : 0
  return { progress, wet }
}

/**
 * Smoothly interpolates Sanctuary Palette atmospheric light, fog, underpainting, and canvas ground
 * given a map of `{ [paletteId]: weight }`.
 */
export function interpolateSanctuaryPalette(weights) {
  let totalW = 0
  let sunX = 0
  let sunY = 0
  let sunZ = 0
  const sunColor = [0, 0, 0]
  const skyColor = [0, 0, 0]
  const groundColor = [0, 0, 0]
  const fogColor = [0, 0, 0]
  const canvasGround = [0, 0, 0]
  const underDark = [0, 0, 0]
  const underLight = [0, 0, 0]
  const rayColor = [0, 0, 0]
  let fogDensity = 0
  let fogHeight = 0

  for (const [id, rawW] of Object.entries(weights || {})) {
    const w = Math.max(0, Number(rawW) || 0)
    const pal = PRECOMPUTED_PALETTES[id]
    if (!pal || w <= 0) continue
    totalW += w
    sunX += pal.sunDirVec[0] * w
    sunY += pal.sunDirVec[1] * w
    sunZ += pal.sunDirVec[2] * w
    fogDensity += pal.fogDensity * w
    fogHeight += pal.fogHeight * w
    for (let c = 0; c < 3; c++) {
      sunColor[c] += pal.sunColorRgb[c] * w
      skyColor[c] += pal.skyColorRgb[c] * w
      groundColor[c] += pal.groundColorRgb[c] * w
      fogColor[c] += pal.fogColorRgb[c] * w
      canvasGround[c] += pal.canvasGroundRgb[c] * w
      underDark[c] += pal.underDarkRgb[c] * w
      underLight[c] += pal.underLightRgb[c] * w
      rayColor[c] += pal.rayColorRgb[c] * w
    }
  }

  if (totalW <= 1e-6) {
    const fallback = PRECOMPUTED_PALETTES.origins
    return {
      sunDir: [...fallback.sunDirVec],
      sunColor: [...fallback.sunColorRgb],
      skyColor: [...fallback.skyColorRgb],
      groundColor: [...fallback.groundColorRgb],
      fogColor: [...fallback.fogColorRgb],
      canvasGround: [...fallback.canvasGroundRgb],
      underDark: [...fallback.underDarkRgb],
      underLight: [...fallback.underLightRgb],
      rayColor: [...fallback.rayColorRgb],
      fogDensity: fallback.fogDensity,
      fogHeight: fallback.fogHeight,
    }
  }

  const inv = 1 / totalW
  const dirLen = Math.hypot(sunX, sunY, sunZ) || 1
  for (let c = 0; c < 3; c++) {
    sunColor[c] *= inv
    skyColor[c] *= inv
    groundColor[c] *= inv
    fogColor[c] *= inv
    canvasGround[c] *= inv
    underDark[c] *= inv
    underLight[c] *= inv
    rayColor[c] *= inv
  }

  return {
    sunDir: [sunX / dirLen, sunY / dirLen, sunZ / dirLen],
    sunColor,
    skyColor,
    groundColor,
    fogColor,
    canvasGround,
    underDark,
    underLight,
    rayColor,
    fogDensity: fogDensity * inv,
    fogHeight: fogHeight * inv,
  }
}

/**
 * Computes sanctuary palette weights from camera world position and optional focused sanctuary.
 */
export function computeSanctuaryWeights(camPos, sanctuaryAnchors, focusedId = null) {
  const cx = Array.isArray(camPos) ? camPos[0] : camPos.x
  const cy = Array.isArray(camPos) ? camPos[1] : camPos.y
  const cz = Array.isArray(camPos) ? camPos[2] : camPos.z

  if (focusedId && SANCTUARY_PALETTES[focusedId]) {
    return { [focusedId]: 1.0 }
  }

  const weights = {}

  const portalDist = Math.hypot(cx, cy, cz)
  if (cz > -6) {
    const sideFactor = Math.max(0, Math.min(1, (cz + 6) / 22))
    const prox = Math.max(0, 1 - portalDist / 90)
    weights['entry-portal'] = sideFactor * (0.45 + 1.8 * prox)
  }

  if (Array.isArray(sanctuaryAnchors)) {
    for (let i = 0; i < sanctuaryAnchors.length; i++) {
      const node = sanctuaryAnchors[i]
      if (!node || !SANCTUARY_PALETTES[node.id]) continue
      const p = node.position
      const d = Math.hypot(cx - p[0], cy - p[1], cz - p[2])
      const w = 1.0 / (1.0 + Math.pow(d / 64.0, 2.2))
      weights[node.id] = (weights[node.id] || 0) + w
    }
  }

  return weights
}

// Reactive store (lightweight useSyncExternalStore pattern matching gameState.js)
// Starts in Auto Best (`perSanctuaryStyle: true`) so each Sanctuary renders with its curated
// Blender Paint Style until the visitor explicitly switches to a global manual style via P or 1-5.
let paintStyleState = {
  styleId: 'impasto',
  perSanctuaryStyle: true,
  activeSanctuaryId: 'entry-portal',
  inkContours: false,
}

const styleListeners = new Set()

function emitStyle() {
  for (const listener of styleListeners) listener()
}

export function getPaintStyleState() {
  return paintStyleState
}

export function subscribePaintStyle(listener) {
  styleListeners.add(listener)
  return () => styleListeners.delete(listener)
}

export function usePaintStyle() {
  return useSyncExternalStore(subscribePaintStyle, getPaintStyleState, getPaintStyleState)
}

export function resolveSanctuaryStyleId(sanctuaryId, state = paintStyleState) {
  if (state?.perSanctuaryStyle && sanctuaryId && RECOMMENDED_SANCTUARY_STYLES[sanctuaryId]) {
    return RECOMMENDED_SANCTUARY_STYLES[sanctuaryId]
  }
  return state?.styleId || 'impasto'
}

export const paintStyleActions = {
  setPaintStyle(styleId) {
    if (!PAINT_STYLES[styleId]) return false
    if (paintStyleState.styleId === styleId && !paintStyleState.perSanctuaryStyle) return false
    paintStyleState = { ...paintStyleState, styleId, perSanctuaryStyle: false }
    emitStyle()
    return true
  },

  setPerSanctuaryStyle(enabled) {
    const next = Boolean(enabled)
    if (paintStyleState.perSanctuaryStyle === next) return false
    paintStyleState = { ...paintStyleState, perSanctuaryStyle: next }
    emitStyle()
    return true
  },

  cyclePaintStyle(delta = 1) {
    const idx = PAINT_STYLE_IDS.indexOf(paintStyleState.styleId)
    const nextIdx = (idx + delta + PAINT_STYLE_IDS.length) % PAINT_STYLE_IDS.length
    return paintStyleActions.setPaintStyle(PAINT_STYLE_IDS[nextIdx])
  },

  setActiveSanctuary(sanctuaryId) {
    if (!SANCTUARY_PALETTES[sanctuaryId] || paintStyleState.activeSanctuaryId === sanctuaryId) {
      return false
    }
    paintStyleState = { ...paintStyleState, activeSanctuaryId: sanctuaryId }
    emitStyle()
    return true
  },

  setInkContours(enabled) {
    const next = Boolean(enabled)
    if (paintStyleState.inkContours === next) return false
    paintStyleState = { ...paintStyleState, inkContours: next }
    emitStyle()
    return true
  },
}

// High-frequency 60fps mutable runtime state damped inside PaintedCanvasComposer
function cloneFlat(obj) {
  const out = {}
  for (const [k, v] of Object.entries(obj)) {
    out[k] = Array.isArray(v) ? [...v] : v
  }
  return out
}

export const paintRuntimeRef = {
  time: 0,
  // Screen-space pixel scale: 0.5 * viewportCssHeight * camera.projectionMatrix.elements[5]
  pxScale: 900.0,
  strokeUniforms: cloneFlat(PAINT_STYLES.impasto.stroke),
  compositeUniforms: cloneFlat(PAINT_STYLES.impasto.composite),
  atmosphere: interpolateSanctuaryPalette({ 'entry-portal': 1 }),
  sunDir: new THREE.Vector3(...PRECOMPUTED_PALETTES['entry-portal'].sunDirVec),
  sunColor: new THREE.Color(...PRECOMPUTED_PALETTES['entry-portal'].sunColorRgb),
  skyColor: new THREE.Color(...PRECOMPUTED_PALETTES['entry-portal'].skyColorRgb),
  groundColor: new THREE.Color(...PRECOMPUTED_PALETTES['entry-portal'].groundColorRgb),
  fogColor: new THREE.Color(...PRECOMPUTED_PALETTES['entry-portal'].fogColorRgb),
  canvasColor: new THREE.Color(...PAINT_STYLES.impasto.composite.uCanvas),
  underDark: new THREE.Color(...PRECOMPUTED_PALETTES['entry-portal'].underDarkRgb),
  underLight: new THREE.Color(...PRECOMPUTED_PALETTES['entry-portal'].underLightRgb),
  rayColor: new THREE.Color(...PRECOMPUTED_PALETTES['entry-portal'].rayColorRgb),
  fogDensity: PRECOMPUTED_PALETTES['entry-portal'].fogDensity,
  fogHeight: PRECOMPUTED_PALETTES['entry-portal'].fogHeight,
  // Up to 8 local point lights shared by all StrokeCloud materials
  pointLightPos: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0)),
  pointLightCol: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0)),
  // Entry Portal Euclidean aperture clipping state
  portalClipActive: 0,
  portalApertureRadius: 0,
  portalCamZ: 36,
}

export function updatePaintPxScale(viewportCssHeight, camera) {
  const h = Math.max(1, Number(viewportCssHeight) || 720)
  const p5 = camera?.projectionMatrix?.elements?.[5] || 1.732
  paintRuntimeRef.pxScale = 0.5 * h * p5
  return paintRuntimeRef.pxScale
}

function resolveCompositeStyleId(weights, focusedId) {
  if (!paintStyleState.perSanctuaryStyle) {
    return paintStyleState.styleId || 'impasto'
  }
  if (focusedId && RECOMMENDED_SANCTUARY_STYLES[focusedId]) {
    return RECOMMENDED_SANCTUARY_STYLES[focusedId]
  }
  let bestId = null
  let bestW = 0
  for (const [id, w] of Object.entries(weights || {})) {
    if (w > bestW) {
      bestW = w
      bestId = id
    }
  }
  return (bestId && RECOMMENDED_SANCTUARY_STYLES[bestId]) || paintStyleState.styleId || 'impasto'
}

export function stepPaintRuntime(delta, camPos, sanctuaryAnchors, focusedId = null, immediate = false) {
  const dt = Math.min(Math.max(delta || 0, 0), 0.1)
  const k = immediate ? 1.0 : 1.0 - Math.exp(-dt * 4.5)

  const weights = computeSanctuaryWeights(camPos, sanctuaryAnchors, focusedId)
  const targetAtmo = interpolateSanctuaryPalette(weights)
  const activeStyleId = resolveCompositeStyleId(weights, focusedId)
  const targetStyle = PAINT_STYLES[activeStyleId] || PAINT_STYLES.impasto

  for (const [key, targetVal] of Object.entries(targetStyle.stroke)) {
    paintRuntimeRef.strokeUniforms[key] += (targetVal - paintRuntimeRef.strokeUniforms[key]) * k
  }
  for (const [key, targetVal] of Object.entries(targetStyle.composite)) {
    if (Array.isArray(targetVal)) {
      for (let c = 0; c < targetVal.length; c++) {
        paintRuntimeRef.compositeUniforms[key][c] +=
          (targetVal[c] - paintRuntimeRef.compositeUniforms[key][c]) * k
      }
    } else {
      paintRuntimeRef.compositeUniforms[key] +=
        (targetVal - paintRuntimeRef.compositeUniforms[key]) * k
    }
  }

  // Blend contour boost if user toggled ink contours explicitly
  if (paintStyleState.inkContours) {
    paintRuntimeRef.compositeUniforms.uContourStrength +=
      (Math.max(0.42, targetStyle.composite.uContourStrength) -
        paintRuntimeRef.compositeUniforms.uContourStrength) *
      k
  }

  const atmo = paintRuntimeRef.atmosphere
  for (let c = 0; c < 3; c++) {
    atmo.sunDir[c] += (targetAtmo.sunDir[c] - atmo.sunDir[c]) * k
    atmo.sunColor[c] += (targetAtmo.sunColor[c] - atmo.sunColor[c]) * k
    atmo.skyColor[c] += (targetAtmo.skyColor[c] - atmo.skyColor[c]) * k
    atmo.groundColor[c] += (targetAtmo.groundColor[c] - atmo.groundColor[c]) * k
    atmo.fogColor[c] += (targetAtmo.fogColor[c] - atmo.fogColor[c]) * k
    atmo.canvasGround[c] += (targetAtmo.canvasGround[c] - atmo.canvasGround[c]) * k
    atmo.underDark[c] += (targetAtmo.underDark[c] - atmo.underDark[c]) * k
    atmo.underLight[c] += (targetAtmo.underLight[c] - atmo.underLight[c]) * k
    atmo.rayColor[c] += (targetAtmo.rayColor[c] - atmo.rayColor[c]) * k
  }
  atmo.fogDensity += (targetAtmo.fogDensity - atmo.fogDensity) * k
  atmo.fogHeight += (targetAtmo.fogHeight - atmo.fogHeight) * k

  paintRuntimeRef.sunDir.set(atmo.sunDir[0], atmo.sunDir[1], atmo.sunDir[2]).normalize()
  paintRuntimeRef.sunColor.setRGB(atmo.sunColor[0], atmo.sunColor[1], atmo.sunColor[2])
  paintRuntimeRef.skyColor.setRGB(atmo.skyColor[0], atmo.skyColor[1], atmo.skyColor[2])
  paintRuntimeRef.groundColor.setRGB(atmo.groundColor[0], atmo.groundColor[1], atmo.groundColor[2])
  paintRuntimeRef.fogColor.setRGB(atmo.fogColor[0], atmo.fogColor[1], atmo.fogColor[2])
  paintRuntimeRef.underDark.setRGB(atmo.underDark[0], atmo.underDark[1], atmo.underDark[2])
  paintRuntimeRef.underLight.setRGB(atmo.underLight[0], atmo.underLight[1], atmo.underLight[2])
  paintRuntimeRef.rayColor.setRGB(atmo.rayColor[0], atmo.rayColor[1], atmo.rayColor[2])
  paintRuntimeRef.fogDensity = atmo.fogDensity
  paintRuntimeRef.fogHeight = atmo.fogHeight

  const warmPaper = paintRuntimeRef.compositeUniforms.uWarmPaper
  const styleCanvas = paintRuntimeRef.compositeUniforms.uCanvas
  const mixFactor = 0.55 * (1.0 - warmPaper * 0.72)
  paintRuntimeRef.canvasColor.setRGB(
    styleCanvas[0] * (1 - mixFactor) + atmo.canvasGround[0] * mixFactor,
    styleCanvas[1] * (1 - mixFactor) + atmo.canvasGround[1] * mixFactor,
    styleCanvas[2] * (1 - mixFactor) + atmo.canvasGround[2] * mixFactor
  )
}
