import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { worldRef } from '../../src/state/gameState.js'
import { paintRuntimeRef } from '../../src/paint/paintStyleStore.js'
import { patchSceneMaterialsForMRT } from '../../src/paint/mrtMaterialPatch.js'
import { getSanctuaryDioramaYaw } from '../../src/paint/sanctuaryFanMath.js'
import { AtmosphereController } from '../../src/paint/atmosphereController.jsx'
import { PaintedCanvasComposer } from '../../src/paint/PaintedCanvasComposer.jsx'
import { ProtoCanvasComposer } from './paint/protoCanvasComposer.jsx'
import { updateProtoPxScale } from './paint/protoPaintStyles.js'
import { SanctuarySilhouetteCushion } from '../../src/paint/SanctuarySilhouetteCushion.jsx'
import { OriginsSanctuary } from '../../src/paint/worlds/OriginsSanctuary.jsx'
import { TechJourneySanctuary } from '../../src/paint/worlds/TechJourneySanctuary.jsx'
import { PythonAiSanctuary } from '../../src/paint/worlds/PythonAiSanctuary.jsx'
import { DataScienceSanctuary } from '../../src/paint/worlds/DataScienceSanctuary.jsx'
import {
  AyaSanctuaryBase,
  DataHelperSanctuaryBase,
  ValenHackSanctuaryBase,
} from '../../src/paint/worlds/PaintedProjectSanctuaries.jsx'
import { PaintedCompanionRobot } from '../../src/paint/actors/PaintedCompanionRobot.jsx'
import { createGalleryLabelPassMaterial } from '../../src/paint/worlds/projectGraphsStrokes.js'
import { createGalleryLabelCanvasTexture } from '../../src/paint/worlds/PaintedSpatialGraphs3D.jsx'
import { DebugDataHelperGraph, DebugValenHackGraph } from './DebugProjectGraphs.jsx'
import { ROW_Y, ROW_Z } from './sanctuaryRowLayout.js'
import {
  BlenderAyaSanctuary,
  BlenderDataHelperBase,
  BlenderDataScienceSanctuary,
  BlenderOriginsSanctuary,
  BlenderPythonAiSanctuary,
  BlenderTechJourneySanctuary,
  BlenderValenHackBase,
} from './sanctuaries/BlenderSanctuaries.jsx'

const _goalPos = new THREE.Vector3()
const _goalTarget = new THREE.Vector3()

function DebugShaderPrecompiler({ useBlenderVersion }) {
  const { gl, scene, camera } = useThree()
  useEffect(() => {
    patchSceneMaterialsForMRT(scene)
    scene.updateMatrixWorld(true)

    const prevTarget = gl.getRenderTarget()
    const prevToneMapping = gl.toneMapping
    const maxSamples = gl.capabilities?.maxSamples ?? 0
    const warmupTarget = new THREE.WebGLRenderTarget(16, 16, {
      count: 2,
      type: THREE.HalfFloatType,
      samples: maxSamples >= 4 ? 4 : maxSamples,
      depthBuffer: true,
    })
    gl.toneMapping = THREE.NoToneMapping
    gl.setRenderTarget(warmupTarget)
    gl.compile(scene, camera)
    gl.setRenderTarget(prevTarget)
    gl.toneMapping = prevToneMapping
    warmupTarget.dispose()
  }, [gl, scene, camera, useBlenderVersion])
  return null
}

function DebugRuntimeDriver({ paused, awakening, fogEnabled, replayStateRef }) {
  const { camera, size } = useThree()

  useEffect(() => {
    updateProtoPxScale(size.height, camera)
  }, [size.height, camera])

  useEffect(() => {
    worldRef.cameraOverride = null
    worldRef.portalAperture = 1
    worldRef.portalApertureWorldRadius = 9999
    worldRef.portalCrossingProgress = 1
    worldRef.portalIrisProgress = 1
    worldRef.openExplorationUnlocked = true
    worldRef.navigationPhase = 'open-exploration'
    for (const id of Object.keys(worldRef.nodeAwakening)) {
      worldRef.nodeAwakening[id] = awakening
    }
  }, [awakening])

  // Priority 0 mounted first so worldRef, uPxScale & fogDensity update before Sanctuaries sync uniforms
  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05)
    updateProtoPxScale(size.height, camera)

    worldRef.portalAperture = 1
    worldRef.portalApertureWorldRadius = 9999
    worldRef.portalCrossingProgress = 1
    worldRef.cameraOverride = null
    worldRef.shipPosition.copy(camera.position)

    if (!paused) {
      worldRef.time += delta
    }

    if (replayStateRef.current.active) {
      replayStateRef.current.progress = Math.min(1, replayStateRef.current.progress + delta * 0.42)
      const val = replayStateRef.current.progress
      for (const id of Object.keys(worldRef.nodeAwakening)) {
        worldRef.nodeAwakening[id] = val
      }
      if (val >= 1) {
        replayStateRef.current.active = false
      }
    } else {
      for (const id of Object.keys(worldRef.nodeAwakening)) {
        worldRef.nodeAwakening[id] = awakening
      }
    }

    if (!fogEnabled) {
      paintRuntimeRef.fogDensity = 0.0
    }
  })

  return null
}

function OrbitCameraRig({ cameraGoal, onUserOrbitStart }) {
  const { camera } = useThree()
  const controlsRef = useRef()
  const activeGoalRef = useRef(null)

  useEffect(() => {
    if (!cameraGoal) return
    activeGoalRef.current = {
      pos: new THREE.Vector3(...cameraGoal.cameraPos),
      target: new THREE.Vector3(...cameraGoal.target),
    }
  }, [cameraGoal])

  // Snap on first mount so initial overview is immediate without swooping from [0,0,0]
  const initializedRef = useRef(false)
  useEffect(() => {
    if (initializedRef.current || !cameraGoal || !controlsRef.current) return
    initializedRef.current = true
    camera.position.set(...cameraGoal.cameraPos)
    controlsRef.current.target.set(...cameraGoal.target)
    controlsRef.current.update()
    activeGoalRef.current = null
  }, [camera, cameraGoal])

  useFrame((_, rawDelta) => {
    const goal = activeGoalRef.current
    const controls = controlsRef.current
    if (!goal || !controls) return
    const dt = Math.min(rawDelta, 0.05)
    const alpha = 1 - Math.exp(-dt * 6.5)

    _goalPos.copy(goal.pos)
    _goalTarget.copy(goal.target)

    camera.position.lerp(_goalPos, alpha)
    controls.target.lerp(_goalTarget, alpha)
    controls.update()

    if (
      camera.position.distanceTo(_goalPos) < 0.08 &&
      controls.target.distanceTo(_goalTarget) < 0.08
    ) {
      camera.position.copy(_goalPos)
      controls.target.copy(_goalTarget)
      controls.update()
      activeGoalRef.current = null
    }
  })

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.075}
      rotateSpeed={0.75}
      panSpeed={0.9}
      zoomSpeed={1.05}
      minDistance={7}
      maxDistance={780}
      onStart={() => {
        activeGoalRef.current = null
        if (onUserOrbitStart) onUserOrbitStart()
      }}
    />
  )
}

const _labelWorld = new THREE.Vector3()

function SanctuaryFloorLabel({ node, onSelect }) {
  const spriteRef = useRef()
  const { texture, material, aspect } = useMemo(() => {
    const built = createGalleryLabelCanvasTexture({
      text: node.title,
      badge: `0${node.rowIndex + 1}`,
      accentHex: node.accentColor,
      secondaryHex: node.secondaryColor,
      active: true,
      mono: false,
    })
    const mat = createGalleryLabelPassMaterial(built.texture, {
      opacity: 0.96,
      depthTest: true,
    })
    return { texture: built.texture, material: mat, aspect: built.aspect }
  }, [node.title, node.rowIndex, node.accentColor, node.secondaryColor])

  useEffect(() => {
    return () => {
      texture.dispose()
      material.dispose()
    }
  }, [texture, material])

  useFrame((state) => {
    const sprite = spriteRef.current
    if (!sprite) return
    sprite.getWorldPosition(_labelWorld)
    const dist = state.camera.position.distanceTo(_labelWorld)
    const width = THREE.MathUtils.clamp(dist * 0.115, 13, 44)
    sprite.scale.set(width, width / aspect, 1)
  })

  return (
    <sprite
      ref={spriteRef}
      position={[0, 15.5, 0]}
      scale={[16, 16 / aspect, 1]}
      material={material}
      renderOrder={30}
      onClick={(e) => {
        e.stopPropagation()
        onSelect(node.id)
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={(e) => {
        e.stopPropagation()
        document.body.style.cursor = 'auto'
      }}
    />
  )
}

function RowReferenceFloor({ spacing, count }) {
  const totalWidth = Math.max(260, count * spacing + 140)
  const depth = 160
  const floorY = ROW_Y - 12.5

  const { gridGeo, axisGeo, gridMat, axisMat } = useMemo(() => {
    const step = 10
    const halfW = Math.ceil(totalWidth / 2 / step) * step
    const halfD = Math.ceil(depth / 2 / step) * step

    const gridPts = []
    for (let x = -halfW; x <= halfW; x += step) {
      gridPts.push(x, 0, -halfD, x, 0, halfD)
    }
    for (let z = -halfD; z <= halfD; z += step) {
      gridPts.push(-halfW, 0, z, halfW, 0, z)
    }
    const gGeo = new THREE.BufferGeometry()
    gGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridPts, 3))

    const aGeo = new THREE.BufferGeometry()
    aGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-halfW, 0.04, 0, halfW, 0.04, 0], 3)
    )

    const gMat = new THREE.LineBasicMaterial({
      color: '#4a556e',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    })
    gMat.userData.mrtMode = 'pass'

    const aMat = new THREE.LineBasicMaterial({
      color: '#ffb067',
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    })
    aMat.userData.mrtMode = 'pass'

    return { gridGeo: gGeo, axisGeo: aGeo, gridMat: gMat, axisMat: aMat }
  }, [totalWidth, depth])

  useEffect(() => {
    return () => {
      gridGeo.dispose()
      axisGeo.dispose()
      gridMat.dispose()
      axisMat.dispose()
    }
  }, [gridGeo, axisGeo, gridMat, axisMat])

  return (
    <group position={[0, floorY, ROW_Z]} name="sanctuary-debug-grid">
      <lineSegments geometry={gridGeo} material={gridMat} />
      <lineSegments geometry={axisGeo} material={axisMat} />
    </group>
  )
}

function SanctuaryPedestalMarker({ node }) {
  const { ringGeo, ringMat } = useMemo(() => {
    const r = Math.max(8, (node.radius || 7) * 1.45)
    const pts = []
    const segs = 48
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2
      const a1 = ((i + 1) / segs) * Math.PI * 2
      pts.push(Math.cos(a0) * r, 0, Math.sin(a0) * r)
      pts.push(Math.cos(a1) * r, 0, Math.sin(a1) * r)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    const mat = new THREE.LineBasicMaterial({
      color: node.accentColor,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    })
    mat.userData.mrtMode = 'pass'
    return { ringGeo: geo, ringMat: mat }
  }, [node.radius, node.accentColor])

  useEffect(() => {
    return () => {
      ringGeo.dispose()
      ringMat.dispose()
    }
  }, [ringGeo, ringMat])

  return <lineSegments position={[0, -12.42, 0]} geometry={ringGeo} material={ringMat} />
}

export function SanctuaryDebugScene({
  rowNodes,
  spacing,
  selectedId = 'all',
  cameraGoal,
  paletteLockId,
  paused,
  awakening,
  replayStateRef,
  fogEnabled,
  showGrid,
  showLabels,
  showCushions,
  showProjectGraphs,
  showWaveSea,
  ayaCaseId,
  valenRouteId,
  dataHelperModeId,
  useBlenderVersion = true,
  perSanctuaryStyle = true,
  onSelectSanctuary,
}) {
  const pythonRowNode = useMemo(
    () => rowNodes.find((n) => n.id === 'python-ai') || null,
    [rowNodes]
  )

  const rowAnchors = useMemo(
    () => rowNodes.map((n) => ({ id: n.id, position: n.position })),
    [rowNodes]
  )

  return (
    <>
      <DebugRuntimeDriver
        paused={paused}
        awakening={awakening}
        fogEnabled={fogEnabled}
        replayStateRef={replayStateRef}
      />

      <OrbitCameraRig cameraGoal={cameraGoal} />

      <AtmosphereController
        sanctuaryAnchors={rowAnchors}
        focusedSanctuaryId={paletteLockId}
        portalStateRef={worldRef}
      />

      {showGrid && <RowReferenceFloor spacing={spacing} count={rowNodes.length} />}

      <group name="sanctuary-debug-row">
        {rowNodes.map((node) => {
          const counterYaw = -getSanctuaryDioramaYaw(node.id)

          return (
            <group key={node.id} position={node.position} name={`debug-slot-${node.id}`}>
              <pointLight
                position={[4, 10, 8]}
                color={node.accentColor}
                intensity={useBlenderVersion ? 2.2 : 14}
                distance={58}
                decay={1.58}
              />
              <pointLight
                position={[-8, 6, -6]}
                color="#c8d2e2"
                intensity={useBlenderVersion ? 0.9 : 6.5}
                distance={48}
                decay={1.65}
              />

              {showGrid && <SanctuaryPedestalMarker node={node} />}
              {showLabels && <SanctuaryFloorLabel node={node} onSelect={onSelectSanctuary} />}
              {showCushions && (
                <SanctuarySilhouetteCushion node={node} dioramaYaw={0} stateRef={worldRef} />
              )}

              {node.id === 'origins' &&
                (useBlenderVersion ? (
                  <BlenderOriginsSanctuary node={node} perSanctuaryStyle={perSanctuaryStyle} />
                ) : (
                  <OriginsSanctuary node={node} stateRef={worldRef} />
                ))}

              {node.id === 'tech' &&
                (useBlenderVersion ? (
                  <BlenderTechJourneySanctuary node={node} perSanctuaryStyle={perSanctuaryStyle} />
                ) : (
                  <TechJourneySanctuary node={node} dioramaYaw={0} stateRef={worldRef} />
                ))}

              {node.id === 'python-ai' &&
                (useBlenderVersion ? (
                  <BlenderPythonAiSanctuary node={node} perSanctuaryStyle={perSanctuaryStyle} />
                ) : (
                  <PythonAiSanctuary node={node} dioramaYaw={0} />
                ))}

              {node.id === 'aya' &&
                (useBlenderVersion ? (
                  <BlenderAyaSanctuary
                    node={node}
                    caseId={ayaCaseId}
                    perSanctuaryStyle={perSanctuaryStyle}
                  />
                ) : (
                  <group rotation={[0, counterYaw, 0]}>
                    <AyaSanctuaryBase node={node} />
                  </group>
                ))}

              {node.id === 'datahelper' && (
                <>
                  {useBlenderVersion ? (
                    <BlenderDataHelperBase perSanctuaryStyle={perSanctuaryStyle} />
                  ) : (
                    <group rotation={[0, counterYaw, 0]}>
                      <DataHelperSanctuaryBase node={node} />
                    </group>
                  )}
                  {showProjectGraphs && (
                    <DebugDataHelperGraph
                      modeId={dataHelperModeId}
                      showWaveSea={showWaveSea}
                      showNodeLabels={showLabels}
                      useBlenderVersion={useBlenderVersion}
                      perSanctuaryStyle={perSanctuaryStyle}
                    />
                  )}
                </>
              )}

              {node.id === 'valenhack' && (
                <>
                  {useBlenderVersion ? (
                    <BlenderValenHackBase perSanctuaryStyle={perSanctuaryStyle} />
                  ) : (
                    <group rotation={[0, counterYaw, 0]}>
                      <ValenHackSanctuaryBase node={node} />
                    </group>
                  )}
                  {showProjectGraphs && (
                    <DebugValenHackGraph
                      routeId={valenRouteId}
                      showWaveSea={showWaveSea}
                      showNodeLabels={showLabels}
                      useBlenderVersion={useBlenderVersion}
                      perSanctuaryStyle={perSanctuaryStyle}
                    />
                  )}
                </>
              )}

              {node.id === 'data-science' &&
                (useBlenderVersion ? (
                  <BlenderDataScienceSanctuary
                    node={node}
                    perSanctuaryStyle={perSanctuaryStyle}
                    isFocused={selectedId === 'data-science' || paletteLockId === 'data-science'}
                    fogEnabled={fogEnabled}
                  />
                ) : (
                  <DataScienceSanctuary node={node} dioramaYaw={0} />
                ))}
            </group>
          )
        })}
      </group>

      {/* Baseline PaintedCompanionRobot only mounts when viewing Original Baseline */}
      {!useBlenderVersion && pythonRowNode && <PaintedCompanionRobot node={pythonRowNode} />}

      {useBlenderVersion ? (
        <ProtoCanvasComposer
          key="proto-composer"
          sanctuaryAnchors={rowAnchors}
          focusedSanctuaryId={paletteLockId}
          portalStateRef={worldRef}
        />
      ) : (
        <PaintedCanvasComposer
          key="baseline-composer"
          sanctuaryAnchors={rowAnchors}
          focusedSanctuaryId={paletteLockId}
          portalStateRef={worldRef}
        />
      )}

      <DebugShaderPrecompiler useBlenderVersion={useBlenderVersion} />
    </>
  )
}
