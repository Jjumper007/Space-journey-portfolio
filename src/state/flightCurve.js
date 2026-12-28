// Continuous arc-length parameterized flight curve (Ev pattern) with parallel-transport
// world-up-stabilized orthonormal frames, curvature sampling, nearest-point projection,
// and chase-camera framing along One Thread across the Entry Corridor and Sanctuary Fan.

import * as THREE from 'three'
import { buildMainFlightWaypoints } from '../paint/sanctuaryFanMath.js'

const WORLD_UP = Object.freeze(new THREE.Vector3(0, 1, 0))

function clamp(value, min, max) {
  if (!Number.isFinite(value)) return min
  return value < min ? min : value > max ? max : value
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

function toVec3(pt) {
  if (pt instanceof THREE.Vector3) return pt.clone()
  return new THREE.Vector3(pt[0] ?? 0, pt[1] ?? 0, pt[2] ?? 0)
}

function makeChase() {
  return {
    pos: new THREE.Vector3(),
    look: new THREE.Vector3(),
    up: new THREE.Vector3(0, 1, 0),
    rider: new THREE.Vector3(),
    lookTo: null,
  }
}

/**
 * Builds an arc-length parameterized continuous flight curve with precomputed
 * world-up-stabilized parallel-transport frames `{ pos, T, U, S }`.
 */
export function createFlightCurve(
  waypoints,
  { samples = 5000, stopWaypointIndices = {} } = {}
) {
  const pts = waypoints.map(toVec3)
  const sampleCount = Math.max(64, Math.round(samples))
  const frameCount = sampleCount + 1

  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5)
  curve.arcLengthDivisions = 10000
  curve.updateArcLengths()
  const totalLength = curve.getLength()

  // Flat Float64Arrays for compact, allocation-free, high-precision frame lookups
  const posBuf = new Float64Array(frameCount * 3)
  const tanBuf = new Float64Array(frameCount * 3)
  const upBuf = new Float64Array(frameCount * 3)
  const sideBuf = new Float64Array(frameCount * 3)

  const pTmp = new THREE.Vector3()
  const tTmp = new THREE.Vector3()
  const uTmp = new THREE.Vector3()
  const sTmp = new THREE.Vector3()
  const uPrev = new THREE.Vector3(0, 1, 0)
  const horizUp = new THREE.Vector3()
  const horizUpDir = new THREE.Vector3()

  for (let i = 0; i < frameCount; i++) {
    const u = i / sampleCount
    curve.getPointAt(u, pTmp)
    curve.getTangentAt(u, tTmp).normalize()

    // Projected world up orthogonal to T
    const upDotT = WORLD_UP.dot(tTmp)
    horizUp.copy(WORLD_UP).addScaledVector(tTmp, -upDotT)
    const hLen = horizUp.length()

    if (i === 0) {
      if (hLen > 1e-6) {
        uTmp.copy(horizUp).divideScalar(hLen)
      } else {
        uTmp.set(0, 1, 0)
      }
    } else {
      // Parallel transport previous up orthogonalized against T_i
      uTmp.copy(uPrev).addScaledVector(tTmp, -uPrev.dot(tTmp))
      if (uTmp.lengthSq() > 1e-10) {
        uTmp.normalize()
      } else if (hLen > 1e-6) {
        uTmp.copy(horizUp).divideScalar(hLen)
      } else {
        uTmp.set(0, 1, 0)
      }

      // Gently stabilize toward projected world up without horizon flips
      const stabilizeWeight = 0.045 * smoothstep(0.12, 0.55, hLen)
      if (hLen > 1e-6 && stabilizeWeight > 0) {
        horizUpDir.copy(horizUp).divideScalar(hLen)
        uTmp.lerp(horizUpDir, stabilizeWeight)
      }
    }

    // Re-orthonormalize U against T and compute right-hand side S = T x U
    uTmp.addScaledVector(tTmp, -uTmp.dot(tTmp)).normalize()
    sTmp.crossVectors(tTmp, uTmp).normalize()
    uPrev.copy(uTmp)

    const off = i * 3
    posBuf[off] = pTmp.x
    posBuf[off + 1] = pTmp.y
    posBuf[off + 2] = pTmp.z

    tanBuf[off] = tTmp.x
    tanBuf[off + 1] = tTmp.y
    tanBuf[off + 2] = tTmp.z

    upBuf[off] = uTmp.x
    upBuf[off + 1] = uTmp.y
    upBuf[off + 2] = uTmp.z

    sideBuf[off] = sTmp.x
    sideBuf[off + 1] = sTmp.y
    sideBuf[off + 2] = sTmp.z
  }

  // Monotonic local nearest-point search for each control waypoint's exact arc length
  const ctrlArcLengths = new Array(pts.length).fill(0)
  ctrlArcLengths[0] = 0
  ctrlArcLengths[pts.length - 1] = totalLength

  let searchStart = 0
  for (let k = 1; k < pts.length - 1; k++) {
    const target = pts[k]
    const tx = target.x
    const ty = target.y
    const tz = target.z

    let bestIdx = searchStart
    let bestDistSq = Infinity

    for (let i = searchStart; i <= sampleCount; i++) {
      const off = i * 3
      const dx = posBuf[off] - tx
      const dy = posBuf[off + 1] - ty
      const dz = posBuf[off + 2] - tz
      const dSq = dx * dx + dy * dy + dz * dz
      if (dSq < bestDistSq) {
        bestDistSq = dSq
        bestIdx = i
      } else if (bestDistSq < 1.0 && dSq > bestDistSq * 16 + 4.0) {
        // Past local basin around exact control point
        break
      }
    }

    // Refine sub-sample arc-length by projecting target onto adjacent sample segments
    let refinedIdx = bestIdx
    let refinedDistSq = bestDistSq
    for (const segStart of [bestIdx - 1, bestIdx]) {
      if (segStart < 0 || segStart >= sampleCount) continue
      const o0 = segStart * 3
      const o1 = (segStart + 1) * 3
      const ax = posBuf[o0]
      const ay = posBuf[o0 + 1]
      const az = posBuf[o0 + 2]
      const abx = posBuf[o1] - ax
      const aby = posBuf[o1 + 1] - ay
      const abz = posBuf[o1 + 2] - az
      const abLenSq = abx * abx + aby * aby + abz * abz
      if (abLenSq <= 1e-12) continue
      const frac = clamp(((tx - ax) * abx + (ty - ay) * aby + (tz - az) * abz) / abLenSq, 0, 1)
      const px = ax + abx * frac
      const py = ay + aby * frac
      const pz = az + abz * frac
      const dSq = (px - tx) * (px - tx) + (py - ty) * (py - ty) + (pz - tz) * (pz - tz)
      if (dSq < refinedDistSq) {
        refinedDistSq = dSq
        refinedIdx = segStart + frac
      }
    }

    const arcL = clamp((refinedIdx / sampleCount) * totalLength, ctrlArcLengths[k - 1], totalLength)
    ctrlArcLengths[k] = arcL
    searchStart = Math.max(searchStart, bestIdx)
  }

  const stopArcLengths = {}
  for (const [stopId, wpIdx] of Object.entries(stopWaypointIndices)) {
    const idx = clamp(Math.round(wpIdx), 0, ctrlArcLengths.length - 1)
    stopArcLengths[stopId] = ctrlArcLengths[idx]
  }
  stopArcLengths['entry-portal'] = 0
  stopArcLengths.hub = 0

  // Reusable scratch vectors for hot-loop queries (zero per-frame allocations)
  const _fwdA = new THREE.Vector3()
  const _fwdB = new THREE.Vector3()
  const _curvPlus = new THREE.Vector3()
  const _curvMinus = new THREE.Vector3()
  const _curvDT = new THREE.Vector3()
  const _curvFrame = {
    pos: new THREE.Vector3(),
    T: new THREE.Vector3(),
    U: new THREE.Vector3(),
    S: new THREE.Vector3(),
  }
  const _chaseFrame = {
    pos: new THREE.Vector3(),
    T: new THREE.Vector3(),
    U: new THREE.Vector3(),
    S: new THREE.Vector3(),
  }
  const _chaseFwd = new THREE.Vector3()
  const _chaseUp = new THREE.Vector3()
  const _chaseHoriz = new THREE.Vector3()
  const _chaseRider = new THREE.Vector3()
  const _baseDir = new THREE.Vector3()
  const _desiredLook = new THREE.Vector3()
  const _toLook = new THREE.Vector3()
  const _clampedDir = new THREE.Vector3()

  function atPoint(ctrlIdx) {
    const idx = clamp(Math.round(ctrlIdx), 0, ctrlArcLengths.length - 1)
    return ctrlArcLengths[idx]
  }

  function pointAt(L, out = new THREE.Vector3()) {
    const cL = clamp(L, 0, totalLength)
    const f = totalLength > 1e-9 ? (cL / totalLength) * sampleCount : 0
    const i0 = Math.min(sampleCount, Math.floor(f))
    const i1 = Math.min(sampleCount, i0 + 1)
    const a = f - i0
    const o0 = i0 * 3
    const o1 = i1 * 3
    return out.set(
      posBuf[o0] + (posBuf[o1] - posBuf[o0]) * a,
      posBuf[o0 + 1] + (posBuf[o1 + 1] - posBuf[o0 + 1]) * a,
      posBuf[o0 + 2] + (posBuf[o1 + 2] - posBuf[o0 + 2]) * a
    )
  }

  function frameAt(L, out) {
    const target = out || {
      pos: new THREE.Vector3(),
      T: new THREE.Vector3(),
      U: new THREE.Vector3(),
      S: new THREE.Vector3(),
    }
    const cL = clamp(L, 0, totalLength)
    const f = totalLength > 1e-9 ? (cL / totalLength) * sampleCount : 0
    const i0 = Math.min(sampleCount, Math.floor(f))
    const i1 = Math.min(sampleCount, i0 + 1)
    const a = f - i0
    const o0 = i0 * 3
    const o1 = i1 * 3

    target.pos.set(
      posBuf[o0] + (posBuf[o1] - posBuf[o0]) * a,
      posBuf[o0 + 1] + (posBuf[o1 + 1] - posBuf[o0 + 1]) * a,
      posBuf[o0 + 2] + (posBuf[o1 + 2] - posBuf[o0 + 2]) * a
    )
    target.T
      .set(
        tanBuf[o0] + (tanBuf[o1] - tanBuf[o0]) * a,
        tanBuf[o0 + 1] + (tanBuf[o1 + 1] - tanBuf[o0 + 1]) * a,
        tanBuf[o0 + 2] + (tanBuf[o1 + 2] - tanBuf[o0 + 2]) * a
      )
      .normalize()
    target.U.set(
      upBuf[o0] + (upBuf[o1] - upBuf[o0]) * a,
      upBuf[o0 + 1] + (upBuf[o1 + 1] - upBuf[o0 + 1]) * a,
      upBuf[o0 + 2] + (upBuf[o1 + 2] - upBuf[o0 + 2]) * a
    )
    target.U.addScaledVector(target.T, -target.U.dot(target.T)).normalize()
    target.S.crossVectors(target.T, target.U).normalize()
    return target
  }

  function smoothForward(L, span = 4.5, out = new THREE.Vector3()) {
    pointAt(L + span, _fwdA)
    pointAt(L - span * 0.6, _fwdB)
    out.subVectors(_fwdA, _fwdB)
    if (out.lengthSq() > 1e-10) {
      return out.normalize()
    }
    frameAt(L, _curvFrame)
    return out.copy(_curvFrame.T)
  }

  function curvatureAt(L, span = 5.0) {
    smoothForward(L + span, 4.5, _curvPlus)
    smoothForward(L - span, 4.5, _curvMinus)
    _curvDT.subVectors(_curvPlus, _curvMinus)
    frameAt(L, _curvFrame)
    return {
      lateral: _curvDT.dot(_curvFrame.S),
      vertical: _curvDT.dot(_curvFrame.U),
    }
  }

  function nearest(posVec) {
    const tx = posVec.x ?? posVec[0] ?? 0
    const ty = posVec.y ?? posVec[1] ?? 0
    const tz = posVec.z ?? posVec[2] ?? 0

    // Coarse scan + fine refinement + local segment projection
    const step = Math.max(1, Math.floor(sampleCount / 625))
    let bestIdx = 0
    let bestDistSq = Infinity

    for (let i = 0; i <= sampleCount; i += step) {
      const off = i * 3
      const dx = posBuf[off] - tx
      const dy = posBuf[off + 1] - ty
      const dz = posBuf[off + 2] - tz
      const dSq = dx * dx + dy * dy + dz * dz
      if (dSq < bestDistSq) {
        bestDistSq = dSq
        bestIdx = i
      }
    }

    const lo = Math.max(0, bestIdx - step * 2)
    const hi = Math.min(sampleCount, bestIdx + step * 2)
    for (let i = lo; i <= hi; i++) {
      const off = i * 3
      const dx = posBuf[off] - tx
      const dy = posBuf[off + 1] - ty
      const dz = posBuf[off + 2] - tz
      const dSq = dx * dx + dy * dy + dz * dz
      if (dSq < bestDistSq) {
        bestDistSq = dSq
        bestIdx = i
      }
    }

    let refinedIdx = bestIdx
    let refinedDistSq = bestDistSq
    for (const segStart of [bestIdx - 1, bestIdx]) {
      if (segStart < 0 || segStart >= sampleCount) continue
      const o0 = segStart * 3
      const o1 = (segStart + 1) * 3
      const ax = posBuf[o0]
      const ay = posBuf[o0 + 1]
      const az = posBuf[o0 + 2]
      const abx = posBuf[o1] - ax
      const aby = posBuf[o1 + 1] - ay
      const abz = posBuf[o1 + 2] - az
      const abLenSq = abx * abx + aby * aby + abz * abz
      if (abLenSq <= 1e-12) continue
      const frac = clamp(((tx - ax) * abx + (ty - ay) * aby + (tz - az) * abz) / abLenSq, 0, 1)
      const px = ax + abx * frac
      const py = ay + aby * frac
      const pz = az + abz * frac
      const dSq = (px - tx) * (px - tx) + (py - ty) * (py - ty) + (pz - tz) * (pz - tz)
      if (dSq < refinedDistSq) {
        refinedDistSq = dSq
        refinedIdx = segStart + frac
      }
    }

    const u = clamp(refinedIdx / sampleCount, 0, 1)
    return {
      L: u * totalLength,
      u,
      distSq: refinedDistSq,
    }
  }

  function chase(L, opts = {}, out = makeChase(), riderOverride = null) {
    frameAt(L, _chaseFrame)
    smoothForward(L, 4.5, _chaseFwd)

    const hover = opts.hover ?? 0.6
    _chaseRider.copy(_chaseFrame.pos).addScaledVector(_chaseFrame.U, hover)
    out.rider.copy(_chaseRider)

    const anchor = riderOverride || _chaseRider
    _chaseUp.copy(_chaseFrame.U)

    const flat = clamp(opts.flat ?? 0, 0, 1)
    if (flat > 0) {
      _chaseHoriz.set(_chaseFwd.x, 0, _chaseFwd.z)
      if (_chaseHoriz.lengthSq() > 1e-8) {
        _chaseHoriz.normalize()
        _chaseFwd.lerp(_chaseHoriz, flat).normalize()
      }
      _chaseUp.lerp(WORLD_UP, flat).normalize()
    }

    const back = opts.back ?? 10.5
    const lift = opts.lift ?? 2.8
    const side = opts.side ?? 0
    const ahead = opts.ahead ?? 14.0
    const lookLift = opts.lookLift ?? 0.45

    out.pos
      .copy(anchor)
      .addScaledVector(_chaseFwd, -back)
      .addScaledVector(_chaseUp, lift)
      .addScaledVector(_chaseFrame.S, side)

    out.look
      .copy(anchor)
      .addScaledVector(_chaseFwd, ahead)
      .addScaledVector(_chaseUp, lookLift)

    const lw = clamp(opts.lw ?? 0, 0, 1)
    if (lw > 0 && out.lookTo) {
      _baseDir.subVectors(anchor, out.pos)
      if (_baseDir.lengthSq() > 1e-8) {
        _baseDir.normalize()
        _desiredLook.lerpVectors(out.look, out.lookTo, lw)
        _toLook.subVectors(_desiredLook, out.pos)
        const lookDist = _toLook.length()
        if (lookDist > 1e-6) {
          _toLook.divideScalar(lookDist)
          const dot = clamp(_baseDir.dot(_toLook), -1, 1)
          const angle = Math.acos(dot)
          const keep = Math.max(0, opts.keep ?? 0.35)
          if (angle > keep && angle > 1e-6 && angle < Math.PI - 1e-5) {
            const sinA = Math.sin(angle)
            const w0 = Math.sin(angle - keep) / sinA
            const w1 = Math.sin(keep) / sinA
            _clampedDir
              .set(
                _baseDir.x * w0 + _toLook.x * w1,
                _baseDir.y * w0 + _toLook.y * w1,
                _baseDir.z * w0 + _toLook.z * w1
              )
              .normalize()
            out.look.copy(out.pos).addScaledVector(_clampedDir, lookDist)
          } else if (angle <= keep) {
            out.look.copy(_desiredLook)
          }
        }
      }
    }

    out.up.copy(_chaseUp)
    return out
  }

  return {
    curve,
    totalLength,
    stopArcLengths,
    ctrlArcLengths,
    samples: sampleCount,
    atPoint,
    pointAt,
    frameAt,
    smoothForward,
    curvatureAt,
    nearest,
    makeChase,
    chase,
  }
}

const mainWaypoints = buildMainFlightWaypoints()
export const MAIN_FLIGHT_CURVE = createFlightCurve(mainWaypoints.waypoints, {
  samples: 5000,
  stopWaypointIndices: mainWaypoints.stopWaypointIndices,
})
