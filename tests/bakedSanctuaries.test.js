import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

import {
  BAKED_SANCTUARY_IDS,
  buildGeometryFromBinaryLayer,
  parseSanctuaryBinary,
} from '../src/paint/sanctuaryBinaryLoader.js'
import {
  RECOMMENDED_SANCTUARY_STYLES,
  SANCTUARY_PALETTES,
  getPaintStyleState,
  paintStyleActions,
  resolveSanctuaryStyleId,
} from '../src/paint/paintStyleStore.js'
import { unpackStrokeFlags } from '../src/paint/strokeCloud.js'

const ROOT = process.cwd()

const EXPECTED_LAYERS = {
  origins: [
    'solid',
    'water',
    'glow',
    'orbit',
    'fragment_0',
    'fragment_1',
    'fragment_2',
    'fragment_3',
    'fragment_4',
    'fragment_5',
    'fragment_6',
    'fragment_7',
  ],
  tech: ['solid', 'wash', 'glow', 'math', 'code'],
  'python-ai': [
    'terrace_solid',
    'pool_water',
    'pool_glint',
    'robot_head_solid',
    'robot_head_glow',
    'robot_torso_solid',
    'robot_torso_glow',
    'robot_left_arm',
    'robot_right_arm',
    'robot_hover_wave_0',
    'robot_hover_wave_1',
    'robot_hover_wave_2',
  ],
  aya: [
    'solid',
    'water',
    'glow',
    'signoff_stone',
    'beam',
    'old_pan',
    'new_pan',
    'sweep_stream',
    'tier_glow_1',
    'tier_glow_2',
    'tier_glow_3',
    'tier_glow_4',
    'tier_glow_5',
    'tier_glow_6',
  ],
  datahelper: ['opaque', 'translucent', 'additive'],
  valenhack: ['opaque', 'translucent', 'additive'],
  'data-science': ['terrain', 'foliage', 'wind', 'packets'],
}

test('All 7 baked SCB1 Float32 Sanctuary binaries parse cleanly with 100% portalClip and valid 6x2 geometry', () => {
  for (const id of BAKED_SANCTUARY_IDS) {
    const binPath = path.join(ROOT, 'public', 'sanctuaries', `${id}.bin`)
    assert.ok(fs.existsSync(binPath), `Missing baked binary: ${binPath}`)

    const nodeBuf = fs.readFileSync(binPath)
    const ab = nodeBuf.buffer.slice(nodeBuf.byteOffset, nodeBuf.byteOffset + nodeBuf.byteLength)
    const parsed = parseSanctuaryBinary(ab)

    assert.equal(parsed.id, id)
    assert.equal(parsed.version, 1)
    assert.equal(parsed.meta.surfaceConformingV2, true, `${id} must be a surfaceConformingV2 bake`)

    for (const layerName of EXPECTED_LAYERS[id]) {
      const layer = parsed.layers[layerName]
      assert.ok(layer, `${id} missing expected layer "${layerName}"`)
      assert.ok(layer.count > 0, `${id}.${layerName} must have > 0 strokes`)

      const geo = buildGeometryFromBinaryLayer(layer)
      assert.equal(geo.instanceCount, layer.count)
      assert.equal(geo.attributes.position.count, 21, 'must use 6x2 curved strip geometry')
      assert.equal(geo.index.count, 72, 'must use 24-triangle strip index')
      assert.ok(geo.attributes.aCurvature && geo.attributes.aCurvature.itemSize === 3)

      // Validate sampled strokes + 100% portalClip bit across all strokes in the layer
      for (let i = 0; i < layer.count; i++) {
        const o = i * 4
        const flags = unpackStrokeFlags(layer.aStyle[o + 3])
        assert.equal(
          flags.portalClip,
          true,
          `${id}.${layerName}[${i}] must enable portalClip for Entry Portal aperture masking`
        )
      }

      const stride = Math.max(1, Math.floor(layer.count / 128))
      for (let i = 0; i < layer.count; i += stride) {
        const o = i * 4
        const o3 = i * 3
        assert.ok(Number.isFinite(layer.aPosPart[o]) && Number.isFinite(layer.aPosPart[o + 1]) && Number.isFinite(layer.aPosPart[o + 2]))
        const dLen = Math.hypot(layer.aDirLen[o], layer.aDirLen[o + 1], layer.aDirLen[o + 2])
        const nLen = Math.hypot(layer.aNormWid[o], layer.aNormWid[o + 1], layer.aNormWid[o + 2])
        assert.ok(Math.abs(dLen - 1.0) < 1e-3, `${id}.${layerName}[${i}] dir not unit (${dLen})`)
        assert.ok(Math.abs(nLen - 1.0) < 1e-3, `${id}.${layerName}[${i}] normal not unit (${nLen})`)
        assert.ok(layer.aDirLen[o + 3] > 0 && layer.aNormWid[o + 3] > 0)
        assert.ok(layer.aCurvature[o3 + 2] >= 0 && layer.aCurvature[o3 + 2] <= 1.0, 'sunVis in [0,1]')
      }

      geo.dispose()
    }
  }
})

test('SCB1 binary packing is lossless Float32 against source Blender strokes.json', () => {
  for (const id of BAKED_SANCTUARY_IDS) {
    const jsonPath = path.join(ROOT, '.scratch', 'sanctuary-debug', 'sanctuaries', id, 'strokes.json')
    if (!fs.existsSync(jsonPath)) continue

    const raw = JSON.parse(fs.readFileSync(jsonPath, 'utf8'))
    const nodeBuf = fs.readFileSync(path.join(ROOT, 'public', 'sanctuaries', `${id}.bin`))
    const parsed = parseSanctuaryBinary(
      nodeBuf.buffer.slice(nodeBuf.byteOffset, nodeBuf.byteOffset + nodeBuf.byteLength)
    )

    const primaryLayerName = EXPECTED_LAYERS[id][0]
    const jsonStrokes = raw.layers[primaryLayerName]
    const binLayer = parsed.layers[primaryLayerName]
    assert.equal(binLayer.count, jsonStrokes.length)

    for (const idx of [0, Math.floor(jsonStrokes.length / 2), jsonStrokes.length - 1]) {
      const s = jsonStrokes[idx]
      const o = idx * 4
      const o3 = idx * 3
      assert.ok(Math.abs(binLayer.aPosPart[o] - s.pos[0]) < 1e-5)
      assert.ok(Math.abs(binLayer.aPosPart[o + 1] - s.pos[1]) < 1e-5)
      assert.ok(Math.abs(binLayer.aPosPart[o + 2] - s.pos[2]) < 1e-5)
      assert.ok(Math.abs(binLayer.aColEmit[o] - s.colorRgb[0]) < 1e-5)
      assert.ok(Math.abs(binLayer.aColEmit[o + 1] - s.colorRgb[1]) < 1e-5)
      assert.ok(Math.abs(binLayer.aColEmit[o + 2] - s.colorRgb[2]) < 1e-5)
      assert.ok(Math.abs(binLayer.aCurvature[o3] - (s.curvature?.[0] ?? 0)) < 1e-5)
      assert.ok(Math.abs(binLayer.aCurvature[o3 + 1] - (s.curvature?.[1] ?? 0)) < 1e-5)
      assert.ok(Math.abs(binLayer.aCurvature[o3 + 2] - (s.sunVis ?? 1)) < 1e-5)
    }
  }
})

test('Auto Best per-Sanctuary Paint Styles resolve curated mediums and switch to global manual on setPaintStyle/cyclePaintStyle', () => {
  paintStyleActions.setPaintStyle('impasto')
  paintStyleActions.setPerSanctuaryStyle(true)
  assert.equal(getPaintStyleState().perSanctuaryStyle, true)

  for (const [id, expectedStyle] of Object.entries(RECOMMENDED_SANCTUARY_STYLES)) {
    assert.equal(resolveSanctuaryStyleId(id), expectedStyle)
  }

  // Pressing P / 1-5 switches to manual global Paint Style across all Sanctuaries
  assert.equal(paintStyleActions.setPaintStyle('watercolour'), true)
  assert.equal(getPaintStyleState().perSanctuaryStyle, false)
  for (const id of BAKED_SANCTUARY_IDS) {
    assert.equal(resolveSanctuaryStyleId(id), 'watercolour')
  }

  // Verify Data Science uses the harmonized Alpenglow golden-hour palette (not legacy neon mint)
  assert.equal(SANCTUARY_PALETTES['data-science'].sunColor, '#ffd49e')
  assert.equal(SANCTUARY_PALETTES['data-science'].skyColor, '#1b354a')

  // Restore Auto Best default
  paintStyleActions.setPaintStyle('impasto')
  paintStyleActions.setPerSanctuaryStyle(true)
})
