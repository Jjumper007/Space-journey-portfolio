import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'

import {
  DATAHELPER_GRAPH,
  ENTRY_PORTAL,
  NODES,
  SHOT_PRESETS,
  VALENHACK_GRAPH,
} from '../src/data/portfolioData.js'
import {
  ORIGINS_ANCHOR,
  SANCTUARY_FAN_LAYOUT,
  SANCTUARY_FAN_ORDER,
  TOUR_FAN_STOP_ORDER,
  buildMainFlightWaypoints,
  computeLocalToWorldPoint,
} from '../src/paint/sanctuaryFanMath.js'
import { computeSanctuaryActCameraPose } from '../src/paint/sanctuaryCameraChoreography.js'
import { MAIN_FLIGHT_CURVE, createFlightCurve } from '../src/state/flightCurve.js'
import {
  CHAPTER_RAIL_STOPS,
  SCROLL_SPACER_VH,
  TIMELINE_SEGMENTS,
  getSanctuaryActTimelineCenter,
  resolveActiveChapterId,
} from '../src/state/scrollTimelineMath.js'
import { PORTFOLIO_STORY, createStorySampler } from '../src/state/storyTimeline.js'
import { dampScrollProgress } from '../src/state/threadFlightMath.js'
import {
  gameActions,
  getGameState,
  subscribeGameState,
  updatePortalAndPhaseMetrics,
  worldRef,
} from '../src/state/gameState.js'

function isFiniteVec3(v) {
  return (
    v instanceof THREE.Vector3 &&
    Number.isFinite(v.x) &&
    Number.isFinite(v.y) &&
    Number.isFinite(v.z)
  )
}

function resetGameState() {
  worldRef.cameraOverride = null
  gameActions.applyShotPreset(null)
  gameActions.startExperience(false)
  gameActions.focusNode(null)
  worldRef.shipPosition.set(...ENTRY_PORTAL.startPosition)
  worldRef.portalCrossingProgress = 0
  worldRef.portalIrisProgress = 0
  worldRef.portalAperture = 0
  worldRef.portalApertureWorldRadius = 0
  worldRef.oneThreadIgnition = 0
}

test('buildMainFlightWaypoints routes continuously across TOUR_FAN_STOP_ORDER with outgoing tangent tail', () => {
  const { waypoints, stopWaypointIndices } = buildMainFlightWaypoints()
  assert.ok(Array.isArray(waypoints) && waypoints.length >= TOUR_FAN_STOP_ORDER.length + 6)
  assert.equal(stopWaypointIndices['entry-portal'], 0)
  assert.equal(stopWaypointIndices.hub, 0)

  let prevIdx = -1
  for (const stopId of TOUR_FAN_STOP_ORDER) {
    const idx = stopWaypointIndices[stopId]
    assert.equal(typeof idx, 'number', `Missing stopWaypointIndices.${stopId}`)
    assert.ok(idx > prevIdx, `Waypoint index for ${stopId} must strictly increase`)
    prevIdx = idx
  }

  // Tail waypoint extends ~24u past datahelper.arrivalPosition (not mapped as datahelper stop)
  const dhIdx = stopWaypointIndices.datahelper
  assert.equal(dhIdx, waypoints.length - 2, 'datahelper must be penultimate waypoint before tail')
  const dhPos = new THREE.Vector3(...waypoints[dhIdx])
  const tailPos = new THREE.Vector3(...waypoints[waypoints.length - 1])
  const tailDist = dhPos.distanceTo(tailPos)
  assert.ok(
    tailDist >= 23.5 && tailDist <= 24.5,
    `Outgoing tail must extend ~24u past datahelper, got ${tailDist.toFixed(2)}u`
  )
})

test('MAIN_FLIGHT_CURVE satisfies clearance, inline Entry Portal tunnel, U.y > 0.6, and orthonormal det(S, U, -T) === +1 across all 5,000 samples', () => {
  const originsCenter = new THREE.Vector3(...ORIGINS_ANCHOR.position)
  const downstreamCenters = SANCTUARY_FAN_ORDER.map((id) => ({
    id,
    center: new THREE.Vector3(...SANCTUARY_FAN_LAYOUT[id].position),
  }))

  // Check stopArcLengths monotonicity & exact entry-portal / hub = 0
  assert.equal(MAIN_FLIGHT_CURVE.stopArcLengths['entry-portal'], 0)
  assert.equal(MAIN_FLIGHT_CURVE.stopArcLengths.hub, 0)
  let prevL = -1
  for (const stopId of TOUR_FAN_STOP_ORDER) {
    const L = MAIN_FLIGHT_CURVE.stopArcLengths[stopId]
    assert.ok(Number.isFinite(L) && L > prevL, `stopArcLengths.${stopId} must strictly increase`)
    prevL = L
  }
  assert.ok(
    MAIN_FLIGHT_CURVE.totalLength > MAIN_FLIGHT_CURVE.stopArcLengths.datahelper + 20,
    'totalLength must include outgoing tail beyond datahelper'
  )

  const frame = {
    pos: new THREE.Vector3(),
    T: new THREE.Vector3(),
    U: new THREE.Vector3(),
    S: new THREE.Vector3(),
  }
  const crossSU = new THREE.Vector3()
  const negT = new THREE.Vector3()

  let minOriginsDist = Infinity
  const minDownstreamDist = Object.fromEntries(SANCTUARY_FAN_ORDER.map((id) => [id, Infinity]))
  let maxTunnelAbsX = 0
  let minUpY = Infinity
  let maxDetErr = 0

  const N = 5000
  for (let i = 0; i <= N; i++) {
    const L = (i / N) * MAIN_FLIGHT_CURVE.totalLength
    MAIN_FLIGHT_CURVE.frameAt(L, frame)

    assert.ok(isFiniteVec3(frame.pos))
    assert.ok(isFiniteVec3(frame.T))
    assert.ok(isFiniteVec3(frame.U))
    assert.ok(isFiniteVec3(frame.S))

    // Orthonormal right-handed basis (S, U, -T) with det === +1 and U.y > 0.6
    minUpY = Math.min(minUpY, frame.U.y)
    assert.ok(frame.U.y > 0.6, `Frame U.y dipped below 0.6 at i=${i}: ${frame.U.y}`)
    assert.ok(Math.abs(frame.T.length() - 1) < 1e-5)
    assert.ok(Math.abs(frame.U.length() - 1) < 1e-5)
    assert.ok(Math.abs(frame.S.length() - 1) < 1e-5)
    assert.ok(Math.abs(frame.T.dot(frame.U)) < 1e-5)
    assert.ok(Math.abs(frame.T.dot(frame.S)) < 1e-5)
    assert.ok(Math.abs(frame.U.dot(frame.S)) < 1e-5)

    crossSU.crossVectors(frame.S, frame.U)
    negT.copy(frame.T).negate()
    const det = crossSU.dot(negT)
    maxDetErr = Math.max(maxDetErr, Math.abs(det - 1))
    assert.ok(Math.abs(det - 1) < 1e-5, `det(S, U, -T) must equal +1, got ${det} at i=${i}`)

    // Inline Entry Portal tunnel: |x| <= 0.15 for z in [-8, 36]
    if (frame.pos.z >= -8 && frame.pos.z <= 36) {
      maxTunnelAbsX = Math.max(maxTunnelAbsX, Math.abs(frame.pos.x))
      assert.ok(
        Math.abs(frame.pos.x) <= 0.15,
        `Entry Portal tunnel |x| exceeded 0.15 at z=${frame.pos.z.toFixed(2)}: x=${frame.pos.x.toFixed(4)}`
      )
    }

    // Clearance from Origins [0, 0, -56] >= 28u
    const dOrigins = frame.pos.distanceTo(originsCenter)
    minOriginsDist = Math.min(minOriginsDist, dOrigins)
    assert.ok(
      dOrigins >= 28.0,
      `Flight curve came within ${dOrigins.toFixed(2)}u of Origins (< 28u) at L=${L.toFixed(1)}`
    )

    // Clearance from every downstream Sanctuary center >= 22u
    for (const item of downstreamCenters) {
      const d = frame.pos.distanceTo(item.center)
      if (d < minDownstreamDist[item.id]) minDownstreamDist[item.id] = d
      assert.ok(
        d >= 22.0,
        `Flight curve came within ${d.toFixed(2)}u of ${item.id} (< 22u) at L=${L.toFixed(1)}`
      )
    }
  }

  assert.ok(minOriginsDist >= 28.0)
  assert.ok(maxTunnelAbsX <= 0.15)
  assert.ok(minUpY > 0.6)
  assert.ok(maxDetErr < 1e-5)
})

test('MAIN_FLIGHT_CURVE chase, smoothForward, curvatureAt, and nearest queries work accurately and clamp lookTo angle', () => {
  const LMid = MAIN_FLIGHT_CURVE.totalLength * 0.45
  const pt = MAIN_FLIGHT_CURVE.pointAt(LMid)
  const near = MAIN_FLIGHT_CURVE.nearest(pt)
  assert.ok(Math.abs(near.L - LMid) < 0.25, `nearest(pointAt(L)) mismatch: ${near.L} vs ${LMid}`)
  assert.ok(near.distSq < 0.05)

  const fwd = MAIN_FLIGHT_CURVE.smoothForward(LMid, 4.5)
  assert.ok(Math.abs(fwd.length() - 1) < 1e-5)

  const curv = MAIN_FLIGHT_CURVE.curvatureAt(LMid, 5.0)
  assert.ok(Number.isFinite(curv.lateral) && Number.isFinite(curv.vertical))

  const chaseOut = MAIN_FLIGHT_CURVE.makeChase()
  MAIN_FLIGHT_CURVE.chase(LMid, { back: 10.5, lift: 2.8, side: 1.5, ahead: 14, flat: 0.85 }, chaseOut)
  assert.ok(isFiniteVec3(chaseOut.pos) && isFiniteVec3(chaseOut.look) && isFiniteVec3(chaseOut.up))
  assert.ok(chaseOut.up.y > 0.85)

  // Verify lookTo + keep max-angle clamp
  const farSideTarget = chaseOut.pos.clone().add(new THREE.Vector3(200, 120, 0))
  chaseOut.lookTo = farSideTarget
  MAIN_FLIGHT_CURVE.chase(LMid, { back: 10.5, lift: 2.8, ahead: 14, lw: 1.0, keep: 0.35 }, chaseOut)
  const baseDir = chaseOut.rider.clone().sub(chaseOut.pos).normalize()
  const lookDir = chaseOut.look.clone().sub(chaseOut.pos).normalize()
  const clampedAngle = Math.acos(THREE.MathUtils.clamp(baseDir.dot(lookDir), -1, 1))
  assert.ok(clampedAngle <= 0.35 + 1e-4, `Expected clamped look angle <= 0.35 rad, got ${clampedAngle}`)
})

test('PORTFOLIO_STORY has zero NaN across 2,000 samples, monotonic PCHIP L with constant Sanctuary plateaus, exact act poses, and fly > 0.95 mid-travel', () => {
  const state = PORTFOLIO_STORY.createState()
  const SAMPLES = 2000
  let prevL = -1

  for (let i = 0; i <= SAMPLES; i++) {
    const t = i / SAMPLES
    PORTFOLIO_STORY.sampleAtNormalized(t, state)

    assert.ok(isFiniteVec3(state.pos), `Non-finite pos at t=${t}`)
    assert.ok(isFiniteVec3(state.look), `Non-finite look at t=${t}`)
    assert.ok(isFiniteVec3(state.focus), `Non-finite focus at t=${t}`)
    assert.ok(isFiniteVec3(state.up), `Non-finite up at t=${t}`)
    assert.ok(Math.abs(state.up.length() - 1) < 1e-5, `up not unit at t=${t}`)
    assert.ok(Number.isFinite(state.fov) && state.fov >= 30 && state.fov <= 75)
    assert.ok(Number.isFinite(state.roll))
    assert.ok(Number.isFinite(state.fly) && state.fly >= 0 && state.fly <= 1)
    assert.ok(Number.isFinite(state.par) && state.par >= 0 && state.par <= 1)
    assert.ok(Number.isFinite(state.L))
    assert.ok(
      state.L >= prevL - 1e-6,
      `L(t) must be strictly non-decreasing: prev=${prevL} -> curr=${state.L} at t=${t}`
    )
    prevL = state.L
  }

  // Exact Sanctuary Act poses (< 0.05u, fly === 0) and constant L across Acts 0..2 for all 7 Sanctuaries
  for (const node of NODES) {
    const stopL = MAIN_FLIGHT_CURVE.stopArcLengths[node.id]
    const tAct0 = getSanctuaryActTimelineCenter(node.id, 0)
    const tAct2 = getSanctuaryActTimelineCenter(node.id, 2)

    for (let act = 0; act < 3; act++) {
      const tCenter = getSanctuaryActTimelineCenter(node.id, act)
      PORTFOLIO_STORY.sampleAtNormalized(tCenter, state)
      const canonical = computeSanctuaryActCameraPose(node.id, act, 0)

      const posErr = state.pos.distanceTo(canonical.position)
      const lookErr = state.look.distanceTo(canonical.target)
      assert.ok(
        posErr < 0.05,
        `${node.id} act ${act} pos mismatch: ${posErr.toFixed(4)}u (>= 0.05u)`
      )
      assert.ok(
        lookErr < 0.05,
        `${node.id} act ${act} look mismatch: ${lookErr.toFixed(4)}u (>= 0.05u)`
      )
      assert.equal(state.fly, 0, `${node.id} act ${act} must have fly === 0`)
      assert.ok(
        Math.abs(state.L - stopL) < 1e-4,
        `${node.id} act ${act} L mismatch: ${state.L} vs ${stopL}`
      )
      assert.equal(state.textZone, canonical.textZone)
    }

    // Verify constant L across the entire interior span between Act 0 and Act 2
    for (let k = 0; k <= 24; k++) {
      const t = tAct0 + (tAct2 - tAct0) * (k / 24)
      PORTFOLIO_STORY.sampleAtNormalized(t, state)
      assert.ok(
        Math.abs(state.L - stopL) < 1e-4,
        `${node.id} plateau drift at k=${k}: L=${state.L} vs ${stopL}`
      )
      assert.equal(state.fly, 0, `${node.id} interior plateau must stay fly === 0`)
    }
  }

  // Verify every travel segment reaches fly > 0.95 at mid-leg
  for (const seg of TIMELINE_SEGMENTS) {
    if (seg.mode !== 'travel') continue
    const tMid = seg.segmentId === 'entry-corridor'
      ? seg.start + (seg.end - seg.start) * 0.56
      : seg.start + (seg.end - seg.start) * 0.5
    PORTFOLIO_STORY.sampleAtNormalized(tMid, state)
    assert.ok(
      state.fly > 0.95,
      `Travel segment ${seg.segmentId} mid-leg must reach fly > 0.95, got ${state.fly}`
    )
  }

  // Duplicate consecutive keyframe positions stay NaN-safe in createStorySampler
  const dupSampler = createStorySampler([
    { normalizedT: 0, pos: [0, 0, 10], look: [0, 0, 0], up: [0, 1, 0], L: 0 },
    { normalizedT: 0.5, pos: [0, 0, 10], look: [0, 0, 0], up: [0, 1, 0], L: 0 },
    { normalizedT: 1, pos: [0, 0, -10], look: [0, 0, -20], up: [0, 1, 0], L: 20 },
  ])
  const dupOut = dupSampler.createState()
  for (let i = 0; i <= 40; i++) {
    dupSampler.sampleAtNormalized(i / 40, dupOut)
    assert.ok(isFiniteVec3(dupOut.pos) && isFiniteVec3(dupOut.look) && isFiniteVec3(dupOut.up))
  }
})

test('scrollTimelineMath exports SCROLL_SPACER_VH, CHAPTER_RAIL_STOPS, resolveActiveChapterId, and threadFlightMath exports dampScrollProgress', () => {
  assert.equal(SCROLL_SPACER_VH, 2200)
  assert.equal(CHAPTER_RAIL_STOPS.length, 8)
  assert.deepEqual(CHAPTER_RAIL_STOPS[0], {
    id: 'entry-portal',
    index: 0,
    numberLabel: '00',
    title: 'Threshold',
    scrollProgress: 0,
  })

  let prevScroll = -1
  for (let i = 0; i < CHAPTER_RAIL_STOPS.length; i++) {
    const stop = CHAPTER_RAIL_STOPS[i]
    assert.equal(stop.index, i)
    assert.equal(stop.numberLabel, String(i).padStart(2, '0'))
    assert.ok(stop.scrollProgress > prevScroll)
    prevScroll = stop.scrollProgress
    if (i > 0) {
      assert.equal(stop.scrollProgress, getSanctuaryActTimelineCenter(stop.id, 0))
    }
  }

  // resolveActiveChapterId checks
  assert.equal(resolveActiveChapterId(0), 'entry-portal')
  assert.equal(resolveActiveChapterId(TIMELINE_SEGMENTS[0].end * 0.5), 'entry-portal')
  assert.equal(resolveActiveChapterId(TIMELINE_SEGMENTS[0].end * 0.8), 'origins')
  for (const node of NODES) {
    assert.equal(resolveActiveChapterId(getSanctuaryActTimelineCenter(node.id, 1)), node.id)
  }
  const travelSeg = TIMELINE_SEGMENTS.find((s) => s.segmentId === 'tech->python-ai')
  assert.equal(resolveActiveChapterId(travelSeg.start + (travelSeg.end - travelSeg.start) * 0.25), 'tech')
  assert.equal(resolveActiveChapterId(travelSeg.start + (travelSeg.end - travelSeg.start) * 0.75), 'python-ai')

  // dampScrollProgress exponential damping + snap
  const stepped = dampScrollProgress(0, 1, 5.2, 1 / 60)
  assert.ok(stepped > 0.05 && stepped < 0.15)
  assert.equal(dampScrollProgress(0.5, 0.5 + 5e-7, 5.2, 1 / 60), 0.5 + 5e-7)
  assert.equal(dampScrollProgress(0.25, 0.9, 5.2, 0), 0.25)
})

test('gameState native DOM scroll actions, unlocked 0..1 traversal, portal cameraZ fast-jump, and S01..S05 determinism', () => {
  const prevWindow = globalThis.window
  const prevDocument = globalThis.document
  const scrollCalls = []

  globalThis.window = {
    innerHeight: 1000,
    scrollTo(arg1, arg2) {
      scrollCalls.push(typeof arg1 === 'object' ? arg1 : { top: arg2 ?? arg1 })
    },
  }
  globalThis.document = {
    getElementById(id) {
      return id === 'scroll' ? { scrollHeight: 22000 } : null
    },
    documentElement: { scrollHeight: 22000 },
    body: { scrollHeight: 22000 },
  }

  let notifyCount = 0
  const unsub = subscribeGameState(() => {
    notifyCount++
  })

  try {
    // startExperience unlocks continuous 0..1 scrolling immediately and resets window scroll to 0
    gameActions.startExperience(false)
    const afterStart = getGameState()
    assert.equal(afterStart.started, true)
    assert.equal(afterStart.openExplorationUnlocked, true)
    assert.equal(afterStart.navigationPhase, 'open-exploration')
    assert.equal(afterStart.activeChapterId, 'entry-portal')
    assert.equal(worldRef.flyFactor, 0)
    assert.equal(worldRef.lineHeadL, 0)
    assert.equal(worldRef.scrollNormalized, 0)
    assert.ok(scrollCalls.length >= 1 && scrollCalls[scrollCalls.length - 1].top === 0)

    // setScrollTargetFromDom updates worldRef with ZERO React re-renders
    notifyCount = 0
    gameActions.setScrollTargetFromDom(0.62)
    assert.equal(notifyCount, 0, 'setScrollTargetFromDom must not trigger React re-renders')
    assert.ok(Math.abs(worldRef.timelineTarget - 0.62) < 1e-9)

    // scrollToProgress & scrollToChapter sync DOM window.scrollTo cleanly
    scrollCalls.length = 0
    const dhT = gameActions.scrollToChapter('datahelper', 2, { behavior: 'smooth' })
    assert.equal(dhT, getSanctuaryActTimelineCenter('datahelper', 2))
    assert.ok(Math.abs(worldRef.timelineTarget - dhT) < 1e-9)
    assert.equal(scrollCalls.length, 1)
    assert.ok(Math.abs(scrollCalls[0].top - dhT * 21000) < 1e-4)
    assert.equal(scrollCalls[0].behavior, 'smooth')

    // Unlocked continuous syncTimelineState across 0..1
    for (const node of NODES) {
      const t1 = getSanctuaryActTimelineCenter(node.id, 1)
      const res = gameActions.syncTimelineState(t1)
      assert.equal(res.mode, 'sanctuary')
      assert.equal(res.sanctuaryId, node.id)
      assert.equal(res.sanctuaryAct, 1)
      assert.equal(getGameState().focusedNodeId, node.id)
      assert.equal(getGameState().activeChapterId, node.id)
      assert.equal(worldRef.scrollNormalized, t1)
    }

    // Fast camera jump past portal dilates aperture & ignites One Thread without 1.2s wait;
    // reversible return to z > 2 closes it cleanly
    worldRef.shipPosition.set(0, 1.4, 36)
    worldRef.portalCrossingProgress = 0
    worldRef.portalAperture = 0
    worldRef.oneThreadIgnition = 0
    for (let i = 0; i < 45; i++) {
      updatePortalAndPhaseMetrics(0.05, -24)
    }
    assert.ok(worldRef.portalAperture > 0.95, `Expected portalAperture > 0.95 on fast jump, got ${worldRef.portalAperture}`)
    assert.ok(worldRef.oneThreadIgnition > 0.9, `Expected oneThreadIgnition > 0.9, got ${worldRef.oneThreadIgnition}`)
    assert.equal(getGameState().hasCrossedPortal, true)

    // Reversible return to Entry Corridor (z = 36)
    for (let i = 0; i < 60; i++) {
      updatePortalAndPhaseMetrics(0.05, 36)
    }
    assert.ok(worldRef.portalAperture < 0.05, `Expected reversible portal close, got ${worldRef.portalAperture}`)
    assert.ok(worldRef.oneThreadIgnition < 0.05, `Expected reversible One Thread fade, got ${worldRef.oneThreadIgnition}`)
    assert.equal(getGameState().hasCrossedPortal, false)

    // Deterministic S01..S05 shot presets remain 100% intact
    for (const shotId of ['S01', 'S02', 'S03', 'S04', 'S05']) {
      assert.equal(gameActions.applyShotPreset(shotId), true)
      const st = getGameState()
      const preset = SHOT_PRESETS[shotId]
      assert.equal(st.activeShot, shotId)
      assert.equal(st.openExplorationUnlocked, Boolean(preset.openExplorationUnlocked))
      assert.equal(st.navigationPhase, preset.navigationPhase)
      assert.ok(worldRef.cameraOverride !== null)
      assert.equal(worldRef.pointer.influence, 0)
    }

    // setScrollTargetFromDom is a no-op while cameraOverride is active
    const prevTarget = worldRef.timelineTarget
    gameActions.setScrollTargetFromDom(0.99)
    assert.equal(worldRef.timelineTarget, prevTarget)
  } finally {
    unsub()
    globalThis.window = prevWindow
    globalThis.document = prevDocument
    resetGameState()
  }
})
