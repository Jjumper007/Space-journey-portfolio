import { gameActions, getGameState } from '../state/gameState.js'
import { PAINT_STYLE_IDS, paintStyleActions } from '../paint/paintStyleStore.js'

const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT'])

export function isEditableElement(el) {
  if (!el || typeof el !== 'object') return false
  const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : ''
  if (EDITABLE_TAGS.has(tag)) return true
  if (el.isContentEditable) return true
  if (typeof el.getAttribute === 'function') {
    const contentEditable = el.getAttribute('contenteditable')
    if (
      contentEditable !== null &&
      contentEditable !== undefined &&
      String(contentEditable).toLowerCase() !== 'false'
    ) {
      return true
    }
  }
  if (
    typeof el.closest === 'function' &&
    el.closest(
      'input, textarea, select, [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]'
    )
  ) {
    return true
  }
  return false
}

export function createGlobalShortcutHandler({
  getState = getGameState,
  actions = gameActions,
  paintActions = paintStyleActions,
  getActiveElement = () => (typeof document !== 'undefined' ? document.activeElement : null),
} = {}) {
  return function handleGlobalShortcuts(event) {
    if (!event) return false
    if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return false

    const state = getState()
    if (!state || !state.started) return false

    if (isEditableElement(event.target) || isEditableElement(getActiveElement())) {
      return false
    }

    const code = typeof event.code === 'string' ? event.code : ''
    const key = typeof event.key === 'string' ? event.key : ''
    const lowerKey = key.toLowerCase()

    // H: Keyboard-only Clean Canvas UI toggle (hides/restores all 2D editorial UI)
    if (code === 'KeyH' || (!code && lowerKey === 'h')) {
      if (typeof event.preventDefault === 'function') event.preventDefault()
      actions.toggleUiHidden()
      return true
    }

    // M: Toggle procedural audio mute/unmute (works both when UI is visible and when hidden)
    if (code === 'KeyM' || (!code && lowerKey === 'm')) {
      if (typeof event.preventDefault === 'function') event.preventDefault()
      actions.toggleAudio()
      return true
    }

    // P: Cycle Paint Style live (works both when UI is visible and when hidden)
    if (code === 'KeyP' || (!code && lowerKey === 'p')) {
      if (typeof event.preventDefault === 'function') event.preventDefault()
      paintActions.cyclePaintStyle(1)
      return true
    }

    // 1-5: Direct Paint Style selection (works both when HUD is visible and when hidden)
    if (!event.shiftKey) {
      let digitIdx = -1
      if (code.startsWith('Digit')) {
        digitIdx = Number(code.slice(5)) - 1
      } else if (!code && /^[1-9]$/.test(key)) {
        digitIdx = Number(key) - 1
      }
      if (digitIdx >= 0 && digitIdx < PAINT_STYLE_IDS.length) {
        if (typeof event.preventDefault === 'function') event.preventDefault()
        paintActions.setPaintStyle(PAINT_STYLE_IDS[digitIdx])
        return true
      }
    }

    return false
  }
}

export function attachGlobalShortcuts(targetWindow = window, options = {}) {
  if (!targetWindow || typeof targetWindow.addEventListener !== 'function') {
    return () => {}
  }
  const handler = createGlobalShortcutHandler(options)
  targetWindow.addEventListener('keydown', handler)
  return () => {
    targetWindow.removeEventListener('keydown', handler)
  }
}
