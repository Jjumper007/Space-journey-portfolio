import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { createCanvasWeaveTexture } from '../../../src/paint/brushAtlas.js'
import { patchSceneMaterialsForMRT } from '../../../src/paint/mrtMaterialPatch.js'
import {
  getPaintStyleState,
  paintRuntimeRef,
  stepPaintRuntime,
} from '../../../src/paint/paintStyleStore.js'
import {
  protoPaintRuntimeRef,
  stepProtoPaintRuntime,
  updateProtoPxScale,
} from './protoPaintStyles.js'

const FULLSCREEN_VERT = /* glsl */ `
precision highp float;
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

// Pass 1: Bloom bright + emissive extract (strictly excludes pass-through crisp typography where gAux.b < -0.5)
const BLOOM_EXTRACT_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tColor;
uniform sampler2D tAux;
uniform float uThreshold;
in vec2 vUv;
layout(location = 0) out vec4 fragColor;

void main() {
  vec4 col = texture(tColor, vUv);
  vec4 aux = texture(tAux, vUv);
  float passFlag = smoothstep(-0.25, -0.75, aux.b);
  float emitBoost = max(0.0, aux.b);

  float luma = max(col.r, max(col.g, col.b));
  float brightMask = smoothstep(uThreshold, uThreshold + 0.55, luma);
  vec3 bloomCol = col.rgb * max(brightMask, clamp(emitBoost * 0.85, 0.0, 1.25));
  bloomCol *= (1.0 - passFlag);
  fragColor = vec4(max(bloomCol, vec3(0.0)), 1.0);
}
`

// Pass 2..5: Separable 9-tap Gaussian blur
const GAUSSIAN_BLUR_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tInput;
uniform vec2 uTexelStep;
in vec2 vUv;
layout(location = 0) out vec4 fragColor;

void main() {
  vec3 sum = texture(tInput, vUv).rgb * 0.2270270270;
  sum += texture(tInput, vUv + uTexelStep * 1.3846153846).rgb * 0.3162162162;
  sum += texture(tInput, vUv - uTexelStep * 1.3846153846).rgb * 0.3162162162;
  sum += texture(tInput, vUv + uTexelStep * 3.2307692308).rgb * 0.0702702703;
  sum += texture(tInput, vUv - uTexelStep * 3.2307692308).rgb * 0.0702702703;
  fragColor = vec4(sum, 1.0);
}
`

// Pass 6: 32-tap radial crepuscular light shafts from projected sun / portal source
const LIGHT_SHAFTS_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tColor;
uniform sampler2D tAux;
uniform vec2 uLightScreenPos;
uniform vec3 uRayColor;
uniform float uRayActive;
in vec2 vUv;
layout(location = 0) out vec4 fragColor;

void main() {
  if (uRayActive < 0.005) {
    fragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  vec2 delta = (vUv - uLightScreenPos) * (0.86 / 32.0);
  vec2 coord = vUv;
  float decay = 1.0;
  vec3 accum = vec3(0.0);

  for (int i = 0; i < 32; i++) {
    coord -= delta;
    if (coord.x < 0.0 || coord.x > 1.0 || coord.y < 0.0 || coord.y > 1.0) break;
    vec4 sCol = texture(tColor, coord);
    vec4 sAux = texture(tAux, coord);
    float passMask = 1.0 - smoothstep(-0.25, -0.75, sAux.b);
    float emitTerm = max(0.0, sAux.b);
    float bright = smoothstep(0.62, 1.45, max(sCol.r, max(sCol.g, sCol.b)));
    float openSky = 1.0 - clamp(sAux.a * 0.72, 0.0, 0.85);
    float shaftEnergy = (emitTerm * 0.65 + bright * 0.55 + openSky * 0.08) * passMask;
    accum += mix(sCol.rgb, uRayColor, 0.45) * shaftEnergy * decay;
    decay *= 0.945;
  }

  float distOrigin = length(vUv - uLightScreenPos);
  float radialEnv = exp(-distOrigin * 1.45) * uRayActive;
  fragColor = vec4(accum * (radialEnv / 18.0), 1.0);
}
`

// Pass 7: Noise-Free Painterly MRT Composite
// - ZERO screen-space canvas weaveSlope, hash2 white-noise grain, or dryTooth over opaque 3D paint (cov)
// - Subtle linen weave confined strictly to uncovered background canvas (1.0 - cov)
// - Subtle cold-press paper tooth confined strictly to Watercolour Paint Style (uWarmPaper)
const PROTO_COMPOSITE_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D tColor;
uniform sampler2D tAux;
uniform sampler2D tWeave;
uniform sampler2D tBloomQuarter;
uniform sampler2D tBloomTwelfth;
uniform sampler2D tRays;

uniform vec2 uResolution;
uniform vec2 uWeaveOffset;
uniform vec3 uCanvas;
uniform float uWeaveStrength;
uniform float uWeaveScale;
uniform float uImpastoRelief;
uniform float uCreviceAO;
uniform float uCompositeGloss;
uniform float uBloomStrength;
uniform float uRayStrength;
uniform float uContourStrength;
uniform float uSaturation;
uniform float uExposure;
uniform float uWarmPaper;

in vec2 vUv;
layout(location = 0) out vec4 fragColor;

vec3 linearToSrgb(vec3 c) {
  vec3 clamped = max(c, vec3(0.0));
  vec3 lo = clamped * 12.92;
  vec3 hi = 1.055 * pow(clamped, vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), clamped));
}

float resolveAuxDepth(vec4 auxSample) {
  return auxSample.a < 0.02 ? 1.0 : auxSample.g;
}

float sampleNeighborContourDepth(vec2 uv, float fallbackDepth) {
  vec4 s = texture(tAux, uv);
  if (s.b < -0.5) return fallbackDepth;
  return resolveAuxDepth(s);
}

void main() {
  vec2 texel = 1.0 / max(uResolution, vec2(1.0));
  vec4 rawSample = texture(tColor, vUv);
  vec4 aux = texture(tAux, vUv);

  vec3 raw = max(rawSample.rgb, vec3(0.0));
  float cov = clamp(aux.a, 0.0, 1.0);
  float h = aux.r;
  float flag = aux.b;

  // Crisp pass-through typography bypass (gAux.b = -1.0)
  float passFlag = smoothstep(-0.25, -0.75, flag);

  // Camera-tracking linen weave / cold-press paper UV
  vec2 weaveUv = (vUv * uResolution / 512.0) * uWeaveScale + uWeaveOffset;
  vec3 wSample = texture(tWeave, weaveUv).rgb;
  float bgTex = mix(wSample.r, wSample.b, uWarmPaper * 0.78);
  float paperTex = wSample.b;

  // Uncovered background mask: strictly zero on opaque 3D painted surfaces
  float bgOnly = 1.0 - smoothstep(0.02, 0.20, cov);

  // Subtle linen weave confined strictly to uncovered background canvas (1.0 - cov)
  vec3 canvasGround = uCanvas * (1.0 + (bgTex - 0.5) * (0.20 * uWeaveStrength));

  // Paper tooth confined strictly to Watercolour Paint Style (uWarmPaper); 1.0 for all oil/gilt styles
  float paperTooth = mix(1.0, 0.94 + 0.12 * paperTex, uWarmPaper * 0.72);
  vec3 col = canvasGround * (1.0 - cov) + raw * paperTooth;

  // Impasto height-slope relief strictly from 3D stroke paintHeight (tAux.r)
  float hR = texture(tAux, vUv + vec2(texel.x * 1.25, 0.0)).r;
  float hL = texture(tAux, vUv - vec2(texel.x * 1.25, 0.0)).r;
  float hU = texture(tAux, vUv + vec2(0.0, texel.y * 1.25)).r;
  float hD = texture(tAux, vUv - vec2(0.0, texel.y * 1.25)).r;
  vec2 paintSlope = vec2(hR - hL, hU - hD);

  // Linen weave slope strictly on uncovered background canvas (bgOnly == 0 on 3D paint)
  vec2 bgWeaveSlope = vec2(0.0);
  if (bgOnly > 0.005) {
    vec2 wStep = (texel * uResolution / 512.0) * uWeaveScale * 1.35;
    float wR = texture(tWeave, weaveUv + vec2(wStep.x, 0.0)).r;
    float wL = texture(tWeave, weaveUv - vec2(wStep.x, 0.0)).r;
    float wU = texture(tWeave, weaveUv + vec2(0.0, wStep.y)).r;
    float wD = texture(tWeave, weaveUv - vec2(0.0, wStep.y)).r;
    bgWeaveSlope = vec2(wR - wL, wU - wD) * (uWeaveStrength * 0.45 * bgOnly);
  }

  // Soft cold-press paper slope strictly in Watercolour mode (never applied to Impasto/Swirl/Knife/Gold Leaf)
  vec2 paperSlope = vec2(0.0);
  if (uWarmPaper > 0.01) {
    vec2 pStep = (texel * uResolution / 512.0) * uWeaveScale * 1.6;
    float pR = texture(tWeave, weaveUv + vec2(pStep.x, 0.0)).b;
    float pL = texture(tWeave, weaveUv - vec2(pStep.x, 0.0)).b;
    float pU = texture(tWeave, weaveUv + vec2(0.0, pStep.y)).b;
    float pD = texture(tWeave, weaveUv - vec2(0.0, pStep.y)).b;
    paperSlope = vec2(pR - pL, pU - pD) * (0.38 * uWarmPaper);
  }

  float thickMask = clamp(h * 1.15, 0.0, 1.0);
  vec2 combinedSlope = paintSlope * uImpastoRelief * cov + bgWeaveSlope + paperSlope;

  // Upper-left studio directional lighting: normalize(-0.5, 0.62, 0.6)
  vec3 L = normalize(vec3(-0.5, 0.62, 0.6));
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 H = normalize(L + V);
  vec3 N = normalize(vec3(-combinedSlope.x * 2.2, -combinedSlope.y * 2.2, 1.0));

  float baseDiff = dot(vec3(0.0, 0.0, 1.0), L);
  float slopeDiff = dot(N, L) - baseDiff;
  col *= clamp(1.0 + slopeDiff * (0.50 + 0.30 * thickMask), 0.64, 1.42);

  // Subtle crevice AO strictly along sculpted 3D paint ridges
  float hAvg = 0.25 * (hR + hL + hU + hD);
  float crevice = max(0.0, hAvg - h) * uCreviceAO * 2.2 * cov;
  col *= clamp(1.0 - crevice, 0.72, 1.0);

  // Smooth wet oil studio gloss on sunlit foreground impasto ridges (suppressed on sky dome / dark cast shadows)
  float resolvedDepth = resolveAuxDepth(aux);
  float worldGlossMask = 1.0 - smoothstep(0.92, 0.96, resolvedDepth);
  float shadowGlossMask = smoothstep(0.03, 0.24, dot(raw, vec3(0.2126, 0.7152, 0.0722)));
  float gloss = pow(max(dot(N, H), 0.0), 38.0) * uCompositeGloss * smoothstep(0.12, 0.68, h) * cov * worldGlossMask * shadowGlossMask;
  col += vec3(1.0, 0.96, 0.88) * gloss * 0.40;

  // Clean charcoal/umber silhouette contour strictly across large depth jumps (> 0.14)
  // Excludes pass-through crisp typography (gAux.b < -0.5) and uses zero white-noise grain
  float contourStrength = max(uContourStrength, 0.14);
  if (contourStrength > 0.005 && passFlag < 0.5) {
    float dR = sampleNeighborContourDepth(vUv + vec2(texel.x * 1.25, 0.0), resolvedDepth);
    float dL = sampleNeighborContourDepth(vUv - vec2(texel.x * 1.25, 0.0), resolvedDepth);
    float dU = sampleNeighborContourDepth(vUv + vec2(0.0, texel.y * 1.25), resolvedDepth);
    float dD = sampleNeighborContourDepth(vUv - vec2(0.0, texel.y * 1.25), resolvedDepth);

    float maxDepthJump = max(
      max(abs(resolvedDepth - dR), abs(resolvedDepth - dL)),
      max(abs(resolvedDepth - dU), abs(resolvedDepth - dD))
    );

    float silhouetteEdge = smoothstep(0.14, 0.24, maxDepthJump);
    float edgeMod = mix(0.88, 0.70 + 0.42 * paperTex, uWarmPaper);
    float ink = silhouetteEdge * edgeMod * contourStrength * (1.0 - passFlag);
    vec3 inkCol = mix(vec3(0.032, 0.024, 0.026), vec3(0.095, 0.068, 0.052), uWarmPaper);
    col = mix(col, inkCol, clamp(ink * 0.74, 0.0, 0.74));
  }

  // Dual-radius Gaussian bloom (1/4 + 1/12 res) + 32-tap radial crepuscular light shafts
  vec3 bloomQ = texture(tBloomQuarter, vUv).rgb;
  vec3 bloomT = texture(tBloomTwelfth, vUv).rgb;
  vec3 rays = texture(tRays, vUv).rgb;
  col += (bloomQ * 0.56 + bloomT * 0.46) * uBloomStrength * (1.0 - passFlag);
  col += rays * uRayStrength * (1.0 - passFlag);

  // Subtle warm cold-press paper tint strictly in Watercolour mode (no hash2 grain)
  if (uWarmPaper > 0.01) {
    col *= mix(1.0, 0.96 + 0.07 * paperTex, uWarmPaper * 0.65);
  }

  // Exposure + shadow-floor-preserving saturation
  col *= uExposure;
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float satWeight = smoothstep(0.02, 0.14, luma);
  col = mix(vec3(luma), col, mix(1.0, uSaturation, satWeight));
  col = max(col, vec3(0.0));

  // Color-preserving tanh highlight shoulder (m > 0.59)
  float m = max(col.r, max(col.g, col.b));
  if (m > 0.59) {
    float k = 0.59 + 0.41 * tanh((m - 0.59) / 0.41);
    col *= k / m;
  }

  // Exact pass-through bypass restores crisp un-embossed typography
  vec3 passRaw = canvasGround * (1.0 - max(cov, clamp(rawSample.a, 0.0, 1.0))) + raw;
  col = mix(col, passRaw, passFlag);

  fragColor = vec4(linearToSrgb(col), 1.0);
}
`

function createPostTarget(width, height) {
  return new THREE.WebGLRenderTarget(Math.max(1, width), Math.max(1, height), {
    type: THREE.HalfFloatType,
    depthBuffer: false,
    stencilBuffer: false,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: false,
  })
}

/**
 * Prototype Noise-Free WebGL2 Dual-Target MRT Canvas Composer.
 * Mirrors PaintedCanvasComposer's 4x MSAA MRT + bloom + sun shafts + contour + tanh pipeline
 * while removing screen-space weave/grain/dryTooth over opaque 3D painted surfaces.
 */
export function ProtoCanvasComposer({
  sanctuaryAnchors = null,
  focusedSanctuaryId = null,
  portalStateRef = null,
}) {
  const { gl, scene, camera, size } = useThree()

  const yawTrackRef = useRef({ initialized: false, prevYaw: 0, accumYaw: 0 })
  const patchStateRef = useRef({ frameCount: 0, lastChildCount: -1, lastFocus: undefined })
  const tmpForward = useMemo(() => new THREE.Vector3(), [])
  const tmpProj = useMemo(() => new THREE.Vector3(), [])

  const pipeline = useMemo(() => {
    const dpr = gl.getPixelRatio()
    const w = Math.max(2, Math.floor(size.width * dpr))
    const h = Math.max(2, Math.floor(size.height * dpr))
    const maxSamples = gl.capabilities?.maxSamples ?? 0
    const samples = maxSamples >= 4 ? 4 : maxSamples

    const mrtTarget = new THREE.WebGLRenderTarget(w, h, {
      count: 2,
      type: THREE.HalfFloatType,
      samples,
      depthBuffer: true,
      stencilBuffer: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
    })

    const qw = Math.max(2, Math.floor(w / 4))
    const qh = Math.max(2, Math.floor(h / 4))
    const tw = Math.max(2, Math.floor(w / 12))
    const th = Math.max(2, Math.floor(h / 12))

    const bloomQuarterA = createPostTarget(qw, qh)
    const bloomQuarterB = createPostTarget(qw, qh)
    const bloomTwelfthA = createPostTarget(tw, th)
    const bloomTwelfthB = createPostTarget(tw, th)
    const rayTarget = createPostTarget(qw, qh)

    const weaveTex = createCanvasWeaveTexture(512, 4201)

    const quadGeo = new THREE.PlaneGeometry(2, 2)
    const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    const quadScene = new THREE.Scene()

    const extractMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLOOM_EXTRACT_FRAG,
      uniforms: {
        tColor: { value: mrtTarget.textures[0] },
        tAux: { value: mrtTarget.textures[1] },
        uThreshold: { value: 0.72 },
      },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    })

    const blurMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: GAUSSIAN_BLUR_FRAG,
      uniforms: {
        tInput: { value: null },
        uTexelStep: { value: new THREE.Vector2(1 / qw, 0) },
      },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    })

    const rayMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: LIGHT_SHAFTS_FRAG,
      uniforms: {
        tColor: { value: mrtTarget.textures[0] },
        tAux: { value: mrtTarget.textures[1] },
        uLightScreenPos: { value: new THREE.Vector2(0.5, 0.5) },
        uRayColor: { value: new THREE.Color('#ff9a52') },
        uRayActive: { value: 0.5 },
      },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    })

    const cu0 = protoPaintRuntimeRef.compositeUniforms
    const compositeMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: PROTO_COMPOSITE_FRAG,
      uniforms: {
        tColor: { value: mrtTarget.textures[0] },
        tAux: { value: mrtTarget.textures[1] },
        tWeave: { value: weaveTex },
        tBloomQuarter: { value: bloomQuarterA.texture },
        tBloomTwelfth: { value: bloomTwelfthA.texture },
        tRays: { value: rayTarget.texture },
        uResolution: { value: new THREE.Vector2(w, h) },
        uWeaveOffset: { value: new THREE.Vector2(0, 0) },
        uCanvas: { value: new THREE.Color(...cu0.uCanvas) },
        uWeaveStrength: { value: cu0.uWeaveStrength },
        uWeaveScale: { value: cu0.uWeaveScale },
        uImpastoRelief: { value: cu0.uImpastoRelief },
        uCreviceAO: { value: cu0.uCreviceAO },
        uCompositeGloss: { value: cu0.uCompositeGloss },
        uBloomStrength: { value: cu0.uBloomStrength },
        uRayStrength: { value: cu0.uRayStrength },
        uContourStrength: { value: cu0.uContourStrength },
        uSaturation: { value: cu0.uSaturation },
        uExposure: { value: cu0.uExposure },
        uWarmPaper: { value: cu0.uWarmPaper },
      },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    })

    const quadMesh = new THREE.Mesh(quadGeo, compositeMat)
    quadMesh.frustumCulled = false
    quadScene.add(quadMesh)

    return {
      mrtTarget,
      bloomQuarterA,
      bloomQuarterB,
      bloomTwelfthA,
      bloomTwelfthB,
      rayTarget,
      weaveTex,
      quadGeo,
      quadCam,
      quadScene,
      quadMesh,
      extractMat,
      blurMat,
      rayMat,
      compositeMat,
      dims: { w, h, qw, qh, tw, th },
    }
  }, [gl])

  useEffect(() => {
    const dpr = gl.getPixelRatio()
    const w = Math.max(2, Math.floor(size.width * dpr))
    const h = Math.max(2, Math.floor(size.height * dpr))
    const qw = Math.max(2, Math.floor(w / 4))
    const qh = Math.max(2, Math.floor(h / 4))
    const tw = Math.max(2, Math.floor(w / 12))
    const th = Math.max(2, Math.floor(h / 12))

    pipeline.mrtTarget.setSize(w, h)
    pipeline.bloomQuarterA.setSize(qw, qh)
    pipeline.bloomQuarterB.setSize(qw, qh)
    pipeline.bloomTwelfthA.setSize(tw, th)
    pipeline.bloomTwelfthB.setSize(tw, th)
    pipeline.rayTarget.setSize(qw, qh)
    pipeline.compositeMat.uniforms.uResolution.value.set(w, h)
    pipeline.dims = { w, h, qw, qh, tw, th }
  }, [gl, size.width, size.height, pipeline])

  useEffect(() => {
    return () => {
      pipeline.mrtTarget.dispose()
      pipeline.bloomQuarterA.dispose()
      pipeline.bloomQuarterB.dispose()
      pipeline.bloomTwelfthA.dispose()
      pipeline.bloomTwelfthB.dispose()
      pipeline.rayTarget.dispose()
      pipeline.weaveTex.dispose()
      pipeline.quadGeo.dispose()
      pipeline.extractMat.dispose()
      pipeline.blurMat.dispose()
      pipeline.rayMat.dispose()
      pipeline.compositeMat.dispose()
    }
  }, [pipeline])

  // Render priority 1 owns final WebGL2 MRT presentation in Blender v2 prototype mode
  useFrame((state, delta) => {
    const isDeterministic = Boolean(portalStateRef?.cameraOverride)
    const elapsed = isDeterministic ? 3.5 : state.clock.elapsedTime
    paintRuntimeRef.time = elapsed
    updateProtoPxScale(size.height, camera)

    const ps = patchStateRef.current
    const childCount = scene.children.length
    if (
      ps.frameCount === 0 ||
      ps.frameCount % 15 === 0 ||
      childCount !== ps.lastChildCount ||
      focusedSanctuaryId !== ps.lastFocus
    ) {
      patchSceneMaterialsForMRT(scene)
      ps.lastChildCount = childCount
      ps.lastFocus = focusedSanctuaryId
    }
    ps.frameCount++

    const camZ = camera.position.z
    paintRuntimeRef.portalCamZ = camZ
    if (portalStateRef) {
      const apertureR = Math.max(0, portalStateRef.portalApertureWorldRadius || 0)
      paintRuntimeRef.portalApertureRadius = apertureR
      paintRuntimeRef.portalClipActive = camZ > 0.25 && apertureR < 400 ? 1.0 : 0.0
    } else {
      paintRuntimeRef.portalClipActive = 0.0
    }

    // Keep shared atmosphere & Sanctuary Palette interpolation live for AtmosphereController & strokes
    stepPaintRuntime(delta, camera.position, sanctuaryAnchors, focusedSanctuaryId, isDeterministic)

    // Step recalibrated prototype Paint Style composite & stroke uniforms independently
    const { styleId, inkContours } = getPaintStyleState()
    stepProtoPaintRuntime(
      delta,
      styleId,
      inkContours,
      paintRuntimeRef.atmosphere.canvasGround,
      isDeterministic
    )

    tmpForward.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize()
    const yaw = Math.atan2(tmpForward.x, -tmpForward.z)
    const pitch = Math.asin(THREE.MathUtils.clamp(tmpForward.y, -0.999, 0.999))
    const track = yawTrackRef.current
    if (!track.initialized || isDeterministic) {
      track.prevYaw = yaw
      track.accumYaw = yaw
      track.initialized = true
    } else {
      let dYaw = yaw - track.prevYaw
      if (dYaw > Math.PI) dYaw -= Math.PI * 2
      if (dYaw < -Math.PI) dYaw += Math.PI * 2
      track.accumYaw += dYaw
      track.prevYaw = yaw
    }
    const focalScale = 0.5 * 1080.0 * (camera.projectionMatrix.elements[5] || 1.732)
    const cu = protoPaintRuntimeRef.compositeUniforms
    const weaveOffsetX = ((track.accumYaw * focalScale) / 512.0) * cu.uWeaveScale
    const weaveOffsetY = ((-pitch * focalScale) / 512.0) * cu.uWeaveScale

    if (camZ > 2.0) {
      tmpProj.set(0, 0, 0)
    } else {
      tmpProj.copy(camera.position).addScaledVector(paintRuntimeRef.sunDir, 220)
    }
    tmpProj.project(camera)
    const lightInFront = tmpProj.z < 1.0 && tmpProj.z > -1.0
    const lightScreenX = tmpProj.x * 0.5 + 0.5
    const lightScreenY = tmpProj.y * 0.5 + 0.5
    const offscreenDist = Math.hypot(lightScreenX - 0.5, lightScreenY - 0.5)
    const rayActive = lightInFront
      ? THREE.MathUtils.clamp(1.0 - THREE.MathUtils.smoothstep(offscreenDist, 0.55, 1.35), 0, 1)
      : 0.0

    const prevTarget = gl.getRenderTarget()
    const prevAutoClear = gl.autoClear
    const prevToneMapping = gl.toneMapping
    const prevBg = scene.background

    gl.autoClear = false
    gl.toneMapping = THREE.NoToneMapping

    // 1. Render main 3D scene into WebGL2 Dual-Target 4x MSAA MRT (gColor + gAux)
    scene.background = null
    gl.setRenderTarget(pipeline.mrtTarget)
    gl.setClearColor(0x000000, 0)
    gl.clear(true, true, false)
    gl.render(scene, camera)
    scene.background = prevBg

    const { qw, qh, tw, th } = pipeline.dims

    // 2. Bloom bright extract -> bloomQuarterA (1/4 res)
    pipeline.quadMesh.material = pipeline.extractMat
    gl.setRenderTarget(pipeline.bloomQuarterA)
    gl.render(pipeline.quadScene, pipeline.quadCam)

    // 3. Tight Gaussian bloom H & V (1/4 res)
    pipeline.quadMesh.material = pipeline.blurMat
    pipeline.blurMat.uniforms.tInput.value = pipeline.bloomQuarterA.texture
    pipeline.blurMat.uniforms.uTexelStep.value.set(1.2 / qw, 0)
    gl.setRenderTarget(pipeline.bloomQuarterB)
    gl.render(pipeline.quadScene, pipeline.quadCam)

    pipeline.blurMat.uniforms.tInput.value = pipeline.bloomQuarterB.texture
    pipeline.blurMat.uniforms.uTexelStep.value.set(0, 1.2 / qh)
    gl.setRenderTarget(pipeline.bloomQuarterA)
    gl.render(pipeline.quadScene, pipeline.quadCam)

    // 4. Wide Gaussian bloom H & V (1/12 res)
    pipeline.blurMat.uniforms.tInput.value = pipeline.bloomQuarterA.texture
    pipeline.blurMat.uniforms.uTexelStep.value.set(1.5 / tw, 0)
    gl.setRenderTarget(pipeline.bloomTwelfthB)
    gl.render(pipeline.quadScene, pipeline.quadCam)

    pipeline.blurMat.uniforms.tInput.value = pipeline.bloomTwelfthB.texture
    pipeline.blurMat.uniforms.uTexelStep.value.set(0, 1.5 / th)
    gl.setRenderTarget(pipeline.bloomTwelfthA)
    gl.render(pipeline.quadScene, pipeline.quadCam)

    // 5. 32-tap radial crepuscular light shafts -> rayTarget (1/4 res)
    pipeline.rayMat.uniforms.uLightScreenPos.value.set(lightScreenX, lightScreenY)
    pipeline.rayMat.uniforms.uRayColor.value.copy(paintRuntimeRef.rayColor)
    pipeline.rayMat.uniforms.uRayActive.value = rayActive
    pipeline.quadMesh.material = pipeline.rayMat
    gl.setRenderTarget(pipeline.rayTarget)
    gl.render(pipeline.quadScene, pipeline.quadCam)

    // 6. Final Noise-Free Painterly Canvas Composite -> screen
    const compU = pipeline.compositeMat.uniforms
    compU.uWeaveOffset.value.set(weaveOffsetX, weaveOffsetY)
    compU.uCanvas.value.copy(protoPaintRuntimeRef.canvasColor)
    compU.uWeaveStrength.value = cu.uWeaveStrength
    compU.uWeaveScale.value = cu.uWeaveScale
    compU.uImpastoRelief.value = cu.uImpastoRelief
    compU.uCreviceAO.value = cu.uCreviceAO
    compU.uCompositeGloss.value = cu.uCompositeGloss
    compU.uBloomStrength.value = cu.uBloomStrength
    compU.uRayStrength.value = cu.uRayStrength
    compU.uContourStrength.value = cu.uContourStrength
    compU.uSaturation.value = cu.uSaturation
    compU.uExposure.value = cu.uExposure
    compU.uWarmPaper.value = cu.uWarmPaper

    pipeline.quadMesh.material = pipeline.compositeMat
    gl.setRenderTarget(prevTarget)
    gl.render(pipeline.quadScene, pipeline.quadCam)

    gl.autoClear = prevAutoClear
    gl.toneMapping = prevToneMapping
  }, 1)

  return null
}
