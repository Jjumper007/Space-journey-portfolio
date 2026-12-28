import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'

import {
  ATLAS_COLS,
  ATLAS_HEIGHT,
  ATLAS_ROWS,
  ATLAS_WIDTH,
  BRUSH_INDEX,
  BRUSH_NAMES,
  CELL_HEIGHT,
  CELL_WIDTH,
  generateBrushAtlasData,
  generateCanvasWeaveData,
} from '../src/paint/brushAtlas.js'
import {
  PAINT_STYLES,
  PAINT_STYLE_IDS,
  SANCTUARY_PALETTES,
  computePaintFrontState,
  computeSanctuaryWeights,
  frontAt,
  getPaintStyleState,
  interpolateSanctuaryPalette,
  paintStyleActions,
  subscribePaintStyle,
} from '../src/paint/paintStyleStore.js'
import {
  STROKE_BODY,
  STROKE_FACING,
  STROKE_MOTION,
  StrokeBuilder,
  createStrokeStripGeometry,
  packStrokeFlags,
  unpackStrokeFlags,
} from '../src/paint/strokeCloud.js'
import {
  scatterCurveStrokes,
  scatterDomeStrokes,
  scatterRingStrokes,
  scatterSphereStrokes,
  scatterSurfaceStrokes,
} from '../src/paint/strokeScatter.js'
import {
  createPassTextMaterial,
  patchMaterialForMRT,
  patchSceneMaterialsForMRT,
} from '../src/paint/mrtMaterialPatch.js'

test('brushAtlas generates deterministic 2048x1024 16-brush solid-core creamy RGBA channels', () => {
  assert.equal(ATLAS_WIDTH, 2048)
  assert.equal(ATLAS_HEIGHT, 1024)
  assert.equal(ATLAS_COLS, 4)
  assert.equal(ATLAS_ROWS, 4)
  assert.equal(CELL_WIDTH, 512)
  assert.equal(CELL_HEIGHT, 256)
  assert.equal(BRUSH_NAMES.length, 16)
  assert.equal(BRUSH_INDEX.round, 0)
  assert.equal(BRUSH_INDEX.knife, 8)
  assert.equal(BRUSH_INDEX.wash, 14)
  assert.equal(BRUSH_INDEX.dot, 15)

  const atlasA = generateBrushAtlasData(1337)
  const atlasB = generateBrushAtlasData(1337)
  assert.equal(atlasA.data.length, ATLAS_WIDTH * ATLAS_HEIGHT * 4)

  // Deterministic check on sample indices across the atlas
  for (let i = 0; i < 64; i++) {
    const idx = i * 4099 * 4
    if (idx < atlasA.data.length) {
      assert.equal(atlasA.data[idx], atlasB.data[idx])
    }
  }

  // Verify every single one of the 16 brush cells has non-zero height (R), coverage (G), and streak variation (B)
  const coverageMeans = []
  for (let brushIdx = 0; brushIdx < 16; brushIdx++) {
    const col = brushIdx % ATLAS_COLS
    const row = Math.floor(brushIdx / ATLAS_COLS)
    const x0 = col * CELL_WIDTH
    const y0 = row * CELL_HEIGHT

    let maxR = 0
    let maxG = 0
    let sumG = 0
    let minB = 255
    let maxB = 0
    let samples = 0

    for (let cy = 0; cy < CELL_HEIGHT; cy += 4) {
      for (let cx = 0; cx < CELL_WIDTH; cx += 8) {
        const idx = ((y0 + cy) * ATLAS_WIDTH + (x0 + cx)) * 4
        const r = atlasA.data[idx]
        const g = atlasA.data[idx + 1]
        const b = atlasA.data[idx + 2]
        if (r > maxR) maxR = r
        if (g > maxG) maxG = g
        if (g > 20) {
          if (b < minB) minB = b
          if (b > maxB) maxB = b
        }
        sumG += g / 255
        samples++
      }
    }

    assert.ok(maxR > 60, `brush ${BRUSH_NAMES[brushIdx]} should have meaningful height in R (got ${maxR})`)
    assert.ok(maxG > 140, `brush ${BRUSH_NAMES[brushIdx]} should have meaningful coverage in G (got ${maxG})`)
    assert.ok(maxB - minB > 25, `brush ${BRUSH_NAMES[brushIdx]} should have bristle tone variation in B`)

    // Verify outer cell corner has zero coverage (clean brush border without clipping)
    const cornerIdx = (y0 * ATLAS_WIDTH + x0) * 4
    assert.equal(atlasA.data[cornerIdx + 1], 0, `brush ${BRUSH_NAMES[brushIdx]} corner should be transparent`)
    coverageMeans.push(sumG / samples)
  }

  // Dry brushes (dryFlat=4) should have noticeably sparser coverage than solid flat (flat=2)
  assert.ok(
    coverageMeans[BRUSH_INDEX.dryFlat] < coverageMeans[BRUSH_INDEX.flat],
    'dryFlat should have lower average coverage than solid flat'
  )
})

test('generateCanvasWeaveData produces tileable 512x512 plain-weave linen channels', () => {
  const weave = generateCanvasWeaveData(512, 4201)
  assert.equal(weave.width, 512)
  assert.equal(weave.height, 512)
  assert.equal(weave.data.length, 512 * 512 * 4)

  let minH = 255
  let maxH = 0
  for (let i = 0; i < weave.data.length; i += 64) {
    const h = weave.data[i]
    if (h < minH) minH = h
    if (h > maxH) maxH = h
  }
  assert.ok(maxH - minH > 60, 'canvas weave height channel should exhibit clear warp/weft relief')
})

test('Paint Style presets & reactive store cover all 5 mediums cleanly', () => {
  assert.deepEqual(PAINT_STYLE_IDS, [
    'impasto',
    'swirl',
    'palette-knife',
    'watercolour',
    'gold-leaf',
  ])

  for (const id of PAINT_STYLE_IDS) {
    const preset = PAINT_STYLES[id]
    assert.ok(preset, `missing Paint Style ${id}`)
    assert.ok(typeof preset.stroke.uHeight === 'number')
    assert.ok(typeof preset.composite.uImpastoRelief === 'number')
  }

  assert.ok(PAINT_STYLES.watercolour.stroke.uWash > 0.5, 'Watercolour must enable uWash')
  assert.ok(PAINT_STYLES['gold-leaf'].stroke.uGoldBoost > 0.5, 'Gold Leaf must enable uGoldBoost')
  assert.ok(
    PAINT_STYLES['palette-knife'].stroke.uTwoTone > PAINT_STYLES.impasto.stroke.uTwoTone,
    'Palette Knife should have heightened two-tone pigment split'
  )
  assert.ok(
    PAINT_STYLES.swirl.stroke.uSwirlAmp > PAINT_STYLES.impasto.stroke.uSwirlAmp,
    'Swirl should have heightened brushwork swirl amplitude'
  )

  let notified = 0
  const unsub = subscribePaintStyle(() => {
    notified++
  })

  assert.equal(getPaintStyleState().styleId, 'impasto')
  assert.equal(paintStyleActions.setPaintStyle('watercolour'), true)
  assert.equal(getPaintStyleState().styleId, 'watercolour')
  assert.equal(notified, 1)

  assert.equal(paintStyleActions.cyclePaintStyle(1), true)
  assert.equal(getPaintStyleState().styleId, 'gold-leaf')
  assert.equal(paintStyleActions.setPaintStyle('invalid-style'), false)

  paintStyleActions.setPaintStyle('impasto')
  unsub()
})

test('Sanctuary Palette interpolation & Paint Front reveal progression behave deterministically', () => {
  const requiredSanctuaries = [
    'origins',
    'tech',
    'python-ai',
    'aya',
    'data-science',
    'valenhack',
    'datahelper',
  ]
  for (const id of requiredSanctuaries) {
    assert.ok(SANCTUARY_PALETTES[id], `missing Sanctuary Palette ${id}`)
  }

  const anchors = [
    { id: 'origins', position: [0, 0, -56] },
    { id: 'tech', position: [74, -6, -54] },
  ]
  const weightsAtOrigins = computeSanctuaryWeights([0, 0, -56], anchors, null)
  assert.ok(weightsAtOrigins.origins > weightsAtOrigins.tech)

  const blended = interpolateSanctuaryPalette({ origins: 0.6, tech: 0.4 })
  const dirLen = Math.hypot(...blended.sunDir)
  assert.ok(Math.abs(dirLen - 1.0) < 1e-5, 'blended sunDir must stay unit length')
  for (const c of blended.fogColor) {
    assert.ok(Number.isFinite(c) && c >= 0 && c <= 1)
  }

  // Paint Front spatial wave increases outward from origin
  const nearDelay = frontAt([0, 0, 0], 0.5, [0, 0, 0], 24)
  const midDelay = frontAt([12, 0, 0], 0.5, [0, 0, 0], 24)
  const farDelay = frontAt([24, 0, 0], 0.5, [0, 0, 0], 24)
  assert.ok(nearDelay < midDelay && midDelay < farDelay, 'frontAt should advance radially outward')

  // Wet decay follows wet = exp(-age / 2.5)
  const dormant = computePaintFrontState(0, 0.5, 0)
  assert.equal(dormant.progress, 0)
  assert.equal(dormant.wet, 0)

  const fresh = computePaintFrontState(1.0, 0.5, 0.0)
  assert.equal(fresh.progress, 1)
  assert.ok(Math.abs(fresh.wet - 1.0) < 1e-6)

  const drying = computePaintFrontState(1.0, 0.5, 2.5)
  assert.ok(Math.abs(drying.wet - Math.exp(-1)) < 1e-5, 'wet should decay as exp(-age / 2.5)')
})

test('StrokeCloud base strip geometry, 13-bit flag packing, StrokeBuilder & scatterers pack valid buffers', () => {
  const strip = createStrokeStripGeometry()
  assert.equal(strip.attributes.position.count, 21, '6x2 curved quad strip must have 21 vertices (7x3)')
  assert.equal(strip.index.count, 72, '6x2 curved quad strip must have 24 triangles (72 indices)')
  strip.dispose()

  const originalFlags = {
    facing: STROKE_FACING.HALO,
    unlit: true,
    nofog: true,
    motion: STROKE_MOTION.PULSE,
    body: STROKE_BODY.GOLD_LEAF,
    pop: true,
    solid: true,
    axial: true,
    dome: true,
    portalClip: true,
  }
  const packed = packStrokeFlags(originalFlags)
  assert.deepEqual(unpackStrokeFlags(packed), originalFlags)

  // Verify every facing mode round-trips cleanly
  for (let f = 0; f < 4; f++) {
    assert.equal(unpackStrokeFlags(packStrokeFlags({ facing: f })).facing, f)
  }

  // Test StrokeBuilder layered passes & Halo rings
  const builder = new StrokeBuilder(32)
  builder.addLayeredStroke(
    {
      pos: [1, 2, 3],
      dir: [1, 0, 0],
      normal: [0, 1, 0],
      len: 2.0,
      wid: 0.6,
      color: '#ff8844',
      brush: 'knife',
    },
    { under: true, top: true }
  )
  assert.equal(builder.count, 3, 'addLayeredStroke(under + main + top) must emit 3 strokes')

  const arr = builder.toArrays()
  // Under pass (idx 0) should be larger than main pass (idx 1) and darker
  assert.ok(arr.aDirLen[3] > arr.aDirLen[7], 'under pass length should be scaled larger than main pass')
  assert.ok(arr.aColEmit[0] < arr.aColEmit[4], 'under pass pigment value should be darker than main pass')
  assert.equal(arr.aReveal[3], 0, 'under pass layerPass should be 0')
  assert.equal(arr.aReveal[7], 1, 'main pass layerPass should be 1')
  assert.equal(arr.aReveal[11], 2, 'top pass layerPass should be 2')

  builder.addHaloRing({ center: [10, 0, -20], radius: 4.0, count: 8, speed: 0.2 })
  assert.equal(builder.count, 11)
  const geo = builder.buildGeometry()
  assert.equal(geo.instanceCount, 11)
  assert.ok(geo.attributes.aPosPart && geo.attributes.aShape)
  const haloFlags = unpackStrokeFlags(geo.attributes.aStyle.getW(3))
  assert.equal(haloFlags.facing, STROKE_FACING.HALO)
  assert.equal(geo.attributes.aShape.getY(3), 4.0, 'Halo ring radius must pack into aShape.y (lift)')
  geo.dispose()

  // Test surface, sphere, curve, ring, and dome scatterers
  const scatterBuilder = new StrokeBuilder(256)
  const box = new THREE.BoxGeometry(2, 2, 2)
  scatterSurfaceStrokes(scatterBuilder, box, { count: 24, passes: { under: false, top: false } })
  box.dispose()
  assert.equal(scatterBuilder.count, 24)

  scatterSphereStrokes(scatterBuilder, { count: 20, passes: { under: false } })
  assert.equal(scatterBuilder.count, 44)

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(5, 2, -5),
    new THREE.Vector3(10, 0, -10),
  ])
  scatterCurveStrokes(scatterBuilder, curve, { count: 16 })
  assert.equal(scatterBuilder.count, 60)

  scatterRingStrokes(scatterBuilder, { count: 14 })
  assert.equal(scatterBuilder.count, 74)

  scatterDomeStrokes(scatterBuilder, { skyCount: 12, nebulaCount: 6, starCount: 6, haloStarCount: 2 })
  assert.ok(scatterBuilder.count > 98)

  const scGeo = scatterBuilder.buildGeometry()
  const dirAttr = scGeo.attributes.aDirLen
  for (let i = 0; i < scGeo.instanceCount; i++) {
    const dl = Math.hypot(dirAttr.getX(i), dirAttr.getY(i), dirAttr.getZ(i))
    assert.ok(Math.abs(dl - 1.0) < 1e-4, `stroke ${i} tangent dir must be normalized (got ${dl})`)
  }
  scGeo.dispose()
})

test('mrtMaterialPatch injects layout(location = 1) gAux for pass text, transitional, and legacy ShaderMaterial', () => {
  const textMat = createPassTextMaterial()
  assert.equal(textMat.userData.mrtPass, true)
  assert.equal(textMat.userData.__mrtMode, 'pass')
  const fakeShader = {
    fragmentShader: '#include <common>\nvoid main() {\n#include <dithering_fragment>\n}',
  }
  textMat.onBeforeCompile(fakeShader, null)
  assert.ok(fakeShader.fragmentShader.includes('layout(location = 1) out highp vec4 gAux;'))
  assert.ok(fakeShader.fragmentShader.includes('-1.0'))
  textMat.dispose()

  const legacyMat = new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vUv; void main() { gl_FragColor = vec4(vUv, 0.0, 1.0); }',
  })
  patchMaterialForMRT(legacyMat, { mode: 'transitional', height: 0.2 })
  assert.equal(legacyMat.glslVersion, THREE.GLSL3)
  assert.ok(legacyMat.fragmentShader.includes('layout(location = 1) out highp vec4 gAux;'))
  assert.ok(!legacyMat.fragmentShader.includes('gl_FragColor'))
  legacyMat.dispose()

  const customGlsl3Mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: 'void main() { gl_Position = vec4(position, 1.0); }',
    fragmentShader:
      'layout(location = 0) out highp vec4 myOut;\nvoid main() { myOut = vec4(1.0, 0.5, 0.2, 0.8); }',
  })
  patchMaterialForMRT(customGlsl3Mat, { mode: 'pass' })
  assert.ok(customGlsl3Mat.fragmentShader.includes('layout(location = 1) out highp vec4 gAux;'))
  assert.ok(customGlsl3Mat.fragmentShader.includes('myOut.a'))
  assert.ok(!customGlsl3Mat.fragmentShader.includes('pc_fragColor'))
  customGlsl3Mat.dispose()

  const group = new THREE.Group()
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial())
  group.add(mesh)
  const patchedCount = patchSceneMaterialsForMRT(group)
  assert.equal(patchedCount, 1)
  assert.equal(patchSceneMaterialsForMRT(group), 0, 'patching should be idempotent')
  mesh.geometry.dispose()
  mesh.material.dispose()
})
