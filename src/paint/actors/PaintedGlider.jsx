import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { NODES } from '../../data/portfolioData.js'
import { getGameState, useGameSelector, worldRef } from '../../state/gameState.js'
import { paintRuntimeRef } from '../paintStyleStore.js'
import {
  createStrokeCloudMaterial,
  syncStrokeMaterialUniforms,
} from '../strokeCloud.js'
import {
  GLIDER_CENTER_TRAIL_STROKES,
  GLIDER_HULL_SCALE,
  GLIDER_MOTE_COUNT,
  GLIDER_TIP_TRAIL_STROKES,
  buildGliderStrokeClouds,
} from './gliderStrokes.js'

const NODE_PALETTES = NODES.map((n) => ({
  id: n.id,
  pos: new THREE.Vector3(...n.position),
  accent: new THREE.Color(n.accentColor),
  secondary: new THREE.Color(n.secondaryColor),
}))

export function PaintedGlider() {
  const cameraMode = useGameSelector((s) => s.cameraMode)
  const isFirstPerson = cameraMode === 'first'

  const shipRootRef = useRef(null)
  const bankGroupRef = useRef(null)
  const trailsGroupRef = useRef(null)
  const portalStreamsRef = useRef(null)
  const motesMeshRef = useRef(null)

  // World-space Unhued harmonic pulse ripple refs
  const pulseGroupRef = useRef(null)
  const pulsePrimaryRef = useRef(null)
  const pulseEchoRef = useRef(null)
  const pulseMotesRef = useRef(null)

  const assets = useMemo(() => {
    const clouds = buildGliderStrokeClouds({ seed: 8401 })
    return {
      ...clouds,
      hullSolidMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: 1.0 }),
      hullGlowMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 1.0,
        depthWrite: false,
      }),
      portalStreamsMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 1.0,
        opacity: 0.0,
        depthWrite: false,
      }),
      trailsMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 1.0,
        depthWrite: false,
      }),
      motesMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 1.0,
        depthWrite: false,
      }),
      pulsePrimaryMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 1.0,
        opacity: 0.0,
        depthWrite: false,
      }),
      pulseEchoMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 1.0,
        opacity: 0.0,
        depthWrite: false,
      }),
      pulseMotesMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 1.0,
        opacity: 0.0,
        depthWrite: false,
      }),
    }
  }, [])

  // Persistent ribbon history & damped attitude state (zero per-frame GC)
  const attitudeState = useRef({ bank: 0, pitch: 0 })
  const trailState = useRef({
    initialized: false,
    lastShipPos: new THREE.Vector3(),
    dustTravel: 0,
    centerPoints: Array.from({ length: GLIDER_CENTER_TRAIL_STROKES + 1 }, () => new THREE.Vector3()),
    leftPoints: Array.from({ length: GLIDER_TIP_TRAIL_STROKES + 1 }, () => new THREE.Vector3()),
    rightPoints: Array.from({ length: GLIDER_TIP_TRAIL_STROKES + 1 }, () => new THREE.Vector3()),
  })

  const scratch = useMemo(
    () => ({
      bankEuler: new THREE.Euler(0, 0, 0, 'XYZ'),
      bankQuat: new THREE.Quaternion(),
      totalQuat: new THREE.Quaternion(),
      zAxis: new THREE.Vector3(0, 0, 1),
      rightAxis: new THREE.Vector3(),
      upAxis: new THREE.Vector3(),
      tailAxis: new THREE.Vector3(),
      ribbonRight: new THREE.Vector3(),
      ribbonUp: new THREE.Vector3(),
      segDir: new THREE.Vector3(),
      centerLocal: new THREE.Vector3(0, 0.02 * GLIDER_HULL_SCALE, 1.7 * GLIDER_HULL_SCALE),
      leftTipLocal: new THREE.Vector3(-2.54 * GLIDER_HULL_SCALE, 0.21 * GLIDER_HULL_SCALE, 0.96 * GLIDER_HULL_SCALE),
      rightTipLocal: new THREE.Vector3(2.54 * GLIDER_HULL_SCALE, 0.21 * GLIDER_HULL_SCALE, 0.96 * GLIDER_HULL_SCALE),
      centerWorld: new THREE.Vector3(),
      leftWorld: new THREE.Vector3(),
      rightWorld: new THREE.Vector3(),
      colCore: new THREE.Color('#ffebbf'),
      colMid: new THREE.Color('#ff9448'),
      colTail: new THREE.Color('#ff9a62'),
      colPortalHot: new THREE.Color('#ffe0a0'),
      colPortalMid: new THREE.Color('#ff5e1c'),
      colPortalTail: new THREE.Color('#c81c0c'),
      colTipBase: new THREE.Color('#d2e4f5'),
      colWork: new THREE.Color(),
      colRipple: new THREE.Color('#c8d8ea'),
    }),
    []
  )

  useEffect(() => {
    return () => {
      assets.hullSolidGeo.dispose()
      assets.hullGlowGeo.dispose()
      assets.portalStreamsGeo.dispose()
      assets.trailsGeo.dispose()
      assets.motesGeo.dispose()
      assets.pulsePrimaryGeo.dispose()
      assets.pulseEchoGeo.dispose()
      assets.pulseMotesGeo.dispose()
      assets.hullSolidMat.dispose()
      assets.hullGlowMat.dispose()
      assets.portalStreamsMat.dispose()
      assets.trailsMat.dispose()
      assets.motesMat.dispose()
      assets.pulsePrimaryMat.dispose()
      assets.pulseEchoMat.dispose()
      assets.pulseMotesMat.dispose()
    }
  }, [assets])

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05)
    const t = worldRef.time
    const uiStateNow = getGameState()

    // 1. Sync glider position, orientation, visibility & aerodynamic banking physics
    const isOverride = Boolean(worldRef.cameraOverride)
    const showCraft = isOverride || uiStateNow.started
    const portalStreamIntensity = THREE.MathUtils.clamp(worldRef.portalWingStreamIntensity || 0, 0, 1)

    // Read sanctuaryFocusBlend & flyFactor authored by FlightController (instant deterministic snap under cameraOverride)
    const flyFactor = isOverride
      ? 1.0
      : THREE.MathUtils.clamp(
          Number.isFinite(worldRef.flyFactor)
            ? worldRef.flyFactor
            : 1.0 - THREE.MathUtils.clamp(worldRef.sanctuaryFocusBlend || 0, 0, 1),
          0,
          1
        )
    const focusBlend = isOverride
      ? uiStateNow.focusedNodeId
        ? 1.0
        : 0.0
      : THREE.MathUtils.clamp(
          Number.isFinite(worldRef.sanctuaryFocusBlend)
            ? worldRef.sanctuaryFocusBlend
            : 1.0 - flyFactor,
          0,
          1
        )
    if (isOverride) {
      worldRef.sanctuaryFocusBlend = focusBlend
    }
    const berthAtten = isOverride ? 1.0 : THREE.MathUtils.clamp(1.0 - focusBlend * 0.85, 0, 1)

    let targetBank = worldRef.bankAngle || 0
    let targetPitch = worldRef.pitchAngle || 0
    if (isOverride) {
      const shotId = uiStateNow.activeShot
      if (shotId === 'S01' || worldRef.shipPosition.x > 10) {
        targetBank = -0.18
        targetPitch = -0.035
      } else if (shotId === 'S03' || worldRef.shipPosition.x < -10) {
        targetBank = 0.23
        targetPitch = -0.025
      } else {
        targetPitch = Math.cos(t * 0.9) * 0.008
      }
      attitudeState.current.bank = targetBank
      attitudeState.current.pitch = targetPitch
    } else {
      const idleWave = 0.35 + 0.65 * flyFactor
      targetBank += Math.sin(t * 1.15) * 0.016 * idleWave
      targetPitch += Math.cos(t * 0.9) * 0.008 * idleWave
      const rotAlpha = 1 - Math.exp(-12.0 * delta)
      attitudeState.current.bank = THREE.MathUtils.lerp(attitudeState.current.bank, targetBank, rotAlpha)
      attitudeState.current.pitch = THREE.MathUtils.lerp(attitudeState.current.pitch, targetPitch, rotAlpha)
    }
    const effectiveBank = attitudeState.current.bank
    const effectivePitch = attitudeState.current.pitch

    if (shipRootRef.current) {
      shipRootRef.current.visible = showCraft
      shipRootRef.current.position.copy(worldRef.shipPosition)
      shipRootRef.current.quaternion.copy(worldRef.shipQuaternion)
    }
    if (trailsGroupRef.current) {
      trailsGroupRef.current.visible = showCraft && !isFirstPerson && berthAtten > 0.004
    }
    if (bankGroupRef.current) {
      bankGroupRef.current.rotation.z = effectiveBank
      bankGroupRef.current.rotation.x = effectivePitch
    }

    // Nearest Sanctuary tint for slipstream trails & harmonic pulse
    let nearestBiome = null
    let nearestDistSq = Infinity
    for (let i = 0; i < NODE_PALETTES.length; i++) {
      const dSq = NODE_PALETTES[i].pos.distanceToSquared(worldRef.shipPosition)
      if (dSq < nearestDistSq) {
        nearestDistSq = dSq
        nearestBiome = NODE_PALETTES[i]
      }
    }
    const biomeAwaken = nearestBiome ? worldRef.nodeAwakening[nearestBiome.id] || 0 : 0
    const envProx = nearestBiome ? THREE.MathUtils.clamp(1 - Math.sqrt(nearestDistSq) / 86, 0, 1) : 0
    const envBlend = envProx * (0.4 + 0.6 * biomeAwaken)

    scratch.colTail.set('#ff9a62')
    if (nearestBiome && envBlend > 0.01) {
      scratch.colTail.lerp(nearestBiome.accent, envBlend * 0.82)
    }

    const speedNorm = THREE.MathUtils.clamp(worldRef.shipSpeed / 30, 0, 1.4)
    const scrollBoost = THREE.MathUtils.clamp(Math.abs(worldRef.scrollVelocity || 0) * 5.2, 0, 1.0)
    const boostFactor = Math.max(
      worldRef.boosting ? 1.0 : 0.0,
      scrollBoost * 0.72,
      portalStreamIntensity * 0.88
    )
    const isStaticShot = isOverride && worldRef.shipVelocity.lengthSq() < 0.01
    const glideIntensity = isStaticShot
      ? 0.65
      : 0.7 + speedNorm * 0.35 + boostFactor * 0.45 + portalStreamIntensity * 0.35

    syncStrokeMaterialUniforms(assets.hullSolidMat, { awaken: 1.0, opacity: 1.0 })
    syncStrokeMaterialUniforms(assets.hullGlowMat, {
      awaken: 1.0,
      opacity: Math.min(1.35, 0.72 + boostFactor * 0.35 + portalStreamIntensity * 0.35),
    })

    // 2. Entry Portal crossing plasma brushstroke streams
    if (portalStreamsRef.current) {
      const showStreams = showCraft && !isFirstPerson && portalStreamIntensity > 0.004
      portalStreamsRef.current.visible = showStreams
      syncStrokeMaterialUniforms(assets.portalStreamsMat, {
        awaken: 1.0,
        opacity: showStreams ? portalStreamIntensity * 0.96 : 0.0,
      })
    }

    // 3. Basis vectors & dynamic world-space painterly brushstroke trails
    const ts = trailState.current
    if (!showCraft) ts.initialized = false

    scratch.bankEuler.set(effectivePitch, 0, effectiveBank, 'XYZ')
    scratch.bankQuat.setFromEuler(scratch.bankEuler)
    scratch.totalQuat.copy(worldRef.shipQuaternion).multiply(scratch.bankQuat)
    scratch.rightAxis.set(1, 0, 0).applyQuaternion(worldRef.shipQuaternion).normalize()
    scratch.upAxis.set(0, 1, 0).applyQuaternion(worldRef.shipQuaternion).normalize()
    scratch.tailAxis.set(0, 0, 1).applyQuaternion(worldRef.shipQuaternion).normalize()

    if (showCraft && !isFirstPerson) {
      scratch.ribbonRight.set(1, 0, 0).applyQuaternion(scratch.totalQuat).normalize()
      scratch.ribbonUp.set(0, 1, 0).applyQuaternion(scratch.totalQuat).normalize()

      scratch.centerWorld.copy(scratch.centerLocal).applyQuaternion(scratch.totalQuat).add(worldRef.shipPosition)
      scratch.leftWorld.copy(scratch.leftTipLocal).applyQuaternion(scratch.totalQuat).add(worldRef.shipPosition)
      scratch.rightWorld.copy(scratch.rightTipLocal).applyQuaternion(scratch.totalQuat).add(worldRef.shipPosition)

      const jumpDist = ts.lastShipPos.distanceTo(worldRef.shipPosition)

      if (!ts.initialized || jumpDist > 9 || isStaticShot) {
        const flightCenterLen = THREE.MathUtils.clamp(
          4.8 + worldRef.shipSpeed * 0.44 + boostFactor * 4.8,
          4.8,
          13.5
        )
        const centerLen = isStaticShot
          ? 4.15
          : THREE.MathUtils.lerp(2.2, flightCenterLen, flyFactor)
        const tipLen = isStaticShot ? 2.35 : Math.min(3.4, centerLen * 0.36)
        const bankCurve = -effectiveBank * (isStaticShot ? 4.4 : 3.2)

        for (let i = 0; i <= GLIDER_CENTER_TRAIL_STROKES; i++) {
          const frac = i / GLIDER_CENTER_TRAIL_STROKES
          const offset = frac * centerLen
          const curveArc = bankCurve * frac * frac * (isStaticShot ? 0.95 : 0.65)
          const silkSway = curveArc + Math.sin(frac * 3.4 - t * 1.2) * (isStaticShot ? 0.1 : 0.18) * frac
          const silkLift = isStaticShot
            ? Math.cos(frac * 2.2 - t * 0.9) * 0.045 * frac + 0.04 * frac * frac
            : Math.cos(frac * 2.4 - t * 0.95) * 0.08 * frac - 0.14 * frac * frac
          ts.centerPoints[i]
            .copy(scratch.centerWorld)
            .addScaledVector(scratch.tailAxis, offset)
            .addScaledVector(scratch.ribbonRight, silkSway)
            .addScaledVector(scratch.ribbonUp, silkLift)
        }

        for (let i = 0; i <= GLIDER_TIP_TRAIL_STROKES; i++) {
          const frac = i / GLIDER_TIP_TRAIL_STROKES
          const offset = frac * tipLen
          const vortexIn = 0.22 * frac * frac
          const vortexLift = 0.11 * frac * frac
          const arcDrift = bankCurve * frac * frac * (isStaticShot ? 0.65 : 0.42)
          ts.leftPoints[i]
            .copy(scratch.leftWorld)
            .addScaledVector(scratch.tailAxis, offset)
            .addScaledVector(scratch.ribbonRight, vortexIn + arcDrift)
            .addScaledVector(scratch.ribbonUp, vortexLift)
          ts.rightPoints[i]
            .copy(scratch.rightWorld)
            .addScaledVector(scratch.tailAxis, offset)
            .addScaledVector(scratch.ribbonRight, -vortexIn + arcDrift)
            .addScaledVector(scratch.ribbonUp, vortexLift)
        }
        ts.initialized = true
      } else {
        const followRate = Math.min(1, delta * 26)
        const tipFollowRate = Math.min(1, delta * 36)
        const driftPush = delta * (4.0 + speedNorm * 2.8 + boostFactor * 2.4)

        for (let i = GLIDER_CENTER_TRAIL_STROKES; i > 0; i--) {
          ts.centerPoints[i].lerp(ts.centerPoints[i - 1], followRate)
          ts.centerPoints[i].addScaledVector(scratch.tailAxis, driftPush * (i / GLIDER_CENTER_TRAIL_STROKES))
        }
        ts.centerPoints[0].copy(scratch.centerWorld)

        for (let i = GLIDER_TIP_TRAIL_STROKES; i > 0; i--) {
          ts.leftPoints[i].lerp(ts.leftPoints[i - 1], tipFollowRate)
          ts.rightPoints[i].lerp(ts.rightPoints[i - 1], tipFollowRate)
          const push = driftPush * 0.38 * (i / GLIDER_TIP_TRAIL_STROKES)
          ts.leftPoints[i].addScaledVector(scratch.tailAxis, push)
          ts.rightPoints[i].addScaledVector(scratch.tailAxis, push)
        }
        ts.leftPoints[0].copy(scratch.leftWorld)
        ts.rightPoints[0].copy(scratch.rightWorld)
      }
      ts.lastShipPos.copy(worldRef.shipPosition)

      // Pack updated brushstroke instances directly into trailsGeo typed arrays
      const posAttr = assets.trailsGeo.attributes.aPosPart
      const dirAttr = assets.trailsGeo.attributes.aDirLen
      const normAttr = assets.trailsGeo.attributes.aNormWid
      const colAttr = assets.trailsGeo.attributes.aColEmit
      const posArr = posAttr.array
      const dirArr = dirAttr.array
      const normArr = normAttr.array
      const colArr = colAttr.array

      const writeTrailStream = (pts, count, offsetIdx, baseWidth, isCenter) => {
        for (let i = 0; i < count; i++) {
          const p0 = pts[i]
          const p1 = pts[i + 1]
          const frac = (i + 0.5) / count
          scratch.segDir.subVectors(p1, p0)
          const segLen = Math.max(0.05, scratch.segDir.length())
          scratch.segDir.divideScalar(segLen)

          const env = Math.sin(Math.min(1, frac * 3.2) * Math.PI * 0.5) * Math.pow(1 - frac, 0.85)
          const wid = Math.max(0.012, baseWidth * env)

          if (isCenter) {
            if (portalStreamIntensity > 0.02) {
              scratch.colWork
                .copy(frac < 0.25 ? scratch.colPortalHot : scratch.colPortalMid)
                .lerp(scratch.colPortalTail, THREE.MathUtils.smoothstep(frac, 0.2, 0.92))
            } else {
              scratch.colWork
                .copy(frac < 0.22 ? scratch.colCore : scratch.colMid)
                .lerp(scratch.colTail, THREE.MathUtils.smoothstep(frac, 0.25, 0.92))
            }
          } else {
            scratch.colWork.copy(scratch.colTipBase).lerp(scratch.colTail, 0.35 + frac * 0.45)
            if (portalStreamIntensity > 0.05) {
              scratch.colWork.lerp(scratch.colPortalMid, portalStreamIntensity * 0.82)
            }
          }

          const o = (offsetIdx + i) * 4
          posArr[o] = (p0.x + p1.x) * 0.5
          posArr[o + 1] = (p0.y + p1.y) * 0.5
          posArr[o + 2] = (p0.z + p1.z) * 0.5
          dirArr[o] = scratch.segDir.x
          dirArr[o + 1] = scratch.segDir.y
          dirArr[o + 2] = scratch.segDir.z
          dirArr[o + 3] = segLen * 1.65
          normArr[o + 3] = wid
          colArr[o] = scratch.colWork.r
          colArr[o + 1] = scratch.colWork.g
          colArr[o + 2] = scratch.colWork.b
          colArr[o + 3] = (isCenter ? 1.35 : 0.72) * (1 - frac * 0.65) * glideIntensity
        }
      }

      const centerWidth = ((isStaticShot ? 0.36 : 0.34) + speedNorm * 0.1 + boostFactor * 0.18) * GLIDER_HULL_SCALE
      const tipWidth = (0.068 + speedNorm * 0.02 + boostFactor * 0.032) * GLIDER_HULL_SCALE
      writeTrailStream(ts.centerPoints, GLIDER_CENTER_TRAIL_STROKES, 0, centerWidth, true)
      writeTrailStream(ts.leftPoints, GLIDER_TIP_TRAIL_STROKES, GLIDER_CENTER_TRAIL_STROKES, tipWidth, false)
      writeTrailStream(
        ts.rightPoints,
        GLIDER_TIP_TRAIL_STROKES,
        GLIDER_CENTER_TRAIL_STROKES + GLIDER_TIP_TRAIL_STROKES,
        tipWidth,
        false
      )

      posAttr.needsUpdate = true
      dirAttr.needsUpdate = true
      normAttr.needsUpdate = true
      colAttr.needsUpdate = true

      syncStrokeMaterialUniforms(assets.trailsMat, {
        awaken: 1.0,
        opacity: Math.min(1.0, 0.62 * glideIntensity + portalStreamIntensity * 0.38) * berthAtten,
      })
    }

    // 4. Calm world-space painterly ambient flight motes
    const effectiveSpeed = Math.max(worldRef.shipSpeed, Math.abs(worldRef.scrollVelocity || 0) * 18)
    const speedStreakFactor = THREE.MathUtils.clamp((effectiveSpeed - 1.2) / 16.0, 0, 1.35)
    const moteVis = THREE.MathUtils.smoothstep(effectiveSpeed, 0.8, 5.2) * flyFactor * berthAtten
    ts.dustTravel = (ts.dustTravel + delta * (1.1 + effectiveSpeed * 0.68)) % 44

    if (motesMeshRef.current) {
      motesMeshRef.current.visible = moteVis > 0.01
    }
    if (moteVis > 0.01) {
      const mPosAttr = assets.motesGeo.attributes.aPosPart
      const mDirAttr = assets.motesGeo.attributes.aDirLen
      const mPosArr = mPosAttr.array
      const mDirArr = mDirAttr.array
      const rAx = scratch.rightAxis
      const uAx = scratch.upAxis
      const tAx = scratch.tailAxis
      const sp = worldRef.shipPosition

      for (let i = 0; i < GLIDER_MOTE_COUNT; i++) {
        const m = assets.moteSpecs[i]
        let lz = m.lz + ts.dustTravel
        if (lz > 18) lz -= 44
        const o = i * 4
        mPosArr[o] = sp.x + rAx.x * m.lx + uAx.x * m.ly + tAx.x * lz
        mPosArr[o + 1] = sp.y + rAx.y * m.lx + uAx.y * m.ly + tAx.y * lz
        mPosArr[o + 2] = sp.z + rAx.z * m.lx + uAx.z * m.ly + tAx.z * lz
        mDirArr[o] = tAx.x
        mDirArr[o + 1] = tAx.y
        mDirArr[o + 2] = tAx.z
        mDirArr[o + 3] = (0.18 + speedStreakFactor * 1.15 + boostFactor * 0.75) * m.lenScale
      }
      mPosAttr.needsUpdate = true
      mDirAttr.needsUpdate = true
      syncStrokeMaterialUniforms(assets.motesMat, {
        awaken: 1.0,
        opacity: moteVis * 0.58 * berthAtten,
      })
    }

    // 5. World-space Unhued Harmonic Pulse Ripple (painted concentric rings & komorebi dabs)
    const pulseVisible =
      worldRef.pulseActive && worldRef.pulseStrength > 0.005 && worldRef.pulseRadius > 0.05
    if (pulseGroupRef.current) {
      pulseGroupRef.current.visible = pulseVisible
      if (pulseVisible) {
        pulseGroupRef.current.position.copy(worldRef.pulseOrigin)
        const r = Math.max(0.4, worldRef.pulseRadius)
        if (pulsePrimaryRef.current) {
          pulsePrimaryRef.current.scale.setScalar(r)
          pulsePrimaryRef.current.rotation.y = t * 0.09
        }
        if (pulseEchoRef.current) {
          pulseEchoRef.current.scale.setScalar(r * 0.76)
          pulseEchoRef.current.rotation.y = -t * 0.13
        }
        if (pulseMotesRef.current) {
          pulseMotesRef.current.scale.setScalar(r)
          pulseMotesRef.current.rotation.y = t * 0.06
        }

        const pStrength = worldRef.pulseStrength
        syncStrokeMaterialUniforms(assets.pulsePrimaryMat, { awaken: 1.0, opacity: pStrength * 0.85 })
        syncStrokeMaterialUniforms(assets.pulseEchoMat, { awaken: 1.0, opacity: pStrength * 0.52 })
        syncStrokeMaterialUniforms(assets.pulseMotesMat, { awaken: 1.0, opacity: pStrength * 0.75 })
      }
    }

    // 6. Share Glider warm tail / portal surge / pulse light into dynamic accent slot #7
    // (yields slot #7 to TechJourneySanctuary's portal glow when docked near 'tech' without an active pulse)
    const nearTech = nearestBiome?.id === 'tech' && nearestDistSq < 48 * 48
    if (pulseVisible) {
      scratch.colRipple.set('#d8e6f5')
      if (nearestBiome) scratch.colRipple.lerp(nearestBiome.accent, 0.45)
      paintRuntimeRef.pointLightPos[7].set(
        worldRef.pulseOrigin.x,
        worldRef.pulseOrigin.y,
        worldRef.pulseOrigin.z,
        1.0 / (28 * 28)
      )
      paintRuntimeRef.pointLightCol[7].set(
        scratch.colRipple.r,
        scratch.colRipple.g,
        scratch.colRipple.b,
        worldRef.pulseStrength * 1.4
      )
    } else if (showCraft && !isFirstPerson && !nearTech) {
      const surge = portalStreamIntensity > 0.12
      paintRuntimeRef.pointLightPos[7].set(
        worldRef.shipPosition.x + scratch.tailAxis.x * 1.8,
        worldRef.shipPosition.y + 0.15,
        worldRef.shipPosition.z + scratch.tailAxis.z * 1.8,
        1.0 / (12 * 12)
      )
      paintRuntimeRef.pointLightCol[7].set(
        1.0,
        surge ? 0.38 : 0.72,
        surge ? 0.14 : 0.42,
        0.55 + boostFactor * 0.75 + portalStreamIntensity * 1.15
      )
    } else if (!nearTech) {
      paintRuntimeRef.pointLightPos[7].w = 0
    }
  })

  return (
    <>
      {/* Fine-Brush Sculpted Explorer Glider (3rd-person visible, 1st-person hidden) */}
      <group ref={shipRootRef} name="painted-glider-root">
        <group ref={bankGroupRef}>
          <group visible={!isFirstPerson} scale={GLIDER_HULL_SCALE} name="painted-glider-hull">
            <mesh
              geometry={assets.hullSolidGeo}
              material={assets.hullSolidMat}
              frustumCulled={false}
            />
            <mesh
              geometry={assets.hullGlowGeo}
              material={assets.hullGlowMat}
              frustumCulled={false}
              renderOrder={2}
            />
            <mesh
              ref={portalStreamsRef}
              name="painted-glider-portal-streams"
              geometry={assets.portalStreamsGeo}
              material={assets.portalStreamsMat}
              visible={false}
              frustumCulled={false}
              renderOrder={3}
            />
          </group>
        </group>
      </group>

      {/* World-Space Painterly Slipstream & Wingtip Brushstroke Trails */}
      <group ref={trailsGroupRef} visible={!isFirstPerson} name="painted-glider-trails">
        <mesh
          geometry={assets.trailsGeo}
          material={assets.trailsMat}
          frustumCulled={false}
          renderOrder={3}
        />
      </group>

      {/* World-Space Calm Painterly Flight Motes */}
      <mesh
        ref={motesMeshRef}
        name="painted-glider-motes"
        geometry={assets.motesGeo}
        material={assets.motesMat}
        frustumCulled={false}
        renderOrder={2}
      />

      {/* World-Space Painted Unhued Harmonic Pulse Ripple Rings & Komorebi Dabs */}
      <group ref={pulseGroupRef} visible={false} name="painted-harmonic-pulse">
        <mesh
          ref={pulsePrimaryRef}
          rotation={[-0.18, 0.04, 0]}
          geometry={assets.pulsePrimaryGeo}
          material={assets.pulsePrimaryMat}
          frustumCulled={false}
          renderOrder={4}
        />
        <mesh
          ref={pulseEchoRef}
          rotation={[-0.18, 0.04, 0]}
          geometry={assets.pulseEchoGeo}
          material={assets.pulseEchoMat}
          frustumCulled={false}
          renderOrder={4}
        />
        <mesh
          ref={pulseMotesRef}
          rotation={[-0.18, 0.04, 0]}
          geometry={assets.pulseMotesGeo}
          material={assets.pulseMotesMat}
          frustumCulled={false}
          renderOrder={5}
        />
      </group>
    </>
  )
}
