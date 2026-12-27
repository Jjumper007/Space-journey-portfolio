import * as THREE from 'three'
import {
  STROKE_FACING,
  STROKE_MOTION,
  STROKE_BODY,
  packStrokeFlags,
  unpackStrokeFlags,
} from '../../../src/paint/strokeCloud.js'
import { paintRuntimeRef } from '../../../src/paint/paintStyleStore.js'
import { BRUSH_INDEX, getSharedProtoBrushAtlas } from './protoBrushAtlas.js'
import { protoPaintRuntimeRef } from './protoPaintStyles.js'

export {
  STROKE_FACING,
  STROKE_MOTION,
  STROKE_BODY,
  packStrokeFlags,
  unpackStrokeFlags,
}

/**
 * Creates the subdivided 6x2 instanced brushstroke strip geometry:
 * 7 columns u in {0, 1/6, ..., 1} x 3 rows v in {-0.5, 0.0, +0.5}
 * = 21 vertices, 24 triangles (72 indices).
 * Enables smooth quadratic surface-curvature wrapping along and across each stroke.
 */
export function createProtoStrokeStripGeometry() {
  const segsU = 6
  const segsV = 2
  const cols = segsU + 1 // 7
  const rows = segsV + 1 // 3
  const vertCount = cols * rows // 21

  const positions = new Float32Array(vertCount * 3)
  const uvs = new Float32Array(vertCount * 2)

  let vi = 0
  for (let r = 0; r < rows; r++) {
    const vUv = r / segsV // 0.0, 0.5, 1.0
    const v = vUv - 0.5 // -0.5, 0.0, +0.5
    for (let c = 0; c < cols; c++) {
      const u = c / segsU
      positions[vi * 3] = u
      positions[vi * 3 + 1] = v
      positions[vi * 3 + 2] = 0
      uvs[vi * 2] = u
      uvs[vi * 2 + 1] = vUv
      vi++
    }
  }

  // 6 x 2 = 12 quads = 24 triangles (72 indices)
  const indices = new Uint16Array(segsU * segsV * 6)
  let ii = 0
  for (let r = 0; r < segsV; r++) {
    for (let c = 0; c < segsU; c++) {
      const i0 = r * cols + c
      const i1 = i0 + 1
      const i2 = i0 + cols
      const i3 = i2 + 1
      indices[ii++] = i0
      indices[ii++] = i1
      indices[ii++] = i3
      indices[ii++] = i0
      indices[ii++] = i3
      indices[ii++] = i2
    }
  }

  const geo = new THREE.InstancedBufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geo.setIndex(new THREE.BufferAttribute(indices, 1))
  return geo
}

/**
 * Upgrades a baseline 3-segment InstancedBufferGeometry (e.g. from src/paint/worlds/projectGraphsStrokes.js)
 * in place onto the 6x2 prototype strip geometry (21 verts, 24 tris / 72 indices) + aCurvature (vec3: [kappaAlong, kappaAcross, sunVis]).
 * Preserves existing instanced attribute buffers (such as dynamic pulses/packets aPosPart & aDirLen)
 * for zero-allocation per-frame animation updates, and assigns deterministic monotonic pressure
 * to uniform-pressure SURFACE (facing == 1) strokes to prevent coplanar Z-fighting.
 */
export function upgradeStrokeGeometryToProto(geo) {
  if (!geo || !geo.isInstancedBufferGeometry) return geo
  const strip = createProtoStrokeStripGeometry()
  geo.setAttribute('position', strip.getAttribute('position'))
  geo.setAttribute('uv', strip.getAttribute('uv'))
  geo.setIndex(strip.getIndex())

  const cap = geo.attributes.aPosPart?.count || geo.instanceCount || 0
  const existingCurv = geo.getAttribute('aCurvature')
  if (!existingCurv || existingCurv.itemSize !== 3) {
    const count = Math.max(1, cap)
    const curvArr = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      if (existingCurv && i < existingCurv.count) {
        curvArr[i * 3] = existingCurv.getX(i)
        curvArr[i * 3 + 1] = existingCurv.getY(i)
      }
      curvArr[i * 3 + 2] = 1.0
    }
    geo.setAttribute('aCurvature', new THREE.InstancedBufferAttribute(curvArr, 3))
  }

  // Assign deterministic monotonic pressure on SURFACE (facing == 1) strokes that still carry
  // baseline's flat uniform pressure == 1.0, preventing coplanar Z-fighting on cards & wave seas.
  const styleAttr = geo.getAttribute('aStyle')
  const normWidAttr = geo.getAttribute('aNormWid')
  const revealAttr = geo.getAttribute('aReveal')
  if (styleAttr && normWidAttr && revealAttr && cap > 0) {
    const styleArr = styleAttr.array
    const nwArr = normWidAttr.array
    const revArr = revealAttr.array
    let mutated = false
    for (let i = 0; i < cap; i++) {
      const o = i * 4
      const flags = Math.round(styleArr[o + 3]) | 0
      const facing = flags & 3
      if (facing === STROKE_FACING.SURFACE && Math.abs(styleArr[o + 2] - 1.0) < 1e-4) {
        const seed = styleArr[o]
        const wid = Math.max(0.02, nwArr[o + 3])
        const layerPass = Math.max(0, revArr[o + 3])
        styleArr[o + 2] = Math.max(0.02, layerPass * wid * 0.45 + seed * wid * 0.35)
        mutated = true
      }
    }
    if (mutated) {
      styleAttr.needsUpdate = true
    }
  }

  return geo
}

const _tmpColor = new THREE.Color()

function resolveBrushIndex(brush) {
  if (typeof brush === 'number') return Math.max(0, Math.min(15, Math.floor(brush)))
  if (typeof brush === 'string' && brush in BRUSH_INDEX) return BRUSH_INDEX[brush]
  return 0
}

function resolveLinearRgb(color, valueShift = 0) {
  if (color && color.isColor) {
    _tmpColor.copy(color)
  } else if (Array.isArray(color)) {
    _tmpColor.setRGB(color[0] ?? 1, color[1] ?? 1, color[2] ?? 1)
  } else {
    _tmpColor.set(color ?? '#ffffff')
  }
  if (valueShift !== 0) {
    const k = Math.max(0.05, 1 + valueShift)
    _tmpColor.r = Math.max(0, _tmpColor.r * k)
    _tmpColor.g = Math.max(0, _tmpColor.g * k)
    _tmpColor.b = Math.max(0, _tmpColor.b * k)
  }
  return [_tmpColor.r, _tmpColor.g, _tmpColor.b]
}

function normalize3(v, fallbackX = 0, fallbackY = 1, fallbackZ = 0) {
  const x = Array.isArray(v) ? v[0] : v?.x ?? fallbackX
  const y = Array.isArray(v) ? v[1] : v?.y ?? fallbackY
  const z = Array.isArray(v) ? v[2] : v?.z ?? fallbackZ
  const len = Math.hypot(x, y, z)
  if (len < 1e-6) return [fallbackX, fallbackY, fallbackZ]
  return [x / len, y / len, z / len]
}

function resolveCurvature(spec) {
  const c = spec.curvature
  if (Array.isArray(c)) {
    const ka = Number(c[0])
    const kc = Number(c[1])
    return [Number.isFinite(ka) ? ka : 0, Number.isFinite(kc) ? kc : 0]
  }
  if (c && typeof c === 'object') {
    const ka = Number(c.x ?? c.along ?? 0)
    const kc = Number(c.y ?? c.across ?? 0)
    return [Number.isFinite(ka) ? ka : 0, Number.isFinite(kc) ? kc : 0]
  }
  const ka = Number(spec.kappaAlong ?? 0)
  const kc = Number(spec.kappaAcross ?? 0)
  return [Number.isFinite(ka) ? ka : 0, Number.isFinite(kc) ? kc : 0]
}

/**
 * Prototype builder packing per-instance brushstroke attributes + aCurvature (vec3: [kappaAlong, kappaAcross, sunVis])
 * onto a 6x2 subdivided InstancedBufferGeometry.
 */
export class ProtoStrokeBuilder {
  constructor(initialCapacity = 512) {
    this._cap = Math.max(64, initialCapacity)
    this._count = 0
    this._aPosPart = new Float32Array(this._cap * 4)
    this._aDirLen = new Float32Array(this._cap * 4)
    this._aNormWid = new Float32Array(this._cap * 4)
    this._aColEmit = new Float32Array(this._cap * 4)
    this._aStyle = new Float32Array(this._cap * 4)
    this._aReveal = new Float32Array(this._cap * 4)
    this._aShape = new Float32Array(this._cap * 4)
    this._aCurvature = new Float32Array(this._cap * 3)
    this._minX = Infinity
    this._minY = Infinity
    this._minZ = Infinity
    this._maxX = -Infinity
    this._maxY = -Infinity
    this._maxZ = -Infinity
    this._maxExtent = 1
  }

  get count() {
    return this._count
  }

  _ensureCapacity(needed) {
    if (needed <= this._cap) return
    let nextCap = this._cap
    while (nextCap < needed) nextCap *= 2
    const grow = (arr, stride) => {
      const next = new Float32Array(nextCap * stride)
      next.set(arr)
      return next
    }
    this._aPosPart = grow(this._aPosPart, 4)
    this._aDirLen = grow(this._aDirLen, 4)
    this._aNormWid = grow(this._aNormWid, 4)
    this._aColEmit = grow(this._aColEmit, 4)
    this._aStyle = grow(this._aStyle, 4)
    this._aReveal = grow(this._aReveal, 4)
    this._aShape = grow(this._aShape, 4)
    this._aCurvature = grow(this._aCurvature, 3)
    this._cap = nextCap
  }

  addStroke(spec) {
    this._ensureCapacity(this._count + 1)
    const o = this._count * 4
    const o3 = this._count * 3

    const pos = spec.pos || [0, 0, 0]
    const px = Array.isArray(pos) ? pos[0] : pos.x
    const py = Array.isArray(pos) ? pos[1] : pos.y
    const pz = Array.isArray(pos) ? pos[2] : pos.z

    const [dx, dy, dz] = normalize3(spec.dir, 1, 0, 0)
    const [nx, ny, nz] = normalize3(spec.normal, 0, 1, 0)
    const len = Math.max(0.01, Number(spec.len ?? spec.length ?? 1.0))
    const wid = Math.max(0.005, Number(spec.wid ?? spec.width ?? len * 0.28))

    const [cr, cg, cb] = resolveLinearRgb(spec.color, spec.valueShift || 0)
    const emit = Number(spec.emit ?? 0)
    const seed = Number(spec.seed ?? ((this._count * 0.6180339887) % 1))
    const brushIdx = resolveBrushIndex(spec.brush)
    const pressure = Number(spec.pressure ?? spec.depthBias ?? 0.0)
    const flags =
      typeof spec.flags === 'number'
        ? spec.flags
        : packStrokeFlags({
            facing: spec.facing ?? STROKE_FACING.RIBBON,
            unlit: Boolean(spec.unlit),
            nofog: Boolean(spec.nofog),
            motion: spec.motion ?? STROKE_MOTION.NONE,
            body: spec.body ?? STROKE_BODY.STANDARD,
            pop: Boolean(spec.pop),
            solid: Boolean(spec.solid),
            axial: Boolean(spec.axial),
            dome: Boolean(spec.dome),
            portalClip: Boolean(spec.portalClip),
          })

    const delay = Number(spec.delay ?? 0.05)
    const grow = Math.max(0.02, Number(spec.grow ?? 0.18))
    const ao = Number(spec.ao ?? 1.0)
    const layerPass = Number(spec.layerPass ?? 1)

    const bend = Number(spec.bend ?? 0)
    const lift = Number(spec.lift ?? 0)
    const sway = Number(spec.sway ?? 0)
    const aux = Number(spec.aux ?? 0)

    const [kAlong, kAcross] = resolveCurvature(spec)
    const rawSunVis = Number(spec.sunVis ?? 1.0)
    const sunVis = Number.isFinite(rawSunVis) ? Math.max(0.0, Math.min(1.0, rawSunVis)) : 1.0

    this._aPosPart[o] = px
    this._aPosPart[o + 1] = py
    this._aPosPart[o + 2] = pz
    this._aPosPart[o + 3] = Number(spec.partId ?? 0)

    this._aDirLen[o] = dx
    this._aDirLen[o + 1] = dy
    this._aDirLen[o + 2] = dz
    this._aDirLen[o + 3] = len

    this._aNormWid[o] = nx
    this._aNormWid[o + 1] = ny
    this._aNormWid[o + 2] = nz
    this._aNormWid[o + 3] = wid

    this._aColEmit[o] = cr
    this._aColEmit[o + 1] = cg
    this._aColEmit[o + 2] = cb
    this._aColEmit[o + 3] = emit

    this._aStyle[o] = seed
    this._aStyle[o + 1] = brushIdx
    this._aStyle[o + 2] = pressure
    this._aStyle[o + 3] = flags

    this._aReveal[o] = delay
    this._aReveal[o + 1] = grow
    this._aReveal[o + 2] = ao
    this._aReveal[o + 3] = layerPass

    this._aShape[o] = bend
    this._aShape[o + 1] = lift
    this._aShape[o + 2] = sway
    this._aShape[o + 3] = aux

    this._aCurvature[o3] = kAlong
    this._aCurvature[o3 + 1] = kAcross
    this._aCurvature[o3 + 2] = sunVis

    if (px < this._minX) this._minX = px
    if (py < this._minY) this._minY = py
    if (pz < this._minZ) this._minZ = pz
    if (px > this._maxX) this._maxX = px
    if (py > this._maxY) this._maxY = py
    if (pz > this._maxZ) this._maxZ = pz
    const extent = Math.max(len, wid, Math.abs(lift))
    if (extent > this._maxExtent) this._maxExtent = extent

    this._count++
    return this
  }

  addLayeredStroke(spec, { under = true, top = false, underScale = 1.42, topScale = 0.56 } = {}) {
    const baseLen = Number(spec.len ?? spec.length ?? 1.0)
    const baseWid = Number(spec.wid ?? spec.width ?? baseLen * 0.28)
    const baseLift = Number(spec.lift ?? 0)
    const baseDelay = Number(spec.delay ?? 0.08)

    if (under) {
      this.addStroke({
        ...spec,
        len: baseLen * underScale,
        wid: baseWid * underScale,
        valueShift: (spec.valueShift || 0) - 0.05,
        lift: baseLift - 0.025,
        pressure: 0.0,
        delay: Math.max(0.01, baseDelay - 0.04),
        layerPass: 0,
        brush: spec.underBrush ?? spec.brush ?? 'flat',
        solid: true,
      })
    }

    this.addStroke({
      ...spec,
      pressure: spec.pressure ?? baseWid * 0.6,
      layerPass: 1,
    })

    if (top) {
      this.addStroke({
        ...spec,
        len: baseLen * topScale,
        wid: baseWid * topScale * 1.12,
        valueShift: (spec.valueShift || 0) + 0.14,
        lift: baseLift + 0.02,
        pressure: (spec.pressure ?? baseWid * 0.6) + baseWid * 0.6,
        delay: Math.min(0.96, baseDelay + 0.05),
        layerPass: 2,
        brush: spec.topBrush ?? 'dab',
        pop: true,
      })
    }
    return this
  }

  addHaloRing({
    center,
    radius = 2.0,
    count = 12,
    color = '#ffd9a0',
    emit = 0.8,
    brush = 'round',
    width = 0.24,
    arcFill = 0.62,
    speed = 0.18,
    seed = 0.1,
    dome = false,
    portalClip = false,
    body = STROKE_BODY.STANDARD,
    bend = 0.14,
    phaseOffset = 0,
  }) {
    const n = Math.max(3, Math.floor(count))
    const circumference = Math.PI * 2 * Math.max(0.05, radius)
    const dashLen = (circumference / n) * arcFill
    for (let i = 0; i < n; i++) {
      const ang = phaseOffset + (i / n) * Math.PI * 2
      this.addStroke({
        pos: center,
        dir: [1, 0, 0],
        normal: [0, 0, 1],
        len: dashLen,
        wid: width,
        color,
        emit,
        brush,
        facing: STROKE_FACING.HALO,
        unlit: true,
        nofog: dome,
        motion: STROKE_MOTION.SWIRL,
        body,
        dome,
        portalClip,
        bend,
        lift: radius,
        sway: speed,
        aux: ang,
        seed: (seed + i * 0.137) % 1,
        delay: 0.04,
      })
    }
    return this
  }

  toArrays() {
    const n4 = this._count * 4
    const n3 = this._count * 3
    return {
      count: this._count,
      aPosPart: this._aPosPart.slice(0, n4),
      aDirLen: this._aDirLen.slice(0, n4),
      aNormWid: this._aNormWid.slice(0, n4),
      aColEmit: this._aColEmit.slice(0, n4),
      aStyle: this._aStyle.slice(0, n4),
      aReveal: this._aReveal.slice(0, n4),
      aShape: this._aShape.slice(0, n4),
      aCurvature: this._aCurvature.slice(0, n3),
    }
  }

  buildGeometry() {
    const geo = createProtoStrokeStripGeometry()
    const arrays = this.toArrays()
    geo.instanceCount = arrays.count
    geo.setAttribute('aPosPart', new THREE.InstancedBufferAttribute(arrays.aPosPart, 4))
    geo.setAttribute('aDirLen', new THREE.InstancedBufferAttribute(arrays.aDirLen, 4))
    geo.setAttribute('aNormWid', new THREE.InstancedBufferAttribute(arrays.aNormWid, 4))
    geo.setAttribute('aColEmit', new THREE.InstancedBufferAttribute(arrays.aColEmit, 4))
    geo.setAttribute('aStyle', new THREE.InstancedBufferAttribute(arrays.aStyle, 4))
    geo.setAttribute('aReveal', new THREE.InstancedBufferAttribute(arrays.aReveal, 4))
    geo.setAttribute('aShape', new THREE.InstancedBufferAttribute(arrays.aShape, 4))
    geo.setAttribute('aCurvature', new THREE.InstancedBufferAttribute(arrays.aCurvature, 3))

    if (arrays.count > 0) {
      const cx = (this._minX + this._maxX) * 0.5
      const cy = (this._minY + this._maxY) * 0.5
      const cz = (this._minZ + this._maxZ) * 0.5
      const rad =
        Math.hypot(this._maxX - cx, this._maxY - cy, this._maxZ - cz) + this._maxExtent + 2.0
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), rad)
    } else {
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 1)
    }

    return geo
  }
}

const PROTO_STROKE_CLOUD_VERTEX = /* glsl */ `
precision highp float;

in vec4 aPosPart;
in vec4 aDirLen;
in vec4 aNormWid;
in vec4 aColEmit;
in vec4 aStyle;
in vec4 aReveal;
in vec4 aShape;
in vec3 aCurvature;

uniform float uTime;
uniform float uAwaken;
uniform float uAwakenAge;
uniform float uDabScale;
uniform float uSwirlAmp;
uniform float uTwoTone;
uniform float uInkLine;
uniform float uIrisRadius;
uniform float uRetractRadius;
uniform float uRevealHead;
uniform float uOpacity;
uniform float uSkyPaletteTint;
uniform float uPxScale;
uniform vec2 uPointerNdc;
uniform vec2 uPointerVel;
uniform float uPointerInfluence;

uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uFogHeight;
uniform vec3 uUnderDark;
uniform vec3 uUnderLight;

uniform vec4 uPointLightPos[8];
uniform vec4 uPointLightCol[8];

out vec2 vUv;
out vec3 vCol;
out vec3 vCol2;
out vec3 vUnderCol;
out vec3 vWorldPos;
out vec3 vN;
out vec3 vT;
out vec3 vB;
out float vDist;
out float vEmit;
out float vBrush;
out float vSeed;
out float vProg;
out float vWet;
out float vFogAmt;
out float vAlphaMul;
out float vPointerWake;
out float vScreenBodyK;
out float vSunVis;
flat out int vFlags;

vec3 warmCoolSplit(vec3 c, float seed) {
  float dir = seed > 0.5 ? 1.0 : -1.0;
  vec3 shift = dir > 0.0
    ? vec3(0.14, 0.04, -0.10)
    : vec3(-0.08, 0.03, 0.14);
  return max(c * (1.0 + shift) + shift * 0.04, vec3(0.0));
}

void main() {
  float u = position.x;
  float v = position.y;

  int flags = int(aStyle.w + 0.5);
  int facing = flags & 3;
  bool isUnlit = ((flags >> 2) & 1) == 1;
  bool noFog = ((flags >> 3) & 1) == 1;
  int motion = (flags >> 4) & 3;
  bool isPop = ((flags >> 8) & 1) == 1;
  bool isDome = ((flags >> 11) & 1) == 1;

  float seed = aStyle.x;
  float brushIdx = aStyle.y;
  float pressure = aStyle.z;

  float delay = aReveal.x;
  float growSpan = max(0.02, aReveal.y);
  float ao = aReveal.z;
  float sunVis = clamp(aCurvature.z, 0.0, 1.0);

  float bend = aShape.x;
  float lift = aShape.y;
  float sway = aShape.z;
  float aux = aShape.w;

  // Paint Front awakening progression + wet edge decay
  float head = uAwaken * (1.0 + growSpan);
  float prog = clamp((head - delay) / growSpan, 0.0, 1.0);
  float ageFromAwaken = max(0.0, uAwakenAge - delay * 2.2);
  float wet = prog > 0.001 ? exp(-ageFromAwaken / 2.5) * smoothstep(0.0, 0.25, prog) : 0.0;

  float threadVis = 1.0;
  if (uRevealHead < 1.45) {
    float partU = aPosPart.w;
    threadVis = 1.0 - smoothstep(uRevealHead - 0.14, uRevealHead + 0.03, partU);
  }

  vec3 anchorW = (modelMatrix * vec4(aPosPart.xyz, 1.0)).xyz;
  vec3 dirW = normalize(mat3(modelMatrix) * aDirLen.xyz);
  vec3 normW = normalize(mat3(modelMatrix) * aNormWid.xyz);

  float len = aDirLen.w * uDabScale;
  float wid = aNormWid.w * uDabScale;

  if (uRetractRadius > 0.01) {
    float rOrigin = length(anchorW.xy);
    float retractMask = smoothstep(uRetractRadius - 1.5, uRetractRadius + 1.5, rOrigin);
    threadVis *= retractMask;
  }

  float irisRimBoost = 0.0;
  if (uIrisRadius > 0.01) {
    float rXY = length(anchorW.xy);
    float swirlPerturb = sin(atan(anchorW.y, anchorW.x) * 3.0 + seed * 6.2831 - uTime * 0.9) * 0.65;
    float effIris = max(0.0, uIrisRadius + swirlPerturb * smoothstep(0.1, 1.2, uIrisRadius));
    float holeMask = smoothstep(effIris * 0.62, effIris * 1.08 + 0.45, rXY);
    threadVis *= holeMask;
    float rimDelta = (rXY - effIris) / max(1.0, uIrisRadius * 0.22 + 0.9);
    irisRimBoost = exp(-rimDelta * rimDelta * 2.6) * smoothstep(0.05, 0.8, uIrisRadius) * (1.0 - smoothstep(11.5, 14.5, uIrisRadius));
  }

  // Motion modulation (wind sway, Van Gogh swirl drift, water/electric pulse)
  if (motion == 1) {
    float ph = uTime * (1.1 + sway) + seed * 6.2831 + anchorW.x * 0.18 + anchorW.z * 0.15;
    anchorW += vec3(sin(ph), cos(ph * 0.7) * 0.35, cos(ph * 0.9)) * (0.14 * uSwirlAmp * (0.4 + u * 0.6));
  } else if (motion == 2) {
    float ph = uTime * (0.45 + abs(sway)) + seed * 6.2831;
    bend += sin(ph) * 0.12 * uSwirlAmp;
    if (!isDome && facing != 3) {
      anchorW += dirW * sin(ph * 0.6) * 0.08 * uSwirlAmp;
    }
  } else if (motion == 3) {
    float snap = floor(uTime * 10.0 + seed * 19.0);
    float jag = fract(sin(snap * 12.9898 + u * 78.233) * 43758.5453) * 2.0 - 1.0;
    anchorW += normW * jag * (0.18 * (0.3 + abs(sway))) * sin(u * 3.14159);
  }

  if (isPop && uAwaken < 0.999) {
    float popScale = smoothstep(0.0, 0.35, prog);
    len *= mix(0.25, 1.0, popScale);
    wid *= mix(0.25, 1.0, popScale);
  }

  vec3 toCamVec = cameraPosition - anchorW;
  float dist = max(0.001, length(toCamVec));
  vec3 toCam = toCamVec / dist;

  float nearThin = isDome ? 1.0 : smoothstep(0.12, 0.60, dist / max(len, 0.05));
  wid *= mix(0.28, 1.0, nearThin);

  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);

  float pointerWake = 0.0;
  if (isDome && uPointerInfluence > 0.001) {
    vec4 anchorClip = projectionMatrix * viewMatrix * vec4(anchorW, 1.0);
    if (anchorClip.w > 0.001) {
      vec2 anchorNdc = anchorClip.xy / anchorClip.w;
      vec2 deltaNdc = anchorNdc - uPointerNdc;
      float ndcDist = length(deltaNdc);
      float radial = exp(-ndcDist * ndcDist * 6.5) * smoothstep(0.75, 0.08, ndcDist);
      float velMag = length(uPointerVel);
      float energy = uPointerInfluence * (0.42 + 0.58 * clamp(velMag * 0.55, 0.0, 1.0));
      pointerWake = clamp(radial * energy, 0.0, 1.0);

      if (pointerWake > 0.001) {
        vec2 dirFromPtr = ndcDist > 0.002 ? (deltaNdc / ndcDist) : vec2(1.0, 0.0);
        vec2 swirl2d = vec2(-dirFromPtr.y, dirFromPtr.x);
        vec2 velDir = velMag > 0.04 ? (uPointerVel / velMag) : swirl2d;
        float velWeight = clamp(velMag * 0.48, 0.0, 0.72);
        vec2 flow2d = normalize(mix(swirl2d, velDir, velWeight) + vec2(0.0001, 0.0));

        vec3 flowW = camRight * flow2d.x + camUp * flow2d.y;
        vec3 viewDir = -toCam;
        flowW = flowW - viewDir * dot(flowW, viewDir);
        float flowLen = length(flowW);
        if (flowLen > 0.001) {
          flowW /= flowLen;
          float styleFlow = mix(1.0, 1.32, clamp(uSwirlAmp, 0.0, 1.0));
          dirW = normalize(mix(dirW, flowW, pointerWake * 0.24 * styleFlow));
          bend += (dot(flowW, cross(viewDir, dirW)) * 0.22 + 0.06 * sin(uTime * 1.4 + seed * 6.2831)) * pointerWake;
          float dispMag = dist * 0.0095 * pointerWake * styleFlow;
          anchorW += flowW * dispMag * (0.45 + 0.55 * u);
        }
      }
    }
  }

  vec3 tangentW = dirW;
  vec3 sideW;
  vec3 surfN = normW;
  vec3 worldPos;

  // Lateral curve bend: lat = v * wid + bend * len * (0.25 - (u - 0.5)^2) * 2.0
  float uCentered = u - 0.5;
  float curveOffset = bend * len * (0.25 - uCentered * uCentered) * 2.0;
  float lat = v * wid + curveOffset;

  if (facing == 3) {
    float theta = aux + uTime * sway * (0.55 + uSwirlAmp * 0.75);
    float arcAng = len / max(0.15, lift);
    float localAng = theta + uCentered * arcAng;
    vec3 radialDir = normalize(camRight * cos(localAng) + camUp * sin(localAng));
    tangentW = normalize(-camRight * sin(localAng) + camUp * cos(localAng));
    sideW = radialDir;
    surfN = toCam;
    worldPos = anchorW + radialDir * (lift + lat);
  } else if (facing == 2) {
    float ang = aux + seed * 6.28318 + uTime * sway * 0.25;
    float ca = cos(ang);
    float sa = sin(ang);
    tangentW = normalize(camRight * ca + camUp * sa);
    sideW = normalize(-camRight * sa + camUp * ca);
    surfN = toCam;
    worldPos = anchorW + tangentW * (uCentered * len) + sideW * lat;
  } else if (facing == 1) {
    // Surface-conforming curved 6x2 strip with monotonic physical normal lift
    float pLift = pressure > 0.0 ? (0.036 * pressure / (pressure + 0.22)) : 0.0;
    float totalLift = lift + pLift;

    vec3 s = cross(normW, dirW);
    float sLen = length(s);
    sideW = sLen > 0.001
      ? s / sLen
      : normalize(cross(abs(normW.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), normW));
    tangentW = normalize(cross(sideW, normW));

    float kAlong = clamp(aCurvature.x, -1.35 / max(len, 0.05), 1.35 / max(len, 0.05));
    float kAcross = clamp(aCurvature.y, -1.35 / max(wid, 0.05), 1.35 / max(wid, 0.05));

    float xAlong = uCentered * len;
    float yAcross = lat;
    float curvDrop = -0.5 * (kAlong * xAlong * xAlong + kAcross * yAcross * yAcross);

    worldPos = anchorW + normW * (totalLift + curvDrop) + tangentW * xAlong + sideW * yAcross;
    surfN = normalize(normW + tangentW * (kAlong * xAlong) + sideW * (kAcross * yAcross));
  } else {
    // facing == 0: anchored ribbon along dirW
    vec3 s = cross(dirW, toCam);
    float sLen = length(s);
    if (sLen < 0.002) {
      s = cross(dirW, camUp);
      sLen = max(0.001, length(s));
    }
    sideW = s / sLen;
    tangentW = dirW;
    surfN = normalize(cross(sideW, tangentW));
    if (dot(surfN, toCam) < 0.0) surfN = -surfN;
    worldPos = anchorW + tangentW * (uCentered * len) + sideW * lat;
  }

  // Screen-size relief & specular attenuation prevents sub-pixel sparkle on distant / narrow strokes
  float bodyK = clamp((wid * uPxScale / max(dist, 1e-3)) / 9.0, 0.28, 1.0);

  vec3 pigment = aColEmit.rgb;
  float emit = aColEmit.w;

  float luma = dot(pigment, vec3(0.299, 0.587, 0.114));
  vec3 underCol = mix(uUnderDark, uUnderLight, clamp(luma * 1.15 * ao * (0.65 + 0.35 * sunVis), 0.0, 1.0));

  vec3 litCol = pigment;
  if (!isUnlit) {
    float ndl = dot(surfN, uSunDir);
    float pool = 0.86 + 0.20 * sin(anchorW.x * 0.08 + uTime * 0.14) * cos(anchorW.z * 0.07 - uTime * 0.11);

    // Blender EEVEE Sanctuary_SkyFill + cool hemisphere ambient fill (occluded by contact AO)
    vec3 coolSkyFill = clamp(uSkyColor * 2.4 + vec3(0.18, 0.22, 0.30), 0.0, 1.0);
    vec3 groundBounce = clamp(uGroundColor * 1.6 + uSkyColor * 0.6 + vec3(0.05, 0.05, 0.07), 0.0, 1.0);
    vec3 hemi = mix(groundBounce, coolSkyFill, surfN.y * 0.5 + 0.5);
    vec3 oppFillDir = normalize(vec3(-uSunDir.x, 0.62, -uSunDir.z * 0.5 - 0.35));
    float oppFill = clamp(dot(surfN, oppFillDir) * 0.5 + 0.5, 0.0, 1.0);
    vec3 ambientLight = (hemi * 0.36 + coolSkyFill * (0.14 * oppFill)) * ao;

    // Blender EEVEE Sanctuary_Sun crisp direct sun term gated 100% by directional sunVis
    float directDiff = pow(clamp((ndl + 0.08) / 1.08, 0.0, 1.0), 0.95);
    vec3 directSun = uSunColor * (1.26 * directDiff * pool * sunVis);

    vec3 pointLightAccum = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float invRangeSq = uPointLightPos[i].w;
      if (invRangeSq <= 0.0) continue;
      vec3 toL = uPointLightPos[i].xyz - anchorW;
      float d2 = dot(toL, toL);
      float atten = clamp(1.0 - d2 * invRangeSq, 0.0, 1.0);
      atten = atten * atten;
      if (atten > 0.001) {
        vec3 lDir = toL * inversesqrt(max(d2, 0.0001));
        float pWrap = clamp((dot(surfN, lDir) + 0.55) / 1.55, 0.0, 1.0);
        pointLightAccum += uPointLightCol[i].rgb * uPointLightCol[i].w * atten * pWrap;
      }
    }

    litCol = pigment * (ambientLight + directSun + pointLightAccum * (ao * mix(0.22, 1.0, sunVis)));
  }

  if (emit > 0.0) {
    litCol += pigment * emit;
  }
  if (irisRimBoost > 0.001) {
    litCol += vec3(1.55, 0.46, 0.10) * irisRimBoost * 0.9;
  }

  if (uSkyPaletteTint > 0.001 && isDome) {
    vec3 palTint = mix(uFogColor, uSkyColor, 0.65) + uSunColor * 0.06;
    float baseLuma = max(0.004, dot(litCol, vec3(0.2126, 0.7152, 0.0722)));
    float tintLuma = max(0.004, dot(palTint, vec3(0.2126, 0.7152, 0.0722)));
    vec3 chromaMatched = palTint * clamp(baseLuma / tintLuma, 0.45, 1.35);
    litCol = mix(litCol, chromaMatched, uSkyPaletteTint);
  }

  float fogAmt = 0.0;
  if (!noFog && !isDome) {
    float heightFactor = exp(-max(0.0, anchorW.y + 18.0) / max(8.0, uFogHeight));
    fogAmt = clamp(1.0 - exp(-dist * uFogDensity * (0.45 + 0.55 * heightFactor)), 0.0, 0.78);
  }

  vUv = vec2(u, v + 0.5);
  vCol = litCol;
  vCol2 = warmCoolSplit(litCol, seed);
  vUnderCol = underCol;
  vWorldPos = worldPos;
  vN = surfN;
  vT = tangentW;
  vB = sideW;
  vDist = dist;
  vEmit = emit + irisRimBoost * 0.6;
  vBrush = brushIdx;
  vSeed = seed;
  vProg = prog;
  vWet = wet;
  vFogAmt = fogAmt;
  vAlphaMul = threadVis * uOpacity * (isDome ? 1.0 : smoothstep(0.03, 0.14, nearThin));
  vPointerWake = pointerWake;
  vScreenBodyK = bodyK;
  vSunVis = sunVis;
  vFlags = flags;

  vec4 clipPos = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
  // On facing == 1 (SURFACE), rely purely on monotonic physical normal lift (no discrete clipPos.z nudge)
  if (facing != 1) {
    clipPos.z -= (aReveal.w - 1.0) * 0.00018 * clipPos.w;
  }
  gl_Position = clipPos;
}
`

const PROTO_STROKE_CLOUD_FRAGMENT = /* glsl */ `
precision highp float;

uniform sampler2D uBrush;
uniform float uTime;
uniform float uHeight;
uniform float uRelief;
uniform float uMicro;
uniform float uGloss;
uniform float uTwoTone;
uniform float uStreak;
uniform float uWash;
uniform float uKnifeBias;
uniform float uGoldBoost;
uniform float uAwaken;
uniform float uIsAdditive;
uniform float uIsTranslucent;

uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
uniform vec3 uFogColor;

uniform float uPortalClipActive;
uniform float uPortalApertureRadius;
uniform float uPortalCamZ;
uniform float uSkyPortalMode;
uniform vec2 uPointerNdc;
uniform vec2 uPointerVel;
uniform float uPointerInfluence;

in vec2 vUv;
in vec3 vCol;
in vec3 vCol2;
in vec3 vUnderCol;
in vec3 vWorldPos;
in vec3 vN;
in vec3 vT;
in vec3 vB;
in float vDist;
in float vEmit;
in float vBrush;
in float vSeed;
in float vProg;
in float vWet;
in float vFogAmt;
in float vAlphaMul;
in float vPointerWake;
in float vScreenBodyK;
in float vSunVis;
flat in int vFlags;

layout(location = 0) out vec4 gColor;
layout(location = 1) out highp vec4 gAux;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

void cellUvBounds(float brushIndex, vec2 localUv, out vec2 atlasUv, out vec2 cellMin, out vec2 cellMax) {
  float idx = clamp(floor(brushIndex + 0.5), 0.0, 15.0);
  float col = mod(idx, 4.0);
  float row = floor(idx * 0.25);
  vec2 cellBase = vec2(col, row) * 0.25;
  // Half-texel clamp inside the 512x256 cell of the 2048x1024 atlas
  cellMin = cellBase + vec2(0.5 / 2048.0, 0.5 / 1024.0);
  cellMax = cellBase + vec2(0.25 - 0.5 / 2048.0, 0.25 - 0.5 / 1024.0);
  vec2 insetUv = clamp(localUv, vec2(0.002, 0.004), vec2(0.998, 0.996));
  atlasUv = cellBase + insetUv * 0.25;
}

void main() {
  if (vAlphaMul < 0.01) discard;

  int body = (vFlags >> 6) & 3;
  bool isSolid = ((vFlags >> 9) & 1) == 1;
  bool isDome = ((vFlags >> 11) & 1) == 1;
  bool portalClip = ((vFlags >> 12) & 1) == 1;

  if (portalClip && uPortalClipActive > 0.5 && uPortalCamZ > 0.25 && vWorldPos.z < 0.0) {
    float denom = max(0.0001, uPortalCamZ - vWorldPos.z);
    float tPlane = uPortalCamZ / denom;
    vec2 hitXY = mix(cameraPosition.xy, vWorldPos.xy, tPlane);
    if (length(hitXY) > uPortalApertureRadius) discard;
  }

  if (uSkyPortalMode > 0.5) {
    bool isExteriorSky = uSkyPortalMode < 1.5;
    if (uPortalCamZ > 0.25) {
      bool portalOpen = uPortalApertureRadius > 0.05;
      bool inFrontOfPortal = vWorldPos.z < 0.0 && vWorldPos.z < uPortalCamZ;
      bool insideIris = false;
      if (portalOpen && inFrontOfPortal) {
        float denom = max(0.0001, uPortalCamZ - vWorldPos.z);
        float tPlane = uPortalCamZ / denom;
        vec2 hitXY = mix(cameraPosition.xy, vWorldPos.xy, tPlane);
        insideIris = length(hitXY) <= uPortalApertureRadius;
      }
      if (isExteriorSky && insideIris) discard;
      if (!isExteriorSky && !insideIris) discard;
    } else if (isExteriorSky && uPortalApertureRadius > 0.05 && vWorldPos.z < 0.0) {
      discard;
    }
  }

  float effectiveBrush = vBrush;
  if (uKnifeBias > 0.5 && vBrush < 8.0) {
    effectiveBrush = mod(vBrush, 2.0) < 0.5 ? 8.0 : 9.0;
  }

  vec2 atlasUv;
  vec2 cellMin;
  vec2 cellMax;
  cellUvBounds(effectiveBrush, vUv, atlasUv, cellMin, cellMax);
  vec3 b = texture(uBrush, atlasUv).rgb;

  if (uKnifeBias > 0.01 && uKnifeBias <= 0.5 && vBrush < 8.0) {
    vec2 kUv;
    vec2 kMin;
    vec2 kMax;
    cellUvBounds(8.0, vUv, kUv, kMin, kMax);
    vec3 bk = texture(uBrush, kUv).rgb;
    b = mix(b, bk, uKnifeBias * 2.0);
  }

  float a = b.g * vAlphaMul;

  // Watercolour wash pigment variation:
  // On opaque alphaToCoverage strokes, keep solid-core alpha intact (zero MSAA screen-door dithering)
  // and express granulation / wet-edge pooling cleanly through pigment value & chroma.
  float washAmt = uWash;
  float rim = 1.0 - smoothstep(0.15, 0.85, b.g);
  float washBlotch = 1.0;
  if (washAmt > 0.01) {
    float gran = noise2(vUv * vec2(7.5, 3.8) + vec2(vSeed * 31.7, vSeed * 17.3));
    float gran2 = noise2(vUv * vec2(15.0, 7.5) - vec2(vSeed * 11.1, vSeed * 23.9));
    washBlotch = 0.84 + 0.30 * (gran * 0.65 + gran2 * 0.35);
    if (uIsTranslucent > 0.5) {
      float alphaWashWeight = (isDome && isSolid && uSkyPortalMode > 1.5) ? 0.12 : 1.0;
      a *= mix(1.0, clamp(washBlotch * (0.78 + 0.30 * rim), 0.25, 1.0), washAmt * alphaWashWeight);
    }
  }

  if (a < 0.06) discard;

  // Underpainting -> Paint Front bristle-tip draw reveal
  float front = vUv.x + (b.b - 0.5) * 0.14;
  float revealed = uAwaken >= 0.995
    ? 1.0
    : smoothstep(front - 0.08, front + 0.06, vProg);
  float wf = uAwaken >= 0.995
    ? 0.0
    : exp(-pow((vProg - front) / 0.09, 2.0)) * smoothstep(0.02, 0.14, vProg) * (1.0 - smoothstep(0.92, 1.0, vProg));
  float wet = clamp(vWet + wf * 0.85, 0.0, 1.0);

  // Two-tone pigment split & subtle coherent bristle streak variation
  vec3 fullCol = mix(vCol, vCol2, smoothstep(0.50, 0.82, b.b) * uTwoTone);
  fullCol *= 1.0 + (b.b - 0.5) * uStreak;

  if (washAmt > 0.01) {
    fullCol *= mix(1.0, washBlotch, washAmt * 0.55);
    fullCol *= 1.0 - 0.28 * rim * washAmt;
  }

  vec3 col = mix(vUnderCol * (0.86 + 0.28 * b.b), fullCol, revealed);
  col += fullCol * wf * 0.40 + vec3(0.28, 0.24, 0.18) * wf * 0.26;

  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vWorldPos);
  if (dot(N, V) < 0.0) N = -N;

  float bodyK = vScreenBodyK;
  float sunVis = clamp(vSunVis, 0.0, 1.0);
  float domeReliefMul = isDome ? 0.09 : 1.0;
  float reliefScale = uRelief * domeReliefMul * (1.0 - washAmt * 0.72) * mix(0.45, 1.0, bodyK);

  if (reliefScale > 0.01 && uIsAdditive < 0.5) {
    // Crisp 1.6-texel central differences on the 2048x1024 atlas with hy * 0.5 lateral damping
    vec2 texStep = vec2(1.6 / 2048.0, 1.6 / 1024.0);
    float hR = texture(uBrush, clamp(atlasUv + vec2(texStep.x, 0.0), cellMin, cellMax)).r;
    float hL = texture(uBrush, clamp(atlasUv - vec2(texStep.x, 0.0), cellMin, cellMax)).r;
    float hU = texture(uBrush, clamp(atlasUv + vec2(0.0, texStep.y), cellMin, cellMax)).r;
    float hD = texture(uBrush, clamp(atlasUv - vec2(0.0, texStep.y), cellMin, cellMax)).r;

    float hx = (hR - hL) * reliefScale;
    float hy = (hU - hD) * reliefScale * 0.5;
    vec3 perturbed = normalize(N - normalize(vT) * hx - normalize(vB) * hy);

    float microDiff = (dot(perturbed, uSunDir) - dot(N, uSunDir)) * uMicro * mix(0.28, 1.0, sunVis);
    col *= max(0.42, 1.0 + microDiff);

    // Wet Blinn-Phong sun specular sheen gated by direct sunVis and attenuated by bodyK
    if (!isDome) {
      vec3 H = normalize(uSunDir + V);
      float shininess = mix(28.0, 68.0, wet);
      float spec = pow(max(dot(perturbed, H), 0.0), shininess) * uGloss * (0.35 + 0.95 * wet) * b.r * bodyK * sunVis;
      col += uSunColor * spec * 0.52;
    }
    N = perturbed;
  }

  // Warm grazing backlight rim restricted strictly to sunlit vertical/curved silhouettes
  if (!isDome && uIsAdditive < 0.5) {
    float ndv = abs(dot(N, V));
    float grazing = pow(clamp(1.0 - ndv, 0.0, 1.0), 2.4);
    float backBias = 0.45 + 0.55 * clamp(-dot(N, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
    vec3 warmRimTint = mix(vec3(1.0, 0.82, 0.58), uSunColor, 0.55);
    float rimStyleScale = mix(1.0, 0.78, washAmt);
    float vertMask = 1.0 - smoothstep(0.45, 0.82, abs(N.y));
    float lumaMask = clamp(dot(col, vec3(0.299, 0.587, 0.114)) * 3.2, 0.06, 1.0);
    float rimEnergy = grazing * backBias * (0.32 + 0.68 * revealed) * rimStyleScale * (0.08 + 0.92 * sunVis) * vertMask * lumaMask;
    col += warmRimTint * rimEnergy * 0.22;
  }

  // Gold Leaf metallic reflection (body == 3 or luminous accents under Gold Leaf style)
  float goldWeight = body == 3
    ? (0.65 + 0.35 * uGoldBoost)
    : (uGoldBoost > 0.45 && vEmit > 0.15 ? (uGoldBoost - 0.45) * 1.15 : 0.0);

  if (goldWeight > 0.01 && uIsAdditive < 0.5) {
    vec3 R = reflect(-V, N);
    float skyLand = smoothstep(-0.25, 0.45, R.y);
    vec3 goldSky = vec3(1.18, 0.92, 0.48);
    vec3 goldLand = vec3(0.46, 0.28, 0.08);
    vec3 giltRefl = mix(goldLand, goldSky, skyLand);
    vec3 H = normalize(uSunDir + V);
    float metalFlash = pow(max(dot(N, H), 0.0), 14.0) * 1.65 * bodyK * sunVis;
    vec3 giltCol = giltRefl * (0.72 + 0.32 * b.r) + vec3(1.35, 1.02, 0.46) * metalFlash;
    col = mix(col, giltCol, clamp(goldWeight * revealed, 0.0, 0.92));
  }

  if (isDome && uPointerInfluence > 0.001 && vPointerWake > 0.001) {
    float velBoost = 0.55 + 0.45 * clamp(length(uPointerVel) * 0.45, 0.0, 1.0);
    float ridge = smoothstep(0.28, 0.88, b.r) * (0.65 + 0.35 * b.b);
    float oilSheen = ridge * mix(0.22, 0.52, clamp(uGloss, 0.0, 1.0)) * (1.0 - washAmt * 0.78);
    float washBloom = (0.35 + 0.65 * (1.0 - rim)) * washAmt * 0.14;
    float shimmer = clamp(vPointerWake * velBoost * (oilSheen + washBloom), 0.0, 0.16);
    vec3 shimmerTint = mix(
      mix(uSkyColor * 1.45 + vec3(0.08, 0.10, 0.14), uSunColor * 0.72 + vec3(0.18, 0.15, 0.11), 0.42),
      vec3(0.95, 0.76, 0.40),
      clamp(uGoldBoost * 0.55, 0.0, 0.55)
    );
    if (uIsAdditive < 0.5) {
      col += shimmerTint * shimmer * (0.35 + 0.65 * (1.0 - washAmt * 0.5));
    } else {
      col *= 1.0 + shimmer * 0.55;
    }
  }

  if (uIsAdditive < 0.5 && vFogAmt > 0.001) {
    col = mix(col, uFogColor, vFogAmt);
  }

  if (uIsAdditive > 0.5) {
    gColor = vec4(col * a, 0.0);
    gAux = vec4(0.0);
    return;
  }

  float bodyWeight = isSolid ? 1.08 : (body == 3 ? 1.22 : (body == 1 ? 0.78 : 1.0));
  // Attenuate gAux.r paintHeight by bodyK so distant/foreshortened strokes fuse smoothly
  float paintHeight = clamp(b.r * uHeight * bodyWeight * bodyK * (0.45 + 0.55 * revealed), 0.0, 2.0);
  paintHeight *= isDome ? 0.09 : 1.0;

  float logDepth = isDome ? 1.0 : clamp(log2(1.0 + vDist) / 11.0, 0.01, 0.92);
  float emitOut = max(0.0, vEmit * revealed + wf * 0.45 + (body == 3 ? 0.25 * goldWeight : 0.0));

  gColor = vec4(col, a);
  gAux = vec4(paintHeight, logDepth, emitOut, uIsTranslucent > 0.5 ? a : 1.0);
}
`

export function createProtoStrokeCloudMaterial({
  mode = 'opaque', // 'opaque' | 'translucent' | 'additive'
  brushAtlas = null,
  awaken = 1.0,
  opacity = 1.0,
  depthTest = true,
  depthWrite = undefined,
  skyPortalMode = 0.0,
  skyPaletteTint = 0.0,
} = {}) {
  const isAdditive = mode === 'additive'
  const isTranslucent = mode === 'translucent'
  const atlas = brushAtlas || getSharedProtoBrushAtlas()
  const su = protoPaintRuntimeRef.strokeUniforms

  const uniforms = {
    uBrush: { value: atlas },
    uTime: { value: 0 },
    uAwaken: { value: awaken },
    uAwakenAge: { value: awaken >= 0.99 ? 10.0 : 0.0 },
    uHeight: { value: su.uHeight },
    uRelief: { value: su.uRelief },
    uMicro: { value: su.uMicro },
    uGloss: { value: su.uGloss },
    uTwoTone: { value: su.uTwoTone },
    uStreak: { value: su.uStreak },
    uWash: { value: su.uWash },
    uKnifeBias: { value: su.uKnifeBias },
    uSwirlAmp: { value: su.uSwirlAmp },
    uGoldBoost: { value: su.uGoldBoost },
    uDabScale: { value: su.uDabScale },
    uInkLine: { value: su.uInkLine },
    uPxScale: { value: protoPaintRuntimeRef.pxScale },
    uIrisRadius: { value: 0.0 },
    uRetractRadius: { value: 0.0 },
    uRevealHead: { value: 2.0 },
    uOpacity: { value: opacity },
    uIsAdditive: { value: isAdditive ? 1.0 : 0.0 },
    uIsTranslucent: { value: isTranslucent ? 1.0 : 0.0 },

    uSunDir: { value: paintRuntimeRef.sunDir.clone() },
    uSunColor: { value: paintRuntimeRef.sunColor.clone() },
    uSkyColor: { value: paintRuntimeRef.skyColor.clone() },
    uGroundColor: { value: paintRuntimeRef.groundColor.clone() },
    uFogColor: { value: paintRuntimeRef.fogColor.clone() },
    uFogDensity: { value: paintRuntimeRef.fogDensity },
    uFogHeight: { value: paintRuntimeRef.fogHeight },
    uUnderDark: { value: paintRuntimeRef.underDark.clone() },
    uUnderLight: { value: paintRuntimeRef.underLight.clone() },

    uPointLightPos: { value: paintRuntimeRef.pointLightPos },
    uPointLightCol: { value: paintRuntimeRef.pointLightCol },

    uPortalClipActive: { value: 0.0 },
    uPortalApertureRadius: { value: 0.0 },
    uPortalCamZ: { value: 36.0 },
    uSkyPortalMode: { value: skyPortalMode },
    uSkyPaletteTint: { value: skyPaletteTint },
    uPointerNdc: { value: new THREE.Vector2(0, 0) },
    uPointerVel: { value: new THREE.Vector2(0, 0) },
    uPointerInfluence: { value: 0.0 },
  }

  const matConfig = {
    glslVersion: THREE.GLSL3,
    vertexShader: PROTO_STROKE_CLOUD_VERTEX,
    fragmentShader: PROTO_STROKE_CLOUD_FRAGMENT,
    uniforms,
    side: THREE.DoubleSide,
    depthTest,
    depthWrite: depthWrite !== undefined ? depthWrite : !isAdditive && !isTranslucent,
    transparent: isAdditive || isTranslucent,
    toneMapped: false,
    fog: false,
  }

  if (isAdditive) {
    matConfig.blending = THREE.CustomBlending
    matConfig.blendSrc = THREE.OneFactor
    matConfig.blendDst = THREE.OneFactor
    matConfig.blendEquation = THREE.AddEquation
    matConfig.blendSrcAlpha = THREE.OneFactor
    matConfig.blendDstAlpha = THREE.OneFactor
    matConfig.blendEquationAlpha = THREE.AddEquation
  } else if (isTranslucent) {
    matConfig.blending = THREE.CustomBlending
    matConfig.blendSrc = THREE.SrcAlphaFactor
    matConfig.blendDst = THREE.OneMinusSrcAlphaFactor
    matConfig.blendEquation = THREE.AddEquation
    matConfig.blendSrcAlpha = THREE.OneFactor
    matConfig.blendDstAlpha = THREE.OneMinusSrcAlphaFactor
    matConfig.blendEquationAlpha = THREE.AddEquation
  } else {
    matConfig.blending = THREE.NoBlending
    matConfig.alphaToCoverage = true
  }

  const mat = new THREE.ShaderMaterial(matConfig)
  mat.userData.isStrokeCloud = true
  mat.userData.isProtoStrokeCloud = true
  mat.userData.__mrtPatched = true
  return mat
}

/**
 * Synchronizes a prototype StrokeCloudMaterial with the live prototype Paint Style runtime,
 * screen-size attenuation uniform (uPxScale), and Sanctuary Palette atmosphere.
 */
export function syncProtoStrokeMaterialUniforms(mat, overrides = null) {
  if (!mat || !mat.uniforms) return
  const u = mat.uniforms
  const su = protoPaintRuntimeRef.strokeUniforms

  u.uTime.value = paintRuntimeRef.time
  u.uHeight.value = su.uHeight
  u.uRelief.value = su.uRelief
  u.uMicro.value = su.uMicro
  u.uGloss.value = su.uGloss
  u.uTwoTone.value = su.uTwoTone
  u.uStreak.value = su.uStreak
  u.uWash.value = su.uWash
  u.uKnifeBias.value = su.uKnifeBias
  u.uSwirlAmp.value = su.uSwirlAmp
  u.uGoldBoost.value = su.uGoldBoost
  u.uDabScale.value = su.uDabScale
  u.uInkLine.value = su.uInkLine
  if (u.uPxScale) {
    u.uPxScale.value = protoPaintRuntimeRef.pxScale
  }

  u.uSunDir.value.copy(paintRuntimeRef.sunDir)
  u.uSunColor.value.copy(paintRuntimeRef.sunColor)
  u.uSkyColor.value.copy(paintRuntimeRef.skyColor)
  u.uGroundColor.value.copy(paintRuntimeRef.groundColor)
  u.uFogColor.value.copy(paintRuntimeRef.fogColor)
  u.uFogDensity.value = paintRuntimeRef.fogDensity
  u.uFogHeight.value = paintRuntimeRef.fogHeight
  u.uUnderDark.value.copy(paintRuntimeRef.underDark)
  u.uUnderLight.value.copy(paintRuntimeRef.underLight)

  u.uPortalClipActive.value = paintRuntimeRef.portalClipActive
  u.uPortalApertureRadius.value = paintRuntimeRef.portalApertureRadius
  u.uPortalCamZ.value = paintRuntimeRef.portalCamZ

  if (overrides) {
    if (overrides.awaken !== undefined) u.uAwaken.value = overrides.awaken
    if (overrides.awakenAge !== undefined) u.uAwakenAge.value = overrides.awakenAge
    if (overrides.pxScale !== undefined && u.uPxScale) u.uPxScale.value = overrides.pxScale
    if (overrides.irisRadius !== undefined) u.uIrisRadius.value = overrides.irisRadius
    if (overrides.retractRadius !== undefined) u.uRetractRadius.value = overrides.retractRadius
    if (overrides.revealHead !== undefined) u.uRevealHead.value = overrides.revealHead
    if (overrides.opacity !== undefined) u.uOpacity.value = overrides.opacity
    if (overrides.time !== undefined) u.uTime.value = overrides.time
    if (overrides.skyPortalMode !== undefined) u.uSkyPortalMode.value = overrides.skyPortalMode
    if (overrides.skyPaletteTint !== undefined) u.uSkyPaletteTint.value = overrides.skyPaletteTint
    if (overrides.portalCamZ !== undefined) u.uPortalCamZ.value = overrides.portalCamZ
    if (overrides.portalApertureRadius !== undefined) {
      u.uPortalApertureRadius.value = overrides.portalApertureRadius
    }
    if (overrides.pointerNdc !== undefined && u.uPointerNdc) {
      const p = overrides.pointerNdc
      if (Array.isArray(p)) u.uPointerNdc.value.set(p[0] || 0, p[1] || 0)
      else if (p) u.uPointerNdc.value.set(p.x || 0, p.y || 0)
    }
    if (overrides.pointerVel !== undefined && u.uPointerVel) {
      const v = overrides.pointerVel
      if (Array.isArray(v)) u.uPointerVel.value.set(v[0] || 0, v[1] || 0)
      else if (v) u.uPointerVel.value.set(v.x || 0, v.y || 0)
    }
    if (overrides.pointerInfluence !== undefined && u.uPointerInfluence) {
      const inf = Number(overrides.pointerInfluence)
      u.uPointerInfluence.value = Number.isFinite(inf) ? Math.max(0, Math.min(1, inf)) : 0
    }
  }
}
