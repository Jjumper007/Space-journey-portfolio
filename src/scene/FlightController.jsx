import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { ENTRY_PORTAL, NODES } from '../data/portfolioData.js'
import { MAIN_FLIGHT_CURVE } from '../state/flightCurve.js'
import { PORTFOLIO_STORY } from '../state/storyTimeline.js'
import { dampScrollProgress } from '../state/threadFlightMath.js'
import {
  gameActions,
  getGameState,
  useGameSelector,
  worldRef,
} from '../state/gameState.js'
import { computeGliderBerthPose } from '../paint/sanctuaryCameraChoreography.js'
import {
  clearPointerTarget,
  resetPointerReactivity,
  stepPointerReactivity,
  updatePointerTarget,
} from '../state/pointerReactivity.js'
import { soundEngine } from '../audio/soundEngine.js'

const MAX_PULSE_RADIUS = 168
const PULSE_SPEED = 64
const PORTAL_AUDIO_COOLDOWN = 0.45
const AWAKEN_OUTER_DIST = 96
const AWAKEN_INNER_DIST = 36

const WORLD_UP = Object.freeze(new THREE.Vector3(0, 1, 0))
const NODE_POSITIONS = NODES.map((node) => ({
  node,
  vec: new THREE.Vector3(...node.position),
}))

function smoothstep(edge0, edge1, x) {
  const denom = edge1 - edge0
  if (Math.abs(denom) < 1e-9) return x >= edge1 ? 1 : 0
  const t = THREE.MathUtils.clamp((x - edge0) / denom, 0, 1)
  return t * t * (3 - 2 * t)
}

export function FlightController() {
  const { camera } = useThree()
  const audioEnabled = useGameSelector((s) => s.audioEnabled)

  const guardsRef = useRef({
    isCoarsePointer: false,
    prefersReducedMotion: false,
    sawTouch: false,
  })
  const ptrRef = useRef({ x: 0, y: 0 })
  const riderOffsetRef = useRef({ lat: 0, vert: 0, initialized: false })
  const attitudeRef = useRef({ bank: 0, pitch: 0 })
  const prevShipZRef = useRef(ENTRY_PORTAL.startPosition[2])
  const prevCamPosRef = useRef(new THREE.Vector3(...ENTRY_PORTAL.introCameraPos))
  const prevCamFwdRef = useRef(new THREE.Vector3(0, 0, -1))
  const prevPoseInitRef = useRef(false)
  const lastPortalAudioTimeRef = useRef(-10)
  const chimedNodesRef = useRef(new Set())

  const scratch = useMemo(
    () => ({
      storyState: PORTFOLIO_STORY.createState(),
      chase: MAIN_FLIGHT_CURVE.makeChase(),
      frame: {
        pos: new THREE.Vector3(),
        T: new THREE.Vector3(),
        U: new THREE.Vector3(),
        S: new THREE.Vector3(),
      },
      fwd: new THREE.Vector3(),
      riderPos: new THREE.Vector3(),
      berthPose: {
        position: new THREE.Vector3(),
        quaternion: new THREE.Quaternion(),
      },
      bezierCtrl: new THREE.Vector3(),
      lookMat: new THREE.Matrix4(),
      lookTarget: new THREE.Vector3(),
      riderQuat: new THREE.Quaternion(),
      prevShipPos: new THREE.Vector3(...ENTRY_PORTAL.startPosition),
      camPos: new THREE.Vector3(),
      camLook: new THREE.Vector3(),
      camUp: new THREE.Vector3(0, 1, 0),
      camFwd: new THREE.Vector3(),
      camRight: new THREE.Vector3(),
      camOrthoUp: new THREE.Vector3(),
      parallaxEuler: new THREE.Euler(0, 0, 0, 'YXZ'),
      parallaxQuat: new THREE.Quaternion(),
    }),
    []
  )

  useEffect(() => {
    soundEngine.setEnabled(audioEnabled)
  }, [audioEnabled])

  // Passive pointer reactivity & accessibility media guards ONLY (zero scroll hijack, zero key interception)
  useEffect(() => {
    const reducedMotionMq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null
    const coarsePointerMq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(pointer: coarse)')
        : null

    const syncMediaGuards = () => {
      guardsRef.current.prefersReducedMotion = Boolean(reducedMotionMq?.matches)
      guardsRef.current.isCoarsePointer = Boolean(coarsePointerMq?.matches)
      if (guardsRef.current.prefersReducedMotion || guardsRef.current.isCoarsePointer) {
        resetPointerReactivity(worldRef.pointer, { suppressed: true })
      }
    }
    syncMediaGuards()
    reducedMotionMq?.addEventListener?.('change', syncMediaGuards)
    coarsePointerMq?.addEventListener?.('change', syncMediaGuards)

    const onPointerMove = (e) => {
      if (e.pointerType === 'touch') {
        guardsRef.current.sawTouch = true
        resetPointerReactivity(worldRef.pointer, { suppressed: true })
        return
      }
      if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
        guardsRef.current.sawTouch = false
      }
      if (
        !worldRef.cameraOverride &&
        !guardsRef.current.isCoarsePointer &&
        !guardsRef.current.prefersReducedMotion
      ) {
        updatePointerTarget(
          worldRef.pointer,
          e.clientX,
          e.clientY,
          window.innerWidth,
          window.innerHeight
        )
      }
    }

    const onPointerLeave = () => {
      clearPointerTarget(worldRef.pointer)
    }

    const onBlur = () => {
      resetPointerReactivity(worldRef.pointer, { suppressed: false })
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerleave', onPointerLeave, { passive: true })
    document.documentElement.addEventListener('pointerleave', onPointerLeave, { passive: true })
    window.addEventListener('blur', onBlur, { passive: true })

    return () => {
      reducedMotionMq?.removeEventListener?.('change', syncMediaGuards)
      coarsePointerMq?.removeEventListener?.('change', syncMediaGuards)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerleave', onPointerLeave)
      document.documentElement.removeEventListener('pointerleave', onPointerLeave)
      window.removeEventListener('blur', onBlur)
    }
  }, [])

  useFrame((_, rawDelta) => {
    const delta = Math.min(Math.max(rawDelta, 0), 0.05)
    const state = getGameState()
    const t = worldRef.time
    const prefersReducedMotion = guardsRef.current.prefersReducedMotion
    const isCoarsePointer = guardsRef.current.isCoarsePointer || guardsRef.current.sawTouch

    // Deterministic Shot Override: yield immediately without touching camera, Glider, or pulse state
    if (worldRef.cameraOverride) {
      resetPointerReactivity(worldRef.pointer, { suppressed: true })
      soundEngine.setThrust(0, false, 0)
      soundEngine.setPortalProximity(0, 0)
      prevShipZRef.current = worldRef.shipPosition.z
      prevPoseInitRef.current = false
      riderOffsetRef.current.initialized = false
      return
    }

    // 1. Pre-Start Threshold Framing (calm breathing camera & resting Glider)
    if (!state.started) {
      stepPointerReactivity(worldRef.pointer, delta, {
        isDragging: false,
        isFreeFlightSteering: false,
        hasCameraOverride: false,
        isCoarsePointer,
        prefersReducedMotion,
      })

      const baseCam = ENTRY_PORTAL.introCameraPos
      const baseTgt = ENTRY_PORTAL.introCameraTarget
      const breathScale = prefersReducedMotion ? 0 : 1

      scratch.camPos.set(
        baseCam[0] + Math.sin(t * 0.14) * 1.15 * breathScale,
        baseCam[1] + Math.sin(t * 0.21) * 0.32 * breathScale,
        baseCam[2] + Math.cos(t * 0.14) * 0.65 * breathScale
      )
      scratch.camLook.set(baseTgt[0], baseTgt[1], baseTgt[2])

      camera.position.copy(scratch.camPos)
      camera.up.copy(WORLD_UP)
      camera.lookAt(scratch.camLook)

      const yaw = worldRef.pointer.cameraYawRad
      const pitch = worldRef.pointer.cameraPitchRad
      if (Math.abs(yaw) > 1e-6 || Math.abs(pitch) > 1e-6) {
        scratch.parallaxEuler.set(pitch, yaw, 0, 'YXZ')
        scratch.parallaxQuat.setFromEuler(scratch.parallaxEuler)
        camera.quaternion.multiply(scratch.parallaxQuat)
      }

      if (Math.abs(camera.fov - 48) > 0.004) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, 48, 1 - Math.exp(-8.0 * delta))
        if (Math.abs(camera.fov - 48) <= 0.004) camera.fov = 48
        camera.updateProjectionMatrix()
      }

      worldRef.shipPosition.set(
        ENTRY_PORTAL.startPosition[0],
        ENTRY_PORTAL.startPosition[1],
        ENTRY_PORTAL.startPosition[2]
      )
      worldRef.shipQuaternion.identity()
      worldRef.shipEuler.set(0, 0, 0, 'YXZ')
      worldRef.shipVelocity.set(0, 0, 0)
      worldRef.shipSpeed = 0
      worldRef.bankAngle = 0
      worldRef.pitchAngle = 0
      worldRef.flyFactor = 0
      worldRef.sanctuaryFocusBlend = 0
      worldRef.motionIntensity = 0
      worldRef.turnRate = 0
      attitudeRef.current.bank = 0
      attitudeRef.current.pitch = 0
      ptrRef.current.x = 0
      ptrRef.current.y = 0
      riderOffsetRef.current.initialized = false
      prevShipZRef.current = worldRef.shipPosition.z
      prevPoseInitRef.current = false
      soundEngine.setThrust(0, false, 0)
      soundEngine.setPortalProximity(0, 0)
      return
    }

    // 2. Step Pointer Reactivity & Harmonic Pulse Ripple
    stepPointerReactivity(worldRef.pointer, delta, {
      isDragging: false,
      isFreeFlightSteering: false,
      hasCameraOverride: false,
      isCoarsePointer,
      prefersReducedMotion,
    })

    if (worldRef.pulseActive) {
      worldRef.pulseRadius += delta * PULSE_SPEED
      worldRef.pulseStrength = Math.max(0, 1 - worldRef.pulseRadius / MAX_PULSE_RADIUS)
      if (worldRef.pulseRadius >= MAX_PULSE_RADIUS || worldRef.pulseStrength <= 0.001) {
        worldRef.pulseActive = false
        worldRef.pulseStrength = 0
      }
    }

    // 3. Exponentially Damp Native Scroll Timeline Progress
    const prevT = worldRef.timelineProgress
    const dampRate = prefersReducedMotion ? 18.0 : 5.2
    const nextT = dampScrollProgress(prevT, worldRef.timelineTarget, dampRate, delta)
    const timelineVel = delta > 1e-5 ? (nextT - prevT) / delta : 0
    worldRef.timelineProgress = nextT
    worldRef.timelineVelocity = timelineVel
    worldRef.scrollVelocity = timelineVel

    // 4. Sync Reactive UI Sanctuary/Act State & Audio Cues
    const sync = gameActions.syncTimelineState(nextT)
    if (sync.enteredSanctuary) {
      soundEngine.dock()
    } else if (sync.actStepDir !== 0) {
      soundEngine.stageStep(sync.actStepDir)
    }

    // 5. Sample Unified Story Spline
    const storyState = PORTFOLIO_STORY.sampleAtNormalized(nextT, scratch.storyState)
    const flyBlend = smoothstep(0, 1, storyState.fly)
    worldRef.flyFactor = flyBlend
    worldRef.sanctuaryFocusBlend = 1 - flyBlend
    worldRef.lineHeadL = storyState.L
    worldRef.lineHeadU = storyState.L / Math.max(1e-3, MAIN_FLIGHT_CURVE.totalLength)

    // 6. Hybrid Glider Motion (Rider <-> Berth Quadratic Bezier with -2.6u Dive)
    const frame = MAIN_FLIGHT_CURVE.frameAt(storyState.L, scratch.frame)
    const fwd = MAIN_FLIGHT_CURVE.smoothForward(storyState.L, 5.5, scratch.fwd)
    const curv = MAIN_FLIGHT_CURVE.curvatureAt(storyState.L, 5.5)

    const targetPtrX = worldRef.pointer.suppressed
      ? 0
      : worldRef.pointer.ndcX * worldRef.pointer.influence
    const targetPtrY = worldRef.pointer.suppressed
      ? 0
      : worldRef.pointer.ndcY * worldRef.pointer.influence
    const ptrAlpha = 1 - Math.exp(-5.0 * delta)
    ptrRef.current.x = THREE.MathUtils.lerp(ptrRef.current.x, targetPtrX, ptrAlpha)
    ptrRef.current.y = THREE.MathUtils.lerp(ptrRef.current.y, targetPtrY, ptrAlpha)
    const ptrX = ptrRef.current.x
    const ptrY = ptrRef.current.y

    const waveScale = prefersReducedMotion ? 0 : 1
    const latOffset =
      ((Math.sin(t * 0.72) * 0.24 + Math.sin(t * 1.63 + 1.0) * 0.07) * waveScale + ptrX * 0.85) *
      flyBlend
    const vertOffset =
      (storyState.hover ?? 0.6) + (Math.sin(t * 1.1) * 0.12 * waveScale + ptrY * 0.45) * flyBlend

    let latVel = 0
    let vertVel = 0
    if (riderOffsetRef.current.initialized && delta > 1e-5) {
      latVel = THREE.MathUtils.clamp((latOffset - riderOffsetRef.current.lat) / delta, -12, 12)
      vertVel = THREE.MathUtils.clamp((vertOffset - riderOffsetRef.current.vert) / delta, -12, 12)
    }
    riderOffsetRef.current.lat = latOffset
    riderOffsetRef.current.vert = vertOffset
    riderOffsetRef.current.initialized = true

    scratch.riderPos
      .copy(frame.pos)
      .addScaledVector(frame.S, latOffset)
      .addScaledVector(frame.U, vertOffset)

    const targetBank =
      THREE.MathUtils.clamp(-curv.lateral * 11.0 - latVel * 0.08 - ptrX * 0.26, -0.52, 0.52) *
      flyBlend
    const targetPitch =
      THREE.MathUtils.clamp(curv.vertical * 6.0 + vertVel * 0.04 + ptrY * 0.14, -0.24, 0.24) *
      flyBlend
    const attAlpha = 1 - Math.exp(-7.5 * delta)
    attitudeRef.current.bank = THREE.MathUtils.lerp(attitudeRef.current.bank, targetBank, attAlpha)
    attitudeRef.current.pitch = THREE.MathUtils.lerp(attitudeRef.current.pitch, targetPitch, attAlpha)
    worldRef.bankAngle = attitudeRef.current.bank
    worldRef.pitchAngle = attitudeRef.current.pitch

    // Glider nose is local -Z: lookAt(riderPos, riderPos + fwd, frame.U) aligns -Z along fwd
    scratch.lookTarget.copy(scratch.riderPos).add(fwd)
    scratch.lookMat.lookAt(scratch.riderPos, scratch.lookTarget, frame.U)
    scratch.riderQuat.setFromRotationMatrix(scratch.lookMat)

    const berthPose = computeGliderBerthPose(
      storyState.pos,
      storyState.look,
      storyState.textZone || 'left',
      prefersReducedMotion ? 0 : t,
      scratch.berthPose
    )

    scratch.prevShipPos.copy(worldRef.shipPosition)
    const e = flyBlend
    const invE = 1 - e
    scratch.bezierCtrl.lerpVectors(berthPose.position, scratch.riderPos, 0.42)
    scratch.bezierCtrl.y -= 2.6

    worldRef.shipPosition.set(
      invE * invE * berthPose.position.x +
        2 * invE * e * scratch.bezierCtrl.x +
        e * e * scratch.riderPos.x,
      invE * invE * berthPose.position.y +
        2 * invE * e * scratch.bezierCtrl.y +
        e * e * scratch.riderPos.y,
      invE * invE * berthPose.position.z +
        2 * invE * e * scratch.bezierCtrl.z +
        e * e * scratch.riderPos.z
    )
    worldRef.shipQuaternion.slerpQuaternions(berthPose.quaternion, scratch.riderQuat, flyBlend)

    if (prevPoseInitRef.current && delta > 1e-5) {
      worldRef.shipVelocity
        .subVectors(worldRef.shipPosition, scratch.prevShipPos)
        .divideScalar(delta)
      worldRef.shipSpeed = Math.min(120, worldRef.shipVelocity.length())
    } else {
      worldRef.shipVelocity.set(0, 0, 0)
      worldRef.shipSpeed = 0
    }
    worldRef.shipEuler.setFromQuaternion(worldRef.shipQuaternion, 'YXZ')

    // 7. Hybrid Camera Composition (Sanctuary Choreography <-> Flight Chase Blend)
    MAIN_FLIGHT_CURVE.chase(storyState.L, storyState, scratch.chase, scratch.riderPos)

    scratch.camPos.lerpVectors(storyState.pos, scratch.chase.pos, flyBlend)
    scratch.camLook.lerpVectors(storyState.look, scratch.chase.look, flyBlend)
    scratch.camUp.lerpVectors(storyState.up, scratch.chase.up, flyBlend)
    if (scratch.camUp.lengthSq() > 1e-8) {
      scratch.camUp.normalize()
    } else {
      scratch.camUp.copy(WORLD_UP)
    }

    scratch.camFwd.subVectors(scratch.camLook, scratch.camPos)
    if (scratch.camFwd.lengthSq() > 1e-8) {
      scratch.camFwd.normalize()
    } else {
      scratch.camFwd.set(0, 0, -1)
    }
    scratch.camRight.crossVectors(scratch.camFwd, scratch.camUp)
    if (scratch.camRight.lengthSq() > 1e-8) {
      scratch.camRight.normalize()
    } else {
      scratch.camRight.set(1, 0, 0)
    }
    scratch.camOrthoUp.crossVectors(scratch.camRight, scratch.camFwd).normalize()

    const sanctuaryWeight = 1 - flyBlend
    if (sanctuaryWeight > 0.01 && !prefersReducedMotion) {
      const bx = Math.sin(t * 0.24) * 0.14 * sanctuaryWeight
      const by = Math.sin(t * 0.31 + 0.9) * 0.11 * sanctuaryWeight
      scratch.camPos
        .addScaledVector(scratch.camRight, bx)
        .addScaledVector(scratch.camOrthoUp, by)
    }

    const par = storyState.par ?? 0.65
    if (par > 1e-4 && (Math.abs(ptrX) > 1e-5 || Math.abs(ptrY) > 1e-5)) {
      scratch.camPos
        .addScaledVector(scratch.camRight, ptrX * par * 0.62)
        .addScaledVector(scratch.camOrthoUp, ptrY * par * 0.34)
    }

    camera.position.copy(scratch.camPos)
    camera.up.copy(scratch.camUp)
    camera.lookAt(scratch.camLook)

    const yaw = worldRef.pointer.cameraYawRad
    const pitch = worldRef.pointer.cameraPitchRad
    if (Math.abs(yaw) > 1e-6 || Math.abs(pitch) > 1e-6) {
      scratch.parallaxEuler.set(pitch, yaw, 0, 'YXZ')
      scratch.parallaxQuat.setFromEuler(scratch.parallaxEuler)
      camera.quaternion.multiply(scratch.parallaxQuat)
    }

    if (Math.abs(storyState.roll) > 1e-5) {
      camera.rotateZ(storyState.roll)
    }

    if (Math.abs(camera.fov - storyState.fov) > 0.004) {
      const fovAlpha = 1 - Math.exp(-8.5 * delta)
      camera.fov = THREE.MathUtils.lerp(camera.fov, storyState.fov, fovAlpha)
      if (Math.abs(camera.fov - storyState.fov) <= 0.004) {
        camera.fov = storyState.fov
      }
      camera.updateProjectionMatrix()
    }

    // 8. Proximity Awakening, Portal Crossing Audio & PostFX Motion Metrics
    let nearestNode = null
    let nearestDist = Infinity
    for (let i = 0; i < NODE_POSITIONS.length; i++) {
      const { node, vec } = NODE_POSITIONS[i]
      const dShip = worldRef.shipPosition.distanceTo(vec)
      const dCam = camera.position.distanceTo(vec)
      const effDist = Math.min(dShip, dCam)

      if (dShip < nearestDist) {
        nearestDist = dShip
        nearestNode = node
      }

      const currentAwaken = worldRef.nodeAwakening[node.id] || 0
      let nextAwaken = currentAwaken

      if (effDist < AWAKEN_OUTER_DIST) {
        const proxLevel = smoothstep(AWAKEN_OUTER_DIST, AWAKEN_INNER_DIST, effDist)
        if (proxLevel > nextAwaken) nextAwaken = proxLevel
      }

      if (worldRef.pulseActive) {
        const dPulse = worldRef.pulseOrigin.distanceTo(vec)
        const waveFront = worldRef.pulseRadius
        if (waveFront >= dPulse - node.radius - 3 && waveFront <= dPulse + node.radius + 18) {
          nextAwaken = Math.min(1, nextAwaken + delta * 2.15)
        }
      }

      if (nextAwaken > currentAwaken + 0.0005) {
        gameActions.markNodeAwakened(node.id, nextAwaken)
        if (currentAwaken < 0.55 && nextAwaken >= 0.55 && !chimedNodesRef.current.has(node.id)) {
          chimedNodesRef.current.add(node.id)
          soundEngine.awaken()
        }
      }
    }

    worldRef.nearestNodeId = nearestNode ? nearestNode.id : null
    worldRef.nearestNodeDist = nearestDist
    const interactableId =
      nearestNode && nearestDist <= nearestNode.interactRadius ? nearestNode.id : null
    gameActions.setNearestNode(interactableId)

    const prevZ = prevShipZRef.current
    const currZ = worldRef.shipPosition.z
    const xyRadius = Math.hypot(worldRef.shipPosition.x, worldRef.shipPosition.y)
    if (xyRadius < 20 && t - lastPortalAudioTimeRef.current >= PORTAL_AUDIO_COOLDOWN) {
      if (prevZ >= 0 && currZ < 0) {
        lastPortalAudioTimeRef.current = t
        soundEngine.portalCrossing(1)
      } else if (prevZ <= 0 && currZ > 0) {
        lastPortalAudioTimeRef.current = t
        soundEngine.portalCrossing(-1)
      }
    }
    prevShipZRef.current = currZ

    const speedRatio = THREE.MathUtils.clamp(worldRef.shipSpeed / 46, 0, 1.35)
    const scrollEnergy = Math.min(1, Math.abs(timelineVel) * 9.0)
    soundEngine.setPortalProximity(
      worldRef.portalWingStreamIntensity || 0,
      worldRef.portalExitWake || 0
    )
    soundEngine.setThrust(speedRatio * flyBlend, false, scrollEnergy)

    let rawMotion = 0
    let rawTurn = 0
    if (prevPoseInitRef.current && delta > 1e-5) {
      const camSpeed = camera.position.distanceTo(prevCamPosRef.current) / delta
      const scrollNorm = Math.min(1, Math.abs(timelineVel) * 14.0)
      const camSpeedNorm = Math.min(1, camSpeed / 65.0)
      rawMotion = THREE.MathUtils.clamp(Math.max(scrollNorm, camSpeedNorm), 0, 1)

      const fwdDot = THREE.MathUtils.clamp(scratch.camFwd.dot(prevCamFwdRef.current), -1, 1)
      const angSpeed = Math.acos(fwdDot) / delta
      rawTurn = THREE.MathUtils.clamp(angSpeed / 1.8, 0, 1)
    }
    prevCamPosRef.current.copy(camera.position)
    prevCamFwdRef.current.copy(scratch.camFwd)
    prevPoseInitRef.current = true

    const fxAlpha = 1 - Math.exp(-6.5 * delta)
    worldRef.motionIntensity = THREE.MathUtils.lerp(worldRef.motionIntensity || 0, rawMotion, fxAlpha)
    worldRef.turnRate = THREE.MathUtils.lerp(worldRef.turnRate || 0, rawTurn, fxAlpha)
  })

  return null
}
