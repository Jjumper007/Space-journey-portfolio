import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import * as THREE from 'three'

import { DATAHELPER_GRAPH, VALENHACK_GRAPH } from '../src/data/portfolioData.js'
import { STROKE_FACING, unpackStrokeFlags } from '../src/paint/strokeCloud.js'
import {
  DATA_CARD_SPECS,
  GALLERY_LABEL_TYPOGRAPHY,
  MAX_TOPOGRAPHY_STROKES,
  VALEN_CARD_SPECS,
  buildDataHelperGraphModel,
  buildDataHelperGraphStrokes,
  buildDynamicPulsesStrokeGeometry,
  buildPaintedCardStrokes,
  buildProjectSanctuaryBaseStrokes,
  buildPulseRingStrokeGeometry,
  buildValenHackGraphModel,
  buildValenHackGraphStrokes,
  buildWaveTopographyStrokes,
  createCardFacePassMaterial,
  createGalleryLabelPassMaterial,
  sampleWaveTopographyHeight,
  sampleWaveTopographyNormal,
} from '../src/paint/worlds/projectGraphsStrokes.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, '..')

function assertNormalizedAndClipped(geo, label) {
  assert.ok(geo.instanceCount > 0, `${label} must emit > 0 strokes`)
  const dirAttr = geo.attributes.aDirLen
  const styleAttr = geo.attributes.aStyle
  const revealAttr = geo.attributes.aReveal
  for (let i = 0; i < geo.instanceCount; i++) {
    const dl = Math.hypot(dirAttr.getX(i), dirAttr.getY(i), dirAttr.getZ(i))
    assert.ok(Math.abs(dl - 1.0) < 1e-3, `${label}[${i}] tangent dir must be unit length (got ${dl})`)
    const flags = unpackStrokeFlags(styleAttr.getW(i))
    assert.equal(flags.portalClip, true, `${label}[${i}] must enable Entry Portal aperture clip`)
    const delay = revealAttr.getX(i)
    assert.ok(delay >= 0.0 && delay <= 1.0, `${label}[${i}] Paint Front delay must lie in [0, 1]`)
  }
}

test('Wave topography uses layered contour-following Stroke Cloud with zero 64k/72k point allocations', () => {
  const h = sampleWaveTopographyHeight(4, -6, { slopeZ: 0.125 })
  const n = sampleWaveTopographyNormal(4, -6, { slopeZ: 0.125 })
  assert.ok(Number.isFinite(h))
  assert.ok(Math.abs(Math.hypot(...n.normal) - 1.0) < 1e-4)

  for (const sanctuaryId of ['valenhack', 'datahelper']) {
    const built = buildWaveTopographyStrokes({
      sanctuaryId,
      width: 116,
      depth: 92,
      slopeZ: 0.125,
      seed: sanctuaryId === 'valenhack' ? 941 : 420,
      portalClip: true,
    })

    assert.equal(built.stats.hasLegacyPoints, false)
    assert.equal(built.stats.pointAllocationCount, 0)
    assert.ok(
      built.stats.totalStrokes >= 900 && built.stats.totalStrokes <= MAX_TOPOGRAPHY_STROKES,
      `${sanctuaryId} stroke wave count (${built.stats.totalStrokes}) must stay rich yet well below 64k bloat`
    )
    assert.ok(built.stats.underCount > 100, `${sanctuaryId} must include broad underpainting ground pass`)
    assert.ok(built.stats.contourCount > 400, `${sanctuaryId} must include contour-following dune pass`)
    assert.ok(built.stats.crestCount > 50, `${sanctuaryId} must include sunlit impasto crest pass`)
    assert.ok(
      built.stats.fireflyCount > 20 && built.stats.fireflyCount < 150,
      `${sanctuaryId} airborne firefly dabs must remain lean`
    )

    assertNormalizedAndClipped(built.opaqueGeo, `${sanctuaryId}-wave-opaque`)
    assertNormalizedAndClipped(built.additiveGeo, `${sanctuaryId}-wave-additive`)

    built.opaqueGeo.dispose()
    built.additiveGeo.dispose()
  }

  // Static regression guard: zero legacy 64k/72k point buffers or legacy PBR glass spheres in new & wired scene files
  for (const relPath of [
    'src/paint/worlds/PaintedSpatialGraphs3D.jsx',
    'src/scene/SpatialGraphs3D.jsx',
    'src/scene/ProjectSanctuaryBasesSlot.jsx',
  ]) {
    const src = readFileSync(resolve(ROOT, relPath), 'utf8')
    assert.ok(!src.includes('<points'), `${relPath} must not render legacy <points>`)
    assert.ok(!src.includes('64000') && !src.includes('72000'), `${relPath} must eliminate 64k/72k stardust counts`)
    assert.ok(!src.includes('meshPhysicalMaterial'), `${relPath} must not render legacy glass PBR spheres`)
    assert.ok(!src.includes('TubeGeometry'), `${relPath} must replace TubeGeometry with Stroke Cloud ribbons`)
  }

  const wiredGraphs = readFileSync(resolve(ROOT, 'src/scene/SpatialGraphs3D.jsx'), 'utf8')
  assert.ok(wiredGraphs.includes('PaintedSpatialGraphs3D'), 'src/scene/SpatialGraphs3D.jsx must wire PaintedSpatialGraphs3D')
  const wiredBases = readFileSync(resolve(ROOT, 'src/scene/ProjectSanctuaryBasesSlot.jsx'), 'utf8')
  assert.ok(
    wiredBases.includes('ValenHackSanctuaryBase') && wiredBases.includes('DataHelperSanctuaryBase'),
    'src/scene/ProjectSanctuaryBasesSlot.jsx must wire ValenHack & DataHelper sanctuary bases'
  )
})

test('ValenHack 20-node graph, 25 edges, 4 shortest-path routes, pulses, and Bat Guide maintain 100% parity', () => {
  assert.equal(VALENHACK_GRAPH.nodes.length, 20)
  assert.equal(VALENHACK_GRAPH.edges.length, 25)
  assert.equal(VALENHACK_GRAPH.routes.length, 4)

  for (const route of VALENHACK_GRAPH.routes) {
    const model = buildValenHackGraphModel(route.id)
    assert.equal(model.nodes.length, 20)
    assert.equal(model.edges.length, 25)
    assert.equal(model.activeRoute.id, route.id)
    assert.equal(model.routePoints.length, route.path.length)
    assert.ok(model.routeCurve, `route ${route.id} must build a valid spline curve`)

    route.path.forEach((nodeId, idx) => {
      const nd = model.nodeById.get(nodeId)
      assert.ok(nd, `missing route node ${nodeId}`)
      assert.equal(nd.onRoute, true)
      assert.equal(nd.hop, idx + 1)
    })

    const strokes = buildValenHackGraphStrokes(model, {
      selectedGraphNodeId: route.path[0],
      portalClip: true,
    })
    assert.equal(strokes.stats.nodeCount, 20)
    assert.equal(strokes.stats.edgeCount, 25)
    assert.equal(strokes.stats.routeHopCount, route.path.length)

    assertNormalizedAndClipped(strokes.nodesOpaqueGeo, `valen-${route.id}-nodes-opaque`)
    assertNormalizedAndClipped(strokes.nodesAdditiveGeo, `valen-${route.id}-nodes-additive`)
    assertNormalizedAndClipped(strokes.bgEdgesGeo, `valen-${route.id}-bg-edges`)
    assertNormalizedAndClipped(strokes.tetherGeo, `valen-${route.id}-tethers`)
    assertNormalizedAndClipped(strokes.routeCoreGeo, `valen-${route.id}-route-core`)
    assertNormalizedAndClipped(strokes.routeHaloGeo, `valen-${route.id}-route-halo`)
    assertNormalizedAndClipped(strokes.batGeo, `valen-${route.id}-bat`)

    // Confirm concentric Halo facing mode is present on active node rings
    let haloCount = 0
    const styleAttr = strokes.nodesAdditiveGeo.attributes.aStyle
    for (let i = 0; i < strokes.nodesAdditiveGeo.instanceCount; i++) {
      if (unpackStrokeFlags(styleAttr.getW(i)).facing === STROKE_FACING.HALO) haloCount++
    }
    assert.ok(haloCount >= route.path.length * 8, 'active ValenHack route nodes must emit Halo rings')

    strokes.nodesOpaqueGeo.dispose()
    strokes.nodesAdditiveGeo.dispose()
    strokes.bgEdgesGeo.dispose()
    strokes.tetherGeo.dispose()
    strokes.routeCoreGeo.dispose()
    strokes.routeHaloGeo.dispose()
    strokes.batGeo.dispose()
  }

  const pulsesGeo = buildDynamicPulsesStrokeGeometry(16, { portalClip: true })
  assert.equal(pulsesGeo.instanceCount, 16)
  assertNormalizedAndClipped(pulsesGeo, 'valen-pulses')
  pulsesGeo.dispose()

  const ringGeo = buildPulseRingStrokeGeometry({ count: 14, portalClip: true })
  assert.equal(ringGeo.instanceCount, 14)
  assertNormalizedAndClipped(ringGeo, 'valen-voice-ring')
  ringGeo.dispose()
})

test('DataHelper 20-node dual-layer (12 KG + 8 SQL), SQL deck, 7 vertical tethers, 26 packets & PDF/XLS/WAV cards maintain 100% parity', () => {
  assert.equal(DATAHELPER_GRAPH.nodes.length, 20)

  for (const mode of DATAHELPER_GRAPH.modes) {
    const model = buildDataHelperGraphModel(mode.id)
    assert.equal(model.nodes.length, 20)
    assert.equal(model.kgNodes.length, 12, 'DataHelper upper Knowledge Graph must have 12 nodes')
    assert.equal(model.sqlNodes.length, 8, 'DataHelper lower Relational SQL deck must have 8 nodes')
    assert.equal(model.kgEdges.length, 15)
    assert.equal(model.sqlEdges.length, 9)
    assert.equal(model.bridges.length, 7, 'All 7 vertical KG->SQL bridge tethers must resolve')
    assert.equal(model.packets.length, 26, 'All 26 traveling data packets must resolve')
    assert.equal(model.communityCenters.length, 3)
    assert.equal(model.activeMode.id, mode.id)

    for (const id of mode.highlightPath) {
      assert.equal(model.nodeById.get(id)?.highlighted, true, `mode ${mode.id} must highlight ${id}`)
    }

    const strokes = buildDataHelperGraphStrokes(model, {
      selectedGraphNodeId: 'kg-router',
      portalClip: true,
    })
    assert.equal(strokes.stats.nodeCount, 20)
    assert.equal(strokes.stats.kgNodeCount, 12)
    assert.equal(strokes.stats.sqlNodeCount, 8)
    assert.equal(strokes.stats.bridgeCount, 7)
    assert.equal(strokes.stats.packetCount, 26)

    assertNormalizedAndClipped(strokes.nodesOpaqueGeo, `dh-${mode.id}-nodes-opaque`)
    assertNormalizedAndClipped(strokes.nodesAdditiveGeo, `dh-${mode.id}-nodes-additive`)
    assertNormalizedAndClipped(strokes.kgEdgesGeo, `dh-${mode.id}-kg-edges`)
    assertNormalizedAndClipped(strokes.sqlEdgesGeo, `dh-${mode.id}-sql-edges`)
    assertNormalizedAndClipped(strokes.sqlDeckOpaqueGeo, `dh-${mode.id}-sql-deck-opaque`)
    assertNormalizedAndClipped(strokes.sqlDeckGridGeo, `dh-${mode.id}-sql-deck-grid`)
    assertNormalizedAndClipped(strokes.communityHalosGeo, `dh-${mode.id}-community-halos`)
    assert.ok(
      strokes.bridgesActiveGeo.instanceCount + strokes.bridgesAmbientGeo.instanceCount >= 112,
      'Vertical tether filaments must emit rich liner brushstrokes'
    )

    strokes.nodesOpaqueGeo.dispose()
    strokes.nodesAdditiveGeo.dispose()
    strokes.kgEdgesGeo.dispose()
    strokes.sqlEdgesGeo.dispose()
    strokes.sqlDeckOpaqueGeo.dispose()
    strokes.sqlDeckGridGeo.dispose()
    strokes.bridgesActiveGeo.dispose()
    strokes.bridgesAmbientGeo.dispose()
    strokes.communityHalosGeo.dispose()
  }

  // Verify multimodal document cards (PDF, XLS, WAV) and ValenHack study plates
  assert.deepEqual(
    DATA_CARD_SPECS.map((c) => c.formatTag),
    ['PDF', 'XLS', 'WAV']
  )
  assert.equal(VALEN_CARD_SPECS.length, 3)

  for (const spec of [...DATA_CARD_SPECS, ...VALEN_CARD_SPECS]) {
    const card = buildPaintedCardStrokes({
      width: spec.size[0],
      height: spec.size[1],
      sanctuaryId: spec.sanctuaryId,
      accentHex: spec.accentHex,
      secondaryHex: spec.secondaryHex,
      portalClip: true,
    })
    assert.ok(card.strokeCount >= 40, `card ${spec.id} must build painterly wash/gouache strokes`)
    assertNormalizedAndClipped(card.opaqueGeo, `card-${spec.id}-opaque`)
    assertNormalizedAndClipped(card.additiveGeo, `card-${spec.id}-additive`)
    card.opaqueGeo.dispose()
    card.additiveGeo.dispose()
  }

  // Verify project sanctuary base landmarks for both ValenHack & DataHelper
  for (const sanctuaryId of ['valenhack', 'datahelper']) {
    const base = buildProjectSanctuaryBaseStrokes(sanctuaryId, { portalClip: true })
    assert.ok(base.stats.totalStrokes >= 200)
    assertNormalizedAndClipped(base.opaqueGeo, `${sanctuaryId}-base-opaque`)
    assertNormalizedAndClipped(base.additiveGeo, `${sanctuaryId}-base-additive`)
    base.opaqueGeo.dispose()
    base.additiveGeo.dispose()
  }
})

test('20-node billboard labels & study plates enforce Schibsted Grotesk + IBM Plex Mono over crisp neutral light ink with MRT pass bypass (gAux.b = -1.0)', () => {
  // Unified Schibsted Grotesk display/editorial stack (zero Georgia / classic serif)
  assert.ok(
    GALLERY_LABEL_TYPOGRAPHY.displayFontFamily.includes('Schibsted Grotesk'),
    'Display label typography must use Schibsted Grotesk'
  )
  assert.ok(
    GALLERY_LABEL_TYPOGRAPHY.editorialFontFamily.includes('Schibsted Grotesk'),
    'Editorial label typography must use Schibsted Grotesk'
  )
  assert.ok(
    GALLERY_LABEL_TYPOGRAPHY.displayFontFamily.endsWith('sans-serif'),
    'Display typography must fall back to sans-serif'
  )
  assert.ok(
    GALLERY_LABEL_TYPOGRAPHY.editorialFontFamily.endsWith('sans-serif'),
    'Editorial typography must fall back to sans-serif'
  )

  // IBM Plex Mono reserved strictly for technical badges, metrics, format tags & SQL identifiers
  assert.ok(
    GALLERY_LABEL_TYPOGRAPHY.monoFontFamily.includes('IBM Plex Mono'),
    'Monospace typography must use IBM Plex Mono'
  )
  assert.ok(
    GALLERY_LABEL_TYPOGRAPHY.monoFontFamily.endsWith('monospace'),
    'Monospace typography must fall back to monospace'
  )

  // Crisp neutral light ink over nocturnal dark canvas backing (zero antique cream #f4ecd8 / Georgia)
  assert.equal(GALLERY_LABEL_TYPOGRAPHY.primaryInk, '#f4f6fa')
  assert.ok(
    GALLERY_LABEL_TYPOGRAPHY.secondaryInk.includes('244, 246, 250'),
    'Secondary ink must derive from crisp neutral light ink'
  )
  assert.ok(
    GALLERY_LABEL_TYPOGRAPHY.mutedInk.includes('244, 246, 250'),
    'Inactive muted ink must derive from crisp neutral light ink'
  )
  assert.ok(
    GALLERY_LABEL_TYPOGRAPHY.hairlineActive.includes('244, 246, 250') &&
      GALLERY_LABEL_TYPOGRAPHY.hairlineInactive.includes('244, 246, 250'),
    'Hairline borders must use neutral light alpha rather than warm cream/brass'
  )
  assert.equal(GALLERY_LABEL_TYPOGRAPHY.serifFontFamily, undefined)
  assert.equal(GALLERY_LABEL_TYPOGRAPHY.creamInk, undefined)

  for (const [key, val] of Object.entries(GALLERY_LABEL_TYPOGRAPHY)) {
    if (typeof val !== 'string') continue
    assert.ok(
      !/Georgia|Palatino|Iowan|JetBrains|Fira Code|#f4ecd8|244,\s*236,\s*216/i.test(val),
      `GALLERY_LABEL_TYPOGRAPHY.${key} must not retain legacy serif, cream, or JetBrains tokens (got ${val})`
    )
  }

  // WebGL2 MRT pass-through flag intact
  assert.equal(GALLERY_LABEL_TYPOGRAPHY.mrtPassFlag, -1.0)

  // Verify PaintedSpatialGraphs3D consumes unified Grotesk + Mono + neutral light ink tokens
  const graphsSrc = readFileSync(
    resolve(ROOT, 'src/paint/worlds/PaintedSpatialGraphs3D.jsx'),
    'utf8'
  )
  assert.ok(
    !/Georgia|serifFontFamily|creamInk|mutedCreamInk|#f4ecd8|244,\s*236,\s*216/i.test(graphsSrc),
    'PaintedSpatialGraphs3D.jsx must eliminate Georgia serif and warm antique cream ink tokens'
  )
  assert.ok(
    graphsSrc.includes('GALLERY_LABEL_TYPOGRAPHY.editorialFontFamily') &&
      graphsSrc.includes('GALLERY_LABEL_TYPOGRAPHY.displayFontFamily') &&
      graphsSrc.includes('GALLERY_LABEL_TYPOGRAPHY.monoFontFamily') &&
      graphsSrc.includes('GALLERY_LABEL_TYPOGRAPHY.primaryInk'),
    'PaintedSpatialGraphs3D.jsx must draw billboard labels & study plates using canonical Grotesk, Mono & neutral ink tokens'
  )
  assert.ok(
    graphsSrc.includes('formatTag: spec.formatTag'),
    'PaintedDocumentCard must pass formatTag (PDF, XLS, WAV) to createPainterlyCardCanvasTexture'
  )
  assert.ok(
    graphsSrc.includes("mono: isSql && nd.label.startsWith('sql.')"),
    'DataHelper SQL identifiers must keep IBM Plex Mono styling while editorial labels use Schibsted Grotesk'
  )

  // Ensure badge rendering inside createGalleryLabelCanvasTexture uses monoFontFamily (not display/editorial)
  const labelFnStart = graphsSrc.indexOf('export function createGalleryLabelCanvasTexture')
  const cardFnStart = graphsSrc.indexOf('export function createPainterlyCardCanvasTexture')
  assert.ok(labelFnStart !== -1 && cardFnStart > labelFnStart)
  const labelFnSrc = graphsSrc.slice(labelFnStart, cardFnStart)
  assert.ok(
    labelFnSrc.includes('if (hasBadge)') &&
      labelFnSrc.slice(labelFnSrc.indexOf('if (hasBadge)')).includes('GALLERY_LABEL_TYPOGRAPHY.monoFontFamily'),
    'Route hop & SQL/KG badges in createGalleryLabelCanvasTexture must use IBM Plex Mono'
  )

  // Test SpriteMaterial pass patching against real Three.js Sprite fragment shader
  const labelMat = createGalleryLabelPassMaterial(null, { opacity: 0.96, depthTest: false })
  assert.equal(labelMat.isSpriteMaterial, true)
  assert.equal(labelMat.userData.mrtPass, true)
  assert.equal(labelMat.userData.__mrtMode, 'pass')
  assert.equal(labelMat.userData.__mrtPatched, true)
  assert.equal(labelMat.toneMapped, false)

  const spriteShader = { fragmentShader: THREE.ShaderLib.sprite.fragmentShader }
  labelMat.onBeforeCompile(spriteShader, null)
  assert.ok(
    spriteShader.fragmentShader.includes('layout(location = 1) out highp vec4 gAux;'),
    'Patched SpriteMaterial must declare layout(location = 1) gAux'
  )
  assert.ok(
    spriteShader.fragmentShader.includes('gAux = vec4(0.0, 0.0, -1.0,'),
    'Patched SpriteMaterial must write gAux.b = -1.0 pass bypass flag'
  )
  labelMat.dispose()

  // Test MeshBasicMaterial pass patching for sharp card headings/diagrams
  const cardFaceMat = createCardFacePassMaterial(null, { opacity: 0.94 })
  assert.equal(cardFaceMat.isMeshBasicMaterial, true)
  assert.equal(cardFaceMat.userData.mrtPass, true)
  assert.equal(cardFaceMat.userData.__mrtMode, 'pass')

  const basicShader = { fragmentShader: THREE.ShaderLib.basic.fragmentShader }
  cardFaceMat.onBeforeCompile(basicShader, null)
  assert.ok(basicShader.fragmentShader.includes('layout(location = 1) out highp vec4 gAux;'))
  assert.ok(basicShader.fragmentShader.includes('gAux = vec4(0.0, 0.0, -1.0,'))
  cardFaceMat.dispose()
})
