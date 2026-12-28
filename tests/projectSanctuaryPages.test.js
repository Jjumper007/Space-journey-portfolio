import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as esbuild from 'esbuild'

import {
  AYA_ARBITER,
  DATAHELPER_GRAPH,
  NODES,
  TOUR_STOP_ORDER,
  VALENHACK_GRAPH,
} from '../src/data/portfolioData.js'
import { gameActions, getGameState, worldRef } from '../src/state/gameState.js'
import {
  evaluateScrollTimeline,
  getSanctuaryActTimelineCenter,
} from '../src/state/scrollTimelineMath.js'
import { getSanctuaryActTextZone } from '../src/paint/sanctuaryCameraChoreography.js'
import {
  PAINT_STYLES,
  PAINT_STYLE_IDS,
  paintStyleActions,
} from '../src/paint/paintStyleStore.js'
import {
  CUSHION_MAX_ALLOWED_LUMA,
  buildSanctuaryCushionData,
} from '../src/paint/sanctuaryCushionBuilder.js'
import {
  buildDataHelperGraphModel,
  buildValenHackGraphModel,
} from '../src/paint/worlds/projectGraphsStrokes.js'
import { createGlobalShortcutHandler } from '../src/ui/globalShortcuts.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const PROJECT_IDS = ['aya', 'valenhack', 'datahelper']

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8')
}

function srgbChannelToLinear(c) {
  const v = Math.max(0, Math.min(1, c))
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
}

function relativeLuminance(rgb) {
  return (
    0.2126 * srgbChannelToLinear(rgb[0]) +
    0.7152 * srgbChannelToLinear(rgb[1]) +
    0.0722 * srgbChannelToLinear(rgb[2])
  )
}

function contrastRatio(fgRgb, bgRgb) {
  const l1 = relativeLuminance(fgRgb)
  const l2 = relativeLuminance(bgRgb)
  const lighter = Math.max(l1, l2)
  const darker = Math.min(l1, l2)
  return (lighter + 0.05) / (darker + 0.05)
}

function parseCssColor(value) {
  const trimmed = value.trim()
  const hexMatch = trimmed.match(/^#([0-9a-f]{6})$/i)
  if (hexMatch) {
    const n = parseInt(hexMatch[1], 16)
    return {
      r: ((n >> 16) & 255) / 255,
      g: ((n >> 8) & 255) / 255,
      b: (n & 255) / 255,
      a: 1,
    }
  }
  const rgbaMatch = trimmed.match(
    /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([0-9.]+)\s*)?\)$/i
  )
  if (rgbaMatch) {
    return {
      r: Number(rgbaMatch[1]) / 255,
      g: Number(rgbaMatch[2]) / 255,
      b: Number(rgbaMatch[3]) / 255,
      a: rgbaMatch[4] !== undefined ? Number(rgbaMatch[4]) : 1,
    }
  }
  throw new Error(`Unsupported CSS color value: ${value}`)
}

function compositeOver(fg, bgRgb) {
  const a = fg.a
  return [
    fg.r * a + bgRgb[0] * (1 - a),
    fg.g * a + bgRgb[1] * (1 - a),
    fg.b * a + bgRgb[2] * (1 - a),
  ]
}

function extractCssVar(cssBlock, varName) {
  const escaped = varName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = cssBlock.match(new RegExp(`${escaped}\\s*:\\s*([^;]+);`))
  assert.ok(match, `Missing CSS custom property ${varName}`)
  return match[1].trim()
}

// Compile SanctuaryPage.jsx on the fly while sharing live workspace singletons
// (gameState.js, paintStyleStore.js, portfolioData.js, sanctuaryPageContent.js)
async function loadLiveSanctuaryPageComponent() {
  const sharedSingletons = new Set([
    path.join(ROOT, 'src/state/gameState.js'),
    path.join(ROOT, 'src/paint/paintStyleStore.js'),
    path.join(ROOT, 'src/data/portfolioData.js'),
    path.join(ROOT, 'src/data/sanctuaryPageContent.js'),
    path.join(ROOT, 'src/paint/sanctuaryCameraChoreography.js'),
  ])

  const result = await esbuild.build({
    entryPoints: [path.join(ROOT, 'src/ui/SanctuaryPage.jsx')],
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
  const mod = await import(dataUrl)
  return mod.SanctuaryPage
}

function resetState() {
  worldRef.cameraOverride = null
  gameActions.setUiHidden(false)
  gameActions.focusNode(null)
  gameActions.selectValenRoute(VALENHACK_GRAPH.routes[0].id)
  gameActions.selectDataHelperMode(DATAHELPER_GRAPH.modes[0].id)
  if (typeof gameActions.selectAyaCase === 'function' && AYA_ARBITER?.cases?.[0]?.id) {
    gameActions.selectAyaCase(AYA_ARBITER.cases[0].id)
  }
  paintStyleActions.setPaintStyle('impasto')
}

test('sanctuary-page.css styles project Act 2 translucent pill graph controls, IBM Plex Mono hop readout, pointer passthrough, and mobile layout with zero boxed chrome', () => {
  const css = readText('src/styles/sanctuary-page.css')

  for (const selector of [
    '.sanctuary-prose--compact',
    '.sanctuary-focal.is-exiting',
    '.sanctuary-act-lead',
    '.sanctuary-graph-controls',
    '.sanctuary-prompt-list--graph',
    '.sanctuary-graph-readout',
    '.sanctuary-readout-summary',
    '.sanctuary-readout-hops',
    '.sanctuary-readout-sep',
    '.sanctuary-ext-link',
  ]) {
    assert.ok(css.includes(selector), `sanctuary-page.css must style ${selector}`)
  }

  // Zero stage-tab pills, bottom steppers, opaque readout boxes, scrims, one-sided borders, wide shadows, or backdrop-filter
  assert.equal(/stage-tabs?|stage-stepper|route-trace|narrative-feather/i.test(css), false)
  assert.equal(/(linear|radial|conic)-gradient\s*\(/i.test(css), false)
  assert.equal(/backdrop-filter\s*:/i.test(css), false)
  assert.equal(/border-(left|right|top|bottom)\s*:/i.test(css), false)
  assert.equal(/box-shadow\s*:/i.test(css), false)
  assert.equal(/border\s*:\s*[2-9]px/i.test(css), false)
  assert.equal(/background(?:-color)?\s*:\s*(?:#|rgb\(|var\(--void)/i.test(css), false)

  // Strict pointer-events: none on Act 2 graph control wrappers & bounded fit-content pill controls so 3D graph stays unobstructed
  assert.match(css, /\.sanctuary-graph-controls\s*\{[\s\S]*?pointer-events:\s*none;/m)
  assert.match(css, /\.sanctuary-prompt-list--graph\s*\{[\s\S]*?pointer-events:\s*none;/m)
  assert.match(css, /\.sanctuary-graph-readout\s*\{[\s\S]*?pointer-events:\s*none;/m)
  assert.match(css, /\.sanctuary-prompt-line\s*\{[\s\S]*?width:\s*fit-content;/m)

  // IBM Plex Mono strictly for technical hop/token readouts; Schibsted Grotesk for editorial readout summary
  assert.match(
    css,
    /\.sanctuary-readout-hops\s*\{[\s\S]*?font-family:\s*var\(--font-mono\);[\s\S]*?font-variant-numeric:\s*tabular-nums;/m
  )
  assert.match(
    css,
    /\.sanctuary-readout-summary\s*\{[\s\S]*?font-family:\s*var\(--font-editorial\);/m
  )

  // External link tactile pill affordance, comfortable hit area & reduced-motion support
  assert.match(css, /\.sanctuary-ext-link\s*\{[\s\S]*?min-height:\s*36px;[\s\S]*?border-radius:\s*(?:var\(--radius-pill\)|999px);/m)
  assert.match(css, /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/)
  assert.match(css, /@media\s*\(\s*max-width:\s*768px\s*\)[\s\S]*?\.sanctuary-readout-hops/m)
})

test('AYA, ValenHack, and DataHelper synchronize Acts 0 -> 1 -> 2 1:1 with projectStage, camera textZones, and scroll timeline', () => {
  try {
    for (const id of PROJECT_IDS) {
      for (let act = 0; act <= 2; act++) {
        // Direct focusNode sync
        gameActions.focusNode(id, act)
        const s1 = getGameState()
        assert.equal(s1.focusedNodeId, id)
        assert.equal(s1.sanctuaryAct, act)
        assert.equal(s1.projectStage, act, `${id} focusNode(${act}) must sync projectStage === sanctuaryAct`)
        const expectedZone = id === 'aya' && act === 2 ? 'right' : 'left'
        assert.equal(getSanctuaryActTextZone(id, act), expectedZone, `${id} act ${act} must frame ${expectedZone} negative space`)

        // Continuous scroll timeline sync
        const tCenter = getSanctuaryActTimelineCenter(id, act)
        const sample = evaluateScrollTimeline(tCenter)
        assert.equal(sample.mode, 'sanctuary')
        assert.equal(sample.sanctuaryId, id)
        assert.equal(sample.sanctuaryAct, act)
        gameActions.syncTimelineState(tCenter)
        const s2 = getGameState()
        assert.equal(s2.focusedNodeId, id)
        assert.equal(s2.sanctuaryAct, act)
        assert.equal(s2.projectStage, act)
      }

      // Stepping via setSanctuaryAct keeps projectStage in lockstep
      gameActions.focusNode(id, 0)
      gameActions.setSanctuaryAct(2)
      assert.equal(getGameState().projectStage, 2)
      assert.equal(getGameState().sanctuaryAct, 2)
      gameActions.setSanctuaryAct(1)
      assert.equal(getGameState().projectStage, 1)
      assert.equal(getGameState().sanctuaryAct, 1)
    }
  } finally {
    resetState()
  }
})

test('Act 2 drives all 4 ValenHack citizen routes and all 4 DataHelper dual-index modes into the 20-item 3D graph models with roving keyboard helpers', async () => {
  const {
    PROJECT_SANCTUARY_ACTS,
    getProjectSanctuaryAct,
    getValenRouteHopLabels,
    formatDataHelperModeReadout,
    getNextGraphControlIndex,
  } = await import('../src/data/sanctuaryPageContent.js')

  assert.equal(VALENHACK_GRAPH.routes.length, 4, 'ValenHack must expose 4 citizen route prompts')
  assert.equal(DATAHELPER_GRAPH.modes.length, 4, 'DataHelper must expose 4 dual-index retrieval modes')

  try {
    // ValenHack: all 4 citizen routes drive state + 20-node 3D graph model + readable hop labels
    for (const route of VALENHACK_GRAPH.routes) {
      gameActions.selectValenRoute(route.id)
      assert.equal(getGameState().selectedRouteId, route.id)

      const model = buildValenHackGraphModel(route.id)
      assert.equal(model.nodes.length, 20)
      assert.equal(model.activeRoute.id, route.id)
      const onRouteCount = model.nodes.filter((n) => n.onRoute).length
      assert.equal(onRouteCount, route.path.length, `Route ${route.id} must illuminate all ${route.path.length} hops`)

      const hopLabels = getValenRouteHopLabels(route)
      assert.equal(hopLabels.length, route.path.length)
      assert.ok(hopLabels.every((l) => typeof l === 'string' && l.length > 0))
    }

    // DataHelper: all 4 dual-index retrieval modes drive state + 20-node KG/SQL 3D graph model + mono readout
    const nodeIds = new Set(DATAHELPER_GRAPH.nodes.map((n) => n.id))
    for (const mode of DATAHELPER_GRAPH.modes) {
      gameActions.selectDataHelperMode(mode.id)
      assert.equal(getGameState().selectedDataModeId, mode.id)

      for (const id of mode.highlightPath) {
        assert.ok(nodeIds.has(id), `DataHelper mode ${mode.id} references valid node id "${id}"`)
      }

      const model = buildDataHelperGraphModel(mode.id)
      assert.equal(model.nodes.length, 20)
      assert.equal(model.activeMode.id, mode.id)
      assert.ok(model.nodes.filter((n) => n.highlighted).length >= mode.highlightPath.length)

      const readout = formatDataHelperModeReadout(mode)
      assert.ok(typeof readout === 'string' && readout.length > 8, `Mode ${mode.id} must format a non-empty readout`)
    }

    // Roving keyboard navigation across 4 items
    assert.equal(getNextGraphControlIndex(0, 'ArrowDown', 4), 1)
    assert.equal(getNextGraphControlIndex(3, 'ArrowDown', 4), 0)
    assert.equal(getNextGraphControlIndex(0, 'ArrowUp', 4), 3)
    assert.equal(getNextGraphControlIndex(2, 'Home', 4), 0)
    assert.equal(getNextGraphControlIndex(1, 'End', 4), 3)
    assert.equal(getNextGraphControlIndex(1, 'KeyW', 4), null)

    // Factual Act 1/2/3 content checks
    assert.ok(PROJECT_SANCTUARY_ACTS.valenhack.length === 3)
    assert.ok(PROJECT_SANCTUARY_ACTS.datahelper.length === 3)
    const vhAct1 = getProjectSanctuaryAct('valenhack', 0)
    const vhAct3 = getProjectSanctuaryAct('valenhack', 2)
    assert.match(vhAct1.metrics, /941 pages/)
    assert.match(vhAct1.metrics, /3,839 links/)
    assert.match(vhAct1.metrics, /911 procedures/)
    assert.match(`${vhAct3.body} ${vhAct3.metrics}`, /Alt\+G/)
    assert.match(`${vhAct3.body} ${vhAct3.metrics}`, /bat/i)

    const dhAct1 = getProjectSanctuaryAct('datahelper', 0)
    const dhAct3 = getProjectSanctuaryAct('datahelper', 2)
    assert.match(dhAct1.metrics, /PDF/)
    assert.match(dhAct1.metrics, /XML/)
    assert.match(dhAct1.metrics, /XLS/)
    assert.match(dhAct1.metrics, /WAV/)
    assert.match(`${dhAct3.body} ${dhAct3.metrics}`, /Graph-RAG|hybrid/i)
  } finally {
    resetState()
  }
})

test('ProjectSanctuaryActs source enforces zero stage-tab pills, zero bottom steppers, zero opaque readout boxes, and zero eyebrow above h1', () => {
  const projSrc = readText('src/ui/ProjectSanctuaryActs.jsx')
  const pageSrc = readText('src/ui/SanctuaryPage.jsx')

  assert.match(pageSrc, /ProjectSanctuaryActs/, 'SanctuaryPage.jsx must mount ProjectSanctuaryActs')
  assert.equal(/ProjectSanctuaryInterimAct/.test(pageSrc), false, 'SanctuaryPage.jsx must replace interim project block')

  const h1Idx = projSrc.indexOf('className="sanctuary-headline"')
  const labelIdx = projSrc.indexOf('className="sanctuary-micro-label"')
  assert.ok(h1Idx >= 0 && labelIdx >= 0, 'ProjectSanctuaryActs must render headline and micro-label')
  assert.ok(h1Idx < labelIdx, 'craft-floor ban: h1.sanctuary-headline must precede .sanctuary-micro-label')

  assert.match(projSrc, /onMouseEnter=/)
  assert.match(projSrc, /onFocus=/)
  assert.match(projSrc, /onClick=/)
  assert.match(projSrc, /gameActions\.selectValenRoute/)
  assert.match(projSrc, /gameActions\.selectDataHelperMode/)
  assert.match(projSrc, /IconExternal/)
  assert.match(projSrc, /IconArrowRight/)

  assert.equal(/stage-tab|stage-stepper|Prev stage|Next stage|route-trace|narrative-feather/i.test(projSrc), false)
  assert.equal(/[↗→←↓↑]/.test(projSrc.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '')), false, 'craft-floor: use authored SVG icons, never raw unicode arrows in JSX')
})

test('ProjectSanctuaryActs SSR renders across all 7 Sanctuaries x 3 acts x 5 Paint Styles, live route/mode/arbiter switches, and H clean-canvas toggle', async () => {
  const SanctuaryPage = await loadLiveSanctuaryPageComponent()

  try {
    for (const styleId of PAINT_STYLE_IDS) {
      paintStyleActions.setPaintStyle(styleId)

      for (const node of NODES) {
        for (let act = 0; act <= 2; act++) {
          gameActions.focusNode(node.id, act)
          const html = renderToStaticMarkup(React.createElement(SanctuaryPage))

          assert.match(html, new RegExp(`data-sanctuary="${node.id}"`))
          assert.match(html, new RegExp(`data-act="${act}"`))
          assert.match(html, new RegExp(`data-paint-style="${styleId}"`))
          assert.match(html, new RegExp(`data-zone="${getSanctuaryActTextZone(node.id, act)}"`))

          // Zero legacy boxes/scrims/tabs/steppers in rendered HTML
          assert.equal(/narrative-feather|stage-tab|stage-stepper|route-trace|narrative-meter/.test(html), false)

          if (act === 0) {
            const h1Pos = html.indexOf('<h1 class="sanctuary-headline">')
            const labelPos = html.indexOf('class="sanctuary-micro-label"')
            assert.ok(h1Pos >= 0, `${node.id} Act 1 (${styleId}) must render <h1>`)
            assert.ok(h1Pos < labelPos, `${node.id} Act 1 (${styleId}) must place <h1> before micro-label`)

            const h1Match = html.match(/<h1 class="sanctuary-headline">([\s\S]*?)<\/h1>/)
            assert.ok(h1Match, `${node.id} Act 1 must close <h1>`)
            const h1Inner = h1Match[1]
            assert.match(h1Inner, /class="sanctuary-headline-focal"/, `${node.id} Act 1 must render focal display segment`)
            assert.match(h1Inner, /class="sanctuary-headline-quiet"/, `${node.id} Act 1 must render quiet editorial connector segment`)
            assert.match(h1Inner, /class="sanctuary-emblem-wrap"/, `${node.id} Act 1 must wrap inline emblem inside <h1>`)
            assert.match(h1Inner, new RegExp(`data-emblem="${node.id}"`), `${node.id} Act 1 must embed its bespoke emblem`)
            assert.match(h1Inner, /stroke-width="1\.5"/, `${node.id} Act 1 inline emblem must use 1.5px stroke`)

            // Verify clean word spacing for screen readers once tags are stripped
            const plainHeading = h1Inner.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
            assert.ok(plainHeading.includes(' '), `${node.id} Act 1 screen-reader heading "${plainHeading}" must preserve spaces between words`)
          } else {
            const h2Pos = html.indexOf('<h2 class="sanctuary-act-lead">')
            assert.ok(h2Pos >= 0, `${node.id} act ${act} (${styleId}) must render sculptural <h2 class="sanctuary-act-lead">`)
            const focalPos = html.indexOf('class="sanctuary-focal"')
            const firstProseOrDialoguePos = Math.min(
              ...[
                html.indexOf('class="sanctuary-prose"'),
                html.indexOf('class="sanctuary-dialogue"'),
                html.indexOf('class="sanctuary-graph-controls"'),
              ].filter((idx) => idx >= 0)
            )
            assert.ok(
              focalPos < h2Pos && h2Pos < firstProseOrDialoguePos,
              `${node.id} act ${act} must open with <h2 class="sanctuary-act-lead"> before prose/controls (zero eyebrow above h2)`
            )
          }

          if (html.includes('class="sanctuary-metrics"')) {
            assert.match(html, /class="sanctuary-metric-token"/, `${node.id} act ${act} metrics must render structured tabular tokens`)
          }

          if (node.id === 'aya' && act === 0) {
            assert.match(html, /https:\/\/github\.com\/Jjumper007\/ValenTech-Junction/)
            assert.match(html, /Junction 2026/)
            assert.match(html, /Tieto Challenge/)
          }
          if (node.id === 'aya' && act === 2) {
            assert.equal(html.includes('sanctuary-ext-link'), false, 'AYA GitHub link renders on Act 1 only')
            assert.match(html, /evidence\.json/)
          }

          if (node.id === 'aya' && act === 1) {
            const tabMatches = html.match(/role="tab"/g) || []
            assert.equal(tabMatches.length, 4, 'AYA Act 2 must render 4 real Junction challenge PR tabs')
            assert.match(html, /class="sanctuary-readout-hops"/)
            assert.match(html, /class="sanctuary-readout-summary"/)
          }

          if (node.id === 'valenhack' && act === 0) {
            assert.match(html, /https:\/\/github\.com\/Jjumper007\/ValenHack/)
            assert.match(html, /GitHub/)
          }
          if (node.id === 'valenhack' && act === 2) {
            assert.equal(html.includes('sanctuary-ext-link'), false, 'ValenHack GitHub link renders on Act 1 only (not duplicated on Act 3)')
          }

          if (node.id === 'valenhack' && act === 1) {
            const tabMatches = html.match(/role="tab"/g) || []
            assert.equal(tabMatches.length, 4, 'ValenHack Act 2 must render 4 route tabs')
            assert.match(html, /class="sanctuary-readout-hops"/)
          }

          if (node.id === 'datahelper' && act === 1) {
            const tabMatches = html.match(/role="tab"/g) || []
            assert.equal(tabMatches.length, 4, 'DataHelper Act 2 must render 4 retrieval mode tabs')
            assert.match(html, /class="sanctuary-readout-hops"/)
            assert.match(html, /class="sanctuary-readout-summary"/)
          }

          if (node.id === 'python-ai' && act === 2) {
            const tabMatches = html.match(/role="tab"/g) || []
            assert.equal(tabMatches.length, 6, 'Python & AI Act 3 must render 6 Companion Robot prompts')
          }

          const finalStopId = TOUR_STOP_ORDER[TOUR_STOP_ORDER.length - 1]
          const hasScrollCue = html.includes('class="sanctuary-scroll-cue"')
          assert.equal(
            hasScrollCue,
            !(node.id === finalStopId && act === 2),
            `Scroll micro-cue visibility mismatch on ${node.id} act ${act} (finalStop=${finalStopId})`
          )
        }
      }
    }

    // Live route & mode switch updates rendered SSR readout
    gameActions.focusNode('valenhack', 1)
    gameActions.selectValenRoute('ora')
    const vhOraHtml = renderToStaticMarkup(React.createElement(SanctuaryPage))
    assert.match(vhOraHtml, /Distintivo Residente ORA/)

    gameActions.focusNode('datahelper', 1)
    gameActions.selectDataHelperMode('multimodal-tether')
    const dhMultiHtml = renderToStaticMarkup(React.createElement(SanctuaryPage))
    assert.match(dhMultiHtml, /PDF|WAV/)

    // Clean-canvas H shortcut hides all 2D UI (App.jsx gates AudioToggle & SanctuaryPage on !state.uiHidden)
    const handleGlobalShortcuts = createGlobalShortcutHandler({ getActiveElement: () => null })
    gameActions.startExperience(false)
    gameActions.focusNode('valenhack', 1)
    const handled = handleGlobalShortcuts({ code: 'KeyH', key: 'h', preventDefault() {} })
    assert.equal(handled, true)
    assert.equal(getGameState().uiHidden, true)
    const appSrc = readText('src/App.jsx')
    assert.match(appSrc, /state\.started && !state\.uiHidden && <AudioToggle \/>/)
    assert.match(appSrc, /state\.started && !state\.uiHidden && state\.focusedNodeId && <SanctuaryPage \/>/)
  } finally {
    resetState()
  }
})

test('WCAG AA contrast (>= 4.5:1 readout/prompts/links, >= 3:1 headline) holds across all 5 Paint Styles and both flagship project cushions', () => {
  const tokensCss = readText('src/styles/tokens.css')
  const css = readText('src/styles/sanctuary-page.css')

  const baseBlock = css.match(/\.sanctuary-page\s*\{([\s\S]*?)\}/)[1]
  const wcBlock = css.match(/\.sanctuary-page\[data-paint-style='watercolour'\]\s*\{([\s\S]*?)\}/)[1]

  const baseInks = {
    headline: parseCssColor(extractCssVar(tokensCss, '--ink-primary')),
    body: parseCssColor(extractCssVar(baseBlock, '--sanctuary-ink-body')),
    readout: parseCssColor(extractCssVar(baseBlock, '--sanctuary-ink-muted')),
    prompt: parseCssColor(extractCssVar(baseBlock, '--sanctuary-ink-prompt')),
  }
  const wcInks = {
    headline: parseCssColor(extractCssVar(wcBlock, '--sanctuary-ink-primary')),
    body: parseCssColor(extractCssVar(wcBlock, '--sanctuary-ink-body')),
    readout: parseCssColor(extractCssVar(wcBlock, '--sanctuary-ink-muted')),
    prompt: parseCssColor(extractCssVar(wcBlock, '--sanctuary-ink-prompt')),
  }

  for (const styleId of PAINT_STYLE_IDS) {
    const bg = PAINT_STYLES[styleId].composite.uCanvas
    const inks = styleId === 'watercolour' ? wcInks : baseInks
    assert.ok(contrastRatio(compositeOver(inks.headline, bg), bg) >= 3.0)
    assert.ok(contrastRatio(compositeOver(inks.body, bg), bg) >= 4.5)
    assert.ok(contrastRatio(compositeOver(inks.readout, bg), bg) >= 4.5)
    assert.ok(contrastRatio(compositeOver(inks.prompt, bg), bg) >= 4.5)
  }

  for (const id of PROJECT_IDS) {
    const cushion = buildSanctuaryCushionData(id)
    const maxLuma = Math.max(cushion.luminanceRange.max, CUSHION_MAX_ALLOWED_LUMA)
    const bg = [maxLuma, maxLuma, maxLuma]
    for (const inks of [baseInks, wcInks]) {
      assert.ok(contrastRatio(compositeOver(inks.readout, bg), bg) >= 4.5, `${id} mono readout contrast >= 4.5:1`)
      assert.ok(contrastRatio(compositeOver(inks.prompt, bg), bg) >= 4.5, `${id} prompt line contrast >= 4.5:1`)
    }
  }
})
