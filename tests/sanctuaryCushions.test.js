import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import * as esbuild from 'esbuild'

import { NODES } from '../src/data/portfolioData.js'
import { PAINT_STYLES, PAINT_STYLE_IDS } from '../src/paint/paintStyleStore.js'
import {
  SANCTUARY_FAN_LAYOUT,
  computeLocalToWorldPoint,
  getSanctuaryApproachDir,
  getSanctuaryDioramaYaw,
  vecDot,
  vecSub,
} from '../src/paint/sanctuaryFanMath.js'
import {
  CUSHION_MAX_ALLOWED_LUMA,
  CUSHION_MAX_STROKE_COUNT,
  CUSHION_MIN_STROKE_COUNT,
  CUSHION_RELIEF,
  CUSHION_TARGET_LUMA_MAX,
  CUSHION_TARGET_LUMA_MIN,
  buildSanctuaryCushionData,
  computeSrgbLuminance,
  createSanctuaryCushionGeometry,
  deriveCushionToneHex,
  linearToSrgbChannel,
} from '../src/paint/sanctuaryCushionBuilder.js'
import { BRUSH_INDEX } from '../src/paint/brushAtlas.js'
import {
  createStrokeCloudMaterial,
  unpackStrokeFlags,
} from '../src/paint/strokeCloud.js'

const ROOT = process.cwd()

test('all 6 Sanctuaries generate deterministic, lightweight cushion stroke buffers', () => {
  assert.equal(NODES.length, 6, 'Expected 6 Sanctuaries (Origins + 5 downstream fan worlds)')

  for (const node of NODES) {
    const dataA = buildSanctuaryCushionData(node)
    const dataB = buildSanctuaryCushionData(node)

    assert.equal(dataA.nodeId, node.id)
    assert.ok(
      dataA.strokeCount >= CUSHION_MIN_STROKE_COUNT &&
        dataA.strokeCount <= CUSHION_MAX_STROKE_COUNT,
      `${node.id} strokeCount=${dataA.strokeCount} must be within [${CUSHION_MIN_STROKE_COUNT}, ${CUSHION_MAX_STROKE_COUNT}]`
    )
    assert.equal(dataA.arrays.count, dataA.strokeCount)
    assert.equal(dataA.strokes.length, dataA.strokeCount)

    // Exact determinism across builds
    assert.deepEqual(Array.from(dataA.arrays.aPosPart), Array.from(dataB.arrays.aPosPart))
    assert.deepEqual(Array.from(dataA.arrays.aColEmit), Array.from(dataB.arrays.aColEmit))
    assert.deepEqual(Array.from(dataA.arrays.aStyle), Array.from(dataB.arrays.aStyle))

    // Every attribute value is finite
    for (let i = 0; i < dataA.arrays.aPosPart.length; i++) {
      assert.ok(Number.isFinite(dataA.arrays.aPosPart[i]), `${node.id} aPosPart[${i}] finite`)
      assert.ok(Number.isFinite(dataA.arrays.aDirLen[i]), `${node.id} aDirLen[${i}] finite`)
      assert.ok(Number.isFinite(dataA.arrays.aNormWid[i]), `${node.id} aNormWid[${i}] finite`)
      assert.ok(Number.isFinite(dataA.arrays.aColEmit[i]), `${node.id} aColEmit[${i}] finite`)
    }
  }
})

test('every Sanctuary cushion is strictly behind the Sanctuary along its local back axis (-Z) and world approach vector', () => {
  for (const node of NODES) {
    const fanSpec = SANCTUARY_FAN_LAYOUT[node.id]
    const yaw = getSanctuaryDioramaYaw(node.id)
    const approachDir = getSanctuaryApproachDir(node)
    const data = buildSanctuaryCushionData(node)

    assert.ok(data.backOffset < -fanSpec.boundingRadius, `${node.id} backOffset must clear Sanctuary core`)
    assert.ok(
      data.zRange.max < -fanSpec.boundingRadius,
      `${node.id} max local Z (${data.zRange.max}) must stay strictly behind -boundingRadius (-${fanSpec.boundingRadius})`
    )
    assert.ok(
      data.zRange.min < data.zRange.max,
      `${node.id} cushion should form a shallow concave bowl with depth variation`
    )

    for (let i = 0; i < data.strokes.length; i++) {
      const s = data.strokes[i]
      // Local space: strictly behind Sanctuary (-Z)
      assert.ok(s.pos[2] < -fanSpec.boundingRadius, `${node.id} stroke ${i} local z=${s.pos[2]} must be behind Sanctuary`)

      // World space: strictly on the far side of the Sanctuary relative to approachDir (dot < 0)
      const worldPt = computeLocalToWorldPoint(node.position, yaw, s.pos)
      const rel = vecSub(worldPt, node.position)
      const alongApproach = vecDot(rel, approachDir)
      assert.ok(
        alongApproach < -fanSpec.boundingRadius,
        `${node.id} stroke ${i} alongApproach=${alongApproach.toFixed(2)} must never sit in front of Sanctuary`
      )
    }
  }
})

test('cushion strokes maintain deep calm nocturnal luminance (<= 0.22), zero emission, and Sanctuary palette tinting', () => {
  for (const node of NODES) {
    const data = buildSanctuaryCushionData(node)
    const { aColEmit } = data.arrays

    assert.ok(
      data.luminanceRange.min >= CUSHION_TARGET_LUMA_MIN - 0.015,
      `${node.id} min luminance ${data.luminanceRange.min.toFixed(3)} too dark`
    )
    assert.ok(
      data.luminanceRange.max <= CUSHION_MAX_ALLOWED_LUMA,
      `${node.id} max luminance ${data.luminanceRange.max.toFixed(3)} must be <= ${CUSHION_MAX_ALLOWED_LUMA}`
    )
    assert.ok(
      data.luminanceRange.max <= CUSHION_TARGET_LUMA_MAX + 0.02,
      `${node.id} max luminance ${data.luminanceRange.max.toFixed(3)} should stay calm (~8%–16%)`
    )

    for (let i = 0; i < data.strokeCount; i++) {
      const o = i * 4
      const sr = linearToSrgbChannel(aColEmit[o])
      const sg = linearToSrgbChannel(aColEmit[o + 1])
      const sb = linearToSrgbChannel(aColEmit[o + 2])
      const emit = aColEmit[o + 3]
      const luma = computeSrgbLuminance([sr, sg, sb])

      assert.ok(luma <= CUSHION_MAX_ALLOWED_LUMA, `${node.id} stroke ${i} sRGB luma=${luma.toFixed(3)} > ${CUSHION_MAX_ALLOWED_LUMA}`)
      assert.equal(emit, 0, `${node.id} stroke ${i} must have zero self-emission`)
    }

    // Helper sanity check
    const toneHex = deriveCushionToneHex(node.id, 0.12)
    const toneLuma = computeSrgbLuminance(toneHex)
    assert.ok(toneLuma >= 0.08 && toneLuma <= 0.17, `${node.id} derived tone ${toneHex} luma=${toneLuma.toFixed(3)}`)
  }
})

test('cushion strokes set isDome, soft, portalClip, unlit, nofog flags and taper softly toward the outer rim', () => {
  const washIdx = BRUSH_INDEX.wash
  const fanIdx = BRUSH_INDEX.fan

  for (const node of NODES) {
    const data = buildSanctuaryCushionData(node)
    assert.equal(data.flags.isDome, true)
    assert.equal(data.flags.soft, true)
    assert.equal(data.flags.portalClip, true)
    assert.equal(data.materialConfig.transparent, true)
    assert.equal(data.materialConfig.depthWrite, false)
    assert.equal(data.materialConfig.relief, CUSHION_RELIEF)
    assert.equal(data.materialConfig.portalClip, true)

    const { aStyle } = data.arrays
    let coreLenSum = 0
    let coreCount = 0
    let rimLenSum = 0
    let rimCount = 0
    let coreZSum = 0
    let rimZSum = 0

    for (let i = 0; i < data.strokeCount; i++) {
      const o = i * 4
      const brushIdx = Math.round(aStyle[o + 1])
      const flags = unpackStrokeFlags(aStyle[o + 3])
      const stroke = data.strokes[i]

      assert.equal(flags.dome, true, `${node.id} stroke ${i} must set dome=true (no charcoal outline, flat finish)`)
      assert.equal(flags.portalClip, true, `${node.id} stroke ${i} must set portalClip=true`)
      assert.equal(flags.unlit, true, `${node.id} stroke ${i} must set unlit=true`)
      assert.equal(flags.nofog, true, `${node.id} stroke ${i} must set nofog=true`)
      assert.equal(stroke.soft, true)
      assert.ok(
        brushIdx === washIdx || brushIdx === fanIdx,
        `${node.id} stroke ${i} brushIdx=${brushIdx} should be soft wash (${washIdx}) or fan (${fanIdx})`
      )

      if (stroke.layer === 'core') {
        coreLenSum += stroke.len
        coreZSum += stroke.pos[2]
        coreCount++
      } else if (stroke.layer === 'rim') {
        rimLenSum += stroke.len
        rimZSum += stroke.pos[2]
        rimCount++
      }
    }

    assert.ok(coreCount > 0 && rimCount > 0)
    const meanCoreLen = coreLenSum / coreCount
    const meanRimLen = rimLenSum / rimCount
    assert.ok(
      meanRimLen < meanCoreLen,
      `${node.id} outer rim strokes (meanLen=${meanRimLen.toFixed(2)}) must taper smaller than core (meanLen=${meanCoreLen.toFixed(2)})`
    )
    assert.ok(
      rimZSum / rimCount < coreZSum / coreCount,
      `${node.id} outer rim should curve gently deeper into -Z than core`
    )
  }
})

test('cushion geometry and translucent material support clean dispose() lifecycle', () => {
  const node = NODES[0]
  const geo = createSanctuaryCushionGeometry(node)
  assert.ok(geo.isInstancedBufferGeometry)
  assert.ok(geo.instanceCount >= CUSHION_MIN_STROKE_COUNT)
  assert.ok(geo.getAttribute('aPosPart'))
  assert.ok(geo.getAttribute('aStyle'))
  assert.ok(geo.boundingSphere && Number.isFinite(geo.boundingSphere.radius))

  const mat = createStrokeCloudMaterial({
    mode: 'translucent',
    awaken: 1.0,
    opacity: 0.46,
    depthTest: true,
    depthWrite: false,
  })
  assert.equal(mat.transparent, true)
  assert.equal(mat.depthWrite, false)

  let geoDisposed = false
  let matDisposed = false
  geo.addEventListener('dispose', () => {
    geoDisposed = true
  })
  mat.addEventListener('dispose', () => {
    matDisposed = true
  })

  geo.dispose()
  mat.dispose()

  assert.equal(geoDisposed, true, 'geometry.dispose() should emit dispose event')
  assert.equal(matDisposed, true, 'material.dispose() should emit dispose event')
})

test('SanctuarySilhouetteCushion.jsx and SectorNodes.jsx enforce non-interfering raycast, portal sealing, low relief, and dispose cleanup', () => {
  const cushionSrc = fs.readFileSync(
    path.join(ROOT, 'src/paint/SanctuarySilhouetteCushion.jsx'),
    'utf8'
  )
  const sectorNodesSrc = fs.readFileSync(
    path.join(ROOT, 'src/scene/SectorNodes.jsx'),
    'utf8'
  )

  assert.match(cushionSrc, /NOOP_RAYCAST\s*=\s*\(\)\s*=>\s*null/, 'Cushion must define non-interfering NOOP_RAYCAST')
  assert.match(cushionSrc, /raycast=\{NOOP_RAYCAST\}/, 'Cushion mesh must disable pointer raycasting')
  assert.match(cushionSrc, /depthWrite:\s*false/, 'Cushion material must disable depthWrite')
  assert.match(cushionSrc, /isSealedBehindEntryPortal/, 'Cushion must respect Entry Portal sealing')
  assert.match(cushionSrc, /assets\.geometry\.dispose\(\)/, 'Cushion must dispose geometry on unmount')
  assert.match(cushionSrc, /assets\.material\.dispose\(\)/, 'Cushion must dispose material on unmount')
  assert.match(cushionSrc, /uRelief\.value\s*=\s*assets\.relief/, 'Cushion must lock low relief (~0.08)')
  assert.match(cushionSrc, /uGloss\.value\s*=\s*0\.0/, 'Cushion must lock zero gloss')

  assert.match(
    sectorNodesSrc,
    /import\s*\{\s*SanctuarySilhouetteCushion\s*\}\s*from\s*'\.\.\/paint\/SanctuarySilhouetteCushion\.jsx'/,
    'SectorNodes.jsx must import SanctuarySilhouetteCushion'
  )
  assert.match(
    sectorNodesSrc,
    /<SanctuarySilhouetteCushion\s+node=\{node\}\s+stateRef=\{worldRef\}\s*\/>/,
    'SectorShell must mount SanctuarySilhouetteCushion for every Sanctuary'
  )
})

async function loadCushionComponentModule() {
  const result = await esbuild.build({
    entryPoints: [path.join(ROOT, 'src/paint/SanctuarySilhouetteCushion.jsx')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    packages: 'external',
    plugins: [
      {
        name: 'resolve-bare-imports',
        setup(build) {
          build.onResolve({ filter: /^[^./]/ }, (args) => {
            if (args.path.startsWith('file:')) return null
            return { path: import.meta.resolve(args.path), external: true }
          })
        },
      },
    ],
  })
  const code = result.outputFiles[0].text
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`
  return import(dataUrl)
}

test('computeEffectiveCushionOpacity lifts focused Sanctuary cushion opacity modestly (~20%, clamped <= 0.72) across all 5 Paint Styles and cushion material locks uPointerInfluence at 0', async () => {
  const {
    computeEffectiveCushionOpacity,
    createSanctuaryCushionMaterial,
    NOOP_RAYCAST,
  } = await loadCushionComponentModule()
  assert.equal(typeof computeEffectiveCushionOpacity, 'function')
  assert.equal(NOOP_RAYCAST(), null, 'NOOP_RAYCAST must return null so cushion never intercepts picking')

  // Behavioral material contract check
  const mat = createSanctuaryCushionMaterial()
  try {
    assert.equal(mat.transparent, true)
    assert.equal(mat.depthWrite, false)
    assert.equal(mat.uniforms.uRelief.value, CUSHION_RELIEF)
    assert.equal(mat.uniforms.uGloss.value, 0.0)
    assert.equal(mat.uniforms.uPointerInfluence.value, 0.0, 'cushion material must lock uPointerInfluence at 0 so cushions never drift')
  } finally {
    mat.dispose()
  }

  const base = 0.46
  const idleDefault = computeEffectiveCushionOpacity({ baseOpacity: base, washAmt: 0, isFocused: false })
  const focusedDefault = computeEffectiveCushionOpacity({ baseOpacity: base, washAmt: 0, isFocused: true })
  assert.ok(Math.abs(idleDefault - base) < 1e-6, `unfocused impasto opacity (${idleDefault}) should match baseOpacity`)
  const liftRatio = focusedDefault / idleDefault
  assert.ok(liftRatio >= 1.15 && liftRatio <= 1.25, `focused opacity lift ratio (${liftRatio.toFixed(3)}) should be a modest ~20%`)
  assert.ok(focusedDefault <= 0.72, `focused opacity (${focusedDefault}) must stay <= 0.72`)

  // Verify across all 5 Paint Styles (including Watercolour uWash = 1.0)
  for (const styleId of PAINT_STYLE_IDS) {
    const washAmt = PAINT_STYLES[styleId].stroke.uWash || 0
    const unfocused = computeEffectiveCushionOpacity({ baseOpacity: base, washAmt, isFocused: false })
    const focused = computeEffectiveCushionOpacity({ baseOpacity: base, washAmt, isFocused: true })
    assert.ok(focused > unfocused, `${styleId}: focused cushion opacity (${focused}) must exceed unfocused (${unfocused})`)
    assert.ok(focused <= 0.72, `${styleId}: focused cushion opacity (${focused}) must stay <= 0.72`)
  }

  // Clamp safety with high baseOpacity
  const clamped = computeEffectiveCushionOpacity({ baseOpacity: 0.68, washAmt: 0, isFocused: true })
  assert.equal(clamped, 0.72, 'effective cushion opacity must clamp safely at 0.72')
})
