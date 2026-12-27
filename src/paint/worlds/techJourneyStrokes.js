import * as THREE from 'three'
import { frontAt } from '../paintStyleStore.js'
import { patchMaterialForMRT } from '../mrtMaterialPatch.js'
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
import { fbm3, ridged3 } from './originsStrokes.js'

export const TECH_FRONT_ORIGIN = Object.freeze([0.4, 2.2, 0.2])
export const TECH_FRONT_RADIUS = 32.0
export const TECH_HORIZON_SUN_POS = Object.freeze([13.8, 2.35, -22.0])
export const TECH_HERO_PORTAL_POS = Object.freeze([0.4, 4.9, 0.2])
export const TECH_HERO_PORTAL_ROT = Object.freeze([0.07, -0.14, -0.11])

export const CODE_TOKENS = Object.freeze([
  '{ }', '=>', 'fn', 'const', 'gl_Position', '∫', 'λ', '∑',
  '01', '[]', 'vec3', 'return', 'async', 'mat4', '∂/∂t', 'shader',
  'React', 'THREE', 'GLSL', 'SQL', 'RAG', '0xFF', '∇·v', 'float',
  'uTime', 'mix()', 'dot()', 'map()', 'import', 'class', 'for()', '//',
])

function smoothstep(edge0, edge1, x) {
  if (edge0 === edge1) return x < edge0 ? 0 : 1
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

/**
 * Unified continuous sunset desert-dune heightfield across inner meadow AND outer horizon plain (zero seam).
 */
export function sampleTechDuneHeight(x, z) {
  const rad = Math.hypot(x, z)
  const centerDune =
    Math.sin(x * 0.19 + 0.5) * Math.cos(z * 0.17 - 0.3) * 0.72 +
    (fbm3(x * 0.17 + 4.1, 0.8, z * 0.17 - 2.2, 4) - 0.46) * 1.28
  const broadDune =
    Math.sin(x * 0.085 + z * 0.038 + 0.4) * 0.86 +
    Math.cos(x * 0.048 - z * 0.072 - 0.6) * 0.7 +
    (fbm3(x * 0.062 + 2.3, 0.35, z * 0.062 - 1.7, 3) - 0.46) * 1.85
  const outerMix = smoothstep(8.0, 22.0, rad)
  const baseDune = centerDune * (1.0 - outerMix * 0.45) + broadDune * (0.28 + outerMix * 0.72)
  const backHorizonRidge = smoothstep(-4.0, -36.0, z) * (1.85 + Math.sin(x * 0.095 + 1.1) * 0.74)
  const sideDuneLift = smoothstep(16.0, 42.0, Math.abs(x)) * 0.62
  const frontApronDrop = smoothstep(14.0, 34.0, z) * 0.52
  return baseDune + backHorizonRidge + sideDuneLift - frontApronDrop
}

function sampleTechDuneNormal(x, z) {
  const eps = 0.35
  const hL = sampleTechDuneHeight(x - eps, z)
  const hR = sampleTechDuneHeight(x + eps, z)
  const hD = sampleTechDuneHeight(x, z - eps)
  const hU = sampleTechDuneHeight(x, z + eps)
  const nx = hL - hR
  const ny = 2.0 * eps
  const nz = hD - hU
  const len = Math.hypot(nx, ny, nz) || 1
  return [nx / len, ny / len, nz / len]
}

function createTempChiseledBoulderGeo(radius = 1.0, seed = 77, flattenY = 0.62) {
  const geo = new THREE.IcosahedronGeometry(radius, 2)
  const rng = createSeededRng(seed * 7919 + 101)
  const planes = []
  for (let p = 0; p < 9; p++) {
    const th = rng() * Math.PI * 2
    const ph = Math.acos(2 * rng() - 1)
    planes.push({
      nx: Math.sin(ph) * Math.cos(th),
      ny: Math.cos(ph),
      nz: Math.sin(ph) * Math.sin(th),
      d: radius * (0.58 + rng() * 0.24),
    })
  }
  const pos = geo.attributes.position
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const dir = v.clone().normalize()
    const crag = ridged3(dir.x * 2.8 + seed, dir.y * 2.8, dir.z * 2.8 - seed, 2)
    v.copy(dir).multiplyScalar(radius * (0.78 + crag * 0.3))
    for (let p = 0; p < planes.length; p++) {
      const pl = planes[p]
      const proj = v.x * pl.nx + v.y * pl.ny + v.z * pl.nz
      if (proj > pl.d) {
        const d = (proj - pl.d) * 0.9
        v.x -= pl.nx * d
        v.y -= pl.ny * d
        v.z -= pl.nz * d
      }
    }
    pos.setXYZ(i, v.x, v.y * flattenY, v.z)
  }
  pos.needsUpdate = true
  geo.computeVertexNormals()
  return geo
}

function createTempFrameGeometry(outerW, outerH, borderW, depth = 0.68, bevel = 0.08, cr = 0.06) {
  const hw = outerW * 0.5
  const hh = outerH * 0.5
  const shape = new THREE.Shape()
  shape.moveTo(-hw + cr, -hh)
  shape.lineTo(hw - cr, -hh)
  shape.quadraticCurveTo(hw, -hh, hw, -hh + cr)
  shape.lineTo(hw, hh - cr)
  shape.quadraticCurveTo(hw, hh, hw - cr, hh)
  shape.lineTo(-hw + cr, hh)
  shape.quadraticCurveTo(-hw, hh, -hw, hh - cr)
  shape.lineTo(-hw, -hh + cr)
  shape.quadraticCurveTo(-hw, -hh, -hw + cr, -hh)

  const ihw = hw - borderW
  const ihh = hh - borderW
  const icr = Math.min(cr * 0.65, borderW * 0.25)
  const hole = new THREE.Path()
  hole.moveTo(-ihw + icr, -ihh)
  hole.lineTo(-ihw, -ihh + icr)
  hole.lineTo(-ihw, ihh - icr)
  hole.quadraticCurveTo(-ihw, ihh, -ihw + icr, ihh)
  hole.lineTo(ihw - icr, ihh)
  hole.quadraticCurveTo(ihw, ihh, ihw, ihh - icr)
  hole.lineTo(ihw, -ihh + icr)
  hole.quadraticCurveTo(ihw, -ihh, ihw - icr, -ihh)
  hole.lineTo(-ihw + icr, -ihh)
  shape.holes.push(hole)

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.72,
    bevelSegments: 2,
    curveSegments: 6,
  })
  geo.center()
  geo.computeVertexNormals()
  return geo
}

/**
 * Builds the 5 S-curve 3D code river splines piercing the upper-middle hero crystal portal aperture.
 */
export function createTechCodeStreamCurves() {
  const mainRiverPts = [
    new THREE.Vector3(-15.5, 4.95, -4.6),
    new THREE.Vector3(-10.2, 5.2, -3.4),
    new THREE.Vector3(-5.2, 5.55, -1.6),
    new THREE.Vector3(0.4, 5.8, 0.2),
    new THREE.Vector3(5.6, 5.45, -1.4),
    new THREE.Vector3(10.8, 5.25, -3.0),
    new THREE.Vector3(15.8, 5.85, -1.8),
  ]
  const mainCurve = new THREE.CatmullRomCurve3(mainRiverPts, false, 'catmullrom', 0.5)

  const buildOffset = (dy, dz, freq) =>
    new THREE.CatmullRomCurve3(
      mainRiverPts.map(
        (p, idx) =>
          new THREE.Vector3(
            p.x,
            p.y + dy + Math.sin(idx * freq) * 0.11,
            p.z + dz + Math.cos(idx * freq * 0.85) * 0.14
          )
      ),
      false,
      'catmullrom',
      0.5
    )

  return [
    mainCurve,
    buildOffset(0.28, -0.18, 1.05),
    buildOffset(-0.26, 0.18, 1.15),
    buildOffset(0.14, 0.2, 0.9),
    buildOffset(-0.14, -0.18, 1.0),
  ]
}

/**
 * Deterministic 105-item 3D code glyph stream layout gliding cleanly through the hero crystal portal.
 */
export function createCodeGlyphItems(count = 105, seed = 20419) {
  const rng = createSeededRng(seed)
  const tileUvs = new Float32Array(count * 2)
  const colorMixes = new Float32Array(count)
  const items = []

  for (let i = 0; i < count; i++) {
    const tokenIdx = i % CODE_TOKENS.length
    const col = tokenIdx % 8
    const row = Math.floor(tokenIdx / 8)
    tileUvs[i * 2] = col / 8
    tileUvs[i * 2 + 1] = 1.0 - (row + 1) / 4
    colorMixes[i] = rng()

    items.push({
      token: CODE_TOKENS[tokenIdx],
      t0: i / count + (rng() - 0.5) * 0.008,
      speed: 0.025 + rng() * 0.018,
      curveIdx: i % 5,
      lateralY: (rng() - 0.5) * 0.32,
      lateralZ: (rng() - 0.5) * 0.42,
      scale: 0.66 + rng() * 0.44,
      wobblePhase: rng() * Math.PI * 2,
    })
  }

  return { count, tileUvs, colorMixes, items }
}

/**
 * Synthesizes the crisp 2048x1024 8x4 code glyph atlas texture in browser environments.
 */
export function createCodeGlyphAtlasTexture() {
  if (typeof document === 'undefined') return null
  const atlasW = 2048
  const atlasH = 1024
  const cols = 8
  const rows = 4
  const cellW = atlasW / cols
  const cellH = atlasH / rows

  const canvas = document.createElement('canvas')
  canvas.width = atlasW
  canvas.height = atlasH
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, atlasW, atlasH)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  for (let i = 0; i < CODE_TOKENS.length; i++) {
    const token = CODE_TOKENS[i]
    const col = i % cols
    const row = Math.floor(i / cols)
    const cx = col * cellW + cellW * 0.5
    const cy = row * cellH + cellH * 0.5
    const fontSize = token.length >= 7 ? 38 : token.length >= 4 ? 54 : 74

    ctx.font = `700 ${fontSize}px "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, monospace`
    ctx.save()
    ctx.shadowColor = 'rgba(130, 245, 228, 0.65)'
    ctx.shadowBlur = 4
    ctx.fillStyle = 'rgba(235, 255, 252, 0.96)'
    ctx.fillText(token, cx, cy)
    ctx.restore()

    ctx.fillStyle = '#ffffff'
    ctx.fillText(token, cx, cy)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.anisotropy = 8
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

/**
 * Creates the MRT `pass`-flagged ShaderMaterial (`gAux.b = -1.0`) for Technical Journey's
 * 3D code glyph cards so code characters stay 100% razor-crisp without impasto smear or bloom washout.
 */
export function createCodeGlyphPassMaterial(atlasTexture = null) {
  const mat = new THREE.ShaderMaterial({
    name: 'tech-code-glyph-pass',
    uniforms: {
      uAtlas: { value: atlasTexture },
      uAwaken: { value: 0.0 },
      uDistFade: { value: 1.0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    vertexShader: /* glsl */ `
      attribute vec2 aTileUv;
      attribute float aColorMix;
      varying vec2 vAtlasUv;
      varying float vColorMix;
      varying vec3 vLocalPos;
      void main() {
        vAtlasUv = aTileUv + vec2(uv.x / 8.0, uv.y / 4.0);
        vColorMix = aColorMix;
        vec4 lp = instanceMatrix * vec4(position, 1.0);
        vLocalPos = lp.xyz;
        vec4 wp = modelMatrix * lp;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      uniform float uAwaken;
      uniform float uDistFade;
      varying vec2 vAtlasUv;
      varying float vColorMix;
      varying vec3 vLocalPos;
      void main() {
        vec4 tex = texture2D(uAtlas, vAtlasUv);

        // Crisp alpha cutoff so empty card padding discards cleanly without overwriting background gAux
        float focalDist = length((vLocalPos - vec3(0.4, 5.8, 0.2)) * vec3(0.88, 1.0, 1.15));
        float dofFocus = 1.0 - smoothstep(2.4, 10.2, focalDist);
        float crispA = smoothstep(0.14, 0.44, tex.a);
        if (crispA < 0.08) discard;

        // Clean envelope fading out before the Glider wings on the left
        float streamEnvelope = smoothstep(-5.2, -1.6, vLocalPos.x) * (1.0 - smoothstep(4.2, 10.2, vLocalPos.x));
        float awakenVis = smoothstep(0.08, 0.48, uAwaken);
        float alpha = crispA * streamEnvelope * mix(0.32, 1.0, dofFocus) * awakenVis * uDistFade;
        if (alpha < 0.04) discard;

        float thresholdProx = exp(-dot(vLocalPos.xz - vec2(0.4, 0.2), vLocalPos.xz - vec2(0.4, 0.2)) / 14.5);
        vec3 cEmerald = vec3(0.28, 0.86, 0.80);
        vec3 cIvory = vec3(0.92, 0.98, 0.96);
        vec3 cWarmAmber = vec3(1.0, 0.64, 0.26);
        vec3 tint = mix(cEmerald, cIvory, smoothstep(0.28, 0.88, vColorMix));
        tint = mix(tint, cWarmAmber, clamp(thresholdProx * 0.82 + step(0.80, vColorMix) * 0.30, 0.0, 1.0));

        gl_FragColor = vec4(tint * tex.rgb * (0.78 + uAwaken * 0.24), alpha);
      }
    `,
  })

  // Patch via mrtMaterialPatch.js -> upgrades to GLSL3 MRT and writes gAux.b = -1.0 (pass bypass)
  return patchMaterialForMRT(mat, { mode: 'pass', height: 0, emit: 0, contour: 0 })
}

/**
 * Pure deterministic Stroke Cloud builder for the Technical Journey Sanctuary.
 * Builds 100% volumetric world-space brushstrokes (zero duplicate PBR meshes underneath):
 * - solid: continuous sunset dune plain (under/main/top passes), 46 sculpted sandstone-basalt boulders,
 *          architectural crystal portal frame + Gold Leaf chamfer liner + footings,
 *          2 misty recessed background steles, and wind-swaying backlit painted reeds
 * - wash: optical refractive portal window washes & sweeping sunset horizon atmospheric haze
 * - glow: low-horizon sunset sun (Halo rings + solar core), threshold amber hearth scatter,
 *         and 5 flowing S-curve code stream brushstroke filaments
 */
export function buildTechJourneyStrokeData(seed = 8831) {
  const rng = createSeededRng(seed)

  const solidBuilder = new StrokeBuilder(5200)
  const washBuilder = new StrokeBuilder(220)
  const glowBuilder = new StrokeBuilder(540)

  // --------------------------------------------------------------------------
  // 1. CONTINUOUS SUNSET DUNE PLAIN (R = 0.4 .. 48.0u, zero island seam!)
  // --------------------------------------------------------------------------
  const sunDir2X = TECH_HORIZON_SUN_POS[0] / Math.hypot(TECH_HORIZON_SUN_POS[0], TECH_HORIZON_SUN_POS[2])
  const sunDir2Z = TECH_HORIZON_SUN_POS[2] / Math.hypot(TECH_HORIZON_SUN_POS[0], TECH_HORIZON_SUN_POS[2])

  // Inner dense painterly desert-dune strokes (R = 0.4..18u) + wide sweeping outer horizon dunes (R = 18..48u)
  const duneCount = 1280
  for (let i = 0; i < duneCount; i++) {
    const isOuter = i >= 780
    const ang = rng() * Math.PI * 2
    const rad = isOuter
      ? 16.0 + Math.pow(rng(), 0.92) * 32.0
      : 0.4 + Math.pow(rng(), 0.78) * 16.5
    const x = Math.cos(ang) * rad
    const z = Math.sin(ang) * rad
    const y = sampleTechDuneHeight(x, z)
    const norm = sampleTechDuneNormal(x, z)

    // Contour/ripple tangent sweeping gracefully across the desert dune ridges
    const rippleAng = 0.34 + Math.sin(x * 0.08 + z * 0.07) * 0.42 + (rng() - 0.5) * 0.35
    const tx = Math.cos(rippleAng)
    const tz = Math.sin(rippleAng)
    const ty = -(tx * norm[0] + tz * norm[2]) / Math.max(0.2, norm[1])

    // Contact shadow darkening near hero portal base & midground rock belt
    const dHero = Math.hypot((x - 0.4) * 0.28, (z - 0.2) * 0.76)
    const heroAO = 1.0 - Math.exp(-(dHero * dHero)) * 0.55

    // Sunset palette shift: cool nocturnal teal-slate on left -> warm sandstone-terracotta toward right-horizon sun
    const invR = 1.0 / Math.max(0.5, rad)
    const sunAlign = Math.max(0, (x * invR) * sunDir2X + (z * invR) * sunDir2Z)
    const rightBias = smoothstep(-14.0, 20.0, x - z * 0.35)
    const crestLift = smoothstep(-0.35, 1.35, y)

    let col
    if (rightBias > 0.62 || (sunAlign > 0.65 && crestLift > 0.45)) {
      col = rng() > 0.45 ? '#a85328' : '#7a3c22'
      if (crestLift > 0.72 && rng() < 0.4) col = '#d47836'
    } else if (rightBias > 0.34) {
      col = rng() > 0.5 ? '#473632' : '#2f3a3e'
    } else {
      col = rng() > 0.5 ? '#1a2c32' : '#243a40'
    }

    const baseLen = isOuter ? 3.2 + rng() * 4.4 : 1.45 + rng() * 1.95
    const baseWid = baseLen * (isOuter ? 0.44 : 0.48)
    const sSeed = rng()
    const delay = frontAt([x, y, z], sSeed, TECH_FRONT_ORIGIN, TECH_FRONT_RADIUS)

    const spec = {
      pos: [x, y + 0.04, z],
      dir: [tx, ty, tz],
      normal: norm,
      len: baseLen,
      wid: baseWid,
      color: col,
      brush: isOuter ? (i % 3 === 0 ? 'dryFlat' : 'flat2') : i % 3 === 0 ? 'knife' : 'flat2',
      underBrush: 'flat',
      topBrush: 'knife2',
      facing: STROKE_FACING.SURFACE,
      portalClip: true,
      bend: (rng() - 0.5) * 0.24,
      lift: 0.04,
      ao: (0.68 + rng() * 0.36) * heroAO,
      delay,
      seed: sSeed,
    }

    if (!isOuter && i % 3 === 0) {
      solidBuilder.addLayeredStroke(spec, {
        under: true,
        top: i % 9 === 0 && crestLift > 0.5,
        underScale: 1.78,
        topScale: 0.54,
      })
    } else {
      solidBuilder.addStroke(spec)
    }
  }

  // --------------------------------------------------------------------------
  // 2. SCULPTED SANDSTONE-BASALT BOULDERS & FOREGROUND PEBBLES
  // --------------------------------------------------------------------------
  const heroRocks = [
    { pos: [-8.2, 0.0, 4.4], scale: [2.15, 1.15, 1.65], rot: [0.08, 0.62, 0.06] },
    { pos: [-5.8, 0.0, 5.4], scale: [1.26, 0.68, 1.04], rot: [-0.06, 2.25, 0.05] },
    { pos: [-1.55, 0.0, 2.25], scale: [1.45, 0.96, 1.22], rot: [-0.08, 1.8, 0.05] },
    { pos: [6.8, 0.0, 4.4], scale: [1.72, 1.02, 1.42], rot: [0.06, 2.5, -0.06] },
    { pos: [2.9, 0.0, 2.0], scale: [1.14, 0.76, 0.98], rot: [0.12, 0.4, 0.04] },
    { pos: [4.8, 0.0, 4.8], scale: [1.18, 0.66, 1.02], rot: [-0.05, 1.15, 0.09] },
    { pos: [8.8, 0.0, 3.6], scale: [1.44, 0.8, 1.16], rot: [0.08, 2.1, -0.07] },
    { pos: [1.5, 0.0, 4.6], scale: [0.92, 0.54, 0.82], rot: [0.04, 0.85, -0.05] },
    { pos: [-3.1, 0.0, 2.6], scale: [1.12, 0.64, 0.96], rot: [-0.07, 2.9, 0.06] },
    { pos: [-11.4, 0.0, 2.5], scale: [1.78, 0.88, 1.46], rot: [0.05, 1.4, -0.04] },
    { pos: [12.2, 0.0, 1.9], scale: [1.62, 0.82, 1.32], rot: [-0.06, 0.9, 0.07] },
    { pos: [-14.0, 0.0, -3.5], scale: [1.95, 0.94, 1.56], rot: [0.08, 2.2, 0.05] },
    { pos: [14.6, 0.0, -4.1], scale: [1.85, 0.88, 1.48], rot: [-0.04, 1.7, -0.06] },
    { pos: [-6.6, 0.0, 2.2], scale: [1.28, 0.72, 1.08], rot: [0.05, 1.12, -0.04] },
  ]

  const allBoulders = heroRocks.map((hr) => ({
    ...hr,
    pos: [hr.pos[0], sampleTechDuneHeight(hr.pos[0], hr.pos[2]) - 0.16, hr.pos[2]],
    isHero: true,
  }))

  // 14 foreground volcanic cobbles on the exposed lower-left & lower-right sandy earth
  for (let i = 0; i < 14; i++) {
    const isLeft = i < 9
    const x = isLeft ? -10.2 + rng() * 8.2 : 5.4 + rng() * 6.4
    const z = 2.0 + rng() * 4.8
    const y = sampleTechDuneHeight(x, z) - 0.08
    const s = 0.24 + Math.pow(rng(), 1.4) * 0.34
    allBoulders.push({
      pos: [x, y, z],
      rot: [rng() * 0.5, rng() * Math.PI * 2, rng() * 0.5],
      scale: [s * (0.9 + rng() * 0.4), s * (0.5 + rng() * 0.32), s * (0.85 + rng() * 0.4)],
      isHero: false,
    })
  }
  // 18 midground boulders scattered across the rolling dunes
  for (let i = 0; i < 18; i++) {
    const ang = rng() * Math.PI * 2
    const dist = 5.2 + rng() * 17.5
    const x = Math.cos(ang) * dist
    const z = Math.sin(ang) * dist
    const y = sampleTechDuneHeight(x, z) - 0.16
    const s = 0.52 + Math.pow(rng(), 1.3) * 1.12
    allBoulders.push({
      pos: [x, y, z],
      rot: [rng() * 0.4, rng() * Math.PI * 2, rng() * 0.4],
      scale: [s * (0.88 + rng() * 0.42), s * (0.5 + rng() * 0.36), s * (0.88 + rng() * 0.42)],
      isHero: false,
    })
  }

  const tempRockGeo = createTempChiseledBoulderGeo(1.0, 77, 0.62)
  const rMat = new THREE.Matrix4()
  const rPos = new THREE.Vector3()
  const rQuat = new THREE.Quaternion()
  const rScl = new THREE.Vector3()
  const rEuler = new THREE.Euler()

  for (let i = 0; i < allBoulders.length; i++) {
    const st = allBoulders[i]
    rPos.set(st.pos[0], st.pos[1], st.pos[2])
    rEuler.set(st.rot[0], st.rot[1], st.rot[2])
    rQuat.setFromEuler(rEuler)
    rScl.set(st.scale[0], st.scale[1], st.scale[2])
    rMat.compose(rPos, rQuat, rScl)

    scatterSurfaceStrokes(solidBuilder, tempRockGeo, {
      count: st.isHero ? 26 : 11,
      seed: seed + 1200 + i * 23,
      palette: ['#1e222b', '#332928', '#5e3927', '#8c4e28'],
      brush: ['knife', 'knife2'],
      underBrush: 'flat',
      topBrush: 'dab',
      lengthRange: st.isHero ? [0.65, 1.35] : [0.35, 0.85],
      widthRatio: 0.52,
      facing: STROKE_FACING.SURFACE,
      flowMode: 'contour',
      passes: { under: st.isHero, top: false, underScale: 1.62 },
      transform: rMat,
      origin: TECH_FRONT_ORIGIN,
      frontRadius: TECH_FRONT_RADIUS,
      portalClip: true,
      lift: 0.03,
      colorFn: (p, n, r) => {
        // Warm sunset terracotta rim facing right-horizon sun (+X, -Z) vs cool slate shadow
        const sunFacing = n.x * 0.58 - n.z * 0.72
        if (sunFacing > 0.35 && r() < 0.75) {
          return r() > 0.45 ? '#b35729' : '#e07d38'
        }
        if (n.y > 0.55 && r() < 0.4) return '#2f454c'
        return r() > 0.5 ? '#242730' : '#3a2d28'
      },
    })
  }
  tempRockGeo.dispose()

  // --------------------------------------------------------------------------
  // 3. ARCHITECTURAL CRYSTAL PORTAL FRAME & 2 RECESSED BACKGROUND STELES
  // --------------------------------------------------------------------------
  const heroPortalMat = new THREE.Matrix4().compose(
    new THREE.Vector3(...TECH_HERO_PORTAL_POS),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...TECH_HERO_PORTAL_ROT)),
    new THREE.Vector3(1, 1, 1)
  )

  // A. Hero weathered carved-basalt outer architectural casing (6.2 x 9.8)
  const tempHeroCasing = createTempFrameGeometry(6.2, 9.8, 0.44, 0.68, 0.08, 0.06)
  scatterSurfaceStrokes(solidBuilder, tempHeroCasing, {
    count: 340,
    seed: seed + 2500,
    palette: ['#18232b', '#263740', '#3a474f', '#6b3a22'],
    brush: ['knife', 'flat'],
    underBrush: 'flat',
    topBrush: 'knife2',
    lengthRange: [0.55, 1.25],
    widthRatio: 0.44,
    facing: STROKE_FACING.SURFACE,
    flowMode: 'up',
    passes: { under: true, top: true, underScale: 1.55, topScale: 0.52 },
    transform: heroPortalMat,
    origin: TECH_FRONT_ORIGIN,
    frontRadius: TECH_FRONT_RADIUS,
    portalClip: true,
    lift: 0.03,
    colorFn: (p, n, r) => {
      const lowWarm = 1.0 - smoothstep(0.0, 5.2, p.y)
      const rightBezel = smoothstep(-0.2, 3.2, p.x)
      if ((lowWarm > 0.45 || rightBezel > 0.6) && r() < 0.65) {
        return r() > 0.45 ? '#b55624' : '#e67d34'
      }
      if (n.x < -0.35 && p.y > 4.0 && r() < 0.55) {
        return '#3da8a6'
      }
      return r() > 0.5 ? '#1f2d36' : '#2f3d45'
    },
  })
  tempHeroCasing.dispose()

  // B. Hero inner smoked-quartz optical bevel liner with Gold Leaf chamfer flashes (5.36 x 8.96)
  const tempHeroQuartz = createTempFrameGeometry(5.36, 8.96, 0.14, 0.54, 0.04, 0.04)
  scatterSurfaceStrokes(solidBuilder, tempHeroQuartz, {
    count: 150,
    seed: seed + 2650,
    palette: ['#48bdb8', '#d97830', '#f5b254', '#7ce8e2'],
    brush: ['liner', 'knife'],
    lengthRange: [0.55, 1.15],
    widthRatio: 0.34,
    facing: STROKE_FACING.SURFACE,
    flowMode: 'up',
    passes: { under: false, top: false },
    transform: heroPortalMat,
    origin: TECH_FRONT_ORIGIN,
    frontRadius: TECH_FRONT_RADIUS,
    emit: 0.48,
    body: STROKE_BODY.GOLD_LEAF,
    portalClip: true,
    lift: 0.04,
    colorFn: (p, n, r) => (p.y < 5.2 || p.x > 0.8 ? (r() > 0.4 ? '#f09c42' : '#ffd27a') : '#6adbd4'),
  })
  tempHeroQuartz.dispose()

  // C. Carved-basalt footings anchoring the Hero Portal deep into the desert sand
  const footingGeo = new THREE.BoxGeometry(0.48, 1.45, 0.74)
  for (const fx of [-2.88, 2.88]) {
    const fMat = new THREE.Matrix4().multiplyMatrices(
      heroPortalMat,
      new THREE.Matrix4().makeTranslation(fx, -4.95, 0)
    )
    scatterSurfaceStrokes(solidBuilder, footingGeo, {
      count: 24,
      seed: seed + 2750 + Math.round(fx * 10),
      palette: ['#181f26', '#282d34', '#4d3224'],
      brush: 'knife',
      lengthRange: [0.42, 0.88],
      widthRatio: 0.48,
      facing: STROKE_FACING.SURFACE,
      flowMode: 'up',
      passes: { under: false, top: false },
      transform: fMat,
      origin: TECH_FRONT_ORIGIN,
      frontRadius: TECH_FRONT_RADIUS,
      portalClip: true,
    })
  }
  footingGeo.dispose()

  // D. Inner Optical Portal Window translucent caustic washes (teal mist + warm amber lower-right glow)
  const winP = new THREE.Vector3()
  const winNorm = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(...TECH_HERO_PORTAL_ROT)).normalize()
  const winDir = new THREE.Vector3(1, 0, 0).applyEuler(new THREE.Euler(...TECH_HERO_PORTAL_ROT)).normalize()
  for (let i = 0; i < 68; i++) {
    const ux = (rng() - 0.5) * 4.7
    const uy = (rng() - 0.5) * 8.2
    winP.set(ux, uy, (rng() - 0.5) * 0.14).applyMatrix4(heroPortalMat)
    const warmProx = Math.exp(-((ux - 0.9) * (ux - 0.9) * 0.25 + (uy + 2.5) * (uy + 2.5) * 0.14))
    const col = warmProx > 0.32 ? (rng() > 0.45 ? '#e06e28' : '#ffa44a') : rng() > 0.45 ? '#2c8a8e' : '#4ec9c4'
    const sSeed = rng()

    washBuilder.addStroke({
      pos: [winP.x, winP.y, winP.z],
      dir: [winDir.x, winDir.y + (rng() - 0.5) * 0.4, winDir.z],
      normal: [winNorm.x, winNorm.y, winNorm.z],
      len: 1.15 + rng() * 1.45,
      wid: 0.72 + rng() * 0.95,
      color: col,
      emit: 0.32 + warmProx * 0.48,
      brush: i % 2 === 0 ? 'wash' : 'fan',
      facing: STROKE_FACING.SURFACE,
      motion: STROKE_MOTION.SWIRL,
      portalClip: true,
      sway: 0.2 + rng() * 0.2,
      delay: frontAt(winP, sSeed, TECH_FRONT_ORIGIN, TECH_FRONT_RADIUS),
      seed: sSeed,
    })
  }

  // E. 2 Misty Recessed Background Architectural Steles
  const recessedSteles = [
    { pos: [-12.6, 2.8, -12.5], rot: [0.03, 0.34, 0.06], w: 3.4, h: 5.4, seedOff: 3100 },
    { pos: [12.4, 2.5, -11.0], rot: [-0.03, -0.38, -0.05], w: 3.1, h: 4.9, seedOff: 3200 },
  ]
  for (let s = 0; s < recessedSteles.length; s++) {
    const st = recessedSteles[s]
    const stGeo = createTempFrameGeometry(st.w, st.h, 0.28, 0.42, 0.05, 0.04)
    const stMat = new THREE.Matrix4().compose(
      new THREE.Vector3(...st.pos),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...st.rot)),
      new THREE.Vector3(1, 1, 1)
    )
    scatterSurfaceStrokes(solidBuilder, stGeo, {
      count: 110,
      seed: seed + st.seedOff,
      palette: s === 0 ? ['#1b333a', '#26454c', '#35585e'] : ['#2a353b', '#4d3a30', '#70442c'],
      brush: ['dryFlat', 'flat'],
      lengthRange: [0.48, 1.05],
      widthRatio: 0.42,
      facing: STROKE_FACING.SURFACE,
      flowMode: 'up',
      passes: { under: false, top: false },
      transform: stMat,
      origin: TECH_FRONT_ORIGIN,
      frontRadius: TECH_FRONT_RADIUS,
      portalClip: true,
      ao: 0.72,
    })
    stGeo.dispose()
  }

  // --------------------------------------------------------------------------
  // 4. WIND-SWAYING CLUMPED BACKLIT PAINTED REEDS (blade + WIND + FOLIAGE)
  // --------------------------------------------------------------------------
  const reedClumpCenters = [
    { x: -1.15, z: 2.35, r: 2.05, w: 0.19, tierBias: 1.04 },
    { x: 1.8, z: 2.2, r: 2.15, w: 0.19, tierBias: 1.06 },
    { x: 0.35, z: 0.3, r: 2.15, w: 0.17, tierBias: 1.12 },
    { x: 3.65, z: 1.6, r: 2.05, w: 0.15, tierBias: 0.92 },
    { x: -2.0, z: 0.65, r: 1.75, w: 0.11, tierBias: 0.85 },
    { x: 0.45, z: 3.35, r: 1.8, w: 0.08, tierBias: 0.68 },
    { x: -0.35, z: -1.55, r: 2.25, w: 0.06, tierBias: 0.88 },
    { x: 5.05, z: 0.45, r: 1.65, w: 0.05, tierBias: 0.62 },
  ]

  const rngR = createSeededRng(31415)
  let reedCount = 0
  let reedAttempts = 0
  while (reedCount < 960 && reedAttempts < 3200) {
    reedAttempts++
    let pick = rngR()
    let chosen = reedClumpCenters[0]
    for (let c = 0; c < reedClumpCenters.length; c++) {
      if (pick <= reedClumpCenters[c].w) {
        chosen = reedClumpCenters[c]
        break
      }
      pick -= reedClumpCenters[c].w
    }
    const ang = rngR() * Math.PI * 2
    const rad = Math.pow(rngR(), 0.72) * chosen.r
    const x = chosen.x + Math.cos(ang) * rad
    const z = chosen.z + Math.sin(ang) * rad

    // Leave generous exposed volcanic sand under lower-left Glider & boulders
    if (x < -2.6 && z > 1.8) continue
    if (x < -1.4 && z > 3.0) continue
    if (x > 5.8 && z > 2.2) continue
    if (z > 4.55) continue

    const baseY = sampleTechDuneHeight(x, z) - 0.06
    const tierRoll = rngR() * chosen.tierBias
    const height = tierRoll < 0.28 ? 0.95 + rngR() * 0.65 : tierRoll > 0.7 ? 2.45 + rngR() * 1.15 : 1.55 + rngR() * 0.85
    const distPortal = Math.hypot((x - 0.55) * 0.86, z - 0.35)
    const portalCore = Math.exp(-(distPortal * distPortal) / 15.0)
    const sunLine = smoothstep(0.9, 5.2, x) * (1.0 - smoothstep(1.6, 4.2, z))
    const warmWeight = Math.min(1.0, portalCore * 0.92 + sunLine * 0.6)
    const isDarkSilhouette = rngR() < 0.44

    let col
    let emit = 0
    if (isDarkSilhouette) {
      col = x < -0.5 ? '#152424' : '#241712'
    } else if (warmWeight > 0.42) {
      col = rngR() > 0.45 ? '#d9541a' : '#ff8c2e'
      emit = 0.22 + warmWeight * 0.34
    } else if (x < -0.8) {
      col = '#2a5a56'
    } else {
      col = '#6e381d'
    }

    const leanAng = 0.35 + (rngR() - 0.5) * 1.1
    const leanMag = 0.28 + rngR() * 0.42
    const sSeed = rngR()
    const delay = frontAt([x, baseY + height * 0.5, z], sSeed, TECH_FRONT_ORIGIN, TECH_FRONT_RADIUS)

    solidBuilder.addStroke({
      pos: [x, baseY + height * 0.48, z],
      dir: [Math.cos(leanAng) * leanMag, 1.0, Math.sin(leanAng) * leanMag],
      normal: [0, 0, 1],
      len: height,
      wid: 0.11 + rngR() * 0.12,
      color: col,
      emit,
      brush: 'blade',
      facing: STROKE_FACING.RIBBON,
      motion: STROKE_MOTION.WIND,
      body: STROKE_BODY.FOLIAGE,
      portalClip: true,
      bend: 0.26 + rngR() * 0.34,
      sway: 0.52 + rngR() * 0.55,
      delay,
      seed: sSeed,
      ao: isDarkSilhouette ? 0.68 : 0.96,
    })
    reedCount++
  }

  // --------------------------------------------------------------------------
  // 5. LOW-HORIZON SUNSET SUN, HORIZON HAZE & FLOWING 3D CODE STREAM FILAMENTS
  // --------------------------------------------------------------------------
  // Sunset low-horizon sun core + concentric Halo dash rings at [13.8, 2.35, -22.0]
  glowBuilder.addStroke({
    pos: [...TECH_HORIZON_SUN_POS],
    dir: [1, 0, 0],
    normal: [0, 0, 1],
    len: 7.4,
    wid: 7.4,
    color: '#ffbe68',
    emit: 1.45,
    brush: 'dab',
    facing: STROKE_FACING.BILLBOARD,
    unlit: true,
    body: STROKE_BODY.GOLD_LEAF,
    portalClip: true,
    delay: 0.12,
    seed: 0.15,
  })
  glowBuilder.addHaloRing({
    center: [...TECH_HORIZON_SUN_POS],
    radius: 5.4,
    count: 16,
    color: '#ff7e32',
    emit: 1.05,
    brush: 'round',
    width: 1.35,
    arcFill: 0.62,
    speed: 0.08,
    seed: 0.31,
    portalClip: true,
    body: STROKE_BODY.GOLD_LEAF,
  })
  glowBuilder.addHaloRing({
    center: [...TECH_HORIZON_SUN_POS],
    radius: 9.8,
    count: 22,
    color: '#c93e18',
    emit: 0.58,
    brush: 'dryFlat',
    width: 1.65,
    arcFill: 0.52,
    speed: -0.05,
    seed: 0.67,
    portalClip: true,
  })

  // Sweeping painterly sunset horizon haze strokes (nocturnal teal left -> warm amber-vermilion right)
  for (let i = 0; i < 64; i++) {
    const hx = -28 + (i / 63) * 56 + (rng() - 0.5) * 3.0
    const hy = 1.4 + rng() * 6.8
    const hz = -16.5 - rng() * 7.5
    const warmT = smoothstep(-6.0, 18.0, hx)
    const col = warmT > 0.55 ? (rng() > 0.45 ? '#c44a1c' : '#e8782c') : rng() > 0.5 ? '#163d44' : '#24585c'
    const sSeed = rng()

    washBuilder.addStroke({
      pos: [hx, hy, hz],
      dir: [1, (rng() - 0.5) * 0.14, 0],
      normal: [0, 0, 1],
      len: 7.5 + rng() * 9.5,
      wid: 2.2 + rng() * 3.2,
      color: col,
      emit: 0.18 + warmT * 0.38,
      brush: i % 2 === 0 ? 'wash' : 'fan',
      facing: STROKE_FACING.BILLBOARD,
      motion: STROKE_MOTION.SWIRL,
      portalClip: true,
      sway: 0.12 + rng() * 0.14,
      delay: frontAt([hx, hy, hz], sSeed, TECH_FRONT_ORIGIN, TECH_FRONT_RADIUS),
      seed: sSeed,
    })
  }

  // Subtle threshold burnt-amber reed-base scatter behind the hero portal
  for (let i = 0; i < 24; i++) {
    const tx = 0.4 + (rng() - 0.5) * 6.8
    const ty = 1.2 + rng() * 2.4
    const tz = -1.45 + (rng() - 0.5) * 1.4
    const sSeed = rng()
    glowBuilder.addStroke({
      pos: [tx, ty, tz],
      dir: [1, 0.12, 0],
      normal: [0, 0, 1],
      len: 2.2 + rng() * 2.4,
      wid: 0.95 + rng() * 1.15,
      color: i % 2 === 0 ? '#d94c16' : '#ff8c32',
      emit: 0.58,
      brush: 'wash',
      facing: STROKE_FACING.BILLBOARD,
      unlit: true,
      motion: STROKE_MOTION.SWIRL,
      portalClip: true,
      sway: 0.22,
      delay: frontAt([tx, ty, tz], sSeed, TECH_FRONT_ORIGIN, TECH_FRONT_RADIUS),
      seed: sSeed,
    })
  }

  // 5 Flowing S-Curve 3D Code Stream brushstroke filaments piercing the Hero Portal
  const streamCurves = createTechCodeStreamCurves()
  const streamWidths = [0.22, 0.13, 0.13, 0.1, 0.1]
  const streamCounts = [86, 54, 54, 44, 44]
  for (let c = 0; c < streamCurves.length; c++) {
    scatterCurveStrokes(glowBuilder, streamCurves[c], {
      count: streamCounts[c],
      seed: seed + 6100 + c * 43,
      palette: ['#38ccb8', '#8cf2e4', '#ff9e42', '#ffbe66', '#46d8c4'],
      brush: c === 0 ? 'liner' : 'dryRound',
      lengthScale: 1.75,
      width: streamWidths[c],
      jitterRadius: 0.05,
      facing: STROKE_FACING.RIBBON,
      emit: c === 0 ? 1.15 : 0.72,
      unlit: true,
      motion: STROKE_MOTION.SWIRL,
      body: c === 0 ? STROKE_BODY.GOLD_LEAF : STROKE_BODY.STANDARD,
      portalClip: true,
      bendAmp: 0.08,
      sway: 0.42,
    })
  }

  const solid = solidBuilder.toArrays()
  const wash = washBuilder.toArrays()
  const glow = glowBuilder.toArrays()
  const glyphData = createCodeGlyphItems(105, 20419)

  return {
    solidBuilder,
    washBuilder,
    glowBuilder,
    streamCurves,
    glyphData,
    counts: {
      solid: solid.count,
      wash: wash.count,
      glow: glow.count,
      glyphs: glyphData.count,
      totalStrokes: solid.count + wash.count + glow.count,
    },
    arrays: { solid, wash, glow },
    meta: {
      origin: TECH_FRONT_ORIGIN,
      frontRadius: TECH_FRONT_RADIUS,
      horizonSunPos: TECH_HORIZON_SUN_POS,
    },
  }
}

export function buildTechJourneyStrokeGeometries(seed = 8831) {
  const data = buildTechJourneyStrokeData(seed)
  const glyphGeo = new THREE.PlaneGeometry(1.22, 0.62)
  glyphGeo.setAttribute('aTileUv', new THREE.InstancedBufferAttribute(data.glyphData.tileUvs, 2))
  glyphGeo.setAttribute('aColorMix', new THREE.InstancedBufferAttribute(data.glyphData.colorMixes, 1))

  return {
    solidGeo: data.solidBuilder.buildGeometry(),
    washGeo: data.washBuilder.buildGeometry(),
    glowGeo: data.glowBuilder.buildGeometry(),
    glyphGeo,
    glyphItems: data.glyphData.items,
    streamCurves: data.streamCurves,
    counts: data.counts,
  }
}
