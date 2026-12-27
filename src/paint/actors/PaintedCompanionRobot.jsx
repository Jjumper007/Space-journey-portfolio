import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { NODES } from '../../data/portfolioData.js'
import { gameActions, useGameState, worldRef } from '../../state/gameState.js'
import { soundEngine } from '../../audio/soundEngine.js'
import {
  paintRuntimeRef,
  resolveSanctuaryStyleId,
  usePaintStyle,
} from '../paintStyleStore.js'
import { isSealedBehindEntryPortal } from '../sanctuaryFanMath.js'
import {
  STROKE_BODY,
  STROKE_FACING,
  STROKE_MOTION,
  StrokeBuilder,
  createStrokeCloudMaterial,
  syncStrokeMaterialUniforms,
} from '../strokeCloud.js'
import {
  buildGeometryFromBinaryLayer,
  useSanctuaryBinary,
} from '../sanctuaryBinaryLoader.js'
import { ROBOT_SCALE } from './companionRobotStrokes.js'

const _targetPos = new THREE.Vector3()
const _robotWorld = new THREE.Vector3()
const _lookDir = new THREE.Vector3()
const _targetQuat = new THREE.Quaternion()
const _eulerTmp = new THREE.Euler(0, 0, 0, 'YXZ')

function buildRobotReactWaveGeometry() {
  const builder = new StrokeBuilder(52)
  const count = 42
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2
    const tx = -Math.sin(a)
    const tz = Math.cos(a)
    builder.addStroke({
      pos: [Math.cos(a) * 1.1, 0, Math.sin(a) * 1.1],
      dir: [tx, 0, tz],
      normal: [0, 1, 0],
      len: 0.24,
      wid: 0.08,
      color: i % 2 === 0 ? '#74d6ff' : '#fff0d8',
      emit: 0.95,
      brush: 'liner',
      facing: STROKE_FACING.SURFACE,
      unlit: true,
      motion: STROKE_MOTION.SWIRL,
      body: STROKE_BODY.WATER,
      portalClip: true,
      delay: 0.02,
      layerPass: 2,
      seed: (i * 0.217) % 1,
    })
  }
  return builder.buildGeometry()
}

/**
 * Airtight Blender-sculpted porcelain-and-cobalt Companion Robot inhabiting the Python & AI Sanctuary.
 * Preserves full main-page interactivity: click-to-focus/autopilot, smooth visitor gaze tracking,
 * idle hover breathing, and Q&A reactions (hop, double-nod, cheerful right-arm wave, ripple ring).
 */
export function PaintedCompanionRobot({ node = null }) {
  const { focusedNodeId } = useGameState()
  const paintStyle = usePaintStyle()
  const binary = useSanctuaryBinary('python-ai')
  const [hovered, setHovered] = useState(false)

  const rootRef = useRef(null)
  const chassisRef = useRef(null)
  const headGroupRef = useRef(null)
  const leftArmRef = useRef(null)
  const rightArmRef = useRef(null)
  const waveRefs = useRef([])
  const reactWaveRef = useRef(null)

  const anchorNode = useMemo(
    () => node || NODES.find((n) => n.id === 'python-ai'),
    [node]
  )
  const awakenRef = useRef(worldRef.nodeAwakening['python-ai'] || 0)
  const awakenAgeRef = useRef(awakenRef.current >= 0.99 ? 10.0 : 0.0)

  const assets = useMemo(() => {
    if (!binary) return null
    const layers = binary.layers || {}
    const initAwaken = worldRef.nodeAwakening['python-ai'] || 0
    const robotScale = binary.meta?.robotScale ?? ROBOT_SCALE
    const robotRootY = binary.meta?.robotRootY ?? 0.95
    const hoverWaveGeos = [
      buildGeometryFromBinaryLayer(layers.robot_hover_wave_0),
      buildGeometryFromBinaryLayer(layers.robot_hover_wave_1),
      buildGeometryFromBinaryLayer(layers.robot_hover_wave_2),
    ]
    return {
      robotScale,
      robotRootY,
      headSolidGeo: buildGeometryFromBinaryLayer(layers.robot_head_solid),
      headGlowGeo: buildGeometryFromBinaryLayer(layers.robot_head_glow),
      torsoSolidGeo: buildGeometryFromBinaryLayer(layers.robot_torso_solid),
      torsoGlowGeo: buildGeometryFromBinaryLayer(layers.robot_torso_glow),
      leftArmGeo: buildGeometryFromBinaryLayer(layers.robot_left_arm),
      rightArmGeo: buildGeometryFromBinaryLayer(layers.robot_right_arm),
      hoverWaveGeos,
      reactWaveGeo: buildRobotReactWaveGeometry(),
      bodyMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: Math.max(0.35, initAwaken) }),
      glowMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 1.0,
        depthWrite: false,
      }),
      waveMats: hoverWaveGeos.map(() =>
        createStrokeCloudMaterial({
          mode: 'additive',
          awaken: 1.0,
          depthWrite: false,
        })
      ),
      reactWaveMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 1.0,
        opacity: 0.0,
        depthWrite: false,
      }),
    }
  }, [binary])

  useEffect(() => {
    if (!assets) return undefined
    return () => {
      document.body.style.cursor = 'auto'
      assets.headSolidGeo.dispose()
      assets.headGlowGeo.dispose()
      assets.torsoSolidGeo.dispose()
      assets.torsoGlowGeo.dispose()
      assets.leftArmGeo.dispose()
      assets.rightArmGeo.dispose()
      assets.hoverWaveGeos.forEach((g) => g.dispose())
      assets.reactWaveGeo.dispose()
      assets.bodyMat.dispose()
      assets.glowMat.dispose()
      assets.waveMats.forEach((m) => m.dispose())
      assets.reactWaveMat.dispose()
    }
  }, [assets])

  useFrame((state, rawDelta) => {
    if (!assets || !anchorNode) return
    const effectiveApertureR =
      (worldRef.portalAperture || 0) >= 0.99 ? 999 : worldRef.portalApertureWorldRadius || 0
    const sealed = isSealedBehindEntryPortal(state.camera.position.z, effectiveApertureR)
    if (rootRef.current) {
      rootRef.current.visible = !sealed
    }
    if (sealed) return

    const delta = Math.min(rawDelta, 0.05)
    const t = worldRef.time

    const targetAwaken = worldRef.nodeAwakening['python-ai'] || 0
    if (worldRef.cameraOverride) {
      awakenRef.current = targetAwaken
      awakenAgeRef.current = targetAwaken >= 0.95 ? 10.0 : targetAwaken * 2.2
    } else {
      awakenRef.current += (targetAwaken - awakenRef.current) * Math.min(1, delta * 4.2)
      if (awakenRef.current > 0.01) {
        awakenAgeRef.current = Math.min(20.0, awakenAgeRef.current + delta)
      } else {
        awakenAgeRef.current = 0.0
      }
    }

    const a = awakenRef.current
    const isFocused = focusedNodeId === 'python-ai'

    // Interactive Q&A Reaction envelope (0..1.6s after clicking a Q&A question)
    const sinceReact = t - worldRef.robotReactionTime
    const isReacting = sinceReact >= 0 && sinceReact < 1.6
    const reactProgress = isReacting ? sinceReact / 1.6 : 0
    const reactEnv = isReacting ? Math.sin(reactProgress * Math.PI) : 0

    const glowAmt = Math.min(
      1.65,
      0.38 + a * 0.78 + (isFocused ? 0.3 : 0) + (hovered ? 0.22 : 0) + reactEnv * 0.72
    )

    const syncOpts = {
      styleId: resolveSanctuaryStyleId('python-ai', paintStyle),
      inkContours: paintStyle.inkContours,
    }

    // Hover prominently right over the center of Python & AI
    const baseBob = Math.sin(t * 1.45) * 0.30
    const happyHop = reactEnv * 0.42 + Math.sin(reactProgress * Math.PI * 2.0) * 0.08 * reactEnv
    if (rootRef.current) {
      rootRef.current.position.set(
        anchorNode.position[0],
        anchorNode.position[1] + assets.robotRootY + baseBob + happyHop,
        anchorNode.position[2]
      )
    }

    // Smoothly face toward visitor (camera when docked/override, glider otherwise)
    if (chassisRef.current && rootRef.current) {
      _robotWorld.copy(rootRef.current.position)
      const gazeTarget =
        isFocused || worldRef.cameraOverride ? state.camera.position : worldRef.shipPosition
      _lookDir.subVectors(gazeTarget, _robotWorld)
      const horizLen = Math.hypot(_lookDir.x, _lookDir.z)
      if (horizLen > 0.05) {
        const targetYaw = Math.atan2(_lookDir.x, _lookDir.z)
        const targetPitch = THREE.MathUtils.clamp(-Math.atan2(_lookDir.y, horizLen) * 0.32, -0.22, 0.22)
        const gentleSwayZ = Math.sin(t * 0.9) * 0.035
        _eulerTmp.set(targetPitch, targetYaw, gentleSwayZ, 'YXZ')
        _targetQuat.setFromEuler(_eulerTmp)
        chassisRef.current.quaternion.slerp(_targetQuat, Math.min(1, delta * 3.8))
      }
    }

    // Expressive head idle tilt + happy double-nod during Q&A reaction
    if (headGroupRef.current) {
      const idleNod = Math.sin(t * 1.15) * 0.045
      const idleTilt = Math.cos(t * 0.78) * 0.05
      const reactNod = isReacting ? Math.sin(sinceReact * Math.PI * 3.2) * 0.24 * reactEnv : 0
      const reactTilt = isReacting ? Math.sin(sinceReact * Math.PI * 1.4) * 0.14 * reactEnv : 0
      headGroupRef.current.rotation.set(
        idleNod + reactNod,
        Math.sin(t * 0.65) * 0.08,
        idleTilt + reactTilt
      )
      headGroupRef.current.position.y = 1.62 + Math.sin(t * 2.2) * 0.03 + reactEnv * 0.05
    }

    // Articulated sculpted porcelain arms: calm breathing + cheerful right-arm wave on Q&A click
    if (leftArmRef.current) {
      leftArmRef.current.position.set(
        -1.36 - reactEnv * 0.08,
        0.12 + Math.sin(t * 1.85 + 0.6) * 0.075,
        0.08
      )
      leftArmRef.current.rotation.set(
        0.06 + Math.sin(t * 1.5) * 0.08,
        0.12,
        -0.24 - Math.sin(t * 1.2) * 0.06 - reactEnv * 0.16
      )
    }
    if (rightArmRef.current) {
      const waveLift = reactEnv * 1.05
      const waveSwing = isReacting ? Math.sin(sinceReact * 15.0) * 0.26 * reactEnv : 0
      rightArmRef.current.position.set(
        1.36 + reactEnv * 0.14,
        0.12 + Math.sin(t * 1.85 + 2.2) * 0.075 + reactEnv * 0.52,
        0.08 + reactEnv * 0.18
      )
      rightArmRef.current.rotation.set(
        0.06 - reactEnv * 0.28 - Math.sin(t * 1.5) * 0.08,
        -0.12,
        0.24 + Math.sin(t * 1.2) * 0.06 + waveLift + waveSwing
      )
    }

    // 3 cascading hover ripple rings beneath the Robot
    for (let i = 0; i < assets.waveMats.length; i++) {
      const wg = waveRefs.current[i]
      const mat = assets.waveMats[i]
      if (!wg || !mat) continue
      const phase = (t * 0.65 + i / 3) % 1
      const sc = 0.78 + phase * 0.55 + reactEnv * 0.14
      wg.scale.set(sc, 1, sc)
      wg.position.y = -1.48 - phase * 0.85
      const ringOpacity = Math.min(1.0, (1 - phase) * 0.9 * (0.55 + glowAmt * 0.45))
      syncStrokeMaterialUniforms(mat, { awaken: 1.0, opacity: ringOpacity }, syncOpts)
    }

    // Expanding Q&A painted reaction ripple ring beneath the Robot
    if (reactWaveRef.current) {
      if (isReacting) {
        const expand = 0.72 + reactProgress * 2.15
        reactWaveRef.current.visible = true
        reactWaveRef.current.position.y = -1.62 - reactProgress * 0.95
        reactWaveRef.current.scale.set(expand, 1.0, expand)
        reactWaveRef.current.rotation.y = t * 0.45
        syncStrokeMaterialUniforms(
          assets.reactWaveMat,
          { awaken: 1.0, opacity: Math.pow(1.0 - reactProgress, 1.35) * 0.95 },
          syncOpts
        )
      } else {
        reactWaveRef.current.visible = false
        syncStrokeMaterialUniforms(assets.reactWaveMat, { awaken: 1.0, opacity: 0.0 }, syncOpts)
      }
    }

    const bodyAwaken = Math.max(0.35, a)
    syncStrokeMaterialUniforms(
      assets.bodyMat,
      { awaken: bodyAwaken, awakenAge: awakenAgeRef.current, opacity: 1.0 },
      syncOpts
    )
    syncStrokeMaterialUniforms(
      assets.glowMat,
      { awaken: 1.0, opacity: Math.min(1.25, 0.72 + glowAmt * 0.38) },
      syncOpts
    )

    // Enrich Python & AI's own pointLight slot #3 with Companion Robot's cyan-ivory bounce glow
    const camDist = state.camera.position.distanceTo(
      _targetPos.set(anchorNode.position[0], anchorNode.position[1], anchorNode.position[2])
    )
    if (camDist < 62 && rootRef.current) {
      paintRuntimeRef.pointLightPos[3].set(
        rootRef.current.position.x,
        rootRef.current.position.y - 0.8,
        rootRef.current.position.z,
        1.0 / (22 * 22)
      )
      paintRuntimeRef.pointLightCol[3].set(
        0.45,
        0.8,
        0.96,
        0.45 + glowAmt * 0.65 + reactEnv * 0.65
      )
    }
  })

  if (!anchorNode || !assets) return null

  const handleClick = (e) => {
    e.stopPropagation()
    if ((e?.delta ?? 0) > 6 || worldRef.lastPointerDragMoved) return
    worldRef.freeFlightDismissedNodeId = null
    worldRef.freeFlightDwellTime = 0
    worldRef.freeFlightDwellNodeId = null
    _targetPos.set(...anchorNode.position)
    const dist = worldRef.shipPosition.distanceTo(_targetPos)
    if (dist <= anchorNode.interactRadius * 1.25) {
      gameActions.focusNode('python-ai', 0)
      soundEngine.dock()
    } else {
      gameActions.engageAutopilot('python-ai')
    }
  }

  const handleOver = (e) => {
    e.stopPropagation()
    setHovered(true)
    document.body.style.cursor = 'pointer'
  }

  const handleOut = (e) => {
    e.stopPropagation()
    setHovered(false)
    document.body.style.cursor = 'auto'
  }

  return (
    <group
      ref={rootRef}
      position={[
        anchorNode.position[0],
        anchorNode.position[1] + assets.robotRootY,
        anchorNode.position[2],
      ]}
      scale={[assets.robotScale, assets.robotScale, assets.robotScale]}
      name="painted-companion-robot"
    >
      <group
        ref={chassisRef}
        onClick={handleClick}
        onPointerOver={handleOver}
        onPointerOut={handleOut}
      >
        <mesh visible={false} position={[0, 0.5, 0]}>
          <sphereGeometry args={[2.1, 12, 12]} />
          <meshBasicMaterial />
        </mesh>

        <group ref={headGroupRef} position={[0, 1.62, 0]} name="robot-head">
          <mesh geometry={assets.headSolidGeo} material={assets.bodyMat} frustumCulled={false} />
          <mesh
            geometry={assets.headGlowGeo}
            material={assets.glowMat}
            frustumCulled={false}
            renderOrder={7}
          />
        </group>

        <group name="robot-torso">
          <mesh geometry={assets.torsoSolidGeo} material={assets.bodyMat} frustumCulled={false} />
          <mesh
            geometry={assets.torsoGlowGeo}
            material={assets.glowMat}
            frustumCulled={false}
            renderOrder={7}
          />
        </group>

        <group
          ref={leftArmRef}
          position={[-1.36, 0.12, 0.08]}
          rotation={[0.06, 0.12, -0.24]}
          name="robot-left-arm"
        >
          <mesh geometry={assets.leftArmGeo} material={assets.bodyMat} frustumCulled={false} />
        </group>

        <group
          ref={rightArmRef}
          position={[1.36, 0.12, 0.08]}
          rotation={[0.06, -0.12, 0.24]}
          name="robot-right-arm"
        >
          <mesh geometry={assets.rightArmGeo} material={assets.bodyMat} frustumCulled={false} />
        </group>

        {assets.hoverWaveGeos.map((geo, idx) => (
          <group
            key={idx}
            ref={(el) => {
              waveRefs.current[idx] = el
            }}
            position={[0, -1.56 - idx * 0.36, 0]}
          >
            <mesh
              geometry={geo}
              material={assets.waveMats[idx]}
              frustumCulled={false}
              renderOrder={6}
            />
          </group>
        ))}

        <mesh
          ref={reactWaveRef}
          geometry={assets.reactWaveGeo}
          material={assets.reactWaveMat}
          position={[0, -1.62, 0]}
          visible={false}
          frustumCulled={false}
          renderOrder={7}
        />
      </group>
    </group>
  )
}
