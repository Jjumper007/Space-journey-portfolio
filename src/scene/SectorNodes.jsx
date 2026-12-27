import React, { useEffect, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { NODES } from '../data/portfolioData.js'
import { gameActions, useGameState, worldRef } from '../state/gameState.js'
import { soundEngine } from '../audio/soundEngine.js'
import {
  getSanctuaryDioramaYaw,
  isSealedBehindEntryPortal,
} from '../paint/sanctuaryFanMath.js'
import { AtmosphereController } from '../paint/atmosphereController.jsx'
import { SanctuarySilhouetteCushion } from '../paint/SanctuarySilhouetteCushion.jsx'
import { OriginsSanctuary } from '../paint/worlds/OriginsSanctuary.jsx'
import { TechJourneySanctuary } from '../paint/worlds/TechJourneySanctuary.jsx'
import { DisciplineSanctuariesSlot } from './DisciplineSanctuariesSlot.jsx'
import { ProjectSanctuaryBasesSlot } from './ProjectSanctuaryBasesSlot.jsx'

const _tmpVec = new THREE.Vector3()

function computePulseBoost(nodePos, radius) {
  if (!worldRef.pulseActive || worldRef.pulseStrength <= 0.01) return 0
  const dx = worldRef.pulseOrigin.x - nodePos[0]
  const dy = worldRef.pulseOrigin.y - nodePos[1]
  const dz = worldRef.pulseOrigin.z - nodePos[2]
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz)
  const delta = Math.abs(dist - worldRef.pulseRadius)
  const band = radius * 1.55 + 6.5
  if (delta > band) return 0
  const norm = 1.0 - delta / band
  return norm * norm * worldRef.pulseStrength
}

function stepAwakening(current, nodeId, delta) {
  const target = worldRef.nodeAwakening[nodeId] || 0
  if (worldRef.cameraOverride) return target
  const rate = Math.min(1, delta * 4.2)
  return current + (target - current) * rate
}

function getEffectivePortalApertureRadius() {
  if (worldRef.cameraOverride) {
    const ap = worldRef.portalAperture || 0
    if (ap <= 0.01) return 0
    if (ap >= 0.99) return 9999
    return (
      worldRef.portalApertureWorldRadius ||
      THREE.MathUtils.lerp(0.5, 12.2, Math.min(1, ap / 0.38))
    )
  }
  const ap = worldRef.portalAperture || 0
  if (ap >= 0.99) return 9999
  if (ap <= 0.002 && (worldRef.portalApertureWorldRadius || 0) <= 0.05) return 0
  return worldRef.portalApertureWorldRadius || 0
}

// ============================================================================
// SECTOR SHELL: Sanctuary Picking Volume, Transitional Lights & Portal Sealing
// ============================================================================
function SectorShell({ node, children }) {
  const [hovered, setHovered] = useState(false)
  const contentRef = useRef()
  const nonLightTargetsRef = useRef(null)
  const lastContentVisRef = useRef(true)
  const keyLightRef = useRef()
  const fillLightRef = useRef()
  const awakenRef = useRef(worldRef.nodeAwakening[node.id] || 0)

  // All 6 Sanctuaries are pure Blender-baked Stroke Cloud worlds with native portalClip + sealed culling.
  const isNativePaintedWorld = true

  useEffect(() => {
    const root = contentRef.current
    if (!root || node.kind !== 'sector' || isNativePaintedWorld) return
    const lightAncestors = new Set([root])
    root.traverse((obj) => {
      if (obj.isLight) {
        let p = obj.parent
        while (p && p !== root) {
          lightAncestors.add(p)
          p = p.parent
        }
      }
    })
    const targets = []
    for (const anc of lightAncestors) {
      for (let i = 0; i < anc.children.length; i++) {
        const ch = anc.children[i]
        if (!ch.isLight && !lightAncestors.has(ch)) {
          targets.push(ch)
        }
      }
    }
    nonLightTargetsRef.current = targets
    lastContentVisRef.current = null
  }, [node.kind, isNativePaintedWorld])

  useEffect(() => {
    return () => {
      document.body.style.cursor = 'auto'
    }
  }, [])

  const handleClick = (e) => {
    e.stopPropagation()
    if ((e?.delta ?? 0) > 6 || worldRef.lastPointerDragMoved) return
    worldRef.freeFlightDismissedNodeId = null
    worldRef.freeFlightDwellTime = 0
    worldRef.freeFlightDwellNodeId = null
    _tmpVec.set(node.position[0], node.position[1], node.position[2])
    const dist = worldRef.shipPosition.distanceTo(_tmpVec)
    if (dist <= node.interactRadius * 1.25) {
      gameActions.focusNode(node.id, 0)
      soundEngine.dock()
    } else {
      gameActions.engageAutopilot(node.id)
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

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05)
    awakenRef.current = stepAwakening(awakenRef.current, node.id, delta)
    const a = awakenRef.current
    const pulse = computePulseBoost(node.position, node.radius)
    const glow = Math.min(1.4, a + pulse * 0.72)

    const isOrigins = node.id === 'origins'
    const apertureRadius = getEffectivePortalApertureRadius()
    const sealed = isSealedBehindEntryPortal(state.camera.position.z, apertureRadius)
    const downstreamSealedBehindPortal =
      !isOrigins && state.camera.position.z > 0.25 && apertureRadius < 600

    // Transitional legacy sector slots stay sealed behind Entry Portal until crossing
    if (nonLightTargetsRef.current && node.kind === 'sector' && !isNativePaintedWorld) {
      const showContent = !downstreamSealedBehindPortal
      if (lastContentVisRef.current !== showContent) {
        lastContentVisRef.current = showContent
        const targets = nonLightTargetsRef.current
        for (let i = 0; i < targets.length; i++) {
          targets[i].visible = showContent
        }
      }
    }

    const lightsMuted = isNativePaintedWorld ? sealed : downstreamSealedBehindPortal
    if (keyLightRef.current) {
      if (lightsMuted) {
        keyLightRef.current.intensity = 0
      } else {
        const mult = node.kind === 'project' ? 10.0 : isNativePaintedWorld ? 12.0 : 18.0
        keyLightRef.current.intensity = (isOrigins ? 6.5 : 3.2) + glow * mult + (hovered ? 4.0 : 0)
      }
    }
    if (fillLightRef.current) {
      fillLightRef.current.intensity = lightsMuted ? 0 : 2.2 + glow * 5.5
    }
  })

  return (
    <group position={node.position}>
      {/* Primary biome light illuminating transitional meshes (Glider, Companion Robot, legacy slots) */}
      <pointLight
        ref={keyLightRef}
        position={[4, 10, 6]}
        color={node.accentColor}
        intensity={4.5}
        distance={node.kind === 'project' ? 56 : 54}
        decay={1.58}
      />

      {/* Soft bone-slate ambient relief light */}
      <pointLight
        ref={fillLightRef}
        position={[-8, 6, -6]}
        color="#c8d2e2"
        intensity={3.0}
        distance={48}
        decay={1.65}
      />

      {/* Click/Hover interaction volume */}
      <mesh
        onClick={handleClick}
        onPointerOver={handleOver}
        onPointerOut={handleOut}
        visible={false}
      >
        <sphereGeometry args={[node.radius * 1.52, 16, 16]} />
        <meshBasicMaterial />
      </mesh>

      {/* 3D atmospheric silhouette cushion strictly behind the Sanctuary (non-raycastable) */}
      <SanctuarySilhouetteCushion node={node} stateRef={worldRef} />

      <group ref={contentRef}>{children}</group>
    </group>
  )
}

// ============================================================================
// MAIN EXPORT: Painted Sanctuaries & Atmospheric Palette Controller
// ============================================================================
export function SectorNodes() {
  const { focusedNodeId } = useGameState()

  return (
    <group name="sector-nodes">
      {/* Ticket 04: Smooth per-frame Sanctuary Palette lighting, fog pigment, sky & canvas ground controller */}
      <AtmosphereController
        sanctuaryAnchors={NODES}
        focusedSanctuaryId={focusedNodeId}
        portalStateRef={worldRef}
      />

      {NODES.map((node) => {
        let content = null
        if (node.id === 'origins') {
          content = <OriginsSanctuary node={node} stateRef={worldRef} />
        } else if (node.id === 'tech') {
          content = (
            <TechJourneySanctuary
              node={node}
              dioramaYaw={getSanctuaryDioramaYaw(node.id)}
              stateRef={worldRef}
            />
          )
        } else if (node.id === 'python-ai' || node.id === 'data-science') {
          content = <DisciplineSanctuariesSlot node={node} />
        } else if (node.kind === 'project') {
          content = <ProjectSanctuaryBasesSlot node={node} />
        }

        return (
          <SectorShell key={node.id} node={node}>
            {content}
          </SectorShell>
        )
      })}
    </group>
  )
}
