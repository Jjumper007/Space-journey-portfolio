import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { MAIN_FLIGHT_CURVE } from '../state/flightCurve.js'
import { worldRef } from '../state/gameState.js'
import { paintRuntimeRef } from './paintStyleStore.js'
import {
  STROKE_BODY,
  STROKE_FACING,
  STROKE_MOTION,
  StrokeBuilder,
  createStrokeCloudMaterial,
  syncStrokeMaterialUniforms,
} from './strokeCloud.js'
import { scatterCurveStrokes } from './strokeScatter.js'

export const MAIN_FLIGHT_RIBBON_SEGMENTS = 900

const _rayOriginTmp = new THREE.Vector3()
const _rayDirTmp = new THREE.Vector3()

const RIBBON_VERTEX_SHADER = /* glsl */ `
precision highp float;

in vec3 aTangent;
in float aSideSign;
in float aArcLength;
in float aArcU;

uniform float uTime;
uniform float uRadius;
uniform float uMinPx;
uniform vec3 uRayOrigin;
uniform vec3 uRayDir;
uniform float uCursorActive;
uniform float uCursorEnergy;
uniform float uHeadL;

out vec3 vWorld;
out float vSide;
out float vArcL;
out float vArcU;
out float vPluck;

void main() {
  vec3 center = (modelMatrix * vec4(position, 1.0)).xyz;
  vec3 tang = normalize(mat3(modelMatrix) * aTangent);

  // ysuriadesign.co ringing-string cursor pluck displacement
  float pluckAmt = 0.0;
  if (uCursorActive > 0.001) {
    vec3 rel = center - uRayOrigin;
    float along = max(0.0, dot(rel, uRayDir));
    vec3 closest = uRayOrigin + uRayDir * along;
    vec3 diff = center - closest;
    float d = length(diff);
    vec3 pushDir = d > 1e-4 ? (diff / d) : cross(tang, uRayDir);
    pushDir = pushDir - tang * dot(pushDir, tang);
    float pLen = length(pushDir);
    if (pLen > 1e-4) {
      pushDir /= pLen;
      float env = exp(-d * d / (2.5 + along * 0.03)) * smoothstep(220.0, 0.0, along) * uCursorActive;
      float ring = 0.18 + 0.65 * uCursorEnergy + sin(uTime * 28.0 - aArcLength * 0.85) * 0.28 * uCursorEnergy;
      center += pushDir * (env * ring);
      pluckAmt = clamp(env * (0.4 + 0.9 * uCursorEnergy), 0.0, 1.0);
    }
  }

  vec3 toCamVec = cameraPosition - center;
  float dist = max(0.001, length(toCamVec));
  vec3 toCam = toCamVec / dist;

  vec3 side = cross(tang, toCam);
  float sLen = length(side);
  if (sLen < 0.002) {
    vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    side = cross(tang, camUp);
    sLen = max(0.001, length(side));
  }
  side /= sLen;

  float headDist = (aArcLength - uHeadL) / 10.5;
  float headWiden = exp(-headDist * headDist) * 0.04;
  float halfW = max(uRadius + headWiden, dist * uMinPx);

  vec3 worldPos = center + side * (aSideSign * halfW);

  vWorld = worldPos;
  vSide = aSideSign;
  vArcL = aArcLength;
  vArcU = aArcU;
  vPluck = pluckAmt;

  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`

const RIBBON_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uHeadL;
uniform float uTotalLength;
uniform vec3 uCameraPos;
uniform float uPortalClipActive;
uniform float uPortalApertureRadius;
uniform float uFocusDim;
uniform float uOpacity;
uniform float uGoldBoost;

in vec3 vWorld;
in float vSide;
in float vArcL;
in float vArcU;
in float vPluck;

layout(location = 0) out highp vec4 gColor;
layout(location = 1) out highp vec4 gAux;

void main() {
  // Entry Portal -Z dimensional aperture clip:
  // keeps Entry Corridor approach (z >= 0) visible while clipping inner-universe line (z < 0) to open iris
  float portalMask = 1.0;
  if (vWorld.z < 0.0 && uPortalClipActive > 0.5 && uCameraPos.z > 0.25) {
    if (uPortalApertureRadius <= 0.05) discard;
    float tHit = uCameraPos.z / max(1e-4, uCameraPos.z - vWorld.z);
    vec2 hitXY = mix(uCameraPos.xy, vWorld.xy, tHit);
    float rHit = length(hitXY);
    portalMask = 1.0 - smoothstep(uPortalApertureRadius * 0.90, uPortalApertureRadius * 1.02, rHit);
    if (portalMask <= 0.002) discard;
  }

  float core = pow(max(0.0, 1.0 - abs(vSide)), 1.75);
  float halo = pow(max(0.0, 1.0 - abs(vSide)), 0.75) * 0.22;

  float train = pow(0.5 + 0.5 * sin(vArcL * 0.14 - uTime * 4.0), 28.0);
  float fine = pow(0.5 + 0.5 * sin(vArcL * 1.15 - uTime * 9.5), 10.0) * 0.32;

  float hd = (vArcL - uHeadL) / 9.5;
  float head = exp(-hd * hd);

  float wake = smoothstep(uHeadL + 18.0, uHeadL - 6.0, vArcL);
  float presence = mix(0.48, 1.0, wake);

  float nearFade = mix(0.28, 1.0, smoothstep(0.8, 6.5, distance(uCameraPos, vWorld)));
  float endFade = smoothstep(1.0, 0.992, vArcU);

  vec3 aheadCol = vec3(0.96, 0.55, 0.28);
  vec3 wakeCol = vec3(1.22, 0.76, 0.36);
  vec3 crestCol = vec3(1.88, 1.52, 1.12);
  vec3 baseCol = mix(aheadCol, wakeCol, wake);
  baseCol = mix(baseCol, vec3(1.42, 1.06, 0.44), clamp(uGoldBoost * 0.35, 0.0, 0.35));

  float pulseBoost = train * 1.15 + fine + head * 1.35 + vPluck * 0.55;
  vec3 col = mix(baseCol, crestCol, clamp(core * 0.45 + pulseBoost * 0.46, 0.0, 1.0));
  col *= (0.86 + pulseBoost * 0.85);

  float alpha = (core + halo) * presence * nearFade * endFade * portalMask * uFocusDim * uOpacity;
  if (alpha <= 0.001) discard;

  // gAux = vec4(0.0) leaves depth/height intact (zero false charcoal contours around additive glow)
  gColor = vec4(col * alpha, 0.0);
  gAux = vec4(0.0);
}
`

function dampScalar(current, target, rate, delta, immediate = false) {
  if (immediate) return target
  const dt = Math.min(Math.max(delta || 0, 0), 0.05)
  const next = THREE.MathUtils.lerp(current, target, 1 - Math.exp(-rate * dt))
  return Math.abs(next - target) < 0.001 ? target : next
}

function findPortalCrossingArcLength(flightCurve) {
  const total = flightCurve.totalLength
  const pt = new THREE.Vector3()
  flightCurve.pointAt(0, pt)
  if (pt.z < 0) return 0

  const steps = 256
  let prevZ = pt.z
  let prevL = 0
  for (let i = 1; i <= steps; i++) {
    const L = (i / steps) * total
    flightCurve.pointAt(L, pt)
    if (pt.z <= 0) {
      const denom = Math.max(1e-5, prevZ - pt.z)
      const frac = THREE.MathUtils.clamp(prevZ / denom, 0, 1)
      return prevL + (L - prevL) * frac
    }
    prevZ = pt.z
    prevL = L
  }
  return total
}

function createArcSliceCurve(flightCurve, startL, endL) {
  const span = Math.max(1e-4, endL - startL)
  const frame = {
    pos: new THREE.Vector3(),
    T: new THREE.Vector3(),
    U: new THREE.Vector3(),
    S: new THREE.Vector3(),
  }
  return {
    getLength: () => span,
    getPointAt(u, out = new THREE.Vector3()) {
      return flightCurve.pointAt(startL + u * span, out)
    },
    getTangentAt(u, out = new THREE.Vector3()) {
      flightCurve.frameAt(startL + u * span, frame)
      return out.copy(frame.T)
    },
  }
}

/**
 * Builds the unbroken camera-facing luminous ribbon geometry along `flightCurve`.
 */
export function buildMainFlightRibbonGeometry(
  flightCurve = MAIN_FLIGHT_CURVE,
  segments = MAIN_FLIGHT_RIBBON_SEGMENTS
) {
  const segCount = Math.max(16, Math.floor(segments))
  const vertCount = 2 * (segCount + 1)
  const totalLength = flightCurve.totalLength

  const positions = new Float32Array(vertCount * 3)
  const tangents = new Float32Array(vertCount * 3)
  const sideSigns = new Float32Array(vertCount)
  const arcLengths = new Float32Array(vertCount)
  const arcUs = new Float32Array(vertCount)

  const frame = {
    pos: new THREE.Vector3(),
    T: new THREE.Vector3(),
    U: new THREE.Vector3(),
    S: new THREE.Vector3(),
  }

  let minX = Infinity
  let minY = Infinity
  let minZ = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let maxZ = -Infinity

  for (let i = 0; i <= segCount; i++) {
    const u = i / segCount
    const L = u * totalLength
    flightCurve.frameAt(L, frame)

    const px = frame.pos.x
    const py = frame.pos.y
    const pz = frame.pos.z
    const tx = frame.T.x
    const ty = frame.T.y
    const tz = frame.T.z

    if (px < minX) minX = px
    if (py < minY) minY = py
    if (pz < minZ) minZ = pz
    if (px > maxX) maxX = px
    if (py > maxY) maxY = py
    if (pz > maxZ) maxZ = pz

    const vLeft = i * 2
    const vRight = vLeft + 1

    positions[vLeft * 3] = px
    positions[vLeft * 3 + 1] = py
    positions[vLeft * 3 + 2] = pz
    positions[vRight * 3] = px
    positions[vRight * 3 + 1] = py
    positions[vRight * 3 + 2] = pz

    tangents[vLeft * 3] = tx
    tangents[vLeft * 3 + 1] = ty
    tangents[vLeft * 3 + 2] = tz
    tangents[vRight * 3] = tx
    tangents[vRight * 3 + 1] = ty
    tangents[vRight * 3 + 2] = tz

    sideSigns[vLeft] = -1.0
    sideSigns[vRight] = 1.0

    arcLengths[vLeft] = L
    arcLengths[vRight] = L

    arcUs[vLeft] = u
    arcUs[vRight] = u
  }

  const IndexArray = vertCount > 65535 ? Uint32Array : Uint16Array
  const indices = new IndexArray(segCount * 6)
  let ii = 0
  for (let i = 0; i < segCount; i++) {
    const v0 = i * 2
    const v1 = v0 + 1
    const v2 = v0 + 2
    const v3 = v0 + 3
    indices[ii++] = v0
    indices[ii++] = v2
    indices[ii++] = v1
    indices[ii++] = v1
    indices[ii++] = v2
    indices[ii++] = v3
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('aTangent', new THREE.BufferAttribute(tangents, 3))
  geo.setAttribute('aSideSign', new THREE.BufferAttribute(sideSigns, 1))
  geo.setAttribute('aArcLength', new THREE.BufferAttribute(arcLengths, 1))
  geo.setAttribute('aArcU', new THREE.BufferAttribute(arcUs, 1))
  geo.setIndex(new THREE.BufferAttribute(indices, 1))

  const cx = (minX + maxX) * 0.5
  const cy = (minY + maxY) * 0.5
  const cz = (minZ + maxZ) * 0.5
  const rad = Math.hypot(maxX - cx, maxY - cy, maxZ - cz) + 8.0
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), rad)

  return geo
}

/**
 * Creates the native WebGL2 GLSL3 2-attachment MRT additive ShaderMaterial for the luminous ribbon.
 */
export function createMainFlightRibbonMaterial(totalLength = MAIN_FLIGHT_CURVE.totalLength) {
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: RIBBON_VERTEX_SHADER,
    fragmentShader: RIBBON_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uRadius: { value: 0.085 },
      uMinPx: { value: 0.0013 },
      uRayOrigin: { value: new THREE.Vector3() },
      uRayDir: { value: new THREE.Vector3(0, 0, -1) },
      uCursorActive: { value: 0 },
      uCursorEnergy: { value: 0 },
      uHeadL: { value: 0 },
      uTotalLength: { value: totalLength },
      uCameraPos: { value: new THREE.Vector3(0, 2.2, 46) },
      uPortalClipActive: { value: 0 },
      uPortalApertureRadius: { value: 0 },
      uFocusDim: { value: 1.0 },
      uOpacity: { value: 1.0 },
      uGoldBoost: { value: 0.0 },
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendEquation: THREE.AddEquation,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneFactor,
    blendEquationAlpha: THREE.AddEquation,
    side: THREE.DoubleSide,
    toneMapped: false,
    fog: false,
  })
  mat.userData.__mrtPatched = true
  return mat
}

/**
 * Builds the companion painterly StrokeCloud sheath (~580 liner / gold-leaf ribbon strokes)
 * along `flightCurve` with portalClip=false on the +Z Entry Corridor and portalClip=true on -Z.
 */
export function buildMainFlightSheathGeometry(flightCurve = MAIN_FLIGHT_CURVE) {
  const totalLength = flightCurve.totalLength
  const portalL = findPortalCrossingArcLength(flightCurve)
  const portalU = totalLength > 1e-4 ? portalL / totalLength : 0
  const builder = new StrokeBuilder(620)

  // Entry Corridor (+Z, portalClip: false) leads cleanly straight into the Entry Portal core
  if (portalL > 0.5) {
    const corridorSlice = createArcSliceCurve(flightCurve, 0, portalL)
    scatterCurveStrokes(builder, corridorSlice, {
      count: 36,
      seed: 8201,
      palette: ['#ff9c48', '#ffd27d', '#fff0c9', '#ff8038'],
      brush: 'liner',
      lengthScale: 1.75,
      width: 0.22,
      jitterRadius: 0.05,
      facing: STROKE_FACING.RIBBON,
      emit: 1.15,
      unlit: true,
      nofog: false,
      motion: STROKE_MOTION.SWIRL,
      body: STROKE_BODY.GOLD_LEAF,
      portalClip: false,
      bendAmp: 0.06,
      sway: 0.22,
      partURange: [0, portalU],
    })

    scatterCurveStrokes(builder, corridorSlice, {
      count: 18,
      seed: 8219,
      palette: ['#e04e1e', '#ff9640', '#ffd88a'],
      brush: ['liner', 'dryFlat'],
      lengthScale: 2.05,
      width: 0.44,
      jitterRadius: 0.14,
      facing: STROKE_FACING.RIBBON,
      emit: 0.48,
      unlit: true,
      nofog: false,
      motion: STROKE_MOTION.SWIRL,
      body: STROKE_BODY.STANDARD,
      portalClip: false,
      bendAmp: 0.1,
      sway: 0.18,
      partURange: [0, portalU],
    })
  }

  // Inner Universe (-Z, portalClip: true) sweeps unbroken through Origins & the Sanctuary Fan
  if (totalLength - portalL > 0.5) {
    const innerSlice = createArcSliceCurve(flightCurve, portalL, totalLength)
    scatterCurveStrokes(builder, innerSlice, {
      count: 380,
      seed: 8303,
      palette: ['#ffb056', '#ffd98a', '#fff2cf', '#ff8e44', '#f7c572'],
      brush: 'liner',
      lengthScale: 1.85,
      width: 0.28,
      jitterRadius: 0.08,
      facing: STROKE_FACING.RIBBON,
      emit: 1.1,
      unlit: true,
      nofog: false,
      motion: STROKE_MOTION.SWIRL,
      body: STROKE_BODY.GOLD_LEAF,
      portalClip: true,
      bendAmp: 0.07,
      sway: 0.24,
      partURange: [portalU, 1],
    })

    scatterCurveStrokes(builder, innerSlice, {
      count: 146,
      seed: 8351,
      palette: ['#d94a1c', '#ff903c', '#ffd17a', '#f2b866'],
      brush: ['liner', 'dryFlat'],
      lengthScale: 2.15,
      width: 0.62,
      jitterRadius: 0.22,
      facing: STROKE_FACING.RIBBON,
      emit: 0.46,
      unlit: true,
      nofog: false,
      motion: STROKE_MOTION.SWIRL,
      body: STROKE_BODY.STANDARD,
      portalClip: true,
      bendAmp: 0.11,
      sway: 0.2,
      partURange: [portalU, 1],
    })
  }

  return builder.buildGeometry()
}

/**
 * Primary Continuous Flight Line along One Thread:
 * - Layer 1: Unbroken camera-facing luminous ribbon with ringing cursor-pluck physics,
 *   leading Glider pulse crest, traveling wave train, and Entry Portal -Z iris clipping.
 * - Layer 2: Companion painterly StrokeCloud bristle sheath adapting across all 5 Paint Styles.
 */
export function PaintedMainFlightLine({
  flightCurve = MAIN_FLIGHT_CURVE,
  portalStateRef = worldRef,
  focusedNodeId = null,
}) {
  const focusDimRef = useRef(focusedNodeId ? 0.38 : 1.0)
  const cursorActiveRef = useRef(0)
  const cursorEnergyRef = useRef(0)

  const assets = useMemo(() => {
    return {
      ribbonGeo: buildMainFlightRibbonGeometry(flightCurve, MAIN_FLIGHT_RIBBON_SEGMENTS),
      ribbonMat: createMainFlightRibbonMaterial(flightCurve.totalLength),
      sheathGeo: buildMainFlightSheathGeometry(flightCurve),
      sheathMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 1.0,
        opacity: 0.52,
        depthWrite: false,
      }),
    }
  }, [flightCurve])

  useEffect(() => {
    return () => {
      assets.ribbonGeo.dispose()
      assets.ribbonMat.dispose()
      assets.sheathGeo.dispose()
      assets.sheathMat.dispose()
    }
  }, [assets])

  useFrame((state, rawDelta) => {
    const isDeterministic = Boolean(portalStateRef?.cameraOverride)
    const t = isDeterministic ? 3.5 : paintRuntimeRef.time

    const targetDim = focusedNodeId ? 0.38 : 1.0
    focusDimRef.current = dampScalar(focusDimRef.current, targetDim, 5.0, rawDelta, isDeterministic)

    const camZ = state.camera.position.z
    const apertureR = isDeterministic
      ? (portalStateRef?.portalAperture || 0) >= 0.05
        ? Math.max(
            portalStateRef?.portalApertureWorldRadius || 0,
            (portalStateRef?.portalAperture || 0) >= 0.99
              ? 900
              : 13.6 * (portalStateRef?.portalAperture || 1)
          )
        : 0
      : Math.max(0, portalStateRef?.portalApertureWorldRadius || 0)
    const clipActive = camZ > 0.25 && apertureR < 400 ? 1.0 : 0.0

    // Compute world-space cursor pluck ray & ringing energy without allocations
    const ptr = portalStateRef?.pointer
    const pointerDisabled = Boolean(isDeterministic || !ptr || ptr.suppressed)
    const u = assets.ribbonMat.uniforms
    if (pointerDisabled) {
      cursorActiveRef.current = 0
      cursorEnergyRef.current = 0
      u.uCursorActive.value = 0
      u.uCursorEnergy.value = 0
    } else {
      const inf = THREE.MathUtils.clamp(ptr.influence || 0, 0, 1)
      const velMag = Math.hypot(ptr.velX || 0, ptr.velY || 0)
      const targetEnergy = THREE.MathUtils.clamp(velMag * 0.55, 0, 1) * inf
      cursorActiveRef.current = dampScalar(cursorActiveRef.current, inf, 8.0, rawDelta, false)
      const energyRate = targetEnergy > cursorEnergyRef.current ? 14.0 : 4.2
      cursorEnergyRef.current = dampScalar(
        cursorEnergyRef.current,
        targetEnergy,
        energyRate,
        rawDelta,
        false
      )

      _rayOriginTmp.copy(state.camera.position)
      _rayDirTmp
        .set(ptr.ndcX || 0, ptr.ndcY || 0, 0.5)
        .unproject(state.camera)
        .sub(_rayOriginTmp)
      if (_rayDirTmp.lengthSq() > 1e-8) {
        _rayDirTmp.normalize()
      } else {
        _rayDirTmp.set(0, 0, -1)
      }

      u.uRayOrigin.value.copy(_rayOriginTmp)
      u.uRayDir.value.copy(_rayDirTmp)
      u.uCursorActive.value = cursorActiveRef.current
      u.uCursorEnergy.value = cursorEnergyRef.current
    }

    const headL = Number.isFinite(portalStateRef?.lineHeadL) ? portalStateRef.lineHeadL : 0

    u.uTime.value = t
    u.uHeadL.value = headL
    u.uTotalLength.value = flightCurve.totalLength
    u.uCameraPos.value.copy(state.camera.position)
    u.uPortalClipActive.value = clipActive
    u.uPortalApertureRadius.value = apertureR
    u.uFocusDim.value = focusDimRef.current
    u.uOpacity.value = 1.0
    u.uGoldBoost.value = paintRuntimeRef.strokeUniforms.uGoldBoost

    // Sync Layer 2 painterly StrokeCloud bristle sheath
    syncStrokeMaterialUniforms(assets.sheathMat, {
      time: t,
      opacity: 0.52 * focusDimRef.current,
      portalCamZ: camZ,
      portalApertureRadius: apertureR,
    })
    assets.sheathMat.uniforms.uPortalClipActive.value = clipActive
  })

  return (
    <group name="painted-main-flight-line">
      <mesh
        name="painted-main-flight-ribbon"
        geometry={assets.ribbonGeo}
        material={assets.ribbonMat}
        frustumCulled={false}
        renderOrder={4}
      />
      <mesh
        name="painted-main-flight-sheath"
        geometry={assets.sheathGeo}
        material={assets.sheathMat}
        frustumCulled={false}
        renderOrder={3}
      />
    </group>
  )
}
