#!/usr/bin/env node
/**
 * Verification Suite for PISB1 Pre-Interleaved Sanctuary Binaries
 *
 * Verifies:
 *  - Exact aggregate totals: 252,244 strokes across 53 layers in 7 sanctuaries
 *  - Magic, version, header alignment (1072 bytes), exact byte length (1072 + N * 124)
 *  - Zero NaN/Infinity floats across all 7,819,564 payload floats
 *  - Portal-clip bit (1 << 12) set on every stroke's aStyle.w
 *  - Valid bounding spheres and expected pivots for origins, python-ai, and aya
 *  - Bit-for-bit multiset lossless equivalence against source SCB1 when --src is available
 *  - Uniform 3D spatial coverage at 50% and 70% prefix truncation on every LOD-eligible layer
 *    (>= 95% populated coarse spatial cells remain populated at 50% prefix, centroid drift < 0.5)
 */

import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  DEFAULT_OUT_DIR,
  DEFAULT_SRC_DIR,
  FLAG_LOD_ELIGIBLE,
  LAYER_CONFIG,
  PISB_HEADER_BYTES,
  PISB_LAYER_DESC_WORDS,
  PISB_MAGIC,
  PISB_MAX_LAYERS,
  PISB_VERSION,
  PORTAL_CLIP_BIT,
  SANCTUARY_SPECS,
  STROKE_BYTES,
  STROKE_FLOATS,
  parseScb1,
} from './pack-sanctuaries.mjs'

const __filename = fileURLToPath(import.meta.url)

function parseCliArgs(argv) {
  let outDir = DEFAULT_OUT_DIR
  let srcDir = DEFAULT_SRC_DIR
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out' && i + 1 < argv.length) {
      outDir = path.resolve(argv[++i])
    } else if (argv[i] === '--src' && i + 1 < argv.length) {
      srcDir = path.resolve(argv[++i])
    }
  }
  return { outDir, srcDir }
}

function readAsciiName(u8, byteStart) {
  let s = ''
  for (let i = 0; i < 12; i++) {
    const ch = u8[byteStart + i]
    if (ch === 0) break
    s += String.fromCharCode(ch)
  }
  return s
}

function approxEq(a, b, eps = 1e-4) {
  assert.ok(Math.abs(a - b) <= eps, `Expected ${a} ≈ ${b} (eps=${eps})`)
}

/**
 * Computes exact bit-level hash of a 31-float stroke tuple using Uint32Array views
 * so multiset comparison verifies lossless bit-for-bit preservation.
 */
function strokeSignatureFromF32(u32View, floatStart) {
  let out = ''
  for (let k = 0; k < STROKE_FLOATS; k++) {
    if (k > 0) out += ','
    out += u32View[floatStart + k].toString(16)
  }
  return out
}

function verifyMultisetLossless(scb1Layer, payloadU32, localFirstStroke, count) {
  const srcCounts = new Map()
  const tmpF32 = new Float32Array(STROKE_FLOATS)
  const tmpU32 = new Uint32Array(tmpF32.buffer)
  const { aPosPart, aDirLen, aNormWid, aColEmit, aStyle, aReveal, aShape, aCurvature } = scb1Layer

  for (let i = 0; i < count; i++) {
    const s4 = i * 4
    const s3 = i * 3
    tmpF32[0] = aPosPart[s4]
    tmpF32[1] = aPosPart[s4 + 1]
    tmpF32[2] = aPosPart[s4 + 2]
    tmpF32[3] = aPosPart[s4 + 3]
    tmpF32[4] = aDirLen[s4]
    tmpF32[5] = aDirLen[s4 + 1]
    tmpF32[6] = aDirLen[s4 + 2]
    tmpF32[7] = aDirLen[s4 + 3]
    tmpF32[8] = aNormWid[s4]
    tmpF32[9] = aNormWid[s4 + 1]
    tmpF32[10] = aNormWid[s4 + 2]
    tmpF32[11] = aNormWid[s4 + 3]
    tmpF32[12] = aColEmit[s4]
    tmpF32[13] = aColEmit[s4 + 1]
    tmpF32[14] = aColEmit[s4 + 2]
    tmpF32[15] = aColEmit[s4 + 3]
    tmpF32[16] = aStyle[s4]
    tmpF32[17] = aStyle[s4 + 1]
    tmpF32[18] = aStyle[s4 + 2]
    tmpF32[19] = (Math.round(aStyle[s4 + 3]) | PORTAL_CLIP_BIT) >>> 0
    tmpF32[20] = aReveal[s4]
    tmpF32[21] = aReveal[s4 + 1]
    tmpF32[22] = aReveal[s4 + 2]
    tmpF32[23] = aReveal[s4 + 3]
    tmpF32[24] = aShape[s4]
    tmpF32[25] = aShape[s4 + 1]
    tmpF32[26] = aShape[s4 + 2]
    tmpF32[27] = aShape[s4 + 3]
    tmpF32[28] = aCurvature[s3]
    tmpF32[29] = aCurvature[s3 + 1]
    tmpF32[30] = aCurvature[s3 + 2]

    const sig = strokeSignatureFromF32(tmpU32, 0)
    srcCounts.set(sig, (srcCounts.get(sig) || 0) + 1)
  }

  for (let i = 0; i < count; i++) {
    const sig = strokeSignatureFromF32(payloadU32, (localFirstStroke + i) * STROKE_FLOATS)
    const remaining = srcCounts.get(sig)
    assert.ok(remaining && remaining > 0, `Packed stroke ${i} in "${scb1Layer.name}" not found in source SCB1`)
    if (remaining === 1) srcCounts.delete(sig)
    else srcCounts.set(sig, remaining - 1)
  }
  assert.equal(srcCounts.size, 0, `Missing strokes after packing layer "${scb1Layer.name}"`)
}

function verifySpatialCoverage(sanctuaryId, layerName, payloadF32, localFirstStroke, count) {
  let minX = Infinity
  let minY = Infinity
  let minZ = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let maxZ = -Infinity
  let sumX = 0
  let sumY = 0
  let sumZ = 0

  for (let i = 0; i < count; i++) {
    const base = (localFirstStroke + i) * STROKE_FLOATS
    const x = payloadF32[base]
    const y = payloadF32[base + 1]
    const z = payloadF32[base + 2]
    if (x < minX) minX = x
    if (y < minY) minY = y
    if (z < minZ) minZ = z
    if (x > maxX) maxX = x
    if (y > maxY) maxY = y
    if (z > maxZ) maxZ = z
    sumX += x
    sumY += y
    sumZ += z
  }

  const fullCx = sumX / count
  const fullCy = sumY / count
  const fullCz = sumZ / count

  const gridN = 6 // 6x6x6 coarse spatial cells
  const invX = maxX - minX > 1e-6 ? gridN / (maxX - minX) : 0
  const invY = maxY - minY > 1e-6 ? gridN / (maxY - minY) : 0
  const invZ = maxZ - minZ > 1e-6 ? gridN / (maxZ - minZ) : 0

  const cellKey = (x, y, z) => {
    const ix = Math.min(gridN - 1, Math.max(0, Math.floor((x - minX) * invX)))
    const iy = Math.min(gridN - 1, Math.max(0, Math.floor((y - minY) * invY)))
    const iz = Math.min(gridN - 1, Math.max(0, Math.floor((z - minZ) * invZ)))
    return ix * gridN * gridN + iy * gridN + iz
  }

  const fullCells = new Set()
  for (let i = 0; i < count; i++) {
    const base = (localFirstStroke + i) * STROKE_FLOATS
    fullCells.add(cellKey(payloadF32[base], payloadF32[base + 1], payloadF32[base + 2]))
  }

  const stats = {}
  for (const ratio of [0.5, 0.7]) {
    const prefixN = Math.floor(count * ratio)
    const prefixCells = new Set()
    let px = 0
    let py = 0
    let pz = 0
    for (let i = 0; i < prefixN; i++) {
      const base = (localFirstStroke + i) * STROKE_FLOATS
      const x = payloadF32[base]
      const y = payloadF32[base + 1]
      const z = payloadF32[base + 2]
      prefixCells.add(cellKey(x, y, z))
      px += x
      py += y
      pz += z
    }
    const coverage = prefixCells.size / fullCells.size
    const drift = Math.hypot(px / prefixN - fullCx, py / prefixN - fullCy, pz / prefixN - fullCz)
    assert.ok(
      coverage >= 0.95,
      `${sanctuaryId}/${layerName} @${ratio * 100}% coverage=${(coverage * 100).toFixed(2)}% < 95%`
    )
    assert.ok(
      drift < 0.5,
      `${sanctuaryId}/${layerName} @${ratio * 100}% centroid drift=${drift.toFixed(4)} >= 0.5`
    )
    stats[ratio] = { coverage, drift }
  }
  return stats
}

function runTests() {
  const { outDir, srcDir } = parseCliArgs(process.argv.slice(2))
  const canReadSrc = fs.existsSync(path.join(srcDir, 'origins.bin'))

  let grandTotalStrokes = 0
  let grandTotalLayers = 0
  let grandTotalFloatsChecked = 0
  let lodLayersChecked = 0
  let multisetLayersChecked = 0

  for (const spec of SANCTUARY_SPECS) {
    const binPath = path.join(outDir, `${spec.id}.bin`)
    assert.ok(fs.existsSync(binPath), `Missing packed binary: ${binPath}`)

    const raw = fs.readFileSync(binPath)
    const ab = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
    assert.equal(ab.byteLength % 4, 0, `${spec.id}.bin not 4-byte aligned`)

    const u32 = new Uint32Array(ab)
    const f32 = new Float32Array(ab)
    const u8 = new Uint8Array(ab)

    // Header assertions
    assert.equal(u32[0], PISB_MAGIC, `${spec.id}: bad magic`)
    assert.equal(String.fromCharCode(u8[0], u8[1], u8[2], u8[3]), 'PISB', `${spec.id}: ASCII magic mismatch`)
    assert.equal(u32[1], PISB_VERSION, `${spec.id}: bad version`)
    assert.equal(u32[2], spec.numericId, `${spec.id}: bad sanctuary_id`)
    const layerCount = u32[3]
    const totalStrokes = u32[4]
    const payloadOffset = u32[5]
    const payloadByteLength = u32[6]
    const fileFlags = u32[7]

    assert.ok(layerCount >= 1 && layerCount <= PISB_MAX_LAYERS, `${spec.id}: invalid layer_count`)
    assert.equal(payloadOffset, PISB_HEADER_BYTES, `${spec.id}: payload_byte_offset != 1072`)
    assert.equal(payloadOffset % 16, 0, `${spec.id}: payload_byte_offset not 16-byte aligned`)
    assert.equal(payloadByteLength, totalStrokes * STROKE_BYTES, `${spec.id}: payload_byte_length mismatch`)
    assert.equal(ab.byteLength, PISB_HEADER_BYTES + payloadByteLength, `${spec.id}: total byte size mismatch`)
    assert.equal(fileFlags, 0, `${spec.id}: file flags != 0`)

    // Group offset finiteness
    for (let i = 8; i < 12; i++) assert.ok(Number.isFinite(f32[i]), `${spec.id}: non-finite group_offset`)
    assert.equal(f32[11], 0)

    // Pivot assertions for origins, python-ai, aya
    const pivots = new Float32Array(ab, 12 * 4, 64)
    for (let i = 0; i < 64; i++) assert.ok(Number.isFinite(pivots[i]), `${spec.id}: non-finite pivot[${i}]`)

    if (spec.id === 'origins') {
      approxEq(pivots[0], -14.6)
      approxEq(pivots[1], 1.6)
      approxEq(pivots[2], 5.2)
      approxEq(pivots[28], 11.4)
      approxEq(pivots[29], -5.2)
      approxEq(pivots[30], 6.2)
      for (let i = 32; i < 64; i++) assert.equal(pivots[i], 0)
    } else if (spec.id === 'python-ai') {
      approxEq(f32[9], -3.55)
      approxEq(pivots[0], 1.48)
      approxEq(pivots[1], 0.95)
      for (let i = 2; i < 64; i++) assert.equal(pivots[i], 0)
    } else if (spec.id === 'aya') {
      approxEq(pivots[0], 0.0)
      approxEq(pivots[1], 5.2)
      approxEq(pivots[2], -0.4)
      approxEq(pivots[3], 3.4) // armHalfSpan
      approxEq(pivots[4], -3.4)
      approxEq(pivots[5], 2.9)
      approxEq(pivots[6], -0.4)
      approxEq(pivots[7], 2.3) // panDrop
      approxEq(pivots[8], 3.4)
      approxEq(pivots[9], 2.9)
      approxEq(pivots[12], 0.0)
      approxEq(pivots[13], 7.6)
      approxEq(pivots[16], -1.6)
      approxEq(pivots[17], 0.56)
      approxEq(pivots[18], 8.5)
      approxEq(pivots[20], -4.4589) // tier 1 x
      approxEq(pivots[40], 4.4589) // tier 6 x
      for (let i = 44; i < 64; i++) assert.equal(pivots[i], 0)
    } else if (spec.id === 'tech') {
      approxEq(f32[9], -4.2)
    } else if (spec.id === 'data-science') {
      approxEq(f32[9], -2.4)
    }

    // Payload finiteness & portal_clip verification
    const payloadF32 = new Float32Array(ab, PISB_HEADER_BYTES, totalStrokes * STROKE_FLOATS)
    const payloadU32 = new Uint32Array(ab, PISB_HEADER_BYTES, totalStrokes * STROKE_FLOATS)
    for (let i = 0; i < payloadF32.length; i++) {
      assert.ok(Number.isFinite(payloadF32[i]), `${spec.id}: non-finite payload float at ${i}`)
    }
    grandTotalFloatsChecked += payloadF32.length

    for (let s = 0; s < totalStrokes; s++) {
      const styleW = payloadF32[s * STROKE_FLOATS + 19]
      const flagBits = Math.round(styleW) | 0
      assert.ok(
        (flagBits & PORTAL_CLIP_BIT) !== 0,
        `${spec.id}: stroke ${s} missing portal_clip bit (aStyle.w=${styleW})`
      )
    }

    const scb1 = canReadSrc ? parseScb1(fs.readFileSync(path.join(srcDir, `${spec.id}.bin`))) : null
    if (scb1) {
      assert.equal(scb1.layers.length, layerCount)
    }

    let strokeSum = 0
    const expectedLayerNames = Object.keys(LAYER_CONFIG[spec.id])

    for (let li = 0; li < PISB_MAX_LAYERS; li++) {
      const descWordBase = 76 + li * PISB_LAYER_DESC_WORDS
      if (li >= layerCount) {
        for (let w = 0; w < PISB_LAYER_DESC_WORDS; w++) {
          assert.equal(u32[descWordBase + w], 0, `${spec.id}: unused LayerDesc[${li}] word ${w} != 0`)
        }
        continue
      }

      const localFirst = u32[descWordBase + 0]
      const count = u32[descWordBase + 1]
      const blend = u32[descWordBase + 2]
      const flags = u32[descWordBase + 3]
      const role = u32[descWordBase + 4]
      const shortName = readAsciiName(u8, (descWordBase + 5) * 4)
      const bsX = f32[descWordBase + 8]
      const bsY = f32[descWordBase + 9]
      const bsZ = f32[descWordBase + 10]
      const bsR = f32[descWordBase + 11]

      assert.equal(localFirst, strokeSum, `${spec.id}: layer ${li} local_first_stroke mismatch`)
      assert.ok(count > 0, `${spec.id}: layer ${li} empty`)
      assert.ok(blend === 0 || blend === 1 || blend === 2, `${spec.id}: invalid blend_mode ${blend}`)
      assert.ok((flags & 1) !== 0 && (flags & 4) !== 0, `${spec.id}: layer ${li} missing DEPTH_TEST/PORTAL_CLIP`)
      if (blend === 0) assert.ok((flags & 2) !== 0, `${spec.id}: opaque layer ${li} missing DEPTH_WRITE`)
      else assert.ok((flags & 2) === 0, `${spec.id}: non-opaque layer ${li} should not have DEPTH_WRITE`)

      const expectedName = expectedLayerNames[li]
      assert.equal(shortName, expectedName.slice(0, 12), `${spec.id}: layer ${li} name mismatch`)
      assert.equal(role, LAYER_CONFIG[spec.id][expectedName].role, `${spec.id}: layer ${li} role mismatch`)
      assert.equal(blend, LAYER_CONFIG[spec.id][expectedName].blend, `${spec.id}: layer ${li} blend mismatch`)

      assert.ok(
        Number.isFinite(bsX) && Number.isFinite(bsY) && Number.isFinite(bsZ) && Number.isFinite(bsR) && bsR > 0,
        `${spec.id}: invalid bounding sphere on layer ${expectedName}`
      )

      if ((flags & FLAG_LOD_ELIGIBLE) !== 0) {
        const cov = verifySpatialCoverage(spec.id, expectedName, payloadF32, localFirst, count)
        lodLayersChecked++
        console.log(
          `  [LOD OK] ${spec.id.padEnd(12)} / ${expectedName.padEnd(13)} n=${String(count).padStart(5)} ` +
            `50%=(cov ${(cov[0.5].coverage * 100).toFixed(1)}%, drift ${cov[0.5].drift.toFixed(4)}) ` +
            `70%=(cov ${(cov[0.7].coverage * 100).toFixed(1)}%, drift ${cov[0.7].drift.toFixed(4)})`
        )
      }

      if (scb1) {
        verifyMultisetLossless(scb1.layers[li], payloadU32, localFirst, count)
        multisetLayersChecked++
      }

      strokeSum += count
    }

    assert.equal(strokeSum, totalStrokes, `${spec.id}: layer stroke sum != total_strokes`)
    grandTotalStrokes += totalStrokes
    grandTotalLayers += layerCount
  }

  assert.equal(grandTotalStrokes, 252244, `Expected 252,244 total strokes, got ${grandTotalStrokes}`)
  assert.equal(grandTotalLayers, 53, `Expected 53 total layers, got ${grandTotalLayers}`)
  assert.equal(grandTotalFloatsChecked, 252244 * 31, `Expected 7,819,564 floats checked`)
  assert.ok(lodLayersChecked >= 10, `Expected at least 10 LOD-eligible layers, got ${lodLayersChecked}`)

  console.log(
    `[PASS] Verified 7 PISB1 binaries: ${grandTotalStrokes} strokes, ${grandTotalLayers} layers, ` +
      `${grandTotalFloatsChecked} finite floats, ${lodLayersChecked} LOD spatial-coverage layers` +
      (canReadSrc ? `, ${multisetLayersChecked} bit-for-bit lossless SCB1<->PISB1 layers` : ' (sandboxed: SCB1 source check skipped)')
  )
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  runTests()
}
