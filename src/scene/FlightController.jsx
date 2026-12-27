import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { ENTRY_PORTAL, NODES } from '../data/portfolioData.js'
import {
  gameActions,
  getGameState,
  sampleTourSpline,
  useGameState,
  worldRef,
} from '../state/gameState.js'
import { soundEngine } from '../audio/soundEngine.js'
import {
  computeGliderBerthPose,
  computeSanctuaryActCameraPose,
} from '../paint/sanctuaryCameraChoreography.js'
import {
  FREE_FLIGHT_ORBIT_RADIUS,
  ORIGINS_ANCHOR,
  getSanctuaryApproachDir,
} from '../paint/sanctuaryFanMath.js'
import {
  clearPointerTarget,
  resetPointerReactivity,
  stepPointerReactivity,
  updatePointerTarget,
} from '../state/pointerReactivity.js'

const MAX_PULSE_RADIUS = 168
const PULSE_SPEED = 64
const PULSE_COOLDOWN = 0.65

const WHEEL_TIMELINE_SCALE = 0.00018
const TOUCH_TIMELINE_SCALE = 0.00024
const TOUCH_SWIPE_DEADZONE = 6
const TOUCH_INERTIA_DECAY = 6.5
const POINTER_BREAKAWAY_DEADZONE = 6
const FREE_FLIGHT_DWELL_SECONDS = 0.6
const FREE_FLIGHT_CALM_SPEED = 10.5
const FREE_FLIGHT_DISMISS_CLEAR_MARGIN = 6

const CORRIDOR_AXIS_CODES = new Set(['KeyW', 'ArrowUp', 'KeyS', 'ArrowDown'])

const FREE_FLIGHT_CODES = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'KeyQ',
  'KeyC',
])

const BREAKAWAY_FLIGHT_CODES = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowLeft',
  'ArrowRight',
  'KeyQ',
  'KeyC',
  'ShiftLeft',
  'ShiftRight',
])

const VERTICAL_ARROW_CODES = new Set(['ArrowUp', 'ArrowDown'])

const INTERACTIVE_UI_SELECTOR =
  'button, a, [role="tab"], [role="radio"], [data-sanctuary-interactive="true"]'

const INTRO_SHIP_SPAWN = [0, -2.2, 51.5]

function easeInOutQuint(t) {
  const x = THREE.MathUtils.clamp(t, 0, 1)
  return x < 0.5 ? 16 * x * x * x * x * x : 1 - Math.pow(-2 * x + 2, 5) / 2
}

function easeInOutCubic(t) {
  const x = THREE.MathUtils.clamp(t, 0, 1)
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}

const SCROLL_BLOCK_CODES = new Set([
  'Space',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'PageUp',
  'PageDown',
])

const NODE_MAP = Object.fromEntries(NODES.map((n) => [n.id, n]))
const NODE_POSITIONS = NODES.map((n) => ({
  node: n,
  vec: new THREE.Vector3(...n.position),
}))

function isTypingTarget(el) {
  if (!el) return false
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable
}

function isInteractiveSanctuaryControl(el) {
  if (!el || el.nodeType !== 1) return false
  if (typeof el.closest === 'function') {
    return Boolean(el.closest(INTERACTIVE_UI_SELECTOR))
  }
  const tag = el.tagName
  return tag === 'BUTTON' || tag === 'A'
}

function isInsideScrollableUI(target) {
  let el = target
  while (el && el !== document.body && el !== document.documentElement) {
    if (el.nodeType === 1) {
      if (el.getAttribute && el.getAttribute('data-scrollable') === 'true') {
        return true
      }
      const style = window.getComputedStyle(el)
      const overflowY = style.overflowY
      if (
        (overflowY === 'auto' || overflowY === 'scroll') &&
        el.scrollHeight > el.clientHeight + 2
      ) {
        return true
      }
    }
    el = el.parentElement
  }
  return false
}

function normalizeWheelDeltaY(e) {
  if (e.deltaMode === 1) return e.deltaY * 32
  if (e.deltaMode === 2) return e.deltaY * 320
  return e.deltaY
}

function wrapAngleDelta(diff) {
  let d = diff
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return d
}

export function FlightController() {
  const { camera, gl } = useThree()
  const { audioEnabled } = useGameState()

  const keysRef = useRef(new Set())
  const dragRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    moved: false,
    startedWhileFocused: false,
    yawDelta: 0,
    pitchDelta: 0,
  })
  const touchRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    lastTimeMs: 0,
    isVerticalSwipe: false,
    velocityTimeline: 0,
  })
  const lastPulseTimeRef = useRef(-10)
  const autopilotPulsedRef = useRef(null)
  const camInitRef = useRef(false)
  const wasOverrideRef = useRef(false)
  const smoothTargetRef = useRef(new THREE.Vector3(0, 0, 0))
  const angularVelRef = useRef({ yaw: 0, pitch: 0 })
  const prevOrbitAnglesRef = useRef({})
  const chimedNodesRef = useRef(new Set())
  const wasStartedRef = useRef(false)
  const introStartCamPosRef = useRef(new THREE.Vector3(...ENTRY_PORTAL.introCameraPos))
  const introStartCamTargetRef = useRef(new THREE.Vector3(...ENTRY_PORTAL.introCameraTarget))
  const introAutoDriftActiveRef = useRef(true)
  const gliderIntroProgressRef = useRef(0)
  const prevShipZRef = useRef(ENTRY_PORTAL.startPosition[2])
  const lastPortalAudioTimeRef = useRef(-10)
  const clearDragMovedRafRef = useRef(0)
  const pointerGuardsRef = useRef({
    isCoarsePointer: false,
    prefersReducedMotion: false,
    sawTouch: false,
  })

  const scratch = useMemo(
    () => ({
      forward: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      desiredPos: new THREE.Vector3(),
      desiredTarget: new THREE.Vector3(),
      toTarget: new THREE.Vector3(),
      arrivalPos: new THREE.Vector3(),
      standoffDir: new THREE.Vector3(),
      splinePos: new THREE.Vector3(),
      splineLook: new THREE.Vector3(),
      prevShipPos: new THREE.Vector3(),
      introSpawnPos: new THREE.Vector3(...INTRO_SHIP_SPAWN),
      introAnchorPos: new THREE.Vector3(),
      chasePos: new THREE.Vector3(),
      chaseTarget: new THREE.Vector3(),
      lookMat: new THREE.Matrix4(),
      targetQuat: new THREE.Quaternion(),
      rollQuat: new THREE.Quaternion(),
      parallaxEuler: new THREE.Euler(0, 0, 0, 'YXZ'),
      parallaxQuat: new THREE.Quaternion(),
      worldUp: new THREE.Vector3(0, 1, 0),
      zAxis: new THREE.Vector3(0, 0, 1),
      camRight: new THREE.Vector3(),
      camFwd: new THREE.Vector3(),
      nodeCenter: new THREE.Vector3(),
      camPose: {
        position: new THREE.Vector3(),
        target: new THREE.Vector3(),
        fov: 45,
        textZone: 'left',
      },
      berthPose: {
        position: new THREE.Vector3(),
        quaternion: new THREE.Quaternion(),
      },
    }),
    []
  )

  // Sync procedural audio engine with reactive audioEnabled state
  useEffect(() => {
    soundEngine.setEnabled(audioEnabled)
  }, [audioEnabled])

  // Keyboard, mouse-wheel hybrid scroll, and canvas pointer drag controls
  useEffect(() => {
    const dom = gl.domElement
    const reducedMotionMq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null
    const coarsePointerMq =
      typeof window.matchMedia === 'function' ? window.matchMedia('(pointer: coarse)') : null

    const syncMediaGuards = () => {
      pointerGuardsRef.current.prefersReducedMotion = Boolean(reducedMotionMq?.matches)
      pointerGuardsRef.current.isCoarsePointer = Boolean(coarsePointerMq?.matches)
      if (
        pointerGuardsRef.current.prefersReducedMotion ||
        pointerGuardsRef.current.isCoarsePointer
      ) {
        resetPointerReactivity(worldRef.pointer, { suppressed: true })
      }
    }
    syncMediaGuards()
    reducedMotionMq?.addEventListener?.('change', syncMediaGuards)
    coarsePointerMq?.addEventListener?.('change', syncMediaGuards)

    const clearOverrideAndSync = () => {
      if (worldRef.cameraOverride) {
        worldRef.cameraOverride = null
        worldRef.shipEuler.setFromQuaternion(worldRef.shipQuaternion, 'YXZ')
        camInitRef.current = false
      }
    }

    const handoffToFreeFlight = () => {
      clearOverrideAndSync()
      touchRef.current.velocityTimeline = 0
      if (worldRef.autopilotTargetId) {
        worldRef.autopilotTargetId = null
      }
      if (worldRef.navMode !== 'free') {
        worldRef.shipEuler.setFromQuaternion(worldRef.shipQuaternion, 'YXZ')
        worldRef.shipEuler.z = 0
        worldRef.scrollVelocity = 0
        worldRef.timelineVelocity = 0
        angularVelRef.current.yaw = 0
        angularVelRef.current.pitch = 0
        gameActions.setNavMode('free')
      }
    }

    const breakawayFromSanctuary = ({ calmHover = false } = {}) => {
      const curState = getGameState()
      if (!curState.focusedNodeId) return
      clearOverrideAndSync()
      introAutoDriftActiveRef.current = false
      touchRef.current.velocityTimeline = 0
      if (!curState.openExplorationUnlocked && worldRef.shipPosition.z < 2) {
        gameActions.unlockOpenExploration()
      }
      worldRef.freeFlightDwellTime = 0
      worldRef.freeFlightDwellNodeId = null
      gameActions.focusNode(null, 0, { reason: 'breakaway' })
      handoffToFreeFlight()
      if (calmHover) {
        worldRef.shipVelocity.set(0, 0, 0)
        worldRef.shipSpeed = 0
      }
    }

    const onKeyDown = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (isTypingTarget(document.activeElement)) return
      const state = getGameState()
      if (!state.started) return

      const code = e.code
      const activeIsSanctuaryControl = isInteractiveSanctuaryControl(document.activeElement)
      if (SCROLL_BLOCK_CODES.has(code)) {
        const allowNativeControlKey =
          activeIsSanctuaryControl &&
          (code === 'Space' || (state.focusedNodeId && VERTICAL_ARROW_CODES.has(code)))
        if (!allowNativeControlKey) {
          e.preventDefault()
        }
      }

      // While inside any act of a Sanctuary Page: PageUp/PageDown step acts, Escape/E exit to calm hover,
      // and any flight movement key immediately breaks away into free Glider flight.
      if (state.focusedNodeId) {
        if (code === 'PageDown') {
          if (!e.repeat && gameActions.stepSanctuaryAct(1)) {
            soundEngine.stageStep(1)
          }
          return
        }
        if (code === 'PageUp') {
          if (!e.repeat && gameActions.stepSanctuaryAct(-1)) {
            soundEngine.stageStep(-1)
          }
          return
        }
        if (code === 'Escape' || code === 'KeyE') {
          if (!e.repeat) {
            breakawayFromSanctuary({ calmHover: true })
            if (worldRef.autopilotTargetId) {
              worldRef.autopilotTargetId = null
            }
          }
          return
        }
        const isBreakawayKey =
          BREAKAWAY_FLIGHT_CODES.has(code) ||
          (VERTICAL_ARROW_CODES.has(code) && !activeIsSanctuaryControl)
        if (isBreakawayKey) {
          keysRef.current.add(code)
          breakawayFromSanctuary({ calmHover: false })
          return
        }
      }

      keysRef.current.add(code)

      // During Entry Corridor, lateral free-flight roam is locked; W/S propel along the aligned threshold.
      // Once Open Exploration unlocks, movement keys hand off seamlessly to inertial free flight.
      if (!state.focusedNodeId) {
        if (!state.openExplorationUnlocked) {
          if (CORRIDOR_AXIS_CODES.has(code)) {
            clearOverrideAndSync()
            introAutoDriftActiveRef.current = false
          }
        } else if (
          FREE_FLIGHT_CODES.has(code) ||
          code === 'ShiftLeft' ||
          code === 'ShiftRight'
        ) {
          introAutoDriftActiveRef.current = false
          handoffToFreeFlight()
        }
      }

      if (e.repeat) return

      // Space: Emit calm Unhued harmonic ripple (available in Open Exploration; yields to focused interactive buttons/tabs)
      if (code === 'Space') {
        if (activeIsSanctuaryControl) return
        if (!state.openExplorationUnlocked) return
        clearOverrideAndSync()
        const now = performance.now() * 0.001
        if (now - lastPulseTimeRef.current >= PULSE_COOLDOWN) {
          lastPulseTimeRef.current = now
          gameActions.triggerPulse()
          soundEngine.pulse()
        }
        return
      }

      // V: Toggle 3rd-person chase / 1st-person immersion camera (available in Open Exploration)
      if (code === 'KeyV') {
        if (!state.openExplorationUnlocked) return
        gameActions.toggleCameraMode()
        return
      }

      // E or Enter opens Act 1 when hovering inside a Sanctuary's arrival envelope (Enter yields to focused buttons/tabs/links)
      if (code === 'KeyE' || code === 'Enter') {
        if (code === 'Enter' && activeIsSanctuaryControl) return
        if (!state.focusedNodeId && worldRef.nearestNodeId) {
          const node = NODE_MAP[worldRef.nearestNodeId]
          if (node && worldRef.nearestNodeDist <= node.interactRadius) {
            worldRef.freeFlightDismissedNodeId = null
            worldRef.freeFlightDwellTime = 0
            worldRef.freeFlightDwellNodeId = null
            clearOverrideAndSync()
            gameActions.focusNode(node.id, 0)
            soundEngine.dock()
          }
        }
        return
      }

      // Escape: Cancel active autopilot
      if (code === 'Escape') {
        if (worldRef.autopilotTargetId) {
          worldRef.autopilotTargetId = null
        }
      }
    }

    const onKeyUp = (e) => {
      keysRef.current.delete(e.code)
    }

    const cancelClearDragRaf = () => {
      if (clearDragMovedRafRef.current) {
        window.cancelAnimationFrame(clearDragMovedRafRef.current)
        clearDragMovedRafRef.current = 0
      }
    }

    const onBlur = () => {
      keysRef.current.clear()
      dragRef.current.active = false
      cancelClearDragRaf()
      worldRef.lastPointerDragMoved = false
      touchRef.current.active = false
      touchRef.current.isVerticalSwipe = false
      touchRef.current.velocityTimeline = 0
      resetPointerReactivity(worldRef.pointer, { suppressed: false })
    }

    const onPointerLeave = () => {
      clearPointerTarget(worldRef.pointer)
    }

    const onWheel = (e) => {
      const state = getGameState()
      if (!state.started) return
      if (isInsideScrollableUI(e.target)) return

      e.preventDefault()
      const normDeltaY = normalizeWheelDeltaY(e)
      if (Math.abs(normDeltaY) < 0.5) return

      // Continuous unified scroll across Entry Corridor -> Entry Portal -> Sanctuary Acts 1..3 -> One Thread -> Next Sanctuary
      clearOverrideAndSync()
      introAutoDriftActiveRef.current = false
      touchRef.current.velocityTimeline = 0
      const clampedDelta = THREE.MathUtils.clamp(normDeltaY, -220, 220)
      gameActions.nudgeThreadScroll(clampedDelta * WHEEL_TIMELINE_SCALE)
    }

    const onPointerDown = (e) => {
      if (e.button !== 0) return
      if (e.pointerType === 'touch') return
      const state = getGameState()
      if (!state.started) return
      if (!state.openExplorationUnlocked && !state.focusedNodeId) return
      if (isInteractiveSanctuaryControl(e.target)) return

      cancelClearDragRaf()
      worldRef.lastPointerDragMoved = false
      dragRef.current.active = true
      resetPointerReactivity(worldRef.pointer, { suppressed: true })
      dragRef.current.moved = false
      dragRef.current.startX = e.clientX
      dragRef.current.startY = e.clientY
      dragRef.current.lastX = e.clientX
      dragRef.current.lastY = e.clientY
      dragRef.current.startedWhileFocused = Boolean(state.focusedNodeId)
    }

    const onPointerMove = (e) => {
      if (e.pointerType === 'touch') {
        pointerGuardsRef.current.sawTouch = true
        resetPointerReactivity(worldRef.pointer, { suppressed: true })
        return
      }
      if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
        pointerGuardsRef.current.sawTouch = false
      }

      const locked = document.pointerLockElement === dom
      if (
        !dragRef.current.active &&
        !locked &&
        !worldRef.cameraOverride &&
        !pointerGuardsRef.current.isCoarsePointer &&
        !pointerGuardsRef.current.prefersReducedMotion
      ) {
        updatePointerTarget(
          worldRef.pointer,
          e.clientX,
          e.clientY,
          window.innerWidth,
          window.innerHeight
        )
      }

      const state = getGameState()
      if (!state.started) return
      if (!state.openExplorationUnlocked && !state.focusedNodeId) return

      if (!dragRef.current.active && !locked) return

      let dx = 0
      let dy = 0
      if (locked) {
        dx = e.movementX || 0
        dy = e.movementY || 0
      } else {
        dx = e.clientX - dragRef.current.lastX
        dy = e.clientY - dragRef.current.lastY
        dragRef.current.lastX = e.clientX
        dragRef.current.lastY = e.clientY
      }

      const totalDragDist = locked
        ? Math.hypot(dx, dy)
        : Math.hypot(e.clientX - dragRef.current.startX, e.clientY - dragRef.current.startY)

      if (totalDragDist > POINTER_BREAKAWAY_DEADZONE) {
        worldRef.lastPointerDragMoved = true
      }

      if (state.focusedNodeId) {
        if (totalDragDist <= POINTER_BREAKAWAY_DEADZONE) return
        dragRef.current.moved = true
        breakawayFromSanctuary({ calmHover: false })
      } else if (Math.abs(dx) + Math.abs(dy) > 1.5) {
        dragRef.current.moved = true
        handoffToFreeFlight()
      }

      dragRef.current.yawDelta -= dx * 0.0038
      dragRef.current.pitchDelta -= dy * 0.0032
    }

    const onPointerUp = () => {
      dragRef.current.active = false
      dragRef.current.startedWhileFocused = false
      if (worldRef.lastPointerDragMoved) {
        cancelClearDragRaf()
        clearDragMovedRafRef.current = window.requestAnimationFrame(() => {
          worldRef.lastPointerDragMoved = false
          clearDragMovedRafRef.current = 0
        })
      }
    }

    const onTouchStart = (e) => {
      pointerGuardsRef.current.sawTouch = true
      resetPointerReactivity(worldRef.pointer, { suppressed: true })
      const state = getGameState()
      if (!state.started) return
      if (e.touches.length !== 1) {
        touchRef.current.active = false
        touchRef.current.isVerticalSwipe = false
        return
      }
      if (isInsideScrollableUI(e.target)) return
      const touch = e.touches[0]
      touchRef.current.active = true
      touchRef.current.startX = touch.clientX
      touchRef.current.startY = touch.clientY
      touchRef.current.lastX = touch.clientX
      touchRef.current.lastY = touch.clientY
      touchRef.current.lastTimeMs = performance.now()
      touchRef.current.isVerticalSwipe = false
      touchRef.current.velocityTimeline = 0
    }

    const onTouchMove = (e) => {
      const tr = touchRef.current
      if (!tr.active || e.touches.length !== 1) return
      const state = getGameState()
      if (!state.started) return
      if (isInsideScrollableUI(e.target)) return

      const touch = e.touches[0]
      const totalDx = touch.clientX - tr.startX
      const totalDy = touch.clientY - tr.startY
      const stepDy = tr.lastY - touch.clientY

      if (!tr.isVerticalSwipe) {
        if (
          Math.abs(totalDy) > TOUCH_SWIPE_DEADZONE &&
          Math.abs(totalDy) > Math.abs(totalDx) * 1.15
        ) {
          tr.isVerticalSwipe = true
        } else {
          tr.lastX = touch.clientX
          tr.lastY = touch.clientY
          return
        }
      }

      e.preventDefault()
      clearOverrideAndSync()
      introAutoDriftActiveRef.current = false

      const nowMs = performance.now()
      const dtSec = Math.max(0.008, (nowMs - tr.lastTimeMs) * 0.001)
      const deltaTimeline = THREE.MathUtils.clamp(stepDy * TOUCH_TIMELINE_SCALE, -0.06, 0.06)
      gameActions.nudgeThreadScroll(deltaTimeline)

      const instVel = THREE.MathUtils.clamp(deltaTimeline / dtSec, -0.28, 0.28)
      tr.velocityTimeline = THREE.MathUtils.lerp(tr.velocityTimeline, instVel, 0.45)
      tr.lastX = touch.clientX
      tr.lastY = touch.clientY
      tr.lastTimeMs = nowMs
    }

    const onTouchEnd = () => {
      const tr = touchRef.current
      if (!tr.isVerticalSwipe || performance.now() - tr.lastTimeMs > 120) {
        tr.velocityTimeline = 0
      }
      tr.active = false
      tr.isVerticalSwipe = false
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    window.addEventListener('wheel', onWheel, { passive: false })
    dom.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointerleave', onPointerLeave)
    document.documentElement.addEventListener('pointerleave', onPointerLeave)
    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: false })
    window.addEventListener('touchend', onTouchEnd)
    window.addEventListener('touchcancel', onTouchEnd)

    return () => {
      cancelClearDragRaf()
      worldRef.lastPointerDragMoved = false
      reducedMotionMq?.removeEventListener?.('change', syncMediaGuards)
      coarsePointerMq?.removeEventListener?.('change', syncMediaGuards)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('wheel', onWheel)
      dom.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointerleave', onPointerLeave)
      document.documentElement.removeEventListener('pointerleave', onPointerLeave)
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('touchend', onTouchEnd)
      window.removeEventListener('touchcancel', onTouchEnd)
    }
  }, [gl])

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05)
    const state = getGameState()
    const t = worldRef.time

    // CRITICAL for deterministic shot preset mode:
    // Never overwrite camera.position / camera.fov / ship state / preset pulse while cameraOverride is active.
    if (worldRef.cameraOverride) {
      wasOverrideRef.current = true
      resetPointerReactivity(worldRef.pointer, { suppressed: true })
      prevShipZRef.current = worldRef.shipPosition.z
      soundEngine.setThrust(0, false, 0)
      soundEngine.setPortalProximity(0, 0)
      return
    }

    const applyCameraPointerParallax = () => {
      const yaw = worldRef.pointer.cameraYawRad
      const pitch = worldRef.pointer.cameraPitchRad
      if (Math.abs(yaw) > 1e-6 || Math.abs(pitch) > 1e-6) {
        scratch.parallaxEuler.set(pitch, yaw, 0, 'YXZ')
        scratch.parallaxQuat.setFromEuler(scratch.parallaxEuler)
        camera.quaternion.multiply(scratch.parallaxQuat)
      }
    }

    if (wasOverrideRef.current) {
      wasOverrideRef.current = false
      worldRef.shipEuler.setFromQuaternion(worldRef.shipQuaternion, 'YXZ')
      camInitRef.current = false
      prevShipZRef.current = worldRef.shipPosition.z
    }

    // 1. Pre-start calm frontal landing framing of the active Entry Portal [0, 0, 0]
    if (!state.started) {
      wasStartedRef.current = false
      introAutoDriftActiveRef.current = true
      gliderIntroProgressRef.current = 0

      const baseCam = ENTRY_PORTAL.introCameraPos
      const baseTgt = ENTRY_PORTAL.introCameraTarget
      const breathX = baseCam[0] + Math.sin(t * 0.14) * 1.15
      const breathY = baseCam[1] + Math.sin(t * 0.21) * 0.32
      const breathZ = baseCam[2] + Math.cos(t * 0.14) * 0.65

      scratch.desiredPos.set(breathX, breathY, breathZ)
      scratch.desiredTarget.set(baseTgt[0], baseTgt[1], baseTgt[2])

      if (!camInitRef.current) {
        camera.position.copy(scratch.desiredPos)
        smoothTargetRef.current.copy(scratch.desiredTarget)
        camInitRef.current = true
      } else {
        const k = 1 - Math.exp(-2.4 * delta)
        camera.position.lerp(scratch.desiredPos, k)
        smoothTargetRef.current.lerp(scratch.desiredTarget, k)
      }
      camera.lookAt(smoothTargetRef.current)

      // Snapshot exact landing camera pose (base un-offset orientation target) for seamless 3.0s transition on Enter
      introStartCamPosRef.current.copy(camera.position)
      introStartCamTargetRef.current.copy(smoothTargetRef.current)

      stepPointerReactivity(worldRef.pointer, delta, {
        isDragging: dragRef.current.active || document.pointerLockElement === gl.domElement,
        hasCameraOverride: false,
        isCoarsePointer:
          pointerGuardsRef.current.isCoarsePointer ||
          pointerGuardsRef.current.sawTouch ||
          touchRef.current.active,
        prefersReducedMotion: pointerGuardsRef.current.prefersReducedMotion,
        isFreeFlightSteering: false,
      })
      applyCameraPointerParallax()

      const introFovAlpha = 1 - Math.exp(-3.5 * delta)
      const nextIntroFov = THREE.MathUtils.lerp(camera.fov, 46, introFovAlpha)
      if (Math.abs(nextIntroFov - camera.fov) > 0.01) {
        camera.fov = nextIntroFov
        camera.updateProjectionMatrix()
      }

      // Park the Glider behind and below the landing camera so Entry Portal stays unobstructed on IntroScreen
      worldRef.shipPosition.copy(scratch.introSpawnPos)
      worldRef.shipEuler.set(0, 0, 0, 'YXZ')
      worldRef.shipQuaternion.setFromEuler(worldRef.shipEuler)
      worldRef.bankAngle = 0
      worldRef.shipSpeed = 1.6
      worldRef.boosting = false
      worldRef.scrollVelocity = 0
      worldRef.turnRate = 0
      worldRef.motionIntensity = 0.18
      prevShipZRef.current = worldRef.shipPosition.z
      soundEngine.setThrust(0, false, 0)
      soundEngine.setPortalProximity(0, 0)
      return
    }

    // One-time seamless launch handoff on Enter: start Glider just behind/below camera to glide gracefully into Start
    if (!wasStartedRef.current) {
      wasStartedRef.current = true
      introAutoDriftActiveRef.current = true
      gliderIntroProgressRef.current = 0
      worldRef.shipPosition.copy(scratch.introSpawnPos)
      worldRef.shipEuler.set(0, 0, 0, 'YXZ')
      worldRef.shipQuaternion.identity()
      worldRef.shipVelocity.set(0, 0, 0)
      prevShipZRef.current = worldRef.shipPosition.z
    }

    // 2. Advance active calm Unhued harmonic ripple (0 -> 96 units)
    if (worldRef.pulseActive) {
      worldRef.pulseRadius += delta * PULSE_SPEED
      const progress = THREE.MathUtils.clamp(worldRef.pulseRadius / MAX_PULSE_RADIUS, 0, 1)
      worldRef.pulseStrength = Math.max(0, 1 - Math.pow(progress, 1.38))
      if (worldRef.pulseRadius >= MAX_PULSE_RADIUS) {
        worldRef.pulseActive = false
        worldRef.pulseRadius = 0
        worldRef.pulseStrength = 0
      }
    }

    // 3. Hybrid Glider Navigation: Continuous Timeline / 3-Act Sanctuary Page / Autopilot / Free Flight
    const keys = keysRef.current
    const prevYawForTurn = worldRef.shipEuler.y
    let instantTurnRate = 0

    // Apply smooth damped release velocity after vertical touch swipe
    if (!touchRef.current.active && Math.abs(touchRef.current.velocityTimeline) > 0.0004) {
      gameActions.nudgeThreadScroll(touchRef.current.velocityTimeline * delta)
      touchRef.current.velocityTimeline *= Math.exp(-TOUCH_INERTIA_DECAY * delta)
      if (Math.abs(touchRef.current.velocityTimeline) <= 0.0004) {
        touchRef.current.velocityTimeline = 0
      }
    }

    // 3a. Unified continuous timeline damping in 'thread' mode (drives travel AND 3-act Sanctuary Pages)
    let liveState = state
    let rawSplineDelta = 0
    if (worldRef.navMode === 'thread' && !worldRef.autopilotTargetId) {
      // During Entry Corridor before reaching Origins, W/S propel along the aligned threshold
      if (!liveState.openExplorationUnlocked && !liveState.focusedNodeId) {
        const corridorForward =
          (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
          (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0)

        if (corridorForward !== 0) {
          introAutoDriftActiveRef.current = false
          gameActions.nudgeThreadScroll(corridorForward * delta * 0.026)
        } else if (
          introAutoDriftActiveRef.current &&
          worldRef.introTransitionProgress > 0.16 &&
          worldRef.introTransitionProgress <= 1
        ) {
          // Subtle initial forward drift during the ~3.0s approach so the world pulls gently toward the vortex
          const driftT = THREE.MathUtils.clamp((worldRef.introTransitionProgress - 0.16) / 0.84, 0, 1)
          const driftTarget = 0.008 * easeInOutCubic(driftT)
          if (worldRef.timelineTarget < driftTarget) {
            worldRef.timelineTarget = driftTarget
          }
        }
      }

      const prevTimeline = worldRef.timelineProgress || 0
      const prevSplineProgress = worldRef.scrollProgress || 0
      const timelineDamp = 1 - Math.exp(-5.4 * delta)
      worldRef.timelineProgress = THREE.MathUtils.lerp(
        prevTimeline,
        worldRef.timelineTarget || 0,
        timelineDamp
      )
      if (Math.abs((worldRef.timelineTarget || 0) - worldRef.timelineProgress) < 0.00003) {
        worldRef.timelineProgress = worldRef.timelineTarget || 0
      }

      const rawTimelineVel = (worldRef.timelineProgress - prevTimeline) / Math.max(delta, 0.004)
      worldRef.timelineVelocity = THREE.MathUtils.lerp(
        worldRef.timelineVelocity || 0,
        rawTimelineVel,
        1 - Math.exp(-10 * delta)
      )

      const syncResult = gameActions.syncTimelineState(worldRef.timelineProgress)
      rawSplineDelta = (worldRef.scrollProgress || 0) - prevSplineProgress
      if (syncResult?.enteredSanctuary) {
        soundEngine.dock()
      } else if (syncResult?.actStepDir) {
        soundEngine.stageStep(syncResult.actStepDir)
      }
      liveState = getGameState()
    } else {
      worldRef.timelineVelocity = THREE.MathUtils.lerp(
        worldRef.timelineVelocity || 0,
        0,
        1 - Math.exp(-8 * delta)
      )
    }

    let isFocused = Boolean(liveState.focusedNodeId)
    let focusedNode = isFocused ? NODE_MAP[liveState.focusedNodeId] : null

    if (isFocused && focusedNode) {
      // Smoothly berth the Glider behind/peripheral to the active act camera so dioramas, 20-node graphs & Companion Robot stay unobstructed
      worldRef.shipVelocity.multiplyScalar(Math.exp(-5.5 * delta))
      worldRef.shipSpeed = worldRef.shipVelocity.length()
      worldRef.scrollVelocity = THREE.MathUtils.lerp(worldRef.scrollVelocity, 0, 1 - Math.exp(-8 * delta))
      worldRef.boosting = false
      worldRef.bankAngle = THREE.MathUtils.lerp(worldRef.bankAngle, 0, 1 - Math.exp(-5 * delta))

      const actPose = computeSanctuaryActCameraPose(
        focusedNode.id,
        liveState.sanctuaryAct ?? 0,
        t,
        scratch.camPose
      )
      const berth = computeGliderBerthPose(
        actPose.position,
        actPose.target,
        actPose.textZone,
        t,
        scratch.berthPose
      )

      worldRef.shipPosition.lerp(berth.position, 1 - Math.exp(-3.4 * delta))
      worldRef.shipQuaternion.slerp(berth.quaternion, 1 - Math.exp(-3.8 * delta))
      worldRef.shipEuler.setFromQuaternion(worldRef.shipQuaternion, 'YXZ')
    } else if (worldRef.autopilotTargetId && NODE_MAP[worldRef.autopilotTargetId]) {
      // Smooth Autopilot Approach to Target Sanctuary (front-facing approach from Origins / Entry Portal)
      const targetNode = NODE_MAP[worldRef.autopilotTargetId]
      scratch.nodeCenter.set(...targetNode.position)

      if (Array.isArray(targetNode.arrivalPosition)) {
        scratch.arrivalPos.set(...targetNode.arrivalPosition)
      } else {
        const [axDir, ayDir, azDir] = getSanctuaryApproachDir(targetNode)
        scratch.standoffDir.set(axDir, ayDir, azDir).normalize()
        const arrivalDist = targetNode.radius + 17.5
        scratch.arrivalPos
          .copy(scratch.nodeCenter)
          .addScaledVector(scratch.standoffDir, arrivalDist)
        scratch.arrivalPos.y += 2.2
      }

      scratch.toTarget.subVectors(scratch.arrivalPos, worldRef.shipPosition)
      const distToArrival = scratch.toTarget.length()
      const distToNode = worldRef.shipPosition.distanceTo(scratch.nodeCenter)

      // Gently emit a harmonic ripple on approach if target isn't yet awakened
      if (
        distToNode < 46 &&
        (worldRef.nodeAwakening[targetNode.id] || 0) < 0.8 &&
        !worldRef.pulseActive &&
        autopilotPulsedRef.current !== targetNode.id
      ) {
        autopilotPulsedRef.current = targetNode.id
        gameActions.triggerPulse()
        soundEngine.pulse()
      }

      const aimPoint = distToArrival > 12 ? scratch.arrivalPos : scratch.nodeCenter
      scratch.lookMat.lookAt(worldRef.shipPosition, aimPoint, scratch.worldUp)
      scratch.targetQuat.setFromRotationMatrix(scratch.lookMat)

      const turnAlpha = 1 - Math.exp(-4.0 * delta)
      worldRef.shipQuaternion.slerp(scratch.targetQuat, turnAlpha)
      worldRef.shipEuler.setFromQuaternion(worldRef.shipQuaternion, 'YXZ')

      const yawDiff = wrapAngleDelta(worldRef.shipEuler.y - prevYawForTurn)
      instantTurnRate = yawDiff / Math.max(delta, 0.008)
      const targetBank = THREE.MathUtils.clamp(instantTurnRate * 0.26, -0.42, 0.42)
      worldRef.bankAngle = THREE.MathUtils.lerp(worldRef.bankAngle, targetBank, 1 - Math.exp(-5.8 * delta))

      const desiredSpeed = THREE.MathUtils.clamp(distToArrival * 1.35, 6, 68)
      scratch.toTarget.normalize().multiplyScalar(desiredSpeed)
      worldRef.shipVelocity.lerp(scratch.toTarget, 1 - Math.exp(-3.2 * delta))
      worldRef.shipPosition.addScaledVector(worldRef.shipVelocity, delta)
      worldRef.shipSpeed = worldRef.shipVelocity.length()
      worldRef.scrollVelocity = 0
      worldRef.boosting = distToArrival > 56

      if (distToArrival < 3.5 || distToNode < targetNode.radius + 17.0) {
        worldRef.autopilotTargetId = null
        autopilotPulsedRef.current = null
        worldRef.boosting = false
        worldRef.shipVelocity.multiplyScalar(0.22)
        worldRef.freeFlightDismissedNodeId = null
        gameActions.focusNode(targetNode.id, 0)
        soundEngine.dock()
        liveState = getGameState()
        isFocused = Boolean(liveState.focusedNodeId)
        focusedNode = isFocused ? NODE_MAP[liveState.focusedNodeId] : null
      }
    } else if (worldRef.navMode === 'thread') {
      // Guided Spline Glide along the Entry Corridor / continuous One Thread tour curve
      const rawScrollVel = rawSplineDelta / Math.max(delta, 0.004)
      worldRef.scrollVelocity = THREE.MathUtils.lerp(
        worldRef.scrollVelocity,
        rawScrollVel,
        1 - Math.exp(-10 * delta)
      )

      sampleTourSpline(worldRef.scrollProgress, scratch.splinePos, scratch.splineLook)

      // Subtle living hover bob while resting along the thread
      const hoverY = Math.sin(t * 1.05) * 0.22
      scratch.splinePos.y += hoverY
      scratch.introAnchorPos.copy(scratch.splinePos)

      // Glide the Glider smoothly from behind/below the landing camera into aligned Start during the ~3.0s intro approach
      if (gliderIntroProgressRef.current < 1) {
        const glideDuration = introAutoDriftActiveRef.current ? 2.75 : 1.15
        gliderIntroProgressRef.current = Math.min(1, gliderIntroProgressRef.current + delta / glideDuration)
        const glideEase = 1 - Math.pow(1 - gliderIntroProgressRef.current, 2.8)
        scratch.splinePos.lerpVectors(scratch.introSpawnPos, scratch.introAnchorPos, glideEase)
      }

      scratch.prevShipPos.copy(worldRef.shipPosition)
      const posGlide = 1 - Math.exp(-7.2 * delta)
      worldRef.shipPosition.lerp(scratch.splinePos, posGlide)

      // Smooth velocity & physical glide speed for silk ribbon, dust, audio & PostFX
      const invDelta = 1 / Math.max(delta, 0.004)
      scratch.toTarget.subVectors(worldRef.shipPosition, scratch.prevShipPos).multiplyScalar(invDelta)
      worldRef.shipVelocity.lerp(scratch.toTarget, 1 - Math.exp(-9.0 * delta))
      const physicalSpeed = worldRef.shipVelocity.length()
      worldRef.shipSpeed = THREE.MathUtils.lerp(worldRef.shipSpeed, Math.max(2.0, physicalSpeed), 1 - Math.exp(-7.5 * delta))

      // Face smoothly toward sanctuary / curve look target
      scratch.lookMat.lookAt(worldRef.shipPosition, scratch.splineLook, scratch.worldUp)
      scratch.targetQuat.setFromRotationMatrix(scratch.lookMat)
      worldRef.shipQuaternion.slerp(scratch.targetQuat, 1 - Math.exp(-5.5 * delta))
      worldRef.shipEuler.setFromQuaternion(worldRef.shipQuaternion, 'YXZ')

      const yawDiff = wrapAngleDelta(worldRef.shipEuler.y - prevYawForTurn)
      instantTurnRate = yawDiff / Math.max(delta, 0.008)
      const targetBank = THREE.MathUtils.clamp(instantTurnRate * 0.34, -0.38, 0.38)
      worldRef.bankAngle = THREE.MathUtils.lerp(worldRef.bankAngle, targetBank, 1 - Math.exp(-5.5 * delta))

      worldRef.boosting = Math.abs(worldRef.scrollVelocity) > 0.085
    } else {
      // Silky, Calm Inertial 3D Free-Flight Controls (WASD / Q C / Drag / Shift Dash)
      worldRef.scrollVelocity = THREE.MathUtils.lerp(worldRef.scrollVelocity, 0, 1 - Math.exp(-8 * delta))

      const forwardInput =
        (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
        (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0)
      const turnInput =
        (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) -
        (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0)
      const pitchInput = (keys.has('KeyQ') ? 1 : 0) - (keys.has('KeyC') ? 1 : 0)
      const shiftHeld = keys.has('ShiftLeft') || keys.has('ShiftRight')

      const targetYawRate = turnInput * 1.42
      const targetPitchRate = pitchInput * 1.05
      const angLerp = 1 - Math.exp(-7.8 * delta)
      angularVelRef.current.yaw = THREE.MathUtils.lerp(angularVelRef.current.yaw, targetYawRate, angLerp)
      angularVelRef.current.pitch = THREE.MathUtils.lerp(angularVelRef.current.pitch, targetPitchRate, angLerp)

      const dragYaw = dragRef.current.yawDelta
      const dragPitch = dragRef.current.pitchDelta
      dragRef.current.yawDelta = 0
      dragRef.current.pitchDelta = 0

      worldRef.shipEuler.order = 'YXZ'
      worldRef.shipEuler.y += angularVelRef.current.yaw * delta + dragYaw
      worldRef.shipEuler.x = THREE.MathUtils.clamp(
        worldRef.shipEuler.x + angularVelRef.current.pitch * delta + dragPitch,
        -1.12,
        1.12
      )
      worldRef.shipEuler.z = 0
      worldRef.shipQuaternion.setFromEuler(worldRef.shipEuler)

      instantTurnRate = angularVelRef.current.yaw + dragYaw / Math.max(delta, 0.01)

      scratch.forward.set(0, 0, -1).applyQuaternion(worldRef.shipQuaternion).normalize()
      scratch.right.set(1, 0, 0).applyQuaternion(worldRef.shipQuaternion).normalize()
      scratch.up.set(0, 1, 0).applyQuaternion(worldRef.shipQuaternion).normalize()

      const boosting = shiftHeld && forwardInput >= 0
      worldRef.boosting = boosting

      const accel = boosting ? 88 : 48
      const maxSpeed = boosting ? 84 : 46

      const effectiveThrust = boosting && forwardInput === 0 ? 0.82 : forwardInput
      if (effectiveThrust !== 0) {
        worldRef.shipVelocity.addScaledVector(scratch.forward, effectiveThrust * accel * delta)
      }

      if (turnInput !== 0) {
        const lateralCarve = -turnInput * (boosting ? 14.5 : 10.0)
        worldRef.shipVelocity.addScaledVector(scratch.right, lateralCarve * delta)
      }

      const dampingRate = effectiveThrust !== 0 ? 1.4 : 2.15
      worldRef.shipVelocity.multiplyScalar(Math.exp(-dampingRate * delta))

      const speed = worldRef.shipVelocity.length()
      if (speed > maxSpeed) {
        worldRef.shipVelocity.multiplyScalar(maxSpeed / speed)
      }

      // Soft outer orbital boundary centered on Origins so the entire expanded -Z Sanctuary Fan is freely navigable
      scratch.toTarget.set(
        worldRef.shipPosition.x - ORIGINS_ANCHOR.position[0],
        worldRef.shipPosition.y - ORIGINS_ANCHOR.position[1],
        worldRef.shipPosition.z - ORIGINS_ANCHOR.position[2]
      )
      const distFromFanCenter = scratch.toTarget.length()
      if (distFromFanCenter > FREE_FLIGHT_ORBIT_RADIUS) {
        const pullBack = (distFromFanCenter - FREE_FLIGHT_ORBIT_RADIUS) * 0.42 * delta
        worldRef.shipVelocity.addScaledVector(
          scratch.toTarget.normalize().negate(),
          pullBack * 11
        )
      }

      worldRef.shipPosition.addScaledVector(worldRef.shipVelocity, delta)
      worldRef.shipSpeed = worldRef.shipVelocity.length()

      const dragBank = THREE.MathUtils.clamp((dragYaw / Math.max(delta, 0.012)) * 0.2, -0.4, 0.4)
      const targetBank = THREE.MathUtils.clamp(turnInput * 0.38 + dragBank, -0.46, 0.46)
      worldRef.bankAngle = THREE.MathUtils.lerp(worldRef.bankAngle, targetBank, 1 - Math.exp(-6.0 * delta))
    }

    // 4. Update dynamic motionIntensity & turnRate for Yogi Suria optical PostFX
    worldRef.turnRate = THREE.MathUtils.lerp(
      worldRef.turnRate,
      THREE.MathUtils.clamp(instantTurnRate, -3.5, 3.5),
      1 - Math.exp(-8.0 * delta)
    )

    const speedEnergy = THREE.MathUtils.clamp(worldRef.shipSpeed / 56, 0, 0.42)
    const scrollSurge = THREE.MathUtils.clamp(Math.abs(worldRef.scrollVelocity) * 2.4, 0, 0.32)
    const boostSurge = worldRef.boosting ? 0.26 : 0
    const turnSurge = THREE.MathUtils.clamp(Math.abs(worldRef.turnRate) * 0.14, 0, 0.18)
    const targetMotion = isFocused
      ? 0.2
      : THREE.MathUtils.clamp(0.18 + speedEnergy + scrollSurge + boostSurge + turnSurge, 0.18, 1.0)
    worldRef.motionIntensity = THREE.MathUtils.lerp(
      worldRef.motionIntensity,
      targetMotion,
      1 - Math.exp(-5.5 * delta)
    )

    // 5. Unhued Proximity + Tangential Orbit Awakening + Harmonic Ripple Ignition
    let nearestNode = null
    let nearestDist = Infinity
    const prevAngles = prevOrbitAnglesRef.current

    for (let i = 0; i < NODE_POSITIONS.length; i++) {
      const { node, vec } = NODE_POSITIONS[i]
      const dShip = worldRef.shipPosition.distanceTo(vec)

      if (dShip < nearestDist) {
        nearestDist = dShip
        nearestNode = node
      }

      const currentAwaken = worldRef.nodeAwakening[node.id] || 0
      if (currentAwaken >= 0.65) {
        chimedNodesRef.current.add(node.id)
      }
      let nextAwaken = currentAwaken

      // Unhued proximity & tangential orbit awakening calibrated to match thread arrival standoff (radius + 17.5)
      const proxOuter = node.interactRadius + 22
      const fullAwakeInner = node.radius + 18.5
      if (dShip < proxOuter) {
        const innerSpan = Math.max(4, proxOuter - fullAwakeInner)
        const proxLevel = THREE.MathUtils.clamp(1 - (dShip - fullAwakeInner) / innerSpan, 0, 1)
        if (proxLevel > nextAwaken) {
          nextAwaken = THREE.MathUtils.lerp(nextAwaken, proxLevel, 1 - Math.exp(-3.4 * delta))
        }

        // Track tangential angular motion around the sanctuary (orbiting/gliding around it awakens smoothly)
        const azim = Math.atan2(worldRef.shipPosition.z - vec.z, worldRef.shipPosition.x - vec.x)
        const prevAzim = prevAngles[node.id]
        if (typeof prevAzim === 'number') {
          const dAngle = Math.abs(wrapAngleDelta(azim - prevAzim))
          if (dAngle > 0.0005 && dAngle < 0.5) {
            worldRef.nodeOrbitAccum[node.id] = (worldRef.nodeOrbitAccum[node.id] || 0) + dAngle
            const orbitWeight = 0.45 + 0.55 * proxLevel
            nextAwaken = Math.min(1, nextAwaken + dAngle * 0.52 * orbitWeight)
          }
        }
        prevAngles[node.id] = azim

        // Gentle aura soak when gliding or hovering inside sanctuary arrival envelope
        if (dShip < Math.max(node.interactRadius * 1.15, fullAwakeInner + 2.5)) {
          nextAwaken = Math.min(1, nextAwaken + delta * 0.68)
        }
      } else {
        prevAngles[node.id] = null
      }

      // Contemplative auto-awakening for Origins upon emerging from Entry Portal (without auto-opening SpatialNarrative)
      if (node.id === 'origins' && dShip < 44) {
        const originsRamp = THREE.MathUtils.lerp(currentAwaken, 1.0, 1 - Math.exp(-2.8 * delta)) + delta * 0.42
        nextAwaken = Math.min(1, Math.max(nextAwaken, originsRamp))
      }

      // Active harmonic ripple wavefront awakening
      if (worldRef.pulseActive) {
        const dPulse = worldRef.pulseOrigin.distanceTo(vec)
        const waveFront = worldRef.pulseRadius
        if (waveFront >= dPulse - node.radius - 3 && waveFront <= dPulse + node.radius + 18) {
          nextAwaken = Math.min(1, nextAwaken + delta * 2.15)
        }
      }

      if (nextAwaken > currentAwaken + 0.0005) {
        gameActions.markNodeAwakened(node.id, nextAwaken)
        if (currentAwaken < 0.65 && nextAwaken >= 0.65 && !chimedNodesRef.current.has(node.id)) {
          chimedNodesRef.current.add(node.id)
          soundEngine.awaken()
        }
      }
    }

    worldRef.nearestNodeId = nearestNode ? nearestNode.id : null
    worldRef.nearestNodeDist = nearestDist

    const interactableId =
      nearestNode && nearestDist <= nearestNode.interactRadius ? nearestNode.id : null
    gameActions.setNearestNode(interactableId)

    // 5b. Non-hijacking free-flight calm post-release dwell (~0.6s inside arrival envelope opens Act 1)
    if (worldRef.freeFlightDismissedNodeId) {
      const dismissedNode = NODE_MAP[worldRef.freeFlightDismissedNodeId]
      if (
        !dismissedNode ||
        worldRef.shipPosition.distanceTo(scratch.nodeCenter.set(...dismissedNode.position)) >
          dismissedNode.interactRadius + FREE_FLIGHT_DISMISS_CLEAR_MARGIN
      ) {
        worldRef.freeFlightDismissedNodeId = null
      }
    }

    let hasActiveFreeFlightInput =
      dragRef.current.active || keys.has('ShiftLeft') || keys.has('ShiftRight')
    if (!hasActiveFreeFlightInput) {
      for (const code of FREE_FLIGHT_CODES) {
        if (keys.has(code)) {
          hasActiveFreeFlightInput = true
          break
        }
      }
    }

    if (
      worldRef.navMode === 'free' &&
      !isFocused &&
      liveState.openExplorationUnlocked &&
      !worldRef.autopilotTargetId &&
      nearestNode &&
      nearestDist <= nearestNode.interactRadius &&
      nearestNode.id !== worldRef.freeFlightDismissedNodeId &&
      !hasActiveFreeFlightInput &&
      worldRef.shipSpeed < FREE_FLIGHT_CALM_SPEED
    ) {
      if (worldRef.freeFlightDwellNodeId !== nearestNode.id) {
        worldRef.freeFlightDwellNodeId = nearestNode.id
        worldRef.freeFlightDwellTime = 0
      }
      worldRef.freeFlightDwellTime += delta
      if (worldRef.freeFlightDwellTime >= FREE_FLIGHT_DWELL_SECONDS) {
        worldRef.freeFlightDwellTime = 0
        worldRef.freeFlightDwellNodeId = null
        gameActions.focusNode(nearestNode.id, 0)
        soundEngine.dock()
        liveState = getGameState()
        isFocused = Boolean(liveState.focusedNodeId)
        focusedNode = isFocused ? NODE_MAP[liveState.focusedNodeId] : null
      }
    } else {
      worldRef.freeFlightDwellNodeId = null
      worldRef.freeFlightDwellTime = 0
    }

    // Step shared 60fps pointer reactivity (active during Entry Corridor, One Thread, and Sanctuary 3-act framing;
    // yields immediately during drag, breakaway into free flight, free-flight manual steering, touch, or reduced motion,
    // without suppressing rail/corridor-axis keys while cruising in navMode === 'thread')
    const isFreeFlightSteering =
      worldRef.navMode === 'free' &&
      !isFocused &&
      (hasActiveFreeFlightInput ||
        Math.abs(angularVelRef.current.yaw) > 0.01 ||
        Math.abs(angularVelRef.current.pitch) > 0.01 ||
        worldRef.shipSpeed > 3.0)

    stepPointerReactivity(worldRef.pointer, delta, {
      isDragging: dragRef.current.active || document.pointerLockElement === gl.domElement,
      hasCameraOverride: false,
      isCoarsePointer:
        pointerGuardsRef.current.isCoarsePointer ||
        pointerGuardsRef.current.sawTouch ||
        touchRef.current.active,
      prefersReducedMotion: pointerGuardsRef.current.prefersReducedMotion,
      isFreeFlightSteering,
    })

    // 6. Camera Framing: 3-Act Asymmetric Sanctuary Page / 1st-Person View / 3rd-Person Chase
    let targetFov = 48

    if (isFocused && focusedNode) {
      const actPose = computeSanctuaryActCameraPose(
        focusedNode.id,
        liveState.sanctuaryAct ?? 0,
        t,
        scratch.camPose
      )
      scratch.desiredPos.copy(actPose.position)
      scratch.desiredTarget.copy(actPose.target)
      targetFov = actPose.fov

      const k = 1 - Math.exp(-3.6 * delta)
      camera.position.lerp(scratch.desiredPos, k)
      smoothTargetRef.current.lerp(scratch.desiredTarget, k)
      camera.lookAt(smoothTargetRef.current)
    } else if (liveState.cameraMode === 'first') {
      // 1st-Person Glider Immersion View
      scratch.forward.set(0, 0, -1).applyQuaternion(worldRef.shipQuaternion).normalize()
      scratch.up.set(0, 1, 0).applyQuaternion(worldRef.shipQuaternion).normalize()

      scratch.desiredPos
        .copy(worldRef.shipPosition)
        .addScaledVector(scratch.forward, 0.8)
        .addScaledVector(scratch.up, 0.45)

      camera.position.copy(scratch.desiredPos)
      scratch.rollQuat.setFromAxisAngle(scratch.zAxis, worldRef.bankAngle * 0.34)
      camera.quaternion.copy(worldRef.shipQuaternion).multiply(scratch.rollQuat)
      smoothTargetRef.current.copy(scratch.desiredPos).addScaledVector(scratch.forward, 18)

      targetFov = worldRef.boosting ? 62 : 53
    } else {
      // 3rd-Person Serene Chase Camera (with calm ~3.0s ease-in-out approach from landing framing on Start)
      scratch.forward.set(0, 0, -1).applyQuaternion(worldRef.shipQuaternion).normalize()
      scratch.right.set(1, 0, 0).applyQuaternion(worldRef.shipQuaternion).normalize()
      scratch.up.set(0, 1, 0).applyQuaternion(worldRef.shipQuaternion).normalize()

      const backDist = worldRef.boosting ? 12.6 : 11.0
      const upDist = worldRef.boosting ? 3.5 : 3.15
      const lateralLead = -worldRef.bankAngle * 1.9
      const introP = worldRef.introTransitionProgress

      // Anchor chase target to settled Start spline pose during intro glide-in so camera eases smoothly forward without pulling back
      const camRefShipPos =
        introP < 1 && worldRef.navMode === 'thread' && gliderIntroProgressRef.current < 1
          ? scratch.introAnchorPos
          : worldRef.shipPosition

      scratch.chasePos
        .copy(camRefShipPos)
        .addScaledVector(scratch.forward, -backDist)
        .addScaledVector(scratch.up, upDist)
        .addScaledVector(scratch.right, lateralLead)

      scratch.chaseTarget
        .copy(camRefShipPos)
        .addScaledVector(scratch.forward, 16)
        .addScaledVector(scratch.up, 0.65)

      if (introP < 1 && !liveState.openExplorationUnlocked) {
        const camEase = easeInOutQuint(introP)
        scratch.desiredPos.lerpVectors(introStartCamPosRef.current, scratch.chasePos, camEase)
        scratch.desiredTarget.lerpVectors(introStartCamTargetRef.current, scratch.chaseTarget, camEase)
        camera.position.copy(scratch.desiredPos)
        smoothTargetRef.current.copy(scratch.desiredTarget)
        camInitRef.current = true
        camera.lookAt(smoothTargetRef.current)
        targetFov = THREE.MathUtils.lerp(46, 48, camEase)
      } else {
        scratch.desiredPos.copy(scratch.chasePos)
        scratch.desiredTarget.copy(scratch.chaseTarget)

        if (!camInitRef.current) {
          camera.position.copy(scratch.desiredPos)
          smoothTargetRef.current.copy(scratch.desiredTarget)
          camInitRef.current = true
        } else {
          const posAlpha = 1 - Math.exp(-6.8 * delta)
          const tgtAlpha = 1 - Math.exp(-9.8 * delta)
          camera.position.lerp(scratch.desiredPos, posAlpha)
          smoothTargetRef.current.lerp(scratch.desiredTarget, tgtAlpha)
        }

        camera.lookAt(smoothTargetRef.current)
        targetFov = worldRef.boosting ? 58 : 48
      }
    }

    // Apply bounded damped camera micro-parallax (±1.8° yaw / ±1.1° pitch) atop clean camera framing
    applyCameraPointerParallax()

    // Smooth FOV breathing on Shift dash or fast Scroll glide
    const fovAlpha = 1 - Math.exp(-5.5 * delta)
    const nextFov = THREE.MathUtils.lerp(camera.fov, targetFov, fovAlpha)
    if (Math.abs(nextFov - camera.fov) > 0.01) {
      camera.fov = nextFov
      camera.updateProjectionMatrix()
    }

    // 7. Drive serene wind-silk glide audio and Entry Portal threshold cues
    const speedRatio = THREE.MathUtils.clamp(worldRef.shipSpeed / 46, 0, 1.35)
    const scrollEnergy = THREE.MathUtils.clamp(Math.abs(worldRef.scrollVelocity) * 4.5, 0, 1.2)
    soundEngine.setThrust(isFocused ? 0.02 : speedRatio, worldRef.boosting, isFocused ? 0 : scrollEnergy)
    soundEngine.setPortalProximity(
      isFocused ? 0 : worldRef.portalWingStreamIntensity || 0,
      isFocused ? 0 : worldRef.portalExitWake || 0
    )

    // Trigger dimensional portal whoosh when crossing the Event Horizon plane (z = 0) in either direction
    const prevZ = prevShipZRef.current
    const currZ = worldRef.shipPosition.z
    const xyRadius = Math.hypot(worldRef.shipPosition.x, worldRef.shipPosition.y)
    if (xyRadius < 18 && t - lastPortalAudioTimeRef.current > 1.2) {
      if (prevZ >= 0 && currZ < 0) {
        lastPortalAudioTimeRef.current = t
        soundEngine.portalCrossing(1)
      } else if (prevZ <= 0 && currZ > 0) {
        lastPortalAudioTimeRef.current = t
        soundEngine.portalCrossing(-1)
      }
    }
    prevShipZRef.current = currZ
  })

  return null
}
