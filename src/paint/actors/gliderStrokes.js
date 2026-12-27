import * as THREE from 'three'
import {
  STROKE_BODY,
  STROKE_FACING,
  STROKE_MOTION,
  StrokeBuilder,
} from '../strokeCloud.js'
import {
  createSeededRng,
  scatterCurveStrokes,
  scatterSurfaceStrokes,
} from '../strokeScatter.js'

export const GLIDER_HULL_SCALE = 0.84
export const GLIDER_CENTER_TRAIL_STROKES = 36
export const GLIDER_TIP_TRAIL_STROKES = 24
export const GLIDER_MOTE_COUNT = 96

export const GLIDER_PART_IDS = Object.freeze({
  FUSELAGE: 1,
  WING_RIGHT: 2,
  WING_LEFT: 3,
  CANOPY: 4,
  DORSAL_FIN: 5,
  DIFFUSER: 6,
  SEAM: 7,
  TRAIL: 8,
  PORTAL_STREAM: 9,
  PULSE_RING: 10,
})

function buildLoftedFuselageTemplate() {
  const axialSteps = 26
  const radialSteps = 24
  const zStart = -2.35
  const zEnd = 1.68
  const positions = []
  const indices = []

  for (let i = 0; i <= axialSteps; i++) {
    const u = i / axialSteps
    const z = THREE.MathUtils.lerp(zStart, zEnd, u)
    const noseEnv = Math.pow(Math.sin(Math.min(1, u / 0.44) * (Math.PI * 0.5)), 0.72)
    const tailEnv = u <= 0.44 ? 1.0 : 0.42 + 0.58 * Math.cos(((u - 0.44) / 0.56) * (Math.PI * 0.5))
    const rx = 0.012 + 0.68 * noseEnv * tailEnv

    const topArch =
      Math.pow(Math.sin(Math.min(1, u / 0.42) * (Math.PI * 0.5)), 0.78) *
      (u <= 0.42 ? 1.0 : 0.36 + 0.64 * Math.cos(((u - 0.42) / 0.58) * (Math.PI * 0.5)))
    const ryTop = 0.012 + 0.36 * topArch
    const ryBot = 0.012 + 0.21 * noseEnv * tailEnv
    const yCenter = 0.03 * Math.sin(u * Math.PI) - 0.02 * (1 - u)

    for (let j = 0; j <= radialSteps; j++) {
      const v = j / radialSteps
      const theta = v * Math.PI * 2
      const ct = Math.cos(theta)
      const st = Math.sin(theta)
      const sx = Math.sign(ct) * Math.pow(Math.abs(ct), 0.88)
      const sy = Math.sign(st) * Math.pow(Math.abs(st), 0.92)
      positions.push(sx * rx, yCenter + sy * (st >= 0 ? ryTop : ryBot), z)
    }
  }

  const ringStride = radialSteps + 1
  for (let i = 0; i < axialSteps; i++) {
    for (let j = 0; j < radialSteps; j++) {
      const a = i * ringStride + j
      const b = (i + 1) * ringStride + j
      const c = (i + 1) * ringStride + (j + 1)
      const d = i * ringStride + (j + 1)
      indices.push(a, c, b, a, d, c)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function buildSculptedWingTemplate(side) {
  const spanSteps = 20
  const chordSteps = 18
  const positions = []
  const indices = []

  for (let i = 0; i <= spanSteps; i++) {
    const s = i / spanSteps
    const x = side * (0.36 + s * 2.24)
    const zLead = -0.96 + 1.56 * Math.pow(s, 1.38) + 0.14 * Math.sin(s * Math.PI)
    const zTrail = 1.18 - 0.16 * Math.sin(s * Math.PI * 0.85) + 0.02 * s
    const zCenter = 0.5 * (zLead + zTrail)
    const halfChord = Math.max(0.018, 0.5 * (zTrail - zLead))
    const halfThick = 0.135 * Math.pow(Math.max(0.04, 1 - s * 0.86), 1.15)
    const yLift = -0.02 + 0.03 * s + 0.19 * Math.pow(s, 2.65)
    const camber = 0.028 * (1 - s * 0.65)

    for (let j = 0; j <= chordSteps; j++) {
      const v = j / chordSteps
      const a = v * Math.PI * 2
      const ca = Math.cos(a)
      const sa = Math.sin(a)
      const chordNorm = 0.5 * (1 - ca)
      const foilShape = Math.pow(Math.sin(chordNorm * Math.PI), 0.72)
      const z = zCenter + ca * halfChord
      const y =
        yLift +
        (sa >= 0 ? 1 : -0.78) * Math.abs(sa) * halfThick * (0.35 + 0.65 * foilShape) +
        camber * foilShape
      positions.push(x, y, z)
    }
  }

  const ringStride = chordSteps + 1
  for (let i = 0; i < spanSteps; i++) {
    for (let j = 0; j < chordSteps; j++) {
      const a = i * ringStride + j
      const b = (i + 1) * ringStride + j
      const c = (i + 1) * ringStride + (j + 1)
      const d = i * ringStride + (j + 1)
      if (side > 0) indices.push(a, b, c, a, c, d)
      else indices.push(a, c, b, a, d, c)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function buildCanopyDomeTemplate() {
  const axialSteps = 16
  const radialSteps = 18
  const zStart = -1.36
  const zEnd = 0.34
  const positions = []
  const indices = []

  for (let i = 0; i <= axialSteps; i++) {
    const u = i / axialSteps
    const z = THREE.MathUtils.lerp(zStart, zEnd, u)
    const env = Math.sin(u * Math.PI)
    const rx = 0.012 + 0.37 * Math.pow(env, 0.72)
    const ry = 0.01 + 0.21 * Math.pow(env, 0.68) * (1.0 - 0.14 * u)
    const baseY = 0.24 + 0.07 * Math.sin(u * Math.PI)

    for (let j = 0; j <= radialSteps; j++) {
      const phi = THREE.MathUtils.lerp(-0.18, Math.PI + 0.18, j / radialSteps)
      positions.push(Math.cos(phi) * rx, baseY + Math.sin(phi) * ry, z)
    }
  }

  const ringStride = radialSteps + 1
  for (let i = 0; i < axialSteps; i++) {
    for (let j = 0; j < radialSteps; j++) {
      const a = i * ringStride + j
      const b = (i + 1) * ringStride + j
      const c = (i + 1) * ringStride + (j + 1)
      const d = i * ringStride + (j + 1)
      indices.push(a, c, b, a, d, c)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function buildDorsalFinTemplate() {
  const shape = new THREE.Shape()
  shape.moveTo(0.62, 0.16)
  shape.bezierCurveTo(0.92, 0.28, 1.32, 0.58, 1.66, 0.62)
  shape.bezierCurveTo(1.74, 0.62, 1.76, 0.56, 1.70, 0.44)
  shape.bezierCurveTo(1.62, 0.28, 1.56, 0.16, 1.48, 0.12)
  shape.closePath()

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.044,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.02,
    bevelSegments: 2,
    curveSegments: 16,
  })
  geo.rotateY(-Math.PI / 2)
  geo.translate(0.022, 0, 0)
  geo.computeVertexNormals()
  return geo
}

function stampPartId(builder, startCount, partId) {
  for (let i = startCount; i < builder.count; i++) {
    builder._aPosPart[i * 4 + 3] = partId
  }
}

/**
 * Pure deterministic fine-brush sculptural Stroke Cloud builder for the Explorer Glider:
 * - Hull Solid Cloud: ceramic-alabaster & smoked-obsidian form-following brushstrokes across fuselage,
 *   crescent gull-wings, dorsal stabilizer fin, smoked optical glass canopy, seam inlays & aft shroud
 * - Hull Glow Cloud: warm amber-ivory rear diffuser strokes, optical glass specular glints & wingtip beacons
 * - Portal Crossing Slipstreams Cloud: 6 sinuous fiery crimson-amber brushstroke ribbons flaring off wings & shoulders
 * - Dynamic World-Space Trail Cloud: pre-allocated InstancedBufferGeometry for center plume + wingtip wisps
 * - Painterly Flight Motes Cloud: pre-allocated ambient brushstroke motes drifting past the Glider
 * - Harmonic Pulse Ripple Clouds: primary painted ripple ring, echo ring, and orbiting komorebi dabs
 */
export function buildGliderStrokeClouds({ seed = 8401 } = {}) {
  const rng = createSeededRng(seed)

  const hullSolid = new StrokeBuilder(2400)
  const hullGlow = new StrokeBuilder(220)

  // ==================== 1. SCULPTED TEARDROP FUSELAGE ====================
  let start = hullSolid.count
  const fuselageGeo = buildLoftedFuselageTemplate()
  scatterSurfaceStrokes(hullSolid, fuselageGeo, {
    count: 460,
    seed: seed + 11,
    brush: ['flat', 'knife', 'round'],
    underBrush: 'flat',
    topBrush: 'dab',
    lengthRange: [0.22, 0.46],
    widthRatio: 0.42,
    facing: STROKE_FACING.SURFACE,
    flowMode: 'contour',
    passes: { under: true, top: true, underScale: 1.52, topScale: 0.48 },
    origin: [0, 0, -0.4],
    frontRadius: 3.5,
    lift: 0.008,
    bendRange: [-0.08, 0.08],
    colorFn: (p, n, r) => {
      // Two-tone aerospace livery: smoked obsidian radome, dorsal spine, belly keel & aft shroud;
      // clean warm ceramic-white forward cheeks
      if (p.z < -1.92 || p.z > 0.92) return r() > 0.5 ? '#181d28' : '#232a39'
      if (n.y < -0.35) return r() > 0.5 ? '#151923' : '#1e2432'
      if (Math.abs(p.x) < 0.26 && n.y > 0.45) return r() > 0.5 ? '#1a202c' : '#262e3e'
      return r() > 0.45 ? '#f4f1ea' : '#e6e1d8'
    },
  })
  fuselageGeo.dispose()
  stampPartId(hullSolid, start, GLIDER_PART_IDS.FUSELAGE)

  // ==================== 2. SCULPTED CRESCENT GULL-WING AIRFOILS ====================
  for (const side of [1, -1]) {
    start = hullSolid.count
    const wingGeo = buildSculptedWingTemplate(side)
    scatterSurfaceStrokes(hullSolid, wingGeo, {
      count: 340,
      seed: seed + (side > 0 ? 41 : 73),
      brush: ['flat', 'knife', 'liner'],
      underBrush: 'flat',
      topBrush: 'dab',
      lengthRange: [0.2, 0.44],
      widthRatio: 0.42,
      facing: STROKE_FACING.SURFACE,
      flowMode: 'contour',
      passes: { under: true, top: true, underScale: 1.48, topScale: 0.48 },
      origin: [0, 0, 0],
      frontRadius: 3.6,
      lift: 0.007,
      bendRange: [-0.08, 0.08],
      colorFn: (p, _n, r) => {
        const absX = Math.abs(p.x)
        // Smoked obsidian root chine, wingtip fairing cap, and trailing-edge ailerons
        if (absX < 0.78 || absX > 2.34 || p.z > 0.72) {
          return r() > 0.5 ? '#171c27' : '#242b3a'
        }
        return r() > 0.45 ? '#f5f2eb' : '#eae5dc'
      },
    })
    wingGeo.dispose()
    stampPartId(hullSolid, start, side > 0 ? GLIDER_PART_IDS.WING_RIGHT : GLIDER_PART_IDS.WING_LEFT)
  }

  // ==================== 3. SMOKED-OBSIDIAN OPTICAL GLASS CANOPY ====================
  start = hullSolid.count
  const canopyGeo = buildCanopyDomeTemplate()
  scatterSurfaceStrokes(hullSolid, canopyGeo, {
    count: 145,
    seed: seed + 109,
    palette: ['#0a0f18', '#111926', '#162332', '#0d141f'],
    brush: ['flat', 'round'],
    underBrush: 'flat',
    lengthRange: [0.16, 0.3],
    widthRatio: 0.44,
    facing: STROKE_FACING.SURFACE,
    flowMode: 'contour',
    passes: { under: true, top: false, underScale: 1.42 },
    lift: 0.008,
  })
  canopyGeo.dispose()
  stampPartId(hullSolid, start, GLIDER_PART_IDS.CANOPY)

  // Painted curved specular reflection streaks along the optical canopy (teal sky lip + warm amber starboard catch)
  const canopyGlintLeft = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.18, 0.33, -1.04),
    new THREE.Vector3(-0.24, 0.44, -0.58),
    new THREE.Vector3(-0.16, 0.38, -0.06),
  ])
  scatterCurveStrokes(hullGlow, canopyGlintLeft, {
    count: 10,
    seed: seed + 127,
    palette: ['#58c8c4', '#b8f2ee'],
    brush: 'liner',
    lengthScale: 1.6,
    width: 0.036,
    jitterRadius: 0.004,
    facing: STROKE_FACING.RIBBON,
    emit: 0.85,
    unlit: true,
    motion: STROKE_MOTION.NONE,
  })

  const canopyGlintRight = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.18, 0.34, -0.96),
    new THREE.Vector3(0.24, 0.42, -0.48),
    new THREE.Vector3(0.16, 0.36, 0.02),
  ])
  scatterCurveStrokes(hullGlow, canopyGlintRight, {
    count: 10,
    seed: seed + 139,
    palette: ['#ffaa5c', '#ffe2b8'],
    brush: 'liner',
    lengthScale: 1.6,
    width: 0.036,
    jitterRadius: 0.004,
    facing: STROKE_FACING.RIBBON,
    emit: 0.92,
    unlit: true,
    body: STROKE_BODY.GOLD_LEAF,
    motion: STROKE_MOTION.NONE,
  })

  // ==================== 4. SCULPTED DORSAL STABILIZER FIN ====================
  start = hullSolid.count
  const finGeo = buildDorsalFinTemplate()
  scatterSurfaceStrokes(hullSolid, finGeo, {
    count: 72,
    seed: seed + 163,
    palette: ['#181d28', '#222938', '#2d3648'],
    brush: ['knife', 'flat'],
    lengthRange: [0.14, 0.28],
    widthRatio: 0.44,
    facing: STROKE_FACING.SURFACE,
    flowMode: 'up',
    passes: { under: true, top: false, underScale: 1.4 },
    lift: 0.006,
  })
  finGeo.dispose()
  stampPartId(hullSolid, start, GLIDER_PART_IDS.DORSAL_FIN)

  // ==================== 5. CALLIGRAPHIC TITANIUM-GOLD WING & DORSAL SEAM INLAYS ====================
  start = hullSolid.count
  for (const side of [1, -1]) {
    const seamPts = []
    for (let i = 0; i <= 12; i++) {
      const s = i / 12
      const x = side * (0.48 + s * 1.92)
      const z = -0.68 + 1.42 * Math.pow(s, 1.32) + 0.1 * Math.sin(s * Math.PI)
      const y = 0.105 - 0.03 * s + 0.16 * Math.pow(s, 2.55)
      seamPts.push(new THREE.Vector3(x, y, z))
    }
    const seamCurve = new THREE.CatmullRomCurve3(seamPts)
    scatterCurveStrokes(hullSolid, seamCurve, {
      count: 22,
      seed: seed + (side > 0 ? 191 : 211),
      palette: ['#ded7cb', '#f2dec2'],
      brush: 'liner',
      lengthScale: 1.55,
      width: 0.032,
      jitterRadius: 0.004,
      facing: STROKE_FACING.RIBBON,
      emit: 0.18,
      unlit: false,
      body: STROKE_BODY.GOLD_LEAF,
      motion: STROKE_MOTION.NONE,
    })
  }
  stampPartId(hullSolid, start, GLIDER_PART_IDS.SEAM)

  // ==================== 6. REAR DIFFUSER CORE & WINGTIP NAVIGATION BEACONS ====================
  start = hullGlow.count
  // Warm molten amber-ivory diffuser bar at [0, 0.02, 1.71]
  for (let i = 0; i < 16; i++) {
    const frac = i / 15 - 0.5
    const x = frac * 0.36
    const centerBoost = 1.0 - Math.abs(frac) * 1.4
    hullGlow.addStroke({
      pos: [x, 0.02, 1.71],
      dir: [1, 0, 0],
      normal: [0, 0, 1],
      len: 0.12 + centerBoost * 0.06,
      wid: 0.075 + centerBoost * 0.035,
      color: Math.abs(frac) < 0.25 ? '#ffe7bc' : '#ff9440',
      emit: 1.55,
      brush: i % 2 === 0 ? 'dab' : 'round',
      facing: STROKE_FACING.BILLBOARD,
      unlit: true,
      body: STROKE_BODY.GOLD_LEAF,
      delay: 0.01,
      seed: rng(),
    })
  }

  // Crisp cyan-ivory wingtip navigation light dabs + micro halos
  for (const side of [1, -1]) {
    hullGlow.addStroke({
      pos: [side * 2.56, 0.21, 0.96],
      dir: [1, 0, 0],
      normal: [0, 0, 1],
      len: 0.14,
      wid: 0.14,
      color: '#c8f5ff',
      emit: 1.85,
      brush: 'dot',
      facing: STROKE_FACING.BILLBOARD,
      unlit: true,
      delay: 0.01,
      seed: rng(),
    })
  }
  stampPartId(hullGlow, start, GLIDER_PART_IDS.DIFFUSER)

  // ==================== 7. ENTRY PORTAL CROSSING 6-STREAM PLASMA BRUSHSTROKE RIBBONS ====================
  const portalStreamsBuilder = new StrokeBuilder(420)
  const portalStreamSpecs = [
    [[-0.44, 0.24, -0.45], [-0.86, 0.22, 1.15], [-1.24, -0.14, 3.65], [-2.08, 0.04, 6.2], [-2.42, -0.36, 9.0]],
    [[0.44, 0.24, -0.45], [0.86, 0.22, 1.15], [1.24, -0.14, 3.65], [2.08, 0.04, 6.2], [2.42, -0.36, 9.0]],
    [[-2.52, 0.21, 0.94], [-2.96, 0.26, 2.75], [-3.48, -0.06, 5.1], [-4.24, 0.14, 7.2], [-4.85, -0.22, 9.4]],
    [[2.52, 0.21, 0.94], [2.96, 0.26, 2.75], [3.48, -0.06, 5.1], [4.24, 0.14, 7.2], [4.85, -0.22, 9.4]],
    [[-1.44, 0.11, 0.56], [-1.66, -0.04, 2.3], [-2.28, 0.12, 4.6], [-2.74, -0.18, 6.8], [-3.35, -0.32, 8.6]],
    [[1.44, 0.11, 0.56], [1.66, -0.04, 2.3], [2.28, 0.12, 4.6], [2.74, -0.18, 6.8], [3.35, -0.32, 8.6]],
  ]
  for (let i = 0; i < portalStreamSpecs.length; i++) {
    const curve = new THREE.CatmullRomCurve3(portalStreamSpecs[i].map((p) => new THREE.Vector3(...p)))
    scatterCurveStrokes(portalStreamsBuilder, curve, {
      count: 42,
      seed: seed + 510 + i * 29,
      palette: ['#ffda8a', '#ff7a28', '#e62e10', '#a81408'],
      brush: ['liner', 'dryFlat'],
      lengthScale: 1.78,
      width: i < 2 ? 0.28 : 0.22,
      jitterRadius: 0.08,
      facing: STROKE_FACING.RIBBON,
      emit: 1.55,
      unlit: true,
      motion: STROKE_MOTION.PULSE,
      body: STROKE_BODY.GOLD_LEAF,
      bendAmp: 0.18,
      sway: 0.95,
    })
  }
  stampPartId(portalStreamsBuilder, 0, GLIDER_PART_IDS.PORTAL_STREAM)

  // ==================== 8. DYNAMIC WORLD-SPACE PAINTERLY THRUSTER & WINGTIP TRAILS ====================
  const totalTrailStrokes = GLIDER_CENTER_TRAIL_STROKES + GLIDER_TIP_TRAIL_STROKES * 2
  const trailsBuilder = new StrokeBuilder(totalTrailStrokes)
  for (let i = 0; i < totalTrailStrokes; i++) {
    const isCenter = i < GLIDER_CENTER_TRAIL_STROKES
    const segIdx = isCenter
      ? i
      : i < GLIDER_CENTER_TRAIL_STROKES + GLIDER_TIP_TRAIL_STROKES
        ? i - GLIDER_CENTER_TRAIL_STROKES
        : i - GLIDER_CENTER_TRAIL_STROKES - GLIDER_TIP_TRAIL_STROKES
    const segMax = isCenter ? GLIDER_CENTER_TRAIL_STROKES : GLIDER_TIP_TRAIL_STROKES
    const frac = segIdx / Math.max(1, segMax - 1)

    trailsBuilder.addStroke({
      pos: [0, 0, 0],
      partId: GLIDER_PART_IDS.TRAIL,
      dir: [0, 0, 1],
      normal: [0, 1, 0],
      len: isCenter ? 0.55 : 0.34,
      wid: isCenter ? (0.36 * (1 - frac * 0.72)) : (0.095 * (1 - frac * 0.78)),
      color: isCenter ? (frac < 0.28 ? '#ffebbf' : '#ff9448') : '#d4e6f7',
      emit: isCenter ? 1.35 * (1 - frac * 0.65) : 0.75 * (1 - frac * 0.7),
      brush: isCenter ? (i % 3 === 0 ? 'dryFlat' : 'round') : 'liner',
      facing: STROKE_FACING.RIBBON,
      unlit: true,
      nofog: false,
      motion: STROKE_MOTION.SWIRL,
      body: isCenter && frac < 0.35 ? STROKE_BODY.GOLD_LEAF : STROKE_BODY.STANDARD,
      bend: (rng() - 0.5) * 0.12,
      sway: 0.35,
      delay: 0.01,
      seed: rng(),
    })
  }

  // ==================== 9. PAINTERLY AMBIENT FLIGHT MOTES ====================
  const motesBuilder = new StrokeBuilder(GLIDER_MOTE_COUNT)
  const moteSpecs = []
  for (let i = 0; i < GLIDER_MOTE_COUNT; i++) {
    let lx = (rng() - 0.5) * 38
    let ly = (rng() - 0.5) * 22
    const lz = (rng() - 0.5) * 44 - 4
    if (Math.hypot(lx, ly) < 3.6) {
      lx += lx >= 0 ? 3.8 : -3.8
    }
    const lenScale = 0.55 + rng() * 0.75
    const bright = 0.45 + rng() * 0.55
    moteSpecs.push({ lx, ly, lz, lenScale, bright })
    motesBuilder.addStroke({
      pos: [lx, ly, lz],
      dir: [0, 0, 1],
      normal: [0, 1, 0],
      len: 0.35 * lenScale,
      wid: 0.065,
      color: i % 3 === 0 ? '#ffe4bd' : '#d6e4f2',
      emit: 0.95,
      brush: i % 2 === 0 ? 'liner' : 'dot',
      facing: STROKE_FACING.RIBBON,
      unlit: true,
      delay: 0.01,
      seed: rng(),
    })
  }

  // ==================== 10. HARMONIC PULSE RIPPLE RINGS & KOMOREBI DABS ====================
  const buildPulseRing = (count, innerR, outerR, brushList, widthScale, rSeed) => {
    const b = new StrokeBuilder(count)
    const rRng = createSeededRng(rSeed)
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (rRng() - 0.5) * 0.08
      const r = innerR + rRng() * (outerR - innerR)
      const px = Math.cos(ang) * r
      const pz = Math.sin(ang) * r
      const arcLen = ((Math.PI * 2 * r) / count) * 1.48
      b.addStroke({
        pos: [px, (rRng() - 0.5) * 0.03, pz],
        partId: GLIDER_PART_IDS.PULSE_RING,
        dir: [-Math.sin(ang), 0, Math.cos(ang)],
        normal: [0, 1, 0],
        len: arcLen,
        wid: widthScale * (0.78 + rRng() * 0.44),
        color: i % 3 === 0 ? '#fff0d8' : '#cce4f5',
        emit: 1.35,
        brush: brushList[i % brushList.length],
        facing: STROKE_FACING.SURFACE,
        unlit: true,
        body: i % 4 === 0 ? STROKE_BODY.GOLD_LEAF : STROKE_BODY.WATER,
        motion: STROKE_MOTION.SWIRL,
        bend: 0.14,
        sway: 0.25,
        delay: 0.01,
        seed: rRng(),
      })
    }
    return b
  }

  const pulsePrimaryBuilder = buildPulseRing(72, 0.88, 1.0, ['liner', 'dryRound', 'wash'], 0.095, seed + 701)
  const pulseEchoBuilder = buildPulseRing(52, 0.62, 0.72, ['dryRound', 'wash'], 0.068, seed + 733)

  const pulseMotesBuilder = new StrokeBuilder(64)
  for (let i = 0; i < 64; i++) {
    const ang = (i / 64) * Math.PI * 2 + (rng() - 0.5) * 0.2
    const rad = 0.56 + rng() * 0.44
    const y = (rng() - 0.5) * 0.3
    pulseMotesBuilder.addStroke({
      pos: [Math.cos(ang) * rad, y, Math.sin(ang) * rad],
      partId: GLIDER_PART_IDS.PULSE_RING,
      dir: [1, 0, 0],
      normal: [0, 0, 1],
      len: 0.045 + rng() * 0.04,
      wid: 0.045 + rng() * 0.04,
      color: i % 2 === 0 ? '#fff0d4' : '#c6e4fa',
      emit: 1.45,
      brush: i % 3 === 0 ? 'dab' : 'dot',
      facing: STROKE_FACING.BILLBOARD,
      unlit: true,
      motion: STROKE_MOTION.SWIRL,
      sway: 0.35 + rng() * 0.3,
      delay: 0.01,
      seed: rng(),
    })
  }

  const hullSolidGeo = hullSolid.buildGeometry()
  const hullGlowGeo = hullGlow.buildGeometry()
  const portalStreamsGeo = portalStreamsBuilder.buildGeometry()
  const trailsGeo = trailsBuilder.buildGeometry()
  const motesGeo = motesBuilder.buildGeometry()
  const pulsePrimaryGeo = pulsePrimaryBuilder.buildGeometry()
  const pulseEchoGeo = pulseEchoBuilder.buildGeometry()
  const pulseMotesGeo = pulseMotesBuilder.buildGeometry()

  // Large world-space bounding spheres for dynamically updated world-space geometries
  trailsGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 600)
  motesGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 600)
  pulsePrimaryGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 160)
  pulseEchoGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 160)
  pulseMotesGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 160)

  return {
    hullSolidGeo,
    hullGlowGeo,
    portalStreamsGeo,
    trailsGeo,
    motesGeo,
    moteSpecs,
    pulsePrimaryGeo,
    pulseEchoGeo,
    pulseMotesGeo,
    counts: {
      hullSolid: hullSolid.count,
      hullGlow: hullGlow.count,
      portalStreams: portalStreamsBuilder.count,
      trails: trailsBuilder.count,
      motes: motesBuilder.count,
      pulse: pulsePrimaryBuilder.count + pulseEchoBuilder.count + pulseMotesBuilder.count,
      total:
        hullSolid.count +
        hullGlow.count +
        portalStreamsBuilder.count +
        trailsBuilder.count +
        motesBuilder.count +
        pulsePrimaryBuilder.count +
        pulseEchoBuilder.count +
        pulseMotesBuilder.count,
    },
  }
}
