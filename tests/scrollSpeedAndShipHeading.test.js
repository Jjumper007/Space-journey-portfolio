import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as THREE from 'three'
import { NODES, TOUR_STOP_ORDER } from '../src/data/portfolioData.js'
import { ORIGINS_ANCHOR, SANCTUARY_FAN_LAYOUT } from '../src/paint/sanctuaryFanMath.js'
import { TIMELINE_SEGMENTS, evaluateScrollTimeline } from '../src/state/scrollTimelineMath.js'
import {
  MAX_SANCTUARY_SCROLL_TARGET_LEAD,
  MAX_SCROLL_TARGET_LEAD,
  MAX_THREAD_CRAB_DEG,
  MAX_THREAD_WORLD_SPEED,
  MAX_TIMELINE_SPEED_CORRIDOR,
  MAX_TIMELINE_SPEED_SANCTUARY,
  MAX_TIMELINE_SPEED_TRAVEL,
  blendContinuousSanctuaryPose,
  clampScrollTargetLead,
  computeTimelineSpeedLimit,
  enforceSanctuaryCameraClearance,
  getGuidedLegCurve,
  rotateTowardWithMaxAngle,
  sampleGuidedLegFlight,
  slerpUnitDirections,
  smoothDampDirection,
  smoothDampVec3,
  stepCappedTimeline,
} from '../src/state/threadFlightMath.js'
import { computeSanctuaryActCameraPose } from '../src/paint/sanctuaryCameraChoreography.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const NODE_MAP = Object.fromEntries(NODES.map((n) => [n.id, n]))

test('stepCappedTimeline enforces strict hard velocity limit under extreme scroll targets without overshoot', () => {
  const dt = 1 / 60
  let progress = 0
  let velocity = 0
  let peakSpeed = 0

  // Simulate 1.5 seconds of extreme target far ahead (target = 1.0)
  for (let frame = 0; frame < 90; frame++) {
    const prev = progress
    const res = stepCappedTimeline({
      current: progress,
      target: 1.0,
      prevVelocity: velocity,
      delta: dt,
      maxSpeed: MAX_TIMELINE_SPEED_TRAVEL,
    })
    const frameSpeed = Math.abs(res.progress - prev) / dt
    peakSpeed = Math.max(peakSpeed, frameSpeed)
    assert.ok(
      frameSpeed <= MAX_TIMELINE_SPEED_TRAVEL + 1e-6,
      `Per-frame speed ${frameSpeed.toFixed(5)} exceeded cap ${MAX_TIMELINE_SPEED_TRAVEL}`
    )
    assert.ok(
      Math.abs(res.velocity) <= MAX_TIMELINE_SPEED_TRAVEL + 1e-6,
      `Reported velocity ${res.velocity.toFixed(5)} exceeded cap`
    )
    assert.ok(res.progress >= prev, 'Forward timeline progress must remain monotonic')
    progress = res.progress
    velocity = res.velocity
  }

  // Must actually cruise close to the cap (not stalled) while staying bounded
  assert.ok(peakSpeed > MAX_TIMELINE_SPEED_TRAVEL * 0.9, `Expected peakSpeed near cap, got ${peakSpeed}`)
  assert.ok(progress < 0.08, `1.5s at capped scroll speed must not warp past the entire portfolio (got ${progress.toFixed(4)})`)

  // Reverse direction also enforces hard velocity cap and never overshoots target
  let revProgress = 0.5
  let revVel = 0.03
  for (let frame = 0; frame < 60; frame++) {
    const prev = revProgress
    const res = stepCappedTimeline({
      current: revProgress,
      target: 0.48,
      prevVelocity: revVel,
      delta: dt,
      maxSpeed: MAX_TIMELINE_SPEED_SANCTUARY,
    })
    const frameSpeed = Math.abs(res.progress - prev) / dt
    assert.ok(frameSpeed <= MAX_TIMELINE_SPEED_SANCTUARY + 1e-6)
    assert.ok(res.progress >= 0.48 - 1e-9, `Reverse step overshot target 0.48: got ${res.progress}`)
    revProgress = res.progress
    revVel = res.velocity
  }
  assert.ok(Math.abs(revProgress - 0.48) < 0.002, `Reverse scroll should settle smoothly at 0.48, got ${revProgress}`)
})

test('clampScrollTargetLead prevents frantic wheel bursts from queueing runaway multi-sanctuary travel', () => {
  const cur = 0.25
  assert.equal(clampScrollTargetLead(cur, 0.95), cur + MAX_SCROLL_TARGET_LEAD)
  assert.equal(clampScrollTargetLead(cur, 0.0), cur - MAX_SCROLL_TARGET_LEAD)
  assert.equal(clampScrollTargetLead(0.005, -0.2), 0)
  assert.equal(clampScrollTargetLead(0.995, 1.5), 1)
  assert.equal(clampScrollTargetLead(cur, cur + 0.01), cur + 0.01)
})

test('computeTimelineSpeedLimit bounds physical 3D cruise speed across all travel legs and sanctuary regimes', () => {
  for (const seg of TIMELINE_SEGMENTS) {
    const midT = (seg.start + seg.end) * 0.5
    const sample = evaluateScrollTimeline(midT)
    const span = seg.end - seg.start

    if (sample.mode === 'sanctuary') {
      const cap = computeTimelineSpeedLimit({ timelineSample: sample, segmentSpan: span, legWorldLength: 0 })
      assert.equal(cap, MAX_TIMELINE_SPEED_SANCTUARY)
      continue
    }

    if (sample.segmentId === 'entry-corridor') {
      const cap = computeTimelineSpeedLimit({ timelineSample: sample, segmentSpan: span, legWorldLength: 56.5 })
      assert.equal(cap, MAX_TIMELINE_SPEED_CORRIDOR)
      continue
    }

    const leg = getGuidedLegCurve(sample.fromAnchorId, sample.toAnchorId, NODE_MAP, SANCTUARY_FAN_LAYOUT)
    const cap = computeTimelineSpeedLimit({
      timelineSample: sample,
      segmentSpan: span,
      legWorldLength: leg.length,
    })
    assert.ok(cap <= MAX_TIMELINE_SPEED_TRAVEL + 1e-9)
    const impliedWorldSpeed = (cap / span) * leg.length
    assert.ok(
      impliedWorldSpeed <= MAX_THREAD_WORLD_SPEED + 1e-3,
      `Leg ${sample.segmentId} world speed ${impliedWorldSpeed.toFixed(1)} u/s exceeded cap ${MAX_THREAD_WORLD_SPEED} u/s`
    )
    assert.ok(
      impliedWorldSpeed >= 25,
      `Leg ${sample.segmentId} world speed ${impliedWorldSpeed.toFixed(1)} u/s should remain brisk and responsive`
    )
  }
})

test('Guided flight legs keep ship crab angle strictly <= MAX_THREAD_CRAB_DEG and align crisply toward destination Sanctuary', () => {
  const pos = new THREE.Vector3()
  const look = new THREE.Vector3()
  const tangent = new THREE.Vector3()
  const nose = new THREE.Vector3()
  const toDest = new THREE.Vector3()

  for (let i = 1; i < TOUR_STOP_ORDER.length - 1; i++) {
    const fromId = TOUR_STOP_ORDER[i]
    const toId = TOUR_STOP_ORDER[i + 1]
    const destNode = NODE_MAP[toId]
    assert.ok(destNode, `Destination node ${toId} must exist in NODES`)
    const destPos = new THREE.Vector3(...destNode.position)

    // Verify forward flight along the entire leg
    for (let s = 1; s <= 19; s++) {
      const u = s / 20
      const res = sampleGuidedLegFlight({
        fromId,
        toId,
        legProgress: u,
        direction: 1,
        nodeMap: NODE_MAP,
        fanLayout: SANCTUARY_FAN_LAYOUT,
        outPos: pos,
        outLook: look,
        outTangent: tangent,
      })

      assert.equal(res.destinationId, toId)
      nose.subVectors(look, pos).normalize()
      toDest.subVectors(destPos, pos).normalize()

      const crabDeg = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(tangent.dot(nose), -1, 1)))
      const destErrDeg = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(toDest.dot(nose), -1, 1)))

      assert.ok(
        crabDeg <= MAX_THREAD_CRAB_DEG + 0.15,
        `${fromId}->${toId} at u=${u.toFixed(2)}: crab angle ${crabDeg.toFixed(2)}° exceeded ${MAX_THREAD_CRAB_DEG}°`
      )
      assert.ok(
        destErrDeg <= 6.0,
        `${fromId}->${toId} at u=${u.toFixed(2)}: nose deviated ${destErrDeg.toFixed(1)}° from destination ${toId}`
      )
      if (u >= 0.9) {
        assert.ok(
          destErrDeg <= 3.5,
          `${fromId}->${toId} on arrival (u=${u.toFixed(2)}): nose should aim straight at ${toId}, got ${destErrDeg.toFixed(1)}°`
        )
      }

      // Clearance check against all Sanctuary cores (including Origins island)
      for (const n of NODES) {
        const coreR = n.id === 'origins' ? ORIGINS_ANCHOR.islandRadius : n.radius || 7.5
        const clearance = pos.distanceTo(new THREE.Vector3(...n.position)) - coreR
        assert.ok(
          clearance >= 8.0,
          `${fromId}->${toId} at u=${u.toFixed(2)} passed too close (${clearance.toFixed(1)}u) to ${n.id}`
        )
      }
    }

    // Verify arrival standoff sits inside destination interactRadius and in front hemisphere
    sampleGuidedLegFlight({
      fromId,
      toId,
      legProgress: 1,
      direction: 1,
      nodeMap: NODE_MAP,
      fanLayout: SANCTUARY_FAN_LAYOUT,
      outPos: pos,
      outLook: look,
      outTangent: tangent,
    })
    const arrivalDist = pos.distanceTo(destPos)
    assert.ok(
      arrivalDist <= destNode.interactRadius,
      `${fromId}->${toId} arrival standoff (${arrivalDist.toFixed(1)}u) must sit inside interactRadius (${destNode.interactRadius}u)`
    )

    // Verify reverse flight flips heading cleanly toward fromId with bounded crab
    const fromPos = new THREE.Vector3(...NODE_MAP[fromId].position)
    for (const u of [0.25, 0.5, 0.75]) {
      const rev = sampleGuidedLegFlight({
        fromId,
        toId,
        legProgress: u,
        direction: -1,
        nodeMap: NODE_MAP,
        fanLayout: SANCTUARY_FAN_LAYOUT,
        outPos: pos,
        outLook: look,
        outTangent: tangent,
      })
      assert.equal(rev.destinationId, fromId)
      nose.subVectors(look, pos).normalize()
      const crabDeg = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(tangent.dot(nose), -1, 1)))
      assert.ok(
        crabDeg <= MAX_THREAD_CRAB_DEG + 0.15,
        `Reverse ${toId}->${fromId} at u=${u}: crab ${crabDeg.toFixed(2)}° exceeded cap`
      )
      toDest.subVectors(fromPos, pos).normalize()
      assert.ok(nose.dot(toDest) > 0.75, `Reverse ${toId}->${fromId} at u=${u} must point generally toward ${fromId}`)
    }
  }
})

test('rotateTowardWithMaxAngle respects exact angular ceiling', () => {
  const a = new THREE.Vector3(0, 0, -1)
  const b = new THREE.Vector3(1, 0, 0)
  const out = rotateTowardWithMaxAngle(a, b, THREE.MathUtils.degToRad(5))
  const ang = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(a.dot(out), -1, 1)))
  assert.ok(Math.abs(ang - 5.0) < 0.01, `Expected 5.0° rotation, got ${ang.toFixed(3)}°`)
})

test('Sanctuary act transitions stay responsive (<= 0.35s per act) while remaining bounded', () => {
  assert.ok(
    MAX_TIMELINE_SPEED_SANCTUARY > MAX_TIMELINE_SPEED_TRAVEL * 2,
    'Sanctuary act stepping should be snappier than open-space travel speed limit'
  )
  assert.ok(
    MAX_SANCTUARY_SCROLL_TARGET_LEAD >= 0.028 && MAX_SANCTUARY_SCROLL_TARGET_LEAD <= 0.04,
    'Sanctuary lead cap should allow a single act step without queueing multiple sanctuaries'
  )

  // Stepping across one Sanctuary act (~0.026 timeline units) with crisp sanctuary followRate completes within ~0.35s
  const dt = 1 / 60
  let p = 0.2
  let v = 0
  const target = p + 0.027
  for (let i = 0; i < 22; i++) {
    const res = stepCappedTimeline({
      current: p,
      target,
      prevVelocity: v,
      delta: dt,
      maxSpeed: MAX_TIMELINE_SPEED_SANCTUARY,
      followRate: 11.0,
      accelRate: 22.0,
    })
    p = res.progress
    v = res.velocity
  }
  assert.ok(
    p - 0.2 >= 0.024,
    `Sanctuary act step should advance >= 0.024 within 0.36s, got ${(p - 0.2).toFixed(4)}`
  )
})

test('enforceSanctuaryCameraClearance orbits sweeping cameras cleanly outside Sanctuary core radius', () => {
  const center = new THREE.Vector3(100, 10, -200)
  const inside = new THREE.Vector3(105, 10, -195)
  const out = enforceSanctuaryCameraClearance(inside, center, 22, new THREE.Vector3())
  assert.ok(Math.abs(out.distanceTo(center) - 22) < 1e-4)

  const outside = new THREE.Vector3(130, 10, -200)
  const kept = enforceSanctuaryCameraClearance(outside, center, 22, new THREE.Vector3())
  assert.ok(kept.distanceTo(outside) < 1e-6)
})

test('slerpUnitDirections maintains constant angular speed across wide and near-180° turns without singularity whip', () => {
  const from = new THREE.Vector3(0, 0, -1)
  const to150 = new THREE.Vector3(Math.sin(THREE.MathUtils.degToRad(150)), 0, -Math.cos(THREE.MathUtils.degToRad(150))).normalize()
  let prev = from.clone()
  for (let i = 1; i <= 10; i++) {
    const cur = slerpUnitDirections(from, to150, i / 10, new THREE.Vector3())
    const stepDeg = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(prev.dot(cur), -1, 1)))
    assert.ok(Math.abs(stepDeg - 15.0) < 0.2, `Expected uniform 15° steps across 150° turn, got ${stepDeg.toFixed(2)}°`)
    prev.copy(cur)
  }

  // Antipodal 180° turn must stay unit-length and finite
  const opposite = new THREE.Vector3(0, 0, 1)
  const mid = slerpUnitDirections(from, opposite, 0.5, new THREE.Vector3())
  assert.ok(Number.isFinite(mid.x) && Number.isFinite(mid.y) && Number.isFinite(mid.z))
  assert.ok(Math.abs(mid.length() - 1) < 1e-4)
})

test('FlightController wires native damped scroll, unified story spline, chase camera, Quadratic Bezier berth-to-line Glider blending, and zero synthetic scroll hijacking', () => {
  const flightSrc = fs.readFileSync(path.join(ROOT, 'src/scene/FlightController.jsx'), 'utf8')
  assert.match(flightSrc, /dampScrollProgress/)
  assert.match(flightSrc, /PORTFOLIO_STORY\.sampleAtNormalized/)
  assert.match(flightSrc, /MAIN_FLIGHT_CURVE\.frameAt/)
  assert.match(flightSrc, /MAIN_FLIGHT_CURVE\.smoothForward/)
  assert.match(flightSrc, /MAIN_FLIGHT_CURVE\.curvatureAt/)
  assert.match(flightSrc, /MAIN_FLIGHT_CURVE\.chase/)
  assert.match(flightSrc, /computeGliderBerthPose/)

  // Quadratic Bezier berth-to-line Glider blend with -2.6u arc dive
  assert.match(
    flightSrc,
    /bezierCtrl\.lerpVectors\(\s*berthPose\.position\s*,\s*scratch\.riderPos\s*,\s*0\.42\s*\)/
  )
  assert.match(flightSrc, /bezierCtrl\.y\s*-=\s*2\.6/)
  assert.match(flightSrc, /invE\s*\*\s*invE\s*\*\s*berthPose\.position/)
  assert.match(flightSrc, /2\s*\*\s*invE\s*\*\s*e\s*\*\s*scratch\.bezierCtrl/)
  assert.match(flightSrc, /e\s*\*\s*e\s*\*\s*scratch\.riderPos/)
  assert.match(flightSrc, /slerpQuaternions\(\s*berthPose\.quaternion\s*,\s*scratch\.riderQuat/)

  // Zero synthetic wheel/touchmove hijacking or preventDefault() interception
  assert.equal(
    /addEventListener\s*\(\s*['"]wheel['"]/.test(flightSrc),
    false,
    'FlightController must never hijack native wheel scroll'
  )
  assert.equal(
    /addEventListener\s*\(\s*['"]touchmove['"]/.test(flightSrc),
    false,
    'FlightController must never hijack native touchmove scroll'
  )
  assert.equal(
    /preventDefault\s*\(/.test(flightSrc),
    false,
    'FlightController must never call preventDefault() on scroll or navigation inputs'
  )
})

test('smoothDampVec3 preserves velocity continuously across mid-flight target switches without stalling or exceeding maxSpeed', () => {
  const dt = 1 / 60
  const pos = new THREE.Vector3(0, 0, 0)
  const vel = new THREE.Vector3(0, 0, -50) // Already cruising at 50 u/s
  const target = new THREE.Vector3(20, 5, -90)
  const maxSpeed = 80

  let minSpeedAfterSwitch = Infinity
  let maxObservedSpeed = 0
  for (let i = 0; i < 45; i++) {
    const prev = pos.clone()
    smoothDampVec3(pos, target, vel, 0.22, maxSpeed, dt, pos)
    const frameSpeed = pos.distanceTo(prev) / dt
    maxObservedSpeed = Math.max(maxObservedSpeed, frameSpeed)
    if (i < 5) {
      minSpeedAfterSwitch = Math.min(minSpeedAfterSwitch, frameSpeed)
    }
  }

  assert.ok(
    minSpeedAfterSwitch >= 35,
    `Velocity-continuous camera must not slam to zero on target switch (minSpeed=${minSpeedAfterSwitch.toFixed(1)} u/s)`
  )
  assert.ok(
    maxObservedSpeed <= maxSpeed + 0.1,
    `smoothDampVec3 exceeded maxSpeed ${maxSpeed} (got ${maxObservedSpeed.toFixed(2)})`
  )
})

test('smoothDampDirection enforces strict angular speed ceiling even across 180-degree reverse turns', () => {
  const dt = 1 / 60
  const dir = new THREE.Vector3(0, 0, -1)
  const opposite = new THREE.Vector3(0.05, 0, 1).normalize()
  const angState = { speed: 0 }
  const maxDegPerSec = 90
  const maxRadPerSec = THREE.MathUtils.degToRad(maxDegPerSec)

  let peakDegPerSec = 0
  for (let i = 0; i < 180; i++) {
    const prev = dir.clone()
    smoothDampDirection(dir, opposite, angState, 0.18, maxRadPerSec, dt, dir)
    const stepDeg = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(prev.dot(dir), -1, 1)))
    peakDegPerSec = Math.max(peakDegPerSec, stepDeg / dt)
    assert.ok(Math.abs(dir.length() - 1) < 1e-4, 'Direction must remain unit-length')
  }

  assert.ok(
    peakDegPerSec <= maxDegPerSec + 0.5,
    `Angular speed ${peakDegPerSec.toFixed(1)} deg/s exceeded ceiling ${maxDegPerSec} deg/s`
  )
  assert.ok(dir.dot(opposite) > 0.99, 'Direction must settle cleanly onto reverse target')
})

test('blendContinuousSanctuaryPose hits exact canonical Act 0/1/2 poses at act centers and glides continuously between them', () => {
  const out = { position: new THREE.Vector3(), target: new THREE.Vector3(), fov: 45, textZone: 'left' }
  const scratchA = { position: new THREE.Vector3(), target: new THREE.Vector3(), fov: 45, textZone: 'left' }
  const scratchB = { position: new THREE.Vector3(), target: new THREE.Vector3(), fov: 45, textZone: 'left' }

  for (const [actIdx, centerU] of [[0, 1 / 6], [1, 0.5], [2, 5 / 6]]) {
    const canonical = computeSanctuaryActCameraPose('origins', actIdx, 0)
    blendContinuousSanctuaryPose(computeSanctuaryActCameraPose, 'origins', centerU, 0, out, scratchA, scratchB)
    assert.ok(
      out.position.distanceTo(canonical.position) < 1e-4,
      `Act ${actIdx} center must match canonical position`
    )
    assert.ok(
      out.target.distanceTo(canonical.target) < 1e-4,
      `Act ${actIdx} center must match canonical target`
    )
  }

  // Sub-act scroll produces immediate smooth motion instead of staying frozen
  const pA = blendContinuousSanctuaryPose(computeSanctuaryActCameraPose, 'origins', 0.167, 0, {
    position: new THREE.Vector3(), target: new THREE.Vector3(), fov: 45, textZone: 'left',
  }, scratchA, scratchB)
  const pB = blendContinuousSanctuaryPose(computeSanctuaryActCameraPose, 'origins', 0.25, 0, {
    position: new THREE.Vector3(), target: new THREE.Vector3(), fov: 45, textZone: 'left',
  }, scratchA, scratchB)
  assert.ok(pA.position.distanceTo(pB.position) > 0.5, 'Sub-act scroll must glide camera smoothly without dead zone')
})
