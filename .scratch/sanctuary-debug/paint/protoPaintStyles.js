import * as THREE from 'three'
import { PAINT_STYLE_IDS } from '../../../src/paint/paintStyleStore.js'

/**
 * Recalibrated prototype Paint Style presets for the creamy 2048x1024 solid-core Brush Tip atlas,
 * 6x2 surface-conforming curved Stroke Cloud strips, and noise-free WebGL2 MRT composite pass.
 *
 * Strictly isolated inside .scratch/sanctuary-debug/paint/ so baseline src/paint/paintStyleStore.js
 * remains untouched for instant [B] A/B comparison.
 */
export const PROTO_PAINT_STYLES = Object.freeze({
  impasto: {
    id: 'impasto',
    label: 'Impasto',
    shortLabel: 'Impasto',
    description: 'Creamy sculpted oil brushwork with cohesive bristle sheen and clean impasto catch-lights',
    stroke: {
      uHeight: 0.92,
      uRelief: 1.05,
      uMicro: 0.34,
      uGloss: 0.36,
      uTwoTone: 0.42,
      uStreak: 0.28,
      uWash: 0.0,
      uKnifeBias: 0.0,
      uSwirlAmp: 0.24,
      uGoldBoost: 0.14,
      uDabScale: 1.0,
      uInkLine: 0.22,
    },
    composite: {
      uCanvas: [0.068, 0.062, 0.072],
      uWeaveStrength: 0.26,
      uWeaveScale: 1.0,
      uImpastoRelief: 0.96,
      uCreviceAO: 0.26,
      uCompositeGloss: 0.24,
      uBloomStrength: 0.50,
      uRayStrength: 0.24,
      uContourStrength: 0.08,
      uSaturation: 1.12,
      uExposure: 1.05,
      uWarmPaper: 0.0,
    },
  },
  swirl: {
    id: 'swirl',
    label: 'Swirl',
    shortLabel: 'Swirl',
    description: 'Expressive flowing Van Gogh rhythm with smooth two-tone pigment splits and star halos',
    stroke: {
      uHeight: 1.02,
      uRelief: 1.18,
      uMicro: 0.38,
      uGloss: 0.34,
      uTwoTone: 0.62,
      uStreak: 0.42,
      uWash: 0.0,
      uKnifeBias: 0.0,
      uSwirlAmp: 0.85,
      uGoldBoost: 0.20,
      uDabScale: 1.03,
      uInkLine: 0.44,
    },
    composite: {
      uCanvas: [0.055, 0.062, 0.095],
      uWeaveStrength: 0.30,
      uWeaveScale: 1.08,
      uImpastoRelief: 1.10,
      uCreviceAO: 0.30,
      uCompositeGloss: 0.26,
      uBloomStrength: 0.60,
      uRayStrength: 0.30,
      uContourStrength: 0.18,
      uSaturation: 1.22,
      uExposure: 1.07,
      uWarmPaper: 0.0,
    },
  },
  'palette-knife': {
    id: 'palette-knife',
    label: 'Palette Knife',
    shortLabel: 'Knife',
    description: 'Bold planar palette-knife smears with crisp bevelled perimeter lips and clean chromatic splits',
    stroke: {
      uHeight: 1.14,
      uRelief: 1.26,
      uMicro: 0.36,
      uGloss: 0.46,
      uTwoTone: 0.76,
      uStreak: 0.48,
      uWash: 0.0,
      uKnifeBias: 1.0,
      uSwirlAmp: 0.10,
      uGoldBoost: 0.16,
      uDabScale: 1.05,
      uInkLine: 0.32,
    },
    composite: {
      uCanvas: [0.078, 0.068, 0.064],
      uWeaveStrength: 0.22,
      uWeaveScale: 0.94,
      uImpastoRelief: 1.24,
      uCreviceAO: 0.36,
      uCompositeGloss: 0.34,
      uBloomStrength: 0.44,
      uRayStrength: 0.20,
      uContourStrength: 0.14,
      uSaturation: 1.15,
      uExposure: 1.06,
      uWarmPaper: 0.0,
    },
  },
  watercolour: {
    id: 'watercolour',
    label: 'Watercolour',
    shortLabel: 'Wash',
    description: 'Soft pigment washes with drying-edge pooling and subtle cold-press paper tooth',
    stroke: {
      uHeight: 0.26,
      uRelief: 0.22,
      uMicro: 0.12,
      uGloss: 0.08,
      uTwoTone: 0.34,
      uStreak: 0.16,
      uWash: 1.0,
      uKnifeBias: 0.0,
      uSwirlAmp: 0.22,
      uGoldBoost: 0.04,
      uDabScale: 1.08,
      uInkLine: 0.68,
    },
    composite: {
      uCanvas: [0.22, 0.195, 0.162],
      uWeaveStrength: 0.48,
      uWeaveScale: 1.28,
      uImpastoRelief: 0.20,
      uCreviceAO: 0.12,
      uCompositeGloss: 0.04,
      uBloomStrength: 0.34,
      uRayStrength: 0.18,
      uContourStrength: 0.30,
      uSaturation: 1.08,
      uExposure: 1.10,
      uWarmPaper: 1.0,
    },
  },
  'gold-leaf': {
    id: 'gold-leaf',
    label: 'Gold Leaf',
    shortLabel: 'Gilt',
    description: 'Luminous metallic gilt leaf catching warm studio light across monoliths and reliefs',
    stroke: {
      uHeight: 1.00,
      uRelief: 1.12,
      uMicro: 0.34,
      uGloss: 0.64,
      uTwoTone: 0.48,
      uStreak: 0.32,
      uWash: 0.0,
      uKnifeBias: 0.22,
      uSwirlAmp: 0.26,
      uGoldBoost: 1.0,
      uDabScale: 1.0,
      uInkLine: 0.26,
    },
    composite: {
      uCanvas: [0.064, 0.052, 0.044],
      uWeaveStrength: 0.28,
      uWeaveScale: 1.02,
      uImpastoRelief: 1.04,
      uCreviceAO: 0.30,
      uCompositeGloss: 0.42,
      uBloomStrength: 0.64,
      uRayStrength: 0.34,
      uContourStrength: 0.12,
      uSaturation: 1.16,
      uExposure: 1.07,
      uWarmPaper: 0.0,
    },
  },
})

function cloneFlat(obj) {
  const out = {}
  for (const [k, v] of Object.entries(obj)) {
    out[k] = Array.isArray(v) ? [...v] : v
  }
  return out
}

export const protoPaintRuntimeRef = {
  // Screen-space pixel scale: 0.5 * viewportCssHeight * camera.projectionMatrix.elements[5]
  pxScale: 900.0,
  strokeUniforms: cloneFlat(PROTO_PAINT_STYLES.impasto.stroke),
  compositeUniforms: cloneFlat(PROTO_PAINT_STYLES.impasto.composite),
  canvasColor: new THREE.Color(...PROTO_PAINT_STYLES.impasto.composite.uCanvas),
}

export function updateProtoPxScale(viewportCssHeight, camera) {
  const h = Math.max(1, Number(viewportCssHeight) || 720)
  const p5 = camera?.projectionMatrix?.elements?.[5] || 1.732
  protoPaintRuntimeRef.pxScale = 0.5 * h * p5
  return protoPaintRuntimeRef.pxScale
}

export function stepProtoPaintRuntime(
  delta,
  styleId = 'impasto',
  inkContours = false,
  atmosphereCanvasGround = null,
  immediate = false
) {
  const dt = Math.min(Math.max(delta || 0, 0), 0.1)
  const k = immediate ? 1.0 : 1.0 - Math.exp(-dt * 4.5)
  const targetStyle = PROTO_PAINT_STYLES[styleId] || PROTO_PAINT_STYLES.impasto

  for (const [key, targetVal] of Object.entries(targetStyle.stroke)) {
    protoPaintRuntimeRef.strokeUniforms[key] +=
      (targetVal - protoPaintRuntimeRef.strokeUniforms[key]) * k
  }
  for (const [key, targetVal] of Object.entries(targetStyle.composite)) {
    if (Array.isArray(targetVal)) {
      for (let c = 0; c < targetVal.length; c++) {
        protoPaintRuntimeRef.compositeUniforms[key][c] +=
          (targetVal[c] - protoPaintRuntimeRef.compositeUniforms[key][c]) * k
      }
    } else {
      protoPaintRuntimeRef.compositeUniforms[key] +=
        (targetVal - protoPaintRuntimeRef.compositeUniforms[key]) * k
    }
  }

  if (inkContours) {
    protoPaintRuntimeRef.compositeUniforms.uContourStrength +=
      (Math.max(0.42, targetStyle.composite.uContourStrength) -
        protoPaintRuntimeRef.compositeUniforms.uContourStrength) *
      k
  }

  const warmPaper = protoPaintRuntimeRef.compositeUniforms.uWarmPaper
  const sc = protoPaintRuntimeRef.compositeUniforms.uCanvas
  if (atmosphereCanvasGround && atmosphereCanvasGround.length >= 3) {
    const mixFactor = 0.55 * (1.0 - warmPaper * 0.72)
    protoPaintRuntimeRef.canvasColor.setRGB(
      sc[0] * (1 - mixFactor) + atmosphereCanvasGround[0] * mixFactor,
      sc[1] * (1 - mixFactor) + atmosphereCanvasGround[1] * mixFactor,
      sc[2] * (1 - mixFactor) + atmosphereCanvasGround[2] * mixFactor
    )
  } else {
    protoPaintRuntimeRef.canvasColor.setRGB(sc[0], sc[1], sc[2])
  }
}

export { PAINT_STYLE_IDS }
