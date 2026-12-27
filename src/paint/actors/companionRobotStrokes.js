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

export const ROBOT_PART_IDS = Object.freeze({
  HEAD: 1,
  TORSO: 2,
  LEFT_ARM: 3,
  RIGHT_ARM: 4,
  HOVER_WAVE: 5,
  REACT_WAVE: 6,
})

export const ROBOT_SCALE = 1.48

function createSquircleWaveCurve(radius, waveAmp = 0.055, count = 48) {
  const pts = []
  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2
    const c = Math.cos(theta)
    const s = Math.sin(theta)
    const sx = Math.sign(c) * Math.pow(Math.abs(c), 0.64)
    const sz = Math.sign(s) * Math.pow(Math.abs(s), 0.64)
    const wy = Math.sin(theta * 2.0 + 0.4) * waveAmp
    pts.push(new THREE.Vector3(sx * radius, wy, sz * radius))
  }
  return new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.5)
}

function createRobotTorsoTemplateGeometry() {
  const pts = []
  const steps = 28
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    let r = 0
    let y = 0
    if (t <= 0.18) {
      const u = t / 0.18
      const ang = u * (Math.PI * 0.5)
      r = Math.sin(ang) * 0.66
      y = -1.08 + (1.0 - Math.cos(ang)) * 0.34
    } else if (t <= 0.82) {
      const u = (t - 0.18) / 0.64
      const bulge = Math.sin(u * Math.PI) * 0.14
      r = 0.66 + u * 0.34 + bulge
      y = -0.74 + u * 1.48
    } else {
      const u = (t - 0.82) / 0.18
      const ang = u * (Math.PI * 0.5)
      r = 0.44 + Math.cos(ang) * 0.56
      y = 0.74 + Math.sin(ang) * 0.32
    }
    pts.push(new THREE.Vector2(Math.max(0.001, r), y))
  }
  const geo = new THREE.LatheGeometry(pts, 36)
  geo.computeVertexNormals()
  return geo
}

function createGoggleBezelTemplateGeometry() {
  const pts = [
    new THREE.Vector2(0.01, -0.08),
    new THREE.Vector2(0.28, -0.08),
    new THREE.Vector2(0.32, -0.02),
    new THREE.Vector2(0.31, 0.11),
    new THREE.Vector2(0.25, 0.15),
    new THREE.Vector2(0.20, 0.12),
    new THREE.Vector2(0.18, 0.04),
  ]
  const geo = new THREE.LatheGeometry(pts, 24)
  geo.rotateX(Math.PI / 2)
  geo.computeVertexNormals()
  return geo
}

function composeMat4(pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
    new THREE.Vector3(...scale)
  )
}

function stampPartId(builder, startCount, partId) {
  for (let i = startCount; i < builder.count; i++) {
    builder._aPosPart[i * 4 + 3] = partId
  }
}

/**
 * Pure deterministic fine-brush sculptural Stroke Cloud builder for the Companion Robot.
 * Zero untextured PBR plastic: every articulated part (`head`, `torso`, `leftArm`, `rightArm`)
 * is sculpted out of fine-scale form-following `flat`, `liner`, and `dab` strokes over a darker
 * underpainted core, accompanied by painted cyan-ivory squircle hover & Q&A reaction ripple rings.
 */
export function buildCompanionRobotStrokeClouds({ seed = 7301, portalClip = true } = {}) {
  const rng = createSeededRng(seed)

  // ==================== 1. HEAD SUB-CLOUD (ovoid bone-ceramic head, visor, optics, ear cups, goggles) ====================
  const headSolid = new StrokeBuilder(1400)
  const headGlow = new StrokeBuilder(220)

  // Main ovoid pill head in warm bone-ceramic brushwork (under + main + highlight dabs)
  const headSphere = new THREE.SphereGeometry(0.96, 32, 24)
  const headMat4 = composeMat4([0, 0, 0], [0, 0, 0], [1.24, 0.92, 1.0])
  scatterSurfaceStrokes(headSolid, headSphere, {
    count: 420,
    seed: seed + 11,
    brush: ['flat', 'round', 'dab'],
    underBrush: 'flat',
    topBrush: 'dab',
    lengthRange: [0.22, 0.42],
    widthRatio: 0.46,
    facing: STROKE_FACING.SURFACE,
    flowMode: 'contour',
    passes: { under: true, top: true, underScale: 1.55, topScale: 0.52 },
    transform: headMat4,
    origin: [0, 0, 0],
    frontRadius: 3.2,
    portalClip,
    lift: 0.012,
    bendRange: [-0.1, 0.1],
    colorFn: (p, n, r) => {
      // Sculptural warm ivory top -> cool ceramic porcelain shadow underside
      if (n.y > 0.45) return r() > 0.45 ? '#f5f0e6' : '#ebe4d8'
      if (n.y < -0.35) return r() > 0.5 ? '#c6c2bd' : '#b7b4b2'
      return r() > 0.5 ? '#e6e0d5' : '#d8d2c8'
    },
  })
  headSphere.dispose()

  // Recessed charcoal-slate front visor face mask
  const visorGeo = new THREE.SphereGeometry(0.82, 26, 18)
  const visorMat4 = composeMat4([0, -0.04, 0.84], [0, 0, 0], [0.96, 0.56, 0.24])
  scatterSurfaceStrokes(headSolid, visorGeo, {
    count: 145,
    seed: seed + 29,
    palette: ['#222736', '#2c3345', '#363f54', '#1b202c'],
    brush: ['flat', 'liner'],
    underBrush: 'flat',
    lengthRange: [0.16, 0.32],
    widthRatio: 0.44,
    facing: STROKE_FACING.SURFACE,
    flowMode: 'contour',
    passes: { under: true, top: false, underScale: 1.48 },
    transform: visorMat4,
    origin: [0, 0, 0.8],
    frontRadius: 2.6,
    portalClip,
    lift: 0.014,
  })
  visorGeo.dispose()

  // Fine calligraphic liner rim tracing the visor perimeter
  const visorRimPts = []
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2
    visorRimPts.push(new THREE.Vector3(Math.cos(a) * 0.78, -0.04 + Math.sin(a) * 0.45, 0.94))
  }
  const visorRimCurve = new THREE.CatmullRomCurve3(visorRimPts, true)
  scatterCurveStrokes(headSolid, visorRimCurve, {
    count: 34,
    seed: seed + 43,
    palette: ['#1a1f2b', '#445069'],
    brush: 'liner',
    lengthScale: 1.45,
    width: 0.045,
    jitterRadius: 0.008,
    facing: STROKE_FACING.RIBBON,
    emit: 0.0,
    unlit: false,
    motion: STROKE_MOTION.NONE,
    portalClip,
    bendAmp: 0.04,
  })

  // Two expressive glowing cyan-ivory optic eyes inside visor + delicate Halo shimmer
  for (const ex of [-0.3, 0.3]) {
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * Math.PI * 2
      headGlow.addStroke({
        pos: [ex + Math.cos(ang) * 0.02, -0.02 + Math.sin(ang) * 0.025, 1.05],
        dir: [Math.cos(ang), Math.sin(ang), 0],
        normal: [0, 0, 1],
        len: 0.14 + rng() * 0.05,
        wid: 0.13 + rng() * 0.04,
        color: k === 0 ? '#ffffff' : '#c6f1ff',
        emit: 1.6,
        brush: k === 0 ? 'dot' : 'dab',
        facing: STROKE_FACING.BILLBOARD,
        unlit: true,
        portalClip,
        delay: 0.02,
        seed: rng(),
      })
    }
  }

  // Left & right sculpted ear-cup domes (charcoal-slate housing + bone-ceramic outer cap)
  const earGeo = new THREE.SphereGeometry(0.42, 20, 16)
  const capGeo = new THREE.SphereGeometry(0.36, 18, 14)
  for (const side of [-1, 1]) {
    const earMat4 = composeMat4([side * 1.15, -0.03, -0.02], [0, 0, 0], [0.52, 0.94, 0.94])
    scatterSurfaceStrokes(headSolid, earGeo, {
      count: 68,
      seed: seed + (side > 0 ? 71 : 83),
      palette: ['#2e3445', '#3a4256', '#465066'],
      brush: ['flat', 'dab'],
      lengthRange: [0.15, 0.28],
      widthRatio: 0.46,
      facing: STROKE_FACING.SURFACE,
      flowMode: 'contour',
      passes: { under: true, top: false, underScale: 1.45 },
      transform: earMat4,
      portalClip,
      lift: 0.012,
    })

    const capMat4 = composeMat4([side * 1.29, -0.03, -0.02], [0, 0, 0], [0.32, 0.68, 0.68])
    scatterSurfaceStrokes(headSolid, capGeo, {
      count: 40,
      seed: seed + (side > 0 ? 97 : 107),
      palette: ['#e5dfd5', '#d7d0c5', '#f2ece1'],
      brush: ['flat', 'dab'],
      lengthRange: [0.12, 0.24],
      widthRatio: 0.48,
      facing: STROKE_FACING.SURFACE,
      flowMode: 'contour',
      passes: { under: false, top: true, topScale: 0.55 },
      transform: capMat4,
      portalClip,
      lift: 0.014,
    })
  }
  earGeo.dispose()
  capGeo.dispose()

  // Twin brow/forehead optical sensor goggles with glowing cyan-ivory liner rims
  const bezelGeo = createGoggleBezelTemplateGeometry()
  const lensGeo = new THREE.SphereGeometry(0.21, 18, 14)
  for (const side of [-1, 1]) {
    const gPos = [side * 0.46, 0.72, 0.44]
    const gRot = [-0.56, side * 0.24, -side * 0.14]
    const gMat4 = composeMat4(gPos, gRot, [1, 1, 1])
    scatterSurfaceStrokes(headSolid, bezelGeo, {
      count: 52,
      seed: seed + (side > 0 ? 131 : 149),
      palette: ['#272d3d', '#333b4e', '#404a61'],
      brush: ['flat', 'liner'],
      lengthRange: [0.12, 0.22],
      widthRatio: 0.46,
      facing: STROKE_FACING.SURFACE,
      flowMode: 'contour',
      passes: { under: true, top: false, underScale: 1.4 },
      transform: gMat4,
      portalClip,
      lift: 0.01,
    })

    // Smoked optical glass lens dome
    const lensLocalMat = composeMat4([0, 0, 0.06], [0, 0, 0], [1, 1, 0.52])
    const lensWorldMat = gMat4.clone().multiply(lensLocalMat)
    scatterSurfaceStrokes(headSolid, lensGeo, {
      count: 28,
      seed: seed + (side > 0 ? 163 : 179),
      palette: ['#101b29', '#192a3d', '#28455e'],
      brush: ['round', 'dab'],
      lengthRange: [0.1, 0.18],
      widthRatio: 0.5,
      facing: STROKE_FACING.SURFACE,
      flowMode: 'contour',
      passes: { under: false, top: false },
      transform: lensWorldMat,
      portalClip,
      lift: 0.012,
    })

    // Luminous cyan-ivory glowing goggle rim ring
    const rimPts = []
    const vTmp = new THREE.Vector3()
    for (let k = 0; k < 20; k++) {
      const a = (k / 20) * Math.PI * 2
      vTmp.set(Math.cos(a) * 0.245, Math.sin(a) * 0.245, 0.14).applyMatrix4(gMat4)
      rimPts.push(vTmp.clone())
    }
    const rimCurve = new THREE.CatmullRomCurve3(rimPts, true)
    scatterCurveStrokes(headGlow, rimCurve, {
      count: 22,
      seed: seed + (side > 0 ? 191 : 199),
      palette: ['#6acbf5', '#c8f2ff', '#f5ebd6'],
      brush: 'liner',
      lengthScale: 1.55,
      width: 0.055,
      jitterRadius: 0.005,
      facing: STROKE_FACING.RIBBON,
      emit: 1.45,
      unlit: true,
      body: STROKE_BODY.GOLD_LEAF,
      motion: STROKE_MOTION.NONE,
      portalClip,
      bendAmp: 0.03,
    })
  }
  bezelGeo.dispose()
  lensGeo.dispose()

  stampPartId(headSolid, 0, ROBOT_PART_IDS.HEAD)
  stampPartId(headGlow, 0, ROBOT_PART_IDS.HEAD)

  // ==================== 2. TORSO & NECK COLLAR SUB-CLOUD ====================
  const torsoSolid = new StrokeBuilder(1100)
  const torsoGlow = new StrokeBuilder(120)

  // Matte charcoal-slate neck joint cylinder at y = 0.86
  const neckGeo = new THREE.CylinderGeometry(0.48, 0.54, 0.34, 24)
  scatterSurfaceStrokes(torsoSolid, neckGeo, {
    count: 64,
    seed: seed + 223,
    palette: ['#242a38', '#30384a', '#3b455b'],
    brush: ['flat', 'liner'],
    lengthRange: [0.16, 0.28],
    widthRatio: 0.44,
    facing: STROKE_FACING.SURFACE,
    flowMode: 'contour',
    passes: { under: true, top: false, underScale: 1.45 },
    transform: composeMat4([0, 0.86, 0]),
    portalClip,
    lift: 0.01,
  })
  neckGeo.dispose()

  // Glowing cyan-blue neck collar seam at y = 0.88
  const collarPts = []
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2
    collarPts.push(new THREE.Vector3(Math.cos(a) * 0.57, 0.88, Math.sin(a) * 0.57))
  }
  const collarCurve = new THREE.CatmullRomCurve3(collarPts, true)
  scatterCurveStrokes(torsoGlow, collarCurve, {
    count: 34,
    seed: seed + 239,
    palette: ['#5ab8e8', '#a8e6ff', '#f2f9ff'],
    brush: 'liner',
    lengthScale: 1.55,
    width: 0.085,
    jitterRadius: 0.008,
    facing: STROKE_FACING.RIBBON,
    emit: 1.4,
    unlit: true,
    body: STROKE_BODY.GOLD_LEAF,
    motion: STROKE_MOTION.SWIRL,
    portalClip,
    sway: 0.25,
  })

  // Smooth tapered ceramic capsule torso at y = -0.18
  const torsoGeo = createRobotTorsoTemplateGeometry()
  scatterSurfaceStrokes(torsoSolid, torsoGeo, {
    count: 420,
    seed: seed + 257,
    brush: ['flat', 'round', 'dab'],
    underBrush: 'flat',
    topBrush: 'dab',
    lengthRange: [0.22, 0.44],
    widthRatio: 0.46,
    facing: STROKE_FACING.SURFACE,
    flowMode: 'contour',
    passes: { under: true, top: true, underScale: 1.55, topScale: 0.52 },
    transform: composeMat4([0, -0.18, 0]),
    origin: [0, 0, 0],
    frontRadius: 3.4,
    portalClip,
    lift: 0.012,
    colorFn: (p, n, r) => {
      if (p.y < -0.92) return r() > 0.5 ? '#2f3647' : '#3a4257'
      if (n.y > 0.35) return r() > 0.45 ? '#f2ede3' : '#e6e0d5'
      return r() > 0.5 ? '#dfd9ce' : '#cfc9bf'
    },
  })
  torsoGeo.dispose()

  // Delicate minimalist charcoal chest panel contour
  const chestGeo = new THREE.SphereGeometry(0.68, 18, 14)
  scatterSurfaceStrokes(torsoSolid, chestGeo, {
    count: 36,
    seed: seed + 277,
    palette: ['#2e3546', '#3d465b', '#4d5870'],
    brush: ['flat', 'liner'],
    lengthRange: [0.14, 0.24],
    widthRatio: 0.44,
    facing: STROKE_FACING.SURFACE,
    flowMode: 'contour',
    passes: { under: false, top: false },
    transform: composeMat4([0, 0.08, 0.93], [0, 0, 0], [0.42, 0.22, 0.12]),
    portalClip,
    lift: 0.015,
  })
  chestGeo.dispose()

  stampPartId(torsoSolid, 0, ROBOT_PART_IDS.TORSO)
  stampPartId(torsoGlow, 0, ROBOT_PART_IDS.TORSO)

  // ==================== 3. LEFT & RIGHT ARTICULATED PADDLE ARMS ====================
  const buildArmCloud = (side, partId, armSeed) => {
    const armBuilder = new StrokeBuilder(320)
    const armCapsule = new THREE.CapsuleGeometry(0.25, 0.86, 12, 18)
    scatterSurfaceStrokes(armBuilder, armCapsule, {
      count: 115,
      seed: armSeed,
      brush: ['flat', 'round', 'dab'],
      underBrush: 'flat',
      topBrush: 'dab',
      lengthRange: [0.18, 0.34],
      widthRatio: 0.46,
      facing: STROKE_FACING.SURFACE,
      flowMode: 'up',
      passes: { under: true, top: true, underScale: 1.5, topScale: 0.52 },
      transform: composeMat4([0, 0, 0], [0, 0, 0], [0.82, 1.0, 0.68]),
      portalClip,
      lift: 0.01,
      colorFn: (_p, n, r) => (n.y > 0.25 ? '#efeae0' : r() > 0.5 ? '#e0dad0' : '#ccc6bc'),
    })
    armCapsule.dispose()

    // Charcoal shoulder pivot cap
    const shoulderGeo = new THREE.SphereGeometry(0.24, 14, 12)
    scatterSurfaceStrokes(armBuilder, shoulderGeo, {
      count: 24,
      seed: armSeed + 31,
      palette: ['#2e3545', '#3b4358', '#485269'],
      brush: ['flat', 'dab'],
      lengthRange: [0.1, 0.18],
      widthRatio: 0.5,
      facing: STROKE_FACING.SURFACE,
      flowMode: 'contour',
      passes: { under: false, top: false },
      transform: composeMat4([-side * 0.08, 0.36, 0], [0, 0, 0], [0.55, 0.62, 0.55]),
      portalClip,
      lift: 0.012,
    })
    shoulderGeo.dispose()

    stampPartId(armBuilder, 0, partId)
    return armBuilder
  }

  const leftArmBuilder = buildArmCloud(-1, ROBOT_PART_IDS.LEFT_ARM, seed + 311)
  const rightArmBuilder = buildArmCloud(1, ROBOT_PART_IDS.RIGHT_ARM, seed + 347)

  // ==================== 4. THREE STACKED PAINTED SQUIRCLE HOVER RIPPLE RINGS ====================
  const waveSpecs = [
    { radius: 0.92, width: 0.095, waveAmp: 0.048, count: 44 },
    { radius: 0.76, width: 0.085, waveAmp: 0.056, count: 38 },
    { radius: 0.58, width: 0.075, waveAmp: 0.042, count: 32 },
  ]
  const hoverWaveBuilders = waveSpecs.map((spec, idx) => {
    const b = new StrokeBuilder(spec.count * 2)
    const curve = createSquircleWaveCurve(spec.radius, spec.waveAmp, 48)
    scatterCurveStrokes(b, curve, {
      count: spec.count,
      seed: seed + 410 + idx * 37,
      palette: ['#5ab8e8', '#8ad6fa', '#e6f7ff', '#62c0ee'],
      brush: idx % 2 === 0 ? 'liner' : 'round',
      lengthScale: 1.62,
      width: spec.width,
      jitterRadius: 0.012,
      facing: STROKE_FACING.RIBBON,
      emit: 1.35,
      unlit: true,
      body: STROKE_BODY.WATER,
      motion: STROKE_MOTION.SWIRL,
      portalClip,
      bendAmp: 0.06,
      sway: 0.35 + idx * 0.12,
    })
    stampPartId(b, 0, ROBOT_PART_IDS.HOVER_WAVE)
    return b
  })

  // ==================== 5. EXPANDING Q&A REACTION RIPPLE RING ====================
  const reactWaveBuilder = new StrokeBuilder(64)
  const reactCurve = createSquircleWaveCurve(0.96, 0.04, 48)
  scatterCurveStrokes(reactWaveBuilder, reactCurve, {
    count: 48,
    seed: seed + 557,
    palette: ['#bfefff', '#fff2dc', '#7cd4ff'],
    brush: 'liner',
    lengthScale: 1.65,
    width: 0.11,
    jitterRadius: 0.014,
    facing: STROKE_FACING.RIBBON,
    emit: 1.65,
    unlit: true,
    body: STROKE_BODY.WATER,
    motion: STROKE_MOTION.SWIRL,
    portalClip,
    bendAmp: 0.05,
    sway: 0.5,
  })
  stampPartId(reactWaveBuilder, 0, ROBOT_PART_IDS.REACT_WAVE)

  const headSolidGeo = headSolid.buildGeometry()
  const headGlowGeo = headGlow.buildGeometry()
  const torsoSolidGeo = torsoSolid.buildGeometry()
  const torsoGlowGeo = torsoGlow.buildGeometry()
  const leftArmGeo = leftArmBuilder.buildGeometry()
  const rightArmGeo = rightArmBuilder.buildGeometry()
  const hoverWaveGeos = hoverWaveBuilders.map((b) => b.buildGeometry())
  const reactWaveGeo = reactWaveBuilder.buildGeometry()

  return {
    headSolidGeo,
    headGlowGeo,
    torsoSolidGeo,
    torsoGlowGeo,
    leftArmGeo,
    rightArmGeo,
    hoverWaveGeos,
    reactWaveGeo,
    counts: {
      head: headSolid.count + headGlow.count,
      torso: torsoSolid.count + torsoGlow.count,
      leftArm: leftArmBuilder.count,
      rightArm: rightArmBuilder.count,
      hoverWaves: hoverWaveBuilders.reduce((sum, b) => sum + b.count, 0),
      reactWave: reactWaveBuilder.count,
      total:
        headSolid.count +
        headGlow.count +
        torsoSolid.count +
        torsoGlow.count +
        leftArmBuilder.count +
        rightArmBuilder.count +
        hoverWaveBuilders.reduce((sum, b) => sum + b.count, 0) +
        reactWaveBuilder.count,
    },
  }
}
