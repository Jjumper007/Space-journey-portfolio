import { useSyncExternalStore } from 'react'
import * as THREE from 'three'
import {
  AYA_ARBITER,
  DATAHELPER_GRAPH,
  ENTRY_PORTAL,
  NODES,
  RECOMMENDED_NODE_ID,
  ROBOT_QA,
  SHOT_PRESETS,
  TOUR_STOP_ORDER,
  VALENHACK_GRAPH,
} from '../data/portfolioData.js'
import { buildTourSplineControlPoints } from '../paint/sanctuaryFanMath.js'
import {
  evaluateScrollTimeline,
  getSanctuaryActTimelineCenter,
  resolveActiveChapterId,
  threadProgressToTimeline,
} from './scrollTimelineMath.js'
import {
  createPointerReactivityState,
  resetPointerReactivity,
} from './pointerReactivity.js'

const ACT_BOUNDARY_HYSTERESIS = 0.02
const NODE_BY_ID = Object.fromEntries(NODES.map((n) => [n.id, n]))

const initialAwakening = Object.fromEntries(NODES.map((n) => [n.id, 0]))

function smoothstep(edge0, edge1, x) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

function dampValue(current, target, rate, delta) {
  const dt = Math.min(Math.max(delta, 0), 0.1)
  const next = THREE.MathUtils.lerp(current, target, 1 - Math.exp(-dt * rate))
  return Math.abs(next - target) < 0.0001 ? target : next
}

function getDocumentMaxScroll() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return 0
  const scrollEl =
    typeof document.getElementById === 'function' ? document.getElementById('scroll') : null
  const docHeight = Math.max(
    scrollEl ? scrollEl.scrollHeight || 0 : 0,
    document.documentElement ? document.documentElement.scrollHeight || 0 : 0,
    document.body ? document.body.scrollHeight || 0 : 0
  )
  return Math.max(0, docHeight - (window.innerHeight || 0))
}

// Build smooth CatmullRomCurve3 splines only for sanctuaries with outgoing One Thread routes from Origins
export const ONE_THREAD_CURVES = Object.fromEntries(
  NODES.filter((node) => Array.isArray(node.threadWaypoints) && node.threadWaypoints.length >= 2).map(
    (node) => {
      const pts = node.threadWaypoints.map((p) => new THREE.Vector3(...p))
      return [node.id, new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5)]
    }
  )
)

// Build continuous guided tour spline visiting Entry Portal -> Origins -> Sanctuary Fan in monotonic sweep order
function buildContinuousTourSpline() {
  const { stopArrivals: rawArrivals, controlPoints } = buildTourSplineControlPoints()
  const stopArrivals = rawArrivals.map((p) => new THREE.Vector3(...p))
  const densePts = controlPoints.map((p) => new THREE.Vector3(...p))

  const curve = new THREE.CatmullRomCurve3(densePts, false, 'catmullrom', 0.45)
  const stopProgressMap = {}
  const stopArcU = new Array(TOUR_STOP_ORDER.length).fill(0)
  stopArcU[0] = 0
  stopArcU[TOUR_STOP_ORDER.length - 1] = 1

  const probe = new THREE.Vector3()
  const SAMPLES = 600
  let minSampleIdx = 1
  for (let i = 1; i < stopArrivals.length - 1; i++) {
    let bestK = minSampleIdx
    let bestD = Infinity
    for (let k = minSampleIdx; k < SAMPLES; k++) {
      curve.getPointAt(k / SAMPLES, probe)
      const d = probe.distanceToSquared(stopArrivals[i])
      if (d < bestD) {
        bestD = d
        bestK = k
      }
    }
    stopArcU[i] = bestK / SAMPLES
    minSampleIdx = bestK + 1
  }

  for (let i = 0; i < TOUR_STOP_ORDER.length; i++) {
    stopProgressMap[TOUR_STOP_ORDER[i]] = i / (TOUR_STOP_ORDER.length - 1)
  }
  // Backwards-compatible alias until all HUD/scene consumers migrate to 'entry-portal'
  stopProgressMap.hub = stopProgressMap['entry-portal']

  return { curve, stopArrivals, stopProgressMap, stopArcU }
}

export const TOUR_SPLINE = buildContinuousTourSpline()

function progressToArcU(progress) {
  const t = THREE.MathUtils.clamp(progress, 0, 1)
  const segCount = TOUR_SPLINE.stopArcU.length - 1
  if (segCount <= 0) return t
  const scaled = t * segCount
  const idxLow = Math.min(segCount - 1, Math.floor(scaled))
  const frac = scaled - idxLow
  return THREE.MathUtils.lerp(TOUR_SPLINE.stopArcU[idxLow], TOUR_SPLINE.stopArcU[idxLow + 1], frac)
}

export function sampleTourSpline(progress, outPos = new THREE.Vector3(), outLook = new THREE.Vector3()) {
  const t = THREE.MathUtils.clamp(progress, 0, 1)
  const arcU = progressToArcU(t)
  TOUR_SPLINE.curve.getPointAt(arcU, outPos)

  const scaled = t * (TOUR_STOP_ORDER.length - 1)

  // Entry Corridor (Start -> Entry Portal -> Origins): aim strictly straight ahead along -Z with zero lateral yaw
  if (scaled <= 1.0) {
    const frac = THREE.MathUtils.clamp(scaled, 0, 1)
    const smoothFrac = frac * frac * (3 - 2 * frac)
    const lookY = THREE.MathUtils.lerp(0.3, 1.1, smoothFrac)
    const lookZ = Math.min(outPos.z - 22, THREE.MathUtils.lerp(0, -56, smoothFrac))
    outLook.set(0, lookY, lookZ)
    return { position: outPos, lookAt: outLook }
  }

  // Open Exploration segments: blend forward curve tangent with sanctuary gaze
  const idxLow = Math.floor(scaled)
  const idxHigh = Math.min(TOUR_STOP_ORDER.length - 1, idxLow + 1)
  const frac = scaled - idxLow

  const getFocusTarget = (stopIdx) => {
    const stopId = TOUR_STOP_ORDER[stopIdx]
    if (stopId === 'entry-portal' || stopId === 'hub') {
      return new THREE.Vector3(...ENTRY_PORTAL.position)
    }
    if (stopId === 'origins') {
      return new THREE.Vector3(0, 1.1, -56)
    }
    const n = NODES.find((item) => item.id === stopId)
    return n ? new THREE.Vector3(...n.position) : new THREE.Vector3(0, 0, 0)
  }

  const lookA = getFocusTarget(idxLow)
  const lookB = getFocusTarget(idxHigh)
  const smoothFrac = frac * frac * (3 - 2 * frac)
  const stopGaze = lookA.lerp(lookB, smoothFrac)

  const tangent = TOUR_SPLINE.curve.getTangentAt(arcU)
  const tangentLook = outPos.clone().addScaledVector(tangent, 24)
  const nearStopWeight = 1 - Math.sin(frac * Math.PI) * 0.55
  outLook.lerpVectors(tangentLook, stopGaze, nearStopWeight)
  return { position: outPos, lookAt: outLook }
}

// High-frequency 60fps mutable world state read/written inside R3F useFrame without triggering React re-renders
export const worldRef = {
  shipPosition: new THREE.Vector3(...ENTRY_PORTAL.startPosition),
  shipQuaternion: new THREE.Quaternion(),
  shipVelocity: new THREE.Vector3(),
  shipEuler: new THREE.Euler(0, 0, 0, 'YXZ'),
  shipSpeed: 0,
  bankAngle: 0,
  pitchAngle: 0,
  flyFactor: 0,
  lineHeadL: 0,
  lineHeadU: 0,
  scrollNormalized: 0,
  boosting: false,

  // Hybrid navigation state: 'thread' (scroll rail along One Thread) | 'free' (WASD / drag free flight)
  navMode: 'thread',
  timelineProgress: 0,
  timelineTarget: 0,
  timelineVelocity: 0,
  scrollProgress: 0,
  scrollTarget: 0,
  scrollVelocity: 0,
  sanctuaryFocusBlend: 0,

  // Non-hijacking free-flight dwell & breakaway state
  freeFlightDwellNodeId: null,
  freeFlightDwellTime: 0,
  freeFlightDismissedNodeId: null,
  lastPointerDragMoved: false,

  // Two-phase progression & reversible Portal Crossing aperture state
  navigationPhase: 'entry-corridor', // 'entry-corridor' | 'open-exploration'
  openExplorationUnlocked: false,
  originsAwakenedAt: null,
  startedAt: null,
  introTransitionProgress: 0,
  portalCrossingProgress: 0,
  portalIrisProgress: 0,
  portalAperture: 0,
  portalApertureWorldRadius: 0,
  portalBeamOpenness: 0,
  portalWingStreamIntensity: 0,
  portalExitWake: 0,
  oneThreadIgnition: 0,

  // Optical PostFX dynamic motion reactivity (0..1+)
  motionIntensity: 0,
  turnRate: 0,

  // Companion 3D Robot reaction state (triggered on Q&A click) & 60fps AYA arbiter PR selection mirror
  robotReactionTime: -10,
  robotQuestionIdx: 0,
  selectedAyaCaseId: AYA_ARBITER.cases[0].id,

  // Unhued harmonic light ripple & sanctuary awakening
  pulseActive: false,
  pulseOrigin: new THREE.Vector3(...ENTRY_PORTAL.startPosition),
  pulseRadius: 0,
  pulseStrength: 0,
  nodeAwakening: { ...initialAwakening },
  nodeOrbitAccum: Object.fromEntries(NODES.map((n) => [n.id, 0])),
  nearestNodeId: null,
  nearestNodeDist: Infinity,
  suggestedNextNodeId: 'origins',
  autopilotTargetId: null,
  cameraOverride: null, // Used by deterministic SHOT_PRESETS
  pointer: createPointerReactivityState(),
  time: 0,
}

let uiState = {
  started: false,
  uiHidden: false,
  audioEnabled: false,
  cameraMode: 'third', // 'third' | 'first'
  navMode: 'thread', // 'thread' | 'free'
  navigationPhase: 'entry-corridor', // 'entry-corridor' | 'open-exploration'
  openExplorationUnlocked: false,
  hasCrossedPortal: false,
  portalEverCrossed: false,
  recommendedNodeId: RECOMMENDED_NODE_ID,
  activeChapterId: 'entry-portal',
  focusedNodeId: null,
  sanctuaryAct: 0, // 0 | 1 | 2 (3-act frameless Sanctuary Page choreography across all 7 Sanctuaries)
  projectStage: 0, // 0 | 1 | 2 (mirrored with sanctuaryAct for AYA / ValenHack / DataHelper)
  selectedRouteId: VALENHACK_GRAPH.routes[0].id,
  selectedDataModeId: DATAHELPER_GRAPH.modes[0].id,
  selectedAyaCaseId: AYA_ARBITER.cases[0].id,
  robotQuestionIdx: 0,
  awakenedIds: [],
  nearestNodeId: null,
  suggestedNextNodeId: 'origins',
  activeShot: null,
}

const listeners = new Set()
function emit() {
  for (const l of listeners) l()
}

function computeSuggestedNext(awakenedIds) {
  if (!awakenedIds.includes('origins')) return 'origins'
  if (!awakenedIds.includes(RECOMMENDED_NODE_ID)) return RECOMMENDED_NODE_ID
  for (const n of NODES) {
    if (!awakenedIds.includes(n.id)) return n.id
  }
  return NODES[0].id
}

export function getGameState() {
  return uiState
}

export function subscribeGameState(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useGameState() {
  return useSyncExternalStore(subscribeGameState, getGameState, getGameState)
}

export function useGameSelector(selector) {
  return useSyncExternalStore(
    subscribeGameState,
    () => selector(uiState),
    () => selector(uiState)
  )
}

// Per-frame update called from CameraRigEnforcement in App.jsx
export function updatePortalAndPhaseMetrics(delta, cameraZ) {
  if (worldRef.cameraOverride) {
    resetPointerReactivity(worldRef.pointer, { suppressed: true })
    return
  }

  const dt = Math.min(Math.max(delta || 0, 0), 0.1)

  // 1. Intro transition envelope (0 -> 1 over 3.0s once experience starts)
  if (uiState.started) {
    if (worldRef.startedAt === null) {
      worldRef.startedAt = worldRef.time
    }
    worldRef.introTransitionProgress = THREE.MathUtils.clamp(
      (worldRef.time - worldRef.startedAt) / 3.0,
      0,
      1
    )
  } else {
    worldRef.introTransitionProgress = 0
  }

  // 2. Reversible Portal Crossing & Event Horizon dimensional aperture metrics.
  // Fast camera jumps past the portal (cameraZ < 2) dilate immediately while reversible
  // scrolling back to z > 2 closes the aperture cleanly.
  const shipZ = worldRef.shipPosition.z
  const z = Number.isFinite(cameraZ) && cameraZ < 2 ? Math.min(shipZ, cameraZ) : shipZ
  const xyRadius = Math.hypot(worldRef.shipPosition.x, worldRef.shipPosition.y)

  const targetCrossing =
    z >= 0
      ? 0.5 * (1 - THREE.MathUtils.clamp(z / 34, 0, 1))
      : 0.5 + 0.5 * THREE.MathUtils.clamp(-z / 24, 0, 1)

  const targetIris = smoothstep(26, -2, z)

  // 0 at z >= 26, ramps 0 -> 0.38 on approach (z: 26 -> 2), then 0.38 -> 1.0 across crossing (z: 2 -> -10)
  const targetAperture = smoothstep(26, 2, z) * 0.38 + smoothstep(2, -10, z) * 0.62

  // World-space aperture radius at z = 0 plane: 0 at z >= 26, 0.5..12.2 inside ring (z: 26 -> 1), then 12.2..900 (z: 1 -> -12)
  let targetApertureRadius = 0
  if (z < 26) {
    const innerRadius = smoothstep(26, 24.5, z) * 0.5 + smoothstep(26, 1, z) * 11.7
    if (z >= 1) {
      targetApertureRadius = innerRadius
    } else {
      const expandT = smoothstep(1, -12, z)
      targetApertureRadius = THREE.MathUtils.lerp(12.2, 900, Math.pow(expandT, 1.6))
    }
  }

  // Alignment Beams part cleanly as Glider approaches [0, 0, 0] within |z| < 24 and xyRadius < 18
  const targetBeamOpenness = smoothstep(24, 6, Math.abs(z)) * smoothstep(18, 9, xyRadius)

  // Wing plasma slipstream active during crossing (z: +24 -> -19.5, peaking near z: 0..-6)
  const xyGate = smoothstep(20, 10, xyRadius)
  const targetWingStream = smoothstep(24, 0, z) * smoothstep(-19.5, -6, z) * xyGate

  // Peripheral crimson-amber exit wake surging on emergence (z: 1 -> -5) and cleanly clearing before Origins arrival (-8.5 -> -18.5)
  const targetExitWake = smoothstep(1, -5, z) * smoothstep(-18.5, -8.5, z) * xyGate

  worldRef.portalCrossingProgress = dampValue(worldRef.portalCrossingProgress, targetCrossing, 9.5, dt)
  worldRef.portalIrisProgress = dampValue(worldRef.portalIrisProgress, targetIris, 9.5, dt)
  worldRef.portalAperture = dampValue(worldRef.portalAperture, targetAperture, 9.5, dt)
  worldRef.portalApertureWorldRadius = dampValue(
    worldRef.portalApertureWorldRadius,
    targetApertureRadius,
    10.5,
    dt
  )
  worldRef.portalBeamOpenness = dampValue(worldRef.portalBeamOpenness, targetBeamOpenness, 9.0, dt)
  worldRef.portalWingStreamIntensity = dampValue(
    worldRef.portalWingStreamIntensity,
    targetWingStream,
    9.0,
    dt
  )
  worldRef.portalExitWake = dampValue(worldRef.portalExitWake, targetExitWake, 9.0, dt)

  // 3. Hysteresis sync for UI crossing flags (zero render spam)
  if (!uiState.hasCrossedPortal && z < -2) {
    uiState = { ...uiState, hasCrossedPortal: true, portalEverCrossed: true }
    emit()
  } else if (uiState.hasCrossedPortal && z > 2) {
    uiState = { ...uiState, hasCrossedPortal: false }
    emit()
  }

  // 4. Mark Origins awakened once threshold reached (no stall timer gating exploration)
  const originsAwakening = worldRef.nodeAwakening.origins || 0
  if (originsAwakening >= 0.55) {
    if (worldRef.originsAwakenedAt === null) {
      worldRef.originsAwakenedAt = worldRef.time
    }
    if (!uiState.awakenedIds.includes('origins')) {
      gameActions.markNodeAwakened('origins', originsAwakening)
    }
  }

  // 5. One Thread ignition envelope directly coupled to reversible portal crossing progress
  const targetIgnition = smoothstep(0.42, 0.92, worldRef.portalCrossingProgress)
  worldRef.oneThreadIgnition = dampValue(worldRef.oneThreadIgnition, targetIgnition, 6.0, dt)
}

function clampAct(index) {
  if (!Number.isFinite(index)) return 0
  return Math.max(0, Math.min(2, Math.round(index)))
}

function findNearestSplineProgress(pos, samples = 120) {
  let bestT = worldRef.scrollProgress
  let bestDist = Infinity
  const tmp = new THREE.Vector3()
  for (let i = 0; i <= samples; i++) {
    const t = i / samples
    TOUR_SPLINE.curve.getPointAt(progressToArcU(t), tmp)
    const d = tmp.distanceToSquared(pos)
    if (d < bestDist) {
      bestDist = d
      bestT = t
    }
  }
  return bestT
}

function resolveHystereticAct(prevAct, rawAct, actLocalProgress) {
  if (rawAct === prevAct) return rawAct
  const b01 = 1 / 3
  const b12 = 2 / 3
  if (prevAct === 0 && rawAct === 1 && actLocalProgress < b01 + ACT_BOUNDARY_HYSTERESIS) return 0
  if (prevAct === 1 && rawAct === 0 && actLocalProgress > b01 - ACT_BOUNDARY_HYSTERESIS) return 1
  if (prevAct === 1 && rawAct === 2 && actLocalProgress < b12 + ACT_BOUNDARY_HYSTERESIS) return 1
  if (prevAct === 2 && rawAct === 1 && actLocalProgress > b12 - ACT_BOUNDARY_HYSTERESIS) return 2
  return rawAct
}

export const gameActions = {
  startExperience(withAudio = false) {
    worldRef.cameraOverride = null
    worldRef.navMode = 'thread'
    worldRef.timelineProgress = 0
    worldRef.timelineTarget = 0
    worldRef.timelineVelocity = 0
    worldRef.scrollProgress = 0
    worldRef.scrollTarget = 0
    worldRef.scrollVelocity = 0
    worldRef.scrollNormalized = 0
    worldRef.lineHeadL = 0
    worldRef.lineHeadU = 0
    worldRef.flyFactor = 0
    worldRef.pitchAngle = 0
    worldRef.sanctuaryFocusBlend = 0
    worldRef.freeFlightDwellNodeId = null
    worldRef.freeFlightDwellTime = 0
    worldRef.freeFlightDismissedNodeId = null
    worldRef.openExplorationUnlocked = true
    worldRef.navigationPhase = 'open-exploration'
    worldRef.startedAt = worldRef.time
    worldRef.introTransitionProgress = 0
    if (!uiState.started) {
      worldRef.shipPosition.set(...ENTRY_PORTAL.startPosition)
      worldRef.shipQuaternion.identity()
      worldRef.shipEuler.set(0, 0, 0, 'YXZ')
      worldRef.shipVelocity.set(0, 0, 0)
    }
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo(0, 0)
    }
    uiState = {
      ...uiState,
      started: true,
      uiHidden: false,
      audioEnabled: Boolean(withAudio),
      navMode: 'thread',
      openExplorationUnlocked: true,
      navigationPhase: 'open-exploration',
      activeChapterId: 'entry-portal',
      focusedNodeId: null,
      sanctuaryAct: 0,
      projectStage: 0,
      activeShot: null,
    }
    emit()
  },

  toggleUiHidden() {
    uiState = { ...uiState, uiHidden: !uiState.uiHidden }
    emit()
    return uiState.uiHidden
  },

  setUiHidden(hidden) {
    const next = Boolean(hidden)
    if (uiState.uiHidden === next) return uiState.uiHidden
    uiState = { ...uiState, uiHidden: next }
    emit()
    return uiState.uiHidden
  },

  unlockOpenExploration() {
    if (
      worldRef.openExplorationUnlocked &&
      worldRef.navigationPhase === 'open-exploration' &&
      uiState.openExplorationUnlocked &&
      uiState.navigationPhase === 'open-exploration'
    ) {
      return
    }
    worldRef.openExplorationUnlocked = true
    worldRef.navigationPhase = 'open-exploration'
    uiState = {
      ...uiState,
      openExplorationUnlocked: true,
      navigationPhase: 'open-exploration',
    }
    emit()
  },

  toggleAudio() {
    uiState = { ...uiState, audioEnabled: !uiState.audioEnabled }
    emit()
  },

  toggleCameraMode() {
    const next = uiState.cameraMode === 'third' ? 'first' : 'third'
    uiState = { ...uiState, cameraMode: next }
    emit()
  },

  setNavMode(mode) {
    if (worldRef.navMode === mode && uiState.navMode === mode) return
    worldRef.navMode = mode
    if (uiState.navMode !== mode) {
      uiState = { ...uiState, navMode: mode }
      emit()
    }
  },

  setNearestNode(nodeId) {
    if (uiState.nearestNodeId === nodeId) return
    uiState = { ...uiState, nearestNodeId: nodeId }
    emit()
  },

  setScrollTargetFromDom(normalizedT) {
    if (worldRef.cameraOverride || !uiState.started) return
    const t = THREE.MathUtils.clamp(Number.isFinite(normalizedT) ? normalizedT : 0, 0, 1)
    worldRef.timelineTarget = t
    worldRef.scrollTarget = evaluateScrollTimeline(t).threadProgress
  },

  scrollToProgress(normalizedT, { behavior = 'smooth' } = {}) {
    worldRef.cameraOverride = null
    worldRef.autopilotTargetId = null
    const t = THREE.MathUtils.clamp(Number.isFinite(normalizedT) ? normalizedT : 0, 0, 1)
    worldRef.timelineTarget = t
    worldRef.scrollTarget = evaluateScrollTimeline(t).threadProgress
    const maxScroll = getDocumentMaxScroll()
    if (maxScroll > 0 && typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: t * maxScroll, behavior })
    }
  },

  scrollToChapter(stopId, actIndex = 0, options) {
    const resolvedId = stopId === 'hub' ? 'entry-portal' : stopId
    const t =
      resolvedId === 'entry-portal'
        ? 0
        : getSanctuaryActTimelineCenter(resolvedId, clampAct(actIndex))
    gameActions.scrollToProgress(t, options)
    return t
  },

  nudgeThreadScroll(deltaTimeline) {
    worldRef.cameraOverride = null
    worldRef.autopilotTargetId = null
    if (worldRef.navMode !== 'thread') {
      // Snap timelineProgress & timelineTarget to current Sanctuary act or closest One Thread point (zero jump)
      const anchorT = uiState.focusedNodeId
        ? getSanctuaryActTimelineCenter(uiState.focusedNodeId, uiState.sanctuaryAct ?? 0)
        : threadProgressToTimeline(findNearestSplineProgress(worldRef.shipPosition, 120))
      worldRef.timelineProgress = anchorT
      worldRef.timelineTarget = anchorT
      worldRef.scrollNormalized = anchorT
      const anchorThread = evaluateScrollTimeline(anchorT).threadProgress
      worldRef.scrollProgress = anchorThread
      worldRef.scrollTarget = anchorThread
      gameActions.setNavMode('thread')
    }

    if (!worldRef.openExplorationUnlocked) {
      gameActions.unlockOpenExploration()
    }

    const nextT = THREE.MathUtils.clamp(worldRef.timelineTarget + deltaTimeline, 0, 1)
    gameActions.scrollToProgress(nextT, { behavior: 'auto' })
  },

  syncTimelineState(timelineProgress) {
    const t = THREE.MathUtils.clamp(Number.isFinite(timelineProgress) ? timelineProgress : 0, 0, 1)
    const sample = evaluateScrollTimeline(t)
    const activeChapterId = resolveActiveChapterId(t)

    worldRef.scrollNormalized = t
    worldRef.scrollProgress = sample.threadProgress
    worldRef.scrollTarget = evaluateScrollTimeline(worldRef.timelineTarget).threadProgress

    if (sample.mode === 'sanctuary' && sample.sanctuaryId) {
      const sanctuaryId = sample.sanctuaryId
      const targetNode = NODE_BY_ID[sanctuaryId]
      const prevFocused = uiState.focusedNodeId
      const prevAct = uiState.sanctuaryAct ?? 0
      const resolvedAct =
        prevFocused === sanctuaryId
          ? resolveHystereticAct(prevAct, sample.sanctuaryAct, sample.actLocalProgress)
          : sample.sanctuaryAct

      const enteredSanctuary = prevFocused !== sanctuaryId
      const actStepDir = !enteredSanctuary && resolvedAct !== prevAct ? Math.sign(resolvedAct - prevAct) : 0

      gameActions.markNodeAwakened(sanctuaryId, 1)
      if (!worldRef.openExplorationUnlocked) {
        worldRef.openExplorationUnlocked = true
        worldRef.navigationPhase = 'open-exploration'
      }

      const nextProjectStage = targetNode && targetNode.kind === 'project' ? resolvedAct : 0
      if (
        uiState.focusedNodeId !== sanctuaryId ||
        uiState.sanctuaryAct !== resolvedAct ||
        uiState.projectStage !== nextProjectStage ||
        uiState.activeChapterId !== activeChapterId ||
        uiState.navigationPhase !== worldRef.navigationPhase ||
        uiState.openExplorationUnlocked !== worldRef.openExplorationUnlocked
      ) {
        uiState = {
          ...uiState,
          focusedNodeId: sanctuaryId,
          sanctuaryAct: resolvedAct,
          projectStage: nextProjectStage,
          activeChapterId,
          navigationPhase: worldRef.navigationPhase,
          openExplorationUnlocked: worldRef.openExplorationUnlocked,
        }
        emit()
      }

      return {
        mode: 'sanctuary',
        sanctuaryId,
        sanctuaryAct: resolvedAct,
        activeChapterId,
        enteredSanctuary,
        exitedSanctuary: false,
        actStepDir,
      }
    }

    const exitedSanctuary = Boolean(uiState.focusedNodeId)
    if (
      exitedSanctuary ||
      uiState.sanctuaryAct !== 0 ||
      uiState.projectStage !== 0 ||
      uiState.activeChapterId !== activeChapterId
    ) {
      uiState = {
        ...uiState,
        focusedNodeId: null,
        sanctuaryAct: 0,
        projectStage: 0,
        activeChapterId,
      }
      emit()
    }

    return {
      mode: 'travel',
      sanctuaryId: null,
      sanctuaryAct: 0,
      activeChapterId,
      enteredSanctuary: false,
      exitedSanctuary,
      actStepDir: 0,
    }
  },

  jumpThreadToStop(stopId, initialAct = 0) {
    worldRef.cameraOverride = null
    const resolvedId = stopId === 'hub' ? 'entry-portal' : stopId
    const targetSpline = TOUR_SPLINE.stopProgressMap[resolvedId]
    if (typeof targetSpline === 'number') {
      if (!worldRef.openExplorationUnlocked) {
        worldRef.openExplorationUnlocked = true
        worldRef.navigationPhase = 'open-exploration'
      }
      if (uiState.focusedNodeId && uiState.focusedNodeId !== resolvedId) {
        uiState = { ...uiState, focusedNodeId: null, sanctuaryAct: 0, projectStage: 0, activeShot: null }
      }
      worldRef.autopilotTargetId = null
      worldRef.freeFlightDismissedNodeId = null
      if (worldRef.navMode !== 'thread') {
        const anchorT = uiState.focusedNodeId
          ? getSanctuaryActTimelineCenter(uiState.focusedNodeId, uiState.sanctuaryAct ?? 0)
          : threadProgressToTimeline(findNearestSplineProgress(worldRef.shipPosition, 96))
        worldRef.timelineProgress = anchorT
        worldRef.scrollNormalized = anchorT
        worldRef.scrollProgress = evaluateScrollTimeline(anchorT).threadProgress
      }
      worldRef.navMode = 'thread'
      gameActions.scrollToChapter(resolvedId, initialAct)
      uiState = {
        ...uiState,
        navMode: 'thread',
        navigationPhase: worldRef.navigationPhase,
        openExplorationUnlocked: worldRef.openExplorationUnlocked,
        activeShot: null,
      }
      emit()
    } else if (resolvedId && resolvedId !== 'entry-portal') {
      gameActions.engageAutopilot(resolvedId)
    }
  },

  setSanctuaryAct(actIndex) {
    const clamped = clampAct(actIndex)
    const focusedNode = uiState.focusedNodeId ? NODE_BY_ID[uiState.focusedNodeId] : null
    const nextProjectStage = !focusedNode || focusedNode.kind === 'project' ? clamped : 0

    if (focusedNode) {
      const centerT = getSanctuaryActTimelineCenter(focusedNode.id, clamped)
      worldRef.timelineTarget = centerT
      if (worldRef.navMode === 'thread') {
        worldRef.timelineProgress = centerT
        worldRef.scrollNormalized = centerT
      }
      const threadT = evaluateScrollTimeline(centerT).threadProgress
      worldRef.scrollTarget = threadT
      if (worldRef.navMode === 'thread') {
        worldRef.scrollProgress = threadT
      }
      if (getDocumentMaxScroll() > 0) {
        gameActions.scrollToProgress(centerT, { behavior: 'smooth' })
      }
    }

    if (uiState.sanctuaryAct === clamped && uiState.projectStage === nextProjectStage) return
    uiState = {
      ...uiState,
      sanctuaryAct: clamped,
      projectStage: nextProjectStage,
    }
    emit()
  },

  stepSanctuaryAct(deltaStep) {
    const current = uiState.sanctuaryAct ?? 0
    const next = clampAct(current + deltaStep)
    if (next === current) return false
    gameActions.setSanctuaryAct(next)
    return true
  },

  setProjectStage(stageIndex) {
    gameActions.setSanctuaryAct(stageIndex)
  },

  stepProjectStage(deltaStep) {
    return gameActions.stepSanctuaryAct(deltaStep)
  },

  selectValenRoute(routeId) {
    if (!VALENHACK_GRAPH.routes.some((r) => r.id === routeId)) return
    uiState = { ...uiState, selectedRouteId: routeId }
    emit()
  },

  selectDataHelperMode(modeId) {
    if (!DATAHELPER_GRAPH.modes.some((m) => m.id === modeId)) return
    uiState = { ...uiState, selectedDataModeId: modeId }
    emit()
  },

  selectAyaCase(caseId) {
    if (!AYA_ARBITER.cases.some((c) => c.id === caseId)) return
    worldRef.selectedAyaCaseId = caseId
    if (uiState.selectedAyaCaseId === caseId) return
    uiState = { ...uiState, selectedAyaCaseId: caseId }
    emit()
  },

  selectRobotQuestion(index) {
    const maxIdx = Math.max(0, ROBOT_QA.length - 1)
    const clamped = Math.max(0, Math.min(maxIdx, index))
    worldRef.robotQuestionIdx = clamped
    worldRef.robotReactionTime = worldRef.time
    uiState = { ...uiState, robotQuestionIdx: clamped }
    emit()
  },

  triggerPulse(originVec) {
    if (originVec) worldRef.pulseOrigin.copy(originVec)
    else worldRef.pulseOrigin.copy(worldRef.shipPosition)
    worldRef.pulseActive = true
    worldRef.pulseRadius = 0.5
    worldRef.pulseStrength = 1.0
  },

  markNodeAwakened(nodeId, level = 1) {
    if (!(nodeId in worldRef.nodeAwakening)) return
    const prev = worldRef.nodeAwakening[nodeId] || 0
    const next = Math.max(prev, Math.min(1, level))
    worldRef.nodeAwakening[nodeId] = next
    if (nodeId === 'origins' && next >= 0.55 && worldRef.originsAwakenedAt === null) {
      worldRef.originsAwakenedAt = worldRef.time
    }
    if (next >= 0.55 && !uiState.awakenedIds.includes(nodeId)) {
      const nextAwakened = [...uiState.awakenedIds, nodeId]
      const suggested = computeSuggestedNext(nextAwakened)
      worldRef.suggestedNextNodeId = suggested
      uiState = {
        ...uiState,
        awakenedIds: nextAwakened,
        suggestedNextNodeId: suggested,
      }
      emit()
    }
  },

  focusNode(nodeId, initialAct = 0, options = {}) {
    if (!nodeId) {
      if (options?.reason === 'breakaway' && uiState.focusedNodeId) {
        worldRef.freeFlightDismissedNodeId = uiState.focusedNodeId
      }
      worldRef.freeFlightDwellNodeId = null
      worldRef.freeFlightDwellTime = 0
      uiState = { ...uiState, focusedNodeId: null, sanctuaryAct: 0, projectStage: 0 }
      emit()
      return
    }
    const targetNode = NODE_BY_ID[nodeId]
    if (!targetNode) return
    const clampedAct = clampAct(initialAct)
    gameActions.markNodeAwakened(nodeId, 1)
    if (nodeId !== 'origins' && !worldRef.openExplorationUnlocked) {
      worldRef.openExplorationUnlocked = true
      worldRef.navigationPhase = 'open-exploration'
      worldRef.oneThreadIgnition = Math.max(worldRef.oneThreadIgnition, 0.5)
    }
    worldRef.autopilotTargetId = null
    worldRef.freeFlightDwellNodeId = null
    worldRef.freeFlightDwellTime = 0
    worldRef.freeFlightDismissedNodeId = null

    const centerT = getSanctuaryActTimelineCenter(nodeId, clampedAct)
    worldRef.timelineProgress = centerT
    worldRef.timelineTarget = centerT
    worldRef.scrollNormalized = centerT
    const stopT = TOUR_SPLINE.stopProgressMap[nodeId]
    if (typeof stopT === 'number') {
      worldRef.scrollProgress = stopT
      worldRef.scrollTarget = stopT
    }
    if (getDocumentMaxScroll() > 0) {
      gameActions.scrollToProgress(centerT, { behavior: 'smooth' })
    }
    uiState = {
      ...uiState,
      focusedNodeId: nodeId,
      activeChapterId: nodeId,
      sanctuaryAct: clampedAct,
      navigationPhase: worldRef.navigationPhase,
      openExplorationUnlocked: worldRef.openExplorationUnlocked,
      projectStage: targetNode.kind === 'project' ? clampedAct : 0,
    }
    emit()
  },

  engageAutopilot(nodeId) {
    worldRef.cameraOverride = null
    worldRef.autopilotTargetId = nodeId
    worldRef.navMode = 'free'
    worldRef.freeFlightDismissedNodeId = null
    const stopT = TOUR_SPLINE.stopProgressMap[nodeId]
    if (typeof stopT === 'number') {
      worldRef.scrollTarget = stopT
    }
    const keepFocused = uiState.focusedNodeId === nodeId
    uiState = {
      ...uiState,
      focusedNodeId: keepFocused ? uiState.focusedNodeId : null,
      sanctuaryAct: keepFocused ? uiState.sanctuaryAct : 0,
      projectStage: keepFocused ? uiState.projectStage : 0,
      navMode: 'free',
      activeShot: null,
    }
    emit()
  },

  applyShotPreset(shotId) {
    const preset = SHOT_PRESETS[shotId]
    if (!preset) {
      worldRef.cameraOverride = null
      resetPointerReactivity(worldRef.pointer, { suppressed: false })
      uiState = { ...uiState, activeShot: null }
      emit()
      return false
    }
    for (const n of NODES) {
      worldRef.nodeAwakening[n.id] = preset.awakened[n.id] ?? 0
    }
    worldRef.shipPosition.set(...preset.shipPos)
    const lookMat = new THREE.Matrix4().lookAt(
      worldRef.shipPosition,
      new THREE.Vector3(...preset.shipLookAt),
      new THREE.Vector3(0, 1, 0)
    )
    worldRef.shipQuaternion.setFromRotationMatrix(lookMat)
    worldRef.shipEuler.setFromQuaternion(worldRef.shipQuaternion, 'YXZ')
    worldRef.shipVelocity.set(0, 0, 0)
    worldRef.shipSpeed = preset.pulseActive ? 14 : 6
    worldRef.boosting = false
    worldRef.autopilotTargetId = null
    worldRef.motionIntensity = preset.motionIntensity ?? 0.32

    const isOpen = preset.openExplorationUnlocked ?? preset.navigationPhase === 'open-exploration'
    const phase = preset.navigationPhase || (isOpen ? 'open-exploration' : 'entry-corridor')
    const crossing = preset.portalCrossingProgress ?? (isOpen ? 1 : 0)
    const aperture = preset.portalAperture ?? (isOpen ? 1 : 0)

    worldRef.navigationPhase = phase
    worldRef.openExplorationUnlocked = Boolean(isOpen)
    worldRef.portalCrossingProgress = crossing
    worldRef.portalIrisProgress = aperture > 0 ? Math.min(1, aperture * 2.2) : 0
    worldRef.portalAperture = aperture
    worldRef.portalApertureWorldRadius =
      aperture >= 0.99
        ? 900
        : aperture <= 0.001
          ? 0
          : THREE.MathUtils.lerp(0.5, 12.2, Math.min(1, aperture / 0.38))
    worldRef.portalBeamOpenness = 0
    worldRef.portalWingStreamIntensity = 0
    worldRef.portalExitWake = 0
    worldRef.oneThreadIgnition = isOpen ? 1 : 0
    worldRef.introTransitionProgress = 1
    worldRef.startedAt = worldRef.time - 4
    worldRef.originsAwakenedAt = isOpen ? worldRef.time - 4 : null

    if (preset.pulseActive) {
      worldRef.pulseActive = true
      worldRef.pulseOrigin.copy(worldRef.shipPosition)
      worldRef.pulseRadius = preset.pulseRadius ?? 16
      worldRef.pulseStrength = 0.85
    } else {
      worldRef.pulseActive = false
      worldRef.pulseRadius = 0
      worldRef.pulseStrength = 0
    }

    worldRef.flyFactor = 0
    worldRef.pitchAngle = 0
    worldRef.cameraOverride = {
      position: new THREE.Vector3(...preset.cameraPos),
      target: new THREE.Vector3(...preset.cameraTarget),
      fov: preset.fov,
    }
    resetPointerReactivity(worldRef.pointer, { suppressed: true })
    worldRef.sanctuaryFocusBlend = preset.focusedNodeId ? 1 : 0

    const awakenedIds = Object.entries(worldRef.nodeAwakening)
      .filter(([, v]) => v >= 0.55)
      .map(([k]) => k)
    const suggested = computeSuggestedNext(awakenedIds)
    worldRef.suggestedNextNodeId = suggested

    const resolvedAct = clampAct(preset.sanctuaryAct ?? preset.projectStage ?? 0)
    const focusedPresetNode = preset.focusedNodeId ? NODE_BY_ID[preset.focusedNodeId] : null

    uiState = {
      ...uiState,
      started: true,
      cameraMode: preset.cameraMode || 'third',
      navigationPhase: phase,
      openExplorationUnlocked: Boolean(isOpen),
      hasCrossedPortal: crossing >= 0.5,
      portalEverCrossed: Boolean(isOpen || crossing >= 0.5),
      activeChapterId: preset.focusedNodeId || (isOpen ? 'origins' : 'entry-portal'),
      focusedNodeId: preset.focusedNodeId || null,
      sanctuaryAct: preset.focusedNodeId ? resolvedAct : 0,
      projectStage:
        focusedPresetNode && focusedPresetNode.kind === 'project'
          ? resolvedAct
          : (preset.projectStage ?? 0),
      selectedRouteId: preset.selectedRouteId || VALENHACK_GRAPH.routes[0].id,
      awakenedIds,
      suggestedNextNodeId: suggested,
      activeShot: shotId,
    }
    emit()
    return true
  },
}
