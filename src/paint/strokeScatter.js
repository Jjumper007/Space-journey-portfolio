import * as THREE from 'three'
import { frontAt } from './paintStyleStore.js'
import { STROKE_BODY, STROKE_FACING, STROKE_MOTION } from './strokeCloud.js'

export function createSeededRng(seed = 1337) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const _pA = new THREE.Vector3()
const _pB = new THREE.Vector3()
const _pC = new THREE.Vector3()
const _nA = new THREE.Vector3()
const _nB = new THREE.Vector3()
const _nC = new THREE.Vector3()
const _e1 = new THREE.Vector3()
const _e2 = new THREE.Vector3()
const _pos = new THREE.Vector3()
const _norm = new THREE.Vector3()
const _tang = new THREE.Vector3()
const _up = new THREE.Vector3(0, 1, 0)
const _altUp = new THREE.Vector3(1, 0, 0)
const _color = new THREE.Color()

function pickFromPalette(palette, t, rng) {
  if (!Array.isArray(palette) || palette.length === 0) return '#d8cfc0'
  const idx = Math.floor(Math.max(0, Math.min(0.9999, t)) * palette.length)
  return palette[idx] ?? palette[Math.floor(rng() * palette.length)]
}

/**
 * Area-weighted triangle scatterer over any BufferGeometry with 2-3 sculptural passes
 * (under ground pass, main contour/planar pass, optional impasto top accent dabs).
 */
export function scatterSurfaceStrokes(
  builder,
  geometry,
  {
    count = 600,
    seed = 401,
    palette = ['#384050', '#4d5668', '#687385'],
    brush = 'knife',
    underBrush = 'flat',
    topBrush = 'dab',
    lengthRange = [0.65, 1.35],
    widthRatio = 0.42,
    facing = STROKE_FACING.SURFACE,
    flowMode = 'contour', // 'contour' | 'up' | 'slope' | 'random'
    passes = { under: true, top: false, underScale: 1.75, topScale: 0.55 },
    transform = null, // optional THREE.Matrix4
    origin = [0, 0, 0],
    frontRadius = 24,
    emit = 0,
    body = STROKE_BODY.STANDARD,
    motion = STROKE_MOTION.NONE,
    portalClip = false,
    colorFn = null,
    lift = 0.03,
    bendRange = [-0.14, 0.14],
    aoRange = [0.65, 1.12],
  } = {}
) {
  const posAttr = geometry.attributes.position
  if (!posAttr || posAttr.count < 3) return builder

  const normAttr = geometry.attributes.normal
  const indexAttr = geometry.index
  const triCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(posAttr.count / 3)
  if (triCount <= 0) return builder

  // Precompute cumulative triangle areas for uniform surface density
  const cdf = new Float32Array(triCount)
  let totalArea = 0
  for (let i = 0; i < triCount; i++) {
    const i0 = indexAttr ? indexAttr.getX(i * 3) : i * 3
    const i1 = indexAttr ? indexAttr.getX(i * 3 + 1) : i * 3 + 1
    const i2 = indexAttr ? indexAttr.getX(i * 3 + 2) : i * 3 + 2
    _pA.fromBufferAttribute(posAttr, i0)
    _pB.fromBufferAttribute(posAttr, i1)
    _pC.fromBufferAttribute(posAttr, i2)
    _e1.subVectors(_pB, _pA)
    _e2.subVectors(_pC, _pA)
    totalArea += _e1.cross(_e2).length() * 0.5
    cdf[i] = totalArea
  }
  if (totalArea <= 1e-8) return builder

  const normalMat = transform ? new THREE.Matrix3().getNormalMatrix(transform) : null
  const rng = createSeededRng(seed)

  for (let s = 0; s < count; s++) {
    const target = rng() * totalArea
    let lo = 0
    let hi = triCount - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (cdf[mid] < target) lo = mid + 1
      else hi = mid
    }

    const i0 = indexAttr ? indexAttr.getX(lo * 3) : lo * 3
    const i1 = indexAttr ? indexAttr.getX(lo * 3 + 1) : lo * 3 + 1
    const i2 = indexAttr ? indexAttr.getX(lo * 3 + 2) : lo * 3 + 2

    let r1 = rng()
    let r2 = rng()
    if (r1 + r2 > 1) {
      r1 = 1 - r1
      r2 = 1 - r2
    }
    const r0 = 1 - r1 - r2

    _pA.fromBufferAttribute(posAttr, i0)
    _pB.fromBufferAttribute(posAttr, i1)
    _pC.fromBufferAttribute(posAttr, i2)
    _pos.set(
      _pA.x * r0 + _pB.x * r1 + _pC.x * r2,
      _pA.y * r0 + _pB.y * r1 + _pC.y * r2,
      _pA.z * r0 + _pB.z * r1 + _pC.z * r2
    )

    if (normAttr) {
      _nA.fromBufferAttribute(normAttr, i0)
      _nB.fromBufferAttribute(normAttr, i1)
      _nC.fromBufferAttribute(normAttr, i2)
      _norm
        .set(
          _nA.x * r0 + _nB.x * r1 + _nC.x * r2,
          _nA.y * r0 + _nB.y * r1 + _nC.y * r2,
          _nA.z * r0 + _nB.z * r1 + _nC.z * r2
        )
        .normalize()
    } else {
      _e1.subVectors(_pB, _pA)
      _e2.subVectors(_pC, _pA)
      _norm.crossVectors(_e1, _e2).normalize()
    }

    if (transform) {
      _pos.applyMatrix4(transform)
      _norm.applyMatrix3(normalMat).normalize()
    }

    // Choose tangent flow direction along surface
    const refUp = Math.abs(_norm.y) < 0.92 ? _up : _altUp
    if (flowMode === 'up') {
      _tang.copy(refUp).addScaledVector(_norm, -refUp.dot(_norm)).normalize()
    } else if (flowMode === 'slope') {
      _tang.copy(_up).addScaledVector(_norm, -_up.dot(_norm))
      if (_tang.lengthSq() < 1e-4) _tang.set(1, 0, 0)
      else _tang.normalize()
    } else if (flowMode === 'contour') {
      _tang.crossVectors(refUp, _norm).normalize()
    } else {
      _tang.crossVectors(refUp, _norm).normalize()
      const ang = rng() * Math.PI * 2
      _tang.applyAxisAngle(_norm, ang)
    }

    const len = lengthRange[0] + rng() * (lengthRange[1] - lengthRange[0])
    const wid = len * widthRatio * (0.82 + rng() * 0.36)
    const bend = bendRange[0] + rng() * (bendRange[1] - bendRange[0])
    const strokeSeed = rng()
    const ao = aoRange[0] + rng() * (aoRange[1] - aoRange[0])
    const delay = frontAt(_pos, strokeSeed, origin, frontRadius)

    const col = colorFn
      ? colorFn(_pos, _norm, rng)
      : pickFromPalette(palette, rng(), rng)

    const spec = {
      pos: [_pos.x, _pos.y, _pos.z],
      dir: [_tang.x, _tang.y, _tang.z],
      normal: [_norm.x, _norm.y, _norm.z],
      len,
      wid,
      color: col,
      emit,
      brush: Array.isArray(brush) ? brush[Math.floor(rng() * brush.length)] : brush,
      underBrush,
      topBrush,
      facing,
      body,
      motion,
      portalClip,
      bend,
      lift: lift + rng() * 0.03,
      ao,
      delay,
      seed: strokeSeed,
    }

    if (passes && (passes.under || passes.top)) {
      builder.addLayeredStroke(spec, {
        under: Boolean(passes.under) && rng() < 0.55,
        top: Boolean(passes.top) && rng() < 0.25,
        underScale: passes.underScale ?? 1.75,
        topScale: passes.topScale ?? 0.55,
      })
    } else {
      builder.addStroke(spec)
    }
  }

  return builder
}

/**
 * Scatters banded latitudinal brushstrokes across a sphere (Celestial Bodies, planets, globes).
 */
export function scatterSphereStrokes(
  builder,
  {
    center = [0, 0, 0],
    radius = 32,
    count = 950,
    seed = 709,
    palette = ['#23273b', '#8f3d28', '#d97336', '#f2b872'],
    brush = ['flat', 'round2', 'knife'],
    lengthRange = [4.2, 8.6],
    widthRatio = 0.38,
    bandFreq = 7.5,
    tilt = [0.22, 0, 0.32],
    unlit = false,
    nofog = true,
    dome = false,
    portalClip = false,
    emit = 0.08,
    goldChance = 0.0,
    motion = STROKE_MOTION.SWIRL,
    passes = { under: true, top: false, underScale: 1.55 },
  } = {}
) {
  const rng = createSeededRng(seed)
  const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt[0], tilt[1], tilt[2]))
  const localPos = new THREE.Vector3()
  const localTang = new THREE.Vector3()
  const worldPos = new THREE.Vector3()
  const worldNorm = new THREE.Vector3()
  const worldTang = new THREE.Vector3()

  const goldenAngle = Math.PI * (3 - Math.sqrt(5))

  for (let i = 0; i < count; i++) {
    // Fibonacci sphere distribution with slight organic jitter
    const yBase = 1 - ((i + 0.5) / count) * 2
    const y = Math.max(-0.985, Math.min(0.985, yBase + (rng() - 0.5) * 0.03))
    const rLat = Math.sqrt(Math.max(0.001, 1 - y * y))
    const theta = i * goldenAngle + (rng() - 0.5) * 0.14

    localPos.set(Math.cos(theta) * rLat, y, Math.sin(theta) * rLat)
    // Latitudinal swirling tangent
    localTang.set(-Math.sin(theta), Math.sin(theta * 2 + y * 5) * 0.16, Math.cos(theta)).normalize()

    worldNorm.copy(localPos).applyQuaternion(quat).normalize()
    worldTang.copy(localTang).applyQuaternion(quat).normalize()
    worldPos.set(
      center[0] + worldNorm.x * radius,
      center[1] + worldNorm.y * radius,
      center[2] + worldNorm.z * radius
    )

    // Atmospheric band color selection
    const bandWave = 0.5 + 0.5 * Math.sin(y * bandFreq + Math.sin(theta * 2.0 + y * 3.0) * 0.9)
    const colorIdx = Math.max(0, Math.min(0.999, bandWave * 0.78 + rng() * 0.22))
    const colHex = pickFromPalette(palette, colorIdx, rng)
    const isGold = goldChance > 0 && rng() < goldChance && bandWave > 0.65

    const len = lengthRange[0] + rng() * (lengthRange[1] - lengthRange[0])
    const wid = len * widthRatio * (0.85 + rng() * 0.3)
    const chosenBrush = Array.isArray(brush) ? brush[Math.floor(rng() * brush.length)] : brush

    const spec = {
      pos: [worldPos.x, worldPos.y, worldPos.z],
      dir: [worldTang.x, worldTang.y, worldTang.z],
      normal: [worldNorm.x, worldNorm.y, worldNorm.z],
      len,
      wid,
      color: colHex,
      emit: isGold ? emit + 0.25 : emit,
      brush: chosenBrush,
      underBrush: 'flat',
      facing: STROKE_FACING.SURFACE,
      unlit,
      nofog,
      dome,
      portalClip,
      motion,
      body: isGold ? STROKE_BODY.GOLD_LEAF : STROKE_BODY.STANDARD,
      bend: (rng() - 0.5) * 0.22,
      lift: 0.12 + rng() * 0.28,
      sway: 0.15 + rng() * 0.2,
      seed: rng(),
      delay: 0.04,
      ao: 0.85 + 0.25 * bandWave,
    }

    if (passes && passes.under && i % 3 === 0) {
      builder.addLayeredStroke(spec, {
        under: true,
        top: false,
        underScale: passes.underScale ?? 1.55,
      })
    } else {
      builder.addStroke(spec)
    }
  }

  return builder
}

/**
 * Scatters tangent-aligned brushstrokes along any THREE.Curve (One Thread, arcs, ribbons, roots, waterfalls).
 */
export function scatterCurveStrokes(
  builder,
  curve,
  {
    count = 120,
    seed = 809,
    color = '#ffb067',
    palette = null,
    brush = 'liner',
    lengthScale = 1.65,
    width = 0.22,
    jitterRadius = 0.06,
    facing = STROKE_FACING.RIBBON,
    emit = 0.65,
    unlit = true,
    nofog = false,
    motion = STROKE_MOTION.SWIRL,
    body = STROKE_BODY.STANDARD,
    portalClip = false,
    bendAmp = 0.08,
    sway = 0.3,
    partURange = [0, 1],
  } = {}
) {
  if (!curve || typeof curve.getPointAt !== 'function') return builder
  const rng = createSeededRng(seed)
  const totalLen = typeof curve.getLength === 'function' ? curve.getLength() : count * 0.5
  const segLen = (totalLen / Math.max(1, count)) * lengthScale

  const pt = new THREE.Vector3()
  const tan = new THREE.Vector3()
  const sideA = new THREE.Vector3()
  const sideB = new THREE.Vector3()

  for (let i = 0; i < count; i++) {
    const uCurve = (i + 0.5) / count
    curve.getPointAt(uCurve, pt)
    curve.getTangentAt(uCurve, tan).normalize()

    const ref = Math.abs(tan.y) < 0.9 ? _up : _altUp
    sideA.crossVectors(tan, ref).normalize()
    sideB.crossVectors(tan, sideA).normalize()

    const jr = jitterRadius * Math.sqrt(rng())
    const ja = rng() * Math.PI * 2
    pt.addScaledVector(sideA, Math.cos(ja) * jr)
    pt.addScaledVector(sideB, Math.sin(ja) * jr)

    const col = Array.isArray(palette)
      ? pickFromPalette(palette, uCurve, rng)
      : color

    const partId = partURange[0] + (partURange[1] - partURange[0]) * uCurve

    builder.addStroke({
      pos: [pt.x, pt.y, pt.z],
      partId,
      dir: [tan.x, tan.y, tan.z],
      normal: [sideA.x, sideA.y, sideA.z],
      len: segLen * (0.82 + rng() * 0.36),
      wid: width * (0.78 + rng() * 0.44),
      color: col,
      emit,
      brush: Array.isArray(brush) ? brush[Math.floor(rng() * brush.length)] : brush,
      facing,
      unlit,
      nofog,
      motion,
      body,
      portalClip,
      bend: (rng() - 0.5) * 2 * bendAmp,
      sway: sway * (0.7 + rng() * 0.6),
      seed: rng(),
      delay: Math.max(0.02, Math.min(0.95, uCurve * 0.9)),
    })
  }

  return builder
}

/**
 * Scatters planar or tilted ring brushstrokes (planetary rings, portal vortex bands, orbital ribbons).
 */
export function scatterRingStrokes(
  builder,
  {
    center = [0, 0, 0],
    innerRadius = 42,
    outerRadius = 74,
    count = 420,
    seed = 907,
    palette = ['#d9b892', '#8f6c54', '#f2d9b6', '#564c62'],
    brush = ['flat', 'dryFlat', 'liner'],
    lengthRange = [4.5, 11.0],
    widthRange = [0.65, 1.85],
    tilt = [1.22, 0.25, -0.18],
    thickness = 0.6,
    spiralPitch = 0.0,
    emit = 0.14,
    unlit = true,
    nofog = true,
    dome = false,
    portalClip = false,
    facing = STROKE_FACING.SURFACE,
    body = STROKE_BODY.STANDARD,
    motion = STROKE_MOTION.SWIRL,
    goldChance = 0.0,
  } = {}
) {
  const rng = createSeededRng(seed)
  const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt[0], tilt[1], tilt[2]))
  const p = new THREE.Vector3()
  const t = new THREE.Vector3()
  const n = new THREE.Vector3()

  for (let i = 0; i < count; i++) {
    const rn = rng()
    const r = innerRadius + rn * (outerRadius - innerRadius)
    const ang = rng() * Math.PI * 2
    const zOff = (rng() - 0.5) * thickness

    p.set(Math.cos(ang) * r, Math.sin(ang) * r, zOff).applyQuaternion(quat)
    p.x += center[0]
    p.y += center[1]
    p.z += center[2]

    // Tangential + optional inward spiral pitch
    const tx = -Math.sin(ang) - Math.cos(ang) * spiralPitch
    const ty = Math.cos(ang) - Math.sin(ang) * spiralPitch
    t.set(tx, ty, 0).normalize().applyQuaternion(quat).normalize()
    n.set(0, 0, 1).applyQuaternion(quat).normalize()

    const len = lengthRange[0] + rng() * (lengthRange[1] - lengthRange[0])
    const wid = widthRange[0] + rng() * (widthRange[1] - widthRange[0])
    const col = pickFromPalette(palette, (rn * 0.8 + rng() * 0.2) % 1, rng)
    const isGold = goldChance > 0 && rng() < goldChance

    builder.addStroke({
      pos: [p.x, p.y, p.z],
      dir: [t.x, t.y, t.z],
      normal: [n.x, n.y, n.z],
      len,
      wid,
      color: col,
      emit: isGold ? emit + 0.35 : emit,
      brush: Array.isArray(brush) ? brush[Math.floor(rng() * brush.length)] : brush,
      facing,
      unlit,
      nofog,
      dome,
      portalClip,
      motion,
      body: isGold ? STROKE_BODY.GOLD_LEAF : body,
      bend: (0.14 + rng() * 0.14) * (spiralPitch >= 0 ? 1 : -1),
      lift: (rng() - 0.5) * 0.25,
      sway: 0.12 + rng() * 0.24,
      seed: rng(),
      delay: 0.04,
    })
  }

  return builder
}

/**
 * Scatters swirling Painted Sky Dome brushstrokes, painted nebula banks, and star Halo rings.
 */
export function scatterDomeStrokes(
  builder,
  {
    radius = 390,
    skyCount = 1600,
    nebulaCount = 340,
    starCount = 160,
    haloStarCount = 26,
    seed = 5051,
    skyPalette = ['#0d1324', '#162038', '#1e2c4b', '#272642', '#352236', '#111829'],
    nebulaPalette = ['#2d244a', '#4b2a42', '#1d3a54', '#6b3634', '#31446b'],
    starPalette = ['#fff2d4', '#ffd394', '#c9e2ff', '#ff9b70'],
    additiveBuilder = null,
  } = {}
) {
  const rng = createSeededRng(seed)
  const dir = new THREE.Vector3()
  const tang = new THREE.Vector3()
  const upVec = new THREE.Vector3(0, 1, 0)

  // 1. Layered swirling Van Gogh sky dome brushstrokes
  for (let i = 0; i < skyCount; i++) {
    const u = rng() * 2 - 1
    const theta = rng() * Math.PI * 2
    const s = Math.sqrt(Math.max(0.001, 1 - u * u))
    dir.set(s * Math.cos(theta), u, s * Math.sin(theta))

    // Curl-flow sky current tangent
    const swirlPitch = Math.sin(theta * 3.0 + u * 4.5) * 0.55 + Math.cos(theta * 2.0 - u * 3.2) * 0.35
    tang.set(-Math.sin(theta), swirlPitch, Math.cos(theta))
    tang.addScaledVector(dir, -tang.dot(dir)).normalize()

    const r = radius - rng() * 22
    const pos = [dir.x * r, dir.y * r, dir.z * r]
    const elev = Math.abs(u)
    const palT = Math.max(0, Math.min(0.999, (1 - elev) * 0.65 + rng() * 0.35))
    const col = pickFromPalette(skyPalette, palT, rng)
    const len = 34 + rng() * 44
    const wid = 8.5 + rng() * 14.5

    builder.addStroke({
      pos,
      dir: [tang.x, tang.y, tang.z],
      normal: [-dir.x, -dir.y, -dir.z],
      len,
      wid,
      color: col,
      emit: 0.04,
      brush: i % 5 === 0 ? 'dryFlat' : i % 3 === 0 ? 'round2' : 'flat2',
      facing: STROKE_FACING.SURFACE,
      unlit: true,
      nofog: true,
      dome: true,
      solid: true,
      motion: STROKE_MOTION.SWIRL,
      bend: (rng() - 0.5) * 0.42,
      sway: 0.08 + rng() * 0.14,
      seed: rng(),
      delay: 0.01,
      ao: 1.0,
    })
  }

  // 2. Painted nebula banks sweeping across the sky vault
  const nebulaCenters = [
    new THREE.Vector3(-0.42, 0.24, -0.87).normalize(),
    new THREE.Vector3(0.55, 0.18, -0.81).normalize(),
    new THREE.Vector3(0.05, 0.48, -0.87).normalize(),
    new THREE.Vector3(-0.72, -0.08, -0.68).normalize(),
    new THREE.Vector3(0.12, -0.15, 0.98).normalize(),
  ]

  for (let i = 0; i < nebulaCount; i++) {
    const nc = nebulaCenters[i % nebulaCenters.length]
    const spread = 0.14 + rng() * 0.48
    dir
      .copy(nc)
      .add(new THREE.Vector3((rng() - 0.5) * spread, (rng() - 0.5) * spread * 0.6, (rng() - 0.5) * spread))
      .normalize()
    tang.crossVectors(dir, upVec)
    if (tang.lengthSq() < 0.001) tang.set(1, 0, 0)
    else tang.normalize()
    tang.applyAxisAngle(dir, (rng() - 0.5) * 0.9)

    const r = radius - 26 - rng() * 18
    const col = pickFromPalette(nebulaPalette, rng(), rng)
    const targetBuilder = additiveBuilder && i % 3 === 0 ? additiveBuilder : builder

    targetBuilder.addStroke({
      pos: [dir.x * r, dir.y * r, dir.z * r],
      dir: [tang.x, tang.y, tang.z],
      normal: [-dir.x, -dir.y, -dir.z],
      len: 28 + rng() * 42,
      wid: 11 + rng() * 18,
      color: col,
      emit: additiveBuilder && i % 3 === 0 ? 0.35 : 0.18,
      brush: i % 2 === 0 ? 'wash' : 'fan',
      facing: STROKE_FACING.SURFACE,
      unlit: true,
      nofog: true,
      dome: true,
      motion: STROKE_MOTION.SWIRL,
      bend: (rng() - 0.5) * 0.48,
      sway: 0.09 + rng() * 0.12,
      seed: rng(),
      delay: 0.01,
    })
  }

  // 3. Hand-painted star dots & concentric Starry Night Halo dash rings
  const starTarget = additiveBuilder || builder
  for (let i = 0; i < starCount; i++) {
    const u = rng() * 2 - 1
    const theta = rng() * Math.PI * 2
    const s = Math.sqrt(Math.max(0.001, 1 - u * u))
    const r = radius - 45 - rng() * 25
    const pos = [s * Math.cos(theta) * r, u * r, s * Math.sin(theta) * r]
    const col = pickFromPalette(starPalette, rng(), rng)
    const isMajor = i < haloStarCount
    const sz = isMajor ? 2.6 + rng() * 2.2 : 1.1 + rng() * 1.8

    starTarget.addStroke({
      pos,
      dir: [1, 0, 0],
      normal: [0, 0, 1],
      len: sz,
      wid: sz,
      color: col,
      emit: isMajor ? 1.25 : 0.75,
      brush: isMajor ? 'dab' : 'dot',
      facing: STROKE_FACING.BILLBOARD,
      unlit: true,
      nofog: true,
      dome: true,
      body: isMajor ? STROKE_BODY.GOLD_LEAF : STROKE_BODY.STANDARD,
      seed: rng(),
      delay: 0.01,
    })

    if (isMajor) {
      const haloR1 = 5.4 + rng() * 3.8
      const haloColor = _color.set(col).multiplyScalar(0.72).getStyle()
      starTarget.addHaloRing({
        center: pos,
        radius: haloR1,
        count: 9,
        color: haloColor,
        emit: 0.62,
        brush: 'round',
        width: 1.05 + rng() * 0.65,
        arcFill: 0.56,
        speed: (rng() > 0.5 ? 1 : -1) * (0.09 + rng() * 0.14),
        seed: rng(),
        dome: true,
        body: STROKE_BODY.GOLD_LEAF,
      })

      if (i < Math.floor(haloStarCount * 0.45)) {
        starTarget.addHaloRing({
          center: pos,
          radius: haloR1 * 1.72,
          count: 13,
          color: haloColor,
          emit: 0.42,
          brush: 'dryRound',
          width: 0.85 + rng() * 0.5,
          arcFill: 0.48,
          speed: (rng() > 0.5 ? -1 : 1) * (0.06 + rng() * 0.10),
          seed: rng(),
          dome: true,
        })
      }
    }
  }

  return builder
}
