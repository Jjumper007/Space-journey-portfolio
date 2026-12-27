import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { NODES } from '../../data/portfolioData.js'
import { worldRef } from '../../state/gameState.js'
import {
  resolveSanctuaryStyleId,
  usePaintStyle,
} from '../paintStyleStore.js'
import {
  getSanctuaryDioramaYaw,
  isSealedBehindEntryPortal,
} from '../sanctuaryFanMath.js'
import {
  createStrokeCloudMaterial,
  syncStrokeMaterialUniforms,
} from '../strokeCloud.js'
import {
  buildGeometryFromBinaryLayer,
  useSanctuaryBinary,
} from '../sanctuaryBinaryLoader.js'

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

/**
 * Blender-sculpted, surface-conforming v2 Stroke Cloud sanctuary base for ValenHack
 * (Mediterranean Floating Civic Citadel & Turia Agora) and DataHelper (Knowledge-Graph
 * & SQL Observatory Base). Aligns 1:1 with the 20-node interactive 3D graphs via dioramaYaw.
 */
function ProjectSanctuaryBase({ node }) {
  const paintStyle = usePaintStyle()
  const binary = useSanctuaryBinary(node.id)
  const groupRef = useRef()
  const awakenRef = useRef(worldRef.nodeAwakening[node.id] || 0)
  const awakenAgeRef = useRef(worldRef.nodeAwakening[node.id] >= 0.95 ? 8.0 : 0.0)

  const dioramaYaw = useMemo(() => getSanctuaryDioramaYaw(node.id), [node.id])

  const assets = useMemo(() => {
    if (!binary) return null
    const layers = binary.layers || {}
    const initAwaken = worldRef.nodeAwakening[node.id] || 0
    return {
      opaqueGeo: buildGeometryFromBinaryLayer(layers.opaque),
      translucentGeo: buildGeometryFromBinaryLayer(layers.translucent),
      additiveGeo: buildGeometryFromBinaryLayer(layers.additive),
      opaqueMat: createStrokeCloudMaterial({
        mode: 'opaque',
        awaken: initAwaken,
        opacity: 1.0,
      }),
      translucentMat: createStrokeCloudMaterial({
        mode: 'translucent',
        awaken: initAwaken,
        opacity: 0.86,
      }),
      additiveMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: initAwaken,
        opacity: 0.92,
        depthWrite: false,
      }),
    }
  }, [binary, node.id])

  useEffect(() => {
    if (!assets) return undefined
    return () => {
      assets.opaqueGeo.dispose()
      assets.translucentGeo.dispose()
      assets.additiveGeo.dispose()
      assets.opaqueMat.dispose()
      assets.translucentMat.dispose()
      assets.additiveMat.dispose()
    }
  }, [assets])

  useFrame((state, rawDelta) => {
    if (!assets) return
    const delta = Math.min(rawDelta, 0.05)
    const targetAwaken = worldRef.nodeAwakening[node.id] || 0
    if (worldRef.cameraOverride) {
      awakenRef.current = targetAwaken
      awakenAgeRef.current = targetAwaken >= 0.5 ? 8.0 : 0.0
    } else {
      awakenRef.current += (targetAwaken - awakenRef.current) * Math.min(1, delta * 4.2)
      if (awakenRef.current > 0.02) {
        awakenAgeRef.current = Math.min(20, awakenAgeRef.current + delta)
      } else {
        awakenAgeRef.current = 0
      }
    }

    const sealed = isSealedBehindEntryPortal(
      state.camera.position.z,
      getEffectivePortalApertureRadius()
    )
    if (groupRef.current) {
      groupRef.current.visible = !sealed
      if (sealed) return
    }

    const syncOpts = {
      styleId: resolveSanctuaryStyleId(node.id, paintStyle),
      inkContours: paintStyle.inkContours,
    }
    const ov = { awaken: awakenRef.current, awakenAge: awakenAgeRef.current }

    syncStrokeMaterialUniforms(assets.opaqueMat, { ...ov, opacity: 1.0 }, syncOpts)
    syncStrokeMaterialUniforms(assets.translucentMat, { ...ov, opacity: 0.86 }, syncOpts)
    syncStrokeMaterialUniforms(
      assets.additiveMat,
      { ...ov, opacity: 0.35 + awakenRef.current * 0.57 },
      syncOpts
    )
  })

  if (!assets) return null

  return (
    <group
      ref={groupRef}
      rotation={[0, dioramaYaw, 0]}
      name={`${node.id}-painted-sanctuary-base`}
    >
      <mesh geometry={assets.opaqueGeo} material={assets.opaqueMat} frustumCulled={false} />
      <mesh
        geometry={assets.translucentGeo}
        material={assets.translucentMat}
        frustumCulled={false}
        renderOrder={4}
      />
      <mesh
        geometry={assets.additiveGeo}
        material={assets.additiveMat}
        frustumCulled={false}
        renderOrder={5}
      />
    </group>
  )
}

export function ValenHackSanctuaryBase({ node }) {
  if (!node) return null
  return <ProjectSanctuaryBase node={node} />
}

export function DataHelperSanctuaryBase({ node }) {
  if (!node) return null
  return <ProjectSanctuaryBase node={node} />
}

export function PaintedProjectSanctuaries() {
  const valenNode = useMemo(() => NODES.find((n) => n.id === 'valenhack'), [])
  const dataNode = useMemo(() => NODES.find((n) => n.id === 'datahelper'), [])

  return (
    <group name="painted-project-sanctuaries">
      {valenNode && (
        <group position={valenNode.position}>
          <ValenHackSanctuaryBase node={valenNode} />
        </group>
      )}
      {dataNode && (
        <group position={dataNode.position}>
          <DataHelperSanctuaryBase node={dataNode} />
        </group>
      )}
    </group>
  )
}
