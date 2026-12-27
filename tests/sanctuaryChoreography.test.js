import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as THREE from 'three'
import { NODES, SHOT_PRESETS, TOUR_STOP_ORDER } from '../src/data/portfolioData.js'
import {
  SANCTUARY_FAN_LAYOUT,
  computeLocalToWorldPoint,
} from '../src/paint/sanctuaryFanMath.js'
import {
  TIMELINE_ORIGINS_END,
  TIMELINE_SEGMENTS,
  evaluateScrollTimeline,
  getSanctuaryActTimelineCenter,
  getSanctuaryTimelineBounds,
  threadProgressToTimeline,
} from '../src/state/scrollTimelineMath.js'
import {
  SANCTUARY_ACT_COMPOSITIONS,
  computeGliderBerthPose,
  computeSanctuaryActCameraPose,
  getSanctuaryActTextZone,
} from '../src/paint/sanctuaryCameraChoreography.js'
import { gameActions, getGameState, worldRef } from '../src/state/gameState.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

const SANCTUARY_ORDER = TOUR_STOP_ORDER.slice(1) // ['origins', 'tech', 'python-ai', 'datahelper', 'valenhack', 'data-science']

function resetGameStateForTest() {
  gameActions.applyShotPreset(null)
  worldRef.openExplorationUnlocked = false
  worldRef.navigationPhase = 'entry-corridor'
  worldRef.oneThreadIgnition = 0
  worldRef.originsAwakenedAt = null
  worldRef.shipPosition.set(0, 1.4, 36)
  gameActions.startExperience(false)
}

test('scrollTimelineMath covers Entry Corridor -> all 6 Sanctuaries x 3 acts -> One Thread monotonically in forward and reverse', () => {
  // 6 travel segments + 6 sanctuary segments = 12 contiguous segments spanning [0, 1]
  assert.equal(TIMELINE_SEGMENTS.length, 12)
  assert.equal(TIMELINE_SEGMENTS[0].mode, 'travel')
  assert.equal(TIMELINE_SEGMENTS[0].segmentId, 'entry-corridor')
  assert.equal(TIMELINE_SEGMENTS[0].start, 0)
  assert.equal(TIMELINE_SEGMENTS[TIMELINE_SEGMENTS.length - 1].end, 1)

  for (let i = 0; i < TIMELINE_SEGMENTS.length - 1; i++) {
    assert.ok(
      Math.abs(TIMELINE_SEGMENTS[i].end - TIMELINE_SEGMENTS[i + 1].start) < 1e-12,
      `Segment ${i} end must match segment ${i + 1} start`
    )
    assert.ok(TIMELINE_SEGMENTS[i].end > TIMELINE_SEGMENTS[i].start)
  }

  // Forward sweep records exact sequence: travel -> (sanctuary act 0 -> 1 -> 2) x 6
  const forwardSeq = []
  let prevThread = -1
  const STEPS = 1200
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS
    const ev = evaluateScrollTimeline(t)
    assert.ok(
      ev.threadProgress >= prevThread - 1e-9,
      `threadProgress must be monotonically non-decreasing at t=${t}`
    )
    prevThread = ev.threadProgress

    const key = ev.mode === 'travel' ? `travel:${ev.segmentId}` : `${ev.sanctuaryId}:${ev.sanctuaryAct}`
    if (forwardSeq[forwardSeq.length - 1] !== key) {
      forwardSeq.push(key)
    }
  }

  const expectedForward = []
  for (let k = 0; k < SANCTUARY_ORDER.length; k++) {
    const fromId = TOUR_STOP_ORDER[k]
    const toId = TOUR_STOP_ORDER[k + 1]
    const travelId = k === 0 ? 'entry-corridor' : `${fromId}->${toId}`
    expectedForward.push(`travel:${travelId}`)
    expectedForward.push(`${toId}:0`, `${toId}:1`, `${toId}:2`)
  }
  assert.deepEqual(forwardSeq, expectedForward)

  // Exact symmetric reverse rewind: Act 3 -> Act 2 -> Act 1 -> One Thread -> ... -> Entry Corridor
  const reverseSeq = []
  for (let i = STEPS; i >= 0; i--) {
    const t = i / STEPS
    const ev = evaluateScrollTimeline(t)
    const key = ev.mode === 'travel' ? `travel:${ev.segmentId}` : `${ev.sanctuaryId}:${ev.sanctuaryAct}`
    if (reverseSeq[reverseSeq.length - 1] !== key) {
      reverseSeq.push(key)
    }
  }
  assert.deepEqual(reverseSeq, [...expectedForward].reverse())

  // Bounds, act centers, TIMELINE_ORIGINS_END, and threadProgressToTimeline invariants
  const originsBounds = getSanctuaryTimelineBounds('origins')
  assert.ok(originsBounds)
  assert.equal(TIMELINE_ORIGINS_END, originsBounds.end)
  assert.equal(getSanctuaryTimelineBounds('unknown-sanctuary'), null)

  for (const id of SANCTUARY_ORDER) {
    const bounds = getSanctuaryTimelineBounds(id)
    assert.ok(bounds && bounds.end > bounds.start && bounds.actSpan > 0)
    for (const act of [0, 1, 2]) {
      const centerT = getSanctuaryActTimelineCenter(id, act)
      const ev = evaluateScrollTimeline(centerT)
      assert.equal(ev.mode, 'sanctuary')
      assert.equal(ev.sanctuaryId, id)
      assert.equal(ev.sanctuaryAct, act)
    }
  }

  assert.equal(threadProgressToTimeline(0), 0)
  const midTravelT = threadProgressToTimeline(0.25) // midway between origins (1/6) and tech (2/6)
  const midTravelEv = evaluateScrollTimeline(midTravelT)
  assert.equal(midTravelEv.mode, 'travel')
  assert.equal(midTravelEv.fromAnchorId, 'origins')
  assert.equal(midTravelEv.toAnchorId, 'tech')
  assert.ok(Math.abs(midTravelEv.threadProgress - 0.25) < 1e-6)

  // GLOSSARY.md hygiene: zero avoided stop/spline identifiers in scrollTimelineMath.js and dead HUD state removed
  const timelineSrc = fs.readFileSync(path.join(ROOT, 'src/state/scrollTimelineMath.js'), 'utf8')
  assert.equal(/fromStopId|toStopId|splineProgress|splineStart|splineEnd/.test(timelineSrc), false)
  assert.equal('logOpen' in getGameState(), false, 'Unused logOpen must be removed from gameState')
  assert.equal('toggleDiscoveryLog' in gameActions, false, 'Unused toggleDiscoveryLog must be removed from gameActions')
})

test('All 6 Sanctuaries x 3 acts produce distinct asymmetric screen-space framing leaving textZone negative space unobstructed', () => {
  const aspect = 16 / 9

  for (const id of SANCTUARY_ORDER) {
    const specs = SANCTUARY_ACT_COMPOSITIONS[id]
    assert.ok(Array.isArray(specs) && specs.length === 3, `${id} must define 3 act compositions`)
    const layout = SANCTUARY_FAN_LAYOUT[id]
    const centerVec = new THREE.Vector3(...layout.position)

    // For projects, the luminous 20-node graph & elevated screens sit shifted right in local space;
    // verify the actual focal body center projects away from the left text zone.
    const focalLocalForAct = (act) => {
      if (id === 'valenhack') {
        if (act === 2) return [8.8, 10.4, -14.1]
        return [7.1, 2.7, -6.5]
      }
      if (id === 'datahelper') {
        if (act === 2) return [9.1, 6.8, -11.5]
        return [4.8, 1.8, -1.6]
      }
      if (id === 'python-ai' && act === 2) {
        return [0, 1.5, 0] // Companion Robot portrait body center
      }
      return [0, 0.5, 0]
    }

    const actPoses = []
    for (let act = 0; act < 3; act++) {
      const textZone = getSanctuaryActTextZone(id, act)
      assert.ok(textZone === 'left' || textZone === 'right', `${id} act ${act} must declare left|right textZone`)

      const pose0 = computeSanctuaryActCameraPose(id, act, 0)
      assert.ok(pose0.position instanceof THREE.Vector3)
      assert.ok(pose0.target instanceof THREE.Vector3)
      assert.equal(pose0.textZone, textZone)
      assert.ok(pose0.fov >= 38 && pose0.fov <= 52, `${id} act ${act} fov=${pose0.fov} out of editorial range`)

      // Camera stays clear of sanctuary core
      const distToCore = pose0.position.distanceTo(centerVec)
      assert.ok(
        distToCore > layout.radius + 4,
        `${id} act ${act} camera too close to core (${distToCore.toFixed(1)}u)`
      )

      // Project focal body into NDC with 16:9 PerspectiveCamera
      const cam = new THREE.PerspectiveCamera(pose0.fov, aspect, 0.2, 1600)
      cam.position.copy(pose0.position)
      cam.lookAt(pose0.target)
      cam.updateMatrixWorld(true)

      const focalWorld = new THREE.Vector3(
        ...computeLocalToWorldPoint(layout.position, layout.dioramaYaw, focalLocalForAct(act))
      )
      const ndc = focalWorld.clone().project(cam)

      assert.ok(ndc.z > -1 && ndc.z < 1, `${id} act ${act} focal body must be in front of camera`)
      assert.ok(Math.abs(ndc.y) < 0.55, `${id} act ${act} focal body vertically centered (ndc.y=${ndc.y.toFixed(2)})`)

      if (textZone === 'left') {
        assert.ok(
          ndc.x >= 0.14 && ndc.x <= 0.72,
          `${id} act ${act} (textZone=left) must shift Sanctuary body right (ndc.x=${ndc.x.toFixed(2)})`
        )
      } else {
        assert.ok(
          ndc.x <= -0.14 && ndc.x >= -0.72,
          `${id} act ${act} (textZone=right) must shift Sanctuary body left (ndc.x=${ndc.x.toFixed(2)})`
        )
      }

      // Deterministic when time === 0, subtle living motion when time > 0 without flipping side
      const poseLive = computeSanctuaryActCameraPose(id, act, 4.2)
      assert.ok(poseLive.position.distanceTo(pose0.position) > 0.01)
      assert.ok(poseLive.position.distanceTo(pose0.position) < 2.2)

      actPoses.push(pose0)
    }

    // All 3 acts within a Sanctuary must have distinct camera positions (>= 4u apart)
    for (let a = 0; a < 3; a++) {
      for (let b = a + 1; b < 3; b++) {
        const sep = actPoses[a].position.distanceTo(actPoses[b].position)
        assert.ok(
          sep >= 4.0,
          `${id} acts ${a} and ${b} must have distinct camera compositions (sep=${sep.toFixed(2)}u)`
        )
      }
    }
  }

  // Dedicated Companion Robot close-up check on python-ai Act 3 (actIndex 2)
  const robotPose = computeSanctuaryActCameraPose('python-ai', 2, 0)
  const pyLayout = SANCTUARY_FAN_LAYOUT['python-ai']
  const robotDist = robotPose.position.distanceTo(new THREE.Vector3(...pyLayout.position))
  assert.ok(
    robotDist >= 11 && robotDist <= 16.5,
    `python-ai Act 3 should be an intimate Companion Robot close-up (dist=${robotDist.toFixed(1)}u)`
  )
  assert.equal(robotPose.textZone, 'left')

  // ValenHack and DataHelper keep textZone='left' across all 3 acts to keep 20-node graphs & screens clear on right
  for (const projId of ['valenhack', 'datahelper']) {
    for (const act of [0, 1, 2]) {
      assert.equal(getSanctuaryActTextZone(projId, act), 'left')
    }
  }
})

test('computeGliderBerthPose parks Glider strictly behind camera frustum without obstructing dioramas or textZone', () => {
  const camFwd = new THREE.Vector3()
  const camRight = new THREE.Vector3()
  const camUp = new THREE.Vector3()
  const toBerth = new THREE.Vector3()
  const worldUp = new THREE.Vector3(0, 1, 0)

  for (const id of SANCTUARY_ORDER) {
    for (const act of [0, 1, 2]) {
      const pose = computeSanctuaryActCameraPose(id, act, 0)
      const berth = computeGliderBerthPose(pose.position, pose.target, pose.textZone, 0)

      assert.ok(berth.position instanceof THREE.Vector3)
      assert.ok(berth.quaternion instanceof THREE.Quaternion)

      camFwd.subVectors(pose.target, pose.position).normalize()
      camRight.crossVectors(camFwd, worldUp).normalize()
      camUp.crossVectors(camRight, camFwd).normalize()
      toBerth.subVectors(berth.position, pose.position)

      // Strictly behind camera near plane
      const forwardDot = toBerth.dot(camFwd)
      assert.ok(
        forwardDot < -8.0,
        `${id} act ${act} Glider berth must stay strictly behind camera (dot=${forwardDot.toFixed(2)})`
      )

      // Positioned on the opposite lateral side of textZone and gently below camera optical axis
      const rightDot = toBerth.dot(camRight)
      if (pose.textZone === 'left') {
        assert.ok(rightDot > 2.0, `${id} act ${act} berth should sit on right periphery away from left textZone`)
      } else {
        assert.ok(rightDot < -2.0, `${id} act ${act} berth should sit on left periphery away from right textZone`)
      }
      assert.ok(toBerth.dot(camUp) < -2.0, `${id} act ${act} berth should sit below camera optical axis`)

      // Close enough to camera for seamless chase re-entry on departure (zero teleport)
      const camToBerthDist = berth.position.distanceTo(pose.position)
      assert.ok(camToBerthDist >= 10 && camToBerthDist <= 18)

      // Glider faces forward toward cameraTarget
      const gliderFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(berth.quaternion).normalize()
      const towardTarget = new THREE.Vector3().subVectors(pose.target, berth.position).normalize()
      assert.ok(gliderFwd.dot(towardTarget) > 0.99)
    }
  }
})

test('gameState synchronizes focusedNodeId, sanctuaryAct, projectStage, continuous scroll timeline, breakaway, and SHOT_PRESETS', () => {
  resetGameStateForTest()

  // Initial state
  assert.equal(getGameState().focusedNodeId, null)
  assert.equal(getGameState().sanctuaryAct, 0)
  assert.equal(getGameState().projectStage, 0)
  assert.equal(worldRef.timelineProgress, 0)
  assert.equal(worldRef.timelineTarget, 0)

  // Pre-portal (z >= 2): forward scroll clamps cleanly at TIMELINE_ORIGINS_END
  worldRef.shipPosition.set(0, 1.4, 30)
  gameActions.nudgeThreadScroll(0.5)
  assert.ok(Math.abs(worldRef.timelineTarget - TIMELINE_ORIGINS_END) < 1e-6)
  assert.equal(worldRef.openExplorationUnlocked, false)

  // Crossing portal (z < 2) and advancing through Origins acts unlocks Open Exploration so scroll never stalls
  worldRef.shipPosition.set(0, 1.2, -18)
  const originsAct2 = getSanctuaryActTimelineCenter('origins', 1)
  const originsSync = gameActions.syncTimelineState(originsAct2)
  assert.equal(originsSync.mode, 'sanctuary')
  assert.equal(originsSync.sanctuaryId, 'origins')
  assert.equal(originsSync.sanctuaryAct, 1)
  assert.equal(originsSync.enteredSanctuary, true)
  assert.equal(getGameState().focusedNodeId, 'origins')
  assert.equal(getGameState().sanctuaryAct, 1)
  assert.equal(getGameState().projectStage, 0)
  assert.equal(worldRef.openExplorationUnlocked, true)

  // Scrolling past Origins Act 3 transitions cleanly to One Thread travel (focusedNodeId = null)
  gameActions.nudgeThreadScroll(0.08)
  assert.ok(worldRef.timelineTarget > TIMELINE_ORIGINS_END)
  const travelSync = gameActions.syncTimelineState(TIMELINE_ORIGINS_END + 0.02)
  assert.equal(travelSync.mode, 'travel')
  assert.equal(travelSync.exitedSanctuary, true)
  assert.equal(getGameState().focusedNodeId, null)
  assert.equal(getGameState().sanctuaryAct, 0)

  // Project Sanctuary (ValenHack) synchronizes sanctuaryAct AND projectStage 0 | 1 | 2
  const vhAct0 = getSanctuaryActTimelineCenter('valenhack', 0)
  const vhSync0 = gameActions.syncTimelineState(vhAct0)
  assert.equal(vhSync0.enteredSanctuary, true)
  assert.equal(getGameState().focusedNodeId, 'valenhack')
  assert.equal(getGameState().sanctuaryAct, 0)
  assert.equal(getGameState().projectStage, 0)

  const vhAct2 = getSanctuaryActTimelineCenter('valenhack', 2)
  const vhSync2 = gameActions.syncTimelineState(vhAct2)
  assert.equal(vhSync2.actStepDir, 1)
  assert.equal(getGameState().sanctuaryAct, 2)
  assert.equal(getGameState().projectStage, 2)

  // stepProjectStage / setProjectStage delegate cleanly to setSanctuaryAct & sync timelineTarget
  assert.equal(gameActions.stepProjectStage(-1), true)
  assert.equal(getGameState().sanctuaryAct, 1)
  assert.equal(getGameState().projectStage, 1)
  assert.ok(Math.abs(worldRef.timelineTarget - getSanctuaryActTimelineCenter('valenhack', 1)) < 1e-6)

  // Boundary hysteresis prevents micro-wobble flicker around act 1/2 threshold
  const vhBounds = getSanctuaryTimelineBounds('valenhack')
  const boundary12 = vhBounds.start + vhBounds.actSpan * 2
  const wobbleSync = gameActions.syncTimelineState(boundary12 + 0.0005)
  assert.equal(wobbleSync.sanctuaryAct, 1)
  assert.equal(getGameState().sanctuaryAct, 1)

  // Breakaway dismissal records freeFlightDismissedNodeId & resets dwell
  worldRef.freeFlightDwellNodeId = 'valenhack'
  worldRef.freeFlightDwellTime = 0.4
  gameActions.focusNode(null, 0, { reason: 'breakaway' })
  assert.equal(getGameState().focusedNodeId, null)
  assert.equal(getGameState().sanctuaryAct, 0)
  assert.equal(getGameState().projectStage, 0)
  assert.equal(worldRef.freeFlightDismissedNodeId, 'valenhack')
  assert.equal(worldRef.freeFlightDwellTime, 0)

  // Direct focusNode clears dismissal & syncs timeline
  gameActions.focusNode('python-ai', 2)
  assert.equal(getGameState().focusedNodeId, 'python-ai')
  assert.equal(getGameState().sanctuaryAct, 2)
  assert.equal(getGameState().projectStage, 0)
  assert.equal(worldRef.freeFlightDismissedNodeId, null)
  assert.ok(Math.abs(worldRef.timelineProgress - getSanctuaryActTimelineCenter('python-ai', 2)) < 1e-6)

  // Deterministic SHOT_PRESETS (S04) preserves cameraOverride, projectStage, sanctuaryAct, and sanctuaryFocusBlend
  assert.equal(gameActions.applyShotPreset('S04'), true)
  assert.ok(worldRef.cameraOverride)
  assert.equal(getGameState().focusedNodeId, SHOT_PRESETS.S04.focusedNodeId)
  assert.equal(getGameState().projectStage, SHOT_PRESETS.S04.projectStage)
  assert.equal(getGameState().sanctuaryAct, SHOT_PRESETS.S04.projectStage)
  assert.equal(worldRef.sanctuaryFocusBlend, 1)

  // Clearing shot preset cleans up cleanly
  gameActions.applyShotPreset(null)
  assert.equal(worldRef.cameraOverride, null)
})
