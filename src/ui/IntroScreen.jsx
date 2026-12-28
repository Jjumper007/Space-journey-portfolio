import React, { useCallback, useEffect, useRef } from 'react'
import { PROFILE } from '../data/portfolioData.js'
import { gameActions, worldRef } from '../state/gameState.js'
import { PAINT_STYLE_IDS, paintStyleActions } from '../paint/paintStyleStore.js'
import { isEditableElement } from './globalShortcuts.js'
import { IconSoundOn } from './UiIcons.jsx'

const INTRO_EXIT_DURATION_MS = 480
const INTRO_EXIT_REDUCED_DURATION_MS = 120
const INTRO_WHEEL_DISMISS_MIN_DELTA = 4
const INTRO_WHEEL_TIMELINE_SCALE = 0.00018
const INTRO_TOUCH_SWIPE_DEADZONE = 18
const INTRO_TOUCH_TIMELINE_SCALE = 0.00024

export function getIntroExitDurationMs(prefersReducedMotion = false) {
  return prefersReducedMotion ? INTRO_EXIT_REDUCED_DURATION_MS : INTRO_EXIT_DURATION_MS
}

export function computeIntroParallaxVars(
  pointer,
  { prefersReducedMotion = false, isCoarsePointer = false } = {}
) {
  const disabled =
    Boolean(prefersReducedMotion) ||
    Boolean(isCoarsePointer) ||
    !pointer ||
    Boolean(pointer.suppressed)
  const x = disabled ? 0 : Number.isFinite(pointer.headlineX) ? pointer.headlineX : 0
  const y = disabled ? 0 : Number.isFinite(pointer.headlineY) ? pointer.headlineY : 0
  return {
    '--intro-px': `${x.toFixed(2)}px`,
    '--intro-py': `${y.toFixed(2)}px`,
  }
}

export function getIntroWheelDismissDelta(event) {
  if (!event || !Number.isFinite(event.deltaY)) return 0
  let normDeltaY = event.deltaY
  if (event.deltaMode === 1) normDeltaY *= 32
  else if (event.deltaMode === 2) normDeltaY *= 320
  if (Math.abs(normDeltaY) < INTRO_WHEEL_DISMISS_MIN_DELTA) return 0
  const clampedMagnitude = Math.min(220, Math.max(48, Math.abs(normDeltaY)))
  return clampedMagnitude * INTRO_WHEEL_TIMELINE_SCALE
}

export function getIntroTouchSwipeDismissDelta(startX, startY, clientX, clientY) {
  if (
    !Number.isFinite(startX) ||
    !Number.isFinite(startY) ||
    !Number.isFinite(clientX) ||
    !Number.isFinite(clientY)
  ) {
    return 0
  }
  const dx = clientX - startX
  const dy = clientY - startY
  const absDy = Math.abs(dy)
  if (absDy > INTRO_TOUCH_SWIPE_DEADZONE && absDy > Math.abs(dx) * 1.15) {
    return Math.min(0.045, Math.max(0.012, absDy * INTRO_TOUCH_TIMELINE_SCALE))
  }
  return 0
}

export function handleIntroKeyDown(
  event,
  {
    isDismissed = false,
    activeElement = null,
    onDismiss,
    paintActions = paintStyleActions,
  } = {}
) {
  if (!event || isDismissed) return false
  if (event.metaKey || event.ctrlKey || event.altKey) return false
  if (isEditableElement(activeElement)) return false

  if (event.key === 'Enter' && !event.shiftKey) {
    if (
      activeElement &&
      typeof activeElement.closest === 'function' &&
      activeElement.closest('a, button')
    ) {
      return false
    }
    if (typeof event.preventDefault === 'function') event.preventDefault()
    onDismiss?.(true)
    return true
  }

  if (event.repeat) return false

  const code = typeof event.code === 'string' ? event.code : ''
  if (code === 'KeyP') {
    if (typeof event.preventDefault === 'function') event.preventDefault()
    paintActions.cyclePaintStyle(1)
    return true
  }

  if (!event.shiftKey && code.startsWith('Digit')) {
    const idx = Number(code.slice(5)) - 1
    if (idx >= 0 && idx < PAINT_STYLE_IDS.length) {
      if (typeof event.preventDefault === 'function') event.preventDefault()
      paintActions.setPaintStyle(PAINT_STYLE_IDS[idx])
      return true
    }
  }

  return false
}

export function IntroScreen({ isExiting = false, onExitComplete } = {}) {
  const titleRef = useRef(null)
  const dismissedRef = useRef(false)
  const touchRef = useRef({ active: false, startX: 0, startY: 0 })

  useEffect(() => {
    const titleEl = titleRef.current
    if (!titleEl) return

    const reducedMotionMq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null
    const coarsePointerMq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(pointer: coarse)')
        : null

    let rafId = 0
    let lastPx = ''
    let lastPy = ''

    const tick = () => {
      const vars = computeIntroParallaxVars(worldRef.pointer, {
        prefersReducedMotion: Boolean(reducedMotionMq?.matches),
        isCoarsePointer: Boolean(coarsePointerMq?.matches),
      })
      const px = vars['--intro-px']
      const py = vars['--intro-py']
      if (px !== lastPx) {
        titleEl.style.setProperty('--intro-px', px)
        lastPx = px
      }
      if (py !== lastPy) {
        titleEl.style.setProperty('--intro-py', py)
        lastPy = py
      }
      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      titleEl.style.setProperty('--intro-px', '0px')
      titleEl.style.setProperty('--intro-py', '0px')
    }
  }, [])

  const dismissIntro = useCallback(
    (withAudio = false, scrollDelta = 0) => {
      if (dismissedRef.current || isExiting) return
      dismissedRef.current = true
      gameActions.startExperience(withAudio)
      if (scrollDelta > 0) {
        const targetProgress = Math.max(0.018, Math.min(0.045, scrollDelta))
        gameActions.scrollToProgress(targetProgress, { behavior: 'smooth' })
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
          window.requestAnimationFrame(() => {
            if (typeof document !== 'undefined') {
              document.documentElement.classList.remove('is-scroll-locked')
              document.body.classList.remove('is-scroll-locked')
            }
            gameActions.scrollToProgress(targetProgress, { behavior: 'smooth' })
          })
        }
      }
    },
    [isExiting]
  )

  useEffect(() => {
    if (!isExiting) {
      dismissedRef.current = false
      return
    }
    dismissedRef.current = true
    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const durationMs = getIntroExitDurationMs(prefersReducedMotion)
    const timerId = window.setTimeout(() => {
      onExitComplete?.()
    }, durationMs)
    return () => window.clearTimeout(timerId)
  }, [isExiting, onExitComplete])

  useEffect(() => {
    if (isExiting) return

    const onKeyDown = (event) => {
      handleIntroKeyDown(event, {
        isDismissed: dismissedRef.current,
        activeElement: document.activeElement,
        onDismiss: dismissIntro,
        paintActions: paintStyleActions,
      })
    }

    const onWheel = (event) => {
      if (dismissedRef.current) return
      const forwardDelta = getIntroWheelDismissDelta(event)
      if (forwardDelta <= 0) return

      event.preventDefault()
      event.stopPropagation()
      dismissIntro(false, forwardDelta)
    }

    const onTouchStart = (event) => {
      if (dismissedRef.current || event.touches.length !== 1) {
        touchRef.current.active = false
        return
      }
      const touch = event.touches[0]
      touchRef.current.active = true
      touchRef.current.startX = touch.clientX
      touchRef.current.startY = touch.clientY
    }

    const onTouchMove = (event) => {
      const tr = touchRef.current
      if (dismissedRef.current || !tr.active || event.touches.length !== 1) return
      const touch = event.touches[0]
      const forwardDelta = getIntroTouchSwipeDismissDelta(
        tr.startX,
        tr.startY,
        touch.clientX,
        touch.clientY
      )
      if (forwardDelta > 0) {
        tr.active = false
        event.preventDefault()
        event.stopPropagation()
        dismissIntro(false, forwardDelta)
      }
    }

    const onTouchEnd = () => {
      touchRef.current.active = false
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('wheel', onWheel, { passive: false, capture: true })
    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: false, capture: true })
    window.addEventListener('touchend', onTouchEnd)
    window.addEventListener('touchcancel', onTouchEnd)

    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('wheel', onWheel, { capture: true })
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchmove', onTouchMove, { capture: true })
      window.removeEventListener('touchend', onTouchEnd)
      window.removeEventListener('touchcancel', onTouchEnd)
    }
  }, [isExiting, dismissIntro])

  return (
    <div
      className={`intro-overlay${isExiting ? ' is-exiting' : ''}`}
      role="dialog"
      aria-modal={isExiting ? undefined : 'true'}
      aria-hidden={isExiting ? 'true' : undefined}
      aria-labelledby="intro-title"
    >
      <div className="intro-veil" aria-hidden="true" />

      <div className="intro-frame">
        <main className="intro-stage">
          <div className="intro-head">
            <h1 id="intro-title" className="intro-name" ref={titleRef}>
              {PROFILE.name}
            </h1>
          </div>

          {/* Open central sightline framing the live painted Entry Portal */}
          <div className="intro-portal-window" aria-hidden="true" />

          <div className="intro-entry">
            <div className="intro-actions">
              <button
                type="button"
                className="intro-cta intro-cta--sound"
                tabIndex={isExiting ? -1 : undefined}
                onClick={() => dismissIntro(true)}
              >
                <span className="intro-cta-inner">
                  <IconSoundOn size={15} />
                  <span className="ui-label-trim">Enter with sound</span>
                </span>
              </button>

              <button
                type="button"
                className="intro-cta intro-cta--muted"
                tabIndex={isExiting ? -1 : undefined}
                onClick={() => dismissIntro(false)}
              >
                <span className="ui-label-trim">Enter muted</span>
              </button>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}
