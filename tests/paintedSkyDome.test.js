import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

import {
  CELESTIAL_BODIES,
  PAINTED_SKY_DOME_RADIUS,
} from '../src/paint/sanctuaryFanMath.js'
import {
  INNER_SKY_BRUSHWORK_PALETTE,
  INNER_SKY_NEBULA_PALETTE,
  INNER_SKY_UNDERWEAVE_PALETTE,
  buildInnerPaintedSkyDomeData,
  computeSkyFlowTangent,
  computeSkyThresholdState,
  computeSrgbLuminance,
  evaluateSkyPortalFragmentGate,
  linearChannelToSrgb,
  measureSphericalCoverage,
} from '../src/paint/paintedSkyDomeBuilder.js'
import {
  StrokeBuilder,
  createStrokeCloudMaterial,
  syncStrokeMaterialUniforms,
  unpackStrokeFlags,
} from '../src/paint/strokeCloud.js'
import { scatterDomeStrokes } from '../src/paint/strokeScatter.js'
import {
  PAINT_STYLE_IDS,
  paintRuntimeRef,
  paintStyleActions,
  stepPaintRuntime,
} from '../src/paint/paintStyleStore.js'

const ROOT = process.cwd()

test('inner Painted Sky Dome packs ~7,000–9,000 fine 1°–2° directional strokes (3x–4x smaller than exterior sparse sky)', () => {
  // Measure exterior sparse sky angular length at PAINTED_SKY_DOME_RADIUS (720)
  const extBuilder = new StrokeBuilder(2000)
  scatterDomeStrokes(extBuilder, {
    radius: PAINTED_SKY_DOME_RADIUS,
    skyCount: 1550,
    nebulaCount: 0,
    starCount: 0,
    haloStarCount: 0,
    seed: 5051,
  })
  const extArrays = extBuilder.toArrays()
  let extAngSum = 0
  for (let i = 0; i < extArrays.count; i++) {
    const o = i * 4
    const r = Math.hypot(extArrays.aPosPart[o], extArrays.aPosPart[o + 1], extArrays.aPosPart[o + 2])
    const len = extArrays.aDirLen[o + 3]
    extAngSum += (len / r) * (180 / Math.PI)
  }
  const extMeanAngDeg = extAngSum / extArrays.count

  const inner = buildInnerPaintedSkyDomeData({ radius: PAINTED_SKY_DOME_RADIUS })
  const { metrics } = inner

  assert.ok(
    metrics.fineStrokeCount >= 7000 && metrics.fineStrokeCount <= 9000,
    `Expected fineStrokeCount in [7000, 9000], got ${metrics.fineStrokeCount}`
  )
  assert.ok(
    metrics.fineAngularLengthDeg.min >= 1.0 && metrics.fineAngularLengthDeg.max <= 2.0,
    `Expected fine angular length within 1°–2°, got [${metrics.fineAngularLengthDeg.min.toFixed(2)}°, ${metrics.fineAngularLengthDeg.max.toFixed(2)}°]`
  )

  const scaleRatio = extMeanAngDeg / metrics.fineAngularLengthDeg.mean
  assert.ok(
    scaleRatio >= 2.9 && scaleRatio <= 4.2,
    `Expected inner fine strokes to be ~3x–4x smaller than exterior (${extMeanAngDeg.toFixed(2)}° vs ${metrics.fineAngularLengthDeg.mean.toFixed(2)}° -> ${scaleRatio.toFixed(2)}x)`
  )

  // Verify geometry builds cleanly with finite bounding sphere and dome flags set
  const solidGeo = inner.solidBuilder.buildGeometry()
  const glowGeo = inner.additiveBuilder.buildGeometry()
  assert.equal(solidGeo.instanceCount, metrics.totalSolidStrokes)
  assert.equal(glowGeo.instanceCount, metrics.totalGlowStrokes)
  assert.ok(Number.isFinite(solidGeo.boundingSphere.radius) && solidGeo.boundingSphere.radius > PAINTED_SKY_DOME_RADIUS)

  const solidArrays = inner.solidBuilder.toArrays()
  for (let i = 0; i < Math.min(200, solidArrays.count); i++) {
    const flags = unpackStrokeFlags(solidArrays.aStyle[i * 4 + 3])
    assert.equal(flags.dome, true, 'All inner sky strokes must set dome=true')
    assert.equal(flags.unlit, true, 'All inner sky strokes must set unlit=true')
    assert.equal(flags.nofog, true, 'All inner sky strokes must set nofog=true')
  }

  solidGeo.dispose()
  glowGeo.dispose()
})

test('inner Painted Sky Dome achieves 100% spherical coverage across all 4π steradians including +Z behind portal', () => {
  const inner = buildInnerPaintedSkyDomeData({ radius: PAINTED_SKY_DOME_RADIUS })
  const arrays = inner.solidBuilder.toArrays()

  const coverage = measureSphericalCoverage(arrays, { sampleCount: 1400 })
  assert.equal(
    coverage.uncoveredDirections.length,
    0,
    `Expected 0 uncovered directions on the full sphere, found ${coverage.uncoveredDirections.length} / ${coverage.totalSamples} (coverage ${(coverage.coverageRatio * 100).toFixed(2)}%)`
  )
  assert.equal(coverage.coverageRatio, 1.0)
})

test('inner Painted Sky Dome flow currents are tangent, low-turbulence, and swirl gently around both Celestial Bodies', () => {
  const norm = (v) => {
    const l = Math.hypot(v[0], v[1], v[2])
    return [v[0] / l, v[1] / l, v[2] / l]
  }
  const ringedDir = norm(CELESTIAL_BODIES.originsRingedWorld.worldPosition)
  const giantDir = norm(CELESTIAL_BODIES.bandedGiant.worldPosition)

  // Check strict orthogonality & unit length across varied directions
  const probes = [
    [0, 0, -1],
    [0, 0, 1],
    [1, 0, 0],
    [-1, 0, 0],
    norm([0, 0.99, -0.14]),
    norm([0, -0.99, 0.14]),
    norm([ringedDir[0] + 0.12, ringedDir[1] + 0.04, ringedDir[2]]),
    norm([giantDir[0] - 0.12, giantDir[1] - 0.04, giantDir[2]]),
  ]

  for (const dir of probes) {
    const t = computeSkyFlowTangent(dir, ringedDir, giantDir)
    const len = Math.hypot(t[0], t[1], t[2])
    const dot = t[0] * dir[0] + t[1] * dir[1] + t[2] * dir[2]
    assert.ok(Math.abs(len - 1) < 1e-5, `Flow tangent must be unit length, got ${len}`)
    assert.ok(Math.abs(dot) < 1e-5, `Flow tangent must be orthogonal to sphere normal, dot=${dot}`)
  }

  // Verify low turbulence (adjacent horizon points align smoothly, dot > 0.95)
  const pA = norm([0.1, 0.05, -0.99])
  const pB = norm([0.13, 0.05, -0.99])
  const tA = computeSkyFlowTangent(pA, ringedDir, giantDir)
  const tB = computeSkyFlowTangent(pB, ringedDir, giantDir)
  const alignment = tA[0] * tB[0] + tA[1] * tB[1] + tA[2] * tB[2]
  assert.ok(alignment > 0.95, `Expected coherent low-turbulence horizon flow (dot > 0.95), got ${alignment}`)

  // Verify opposite swirl circulation near Ringed World vs Banded Giant
  const nearRinged = norm([ringedDir[0] + 0.1, ringedDir[1], ringedDir[2]])
  const tRinged = computeSkyFlowTangent(nearRinged, ringedDir, giantDir)
  const expectedRingedSwirl = norm([
    ringedDir[1] * nearRinged[2] - ringedDir[2] * nearRinged[1],
    ringedDir[2] * nearRinged[0] - ringedDir[0] * nearRinged[2],
    ringedDir[0] * nearRinged[1] - ringedDir[1] * nearRinged[0],
  ])
  const ringedDot =
    tRinged[0] * expectedRingedSwirl[0] +
    tRinged[1] * expectedRingedSwirl[1] +
    tRinged[2] * expectedRingedSwirl[2]
  assert.ok(ringedDot > 0.6, `Expected flow near Ringed World to swirl around it, dot=${ringedDot}`)
})

test('inner Painted Sky Dome pigments stay within rich nocturnal mid-dark luminance bounds (~12%–32%)', () => {
  const allPalettes = [
    ...INNER_SKY_UNDERWEAVE_PALETTE,
    ...INNER_SKY_BRUSHWORK_PALETTE,
    ...INNER_SKY_NEBULA_PALETTE,
  ]

  for (const hex of allPalettes) {
    const luma = computeSrgbLuminance(hex)
    assert.ok(
      luma >= 0.12 && luma <= 0.32,
      `Expected pigment ${hex} sRGB luminance in [0.12, 0.32], got ${(luma * 100).toFixed(1)}%`
    )
  }

  // Also verify actual packed linear RGB values in the inner dome buffer map back to 12%–32% sRGB luminance
  // and retain chromatic richness (not flat greyscale charcoal)
  const inner = buildInnerPaintedSkyDomeData({ radius: PAINTED_SKY_DOME_RADIUS })
  const arrays = inner.solidBuilder.toArrays()
  let chromaSum = 0
  for (let i = 0; i < arrays.count; i++) {
    const o = i * 4
    const sr = linearChannelToSrgb(arrays.aColEmit[o])
    const sg = linearChannelToSrgb(arrays.aColEmit[o + 1])
    const sb = linearChannelToSrgb(arrays.aColEmit[o + 2])
    const luma = computeSrgbLuminance([sr, sg, sb])
    assert.ok(
      luma >= 0.12 && luma <= 0.32,
      `Packed inner sky stroke #${i} luminance ${(luma * 100).toFixed(1)}% outside [12%, 32%]`
    )
    chromaSum += Math.max(sr, sg, sb) - Math.min(sr, sg, sb)
  }
  const meanChroma = chromaSum / arrays.count
  assert.ok(
    meanChroma >= 0.16,
    `Expected rich nocturnal chromaticity (mean chroma >= 0.16), got ${meanChroma.toFixed(3)}`
  )
})

test('dual-threshold portal-aperture gating clips inner sky to iris pre-portal, masks exterior inside iris, and reveals full 360° post-portal', () => {
  // 1. Pre-portal sealed (Entry Corridor, aperture = 0)
  const sealed = computeSkyThresholdState(36, 0)
  assert.equal(sealed.exteriorVisible, true)
  assert.equal(sealed.exteriorOpacity, 1.0)
  assert.equal(sealed.innerVisible, false)
  assert.equal(sealed.innerOpacity, 0.0)
  assert.equal(
    evaluateSkyPortalFragmentGate({
      skyPortalMode: 2,
      portalCamZ: 36,
      portalApertureRadius: 0,
      cameraXY: [0, 0],
      worldPos: [0, 0, -720],
    }),
    false,
    'Sealed portal must discard inner sky even dead-center'
  )
  assert.equal(
    evaluateSkyPortalFragmentGate({
      skyPortalMode: 1,
      portalCamZ: 36,
      portalApertureRadius: 0,
      cameraXY: [0, 0],
      worldPos: [0, 0, -720],
    }),
    true,
    'Sealed portal must keep exterior sky dead-center'
  )

  // 2. Pre-portal open (Entry Corridor camZ = 36, apertureR = 12)
  const openPre = computeSkyThresholdState(36, 12)
  assert.equal(openPre.exteriorVisible, true)
  assert.equal(openPre.innerVisible, true)
  assert.equal(openPre.innerClipped, true)
  assert.equal(openPre.exteriorMaskedInIris, true)

  // Fragment along ray hitting z=0 at (0, 0) -> strictly inside iris (r=0 <= 12)
  assert.equal(
    evaluateSkyPortalFragmentGate({
      skyPortalMode: 1,
      portalCamZ: 36,
      portalApertureRadius: 12,
      cameraXY: [0, 0],
      worldPos: [0, 0, -720],
    }),
    false,
    'Exterior sky must discard inside open portal iris so skies never muddy together'
  )
  assert.equal(
    evaluateSkyPortalFragmentGate({
      skyPortalMode: 2,
      portalCamZ: 36,
      portalApertureRadius: 12,
      cameraXY: [0, 0],
      worldPos: [0, 0, -720],
    }),
    true,
    'Inner dense sky must render inside open portal iris'
  )

  // Fragment along ray hitting z=0 at x=25 -> strictly outside iris (r=25 > 12)
  // From cam=(0,0,36) to world=(525, 0, -720): tPlane = 36 / 756 = 1/21 -> hitX = 25
  assert.equal(
    evaluateSkyPortalFragmentGate({
      skyPortalMode: 1,
      portalCamZ: 36,
      portalApertureRadius: 12,
      cameraXY: [0, 0],
      worldPos: [525, 0, -720],
    }),
    true,
    'Exterior sky must render outside the open portal iris'
  )
  assert.equal(
    evaluateSkyPortalFragmentGate({
      skyPortalMode: 2,
      portalCamZ: 36,
      portalApertureRadius: 12,
      cameraXY: [0, 0],
      worldPos: [525, 0, -720],
    }),
    false,
    'Inner dense sky must discard outside the open portal iris (zero leakage)'
  )

  // Fragment behind the camera on +Z (worldPos = [0, 0, +720]) while in Entry Corridor
  assert.equal(
    evaluateSkyPortalFragmentGate({
      skyPortalMode: 2,
      portalCamZ: 36,
      portalApertureRadius: 12,
      cameraXY: [0, 0],
      worldPos: [0, 0, 720],
    }),
    false,
    'Inner dense sky must never leak behind the camera on +Z pre-portal'
  )

  // 3. Post-portal crossing (camZ <= 0.25)
  const midCross = computeSkyThresholdState(-0.75, 13.6)
  assert.equal(midCross.innerVisible, true)
  assert.equal(midCross.innerClipped, false)
  assert.ok(
    midCross.exteriorOpacity > 0 && midCross.exteriorOpacity < 1,
    `Exterior sky should smoothly fade across crossing threshold, got ${midCross.exteriorOpacity}`
  )

  const deepInside = computeSkyThresholdState(-20, 13.6)
  assert.equal(deepInside.innerVisible, true)
  assert.equal(deepInside.innerOpacity, 1.0)
  assert.equal(deepInside.exteriorVisible, false)
  assert.equal(deepInside.exteriorOpacity, 0.0)

  // Looking backward toward +Z from inside the inner universe shows unclipped inner sky
  for (const worldPos of [
    [0, 0, 720],
    [0, 0, -720],
    [720, 0, 0],
    [-720, 0, 0],
    [0, 720, 0],
    [0, -720, 0],
  ]) {
    assert.equal(
      evaluateSkyPortalFragmentGate({
        skyPortalMode: 2,
        portalCamZ: -20,
        portalApertureRadius: 13.6,
        cameraXY: [0, 0],
        worldPos,
      }),
      true,
      `Post-portal inner sky must be unclipped in full 360° including ${JSON.stringify(worldPos)}`
    )
  }
})

test('strokeCloud material uniforms, GLSL wiring, 5 Paint Styles sync, and PaintedSkyAndPortal dispose lifecycle are intact', () => {
  const innerMat = createStrokeCloudMaterial({
    mode: 'opaque',
    awaken: 1.0,
    depthWrite: false,
    skyPortalMode: 2.0,
    skyPaletteTint: 0.24,
  })
  assert.equal(innerMat.uniforms.uSkyPortalMode.value, 2.0)
  assert.equal(innerMat.uniforms.uSkyPaletteTint.value, 0.24)
  assert.match(innerMat.vertexShader, /uniform float uSkyPaletteTint;/)
  assert.match(innerMat.fragmentShader, /uniform float uSkyPortalMode;/)
  assert.match(innerMat.fragmentShader, /if \(portalClip && uPortalClipActive > 0\.5/)

  // Sync cleanly across all 5 Paint Styles
  for (const styleId of PAINT_STYLE_IDS) {
    paintStyleActions.setPaintStyle(styleId)
    stepPaintRuntime(0.016, [0, 4, -56], [], 'origins', true)
    syncStrokeMaterialUniforms(innerMat, {
      opacity: 1.0,
      skyPortalMode: 2.0,
      skyPaletteTint: 0.24,
      portalCamZ: -56,
      portalApertureRadius: 13.6,
    })
    assert.equal(innerMat.uniforms.uPortalCamZ.value, -56)
    assert.equal(innerMat.uniforms.uPortalApertureRadius.value, 13.6)
    assert.equal(innerMat.uniforms.uSkyPortalMode.value, 2.0)
    assert.equal(innerMat.uniforms.uSkyPaletteTint.value, 0.24)
    assert.equal(innerMat.uniforms.uWash.value, paintRuntimeRef.strokeUniforms.uWash)
  }
  paintStyleActions.setPaintStyle('impasto')
  innerMat.dispose()

  // Verify PaintedSkyAndPortal.jsx disposes all exterior + inner sky geometries and materials
  const skySrc = fs.readFileSync(path.join(ROOT, 'src/paint/PaintedSkyAndPortal.jsx'), 'utf8')
  for (const disposal of [
    'skyAssets.domeGeo.dispose()',
    'skyAssets.glowGeo.dispose()',
    'skyAssets.corridorGeo.dispose()',
    'skyAssets.innerDomeGeo.dispose()',
    'skyAssets.innerGlowGeo.dispose()',
    'skyAssets.domeMat.dispose()',
    'skyAssets.glowMat.dispose()',
    'skyAssets.corridorMat.dispose()',
    'skyAssets.innerDomeMat.dispose()',
    'skyAssets.innerGlowMat.dispose()',
  ]) {
    assert.ok(skySrc.includes(disposal), `Missing GPU disposal in PaintedSkyAndPortal.jsx: ${disposal}`)
  }
})

test('Stroke Cloud pointer uniforms expose safe zero defaults, preserve dual-target MRT gAux, and sync cleanly across all 5 Paint Styles', () => {
  // 1. Safe zero defaults on non-sky Stroke Cloud materials (zero unintended drift on Sanctuaries & cushions)
  const defaultMat = createStrokeCloudMaterial({ mode: 'opaque' })
  assert.ok(defaultMat.uniforms.uPointerNdc?.value?.isVector2, 'uPointerNdc must be a THREE.Vector2')
  assert.ok(defaultMat.uniforms.uPointerVel?.value?.isVector2, 'uPointerVel must be a THREE.Vector2')
  assert.equal(defaultMat.uniforms.uPointerNdc.value.x, 0)
  assert.equal(defaultMat.uniforms.uPointerNdc.value.y, 0)
  assert.equal(defaultMat.uniforms.uPointerVel.value.x, 0)
  assert.equal(defaultMat.uniforms.uPointerVel.value.y, 0)
  assert.equal(defaultMat.uniforms.uPointerInfluence.value, 0)

  // Calling syncStrokeMaterialUniforms without pointer overrides keeps uPointerInfluence strictly at 0
  syncStrokeMaterialUniforms(defaultMat, { opacity: 0.9 })
  assert.equal(defaultMat.uniforms.uPointerInfluence.value, 0)
  assert.equal(defaultMat.uniforms.uPointerNdc.value.x, 0)
  assert.equal(defaultMat.uniforms.uPointerVel.value.y, 0)

  // 2. Public GLSL uniform & WebGL2 dual-target MRT output contract (ADR 0001)
  const vert = defaultMat.vertexShader
  const frag = defaultMat.fragmentShader
  assert.match(vert, /uniform vec2 uPointerNdc;/)
  assert.match(vert, /uniform vec2 uPointerVel;/)
  assert.match(vert, /uniform float uPointerInfluence;/)

  assert.match(frag, /uniform vec2 uPointerNdc;/)
  assert.match(frag, /uniform vec2 uPointerVel;/)
  assert.match(frag, /uniform float uPointerInfluence;/)
  assert.match(frag, /layout\s*\(\s*location\s*=\s*0\s*\)\s*out\s+(?:highp\s+)?vec4\s+gColor\s*;/)
  assert.match(frag, /layout\s*\(\s*location\s*=\s*1\s*\)\s*out\s+highp\s+vec4\s+gAux\s*;/)

  // 3. Pointer uniform sync works cleanly across all 5 Paint Styles with object, Vector2, and array inputs
  const skyMat = createStrokeCloudMaterial({
    mode: 'opaque',
    awaken: 1.0,
    depthWrite: false,
    skyPortalMode: 2.0,
    skyPaletteTint: 0.24,
  })
  for (const styleId of PAINT_STYLE_IDS) {
    paintStyleActions.setPaintStyle(styleId)
    stepPaintRuntime(0.016, [0, 4, -56], [], 'origins', true)
    syncStrokeMaterialUniforms(skyMat, {
      opacity: 1.0,
      skyPortalMode: 2.0,
      pointerNdc: { x: 0.45, y: -0.3 },
      pointerVel: [1.2, -0.8],
      pointerInfluence: 0.85,
    })
    assert.ok(Math.abs(skyMat.uniforms.uPointerNdc.value.x - 0.45) < 1e-6)
    assert.ok(Math.abs(skyMat.uniforms.uPointerNdc.value.y - -0.3) < 1e-6)
    assert.ok(Math.abs(skyMat.uniforms.uPointerVel.value.x - 1.2) < 1e-6)
    assert.ok(Math.abs(skyMat.uniforms.uPointerVel.value.y - -0.8) < 1e-6)
    assert.ok(Math.abs(skyMat.uniforms.uPointerInfluence.value - 0.85) < 1e-6)
  }

  // Clamping & safety zeroing on pointerInfluence (negative, >1, NaN, and explicit 0)
  syncStrokeMaterialUniforms(skyMat, { pointerInfluence: 2.5 })
  assert.equal(skyMat.uniforms.uPointerInfluence.value, 1)
  syncStrokeMaterialUniforms(skyMat, { pointerInfluence: -0.4 })
  assert.equal(skyMat.uniforms.uPointerInfluence.value, 0)
  syncStrokeMaterialUniforms(skyMat, { pointerInfluence: Number.NaN })
  assert.equal(skyMat.uniforms.uPointerInfluence.value, 0)
  syncStrokeMaterialUniforms(skyMat, {
    pointerNdc: [0, 0],
    pointerVel: [0, 0],
    pointerInfluence: 0,
  })
  assert.equal(skyMat.uniforms.uPointerInfluence.value, 0)
  assert.equal(skyMat.uniforms.uPointerNdc.value.x, 0)
  assert.equal(skyMat.uniforms.uPointerVel.value.x, 0)

  paintStyleActions.setPaintStyle('impasto')
  defaultMat.dispose()
  skyMat.dispose()
})
