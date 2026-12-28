import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as esbuild from 'esbuild'

import { PAINT_STYLES, PAINT_STYLE_IDS } from '../src/paint/paintStyleStore.js'
import {
  CUSHION_MAX_ALLOWED_LUMA,
  buildSanctuaryCushionData,
} from '../src/paint/sanctuaryCushionBuilder.js'
import { getSanctuaryActTextZone } from '../src/paint/sanctuaryCameraChoreography.js'
import { NODES, ROBOT_QA } from '../src/data/portfolioData.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

const DISCIPLINE_IDS = ['origins', 'tech', 'python-ai', 'data-science']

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
  throw new Error(`Unsupported CSS color token value: ${value}`)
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

test('frameless sanctuary-page.css replaces narrative.css and removes temporary legacy plaque/brass aliases from tokens.css', () => {
  assert.equal(
    fs.existsSync(path.join(ROOT, 'src/styles/narrative.css')),
    false,
    'src/styles/narrative.css must be deleted'
  )
  assert.equal(
    fs.existsSync(path.join(ROOT, 'src/styles/sanctuary-page.css')),
    true,
    'src/styles/sanctuary-page.css must exist'
  )

  const appCss = readText('src/styles/app.css')
  assert.match(appCss, /@import '\.\/sanctuary-page\.css';/, 'app.css must import sanctuary-page.css')
  assert.equal(/narrative\.css/.test(appCss), false, 'app.css must not import narrative.css')

  const tokensCss = readText('src/styles/tokens.css')
  for (const legacyAlias of [
    '--surface-scrim',
    '--surface-plaque',
    '--surface-plaque-strong',
    '--surface-plaque-soft',
    '--border-brass',
    '--border-brass-strong',
    '--accent-brass',
    '--accent-warm',
    '--text-display-sector',
    '--text-display-project',
  ]) {
    assert.equal(
      tokensCss.includes(legacyAlias),
      false,
      `tokens.css must remove retired alias or avoided glossary token ${legacyAlias}`
    )
  }
  assert.match(tokensCss, /--text-display-sanctuary:\s*clamp\(/, 'tokens.css must define canonical --text-display-sanctuary')
})

test('sanctuary-page.css enforces sculptural multi-plane craft-floor rules: translucent hairline pills, zero scrims/plaques, zero one-sided bars, zero backdrop-filter', () => {
  const tokensCss = readText('src/styles/tokens.css')
  const css = readText('src/styles/sanctuary-page.css')

  // All canonical class hooks & sculptural Act 1-3 selectors must be styled
  for (const selector of [
    '.sanctuary-page',
    '.sanctuary-focal',
    '.sanctuary-focal.is-exiting',
    "[data-zone='left']",
    "[data-zone='right']",
    '.sanctuary-headline',
    '.sanctuary-headline-focal',
    '.sanctuary-headline-quiet',
    '.sanctuary-emblem-wrap',
    '.sanctuary-emblem',
    '.sanctuary-act-lead',
    '.sanctuary-subline',
    '.sanctuary-micro-label',
    '.sanctuary-subtitle',
    '.sanctuary-prose',
    '.sanctuary-prose--answer',
    '.sanctuary-metrics',
    '.sanctuary-metric-token',
    '.sanctuary-dialogue',
    '.sanctuary-prompt-list',
    '.sanctuary-prompt-line',
    '.sanctuary-prompt-indicator',
    '.sanctuary-prompt-text',
    '.sanctuary-dialogue-answer',
    '.sanctuary-readout-summary',
    '.sanctuary-scroll-cue',
    '.sanctuary-ext-link',
  ]) {
    assert.ok(css.includes(selector), `sanctuary-page.css must style ${selector}`)
  }

  // Zero dark column gradient curtains, zero opaque cards/plaques, zero glassmorphism, zero gradient text, zero one-sided borders, zero wide box-shadows
  assert.equal(/narrative-feather/i.test(css), false, 'must contain zero .narrative-feather scrims')
  assert.equal(/(linear|radial|conic)-gradient\s*\(/i.test(css), false, 'must contain zero gradient scrims or gradient text')
  assert.equal(/backdrop-filter\s*:/i.test(css), false, 'must contain zero backdrop-filter')
  assert.equal(/background-clip\s*:\s*text/i.test(css), false, 'must contain zero gradient text')
  assert.equal(/border-(left|right|top|bottom)\s*:/i.test(css), false, 'craft-floor ban: zero one-sided border bars or box divider borders')
  assert.equal(/box-shadow\s*:/i.test(css), false, 'craft-floor: declare elevation once on pills (1px hairline border only, no box-shadow)')
  assert.equal(/border\s*:\s*[2-9]px/i.test(css), false, 'must contain zero heavy box borders (> 1px)')

  // Allow only subtle translucent pill fills (alpha <= 0.14) — strictly ban opaque cards/plaques & dark scrim fills
  const bgDecls = [...css.matchAll(/(?:background(?:-color)?|--sanctuary-pill-bg[^:]*)\s*:\s*([^;]+);/gi)]
  for (const [, val] of bgDecls) {
    const trimmed = val.trim()
    if (/^(transparent|none|var\(--sanctuary-pill-bg)/i.test(trimmed)) continue
    const rgba = trimmed.match(/^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9.]+)\s*\)$/i)
    assert.ok(rgba, `Disallowed opaque or dark background value in sanctuary-page.css: ${trimmed}`)
    assert.ok(Number(rgba[4]) <= 0.14, `Translucent pill fill alpha (${rgba[4]}) must stay <= 0.14 (zero opaque cards/plaques)`)
  }

  // Full-viewport pointer pass-through & <= 34vw focal measure keeping 80%+ painted canvas open
  assert.match(css, /\.sanctuary-page\s*\{[\s\S]*?position:\s*fixed;[\s\S]*?inset:\s*0;[\s\S]*?pointer-events:\s*none;/m)
  assert.match(css, /\.sanctuary-focal\s*\{[\s\S]*?max-width:\s*min\(490px,\s*34vw\);[\s\S]*?pointer-events:\s*none;/m)
  assert.match(css, /\.sanctuary-focal\.is-exiting\s*\{[\s\S]*?pointer-events:\s*none;[\s\S]*?animation:\s*sanctuaryActExit/m)

  // Tactile translucent hairline pills for interactive controls (fit-content + pointer-events: auto + 1px border + pill radius + crisp :active pressed states)
  assert.match(
    css,
    /\.sanctuary-prompt-line\s*\{[\s\S]*?pointer-events:\s*auto;[\s\S]*?width:\s*fit-content;[\s\S]*?border-radius:\s*(?:var\(--radius-pill\)|999px);[\s\S]*?border:\s*1px\s+solid/m
  )
  assert.match(
    css,
    /\.sanctuary-ext-link\s*\{[\s\S]*?pointer-events:\s*auto;[\s\S]*?width:\s*fit-content;[\s\S]*?border-radius:\s*(?:var\(--radius-pill\)|999px);[\s\S]*?border:\s*1px\s+solid/m
  )
  assert.match(css, /\.sanctuary-prompt-line:active\s*\{/, 'must define tactile :active pressed state on .sanctuary-prompt-line')
  assert.match(css, /\.sanctuary-ext-link:active\s*\{/, 'must define tactile :active pressed state on .sanctuary-ext-link')
  assert.match(css, /\.sanctuary-emblem\s+\*\s*\{[\s\S]*?vector-effect:\s*non-scaling-stroke;/m, 'must enforce non-scaling-stroke on inline SVG emblem primitives')

  // Multi-plane parallax transforms & reduced-motion / coarse-pointer zeroing
  assert.match(css, /var\(--headline-px,\s*0px\)/)
  assert.match(css, /var\(--emblem-px,\s*0px\)/)
  assert.match(css, /var\(--prose-px,\s*0px\)/)
  assert.match(css, /@media\s*\(\s*pointer:\s*coarse\s*\)/)

  // Typography craft floor: Schibsted Grotesk display/editorial, IBM Plex Mono tabular-nums metrics, tracking >= -0.04em, display <= 6rem
  assert.match(css, /\.sanctuary-headline\s*\{[\s\S]*?font-family:\s*var\(--font-display\);[\s\S]*?font-size:\s*var\(--text-display-sanctuary\);[\s\S]*?text-wrap:\s*balance;/m)
  assert.match(css, /\.sanctuary-act-lead\s*\{[\s\S]*?font-family:\s*var\(--font-display\);[\s\S]*?text-wrap:\s*balance;/m)
  const trackingMatch = css.match(/\.sanctuary-headline\s*\{[\s\S]*?letter-spacing:\s*(-?[0-9.]+)em;/m)
  assert.ok(trackingMatch, '.sanctuary-headline must declare em letter-spacing')
  assert.ok(
    Number(trackingMatch[1]) >= -0.04,
    `.sanctuary-headline tracking (${trackingMatch[1]}em) must respect -0.04em craft floor`
  )
  const leadTrackingMatch = css.match(/\.sanctuary-act-lead\s*\{[\s\S]*?letter-spacing:\s*(-?[0-9.]+)em;/m)
  assert.ok(leadTrackingMatch, '.sanctuary-act-lead must declare em letter-spacing')
  assert.ok(
    Number(leadTrackingMatch[1]) >= -0.04,
    `.sanctuary-act-lead tracking (${leadTrackingMatch[1]}em) must respect -0.04em craft floor`
  )
  const displayMaxMatch = tokensCss.match(/--text-display-sanctuary:\s*clamp\([^,]+,[^,]+,\s*([0-9.]+)rem\);/)
  assert.ok(displayMaxMatch, '--text-display-sanctuary must use rem-capped clamp()')
  assert.ok(Number(displayMaxMatch[1]) <= 6.0, `--text-display-sanctuary max size (${displayMaxMatch[1]}rem) must be <= 6rem`)

  const introDisplayMatch = tokensCss.match(/--text-display-intro:\s*clamp\(\s*2\.75rem,\s*5\.8vw,\s*5\.15rem\s*\);/)
  assert.ok(introDisplayMatch, '--text-display-intro must be aligned to clamp(2.75rem, 5.8vw, 5.15rem) (<= 6rem)')

  assert.match(css, /\.sanctuary-metrics\s*\{[\s\S]*?font-family:\s*var\(--font-mono\);[\s\S]*?font-variant-numeric:\s*tabular-nums;/m)
  assert.match(css, /\.sanctuary-readout-summary\s*\{[\s\S]*?font-family:\s*var\(--font-editorial\);/m)

  // Reduced motion & responsive mobile anchoring without clipping
  assert.match(css, /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/)
  assert.match(css, /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)[\s\S]*?\.sanctuary-focal\.is-exiting[\s\S]*?display:\s*none;/m)
  assert.match(css, /@media\s*\(\s*max-width:\s*768px\s*\)/)
  assert.match(css, /@media\s*\(\s*max-width:\s*768px\s*\)[\s\S]*?\.sanctuary-focal[\s\S]*?bottom:\s*calc\(var\(--safe-bottom\)\s*\+\s*48px\)/m)

  // Zero static-exclusion forbidden tokens in all Sanctuary Page UI & CSS files
  const forbidden = /\b(shutter|photo[-_ ]?capture|screenshot|snapshot|polaroid|painting[-_ ]?album|album|localStorage|sessionStorage|indexedDB|toDataURL|toBlob|downloadCanvas)\b/i
  for (const rel of [
    'src/ui/SanctuaryEmblems.jsx',
    'src/ui/SanctuaryPage.jsx',
    'src/ui/DisciplineSanctuaryActs.jsx',
    'src/ui/ProjectSanctuaryActs.jsx',
    'src/styles/sanctuary-page.css',
    'src/styles/tokens.css',
  ]) {
    assert.equal(forbidden.test(readText(rel)), false, `${rel} must contain zero static-exclusion forbidden tokens`)
  }
})

test('WCAG AA contrast (>= 4.5:1 body/metrics/prompts, >= 3:1 large display) holds across all 5 Paint Styles and all 4 discipline Sanctuary cushions', () => {
  const tokensCss = readText('src/styles/tokens.css')
  const css = readText('src/styles/sanctuary-page.css')

  const baseBlockMatch = css.match(/\.sanctuary-page\s*\{([\s\S]*?)\}/)
  assert.ok(baseBlockMatch, 'sanctuary-page.css must define base .sanctuary-page custom properties')
  const baseBlock = baseBlockMatch[1]

  const wcBlockMatch = css.match(/\.sanctuary-page\[data-paint-style='watercolour'\]\s*\{([\s\S]*?)\}/)
  assert.ok(wcBlockMatch, "sanctuary-page.css must tune ink tokens for [data-paint-style='watercolour']")
  const wcBlock = wcBlockMatch[1]

  const rootPrimaryHex = extractCssVar(tokensCss, '--ink-primary')
  const baseInks = {
    headline: parseCssColor(rootPrimaryHex),
    body: parseCssColor(extractCssVar(baseBlock, '--sanctuary-ink-body')),
    metrics: parseCssColor(extractCssVar(baseBlock, '--sanctuary-ink-muted')),
    prompt: parseCssColor(extractCssVar(baseBlock, '--sanctuary-ink-prompt')),
  }
  const watercolourInks = {
    headline: parseCssColor(extractCssVar(wcBlock, '--sanctuary-ink-primary')),
    body: parseCssColor(extractCssVar(wcBlock, '--sanctuary-ink-body')),
    metrics: parseCssColor(extractCssVar(wcBlock, '--sanctuary-ink-muted')),
    prompt: parseCssColor(extractCssVar(wcBlock, '--sanctuary-ink-prompt')),
  }

  // 1. Verify against all 5 Paint Style canvas grounds (sRGB)
  for (const styleId of PAINT_STYLE_IDS) {
    const bg = PAINT_STYLES[styleId].composite.uCanvas
    const inks = styleId === 'watercolour' ? watercolourInks : baseInks

    const headlineRatio = contrastRatio(compositeOver(inks.headline, bg), bg)
    const bodyRatio = contrastRatio(compositeOver(inks.body, bg), bg)
    const metricsRatio = contrastRatio(compositeOver(inks.metrics, bg), bg)
    const promptRatio = contrastRatio(compositeOver(inks.prompt, bg), bg)

    assert.ok(headlineRatio >= 3.0, `${styleId} headline contrast ${headlineRatio.toFixed(2)}:1 must be >= 3.0:1`)
    assert.ok(bodyRatio >= 4.5, `${styleId} body contrast ${bodyRatio.toFixed(2)}:1 must be >= 4.5:1`)
    assert.ok(metricsRatio >= 4.5, `${styleId} metrics contrast ${metricsRatio.toFixed(2)}:1 must be >= 4.5:1`)
    assert.ok(promptRatio >= 4.5, `${styleId} resting prompt contrast ${promptRatio.toFixed(2)}:1 must be >= 4.5:1`)
  }

  // 2. Verify against every discipline Sanctuary's atmospheric silhouette cushion max luminance & worst-case cap
  for (const id of DISCIPLINE_IDS) {
    const cushion = buildSanctuaryCushionData(id)
    const maxLuma = Math.max(cushion.luminanceRange.max, CUSHION_MAX_ALLOWED_LUMA)
    const bg = [maxLuma, maxLuma, maxLuma]
    for (const [label, inks] of [
      ['default', baseInks],
      ['watercolour', watercolourInks],
    ]) {
      const bodyRatio = contrastRatio(compositeOver(inks.body, bg), bg)
      const promptRatio = contrastRatio(compositeOver(inks.prompt, bg), bg)
      assert.ok(
        bodyRatio >= 4.5,
        `${id} (${label}) cushion body contrast ${bodyRatio.toFixed(2)}:1 must be >= 4.5:1`
      )
      assert.ok(
        promptRatio >= 4.5,
        `${id} (${label}) cushion prompt contrast ${promptRatio.toFixed(2)}:1 must be >= 4.5:1`
      )
    }
  }
})

test('all 4 discipline Sanctuaries define 3 airy factual acts synced with camera textZones and single-side Companion Robot dialogue', async () => {
  assert.equal(
    fs.existsSync(path.join(ROOT, 'src/ui/SpatialNarrative.jsx')),
    false,
    'Legacy src/ui/SpatialNarrative.jsx must be deleted'
  )

  const { DISCIPLINE_SANCTUARY_ACTS } = await import('../src/data/sanctuaryPageContent.js')

  for (const id of DISCIPLINE_IDS) {
    const acts = DISCIPLINE_SANCTUARY_ACTS[id]
    assert.ok(Array.isArray(acts) && acts.length === 3, `${id} must define exactly 3 acts`)
    assert.ok(acts[0].headline && acts[0].subtitle, `${id} Act 1 must define headline and subtitle`)
    assert.ok(acts[1].body, `${id} Act 2 must define primary factual story beat`)
    if (id === 'python-ai') {
      assert.equal(acts[2].kind, 'companion-dialogue', 'python-ai Act 3 must drive Companion Robot dialogue')
    } else {
      assert.ok(acts[2].body && acts[2].metrics, `${id} Act 3 must define closing insight and mono metrics`)
    }

    for (let actIdx = 0; actIdx < 3; actIdx++) {
      const zone = getSanctuaryActTextZone(id, actIdx)
      assert.ok(zone === 'left' || zone === 'right', `${id} act ${actIdx} must resolve to left or right textZone`)
    }
  }

  // Verify core English portfolio facts are preserved faithfully across all 4 discipline Sanctuaries
  const originsText = JSON.stringify(DISCIPLINE_SANCTUARY_ACTS.origins)
  assert.match(originsText, /thirteen|13/i)
  assert.match(originsText, /perseverance/i)
  assert.match(originsText, /basketball/i)
  assert.match(originsText, /music production/i)
  assert.match(originsText, /DAW/)

  const techText = JSON.stringify(DISCIPLINE_SANCTUARY_ACTS.tech)
  assert.match(techText, /React/)
  assert.match(techText, /Three\.js/)
  assert.match(techText, /GLSL/)
  assert.match(techText, /Python/)
  assert.match(techText, /SQL/)

  const pyText = JSON.stringify(DISCIPLINE_SANCTUARY_ACTS['python-ai'])
  assert.match(pyText, /Universitat Politècnica de València|UPV/)
  assert.match(pyText, /RAG/)

  const dsText = JSON.stringify(DISCIPLINE_SANCTUARY_ACTS['data-science'])
  assert.match(dsText, /Centinela/)
  assert.match(dsText, /77%/)
  assert.match(dsText, /86%/)
  assert.match(dsText, /624/)
  assert.match(dsText, /158/)
  assert.match(dsText, /Rothermel/)
  assert.match(dsText, /WindNinja/)
  assert.match(dsText, /wildfire/i)
  assert.match(dsText, /topographic/i)

  assert.equal(ROBOT_QA.length, 6, 'Companion Robot must expose all 6 Q&A prompts including AYA at Junction 2026')
  assert.equal(NODES.filter((n) => n.kind === 'sector').length, 4)
  assert.equal(NODES.filter((n) => n.kind === 'project').length, 3)
})

test('SanctuaryPage and DisciplineSanctuaryActs render frameless DOM contract, keyboard Companion Robot Q&A, zero eyebrow above h1, and canonical glossary', async () => {
  const { getNextRobotPromptIndex } = await import('../src/data/sanctuaryPageContent.js')
  const { gameActions } = await import('../src/state/gameState.js')
  const { paintStyleActions } = await import('../src/paint/paintStyleStore.js')
  const pageSrc = readText('src/ui/SanctuaryPage.jsx')
  const actsSrc = readText('src/ui/DisciplineSanctuaryActs.jsx')
  const appSrc = readText('src/App.jsx')

  assert.match(appSrc, /SanctuaryPage/, 'App.jsx must mount SanctuaryPage')
  assert.equal(/SpatialNarrative/.test(appSrc), false, 'App.jsx must not reference SpatialNarrative')

  // Behavioral SSR verification of frameless SanctuaryPage + DisciplineSanctuaryActs DOM contract
  const { SanctuaryPage } = await loadLiveJsxModule('src/ui/SanctuaryPage.jsx')
  try {
    paintStyleActions.setPaintStyle('watercolour')
    gameActions.focusNode('origins', 0)
    const originsAct1Html = renderToStaticMarkup(React.createElement(SanctuaryPage))
    assert.match(originsAct1Html, /class="sanctuary-page"/)
    assert.match(originsAct1Html, /data-zone="left"/)
    assert.match(originsAct1Html, /data-paint-style="watercolour"/)
    assert.match(originsAct1Html, /class="sanctuary-focal"/)
    assert.match(originsAct1Html, /class="sanctuary-scroll-cue"/)

    const h1Idx = originsAct1Html.indexOf('<h1 class="sanctuary-headline">')
    const labelIdx = originsAct1Html.indexOf('class="sanctuary-micro-label"')
    assert.ok(h1Idx >= 0 && labelIdx >= 0, 'Act 1 must render headline and sanctuary micro-label')
    assert.ok(
      h1Idx < labelIdx,
      'craft-floor ban: h1.sanctuary-headline must render BEFORE .sanctuary-micro-label (never an eyebrow above h1)'
    )

    // Single-side Companion Robot ARIA contract on Python & AI Act 3
    gameActions.focusNode('python-ai', 2)
    gameActions.selectRobotQuestion(1)
    const robotHtml = renderToStaticMarkup(React.createElement(SanctuaryPage))
    assert.match(robotHtml, /class="sanctuary-dialogue"/)
    assert.match(robotHtml, /data-sanctuary-interactive="true"/)
    assert.match(robotHtml, /role="tablist"/)
    assert.match(robotHtml, /aria-orientation="vertical"/)
    assert.match(robotHtml, /aria-label="Companion Robot prompts"/)
    assert.equal((robotHtml.match(/role="tab"/g) || []).length, 6)
    assert.match(robotHtml, /role="tabpanel"/)
    assert.match(robotHtml, /aria-live="polite"/)
    assert.match(robotHtml, /id="robot-tab-1"[^>]*aria-selected="true"/)
    assert.equal(robotHtml.includes(ROBOT_QA[1].answer), true, 'active Companion Robot answer must render in tabpanel')
  } finally {
    gameActions.selectRobotQuestion(0)
    gameActions.focusNode(null)
    paintStyleActions.setPaintStyle('impasto')
  }

  // Behavioral roving-focus keyboard checks for Companion Robot prompts
  assert.equal(getNextRobotPromptIndex(0, 'ArrowDown', 6), 1)
  assert.equal(getNextRobotPromptIndex(5, 'ArrowDown', 6), 0)
  assert.equal(getNextRobotPromptIndex(0, 'ArrowUp', 6), 5)
  assert.equal(getNextRobotPromptIndex(2, 'Home', 6), 0)
  assert.equal(getNextRobotPromptIndex(2, 'End', 6), 5)
  assert.equal(getNextRobotPromptIndex(2, 'KeyW', 6), null)

  // Zero legacy chrome or forbidden synonyms
  const combined = `${pageSrc}\n${actsSrc}`
  assert.equal(/narrative-feather|FREQUENCY_TICKS|narrative-meter|narrative-bottom|Back to flight|Next Sanctuary/.test(combined), false)
  assert.equal(/Companion Drone|Robot Companion/.test(combined), false)
  assert.equal(/aria-label="[^"]*\b(Sector|Planet|Filter)\b/i.test(combined), false)
})

async function loadLiveJsxModule(relPath) {
  const sharedSingletons = new Set([
    path.join(ROOT, 'src/state/gameState.js'),
    path.join(ROOT, 'src/paint/paintStyleStore.js'),
    path.join(ROOT, 'src/data/portfolioData.js'),
    path.join(ROOT, 'src/data/sanctuaryPageContent.js'),
    path.join(ROOT, 'src/paint/sanctuaryCameraChoreography.js'),
    path.join(ROOT, 'src/state/pointerReactivity.js'),
  ])

  const result = await esbuild.build({
    entryPoints: [path.join(ROOT, relPath)],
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

test('SanctuaryEmblems exports seven bespoke uniform 1.5px non-scaling-stroke geometric inline SVG emblems with zero emojis or sketch filters', async () => {
  const emblemPath = path.join(ROOT, 'src/ui/SanctuaryEmblems.jsx')
  assert.equal(fs.existsSync(emblemPath), true, 'src/ui/SanctuaryEmblems.jsx must exist')

  const src = readText('src/ui/SanctuaryEmblems.jsx')
  assert.equal(/feTurbulence|<filter|loose-sketch|doodle/i.test(src), false, 'emblems must contain zero sketch/doodle filters')
  assert.equal(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(src), false, 'emblems must contain zero unicode emoji')

  const mod = await loadLiveJsxModule('src/ui/SanctuaryEmblems.jsx')
  const expectedIds = ['origins', 'tech', 'python-ai', 'aya', 'data-science', 'valenhack', 'datahelper']
  assert.deepEqual(Array.from(mod.SANCTUARY_EMBLEM_IDS), expectedIds)
  assert.ok(mod.SANCTUARY_EMBLEM_META, 'must export SANCTUARY_EMBLEM_META')

  const renderedShapes = new Set()
  for (const id of expectedIds) {
    assert.ok(mod.SANCTUARY_EMBLEM_META[id], `SANCTUARY_EMBLEM_META must define metadata for ${id}`)
    const svg = renderToStaticMarkup(
      React.createElement(mod.SanctuaryEmblem, { sanctuaryId: id, className: 'test-hook' })
    )
    assert.match(svg, /^<svg\b/, `${id} emblem must render an inline <svg>`)
    assert.match(svg, /stroke-width="1\.5"/, `${id} emblem must use uniform 1.5px stroke`)
    assert.match(svg, /fill="none"/, `${id} emblem must use fill="none"`)
    assert.match(svg, /stroke="currentColor"/, `${id} emblem must inherit currentColor`)
    assert.match(svg, /stroke-linecap="round"/, `${id} emblem must use round linecap`)
    assert.match(svg, /stroke-linejoin="round"/, `${id} emblem must use round linejoin`)
    assert.match(svg, /aria-hidden="true"/, `${id} emblem must be aria-hidden`)
    assert.match(svg, /focusable="false"/, `${id} emblem must set focusable="false"`)
    assert.match(svg, /test-hook/, `${id} emblem must forward className`)

    // Every stroked shape primitive must set vector-effect="non-scaling-stroke" so stroke renders uniformly 1.5px at any headline size
    const primitives = [...svg.matchAll(/<(path|circle|polygon|polyline|line|rect|ellipse)\b[^>]*>/g)]
    assert.ok(primitives.length >= 3, `${id} emblem must render geometric vector primitives`)
    for (const [tag] of primitives) {
      assert.match(
        tag,
        /vector-effect="non-scaling-stroke"/,
        `${id} emblem primitive ${tag} must set vector-effect="non-scaling-stroke"`
      )
    }

    const inner = svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')
    renderedShapes.add(inner)
  }

  assert.equal(renderedShapes.size, 7, 'all 7 Sanctuaries must have visually distinct geometric SVG emblems')
})

test('all 7 Sanctuaries expose sculptural Act 1 headlineSegments (focal + quiet + emblem), Acts 2-3 lead headings, and literal structured metricItems', async () => {
  const {
    DISCIPLINE_SANCTUARY_IDS,
    PROJECT_SANCTUARY_IDS,
    DISCIPLINE_SANCTUARY_ACTS,
    PROJECT_SANCTUARY_ACTS,
  } = await import('../src/data/sanctuaryPageContent.js')

  const expectedMetricsByAct = {
    'origins:2': ['13y start', 'Python', 'SQL', 'DAW Hz'],
    'tech:2': ['React', 'Three.js', 'GLSL', 'Python', 'SQL'],
    'python-ai:1': ['UPV Data Science', 'Python', 'RAG'],
    'data-science:2': ['77% free-fire', '86% free-path', '158 fires', '30 m', 'Python/Numba'],
    'aya:0': ['Junction 2026', '3/4 green PRs broken', '2,500+ rule sweep', '15 false alarms dropped'],
    'aya:2': ['51 reviewer tests', '16 kept K*.cs', 'sha256 evidence.json', '0 auto-approvals'],
    'valenhack:0': ['941 pages', '3,839 links', '911 procedures', 'BFS', 'Alt+G'],
    'valenhack:2': ['Alt+G', 'Web Speech', 'Shadow DOM', '0 hallucinated URLs'],
    'datahelper:0': ['PDF', 'XML', 'XLS', 'WAV', '12 KG + 8 SQL'],
    'datahelper:2': ['PDF', 'XLS', 'WAV', 'Graph-RAG + SQL'],
  }

  const allEntries = [
    ...DISCIPLINE_SANCTUARY_IDS.map((id) => [id, DISCIPLINE_SANCTUARY_ACTS[id]]),
    ...PROJECT_SANCTUARY_IDS.map((id) => [id, PROJECT_SANCTUARY_ACTS[id]]),
  ]
  assert.equal(allEntries.length, 7)

  for (const [id, acts] of allEntries) {
    assert.equal(acts.length, 3, `${id} must have 3 acts`)

    // Act 1: word-scale contrast + inline geometric emblem
    const act1 = acts[0]
    assert.ok(Array.isArray(act1.headlineSegments) && act1.headlineSegments.length >= 3, `${id} Act 1 must define headlineSegments`)
    const focalSegments = act1.headlineSegments.filter((s) => s.tone === 'focal' && typeof s.text === 'string' && s.text.trim().length > 0)
    const quietSegments = act1.headlineSegments.filter((s) => s.tone === 'quiet' && typeof s.text === 'string' && s.text.trim().length > 0)
    const emblemSegments = act1.headlineSegments.filter((s) => s.type === 'emblem')
    assert.ok(focalSegments.length >= 1, `${id} Act 1 must include at least one focal display segment`)
    assert.ok(quietSegments.length >= 1, `${id} Act 1 must include at least one quiet editorial connector segment`)
    assert.equal(emblemSegments.length, 1, `${id} Act 1 must include exactly one inline emblem segment`)
    assert.equal(emblemSegments[0].sanctuaryId, id, `${id} Act 1 emblem segment must match its Sanctuary id`)

    // Acts 2 & 3: concise sculptural display lead-in heading
    for (const actIdx of [1, 2]) {
      const lead = acts[actIdx].lead
      assert.ok(typeof lead === 'string' && lead.trim().length >= 4 && lead.trim().length <= 40, `${id} act ${actIdx} must define concise sculptural lead heading`)
      assert.equal(/\b(Sector|Planet|Filter|Robot Companion|Companion Drone)\b/i.test(lead), false, `${id} act ${actIdx} lead must use canonical glossary vocabulary`)
    }

    // Structured tabular metricItems compared against independent literal spec expectations
    for (let actIdx = 0; actIdx < 3; actIdx++) {
      const key = `${id}:${actIdx}`
      if (expectedMetricsByAct[key]) {
        assert.deepEqual(
          Array.from(acts[actIdx].metricItems || []),
          expectedMetricsByAct[key],
          `${key} metricItems must match expected structured tabular tokens`
        )
      }
    }
  }
})

test('computeSanctuaryParallaxVars maps pointer offsets (±6px headline, ±10px emblem, ±3px prose), clamps bounds, and zeroes under suppression', async () => {
  const mod = await loadLiveJsxModule('src/ui/SanctuaryPage.jsx')
  assert.equal(typeof mod.computeSanctuaryParallaxVars, 'function', 'SanctuaryPage must export computeSanctuaryParallaxVars')

  // Active pointer within bounds
  const active = mod.computeSanctuaryParallaxVars({
    headlineX: -6,
    headlineY: 6,
    emblemX: -10,
    emblemY: 10,
    proseX: -3,
    proseY: 3,
    suppressed: false,
  })
  assert.equal(active['--headline-px'], '-6.00px')
  assert.equal(active['--headline-py'], '6.00px')
  assert.equal(active['--emblem-px'], '-10.00px')
  assert.equal(active['--emblem-py'], '10.00px')
  assert.equal(active['--prose-px'], '-3.00px')
  assert.equal(active['--prose-py'], '3.00px')

  // Out-of-bounds clamping safety
  const clamped = mod.computeSanctuaryParallaxVars({
    headlineX: 99,
    headlineY: -99,
    emblemX: 99,
    emblemY: -99,
    proseX: 99,
    proseY: -99,
    suppressed: false,
  })
  assert.equal(clamped['--headline-px'], '6.00px')
  assert.equal(clamped['--headline-py'], '-6.00px')
  assert.equal(clamped['--emblem-px'], '10.00px')
  assert.equal(clamped['--emblem-py'], '-10.00px')
  assert.equal(clamped['--prose-px'], '3.00px')
  assert.equal(clamped['--prose-py'], '-3.00px')

  // Suppression / reduced-motion / coarse pointer zeroing
  for (const [ptr, opts] of [
    [{ headlineX: 5, headlineY: -5, emblemX: 9, emblemY: -9, proseX: 2, proseY: -2, suppressed: true }, {}],
    [{ headlineX: 5, headlineY: -5, emblemX: 9, emblemY: -9, proseX: 2, proseY: -2, suppressed: false }, { prefersReducedMotion: true }],
    [{ headlineX: 5, headlineY: -5, emblemX: 9, emblemY: -9, proseX: 2, proseY: -2, suppressed: false }, { isCoarsePointer: true }],
    [null, {}],
  ]) {
    const zeroed = mod.computeSanctuaryParallaxVars(ptr, opts)
    for (const key of ['--headline-px', '--headline-py', '--emblem-px', '--emblem-py', '--prose-px', '--prose-py']) {
      assert.equal(zeroed[key], '0px', `${key} must be 0px when suppressed/disabled`)
    }
  }
})
