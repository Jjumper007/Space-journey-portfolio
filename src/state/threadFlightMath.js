// Pure deterministic scroll speed-limiting and destination-aligned thread flight math.
// Operates dynamically on the active Sanctuary Fan topology (any number of Sanctuaries)
// without modifying shared data or fan-layout modules.

import * as THREE from 'three'
import { ENTRY_PORTAL, NODES } from '../data/portfolioData.js'
import { SANCTUARY_FAN_LAYOUT, getSanctuaryApproachDir } from '../paint/sanctuaryFanMath.js'

// Maximum normalized timeline speed (timeline units / second) per navigation regime.
export const MAX_TIMELINE_SPEED_CORRIDOR = 0.046
export const MAX_TIMELINE_SPEED_TRAVEL = 0.044
export const MAX_TIMELINE_SPEED_SANCTUARY = 0.115

// Maximum physical 3D cruise speed (world units / second) along One Thread travel legs.
export const MAX_THREAD_WORLD_SPEED = 105

// Maximum lead distance user wheel/touch scrolling may queue ahead of timelineProgress.
export const MAX_SCROLL_TARGET_LEAD = 0.032
export const MAX_SANCTUARY_SCROLL_TARGET_LEAD = 0.036

// Per-wheel-event pixel clamp to tame high-DPI trackpads and free-spinning scroll wheels.
export const MAX_WHEEL_DELTA_PX = 120

// Maximum allowed crab angle (between ship nose heading and actual flight velocity vector).
export const MAX_THREAD_CRAB_DEG = 5.0
const MAX_THREAD_CRAB_RAD = THREE.MathUtils.degToRad(MAX_THREAD_CRAB_DEG)

// 3D colinear arrival blend so travel legs point dead-center into each Sanctuary with minimal crab.
export const LEG_ARRIVAL_INCOMING_BLEND = 0.90

const _chord = new THREE.Vector3()
const _chordDir = new THREE.Vector3()
const _intoDest = new THREE.Vector3()
const _approachDir = new THREE.Vector3()
const _incomingDir = new THREE.Vector3()
const _arrivalDir = new THREE.Vector3()
const _departDir = new THREE.Vector3()
const _arriveDir = new THREE.Vector3()
const _toDest = new THREE.Vector3()
const _heading = new THREE.Vector3()
const _targetCenter = new THREE.Vector3()
const _rightBias = new THREE.Vector3(1, 0, 0)

const legCurveCache = new Map()

function clamp(value, min, max) {
  if (!Number.isFinite(value)) return min
  return value < min ? min : value > max ? max : value
}

/**
 * Exponentially damps normalized scroll progress `current` toward `target` in [0, 1]
 * with clamped dt in [0, 0.1] and exact snap when within 1e-6.
 */
export function dampScrollProgress(current, target, rate = 5.2, delta = 1 / 60) {
  const cur = clamp(current, 0, 1)
  const tgt = clamp(target, 0, 1)
  const dt = clamp(delta, 0, 0.1)
  if (dt <= 0) return cur
  const alpha = 1 - Math.exp(-Math.max(0, rate) * dt)
  const next = cur + (tgt - cur) * alpha
  return Math.abs(next - tgt) < 1e-6 ? tgt : next
}

/**
 * Clamps a user-nudged timelineTarget so rapid wheel/trackpad flicks cannot buffer
 * runaway multi-sanctuary travel far ahead of current timelineProgress.
 */
export function clampScrollTargetLead(
  currentProgress,
  proposedTarget,
  maxLead = MAX_SCROLL_TARGET_LEAD
) {
  const cur = clamp(currentProgress, 0, 1)
  const target = clamp(proposedTarget, 0, 1)
  const lead = Math.max(0, maxLead)
  return clamp(target, Math.max(0, cur - lead), Math.min(1, cur + lead))
}

/**
 * Computes the effective normalized timeline speed limit (timeline units / sec)
 * for the active timeline segment, combining regime caps with a physical 3D world-speed cap.
 */
export function computeTimelineSpeedLimit({
  timelineSample,
  segmentSpan = 0,
  legWorldLength = 0,
} = {}) {
  if (!timelineSample || timelineSample.mode === 'sanctuary') {
    return MAX_TIMELINE_SPEED_SANCTUARY
  }
  if (timelineSample.segmentId === 'entry-corridor') {
    return MAX_TIMELINE_SPEED_CORRIDOR
  }

  let cap = MAX_TIMELINE_SPEED_TRAVEL
  if (segmentSpan > 1e-6 && legWorldLength > 1) {
    const worldUnitsPerTimelineUnit = legWorldLength / segmentSpan
    const worldSpeedCap = MAX_THREAD_WORLD_SPEED / Math.max(1, worldUnitsPerTimelineUnit)
    cap = Math.min(cap, worldSpeedCap)
  }
  return cap
}

/**
 * Advances timelineProgress toward timelineTarget with smooth velocity ramping,
 * a strict hard velocity cap (<= maxSpeed), and zero overshoot.
 */
export function stepCappedTimeline({
  current,
  target,
  prevVelocity = 0,
  delta = 1 / 60,
  maxSpeed = MAX_TIMELINE_SPEED_TRAVEL,
  followRate = 5.4,
  accelRate = 11.5,
}) {
  const dt = clamp(delta, 0, 0.05)
  const cur = clamp(current, 0, 1)
  const tgt = clamp(target, 0, 1)
  const cap = Math.max(1e-5, maxSpeed)
  const diff = tgt - cur

  if (Math.abs(diff) < 0.00003) {
    return { progress: tgt, velocity: 0 }
  }
  if (dt <= 0) {
    return { progress: cur, velocity: clamp(prevVelocity, -cap, cap) }
  }

  const desiredVel = clamp(diff * followRate, -cap, cap)
  const sameDirection = prevVelocity * desiredVel > 0
  const accelerating = sameDirection && Math.abs(desiredVel) > Math.abs(prevVelocity)
  const responseRate = accelerating ? accelRate : accelRate * 1.5
  const blend = 1 - Math.exp(-responseRate * dt)

  let nextVel = THREE.MathUtils.lerp(clamp(prevVelocity, -cap, cap), desiredVel, blend)
  nextVel = clamp(nextVel, -cap, cap)

  let step = nextVel * dt
  const maxStep = cap * dt
  step = clamp(step, -maxStep, maxStep)

  // Prevent overshooting target
  if ((diff > 0 && step > diff) || (diff < 0 && step < diff)) {
    step = diff
    nextVel = step / dt
  }

  const nextProgress = clamp(cur + step, 0, 1)
  if (Math.abs(tgt - nextProgress) < 0.00003) {
    return { progress: tgt, velocity: 0 }
  }

  return {
    progress: nextProgress,
    velocity: clamp(nextVel, -cap, cap),
  }
}

/**
 * Spherically rotates unit vector `fromDir` toward unit vector `toDir` by at most `maxAngleRad`.
 */
export function rotateTowardWithMaxAngle(fromDir, toDir, maxAngleRad, out = new THREE.Vector3()) {
  const dot = clamp(fromDir.dot(toDir), -1, 1)
  const angle = Math.acos(dot)
  if (angle <= maxAngleRad || angle < 1e-6) {
    return out.copy(toDir).normalize()
  }
  if (angle > Math.PI - 1e-5) {
    return out.copy(fromDir).normalize()
  }
  const sinAngle = Math.sin(angle)
  const w0 = Math.sin(angle - maxAngleRad) / sinAngle
  const w1 = Math.sin(maxAngleRad) / sinAngle
  return out
    .set(
      fromDir.x * w0 + toDir.x * w1,
      fromDir.y * w0 + toDir.y * w1,
      fromDir.z * w0 + toDir.z * w1
    )
    .normalize()
}

function getDefaultNodeMap() {
  return Object.fromEntries(NODES.map((n) => [n.id, n]))
}

function resolveArrivalPosition(id, nodeMap, fanLayout, out) {
  if (id === 'entry-portal' || id === 'hub') {
    return out.set(...ENTRY_PORTAL.startPosition)
  }
  const fanSpec = fanLayout?.[id]
  if (fanSpec?.arrivalPosition) {
    return out.set(...fanSpec.arrivalPosition)
  }
  const node = nodeMap[id]
  if (node?.arrivalPosition) {
    return out.set(...node.arrivalPosition)
  }
  if (node?.position) {
    const dir = getSanctuaryApproachDir(node)
    const standoff = (node.radius || 7.5) + 17.5
    return out.set(
      node.position[0] + dir[0] * standoff,
      node.position[1] + 2.2,
      node.position[2] + dir[2] * standoff
    )
  }
  return out.set(0, 0, 0)
}

function resolveSanctuaryCenter(id, nodeMap, out) {
  if (id === 'entry-portal' || id === 'hub') {
    return out.set(...ENTRY_PORTAL.position)
  }
  const node = nodeMap[id]
  if (node?.position) {
    return out.set(...node.position)
  }
  return out.set(0, 0, 0)
}

/**
 * Builds (and caches) a smooth CubicBezierCurve3 connecting `fromId` to `toId`
 * whose approach vector aligns directly toward the destination Sanctuary without
 * sweeping laterally past its front face.
 */
export function getGuidedLegCurve(
  fromId,
  toId,
  nodeMap = getDefaultNodeMap(),
  fanLayout = SANCTUARY_FAN_LAYOUT
) {
  const fromNode = nodeMap[fromId]
  const toNode = nodeMap[toId]
  const sig = `${fromId}->${toId}|${fromNode?.position?.join(',') ?? ''}|${toNode?.position?.join(',') ?? ''}`
  const cached = legCurveCache.get(sig)
  if (cached) return cached

  const fromCenter = resolveSanctuaryCenter(fromId, nodeMap, new THREE.Vector3())
  const destCenter = resolveSanctuaryCenter(toId, nodeMap, new THREE.Vector3())

  let p0
  if (fromId === 'origins' || fromId === 'entry-portal' || fromId === 'hub' || !fromNode) {
    p0 = resolveArrivalPosition(fromId, nodeMap, fanLayout, new THREE.Vector3())
  } else {
    const fromDirArr = fanLayout?.[fromId]?.approachDir || getSanctuaryApproachDir(fromNode)
    _approachDir.set(fromDirArr[0], 0, fromDirArr[2]).normalize()
    _incomingDir.subVectors(destCenter, fromCenter)
    if (_incomingDir.lengthSq() > 1e-6) {
      _incomingDir.normalize()
    } else {
      _incomingDir.copy(_approachDir)
    }
    _arrivalDir.copy(_approachDir).lerp(_incomingDir, LEG_ARRIVAL_INCOMING_BLEND).normalize()
    const fromStandoff = (fromNode.radius || 7.5) + 19.5
    p0 = new THREE.Vector3(
      fromCenter.x + _arrivalDir.x * fromStandoff,
      THREE.MathUtils.clamp(
        fromCenter.y + _arrivalDir.y * fromStandoff,
        fromCenter.y - 4.0,
        fromCenter.y + 8.0
      ),
      fromCenter.z + _arrivalDir.z * fromStandoff
    )
  }

  let p3
  if (toId === 'origins' || toId === 'entry-portal' || toId === 'hub' || !toNode) {
    p3 = resolveArrivalPosition(toId, nodeMap, fanLayout, new THREE.Vector3())
  } else {
    const dirArr = fanLayout?.[toId]?.approachDir || getSanctuaryApproachDir(toNode)
    _approachDir.set(dirArr[0], 0, dirArr[2]).normalize()
    _incomingDir.subVectors(p0, destCenter)
    if (_incomingDir.lengthSq() > 1e-6) {
      _incomingDir.normalize()
    } else {
      _incomingDir.copy(_approachDir)
    }
    _arrivalDir.copy(_approachDir).lerp(_incomingDir, LEG_ARRIVAL_INCOMING_BLEND).normalize()
    const standoff = (toNode.radius || 7.5) + 19.5
    p3 = new THREE.Vector3(
      destCenter.x + _arrivalDir.x * standoff,
      THREE.MathUtils.clamp(
        destCenter.y + _arrivalDir.y * standoff,
        destCenter.y - 4.0,
        destCenter.y + 8.0
      ),
      destCenter.z + _arrivalDir.z * standoff
    )
  }

  _chord.subVectors(p3, p0)
  const chordLen = Math.max(1e-3, _chord.length())
  _chordDir.copy(_chord).divideScalar(chordLen)

  _intoDest.subVectors(destCenter, p3)
  if (_intoDest.lengthSq() > 1e-6) {
    _intoDest.normalize()
  } else {
    _intoDest.copy(_chordDir)
  }

  if (fromId === 'origins') {
    // Subtle right-flank bias gives generous clearance past Origins island (R = 15.2)
    _departDir.copy(_chordDir).lerp(_rightBias, 0.1).normalize()
  } else {
    // Mirror arrival alignment at departure so reverse flight also aims straight into fromId
    const outOfFrom = _incomingDir.subVectors(p0, fromCenter)
    if (outOfFrom.lengthSq() > 1e-6) {
      outOfFrom.normalize()
      _departDir.copy(_chordDir).lerp(outOfFrom, 0.85).normalize()
    } else {
      _departDir.copy(_chordDir)
    }
  }

  _arriveDir.copy(_chordDir).lerp(_intoDest, 0.85).normalize()

  const p1 = p0.clone().addScaledVector(_departDir, chordLen * 0.28)
  const p2 = p3.clone().addScaledVector(_arriveDir, -chordLen * 0.28)
  const curve = new THREE.CubicBezierCurve3(p0, p1, p2, p3)
  const length = curve.getLength()

  const entry = { curve, length, p0, p3, destCenter }
  legCurveCache.set(sig, entry)
  return entry
}

/**
 * Samples position, forward tangent, and destination-aligned lookAt target along a
 * guided One Thread leg between two Sanctuaries. Keeps the ship's crab angle strictly
 * bounded (<= MAX_THREAD_CRAB_DEG) while aiming directly toward the Sanctuary ahead
 * in both forward and reverse scroll directions.
 */
export function sampleGuidedLegFlight({
  fromId,
  toId,
  legProgress,
  direction = 1,
  nodeMap = getDefaultNodeMap(),
  fanLayout = SANCTUARY_FAN_LAYOUT,
  outPos = new THREE.Vector3(),
  outLook = new THREE.Vector3(),
  outTangent = new THREE.Vector3(),
}) {
  const u = clamp(legProgress, 0, 1)
  const leg = getGuidedLegCurve(fromId, toId, nodeMap, fanLayout)

  leg.curve.getPointAt(u, outPos)
  leg.curve.getTangentAt(u, outTangent).normalize()

  const travelDir = direction < 0 ? -1 : 1
  if (travelDir < 0) {
    outTangent.negate()
  }

  const destinationId = travelDir >= 0 ? toId : fromId
  const targetCenter = resolveSanctuaryCenter(destinationId, nodeMap, _targetCenter)

  _toDest.subVectors(targetCenter, outPos)
  if (_toDest.lengthSq() > 1e-6) {
    _toDest.normalize()
    rotateTowardWithMaxAngle(outTangent, _toDest, MAX_THREAD_CRAB_RAD, _heading)
  } else {
    _heading.copy(outTangent)
  }

  outLook.copy(outPos).addScaledVector(_heading, 28)

  return {
    position: outPos,
    lookAt: outLook,
    tangent: outTangent,
    legLength: leg.length,
    destinationId,
  }
}

/**
 * Enforces a soft radial clearance sphere around a Sanctuary center so sweeping cameras
 * during entry/exit transitions orbit smoothly around the diorama instead of clipping it.
 */
export function enforceSanctuaryCameraClearance(
  camPos,
  sanctuaryCenter,
  minClearanceRadius,
  out = camPos
) {
  if (!sanctuaryCenter || minClearanceRadius <= 0) {
    return out.copy(camPos)
  }
  const dx = camPos.x - sanctuaryCenter.x
  const dy = camPos.y - sanctuaryCenter.y
  const dz = camPos.z - sanctuaryCenter.z
  const dist = Math.hypot(dx, dy, dz)
  if (dist >= minClearanceRadius || dist < 1e-5) {
    return out.copy(camPos)
  }
  const scale = minClearanceRadius / dist
  return out.set(
    sanctuaryCenter.x + dx * scale,
    sanctuaryCenter.y + dy * scale,
    sanctuaryCenter.z + dz * scale
  )
}

/**
 * Spherically interpolates between two unit gaze direction vectors by t in [0, 1].
 * Eliminates the lookAt chord singularity when rotating camera gaze > 90 degrees.
 */
export function slerpUnitDirections(fromDir, toDir, t, out = new THREE.Vector3()) {
  const u = clamp(t, 0, 1)
  const dot = clamp(fromDir.dot(toDir), -1, 1)
  const angle = Math.acos(dot)
  if (angle < 1e-5) {
    return out.copy(toDir).normalize()
  }
  if (angle > Math.PI - 1e-4) {
    // Near-180° turn: pick a clean horizontal perpendicular pivot so gaze sweeps smoothly around the horizon
    const px = -fromDir.z
    const pz = fromDir.x
    const plen = Math.hypot(px, pz)
    const ax = plen > 1e-4 ? px / plen : 1
    const az = plen > 1e-4 ? pz / plen : 0
    const theta = u * Math.PI
    const c = Math.cos(theta)
    const s = Math.sin(theta)
    return out.set(fromDir.x * c + ax * s, fromDir.y * c, fromDir.z * c + az * s).normalize()
  }
  const sinAngle = Math.sin(angle)
  const w0 = Math.sin((1 - u) * angle) / sinAngle
  const w1 = Math.sin(u * angle) / sinAngle
  return out
    .set(
      fromDir.x * w0 + toDir.x * w1,
      fromDir.y * w0 + toDir.y * w1,
      fromDir.z * w0 + toDir.z * w1
    )
    .normalize()
}

const _sdChange = new THREE.Vector3()
const _sdTemp = new THREE.Vector3()
const _sdTarget = new THREE.Vector3()

/**
 * Critically-damped spring vector follower (C1 velocity-continuous, zero overshoot, strict maxSpeed).
 * Preserves camera velocity across Sanctuary entries, act switches, exits, and direction reversals
 * so transitions never slam velocity to zero or spike past `maxSpeed`.
 */
export function smoothDampVec3(
  current,
  target,
  velocity,
  smoothTime = 0.22,
  maxSpeed = 90,
  delta = 1 / 60,
  out = current
) {
  const dt = clamp(delta, 0, 0.05)
  if (dt <= 1e-6) {
    return out.copy(current)
  }

  const st = Math.max(0.015, smoothTime)
  const omega = 2.0 / st
  const x = omega * dt
  const exp = 1.0 / (1.0 + x + 0.48 * x * x + 0.235 * x * x * x)

  _sdChange.subVectors(current, target)
  const maxChange = Math.max(1e-3, maxSpeed) * st
  const changeLenSq = _sdChange.lengthSq()
  if (changeLenSq > maxChange * maxChange) {
    _sdChange.multiplyScalar(maxChange / Math.sqrt(changeLenSq))
  }

  _sdTarget.subVectors(current, _sdChange)
  _sdTemp.copy(velocity).addScaledVector(_sdChange, omega).multiplyScalar(dt)
  velocity.addScaledVector(_sdTemp, -omega).multiplyScalar(exp)

  const outX = _sdTarget.x + (_sdChange.x + _sdTemp.x) * exp
  const outY = _sdTarget.y + (_sdChange.y + _sdTemp.y) * exp
  const outZ = _sdTarget.z + (_sdChange.z + _sdTemp.z) * exp

  // Prevent overshoot past original target
  const origDx = target.x - current.x
  const origDy = target.y - current.y
  const origDz = target.z - current.z
  const remDx = outX - target.x
  const remDy = outY - target.y
  const remDz = outZ - target.z
  if (origDx * remDx + origDy * remDy + origDz * remDz > 0) {
    out.copy(target)
    velocity.set(
      (out.x - target.x) / dt,
      (out.y - target.y) / dt,
      (out.z - target.z) / dt
    )
    return out
  }

  // Also enforce hard per-frame step speed ceiling
  const stepDx = outX - current.x
  const stepDy = outY - current.y
  const stepDz = outZ - current.z
  const stepLen = Math.hypot(stepDx, stepDy, stepDz)
  const maxStep = Math.max(1e-3, maxSpeed) * dt
  if (stepLen > maxStep && stepLen > 1e-6) {
    const s = maxStep / stepLen
    out.set(current.x + stepDx * s, current.y + stepDy * s, current.z + stepDz * s)
    velocity.set((stepDx * s) / dt, (stepDy * s) / dt, (stepDz * s) / dt)
    return out
  }

  return out.set(outX, outY, outZ)
}

/**
 * Smoothly rotates unit gaze vector `currentDir` toward `targetDir` with critically-damped
 * angular speed tracking and a strict angular velocity ceiling (`maxAngSpeedRad` rad/s).
 * Prevents sudden gaze snaps, 180-degree whips on reverse scroll, and vertical pole flips.
 */
export function smoothDampDirection(
  currentDir,
  targetDir,
  angVelState,
  smoothTime = 0.18,
  maxAngSpeedRad = THREE.MathUtils.degToRad(95),
  delta = 1 / 60,
  out = currentDir
) {
  const dt = clamp(delta, 0, 0.05)
  if (dt <= 1e-6) return out.copy(currentDir).normalize()

  const dot = clamp(currentDir.dot(targetDir), -1, 1)
  const angle = Math.acos(dot)
  if (angle < 1e-5) {
    angVelState.speed = 0
    return out.copy(targetDir).normalize()
  }

  const st = Math.max(0.02, smoothTime)
  const desiredAngSpeed = Math.min(maxAngSpeedRad, angle / st)
  const prevSpeed = clamp(angVelState.speed || 0, 0, maxAngSpeedRad)
  const accelRate = 2.0 / st
  const nextSpeed = THREE.MathUtils.lerp(
    prevSpeed,
    desiredAngSpeed,
    1 - Math.exp(-accelRate * dt)
  )
  const stepAngle = Math.min(angle, Math.min(nextSpeed, maxAngSpeedRad) * dt)
  angVelState.speed = stepAngle / dt

  const frac = angle > 1e-5 ? clamp(stepAngle / angle, 0, 1) : 1
  slerpUnitDirections(currentDir, targetDir, frac, out)
  // Guard pitch against vertical gimbal singularity near +/-90 deg
  const maxSinPitch = 0.965 // ~74.8 deg
  if (Math.abs(out.y) > maxSinPitch) {
    out.y = Math.sign(out.y) * maxSinPitch
    const horizLen = Math.hypot(out.x, out.z)
    const targetHoriz = Math.sqrt(1 - maxSinPitch * maxSinPitch)
    if (horizLen > 1e-5) {
      out.x *= targetHoriz / horizLen
      out.z *= targetHoriz / horizLen
    } else {
      out.x = 0
      out.z = -targetHoriz
    }
  }
  return out.normalize()
}

/**
 * Evaluates a continuous camera pose across a Sanctuary's 3-act scroll span `actLocalProgress` in [0, 1].
 * Lands on the exact canonical Act 0 / 1 / 2 pose at act centers (1/6, 3/6, 5/6) while smoothly gliding
 * between adjacent act poses as the visitor scrolls — eliminating dead-scroll zones and discrete jumps.
 */
export function blendContinuousSanctuaryPose(
  computeActPoseFn,
  sanctuaryId,
  actLocalProgress,
  time,
  outPose,
  scratchA,
  scratchB
) {
  const u = clamp(actLocalProgress, 0, 1)
  const c0 = 1 / 6
  const c1 = 0.5
  const c2 = 5 / 6

  const smoothstep01 = (x) => {
    const t = clamp(x, 0, 1)
    const smoother = t * t * t * (t * (t * 6 - 15) + 10)
    // Gentle linear blend (20%) ensures immediate micro-scroll feedback near act centers
    // while keeping asymmetric Sanctuary framing cleanly away from textZone
    return smoother * 0.8 + t * 0.2
  }

  let actA = 0
  let actB = 0
  let blend = 0

  if (u <= c0) {
    // Gentle arrival glide into Act 0 center: blend slightly toward Act 1 only past c0;
    // before c0 give a subtle 6% approach drift from slightly further back so early scrolling still responds.
    const pose0 = computeActPoseFn(sanctuaryId, 0, time, scratchA)
    const pose1 = computeActPoseFn(sanctuaryId, 1, time, scratchB)
    const edgeFrac = (c0 - u) / c0 // 1 at entry, 0 at act 0 center
    outPose.position.copy(pose0.position).lerp(pose1.position, -0.06 * edgeFrac)
    outPose.target.copy(pose0.target).lerp(pose1.target, -0.04 * edgeFrac)
    outPose.fov = pose0.fov + 0.6 * edgeFrac
    outPose.textZone = pose0.textZone
    return outPose
  } else if (u <= c1) {
    actA = 0
    actB = 1
    blend = smoothstep01((u - c0) / (c1 - c0))
  } else if (u <= c2) {
    actA = 1
    actB = 2
    blend = smoothstep01((u - c1) / (c2 - c1))
  } else {
    // Gentle departure anticipation past Act 2 center
    const pose1 = computeActPoseFn(sanctuaryId, 1, time, scratchA)
    const pose2 = computeActPoseFn(sanctuaryId, 2, time, scratchB)
    const edgeFrac = (u - c2) / (1 - c2) // 0 at act 2 center, 1 at exit
    outPose.position.copy(pose2.position).lerp(pose1.position, -0.06 * edgeFrac)
    outPose.target.copy(pose2.target).lerp(pose1.target, -0.04 * edgeFrac)
    outPose.fov = pose2.fov + 0.8 * edgeFrac
    outPose.textZone = pose2.textZone
    return outPose
  }

  const poseA = computeActPoseFn(sanctuaryId, actA, time, scratchA)
  const poseB = computeActPoseFn(sanctuaryId, actB, time, scratchB)
  outPose.position.lerpVectors(poseA.position, poseB.position, blend)
  outPose.target.lerpVectors(poseA.target, poseB.target, blend)
  outPose.fov = THREE.MathUtils.lerp(poseA.fov, poseB.fov, blend)
  outPose.textZone = blend < 0.5 ? poseA.textZone : poseB.textZone
  return outPose
}
