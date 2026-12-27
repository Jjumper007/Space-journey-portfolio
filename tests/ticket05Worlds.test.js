import test from 'node:test'
import assert from 'node:assert/strict'
import { BRUSH_INDEX } from '../src/paint/brushAtlas.js'
import {
  STROKE_BODY,
  STROKE_MOTION,
  unpackStrokeFlags,
} from '../src/paint/strokeCloud.js'
import {
  PYTHON_AI_ISLAND_RADIUS,
  PYTHON_AI_PEDESTALS,
  PYTHON_AI_POOL_RADIUS,
  PYTHON_AI_STELES,
  buildPythonAiStrokeClouds,
} from '../src/paint/worlds/pythonAiStrokes.js'
import {
  MAJOR_CONTOUR_INTERVAL,
  MINOR_CONTOUR_INTERVAL,
  WILDFIRE_ISLAND_R,
  buildDataScienceStrokeClouds,
  buildWildfireWindCurves,
  sampleSmoothWildfireMacro,
  sampleWildfireTerrain,
} from '../src/paint/worlds/dataScienceStrokes.js'
import {
  ROBOT_PART_IDS,
  buildCompanionRobotStrokeClouds,
} from '../src/paint/actors/companionRobotStrokes.js'
import {
  GLIDER_CENTER_TRAIL_STROKES,
  GLIDER_MOTE_COUNT,
  GLIDER_PART_IDS,
  GLIDER_TIP_TRAIL_STROKES,
  buildGliderStrokeClouds,
} from '../src/paint/actors/gliderStrokes.js'

function assertValidStrokeGeometry(geo, label, { requirePortalClip = null, maxAbsCoord = 100 } = {}) {
  assert.ok(geo.instanceCount > 0, `${label}: instanceCount must be > 0`)
  const pos = geo.attributes.aPosPart
  const dir = geo.attributes.aDirLen
  const norm = geo.attributes.aNormWid
  const col = geo.attributes.aColEmit
  const style = geo.attributes.aStyle
  const reveal = geo.attributes.aReveal
  const shape = geo.attributes.aShape
  assert.ok(pos && dir && norm && col && style && reveal && shape, `${label}: missing instanced attributes`)

  const brushes = new Set()
  const bodies = new Set()
  const motions = new Set()
  const passes = new Set()
  const partIds = new Set()
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity

  for (let i = 0; i < geo.instanceCount; i++) {
    const px = pos.getX(i)
    const py = pos.getY(i)
    const pz = pos.getZ(i)
    const partId = pos.getW(i)
    assert.ok(
      Number.isFinite(px) && Number.isFinite(py) && Number.isFinite(pz),
      `${label}[${i}]: position must be finite`
    )
    assert.ok(
      Math.abs(px) <= maxAbsCoord && Math.abs(py) <= maxAbsCoord && Math.abs(pz) <= maxAbsCoord,
      `${label}[${i}]: position (${px}, ${py}, ${pz}) exceeds bound ${maxAbsCoord}`
    )
    if (px < minX) minX = px
    if (px > maxX) maxX = px
    if (py < minY) minY = py
    if (py > maxY) maxY = py
    if (pz < minZ) minZ = pz
    if (pz > maxZ) maxZ = pz
    partIds.add(partId)

    const dLen = Math.hypot(dir.getX(i), dir.getY(i), dir.getZ(i))
    const nLen = Math.hypot(norm.getX(i), norm.getY(i), norm.getZ(i))
    assert.ok(Math.abs(dLen - 1.0) < 1e-3, `${label}[${i}]: dir must be normalized (got ${dLen})`)
    assert.ok(Math.abs(nLen - 1.0) < 1e-3, `${label}[${i}]: normal must be normalized (got ${nLen})`)

    const len = dir.getW(i)
    const wid = norm.getW(i)
    assert.ok(len > 0 && Number.isFinite(len), `${label}[${i}]: len must be positive`)
    assert.ok(wid > 0 && Number.isFinite(wid), `${label}[${i}]: wid must be positive`)

    const brushIdx = style.getY(i)
    assert.ok(brushIdx >= 0 && brushIdx <= 15, `${label}[${i}]: brushIdx out of range (${brushIdx})`)
    brushes.add(brushIdx)

    const flags = unpackStrokeFlags(style.getW(i))
    bodies.add(flags.body)
    motions.add(flags.motion)
    if (requirePortalClip !== null) {
      assert.equal(
        flags.portalClip,
        requirePortalClip,
        `${label}[${i}]: expected portalClip=${requirePortalClip}`
      )
    }

    const delay = reveal.getX(i)
    assert.ok(delay >= 0 && delay <= 1.0, `${label}[${i}]: reveal delay out of [0,1] (${delay})`)
    passes.add(reveal.getW(i))
  }

  return {
    brushes,
    bodies,
    motions,
    passes,
    partIds,
    bounds: { minX, maxX, minY, maxY, minZ, maxZ },
  }
}

test('Python & AI Stroke Cloud builds terrace, concentric ripple pool, pedestals, steles, and portal clip', () => {
  const resA = buildPythonAiStrokeClouds({ seed: 6301, portalClip: true })
  const resB = buildPythonAiStrokeClouds({ seed: 6301, portalClip: true })

  assert.deepEqual(resA.counts, resB.counts, 'Python & AI stroke generation must be deterministic')
  assert.equal(PYTHON_AI_PEDESTALS.length, 6)
  assert.equal(PYTHON_AI_STELES.length, 3)
  assert.ok(resA.counts.solid > 1800, `expected rich solid stone/pedestal strokes (got ${resA.counts.solid})`)
  assert.ok(resA.counts.water > 220, `expected concentric pool strokes (got ${resA.counts.water})`)
  assert.ok(resA.counts.glint > 180, `expected water reflection & stele glints (got ${resA.counts.glint})`)
  assert.ok(resA.counts.reactWave >= 32, 'expected expanding Q&A reaction ripple strokes')

  const solidStats = assertValidStrokeGeometry(resA.solidGeo, 'pythonAi.solid', {
    requirePortalClip: true,
    maxAbsCoord: PYTHON_AI_ISLAND_RADIUS * 1.45,
  })
  assert.ok(solidStats.passes.has(0) && solidStats.passes.has(1) && solidStats.passes.has(2), 'terrace should include under/main/top passes')
  assert.ok(solidStats.bodies.has(STROKE_BODY.GOLD_LEAF), 'stele inlays should carry Gold Leaf highlight strokes')
  assert.ok(solidStats.bounds.maxY > 5.0, 'tall sanctuary steles should rise above y=5')
  assert.ok(solidStats.bounds.minY < -3.5, 'underside cliffs should extend below y=-3.5')

  const waterStats = assertValidStrokeGeometry(resA.waterGeo, 'pythonAi.water', {
    requirePortalClip: true,
    maxAbsCoord: PYTHON_AI_POOL_RADIUS + 0.5,
  })
  assert.ok(waterStats.bodies.has(STROKE_BODY.WATER), 'pool surface must tag STROKE_BODY.WATER')
  assert.ok(waterStats.motions.has(STROKE_MOTION.SWIRL), 'pool surface should carry swirl motion')

  const glintStats = assertValidStrokeGeometry(resA.glintGeo, 'pythonAi.glint', {
    requirePortalClip: true,
    maxAbsCoord: PYTHON_AI_ISLAND_RADIUS,
  })
  assert.ok(glintStats.bodies.has(STROKE_BODY.WATER), 'pool glints must tag STROKE_BODY.WATER')

  assertValidStrokeGeometry(resA.reactWaveGeo, 'pythonAi.reactWave', {
    requirePortalClip: true,
    maxAbsCoord: 2.0,
  })

  for (const r of [resA, resB]) {
    r.solidGeo.dispose()
    r.waterGeo.dispose()
    r.glintGeo.dispose()
    r.reactWaveGeo.dispose()
  }
})

test('Data Science Stroke Cloud builds asymmetric massif, dual-weight contours, conifers, outcrops, and 16 wind ribbons', () => {
  assert.equal(MINOR_CONTOUR_INTERVAL, 0.52)
  assert.equal(MAJOR_CONTOUR_INTERVAL, 2.08)

  // Verify asymmetric alpine wildfire heightfield silhouette: West summit > East shoulder > valley saddle
  const westPeak = sampleSmoothWildfireMacro(-4.5, -2.3)
  const eastPeak = sampleSmoothWildfireMacro(7.0, -1.5)
  const saddle = sampleSmoothWildfireMacro(1.6, -0.5)
  assert.ok(westPeak > 5.5, `West summit should tower above 5.5u (got ${westPeak})`)
  assert.ok(eastPeak > 3.2 && eastPeak < westPeak - 1.2, `East shoulder should be asymmetrically lower than West summit (${eastPeak} vs ${westPeak})`)
  assert.ok(saddle < eastPeak - 1.2, `Glacial valley saddle should dip below East shoulder (${saddle} vs ${eastPeak})`)
  assert.ok(sampleWildfireTerrain(-4.5, -2.3) > 4.5, 'Eroded massif summit must remain elevated')

  const curves = buildWildfireWindCurves()
  assert.equal(curves.length, 16, 'must generate all 16 terrain-deflected aerodynamic wind curves')

  const ds = buildDataScienceStrokeClouds({ seed: 9101, portalClip: true })
  assert.ok(ds.counts.minorContours > 120, `expected fine minor contours (got ${ds.counts.minorContours})`)
  assert.ok(ds.counts.majorContours > 60, `expected bold major index contours (got ${ds.counts.majorContours})`)
  assert.ok(ds.counts.conifers >= 100, `expected nocturnal alpine conifer grove (got ${ds.counts.conifers})`)
  assert.ok(ds.counts.shrubs >= 35, `expected compact woodland shrubs (got ${ds.counts.shrubs})`)
  assert.ok(ds.counts.outcrops >= 50, `expected mossy outcrops/talus (got ${ds.counts.outcrops})`)
  assert.equal(ds.counts.windCurveCount, 16)
  assert.equal(ds.counts.packets, 96)

  const terrainStats = assertValidStrokeGeometry(ds.terrainGeo, 'dataScience.terrain', {
    requirePortalClip: true,
    maxAbsCoord: WILDFIRE_ISLAND_R * 1.45,
  })
  assert.ok(terrainStats.brushes.has(BRUSH_INDEX.knife), 'alpine rock massif should use knife strokes')
  assert.ok(terrainStats.brushes.has(BRUSH_INDEX.liner), 'topographic contours must use liner strokes')
  assert.ok(terrainStats.passes.has(0) && terrainStats.passes.has(1), 'massif should layer under + main passes')

  const foliageStats = assertValidStrokeGeometry(ds.foliageGeo, 'dataScience.foliage', {
    requirePortalClip: true,
    maxAbsCoord: WILDFIRE_ISLAND_R * 1.35,
  })
  assert.ok(foliageStats.bodies.has(STROKE_BODY.FOLIAGE), 'conifers/shrubs/grass must tag STROKE_BODY.FOLIAGE')
  assert.ok(foliageStats.motions.has(STROKE_MOTION.WIND), 'foliage must sway with STROKE_MOTION.WIND')
  assert.ok(foliageStats.brushes.has(BRUSH_INDEX.blade) && foliageStats.brushes.has(BRUSH_INDEX.fan))

  assertValidStrokeGeometry(ds.windGeo, 'dataScience.wind', {
    requirePortalClip: true,
    maxAbsCoord: WILDFIRE_ISLAND_R * 1.35,
  })
  assertValidStrokeGeometry(ds.packetGeo, 'dataScience.packets', {
    requirePortalClip: true,
    maxAbsCoord: WILDFIRE_ISLAND_R * 1.35,
  })

  ds.terrainGeo.dispose()
  ds.foliageGeo.dispose()
  ds.windGeo.dispose()
  ds.packetGeo.dispose()
})

test('Companion Robot Stroke Cloud sculpts articulated head, torso, arms, and painted ripple rings with fine brushes', () => {
  const bot = buildCompanionRobotStrokeClouds({ seed: 7301, portalClip: true })

  assert.equal(bot.hoverWaveGeos.length, 3, 'Companion Robot must have 3 stacked painted hover ripple rings')
  assert.ok(bot.counts.head > 750, `expected richly sculpted fine-brush head (got ${bot.counts.head})`)
  assert.ok(bot.counts.torso > 500, `expected richly sculpted torso + collar (got ${bot.counts.torso})`)
  assert.ok(bot.counts.leftArm > 140 && bot.counts.rightArm > 140, 'both paddle arms must be sculpted')
  assert.ok(bot.counts.hoverWaves >= 100 && bot.counts.reactWave >= 40)

  const headStats = assertValidStrokeGeometry(bot.headSolidGeo, 'robot.headSolid', {
    requirePortalClip: true,
    maxAbsCoord: 2.4,
  })
  assert.ok(headStats.partIds.has(ROBOT_PART_IDS.HEAD))
  assert.ok(
    headStats.brushes.has(BRUSH_INDEX.flat) &&
      headStats.brushes.has(BRUSH_INDEX.liner) &&
      headStats.brushes.has(BRUSH_INDEX.dab),
    'head must combine flat, liner, and dab sculptural strokes'
  )
  assert.ok(headStats.passes.has(0) && headStats.passes.has(1), 'head must layer strokes over an underpainted core')

  const headGlowStats = assertValidStrokeGeometry(bot.headGlowGeo, 'robot.headGlow', {
    requirePortalClip: true,
    maxAbsCoord: 2.2,
  })
  assert.ok(headGlowStats.brushes.has(BRUSH_INDEX.liner) && headGlowStats.brushes.has(BRUSH_INDEX.dot))

  const torsoStats = assertValidStrokeGeometry(bot.torsoSolidGeo, 'robot.torsoSolid', {
    requirePortalClip: true,
    maxAbsCoord: 2.2,
  })
  assert.ok(torsoStats.partIds.has(ROBOT_PART_IDS.TORSO))

  const leftStats = assertValidStrokeGeometry(bot.leftArmGeo, 'robot.leftArm', {
    requirePortalClip: true,
    maxAbsCoord: 1.6,
  })
  const rightStats = assertValidStrokeGeometry(bot.rightArmGeo, 'robot.rightArm', {
    requirePortalClip: true,
    maxAbsCoord: 1.6,
  })
  assert.ok(leftStats.partIds.has(ROBOT_PART_IDS.LEFT_ARM))
  assert.ok(rightStats.partIds.has(ROBOT_PART_IDS.RIGHT_ARM))

  for (let i = 0; i < bot.hoverWaveGeos.length; i++) {
    const wStats = assertValidStrokeGeometry(bot.hoverWaveGeos[i], `robot.hoverWave[${i}]`, {
      requirePortalClip: true,
      maxAbsCoord: 1.5,
    })
    assert.ok(wStats.partIds.has(ROBOT_PART_IDS.HOVER_WAVE))
    assert.ok(wStats.bodies.has(STROKE_BODY.WATER))
  }

  const rwStats = assertValidStrokeGeometry(bot.reactWaveGeo, 'robot.reactWave', {
    requirePortalClip: true,
    maxAbsCoord: 1.5,
  })
  assert.ok(rwStats.partIds.has(ROBOT_PART_IDS.REACT_WAVE))

  bot.headSolidGeo.dispose()
  bot.headGlowGeo.dispose()
  bot.torsoSolidGeo.dispose()
  bot.torsoGlowGeo.dispose()
  bot.leftArmGeo.dispose()
  bot.rightArmGeo.dispose()
  bot.hoverWaveGeos.forEach((g) => g.dispose())
  bot.reactWaveGeo.dispose()
})

test('Glider Stroke Cloud sculpts fine-brush hull, portal streams, dynamic trails, motes, and harmonic pulse', () => {
  const glider = buildGliderStrokeClouds({ seed: 8401 })

  assert.equal(
    glider.counts.trails,
    GLIDER_CENTER_TRAIL_STROKES + GLIDER_TIP_TRAIL_STROKES * 2,
    'dynamic trail buffer must allocate center + left/right wingtip brushstrokes'
  )
  assert.equal(glider.counts.motes, GLIDER_MOTE_COUNT)
  assert.equal(glider.moteSpecs.length, GLIDER_MOTE_COUNT)
  assert.ok(glider.counts.hullSolid > 1500, `expected fine-brush sculpted Glider hull (got ${glider.counts.hullSolid})`)
  assert.ok(glider.counts.portalStreams >= 240, 'expected 6 sinuous Entry Portal crossing slipstreams')
  assert.ok(glider.counts.pulse >= 180, 'expected primary + echo + komorebi harmonic pulse rings')

  const hullStats = assertValidStrokeGeometry(glider.hullSolidGeo, 'glider.hullSolid', {
    maxAbsCoord: 3.2,
  })
  assert.ok(hullStats.partIds.has(GLIDER_PART_IDS.FUSELAGE))
  assert.ok(hullStats.partIds.has(GLIDER_PART_IDS.WING_RIGHT))
  assert.ok(hullStats.partIds.has(GLIDER_PART_IDS.WING_LEFT))
  assert.ok(hullStats.partIds.has(GLIDER_PART_IDS.CANOPY))
  assert.ok(hullStats.partIds.has(GLIDER_PART_IDS.DORSAL_FIN))
  assert.ok(hullStats.partIds.has(GLIDER_PART_IDS.SEAM))
  assert.ok(hullStats.passes.has(0) && hullStats.passes.has(1), 'Glider hull must layer over underpainted core')
  assert.ok(hullStats.bounds.minX < -2.3 && hullStats.bounds.maxX > 2.3, 'crescent gull-wings must span +-2.5u')
  assert.ok(hullStats.bounds.minZ < -2.1 && hullStats.bounds.maxZ > 1.5, 'fuselage must span nose -2.35 to tail +1.68')

  const glowStats = assertValidStrokeGeometry(glider.hullGlowGeo, 'glider.hullGlow', {
    maxAbsCoord: 3.0,
  })
  assert.ok(glowStats.partIds.has(GLIDER_PART_IDS.DIFFUSER))

  const streamStats = assertValidStrokeGeometry(glider.portalStreamsGeo, 'glider.portalStreams', {
    maxAbsCoord: 12.0,
  })
  assert.ok(streamStats.partIds.has(GLIDER_PART_IDS.PORTAL_STREAM))
  assert.ok(streamStats.motions.has(STROKE_MOTION.PULSE))

  assertValidStrokeGeometry(glider.trailsGeo, 'glider.trails', { maxAbsCoord: 2.0 })
  assertValidStrokeGeometry(glider.motesGeo, 'glider.motes', { maxAbsCoord: 30.0 })
  assertValidStrokeGeometry(glider.pulsePrimaryGeo, 'glider.pulsePrimary', { maxAbsCoord: 1.5 })
  assertValidStrokeGeometry(glider.pulseEchoGeo, 'glider.pulseEcho', { maxAbsCoord: 1.5 })
  assertValidStrokeGeometry(glider.pulseMotesGeo, 'glider.pulseMotes', { maxAbsCoord: 1.5 })

  glider.hullSolidGeo.dispose()
  glider.hullGlowGeo.dispose()
  glider.portalStreamsGeo.dispose()
  glider.trailsGeo.dispose()
  glider.motesGeo.dispose()
  glider.pulsePrimaryGeo.dispose()
  glider.pulseEchoGeo.dispose()
  glider.pulseMotesGeo.dispose()
})
