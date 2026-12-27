import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as esbuild from 'esbuild'

import {
  PAINT_STYLES,
  PAINT_STYLE_IDS,
  getPaintStyleState,
  paintRuntimeRef,
  paintStyleActions,
  stepPaintRuntime,
  subscribePaintStyle,
} from '../src/paint/paintStyleStore.js'
import { NODES, PROFILE } from '../src/data/portfolioData.js'
import { gameActions, getGameState, worldRef } from '../src/state/gameState.js'
import {
  POINTER_PLANE_MAX_PX,
  resetPointerReactivity,
  stepPointerReactivity,
  updatePointerTarget,
} from '../src/state/pointerReactivity.js'
import { createGlobalShortcutHandler } from '../src/ui/globalShortcuts.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8')
}

function listFiles(relDir, ext) {
  const dir = path.join(ROOT, relDir)
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(ext))
    .map((f) => path.join(relDir, f))
}

let cachedIntroModulePromise = null
function loadIntroScreenModule() {
  if (!cachedIntroModulePromise) {
    cachedIntroModulePromise = esbuild
      .build({
        entryPoints: [path.join(ROOT, 'src/ui/IntroScreen.jsx')],
        bundle: true,
        write: false,
        format: 'esm',
        platform: 'node',
        jsx: 'automatic',
        packages: 'external',
        plugins: [
          {
            name: 'resolve-runtime-singletons',
            setup(build) {
              build.onResolve({ filter: /^[^./]/ }, (args) => {
                if (args.path.startsWith('file:')) return null
                return { path: import.meta.resolve(args.path), external: true }
              })
              build.onResolve({ filter: /^\.+\/.*\.js$/ }, (args) => ({
                path: pathToFileURL(path.resolve(args.resolveDir, args.path)).href,
                external: true,
              }))
            },
          },
        ],
      })
      .then((result) => {
        const code = result.outputFiles[0].text
        const dataUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`
        return import(dataUrl)
      })
  }
  return cachedIntroModulePromise
}

test('all 5 Paint Styles transition paintRuntimeRef uniforms live without geometry rebuild or flight state loss', () => {
  const expected = [
    { id: 'impasto', label: 'Impasto' },
    { id: 'swirl', label: 'Swirl' },
    { id: 'palette-knife', label: 'Palette Knife' },
    { id: 'watercolour', label: 'Watercolour' },
    { id: 'gold-leaf', label: 'Gold Leaf' },
  ]

  assert.deepEqual(
    PAINT_STYLE_IDS.map((id) => ({ id, label: PAINT_STYLES[id].label })),
    expected
  )

  worldRef.shipPosition.set(18.5, 4.2, -112.0)
  worldRef.shipSpeed = 11.2
  worldRef.scrollProgress = 0.42
  worldRef.navMode = 'free'
  const beforePos = worldRef.shipPosition.toArray()
  const beforeUiState = getGameState()

  const observed = []
  const unsubscribe = subscribePaintStyle(() => {
    observed.push(getPaintStyleState().styleId)
  })

  try {
    paintStyleActions.setPaintStyle('impasto')
    stepPaintRuntime(0.016, beforePos, NODES, null, true)
    assert.ok(paintRuntimeRef.strokeUniforms.uRelief > 1.0, 'Impasto should have thick oil relief')
    assert.equal(paintRuntimeRef.strokeUniforms.uWash, 0)

    assert.equal(paintStyleActions.setPaintStyle('swirl'), true)
    stepPaintRuntime(0.016, beforePos, NODES, null, true)
    assert.ok(paintRuntimeRef.strokeUniforms.uSwirlAmp >= 0.8)
    assert.ok(paintRuntimeRef.strokeUniforms.uTwoTone > 0.6)

    assert.equal(paintStyleActions.setPaintStyle('palette-knife'), true)
    stepPaintRuntime(0.016, beforePos, NODES, null, true)
    assert.equal(paintRuntimeRef.strokeUniforms.uKnifeBias, 1.0)
    assert.ok(paintRuntimeRef.strokeUniforms.uTwoTone >= 0.72)
    assert.ok(paintRuntimeRef.strokeUniforms.uStreak >= 0.45)

    assert.equal(paintStyleActions.setPaintStyle('watercolour'), true)
    stepPaintRuntime(0.016, beforePos, NODES, null, true)
    assert.equal(paintRuntimeRef.strokeUniforms.uWash, 1.0)
    assert.equal(paintRuntimeRef.compositeUniforms.uWarmPaper, 1.0)
    assert.ok(paintRuntimeRef.compositeUniforms.uImpastoRelief < 0.35)

    assert.equal(paintStyleActions.setPaintStyle('gold-leaf'), true)
    stepPaintRuntime(0.016, beforePos, NODES, null, true)
    assert.equal(paintRuntimeRef.strokeUniforms.uGoldBoost, 1.0)
    assert.ok(paintRuntimeRef.strokeUniforms.uGloss >= 0.6)

    assert.equal(paintStyleActions.cyclePaintStyle(1), true)
    assert.equal(getPaintStyleState().styleId, 'impasto')
    stepPaintRuntime(1 / 60, beforePos, NODES, null, false)
    assert.ok(
      paintRuntimeRef.strokeUniforms.uGoldBoost < 1.0 &&
        paintRuntimeRef.strokeUniforms.uGoldBoost > PAINT_STYLES.impasto.stroke.uGoldBoost,
      '60fps step should smoothly damp uniforms rather than snapping abruptly'
    )
    stepPaintRuntime(0.016, beforePos, NODES, null, true)

    assert.deepEqual(observed.slice(-5), [
      'swirl',
      'palette-knife',
      'watercolour',
      'gold-leaf',
      'impasto',
    ])

    assert.deepEqual(worldRef.shipPosition.toArray(), beforePos)
    assert.equal(worldRef.shipSpeed, 11.2)
    assert.equal(worldRef.scrollProgress, 0.42)
    assert.equal(worldRef.navMode, 'free')
    assert.equal(getGameState(), beforeUiState)
  } finally {
    unsubscribe()
    paintStyleActions.setPaintStyle('impasto')
    stepPaintRuntime(0.016, [0, 1.4, 36], NODES, null, true)
  }
})

test('explicit exclusion: zero photo-capture, shutter flash, or personal painting album UI/storage in src/ui and src/styles', () => {
  const files = [...listFiles('src/ui', '.jsx'), ...listFiles('src/styles', '.css')]
  const forbiddenPatterns = [
    /\bshutter\b/i,
    /\bphoto[-_ ]?capture\b/i,
    /\bscreenshot\b/i,
    /\bsnapshot\b/i,
    /\bpolaroid\b/i,
    /\bpainting[-_ ]?album\b/i,
    /\balbum\b/i,
    /\blocalStorage\b/,
    /\bsessionStorage\b/,
    /\bindexedDB\b/i,
    /\btoDataURL\b/,
    /\btoBlob\b/,
    /\bdownloadCanvas\b/i,
  ]

  for (const relPath of files) {
    const content = readText(relPath)
    for (const pattern of forbiddenPatterns) {
      assert.equal(
        pattern.test(content),
        false,
        `${relPath} must not contain excluded photo-capture/album pattern ${pattern}`
      )
    }
  }
})

test('unified Schibsted Grotesk + IBM Plex Mono neutral light ink design system with zero serif stacks, brass/parchment chrome, or backdrop-filter', () => {
  const html = readText('index.html')
  const tokensCss = readText('src/styles/tokens.css')
  const introCss = readText('src/styles/intro.css')
  const audioToggleCss = readText('src/styles/audio-toggle.css')
  const sanctuaryPageCss = readText('src/styles/sanctuary-page.css')

  assert.equal(
    fs.existsSync(path.join(ROOT, 'src/styles/hud.css')),
    false,
    'src/styles/hud.css must be deleted'
  )
  assert.equal(
    fs.existsSync(path.join(ROOT, 'src/styles/narrative.css')),
    false,
    'src/styles/narrative.css must be deleted'
  )

  assert.match(html, /#0b0a10/i, 'index.html theme-color should use deep void charcoal #0b0a10')
  assert.match(html, /Painted Worlds/, 'index.html title should reflect Painted Worlds')
  assert.match(html, /schibsted-grotesk-latin\.woff2/, 'index.html should preload Schibsted Grotesk')
  assert.match(html, /ibm-plex-mono-400-latin\.woff2/, 'index.html should preload IBM Plex Mono')
  assert.equal(/d4a662|f4ecd8/i.test(html), false, 'index.html must not carry legacy brass or parchment colors')

  assert.match(tokensCss, /--void-bg:\s*#0b0a10/i)
  assert.match(tokensCss, /--ink-primary:\s*#f4f6fa/i)
  assert.match(tokensCss, /--font-display:\s*'Schibsted Grotesk'/)
  assert.match(tokensCss, /--font-editorial:\s*'Schibsted Grotesk'/)
  assert.match(tokensCss, /--font-mono:\s*'IBM Plex Mono'/)

  assert.equal(
    /Iowan Old Style|Palatino Linotype|Book Antiqua|\bGeorgia\b/i.test(tokensCss),
    false,
    'tokens.css must replace classic serif display stacks with Schibsted Grotesk'
  )
  assert.equal(
    /#f4ecd8|#d4a662/i.test(tokensCss),
    false,
    'tokens.css must replace antique parchment #f4ecd8 and brass #d4a662 with crisp neutral light ink'
  )
  assert.equal(
    /\.ember-emblem\b/.test(tokensCss),
    false,
    'tokens.css must remove .ember-emblem ornament'
  )

  for (const styleId of PAINT_STYLE_IDS) {
    assert.match(
      tokensCss,
      new RegExp(`\\.paint-swatch\\[data-style='${styleId}'\\]`),
      `tokens.css must define tactile swatch for ${styleId}`
    )
  }

  for (const alias of [
    '--surface-scrim',
    '--accent-brass',
    '--accent-warm',
    '--border-brass',
    '--border-brass-strong',
    '--surface-plaque',
    '--surface-plaque-soft',
    '--surface-plaque-strong',
  ]) {
    assert.equal(
      tokensCss.includes(alias),
      false,
      `tokens.css must remove retired narrative.css alias ${alias}`
    )
  }

  // Intro display heading uses --font-display & --text-display-intro token (<= 6rem, tracking >= -0.04em)
  const introNameRule = introCss.match(/\.intro-name\s*\{[^}]*\}/)
  assert.ok(introNameRule, 'intro.css must define .intro-name')
  assert.match(introNameRule[0], /font-family:\s*var\(--font-display\)/)
  assert.match(introNameRule[0], /font-size:\s*var\(--text-display-intro\)/)
  assert.match(introNameRule[0], /text-shadow:/)
  const trackingMatch = introNameRule[0].match(/letter-spacing:\s*(-?\d*\.?\d+)em/)
  assert.ok(
    trackingMatch && Number(trackingMatch[1]) >= -0.04,
    'craft-floor: .intro-name tracking must be >= -0.04em'
  )

  const introDisplayToken = tokensCss.match(/--text-display-intro:\s*clamp\([^,]+,[^,]+,\s*(\d*\.?\d+)rem\)/)
  assert.ok(introDisplayToken, 'tokens.css must define rem-capped --text-display-intro')
  assert.ok(
    Number(introDisplayToken[1]) <= 6,
    `craft-floor: --text-display-intro max display size (${introDisplayToken[1]}rem) must be <= 6rem`
  )

  assert.match(sanctuaryPageCss, /\.sanctuary-headline[\s\S]*?font-family:\s*var\(--font-display\)/)
  assert.equal(/\.intro-folio\b/.test(introCss), false, 'intro.css must remove banned .intro-folio kicker rule')
  assert.equal(
    /#f4ecd8|#d4a662|244,\s*236,\s*216|212,\s*166,\s*98/i.test(introCss),
    false,
    'intro.css must use crisp neutral ink rather than antique parchment/brass'
  )

  // Delicate translucent pill (single elevation: 1px hairline border, pill radius, translucent fill, zero box-shadow)
  const soundPillRule = introCss.match(/\.intro-cta--sound\s*\{[^}]*\}/)
  assert.ok(soundPillRule, 'intro.css must style .intro-cta--sound delicate translucent pill')
  assert.match(soundPillRule[0], /border:\s*1px\s+solid/)
  assert.match(soundPillRule[0], /border-radius:\s*(var\(--radius-pill\)|999px)/)
  assert.match(soundPillRule[0], /background:\s*rgba\(/)
  assert.equal(
    /box-shadow\s*:/i.test(soundPillRule[0]),
    false,
    'craft-floor: declare elevation once, no box-shadow under 1px border'
  )

  // Quiet borderless typographic action for Enter muted
  const mutedRule = introCss.match(/\.intro-cta--muted\s*\{[^}]*\}/)
  assert.ok(mutedRule, 'intro.css must style .intro-cta--muted quiet borderless typographic action')
  assert.match(mutedRule[0], /border:\s*(none|0)/)
  assert.match(mutedRule[0], /background:\s*transparent/)

  // Immediate pointer-events release on exit, exponential ease-out exit lift, responsive Entry Portal framing, and reduced-motion/coarse guards
  assert.match(introCss, /\.intro-overlay\.is-exiting[\s\S]*?pointer-events:\s*none/)
  assert.match(introCss, /\.intro-overlay\.is-exiting\s+\*/)
  assert.match(introCss, /@keyframes\s+intro-stage-exit[\s\S]*?translateY\(-\d+px\)/)
  assert.match(introCss, /480ms\s+var\(--ease-out-expo\)/)
  assert.match(introCss, /@media\s*\(max-width:\s*768px\)/)
  assert.match(introCss, /@media\s*\(max-height:\s*740px\)/)
  assert.match(introCss, /@media\s*\(pointer:\s*coarse\)[\s\S]*?\.intro-name[\s\S]*?transform:\s*none/)
  assert.match(
    introCss,
    /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.intro-name[\s\S]*?transform:\s*none/
  )

  // Legacy intro CSS rules removed
  for (const legacySelector of [
    '.intro-top-meta',
    '.intro-role',
    '.intro-invitation',
    '.intro-paint-bar',
    '.intro-paint-chip',
    '.intro-footer',
    '.intro-shortcuts',
    '.intro-touch-hint',
  ]) {
    assert.equal(
      introCss.includes(legacySelector),
      false,
      `intro.css must remove legacy rule ${legacySelector}`
    )
  }

  // Zero backdrop-filter glassmorphism across all stylesheets
  for (const [name, css] of [
    ['tokens.css', tokensCss],
    ['intro.css', introCss],
    ['audio-toggle.css', audioToggleCss],
    ['sanctuary-page.css', sanctuaryPageCss],
  ]) {
    assert.equal(
      /backdrop-filter\s*:/i.test(css),
      false,
      `${name} must not use backdrop-filter glassmorphism`
    )
  }
})

test('Minimalist IntroScreen SSR renders only monumental name, open Entry Portal window, and two audio actions (plus clean exiting HTML state)', async () => {
  const { IntroScreen } = await loadIntroScreenModule()

  const activeHtml = renderToStaticMarkup(React.createElement(IntroScreen, { isExiting: false }))

  // Monumental h1 name + untouched Entry Portal sightline window
  assert.match(
    activeHtml,
    new RegExp(`<h1 id="intro-title" class="intro-name">${PROFILE.name}</h1>`),
    'IntroScreen must render monumental h1 with PROFILE.name'
  )
  assert.match(activeHtml, /<div class="intro-portal-window" aria-hidden="true"><\/div>/)
  assert.match(activeHtml, /role="dialog"/)
  assert.match(activeHtml, /aria-modal="true"/)
  assert.match(activeHtml, /aria-labelledby="intro-title"/)

  // Exactly two buttons: Enter with sound pill & Enter muted typographic action
  const renderedButtons = activeHtml.match(/<button\b[\s\S]*?<\/button>/g) || []
  assert.equal(renderedButtons.length, 2, 'IntroScreen must render exactly 2 buttons')
  assert.match(renderedButtons[0], /class="intro-cta intro-cta--sound"/)
  assert.match(renderedButtons[0], /Enter with sound/)
  assert.match(renderedButtons[1], /class="intro-cta intro-cta--muted"/)
  assert.match(renderedButtons[1], /Enter muted/)

  // Zero legacy clutter, kickers, links, headers, footers, or Paint Style radiogroup
  for (const forbiddenMarkup of [
    '<header',
    '<footer',
    '<a ',
    'role="radiogroup"',
    'role="radio"',
    'intro-top-meta',
    'intro-role',
    'intro-invitation',
    'intro-paint-bar',
    'intro-shortcuts',
    'intro-touch-hint',
    'intro-folio',
    'ember-emblem',
    'aria-describedby',
  ]) {
    assert.equal(
      activeHtml.includes(forbiddenMarkup),
      false,
      `Rendered IntroScreen HTML must omit ${forbiddenMarkup}`
    )
  }

  // Exiting render applies is-exiting class, marks overlay aria-hidden, drops aria-modal, and removes buttons from tab order
  const exitingHtml = renderToStaticMarkup(React.createElement(IntroScreen, { isExiting: true }))
  assert.match(exitingHtml, /class="intro-overlay is-exiting"/)
  assert.match(exitingHtml, /aria-hidden="true"/)
  assert.equal(exitingHtml.includes('aria-modal="true"'), false)
  const exitingButtons = exitingHtml.match(/<button\b[^>]*>/g) || []
  assert.equal(exitingButtons.length, 2)
  for (const btnTag of exitingButtons) {
    assert.match(btnTag, /tabindex="-1"/, 'exiting IntroScreen buttons must be removed from tab order')
  }

  // HUD-less shell & canonical GLOSSARY.md terminology checks
  const appSrc = readText('src/App.jsx')
  const audioToggleSrc = readText('src/ui/AudioToggle.jsx')
  const sanctuaryPageSrc = readText('src/ui/SanctuaryPage.jsx')
  const disciplineActsSrc = readText('src/ui/DisciplineSanctuaryActs.jsx')

  assert.equal(fs.existsSync(path.join(ROOT, 'src/ui/GameHUD.jsx')), false)
  assert.equal(/GameHUD/.test(appSrc), false)
  assert.match(appSrc, /<IntroScreen[\s\S]*?isExiting=\{state\.started\}[\s\S]*?onExitComplete=/)
  assert.match(appSrc, /!state\.activeShot/)
  assert.match(appSrc, /AudioToggle/)
  assert.match(appSrc, /attachGlobalShortcuts/)
  assert.match(audioToggleSrc, /gameActions\.toggleAudio/)

  const combinedUi = `${activeHtml}\n${audioToggleSrc}\n${sanctuaryPageSrc}\n${disciplineActsSrc}`
  assert.equal(/Robot Companion/.test(combinedUi), false, 'Use canonical Companion Robot instead of Robot Companion')
  assert.equal(/Companion Drone/.test(combinedUi), false, 'Avoid forbidden synonym Companion Drone in user-facing UI')
  assert.equal(/aria-label="[^"]*\b(Sector|Planet|Filter)\b/i.test(combinedUi), false)
  assert.equal(/>\s*(Sector|Planet|Filter)\b/i.test(combinedUi), false)
})

test('IntroScreen behavioral handlers: silent Enter/P/1-5 shortcuts, wheel + touch scroll-to-dismiss, exit timing, and non-conflicting globalShortcuts', async () => {
  const {
    handleIntroKeyDown,
    getIntroWheelDismissDelta,
    getIntroTouchSwipeDismissDelta,
    getIntroExitDurationMs,
  } = await loadIntroScreenModule()

  const makeKeyEvent = (overrides) => {
    let prevented = false
    return {
      key: '',
      code: '',
      metaKey: false,
      ctrlKey: false,
      altKey: false,
      shiftKey: false,
      repeat: false,
      preventDefault() {
        prevented = true
      },
      get prevented() {
        return prevented
      },
      ...overrides,
    }
  }

  try {
    paintStyleActions.setPaintStyle('impasto')

    // Silent KeyP cycles Paint Style live
    const pEvent = makeKeyEvent({ code: 'KeyP', key: 'p' })
    assert.equal(handleIntroKeyDown(pEvent), true)
    assert.equal(pEvent.prevented, true)
    assert.equal(getPaintStyleState().styleId, 'swirl')

    // Repeat KeyP is ignored
    const repeatP = makeKeyEvent({ code: 'KeyP', key: 'p', repeat: true })
    assert.equal(handleIntroKeyDown(repeatP), false)
    assert.equal(getPaintStyleState().styleId, 'swirl')

    // Silent Digit1-Digit5 select each canonical Paint Style directly
    for (let i = 0; i < PAINT_STYLE_IDS.length; i++) {
      const digitEvt = makeKeyEvent({ code: `Digit${i + 1}`, key: String(i + 1) })
      assert.equal(handleIntroKeyDown(digitEvt), true)
      assert.equal(digitEvt.prevented, true)
      assert.equal(getPaintStyleState().styleId, PAINT_STYLE_IDS[i])
    }

    // Out-of-range Digit6 & modifier combos are ignored
    assert.equal(handleIntroKeyDown(makeKeyEvent({ code: 'Digit6', key: '6' })), false)
    assert.equal(handleIntroKeyDown(makeKeyEvent({ code: 'KeyP', ctrlKey: true })), false)

    // Enter dismisses with sound when focus is not on a button/link/editable field
    const dismissCalls = []
    const enterEvt = makeKeyEvent({ key: 'Enter', code: 'Enter' })
    assert.equal(
      handleIntroKeyDown(enterEvt, {
        onDismiss: (withAudio) => dismissCalls.push(withAudio),
      }),
      true
    )
    assert.equal(enterEvt.prevented, true)
    assert.deepEqual(dismissCalls, [true])

    // Enter yields to focused buttons and editable inputs, and all keys no-op once dismissed
    const buttonFocus = { closest: (sel) => (sel.includes('button') ? {} : null) }
    assert.equal(
      handleIntroKeyDown(makeKeyEvent({ key: 'Enter', code: 'Enter' }), {
        activeElement: buttonFocus,
        onDismiss: (withAudio) => dismissCalls.push(withAudio),
      }),
      false
    )
    assert.equal(
      handleIntroKeyDown(makeKeyEvent({ code: 'KeyP', key: 'p' }), { isDismissed: true }),
      false
    )
    assert.deepEqual(dismissCalls, [true])
  } finally {
    paintStyleActions.setPaintStyle('impasto')
  }

  // Wheel scroll-to-dismiss: sub-threshold jitter returns 0, pixel/line/page deltas return bounded forward nudge
  assert.equal(getIntroWheelDismissDelta({ deltaY: 2, deltaMode: 0 }), 0)
  const normalWheel = getIntroWheelDismissDelta({ deltaY: 100, deltaMode: 0 })
  assert.ok(normalWheel > 0 && normalWheel <= 0.04, `expected bounded forward delta, got ${normalWheel}`)
  const lineWheel = getIntroWheelDismissDelta({ deltaY: 3, deltaMode: 1 })
  assert.ok(lineWheel > 0, 'deltaMode=1 (line) wheel must trigger dismiss')
  const pageWheel = getIntroWheelDismissDelta({ deltaY: 1, deltaMode: 2 })
  assert.ok(pageWheel > 0 && pageWheel <= 0.04, 'deltaMode=2 (page) wheel must trigger bounded dismiss')

  // Touch swipe-to-dismiss: tap and horizontal swipe return 0; vertical swipe beyond deadzone returns bounded forward nudge
  assert.equal(getIntroTouchSwipeDismissDelta(100, 300, 102, 294), 0, 'tap must not dismiss')
  assert.equal(getIntroTouchSwipeDismissDelta(100, 300, 180, 275), 0, 'horizontal swipe must not dismiss')
  const swipeUp = getIntroTouchSwipeDismissDelta(100, 300, 104, 240)
  assert.ok(swipeUp >= 0.012 && swipeUp <= 0.045, `vertical swipe up must dismiss with bounded delta, got ${swipeUp}`)
  const swipeDown = getIntroTouchSwipeDismissDelta(100, 300, 98, 360)
  assert.ok(swipeDown >= 0.012 && swipeDown <= 0.045, `vertical swipe down must dismiss with bounded delta, got ${swipeDown}`)

  // Exit durations: 480ms standard, 120ms reduced motion
  assert.equal(getIntroExitDurationMs(false), 480)
  assert.equal(getIntroExitDurationMs(true), 120)

  // Runtime seam: muted scroll-to-dismiss launches into Entry Corridor on One Thread
  gameActions.startExperience(false)
  gameActions.nudgeThreadScroll(normalWheel)
  const postScrollState = getGameState()
  assert.equal(postScrollState.started, true)
  assert.equal(postScrollState.audioEnabled, false)
  assert.equal(postScrollState.navMode, 'thread')
  assert.ok(worldRef.timelineTarget > 0)

  // Post-start globalShortcuts handles H/M/P/1-5 without hijacking flight keys owned by FlightController
  let uiToggled = 0
  let audioToggled = 0
  let styleCycled = 0
  const postHandler = createGlobalShortcutHandler({
    getState: () => ({ started: true }),
    actions: {
      toggleUiHidden: () => {
        uiToggled += 1
      },
      toggleAudio: () => {
        audioToggled += 1
      },
    },
    paintActions: {
      cyclePaintStyle: () => {
        styleCycled += 1
      },
      setPaintStyle: () => {},
    },
    getActiveElement: () => null,
  })
  assert.equal(postHandler(makeKeyEvent({ code: 'KeyH', key: 'h' })), true)
  assert.equal(postHandler(makeKeyEvent({ code: 'KeyM', key: 'm' })), true)
  assert.equal(postHandler(makeKeyEvent({ code: 'KeyP', key: 'p' })), true)
  assert.equal(uiToggled, 1)
  assert.equal(audioToggled, 1)
  assert.equal(styleCycled, 1)

  for (const flightCode of [
    'KeyW',
    'KeyA',
    'KeyS',
    'KeyD',
    'Space',
    'KeyV',
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
  ]) {
    assert.equal(
      postHandler(makeKeyEvent({ code: flightCode })),
      false,
      `globalShortcuts must not hijack flight key ${flightCode}`
    )
  }
})

test('IntroScreen pointer depth parallax computes bounded ±6px CSS custom properties and zeroes cleanly under suppression, reduced motion, and coarse pointers', async () => {
  const { computeIntroParallaxVars } = await loadIntroScreenModule()

  try {
    resetPointerReactivity(worldRef.pointer, { suppressed: false })
    updatePointerTarget(worldRef.pointer, 1280, 0, 1280, 720)
    for (let i = 0; i < 60; i++) {
      stepPointerReactivity(worldRef.pointer, 1 / 60, {
        isCoarsePointer: false,
        prefersReducedMotion: false,
      })
    }

    const desktopVars = computeIntroParallaxVars(worldRef.pointer, {
      prefersReducedMotion: false,
      isCoarsePointer: false,
    })
    const px = parseFloat(desktopVars['--intro-px'])
    const py = parseFloat(desktopVars['--intro-py'])
    assert.match(desktopVars['--intro-px'], /^-?\d+\.\d{2}px$/)
    assert.match(desktopVars['--intro-py'], /^-?\d+\.\d{2}px$/)
    assert.ok(
      Math.abs(px) > 0 && Math.abs(px) <= POINTER_PLANE_MAX_PX.headline + 0.01,
      `--intro-px (${px}) must be non-zero and bounded within ±${POINTER_PLANE_MAX_PX.headline}px`
    )
    assert.ok(
      Math.abs(py) > 0 && Math.abs(py) <= POINTER_PLANE_MAX_PX.headline + 0.01,
      `--intro-py (${py}) must be non-zero and bounded within ±${POINTER_PLANE_MAX_PX.headline}px`
    )

    // Reduced motion and coarse pointer flags immediately zero CSS custom properties
    assert.deepEqual(
      computeIntroParallaxVars(worldRef.pointer, { prefersReducedMotion: true }),
      { '--intro-px': '0.00px', '--intro-py': '0.00px' }
    )
    assert.deepEqual(
      computeIntroParallaxVars(worldRef.pointer, { isCoarsePointer: true }),
      { '--intro-px': '0.00px', '--intro-py': '0.00px' }
    )

    // worldRef.pointer.suppressed (drag / cameraOverride / touch) also zeroes CSS custom properties
    stepPointerReactivity(worldRef.pointer, 1 / 60, { prefersReducedMotion: true })
    assert.equal(worldRef.pointer.suppressed, true)
    assert.deepEqual(computeIntroParallaxVars(worldRef.pointer), {
      '--intro-px': '0.00px',
      '--intro-py': '0.00px',
    })

    // Null/missing pointer state safely zeroes
    assert.deepEqual(computeIntroParallaxVars(null), {
      '--intro-px': '0.00px',
      '--intro-py': '0.00px',
    })
  } finally {
    resetPointerReactivity(worldRef.pointer, { suppressed: false })
  }
})
