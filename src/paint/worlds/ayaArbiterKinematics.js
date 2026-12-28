// Pure, deterministic zero-DOM / zero-WebGL kinetic state & rigid-body suspension kinematics
// for AYA's Old-Code Arbiter Balance & Six-Tier Monoliths (Junction 2026 · Tieto Challenge).

const DEG2RAD = Math.PI / 180

export const DEFAULT_AYA_ARBITER_PIVOTS = Object.freeze({
  groupOffset: Object.freeze([0.0, 0.0, 0.0]),
  beamPivot: Object.freeze([0.0, 5.2, -0.4]),
  oldPanPivot: Object.freeze([-3.4, 2.9, -0.4]),
  newPanPivot: Object.freeze([3.4, 2.9, -0.4]),
  armHalfSpan: 3.4,
  panDrop: 2.3,
  sweepCrownCenter: Object.freeze([0.0, 7.6, -0.4]),
  signoffStoneAnchor: Object.freeze([-1.6, 0.56, 8.5]),
  tierAnchors: Object.freeze([
    Object.freeze([-4.4589, 6.71, -2.6014]),
    Object.freeze([-3.1091, 6.11, -3.8914]),
    Object.freeze([-1.2217, 5.56, -4.6297]),
    Object.freeze([1.2217, 5.01, -4.6297]),
    Object.freeze([3.1091, 4.51, -3.8914]),
    Object.freeze([4.4589, 4.01, -2.6014]),
  ]),
})

export const AYA_CASE_ORDER = Object.freeze([
  'ju26-issue-2297',
  'ju26-issue-2283',
  'ju26-issue-2234',
  'ju26-issue-2129',
])

const TIER1_CYCLE_ORDER = Object.freeze([
  'ju26-issue-2297',
  'ju26-issue-2283',
  'ju26-issue-2234',
])

function hexToLinearRgb(hex) {
  const clean = String(hex || '#ffffff').replace('#', '')
  const n = parseInt(clean, 16)
  const srgb = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
  return Object.freeze(
    srgb.map((c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)))
  )
}

function hexToSrgb(hex) {
  const clean = String(hex || '#ffffff').replace('#', '')
  const n = parseInt(clean, 16)
  return Object.freeze([((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255])
}

const ALARM_COLOR_HEX = '#ff6e48'
const EQUILIBRIUM_COLOR_HEX = '#4ce0b3'
const GILT_REVIEW_COLOR_HEX = '#ffd28a'

const ALARM_LINEAR = hexToLinearRgb(ALARM_COLOR_HEX)
const EQUILIBRIUM_LINEAR = hexToLinearRgb(EQUILIBRIUM_COLOR_HEX)
const GILT_LINEAR = hexToLinearRgb(GILT_REVIEW_COLOR_HEX)

const ALARM_SRGB = hexToSrgb(ALARM_COLOR_HEX)
const EQUILIBRIUM_SRGB = hexToSrgb(EQUILIBRIUM_COLOR_HEX)
const GILT_SRGB = hexToSrgb(GILT_REVIEW_COLOR_HEX)

export const AYA_ARBITER_TARGETS = Object.freeze({
  'ju26-issue-2297': Object.freeze({
    id: 'ju26-issue-2297',
    tiltDeg: -14,
    tiltRad: -14 * DEG2RAD,
    equilibrium: false,
    activeTiers: Object.freeze([1]),
    tierTargets: Object.freeze([1.0, 0.08, 0.08, 0.08, 0.08, 0.08]),
    alarmIntensity: 1.0,
    lightColor: ALARM_COLOR_HEX,
    lightIntensity: 1.9,
    sweepSurge: 1.0,
    sweepPulseMode: 'surge',
    sweepPulseRate: 3.6,
  }),
  'ju26-issue-2283': Object.freeze({
    id: 'ju26-issue-2283',
    tiltDeg: -10,
    tiltRad: -10 * DEG2RAD,
    equilibrium: false,
    activeTiers: Object.freeze([1, 3]),
    tierTargets: Object.freeze([1.0, 0.08, 0.94, 0.08, 0.08, 0.08]),
    alarmIntensity: 0.82,
    lightColor: '#ff784c',
    lightIntensity: 1.62,
    sweepSurge: 0.78,
    sweepPulseMode: 'mutate-revert',
    sweepPulseRate: 2.6,
  }),
  'ju26-issue-2234': Object.freeze({
    id: 'ju26-issue-2234',
    tiltDeg: -12,
    tiltRad: -12 * DEG2RAD,
    equilibrium: false,
    activeTiers: Object.freeze([1, 2]),
    tierTargets: Object.freeze([1.0, 0.96, 0.08, 0.08, 0.08, 0.08]),
    alarmIntensity: 0.92,
    lightColor: '#ff7248',
    lightIntensity: 1.76,
    sweepSurge: 0.88,
    sweepPulseMode: 'syntax-divergence',
    sweepPulseRate: 3.1,
  }),
  'ju26-issue-2129': Object.freeze({
    id: 'ju26-issue-2129',
    tiltDeg: 0,
    tiltRad: 0,
    equilibrium: true,
    activeTiers: Object.freeze([3, 4]),
    tierTargets: Object.freeze([0.08, 0.08, 0.92, 0.92, 0.08, 0.08]),
    alarmIntensity: 0.0,
    lightColor: EQUILIBRIUM_COLOR_HEX,
    tierReviewColor: GILT_REVIEW_COLOR_HEX,
    lightIntensity: 1.38,
    sweepSurge: 0.52,
    sweepPulseMode: 'equilibrium',
    sweepPulseRate: 1.4,
  }),
})

/**
 * Resolves the exact mechanical & optical targets for one of the 4 Junction 2026 PR cases.
 */
export function resolveAyaArbiterTarget(caseId) {
  if (typeof caseId === 'string' && caseId in AYA_ARBITER_TARGETS) {
    return AYA_ARBITER_TARGETS[caseId]
  }
  return AYA_ARBITER_TARGETS['ju26-issue-2297']
}

/**
 * Pure 3D raycast pick router for clicking the Arbiter Balance pans or Tier 1-4 Monoliths.
 */
export function resolveAya3DPickCaseId(targetKind, currentCaseId = 'ju26-issue-2297') {
  const current = resolveAyaArbiterTarget(currentCaseId).id
  const key = typeof targetKind === 'number' ? `tier_${targetKind}` : String(targetKind || '')

  if (key === 'tier_1') {
    const idx = TIER1_CYCLE_ORDER.indexOf(current)
    if (idx === -1) return 'ju26-issue-2297'
    return TIER1_CYCLE_ORDER[(idx + 1) % TIER1_CYCLE_ORDER.length]
  }
  if (key === 'tier_2') return 'ju26-issue-2234'
  if (key === 'tier_3') return 'ju26-issue-2283'
  if (key === 'tier_4' || key === 'tier_5' || key === 'tier_6') return 'ju26-issue-2129'

  if (key === 'old_pan') {
    return current === 'ju26-issue-2129' ? 'ju26-issue-2297' : 'ju26-issue-2129'
  }

  // 'new_pan', 'beam', or fallback cycles monotonically across all 4 Junction 2026 PRs
  const curIdx = AYA_CASE_ORDER.indexOf(current)
  return AYA_CASE_ORDER[(curIdx + 1) % AYA_CASE_ORDER.length]
}

function lerp(a, b, t) {
  return a + (b - a) * t
}

function computeSweepPulse(mode, rate, time) {
  if (mode === 'surge') {
    return 0.5 + 0.38 * Math.sin(time * rate) + 0.12 * Math.sin(time * rate * 2.15 + 0.7)
  }
  if (mode === 'mutate-revert') {
    // Rhythmic undo-part-by-part (--mutate revert) double-beat
    return 0.5 + 0.45 * Math.sin(time * rate) * Math.cos(time * rate * 0.5)
  }
  if (mode === 'syntax-divergence') {
    // 34-operator syntax sweep divergence pulse (49 diffs)
    return 0.5 + 0.34 * Math.sin(time * rate) + 0.16 * Math.sin(time * rate * 2.35 + 1.1)
  }
  // Steady calm laminar balance stream on #2129 equilibrium
  return 0.5 + 0.22 * Math.sin(time * rate)
}

function writePanKinematics(state, effectiveTiltRad, pivots) {
  const beamPivot = pivots?.beamPivot || DEFAULT_AYA_ARBITER_PIVOTS.beamPivot
  const bx = beamPivot[0]
  const by = beamPivot[1]
  const bz = beamPivot[2]
  const halfSpan = Number(pivots?.armHalfSpan ?? DEFAULT_AYA_ARBITER_PIVOTS.armHalfSpan)
  const panDrop = Number(pivots?.panDrop ?? DEFAULT_AYA_ARBITER_PIVOTS.panDrop)

  const cosT = Math.cos(effectiveTiltRad)
  const sinT = Math.sin(effectiveTiltRad)

  state.beamRotationZ = effectiveTiltRad
  state.oldPanPosition[0] = bx - halfSpan * cosT
  state.oldPanPosition[1] = by - halfSpan * sinT - panDrop
  state.oldPanPosition[2] = bz

  state.newPanPosition[0] = bx + halfSpan * cosT
  state.newPanPosition[1] = by + halfSpan * sinT - panDrop
  state.newPanPosition[2] = bz

  // Crucibles stay strictly upright under gravity
  state.oldPanRotation[0] = 0
  state.oldPanRotation[1] = 0
  state.oldPanRotation[2] = 0
  state.newPanRotation[0] = 0
  state.newPanRotation[1] = 0
  state.newPanRotation[2] = 0
}

function writeLightState(state, target, actIndex, pivots) {
  const beamPivot = pivots?.beamPivot || DEFAULT_AYA_ARBITER_PIVOTS.beamPivot
  const signoffAnchor = pivots?.signoffStoneAnchor || DEFAULT_AYA_ARBITER_PIVOTS.signoffStoneAnchor
  const bx = beamPivot[0]
  const by = beamPivot[1]
  const bz = beamPivot[2]

  const alarm = Math.max(0, Math.min(1, state.alarmBlend))
  const act3Blend = Math.max(0, Math.min(1, (state.signoffGlow - 0.28) / 0.72))

  // Base position shifts from balanced fulcrum center toward dropped new_pan during regressions
  const baseX = lerp(bx, state.newPanPosition[0], alarm * 0.9)
  const baseY = lerp(by - 0.5, state.newPanPosition[1] + 0.95, alarm * 0.9)
  const baseZ = lerp(bz + 0.8, state.newPanPosition[2] + 0.9, alarm * 0.9)

  // In Act 3, gently share warm-gilt light forward toward the Human Sign-Off Stone
  const signoffWeight = actIndex === 2 ? act3Blend * 0.42 : 0
  state.lightPosition[0] = lerp(baseX, signoffAnchor[0], signoffWeight)
  state.lightPosition[1] = lerp(baseY, signoffAnchor[1] + 2.2, signoffWeight)
  state.lightPosition[2] = lerp(baseZ, signoffAnchor[2] + 0.4, signoffWeight)

  // Blend cold aurora-emerald (#4ce0b3) -> pale cold-gilt (#ffd28a) -> crimson-amber (#ff6e48)
  const giltMix = Math.max(0, Math.min(1, (1 - alarm) * (0.22 + act3Blend * 0.45)))
  const eqLinR = lerp(EQUILIBRIUM_LINEAR[0], GILT_LINEAR[0], giltMix)
  const eqLinG = lerp(EQUILIBRIUM_LINEAR[1], GILT_LINEAR[1], giltMix)
  const eqLinB = lerp(EQUILIBRIUM_LINEAR[2], GILT_LINEAR[2], giltMix)

  state.lightColorLinear[0] = lerp(eqLinR, ALARM_LINEAR[0], alarm)
  state.lightColorLinear[1] = lerp(eqLinG, ALARM_LINEAR[1], alarm)
  state.lightColorLinear[2] = lerp(eqLinB, ALARM_LINEAR[2], alarm)

  const eqSrgbR = lerp(EQUILIBRIUM_SRGB[0], GILT_SRGB[0], giltMix)
  const eqSrgbG = lerp(EQUILIBRIUM_SRGB[1], GILT_SRGB[1], giltMix)
  const eqSrgbB = lerp(EQUILIBRIUM_SRGB[2], GILT_SRGB[2], giltMix)

  state.lightColorSrgb[0] = lerp(eqSrgbR, ALARM_SRGB[0], alarm)
  state.lightColorSrgb[1] = lerp(eqSrgbG, ALARM_SRGB[1], alarm)
  state.lightColorSrgb[2] = lerp(eqSrgbB, ALARM_SRGB[2], alarm)

  state.lightColorHex = alarm > 0.35 ? target.lightColor : EQUILIBRIUM_COLOR_HEX
  state.lightIntensity =
    lerp(1.32, target.lightIntensity, alarm) +
    (state.sweepPulse - 0.5) * (0.14 + alarm * 0.22) +
    signoffWeight * 0.25
}

/**
 * Allocates a reusable mutable kinetic state container for AYA's Arbiter Balance (zero per-frame GC).
 */
export function createAyaArbiterKineticState(
  initialCaseId = 'ju26-issue-2297',
  pivots = DEFAULT_AYA_ARBITER_PIVOTS
) {
  const target = resolveAyaArbiterTarget(initialCaseId)
  const state = {
    caseId: target.id,
    tiltRad: target.tiltRad,
    tiltVel: 0,
    beamRotationZ: target.tiltRad,
    oldPanPosition: [0, 0, 0],
    newPanPosition: [0, 0, 0],
    oldPanRotation: [0, 0, 0],
    newPanRotation: [0, 0, 0],
    tierOpacities: Array.from(target.tierTargets),
    sweepPulse: 0.5,
    sweepOpacity: 0.72 + target.sweepSurge * 0.22,
    sweepScaleY: 1.0,
    alarmBlend: target.alarmIntensity,
    equilibriumBlend: target.equilibrium ? 1.0 : 0.0,
    signoffGlow: 0.28,
    lightPosition: [0, 4.7, 0.4],
    lightColorLinear: [ALARM_LINEAR[0], ALARM_LINEAR[1], ALARM_LINEAR[2]],
    lightColorSrgb: [ALARM_SRGB[0], ALARM_SRGB[1], ALARM_SRGB[2]],
    lightColorHex: target.lightColor,
    lightIntensity: target.lightIntensity,
  }
  writePanKinematics(state, target.tiltRad, pivots)
  writeLightState(state, target, 1, pivots)
  return state
}

/**
 * Advances AYA's kinetic Arbiter Balance & Six-Tier Monoliths in-place.
 * Snaps deterministically with zero velocity or oscillation when `immediate === true`.
 */
export function stepAyaArbiterKinematics(
  state,
  {
    caseId,
    actIndex = 1,
    delta = 1 / 60,
    time = 0,
    pivots = DEFAULT_AYA_ARBITER_PIVOTS,
    immediate = false,
  } = {}
) {
  const target = resolveAyaArbiterTarget(caseId || state.caseId)
  const t = Number.isFinite(time) ? time : 0
  const targetSignoff = actIndex === 2 ? 1.0 : 0.28

  if (immediate) {
    state.caseId = target.id
    state.tiltRad = target.tiltRad
    state.tiltVel = 0
    state.alarmBlend = target.alarmIntensity
    state.equilibriumBlend = target.equilibrium ? 1.0 : 0.0
    state.signoffGlow = targetSignoff
    for (let i = 0; i < 6; i++) {
      state.tierOpacities[i] = target.tierTargets[i]
    }
    state.sweepPulse = 0.5
    state.sweepOpacity = 0.72 + target.sweepSurge * 0.22
    state.sweepScaleY = 1.0
    writePanKinematics(state, target.tiltRad, pivots)
    writeLightState(state, target, actIndex, pivots)
    return state
  }

  // Apply a subtle forged-bronze impulse kick whenever the selected PR changes
  if (state.caseId !== target.id) {
    const dir = Math.sign(target.tiltRad - state.tiltRad) || (target.equilibrium ? 1 : -1)
    state.tiltVel += dir * 0.26
    state.caseId = target.id
  }

  const dt = Math.min(Math.max(Number.isFinite(delta) ? delta : 1 / 60, 0), 0.05)

  // Critically/slightly-underdamped forged-bronze beam spring-damper
  const stiffness = 42.0
  const damping = 10.8
  const accel = (target.tiltRad - state.tiltRad) * stiffness - state.tiltVel * damping
  state.tiltVel += accel * dt
  state.tiltRad += state.tiltVel * dt
  if (Math.abs(target.tiltRad - state.tiltRad) < 1e-4 && Math.abs(state.tiltVel) < 1e-4) {
    state.tiltRad = target.tiltRad
    state.tiltVel = 0
  }

  // Calm suspended breathing micro-sway (tightly poised at 0° in #2129 equilibrium)
  const breathAmp = target.equilibrium ? 0.0028 : 0.01
  const effectiveTiltRad = state.tiltRad + Math.sin(t * 0.75) * breathAmp

  const expAlpha = 1 - Math.exp(-dt * 6.8)
  state.alarmBlend += (target.alarmIntensity - state.alarmBlend) * expAlpha
  const targetEq = target.equilibrium ? 1.0 : 0.0
  state.equilibriumBlend += (targetEq - state.equilibriumBlend) * expAlpha
  state.signoffGlow += (targetSignoff - state.signoffGlow) * expAlpha

  for (let i = 0; i < 6; i++) {
    const baseTarget = target.tierTargets[i]
    const shimmer = baseTarget > 0.5 ? 1.0 + Math.sin(t * 2.4 + i * 0.85) * 0.06 : 1.0
    const goal = Math.min(1.06, baseTarget * shimmer)
    state.tierOpacities[i] += (goal - state.tierOpacities[i]) * expAlpha
  }

  state.sweepPulse = computeSweepPulse(target.sweepPulseMode, target.sweepPulseRate, t)
  state.sweepOpacity = Math.min(
    1.0,
    0.64 + target.sweepSurge * 0.18 + state.sweepPulse * (0.14 + target.sweepSurge * 0.06)
  )
  state.sweepScaleY = 0.985 + state.sweepPulse * (0.028 + target.sweepSurge * 0.022)

  writePanKinematics(state, effectiveTiltRad, pivots)
  writeLightState(state, target, actIndex, pivots)
  return state
}
