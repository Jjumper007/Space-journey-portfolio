import * as THREE from 'three'

function isLikelyTextMaterial(material, object = null) {
  if (!material) return false
  if (material.userData?.mrtPass === true || material.userData?.mrtMode === 'pass') return true
  if (object?.userData?.mrtPass === true) return true
  // Detect troika-three-text / @react-three/drei <Text> derived materials
  if (material.isDerivedMaterial || material.baseMaterial || material.uniforms?.uTroikaSDFTexture) {
    return true
  }
  const name = (material.name || object?.name || '').toLowerCase()
  if (name.includes('troika') || name.includes('glyph') || name.includes('label-text')) {
    return true
  }
  return false
}

function buildAuxWriteSnippet({ mode = 'transitional', height = 0.14, emit = 0.0, contour = 0.32 }) {
  if (mode === 'pass') {
    // Crisp pass-through typography: gAux.b = -1.0 skips bloom & impasto relief in composite pass.
    // Writing smoothstep alpha into gAux.a preserves the painted background behind transparent glyph padding.
    return /* glsl */ `
      gAux = vec4(0.0, 0.0, -1.0, smoothstep(0.08, 0.42, gl_FragColor.a));
    `
  }

  if (mode === 'additive') {
    // Additive glow materials write zero to gAux so background paint height/depth remain untouched.
    return /* glsl */ `
      gAux = vec4(0.0);
    `
  }

  const hStr = Number(height).toFixed(4)
  const eStr = Number(emit).toFixed(4)
  return /* glsl */ `
    float _mrtDist = 1.0 / max(gl_FragCoord.w, 0.0001);
    float _mrtLogD = clamp(log2(1.0 + _mrtDist) / 11.0, 0.01, 0.92);
    gAux = vec4(${hStr}, _mrtLogD, ${eStr}, gl_FragColor.a);
  `
}

function injectAuxIntoGlsl3Fragment(fragSrc, auxWriteCode) {
  if (fragSrc.includes('location = 1') || fragSrc.includes('location=1')) {
    return fragSrc
  }

  let out = fragSrc
  const auxDecl = '\nlayout(location = 1) out highp vec4 gAux;\n'

  if (out.includes('#include <common>')) {
    out = out.replace('#include <common>', `#include <common>${auxDecl}`)
  } else {
    out = `${auxDecl}${out}`
  }

  if (out.includes('#include <dithering_fragment>')) {
    out = out.replace('#include <dithering_fragment>', `#include <dithering_fragment>\n${auxWriteCode}`)
  } else if (out.includes('#include <colorspace_fragment>')) {
    out = out.replace('#include <colorspace_fragment>', `#include <colorspace_fragment>\n${auxWriteCode}`)
  } else if (out.includes('#include <opaque_fragment>')) {
    out = out.replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${auxWriteCode}`)
  } else {
    const lastBrace = out.lastIndexOf('}')
    if (lastBrace !== -1) {
      out = `${out.slice(0, lastBrace)}\n${auxWriteCode}\n${out.slice(lastBrace)}`
    }
  }

  return out
}

/**
 * Safely upgrades a legacy GLSL1 ShaderMaterial to WebGL2 GLSL3 MRT output so it cleanly writes
 * both layout(location = 0) gColor and layout(location = 1) gAux without drawBuffers warnings.
 */
function upgradeLegacyShaderMaterialForMRT(material, options) {
  const vSrc = material.vertexShader || ''
  const fSrc = material.fragmentShader || ''
  if (!vSrc || !fSrc) return false
  if (fSrc.includes('layout(location') || fSrc.includes('gl_FragData')) return false

  let nextVert = vSrc
    .replace(/\battribute\s+/g, 'in ')
    .replace(/\bvarying\s+/g, 'out ')
    .replace(/\btexture2D\s*\(/g, 'texture(')
    .replace(/\btextureCube\s*\(/g, 'texture(')

  let nextFrag = fSrc
    .replace(/\bvarying\s+/g, 'in ')
    .replace(/\btexture2D\s*\(/g, 'texture(')
    .replace(/\btextureCube\s*\(/g, 'texture(')
    .replace(/\bgl_FragColor\b/g, '_mrtFragColor')

  const auxWrite = buildAuxWriteSnippet(options).replace(/\bgl_FragColor\b/g, '_mrtFragColor')

  const header = /* glsl */ `
layout(location = 0) out highp vec4 _mrtFragColor;
layout(location = 1) out highp vec4 gAux;
`
  nextFrag = `${header}\n${nextFrag}`
  const lastBrace = nextFrag.lastIndexOf('}')
  if (lastBrace !== -1) {
    nextFrag = `${nextFrag.slice(0, lastBrace)}\n${auxWrite}\n${nextFrag.slice(lastBrace)}`
  }

  material.glslVersion = THREE.GLSL3
  material.vertexShader = nextVert
  material.fragmentShader = nextFrag
  material.needsUpdate = true
  return true
}

/**
 * Patches any Three.js Material (standard/basic/physical/sprite/points/troika-three-text/ShaderMaterial)
 * to output layout(location = 1) out vec4 gAux for the WebGL2 Dual-Target MRT pipeline.
 * Idempotent: safe to call repeatedly.
 */
export function patchMaterialForMRT(material, options = {}) {
  if (!material || !material.isMaterial) return material
  if (material.userData?.isStrokeCloud) {
    material.userData.__mrtPatched = true
    return material
  }

  const mode =
    options.mode ||
    material.userData?.mrtMode ||
    (isLikelyTextMaterial(material)
      ? 'pass'
      : material.blending === THREE.AdditiveBlending
        ? 'additive'
        : 'transitional')

  if (material.userData?.__mrtPatched && material.userData?.__mrtMode === mode) {
    return material
  }

  const height = options.height ?? (mode === 'pass' ? 0.0 : 0.14)
  const emit = options.emit ?? 0.0
  const contour = options.contour ?? (mode === 'pass' ? 0.0 : 0.32)

  material.userData = material.userData || {}
  material.userData.__mrtPatched = true
  material.userData.__mrtMode = mode
  if (mode === 'pass') material.userData.mrtPass = true

  // Custom ShaderMaterials need GLSL3 upgrade if not already GLSL3
  if (material.isShaderMaterial || material.isRawShaderMaterial) {
    if (material.glslVersion === THREE.GLSL3) {
      if (material.fragmentShader && !material.fragmentShader.includes('location = 1')) {
        // Three.js omits pc_fragColor for custom GLSL3 ShaderMaterials: detect location-0 out identifier or fall back to 1.0 alpha
        const out0Match =
          material.fragmentShader.match(
            /layout\s*\(\s*location\s*=\s*0\s*\)\s*out\s+(?:(?:lowp|mediump|highp)\s+)?vec4\s+([A-Za-z_]\w*)\s*;/
          ) ||
          material.fragmentShader.match(
            /\bout\s+(?:(?:lowp|mediump|highp)\s+)?vec4\s+([A-Za-z_]\w*)\s*;/
          )
        const alphaExpr = out0Match ? `${out0Match[1]}.a` : '1.0'
        const auxWrite = buildAuxWriteSnippet({ mode, height, emit, contour }).replace(
          /\bgl_FragColor\.a\b/g,
          alphaExpr
        )
        material.fragmentShader = injectAuxIntoGlsl3Fragment(material.fragmentShader, auxWrite)
        material.needsUpdate = true
      }
      return material
    }
    if (!material.isRawShaderMaterial) {
      upgradeLegacyShaderMaterialForMRT(material, { mode, height, emit, contour })
    }
    return material
  }

  // Built-in Three.js materials & troika-three-text derived materials (all GLSL3 on WebGL2)
  const prevOnBeforeCompile = material.onBeforeCompile
  const prevCacheKey = material.customProgramCacheKey
  const auxWrite = buildAuxWriteSnippet({ mode, height, emit, contour })

  material.customProgramCacheKey = function () {
    const base = typeof prevCacheKey === 'function' ? prevCacheKey.call(this) : ''
    return `${base}|mrt:${mode}:${height.toFixed(2)}:${emit.toFixed(2)}`
  }

  material.onBeforeCompile = function (shader, renderer) {
    if (typeof prevOnBeforeCompile === 'function') {
      prevOnBeforeCompile.call(this, shader, renderer)
    }
    shader.fragmentShader = injectAuxIntoGlsl3Fragment(shader.fragmentShader, auxWrite)
  }

  material.needsUpdate = true
  return material
}

/**
 * Marks and patches a typography / label material for crisp MRT `pass` bypass (`gAux.b = -1.0`),
 * preserving exact text color without impasto relief or bloom washout.
 */
export function createPassTextMaterial(baseMaterial) {
  const mat =
    baseMaterial ||
    new THREE.MeshBasicMaterial({
      color: '#f4ecd8',
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    })
  return patchMaterialForMRT(mat, { mode: 'pass', height: 0, emit: 0, contour: 0 })
}

/**
 * Traverses a Three.js scene/group and patches every unpatched material for WebGL2 MRT compatibility.
 */
export function patchSceneMaterialsForMRT(rootObject) {
  if (!rootObject || typeof rootObject.traverse !== 'function') return 0
  let patchedCount = 0

  rootObject.traverse((obj) => {
    if (!obj.material) return
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
    for (let i = 0; i < mats.length; i++) {
      const mat = mats[i]
      if (!mat || !mat.isMaterial || mat.userData?.isStrokeCloud) continue

      const mode = isLikelyTextMaterial(mat, obj)
        ? 'pass'
        : mat.blending === THREE.AdditiveBlending
          ? 'additive'
          : mat.userData?.mrtMode || 'transitional'

      if (mat.userData?.__mrtPatched && mat.userData?.__mrtMode === mode) continue
      patchMaterialForMRT(mat, { mode })
      patchedCount++
    }
  })

  return patchedCount
}
