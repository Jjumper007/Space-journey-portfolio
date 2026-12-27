import test from 'node:test'
import assert from 'node:assert/strict'

import {
  POINTER_CAMERA_MAX_PITCH_DEG,
  POINTER_CAMERA_MAX_PITCH_RAD,
  POINTER_CAMERA_MAX_YAW_DEG,
  POINTER_CAMERA_MAX_YAW_RAD,
  POINTER_PLANE_MAX_PX,
  clearPointerTarget,
  computeCameraPointerParallax,
  computeEditorialPlaneOffsets,
  createPointerReactivityState,
  isPointerReactivitySuppressed,
  normalizePointerToNdc,
  resetPointerReactivity,
  stepPointerReactivity,
  updatePointerTarget,
} from '../src/state/pointerReactivity.js'

test('normalizePointerToNdc maps viewport coordinates to WebGL NDC [-1, 1] and clamps out-of-bounds or invalid dimensions', () => {
  // Center of viewport -> (0, 0)
  assert.deepEqual(normalizePointerToNdc(500, 300, 1000, 600), { x: 0, y: 0 })

  // Corners: top-left (-1, +1), bottom-right (+1, -1)
  assert.deepEqual(normalizePointerToNdc(0, 0, 1000, 600), { x: -1, y: 1 })
  assert.deepEqual(normalizePointerToNdc(1000, 600, 1000, 600), { x: 1, y: -1 })

  // Clamping beyond viewport edges
  assert.deepEqual(normalizePointerToNdc(-250, 950, 1000, 600), { x: -1, y: -1 })
  assert.deepEqual(normalizePointerToNdc(1400, -100, 1000, 600), { x: 1, y: 1 })

  // Safe fallback for zero / negative / non-finite dimensions
  assert.deepEqual(normalizePointerToNdc(100, 100, 0, 600), { x: 0, y: 0 })
  assert.deepEqual(normalizePointerToNdc(100, 100, 1000, -10), { x: 0, y: 0 })
  assert.deepEqual(normalizePointerToNdc(Number.NaN, 100, 1000, 600), { x: 0, y: 0 })

  // Default state starts neutral & inactive
  const state = createPointerReactivityState()
  assert.equal(state.ndcX, 0)
  assert.equal(state.ndcY, 0)
  assert.equal(state.velX, 0)
  assert.equal(state.velY, 0)
  assert.equal(state.influence, 0)
  assert.equal(state.active, false)
  assert.equal(state.suppressed, false)
})

test('stepPointerReactivity applies exponential damping, generates bounded velocity during sweeps, decays velocity at rest, and relaxes on clearPointerTarget', () => {
  const state = createPointerReactivityState()

  // Move pointer toward right-upper quadrant (x=900/1000 -> +0.8, y=150/600 -> +0.5)
  const target = updatePointerTarget(state, 900, 150, 1000, 600)
  assert.ok(Math.abs(target.x - 0.8) < 1e-6)
  assert.ok(Math.abs(target.y - 0.5) < 1e-6)
  assert.equal(state.active, true)

  // Single 16ms frame damps monotonically without overshooting
  stepPointerReactivity(state, 0.016)
  assert.ok(state.ndcX > 0 && state.ndcX < 0.8, `Expected damped ndcX in (0, 0.8), got ${state.ndcX}`)
  assert.ok(state.ndcY > 0 && state.ndcY < 0.5, `Expected damped ndcY in (0, 0.5), got ${state.ndcY}`)
  assert.ok(state.velX > 0, `Expected positive velX during rightward sweep, got ${state.velX}`)
  assert.ok(state.velY > 0, `Expected positive velY during upward sweep, got ${state.velY}`)
  assert.ok(state.influence > 0 && state.influence < 1, `Expected smooth influence ramp, got ${state.influence}`)

  const peakVelX = state.velX

  // Converge over 120 frames (~2 seconds) at stationary pointer: ndc reaches target, velocity decays near 0
  for (let i = 0; i < 120; i++) {
    stepPointerReactivity(state, 0.016)
  }
  assert.ok(Math.abs(state.ndcX - 0.8) < 0.005, `Expected ndcX to converge to 0.8, got ${state.ndcX}`)
  assert.ok(Math.abs(state.ndcY - 0.5) < 0.005, `Expected ndcY to converge to 0.5, got ${state.ndcY}`)
  assert.ok(Math.abs(state.velX) < peakVelX * 0.05, `Expected velX to decay at rest, got ${state.velX}`)
  assert.ok(Math.abs(state.velY) < 0.05, `Expected velY to decay at rest, got ${state.velY}`)
  assert.ok(state.influence > 0.99, `Expected influence to converge near 1, got ${state.influence}`)

  // Leaving viewport relaxes position & influence cleanly back to 0
  clearPointerTarget(state)
  assert.equal(state.active, false)
  for (let i = 0; i < 160; i++) {
    stepPointerReactivity(state, 0.016)
  }
  assert.ok(Math.abs(state.ndcX) < 0.002, `Expected ndcX to relax to 0, got ${state.ndcX}`)
  assert.ok(Math.abs(state.ndcY) < 0.002, `Expected ndcY to relax to 0, got ${state.ndcY}`)
  assert.ok(state.influence < 0.002, `Expected influence to relax to 0, got ${state.influence}`)
})

test('computeCameraPointerParallax and computeEditorialPlaneOffsets stay strictly within spec bounds (±1.8° yaw / ±1.1° pitch and ±6px / ±10px / ±3px)', () => {
  assert.equal(POINTER_CAMERA_MAX_YAW_DEG, 1.8)
  assert.equal(POINTER_CAMERA_MAX_PITCH_DEG, 1.1)
  assert.deepEqual(POINTER_PLANE_MAX_PX, { headline: 6, emblem: 10, prose: 3 })

  const state = createPointerReactivityState()

  // Drive to extreme top-right corner (1000, 0) -> ndc (+1, +1)
  updatePointerTarget(state, 1000, 0, 1000, 600)
  for (let i = 0; i < 160; i++) {
    stepPointerReactivity(state, 0.016)
  }

  const camTR = computeCameraPointerParallax(state)
  assert.ok(Math.abs(camTR.yawDeg) <= 1.8 + 1e-6)
  assert.ok(Math.abs(camTR.pitchDeg) <= 1.1 + 1e-6)
  assert.ok(Math.abs(camTR.yawRad) <= POINTER_CAMERA_MAX_YAW_RAD + 1e-6)
  assert.ok(Math.abs(camTR.pitchRad) <= POINTER_CAMERA_MAX_PITCH_RAD + 1e-6)
  // Moving cursor right (+X) turns camera slightly right (negative Y-axis yaw in Three.js)
  // Moving cursor up (+Y) pitches camera slightly up (positive X-axis pitch in Three.js)
  assert.ok(camTR.yawDeg < -1.75 && camTR.yawDeg >= -1.8, `Expected yaw near -1.8°, got ${camTR.yawDeg}`)
  assert.ok(camTR.pitchDeg > 1.05 && camTR.pitchDeg <= 1.1, `Expected pitch near +1.1°, got ${camTR.pitchDeg}`)
  assert.ok(Math.abs(state.cameraYawRad - camTR.yawRad) < 1e-9)
  assert.ok(Math.abs(state.cameraPitchRad - camTR.pitchRad) < 1e-9)

  const planesTR = computeEditorialPlaneOffsets(state)
  assert.ok(Math.abs(planesTR.headline.x) <= 6 + 1e-6 && Math.abs(planesTR.headline.x) > 5.8)
  assert.ok(Math.abs(planesTR.headline.y) <= 6 + 1e-6 && Math.abs(planesTR.headline.y) > 5.8)
  assert.ok(Math.abs(planesTR.emblem.x) <= 10 + 1e-6 && Math.abs(planesTR.emblem.x) > 9.7)
  assert.ok(Math.abs(planesTR.emblem.y) <= 10 + 1e-6 && Math.abs(planesTR.emblem.y) > 9.7)
  assert.ok(Math.abs(planesTR.prose.x) <= 3 + 1e-6 && Math.abs(planesTR.prose.x) > 2.9)
  assert.ok(Math.abs(planesTR.prose.y) <= 3 + 1e-6 && Math.abs(planesTR.prose.y) > 2.9)

  // Depth ordering: emblem moves further than headline, headline further than prose
  assert.ok(Math.abs(planesTR.emblem.x) > Math.abs(planesTR.headline.x))
  assert.ok(Math.abs(planesTR.headline.x) > Math.abs(planesTR.prose.x))
  assert.ok(Math.abs(state.headlineX - planesTR.headline.x) < 1e-9)
  assert.ok(Math.abs(state.emblemX - planesTR.emblem.x) < 1e-9)
  assert.ok(Math.abs(state.proseX - planesTR.prose.x) < 1e-9)

  // Even if state fields are manually over-driven beyond [-1, 1], pure functions strictly clamp outputs
  const overdriven = { ndcX: 99, ndcY: -99, influence: 5, suppressed: false }
  const camClamped = computeCameraPointerParallax(overdriven)
  assert.equal(camClamped.yawDeg, -1.8)
  assert.equal(camClamped.pitchDeg, -1.1)
  const planesClamped = computeEditorialPlaneOffsets(overdriven)
  assert.equal(Math.abs(planesClamped.headline.x), 6)
  assert.equal(Math.abs(planesClamped.emblem.x), 10)
  assert.equal(Math.abs(planesClamped.prose.x), 3)
})

test('strict safety zeroing immediately zeros all camera, 2D plane, and sky outputs under drag, cameraOverride, coarse pointer, reduced motion, free-flight steering, and reset', () => {
  const guardCases = [
    { name: 'isDragging', guards: { isDragging: true } },
    { name: 'hasCameraOverride', guards: { hasCameraOverride: true } },
    { name: 'isCoarsePointer', guards: { isCoarsePointer: true } },
    { name: 'prefersReducedMotion', guards: { prefersReducedMotion: true } },
    { name: 'isFreeFlightSteering', guards: { isFreeFlightSteering: true } },
  ]

  for (const { name, guards } of guardCases) {
    assert.equal(isPointerReactivitySuppressed(guards), true, `${name} must mark pointer reactivity suppressed`)
    const state = createPointerReactivityState()
    updatePointerTarget(state, 950, 50, 1000, 600)
    for (let i = 0; i < 40; i++) {
      stepPointerReactivity(state, 0.016)
    }
    assert.ok(state.influence > 0.5, `Precondition failed for ${name}`)

    // Single frame with guard active must zero all effective outputs immediately
    stepPointerReactivity(state, 0.016, guards)
    assert.equal(state.suppressed, true, `${name} must set suppressed=true`)
    assert.equal(state.ndcX, 0, `${name} must zero ndcX immediately`)
    assert.equal(state.ndcY, 0, `${name} must zero ndcY immediately`)
    assert.equal(state.velX, 0, `${name} must zero velX immediately`)
    assert.equal(state.velY, 0, `${name} must zero velY immediately`)
    assert.equal(state.influence, 0, `${name} must zero influence immediately`)
    assert.equal(state.cameraYawRad, 0, `${name} must zero cameraYawRad immediately`)
    assert.equal(state.cameraPitchRad, 0, `${name} must zero cameraPitchRad immediately`)
    assert.equal(state.headlineX, 0, `${name} must zero headlineX immediately`)
    assert.equal(state.emblemX, 0, `${name} must zero emblemX immediately`)
    assert.equal(state.proseX, 0, `${name} must zero proseX immediately`)

    assert.deepEqual(computeCameraPointerParallax(state), {
      yawRad: 0,
      pitchRad: 0,
      yawDeg: 0,
      pitchDeg: 0,
    })
    assert.deepEqual(computeEditorialPlaneOffsets(state), {
      headline: { x: 0, y: 0 },
      emblem: { x: 0, y: 0 },
      prose: { x: 0, y: 0 },
    })
  }

  // resetPointerReactivity immediately clears live state
  const live = createPointerReactivityState()
  updatePointerTarget(live, 900, 100, 1000, 600)
  for (let i = 0; i < 30; i++) stepPointerReactivity(live, 0.016)
  resetPointerReactivity(live)
  assert.equal(live.active, false)
  assert.equal(live.targetX, 0)
  assert.equal(live.targetY, 0)
  assert.equal(live.ndcX, 0)
  assert.equal(live.ndcY, 0)
  assert.equal(live.velX, 0)
  assert.equal(live.velY, 0)
  assert.equal(live.influence, 0)
  assert.equal(live.cameraYawRad, 0)
  assert.equal(live.cameraPitchRad, 0)
})

test('worldRef.pointer tracks live pointer state without React re-renders and zeros immediately under applyShotPreset / cameraOverride', async () => {
  const { gameActions, subscribeGameState, updatePortalAndPhaseMetrics, worldRef } = await import(
    '../src/state/gameState.js'
  )

  assert.ok(worldRef.pointer, 'worldRef must expose pointer state')
  assert.equal(worldRef.pointer.influence, 0)

  let notifications = 0
  const unsub = subscribeGameState(() => {
    notifications++
  })

  try {
    updatePointerTarget(worldRef.pointer, 850, 120, 1000, 600)
    for (let i = 0; i < 25; i++) {
      stepPointerReactivity(worldRef.pointer, 0.016)
    }
    assert.ok(worldRef.pointer.influence > 0.5)
    assert.equal(notifications, 0, 'Pointer reactivity updates must never trigger React store re-renders')

    // Deterministic shot preset immediately zeros pointer state
    assert.equal(gameActions.applyShotPreset('S04'), true)
    assert.equal(worldRef.pointer.influence, 0)
    assert.equal(worldRef.pointer.ndcX, 0)
    assert.equal(worldRef.pointer.ndcY, 0)
    assert.equal(worldRef.pointer.velX, 0)
    assert.equal(worldRef.pointer.velY, 0)
    assert.equal(worldRef.pointer.cameraYawRad, 0)
    assert.equal(worldRef.pointer.cameraPitchRad, 0)

    // Even if mutated while cameraOverride is active, updatePortalAndPhaseMetrics zeros it immediately
    updatePointerTarget(worldRef.pointer, 900, 100, 1000, 600)
    worldRef.pointer.influence = 0.8
    updatePortalAndPhaseMetrics(0.016)
    assert.equal(worldRef.pointer.influence, 0)
    assert.equal(worldRef.pointer.cameraYawRad, 0)
  } finally {
    unsub()
    gameActions.applyShotPreset(null)
    resetPointerReactivity(worldRef.pointer)
  }
})

test('stepPointerReactivity resumes smoothly from zero after suppression clears without snapping to stale targets', () => {
  const state = createPointerReactivityState()

  // Active during Entry Corridor / One Thread rail navigation (isFreeFlightSteering: false)
  updatePointerTarget(state, 900, 120, 1000, 600)
  for (let i = 0; i < 40; i++) {
    stepPointerReactivity(state, 0.016, {
      isDragging: false,
      hasCameraOverride: false,
      isCoarsePointer: false,
      prefersReducedMotion: false,
      isFreeFlightSteering: false,
    })
  }
  assert.ok(state.influence > 0.8)
  assert.ok(Math.abs(state.cameraYawRad) > 0.01)

  // Suppress on free-flight steering / drag -> immediate zeroing
  stepPointerReactivity(state, 0.016, { isFreeFlightSteering: true })
  assert.equal(state.suppressed, true)
  assert.equal(state.influence, 0)
  assert.equal(state.cameraYawRad, 0)
  assert.equal(state.cameraPitchRad, 0)

  // Once suppression clears without new pointer motion, outputs stay zero (no snap to pre-drag position)
  stepPointerReactivity(state, 0.016, { isFreeFlightSteering: false })
  assert.equal(state.suppressed, false)
  assert.equal(state.influence, 0)
  assert.equal(state.cameraYawRad, 0)

  // New pointer movement ramps smoothly back up within strict bounds
  updatePointerTarget(state, 200, 480, 1000, 600)
  stepPointerReactivity(state, 0.016, { isFreeFlightSteering: false })
  assert.ok(state.influence > 0 && state.influence < 0.25)
  assert.ok(Math.abs(state.cameraYawRad) > 0 && Math.abs(state.cameraYawRad) <= POINTER_CAMERA_MAX_YAW_RAD)
  assert.ok(Math.abs(state.cameraPitchRad) > 0 && Math.abs(state.cameraPitchRad) <= POINTER_CAMERA_MAX_PITCH_RAD)
})
