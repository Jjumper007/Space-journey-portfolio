const DEG_TO_RAD = Math.PI / 180

export const POINTER_CAMERA_MAX_YAW_DEG = 1.8
export const POINTER_CAMERA_MAX_PITCH_DEG = 1.1
export const POINTER_CAMERA_MAX_YAW_RAD = POINTER_CAMERA_MAX_YAW_DEG * DEG_TO_RAD
export const POINTER_CAMERA_MAX_PITCH_RAD = POINTER_CAMERA_MAX_PITCH_DEG * DEG_TO_RAD

export const POINTER_PLANE_MAX_PX = Object.freeze({
  headline: 6,
  emblem: 10,
  prose: 3,
})

const POSITION_DAMP_RATE = 6.5
const VELOCITY_DECAY_RATE = 9.0
const INFLUENCE_RISE_RATE = 5.5
const INFLUENCE_FALL_RATE = 4.5
const MAX_POINTER_VEL = 4.0

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v))
}

function snapNearZero(v, eps = 1e-4) {
  return Math.abs(v) < eps ? 0 : v
}

export function createPointerReactivityState() {
  return {
    targetX: 0,
    targetY: 0,
    ndcX: 0,
    ndcY: 0,
    velX: 0,
    velY: 0,
    influence: 0,
    active: false,
    suppressed: false,
    cameraYawRad: 0,
    cameraPitchRad: 0,
    headlineX: 0,
    headlineY: 0,
    emblemX: 0,
    emblemY: 0,
    proseX: 0,
    proseY: 0,
  }
}

export function normalizePointerToNdc(clientX, clientY, width, height) {
  if (
    !Number.isFinite(clientX) ||
    !Number.isFinite(clientY) ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return { x: 0, y: 0 }
  }
  const x = clamp((clientX / width) * 2 - 1, -1, 1)
  const y = clamp(1 - (clientY / height) * 2, -1, 1)
  return {
    x: x === 0 ? 0 : x,
    y: y === 0 ? 0 : y,
  }
}

export function updatePointerTarget(state, clientX, clientY, width, height) {
  const ndc = normalizePointerToNdc(clientX, clientY, width, height)
  if (!state) return ndc
  state.targetX = ndc.x
  state.targetY = ndc.y
  state.active = true
  return ndc
}

export function clearPointerTarget(state) {
  if (!state) return state
  state.active = false
  state.targetX = 0
  state.targetY = 0
  return state
}

export function resetPointerReactivity(state, { suppressed = false } = {}) {
  if (!state) return state
  state.targetX = 0
  state.targetY = 0
  state.ndcX = 0
  state.ndcY = 0
  state.velX = 0
  state.velY = 0
  state.influence = 0
  state.active = false
  state.suppressed = Boolean(suppressed)
  state.cameraYawRad = 0
  state.cameraPitchRad = 0
  state.headlineX = 0
  state.headlineY = 0
  state.emblemX = 0
  state.emblemY = 0
  state.proseX = 0
  state.proseY = 0
  return state
}

export function isPointerReactivitySuppressed(guards = null) {
  if (!guards) return false
  return Boolean(
    guards.isDragging ||
      guards.hasCameraOverride ||
      guards.isCoarsePointer ||
      guards.prefersReducedMotion ||
      guards.isFreeFlightSteering
  )
}

export function stepPointerReactivity(state, dt, guards = null) {
  if (!state) return state
  const clampedDt = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0

  if (isPointerReactivitySuppressed(guards)) {
    return resetPointerReactivity(state, { suppressed: true })
  }

  state.suppressed = false

  const tgtX = state.active ? clamp(state.targetX, -1, 1) : 0
  const tgtY = state.active ? clamp(state.targetY, -1, 1) : 0

  const prevX = state.ndcX
  const prevY = state.ndcY

  if (clampedDt > 0) {
    const posAlpha = 1 - Math.exp(-POSITION_DAMP_RATE * clampedDt)
    state.ndcX = prevX + (tgtX - prevX) * posAlpha
    state.ndcY = prevY + (tgtY - prevY) * posAlpha

    if (tgtX === 0) state.ndcX = snapNearZero(state.ndcX, 1e-5)
    if (tgtY === 0) state.ndcY = snapNearZero(state.ndcY, 1e-5)

    const instVelX = clamp((state.ndcX - prevX) / clampedDt, -MAX_POINTER_VEL, MAX_POINTER_VEL)
    const instVelY = clamp((state.ndcY - prevY) / clampedDt, -MAX_POINTER_VEL, MAX_POINTER_VEL)
    const velAlpha = 1 - Math.exp(-VELOCITY_DECAY_RATE * clampedDt)

    state.velX = snapNearZero(
      clamp(state.velX + (instVelX - state.velX) * velAlpha, -MAX_POINTER_VEL, MAX_POINTER_VEL),
      1e-4
    )
    state.velY = snapNearZero(
      clamp(state.velY + (instVelY - state.velY) * velAlpha, -MAX_POINTER_VEL, MAX_POINTER_VEL),
      1e-4
    )

    const tgtInf = state.active ? 1 : 0
    const infRate = state.active ? INFLUENCE_RISE_RATE : INFLUENCE_FALL_RATE
    const infAlpha = 1 - Math.exp(-infRate * clampedDt)
    state.influence = clamp(state.influence + (tgtInf - state.influence) * infAlpha, 0, 1)
    if (tgtInf === 0 && state.influence < 1e-4) state.influence = 0
    if (tgtInf === 1 && state.influence > 0.9999) state.influence = 1
  }

  syncComputedOutputs(state)
  return state
}

function syncComputedOutputs(state) {
  if (!state) return
  const cam = computeCameraPointerParallax(state)
  const planes = computeEditorialPlaneOffsets(state)
  state.cameraYawRad = cam.yawRad
  state.cameraPitchRad = cam.pitchRad
  state.headlineX = planes.headline.x
  state.headlineY = planes.headline.y
  state.emblemX = planes.emblem.x
  state.emblemY = planes.emblem.y
  state.proseX = planes.prose.x
  state.proseY = planes.prose.y
}

export function computeCameraPointerParallax(state) {
  if (!state || state.suppressed) {
    return { yawRad: 0, pitchRad: 0, yawDeg: 0, pitchDeg: 0 }
  }
  const inf = clamp(Number.isFinite(state.influence) ? state.influence : 0, 0, 1)
  const nx = clamp(Number.isFinite(state.ndcX) ? state.ndcX : 0, -1, 1) * inf
  const ny = clamp(Number.isFinite(state.ndcY) ? state.ndcY : 0, -1, 1) * inf
  const yawDeg = nx === 0 ? 0 : -nx * POINTER_CAMERA_MAX_YAW_DEG
  const pitchDeg = ny === 0 ? 0 : ny * POINTER_CAMERA_MAX_PITCH_DEG
  return {
    yawRad: yawDeg * DEG_TO_RAD,
    pitchRad: pitchDeg * DEG_TO_RAD,
    yawDeg,
    pitchDeg,
  }
}

export function computeEditorialPlaneOffsets(state) {
  if (!state || state.suppressed) {
    return {
      headline: { x: 0, y: 0 },
      emblem: { x: 0, y: 0 },
      prose: { x: 0, y: 0 },
    }
  }
  const inf = clamp(Number.isFinite(state.influence) ? state.influence : 0, 0, 1)
  const nx = clamp(Number.isFinite(state.ndcX) ? state.ndcX : 0, -1, 1) * inf
  const ny = clamp(Number.isFinite(state.ndcY) ? state.ndcY : 0, -1, 1) * inf
  return {
    headline: {
      x: nx === 0 ? 0 : -nx * POINTER_PLANE_MAX_PX.headline,
      y: ny === 0 ? 0 : ny * POINTER_PLANE_MAX_PX.headline,
    },
    emblem: {
      x: nx === 0 ? 0 : -nx * POINTER_PLANE_MAX_PX.emblem,
      y: ny === 0 ? 0 : ny * POINTER_PLANE_MAX_PX.emblem,
    },
    prose: {
      x: nx === 0 ? 0 : -nx * POINTER_PLANE_MAX_PX.prose,
      y: ny === 0 ? 0 : ny * POINTER_PLANE_MAX_PX.prose,
    },
  }
}
