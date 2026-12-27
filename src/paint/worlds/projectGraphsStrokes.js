import * as THREE from 'three'
import { DATAHELPER_GRAPH, VALENHACK_GRAPH } from '../../data/portfolioData.js'
import { createPassTextMaterial } from '../mrtMaterialPatch.js'
import { SANCTUARY_PALETTES, frontAt } from '../paintStyleStore.js'
import {
  STROKE_BODY,
  STROKE_FACING,
  STROKE_MOTION,
  StrokeBuilder,
} from '../strokeCloud.js'
import {
  createSeededRng,
  scatterCurveStrokes,
  scatterRingStrokes,
} from '../strokeScatter.js'

// Strict upper bound preventing legacy 64k/72k point-cloud stardust regressions
export const MAX_TOPOGRAPHY_STROKES = 4000

// Unified Schibsted Grotesk + IBM Plex Mono typography tokens shared by 20-node billboard labels & study plates
export const GALLERY_LABEL_TYPOGRAPHY = Object.freeze({
  displayFontFamily: "'Schibsted Grotesk', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  editorialFontFamily: "'Schibsted Grotesk', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  monoFontFamily: "'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
  primaryInk: '#f4f6fa',
  secondaryInk: 'rgba(244, 246, 250, 0.82)',
  mutedInk: 'rgba(244, 246, 250, 0.76)',
  subtleInk: 'rgba(244, 246, 250, 0.56)',
  backingTop: 'rgba(13, 14, 21, 0.86)',
  backingMid: 'rgba(11, 12, 18, 0.82)',
  backingBottom: 'rgba(9, 10, 15, 0.86)',
  backingInactive: 'rgba(11, 12, 18, 0.68)',
  hairlineActive: 'rgba(244, 246, 250, 0.24)',
  hairlineInactive: 'rgba(244, 246, 250, 0.14)',
  mrtPassFlag: -1.0,
})

// DataHelper community pigment palette harmonized with SANCTUARY_PALETTES.datahelper
export const DATAHELPER_COMMUNITY_PALETTE = Object.freeze({
  core: '#fff0db',
  legal: '#ffb872',
  ops: '#7bc6e6',
  finance: '#ff8248',
})

// Harmonized painterly wave sea palettes derived from Sanctuary Palettes
export const VALENHACK_WAVE_PALETTE = Object.freeze({
  trough: ['#141216', '#1c1720', '#241c24'],
  midSlope: ['#2e2a22', '#474c24', '#635c2a', '#5a3428'],
  ridge: ['#8ca02e', '#b6c63a', '#d87a46', '#c99b44'],
  crest: ['#e8ec9a', '#ffd6ba', '#ff7b4a'],
  firefly: ['#ffe4cf', '#e8f09c', '#ff8c52'],
})

export const DATAHELPER_WAVE_PALETTE = Object.freeze({
  trough: ['#141319', '#1c1821', '#231c1e'],
  midSlope: ['#2c2824', '#4a4526', '#5c3d2a', '#2b4354'],
  ridge: ['#8e9d34', '#c99248', '#d97842', '#649cb8'],
  crest: ['#fff0db', '#f4d996', '#ff9854'],
  firefly: ['#fff0db', '#ffbd7c', '#82c8e8'],
})

// 3 Floating Painterly Study Plates for ValenHack (mid-to-right upper stage)
export const VALEN_CARD_SPECS = Object.freeze([
  {
    id: 'panel-crawl',
    title: 'valencia.es · Crawl',
    subtitle: '941 pages · 3,839 links',
    kind: 'crawl-tree',
    sanctuaryId: 'valenhack',
    accentHex: SANCTUARY_PALETTES.valenhack.accent,
    secondaryHex: SANCTUARY_PALETTES.valenhack.secondary,
    basePos: [-0.2, 9.65, -13.4],
    baseRot: [0.10, 0.30, -0.035],
    size: [5.2, 3.2],
    stageXOffsets: [0.0, 0.0, 0.45],
    stageYOffsets: [0.1, 0.15, -0.2],
    stageZOffsets: [1.0, -0.4, 2.4],
    stageOpacity: [0.88, 0.92, 0.98],
  },
  {
    id: 'panel-voice',
    title: 'Alt+G · Voice & Bat',
    subtitle: 'Chrome DOM Guide',
    kind: 'voice-bat',
    sanctuaryId: 'valenhack',
    accentHex: '#ff824f',
    secondaryHex: SANCTUARY_PALETTES.valenhack.highlight,
    basePos: [7.6, 10.85, -16.2],
    baseRot: [0.06, -0.04, 0.012],
    size: [5.1, 3.15],
    stageXOffsets: [0.0, 0.0, 0.0],
    stageYOffsets: [0.05, 0.15, -0.15],
    stageZOffsets: [0.2, -0.4, 2.8],
    stageOpacity: [0.86, 0.94, 1.0],
  },
  {
    id: 'panel-bfs',
    title: 'Shortest-Path BFS',
    subtitle: 'Zero hallucinated URLs',
    kind: 'bfs-route',
    sanctuaryId: 'valenhack',
    accentHex: SANCTUARY_PALETTES.valenhack.accent,
    secondaryHex: SANCTUARY_PALETTES.valenhack.secondary,
    basePos: [15.3, 9.85, -12.8],
    baseRot: [0.11, -0.32, 0.035],
    size: [5.2, 3.2],
    stageXOffsets: [-0.2, 0.0, -0.4],
    stageYOffsets: [0.1, 0.25, -0.2],
    stageZOffsets: [0.4, -0.4, 2.6],
    stageOpacity: [0.88, 0.94, 1.0],
  },
])

// 3 Floating Multimodal Painterly Document Cards for DataHelper (PDF, XLS, WAV)
// Arranged cleanly in the front-facing Sanctuary Fan frame (+X = viewer right, -Z = receding)
export const DATA_CARD_SPECS = Object.freeze([
  {
    id: 'dh-pdf',
    title: 'PDF · Contracts',
    subtitle: 'Entity Extraction',
    kind: 'pdf-doc',
    formatTag: 'PDF',
    sanctuaryId: 'datahelper',
    accentHex: SANCTUARY_PALETTES.datahelper.accent,
    secondaryHex: SANCTUARY_PALETTES.datahelper.secondary,
    basePos: [0.6, 8.9, -11.4],
    baseRot: [0.08, 0.22, -0.02],
    size: [5.6, 3.5],
    stageXOffsets: [0.6, 0.2, 0.3],
    stageYOffsets: [0.2, 0.2, -0.15],
    stageZOffsets: [2.4, -1.2, 1.8],
    stageOpacity: [0.95, 0.66, 0.90],
  },
  {
    id: 'dh-xls',
    title: 'XLS · Ledgers',
    subtitle: 'SQL Table Schema',
    kind: 'xls-grid',
    formatTag: 'XLS',
    sanctuaryId: 'datahelper',
    accentHex: SANCTUARY_PALETTES.datahelper.accent,
    secondaryHex: SANCTUARY_PALETTES.datahelper.secondary,
    basePos: [14.4, 1.2, -10.4],
    baseRot: [-0.04, -0.28, 0.02],
    size: [5.6, 3.5],
    stageXOffsets: [-0.5, 0.2, -0.3],
    stageYOffsets: [0.25, -0.15, 0.1],
    stageZOffsets: [2.2, -1.0, 2.0],
    stageOpacity: [0.94, 0.72, 0.92],
  },
  {
    id: 'dh-wav',
    title: 'WAV · Voice Notes',
    subtitle: 'Audio Graph Nodes',
    kind: 'wav-audio',
    formatTag: 'WAV',
    sanctuaryId: 'datahelper',
    accentHex: '#68bee6',
    secondaryHex: SANCTUARY_PALETTES.datahelper.highlight,
    basePos: [8.0, 9.8, -12.6],
    baseRot: [0.10, -0.08, 0.0],
    size: [5.5, 3.35],
    stageXOffsets: [0.0, 0.2, 0.3],
    stageYOffsets: [-0.2, 0.2, -0.2],
    stageZOffsets: [2.4, -1.2, 1.8],
    stageOpacity: [0.92, 0.64, 0.90],
  },
])

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x
}

function smoothstep(e0, e1, x) {
  if (e0 === e1) return x < e0 ? 0 : 1
  const t = clamp01((x - e0) / (e1 - e0))
  return t * t * (3 - 2 * t)
}

function pick(arr, rng) {
  return arr[Math.floor(rng() * arr.length)]
}

/**
 * Deterministic undulating wave heightfield beneath ValenHack and DataHelper.
 * Preserves a calm, darker editorial pocket on left (-X) so left UI stays effortless to read.
 */
export function sampleWaveTopographyHeight(x, z, { slopeZ = 0.135, time = 0 } = {}) {
  const w1 =
    Math.sin(x * 0.118 + z * 0.072 + time * 0.26) *
    Math.cos(z * 0.132 - x * 0.044 - time * 0.19) *
    2.75
  const w2 = Math.sin(x * 0.215 - z * 0.165 + time * 0.34) * 1.18
  const w3 = Math.cos(x * 0.068 + z * 0.112 - time * 0.15) * 1.48
  const w4 = Math.sin(x * 0.34 + z * 0.26 - time * 0.42) * 0.32
  const leftAmp = 0.52 + 0.48 * smoothstep(-16.0, 6.0, x)
  const leftDrop = (1.0 - leftAmp) * 2.1
  return (w1 + w2 + w3 + w4) * leftAmp - leftDrop - z * slopeZ
}

/**
 * Analytic finite-difference surface normal and contour tangent on the undulating wave sea.
 */
export function sampleWaveTopographyNormal(x, z, { slopeZ = 0.135, time = 0 } = {}) {
  const eps = 0.42
  const h = sampleWaveTopographyHeight(x, z, { slopeZ, time })
  const hx = sampleWaveTopographyHeight(x + eps, z, { slopeZ, time })
  const hz = sampleWaveTopographyHeight(x, z + eps, { slopeZ, time })
  const nx = h - hx
  const ny = eps
  const nz = h - hz
  const invLen = 1 / (Math.hypot(nx, ny, nz) || 1)
  return {
    height: h,
    normal: [nx * invLen, ny * invLen, nz * invLen],
    slope: Math.min(1, Math.hypot(hx - h, hz - h) * 1.25),
  }
}

/**
 * Builds the layered contour-following Stroke Cloud undulating dune/wave sea beneath
 * ValenHack or DataHelper — 100% eliminating the legacy 64,000/72,000 point-cloud stardust buffer.
 */
export function buildWaveTopographyStrokes({
  sanctuaryId = 'valenhack',
  width = 116,
  depth = 92,
  slopeZ = 0.125,
  seed = 941,
  portalClip = true,
} = {}) {
  const rng = createSeededRng(seed)
  const pal = sanctuaryId === 'datahelper' ? DATAHELPER_WAVE_PALETTE : VALENHACK_WAVE_PALETTE

  const opaqueBuilder = new StrokeBuilder(2048)
  const additiveBuilder = new StrokeBuilder(256)

  let underCount = 0
  let contourCount = 0
  let crestCount = 0
  let fireflyCount = 0

  const halfW = width * 0.5
  const halfD = depth * 0.5

  // Helper to compute editorial calm weight (quieter troughs behind left HUD & bottom-right title)
  const editorialCalmAt = (x, z) => {
    const nx = x / halfW
    const nz = z / halfD
    const leftCalm = 0.18 + 0.82 * smoothstep(-0.34, 0.14, nx)
    const brMask = smoothstep(0.06, 0.44, nx) * smoothstep(0.06, 0.44, nz)
    return leftCalm * (1.0 - brMask * 0.78)
  }

  // Pass 0: Broad dark underpainting ground strokes carpeting the wave troughs
  const underRows = 16
  const underCols = 22
  for (let r = 0; r < underRows; r++) {
    const vz = (r + 0.5) / underRows - 0.5
    for (let c = 0; c < underCols; c++) {
      const ux = (c + 0.5) / underCols - 0.5
      const jx = (rng() - 0.5) * (width / underCols) * 0.85
      const jz = (rng() - 0.5) * (depth / underRows) * 0.85
      const x = ux * width * 0.92 + jx
      const z = vz * depth * 0.92 + jz

      const radial = Math.hypot(x / halfW, z / halfD)
      if (radial > 0.96) continue

      const { height, normal } = sampleWaveTopographyNormal(x, z, { slopeZ })
      // Contour tangent perpendicular to horizontal slope + gentle sweeping flow
      const rawTx = -normal[2] * 0.72 + 0.68
      const rawTz = normal[0] * 0.72 + Math.sin(x * 0.08 + z * 0.05) * 0.22
      const tLen = Math.hypot(rawTx, rawTz) || 1
      const dir = [rawTx / tLen, -normal[0] * (rawTx / tLen) - normal[2] * (rawTz / tLen), rawTz / tLen]

      const pos = [x, height - 0.24, z]
      const sSeed = rng()
      opaqueBuilder.addStroke({
        pos,
        dir,
        normal,
        len: 5.8 + rng() * 4.4,
        wid: 2.8 + rng() * 2.1,
        color: pick(pal.trough, rng),
        emit: 0.01,
        brush: rng() > 0.45 ? 'flat2' : 'wash',
        facing: STROKE_FACING.SURFACE,
        solid: true,
        motion: STROKE_MOTION.SWIRL,
        portalClip,
        bend: (rng() - 0.5) * 0.26,
        lift: 0.01,
        sway: 0.08 + rng() * 0.08,
        ao: 0.72 + rng() * 0.22,
        delay: frontAt(pos, sSeed, [4, -4, -6], 62),
        grow: 0.22,
        layerPass: 0,
        seed: sSeed,
      })
      underCount++
    }
  }

  // Pass 1: Layered contour-following dune brushstrokes sweeping across ridges & slopes
  const contourRows = 28
  const contourCols = 38
  for (let r = 0; r < contourRows; r++) {
    const vz = (r + 0.5) / contourRows - 0.5
    for (let c = 0; c < contourCols; c++) {
      const ux = (c + 0.5) / contourCols - 0.5
      const x = ux * width * 0.94 + (rng() - 0.5) * (width / contourCols) * 0.9
      const z = vz * depth * 0.94 + (rng() - 0.5) * (depth / contourRows) * 0.9

      const radial = Math.hypot(x / halfW, z / halfD)
      if (radial > 0.94) continue

      const calm = editorialCalmAt(x, z)
      // Keep calm editorial regions sparser & darker rather than cluttered
      if (calm < 0.35 && rng() > 0.52) continue

      const { height, normal, slope } = sampleWaveTopographyNormal(x, z, { slopeZ })
      const waveElev = height + z * slopeZ
      const ridgeNorm = clamp01((waveElev + 4.4) / 8.8)

      // Align strokes along flowing wave contour ribbons
      const flowAngle = Math.atan2(normal[0], -normal[2]) * 0.55 + Math.sin(x * 0.075 - z * 0.06) * 0.35
      const tx = Math.cos(flowAngle)
      const tz = Math.sin(flowAngle)
      const ty = -(normal[0] * tx + normal[2] * tz) / Math.max(0.25, normal[1])
      const dir = [tx, ty, tz]

      let col
      let emit = 0.02
      if (ridgeNorm * calm > 0.56) {
        col = pick(pal.ridge, rng)
        emit = 0.08 + ridgeNorm * 0.14 * calm
      } else if (ridgeNorm * calm > 0.26) {
        col = pick(pal.midSlope, rng)
        emit = 0.03 + slope * 0.05 * calm
      } else {
        col = pick(pal.trough, rng)
        emit = 0.01
      }

      const len = 3.2 + rng() * 3.6 + ridgeNorm * 1.4
      const wid = len * (0.28 + rng() * 0.16)
      const pos = [x, height + 0.04, z]
      const sSeed = rng()

      opaqueBuilder.addStroke({
        pos,
        dir,
        normal,
        len,
        wid,
        color: col,
        emit,
        brush: pick(['flat', 'round2', 'dryFlat', 'knife'], rng),
        facing: STROKE_FACING.SURFACE,
        motion: STROKE_MOTION.SWIRL,
        portalClip,
        bend: (rng() - 0.5) * 0.34,
        lift: 0.04 + ridgeNorm * 0.08,
        sway: 0.12 + rng() * 0.16,
        ao: 0.78 + ridgeNorm * 0.32,
        delay: frontAt(pos, sSeed, [4, -4, -6], 62),
        grow: 0.20,
        layerPass: 1,
        seed: sSeed,
      })
      contourCount++

      // Pass 2: Impasto sunlit crest highlights + occasional Gold Leaf ridge glints
      if (ridgeNorm > 0.58 && calm > 0.42 && rng() < 0.44) {
        const isGold = ridgeNorm > 0.76 && rng() < 0.24
        const crestPos = [x, height + 0.18 + rng() * 0.14, z]
        const cSeed = rng()
        opaqueBuilder.addStroke({
          pos: crestPos,
          dir,
          normal,
          len: 1.8 + rng() * 2.4,
          wid: 0.52 + rng() * 0.58,
          color: pick(pal.crest, rng),
          emit: isGold ? 0.36 : 0.18 + ridgeNorm * 0.16,
          brush: pick(['dab', 'dab2', 'blade'], rng),
          facing: STROKE_FACING.SURFACE,
          body: isGold ? STROKE_BODY.GOLD_LEAF : STROKE_BODY.STANDARD,
          motion: STROKE_MOTION.SWIRL,
          pop: true,
          portalClip,
          bend: (rng() - 0.5) * 0.30,
          lift: 0.12 + rng() * 0.08,
          sway: 0.18 + rng() * 0.18,
          ao: 1.0,
          delay: Math.min(0.96, frontAt(crestPos, cSeed, [4, -4, -6], 62) + 0.06),
          grow: 0.16,
          layerPass: 2,
          seed: cSeed,
        })
        crestCount++
      }
    }
  }

  // Pass 3: Tasteful painted airborne firefly dabs drifting off sunlit crests (ZERO 64k points!)
  const targetFireflies = sanctuaryId === 'datahelper' ? 76 : 88
  for (let i = 0; i < targetFireflies; i++) {
    const fx = (-0.16 + rng() * 0.92) * halfW * 0.86
    const fz = (-0.64 + rng() * 1.12) * halfD * 0.82
    const baseH = sampleWaveTopographyHeight(fx, fz, { slopeZ })
    const liftY = 0.6 + Math.pow(rng(), 1.35) * 6.2
    const sz = 0.24 + rng() * 0.48
    const pos = [fx, baseH + liftY, fz]
    const fSeed = rng()
    additiveBuilder.addStroke({
      pos,
      dir: [1, 0, 0],
      normal: [0, 0, 1],
      len: sz,
      wid: sz,
      color: pick(pal.firefly, rng),
      emit: 0.92,
      brush: i % 3 === 0 ? 'dab' : 'dot',
      facing: STROKE_FACING.BILLBOARD,
      unlit: true,
      motion: STROKE_MOTION.WIND,
      portalClip,
      sway: 0.35 + rng() * 0.45,
      delay: frontAt(pos, fSeed, [4, -4, -6], 62),
      seed: fSeed,
    })
    fireflyCount++
  }

  const totalStrokes = opaqueBuilder.count + additiveBuilder.count
  return {
    opaqueGeo: opaqueBuilder.buildGeometry(),
    additiveGeo: additiveBuilder.buildGeometry(),
    stats: {
      sanctuaryId,
      totalStrokes,
      underCount,
      contourCount,
      crestCount,
      fireflyCount,
      hasLegacyPoints: false,
      pointAllocationCount: 0,
    },
  }
}

/**
 * Pure 20-node graph model for ValenHack with 100% route & edge parity.
 */
export function buildValenHackGraphModel(selectedRouteId = VALENHACK_GRAPH.routes[0].id) {
  const activeRoute =
    VALENHACK_GRAPH.routes.find((r) => r.id === selectedRouteId) || VALENHACK_GRAPH.routes[0]

  const routeHopMap = new Map()
  activeRoute.path.forEach((id, idx) => routeHopMap.set(id, idx + 1))

  const nodes = VALENHACK_GRAPH.nodes.map((raw, idx) => {
    const vec = new THREE.Vector3(raw.pos[0] * 0.94, raw.pos[1] * 1.02, raw.pos[2] * 1.0)
    const radius = raw.tier === 0 ? 0.38 : raw.tier === 1 ? 0.30 : 0.26
    const hop = routeHopMap.get(raw.id) || null
    return {
      ...raw,
      idx,
      vec,
      radius,
      hop,
      onRoute: hop !== null,
      phase: idx * 0.67 + 0.4,
    }
  })

  const nodeById = new Map(nodes.map((n) => [n.id, n]))
  const routePoints = activeRoute.path
    .map((id) => nodeById.get(id)?.vec)
    .filter(Boolean)
    .map((v) => v.clone())
  const routeCurve =
    routePoints.length >= 2 ? new THREE.CatmullRomCurve3(routePoints, false, 'catmullrom', 0.32) : null

  return {
    nodes,
    nodeById,
    edges: VALENHACK_GRAPH.edges,
    routes: VALENHACK_GRAPH.routes,
    activeRoute,
    routeHopMap,
    routePoints,
    routeCurve,
  }
}

/**
 * Pure 20-node Dual-Layer (12 KG + 8 SQL) graph model for DataHelper with 100% parity.
 */
export function buildDataHelperGraphModel(selectedDataModeId = DATAHELPER_GRAPH.modes[0].id) {
  const activeMode =
    DATAHELPER_GRAPH.modes.find((m) => m.id === selectedDataModeId) || DATAHELPER_GRAPH.modes[0]
  const highlightSet = new Set(activeMode.highlightPath)

  const nodes = DATAHELPER_GRAPH.nodes.map((raw, idx) => {
    const vec = new THREE.Vector3(raw.pos[0] * 0.92, raw.pos[1], raw.pos[2] * 0.96)
    const radius = raw.community === 'core' ? 0.40 : raw.layer === 'kg' ? 0.32 : 0.30
    return {
      ...raw,
      idx,
      vec,
      radius,
      color: DATAHELPER_COMMUNITY_PALETTE[raw.community] || SANCTUARY_PALETTES.datahelper.accent,
      highlighted: highlightSet.has(raw.id),
      phase: idx * 0.71 + 0.3,
    }
  })

  const nodeById = new Map(nodes.map((n) => [n.id, n]))
  const kgNodes = nodes.filter((n) => n.layer === 'kg')
  const sqlNodes = nodes.filter((n) => n.layer === 'sql')

  const bridges = DATAHELPER_GRAPH.bridgeEdges
    .map(([uId, vId], idx) => {
      const nu = nodeById.get(uId)
      const nv = nodeById.get(vId)
      if (!nu || !nv) return null
      const a = nu.vec
      const b = nv.vec
      const c1 = new THREE.Vector3(
        THREE.MathUtils.lerp(a.x, b.x, 0.28),
        THREE.MathUtils.lerp(a.y, b.y, 0.32),
        THREE.MathUtils.lerp(a.z, b.z, 0.28) + (idx % 2 === 0 ? 0.55 : -0.55)
      )
      const c2 = new THREE.Vector3(
        THREE.MathUtils.lerp(a.x, b.x, 0.72),
        THREE.MathUtils.lerp(a.y, b.y, 0.68),
        THREE.MathUtils.lerp(a.z, b.z, 0.72) + (idx % 2 === 0 ? -0.45 : 0.45)
      )
      const curve = new THREE.CatmullRomCurve3([a.clone(), c1, c2, b.clone()])
      const hot = highlightSet.has(uId) || highlightSet.has(vId)
      return { idx, uId, vId, curve, hot }
    })
    .filter(Boolean)

  const communityCenters = [
    { id: 'legal', pos: new THREE.Vector3(-2.6, 4.6, -1.6), color: '#ffb872', radius: 3.6 },
    { id: 'ops', pos: new THREE.Vector3(3.1, 4.4, 0.6), color: '#68bee6', radius: 3.9 },
    { id: 'finance', pos: new THREE.Vector3(6.8, 4.4, 0.5), color: '#ff8248', radius: 3.7 },
  ]

  // 26 deterministic traveling data packets (18 bridge + 8 intra-layer)
  const PACKET_COUNT = 26
  const packets = []
  const rng = createSeededRng(42026)
  for (let i = 0; i < PACKET_COUNT; i++) {
    const isBridge = i < 18 && bridges.length > 0
    if (isBridge) {
      const br = bridges[i % bridges.length]
      packets.push({
        kind: 'bridge',
        curve: br.curve,
        uId: br.uId,
        vId: br.vId,
        speed: 0.22 + rng() * 0.22,
        offset: rng(),
        reverse: i % 2 === 1,
        color: i % 3 === 0 ? '#fff0db' : '#ff9454',
      })
    } else {
      const edgeList = i % 2 === 0 ? DATAHELPER_GRAPH.kgEdges : DATAHELPER_GRAPH.sqlEdges
      const [uId, vId] = edgeList[i % edgeList.length]
      const nu = nodeById.get(uId)
      const nv = nodeById.get(vId)
      if (!nu || !nv) continue
      const mid = new THREE.Vector3().addVectors(nu.vec, nv.vec).multiplyScalar(0.5)
      mid.y += nu.layer === 'kg' ? 0.35 : 0.08
      const curve = new THREE.QuadraticBezierCurve3(nu.vec.clone(), mid, nv.vec.clone())
      packets.push({
        kind: nu.layer,
        curve,
        uId,
        vId,
        speed: 0.26 + rng() * 0.24,
        offset: rng(),
        reverse: false,
        color: nu.layer === 'kg' ? '#ffead0' : '#ff884d',
      })
    }
  }

  return {
    nodes,
    nodeById,
    kgNodes,
    sqlNodes,
    kgEdges: DATAHELPER_GRAPH.kgEdges,
    sqlEdges: DATAHELPER_GRAPH.sqlEdges,
    bridgeEdges: DATAHELPER_GRAPH.bridgeEdges,
    bridges,
    modes: DATAHELPER_GRAPH.modes,
    activeMode,
    highlightSet,
    communityCenters,
    packets,
  }
}

function addPaintedNodeCluster(
  opaqueBuilder,
  additiveBuilder,
  {
    pos,
    radius,
    primaryColor,
    secondaryColor,
    haloColor,
    active,
    selected,
    seed,
    portalClip = true,
    isSql = false,
    leaderDirY = 0,
  }
) {
  const rng = createSeededRng(seed)
  const delay = frontAt(pos, rng(), [0, 1.5, 0], 18)

  // 1. Dark grounding under-dab for painterly figure-ground separation
  opaqueBuilder.addStroke({
    pos,
    dir: [1, 0, 0],
    normal: [0, 0, 1],
    len: radius * (active ? 2.85 : 2.35),
    wid: radius * (active ? 2.65 : 2.2),
    color: active ? '#381e18' : '#1e222e',
    emit: active ? 0.12 : 0.02,
    brush: isSql ? 'knife' : 'dab2',
    facing: STROKE_FACING.BILLBOARD,
    solid: true,
    portalClip,
    aux: rng() * Math.PI * 2,
    delay: Math.max(0.02, delay - 0.04),
    layerPass: 0,
    seed: rng(),
  })

  // 2. Sculptural painted body dabs (impasto pigment touch around node center)
  const dabCount = active ? 7 : 5
  for (let d = 0; d < dabCount; d++) {
    const ang = (d / dabCount) * Math.PI * 2 + rng() * 0.45
    const elev = (rng() - 0.5) * 0.7
    const rOff = radius * (0.28 + rng() * 0.34)
    const ox = pos[0] + Math.cos(ang) * rOff
    const oy = pos[1] + elev * radius * 0.55
    const oz = pos[2] + Math.sin(ang) * rOff

    const useSecondary = d % 2 === 1
    opaqueBuilder.addStroke({
      pos: [ox, oy, oz],
      dir: [-Math.sin(ang), 0.25, Math.cos(ang)],
      normal: [Math.cos(ang), elev, Math.sin(ang)],
      len: radius * (active ? 1.85 : 1.52) * (0.85 + rng() * 0.32),
      wid: radius * (active ? 1.38 : 1.12) * (0.85 + rng() * 0.30),
      color: useSecondary ? secondaryColor : primaryColor,
      emit: active ? 0.65 + (selected ? 0.35 : 0) : 0.22,
      brush: isSql ? (d % 2 === 0 ? 'knife' : 'flat') : d % 2 === 0 ? 'dab' : 'round',
      facing: STROKE_FACING.BILLBOARD,
      body: active && d === 0 ? STROKE_BODY.GOLD_LEAF : STROKE_BODY.STANDARD,
      motion: STROKE_MOTION.SWIRL,
      pop: active,
      portalClip,
      sway: 0.25 + rng() * 0.25,
      aux: ang,
      delay,
      layerPass: 1,
      seed: rng(),
    })
  }

  // 3. Luminous core highlight dot
  opaqueBuilder.addStroke({
    pos,
    dir: [1, 0, 0],
    normal: [0, 0, 1],
    len: radius * (active ? 1.48 : 0.98),
    wid: radius * (active ? 1.48 : 0.98),
    color: active ? '#fff6e8' : secondaryColor,
    emit: active ? 1.15 : 0.36,
    brush: 'dot',
    facing: STROKE_FACING.BILLBOARD,
    unlit: true,
    body: active ? STROKE_BODY.GOLD_LEAF : STROKE_BODY.STANDARD,
    portalClip,
    delay: Math.min(0.96, delay + 0.04),
    layerPass: 2,
    seed: rng(),
  })

  // 4. Concentric camera-facing Halo dash ring (facing = 3) for active / selected / tier-0 nodes
  if (active || selected) {
    additiveBuilder.addHaloRing({
      center: pos,
      radius: radius * (selected ? 2.55 : 2.05),
      count: selected ? 10 : 8,
      color: haloColor,
      emit: selected ? 1.35 : 0.95,
      brush: 'round',
      width: radius * 0.34,
      arcFill: 0.56,
      speed: (seed % 2 === 0 ? 1 : -1) * 0.28,
      seed: rng(),
      portalClip,
      body: STROKE_BODY.GOLD_LEAF,
    })
  }

  // Soft additive wash aura dab behind every node
  additiveBuilder.addStroke({
    pos,
    dir: [1, 0, 0],
    normal: [0, 0, 1],
    len: radius * (active ? 4.4 : 2.8),
    wid: radius * (active ? 4.4 : 2.8),
    color: haloColor,
    emit: active ? 0.68 : 0.24,
    brush: 'wash',
    facing: STROKE_FACING.BILLBOARD,
    unlit: true,
    portalClip,
    delay,
    seed: rng(),
  })

  // Delicate calligraphic liner leader tick connecting active node to its label pill
  if (active && Math.abs(leaderDirY) > 0.01) {
    const sign = leaderDirY > 0 ? 1 : -1
    const tickMidY = pos[1] + sign * (radius + 0.42)
    additiveBuilder.addStroke({
      pos: [pos[0], tickMidY, pos[2]],
      dir: [0, sign, 0],
      normal: [0, 0, 1],
      len: 0.56,
      wid: 0.055,
      color: '#ffe4cc',
      emit: 0.85,
      brush: 'liner',
      facing: STROKE_FACING.RIBBON,
      unlit: true,
      portalClip,
      delay,
      seed: rng(),
    })
  }
}

/**
 * Builds all painterly Stroke Cloud geometries for ValenHack's 20-node municipal graph,
 * 25 directed edges, active shortest-path highlight spline, grounding threads, and Bat Guide.
 */
export function buildValenHackGraphStrokes(
  model,
  { selectedGraphNodeId = null, portalClip = true } = {}
) {
  const nodesOpaque = new StrokeBuilder(512)
  const nodesAdditive = new StrokeBuilder(512)
  const bgEdges = new StrokeBuilder(512)
  const tethers = new StrokeBuilder(64)
  const routeCore = new StrokeBuilder(256)
  const routeHalo = new StrokeBuilder(256)
  const batBuilder = new StrokeBuilder(64)

  // 1. All 20 painted municipal nodes
  for (let i = 0; i < model.nodes.length; i++) {
    const nd = model.nodes[i]
    const active = nd.onRoute
    const selected = selectedGraphNodeId === nd.id
    const primaryColor = active
      ? '#ff6b42'
      : nd.tier === 0
        ? '#e8c4a0'
        : nd.tier === 1
          ? '#7c879e'
          : '#5c667d'
    const secondaryColor = active ? '#fff0db' : nd.tier === 0 ? '#ff9d66' : '#aeb9ce'
    const haloColor = active ? '#ffd0a8' : nd.tier === 0 ? '#ffb480' : '#96a8c6'
    const leaderDirY = active ? (nd.hop % 2 === 1 ? 1 : -1) : 0

    addPaintedNodeCluster(nodesOpaque, nodesAdditive, {
      pos: [nd.vec.x, nd.vec.y, nd.vec.z],
      radius: nd.radius,
      primaryColor,
      secondaryColor,
      haloColor,
      active,
      selected,
      seed: 1200 + i * 37,
      portalClip,
      isSql: false,
      leaderDirY,
    })
  }

  // 2. All 25 directed curved edges rendered as calligraphic liner brushstrokes
  for (let e = 0; e < model.edges.length; e++) {
    const [uId, vId] = model.edges[e]
    const nu = model.nodeById.get(uId)
    const nv = model.nodeById.get(vId)
    if (!nu || !nv) continue
    const mid = new THREE.Vector3().addVectors(nu.vec, nv.vec).multiplyScalar(0.5)
    mid.y += Math.min(1.3, nu.vec.distanceTo(nv.vec) * 0.08 + 0.28)
    const curve = new THREE.QuadraticBezierCurve3(nu.vec.clone(), mid, nv.vec.clone())

    const palette =
      nu.tier === 0
        ? ['#ffd6ba', '#ff8854']
        : nu.tier === 1
          ? ['#cbb59e', '#8290ad']
          : ['#75829e', '#4d5770']

    scatterCurveStrokes(bgEdges, curve, {
      count: 7,
      seed: 2200 + e * 29,
      palette,
      brush: 'liner',
      lengthScale: 1.48,
      width: nu.tier === 0 ? 0.11 : 0.08,
      jitterRadius: 0.025,
      facing: STROKE_FACING.RIBBON,
      emit: nu.tier === 0 ? 0.45 : 0.22,
      unlit: true,
      motion: STROKE_MOTION.NONE,
      portalClip,
      bendAmp: 0.05,
    })
  }

  // 3. Tier-0 vertical grounding liner threads
  const tier0 = model.nodes.filter((n) => n.tier === 0)
  for (let i = 0; i < tier0.length; i++) {
    const p = tier0[i].vec
    const lineCurve = new THREE.LineCurve3(
      new THREE.Vector3(p.x, p.y - 0.35, p.z),
      new THREE.Vector3(p.x, p.y - 3.3, p.z)
    )
    scatterCurveStrokes(tethers, lineCurve, {
      count: 5,
      seed: 2700 + i * 19,
      palette: ['#ffa266', '#4a2920'],
      brush: 'liner',
      lengthScale: 1.4,
      width: 0.075,
      jitterRadius: 0.015,
      facing: STROKE_FACING.RIBBON,
      emit: 0.38,
      unlit: true,
      motion: STROKE_MOTION.NONE,
      portalClip,
    })
  }

  // 4. Active shortest-path route highlight (impasto gold/cream core + warm vermilion additive halo)
  if (model.routeCurve) {
    scatterCurveStrokes(routeCore, model.routeCurve, {
      count: 76,
      seed: 3101,
      palette: ['#fff6e8', '#ffd6ba', '#ff8248'],
      brush: ['round', 'liner'],
      lengthScale: 1.65,
      width: 0.17,
      jitterRadius: 0.03,
      facing: STROKE_FACING.RIBBON,
      emit: 1.18,
      unlit: true,
      motion: STROKE_MOTION.SWIRL,
      body: STROKE_BODY.GOLD_LEAF,
      portalClip,
      bendAmp: 0.08,
      sway: 0.22,
    })

    scatterCurveStrokes(routeHalo, model.routeCurve, {
      count: 56,
      seed: 3187,
      palette: ['#ff5e3a', '#ff8e52', '#ffd6ba'],
      brush: ['wash', 'flat'],
      lengthScale: 1.85,
      width: 0.44,
      jitterRadius: 0.06,
      facing: STROKE_FACING.RIBBON,
      emit: 0.85,
      unlit: true,
      motion: STROKE_MOTION.SWIRL,
      portalClip,
      bendAmp: 0.10,
      sway: 0.25,
    })
  }

  // 5. Sculpted painterly Bat Guide (miniature brushstroke origami bat gliding along active route)
  const batRng = createSeededRng(3901)
  // Body strokes along local +Z
  for (let b = 0; b < 6; b++) {
    const zOff = (b / 5 - 0.5) * 0.58
    batBuilder.addStroke({
      pos: [0, 0.02 * Math.sin(b), zOff],
      dir: [0, 0, 1],
      normal: [0, 1, 0],
      len: 0.42,
      wid: 0.22 - Math.abs(zOff) * 0.25,
      color: b % 2 === 0 ? '#fff2e2' : '#ffb886',
      emit: 1.05,
      brush: 'dab',
      facing: STROKE_FACING.SURFACE,
      body: STROKE_BODY.GOLD_LEAF,
      portalClip,
      seed: batRng(),
      delay: 0.02,
    })
  }
  // Swept painted wings (left & right blade/knife strokes with gentle flap motion)
  for (const side of [-1, 1]) {
    for (let w = 0; w < 5; w++) {
      const span = 0.22 + w * 0.14
      const sweepZ = -0.04 - w * 0.055
      batBuilder.addStroke({
        pos: [side * span, 0.04 + w * 0.015, sweepZ],
        dir: [side * 0.92, 0.12, -0.34],
        normal: [0, 1, 0],
        len: 0.36 + (4 - w) * 0.04,
        wid: 0.18,
        color: w < 2 ? '#ff6a3d' : '#ff985c',
        emit: 0.95,
        brush: w % 2 === 0 ? 'blade' : 'knife',
        facing: STROKE_FACING.SURFACE,
        motion: STROKE_MOTION.WIND,
        portalClip,
        bend: side * 0.22,
        sway: 2.2,
        seed: batRng(),
        delay: 0.02,
      })
    }
  }

  return {
    nodesOpaqueGeo: nodesOpaque.buildGeometry(),
    nodesAdditiveGeo: nodesAdditive.buildGeometry(),
    bgEdgesGeo: bgEdges.buildGeometry(),
    tetherGeo: tethers.buildGeometry(),
    routeCoreGeo: routeCore.buildGeometry(),
    routeHaloGeo: routeHalo.buildGeometry(),
    batGeo: batBuilder.buildGeometry(),
    stats: {
      nodeCount: model.nodes.length,
      edgeCount: model.edges.length,
      routeHopCount: model.activeRoute.path.length,
      totalStrokes:
        nodesOpaque.count +
        nodesAdditive.count +
        bgEdges.count +
        tethers.count +
        routeCore.count +
        routeHalo.count +
        batBuilder.count,
    },
  }
}

/**
 * Builds all painterly Stroke Cloud geometries for DataHelper's 20-node Dual-Layer
 * Architecture (12 Upper KG + 8 Lower SQL), SQL painted deck, 7 vertical curved tether
 * filaments, and 3 painted community halos.
 */
export function buildDataHelperGraphStrokes(
  model,
  { selectedGraphNodeId = null, portalClip = true } = {}
) {
  const nodesOpaque = new StrokeBuilder(512)
  const nodesAdditive = new StrokeBuilder(512)
  const kgEdges = new StrokeBuilder(384)
  const sqlEdges = new StrokeBuilder(256)
  const sqlDeckOpaque = new StrokeBuilder(256)
  const sqlDeckGrid = new StrokeBuilder(256)
  const bridgesActive = new StrokeBuilder(256)
  const bridgesAmbient = new StrokeBuilder(256)
  const communityHalos = new StrokeBuilder(256)

  // 1. All 20 painted nodes (12 Upper KG + 8 Lower SQL)
  for (let i = 0; i < model.nodes.length; i++) {
    const nd = model.nodes[i]
    const isSql = nd.layer === 'sql'
    const active = nd.highlighted
    const selected = selectedGraphNodeId === nd.id
    const primaryColor = active ? (isSql ? '#ff884d' : nd.color) : '#606b82'
    const secondaryColor = active ? '#fff2e0' : isSql ? '#d49a74' : '#9eb0c8'
    const haloColor = isSql ? '#ffa463' : nd.color
    const leaderDirY = active
      ? isSql
        ? i % 2 === 0
          ? -1
          : 1
        : i % 2 === 0
          ? 1
          : -1
      : 0

    addPaintedNodeCluster(nodesOpaque, nodesAdditive, {
      pos: [nd.vec.x, nd.vec.y, nd.vec.z],
      radius: nd.radius,
      primaryColor,
      secondaryColor,
      haloColor,
      active,
      selected,
      seed: 5100 + i * 41,
      portalClip,
      isSql,
      leaderDirY,
    })
  }

  // 2. 15 Upper Knowledge Graph curved brushstroke edges
  for (let e = 0; e < model.kgEdges.length; e++) {
    const [uId, vId] = model.kgEdges[e]
    const nu = model.nodeById.get(uId)
    const nv = model.nodeById.get(vId)
    if (!nu || !nv) continue
    const mid = new THREE.Vector3().addVectors(nu.vec, nv.vec).multiplyScalar(0.5)
    mid.y += Math.min(1.2, nu.vec.distanceTo(nv.vec) * 0.08 + 0.34)
    const curve = new THREE.QuadraticBezierCurve3(nu.vec.clone(), mid, nv.vec.clone())

    scatterCurveStrokes(kgEdges, curve, {
      count: 8,
      seed: 6100 + e * 23,
      palette: [nu.color, nv.color],
      brush: ['liner', 'round'],
      lengthScale: 1.5,
      width: 0.11,
      jitterRadius: 0.03,
      facing: STROKE_FACING.RIBBON,
      emit: 0.56,
      unlit: true,
      motion: STROKE_MOTION.SWIRL,
      portalClip,
      bendAmp: 0.06,
      sway: 0.16,
    })
  }

  // 3. 9 Lower Relational SQL brushstroke edges
  for (let e = 0; e < model.sqlEdges.length; e++) {
    const [uId, vId] = model.sqlEdges[e]
    const nu = model.nodeById.get(uId)
    const nv = model.nodeById.get(vId)
    if (!nu || !nv) continue
    const mid = new THREE.Vector3().addVectors(nu.vec, nv.vec).multiplyScalar(0.5)
    mid.y += 0.06
    const curve = new THREE.QuadraticBezierCurve3(nu.vec.clone(), mid, nv.vec.clone())

    scatterCurveStrokes(sqlEdges, curve, {
      count: 7,
      seed: 6600 + e * 31,
      palette: ['#ff9c60', '#ffdcb8'],
      brush: 'liner',
      lengthScale: 1.45,
      width: 0.105,
      jitterRadius: 0.02,
      facing: STROKE_FACING.RIBBON,
      emit: 0.62,
      unlit: true,
      motion: STROKE_MOTION.NONE,
      portalClip,
      bendAmp: 0.02,
    })
  }

  // 4. Lower Relational SQL Painted Gouache Deck + Calligraphic Liner Grid (replaces glass slab)
  const deckRng = createSeededRng(7109)
  const sqlY = -2.38
  const xMin = -7.6
  const xMax = 11.4
  const zMin = -3.8
  const zMax = 3.8

  // Gouache/knife painted deck planks
  for (let r = 0; r < 6; r++) {
    const z = THREE.MathUtils.lerp(zMin + 0.5, zMax - 0.5, r / 5)
    for (let c = 0; c < 10; c++) {
      const x = THREE.MathUtils.lerp(xMin + 0.8, xMax - 0.8, c / 9)
      const pos = [x + (deckRng() - 0.5) * 0.4, sqlY - 0.04, z + (deckRng() - 0.5) * 0.35]
      const sSeed = deckRng()
      sqlDeckOpaque.addStroke({
        pos,
        dir: [1, 0, (deckRng() - 0.5) * 0.08],
        normal: [0, 1, 0],
        len: 2.8 + deckRng() * 1.4,
        wid: 1.55 + deckRng() * 0.55,
        color: deckRng() > 0.35 ? '#222434' : '#2f2524',
        emit: 0.06,
        brush: deckRng() > 0.5 ? 'knife' : 'wash',
        facing: STROKE_FACING.SURFACE,
        solid: true,
        portalClip,
        delay: frontAt(pos, sSeed, [1.9, sqlY, 0], 14),
        layerPass: 0,
        seed: sSeed,
      })
    }
  }

  // Relational SQL calligraphic liner grid rows & columns
  const gridRows = 5
  const gridCols = 10
  for (let r = 0; r <= gridRows; r++) {
    const z = THREE.MathUtils.lerp(zMin, zMax, r / gridRows)
    const lineCurve = new THREE.LineCurve3(
      new THREE.Vector3(xMin, sqlY + 0.05, z),
      new THREE.Vector3(xMax, sqlY + 0.05, z)
    )
    scatterCurveStrokes(sqlDeckGrid, lineCurve, {
      count: 10,
      seed: 7300 + r * 17,
      palette: ['#ff9a5c', '#ffd8b0'],
      brush: 'liner',
      lengthScale: 1.38,
      width: r === 0 || r === gridRows ? 0.10 : 0.065,
      jitterRadius: 0.01,
      facing: STROKE_FACING.SURFACE,
      emit: 0.55,
      unlit: true,
      motion: STROKE_MOTION.NONE,
      portalClip,
      bendAmp: 0.01,
    })
  }
  for (let c = 0; c <= gridCols; c++) {
    const x = THREE.MathUtils.lerp(xMin, xMax, c / gridCols)
    const lineCurve = new THREE.LineCurve3(
      new THREE.Vector3(x, sqlY + 0.05, zMin),
      new THREE.Vector3(x, sqlY + 0.05, zMax)
    )
    scatterCurveStrokes(sqlDeckGrid, lineCurve, {
      count: 5,
      seed: 7500 + c * 19,
      palette: ['#ff9a5c', '#ffd8b0'],
      brush: 'liner',
      lengthScale: 1.38,
      width: c === 0 || c === gridCols ? 0.10 : 0.065,
      jitterRadius: 0.01,
      facing: STROKE_FACING.SURFACE,
      emit: 0.52,
      unlit: true,
      motion: STROKE_MOTION.NONE,
      portalClip,
      bendAmp: 0.01,
    })
  }

  // 5. 7 Vertical Curved Bridge Tether Filaments (KG -> SQL)
  for (let i = 0; i < model.bridges.length; i++) {
    const br = model.bridges[i]
    const target = br.hot ? bridgesActive : bridgesAmbient
    scatterCurveStrokes(target, br.curve, {
      count: br.hot ? 22 : 16,
      seed: 8100 + i * 43,
      palette: br.hot ? ['#fff0db', '#ffaa66', '#ff8248'] : ['#cbb29c', '#8294b4'],
      brush: br.hot ? ['liner', 'round'] : 'liner',
      lengthScale: 1.55,
      width: br.hot ? 0.135 : 0.085,
      jitterRadius: 0.025,
      facing: STROKE_FACING.RIBBON,
      emit: br.hot ? 0.96 : 0.42,
      unlit: true,
      motion: STROKE_MOTION.SWIRL,
      body: br.hot ? STROKE_BODY.GOLD_LEAF : STROKE_BODY.STANDARD,
      portalClip,
      bendAmp: 0.07,
      sway: 0.22,
    })
  }

  // 6. 3 Painterly Community Halo Clouds (legal, ops, finance) — zero legacy sprites
  const haloRng = createSeededRng(8611)
  for (let i = 0; i < model.communityCenters.length; i++) {
    const comm = model.communityCenters[i]
    const center = [comm.pos.x, comm.pos.y, comm.pos.z]
    communityHalos.addHaloRing({
      center,
      radius: comm.radius,
      count: 14,
      color: comm.color,
      emit: 0.48,
      brush: 'dryRound',
      width: 0.42,
      arcFill: 0.52,
      speed: (i % 2 === 0 ? 1 : -1) * 0.12,
      seed: haloRng(),
      portalClip,
    })
    communityHalos.addStroke({
      pos: center,
      dir: [1, 0, 0],
      normal: [0, 0, 1],
      len: comm.radius * 2.1,
      wid: comm.radius * 1.9,
      color: comm.color,
      emit: 0.24,
      brush: 'wash',
      facing: STROKE_FACING.BILLBOARD,
      unlit: true,
      portalClip,
      seed: haloRng(),
      delay: 0.08,
    })
  }

  return {
    nodesOpaqueGeo: nodesOpaque.buildGeometry(),
    nodesAdditiveGeo: nodesAdditive.buildGeometry(),
    kgEdgesGeo: kgEdges.buildGeometry(),
    sqlEdgesGeo: sqlEdges.buildGeometry(),
    sqlDeckOpaqueGeo: sqlDeckOpaque.buildGeometry(),
    sqlDeckGridGeo: sqlDeckGrid.buildGeometry(),
    bridgesActiveGeo: bridgesActive.buildGeometry(),
    bridgesAmbientGeo: bridgesAmbient.buildGeometry(),
    communityHalosGeo: communityHalos.buildGeometry(),
    stats: {
      nodeCount: model.nodes.length,
      kgNodeCount: model.kgNodes.length,
      sqlNodeCount: model.sqlNodes.length,
      kgEdgeCount: model.kgEdges.length,
      sqlEdgeCount: model.sqlEdges.length,
      bridgeCount: model.bridges.length,
      packetCount: model.packets.length,
      totalStrokes:
        nodesOpaque.count +
        nodesAdditive.count +
        kgEdges.count +
        sqlEdges.count +
        sqlDeckOpaque.count +
        sqlDeckGrid.count +
        bridgesActive.count +
        bridgesAmbient.count +
        communityHalos.count,
    },
  }
}

/**
 * Creates a dynamic Stroke Cloud InstancedBufferGeometry for traveling route pulses (ValenHack)
 * or traveling data packets (DataHelper), updated cleanly in-place inside useFrame.
 */
export function buildDynamicPulsesStrokeGeometry(
  count,
  {
    colorPrimary = '#fff4e6',
    colorSecondary = '#ff7a45',
    length = 0.72,
    width = 0.16,
    portalClip = true,
  } = {}
) {
  const builder = new StrokeBuilder(Math.max(16, count))
  for (let i = 0; i < count; i++) {
    builder.addStroke({
      pos: [0, 0, 0],
      dir: [1, 0, 0],
      normal: [0, 1, 0],
      len: length,
      wid: width,
      color: i % 3 === 0 ? colorPrimary : colorSecondary,
      emit: 1.45,
      brush: i % 2 === 0 ? 'liner' : 'dab',
      facing: STROKE_FACING.RIBBON,
      unlit: true,
      body: i % 3 === 0 ? STROKE_BODY.GOLD_LEAF : STROKE_BODY.STANDARD,
      portalClip,
      delay: 0.01,
      seed: ((i * 0.6180339) % 1),
    })
  }
  const geo = builder.buildGeometry()
  // Large bounding sphere prevents frustum culling while pulses move dynamically along splines
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 42)
  return geo
}

/**
 * Creates a painterly Stroke Cloud concentric Halo ring (used for hovered node bursts & Stage 2 pulse rings).
 */
export function buildPulseRingStrokeGeometry({
  color = '#ff884d',
  radius = 0.62,
  count = 12,
  width = 0.11,
  speed = 0.42,
  portalClip = true,
} = {}) {
  const builder = new StrokeBuilder(count + 4)
  builder.addHaloRing({
    center: [0, 0, 0],
    radius,
    count,
    color,
    emit: 1.2,
    brush: 'round',
    width,
    arcFill: 0.64,
    speed,
    seed: 0.37,
    portalClip,
    body: STROKE_BODY.GOLD_LEAF,
  })
  return builder.buildGeometry()
}

/**
 * Builds painterly wash/gouache brushstroke planes for floating multimodal document cards
 * (PDF, XLS, WAV) in DataHelper and floating study plates in ValenHack, harmonized with each Sanctuary Palette.
 */
export function buildPaintedCardStrokes({
  width = 5.6,
  height = 3.5,
  sanctuaryId = 'datahelper',
  accentHex = '#ff884d',
  secondaryHex = '#ffead0',
  seed = 9001,
  portalClip = true,
} = {}) {
  const rng = createSeededRng(seed)
  const pal = SANCTUARY_PALETTES[sanctuaryId] || SANCTUARY_PALETTES.datahelper
  const opaqueBuilder = new StrokeBuilder(128)
  const additiveBuilder = new StrokeBuilder(48)

  const halfW = width * 0.5
  const halfH = height * 0.5
  const backingPalette =
    sanctuaryId === 'datahelper'
      ? ['#241d1a', '#2c221e', '#1e1c24', '#33261f']
      : ['#241b1e', '#2c1f22', '#1f1b24', '#342220']

  // 1. Overlapping gouache & wash backing strokes forming a hand-painted card plane
  const cols = 6
  const rows = 4
  for (let r = 0; r < rows; r++) {
    const y = THREE.MathUtils.lerp(-halfH * 0.82, halfH * 0.82, r / (rows - 1))
    for (let c = 0; c < cols; c++) {
      const x = THREE.MathUtils.lerp(-halfW * 0.84, halfW * 0.84, c / (cols - 1))
      const pos = [x + (rng() - 0.5) * 0.22, y + (rng() - 0.5) * 0.16, -0.04 - rng() * 0.03]
      const sSeed = rng()
      opaqueBuilder.addStroke({
        pos,
        dir: [1, (rng() - 0.5) * 0.14, 0],
        normal: [0, 0, 1],
        len: (width / cols) * (1.85 + rng() * 0.55),
        wid: (height / rows) * (1.55 + rng() * 0.45),
        color: pick(backingPalette, rng),
        emit: 0.05,
        brush: (r + c) % 2 === 0 ? 'wash' : 'flat2',
        facing: STROKE_FACING.SURFACE,
        solid: true,
        portalClip,
        bend: (rng() - 0.5) * 0.12,
        delay: frontAt(pos, sSeed, [0, 0, 0], 6),
        layerPass: 0,
        seed: sSeed,
      })
    }
  }

  // 2. Deckled gouache border trim strokes along all 4 card edges
  const addEdgeTrim = (x0, y0, x1, y1, count, color, isGold = false) => {
    const edgeCurve = new THREE.LineCurve3(
      new THREE.Vector3(x0, y0, 0.015),
      new THREE.Vector3(x1, y1, 0.015)
    )
    scatterCurveStrokes(opaqueBuilder, edgeCurve, {
      count,
      seed: Math.floor(rng() * 99999),
      color,
      brush: isGold ? 'knife' : 'dryFlat',
      lengthScale: 1.45,
      width: isGold ? 0.18 : 0.24,
      jitterRadius: 0.03,
      facing: STROKE_FACING.SURFACE,
      emit: isGold ? 0.48 : 0.22,
      unlit: false,
      motion: STROKE_MOTION.NONE,
      body: isGold ? STROKE_BODY.GOLD_LEAF : STROKE_BODY.STANDARD,
      portalClip,
      bendAmp: 0.05,
    })
  }

  addEdgeTrim(-halfW, halfH, halfW, halfH, 7, secondaryHex, true)
  addEdgeTrim(-halfW, -halfH, halfW, -halfH, 7, accentHex, false)
  addEdgeTrim(-halfW, -halfH, -halfW, halfH, 5, pal.secondary, false)
  addEdgeTrim(halfW, -halfH, halfW, halfH, 5, accentHex, false)

  // 3. Soft backlit warm painted wash aura behind the document card
  for (let g = 0; g < 6; g++) {
    const gx = (g / 5 - 0.5) * width * 0.85
    const gy = (rng() - 0.5) * height * 0.45
    additiveBuilder.addStroke({
      pos: [gx, gy, -0.18],
      dir: [1, (rng() - 0.5) * 0.2, 0],
      normal: [0, 0, 1],
      len: width * 0.48,
      wid: height * 0.62,
      color: g % 2 === 0 ? accentHex : secondaryHex,
      emit: 0.26,
      brush: 'wash',
      facing: STROKE_FACING.SURFACE,
      unlit: true,
      portalClip,
      delay: 0.06,
      seed: rng(),
    })
  }

  return {
    opaqueGeo: opaqueBuilder.buildGeometry(),
    additiveGeo: additiveBuilder.buildGeometry(),
    strokeCount: opaqueBuilder.count + additiveBuilder.count,
  }
}

/**
 * Builds sculptural painted Stroke Cloud sanctuary base landmarks & distant Halo beacons
 * for ValenHack and DataHelper so both read richly from Origins across the forward -Z Sanctuary Fan.
 */
export function buildProjectSanctuaryBaseStrokes(
  sanctuaryId = 'valenhack',
  { seed = 7701, portalClip = true } = {}
) {
  const rng = createSeededRng(seed)
  const isData = sanctuaryId === 'datahelper'
  const pal = SANCTUARY_PALETTES[sanctuaryId] || SANCTUARY_PALETTES.valenhack

  const opaqueBuilder = new StrokeBuilder(512)
  const additiveBuilder = new StrokeBuilder(256)

  const plinthPalette = isData
    ? ['#221d1a', '#352822', '#523828', '#8a5838', '#d98a4e']
    : ['#211b1c', '#332226', '#4d2b2b', '#8c3d2d', '#d9663c']

  // 1. Sculptural floating painted plinth ring beneath the project sanctuary
  scatterRingStrokes(opaqueBuilder, {
    center: [0, -6.2, 0],
    innerRadius: 4.5,
    outerRadius: 12.2,
    count: 150,
    seed: seed + 17,
    palette: plinthPalette,
    brush: ['knife', 'flat2', 'dryFlat'],
    lengthRange: [2.2, 4.6],
    widthRange: [0.85, 1.75],
    tilt: [Math.PI / 2, 0, 0],
    thickness: 1.1,
    spiralPitch: isData ? -0.18 : 0.18,
    emit: 0.08,
    unlit: false,
    nofog: false,
    portalClip,
    facing: STROKE_FACING.SURFACE,
    motion: STROKE_MOTION.SWIRL,
    goldChance: 0.18,
  })

  // 2. Two painterly sentinel framing arches / columns flanking the sanctuary silhouette from afar
  const archPalette = [pal.underpaintingLight, pal.accent, pal.secondary]
  for (const side of [-1, 1]) {
    const pts = isData
      ? [
          new THREE.Vector3(side * 10.2, -5.8, -2.2),
          new THREE.Vector3(side * 11.4, -0.8, -3.4),
          new THREE.Vector3(side * 9.8, 4.8, -4.6),
          new THREE.Vector3(side * 5.6, 8.6, -5.8),
        ]
      : [
          new THREE.Vector3(side * 10.6, -5.2, -1.8),
          new THREE.Vector3(side * 11.8, 1.2, -3.6),
          new THREE.Vector3(side * 8.4, 7.2, -5.2),
          new THREE.Vector3(side * 3.8, 10.2, -6.2),
        ]
    const curve = new THREE.CatmullRomCurve3(pts)
    scatterCurveStrokes(opaqueBuilder, curve, {
      count: 34,
      seed: seed + (side > 0 ? 101 : 211),
      palette: archPalette,
      brush: ['knife', 'flat', 'round2'],
      lengthScale: 1.65,
      width: 0.92,
      jitterRadius: 0.28,
      facing: STROKE_FACING.RIBBON,
      emit: 0.18,
      unlit: false,
      motion: STROKE_MOTION.SWIRL,
      body: STROKE_BODY.STANDARD,
      portalClip,
      bendAmp: 0.14,
      sway: 0.12,
    })
  }

  // 3. Distant horizon Halo beacon so the Sanctuary reads cleanly from Origins (~120u away)
  additiveBuilder.addHaloRing({
    center: [0, isData ? 1.8 : 2.6, -2.5],
    radius: 7.4,
    count: 16,
    color: pal.accent,
    emit: 0.92,
    brush: 'round',
    width: 0.58,
    arcFill: 0.56,
    speed: isData ? -0.14 : 0.16,
    seed: rng(),
    portalClip,
    body: STROKE_BODY.GOLD_LEAF,
  })
  additiveBuilder.addHaloRing({
    center: [0, isData ? 1.8 : 2.6, -2.5],
    radius: 11.2,
    count: 20,
    color: pal.secondary,
    emit: 0.54,
    brush: 'dryRound',
    width: 0.44,
    arcFill: 0.44,
    speed: isData ? 0.09 : -0.11,
    seed: rng(),
    portalClip,
  })

  return {
    opaqueGeo: opaqueBuilder.buildGeometry(),
    additiveGeo: additiveBuilder.buildGeometry(),
    stats: {
      sanctuaryId,
      opaqueCount: opaqueBuilder.count,
      additiveCount: additiveBuilder.count,
      totalStrokes: opaqueBuilder.count + additiveBuilder.count,
    },
  }
}

/**
 * Creates a SpriteMaterial patched with MRT pass-through (`gAux.b = -1.0`) for crisp
 * 20-node billboard text labels immune to impasto relief distortion and bloom washout.
 */
export function createGalleryLabelPassMaterial(
  texture = null,
  { opacity = 0.96, depthTest = true } = {}
) {
  const mat = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    opacity,
    depthWrite: false,
    depthTest,
    toneMapped: false,
    fog: false,
  })
  mat.name = 'gallery-label-text'
  return createPassTextMaterial(mat)
}

/**
 * Creates a MeshBasicMaterial patched with MRT pass-through (`gAux.b = -1.0`) for sharp
 * editorial card diagrams/headings sitting atop painterly Stroke Cloud gouache cards.
 */
export function createCardFacePassMaterial(texture = null, { opacity = 0.95 } = {}) {
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    fog: false,
  })
  mat.name = 'gallery-card-label-text'
  return createPassTextMaterial(mat)
}
