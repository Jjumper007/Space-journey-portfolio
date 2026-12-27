import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  gameActions,
  getGameState,
  subscribeGameState,
} from '../src/state/gameState.js'
import {
  PAINT_STYLE_IDS,
  getPaintStyleState,
  paintStyleActions,
} from '../src/paint/paintStyleStore.js'
import {
  attachGlobalShortcuts,
  createGlobalShortcutHandler,
  isEditableElement,
} from '../src/ui/globalShortcuts.js'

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

test('gameState exposes uiHidden=false by default and clean toggleUiHidden / setUiHidden transitions', () => {
  gameActions.setUiHidden(false)
  assert.equal(getGameState().uiHidden, false)

  const seen = []
  const unsub = subscribeGameState(() => {
    seen.push(getGameState().uiHidden)
  })

  try {
    assert.equal(gameActions.toggleUiHidden(), true)
    assert.equal(getGameState().uiHidden, true)

    assert.equal(gameActions.toggleUiHidden(), false)
    assert.equal(getGameState().uiHidden, false)

    // setUiHidden is idempotent when value is unchanged
    assert.equal(gameActions.setUiHidden(false), false)
    assert.deepEqual(seen, [true, false])

    assert.equal(gameActions.setUiHidden(true), true)
    assert.equal(getGameState().uiHidden, true)
    assert.deepEqual(seen, [true, false, true])

    // Entering the experience resets uiHidden to false
    gameActions.startExperience(false)
    assert.equal(getGameState().started, true)
    assert.equal(getGameState().uiHidden, false)
  } finally {
    unsub()
    gameActions.setUiHidden(false)
  }
})

test('H key toggles uiHidden on and off only when started is true', () => {
  let mockState = { started: false, uiHidden: false }
  const mockActions = {
    toggleUiHidden() {
      mockState = { ...mockState, uiHidden: !mockState.uiHidden }
      return mockState.uiHidden
    },
  }
  const handler = createGlobalShortcutHandler({
    getState: () => mockState,
    actions: mockActions,
    getActiveElement: () => null,
  })

  // Before starting: H must do nothing
  const beforeStartEv = makeKeyEvent({ code: 'KeyH', key: 'h' })
  assert.equal(handler(beforeStartEv), false)
  assert.equal(mockState.uiHidden, false)
  assert.equal(beforeStartEv.defaultPrevented, false)

  // After starting: lowercase 'h' and uppercase 'H' both toggle cleanly
  mockState = { started: true, uiHidden: false }
  const hideEv = makeKeyEvent({ code: 'KeyH', key: 'h' })
  assert.equal(handler(hideEv), true)
  assert.equal(mockState.uiHidden, true)
  assert.equal(hideEv.defaultPrevented, true)

  const restoreEv = makeKeyEvent({ code: 'KeyH', key: 'H', shiftKey: true })
  assert.equal(handler(restoreEv), true)
  assert.equal(mockState.uiHidden, false)
  assert.equal(restoreEv.defaultPrevented, true)

  // Synthetic key-only event without code also works
  const keyOnlyEv = makeKeyEvent({ key: 'h' })
  assert.equal(handler(keyOnlyEv), true)
  assert.equal(mockState.uiHidden, true)
})

test('M key toggles procedural audio only when started is true and does not hijack Space or V', () => {
  let mockState = { started: false, uiHidden: false, audioEnabled: false }
  const mockActions = {
    toggleAudio() {
      mockState = { ...mockState, audioEnabled: !mockState.audioEnabled }
      return mockState.audioEnabled
    },
  }
  const handler = createGlobalShortcutHandler({
    getState: () => mockState,
    actions: mockActions,
    getActiveElement: () => null,
  })

  // Before starting: M must do nothing
  const beforeStartEv = makeKeyEvent({ code: 'KeyM', key: 'm' })
  assert.equal(handler(beforeStartEv), false)
  assert.equal(mockState.audioEnabled, false)
  assert.equal(beforeStartEv.defaultPrevented, false)

  // After starting: KeyM, Shift+M, and key-only 'm' all toggle cleanly
  mockState = { started: true, uiHidden: false, audioEnabled: false }
  const unmuteEv = makeKeyEvent({ code: 'KeyM', key: 'm' })
  assert.equal(handler(unmuteEv), true)
  assert.equal(mockState.audioEnabled, true)
  assert.equal(unmuteEv.defaultPrevented, true)

  const muteEv = makeKeyEvent({ code: 'KeyM', key: 'M', shiftKey: true })
  assert.equal(handler(muteEv), true)
  assert.equal(mockState.audioEnabled, false)
  assert.equal(muteEv.defaultPrevented, true)

  const keyOnlyEv = makeKeyEvent({ key: 'm' })
  assert.equal(handler(keyOnlyEv), true)
  assert.equal(mockState.audioEnabled, true)
  assert.equal(keyOnlyEv.defaultPrevented, true)

  // Space and V remain handled by FlightController, not duplicated in globalShortcuts
  assert.equal(handler(makeKeyEvent({ code: 'Space', key: ' ' })), false)
  assert.equal(handler(makeKeyEvent({ code: 'KeyV', key: 'v' })), false)
})

test('input-focus guard blocks H, M, P, and 1-5 inside INPUT, TEXTAREA, SELECT, and contentEditable elements', () => {
  const editableCases = [
    { label: 'INPUT', el: { tagName: 'INPUT' } },
    { label: 'TEXTAREA', el: { tagName: 'TEXTAREA' } },
    { label: 'SELECT', el: { tagName: 'SELECT' } },
    { label: 'isContentEditable', el: { tagName: 'DIV', isContentEditable: true } },
    {
      label: 'contenteditable attribute',
      el: {
        tagName: 'DIV',
        getAttribute: (name) => (name === 'contenteditable' ? 'true' : null),
      },
    },
    {
      label: 'nested child inside contenteditable',
      el: {
        tagName: 'SPAN',
        closest: () => ({ tagName: 'DIV', isContentEditable: true }),
      },
    },
  ]

  for (const { label, el } of editableCases) {
    assert.equal(isEditableElement(el), true, `${label} must be recognized as editable`)

    let toggled = 0
    let audioToggled = 0
    let cycled = 0
    let selected = 0
    const handler = createGlobalShortcutHandler({
      getState: () => ({ started: true, uiHidden: false, audioEnabled: false }),
      actions: {
        toggleUiHidden() {
          toggled += 1
        },
        toggleAudio() {
          audioToggled += 1
        },
      },
      paintActions: {
        cyclePaintStyle() {
          cycled += 1
        },
        setPaintStyle() {
          selected += 1
        },
      },
      getActiveElement: () => el,
    })

    // Test via activeElement
    assert.equal(handler(makeKeyEvent({ code: 'KeyH', key: 'h' })), false, `H blocked in ${label}`)
    assert.equal(handler(makeKeyEvent({ code: 'KeyM', key: 'm' })), false, `M blocked in ${label}`)
    assert.equal(handler(makeKeyEvent({ code: 'KeyP', key: 'p' })), false, `P blocked in ${label}`)
    assert.equal(handler(makeKeyEvent({ code: 'Digit2', key: '2' })), false, `2 blocked in ${label}`)

    // Test via event.target when activeElement is null
    const targetHandler = createGlobalShortcutHandler({
      getState: () => ({ started: true, uiHidden: false, audioEnabled: false }),
      actions: {
        toggleUiHidden() {
          toggled += 1
        },
        toggleAudio() {
          audioToggled += 1
        },
      },
      paintActions: {
        cyclePaintStyle() {
          cycled += 1
        },
        setPaintStyle() {
          selected += 1
        },
      },
      getActiveElement: () => null,
    })
    assert.equal(
      targetHandler(makeKeyEvent({ code: 'KeyH', key: 'h', target: el })),
      false,
      `H blocked when event.target is ${label}`
    )
    assert.equal(
      targetHandler(makeKeyEvent({ code: 'KeyM', key: 'm', target: el })),
      false,
      `M blocked when event.target is ${label}`
    )

    assert.equal(toggled, 0)
    assert.equal(audioToggled, 0)
    assert.equal(cycled, 0)
    assert.equal(selected, 0)
  }

  // Non-editable elements (e.g. canvas, body, contenteditable="false") must NOT be blocked
  assert.equal(isEditableElement({ tagName: 'CANVAS' }), false)
  assert.equal(
    isEditableElement({
      tagName: 'DIV',
      getAttribute: (name) => (name === 'contenteditable' ? 'false' : null),
    }),
    false
  )
})

test('modifier keys (Ctrl, Meta, Alt) and key repeat do NOT toggle uiHidden, audio, or Paint Style', () => {
  let toggled = 0
  let audioToggled = 0
  let cycled = 0
  let selected = 0
  const handler = createGlobalShortcutHandler({
    getState: () => ({ started: true, uiHidden: false, audioEnabled: false }),
    actions: {
      toggleUiHidden() {
        toggled += 1
      },
      toggleAudio() {
        audioToggled += 1
      },
    },
    paintActions: {
      cyclePaintStyle() {
        cycled += 1
      },
      setPaintStyle() {
        selected += 1
      },
    },
    getActiveElement: () => null,
  })

  for (const mod of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { repeat: true }]) {
    assert.equal(handler(makeKeyEvent({ code: 'KeyH', key: 'h', ...mod })), false)
    assert.equal(handler(makeKeyEvent({ code: 'KeyM', key: 'm', ...mod })), false)
    assert.equal(handler(makeKeyEvent({ code: 'KeyP', key: 'p', ...mod })), false)
    assert.equal(handler(makeKeyEvent({ code: 'Digit3', key: '3', ...mod })), false)
  }

  // Shift+Digit must not select a Paint Style
  assert.equal(handler(makeKeyEvent({ code: 'Digit1', key: '!', shiftKey: true })), false)

  assert.equal(toggled, 0)
  assert.equal(audioToggled, 0)
  assert.equal(cycled, 0)
  assert.equal(selected, 0)
})

test('M, P, and 1-5 shortcuts work via hoisted globalShortcuts even while uiHidden is true, and cleanup removes listener', () => {
  const prevStyle = getPaintStyleState().styleId
  gameActions.startExperience(false)
  gameActions.setUiHidden(true)
  paintStyleActions.setPaintStyle('impasto')

  const listeners = new Set()
  const mockWindow = {
    addEventListener(type, fn) {
      if (type === 'keydown') listeners.add(fn)
    },
    removeEventListener(type, fn) {
      if (type === 'keydown') listeners.delete(fn)
    },
    dispatchKey(event) {
      for (const fn of listeners) fn(event)
    },
  }

  const detach = attachGlobalShortcuts(mockWindow, { getActiveElement: () => null })
  assert.equal(listeners.size, 1)

  try {
    assert.equal(getGameState().uiHidden, true)
    assert.equal(getGameState().audioEnabled, false)

    // M toggles procedural audio on and off while UI is hidden
    mockWindow.dispatchKey(makeKeyEvent({ code: 'KeyM', key: 'm' }))
    assert.equal(getGameState().audioEnabled, true)
    mockWindow.dispatchKey(makeKeyEvent({ code: 'KeyM', key: 'm' }))
    assert.equal(getGameState().audioEnabled, false)

    // P cycles through Paint Styles while UI is hidden
    mockWindow.dispatchKey(makeKeyEvent({ code: 'KeyP', key: 'p' }))
    assert.equal(getPaintStyleState().styleId, PAINT_STYLE_IDS[1])

    // 1-5 select each Paint Style directly while UI is hidden
    for (let i = 0; i < PAINT_STYLE_IDS.length; i++) {
      mockWindow.dispatchKey(
        makeKeyEvent({ code: `Digit${i + 1}`, key: String(i + 1) })
      )
      assert.equal(getPaintStyleState().styleId, PAINT_STYLE_IDS[i])
    }

    // H restores UI via the same attached listener
    mockWindow.dispatchKey(makeKeyEvent({ code: 'KeyH', key: 'h' }))
    assert.equal(getGameState().uiHidden, false)

    // Detach cleans up listener so further keys do nothing
    detach()
    assert.equal(listeners.size, 0)
    mockWindow.dispatchKey(makeKeyEvent({ code: 'KeyH', key: 'h' }))
    mockWindow.dispatchKey(makeKeyEvent({ code: 'KeyM', key: 'm' }))
    assert.equal(getGameState().uiHidden, false)
    assert.equal(getGameState().audioEnabled, false)
  } finally {
    detach()
    gameActions.setUiHidden(false)
    paintStyleActions.setPaintStyle(prevStyle)
  }
})

test('App.jsx strips GameHUD, gates AudioToggle and SanctuaryPage behind !state.uiHidden, and preserves window hooks', () => {
  const appSrc = readText('src/App.jsx')
  const appCss = readText('src/styles/app.css')
  const audioToggleSrc = readText('src/ui/AudioToggle.jsx')
  const sanctuaryPageSrc = readText('src/ui/SanctuaryPage.jsx')
  const disciplineActsSrc = readText('src/ui/DisciplineSanctuaryActs.jsx')

  // Flight HUD component, stylesheet, and legacy SpatialNarrative are removed completely
  assert.equal(
    fs.existsSync(path.join(ROOT, 'src/ui/GameHUD.jsx')),
    false,
    'src/ui/GameHUD.jsx must be deleted'
  )
  assert.equal(
    fs.existsSync(path.join(ROOT, 'src/styles/hud.css')),
    false,
    'src/styles/hud.css must be deleted'
  )
  assert.equal(
    fs.existsSync(path.join(ROOT, 'src/ui/SpatialNarrative.jsx')),
    false,
    'src/ui/SpatialNarrative.jsx must be deleted'
  )
  assert.equal(/GameHUD/.test(appSrc), false, 'App.jsx must not import or render GameHUD')
  assert.equal(/SpatialNarrative/.test(appSrc), false, 'App.jsx must not import or render SpatialNarrative')
  assert.equal(/hud\.css/.test(appCss), false, 'src/styles/app.css must not import hud.css')
  assert.match(appCss, /@import\s+['"]\.\/audio-toggle\.css['"]/, 'src/styles/app.css must import audio-toggle.css')

  // App.jsx gates both AudioToggle and SanctuaryPage behind !state.uiHidden
  assert.match(appSrc, /\{state\.started && !state\.uiHidden && <AudioToggle \/>\}/)
  assert.match(
    appSrc,
    /\{state\.started && !state\.uiHidden && state\.focusedNodeId && <SanctuaryPage \/>\}/
  )

  // App.jsx preserves test/debug window hooks untouched
  assert.match(appSrc, /window\.__IGNITION_SET_SHOT__\s*=/)
  assert.match(appSrc, /window\.__IGNITION_STATE__\s*=/)
  assert.match(appSrc, /window\.__IGNITION_ACTIONS__\s*=/)
  assert.match(appSrc, /window\.__IGNITION_PAINT__\s*=/)

  // App.jsx renders zero buttons, floating icons, or watermarks of its own
  assert.equal(/<button\b/i.test(appSrc), false, 'App.jsx must not render any button elements')
  assert.equal(/watermark/i.test(appSrc), false, 'App.jsx must not render any watermark')

  // App.jsx mounts attachGlobalShortcuts only when started
  assert.match(appSrc, /if \(!state\.started\) return\s+return attachGlobalShortcuts\(window\)/)

  // Zero UI-hide buttons, icons, or watermarks added to AudioToggle or SanctuaryPage
  for (const [name, src] of [
    ['AudioToggle.jsx', audioToggleSrc],
    ['SanctuaryPage.jsx', sanctuaryPageSrc],
    ['DisciplineSanctuaryActs.jsx', disciplineActsSrc],
  ]) {
    assert.equal(/toggleUiHidden/.test(src), false, `${name} must not render a UI-hide toggle control`)
    assert.equal(/setUiHidden/.test(src), false, `${name} must not expose setUiHidden UI chrome`)
    assert.equal(/hide\s+ui|show\s+ui|clean\s+canvas/i.test(src), false, `${name} must not add Clean Canvas chrome`)
  }
})

test('AudioToggle renders a borderless, background-free top-right 44x44px SVG audio control with 0.45 -> 1.0 opacity', () => {
  const audioToggleSrc = readText('src/ui/AudioToggle.jsx')
  const audioToggleCss = readText('src/styles/audio-toggle.css')

  // Accessible button semantics bound directly to gameState / gameActions.toggleAudio
  assert.match(audioToggleSrc, /useGameState\s*\(/)
  assert.match(audioToggleSrc, /gameActions\.toggleAudio\s*\(/)
  assert.match(audioToggleSrc, /aria-pressed=\{audioEnabled\}/)
  assert.match(audioToggleSrc, /aria-label=/)
  assert.match(audioToggleSrc, /IconSoundOn/)
  assert.match(audioToggleSrc, /IconSoundOff/)

  // Zero visible text label chrome (Sound on/off pills) inside AudioToggle
  assert.equal(/<span[^>]*className="sound-word"/.test(audioToggleSrc), false)
  assert.equal(/<span[^>]*className="sound-state"/.test(audioToggleSrc), false)
  assert.equal(/>Sound</i.test(audioToggleSrc), false)

  // Top-right safe-area positioning, 44x44px hit target, borderless & background-free, 0.45 -> 1.0 opacity
  assert.match(audioToggleCss, /\.audio-toggle\b/)
  assert.match(audioToggleCss, /position:\s*fixed/)
  assert.match(audioToggleCss, /--safe-top/)
  assert.match(audioToggleCss, /--safe-right/)
  assert.match(audioToggleCss, /width:\s*44px/)
  assert.match(audioToggleCss, /height:\s*44px/)
  assert.match(audioToggleCss, /background:\s*(?:transparent|none)/)
  assert.match(audioToggleCss, /border:\s*(?:0|none)/)
  assert.match(audioToggleCss, /opacity:\s*0\.45/)
  assert.match(audioToggleCss, /\.audio-toggle:hover[\s\S]*?opacity:\s*1(?:\.0)?\b/)
  assert.match(audioToggleCss, /\.audio-toggle:focus-visible[\s\S]*?opacity:\s*1(?:\.0)?\b/)
  assert.equal(/backdrop-filter\s*:/i.test(audioToggleCss), false, 'audio-toggle.css must not use backdrop-filter')
})
