import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { worldRef } from '../../src/state/gameState.js'
import { SANCTUARY_PALETTES, usePaintStyle } from '../../src/paint/paintStyleStore.js'
import {
  createStrokeCloudMaterial,
  syncStrokeMaterialUniforms,
} from '../../src/paint/strokeCloud.js'
import {
  DATA_CARD_SPECS,
  VALEN_CARD_SPECS,
  buildDataHelperGraphModel,
  buildDataHelperGraphStrokes,
  buildDynamicPulsesStrokeGeometry,
  buildPaintedCardStrokes,
  buildValenHackGraphModel,
  buildValenHackGraphStrokes,
  buildWaveTopographyStrokes,
  createCardFacePassMaterial,
  createGalleryLabelPassMaterial,
} from '../../src/paint/worlds/projectGraphsStrokes.js'
import {
  createGalleryLabelCanvasTexture,
  createPainterlyCardCanvasTexture,
} from '../../src/paint/worlds/PaintedSpatialGraphs3D.jsx'
import {
  createProtoStrokeCloudMaterial,
  upgradeStrokeGeometryToProto,
} from './paint/protoStrokeCloud.js'
import { syncSanctuaryMaterial } from './sanctuaries/strokeJsonRuntime.js'
import { RECOMMENDED_SANCTUARY_STYLES } from './sanctuaries/BlenderSanctuaries.jsx'

const _pt = new THREE.Vector3()
const _pt2 = new THREE.Vector3()
const _dir = new THREE.Vector3()

function resolveGraphStyleId(sanctuaryId, perSanctuaryStyle, globalStyleId) {
  if (perSanctuaryStyle && RECOMMENDED_SANCTUARY_STYLES[sanctuaryId]) {
    return RECOMMENDED_SANCTUARY_STYLES[sanctuaryId]
  }
  return globalStyleId || 'impasto'
}

function makeGraphStrokeMaterial(useProto, options) {
  return useProto
    ? createProtoStrokeCloudMaterial(options)
    : createStrokeCloudMaterial(options)
}

function syncGraphStrokeMaterial(mat, useProto, overrides, syncOpts) {
  if (useProto) {
    syncSanctuaryMaterial(mat, overrides, syncOpts)
  } else {
    syncStrokeMaterialUniforms(mat, overrides)
  }
}

function maybeUpgradeGeo(geo, useProto) {
  return useProto ? upgradeStrokeGeometryToProto(geo) : geo
}

function DebugStudyCard({
  spec,
  phase = 0,
  seed = 9001,
  nodeId,
  useBlenderVersion = true,
  perSanctuaryStyle = true,
}) {
  const { styleId: globalStyleId, inkContours } = usePaintStyle()
  const groupRef = useRef()
  const [w, h] = spec.size || [5.4, 3.4]

  // Crisp pass-through (gAux.b = -1.0) card face typography stays identical across A/B toggle
  const faceAssets = useMemo(() => {
    const faceTex = createPainterlyCardCanvasTexture({
      title: spec.title,
      subtitle: spec.subtitle,
      kind: spec.kind,
      formatTag: spec.formatTag ?? null,
      accentHex: spec.accentHex,
      secondaryHex: spec.secondaryHex,
      sanctuaryId: spec.sanctuaryId,
    })
    return {
      faceTex,
      faceMat: createCardFacePassMaterial(faceTex, { opacity: 0.95 }),
    }
  }, [spec])

  const strokeAssets = useMemo(() => {
    const strokes = buildPaintedCardStrokes({
      width: w,
      height: h,
      sanctuaryId: spec.sanctuaryId,
      accentHex: spec.accentHex,
      secondaryHex: spec.secondaryHex,
      seed,
      portalClip: false,
    })
    return {
      opaqueGeo: maybeUpgradeGeo(strokes.opaqueGeo, useBlenderVersion),
      additiveGeo: maybeUpgradeGeo(strokes.additiveGeo, useBlenderVersion),
      opaqueMat: makeGraphStrokeMaterial(useBlenderVersion, {
        mode: 'opaque',
        awaken: 1,
        opacity: 0.96,
      }),
      additiveMat: makeGraphStrokeMaterial(useBlenderVersion, {
        mode: 'additive',
        awaken: 1,
        opacity: 0.35,
        depthWrite: false,
      }),
    }
  }, [w, h, spec, seed, useBlenderVersion])

  useEffect(() => {
    return () => {
      faceAssets.faceTex.dispose()
      faceAssets.faceMat.dispose()
    }
  }, [faceAssets])

  useEffect(() => {
    return () => {
      strokeAssets.opaqueGeo.dispose()
      strokeAssets.additiveGeo.dispose()
      strokeAssets.opaqueMat.dispose()
      strokeAssets.additiveMat.dispose()
    }
  }, [strokeAssets])

  useFrame(() => {
    const g = groupRef.current
    if (!g) return
    const t = worldRef.time
    const a = worldRef.nodeAwakening[nodeId] ?? 1
    const vis = 0.25 + a * 0.75

    g.position.set(
      spec.basePos[0] + Math.sin(t * 0.42 + phase) * 0.12,
      spec.basePos[1] + Math.cos(t * 0.56 + phase) * 0.15,
      spec.basePos[2]
    )
    g.rotation.set(
      spec.baseRot[0] + Math.sin(t * 0.35 + phase) * 0.018,
      spec.baseRot[1] + Math.cos(t * 0.3 + phase) * 0.028,
      spec.baseRot[2]
    )

    const effStyle = resolveGraphStyleId(nodeId, perSanctuaryStyle, globalStyleId)
    const syncOpts = { styleId: effStyle, inkContours }
    syncGraphStrokeMaterial(
      strokeAssets.opaqueMat,
      useBlenderVersion,
      { awaken: a, awakenAge: 10, opacity: vis },
      syncOpts
    )
    syncGraphStrokeMaterial(
      strokeAssets.additiveMat,
      useBlenderVersion,
      { awaken: a, awakenAge: 10, opacity: vis * 0.36 },
      syncOpts
    )
    faceAssets.faceMat.opacity = vis * 0.96
  })

  return (
    <group ref={groupRef} position={spec.basePos} rotation={spec.baseRot}>
      <mesh geometry={strokeAssets.additiveGeo} material={strokeAssets.additiveMat} frustumCulled={false} />
      <mesh geometry={strokeAssets.opaqueGeo} material={strokeAssets.opaqueMat} frustumCulled={false} />
      <mesh position={[0, 0, 0.055]} material={faceAssets.faceMat}>
        <planeGeometry args={[w * 0.94, h * 0.93]} />
      </mesh>
    </group>
  )
}

function DebugWaveSea({
  sanctuaryId,
  position,
  width,
  depth,
  slopeZ,
  seed,
  useBlenderVersion = true,
  perSanctuaryStyle = true,
}) {
  const { styleId: globalStyleId, inkContours } = usePaintStyle()

  const assets = useMemo(() => {
    const built = buildWaveTopographyStrokes({
      sanctuaryId,
      width,
      depth,
      slopeZ,
      seed,
      portalClip: false,
    })
    return {
      opaqueGeo: maybeUpgradeGeo(built.opaqueGeo, useBlenderVersion),
      additiveGeo: maybeUpgradeGeo(built.additiveGeo, useBlenderVersion),
      opaqueMat: makeGraphStrokeMaterial(useBlenderVersion, {
        mode: 'opaque',
        awaken: 1,
        opacity: 1.0,
      }),
      additiveMat: makeGraphStrokeMaterial(useBlenderVersion, {
        mode: 'additive',
        awaken: 1,
        opacity: 0.85,
        depthWrite: false,
      }),
    }
  }, [sanctuaryId, width, depth, slopeZ, seed, useBlenderVersion])

  useEffect(() => {
    return () => {
      assets.opaqueGeo.dispose()
      assets.additiveGeo.dispose()
      assets.opaqueMat.dispose()
      assets.additiveMat.dispose()
    }
  }, [assets])

  useFrame(() => {
    const a = worldRef.nodeAwakening[sanctuaryId] ?? 1
    const effStyle = resolveGraphStyleId(sanctuaryId, perSanctuaryStyle, globalStyleId)
    const syncOpts = { styleId: effStyle, inkContours }
    syncGraphStrokeMaterial(
      assets.opaqueMat,
      useBlenderVersion,
      { awaken: a, awakenAge: 10, opacity: 1.0 },
      syncOpts
    )
    syncGraphStrokeMaterial(
      assets.additiveMat,
      useBlenderVersion,
      { awaken: a, awakenAge: 10, opacity: 0.25 + a * 0.75 },
      syncOpts
    )
  })

  return (
    <group position={position}>
      <mesh geometry={assets.opaqueGeo} material={assets.opaqueMat} frustumCulled={false} />
      <mesh geometry={assets.additiveGeo} material={assets.additiveMat} frustumCulled={false} />
    </group>
  )
}

export function DebugValenHackGraph({
  routeId = 'tributos',
  showWaveSea = false,
  showNodeLabels = true,
  useBlenderVersion = true,
  perSanctuaryStyle = true,
}) {
  const PULSE_COUNT = 16
  const { styleId: globalStyleId, inkContours } = usePaintStyle()
  const batGuideRef = useRef()
  const labelRefs = useRef([])

  const graphModel = useMemo(() => buildValenHackGraphModel(routeId), [routeId])
  const strokes = useMemo(() => {
    const built = buildValenHackGraphStrokes(graphModel, { portalClip: false })
    if (!useBlenderVersion) return built
    upgradeStrokeGeometryToProto(built.nodesOpaqueGeo)
    upgradeStrokeGeometryToProto(built.nodesAdditiveGeo)
    upgradeStrokeGeometryToProto(built.bgEdgesGeo)
    upgradeStrokeGeometryToProto(built.tetherGeo)
    upgradeStrokeGeometryToProto(built.routeCoreGeo)
    upgradeStrokeGeometryToProto(built.routeHaloGeo)
    upgradeStrokeGeometryToProto(built.batGeo)
    return built
  }, [graphModel, useBlenderVersion])

  const materials = useMemo(
    () => ({
      nodesOpaqueMat: makeGraphStrokeMaterial(useBlenderVersion, { mode: 'opaque', awaken: 1, opacity: 1.0 }),
      nodesAdditiveMat: makeGraphStrokeMaterial(useBlenderVersion, { mode: 'additive', awaken: 1, opacity: 0.9, depthWrite: false }),
      bgEdgesMat: makeGraphStrokeMaterial(useBlenderVersion, { mode: 'additive', awaken: 1, opacity: 0.32, depthWrite: false }),
      tetherMat: makeGraphStrokeMaterial(useBlenderVersion, { mode: 'additive', awaken: 1, opacity: 0.24, depthWrite: false }),
      routeCoreMat: makeGraphStrokeMaterial(useBlenderVersion, { mode: 'opaque', awaken: 1, opacity: 1.0 }),
      routeHaloMat: makeGraphStrokeMaterial(useBlenderVersion, { mode: 'additive', awaken: 1, opacity: 0.65, depthWrite: false }),
      batMat: makeGraphStrokeMaterial(useBlenderVersion, { mode: 'opaque', awaken: 1, opacity: 1.0 }),
      pulsesMat: makeGraphStrokeMaterial(useBlenderVersion, { mode: 'additive', awaken: 1, opacity: 0.95, depthWrite: false }),
    }),
    [useBlenderVersion]
  )

  const pulsesGeo = useMemo(() => {
    const geo = buildDynamicPulsesStrokeGeometry(PULSE_COUNT, {
      colorPrimary: '#fff6eb',
      colorSecondary: '#ff7a45',
      length: 0.72,
      width: 0.16,
      portalClip: false,
    })
    return maybeUpgradeGeo(geo, useBlenderVersion)
  }, [useBlenderVersion])

  // Crisp pass-through (gAux.b = -1.0) 20-node gallery labels
  const labelAssets = useMemo(() => {
    return graphModel.nodes.map((nd) => {
      const { texture, aspect } = createGalleryLabelCanvasTexture({
        text: nd.label,
        badge: nd.hop,
        accentHex: SANCTUARY_PALETTES.valenhack.accent,
        secondaryHex: SANCTUARY_PALETTES.valenhack.secondary,
        active: nd.onRoute,
        mono: false,
      })
      const material = createGalleryLabelPassMaterial(texture, {
        opacity: nd.onRoute ? 0.96 : 0.28,
        depthTest: !nd.onRoute,
      })
      return { texture, material, aspect }
    })
  }, [graphModel])

  useEffect(() => {
    return () => {
      strokes.nodesOpaqueGeo.dispose()
      strokes.nodesAdditiveGeo.dispose()
      strokes.bgEdgesGeo.dispose()
      strokes.tetherGeo.dispose()
      strokes.routeCoreGeo.dispose()
      strokes.routeHaloGeo.dispose()
      strokes.batGeo.dispose()
    }
  }, [strokes])

  useEffect(() => {
    return () => {
      pulsesGeo.dispose()
      Object.values(materials).forEach((m) => m.dispose())
    }
  }, [pulsesGeo, materials])

  useEffect(() => {
    return () => {
      labelAssets.forEach((item) => {
        item.texture.dispose()
        item.material.dispose()
      })
    }
  }, [labelAssets])

  useFrame(() => {
    const t = worldRef.time
    const a = worldRef.nodeAwakening.valenhack ?? 1
    const effStyle = resolveGraphStyleId('valenhack', perSanctuaryStyle, globalStyleId)
    const syncOpts = { styleId: effStyle, inkContours }

    syncGraphStrokeMaterial(materials.nodesOpaqueMat, useBlenderVersion, { awaken: a, awakenAge: 10, opacity: 1.0 }, syncOpts)
    syncGraphStrokeMaterial(materials.nodesAdditiveMat, useBlenderVersion, { awaken: a, awakenAge: 10, opacity: 0.18 + a * 0.82 }, syncOpts)
    syncGraphStrokeMaterial(materials.bgEdgesMat, useBlenderVersion, { awaken: a, awakenAge: 10, opacity: 0.08 + a * 0.28 }, syncOpts)
    syncGraphStrokeMaterial(materials.tetherMat, useBlenderVersion, { awaken: a, awakenAge: 10, opacity: 0.06 + a * 0.2 }, syncOpts)
    syncGraphStrokeMaterial(materials.routeCoreMat, useBlenderVersion, { awaken: a, awakenAge: 10, opacity: 0.2 + a * 0.8 }, syncOpts)
    syncGraphStrokeMaterial(
      materials.routeHaloMat,
      useBlenderVersion,
      { awaken: a, awakenAge: 10, opacity: a * (0.48 + 0.08 * Math.sin(t * 3.0)) },
      syncOpts
    )
    syncGraphStrokeMaterial(materials.batMat, useBlenderVersion, { awaken: a, awakenAge: 10, opacity: Math.max(0.25, a) }, syncOpts)
    syncGraphStrokeMaterial(materials.pulsesMat, useBlenderVersion, { awaken: a, awakenAge: 10, opacity: a }, syncOpts)

    for (let i = 0; i < graphModel.nodes.length; i++) {
      const nd = graphModel.nodes[i]
      const label = labelRefs.current[i]
      const asset = labelAssets[i]
      if (!label || !asset) continue
      const yOff = nd.onRoute
        ? nd.hop % 2 === 1
          ? nd.radius + 0.96
          : -(nd.radius + 1.0)
        : nd.radius + 0.64
      label.position.set(nd.vec.x, nd.vec.y + Math.sin(t * 1.15 + nd.phase) * 0.04 + yOff, nd.vec.z)
      const baseW = nd.onRoute ? 5.0 : 3.1
      label.scale.set(baseW, baseW / asset.aspect, 1)
      label.visible = showNodeLabels && a > 0.1 && (nd.onRoute || nd.tier <= 1)
      asset.material.opacity = (nd.onRoute ? 0.95 : 0.26) * a
    }

    if (graphModel.routeCurve) {
      const posAttr = pulsesGeo.attributes.aPosPart
      const dirAttr = pulsesGeo.attributes.aDirLen
      for (let b = 0; b < PULSE_COUNT; b++) {
        const u = (b / PULSE_COUNT + t * 0.18) % 1.0
        graphModel.routeCurve.getPointAt(u, _pt)
        graphModel.routeCurve.getTangentAt(u, _dir).normalize()
        posAttr.setXYZ(b, _pt.x, _pt.y, _pt.z)
        dirAttr.setXYZW(
          b,
          _dir.x,
          _dir.y,
          _dir.z,
          (0.42 + a * 0.45) * (0.85 + 0.25 * Math.sin(t * 5.0 + b))
        )
      }
      posAttr.needsUpdate = true
      dirAttr.needsUpdate = true

      if (batGuideRef.current) {
        const u = (0.12 + t * 0.13) % 1.0
        graphModel.routeCurve.getPointAt(u, _pt)
        graphModel.routeCurve.getPointAt(Math.min(0.999, u + 0.025), _pt2)
        batGuideRef.current.position.set(_pt.x, _pt.y + 0.95 + Math.sin(t * 5.2) * 0.22, _pt.z)
        batGuideRef.current.lookAt(_pt2.x, _pt2.y + 0.95, _pt2.z)
      }
    }
  })

  return (
    <group name="debug-valenhack-graph">
      {showWaveSea && (
        <DebugWaveSea
          sanctuaryId="valenhack"
          position={[0, -4.5, -10.2]}
          width={86}
          depth={68}
          slopeZ={0.125}
          seed={941}
          useBlenderVersion={useBlenderVersion}
          perSanctuaryStyle={perSanctuaryStyle}
        />
      )}

      <group position={[1.2, 0.3, 0]}>
        {VALEN_CARD_SPECS.map((spec, idx) => (
          <DebugStudyCard
            key={spec.id}
            spec={spec}
            phase={idx * 1.9 + 0.5}
            seed={9100 + idx * 71}
            nodeId="valenhack"
            useBlenderVersion={useBlenderVersion}
            perSanctuaryStyle={perSanctuaryStyle}
          />
        ))}
      </group>

      <group position={[6.2, 2.1, -6.5]}>
        <mesh geometry={strokes.tetherGeo} material={materials.tetherMat} frustumCulled={false} />
        <mesh geometry={strokes.bgEdgesGeo} material={materials.bgEdgesMat} frustumCulled={false} />
        <mesh geometry={strokes.routeHaloGeo} material={materials.routeHaloMat} frustumCulled={false} />
        <mesh geometry={strokes.routeCoreGeo} material={materials.routeCoreMat} frustumCulled={false} />
        <mesh geometry={strokes.nodesOpaqueGeo} material={materials.nodesOpaqueMat} frustumCulled={false} />
        <mesh geometry={strokes.nodesAdditiveGeo} material={materials.nodesAdditiveMat} frustumCulled={false} />
        <mesh geometry={pulsesGeo} material={materials.pulsesMat} frustumCulled={false} />

        {graphModel.nodes.map((nd, idx) => (
          <sprite
            key={nd.id}
            ref={(el) => {
              labelRefs.current[idx] = el
            }}
            position={[nd.vec.x, nd.vec.y + nd.radius + 0.78, nd.vec.z]}
            material={labelAssets[idx]?.material}
            renderOrder={nd.onRoute ? 24 : 12}
          />
        ))}

        <group ref={batGuideRef} scale={0.72}>
          <mesh geometry={strokes.batGeo} material={materials.batMat} frustumCulled={false} />
        </group>
      </group>
    </group>
  )
}

export function DebugDataHelperGraph({
  modeId = 'hybrid',
  showWaveSea = false,
  showNodeLabels = true,
  useBlenderVersion = true,
  perSanctuaryStyle = true,
}) {
  const { styleId: globalStyleId, inkContours } = usePaintStyle()
  const labelRefs = useRef([])
  const graphModel = useMemo(() => buildDataHelperGraphModel(modeId), [modeId])
  const strokes = useMemo(() => {
    const built = buildDataHelperGraphStrokes(graphModel, { portalClip: false })
    if (!useBlenderVersion) return built
    upgradeStrokeGeometryToProto(built.communityHalosGeo)
    upgradeStrokeGeometryToProto(built.sqlDeckOpaqueGeo)
    upgradeStrokeGeometryToProto(built.sqlDeckGridGeo)
    upgradeStrokeGeometryToProto(built.kgEdgesGeo)
    upgradeStrokeGeometryToProto(built.sqlEdgesGeo)
    upgradeStrokeGeometryToProto(built.bridgesAmbientGeo)
    upgradeStrokeGeometryToProto(built.bridgesActiveGeo)
    upgradeStrokeGeometryToProto(built.nodesOpaqueGeo)
    upgradeStrokeGeometryToProto(built.nodesAdditiveGeo)
    return built
  }, [graphModel, useBlenderVersion])

  const materials = useMemo(
    () => ({
      nodesOpaqueMat: makeGraphStrokeMaterial(useBlenderVersion, { mode: 'opaque', awaken: 1, opacity: 1.0 }),
      nodesAdditiveMat: makeGraphStrokeMaterial(useBlenderVersion, { mode: 'additive', awaken: 1, opacity: 0.9, depthWrite: false }),
      kgEdgesMat: makeGraphStrokeMaterial(useBlenderVersion, { mode: 'additive', awaken: 1, opacity: 0.55, depthWrite: false }),
      sqlEdgesMat: makeGraphStrokeMaterial(useBlenderVersion, { mode: 'additive', awaken: 1, opacity: 0.55, depthWrite: false }),
      sqlDeckOpaqueMat: makeGraphStrokeMaterial(useBlenderVersion, { mode: 'opaque', awaken: 1, opacity: 0.92 }),
      sqlDeckGridMat: makeGraphStrokeMaterial(useBlenderVersion, { mode: 'additive', awaken: 1, opacity: 0.45, depthWrite: false }),
      bridgesActiveMat: makeGraphStrokeMaterial(useBlenderVersion, { mode: 'additive', awaken: 1, opacity: 0.78, depthWrite: false }),
      bridgesAmbientMat: makeGraphStrokeMaterial(useBlenderVersion, { mode: 'additive', awaken: 1, opacity: 0.32, depthWrite: false }),
      communityHalosMat: makeGraphStrokeMaterial(useBlenderVersion, { mode: 'additive', awaken: 1, opacity: 0.26, depthWrite: false }),
      packetsMat: makeGraphStrokeMaterial(useBlenderVersion, { mode: 'additive', awaken: 1, opacity: 0.95, depthWrite: false }),
    }),
    [useBlenderVersion]
  )

  const packetsGeo = useMemo(() => {
    const geo = buildDynamicPulsesStrokeGeometry(graphModel.packets.length, {
      colorPrimary: '#fff0db',
      colorSecondary: '#ff9654',
      length: 0.62,
      width: 0.14,
      portalClip: false,
    })
    return maybeUpgradeGeo(geo, useBlenderVersion)
  }, [graphModel.packets.length, useBlenderVersion])

  // Crisp pass-through (gAux.b = -1.0) 20-node gallery labels
  const labelAssets = useMemo(() => {
    return graphModel.nodes.map((nd) => {
      const { texture, aspect } = createGalleryLabelCanvasTexture({
        text: nd.label,
        badge: nd.layer === 'sql' ? 'SQL' : 'KG',
        accentHex: nd.layer === 'sql' ? '#7bc6e6' : SANCTUARY_PALETTES.datahelper.accent,
        secondaryHex: SANCTUARY_PALETTES.datahelper.secondary,
        active: nd.highlighted,
        mono: nd.layer === 'sql',
      })
      const material = createGalleryLabelPassMaterial(texture, {
        opacity: nd.highlighted ? 0.95 : 0.28,
        depthTest: !nd.highlighted,
      })
      return { texture, material, aspect }
    })
  }, [graphModel])

  useEffect(() => {
    return () => {
      strokes.communityHalosGeo.dispose()
      strokes.sqlDeckOpaqueGeo.dispose()
      strokes.sqlDeckGridGeo.dispose()
      strokes.kgEdgesGeo.dispose()
      strokes.sqlEdgesGeo.dispose()
      strokes.bridgesAmbientGeo.dispose()
      strokes.bridgesActiveGeo.dispose()
      strokes.nodesOpaqueGeo.dispose()
      strokes.nodesAdditiveGeo.dispose()
    }
  }, [strokes])

  useEffect(() => {
    return () => {
      packetsGeo.dispose()
      Object.values(materials).forEach((m) => m.dispose())
    }
  }, [packetsGeo, materials])

  useEffect(() => {
    return () => {
      labelAssets.forEach((item) => {
        item.texture.dispose()
        item.material.dispose()
      })
    }
  }, [labelAssets])

  useFrame(() => {
    const t = worldRef.time
    const a = worldRef.nodeAwakening.datahelper ?? 1
    const effStyle = resolveGraphStyleId('datahelper', perSanctuaryStyle, globalStyleId)
    const syncOpts = { styleId: effStyle, inkContours }

    const activeLayer = graphModel.mode?.activeLayer || 'both'
    const kgW = activeLayer === 'sql' ? 0.35 : 1.0
    const sqlW = activeLayer === 'kg' ? 0.35 : 1.0
    const bridgeW = activeLayer === 'both' ? 1.0 : 0.45

    syncGraphStrokeMaterial(materials.nodesOpaqueMat, useBlenderVersion, { awaken: a, awakenAge: 10, opacity: 1.0 }, syncOpts)
    syncGraphStrokeMaterial(materials.nodesAdditiveMat, useBlenderVersion, { awaken: a, awakenAge: 10, opacity: 0.2 + a * 0.8 }, syncOpts)
    syncGraphStrokeMaterial(materials.kgEdgesMat, useBlenderVersion, { awaken: a, awakenAge: 10, opacity: (0.14 + a * 0.56) * kgW }, syncOpts)
    syncGraphStrokeMaterial(materials.sqlEdgesMat, useBlenderVersion, { awaken: a, awakenAge: 10, opacity: (0.14 + a * 0.56) * sqlW }, syncOpts)
    syncGraphStrokeMaterial(materials.sqlDeckOpaqueMat, useBlenderVersion, { awaken: a, awakenAge: 10, opacity: 0.28 + a * 0.64 * sqlW }, syncOpts)
    syncGraphStrokeMaterial(materials.sqlDeckGridMat, useBlenderVersion, { awaken: a, awakenAge: 10, opacity: 0.08 + a * 0.44 * sqlW }, syncOpts)
    syncGraphStrokeMaterial(
      materials.bridgesActiveMat,
      useBlenderVersion,
      { awaken: a, awakenAge: 10, opacity: 0.12 + a * 0.76 * bridgeW * (0.86 + 0.14 * Math.sin(t * 2.6)) },
      syncOpts
    )
    syncGraphStrokeMaterial(materials.bridgesAmbientMat, useBlenderVersion, { awaken: a, awakenAge: 10, opacity: 0.05 + a * 0.32 * bridgeW }, syncOpts)
    syncGraphStrokeMaterial(materials.communityHalosMat, useBlenderVersion, { awaken: a, awakenAge: 10, opacity: 0.26 * kgW * a }, syncOpts)
    syncGraphStrokeMaterial(materials.packetsMat, useBlenderVersion, { awaken: a, awakenAge: 10, opacity: a }, syncOpts)

    for (let i = 0; i < graphModel.nodes.length; i++) {
      const nd = graphModel.nodes[i]
      const label = labelRefs.current[i]
      const asset = labelAssets[i]
      if (!label || !asset) continue
      const yOff =
        nd.layer === 'sql'
          ? i % 2 === 0
            ? -(nd.radius + 0.8)
            : nd.radius + 0.74
          : i % 2 === 0
            ? nd.radius + 0.8
            : -(nd.radius + 0.82)
      label.position.set(nd.vec.x, nd.vec.y + Math.sin(t * 1.15 + nd.phase) * 0.04 + yOff, nd.vec.z)
      const baseW = nd.highlighted ? 4.4 : 2.9
      label.scale.set(baseW, baseW / asset.aspect, 1)
      label.visible = showNodeLabels && a > 0.1 && (nd.highlighted || nd.community === 'core')
      asset.material.opacity = (nd.highlighted ? 0.94 : 0.34) * a
    }

    const posAttr = packetsGeo.attributes.aPosPart
    const dirAttr = packetsGeo.attributes.aDirLen
    for (let i = 0; i < graphModel.packets.length; i++) {
      const p = graphModel.packets[i]
      let u = (p.offset + t * p.speed) % 1.0
      if (p.reverse) u = 1.0 - u
      p.curve.getPointAt(u, _pt)
      p.curve.getTangentAt(u, _dir).normalize()
      if (p.reverse) _dir.negate()
      const len = (0.34 + a * 0.42) * (0.85 + 0.25 * Math.sin(t * 4.5 + i))
      posAttr.setXYZ(i, _pt.x, _pt.y, _pt.z)
      dirAttr.setXYZW(i, _dir.x, _dir.y, _dir.z, len)
    }
    posAttr.needsUpdate = true
    dirAttr.needsUpdate = true
  })

  return (
    <group name="debug-datahelper-graph">
      {showWaveSea && (
        <DebugWaveSea
          sanctuaryId="datahelper"
          position={[0, -5.8, -8.5]}
          width={86}
          depth={68}
          slopeZ={0.115}
          seed={420}
          useBlenderVersion={useBlenderVersion}
          perSanctuaryStyle={perSanctuaryStyle}
        />
      )}

      <group position={[1.4, 0.2, 0]}>
        {DATA_CARD_SPECS.map((spec, idx) => (
          <DebugStudyCard
            key={spec.id}
            spec={spec}
            phase={idx * 2.1 + 1.1}
            seed={9400 + idx * 83}
            nodeId="datahelper"
            useBlenderVersion={useBlenderVersion}
            perSanctuaryStyle={perSanctuaryStyle}
          />
        ))}
      </group>

      <group position={[3.4, 0.35, -1.6]}>
        <mesh geometry={strokes.communityHalosGeo} material={materials.communityHalosMat} frustumCulled={false} />
        <mesh geometry={strokes.sqlDeckOpaqueGeo} material={materials.sqlDeckOpaqueMat} frustumCulled={false} />
        <mesh geometry={strokes.sqlDeckGridGeo} material={materials.sqlDeckGridMat} frustumCulled={false} />
        <mesh geometry={strokes.kgEdgesGeo} material={materials.kgEdgesMat} frustumCulled={false} />
        <mesh geometry={strokes.sqlEdgesGeo} material={materials.sqlEdgesMat} frustumCulled={false} />
        <mesh geometry={strokes.bridgesAmbientGeo} material={materials.bridgesAmbientMat} frustumCulled={false} />
        <mesh geometry={strokes.bridgesActiveGeo} material={materials.bridgesActiveMat} frustumCulled={false} />
        <mesh geometry={strokes.nodesOpaqueGeo} material={materials.nodesOpaqueMat} frustumCulled={false} />
        <mesh geometry={strokes.nodesAdditiveGeo} material={materials.nodesAdditiveMat} frustumCulled={false} />
        <mesh geometry={packetsGeo} material={materials.packetsMat} frustumCulled={false} />

        {graphModel.nodes.map((nd, idx) => (
          <sprite
            key={nd.id}
            ref={(el) => {
              labelRefs.current[idx] = el
            }}
            position={[nd.vec.x, nd.vec.y + nd.radius + 0.74, nd.vec.z]}
            material={labelAssets[idx]?.material}
            renderOrder={nd.highlighted ? 24 : 12}
          />
        ))}
      </group>
    </group>
  )
}
