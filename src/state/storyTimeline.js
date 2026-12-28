// Unified continuous story keyframe spline (Sv / Tv pattern) aligned 1:1 with TIMELINE_SEGMENTS.
// Blends Sanctuary 3-act asymmetric camera choreography (fly = 0) seamlessly with flightCurve
// chase poses (fly = 1) using NaN-safe centripetal splines and Fritsch-Carlson monotonic PCHIP for L.

import * as THREE from 'three'
import { ENTRY_PORTAL } from '../data/portfolioData.js'
import { computeSanctuaryActCameraPose } from '../paint/sanctuaryCameraChoreography.js'
import { MAIN_FLIGHT_CURVE } from './flightCurve.js'
import {
  TIMELINE_SEGMENTS,
  getSanctuaryActTimelineCenter,
} from './scrollTimelineMath.js'

const DEG2RAD = Math.PI / 180
const PROJECT_SANCTUARY_IDS = new Set(['aya', 'valenhack', 'datahelper'])

function clamp(value, min, max) {
  if (!Number.isFinite(value)) return min
  return value < min ? min : value > max ? max : value
}

function clamp01(value) {
  return clamp(value, 0, 1)
}

function lerp(a, b, t) {
  return a + (b - a) * t
}

function toVec3(v, fallback = [0, 0, 0]) {
  if (v instanceof THREE.Vector3) return v.clone()
  if (Array.isArray(v)) return new THREE.Vector3(v[0] ?? fallback[0], v[1] ?? fallback[1], v[2] ?? fallback[2])
  return new THREE.Vector3(fallback[0], fallback[1], fallback[2])
}

/**
 * Ensures every consecutive pair of control points has chord length >= minChord
 * so centripetal CatmullRomCurve3 parameterization never divides by zero (zero NaN).
 */
function ensureDistinctChord(points, fallbackDirs, minChord = 1e-3, nudgeDist = 0.005) {
  const out = points.map((p) => p.clone())
  const tmpDir = new THREE.Vector3()
  for (let i = 1; i < out.length; i++) {
    if (out[i].distanceTo(out[i - 1]) < minChord) {
      const dir = fallbackDirs && fallbackDirs[i] ? fallbackDirs[i] : null
      if (dir && dir.lengthSq() > 1e-8) {
        tmpDir.copy(dir).normalize()
      } else {
        tmpDir.set(0, 1, 0)
      }
      out[i].addScaledVector(tmpDir, nudgeDist)
    }
  }
  return out
}

/**
 * Uniform scalar Catmull-Rom spline evaluator for smooth scalar & up-vector channels.
 */
function sampleCatmullRomArray(values, idx, frac) {
  const n = values.length
  if (n === 0) return 0
  if (n === 1) return values[0]

  const i1 = clamp(idx, 0, n - 1)
  const i2 = Math.min(n - 1, i1 + 1)
  if (i1 === i2 || frac <= 0) return values[i1]
  if (frac >= 1) return values[i2]

  const i0 = Math.max(0, i1 - 1)
  const i3 = Math.min(n - 1, i2 + 1)

  const v0 = values[i0]
  const v1 = values[i1]
  const v2 = values[i2]
  const v3 = values[i3]

  const t = frac
  const t2 = t * t
  const t3 = t2 * t

  return (
    0.5 *
    (2 * v1 +
      (-v0 + v2) * t +
      (2 * v0 - 5 * v1 + 4 * v2 - v3) * t2 +
      (-v0 + 3 * v1 - 3 * v2 + v3) * t3)
  )
}

/**
 * Fritsch-Carlson monotonic cubic Hermite (PCHIP) interpolator on uniform keyframe indices.
 * Guarantees C1 continuity, zero overshoot, exact flat plateaus (d == 0 -> slope 0),
 * and strict monotonicity whenever the input sequence is non-decreasing.
 */
function createPchipEvaluator(values) {
  const n = values.length
  const y = Float64Array.from(values)
  const m = new Float64Array(n)

  if (n >= 2) {
    const d = new Float64Array(n - 1)
    for (let k = 0; k < n - 1; k++) {
      d[k] = y[k + 1] - y[k]
    }

    // Interior tangents via weighted harmonic mean (uniform h = 1 -> 2 * d0 * d1 / (d0 + d1))
    for (let k = 1; k < n - 1; k++) {
      const dPrev = d[k - 1]
      const dNext = d[k]
      if (dPrev === 0 || dNext === 0 || (dPrev > 0) !== (dNext > 0)) {
        m[k] = 0
      } else {
        m[k] = (2 * dPrev * dNext) / (dPrev + dNext)
      }
    }

    // Endpoint tangents bounded to preserve strict monotonicity (alpha <= 1, beta <= 2)
    m[0] = d[0]
    if (n > 2 && d[0] !== 0 && d[1] !== 0 && (d[0] > 0) !== (d[1] > 0)) {
      m[0] = 0
    }
    m[n - 1] = d[n - 2]
    if (n > 2 && d[n - 2] !== 0 && d[n - 3] !== 0 && (d[n - 2] > 0) !== (d[n - 3] > 0)) {
      m[n - 1] = 0
    }
  }

  return function evalPchip(idx, frac) {
    if (n === 0) return 0
    if (n === 1) return y[0]
    const i0 = clamp(idx, 0, n - 1)
    const i1 = Math.min(n - 1, i0 + 1)
    if (i0 === i1 || frac <= 0) return y[i0]
    if (frac >= 1) return y[i1]

    const t = frac
    const t2 = t * t
    const t3 = t2 * t

    const h00 = 2 * t3 - 3 * t2 + 1
    const h10 = t3 - 2 * t2 + t
    const h01 = -2 * t3 + 3 * t2
    const h11 = t3 - t2

    return h00 * y[i0] + h10 * m[i0] + h01 * y[i1] + h11 * m[i1]
  }
}

function createStoryState() {
  return {
    s: 0,
    normalizedT: 0,
    pos: new THREE.Vector3(),
    look: new THREE.Vector3(),
    focus: new THREE.Vector3(),
    up: new THREE.Vector3(0, 1, 0),
    fov: 48,
    roll: 0,
    fly: 0,
    par: 0.75,
    L: 0,
    back: 10.8,
    lift: 2.9,
    side: 0,
    ahead: 15.0,
    lookLift: 0.45,
    hover: 0.6,
    flat: 0.85,
    lw: 0,
    keep: 0.35,
    textZone: 'left',
  }
}

/**
 * Creates a continuous, NaN-safe story keyframe sampler from an ordered array of keyframes.
 */
export function createStorySampler(rawKeys, { flightCurve = null } = {}) {
  if (!Array.isArray(rawKeys) || rawKeys.length < 2) {
    throw new Error('createStorySampler requires at least 2 keyframes')
  }

  // Normalize keyframe objects and guarantee strictly increasing normalizedT
  const keys = rawKeys.map((k, idx) => {
    const pos = toVec3(k.pos, [0, 0, 0])
    const look = toVec3(k.look, [0, 0, -1])
    const focus = k.focus ? toVec3(k.focus) : look.clone()
    const up = toVec3(k.up, [0, 1, 0]).normalize()
    const normalizedT = clamp01(k.normalizedT ?? idx / (rawKeys.length - 1))

    return Object.freeze({
      normalizedT,
      pos,
      look,
      focus,
      up,
      fov: Number.isFinite(k.fov) ? k.fov : 48,
      roll: Number.isFinite(k.roll) ? k.roll : 0,
      fly: clamp01(k.fly ?? 0),
      par: clamp(k.par ?? 0.65, 0, 1),
      L: Number.isFinite(k.L) ? Math.max(0, k.L) : 0,
      back: Number.isFinite(k.back) ? k.back : 10.8,
      lift: Number.isFinite(k.lift) ? k.lift : 2.9,
      side: Number.isFinite(k.side) ? k.side : 0,
      ahead: Number.isFinite(k.ahead) ? k.ahead : 15.0,
      lookLift: Number.isFinite(k.lookLift) ? k.lookLift : 0.45,
      hover: Number.isFinite(k.hover) ? k.hover : 0.6,
      flat: clamp01(k.flat ?? 0.85),
      lw: clamp01(k.lw ?? 0),
      keep: Number.isFinite(k.keep) ? k.keep : 0.35,
      textZone: k.textZone === 'right' ? 'right' : 'left',
      sanctuaryId: k.sanctuaryId ?? null,
      actIndex: k.actIndex ?? null,
    })
  })

  for (let i = 1; i < keys.length; i++) {
    if (!(keys[i].normalizedT > keys[i - 1].normalizedT)) {
      throw new Error(
        `createStorySampler keyframes must have strictly increasing normalizedT at index ${i} (${keys[i - 1].normalizedT} -> ${keys[i].normalizedT})`
      )
    }
  }

  const count = keys.length
  const maxIdx = count - 1
  const normalizedTs = Float64Array.from(keys.map((k) => k.normalizedT))

  // View directions for safe chord nudging if any consecutive points coincide
  const viewDirs = keys.map((k) => {
    const d = new THREE.Vector3().subVectors(k.pos, k.look)
    return d.lengthSq() > 1e-8 ? d.normalize() : new THREE.Vector3(0, 0, 1)
  })

  const safePosPts = ensureDistinctChord(
    keys.map((k) => k.pos),
    viewDirs
  )
  const safeLookPts = ensureDistinctChord(
    keys.map((k) => k.look),
    viewDirs
  )
  const safeFocusPts = ensureDistinctChord(
    keys.map((k) => k.focus),
    viewDirs
  )

  const posCurve = new THREE.CatmullRomCurve3(safePosPts, false, 'centripetal', 0.5)
  const lookCurve = new THREE.CatmullRomCurve3(safeLookPts, false, 'centripetal', 0.5)
  const focusCurve = new THREE.CatmullRomCurve3(safeFocusPts, false, 'centripetal', 0.5)

  // Componentwise up arrays (never centripetal CatmullRomCurve3 on constant [0, 1, 0])
  const upX = Float64Array.from(keys.map((k) => k.up.x))
  const upY = Float64Array.from(keys.map((k) => k.up.y))
  const upZ = Float64Array.from(keys.map((k) => k.up.z))

  // Monotonic PCHIP for L (strictly non-decreasing, exact flat Sanctuary plateaus) & bounded channels
  const evalL = createPchipEvaluator(keys.map((k) => k.L))
  const evalFly = createPchipEvaluator(keys.map((k) => k.fly))
  const evalPar = createPchipEvaluator(keys.map((k) => k.par))
  const evalFlat = createPchipEvaluator(keys.map((k) => k.flat))
  const evalLw = createPchipEvaluator(keys.map((k) => k.lw))

  // Smooth Catmull-Rom arrays for unconstrained camera scalar channels
  const fovArr = Float64Array.from(keys.map((k) => k.fov))
  const rollArr = Float64Array.from(keys.map((k) => k.roll))
  const backArr = Float64Array.from(keys.map((k) => k.back))
  const liftArr = Float64Array.from(keys.map((k) => k.lift))
  const sideArr = Float64Array.from(keys.map((k) => k.side))
  const aheadArr = Float64Array.from(keys.map((k) => k.ahead))
  const lookLiftArr = Float64Array.from(keys.map((k) => k.lookLift))
  const hoverArr = Float64Array.from(keys.map((k) => k.hover))
  const keepArr = Float64Array.from(keys.map((k) => k.keep))

  function tToKeyframeIndex(normalizedT) {
    const t = clamp01(normalizedT)
    if (t <= normalizedTs[0]) return 0
    if (t >= normalizedTs[maxIdx]) return maxIdx

    let lo = 0
    let hi = maxIdx
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1
      if (normalizedTs[mid] <= t) {
        lo = mid
      } else {
        hi = mid
      }
    }

    const span = normalizedTs[hi] - normalizedTs[lo]
    if (span <= 1e-12) return lo
    return lo + clamp01((t - normalizedTs[lo]) / span)
  }

  function sample(s, outState = createStoryState()) {
    const cs = clamp(s, 0, maxIdx)
    const idx = Math.min(maxIdx, Math.floor(cs))
    const frac = idx >= maxIdx ? 0 : cs - idx
    const uCurve = maxIdx > 0 ? cs / maxIdx : 0

    posCurve.getPoint(uCurve, outState.pos)
    lookCurve.getPoint(uCurve, outState.look)
    focusCurve.getPoint(uCurve, outState.focus)

    outState.up.set(
      sampleCatmullRomArray(upX, idx, frac),
      sampleCatmullRomArray(upY, idx, frac),
      sampleCatmullRomArray(upZ, idx, frac)
    )
    if (outState.up.lengthSq() > 1e-8) {
      outState.up.normalize()
    } else {
      outState.up.set(0, 1, 0)
    }

    outState.s = cs
    outState.normalizedT =
      idx >= maxIdx
        ? normalizedTs[maxIdx]
        : lerp(normalizedTs[idx], normalizedTs[idx + 1], frac)
    outState.L = evalL(idx, frac)
    outState.fly = clamp01(evalFly(idx, frac))
    outState.par = clamp01(evalPar(idx, frac))
    outState.flat = clamp01(evalFlat(idx, frac))
    outState.lw = clamp01(evalLw(idx, frac))

    outState.fov = sampleCatmullRomArray(fovArr, idx, frac)
    outState.roll = sampleCatmullRomArray(rollArr, idx, frac)
    outState.back = sampleCatmullRomArray(backArr, idx, frac)
    outState.lift = sampleCatmullRomArray(liftArr, idx, frac)
    outState.side = sampleCatmullRomArray(sideArr, idx, frac)
    outState.ahead = sampleCatmullRomArray(aheadArr, idx, frac)
    outState.lookLift = sampleCatmullRomArray(lookLiftArr, idx, frac)
    outState.hover = sampleCatmullRomArray(hoverArr, idx, frac)
    outState.keep = Math.max(0.05, sampleCatmullRomArray(keepArr, idx, frac))

    const nearestKey = keys[Math.min(maxIdx, Math.round(cs))]
    outState.textZone = nearestKey.textZone

    return outState
  }

  function sampleAtNormalized(normalizedT, outState = createStoryState()) {
    const t = clamp01(normalizedT)
    const s = tToKeyframeIndex(t)
    sample(s, outState)
    outState.normalizedT = t
    return outState
  }

  function getChapterScrollProgress(id, actIndex = 0) {
    if (id === 'entry-portal' || id === 'hub') return 0
    return getSanctuaryActTimelineCenter(id, actIndex)
  }

  return {
    keys: Object.freeze(keys),
    count,
    flightCurve,
    createState: createStoryState,
    tToKeyframeIndex,
    sample,
    sampleAtNormalized,
    getChapterScrollProgress,
  }
}

function resolveSanctuaryRollRad(sanctuaryId, actIndex) {
  if (PROJECT_SANCTUARY_IDS.has(sanctuaryId)) return 0
  if (sanctuaryId === 'python-ai' && actIndex === 2) return 0
  if (actIndex === 1) return 0.6 * DEG2RAD
  if (actIndex === 2) return -0.6 * DEG2RAD
  return 0
}

function resolveSanctuaryParallax(sanctuaryId, actIndex) {
  const isTightCloseUp =
    (sanctuaryId === 'python-ai' && actIndex === 2) ||
    (sanctuaryId === 'aya' && (actIndex === 1 || actIndex === 2)) ||
    (sanctuaryId === 'valenhack' && actIndex === 1) ||
    (sanctuaryId === 'datahelper' && actIndex === 1)
  return isTightCloseUp ? 0.35 : 0.65
}

/**
 * Builds the canonical portfolio story spline aligned 1:1 with TIMELINE_SEGMENTS
 * and MAIN_FLIGHT_CURVE.
 */
export function buildPortfolioStory(flightCurve = MAIN_FLIGHT_CURVE) {
  const keys = []
  const chaseTmp = flightCurve.makeChase()
  const L_portal = flightCurve.atPoint(2)
  const L_origins = flightCurve.stopArcLengths.origins
  let travelLegCounter = 0

  for (let segIdx = 0; segIdx < TIMELINE_SEGMENTS.length; segIdx++) {
    const seg = TIMELINE_SEGMENTS[segIdx]

    if (seg.mode === 'travel' && seg.segmentId === 'entry-corridor') {
      // Threshold intro keyframe at t = 0
      keys.push({
        normalizedT: 0,
        pos: [...ENTRY_PORTAL.introCameraPos],
        look: [...ENTRY_PORTAL.introCameraTarget],
        up: [0, 1, 0],
        fov: 48,
        roll: 0,
        fly: 0,
        par: 0.75,
        L: 0,
        back: 11.5,
        lift: 3.0,
        side: 0,
        ahead: 18.0,
        lookLift: 0.45,
        hover: 0.5,
        flat: 0.92,
        textZone: 'left',
      })

      // Early Entry Corridor chase engage
      const L1 = L_portal * 0.25
      const opts1 = {
        back: 10.8,
        lift: 2.8,
        side: 0,
        ahead: 18.0,
        lookLift: 0.45,
        hover: 0.5,
        flat: 0.95,
      }
      flightCurve.chase(L1, opts1, chaseTmp)
      keys.push({
        normalizedT: lerp(seg.start, seg.end, 0.14),
        pos: chaseTmp.pos.clone(),
        look: chaseTmp.look.clone(),
        up: chaseTmp.up.clone(),
        fov: 49,
        roll: 0,
        fly: 1,
        par: 0.7,
        L: L1,
        ...opts1,
        textZone: 'left',
      })

      // Entry Portal crossing (near z = 0)
      const opts2 = {
        back: 9.8,
        lift: 2.5,
        side: 0,
        ahead: 18.0,
        lookLift: 0.45,
        hover: 0.5,
        flat: 0.92,
      }
      flightCurve.chase(L_portal, opts2, chaseTmp)
      keys.push({
        normalizedT: lerp(seg.start, seg.end, 0.56),
        pos: chaseTmp.pos.clone(),
        look: chaseTmp.look.clone(),
        up: chaseTmp.up.clone(),
        fov: 52,
        roll: 0,
        fly: 1,
        par: 0.65,
        L: L_portal,
        ...opts2,
        textZone: 'left',
      })

      // Origins approach transition into Origins Act 0
      const L3 = lerp(L_portal, L_origins, 0.78)
      const opts3 = {
        back: 10.2,
        lift: 2.7,
        side: 0,
        ahead: 16.0,
        lookLift: 0.4,
        hover: 0.55,
        flat: 0.88,
      }
      flightCurve.chase(L3, opts3, chaseTmp)
      keys.push({
        normalizedT: lerp(seg.start, seg.end, 0.88),
        pos: chaseTmp.pos.clone(),
        look: chaseTmp.look.clone(),
        up: chaseTmp.up.clone(),
        fov: 48,
        roll: 0,
        fly: 0.75,
        par: 0.65,
        L: L3,
        ...opts3,
        textZone: 'left',
      })
      continue
    }

    if (seg.mode === 'travel') {
      const LFrom = flightCurve.stopArcLengths[seg.fromAnchorId] ?? 0
      const LTo = flightCurve.stopArcLengths[seg.toAnchorId] ?? flightCurve.totalLength
      const sideSign = travelLegCounter % 2 === 0 ? 1 : -1
      travelLegCounter++

      const legStops = [
        { u: 0.16, fly: 0.88, side: 0.8 * sideSign, fov: 51.5, rollDeg: 0.6 * sideSign },
        { u: 0.5, fly: 1.0, side: 1.6 * sideSign, fov: 53.0, rollDeg: 1.2 * sideSign },
        { u: 0.84, fly: 0.88, side: 0.8 * sideSign, fov: 51.5, rollDeg: 0.6 * sideSign },
      ]

      for (const ls of legStops) {
        const L = lerp(LFrom, LTo, ls.u)
        const chaseOpts = {
          back: 10.8,
          lift: 2.9,
          side: ls.side,
          ahead: 15.0,
          lookLift: 0.45,
          hover: 0.6,
          flat: 0.85,
        }
        flightCurve.chase(L, chaseOpts, chaseTmp)
        keys.push({
          normalizedT: lerp(seg.start, seg.end, ls.u),
          pos: chaseTmp.pos.clone(),
          look: chaseTmp.look.clone(),
          up: chaseTmp.up.clone(),
          fov: ls.fov,
          roll: ls.rollDeg * DEG2RAD,
          fly: ls.fly,
          par: 0.6,
          L,
          ...chaseOpts,
          textZone: 'left',
        })
      }
      continue
    }

    if (seg.mode === 'sanctuary' && seg.sanctuaryId) {
      const sanctuaryId = seg.sanctuaryId
      const stopL = flightCurve.stopArcLengths[sanctuaryId] ?? 0
      let lastPose = null

      for (let act = 0; act < 3; act++) {
        const pose = computeSanctuaryActCameraPose(sanctuaryId, act, 0)
        lastPose = pose
        keys.push({
          normalizedT: getSanctuaryActTimelineCenter(sanctuaryId, act),
          pos: pose.position.clone(),
          look: pose.target.clone(),
          up: [0, 1, 0],
          fov: pose.fov,
          roll: resolveSanctuaryRollRad(sanctuaryId, act),
          fly: 0,
          par: resolveSanctuaryParallax(sanctuaryId, act),
          L: stopL,
          back: 10.8,
          lift: 2.9,
          side: 0,
          ahead: 15.0,
          lookLift: 0.45,
          hover: 0.6,
          flat: 0.85,
          textZone: pose.textZone,
          sanctuaryId,
          actIndex: act,
        })
      }

      // Final Sanctuary (datahelper) terminal hold keyframe at t = 1.0 with safe micro-drift
      if (segIdx === TIMELINE_SEGMENTS.length - 1 && lastPose) {
        const viewBack = new THREE.Vector3()
          .subVectors(lastPose.position, lastPose.target)
          .normalize()
        const endPos = lastPose.position.clone().addScaledVector(viewBack, 0.18)
        const endLook = lastPose.target.clone().add(new THREE.Vector3(0, 0.06, 0))
        keys.push({
          normalizedT: 1.0,
          pos: endPos,
          look: endLook,
          up: [0, 1, 0],
          fov: lastPose.fov + 0.6,
          roll: 0,
          fly: 0,
          par: 0.65,
          L: stopL,
          back: 10.8,
          lift: 2.9,
          side: 0,
          ahead: 15.0,
          lookLift: 0.45,
          hover: 0.6,
          flat: 0.85,
          textZone: lastPose.textZone,
          sanctuaryId,
          actIndex: 2,
        })
      }
    }
  }

  return createStorySampler(keys, { flightCurve })
}

export const PORTFOLIO_STORY = buildPortfolioStory(MAIN_FLIGHT_CURVE)
