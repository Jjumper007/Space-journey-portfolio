import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as esbuild from 'esbuild'
import * as THREE from 'three'

import { MAIN_FLIGHT_CURVE } from '../src/state/flightCurve.js'
import {
  CHAPTER_RAIL_STOPS,
  SCROLL_SPACER_VH,
  getSanctuaryActTimelineCenter,
} from '../src/state/scrollTimelineMath.js'
import { gameActions, getGameState } from '../src/state/gameState.js'
import { createGlobalShortcutHandler } from '../src/ui/globalShortcuts.js'
import { STROKE_BODY, STROKE_FACING, unpackStrokeFlags } from '../src/paint/strokeCloud.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8')
}

function makeKeyEvent(overrides = {}) {
  let prevented = false
  return {
    code: '',
    key: '',
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    repeat: false,
    target: null,
    preventDefault() {
      prevented = true
    },
    get defaultPrevented() {
      return prevented
    },
    ...overrides,
  }
}

async function loadJsxModule(relEntry, sharedSingletonRelPaths = []) {
  const sharedSingletons = new Set(sharedSingletonRelPaths.map((p) => path.join(ROOT, p)))

  const result = await esbuild.build({
    entryPoints: [path.join(ROOT, relEntry)],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    packages: 'external',
    plugins: [
      {
        name: 'share-live-singletons',
        setup(build) {
          build.onResolve({ filter: /^\./ }, (args) => {
            const resolved = path.resolve(args.resolveDir, args.path)
            if (sharedSingletons.has(resolved)) {
              return { path: pathToFileURL(resolved).href, external: true }
            }
            return null
          })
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

test('ChapterRail SSR renders all 8 chapter stops with accessible labels, active location tracking, and pure helper clamps', async () => {
  const {
    ChapterRail,
    computeRailFillScale,
    formatChapterStopAriaLabel,
  } = await loadJsxModule('src/ui/ChapterRail.jsx', [
    'src/state/gameState.js',
    'src/state/scrollTimelineMath.js',
  ])

  // Pure helper invariants
  assert.equal(computeRailFillScale(-0.5), 0)
  assert.equal(computeRailFillScale(0), 0)
  assert.equal(computeRailFillScale(0.42), 0.42)
  assert.equal(computeRailFillScale(1.75), 1)
  assert.equal(computeRailFillScale(Number.NaN), 0)
  assert.equal(computeRailFillScale(Number.POSITIVE_INFINITY), 0)

  assert.equal(formatChapterStopAriaLabel(null), '')
  assert.equal(formatChapterStopAriaLabel(CHAPTER_RAIL_STOPS[0]), '00 Threshold')
  assert.equal(formatChapterStopAriaLabel(CHAPTER_RAIL_STOPS[1]), '01 Origins')

  try {
    gameActions.startExperience(false)
    assert.equal(CHAPTER_RAIL_STOPS.length, 8)

    // Initial Threshold state (activeChapterId === 'entry-portal')
    const html0 = renderToStaticMarkup(React.createElement(ChapterRail))
    assert.match(html0, /<nav id="rail" class="chapter-rail" aria-label="Portfolio chapters">/)
    assert.match(html0, /<div class="chapter-rail-track" aria-hidden="true">/)
    assert.match(html0, /<i class="chapter-rail-fill" style="transform:scaleY\(0\)"><\/i>/)
    assert.match(html0, /<ol class="chapter-rail-list">/)

    // Every stop renders with exact index, title, data-chapter, aria-label, and monotonic top%
    const decodedHtml0 = html0.replace(/&amp;/g, '&')
    for (const stop of CHAPTER_RAIL_STOPS) {
      const topPct = `${(stop.scrollProgress * 100).toFixed(3)}%`
      assert.equal(decodedHtml0.includes(`data-chapter="${stop.id}"`), true, `Missing stop ${stop.id}`)
      assert.equal(
        decodedHtml0.includes(`aria-label="${formatChapterStopAriaLabel(stop)}"`),
        true,
        `Missing aria-label for ${stop.id}`
      )
      assert.equal(
        decodedHtml0.includes(`style="top:${topPct}"`),
        true,
        `Stop ${stop.id} must position at top:${topPct}`
      )
      assert.equal(decodedHtml0.includes(`>${stop.numberLabel}<`), true)
    }

    // Exactly one active button with aria-current="location"
    assert.equal((html0.match(/aria-current="location"/g) || []).length, 1)
    assert.match(
      html0,
      /class="chapter-rail-stop is-active"[^>]*aria-current="location"[^>]*data-chapter="entry-portal"/
    )

    // Stepping to AYA and DataHelper shifts active indicator cleanly
    for (const targetId of ['origins', 'aya', 'datahelper']) {
      gameActions.syncTimelineState(getSanctuaryActTimelineCenter(targetId, 0))
      assert.equal(getGameState().activeChapterId, targetId)
      const html = renderToStaticMarkup(React.createElement(ChapterRail))
      assert.equal((html.match(/aria-current="location"/g) || []).length, 1)
      assert.match(
        html,
        new RegExp(
          `class="chapter-rail-stop is-active"[^>]*aria-current="location"[^>]*data-chapter="${targetId}"`
        )
      )
    }

    // Source wiring guard: narrow selector + rAF scaleY fill (zero 60fps React re-renders)
    const railSrc = readText('src/ui/ChapterRail.jsx')
    assert.match(railSrc, /useGameSelector\(\s*\(s\)\s*=>\s*s\.activeChapterId\s*\)/)
    assert.equal(/useGameState\s*\(/.test(railSrc), false)
    assert.match(railSrc, /requestAnimationFrame/)
    assert.match(railSrc, /scaleY\(/)
    assert.match(railSrc, /gameActions\.scrollToChapter\(\s*stop\.id\s*,\s*0\s*\)/)
  } finally {
    gameActions.syncTimelineState(0)
    gameActions.focusNode(null)
  }
})

test('chapter-rail.css upholds frameless editorial craft floor, safe-area anchoring, keyboard focus, mobile compaction, and reduced-motion', () => {
  const appCss = readText('src/styles/app.css')
  assert.match(appCss, /@import\s+['"]\.\/chapter-rail\.css['"];/)

  const css = readText('src/styles/chapter-rail.css')

  // Right safe-area anchoring & hairline 1px vertical track + GPU-composited scaleY fill
  assert.match(css, /\.chapter-rail\s*\{[\s\S]*?position:\s*fixed;[\s\S]*?right:\s*calc\([\s\S]*?var\(--safe-right\)\)/)
  assert.match(css, /\.chapter-rail-track\s*\{[\s\S]*?width:\s*1px;/)
  assert.match(css, /\.chapter-rail-fill\s*\{[\s\S]*?transform-origin:\s*top center;[\s\S]*?will-change:\s*transform;/)

  // Strictly frameless, borderless chrome: zero glassmorphism blur or card box-shadow
  assert.equal(/backdrop-filter/i.test(css), false, 'chapter-rail.css must not use glassmorphic backdrop-filter')
  assert.equal(/box-shadow/i.test(css), false, 'chapter-rail.css must remain frameless without card box-shadow')

  // Typography & neutral ink tokens: IBM Plex Mono tabular-nums + Schibsted Grotesk editorial title
  assert.match(css, /\.chapter-rail-num\s*\{[\s\S]*?font-family:\s*var\(--font-mono\);[\s\S]*?font-variant-numeric:\s*tabular-nums;/)
  assert.match(css, /\.chapter-rail-title\s*\{[\s\S]*?font-family:\s*var\(--font-editorial\);/)
  assert.match(css, /color:\s*var\(--ink-primary\);/)
  assert.match(css, /outline:\s*2px solid var\(--focus-ring\);/)

  // Mobile layout keeps dots clear of bottom sanctuary reading zone & hides labels
  assert.match(css, /@media\s*\(\s*max-width:\s*768px\s*\)\s*\{[\s\S]*?\.chapter-rail-label\s*\{\s*display:\s*none;\s*\}/)

  // Reduced-motion accessibility path disables transitions and scale transforms
  assert.match(css, /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)\s*\{[\s\S]*?transition:\s*none;/)
})

test('globalShortcuts [ and ] step across all Chapter Rail stops with boundary clamping, uiHidden support, and editable/modifier guards', () => {
  let mockState = {
    started: false,
    uiHidden: false,
    activeChapterId: CHAPTER_RAIL_STOPS[0].id,
  }
  const calls = []
  const mockActions = {
    scrollToChapter(stopId, actIndex = 0) {
      calls.push({ stopId, actIndex })
      mockState = { ...mockState, activeChapterId: stopId }
    },
  }
  let activeEl = null
  const handler = createGlobalShortcutHandler({
    getState: () => mockState,
    actions: mockActions,
    getActiveElement: () => activeEl,
  })

  // Before started: [ and ] do nothing
  const beforeEv = makeKeyEvent({ code: 'BracketRight', key: ']' })
  assert.equal(handler(beforeEv), false)
  assert.equal(calls.length, 0)
  assert.equal(beforeEv.defaultPrevented, false)

  // Start experience & step forward across all 8 stops via ]
  mockState = { ...mockState, started: true }
  for (let i = 1; i < CHAPTER_RAIL_STOPS.length; i++) {
    const ev = makeKeyEvent({ code: 'BracketRight', key: ']' })
    assert.equal(handler(ev), true)
    assert.equal(ev.defaultPrevented, true)
    assert.equal(mockState.activeChapterId, CHAPTER_RAIL_STOPS[i].id)
  }
  assert.equal(mockState.activeChapterId, 'datahelper')

  // Clamps cleanly at final stop
  const clampEndEv = makeKeyEvent({ code: 'BracketRight', key: ']' })
  assert.equal(handler(clampEndEv), true)
  assert.equal(mockState.activeChapterId, 'datahelper')

  // Works even while Clean Canvas uiHidden is true, and accepts key-only synthetic events
  mockState = { ...mockState, uiHidden: true }
  const prevEv = makeKeyEvent({ key: '[' })
  assert.equal(handler(prevEv), true)
  assert.equal(prevEv.defaultPrevented, true)
  assert.equal(mockState.activeChapterId, 'valenhack')

  // Step all the way back to index 0 and verify lower clamp at 'entry-portal'
  for (let i = 0; i < CHAPTER_RAIL_STOPS.length + 2; i++) {
    assert.equal(handler(makeKeyEvent({ code: 'BracketLeft', key: '[' })), true)
  }
  assert.equal(mockState.activeChapterId, 'entry-portal')

  // Modifier keys, shift, repeat, and editable focus are strictly ignored
  const prevCount = calls.length
  assert.equal(handler(makeKeyEvent({ code: 'BracketRight', key: '}', shiftKey: true })), false)
  assert.equal(handler(makeKeyEvent({ code: 'BracketRight', key: ']', ctrlKey: true })), false)
  assert.equal(handler(makeKeyEvent({ code: 'BracketRight', key: ']', metaKey: true })), false)
  assert.equal(handler(makeKeyEvent({ code: 'BracketRight', key: ']', altKey: true })), false)
  assert.equal(handler(makeKeyEvent({ code: 'BracketRight', key: ']', repeat: true })), false)
  assert.equal(
    handler(makeKeyEvent({ code: 'BracketRight', key: ']', target: { tagName: 'INPUT' } })),
    false
  )
  activeEl = { tagName: 'TEXTAREA' }
  assert.equal(handler(makeKeyEvent({ code: 'BracketLeft', key: '[' })), false)
  activeEl = null
  assert.equal(calls.length, prevCount)
})

test('App.jsx wires #scroll spacer, fixed .viewport-stage, passive DOM scroll listener, and !state.uiHidden gating for ChapterRail', async () => {
  const appSrc = readText('src/App.jsx')
  const tokensCss = readText('src/styles/tokens.css')

  // Native DOM scroll spacer (#scroll) + fixed .viewport-stage + pan-y touchAction
  assert.match(appSrc, /SCROLL_SPACER_VH/)
  assert.match(appSrc, /id="scroll"/)
  assert.match(appSrc, /className="scroll-spacer"/)
  assert.match(appSrc, /height:\s*`\$\{SCROLL_SPACER_VH\}vh`/)
  assert.match(appSrc, /className="viewport-stage"/)
  assert.match(appSrc, /style=\{\{\s*touchAction:\s*'pan-y'\s*\}\}/)

  // Scroll lock on pre-start / deterministic shot + passive window scroll sync
  assert.match(appSrc, /is-scroll-locked/)
  assert.match(appSrc, /window\.addEventListener\(\s*'scroll'\s*,\s*readDomScroll\s*,\s*\{\s*passive:\s*true\s*\}\s*\)/)
  assert.match(appSrc, /gameActions\.setScrollTargetFromDom\(\s*normalized\s*\)/)

  // Strict !state.uiHidden gating across ChapterRail, AudioToggle, and SanctuaryPage
  assert.match(appSrc, /state\.started\s*&&\s*!state\.uiHidden\s*&&\s*<AudioToggle\s*\/>/)
  assert.match(
    appSrc,
    /state\.started\s*&&\s*!state\.uiHidden\s*&&\s*!state\.activeShot\s*&&\s*<ChapterRail\s*\/>/
  )
  assert.match(
    appSrc,
    /state\.started\s*&&\s*!state\.uiHidden\s*&&\s*state\.focusedNodeId\s*&&\s*<SanctuaryPage\s*\/>/
  )

  // tokens.css styles native scroll spacer, fixed viewport-stage, and is-scroll-locked
  assert.equal(SCROLL_SPACER_VH, 2200)
  assert.match(tokensCss, /\.scroll-spacer\s*\{[\s\S]*?pointer-events:\s*none;/)
  assert.match(tokensCss, /\.viewport-stage\s*\{[\s\S]*?position:\s*fixed;[\s\S]*?touch-action:\s*pan-y;/)
  assert.match(tokensCss, /html\.is-scroll-locked,\s*body\.is-scroll-locked\s*\{[\s\S]*?overflow:\s*hidden\s*!important;/)

  // JSX compilation check
  for (const rel of ['src/App.jsx', 'src/ui/ChapterRail.jsx', 'src/paint/PaintedMainFlightLine.jsx']) {
    const out = await esbuild.transform(readText(rel), { loader: 'jsx', format: 'esm' })
    assert.ok(out.code && out.code.length > 0, `${rel} must transform cleanly`)
  }
})

test('PaintedMainFlightLine builds 900-segment ribbon, GLSL3 2-attachment MRT additive shader, and 580-stroke painterly sheath', async () => {
  const {
    MAIN_FLIGHT_RIBBON_SEGMENTS,
    buildMainFlightRibbonGeometry,
    createMainFlightRibbonMaterial,
    buildMainFlightSheathGeometry,
  } = await loadJsxModule('src/paint/PaintedMainFlightLine.jsx', [
    'src/state/flightCurve.js',
    'src/state/gameState.js',
    'src/paint/paintStyleStore.js',
    'src/paint/strokeCloud.js',
    'src/paint/strokeScatter.js',
  ])

  // 1. 900-segment luminous camera-facing ribbon geometry invariants
  assert.equal(MAIN_FLIGHT_RIBBON_SEGMENTS, 900)
  const ribbonGeo = buildMainFlightRibbonGeometry(MAIN_FLIGHT_CURVE, MAIN_FLIGHT_RIBBON_SEGMENTS)
  try {
    const pos = ribbonGeo.getAttribute('position')
    const tang = ribbonGeo.getAttribute('aTangent')
    const side = ribbonGeo.getAttribute('aSideSign')
    const arcL = ribbonGeo.getAttribute('aArcLength')
    const arcU = ribbonGeo.getAttribute('aArcU')
    const index = ribbonGeo.getIndex()

    assert.equal(pos.count, 2 * (MAIN_FLIGHT_RIBBON_SEGMENTS + 1))
    assert.equal(pos.itemSize, 3)
    assert.equal(tang.count, pos.count)
    assert.equal(tang.itemSize, 3)
    assert.equal(side.count, pos.count)
    assert.equal(side.itemSize, 1)
    assert.equal(arcL.count, pos.count)
    assert.equal(arcU.count, pos.count)
    assert.equal(index.count, MAIN_FLIGHT_RIBBON_SEGMENTS * 6)

    // Bounding sphere & Entry Corridor -> Inner Universe span
    assert.ok(ribbonGeo.boundingSphere && Number.isFinite(ribbonGeo.boundingSphere.radius))
    assert.ok(ribbonGeo.boundingSphere.radius > 100)
    assert.ok(pos.getZ(0) > 0, 'Ribbon must originate in the +Z Entry Corridor')
    assert.ok(pos.getZ(pos.count - 1) < -100, 'Ribbon must sweep deep into the -Z Sanctuary Fan')

    // Monotonicity, unit tangents, alternating side signs, zero NaN across all 1,802 vertices
    let prevL = -1
    let prevU = -1
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i)
      const py = pos.getY(i)
      const pz = pos.getZ(i)
      const tx = tang.getX(i)
      const ty = tang.getY(i)
      const tz = tang.getZ(i)
      const s = side.getX(i)
      const l = arcL.getX(i)
      const u = arcU.getX(i)

      assert.ok(Number.isFinite(px) && Number.isFinite(py) && Number.isFinite(pz))
      assert.ok(Number.isFinite(tx) && Number.isFinite(ty) && Number.isFinite(tz))
      const tLen = Math.hypot(tx, ty, tz)
      assert.ok(Math.abs(tLen - 1) < 1e-4, `Vertex ${i} tangent not unit length (${tLen})`)
      assert.equal(s, i % 2 === 0 ? -1 : 1)
      assert.ok(l >= prevL - 1e-5, `aArcLength regressed at vertex ${i}`)
      assert.ok(u >= prevU - 1e-6, `aArcU regressed at vertex ${i}`)
      prevL = l
      prevU = u
    }
    assert.ok(Math.abs(arcU.getX(0)) < 1e-6)
    assert.ok(Math.abs(arcU.getX(pos.count - 1) - 1) < 1e-6)
    assert.ok(Math.abs(arcL.getX(pos.count - 1) - MAIN_FLIGHT_CURVE.totalLength) < 1e-3)
  } finally {
    ribbonGeo.dispose()
  }

  // 2. Native WebGL2 GLSL3 2-attachment MRT additive ShaderMaterial invariants
  const ribbonMat = createMainFlightRibbonMaterial(MAIN_FLIGHT_CURVE.totalLength)
  try {
    assert.equal(ribbonMat.glslVersion, THREE.GLSL3)
    assert.equal(ribbonMat.userData.__mrtPatched, true)
    assert.equal(ribbonMat.transparent, true)
    assert.equal(ribbonMat.depthWrite, false)
    assert.equal(ribbonMat.depthTest, true)
    assert.equal(ribbonMat.toneMapped, false)
    assert.equal(ribbonMat.side, THREE.DoubleSide)
    assert.equal(ribbonMat.blending, THREE.CustomBlending)
    assert.equal(ribbonMat.blendSrc, THREE.OneFactor)
    assert.equal(ribbonMat.blendDst, THREE.OneFactor)

    // GLSL3 2-attachment MRT contract & zero-contour aux output
    assert.match(ribbonMat.fragmentShader, /layout\(location\s*=\s*0\)\s*out\s+highp\s+vec4\s+gColor;/)
    assert.match(ribbonMat.fragmentShader, /layout\(location\s*=\s*1\)\s*out\s+highp\s+vec4\s+gAux;/)
    assert.match(ribbonMat.fragmentShader, /gAux\s*=\s*vec4\(0\.0\);/)

    // Entry Portal -Z iris aperture clipping & cursor-pluck ringing physics
    assert.match(ribbonMat.fragmentShader, /vWorld\.z\s*<\s*0\.0\s*&&\s*uPortalClipActive\s*>\s*0\.5/)
    assert.match(ribbonMat.fragmentShader, /uPortalApertureRadius/)
    assert.match(ribbonMat.vertexShader, /uCursorActive/)
    assert.match(ribbonMat.vertexShader, /uCursorEnergy/)
    assert.match(ribbonMat.vertexShader, /uRayOrigin/)
    assert.match(ribbonMat.vertexShader, /uRayDir/)
    assert.match(ribbonMat.vertexShader, /uHeadL/)

    for (const key of [
      'uTime',
      'uRadius',
      'uMinPx',
      'uRayOrigin',
      'uRayDir',
      'uCursorActive',
      'uCursorEnergy',
      'uHeadL',
      'uTotalLength',
      'uCameraPos',
      'uPortalClipActive',
      'uPortalApertureRadius',
      'uFocusDim',
      'uOpacity',
      'uGoldBoost',
    ]) {
      assert.ok(key in ribbonMat.uniforms, `Ribbon material missing uniform ${key}`)
    }
    assert.equal(ribbonMat.uniforms.uTotalLength.value, MAIN_FLIGHT_CURVE.totalLength)
  } finally {
    ribbonMat.dispose()
  }

  // 3. Companion 580-stroke painterly StrokeCloud sheath invariants
  const sheathGeo = buildMainFlightSheathGeometry(MAIN_FLIGHT_CURVE)
  try {
    const aPosPart = sheathGeo.getAttribute('aPosPart')
    const aStyle = sheathGeo.getAttribute('aStyle')
    assert.equal(sheathGeo.instanceCount, 580)
    assert.equal(aPosPart.count, 580)
    assert.equal(aStyle.count, 580)

    let corridorCount = 0
    let innerCount = 0
    let goldLeafCount = 0

    for (let i = 0; i < 580; i++) {
      const x = aPosPart.getX(i)
      const y = aPosPart.getY(i)
      const z = aPosPart.getZ(i)
      assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z))

      const flags = unpackStrokeFlags(aStyle.getW(i))
      assert.equal(flags.facing, STROKE_FACING.RIBBON)
      assert.equal(flags.unlit, true)
      if (flags.body === STROKE_BODY.GOLD_LEAF) goldLeafCount++

      if (flags.portalClip) {
        innerCount++
        assert.ok(z <= 0.5, `portalClip=true sheath stroke ${i} should lie on inner -Z side (z=${z})`)
      } else {
        corridorCount++
        assert.ok(z >= -0.5, `portalClip=false sheath stroke ${i} should lie in +Z Entry Corridor (z=${z})`)
      }
    }

    assert.equal(corridorCount, 54, 'Entry Corridor (+Z) sheath must emit 36 + 18 = 54 unclipped strokes')
    assert.equal(innerCount, 526, 'Inner Universe (-Z) sheath must emit 380 + 146 = 526 portal-clipped strokes')
    assert.equal(goldLeafCount, 416, 'Gold-leaf core liner sheath must emit 36 + 380 = 416 GOLD_LEAF strokes')
  } finally {
    sheathGeo.dispose()
  }

  // 4. Scene mount wiring check in CoreLaserCross.jsx
  const coreSrc = readText('src/scene/CoreLaserCross.jsx')
  assert.match(coreSrc, /<PaintedMainFlightLine[\s\S]*?flightCurve=\{MAIN_FLIGHT_CURVE\}/)
})
