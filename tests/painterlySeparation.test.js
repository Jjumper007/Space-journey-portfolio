import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import * as THREE from 'three'

import {
  createStrokeCloudMaterial,
  syncStrokeMaterialUniforms,
} from '../src/paint/strokeCloud.js'
import {
  createPassTextMaterial,
  patchMaterialForMRT,
} from '../src/paint/mrtMaterialPatch.js'
import {
  PAINT_STYLES,
  PAINT_STYLE_IDS,
  paintRuntimeRef,
  paintStyleActions,
  stepPaintRuntime,
} from '../src/paint/paintStyleStore.js'

const ROOT = process.cwd()

function readProjectFile(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8')
}

function extractGlslBlock(source, constName) {
  const re = new RegExp(`const\\s+${constName}\\s*=\\s*/\\*\\s*glsl\\s*\\*/\\s*\`([\\s\\S]*?)\``)
  const m = source.match(re)
  assert.ok(m, `Expected GLSL block ${constName} to exist`)
  return m[1]
}

// Reference model matching the exact GLSL monotonic depth encoding in strokeCloud.js & mrtMaterialPatch.js
function computeMonotonicLogDepth(dist, isDome = false) {
  if (isDome) return 1.0
  return Math.max(0.01, Math.min(0.92, Math.log2(1.0 + dist) / 11.0))
}

test('Zero Depth-of-Field or far-plane optical blur exists in PaintedCanvasComposer.jsx or PostFX.jsx', () => {
  const composerSrc = readProjectFile('src/paint/PaintedCanvasComposer.jsx')
  const postFxSrc = readProjectFile('src/scene/PostFX.jsx')
  const compositeFrag = extractGlslBlock(composerSrc, 'COMPOSITE_FRAG')

  const forbiddenOpticalBlurPatterns = [
    /DepthOfField/i,
    /\bbokeh\b/i,
    /\bcoc\b/i,
    /circleOfConfusion/i,
    /focusDistance/i,
    /farPlaneBlur/i,
    /uBlurAmount/i,
  ]

  for (const pat of forbiddenOpticalBlurPatterns) {
    assert.ok(!pat.test(composerSrc), `PaintedCanvasComposer.jsx must not match optical blur pattern ${pat}`)
    assert.ok(!pat.test(postFxSrc), `PostFX.jsx must not match optical blur pattern ${pat}`)
  }

  // Composite pass samples tColor at exact vUv (single sharp tap, zero multi-tap scene blur)
  const tColorSamples = compositeFrag.match(/texture\s*\(\s*tColor\s*,[^)]+\)/g) || []
  assert.equal(tColorSamples.length, 1, 'COMPOSITE_FRAG must sample tColor exactly once at crisp vUv')
  assert.ok(
    /texture\s*\(\s*tColor\s*,\s*vUv\s*\)/.test(tColorSamples[0]),
    'COMPOSITE_FRAG must sample tColor directly at vUv without spatial blur offsets'
  )

  // PostFX only mounts PaintedCanvasComposer without legacy @react-three/postprocessing DoF
  assert.ok(postFxSrc.includes('PaintedCanvasComposer'))
  assert.ok(!postFxSrc.includes('@react-three/postprocessing'))
})

test('Impasto relief attenuation (~0.08-0.10x) and specular gloss suppression separate Sky Dome from Sanctuaries', () => {
  const mat = createStrokeCloudMaterial({ mode: 'opaque' })
  const frag = mat.fragmentShader
  const composerSrc = readProjectFile('src/paint/PaintedCanvasComposer.jsx')
  const compositeFrag = extractGlslBlock(composerSrc, 'COMPOSITE_FRAG')

  // 1. StrokeCloud fragment attenuates gAux.r paintHeight on isDome to ~0.08-0.10x while keeping Sanctuaries at 1.0
  const heightMatch = frag.match(/paintHeight\s*\*=\s*isDome\s*\?\s*([0-9.]+)\s*:\s*1\.0/)
  assert.ok(heightMatch, 'strokeCloud.js must attenuate paintHeight on isDome')
  const domeHeightScale = Number(heightMatch[1])
  assert.ok(
    domeHeightScale >= 0.08 && domeHeightScale <= 0.10,
    `isDome paintHeight scale must be in [0.08, 0.10] (got ${domeHeightScale})`
  )

  // 2. StrokeCloud fragment attenuates bristle reliefScale on isDome to ~0.08-0.10x
  const reliefMatch = frag.match(/domeReliefMul\s*=\s*isDome\s*\?\s*([0-9.]+)\s*:\s*1\.0/)
  assert.ok(reliefMatch, 'strokeCloud.js must attenuate reliefScale via domeReliefMul on isDome')
  const domeReliefScale = Number(reliefMatch[1])
  assert.ok(
    domeReliefScale >= 0.08 && domeReliefScale <= 0.10,
    `isDome reliefScale multiplier must be in [0.08, 0.10] (got ${domeReliefScale})`
  )

  // 3. Per-stroke Blinn-Phong wet specular sheen is strictly guarded by if (!isDome)
  assert.ok(
    /if\s*\(\s*!isDome\s*\)\s*\{[\s\S]*?pow\s*\(\s*max\s*\(\s*dot\s*\(\s*perturbed\s*,\s*H\s*\)/.test(frag),
    'Per-stroke Blinn-Phong specular gloss must be strictly suppressed on isDome strokes'
  )

  // 4. Composite pass suppresses screen-space studio gloss when resolvedDepth >= 0.96 (sky dome / background)
  assert.ok(
    /worldGlossMask\s*=\s*1\.0\s*-\s*smoothstep\s*\(\s*0\.92\s*,\s*0\.96\s*,\s*resolvedDepth\s*\)/.test(compositeFrag),
    'PaintedCanvasComposer.jsx must suppress studio gloss for sky dome / background (resolvedDepth >= 0.96)'
  )
  assert.ok(
    /gloss\s*=[\s\S]*?\*\s*worldGlossMask/.test(compositeFrag),
    'Composite studio gloss must multiply by worldGlossMask'
  )

  // 5. Foreground Sanctuaries retain full crevice AO, impasto relief, two-tone split, and studio gloss
  assert.ok(frag.includes('uTwoTone'), 'Sanctuary strokes must retain two-tone pigment splits')
  assert.ok(compositeFrag.includes('uCreviceAO'), 'Composite pass must retain crevice ambient occlusion')
  assert.ok(compositeFrag.includes('uImpastoRelief'), 'Composite pass must retain impasto height-slope relief')

  mat.dispose()
})

test('Warm grazing backlight rim illumination lifts non-dome Sanctuary contours and is disabled on isDome', () => {
  const mat = createStrokeCloudMaterial({ mode: 'opaque' })
  const vert = mat.vertexShader
  const frag = mat.fragmentShader

  // Vertex rim explicitly disabled on isDome
  assert.ok(
    /float\s+rim\s*=\s*isDome\s*\?\s*0\.0\s*:/.test(vert),
    'Vertex grazing rim must be disabled on isDome'
  )

  // Fragment warm grazing backlight rim strictly guarded by !isDome && uIsAdditive < 0.5
  const rimBlockMatch = frag.match(
    /if\s*\(\s*!isDome\s*&&\s*uIsAdditive\s*<\s*0\.5\s*\)\s*\{([\s\S]*?)\}/
  )
  assert.ok(rimBlockMatch, 'Fragment shader must include a !isDome && uIsAdditive < 0.5 grazing rim block')
  const rimBlock = rimBlockMatch[1]

  assert.ok(rimBlock.includes('abs(dot(N, V))'), 'Grazing rim must compute view-normal grazing term abs(dot(N, V))')
  assert.ok(rimBlock.includes('1.0 - ndv'), 'Grazing rim must intensify toward silhouette edges (1.0 - ndv)')
  assert.ok(rimBlock.includes('uSunColor'), 'Grazing rim must blend with warm key/sun tint')
  assert.ok(rimBlock.includes('revealed'), 'Grazing rim must respect stroke Paint Front awakening')

  mat.dispose()
})

test('gAux.g stores true monotonic normalized log depth independent of vLine/uInkLine/pressure', () => {
  const mat = createStrokeCloudMaterial({ mode: 'opaque' })
  const vert = mat.vertexShader
  const frag = mat.fragmentShader

  // No vLine coupling in vertex or fragment shader
  assert.ok(!vert.includes('vLine'), 'Vertex shader must not emit vLine into depth')
  assert.ok(!frag.includes('vLine'), 'Fragment shader must not modulate gAux.g depth by vLine')

  // Exact monotonic logDepth formula in strokeCloud.js
  assert.ok(
    /float\s+logDepth\s*=\s*isDome\s*\?\s*1\.0\s*:\s*clamp\s*\(\s*log2\s*\(\s*1\.0\s*\+\s*vDist\s*\)\s*\/\s*11\.0\s*,\s*0\.01\s*,\s*0\.92\s*\)\s*;/.test(
      frag
    ),
    'strokeCloud.js must write pure monotonic normalized logDepth in [0.01, 0.92] for world strokes and 1.0 for isDome'
  )

  // Verify mrtMaterialPatch.js transitional meshes use identical monotonic depth while keeping pass typography at gAux.b = -1.0
  const transMat = new THREE.MeshStandardMaterial()
  patchMaterialForMRT(transMat, { mode: 'transitional', contour: 0.1 })
  const transShader = {
    fragmentShader: '#include <common>\nvoid main() {\n#include <dithering_fragment>\n}',
  }
  transMat.onBeforeCompile(transShader, null)
  assert.ok(
    transShader.fragmentShader.includes('clamp(log2(1.0 + _mrtDist) / 11.0, 0.01, 0.92)'),
    'mrtMaterialPatch.js transitional mode must write monotonic normalized log depth independent of contour scaling'
  )
  transMat.dispose()

  const passMat = createPassTextMaterial()
  const passShader = {
    fragmentShader: '#include <common>\nvoid main() {\n#include <dithering_fragment>\n}',
  }
  passMat.onBeforeCompile(passShader, null)
  assert.ok(
    passShader.fragmentShader.includes('gAux = vec4(0.0, 0.0, -1.0,'),
    'mrtMaterialPatch.js pass mode must preserve gAux.b = -1.0 for crisp typography'
  )
  passMat.dispose()

  // Mathematical verification across representative Sanctuary & Sky Dome distances
  const distances = [5, 15, 30, 80, 180, 350, 600]
  const depths = distances.map((d) => computeMonotonicLogDepth(d, false))
  for (let i = 0; i < depths.length; i++) {
    assert.ok(depths[i] >= 0.01 && depths[i] <= 0.92, `world depth ${depths[i]} must stay in [0.01, 0.92]`)
    if (i > 0) {
      assert.ok(depths[i] > depths[i - 1], 'world depth must be strictly monotonically increasing with distance')
    }
    // Every Sanctuary silhouette jump against Sky Dome (1.0) exceeds the 0.14 contour threshold
    assert.ok(
      1.0 - depths[i] > 0.14,
      `Sanctuary at distance ${distances[i]} (depth=${depths[i].toFixed(3)}) must have > 0.14 depth jump vs sky dome (1.0)`
    )
  }

  // Internal adjacent Sanctuary strokes (e.g. 80 vs 86 world units) stay far below the 0.14 contour threshold
  const internalJump = Math.abs(computeMonotonicLogDepth(86, false) - computeMonotonicLogDepth(80, false))
  assert.ok(internalJump < 0.02, `internal Sanctuary stroke depth diff (${internalJump.toFixed(4)}) must stay << 0.14`)

  // Sky dome dabs all have identical depth 1.0 -> zero internal jump
  assert.equal(computeMonotonicLogDepth(720, true), 1.0)
  assert.equal(computeMonotonicLogDepth(720, true) - computeMonotonicLogDepth(700, true), 0.0)

  mat.dispose()
})

test('Composite pass applies canvas-weave-modulated charcoal/umber contour strictly on large depth jumps (> 0.14) and excludes typography', () => {
  const composerSrc = readProjectFile('src/paint/PaintedCanvasComposer.jsx')
  const compositeFrag = extractGlslBlock(composerSrc, 'COMPOSITE_FRAG')

  // Uncovered background resolves to far sky depth 1.0
  assert.ok(
    /resolveAuxDepth[\s\S]*?auxSample\.a\s*<\s*0\.02\s*\?\s*1\.0\s*:\s*auxSample\.g/.test(compositeFrag),
    'Uncovered background (aux.a < 0.02) must resolve to depth 1.0 for reliable silhouette detection'
  )

  // Neighbor taps ignore pass-through crisp typography (s.b < -0.5) so text never causes charcoal halos
  assert.ok(
    /sampleNeighborContourDepth[\s\S]*?if\s*\(\s*s\.b\s*<\s*-0\.5\s*\)\s*return\s+fallbackDepth/.test(compositeFrag),
    'Neighbor depth sampler must exclude pass-through typography (gAux.b < -0.5)'
  )

  // Large depth jump threshold (> 0.14) instead of low-threshold internal Laplacian
  assert.ok(!compositeFrag.includes('smoothstep(0.014, 0.068, lap)'), 'Legacy noisy internal Laplacian must be removed')
  assert.ok(
    /silhouetteEdge\s*=\s*smoothstep\s*\(\s*0\.14\s*,\s*0\.24\s*,\s*maxDepthJump\s*\)/.test(compositeFrag),
    'Silhouette contour must trigger strictly on large depth jumps (> 0.14)'
  )

  // Noise-free silhouette contour (paperTex modulation strictly in Watercolour mode; zero white-noise grain)
  assert.ok(
    /edgeMod\s*=\s*mix\s*\([\s\S]*?paperTex[\s\S]*?uWarmPaper\s*\)/.test(compositeFrag),
    'Silhouette contour must stay noise-free and modulate paperTex strictly in Watercolour mode'
  )
  assert.ok(
    /ink\s*=\s*silhouetteEdge\s*\*\s*edgeMod\s*\*\s*contourStrength\s*\*\s*\(1\.0\s*-\s*passFlag\)/.test(compositeFrag),
    'Silhouette contour must exclude center pass-through typography via (1.0 - passFlag)'
  )
})

test('All 5 Paint Styles preserve valid uniforms and sculptural silhouette separation', () => {
  const mat = createStrokeCloudMaterial({ mode: 'opaque' })
  const originalStyle = paintStyleActions.setPaintStyle('impasto')
  void originalStyle

  assert.deepEqual(PAINT_STYLE_IDS, ['impasto', 'swirl', 'palette-knife', 'watercolour', 'gold-leaf'])

  for (const styleId of PAINT_STYLE_IDS) {
    paintStyleActions.setPaintStyle(styleId)
    stepPaintRuntime(0.016, [0, 0, -56], [{ id: 'origins', position: [0, 0, -56] }], 'origins', true)
    syncStrokeMaterialUniforms(mat)

    const preset = PAINT_STYLES[styleId]
    assert.ok(preset, `Preset ${styleId} must exist`)
    assert.ok(
      Number.isFinite(paintRuntimeRef.compositeUniforms.uContourStrength) &&
        paintRuntimeRef.compositeUniforms.uContourStrength > 0,
      `Paint Style ${styleId} must have positive finite uContourStrength`
    )
    assert.ok(
      Number.isFinite(mat.uniforms.uHeight.value) && mat.uniforms.uHeight.value > 0,
      `Paint Style ${styleId} must sync positive uHeight`
    )
    assert.ok(
      Number.isFinite(mat.uniforms.uGloss.value) && mat.uniforms.uGloss.value >= 0,
      `Paint Style ${styleId} must sync valid uGloss`
    )
    assert.ok(
      Number.isFinite(mat.uniforms.uRelief.value) && mat.uniforms.uRelief.value > 0,
      `Paint Style ${styleId} must sync positive uRelief`
    )
  }

  paintStyleActions.setPaintStyle('impasto')
  stepPaintRuntime(0.016, [0, 0, 36], null, null, true)
  mat.dispose()
})
