import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as THREE from 'three'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(__dirname, '..')
const SRC_DIR = path.join(REPO_ROOT, '.scratch', 'sanctuary-debug', 'sanctuaries')
const OUT_DIR = path.join(REPO_ROOT, 'public', 'sanctuaries')

const SANCTUARY_IDS = ['origins', 'tech', 'python-ai', 'aya', 'datahelper', 'valenhack', 'data-science']

const BRUSH_NAMES = [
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
const BRUSH_INDEX = Object.fromEntries(BRUSH_NAMES.map((name, idx) => [name, idx]))
const PORTAL_CLIP_BIT = 1 << 12 // 4096

const _tmpColor = new THREE.Color()

function resolveBrushIndex(brush) {
  if (typeof brush === 'number') return Math.max(0, Math.min(15, Math.floor(brush)))
  if (typeof brush === 'string' && brush in BRUSH_INDEX) return BRUSH_INDEX[brush]
  return 0
}

function resolveLinearRgb(color) {
  if (Array.isArray(color)) {
    return [Number(color[0] ?? 1), Number(color[1] ?? 1), Number(color[2] ?? 1)]
  }
  _tmpColor.set(color ?? '#ffffff')
  return [_tmpColor.r, _tmpColor.g, _tmpColor.b]
}

function normalize3(v, fx = 0, fy = 1, fz = 0) {
  const x = Array.isArray(v) ? Number(v[0]) : Number(v?.x ?? fx)
  const y = Array.isArray(v) ? Number(v[1]) : Number(v?.y ?? fy)
  const z = Array.isArray(v) ? Number(v[2]) : Number(v?.z ?? fz)
  const len = Math.hypot(x, y, z)
  if (!Number.isFinite(len) || len < 1e-6) return [fx, fy, fz]
  return [x / len, y / len, z / len]
}

function resolveCurvature(spec) {
  const c = spec.curvature
  if (Array.isArray(c)) {
    const ka = Number(c[0])
    const kc = Number(c[1])
    return [Number.isFinite(ka) ? ka : 0, Number.isFinite(kc) ? kc : 0]
  }
  if (c && typeof c === 'object') {
    const ka = Number(c.x ?? c.along ?? 0)
    const kc = Number(c.y ?? c.across ?? 0)
    return [Number.isFinite(ka) ? ka : 0, Number.isFinite(kc) ? kc : 0]
  }
  const ka = Number(spec.kappaAlong ?? 0)
  const kc = Number(spec.kappaAcross ?? 0)
  return [Number.isFinite(ka) ? ka : 0, Number.isFinite(kc) ? kc : 0]
}

function packLayerStrokes(strokes = []) {
  const count = strokes.length
  const aPosPart = new Float32Array(count * 4)
  const aDirLen = new Float32Array(count * 4)
  const aNormWid = new Float32Array(count * 4)
  const aColEmit = new Float32Array(count * 4)
  const aStyle = new Float32Array(count * 4)
  const aReveal = new Float32Array(count * 4)
  const aShape = new Float32Array(count * 4)
  const aCurvature = new Float32Array(count * 3)

  let minX = Infinity
  let minY = Infinity
  let minZ = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let maxZ = -Infinity
  let maxExtent = 1

  for (let i = 0; i < count; i++) {
    const s = strokes[i]
    const o = i * 4
    const o3 = i * 3

    const pos = s.pos || [0, 0, 0]
    const px = Number(pos[0] ?? 0)
    const py = Number(pos[1] ?? 0)
    const pz = Number(pos[2] ?? 0)
    const partId = Number(s.partId ?? 0)

    const [dx, dy, dz] = normalize3(s.dir, 1, 0, 0)
    const [nx, ny, nz] = normalize3(s.normal, 0, 1, 0)
    const len = Math.max(0.01, Number(s.len ?? s.length ?? 1.0))
    const wid = Math.max(0.005, Number(s.wid ?? s.width ?? len * 0.28))

    const [cr, cg, cb] = resolveLinearRgb(s.colorRgb || s.color || '#ffffff')
    const emit = Number(s.emit ?? 0)

    const seed = Number(s.seed ?? ((i * 0.6180339887) % 1))
    const brushIdx = s.brushIdx !== undefined ? resolveBrushIndex(s.brushIdx) : resolveBrushIndex(s.brush)
    const pressure = Number(s.pressure ?? 0.0)
    // Guarantee Entry Portal Euclidean aperture clipping bit (1 << 12) on every baked Sanctuary stroke
    const rawFlags = typeof s.flags === 'number' ? Math.round(s.flags) : 0
    const flags = rawFlags | PORTAL_CLIP_BIT

    const delay = Number(s.delay ?? 0.06)
    const grow = Math.max(0.02, Number(s.grow ?? 0.18))
    const ao = Number(s.ao ?? 1.0)
    const layerPass = Number(s.layerPass ?? 1)

    const bend = Number(s.bend ?? 0)
    const lift = Number(s.lift ?? 0)
    const sway = Number(s.sway ?? 0)
    const aux = Number(s.aux ?? 0)

    const [kAlong, kAcross] = resolveCurvature(s)
    const rawSunVis = Number(s.sunVis ?? 1.0)
    const sunVis = Number.isFinite(rawSunVis) ? Math.max(0.0, Math.min(1.0, rawSunVis)) : 1.0

    aPosPart[o] = px
    aPosPart[o + 1] = py
    aPosPart[o + 2] = pz
    aPosPart[o + 3] = partId

    aDirLen[o] = dx
    aDirLen[o + 1] = dy
    aDirLen[o + 2] = dz
    aDirLen[o + 3] = len

    aNormWid[o] = nx
    aNormWid[o + 1] = ny
    aNormWid[o + 2] = nz
    aNormWid[o + 3] = wid

    aColEmit[o] = cr
    aColEmit[o + 1] = cg
    aColEmit[o + 2] = cb
    aColEmit[o + 3] = emit

    aStyle[o] = seed
    aStyle[o + 1] = brushIdx
    aStyle[o + 2] = pressure
    aStyle[o + 3] = flags

    aReveal[o] = delay
    aReveal[o + 1] = grow
    aReveal[o + 2] = ao
    aReveal[o + 3] = layerPass

    aShape[o] = bend
    aShape[o + 1] = lift
    aShape[o + 2] = sway
    aShape[o + 3] = aux

    aCurvature[o3] = kAlong
    aCurvature[o3 + 1] = kAcross
    aCurvature[o3 + 2] = sunVis

    if (px < minX) minX = px
    if (py < minY) minY = py
    if (pz < minZ) minZ = pz
    if (px > maxX) maxX = px
    if (py > maxY) maxY = py
    if (pz > maxZ) maxZ = pz
    const extent = Math.max(len, wid, Math.abs(lift))
    if (extent > maxExtent) maxExtent = extent
  }

  let boundingSphere = [0, 0, 0, 1]
  if (count > 0) {
    const cx = (minX + maxX) * 0.5
    const cy = (minY + maxY) * 0.5
    const cz = (minZ + maxZ) * 0.5
    const rad = Math.hypot(maxX - cx, maxY - cy, maxZ - cz) + maxExtent + 2.0
    boundingSphere = [cx, cy, cz, rad]
  }

  return {
    count,
    boundingSphere,
    buffers: [aPosPart, aDirLen, aNormWid, aColEmit, aStyle, aReveal, aShape, aCurvature],
  }
}

function packSanctuary(id) {
  const srcPath = path.join(SRC_DIR, id, 'strokes.json')
  if (!fs.existsSync(srcPath)) {
    throw new Error(`Missing source strokes JSON: ${srcPath}`)
  }

  const raw = JSON.parse(fs.readFileSync(srcPath, 'utf8'))
  const layersInput = raw.layers || {}
  const layerNames = Object.keys(layersInput)

  const packedLayers = []
  const layerMeta = []
  let totalStrokes = 0
  let payloadBytes = 0

  for (const name of layerNames) {
    const packed = packLayerStrokes(layersInput[name] || [])
    packedLayers.push(packed)
    layerMeta.push({
      name,
      count: packed.count,
      boundingSphere: packed.boundingSphere,
    })
    totalStrokes += packed.count
    for (const arr of packed.buffers) {
      payloadBytes += arr.byteLength
    }
  }

  const manifest = {
    version: 1,
    id,
    meta: raw.meta || {},
    layers: layerMeta,
  }
  const manifestBuf = Buffer.from(JSON.stringify(manifest), 'utf8')
  const headerPaddedLen = (8 + manifestBuf.byteLength + 3) & ~3
  const outBuf = Buffer.alloc(headerPaddedLen + payloadBytes)

  // Magic 'SCB1' + uint32 little-endian manifest byte length
  outBuf.write('SCB1', 0, 4, 'ascii')
  outBuf.writeUInt32LE(manifestBuf.byteLength, 4)
  manifestBuf.copy(outBuf, 8)

  let offset = headerPaddedLen
  for (const packed of packedLayers) {
    for (const arr of packed.buffers) {
      const view = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength)
      view.copy(outBuf, offset)
      offset += arr.byteLength
    }
  }

  const outPath = path.join(OUT_DIR, `${id}.bin`)
  fs.writeFileSync(outPath, outBuf)

  const srcSizeMb = (fs.statSync(srcPath).size / (1024 * 1024)).toFixed(2)
  const outSizeMb = (outBuf.byteLength / (1024 * 1024)).toFixed(2)
  console.log(
    `[pack-sanctuaries] ${id.padEnd(13)} ${String(totalStrokes).padStart(6)} strokes | ${layerNames.length} layers | ${srcSizeMb} MB JSON -> ${outSizeMb} MB SCB1 Float32`
  )
}

fs.mkdirSync(OUT_DIR, { recursive: true })
for (const id of SANCTUARY_IDS) {
  packSanctuary(id)
}
console.log(`[pack-sanctuaries] Done -> ${path.relative(REPO_ROOT, OUT_DIR)}/`)
