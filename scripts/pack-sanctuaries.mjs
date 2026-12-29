#!/usr/bin/env node
/**
 * Offline SCB1 -> PISB1 124-byte Pre-Interleaved Sanctuary Binary Packer
 *
 * Converts the 7 Blender-sculpted SCB1 Structure-of-Arrays sanctuary binaries into
 * @repr(C) 4-byte-aligned PISB1 Array-of-Structures (124 bytes / 31 f32 per stroke)
 * binaries ready for zero-JSON < 0.1 ms Web Worker header parsing and single
 * gl.bufferSubData GPU upload.
 *
 * Usage:
 *   node scripts/pack-sanctuaries.mjs [--src <dir>] [--out <dir>]
 *
 * Defaults:
 *   --src /home/juan/Desktop/Programacion/Proyectos/Portfolio/paintbrushrework/public/sanctuaries
 *   --out <repo>/web/sanctuaries
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const REPO_ROOT = path.resolve(__dirname, '..')

export const DEFAULT_SRC_DIR =
  '/home/juan/Desktop/Programacion/Proyectos/Portfolio/paintbrushrework/public/sanctuaries'
export const DEFAULT_OUT_DIR = path.join(REPO_ROOT, 'web', 'sanctuaries')

// ==================== PISB1 Binary Constants ====================
export const PISB_MAGIC = 0x42534950 // "PISB" little-endian [0x50, 0x49, 0x53, 0x42]
export const PISB_VERSION = 1
export const PISB_HEADER_WORDS = 268
export const PISB_HEADER_BYTES = PISB_HEADER_WORDS * 4 // 1072 bytes (16-byte aligned)
export const PISB_MAX_LAYERS = 16
export const PISB_LAYER_DESC_WORDS = 12
export const PISB_LAYER_DESC_BYTES = PISB_LAYER_DESC_WORDS * 4 // 48 bytes
export const PISB_PIVOT_FLOATS = 64
export const STROKE_FLOATS = 31
export const STROKE_BYTES = STROKE_FLOATS * 4 // 124 bytes
export const PORTAL_CLIP_BIT = 1 << 12

// Blend modes
export const BLEND_OPAQUE = 0
export const BLEND_TRANSLUCENT = 1
export const BLEND_ADDITIVE = 2

// Layer flags
export const FLAG_DEPTH_TEST = 1 << 0 // 1
export const FLAG_DEPTH_WRITE = 1 << 1 // 2
export const FLAG_PORTAL_CLIP = 1 << 2 // 4
export const FLAG_LOD_ELIGIBLE = 1 << 16 // 65536

export const FLAGS_OPAQUE = FLAG_DEPTH_TEST | FLAG_DEPTH_WRITE | FLAG_PORTAL_CLIP // 7
export const FLAGS_NON_OPAQUE = FLAG_DEPTH_TEST | FLAG_PORTAL_CLIP // 5

// Canonical Layer Role Enum (mirrored in Blood runtime)
export const LAYER_ROLES = Object.freeze({
  ROLE_STATIC_ENV: 0,
  ROLE_WATER: 1,
  ROLE_GLOW: 2,
  ROLE_ORIGINS_ORBIT: 3,
  ROLE_ORIGINS_FRAGMENT_0: 10,
  ROLE_ORIGINS_FRAGMENT_1: 11,
  ROLE_ORIGINS_FRAGMENT_2: 12,
  ROLE_ORIGINS_FRAGMENT_3: 13,
  ROLE_ORIGINS_FRAGMENT_4: 14,
  ROLE_ORIGINS_FRAGMENT_5: 15,
  ROLE_ORIGINS_FRAGMENT_6: 16,
  ROLE_ORIGINS_FRAGMENT_7: 17,
  ROLE_TECH_WASH: 20,
  ROLE_TECH_MATH: 21,
  ROLE_TECH_CODE: 22,
  ROLE_PY_POOL_GLINT: 30,
  ROLE_ROBOT_HEAD_SOLID: 31,
  ROLE_ROBOT_HEAD_GLOW: 32,
  ROLE_ROBOT_TORSO_SOLID: 33,
  ROLE_ROBOT_TORSO_GLOW: 34,
  ROLE_ROBOT_LEFT_ARM: 35,
  ROLE_ROBOT_RIGHT_ARM: 36,
  ROLE_ROBOT_HOVER_WAVE_0: 37,
  ROLE_ROBOT_HOVER_WAVE_1: 38,
  ROLE_ROBOT_HOVER_WAVE_2: 39,
  ROLE_AYA_SIGNOFF_STONE: 40,
  ROLE_AYA_BEAM: 41,
  ROLE_AYA_OLD_PAN: 42,
  ROLE_AYA_NEW_PAN: 43,
  ROLE_AYA_SWEEP_STREAM: 44,
  ROLE_AYA_TIER_GLOW_1: 45,
  ROLE_AYA_TIER_GLOW_2: 46,
  ROLE_AYA_TIER_GLOW_3: 47,
  ROLE_AYA_TIER_GLOW_4: 48,
  ROLE_AYA_TIER_GLOW_5: 49,
  ROLE_AYA_TIER_GLOW_6: 50,
  ROLE_DS_WIND: 60,
  ROLE_DS_PACKETS: 61,
})

// Canonical Sanctuary Table (id -> numeric sanctuary_id)
export const SANCTUARY_SPECS = Object.freeze([
  { id: 'origins', numericId: 0 },
  { id: 'tech', numericId: 1 },
  { id: 'python-ai', numericId: 2 },
  { id: 'aya', numericId: 3 },
  { id: 'datahelper', numericId: 4 },
  { id: 'valenhack', numericId: 5 },
  { id: 'data-science', numericId: 6 },
])

/**
 * Exact layer metadata mapping derived from the reference React Three Fiber world components:
 *   - OriginsSanctuary.jsx
 *   - TechJourneySanctuary.jsx
 *   - PythonAiSanctuary.jsx & PaintedCompanionRobot.jsx
 *   - PaintedProjectSanctuaries.jsx (AyaSanctuaryBase, DataHelperSanctuaryBase, ValenHackSanctuaryBase)
 *   - DataScienceSanctuary.jsx
 */
export const LAYER_CONFIG = Object.freeze({
  origins: {
    solid: { blend: BLEND_OPAQUE, role: LAYER_ROLES.ROLE_STATIC_ENV, lodCandidate: true },
    water: { blend: BLEND_TRANSLUCENT, role: LAYER_ROLES.ROLE_WATER, lodCandidate: true },
    glow: { blend: BLEND_ADDITIVE, role: LAYER_ROLES.ROLE_GLOW, lodCandidate: false },
    orbit: { blend: BLEND_ADDITIVE, role: LAYER_ROLES.ROLE_ORIGINS_ORBIT, lodCandidate: false },
    fragment_0: { blend: BLEND_OPAQUE, role: LAYER_ROLES.ROLE_ORIGINS_FRAGMENT_0, lodCandidate: false },
    fragment_1: { blend: BLEND_OPAQUE, role: LAYER_ROLES.ROLE_ORIGINS_FRAGMENT_1, lodCandidate: false },
    fragment_2: { blend: BLEND_OPAQUE, role: LAYER_ROLES.ROLE_ORIGINS_FRAGMENT_2, lodCandidate: false },
    fragment_3: { blend: BLEND_OPAQUE, role: LAYER_ROLES.ROLE_ORIGINS_FRAGMENT_3, lodCandidate: false },
    fragment_4: { blend: BLEND_OPAQUE, role: LAYER_ROLES.ROLE_ORIGINS_FRAGMENT_4, lodCandidate: false },
    fragment_5: { blend: BLEND_OPAQUE, role: LAYER_ROLES.ROLE_ORIGINS_FRAGMENT_5, lodCandidate: false },
    fragment_6: { blend: BLEND_OPAQUE, role: LAYER_ROLES.ROLE_ORIGINS_FRAGMENT_6, lodCandidate: false },
    fragment_7: { blend: BLEND_OPAQUE, role: LAYER_ROLES.ROLE_ORIGINS_FRAGMENT_7, lodCandidate: false },
  },
  tech: {
    solid: { blend: BLEND_OPAQUE, role: LAYER_ROLES.ROLE_STATIC_ENV, lodCandidate: true },
    wash: { blend: BLEND_TRANSLUCENT, role: LAYER_ROLES.ROLE_TECH_WASH, lodCandidate: false },
    glow: { blend: BLEND_ADDITIVE, role: LAYER_ROLES.ROLE_GLOW, lodCandidate: false },
    math: { blend: BLEND_OPAQUE, role: LAYER_ROLES.ROLE_TECH_MATH, lodCandidate: false },
    code: { blend: BLEND_OPAQUE, role: LAYER_ROLES.ROLE_TECH_CODE, lodCandidate: false },
  },
  'python-ai': {
    terrace_solid: { blend: BLEND_OPAQUE, role: LAYER_ROLES.ROLE_STATIC_ENV, lodCandidate: true },
    pool_water: { blend: BLEND_OPAQUE, role: LAYER_ROLES.ROLE_WATER, lodCandidate: true },
    pool_glint: { blend: BLEND_ADDITIVE, role: LAYER_ROLES.ROLE_PY_POOL_GLINT, lodCandidate: false },
    robot_head_solid: { blend: BLEND_OPAQUE, role: LAYER_ROLES.ROLE_ROBOT_HEAD_SOLID, lodCandidate: false },
    robot_head_glow: { blend: BLEND_ADDITIVE, role: LAYER_ROLES.ROLE_ROBOT_HEAD_GLOW, lodCandidate: false },
    robot_torso_solid: { blend: BLEND_OPAQUE, role: LAYER_ROLES.ROLE_ROBOT_TORSO_SOLID, lodCandidate: false },
    robot_torso_glow: { blend: BLEND_ADDITIVE, role: LAYER_ROLES.ROLE_ROBOT_TORSO_GLOW, lodCandidate: false },
    robot_left_arm: { blend: BLEND_OPAQUE, role: LAYER_ROLES.ROLE_ROBOT_LEFT_ARM, lodCandidate: false },
    robot_right_arm: { blend: BLEND_OPAQUE, role: LAYER_ROLES.ROLE_ROBOT_RIGHT_ARM, lodCandidate: false },
    robot_hover_wave_0: { blend: BLEND_ADDITIVE, role: LAYER_ROLES.ROLE_ROBOT_HOVER_WAVE_0, lodCandidate: false },
    robot_hover_wave_1: { blend: BLEND_ADDITIVE, role: LAYER_ROLES.ROLE_ROBOT_HOVER_WAVE_1, lodCandidate: false },
    robot_hover_wave_2: { blend: BLEND_ADDITIVE, role: LAYER_ROLES.ROLE_ROBOT_HOVER_WAVE_2, lodCandidate: false },
  },
  aya: {
    solid: { blend: BLEND_OPAQUE, role: LAYER_ROLES.ROLE_STATIC_ENV, lodCandidate: true },
    water: { blend: BLEND_TRANSLUCENT, role: LAYER_ROLES.ROLE_WATER, lodCandidate: true },
    glow: { blend: BLEND_ADDITIVE, role: LAYER_ROLES.ROLE_GLOW, lodCandidate: false },
    signoff_stone: { blend: BLEND_OPAQUE, role: LAYER_ROLES.ROLE_AYA_SIGNOFF_STONE, lodCandidate: false },
    beam: { blend: BLEND_OPAQUE, role: LAYER_ROLES.ROLE_AYA_BEAM, lodCandidate: false },
    old_pan: { blend: BLEND_OPAQUE, role: LAYER_ROLES.ROLE_AYA_OLD_PAN, lodCandidate: false },
    new_pan: { blend: BLEND_OPAQUE, role: LAYER_ROLES.ROLE_AYA_NEW_PAN, lodCandidate: false },
    sweep_stream: { blend: BLEND_ADDITIVE, role: LAYER_ROLES.ROLE_AYA_SWEEP_STREAM, lodCandidate: false },
    tier_glow_1: { blend: BLEND_ADDITIVE, role: LAYER_ROLES.ROLE_AYA_TIER_GLOW_1, lodCandidate: false },
    tier_glow_2: { blend: BLEND_ADDITIVE, role: LAYER_ROLES.ROLE_AYA_TIER_GLOW_2, lodCandidate: false },
    tier_glow_3: { blend: BLEND_ADDITIVE, role: LAYER_ROLES.ROLE_AYA_TIER_GLOW_3, lodCandidate: false },
    tier_glow_4: { blend: BLEND_ADDITIVE, role: LAYER_ROLES.ROLE_AYA_TIER_GLOW_4, lodCandidate: false },
    tier_glow_5: { blend: BLEND_ADDITIVE, role: LAYER_ROLES.ROLE_AYA_TIER_GLOW_5, lodCandidate: false },
    tier_glow_6: { blend: BLEND_ADDITIVE, role: LAYER_ROLES.ROLE_AYA_TIER_GLOW_6, lodCandidate: false },
  },
  datahelper: {
    opaque: { blend: BLEND_OPAQUE, role: LAYER_ROLES.ROLE_STATIC_ENV, lodCandidate: true },
    translucent: { blend: BLEND_TRANSLUCENT, role: LAYER_ROLES.ROLE_STATIC_ENV, lodCandidate: true },
    additive: { blend: BLEND_ADDITIVE, role: LAYER_ROLES.ROLE_STATIC_ENV, lodCandidate: false },
  },
  valenhack: {
    opaque: { blend: BLEND_OPAQUE, role: LAYER_ROLES.ROLE_STATIC_ENV, lodCandidate: true },
    translucent: { blend: BLEND_TRANSLUCENT, role: LAYER_ROLES.ROLE_STATIC_ENV, lodCandidate: true },
    additive: { blend: BLEND_ADDITIVE, role: LAYER_ROLES.ROLE_STATIC_ENV, lodCandidate: false },
  },
  'data-science': {
    terrain: { blend: BLEND_OPAQUE, role: LAYER_ROLES.ROLE_STATIC_ENV, lodCandidate: true },
    foliage: { blend: BLEND_OPAQUE, role: LAYER_ROLES.ROLE_STATIC_ENV, lodCandidate: true },
    wind: { blend: BLEND_ADDITIVE, role: LAYER_ROLES.ROLE_DS_WIND, lodCandidate: false },
    packets: { blend: BLEND_ADDITIVE, role: LAYER_ROLES.ROLE_DS_PACKETS, lodCandidate: false },
  },
})

// ==================== SCB1 Parser ====================

export function parseScb1(buffer) {
  const ab = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength)
  if (ab.byteLength < 8) {
    throw new Error('SCB1 buffer too small')
  }
  const bytes = new Uint8Array(ab)
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3])
  if (magic !== 'SCB1') {
    throw new Error(`Unexpected SCB1 magic "${magic}"`)
  }
  const view = new DataView(ab)
  const manifestLen = view.getUint32(4, true)
  const headerPaddedLen = (8 + manifestLen + 3) & ~3
  if (headerPaddedLen > ab.byteLength) {
    throw new Error('SCB1 truncated header')
  }
  const manifest = JSON.parse(new TextDecoder('utf-8').decode(new Uint8Array(ab, 8, manifestLen)))
  let offset = headerPaddedLen
  const layers = []

  for (const spec of manifest.layers || []) {
    const count = spec.count || 0
    const takeF32 = (n) => {
      const byteLen = n * 4
      if (offset + byteLen > ab.byteLength) {
        throw new Error(`SCB1 truncated layer "${spec.name}"`)
      }
      const arr = new Float32Array(ab, offset, n)
      offset += byteLen
      return arr
    }
    layers.push({
      name: spec.name,
      count,
      boundingSphere: spec.boundingSphere || [0, 0, 0, 1],
      aPosPart: takeF32(count * 4),
      aDirLen: takeF32(count * 4),
      aNormWid: takeF32(count * 4),
      aColEmit: takeF32(count * 4),
      aStyle: takeF32(count * 4),
      aReveal: takeF32(count * 4),
      aShape: takeF32(count * 4),
      aCurvature: takeF32(count * 3),
    })
  }

  if (offset !== ab.byteLength) {
    throw new Error(`SCB1 trailing bytes: consumed ${offset} of ${ab.byteLength}`)
  }

  return {
    version: manifest.version || 1,
    id: manifest.id,
    meta: manifest.meta || {},
    layers,
  }
}

// ==================== Halton / Morton Spatial Prefix Permutation ====================

function halton(index, base) {
  let f = 1
  let r = 0
  let i = index
  while (i > 0) {
    f /= base
    r += f * (i % base)
    i = Math.floor(i / base)
  }
  return r
}

function morton3D(x, y, z) {
  // Interleave 3-bit coordinates (0..7) into a 9-bit Z-order Morton code
  let code = 0
  for (let b = 0; b < 3; b++) {
    code |= ((x >> b) & 1) << (3 * b)
    code |= ((y >> b) & 1) << (3 * b + 1)
    code |= ((z >> b) & 1) << (3 * b + 2)
  }
  return code
}

/**
 * Computes a deterministic permutation of stroke indices [0..count-1] using an 8x8x8 spatial
 * stratification grid over the layer AABB, golden-ratio/Halton within-cell ordering, and
 * Morton+Halton proportional cell interleaving so any prefix [0..floor(count * ratio)) preserves
 * uniform 3D spatial density and coverage across every region of the diorama.
 */
export function computeSpatialPrefixPermutation(aPosPart, count) {
  const perm = new Uint32Array(count)
  if (count <= 1) {
    if (count === 1) perm[0] = 0
    return perm
  }

  let minX = Infinity
  let minY = Infinity
  let minZ = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let maxZ = -Infinity

  for (let i = 0; i < count; i++) {
    const x = aPosPart[i * 4]
    const y = aPosPart[i * 4 + 1]
    const z = aPosPart[i * 4 + 2]
    if (x < minX) minX = x
    if (y < minY) minY = y
    if (z < minZ) minZ = z
    if (x > maxX) maxX = x
    if (y > maxY) maxY = y
    if (z > maxZ) maxZ = z
  }

  const invSpanX = maxX - minX > 1e-6 ? 8 / (maxX - minX) : 0
  const invSpanY = maxY - minY > 1e-6 ? 8 / (maxY - minY) : 0
  const invSpanZ = maxZ - minZ > 1e-6 ? 8 / (maxZ - minZ) : 0

  // Group strokes into 512 cells indexed by 3D Morton code so spatial neighbors stay adjacent
  const buckets = Array.from({ length: 512 }, () => [])
  for (let i = 0; i < count; i++) {
    const ix = Math.min(7, Math.max(0, Math.floor((aPosPart[i * 4] - minX) * invSpanX)))
    const iy = Math.min(7, Math.max(0, Math.floor((aPosPart[i * 4 + 1] - minY) * invSpanY)))
    const iz = Math.min(7, Math.max(0, Math.floor((aPosPart[i * 4 + 2] - minZ) * invSpanZ)))
    buckets[morton3D(ix, iy, iz)].push(i)
  }

  const PHI = 0.6180339887498949
  const keys = new Float64Array(count)
  let nonEmptyRank = 0

  for (let m = 0; m < 512; m++) {
    const cell = buckets[m]
    const cellLen = cell.length
    if (cellLen === 0) continue

    const cellPhase = halton(nonEmptyRank + 1, 2)
    nonEmptyRank++

    // Deterministic within-cell low-discrepancy shuffle via golden-ratio fractional rank
    if (cellLen > 1) {
      const salt = halton(nonEmptyRank + 1, 3)
      cell.sort((a, b) => {
        const ra = ((a + 1) * PHI + salt) % 1
        const rb = ((b + 1) * PHI + salt) % 1
        return ra !== rb ? ra - rb : a - b
      })
    }

    if (cellLen === 1) {
      // Spread singleton cells uniformly across (0.02, 0.48) so even 50% prefix keeps 100% cell coverage
      keys[cell[0]] = 0.02 + 0.46 * cellPhase
    } else {
      for (let j = 0; j < cellLen; j++) {
        keys[cell[j]] = (j + cellPhase) / cellLen
      }
    }
  }

  for (let i = 0; i < count; i++) perm[i] = i
  perm.sort((a, b) => {
    const ka = keys[a]
    const kb = keys[b]
    return ka !== kb ? ka - kb : a - b
  })

  return perm
}

// ==================== Pivot Packer ====================

function packPivots(sanctuaryId, meta, outPivots) {
  outPivots.fill(0)
  if (sanctuaryId === 'origins') {
    const offsets = meta.fragmentOffsets || []
    for (let i = 0; i < Math.min(8, offsets.length); i++) {
      const o = offsets[i] || [0, 0, 0]
      outPivots[i * 4 + 0] = Number(o[0] ?? 0)
      outPivots[i * 4 + 1] = Number(o[1] ?? 0)
      outPivots[i * 4 + 2] = Number(o[2] ?? 0)
      outPivots[i * 4 + 3] = 0
    }
  } else if (sanctuaryId === 'python-ai') {
    outPivots[0] = Number(meta.robotScale ?? 1.48)
    outPivots[1] = Number(meta.robotRootY ?? 0.95)
  } else if (sanctuaryId === 'aya') {
    const bp = meta.beamPivot || [0, 5.2, -0.4]
    const op = meta.oldPanPivot || [-3.4, 2.9, -0.4]
    const np = meta.newPanPivot || [3.4, 2.9, -0.4]
    const sc = meta.sweepCrownCenter || [0, 7.6, -0.4]
    const ss = meta.signoffStoneAnchor || [-1.6, 0.56, 8.5]
    const tiers = meta.tierAnchors || []

    outPivots[0] = Number(bp[0] ?? 0)
    outPivots[1] = Number(bp[1] ?? 0)
    outPivots[2] = Number(bp[2] ?? 0)
    outPivots[3] = Number(meta.armHalfSpan ?? 3.4)

    outPivots[4] = Number(op[0] ?? 0)
    outPivots[5] = Number(op[1] ?? 0)
    outPivots[6] = Number(op[2] ?? 0)
    outPivots[7] = Number(meta.panDrop ?? 2.3)

    outPivots[8] = Number(np[0] ?? 0)
    outPivots[9] = Number(np[1] ?? 0)
    outPivots[10] = Number(np[2] ?? 0)
    outPivots[11] = 0

    outPivots[12] = Number(sc[0] ?? 0)
    outPivots[13] = Number(sc[1] ?? 0)
    outPivots[14] = Number(sc[2] ?? 0)
    outPivots[15] = 0

    outPivots[16] = Number(ss[0] ?? 0)
    outPivots[17] = Number(ss[1] ?? 0)
    outPivots[18] = Number(ss[2] ?? 0)
    outPivots[19] = 0

    for (let i = 0; i < Math.min(6, tiers.length); i++) {
      const t = tiers[i] || [0, 0, 0]
      outPivots[20 + i * 4 + 0] = Number(t[0] ?? 0)
      outPivots[20 + i * 4 + 1] = Number(t[1] ?? 0)
      outPivots[20 + i * 4 + 2] = Number(t[2] ?? 0)
      outPivots[20 + i * 4 + 3] = 0
    }
  }
}

// ==================== PISB1 Encoder ====================

export function packSanctuaryToPisb1(scb1, numericId) {
  const sanctuaryId = scb1.id
  const layerMap = LAYER_CONFIG[sanctuaryId]
  if (!layerMap) {
    throw new Error(`Unknown sanctuary id "${sanctuaryId}"`)
  }
  if (scb1.layers.length > PISB_MAX_LAYERS) {
    throw new Error(`Sanctuary "${sanctuaryId}" has ${scb1.layers.length} layers > ${PISB_MAX_LAYERS}`)
  }

  let totalStrokes = 0
  for (const l of scb1.layers) {
    totalStrokes += l.count
  }

  const payloadByteLength = totalStrokes * STROKE_BYTES
  const totalBytes = PISB_HEADER_BYTES + payloadByteLength
  const outBuf = new ArrayBuffer(totalBytes)
  const u32 = new Uint32Array(outBuf)
  const f32 = new Float32Array(outBuf)
  const u8 = new Uint8Array(outBuf)

  // Words 0..7: File Header
  u32[0] = PISB_MAGIC
  u32[1] = PISB_VERSION
  u32[2] = numericId >>> 0
  u32[3] = scb1.layers.length >>> 0
  u32[4] = totalStrokes >>> 0
  u32[5] = PISB_HEADER_BYTES >>> 0
  u32[6] = payloadByteLength >>> 0
  u32[7] = 0

  // Words 8..11: group_offset [gx, gy, gz, 0.0]
  const go = scb1.meta?.groupOffset || [0, 0, 0]
  f32[8] = Number(go[0] ?? 0)
  f32[9] = Number(go[1] ?? 0)
  f32[10] = Number(go[2] ?? 0)
  f32[11] = 0

  // Words 12..75: pivots [f32; 64]
  const pivotsView = new Float32Array(outBuf, 12 * 4, PISB_PIVOT_FLOATS)
  packPivots(sanctuaryId, scb1.meta || {}, pivotsView)

  // Words 76..267: 16 fixed LayerDesc entries (12 words each) + Payload interleaving
  let localStrokeCursor = 0
  const payloadF32 = new Float32Array(outBuf, PISB_HEADER_BYTES, totalStrokes * STROKE_FLOATS)
  const layerStats = []

  for (let li = 0; li < scb1.layers.length; li++) {
    const layer = scb1.layers[li]
    const cfg = layerMap[layer.name]
    if (!cfg) {
      throw new Error(`Unmapped layer "${layer.name}" in sanctuary "${sanctuaryId}"`)
    }

    const lodEligible = Boolean(cfg.lodCandidate && layer.count >= 1000)
    const baseFlags = cfg.blend === BLEND_OPAQUE ? FLAGS_OPAQUE : FLAGS_NON_OPAQUE
    const flags = lodEligible ? baseFlags | FLAG_LOD_ELIGIBLE : baseFlags

    const descWordBase = 76 + li * PISB_LAYER_DESC_WORDS
    u32[descWordBase + 0] = localStrokeCursor >>> 0
    u32[descWordBase + 1] = layer.count >>> 0
    u32[descWordBase + 2] = cfg.blend >>> 0
    u32[descWordBase + 3] = flags >>> 0
    u32[descWordBase + 4] = cfg.role >>> 0

    // Words 5..7: up to 12 zero-padded ASCII bytes of layer.name
    const nameByteStart = (descWordBase + 5) * 4
    for (let c = 0; c < Math.min(12, layer.name.length); c++) {
      u8[nameByteStart + c] = layer.name.charCodeAt(c) & 0x7f
    }

    // Words 8..11: bounding_sphere [cx, cy, cz, radius]
    const bs = layer.boundingSphere || [0, 0, 0, 1]
    f32[descWordBase + 8] = Number(bs[0] ?? 0)
    f32[descWordBase + 9] = Number(bs[1] ?? 0)
    f32[descWordBase + 10] = Number(bs[2] ?? 0)
    f32[descWordBase + 11] = Number(bs[3] ?? 1)

    // Interleave 31 floats per stroke (with deterministic uniform spatial permutation for LOD layers)
    const perm = lodEligible ? computeSpatialPrefixPermutation(layer.aPosPart, layer.count) : null
    const { aPosPart, aDirLen, aNormWid, aColEmit, aStyle, aReveal, aShape, aCurvature } = layer

    for (let dstIdx = 0; dstIdx < layer.count; dstIdx++) {
      const srcIdx = perm ? perm[dstIdx] : dstIdx
      const s4 = srcIdx * 4
      const s3 = srcIdx * 3
      const outBase = (localStrokeCursor + dstIdx) * STROKE_FLOATS

      // aPosPart [0..3]
      payloadF32[outBase + 0] = aPosPart[s4 + 0]
      payloadF32[outBase + 1] = aPosPart[s4 + 1]
      payloadF32[outBase + 2] = aPosPart[s4 + 2]
      payloadF32[outBase + 3] = aPosPart[s4 + 3]
      // aDirLen [4..7]
      payloadF32[outBase + 4] = aDirLen[s4 + 0]
      payloadF32[outBase + 5] = aDirLen[s4 + 1]
      payloadF32[outBase + 6] = aDirLen[s4 + 2]
      payloadF32[outBase + 7] = aDirLen[s4 + 3]
      // aNormWid [8..11]
      payloadF32[outBase + 8] = aNormWid[s4 + 0]
      payloadF32[outBase + 9] = aNormWid[s4 + 1]
      payloadF32[outBase + 10] = aNormWid[s4 + 2]
      payloadF32[outBase + 11] = aNormWid[s4 + 3]
      // aColEmit [12..15]
      payloadF32[outBase + 12] = aColEmit[s4 + 0]
      payloadF32[outBase + 13] = aColEmit[s4 + 1]
      payloadF32[outBase + 14] = aColEmit[s4 + 2]
      payloadF32[outBase + 15] = aColEmit[s4 + 3]
      // aStyle [16..19] (ensure portal_clip bit 12 is set)
      payloadF32[outBase + 16] = aStyle[s4 + 0]
      payloadF32[outBase + 17] = aStyle[s4 + 1]
      payloadF32[outBase + 18] = aStyle[s4 + 2]
      const flagBits = (Math.round(aStyle[s4 + 3]) | PORTAL_CLIP_BIT) >>> 0
      payloadF32[outBase + 19] = flagBits
      // aReveal [20..23]
      payloadF32[outBase + 20] = aReveal[s4 + 0]
      payloadF32[outBase + 21] = aReveal[s4 + 1]
      payloadF32[outBase + 22] = aReveal[s4 + 2]
      payloadF32[outBase + 23] = aReveal[s4 + 3]
      // aShape [24..27]
      payloadF32[outBase + 24] = aShape[s4 + 0]
      payloadF32[outBase + 25] = aShape[s4 + 1]
      payloadF32[outBase + 26] = aShape[s4 + 2]
      payloadF32[outBase + 27] = aShape[s4 + 3]
      // aCurvature [28..30]
      payloadF32[outBase + 28] = aCurvature[s3 + 0]
      payloadF32[outBase + 29] = aCurvature[s3 + 1]
      payloadF32[outBase + 30] = aCurvature[s3 + 2]
    }

    localStrokeCursor += layer.count
    layerStats.push({
      name: layer.name,
      count: layer.count,
      blend: cfg.blend,
      role: cfg.role,
      lodEligible,
    })
  }

  return {
    buffer: Buffer.from(outBuf),
    totalStrokes,
    layerCount: scb1.layers.length,
    layerStats,
  }
}

export function packAllSanctuaries(srcDir = DEFAULT_SRC_DIR, outDir = DEFAULT_OUT_DIR) {
  fs.mkdirSync(outDir, { recursive: true })
  const results = []
  let grandTotalStrokes = 0
  let grandTotalLayers = 0
  let grandTotalBytes = 0

  for (const spec of SANCTUARY_SPECS) {
    const srcPath = path.join(srcDir, `${spec.id}.bin`)
    const outPath = path.join(outDir, `${spec.id}.bin`)
    const raw = fs.readFileSync(srcPath)
    const scb1 = parseScb1(raw)
    if (scb1.id !== spec.id) {
      throw new Error(`Manifest id mismatch in ${srcPath}: expected "${spec.id}", got "${scb1.id}"`)
    }
    const packed = packSanctuaryToPisb1(scb1, spec.numericId)
    fs.writeFileSync(outPath, packed.buffer)
    grandTotalStrokes += packed.totalStrokes
    grandTotalLayers += packed.layerCount
    grandTotalBytes += packed.buffer.byteLength
    results.push({
      id: spec.id,
      numericId: spec.numericId,
      srcPath,
      outPath,
      bytes: packed.buffer.byteLength,
      totalStrokes: packed.totalStrokes,
      layerCount: packed.layerCount,
      layerStats: packed.layerStats,
    })
  }

  return { results, grandTotalStrokes, grandTotalLayers, grandTotalBytes }
}

function parseCliArgs(argv) {
  let srcDir = DEFAULT_SRC_DIR
  let outDir = DEFAULT_OUT_DIR
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--src' && i + 1 < argv.length) {
      srcDir = path.resolve(argv[++i])
    } else if (argv[i] === '--out' && i + 1 < argv.length) {
      outDir = path.resolve(argv[++i])
    }
  }
  return { srcDir, outDir }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const { srcDir, outDir } = parseCliArgs(process.argv.slice(2))
  const t0 = performance.now()
  const summary = packAllSanctuaries(srcDir, outDir)
  const elapsedMs = (performance.now() - t0).toFixed(1)
  for (const r of summary.results) {
    const lodCount = r.layerStats.filter((l) => l.lodEligible).length
    console.log(
      `[PISB1] ${r.id.padEnd(13)} id=${r.numericId} layers=${String(r.layerCount).padStart(2)} ` +
        `lod=${lodCount} strokes=${String(r.totalStrokes).padStart(6)} bytes=${r.bytes}`
    )
  }
  console.log(
    `[PISB1] Packed ${summary.results.length} sanctuaries: ${summary.grandTotalStrokes} strokes, ` +
      `${summary.grandTotalLayers} layers, ${(summary.grandTotalBytes / (1024 * 1024)).toFixed(2)} MiB in ${elapsedMs} ms -> ${outDir}`
  )
}
