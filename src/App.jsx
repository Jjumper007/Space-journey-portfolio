import React, { Suspense, memo, useCallback, useEffect, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { CAMERA_FAR_CLIP, ENTRY_PORTAL, PALETTE } from './data/portfolioData.js'
import {
  gameActions,
  getGameState,
  updatePortalAndPhaseMetrics,
  useGameState,
  worldRef,
} from './state/gameState.js'
import { SCROLL_SPACER_VH } from './state/scrollTimelineMath.js'
import { patchSceneMaterialsForMRT } from './paint/mrtMaterialPatch.js'
import { getPaintStyleState, paintRuntimeRef, paintStyleActions } from './paint/paintStyleStore.js'
import { preloadAllSanctuaries } from './paint/sanctuaryBinaryLoader.js'

import { SpaceBackdrop } from './scene/SpaceBackdrop.jsx'
import { CoreLaserCross } from './scene/CoreLaserCross.jsx'
import { AsteroidField } from './scene/AsteroidField.jsx'
import { PostFX } from './scene/PostFX.jsx'
import { PlayerShip } from './scene/PlayerShip.jsx'
import { FlightController } from './scene/FlightController.jsx'
import { SectorNodes } from './scene/SectorNodes.jsx'
import { SpatialGraphs3D } from './scene/SpatialGraphs3D.jsx'
import { CompanionDrone } from './scene/CompanionDrone.jsx'

import { IntroScreen } from './ui/IntroScreen.jsx'
import { AudioToggle } from './ui/AudioToggle.jsx'
import { ChapterRail } from './ui/ChapterRail.jsx'
import { SanctuaryPage } from './ui/SanctuaryPage.jsx'
import { attachGlobalShortcuts } from './ui/globalShortcuts.js'

function ShaderPrecompiler() {
  const { gl, scene, camera } = useThree()
  useEffect(() => {
    const hiddenObjects = []
    const uploadedTextures = new Set()

    // Ensure every transitional or typography material outputs layout(location = 1) gAux before compile
    patchSceneMaterialsForMRT(scene)

    scene.traverse((obj) => {
      if (!obj.visible) {
        hiddenObjects.push(obj)
        obj.visible = true
      }
      const mats = Array.isArray(obj.material)
        ? obj.material
        : obj.material
          ? [obj.material]
          : []
      for (let i = 0; i < mats.length; i++) {
        const mat = mats[i]
        for (const val of Object.values(mat)) {
          if (val && val.isTexture && !uploadedTextures.has(val)) {
            uploadedTextures.add(val)
            if (typeof gl.initTexture === 'function') gl.initTexture(val)
          }
        }
        if (mat.uniforms) {
          for (const u of Object.values(mat.uniforms)) {
            const v = u && u.value
            if (v && v.isTexture && !uploadedTextures.has(v)) {
              uploadedTextures.add(v)
              if (typeof gl.initTexture === 'function') gl.initTexture(v)
            }
          }
        }
      }
    })

    scene.updateMatrixWorld(true)

    // Precompile inside a 2-attachment HalfFloat WebGL2 MRT framebuffer matching PaintedCanvasComposer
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

    for (let i = 0; i < hiddenObjects.length; i++) {
      hiddenObjects[i].visible = false
    }
  }, [gl, scene, camera])
  return null
}

function CameraRigEnforcement() {
  const { camera, scene } = useThree()
  useEffect(() => {
    window.__IGNITION_SCENE__ = { camera, scene }
  }, [camera, scene])
  useFrame((_, delta) => {
    worldRef.time += delta
    updatePortalAndPhaseMetrics(delta, camera.position.z)
    if (worldRef.cameraOverride) {
      camera.position.copy(worldRef.cameraOverride.position)
      camera.lookAt(worldRef.cameraOverride.target)
      if (camera.fov !== worldRef.cameraOverride.fov) {
        camera.fov = worldRef.cameraOverride.fov
        camera.updateProjectionMatrix()
      }
    }
  })
  return null
}

const SceneCanvas = memo(function SceneCanvas() {
  return (
    <Canvas
      dpr={[1, 2]}
      gl={{
        antialias: false,
        powerPreference: 'high-performance',
        toneMapping: THREE.NoToneMapping,
      }}
      style={{ touchAction: 'pan-y' }}
      camera={{ position: ENTRY_PORTAL.introCameraPos, fov: 48, near: 0.2, far: CAMERA_FAR_CLIP }}
    >
      <color attach="background" args={[PALETTE.voidBg]} />
      <fogExp2 attach="fog" args={[PALETTE.voidFog, 0.0016]} />

      <Suspense fallback={null}>
        <SpaceBackdrop />
        <CoreLaserCross />
        <AsteroidField />
        <SectorNodes />
        <SpatialGraphs3D />
        <CompanionDrone />
        <PlayerShip />
        <FlightController />
        <CameraRigEnforcement />
        <PostFX />
        <ShaderPrecompiler />
      </Suspense>
    </Canvas>
  )
})

export default function App() {
  const state = useGameState()
  const [introMounted, setIntroMounted] = useState(() => !state.started)

  const handleIntroExitComplete = useCallback(() => {
    setIntroMounted(false)
  }, [])

  useEffect(() => {
    preloadAllSanctuaries()
    window.__IGNITION_SET_SHOT__ = (shotId) => gameActions.applyShotPreset(shotId)
    window.__IGNITION_STATE__ = () => ({ ui: getGameState(), world: worldRef, paint: getPaintStyleState() })
    window.__IGNITION_ACTIONS__ = gameActions
    window.__IGNITION_PAINT__ = { paintStyleActions, getPaintStyleState, paintRuntimeRef }
    const params = new URLSearchParams(window.location.search)
    const shot = params.get('shot')
    if (shot) {
      gameActions.applyShotPreset(shot.toUpperCase())
    }
    const style = params.get('style')
    if (style) {
      paintStyleActions.setPaintStyle(style.toLowerCase())
    }
  }, [])

  useEffect(() => {
    if (!state.started) {
      setIntroMounted(true)
    } else if (state.activeShot) {
      setIntroMounted(false)
    }
  }, [state.started, state.activeShot])

  useEffect(() => {
    const locked = !state.started || Boolean(state.activeShot)
    document.documentElement.classList.toggle('is-scroll-locked', locked)
    document.body.classList.toggle('is-scroll-locked', locked)
    return () => {
      document.documentElement.classList.remove('is-scroll-locked')
      document.body.classList.remove('is-scroll-locked')
    }
  }, [state.started, state.activeShot])

  useEffect(() => {
    const readDomScroll = () => {
      const st = getGameState()
      if (!st.started || st.activeShot || worldRef.cameraOverride) return
      const spacer = document.getElementById('scroll')
      const scrollHeight = spacer ? spacer.offsetHeight : document.documentElement.scrollHeight
      const maxScroll = Math.max(1, scrollHeight - window.innerHeight)
      const normalized = Math.max(0, Math.min(1, window.scrollY / maxScroll))
      gameActions.setScrollTargetFromDom(normalized)
    }
    window.addEventListener('scroll', readDomScroll, { passive: true })
    window.addEventListener('resize', readDomScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', readDomScroll)
      window.removeEventListener('resize', readDomScroll)
    }
  }, [])

  useEffect(() => {
    if (!state.started) return
    return attachGlobalShortcuts(window)
  }, [state.started])

  return (
    <div className="ignition-root">
      <div
        id="scroll"
        className="scroll-spacer"
        aria-hidden="true"
        style={{ height: `${SCROLL_SPACER_VH}vh` }}
      />
      <div className="viewport-stage">
        <SceneCanvas />
      </div>

      {introMounted && !state.activeShot && (
        <IntroScreen isExiting={state.started} onExitComplete={handleIntroExitComplete} />
      )}
      {state.started && !state.uiHidden && <AudioToggle />}
      {state.started && !state.uiHidden && !state.activeShot && <ChapterRail />}
      {state.started && !state.uiHidden && state.focusedNodeId && <SanctuaryPage />}
    </div>
  )
}
