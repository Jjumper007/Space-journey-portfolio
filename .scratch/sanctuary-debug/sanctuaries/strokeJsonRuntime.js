import * as THREE from 'three'
import { paintRuntimeRef } from '../../../src/paint/paintStyleStore.js'
import {
  PROTO_PAINT_STYLES,
  protoPaintRuntimeRef,
} from '../paint/protoPaintStyles.js'
import {
  ProtoStrokeBuilder,
  createProtoStrokeCloudMaterial,
  syncProtoStrokeMaterialUniforms,
} from '../paint/protoStrokeCloud.js'

/**
 * Rebuilds a 6x2 surface-conforming THREE.InstancedBufferGeometry (with aCurvature)
 * from an array of Blender-exported stroke dicts.
 */
export function buildGeometryFromStrokeList(strokes = []) {
  const builder = new ProtoStrokeBuilder(Math.max(64, strokes.length))
  for (let i = 0; i < strokes.length; i++) {
    const s = strokes[i]
    builder.addStroke({
      pos: s.pos,
      partId: s.partId ?? 0,
      dir: s.dir,
      len: s.len,
      normal: s.normal,
      wid: s.wid,
      color: s.colorRgb || s.color || '#ffffff',
      emit: s.emit ?? 0,
      seed: s.seed ?? ((i * 0.6180339887) % 1),
      brush: s.brushIdx !== undefined ? s.brushIdx : s.brush,
      pressure: s.pressure ?? 0.0,
      flags: s.flags,
      delay: s.delay ?? 0.06,
      grow: s.grow ?? 0.18,
      ao: s.ao ?? 1.0,
      sunVis: s.sunVis ?? 1.0,
      layerPass: s.layerPass ?? 1,
      bend: s.bend ?? 0,
      lift: s.lift ?? 0,
      sway: s.sway ?? 0,
      aux: s.aux ?? 0,
      curvature: s.curvature,
      kappaAlong: s.kappaAlong,
      kappaAcross: s.kappaAcross,
    })
  }
  return builder.buildGeometry()
}

/**
 * Precomputes linear RGB THREE.Color instances for a custom Sanctuary Palette override
 * (e.g. Data Science's harmonized alpine natural palette) without touching src/.
 */
export function compilePaletteOverride(spec) {
  if (!spec) return null
  const sunDir = new THREE.Vector3(...(spec.sunDir || [-0.55, 0.58, -0.6])).normalize()
  return {
    ...spec,
    sunDirVec: sunDir,
    sunColorObj: new THREE.Color(spec.sunColor || '#ffd9a8'),
    skyColorObj: new THREE.Color(spec.skyColor || '#1a3340'),
    groundColorObj: new THREE.Color(spec.groundColor || '#161e1b'),
    fogColorObj: new THREE.Color(spec.fogColor || '#112228'),
    underDarkObj: new THREE.Color(spec.underpaintingDark || '#1b2326'),
    underLightObj: new THREE.Color(spec.underpaintingLight || '#64736c'),
    rayColorObj: new THREE.Color(spec.rayColor || '#ffd29c'),
    canvasGroundObj: new THREE.Color(spec.canvasGround || '#111b20'),
  }
}

/**
 * Syncs prototype Stroke Cloud uniforms (including uPxScale) AND optionally applies
 * recalibrated per-Sanctuary prototype Paint Style stroke presets + custom Sanctuary Palette lighting.
 */
export function syncSanctuaryMaterial(
  mat,
  syncOverrides = null,
  { styleId = null, compiledPalette = null, inkContours = false } = {}
) {
  if (!mat || !mat.uniforms) return
  syncProtoStrokeMaterialUniforms(mat, syncOverrides)

  const u = mat.uniforms
  if (styleId && PROTO_PAINT_STYLES[styleId]) {
    const st = PROTO_PAINT_STYLES[styleId].stroke
    u.uHeight.value = st.uHeight
    u.uRelief.value = st.uRelief
    u.uMicro.value = st.uMicro
    u.uGloss.value = st.uGloss
    u.uTwoTone.value = st.uTwoTone
    u.uStreak.value = st.uStreak
    u.uWash.value = st.uWash
    u.uKnifeBias.value = st.uKnifeBias
    u.uSwirlAmp.value = st.uSwirlAmp
    u.uGoldBoost.value = st.uGoldBoost
    u.uDabScale.value = st.uDabScale
    u.uInkLine.value = inkContours ? Math.max(st.uInkLine, 0.80) : st.uInkLine
  }

  if (compiledPalette) {
    u.uSunDir.value.copy(compiledPalette.sunDirVec)
    u.uSunColor.value.copy(compiledPalette.sunColorObj)
    u.uSkyColor.value.copy(compiledPalette.skyColorObj)
    u.uGroundColor.value.copy(compiledPalette.groundColorObj)
    u.uFogColor.value.copy(compiledPalette.fogColorObj)
    u.uUnderDark.value.copy(compiledPalette.underDarkObj)
    u.uUnderLight.value.copy(compiledPalette.underLightObj)
  }
}

/**
 * Applies a compiled custom palette directly into paintRuntimeRef & protoPaintRuntimeRef
 * when focused in debug studio so sky shafts, canvas ground & atmosphere reflect the fixed palette.
 */
export function applyCompiledPaletteToRuntime(compiledPalette, fogEnabled = false) {
  if (!compiledPalette) return
  paintRuntimeRef.sunDir?.copy(compiledPalette.sunDirVec)
  paintRuntimeRef.sunColor?.copy(compiledPalette.sunColorObj)
  paintRuntimeRef.skyColor?.copy(compiledPalette.skyColorObj)
  paintRuntimeRef.groundColor?.copy(compiledPalette.groundColorObj)
  paintRuntimeRef.fogColor?.copy(compiledPalette.fogColorObj)
  paintRuntimeRef.underDark?.copy(compiledPalette.underDarkObj)
  paintRuntimeRef.underLight?.copy(compiledPalette.underLightObj)
  paintRuntimeRef.rayColor?.copy(compiledPalette.rayColorObj)
  paintRuntimeRef.canvasColor?.copy(compiledPalette.canvasGroundObj)
  protoPaintRuntimeRef.canvasColor?.copy(compiledPalette.canvasGroundObj)
  paintRuntimeRef.fogDensity = fogEnabled ? (compiledPalette.fogDensity ?? 0.002) : 0.0
}

export {
  createProtoStrokeCloudMaterial,
  createProtoStrokeCloudMaterial as createStrokeCloudMaterial,
}
