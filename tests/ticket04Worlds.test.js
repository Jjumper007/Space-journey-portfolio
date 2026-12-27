import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'

import { BRUSH_INDEX } from '../src/paint/brushAtlas.js'
import {
  SANCTUARY_PALETTES,
  computeSanctuaryWeights,
  interpolateSanctuaryPalette,
  paintRuntimeRef,
  stepPaintRuntime,
} from '../src/paint/paintStyleStore.js'
import { SANCTUARY_FAN_LAYOUT, ENTRY_PORTAL_ANCHOR } from '../src/paint/sanctuaryFanMath.js'
import {
  STROKE_BODY,
  STROKE_FACING,
  STROKE_MOTION,
  unpackStrokeFlags,
} from '../src/paint/strokeCloud.js'
import {
  ORIGINS_FRONT_ORIGIN,
  ORIGINS_ISLAND_R,
  buildOriginsStrokeData,
  buildOriginsStrokeGeometries,
  createPaintFrontController,
  resolveDominantSanctuaryId,
  sampleControllerStrokeFront,
  sampleOriginsHeight,
  stepPaintFrontController,
} from '../src/paint/worlds/originsStrokes.js'
import {
  CODE_TOKENS,
  TECH_FRONT_ORIGIN,
  TECH_HERO_PORTAL_POS,
  buildTechJourneyStrokeData,
  buildTechJourneyStrokeGeometries,
  createCodeGlyphPassMaterial,
  sampleTechDuneHeight,
} from '../src/paint/worlds/techJourneyStrokes.js'

function assertNormalizedVec3(arr, offset, label) {
  const x = arr[offset]
  const y = arr[offset + 1]
  const z = arr[offset + 2]
  assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z), `${label} must be finite`)
  const len = Math.hypot(x, y, z)
  assert.ok(Math.abs(len - 1.0) < 1e-3, `${label} must be unit length (got ${len})`)
}

test('Origins Stroke Cloud generates deterministic layered passes, Gold Leaf runes, waterfalls, and 100% portalClip', () => {
  const dataA = buildOriginsStrokeData(41093)
  const dataB = buildOriginsStrokeData(41093)

  assert.deepEqual(dataA.counts, dataB.counts, 'Origins stroke counts must be deterministic')
  assert.ok(dataA.counts.solid > 2500, `Origins solid strokes should be rich volumetric cloud (got ${dataA.counts.solid})`)
  assert.ok(dataA.counts.water > 350, `Origins waterfalls + vapor should emit animated water strokes (got ${dataA.counts.water})`)
  assert.ok(dataA.counts.glow > 150, `Origins upward light beam + rune glow should emit strokes (got ${dataA.counts.glow})`)
  assert.ok(dataA.counts.orbit > 400, `Origins orbital brushstroke ribbons + sparks should emit strokes (got ${dataA.counts.orbit})`)
  assert.ok(dataA.counts.fragments > 200, `Origins 8 suspended mineral fragments should emit strokes (got ${dataA.counts.fragments})`)

  // Bit-for-bit determinism across sampled buffer entries
  for (let i = 0; i < 64; i++) {
    const idx = (i * 197) % dataA.arrays.solid.aPosPart.length
    assert.equal(dataA.arrays.solid.aPosPart[idx], dataB.arrays.solid.aPosPart[idx])
    assert.equal(dataA.arrays.solid.aStyle[idx], dataB.arrays.solid.aStyle[idx])
  }

  // Inspect solid cloud attributes: passes, brushes, body types, bounds, portalClip
  const solid = dataA.arrays.solid
  const passCounts = { 0: 0, 1: 0, 2: 0 }
  let knifeCount = 0
  let dabCount = 0
  let bladeCount = 0
  let goldLeafCount = 0
  let windFoliageCount = 0
  let minY = Infinity
  let maxY = -Infinity
  let maxHorizR = 0
  let innerDelaySum = 0
  let innerDelayN = 0
  let outerDelaySum = 0
  let outerDelayN = 0

  for (let i = 0; i < solid.count; i++) {
    const o = i * 4
    const px = solid.aPosPart[o]
    const py = solid.aPosPart[o + 1]
    const pz = solid.aPosPart[o + 2]
    assert.ok(Number.isFinite(px) && Number.isFinite(py) && Number.isFinite(pz))

    if (py < minY) minY = py
    if (py > maxY) maxY = py
    const rXZ = Math.hypot(px, pz)
    if (rXZ > maxHorizR) maxHorizR = rXZ

    assertNormalizedVec3(solid.aDirLen, o, `origins solid dir[${i}]`)
    assertNormalizedVec3(solid.aNormWid, o, `origins solid normal[${i}]`)

    const brushIdx = Math.round(solid.aStyle[o + 1])
    if (brushIdx === BRUSH_INDEX.knife || brushIdx === BRUSH_INDEX.knife2) knifeCount++
    if (brushIdx === BRUSH_INDEX.dab || brushIdx === BRUSH_INDEX.dab2) dabCount++
    if (brushIdx === BRUSH_INDEX.blade) bladeCount++

    const flags = unpackStrokeFlags(solid.aStyle[o + 3])
    assert.equal(flags.portalClip, true, `Origins solid stroke ${i} must have portalClip enabled`)
    if (flags.body === STROKE_BODY.GOLD_LEAF) goldLeafCount++
    if (flags.body === STROKE_BODY.FOLIAGE && flags.motion === STROKE_MOTION.WIND) windFoliageCount++

    const delay = solid.aReveal[o]
    assert.ok(delay >= 0.009 && delay <= 0.99, `stroke delay must be in [0.009, 0.99] (got ${delay})`)
    const layerPass = Math.round(solid.aReveal[o + 3])
    if (layerPass in passCounts) passCounts[layerPass]++

    const dFromOrigin = Math.hypot(
      px - ORIGINS_FRONT_ORIGIN[0],
      py - ORIGINS_FRONT_ORIGIN[1],
      pz - ORIGINS_FRONT_ORIGIN[2]
    )
    if (dFromOrigin < 6.0) {
      innerDelaySum += delay
      innerDelayN++
    } else if (dFromOrigin > 13.5) {
      outerDelaySum += delay
      outerDelayN++
    }
  }

  assert.ok(passCounts[0] > 200, 'Origins must include broad under-pass strokes (layerPass === 0)')
  assert.ok(passCounts[1] > 2000, 'Origins must include main-pass strokes (layerPass === 1)')
  assert.ok(passCounts[2] > 100, 'Origins must include bright top accent strokes (layerPass === 2)')
  assert.ok(knifeCount > 450, `Origins must use knife planar rock strata strokes (got ${knifeCount})`)
  assert.ok(dabCount > 350, `Origins must use dab impasto moss/flora strokes (got ${dabCount})`)
  assert.ok(bladeCount > 500, `Origins must use blade grass/root strokes (got ${bladeCount})`)
  assert.ok(goldLeafCount > 150, `Origins monolith runes & fissures must use body == 3 Gold Leaf (got ${goldLeafCount})`)
  assert.ok(windFoliageCount > 500, `Origins grass/roots must animate with WIND motion (got ${windFoliageCount})`)

  assert.ok(minY < -7.5 && minY > -15.0, `Origins cliff underside should extend below terrace (minY=${minY})`)
  assert.ok(maxY > 13.5 && maxY < 18.0, `Origins stepped rune monolith crown should rise ~14u (maxY=${maxY})`)
  assert.ok(maxHorizR > ORIGINS_ISLAND_R * 0.85 && maxHorizR < ORIGINS_ISLAND_R * 1.45, `Origins radius bounds valid (maxR=${maxHorizR})`)

  // Paint Front spatial wave check: inner strokes near monolith awaken earlier than outer cliff rim strokes
  assert.ok(innerDelayN > 50 && outerDelayN > 50)
  assert.ok(
    innerDelaySum / innerDelayN < outerDelaySum / outerDelayN,
    'Origins Paint Front delays must sweep outward from monolith origin'
  )

  // Inspect waterfalls, glow beam & Halo rings, and orbital ribbons
  let waterBodyCount = 0
  for (let i = 0; i < dataA.arrays.water.count; i++) {
    const flags = unpackStrokeFlags(dataA.arrays.water.aStyle[i * 4 + 3])
    assert.equal(flags.portalClip, true, 'Origins water strokes must enable portalClip')
    if (flags.body === STROKE_BODY.WATER) waterBodyCount++
  }
  assert.equal(waterBodyCount, dataA.arrays.water.count, 'All waterfall/vapor strokes should carry WATER body flag')

  let haloCount = 0
  for (let i = 0; i < dataA.arrays.glow.count; i++) {
    const flags = unpackStrokeFlags(dataA.arrays.glow.aStyle[i * 4 + 3])
    assert.equal(flags.portalClip, true, 'Origins glow strokes must enable portalClip')
    if (flags.facing === STROKE_FACING.HALO) haloCount++
  }
  assert.ok(haloCount >= 24, `Origins plinth & crown flares should include Halo ring dashes (got ${haloCount})`)

  for (let i = 0; i < dataA.arrays.orbit.count; i++) {
    const flags = unpackStrokeFlags(dataA.arrays.orbit.aStyle[i * 4 + 3])
    assert.equal(flags.portalClip, true, 'Origins orbital ribbon strokes must enable portalClip')
  }

  // Verify geometry builder & disposal
  const geos = buildOriginsStrokeGeometries(41093)
  assert.equal(geos.solidGeo.instanceCount, dataA.counts.solid)
  assert.equal(geos.waterGeo.instanceCount, dataA.counts.water)
  assert.equal(geos.glowGeo.instanceCount, dataA.counts.glow)
  assert.equal(geos.orbitGeo.instanceCount, dataA.counts.orbit)
  assert.equal(geos.fragmentGeos.length, 8)
  assert.ok(geos.solidGeo.boundingSphere.radius > 14)

  geos.solidGeo.dispose()
  geos.waterGeo.dispose()
  geos.glowGeo.dispose()
  geos.orbitGeo.dispose()
  geos.fragmentGeos.forEach((g) => g.dispose())

  // Sanity check height function continuity
  assert.ok(Number.isFinite(sampleOriginsHeight(0, 0)))
})

test('Technical Journey Stroke Cloud generates deterministic sunset dunes, crystal portal, reeds, and crisp MRT pass code glyphs', () => {
  const dataA = buildTechJourneyStrokeData(8831)
  const dataB = buildTechJourneyStrokeData(8831)

  assert.deepEqual(dataA.counts, dataB.counts, 'Technical Journey counts must be deterministic')
  assert.ok(dataA.counts.solid > 3000, `Technical Journey solid strokes should be dense (got ${dataA.counts.solid})`)
  assert.ok(dataA.counts.wash > 100, `Technical Journey window & horizon washes should emit strokes (got ${dataA.counts.wash})`)
  assert.ok(dataA.counts.glow > 300, `Technical Journey sun Halos & code stream filaments should emit strokes (got ${dataA.counts.glow})`)
  assert.equal(dataA.counts.glyphs, 105, 'Technical Journey should emit 105 3D code glyph cards')
  assert.equal(CODE_TOKENS.length, 32)

  // Verify bit-for-bit determinism
  for (let i = 0; i < 64; i++) {
    const idx = (i * 211) % dataA.arrays.solid.aPosPart.length
    assert.equal(dataA.arrays.solid.aPosPart[idx], dataB.arrays.solid.aPosPart[idx])
    assert.equal(dataA.arrays.solid.aColEmit[idx], dataB.arrays.solid.aColEmit[idx])
  }

  // Inspect solid strokes: continuous dune extent, boulders, crystal portal Gold Leaf bevels, recessed steles, reeds
  const solid = dataA.arrays.solid
  let knifeCount = 0
  let reedWindCount = 0
  let goldQuartzCount = 0
  let recessedSteleStrokes = 0
  let outerDuneStrokes = 0
  let underPassCount = 0
  let topPassCount = 0
  let innerDelaySum = 0
  let innerDelayN = 0
  let outerDelaySum = 0
  let outerDelayN = 0

  for (let i = 0; i < solid.count; i++) {
    const o = i * 4
    const px = solid.aPosPart[o]
    const py = solid.aPosPart[o + 1]
    const pz = solid.aPosPart[o + 2]
    assert.ok(Number.isFinite(px) && Number.isFinite(py) && Number.isFinite(pz))

    assertNormalizedVec3(solid.aDirLen, o, `tech solid dir[${i}]`)
    assertNormalizedVec3(solid.aNormWid, o, `tech solid normal[${i}]`)

    const brushIdx = Math.round(solid.aStyle[o + 1])
    const flags = unpackStrokeFlags(solid.aStyle[o + 3])
    assert.equal(flags.portalClip, true, `Technical Journey solid stroke ${i} must enable portalClip`)

    if (brushIdx === BRUSH_INDEX.knife || brushIdx === BRUSH_INDEX.knife2) knifeCount++
    if (brushIdx === BRUSH_INDEX.blade && flags.motion === STROKE_MOTION.WIND && flags.body === STROKE_BODY.FOLIAGE) {
      reedWindCount++
    }
    if (flags.body === STROKE_BODY.GOLD_LEAF) goldQuartzCount++
    if (pz < -9.5 && py > 0.5 && Math.abs(px) > 9.0 && Math.abs(px) < 16.0) recessedSteleStrokes++
    if (Math.hypot(px, pz) > 22.0) outerDuneStrokes++

    const layerPass = Math.round(solid.aReveal[o + 3])
    if (layerPass === 0) underPassCount++
    if (layerPass === 2) topPassCount++

    const delay = solid.aReveal[o]
    const dFromPortal = Math.hypot(
      px - TECH_FRONT_ORIGIN[0],
      py - TECH_FRONT_ORIGIN[1],
      pz - TECH_FRONT_ORIGIN[2]
    )
    if (dFromPortal < 7.0) {
      innerDelaySum += delay
      innerDelayN++
    } else if (dFromPortal > 22.0) {
      outerDelaySum += delay
      outerDelayN++
    }
  }

  assert.ok(knifeCount > 700, `Technical Journey boulders/portal/dunes should use knife strokes (got ${knifeCount})`)
  assert.ok(reedWindCount >= 800, `Technical Journey must include wind-swaying painted reeds (got ${reedWindCount})`)
  assert.ok(goldQuartzCount >= 120, `Technical Journey crystal portal liner should include Gold Leaf bevels (got ${goldQuartzCount})`)
  assert.ok(recessedSteleStrokes >= 100, `Technical Journey must include 2 misty recessed background steles (got ${recessedSteleStrokes})`)
  assert.ok(outerDuneStrokes >= 350, `Technical Journey continuous sunset dune plain must extend past 22u (got ${outerDuneStrokes})`)
  assert.ok(underPassCount > 250, 'Technical Journey must include under-pass strokes')
  assert.ok(topPassCount > 40, 'Technical Journey must include top accent strokes')

  assert.ok(innerDelayN > 50 && outerDelayN > 50)
  assert.ok(
    innerDelaySum / innerDelayN < outerDelaySum / outerDelayN,
    'Technical Journey Paint Front delays must expand outward from the crystal portal'
  )

  // Verify low-horizon sunset sun Halo rings in glow cloud
  let sunHaloCount = 0
  for (let i = 0; i < dataA.arrays.glow.count; i++) {
    const flags = unpackStrokeFlags(dataA.arrays.glow.aStyle[i * 4 + 3])
    assert.equal(flags.portalClip, true, 'Technical Journey glow strokes must enable portalClip')
    if (flags.facing === STROKE_FACING.HALO) sunHaloCount++
  }
  assert.ok(sunHaloCount >= 32, `Technical Journey sunset sun should render concentric Halo rings (got ${sunHaloCount})`)

  // Verify continuous dune heightfield has no seam jump across R = 16u
  const hInside = sampleTechDuneHeight(15.9, 0)
  const hOutside = sampleTechDuneHeight(16.1, 0)
  assert.ok(Math.abs(hInside - hOutside) < 0.15, 'Continuous dune plain must have zero seam jump at R=16')

  // Verify 5 S-curve code river splines pierce the upper-middle Hero Crystal Portal aperture
  assert.equal(dataA.streamCurves.length, 5)
  const midPt = dataA.streamCurves[0].getPointAt(0.5)
  assert.ok(
    Math.hypot(midPt.x - TECH_HERO_PORTAL_POS[0], midPt.z - TECH_HERO_PORTAL_POS[2]) < 1.2,
    'Primary code stream curve must pass through the hero crystal portal aperture'
  )

  // Verify crisp MRT `pass`-flagged 3D code glyph material (`gAux.b = -1.0` bypass via mrtMaterialPatch.js)
  const glyphMat = createCodeGlyphPassMaterial(null)
  assert.equal(glyphMat.glslVersion, THREE.GLSL3, 'Code glyph pass material must upgrade to GLSL3 MRT')
  assert.equal(glyphMat.userData.mrtPass, true, 'Code glyph material must flag userData.mrtPass')
  assert.equal(glyphMat.userData.__mrtMode, 'pass', 'Code glyph material must use MRT pass mode')
  assert.ok(
    glyphMat.fragmentShader.includes('layout(location = 1) out highp vec4 gAux;'),
    'Code glyph fragment shader must declare MRT gAux output'
  )
  assert.ok(
    glyphMat.fragmentShader.includes('-1.0'),
    'Code glyph fragment shader must write gAux.b = -1.0 pass bypass flag'
  )
  assert.ok(
    glyphMat.fragmentShader.includes('discard'),
    'Code glyph fragment shader must discard empty transparent card padding'
  )
  glyphMat.dispose()

  // Verify geometry builder & disposal
  const geos = buildTechJourneyStrokeGeometries(8831)
  assert.equal(geos.solidGeo.instanceCount, dataA.counts.solid)
  assert.equal(geos.washGeo.instanceCount, dataA.counts.wash)
  assert.equal(geos.glowGeo.instanceCount, dataA.counts.glow)
  assert.ok(geos.glyphGeo.attributes.aTileUv && geos.glyphGeo.attributes.aColorMix)
  geos.solidGeo.dispose()
  geos.washGeo.dispose()
  geos.glowGeo.dispose()
  geos.glyphGeo.dispose()
})

test('Paint Front controller sweeps dormant Underpainting -> wet leading edge -> ~2.5s dry finish', () => {
  const ctrl = createPaintFrontController(0)
  assert.equal(ctrl.awaken, 0)
  assert.equal(ctrl.awakenAge, 0)
  assert.equal(ctrl.triggered, false)

  // Dormant Sanctuary: every stroke stays in Underpainting (progress=0, wet=0)
  const dormantNear = sampleControllerStrokeFront(ctrl, 0.12)
  const dormantFar = sampleControllerStrokeFront(ctrl, 0.78)
  assert.equal(dormantNear.progress, 0)
  assert.equal(dormantNear.wet, 0)
  assert.equal(dormantFar.progress, 0)
  assert.equal(dormantFar.wet, 0)

  // Trigger awakening wave (e.g. crossing Entry Portal or proximity/harmonic pulse)
  for (let step = 0; step < 12; step++) {
    stepPaintFrontController(ctrl, 1.0, 0.05, { sweepSpeed: 0.6 })
  }
  assert.equal(ctrl.triggered, true)
  assert.ok(ctrl.awaken > 0.25 && ctrl.awaken < 0.7, `Mid-wave awaken should sweep gradually (got ${ctrl.awaken})`)

  const midNear = sampleControllerStrokeFront(ctrl, 0.12)
  const midFar = sampleControllerStrokeFront(ctrl, 0.85)
  assert.ok(midNear.progress > 0.9, 'Inner strokes near focal origin should be painted early in wave')
  assert.ok(midNear.wet > 0.65, 'Recently painted inner strokes should glisten wet')
  assert.equal(midFar.progress, 0, 'Outer rim strokes should still remain in Underpainting ahead of the wave')

  // Advance until fully awakened and ~2.5s after stroke reveal
  for (let step = 0; step < 80; step++) {
    stepPaintFrontController(ctrl, 1.0, 0.05, { sweepSpeed: 0.6 })
  }
  assert.ok(ctrl.awaken >= 0.99)
  const outerFresh = sampleControllerStrokeFront(ctrl, 0.85)
  assert.equal(outerFresh.progress, 1)

  // Continue drying for another 5 seconds -> wet gloss decays exponentially via exp(-age / 2.5)
  const ageBefore = ctrl.awakenAge
  const wetBefore = sampleControllerStrokeFront(ctrl, 0.12).wet
  for (let step = 0; step < 50; step++) {
    stepPaintFrontController(ctrl, 1.0, 0.05)
  }
  const wetAfter25 = sampleControllerStrokeFront(ctrl, 0.12).wet
  const ratio = wetAfter25 / Math.max(1e-6, wetBefore)
  const expectedRatio = Math.exp(-(ctrl.awakenAge - ageBefore) / 2.5)
  assert.ok(
    Math.abs(ratio - expectedRatio) < 1e-4,
    `Wetness must decay as exp(-dt / 2.5) (got ratio ${ratio}, expected ${expectedRatio})`
  )

  // Deterministic shot mode snaps immediately without lag
  const shotCtrl = createPaintFrontController(0)
  stepPaintFrontController(shotCtrl, 1.0, 0.016, { immediate: true })
  assert.equal(shotCtrl.awaken, 1.0)
  assert.equal(shotCtrl.awakenAge, 10.0)
})

test('Sanctuary Palette atmosphere interpolates smoothly across Entry Portal -> Origins -> Technical Journey', () => {
  const anchors = Object.values(SANCTUARY_FAN_LAYOUT).map((spec) => ({
    id: spec.id,
    position: spec.position,
  }))

  // 1. Entry Corridor (+Z): Entry Portal crimson-obsidian palette dominates
  const wEntry = computeSanctuaryWeights(ENTRY_PORTAL_ANCHOR.startPosition, anchors, null)
  assert.equal(resolveDominantSanctuaryId(wEntry, 'origins', 0.12), 'entry-portal')

  // 2. At Origins [0, 0, -56]: Origins warm amber-indigo palette dominates
  const wOrigins = computeSanctuaryWeights(SANCTUARY_FAN_LAYOUT.origins.position, anchors, null)
  assert.equal(resolveDominantSanctuaryId(wOrigins, 'entry-portal', 0.12), 'origins')

  // 3. At Technical Journey [82, -6, -130]: Tech nocturnal teal & amber sunset palette dominates
  const wTech = computeSanctuaryWeights(SANCTUARY_FAN_LAYOUT.tech.position, anchors, null)
  assert.equal(resolveDominantSanctuaryId(wTech, 'origins', 0.12), 'tech')

  // 4. Hysteresis prevents flicker when weights are nearly tied at boundary
  const tiedWeights = { origins: 0.50, tech: 0.54 }
  assert.equal(
    resolveDominantSanctuaryId(tiedWeights, 'origins', 0.14),
    'origins',
    'Hysteresis should hold current sanctuary when competitor margin is below threshold'
  )
  assert.equal(
    resolveDominantSanctuaryId({ origins: 0.42, tech: 0.58 }, 'origins', 0.14),
    'tech',
    'Dominant sanctuary should switch cleanly once competitor exceeds hysteresis threshold'
  )

  // 5. Focused Sanctuary overrides proximity weights cleanly
  const wFocused = computeSanctuaryWeights(SANCTUARY_FAN_LAYOUT.origins.position, anchors, 'tech')
  assert.deepEqual(wFocused, { tech: 1.0 })

  // 6. Mid-flight interpolation between Origins and Technical Journey blends sun, sky, fog, and canvas smoothly
  const palOrigins = interpolateSanctuaryPalette({ origins: 1 })
  const palTech = interpolateSanctuaryPalette({ tech: 1 })
  const palMid = interpolateSanctuaryPalette({ origins: 0.5, tech: 0.5 })

  assert.ok(Math.abs(Math.hypot(...palMid.sunDir) - 1.0) < 1e-5, 'Interpolated sunDir must stay unit length')
  for (let c = 0; c < 3; c++) {
    const loFog = Math.min(palOrigins.fogColor[c], palTech.fogColor[c]) - 1e-5
    const hiFog = Math.max(palOrigins.fogColor[c], palTech.fogColor[c]) + 1e-5
    assert.ok(palMid.fogColor[c] >= loFog && palMid.fogColor[c] <= hiFog, 'Blended fogColor channel must lie between endpoints')

    const loCanvas = Math.min(palOrigins.canvasGround[c], palTech.canvasGround[c]) - 1e-5
    const hiCanvas = Math.max(palOrigins.canvasGround[c], palTech.canvasGround[c]) + 1e-5
    assert.ok(
      palMid.canvasGround[c] >= loCanvas && palMid.canvasGround[c] <= hiCanvas,
      'Blended canvasGround channel must lie between endpoints'
    )
  }

  // 7. stepPaintRuntime smoothly damps paintRuntimeRef toward Technical Journey over flight frames
  stepPaintRuntime(0.016, SANCTUARY_FAN_LAYOUT.origins.position, anchors, 'origins', true)
  const originsSkyG = paintRuntimeRef.skyColor.g
  stepPaintRuntime(0.016, SANCTUARY_FAN_LAYOUT.tech.position, anchors, 'tech', false)
  const step1SkyG = paintRuntimeRef.skyColor.g
  for (let i = 0; i < 60; i++) {
    stepPaintRuntime(0.033, SANCTUARY_FAN_LAYOUT.tech.position, anchors, 'tech', false)
  }
  const settledSkyG = paintRuntimeRef.skyColor.g

  const techTargetG = new THREE.Color(SANCTUARY_PALETTES.tech.skyColor).g
  assert.ok(
    Math.abs(step1SkyG - techTargetG) < Math.abs(originsSkyG - techTargetG),
    'Single flight frame should move skyColor smoothly toward Technical Journey'
  )
  assert.ok(
    Math.abs(settledSkyG - techTargetG) < 0.01,
    'Settled skyColor should converge cleanly onto Technical Journey Sanctuary Palette'
  )
})
