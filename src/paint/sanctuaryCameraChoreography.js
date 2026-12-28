// Deterministic 3-act asymmetric camera choreography and behind-camera Glider berth math
// for all 6 Sanctuaries. Frames each luminous Sanctuary asymmetrically so the opposing
// viewport half exposes calm low-luminance Painted Sky Dome / SanctuarySilhouetteCushion
// negative space for frameless Sanctuary Page typography.

import * as THREE from 'three'
import {
  SANCTUARY_FAN_LAYOUT,
  computeLocalToWorldPoint,
} from './sanctuaryFanMath.js'

const WORLD_UP = Object.freeze(new THREE.Vector3(0, 1, 0))
const _camPosTmp = new THREE.Vector3()
const _camTgtTmp = new THREE.Vector3()
const _camFwdTmp = new THREE.Vector3()
const _camRightTmp = new THREE.Vector3()
const _camUpTmp = new THREE.Vector3()
const _lookMatTmp = new THREE.Matrix4()

function freezeAct(localCam, localTarget, fov, textZone) {
  return Object.freeze({
    localCam: Object.freeze([...localCam]),
    localTarget: Object.freeze([...localTarget]),
    fov,
    textZone,
  })
}

// Local frame via computeLocalToWorldPoint(center, dioramaYaw, [lx, ly, lz]):
// +Z points toward natural approach (Entry Portal / Origins), +X is viewer-right, -X is viewer-left, +Y is up.
// Shifting localTarget.x left of the Sanctuary's focal body places the body right (textZone: 'left');
// shifting localTarget.x right places the body left (textZone: 'right').
export const SANCTUARY_ACT_COMPOSITIONS = Object.freeze({
  origins: Object.freeze([
    freezeAct([-4.2, 4.8, 34.5], [-5.8, -0.4, 0.0], 45, 'left'),
    freezeAct([8.6, 6.2, 26.8], [5.4, -0.8, -0.6], 43, 'right'),
    freezeAct([-10.4, 7.6, 25.2], [-5.2, -0.5, -1.2], 44, 'left'),
  ]),
  tech: Object.freeze([
    freezeAct([-4.4, 4.6, 29.2], [-5.2, 1.4, 0.0], 44, 'left'),
    freezeAct([9.8, 5.8, 24.6], [5.0, 1.6, -0.5], 42, 'right'),
    freezeAct([-9.2, 8.8, 23.4], [-4.8, 1.2, -0.4], 43, 'left'),
  ]),
  'python-ai': Object.freeze([
    freezeAct([-4.8, 4.6, 27.6], [-5.2, 0.8, 0.0], 44, 'left'),
    freezeAct([9.4, 5.2, 22.8], [4.8, 1.1, -0.4], 42, 'right'),
    // Act 3: Intimate Companion Robot portrait close-up on the right half; calm dark left space for single-side Q&A
    freezeAct([-3.2, 2.3, 13.4], [-3.1, 1.65, 0.0], 40, 'left'),
  ]),
  aya: Object.freeze([
    // Act 1: Hero Nordic concentric-slat wooden pavilion, birch, conifers & Gold Leaf Arbiter Balance on right; calm left textZone
    freezeAct([-6.4, 7.2, 34.8], [-7.2, 1.4, -0.4], 44, 'left'),
    // Act 2: Medium-close look over low front wooden lip onto Kinetic Arbiter Balance & all 6 Tier Monoliths on right; left textZone
    freezeAct([-3.4, 7.2, 19.6], [-4.8, 4.1, -1.2], 42, 'left'),
    // Act 3: Close architectural counter-angle framing Human Sign-Off Stone on prow deck on left; receding slats & Balance behind; calm right textZone
    freezeAct([4.2, 3.8, 21.4], [3.8, 1.8, 4.4], 42, 'right'),
  ]),
  datahelper: Object.freeze([
    // 20-node Dual-Layer Graph centered local x≈+4.8, elevated PDF/WAV/XLS cards x∈[+2,+15.8]: keep left zone clear
    freezeAct([-4.2, 5.4, 37.8], [-1.2, 1.4, -2.0], 46, 'left'),
    freezeAct([-2.8, 2.8, 31.2], [0.4, 1.5, -1.6], 44, 'left'),
    freezeAct([4.6, 8.6, 31.8], [1.8, 4.4, -8.5], 44, 'left'),
  ]),
  valenhack: Object.freeze([
    // 20-node Municipal Graph centered local x≈+7.1, elevated Alt+G/Crawl/BFS plates x∈[+1,+16.5]: keep left zone clear
    freezeAct([-4.4, 5.4, 37.2], [0.8, 1.8, -4.5], 46, 'left'),
    freezeAct([-1.5, 2.6, 30.8], [2.6, 1.8, -5.5], 44, 'left'),
    freezeAct([4.8, 9.6, 30.2], [3.4, 7.2, -13.0], 44, 'left'),
  ]),
  'data-science': Object.freeze([
    freezeAct([-4.2, 8.2, 33.4], [-5.8, 1.2, 0.0], 45, 'left'),
    freezeAct([10.8, 7.8, 27.6], [5.8, 1.5, -0.6], 43, 'right'),
    freezeAct([-9.8, 11.4, 25.4], [-5.4, 1.4, -0.8], 43, 'left'),
  ]),
})

function clampActIndex(actIndex) {
  if (!Number.isFinite(actIndex)) return 0
  return Math.max(0, Math.min(2, Math.round(actIndex)))
}

function getActSpec(sanctuaryId, actIndex = 0) {
  const acts = SANCTUARY_ACT_COMPOSITIONS[sanctuaryId] || SANCTUARY_ACT_COMPOSITIONS.origins
  return acts[clampActIndex(actIndex)] || acts[0]
}

/**
 * Returns the calm negative-space viewport side ('left' | 'right') for a Sanctuary act.
 */
export function getSanctuaryActTextZone(sanctuaryId, actIndex = 0) {
  return getActSpec(sanctuaryId, actIndex).textZone
}

/**
 * Computes world-space camera pose for a Sanctuary's 3-act asymmetric composition.
 * Deterministic base pose when time === 0; gentle living hover/sway when time > 0 without encroaching on textZone.
 */
export function computeSanctuaryActCameraPose(sanctuaryId, actIndex = 0, time = 0, out = {}) {
  const layout = SANCTUARY_FAN_LAYOUT[sanctuaryId] || SANCTUARY_FAN_LAYOUT.origins
  const spec = getActSpec(sanctuaryId, actIndex)

  let lx = spec.localCam[0]
  let ly = spec.localCam[1]
  let lz = spec.localCam[2]

  if (Number.isFinite(time) && time > 0) {
    // Tight close-ups (Companion Robot portrait & AYA bench/sign-off acts) use a gentler breathing amplitude
    const actClamped = clampActIndex(actIndex)
    const isRobotCloseUp = sanctuaryId === 'python-ai' && actClamped === 2
    const isAyaCloseUp = sanctuaryId === 'aya' && (actClamped === 1 || actClamped === 2)
    const ampScale = isRobotCloseUp ? 0.35 : isAyaCloseUp ? 0.45 : 1.0
    const swayAngle = Math.sin(time * 0.16) * 0.025 * ampScale
    const cosA = Math.cos(swayAngle)
    const sinA = Math.sin(swayAngle)
    const rx = lx * cosA - lz * sinA
    const rz = lx * sinA + lz * cosA
    lx = rx
    lz = rz
    ly += Math.sin(time * 0.22) * 0.4 * ampScale
  }

  const worldCam = computeLocalToWorldPoint(layout.position, layout.dioramaYaw, [lx, ly, lz])
  const worldTgt = computeLocalToWorldPoint(layout.position, layout.dioramaYaw, spec.localTarget)

  const position =
    out.position instanceof THREE.Vector3 ? out.position : new THREE.Vector3()
  const target =
    out.target instanceof THREE.Vector3 ? out.target : new THREE.Vector3()

  position.set(worldCam[0], worldCam[1], worldCam[2])
  target.set(worldTgt[0], worldTgt[1], worldTgt[2])

  return {
    position,
    target,
    fov: spec.fov,
    textZone: spec.textZone,
  }
}

function readVec3(src, dst) {
  if (src instanceof THREE.Vector3) {
    return dst.copy(src)
  }
  if (Array.isArray(src)) {
    return dst.set(src[0] ?? 0, src[1] ?? 0, src[2] ?? 0)
  }
  return dst.set(0, 0, 0)
}

/**
 * Computes an unobtrusive behind-camera / peripheral berth pose for the Glider during Sanctuary Page acts.
 * Strictly behind the camera near plane (dot(berth - camPos, camFwd) = -11.5 < 0) and shifted laterally
 * opposite the textZone so it never blocks dioramas, 20-node graphs, Companion Robot, or typography.
 */
export function computeGliderBerthPose(
  cameraPos,
  cameraTarget,
  textZone = 'left',
  time = 0,
  out = {}
) {
  readVec3(cameraPos, _camPosTmp)
  readVec3(cameraTarget, _camTgtTmp)

  _camFwdTmp.subVectors(_camTgtTmp, _camPosTmp)
  if (_camFwdTmp.lengthSq() < 1e-8) {
    _camFwdTmp.set(0, 0, -1)
  } else {
    _camFwdTmp.normalize()
  }

  _camRightTmp.crossVectors(_camFwdTmp, WORLD_UP)
  if (_camRightTmp.lengthSq() < 1e-8) {
    _camRightTmp.set(1, 0, 0)
  } else {
    _camRightTmp.normalize()
  }
  _camUpTmp.crossVectors(_camRightTmp, _camFwdTmp).normalize()

  const side = textZone === 'left' ? 1 : -1
  const hoverBob = Number.isFinite(time) && time > 0 ? Math.sin(time * 0.9) * 0.25 : 0

  const position =
    out.position instanceof THREE.Vector3 ? out.position : new THREE.Vector3()
  const quaternion =
    out.quaternion instanceof THREE.Quaternion ? out.quaternion : new THREE.Quaternion()

  position
    .copy(_camPosTmp)
    .addScaledVector(_camFwdTmp, -11.5)
    .addScaledVector(_camRightTmp, side * 5.2)
    .addScaledVector(_camUpTmp, -2.6 + hoverBob)

  _lookMatTmp.lookAt(position, _camTgtTmp, WORLD_UP)
  quaternion.setFromRotationMatrix(_lookMatTmp)

  return {
    position,
    quaternion,
  }
}
