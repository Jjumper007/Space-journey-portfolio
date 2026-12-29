// Thin Vanilla WebGL2 MRT Host for the Painted Ignition Blood WASM engine (v2 ABI).
// Zero external dependencies; zero-copy @repr(C) linear-memory ABI matching abi_types.blood.

import { EDITORIAL_ACTIONS, createEditorialProjector } from './editorial.js'
import { createPassThroughAtlas } from './pass_through_atlas.js'
import { createSoundEngine } from './sound_engine.js'

const ABI_MAGIC = 0x5049474e
const ABI_VERSION = 2

const ATLAS_BYTE_LEN = 8_388_608 // 2048 * 1024 * 4
const ATLAS_LOW_BYTE_LEN = 2_097_152 // 1024 * 512 * 4
const GRAD_BYTE_LEN = 1_048_576 // 1024 * 512 * 2 (RG8)
const GRAD_LOW_BYTE_LEN = 262_144 // 512 * 256 * 2 (RG8)
const WEAVE_BYTE_LEN = 1_048_576 // 512 * 512 * 4
const STRIP_VERTICES_FLOAT_LEN = 105 // 21 verts * 5 floats (6x2)
const STRIP_INDEX_COUNT = 72
const STRIP_LOD_VERTICES_FLOAT_LEN = 30 // 6 verts * 5 floats (2x1)
const STRIP_LOD_INDEX_COUNT = 12
const STROKE_FLOATS = 31
const STROKE_STRIDE_BYTES = 124
const MAX_DYNAMIC_STROKES = 512
const MAX_DYNAMIC_STROKE_FLOATS = MAX_DYNAMIC_STROKES * STROKE_FLOATS
const MAX_DRAW_BATCHES = 160
const STREAMED_SANCTUARY_STROKE_CAPACITY = 260_000

const PISB_MAGIC = 0x42534950 // "PISB"
const PISB_VERSION = 1
const PISB_HEADER_BYTES = 1072
const PISB_HEADER_WORDS = 268
const PISB_MAX_LAYERS = 16
const SANCTUARY_DESC_WORDS = 264
const SANCTUARY_LAYER_DESC_WORDS = 12
const SANCTUARY_SLUGS = [
  'origins',
  'tech',
  'python-ai',
  'aya',
  'datahelper',
  'valenhack',
  'data-science',
]
// Default One Thread tour visit order: origins, tech, python-ai, aya, data-science, valenhack, datahelper
const ONE_THREAD_TOUR_SANCTUARY_ORDER = [0, 1, 2, 3, 6, 5, 4]

const QUALITY_TIER_HIGH = 0
const QUALITY_TIER_BALANCED = 1
const QUALITY_TIER_LOW = 2
const TIER_NAMES = ['high', 'balanced', 'low']
const STYLE_NAMES = ['impasto', 'swirl', 'palette-knife', 'watercolour', 'gold-leaf']

const BLEND_OPAQUE = 0
const BLEND_TRANSLUCENT = 1
const BLEND_ADDITIVE = 2

const BATCH_FLAG_DEPTH_TEST = 1
const BATCH_FLAG_DEPTH_WRITE = 2
const BATCH_FLAG_PORTAL_CLIP = 4
const BATCH_FLAG_STRIP_2X1 = 8
const BATCH_FLAG_OPAQUE_SKY_BASE = 16
const BATCH_FLAG_DYNAMIC_SLICE = 32
const BATCH_FLAG_STREAMED_SANCTUARY = 64

const KEY_ACTION_NONE = 0
const KEY_ACTION_NEXT_STYLE = 1
const KEY_ACTION_STYLE_1 = 2
const KEY_ACTION_STYLE_2 = 3
const KEY_ACTION_STYLE_3 = 4
const KEY_ACTION_STYLE_4 = 5
const KEY_ACTION_STYLE_5 = 6

const GUARD_COARSE_POINTER = 1
const GUARD_REDUCED_MOTION = 2

const NAV_PHASE_ENTRY_CORRIDOR = 0

// v2 FramePlan word layout (4-byte words; matches abi_types.blood verbatim)
const INPUT_WORDS = 20
const MANIFEST_WORDS = 32
const BUFFER_PTRS_WORDS = 12
const ACTION_NONE = 0
const ACTION_TRIGGER_PULSE = 1
const ACTION_STEP_STOP = 4
const ACTION_POINTER_CLICK_3D = 10
const POINTER_CLICK_MAX_TRAVEL_PX = 6
const GLIDER_DYNAMIC_MOTE_OFFSET = 84
const SPATIAL_GRAPHS_DYNAMIC_OFFSET = 180
const RIBBON_VERT_STRIDE_BYTES = 36 // 9 floats: pos(3), tan(3), side, arc_l, arc_u

const PLAN_TOTAL_WORDS = 8416
const PLAN_BATCH_COUNT_WORD = 180
const PLAN_ACTIVE_STYLE_ID_WORD = 181
const PLAN_NAV_PHASE_WORD = 182
const PLAN_DYNAMIC_STROKE_COUNT_WORD = 183
const PLAN_PASS_THROUGH_QUAD_COUNT_WORD = 184
const PLAN_ACTIVE_SANCTUARY_WORD = 185
const PLAN_ACTIVE_ACT_WORD = 186
const PLAN_CLEAN_CANVAS_WORD = 187
const PLAN_HOVERED_TARGET_WORD = 188
const PLAN_ACTIVE_CASE_MODE_WORD = 189
const PLAN_SHOT_READY_WORD = 190
const PLAN_AUDIO_FLAGS_WORD = 191
const PLAN_TIMELINE_PROGRESS_WORD = 192
const PLAN_INTRO_DISMISS_WORD = 193
const PLAN_RAY_STEP_COUNT_WORD = 195
const PLAN_AUDIO_ENVELOPES_WORD = 196
const PLAN_THREAD_UNIFORMS_WORD = 204
const PLAN_RESERVED_HDR_WORD = 220
const PLAN_BATCHES_START_WORD = 224
const DRAW_BATCH_WORDS = 32
const MAX_PASS_THROUGH_QUADS = 192
const PASS_THROUGH_QUAD_WORDS = 16
const PASS_THROUGH_QUAD_STRIDE_BYTES = 64
const PLAN_PASS_THROUGH_QUADS_START_WORD = 5344

const CLEAR_ZERO = new Float32Array([0, 0, 0, 0])
const CLEAR_DEPTH_ONE = new Float32Array([1])

// ============================================================================
// GLSL ES 3.00 Shaders (Painted Ignition Stroke Cloud & 6-Pass MRT Composer)
// ============================================================================

const STROKE_CLOUD_VERTEX = `#version 300 es
precision highp float;

layout(location = 0) in vec3 position;
layout(location = 1) in vec2 uv;
layout(location = 2) in vec4 aPosPart;
layout(location = 3) in vec4 aDirLen;
layout(location = 4) in vec4 aNormWid;
layout(location = 5) in vec4 aColEmit;
layout(location = 6) in vec4 aStyle;
layout(location = 7) in vec4 aReveal;
layout(location = 8) in vec4 aShape;
layout(location = 9) in vec3 aCurvature;

uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
uniform vec3 cameraPosition;

uniform float uTime;
uniform float uAwaken;
uniform float uAwakenAge;
uniform float uDabScale;
uniform float uSwirlAmp;
uniform float uTwoTone;
uniform float uInkLine;
uniform float uIrisRadius;
uniform float uRetractRadius;
uniform float uRevealHead;
uniform float uOpacity;
uniform float uSkyPaletteTint;
uniform float uPxScale;
uniform vec2 uPointerNdc;
uniform vec2 uPointerVel;
uniform float uPointerInfluence;

uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uFogHeight;
uniform vec3 uUnderDark;
uniform vec3 uUnderLight;

uniform vec4 uPointLightPos[8];
uniform vec4 uPointLightCol[8];

out vec2 vUv;
out vec3 vCol;
out vec3 vCol2;
out vec3 vUnderCol;
out vec3 vWorldPos;
out vec3 vN;
out vec3 vT;
out vec3 vB;
out float vDist;
out float vEmit;
out float vBrush;
out float vSeed;
out float vProg;
out float vWet;
out float vFogAmt;
out float vAlphaMul;
out float vPointerWake;
out float vScreenBodyK;
out float vSunVis;
flat out int vFlags;

vec3 warmCoolSplit(vec3 c, float seed) {
  float dir = seed > 0.5 ? 1.0 : -1.0;
  vec3 shift = dir > 0.0
    ? vec3(0.14, 0.04, -0.10)
    : vec3(-0.08, 0.03, 0.14);
  return max(c * (1.0 + shift) + shift * 0.04, vec3(0.0));
}

void main() {
  float u = position.x;
  float v = position.y;

  int flags = int(aStyle.w + 0.5);
  int facing = flags & 3;
  bool isUnlit = ((flags >> 2) & 1) == 1;
  bool noFog = ((flags >> 3) & 1) == 1;
  int motion = (flags >> 4) & 3;
  bool isPop = ((flags >> 8) & 1) == 1;
  bool isDome = ((flags >> 11) & 1) == 1;

  float seed = aStyle.x;
  float brushIdx = aStyle.y;
  float pressure = aStyle.z;

  float delay = aReveal.x;
  float growSpan = max(0.02, aReveal.y);
  float ao = aReveal.z;
  float sunVis = clamp(aCurvature.z, 0.0, 1.0);

  float bend = aShape.x;
  float lift = aShape.y;
  float sway = aShape.z;
  float aux = aShape.w;

  // Paint Front awakening progression + wet edge decay
  float head = uAwaken * (1.0 + growSpan);
  float prog = clamp((head - delay) / growSpan, 0.0, 1.0);
  float ageFromAwaken = max(0.0, uAwakenAge - delay * 2.2);
  float wet = prog > 0.001 ? exp(-ageFromAwaken / 2.5) * smoothstep(0.0, 0.25, prog) : 0.0;

  float threadVis = 1.0;
  if (uRevealHead < 1.45) {
    float partU = aPosPart.w;
    threadVis = 1.0 - smoothstep(uRevealHead - 0.14, uRevealHead + 0.03, partU);
  }

  vec3 anchorW = (modelMatrix * vec4(aPosPart.xyz, 1.0)).xyz;
  vec3 dirW = normalize(mat3(modelMatrix) * aDirLen.xyz);
  vec3 normW = normalize(mat3(modelMatrix) * aNormWid.xyz);

  float len = aDirLen.w * uDabScale;
  float wid = aNormWid.w * uDabScale;

  if (uRetractRadius > 0.01) {
    float rOrigin = length(anchorW.xy);
    float retractMask = smoothstep(uRetractRadius - 1.5, uRetractRadius + 1.5, rOrigin);
    threadVis *= retractMask;
  }

  float irisRimBoost = 0.0;
  if (uIrisRadius > 0.01) {
    float rXY = length(anchorW.xy);
    float swirlPerturb = sin(atan(anchorW.y, anchorW.x) * 3.0 + seed * 6.2831 - uTime * 0.9) * 0.65;
    float effIris = max(0.0, uIrisRadius + swirlPerturb * smoothstep(0.1, 1.2, uIrisRadius));
    float irisMask = smoothstep(effIris * 0.62, effIris * 1.08 + 0.45, rXY);
    threadVis *= irisMask;
    float rimDelta = (rXY - effIris) / max(1.0, uIrisRadius * 0.22 + 0.9);
    irisRimBoost = exp(-rimDelta * rimDelta * 2.6) * smoothstep(0.05, 0.8, uIrisRadius) * (1.0 - smoothstep(11.5, 14.5, uIrisRadius));
  }

  // Motion modulation (wind sway, Van Gogh swirl drift, water/electric pulse)
  if (motion == 1) {
    float ph = uTime * (1.1 + sway) + seed * 6.2831 + anchorW.x * 0.18 + anchorW.z * 0.15;
    anchorW += vec3(sin(ph), cos(ph * 0.7) * 0.35, cos(ph * 0.9)) * (0.14 * uSwirlAmp * (0.4 + u * 0.6));
  } else if (motion == 2) {
    float ph = uTime * (0.45 + abs(sway)) + seed * 6.2831;
    bend += sin(ph) * 0.12 * uSwirlAmp;
    if (!isDome && facing != 3) {
      anchorW += dirW * sin(ph * 0.6) * 0.08 * uSwirlAmp;
    }
  } else if (motion == 3) {
    float snap = floor(uTime * 10.0 + seed * 19.0);
    float jag = fract(sin(snap * 12.9898 + u * 78.233) * 43758.5453) * 2.0 - 1.0;
    anchorW += normW * jag * (0.18 * (0.3 + abs(sway))) * sin(u * 3.14159);
  }

  if (isPop && uAwaken < 0.999) {
    float popScale = smoothstep(0.0, 0.35, prog);
    len *= mix(0.25, 1.0, popScale);
    wid *= mix(0.25, 1.0, popScale);
  }

  vec3 toCamVec = cameraPosition - anchorW;
  float dist = max(0.001, length(toCamVec));
  vec3 toCam = toCamVec / dist;

  float nearThin = isDome ? 1.0 : smoothstep(0.12, 0.60, dist / max(len, 0.05));
  wid *= mix(0.28, 1.0, nearThin);

  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);

  float pointerWake = 0.0;
  if (isDome && uPointerInfluence > 0.001) {
    vec4 anchorClip = projectionMatrix * viewMatrix * vec4(anchorW, 1.0);
    if (anchorClip.w > 0.001) {
      vec2 anchorNdc = anchorClip.xy / anchorClip.w;
      vec2 deltaNdc = anchorNdc - uPointerNdc;
      float ndcDist = length(deltaNdc);
      float radial = exp(-ndcDist * ndcDist * 6.5) * smoothstep(0.75, 0.08, ndcDist);
      float velMag = length(uPointerVel);
      float energy = uPointerInfluence * (0.42 + 0.58 * clamp(velMag * 0.55, 0.0, 1.0));
      pointerWake = clamp(radial * energy, 0.0, 1.0);

      if (pointerWake > 0.001) {
        vec2 dirFromPtr = ndcDist > 0.002 ? (deltaNdc / ndcDist) : vec2(1.0, 0.0);
        vec2 swirl2d = vec2(-dirFromPtr.y, dirFromPtr.x);
        vec2 velDir = velMag > 0.04 ? (uPointerVel / velMag) : swirl2d;
        float velWeight = clamp(velMag * 0.48, 0.0, 0.72);
        vec2 flow2d = normalize(mix(swirl2d, velDir, velWeight) + vec2(0.0001, 0.0));

        vec3 flowW = camRight * flow2d.x + camUp * flow2d.y;
        vec3 viewDir = -toCam;
        flowW = flowW - viewDir * dot(flowW, viewDir);
        float flowLen = length(flowW);
        if (flowLen > 0.001) {
          flowW /= flowLen;
          float styleFlow = mix(1.0, 1.32, clamp(uSwirlAmp, 0.0, 1.0));
          dirW = normalize(mix(dirW, flowW, pointerWake * 0.24 * styleFlow));
          bend += (dot(flowW, cross(viewDir, dirW)) * 0.22 + 0.06 * sin(uTime * 1.4 + seed * 6.2831)) * pointerWake;
          float dispMag = dist * 0.0095 * pointerWake * styleFlow;
          anchorW += flowW * dispMag * (0.45 + 0.55 * u);
        }
      }
    }
  }

  vec3 tangentW = dirW;
  vec3 sideW;
  vec3 surfN = normW;
  vec3 worldPos;

  float uCentered = u - 0.5;
  float curveOffset = bend * len * (0.25 - uCentered * uCentered) * 2.0;
  float lat = v * wid + curveOffset;

  if (facing == 3) {
    float theta = aux + uTime * sway * (0.55 + uSwirlAmp * 0.75);
    float arcAng = len / max(0.15, lift);
    float localAng = theta + uCentered * arcAng;
    vec3 radialDir = normalize(camRight * cos(localAng) + camUp * sin(localAng));
    tangentW = normalize(-camRight * sin(localAng) + camUp * cos(localAng));
    sideW = radialDir;
    surfN = toCam;
    worldPos = anchorW + radialDir * (lift + lat);
  } else if (facing == 2) {
    float ang = aux + seed * 6.28318 + uTime * sway * 0.25;
    float ca = cos(ang);
    float sa = sin(ang);
    tangentW = normalize(camRight * ca + camUp * sa);
    sideW = normalize(-camRight * sa + camUp * ca);
    surfN = toCam;
    worldPos = anchorW + tangentW * (uCentered * len) + sideW * lat;
  } else if (facing == 1) {
    // Surface-conforming curved 6x2 strip with monotonic physical normal lift
    float pLift = pressure > 0.0 ? (0.036 * pressure / (pressure + 0.22)) : 0.0;
    float totalLift = lift + pLift;

    vec3 s = cross(normW, dirW);
    float sLen = length(s);
    sideW = sLen > 0.001
      ? s / sLen
      : normalize(cross(abs(normW.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), normW));
    tangentW = normalize(cross(sideW, normW));

    float kAlong = clamp(aCurvature.x, -1.35 / max(len, 0.05), 1.35 / max(len, 0.05));
    float kAcross = clamp(aCurvature.y, -1.35 / max(wid, 0.05), 1.35 / max(wid, 0.05));

    float xAlong = uCentered * len;
    float yAcross = lat;
    float curvDrop = -0.5 * (kAlong * xAlong * xAlong + kAcross * yAcross * yAcross);

    worldPos = anchorW + normW * (totalLift + curvDrop) + tangentW * xAlong + sideW * yAcross;
    surfN = normalize(normW + tangentW * (kAlong * xAlong) + sideW * (kAcross * yAcross));
  } else {
    // facing == 0: anchored ribbon along dirW
    vec3 s = cross(dirW, toCam);
    float sLen = length(s);
    if (sLen < 0.002) {
      s = cross(dirW, camUp);
      sLen = max(0.001, length(s));
    }
    sideW = s / sLen;
    tangentW = dirW;
    surfN = normalize(cross(sideW, tangentW));
    if (dot(surfN, toCam) < 0.0) surfN = -surfN;
    worldPos = anchorW + tangentW * (uCentered * len) + sideW * lat;
  }

  // Screen-size relief & specular attenuation prevents sub-pixel sparkle on distant / narrow strokes
  float bodyK = clamp((wid * uPxScale / max(dist, 1e-3)) / 9.0, 0.28, 1.0);

  vec3 pigment = aColEmit.rgb;
  float emit = aColEmit.w;

  float luma = dot(pigment, vec3(0.299, 0.587, 0.114));
  vec3 underCol = mix(uUnderDark, uUnderLight, clamp(luma * 1.15 * ao * (0.65 + 0.35 * sunVis), 0.0, 1.0));

  vec3 litCol = pigment;
  if (!isUnlit) {
    float ndl = dot(surfN, uSunDir);
    float pool = 0.86 + 0.20 * sin(anchorW.x * 0.08 + uTime * 0.14) * cos(anchorW.z * 0.07 - uTime * 0.11);

    // Blender EEVEE Sanctuary_SkyFill + cool hemisphere ambient fill (occluded by contact AO)
    vec3 coolSkyFill = clamp(uSkyColor * 2.4 + vec3(0.18, 0.22, 0.30), 0.0, 1.0);
    vec3 groundBounce = clamp(uGroundColor * 1.6 + uSkyColor * 0.6 + vec3(0.05, 0.05, 0.07), 0.0, 1.0);
    vec3 hemi = mix(groundBounce, coolSkyFill, surfN.y * 0.5 + 0.5);
    vec3 oppFillDir = normalize(vec3(-uSunDir.x, 0.62, -uSunDir.z * 0.5 - 0.35));
    float oppFill = clamp(dot(surfN, oppFillDir) * 0.5 + 0.5, 0.0, 1.0);
    vec3 ambientLight = (hemi * 0.36 + coolSkyFill * (0.14 * oppFill)) * ao;

    // Blender EEVEE Sanctuary_Sun crisp direct sun term gated 100% by directional sunVis
    float directDiff = pow(clamp((ndl + 0.08) / 1.08, 0.0, 1.0), 0.95);
    vec3 directSun = uSunColor * (1.26 * directDiff * pool * sunVis);

    vec3 pointLightAccum = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float invRangeSq = uPointLightPos[i].w;
      if (invRangeSq <= 0.0) continue;
      vec3 toL = uPointLightPos[i].xyz - anchorW;
      float d2 = dot(toL, toL);
      float atten = clamp(1.0 - d2 * invRangeSq, 0.0, 1.0);
      atten = atten * atten;
      if (atten > 0.001) {
        vec3 lDir = toL * inversesqrt(max(d2, 0.0001));
        float pWrap = clamp((dot(surfN, lDir) + 0.55) / 1.55, 0.0, 1.0);
        pointLightAccum += uPointLightCol[i].rgb * uPointLightCol[i].w * atten * pWrap;
      }
    }

    float rim = isDome ? 0.0 : pow(clamp(1.0 - abs(dot(surfN, toCam)), 0.0, 1.0), 3.2) * (0.04 * sunVis);
    litCol = pigment * (ambientLight + directSun + pointLightAccum * (ao * mix(0.22, 1.0, sunVis))) + uSunColor * rim;
  }

  if (emit > 0.0) {
    litCol += pigment * emit;
  }
  if (irisRimBoost > 0.001) {
    litCol += vec3(1.55, 0.46, 0.10) * irisRimBoost * 0.9;
  }

  if (uSkyPaletteTint > 0.001 && isDome) {
    vec3 palTint = mix(uFogColor, uSkyColor, 0.65) + uSunColor * 0.06;
    float baseLuma = max(0.004, dot(litCol, vec3(0.2126, 0.7152, 0.0722)));
    float tintLuma = max(0.004, dot(palTint, vec3(0.2126, 0.7152, 0.0722)));
    vec3 chromaMatched = palTint * clamp(baseLuma / tintLuma, 0.45, 1.35);
    litCol = mix(litCol, chromaMatched, uSkyPaletteTint);
  }

  float fogAmt = 0.0;
  if (!noFog && !isDome) {
    float heightFactor = exp(-max(0.0, anchorW.y + 18.0) / max(8.0, uFogHeight));
    fogAmt = clamp(1.0 - exp(-dist * uFogDensity * (0.45 + 0.55 * heightFactor)), 0.0, 0.78);
  }

  vUv = vec2(u, v + 0.5);
  vCol = litCol;
  vCol2 = warmCoolSplit(litCol, seed);
  vUnderCol = underCol;
  vWorldPos = worldPos;
  vN = surfN;
  vT = tangentW;
  vB = sideW;
  vDist = dist;
  vEmit = emit + irisRimBoost * 0.6;
  vBrush = brushIdx;
  vSeed = seed;
  vProg = prog;
  vWet = wet;
  vFogAmt = fogAmt;
  float longRibbonNearFade = (!isDome && facing == 0 && len > 2.2) ? smoothstep(5.5, 13.5, dist) : 1.0;
  vAlphaMul = threadVis * uOpacity * (isDome ? 1.0 : smoothstep(0.03, 0.14, nearThin)) * longRibbonNearFade;
  vPointerWake = pointerWake;
  vScreenBodyK = bodyK;
  vSunVis = sunVis;
  vFlags = flags;

  vec4 clipPos = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
  // On facing == 1 (SURFACE), rely purely on monotonic physical normal lift (no discrete clipPos.z nudge)
  if (facing != 1) {
    clipPos.z -= (aReveal.w - 1.0) * 0.00018 * clipPos.w;
  }
  gl_Position = clipPos;
}
`

const STROKE_CLOUD_FRAGMENT = `#version 300 es
precision highp float;

uniform vec3 cameraPosition;

uniform sampler2D uBrush;
uniform sampler2D uBrushGrad;
uniform vec2 uInvAtlasSize;
uniform float uTime;
uniform float uHeight;
uniform float uRelief;
uniform float uMicro;
uniform float uGloss;
uniform float uTwoTone;
uniform float uStreak;
uniform float uWash;
uniform float uKnifeBias;
uniform float uGoldBoost;
uniform float uAwaken;
uniform float uIsAdditive;
uniform float uIsTranslucent;
uniform float uOpaqueSkyBase;

uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
uniform vec3 uFogColor;

uniform float uPortalClipActive;
uniform float uPortalApertureRadius;
uniform float uPortalCamZ;
uniform float uSkyPortalMode;
uniform vec2 uPointerNdc;
uniform vec2 uPointerVel;
uniform float uPointerInfluence;

in vec2 vUv;
in vec3 vCol;
in vec3 vCol2;
in vec3 vUnderCol;
in vec3 vWorldPos;
in vec3 vN;
in vec3 vT;
in vec3 vB;
in float vDist;
in float vEmit;
in float vBrush;
in float vSeed;
in float vProg;
in float vWet;
in float vFogAmt;
in float vAlphaMul;
in float vPointerWake;
in float vScreenBodyK;
in float vSunVis;
flat in int vFlags;

layout(location = 0) out vec4 gColor;
layout(location = 1) out highp vec4 gAux;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

void tipUvBounds(float brushIndex, vec2 localUv, out vec2 atlasUv, out vec2 tipMin, out vec2 tipMax) {
  float idx = clamp(floor(brushIndex + 0.5), 0.0, 15.0);
  float col = mod(idx, 4.0);
  float row = floor(idx * 0.25);
  vec2 tipBase = vec2(col, row) * 0.25;
  // Resolution-independent half-texel clamp inside each 4x4 Brush Tip tile
  tipMin = tipBase + 0.5 * uInvAtlasSize;
  tipMax = tipBase + vec2(0.25) - 0.5 * uInvAtlasSize;
  vec2 insetUv = clamp(localUv, vec2(0.002, 0.004), vec2(0.998, 0.996));
  atlasUv = clamp(tipBase + insetUv * 0.25, tipMin, tipMax);
}

void main() {
  int body = (vFlags >> 6) & 3;
  bool isSolid = ((vFlags >> 9) & 1) == 1;
  bool isDome = ((vFlags >> 11) & 1) == 1;
  bool portalClip = ((vFlags >> 12) & 1) == 1;
  bool isOpaqueSkyBase = (uOpaqueSkyBase > 0.5) && isDome && isSolid;

  if (!isOpaqueSkyBase && vAlphaMul < 0.01) discard;

  if (!isOpaqueSkyBase && portalClip && uPortalClipActive > 0.5 && uPortalCamZ > 0.25 && vWorldPos.z < 0.0) {
    float denom = max(0.0001, uPortalCamZ - vWorldPos.z);
    float tPlane = uPortalCamZ / denom;
    vec2 hitXY = mix(cameraPosition.xy, vWorldPos.xy, tPlane);
    if (length(hitXY) > uPortalApertureRadius) discard;
  }

  if (!isOpaqueSkyBase && uSkyPortalMode > 0.5) {
    bool isExteriorSky = uSkyPortalMode < 1.5;
    if (uPortalCamZ > 0.25) {
      bool portalOpen = uPortalApertureRadius > 0.05;
      bool inFrontOfPortal = vWorldPos.z < 0.0 && vWorldPos.z < uPortalCamZ;
      bool insideIris = false;
      if (portalOpen && inFrontOfPortal) {
        float denom = max(0.0001, uPortalCamZ - vWorldPos.z);
        float tPlane = uPortalCamZ / denom;
        vec2 hitXY = mix(cameraPosition.xy, vWorldPos.xy, tPlane);
        insideIris = length(hitXY) <= uPortalApertureRadius;
      }
      if (isExteriorSky && insideIris) discard;
      if (!isExteriorSky && !insideIris) discard;
    } else if (isExteriorSky && uPortalApertureRadius > 0.05 && vWorldPos.z < 0.0) {
      discard;
    }
  }

  float effectiveBrush = vBrush;
  if (uKnifeBias > 0.5 && vBrush < 8.0) {
    effectiveBrush = mod(vBrush, 2.0) < 0.5 ? 8.0 : 9.0;
  }

  vec2 atlasUv;
  vec2 tipMin;
  vec2 tipMax;
  tipUvBounds(effectiveBrush, vUv, atlasUv, tipMin, tipMax);
  vec3 b = texture(uBrush, atlasUv).rgb;

  vec2 knifeUv = atlasUv;
  bool blendKnife = (uKnifeBias > 0.01 && uKnifeBias <= 0.5 && vBrush < 8.0);
  if (blendKnife) {
    vec2 kMin;
    vec2 kMax;
    tipUvBounds(8.0, vUv, knifeUv, kMin, kMax);
    vec3 bk = texture(uBrush, knifeUv).rgb;
    b = mix(b, bk, uKnifeBias * 2.0);
  }

  float a = isOpaqueSkyBase ? 1.0 : (b.g * vAlphaMul);

  // Watercolour wash pigment variation:
  // On opaque alphaToCoverage strokes, keep solid-core alpha intact (zero MSAA screen-door dithering)
  // and express granulation / wet-edge pooling cleanly through pigment value & chroma.
  float washAmt = uWash;
  float rim = 1.0 - smoothstep(0.15, 0.85, b.g);
  float washBlotch = 1.0;
  if (washAmt > 0.01) {
    float gran = noise2(vUv * vec2(7.5, 3.8) + vec2(vSeed * 31.7, vSeed * 17.3));
    float gran2 = noise2(vUv * vec2(15.0, 7.5) - vec2(vSeed * 11.1, vSeed * 23.9));
    washBlotch = 0.84 + 0.30 * (gran * 0.65 + gran2 * 0.35);
    if (uIsTranslucent > 0.5 && !isOpaqueSkyBase) {
      float alphaWashWeight = (isDome && isSolid && uSkyPortalMode > 1.5) ? 0.12 : 1.0;
      a *= mix(1.0, clamp(washBlotch * (0.78 + 0.30 * rim), 0.25, 1.0), washAmt * alphaWashWeight);
    }
  }

  if (!isOpaqueSkyBase && a < 0.06) discard;

  // Underpainting -> Paint Front bristle-tip draw reveal
  float front = vUv.x + (b.b - 0.5) * 0.14;
  float revealed = uAwaken >= 0.995
    ? 1.0
    : smoothstep(front - 0.08, front + 0.06, vProg);
  float wf = uAwaken >= 0.995
    ? 0.0
    : exp(-pow((vProg - front) / 0.09, 2.0)) * smoothstep(0.02, 0.14, vProg) * (1.0 - smoothstep(0.92, 1.0, vProg));
  float wet = clamp(vWet + wf * 0.85, 0.0, 1.0);

  // Two-tone pigment split & subtle coherent bristle streak variation
  vec3 fullCol = mix(vCol, vCol2, smoothstep(0.50, 0.82, b.b) * uTwoTone);
  fullCol *= 1.0 + (b.b - 0.5) * uStreak;

  if (washAmt > 0.01) {
    fullCol *= mix(1.0, washBlotch, washAmt * 0.55);
    fullCol *= 1.0 - 0.28 * rim * washAmt;
  }

  vec3 col = mix(vUnderCol * (0.86 + 0.28 * b.b), fullCol, revealed);
  col += fullCol * wf * 0.40 + vec3(0.28, 0.24, 0.18) * wf * 0.26;

  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vWorldPos);
  if (dot(N, V) < 0.0) N = -N;

  float bodyK = vScreenBodyK;
  float sunVis = clamp(vSunVis, 0.0, 1.0);
  float reliefScale = uRelief * (1.0 - washAmt * 0.72) * mix(0.45, 1.0, bodyK);

  // 0 extra relief fetches on Painted Sky Dome (isDome == true);
  // 1 pre-baked half-res RG8 uBrushGrad lookup for foreground relief (!isDome).
  if (!isDome && reliefScale > 0.01 && uIsAdditive < 0.5) {
    vec2 gradRaw = texture(uBrushGrad, atlasUv).rg;
    if (blendKnife) {
      gradRaw = mix(gradRaw, texture(uBrushGrad, knifeUv).rg, uKnifeBias * 2.0);
    }
    vec2 dh = gradRaw * (255.0 / 127.0) - (128.0 / 127.0);

    float hx = dh.x * reliefScale;
    float hy = dh.y * reliefScale * 0.5;
    vec3 perturbed = normalize(N - normalize(vT) * hx - normalize(vB) * hy);

    float microDiff = (dot(perturbed, uSunDir) - dot(N, uSunDir)) * uMicro * mix(0.28, 1.0, sunVis);
    col *= max(0.42, 1.0 + microDiff);

    // Wet Blinn-Phong sun specular sheen gated by direct sunVis and attenuated by bodyK
    vec3 H = normalize(uSunDir + V);
    float shininess = mix(28.0, 68.0, wet);
    float spec = pow(max(dot(perturbed, H), 0.0), shininess) * uGloss * (0.35 + 0.95 * wet) * b.r * bodyK * sunVis;
    col += uSunColor * spec * 0.52;
    N = perturbed;
  }

  // Warm grazing backlight rim restricted strictly to sunlit vertical/curved silhouettes
  if (!isDome && uIsAdditive < 0.5) {
    float ndv = abs(dot(N, V));
    float grazing = pow(clamp(1.0 - ndv, 0.0, 1.0), 2.4);
    float backBias = 0.45 + 0.55 * clamp(-dot(N, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
    vec3 warmRimTint = mix(vec3(1.0, 0.82, 0.58), uSunColor, 0.55);
    float rimStyleScale = mix(1.0, 0.78, washAmt);
    float vertMask = 1.0 - smoothstep(0.45, 0.82, abs(N.y));
    float lumaMask = clamp(dot(col, vec3(0.299, 0.587, 0.114)) * 3.2, 0.06, 1.0);
    float rimEnergy = grazing * backBias * (0.32 + 0.68 * revealed) * rimStyleScale * (0.08 + 0.92 * sunVis) * vertMask * lumaMask;
    col += warmRimTint * rimEnergy * 0.22;
  }

  // Gold Leaf metallic reflection (body == 3 or luminous accents under Gold Leaf style)
  float goldWeight = body == 3
    ? (0.65 + 0.35 * uGoldBoost)
    : (uGoldBoost > 0.45 && vEmit > 0.15 ? (uGoldBoost - 0.45) * 1.15 : 0.0);

  if (goldWeight > 0.01 && uIsAdditive < 0.5) {
    vec3 R = reflect(-V, N);
    float skyLand = smoothstep(-0.25, 0.45, R.y);
    vec3 goldSky = vec3(1.18, 0.92, 0.48);
    vec3 goldLand = vec3(0.46, 0.28, 0.08);
    vec3 giltRefl = mix(goldLand, goldSky, skyLand);
    vec3 H = normalize(uSunDir + V);
    float metalFlash = pow(max(dot(N, H), 0.0), 14.0) * 1.65 * bodyK * sunVis;
    vec3 giltCol = giltRefl * (0.72 + 0.32 * b.r) + vec3(1.35, 1.02, 0.46) * metalFlash;
    col = mix(col, giltCol, clamp(goldWeight * revealed, 0.0, 0.92));
  }

  if (isDome && uPointerInfluence > 0.001 && vPointerWake > 0.001) {
    float velBoost = 0.55 + 0.45 * clamp(length(uPointerVel) * 0.45, 0.0, 1.0);
    float ridge = smoothstep(0.28, 0.88, b.r) * (0.65 + 0.35 * b.b);
    float oilSheen = ridge * mix(0.22, 0.52, clamp(uGloss, 0.0, 1.0)) * (1.0 - washAmt * 0.78);
    float washBloom = (0.35 + 0.65 * (1.0 - rim)) * washAmt * 0.14;
    float shimmer = clamp(vPointerWake * velBoost * (oilSheen + washBloom), 0.0, 0.16);
    vec3 shimmerTint = mix(
      mix(uSkyColor * 1.45 + vec3(0.08, 0.10, 0.14), uSunColor * 0.72 + vec3(0.18, 0.15, 0.11), 0.42),
      vec3(0.95, 0.76, 0.40),
      clamp(uGoldBoost * 0.55, 0.0, 0.55)
    );
    if (uIsAdditive < 0.5) {
      col += shimmerTint * shimmer * (0.35 + 0.65 * (1.0 - washAmt * 0.5));
    } else {
      col *= 1.0 + shimmer * 0.55;
    }
  }

  if (uIsAdditive < 0.5 && vFogAmt > 0.001) {
    col = mix(col, uFogColor, vFogAmt);
  }

  if (uIsAdditive > 0.5) {
    gColor = vec4(col * a, 0.0);
    gAux = vec4(0.0);
    return;
  }

  float bodyWeight = isSolid ? 1.08 : (body == 3 ? 1.22 : (body == 1 ? 0.78 : 1.0));
  // Attenuate gAux.r paintHeight by bodyK so distant/foreshortened strokes fuse smoothly
  float paintHeight = clamp(b.r * uHeight * bodyWeight * bodyK * (0.45 + 0.55 * revealed), 0.0, 2.0);
  paintHeight *= isDome ? 0.09 : 1.0;

  float logDepth = isDome ? 1.0 : clamp(log2(1.0 + vDist) / 11.0, 0.01, 0.92);
  float emitOut = max(0.0, vEmit * revealed + wf * 0.45 + (body == 3 ? 0.25 * goldWeight : 0.0));

  gColor = vec4(col, a);
  gAux = vec4(paintHeight, logDepth, emitOut, uIsTranslucent > 0.5 ? a : 1.0);
}
`

const FULLSCREEN_VERT = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  float x = float((gl_VertexID & 1) << 2) - 1.0;
  float y = float((gl_VertexID & 2) << 1) - 1.0;
  vUv = vec2(x, y) * 0.5 + 0.5;
  gl_Position = vec4(x, y, 0.0, 1.0);
}
`

const ONE_THREAD_RIBBON_VERTEX = `#version 300 es
precision highp float;

layout(location = 0) in vec3 position;
layout(location = 1) in vec3 aTangent;
layout(location = 2) in float aSideSign;
layout(location = 3) in float aArcLength;
layout(location = 4) in float aArcU;

uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
uniform vec3 cameraPosition;

uniform float uTime;
uniform float uRadius;
uniform float uMinPx;
uniform vec3 uRayOrigin;
uniform vec3 uRayDir;
uniform float uCursorActive;
uniform float uCursorEnergy;
uniform float uHeadL;

out vec3 vWorld;
out float vSide;
out float vArcL;
out float vArcU;
out float vPluck;

void main() {
  vec3 center = position;
  vec3 tang = normalize(aTangent);

  // Ringing-string cursor pluck perpendicular displacement
  float pluckAmt = 0.0;
  if (uCursorActive > 0.001) {
    vec3 rel = center - uRayOrigin;
    float along = max(0.0, dot(rel, uRayDir));
    vec3 closest = uRayOrigin + uRayDir * along;
    vec3 diff = center - closest;
    float d = length(diff);
    vec3 pushDir = d > 1e-4 ? (diff / d) : cross(tang, uRayDir);
    pushDir = pushDir - tang * dot(pushDir, tang);
    float pLen = length(pushDir);
    if (pLen > 1e-4) {
      pushDir /= pLen;
      float env = exp(-d * d / (2.5 + along * 0.03)) * smoothstep(220.0, 0.0, along) * uCursorActive;
      float ring = 0.18 + 0.65 * uCursorEnergy + sin(uTime * 28.0 - aArcLength * 0.85) * 0.28 * uCursorEnergy;
      center += pushDir * (env * ring);
      pluckAmt = clamp(env * (0.4 + 0.9 * uCursorEnergy), 0.0, 1.0);
    }
  }

  vec3 toCamVec = cameraPosition - center;
  float dist = max(0.001, length(toCamVec));
  vec3 toCam = toCamVec / dist;

  vec3 side = cross(tang, toCam);
  float sLen = length(side);
  if (sLen < 0.002) {
    vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    side = cross(tang, camUp);
    sLen = max(0.001, length(side));
  }
  side /= sLen;

  float headDist = (aArcLength - uHeadL) / 10.5;
  float headWiden = exp(-headDist * headDist) * 0.04;
  float halfW = max(uRadius + headWiden, dist * uMinPx);

  vec3 worldPos = center + side * (aSideSign * halfW);

  vWorld = worldPos;
  vSide = aSideSign;
  vArcL = aArcLength;
  vArcU = aArcU;
  vPluck = pluckAmt;

  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`

const ONE_THREAD_RIBBON_FRAGMENT = `#version 300 es
precision highp float;

uniform float uTime;
uniform float uHeadL;
uniform float uTotalLength;
uniform vec3 uCameraPos;
uniform float uPortalClipActive;
uniform float uPortalApertureRadius;
uniform float uFocusDim;
uniform float uOpacity;
uniform float uGoldBoost;

in vec3 vWorld;
in float vSide;
in float vArcL;
in float vArcU;
in float vPluck;

layout(location = 0) out vec4 gColor;
layout(location = 1) out highp vec4 gAux;

void main() {
  // Entry Portal -Z dimensional aperture clip
  float portalMask = 1.0;
  if (vWorld.z < 0.0 && uPortalClipActive > 0.5 && uCameraPos.z > 0.25) {
    if (uPortalApertureRadius <= 0.05) discard;
    float tHit = uCameraPos.z / max(1e-4, uCameraPos.z - vWorld.z);
    vec2 hitXY = mix(uCameraPos.xy, vWorld.xy, tHit);
    float rHit = length(hitXY);
    portalMask = 1.0 - smoothstep(uPortalApertureRadius * 0.90, uPortalApertureRadius * 1.02, rHit);
    if (portalMask <= 0.002) discard;
  }

  float core = pow(max(0.0, 1.0 - abs(vSide)), 1.75);
  float halo = pow(max(0.0, 1.0 - abs(vSide)), 0.75) * 0.22;

  float train = pow(0.5 + 0.5 * sin(vArcL * 0.14 - uTime * 4.0), 28.0);
  float fine = pow(0.5 + 0.5 * sin(vArcL * 1.15 - uTime * 9.5), 10.0) * 0.32;

  float hd = (vArcL - uHeadL) / 9.5;
  float head = exp(-hd * hd);

  float wake = smoothstep(uHeadL + 18.0, uHeadL - 6.0, vArcL);
  float presence = mix(0.48, 1.0, wake);

  float nearFade = smoothstep(5.0, 13.0, distance(uCameraPos, vWorld));
  float endFade = smoothstep(1.0, 0.992, vArcU);

  vec3 aheadCol = vec3(0.96, 0.55, 0.28);
  vec3 wakeCol = vec3(1.22, 0.76, 0.36);
  vec3 crestCol = vec3(1.88, 1.52, 1.12);
  vec3 baseCol = mix(aheadCol, wakeCol, wake);
  baseCol = mix(baseCol, vec3(1.42, 1.06, 0.44), clamp(uGoldBoost * 0.35, 0.0, 0.35));

  float pulseBoost = train * 1.15 + fine + head * 1.35 + vPluck * 0.55;
  vec3 col = mix(baseCol, crestCol, clamp(core * 0.45 + pulseBoost * 0.46, 0.0, 1.0));
  col *= (0.86 + pulseBoost * 0.85);

  float alpha = (core + halo) * presence * nearFade * endFade * portalMask * uFocusDim * uOpacity;
  if (alpha <= 0.001) discard;

  gColor = vec4(col * alpha, 0.0);
  gAux = vec4(0.0);
}
`

const PASS_THROUGH_QUAD_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec2 aCorner;
layout(location = 2) in vec4 aCenterWidth;
layout(location = 3) in vec4 aRightHeight;
layout(location = 4) in vec4 aUpOpacity;
layout(location = 5) in vec4 aUvRectFlags;

uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;

out vec2 vUv;
out vec3 vWorldPos;
out vec3 vTint;
out float vOpacity;

void main() {
  float fullW = aCenterWidth.w;
  float fullH = aRightHeight.w;
  vec3 worldPos = aCenterWidth.xyz
    + aRightHeight.xyz * (aCorner.x * fullW)
    + aUpOpacity.xyz * (aCorner.y * fullH);

  float packed = aUvRectFlags.w;
  float tintFloor = floor(packed);
  int tintId = int(tintFloor + 0.5);
  float dv = packed - tintFloor;

  vec2 localUv = vec2(aCorner.x + 0.5, 0.5 - aCorner.y);
  vUv = vec2(aUvRectFlags.x + localUv.x * aUvRectFlags.z, aUvRectFlags.y + localUv.y * dv);

  if (tintId <= 0) {
    vTint = vec3(1.0);
  } else {
    float r4 = float((tintId >> 8) & 15);
    float g4 = float((tintId >> 4) & 15);
    float b4 = float(tintId & 15);
    vTint = vec3(r4, g4, b4) / 15.0;
  }

  vWorldPos = worldPos;
  vOpacity = aUpOpacity.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`

const PASS_THROUGH_QUAD_FRAG = `#version 300 es
precision highp float;

uniform sampler2D uAtlas;
uniform vec3 cameraPosition;
uniform float uPortalApertureRadius;
uniform float uPortalCamZ;

in vec2 vUv;
in vec3 vWorldPos;
in vec3 vTint;
in float vOpacity;

layout(location = 0) out vec4 gColor;
layout(location = 1) out highp vec4 gAux;

void main() {
  if (vOpacity <= 0.004) discard;

  // Entry Portal -Z dimensional iris clipping
  if (uPortalCamZ > 0.25 && vWorldPos.z < 0.0) {
    if (uPortalApertureRadius <= 0.05) discard;
    float denom = max(0.0001, uPortalCamZ - vWorldPos.z);
    float tPlane = uPortalCamZ / denom;
    vec2 hitXY = mix(cameraPosition.xy, vWorldPos.xy, tPlane);
    if (length(hitXY) > uPortalApertureRadius) discard;
  }

  vec4 tex = texture(uAtlas, vUv);
  float alpha = tex.a * vOpacity;
  if (alpha < 0.04) discard;

  vec3 texLin = pow(max(tex.rgb, vec3(0.0)), vec3(2.2));
  gColor = vec4(texLin * vTint, alpha);
  gAux = vec4(0.0, 0.0, -3.0, smoothstep(0.08, 0.42, alpha));
}
`

const BLOOM_EXTRACT_FRAG = `#version 300 es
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

  // Pack crepuscular light-shaft energy into quarter-res alpha (* 0.5 for RGBA8 headroom)
  float rayBright = smoothstep(0.62, 1.45, luma);
  float openSky = 1.0 - clamp(aux.a * 0.72, 0.0, 0.85);
  float shaftEnergy = (emitBoost * 0.65 + rayBright * 0.55 + openSky * 0.08) * (1.0 - passFlag);
  fragColor = vec4(max(bloomCol, vec3(0.0)), clamp(shaftEnergy * 0.5, 0.0, 1.0));
}
`

const GAUSSIAN_BLUR_FRAG = `#version 300 es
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

const LIGHT_SHAFTS_FRAG = `#version 300 es
precision highp float;
uniform sampler2D tExtract;
uniform vec2 uLightScreenPos;
uniform vec3 uRayColor;
uniform float uRayActive;
uniform int uRayStepCount;
in vec2 vUv;
layout(location = 0) out vec4 fragColor;

float interleavedGradientNoise(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

void main() {
  if (uRayActive < 0.005) {
    fragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  int steps = clamp(uRayStepCount, 12, 16);
  float fSteps = float(steps);
  vec2 delta = (vUv - uLightScreenPos) * (0.86 / fSteps);
  float jitter = interleavedGradientNoise(gl_FragCoord.xy);
  vec2 coord = vUv - delta * jitter;
  float stepDecay = pow(0.945, 32.0 / fSteps);
  float decay = 1.0;
  vec3 accum = vec3(0.0);

  for (int i = 0; i < 16; i++) {
    if (i >= steps) break;
    if (coord.x < 0.0 || coord.x > 1.0 || coord.y < 0.0 || coord.y > 1.0) break;
    vec4 s = texture(tExtract, coord);
    float shaftEnergy = s.a * 2.0;
    accum += mix(s.rgb, uRayColor, 0.48) * shaftEnergy * decay;
    decay *= stepDecay;
    coord -= delta;
  }

  float distOrigin = length(vUv - uLightScreenPos);
  float radialEnv = exp(-distOrigin * 1.45) * uRayActive;
  float norm = (1.0 - stepDecay) / ((1.0 - 0.945) * 18.0);
  fragColor = vec4(accum * (radialEnv * norm), 1.0);
}
`

const COMPOSITE_FRAG = `#version 300 es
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
uniform float uColorHasAlpha;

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

float contourDepthFromSample(vec4 s, float fallbackDepth) {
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

  // Camera-tracking linen weave / cold-press paper UV (single sample: R=linen, G=linen slope, B=paper, A=paper slope)
  vec2 weaveUv = (vUv * uResolution / 512.0) * uWeaveScale + uWeaveOffset;
  vec4 wSample = texture(tWeave, weaveUv);
  float bgTex = mix(wSample.r, wSample.b, uWarmPaper * 0.78);
  float paperTex = wSample.b;

  // Uncovered background mask: strictly zero on opaque 3D painted surfaces
  float bgOnly = 1.0 - smoothstep(0.02, 0.20, cov);

  // Subtle linen weave confined strictly to uncovered background canvas (1.0 - cov)
  vec3 canvasGround = uCanvas * (1.0 + (bgTex - 0.5) * (0.20 * uWeaveStrength));

  // Paper tooth confined strictly to Watercolour Paint Style (uWarmPaper); 1.0 for all oil/gilt styles
  float paperTooth = mix(1.0, 0.94 + 0.12 * paperTex, uWarmPaper * 0.72);
  vec3 col = canvasGround * (1.0 - cov) + raw * paperTooth;

  // Single-pass 4-tap cardinal tAux neighbors reused for BOTH impasto height slope & charcoal silhouette contours
  vec4 auxR = texture(tAux, vUv + vec2(texel.x * 1.25, 0.0));
  vec4 auxL = texture(tAux, vUv - vec2(texel.x * 1.25, 0.0));
  vec4 auxU = texture(tAux, vUv + vec2(0.0, texel.y * 1.25));
  vec4 auxD = texture(tAux, vUv - vec2(0.0, texel.y * 1.25));

  float hR = auxR.r;
  float hL = auxL.r;
  float hU = auxU.r;
  float hD = auxD.r;
  vec2 paintSlope = vec2(hR - hL, hU - hD);

  // Pre-baked directional linen weave & cold-press paper slopes (0 extra neighbor tWeave fetches)
  vec2 lightDirXY = normalize(vec2(-0.5, 0.62));
  float linenSlopeVal = wSample.g * (255.0 / 127.0) - (128.0 / 127.0);
  float paperSlopeVal = wSample.a * (255.0 / 127.0) - (128.0 / 127.0);
  vec2 bgWeaveSlope = lightDirXY * (linenSlopeVal * uWeaveStrength * 0.52 * bgOnly);
  vec2 paperSlope = lightDirXY * (paperSlopeVal * 0.44 * uWarmPaper);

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
  // Reuses auxR/auxL/auxU/auxD with 0 extra tAux texture fetches
  float contourStrength = max(uContourStrength, 0.14);
  if (contourStrength > 0.005 && passFlag < 0.5) {
    float dR = contourDepthFromSample(auxR, resolvedDepth);
    float dL = contourDepthFromSample(auxL, resolvedDepth);
    float dU = contourDepthFromSample(auxU, resolvedDepth);
    float dD = contourDepthFromSample(auxD, resolvedDepth);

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

  // Dual-radius Gaussian bloom (1/4 + 1/12 res) + 12-16 tap IGN dithered quarter-res light shafts
  vec3 bloomQ = texture(tBloomQuarter, vUv).rgb;
  vec3 bloomT = texture(tBloomTwelfth, vUv).rgb;
  vec3 rays = texture(tRays, vUv).rgb;
  col += (bloomQ * 0.56 + bloomT * 0.46) * uBloomStrength * (1.0 - passFlag);
  col += rays * uRayStrength * (1.0 - passFlag);

  // Subtle warm cold-press paper tint strictly in Watercolour mode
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
  float passCov = max(cov, uColorHasAlpha > 0.5 ? clamp(rawSample.a, 0.0, 1.0) : 0.0);
  vec3 passRaw = canvasGround * (1.0 - passCov) + raw;
  col = mix(col, passRaw, passFlag);

  fragColor = vec4(linearToSrgb(col), 1.0);
}
`

// ============================================================================
// Hardware Quality Tier Classification, URL Overrides, & One-Way Step-Down
// ============================================================================

function parseTierParam(raw) {
  if (!raw) return null
  const norm = raw.trim().toLowerCase()
  if (norm === 'high' || norm === '0') return QUALITY_TIER_HIGH
  if (norm === 'balanced' || norm === '1') return QUALITY_TIER_BALANCED
  if (norm === 'low' || norm === '2') return QUALITY_TIER_LOW
  return null
}

function parseStyleParam(raw) {
  if (!raw) return 0
  const norm = raw.trim().toLowerCase()
  switch (norm) {
    case '0':
    case 'impasto':
      return 0
    case '1':
    case 'swirl':
      return 1
    case '2':
    case 'palette-knife':
    case 'palette_knife':
    case 'paletteknife':
      return 2
    case '3':
    case 'watercolour':
    case 'watercolor':
      return 3
    case '4':
    case 'gold-leaf':
    case 'gold_leaf':
    case 'goldleaf':
      return 4
    default:
      return 0
  }
}

function parseShotParam(raw) {
  if (!raw) return 0
  const norm = raw.trim().toUpperCase().replace(/\s+/g, '-')
  switch (norm) {
    case 'S01':
    case 'S1':
    case '1':
      return 1
    case 'S02':
    case 'S2':
    case '2':
    case 'ENTRY-PORTAL':
    case 'ENTRY_PORTAL':
    case 'PORTAL':
      return 2
    case 'S03':
    case 'S3':
    case '3':
      return 3
    case 'S04':
    case 'S4':
    case '4':
      return 4
    case 'S05':
    case 'S5':
    case '5':
    case 'FAN':
    case 'FAN-VISTA':
    case 'FAN_VISTA':
      return 5
    case 'ORIGINS':
    case '6':
      return 6
    case 'TECH':
    case '7':
      return 7
    case 'PYTHON-AI':
    case 'PYTHON_AI':
    case 'PYTHONAI':
    case 'ROBOT':
    case '8':
      return 8
    case 'AYA':
    case '9':
      return 9
    case 'AYA-EQUILIBRIUM':
    case 'AYA_EQUILIBRIUM':
    case 'AYA-EQ':
    case 'AYA_EQ':
    case '10':
      return 10
    case 'DATAHELPER':
    case 'DATA-HELPER':
    case 'DATA_HELPER':
    case '11':
      return 11
    case 'VALENHACK':
    case 'VALEN-HACK':
    case 'VALEN_HACK':
    case '12':
      return 12
    case 'DATA-SCIENCE':
    case 'DATA_SCIENCE':
    case 'DATASCIENCE':
    case '13':
      return 13
    default:
      return 0
  }
}

function getShotPrioritySanctuaryId(shotPresetId) {
  switch (shotPresetId) {
    case 1: // S01 -> tech
    case 7: // TECH -> tech
      return 1
    case 2: // S02 -> entry portal (0 streamed sanctuaries required)
      return -1
    case 3: // S03 -> data-science
    case 13: // DATA_SCIENCE -> data-science
      return 6
    case 4: // S04 -> valenhack
    case 12: // VALENHACK -> valenhack
      return 5
    case 5: // S05 -> all 7 (start with origins)
    case 6: // ORIGINS -> origins
      return 0
    case 8: // PYTHON_AI -> python-ai
      return 2
    case 9: // AYA -> aya
    case 10: // AYA_EQUILIBRIUM -> aya
      return 3
    case 11: // DATAHELPER -> datahelper
      return 4
    default:
      return -1
  }
}

function parseBootQueryParams() {
  const params = new URLSearchParams(window.location.search || '')
  const tierOverride = parseTierParam(params.get('tier'))
  const initialStyleId = parseStyleParam(params.get('style'))
  const shotPresetId = parseShotParam(params.get('shot'))
  const shotPrioritySanctuaryId = getShotPrioritySanctuaryId(shotPresetId)
  const workerRaw = (params.get('worker') || '').trim().toLowerCase()
  const disableWorker = workerRaw === '0' || workerRaw === 'false' || workerRaw === 'off'
  return {
    tierOverride,
    tierLockedByUrl: tierOverride !== null,
    initialStyleId,
    shotPresetId,
    shotPrioritySanctuaryId,
    disableWorker,
  }
}

function classifyHardwareTier(gl, tierOverride) {
  const hasColorBufferFloat = Boolean(gl.getExtension('EXT_color_buffer_float'))
  const hasColorBufferHalfFloat = Boolean(gl.getExtension('EXT_color_buffer_half_float'))
  const hasFloatRt = hasColorBufferFloat || hasColorBufferHalfFloat
  const maxSamples = gl.getParameter(gl.MAX_SAMPLES) || 0

  let renderer = ''
  const dbg = gl.getExtension('WEBGL_debug_renderer_info')
  if (dbg) {
    try {
      renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
    } catch {
      renderer = ''
    }
  }
  if (!renderer) {
    try {
      renderer = String(gl.getParameter(gl.RENDERER) || '')
    } catch {
      renderer = ''
    }
  }

  const isCoarse = Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches)
  const cores = typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : 0
  const memGb = typeof navigator.deviceMemory === 'number' ? navigator.deviceMemory : 0
  const lowResources = (cores > 0 && cores <= 4) || (memGb > 0 && memGb <= 4)

  const capabilities = {
    hasColorBufferFloat,
    hasColorBufferHalfFloat,
    hasFloatRt,
    maxSamples,
    renderer,
    isCoarse,
    cores,
    memGb,
    lowResources,
  }

  if (tierOverride !== null) {
    return { tier: tierOverride, capabilities }
  }

  if (!hasFloatRt || maxSamples < 2) {
    return { tier: QUALITY_TIER_LOW, capabilities }
  }

  const r = renderer.toLowerCase()

  // Software renderers, budget mobile GPUs, and legacy low-end iGPUs -> Low
  const isLowRenderer =
    r.includes('swiftshader') ||
    r.includes('llvmpipe') ||
    r.includes('software') ||
    r.includes('microsoft basic render') ||
    r.includes('powervr') ||
    /mali-(?:g5|g6|t|4)/.test(r) ||
    /adreno(?:\s*\(tm\))?\s*(?:5\d\d|61\d)/.test(r) ||
    r.includes('vivante') ||
    r.includes('videocore') ||
    /intel.*hd graphics\s*(?:4\d\d|5\d\d|60\d)/.test(r) ||
    /uhd graphics\s*60[05]/.test(r)

  if (isLowRenderer || (isCoarse && lowResources)) {
    return { tier: QUALITY_TIER_LOW, capabilities }
  }

  // Discrete desktop/workstation GPUs & Apple M-Pro/Max/Ultra/M4 -> High
  const isHighRenderer =
    r.includes('nvidia') ||
    r.includes('geforce') ||
    /\b(?:rtx|gtx|quadro)\b/.test(r) ||
    /radeon\s*(?:rx|pro)\b/.test(r) ||
    r.includes('firepro') ||
    /intel.*arc\s*[ab]\d/.test(r) ||
    /apple m[1-3]\s*(?:pro|max|ultra)/.test(r) ||
    /apple m4/.test(r)

  if (isHighRenderer) {
    return {
      tier: maxSamples >= 4 ? QUALITY_TIER_HIGH : QUALITY_TIER_BALANCED,
      capabilities,
    }
  }

  // Integrated desktop iGPUs & mid/high mobile GPUs -> Balanced
  const isBalancedRenderer =
    r.includes('intel') ||
    r.includes('iris') ||
    r.includes('uhd') ||
    r.includes('radeon') ||
    r.includes('vega') ||
    r.includes('apple m') ||
    r.includes('apple gpu') ||
    r.includes('adreno') ||
    r.includes('mali') ||
    r.includes('immortalis') ||
    r.includes('xclipse')

  if (isBalancedRenderer || isCoarse) {
    return { tier: QUALITY_TIER_BALANCED, capabilities }
  }

  return {
    tier: !lowResources && maxSamples >= 4 ? QUALITY_TIER_HIGH : QUALITY_TIER_BALANCED,
    capabilities,
  }
}

function getTierProfile(tier, capabilities) {
  if (tier === QUALITY_TIER_LOW) {
    return {
      name: 'low',
      desiredSamples: 0,
      dprCap: capabilities.isCoarse && capabilities.lowResources ? 1.0 : 1.15,
      renderScale: 1.0,
      anisoCap: 1,
      preferCompactColor: true,
      compactPostFx: true,
    }
  }
  if (tier === QUALITY_TIER_BALANCED) {
    return {
      name: 'balanced',
      desiredSamples: 2,
      dprCap: 1.5,
      renderScale: 0.85,
      anisoCap: 2,
      preferCompactColor: true,
      compactPostFx: true,
    }
  }
  return {
    name: 'high',
    desiredSamples: 4,
    dprCap: 2.0,
    renderScale: 1.0,
    anisoCap: 4,
    preferCompactColor: false,
    compactPostFx: false,
  }
}

function createFrameStepDownMonitor({ enabled, initialTier, onStepDown }) {
  const WARMUP_FRAMES = 45
  const WINDOW_SIZE = 96
  const BUDGET_MEAN_MS = 22.5
  const OVER_BUDGET_FRAME_MS = 20.0
  const OVER_BUDGET_MIN_RATIO = 0.6
  const SPIKE_IGNORE_MS = 120.0

  const samples = new Float32Array(WINDOW_SIZE)
  let warmupCount = 0
  let cursor = 0
  let filled = 0
  let sumMs = 0
  let overBudgetCount = 0
  let currentTier = initialTier
  let done = !enabled || initialTier >= QUALITY_TIER_LOW
  let skipNextFrame = false

  return {
    resetGap() {
      skipNextFrame = true
    },
    recordFrame(rawDtMs, isHidden) {
      if (done) return
      if (isHidden) {
        skipNextFrame = true
        return
      }
      if (skipNextFrame) {
        skipNextFrame = false
        return
      }
      if (!Number.isFinite(rawDtMs) || rawDtMs <= 0 || rawDtMs > SPIKE_IGNORE_MS) {
        return
      }
      if (warmupCount < WARMUP_FRAMES) {
        warmupCount++
        return
      }

      if (filled === WINDOW_SIZE) {
        const old = samples[cursor]
        sumMs -= old
        if (old > OVER_BUDGET_FRAME_MS) overBudgetCount--
      } else {
        filled++
      }

      samples[cursor] = rawDtMs
      sumMs += rawDtMs
      if (rawDtMs > OVER_BUDGET_FRAME_MS) overBudgetCount++
      cursor = (cursor + 1) % WINDOW_SIZE

      if (filled === WINDOW_SIZE) {
        const meanMs = sumMs / WINDOW_SIZE
        const overRatio = overBudgetCount / WINDOW_SIZE
        if (meanMs > BUDGET_MEAN_MS && overRatio >= OVER_BUDGET_MIN_RATIO) {
          done = true
          const nextTier = Math.min(QUALITY_TIER_LOW, currentTier + 1)
          if (nextTier !== currentTier) {
            currentTier = nextTier
            onStepDown(nextTier)
          }
        }
      }
    },
  }
}

function yieldToMain() {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

function parseManifestFromU32(mU32) {
  const manifest = {
    magic: mU32[0] >>> 0,
    version: mU32[1] >>> 0,
    atlasPtr: mU32[2] >>> 0,
    atlasWidth: mU32[3] >>> 0,
    atlasHeight: mU32[4] >>> 0,
    atlasByteLen: mU32[5] >>> 0,
    gradPtr: mU32[6] >>> 0,
    gradWidth: mU32[7] >>> 0,
    gradHeight: mU32[8] >>> 0,
    gradByteLen: mU32[9] >>> 0,
    weavePtr: mU32[10] >>> 0,
    weaveWidth: mU32[11] >>> 0,
    weaveHeight: mU32[12] >>> 0,
    weaveByteLen: mU32[13] >>> 0,
    stripVertsPtr: mU32[14] >>> 0,
    stripVertexCount: mU32[15] >>> 0,
    stripVertexStrideBytes: mU32[16] >>> 0,
    stripIndicesPtr: mU32[17] >>> 0,
    stripIndexCount: mU32[18] >>> 0,
    stripLodVertsPtr: mU32[19] >>> 0,
    stripLodVertexCount: mU32[20] >>> 0,
    stripLodIndicesPtr: mU32[21] >>> 0,
    stripLodIndexCount: mU32[22] >>> 0,
    strokesPtr: mU32[23] >>> 0,
    totalStrokeCount: mU32[24] >>> 0,
    strokeStrideBytes: mU32[25] >>> 0,
    dynamicStrokesPtr: mU32[26] >>> 0,
    maxDynamicStrokes: mU32[27] >>> 0,
    registeredBatchCount: mU32[28] >>> 0,
    qualityTier: mU32[29] >>> 0,
    initialStyleId: mU32[30] >>> 0,
  }
  if (manifest.magic !== ABI_MAGIC || manifest.version !== ABI_VERSION) {
    throw new Error(
      `Invalid InitManifest header: magic=0x${manifest.magic.toString(16)}, version=${manifest.version}`
    )
  }
  return manifest
}

// ============================================================================
// WebGL2 Helpers
// ============================================================================

function startProgramLink(gl, vertSrc, fragSrc, uniformNames) {
  const vs = gl.createShader(gl.VERTEX_SHADER)
  gl.shaderSource(vs, vertSrc)
  gl.compileShader(vs)

  const fs = gl.createShader(gl.FRAGMENT_SHADER)
  gl.shaderSource(fs, fragSrc)
  gl.compileShader(fs)

  const prog = gl.createProgram()
  gl.attachShader(prog, vs)
  gl.attachShader(prog, fs)
  gl.linkProgram(prog)
  return { prog, vs, fs, uniformNames }
}

function finishProgramLink(gl, pending) {
  const { prog, vs, fs, uniformNames } = pending
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const vsOk = gl.getShaderParameter(vs, gl.COMPILE_STATUS)
    const fsOk = gl.getShaderParameter(fs, gl.COMPILE_STATUS)
    const log = !vsOk
      ? `Vertex shader compile failed: ${gl.getShaderInfoLog(vs) || 'unknown'}`
      : !fsOk
        ? `Fragment shader compile failed: ${gl.getShaderInfoLog(fs) || 'unknown'}`
        : `Program link failed: ${gl.getProgramInfoLog(prog) || 'unknown'}`
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    gl.deleteProgram(prog)
    throw new Error(log)
  }
  gl.deleteShader(vs)
  gl.deleteShader(fs)
  const u = Object.create(null)
  for (const name of uniformNames) {
    u[name] = gl.getUniformLocation(prog, name)
  }
  return { prog, u }
}

function createColorTexture(gl, width, height, fmt) {
  const tex = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texImage2D(gl.TEXTURE_2D, 0, fmt.internalFormat, width, height, 0, fmt.format, fmt.type, null)
  return tex
}

function createSingleTargetFbo(gl, width, height, fmt) {
  const tex = createColorTexture(gl, width, height, fmt)
  const fbo = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
  return { fbo, tex, width, height }
}

function disposeSingleTargetFbo(gl, target) {
  if (!target) return
  gl.deleteFramebuffer(target.fbo)
  gl.deleteTexture(target.tex)
}

function createBlackPixelTexture(gl) {
  const tex = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]))
  return tex
}

function selectSupportedSamples(gl, internalFormat, desiredMax) {
  let supported = null
  if (typeof gl.getInternalformatParameter === 'function') {
    try {
      supported = gl.getInternalformatParameter(gl.RENDERBUFFER, internalFormat, gl.SAMPLES)
    } catch {
      supported = null
    }
  }
  if (supported && supported.length > 0) {
    let best = 0
    for (let i = 0; i < supported.length; i++) {
      const s = supported[i] | 0
      if (s <= desiredMax && s > best) best = s
    }
    return best
  }
  const maxSamples = gl.getParameter(gl.MAX_SAMPLES) || 0
  return Math.min(desiredMax, maxSamples)
}

function createRenderTargets(gl, width, height, capabilities, profile) {
  const w = Math.max(2, width | 0)
  const h = Math.max(2, height | 0)
  const qw = Math.max(2, Math.floor(w / 4))
  const qh = Math.max(2, Math.floor(h / 4))
  const tw = Math.max(2, Math.floor(w / 12))
  const th = Math.max(2, Math.floor(h / 12))

  const FMT_RGBA16F = {
    internalFormat: gl.RGBA16F,
    format: gl.RGBA,
    type: gl.HALF_FLOAT,
    hasAlpha: true,
  }
  const FMT_R11F_G11F_B10F = {
    internalFormat: gl.R11F_G11F_B10F,
    format: gl.RGB,
    type: gl.UNSIGNED_INT_10F_11F_11F_REV,
    hasAlpha: false,
  }
  const FMT_RGBA8 = {
    internalFormat: gl.RGBA8,
    format: gl.RGBA,
    type: gl.UNSIGNED_BYTE,
    hasAlpha: true,
  }

  // gAux encodes paintHeight in [0..2], logDepth, and negative gAux.b = -1.0 pass-through flag:
  // keep RGBA16F whenever float RT is supported so pass-through quads & relief never clamp/break.
  const auxFmt = capabilities.hasFloatRt ? FMT_RGBA16F : FMT_RGBA8

  // Candidate color formats tried in preference order with full FBO completeness verification.
  const colorCandidates = []
  if (profile.preferCompactColor) {
    if (capabilities.hasColorBufferFloat) colorCandidates.push(FMT_R11F_G11F_B10F)
    if (capabilities.hasFloatRt) colorCandidates.push(FMT_RGBA16F)
    colorCandidates.push(FMT_RGBA8)
  } else {
    if (capabilities.hasFloatRt) colorCandidates.push(FMT_RGBA16F)
    colorCandidates.push(FMT_RGBA8)
  }

  // Post-FX targets require an alpha channel (BLOOM_EXTRACT_FRAG packs shaftEnergy * 0.5 into .a)
  const postFmt = !profile.compactPostFx && capabilities.hasFloatRt ? FMT_RGBA16F : FMT_RGBA8

  let chosen = null
  for (const colorFmt of colorCandidates) {
    const colorTex = createColorTexture(gl, w, h, colorFmt)
    const auxTex = createColorTexture(gl, w, h, auxFmt)

    let samples = 0
    if (profile.desiredSamples > 0) {
      const sCol = selectSupportedSamples(gl, colorFmt.internalFormat, profile.desiredSamples)
      const sAux = selectSupportedSamples(gl, auxFmt.internalFormat, profile.desiredSamples)
      samples = Math.min(sCol, sAux)
    }

    let msaaFbo = null
    let colorRb = null
    let auxRb = null
    let depthRb = null
    let resolveColorFbo = null
    let resolveAuxFbo = null
    let singleMrtFbo = null

    if (samples > 0) {
      msaaFbo = gl.createFramebuffer()
      gl.bindFramebuffer(gl.FRAMEBUFFER, msaaFbo)

      colorRb = gl.createRenderbuffer()
      gl.bindRenderbuffer(gl.RENDERBUFFER, colorRb)
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, colorFmt.internalFormat, w, h)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, colorRb)

      auxRb = gl.createRenderbuffer()
      gl.bindRenderbuffer(gl.RENDERBUFFER, auxRb)
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, auxFmt.internalFormat, w, h)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.RENDERBUFFER, auxRb)

      depthRb = gl.createRenderbuffer()
      gl.bindRenderbuffer(gl.RENDERBUFFER, depthRb)
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRb)

      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1])

      const msaaOk = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
      let resolveOk = false
      if (msaaOk) {
        resolveColorFbo = gl.createFramebuffer()
        gl.bindFramebuffer(gl.FRAMEBUFFER, resolveColorFbo)
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colorTex, 0)
        const rcOk = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE

        resolveAuxFbo = gl.createFramebuffer()
        gl.bindFramebuffer(gl.FRAMEBUFFER, resolveAuxFbo)
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, auxTex, 0)
        const raOk = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
        resolveOk = rcOk && raOk
      }

      if (!msaaOk || !resolveOk) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
        gl.bindRenderbuffer(gl.RENDERBUFFER, null)
        if (resolveColorFbo) gl.deleteFramebuffer(resolveColorFbo)
        if (resolveAuxFbo) gl.deleteFramebuffer(resolveAuxFbo)
        gl.deleteFramebuffer(msaaFbo)
        gl.deleteRenderbuffer(colorRb)
        gl.deleteRenderbuffer(auxRb)
        gl.deleteRenderbuffer(depthRb)
        msaaFbo = null
        resolveColorFbo = null
        resolveAuxFbo = null
        colorRb = null
        auxRb = null
        depthRb = null
        samples = 0
      }
    }

    if (samples === 0) {
      singleMrtFbo = gl.createFramebuffer()
      gl.bindFramebuffer(gl.FRAMEBUFFER, singleMrtFbo)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colorTex, 0)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, auxTex, 0)

      depthRb = gl.createRenderbuffer()
      gl.bindRenderbuffer(gl.RENDERBUFFER, depthRb)
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRb)

      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1])

      const singleOk = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
      if (!singleOk) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
        gl.bindRenderbuffer(gl.RENDERBUFFER, null)
        gl.deleteFramebuffer(singleMrtFbo)
        gl.deleteRenderbuffer(depthRb)
        gl.deleteTexture(colorTex)
        gl.deleteTexture(auxTex)
        continue
      }
    }

    chosen = {
      samples,
      colorHasAlpha: colorFmt.hasAlpha,
      msaaFbo,
      singleMrtFbo,
      colorRb,
      auxRb,
      depthRb,
      resolveColorFbo,
      resolveAuxFbo,
      colorTex,
      auxTex,
    }
    break
  }

  if (!chosen) {
    throw new Error('Failed to create complete MRT framebuffer for any supported WebGL2 format')
  }

  const bloomQuarterA = createSingleTargetFbo(gl, qw, qh, postFmt)
  const bloomQuarterB = createSingleTargetFbo(gl, qw, qh, postFmt)
  const bloomTwelfthA = createSingleTargetFbo(gl, tw, th, postFmt)
  const bloomTwelfthB = createSingleTargetFbo(gl, tw, th, postFmt)
  const rayTarget = createSingleTargetFbo(gl, qw, qh, postFmt)

  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  gl.bindRenderbuffer(gl.RENDERBUFFER, null)

  return {
    w,
    h,
    qw,
    qh,
    tw,
    th,
    samples: chosen.samples,
    colorHasAlpha: chosen.colorHasAlpha,
    msaaFbo: chosen.msaaFbo,
    singleMrtFbo: chosen.singleMrtFbo,
    colorRb: chosen.colorRb,
    auxRb: chosen.auxRb,
    depthRb: chosen.depthRb,
    resolveColorFbo: chosen.resolveColorFbo,
    resolveAuxFbo: chosen.resolveAuxFbo,
    colorTex: chosen.colorTex,
    auxTex: chosen.auxTex,
    bloomQuarterA,
    bloomQuarterB,
    bloomTwelfthA,
    bloomTwelfthB,
    rayTarget,
  }
}

function disposeRenderTargets(gl, rt) {
  if (!rt) return
  if (rt.msaaFbo) gl.deleteFramebuffer(rt.msaaFbo)
  if (rt.singleMrtFbo) gl.deleteFramebuffer(rt.singleMrtFbo)
  if (rt.resolveColorFbo) gl.deleteFramebuffer(rt.resolveColorFbo)
  if (rt.resolveAuxFbo) gl.deleteFramebuffer(rt.resolveAuxFbo)
  if (rt.colorRb) gl.deleteRenderbuffer(rt.colorRb)
  if (rt.auxRb) gl.deleteRenderbuffer(rt.auxRb)
  if (rt.depthRb) gl.deleteRenderbuffer(rt.depthRb)
  gl.deleteTexture(rt.colorTex)
  gl.deleteTexture(rt.auxTex)
  disposeSingleTargetFbo(gl, rt.bloomQuarterA)
  disposeSingleTargetFbo(gl, rt.bloomQuarterB)
  disposeSingleTargetFbo(gl, rt.bloomTwelfthA)
  disposeSingleTargetFbo(gl, rt.bloomTwelfthB)
  disposeSingleTargetFbo(gl, rt.rayTarget)
}

// ============================================================================
// WASM Linear Memory View Cache (re-acquires views on memory.grow)
// ============================================================================

function createMemoryViews(memory) {
  let buf = null
  let u8 = null
  let u32 = null
  let f32 = null

  function sync() {
    if (memory.buffer !== buf) {
      buf = memory.buffer
      u8 = new Uint8Array(buf)
      u32 = new Uint32Array(buf)
      f32 = new Float32Array(buf)
    }
  }

  return {
    u8() {
      sync()
      return u8
    },
    u32() {
      sync()
      return u32
    },
    f32() {
      sync()
      return f32
    },
    subU8(ptr, byteLen) {
      sync()
      return new Uint8Array(buf, ptr, byteLen)
    },
    subF32(ptr, floatLen) {
      sync()
      return new Float32Array(buf, ptr, floatLen)
    },
    subU32(ptr, wordLen) {
      sync()
      return new Uint32Array(buf, ptr, wordLen)
    },
  }
}

// ============================================================================
// Off-Main-Thread Worker Boot + Transparent Synchronous Fallback
// ============================================================================

async function bootWasmViaWorker(wasmUrl, qualityTier, initialStyleId) {
  if (typeof Worker === 'undefined') {
    throw new Error('Web Workers unavailable')
  }

  const workerUrl = new URL('./worker.js', import.meta.url)
  const worker = new Worker(workerUrl)

  const initMsg = await new Promise((resolve, reject) => {
    const onMessage = (event) => {
      const msg = event.data
      if (!msg || typeof msg.type !== 'string') return
      if (msg.type === 'init-complete') {
        cleanup()
        resolve(msg)
      } else if (msg.type === 'init-error') {
        cleanup()
        reject(new Error(msg.message || 'Worker init failed'))
      }
    }
    const onError = (err) => {
      cleanup()
      reject(new Error(err && err.message ? err.message : 'Worker runtime error'))
    }
    const cleanup = () => {
      worker.removeEventListener('message', onMessage)
      worker.removeEventListener('error', onError)
    }
    worker.addEventListener('message', onMessage)
    worker.addEventListener('error', onError)
    worker.postMessage({
      type: 'init',
      wasmUrl,
      qualityTier,
      initialStyleId,
    })
  })

  // Instantiate already-compiled WebAssembly.Module synchronously/instantly on main thread
  let instance
  if (initMsg.wasmModule) {
    instance = await WebAssembly.instantiate(initMsg.wasmModule, {})
  } else if (initMsg.wasmBytes) {
    instance = (await WebAssembly.instantiate(initMsg.wasmBytes, {})).instance
  } else {
    throw new Error('Worker init-complete missing wasmModule/wasmBytes')
  }

  const exports = instance.exports
  if (typeof exports.__wasm_call_ctors === 'function') {
    exports.__wasm_call_ctors()
  }

  const memory = exports.memory
  const mem = createMemoryViews(memory)

  const engineBytes = exports.ignition_engine_bytes() >>> 0
  const inputBytes = exports.ignition_input_bytes() >>> 0
  const planBytes = exports.ignition_plan_bytes() >>> 0
  const dynamicStrokesBytes = exports.ignition_dynamic_strokes_bytes() >>> 0
  const sanctuaryDescBytes = exports.ignition_sanctuary_desc_bytes() >>> 0

  if (engineBytes !== initMsg.engineBuffer.byteLength) {
    throw new Error(
      `EngineState byte mismatch: main=${engineBytes}, worker=${initMsg.engineBuffer.byteLength}`
    )
  }

  const alloc = (bytes) => {
    const ptr = exports.blood_alloc(bytes, 16) >>> 0
    if (ptr === 0) throw new Error(`blood_alloc(${bytes}, 16) failed`)
    return ptr
  }

  // Only steady-state runtime buffers live in main-thread WASM linear memory (~106 KB total!)
  const enginePtr = alloc(engineBytes)
  const inputPtr = alloc(inputBytes)
  const planPtr = alloc(planBytes)
  const dynamicStrokesPtr = alloc(dynamicStrokesBytes)
  const sanctuaryDescPtr = alloc(sanctuaryDescBytes)

  mem.subU8(enginePtr, engineBytes).set(new Uint8Array(initMsg.engineBuffer))

  const manifest = parseManifestFromU32(new Uint32Array(initMsg.manifestBuffer, 0, MANIFEST_WORDS))
  manifest.dynamicStrokesPtr = dynamicStrokesPtr
  const staticSliceFirsts = new Uint32Array(initMsg.staticSliceFirstsBuffer)

  return {
    bootMode: 'worker',
    worker,
    exports,
    memory,
    mem,
    enginePtr,
    inputPtr,
    planPtr,
    dynamicStrokesPtr,
    sanctuaryDescPtr,
    manifest,
    staticSliceFirsts,
    ribbonIndexCount: initMsg.ribbonIndexCount >>> 0,
    assets: {
      atlasU8: new Uint8Array(initMsg.atlasBuffer),
      gradU8: new Uint8Array(initMsg.gradBuffer),
      weaveU8: new Uint8Array(initMsg.weaveBuffer),
      stripVertsU8: new Uint8Array(initMsg.stripVertsBuffer),
      stripIndicesU8: new Uint8Array(initMsg.stripIndicesBuffer),
      stripLodVertsU8: new Uint8Array(initMsg.stripLodVertsBuffer),
      stripLodIndicesU8: new Uint8Array(initMsg.stripLodIndicesBuffer),
      strokesU8: new Uint8Array(initMsg.strokesBuffer),
      ribbonVertsU8: new Uint8Array(initMsg.ribbonVertsBuffer),
      ribbonIndicesU8: new Uint8Array(initMsg.ribbonIndicesBuffer),
    },
  }
}

async function bootWasmSync(wasmUrl, qualityTier, initialStyleId) {
  const wasmResp = await fetch(wasmUrl)
  if (!wasmResp.ok) {
    throw new Error(`Failed to fetch painted_ignition.wasm (${wasmResp.status})`)
  }
  let instance
  if (typeof WebAssembly.instantiateStreaming === 'function') {
    try {
      const streamed = await WebAssembly.instantiateStreaming(wasmResp.clone(), {})
      instance = streamed.instance
    } catch {
      const bytes = await wasmResp.arrayBuffer()
      instance = (await WebAssembly.instantiate(bytes, {})).instance
    }
  } else {
    const bytes = await wasmResp.arrayBuffer()
    instance = (await WebAssembly.instantiate(bytes, {})).instance
  }

  const exports = instance.exports
  if (typeof exports.__wasm_call_ctors === 'function') {
    exports.__wasm_call_ctors()
  }

  const memory = exports.memory
  const mem = createMemoryViews(memory)

  const engineBytes = exports.ignition_engine_bytes() >>> 0
  const manifestBytes = exports.ignition_manifest_bytes() >>> 0
  const inputBytes = exports.ignition_input_bytes() >>> 0
  const planBytes = exports.ignition_plan_bytes() >>> 0
  const ptrsBytes = exports.ignition_buffer_ptrs_bytes() >>> 0
  const stripLodVertsBytes = exports.ignition_strip_lod_verts_bytes() >>> 0
  const stripLodIndicesBytes = exports.ignition_strip_lod_indices_bytes() >>> 0
  const dynamicStrokesBytes = exports.ignition_dynamic_strokes_bytes() >>> 0
  const sanctuaryDescBytes = exports.ignition_sanctuary_desc_bytes() >>> 0
  const maxStrokes = exports.ignition_max_strokes() >>> 0
  const ribbonVertFloats = exports.ignition_thread_ribbon_vert_floats() >>> 0
  const ribbonIndexCount = exports.ignition_thread_ribbon_index_count() >>> 0

  const isLow = qualityTier === QUALITY_TIER_LOW
  const atlasAllocBytes = isLow ? ATLAS_LOW_BYTE_LEN : ATLAS_BYTE_LEN
  const gradAllocBytes = isLow ? GRAD_LOW_BYTE_LEN : GRAD_BYTE_LEN

  const alloc = (bytes) => {
    const ptr = exports.blood_alloc(bytes, 16) >>> 0
    if (ptr === 0) throw new Error(`blood_alloc(${bytes}, 16) failed`)
    return ptr
  }

  const enginePtr = alloc(engineBytes)
  const manifestPtr = alloc(manifestBytes)
  const inputPtr = alloc(inputBytes)
  const planPtr = alloc(planBytes)
  const ptrsPtr = alloc(ptrsBytes)
  const atlasPtr = alloc(atlasAllocBytes)
  const gradPtr = alloc(gradAllocBytes)
  const weavePtr = alloc(WEAVE_BYTE_LEN)
  const stripVertsPtr = alloc(STRIP_VERTICES_FLOAT_LEN * 4)
  const stripIndicesPtr = alloc(160) // 72 * 2 = 144 bytes, 16-byte aligned
  const stripLodVertsPtr = alloc(stripLodVertsBytes)
  const stripLodIndicesPtr = alloc(Math.max(32, stripLodIndicesBytes)) // 12 * 2 = 24 bytes, 16-byte aligned
  const strokesPtr = alloc(maxStrokes * STROKE_STRIDE_BYTES)
  const dynamicStrokesPtr = alloc(dynamicStrokesBytes)
  const sanctuaryDescPtr = alloc(sanctuaryDescBytes)
  const ribbonVertsPtr = alloc(ribbonVertFloats * 4)
  const ribbonIndicesPtr = alloc(ribbonIndexCount * 2)

  // Write v2 BufferPointers after all allocations (post any memory.grow)
  const ptrsView = mem.subU32(ptrsPtr, BUFFER_PTRS_WORDS)
  ptrsView[0] = atlasPtr
  ptrsView[1] = gradPtr
  ptrsView[2] = weavePtr
  ptrsView[3] = stripVertsPtr
  ptrsView[4] = stripIndicesPtr
  ptrsView[5] = stripLodVertsPtr
  ptrsView[6] = stripLodIndicesPtr
  ptrsView[7] = strokesPtr
  ptrsView[8] = dynamicStrokesPtr
  ptrsView[9] = qualityTier
  ptrsView[10] = initialStyleId
  ptrsView[11] = 0

  const initOk = exports.ignition_init(
    enginePtr,
    manifestPtr,
    atlasPtr,
    atlasAllocBytes,
    gradPtr,
    gradAllocBytes,
    weavePtr,
    WEAVE_BYTE_LEN,
    stripVertsPtr,
    STRIP_VERTICES_FLOAT_LEN,
    stripIndicesPtr,
    STRIP_INDEX_COUNT,
    stripLodVertsPtr,
    STRIP_LOD_VERTICES_FLOAT_LEN,
    stripLodIndicesPtr,
    STRIP_LOD_INDEX_COUNT,
    strokesPtr,
    maxStrokes * STROKE_FLOATS,
    ptrsPtr
  ) >>> 0
  if (initOk === 0) {
    throw new Error('ignition_init failed')
  }

  const ribbonOk = exports.ignition_build_thread_ribbon(
    enginePtr,
    ribbonVertsPtr,
    ribbonVertFloats,
    ribbonIndicesPtr,
    ribbonIndexCount
  ) >>> 0
  if (ribbonOk === 0) {
    throw new Error('ignition_build_thread_ribbon failed')
  }

  const manifest = parseManifestFromU32(mem.subU32(manifestPtr, MANIFEST_WORDS))
  const staticSliceFirsts = new Uint32Array(manifest.registeredBatchCount)
  for (let i = 0; i < manifest.registeredBatchCount; i++) {
    staticSliceFirsts[i] = exports.ignition_registered_slice_first(enginePtr, i) >>> 0
  }

  const strokesByteLen = Math.max(
    STROKE_STRIDE_BYTES,
    manifest.totalStrokeCount * manifest.strokeStrideBytes
  )

  return {
    bootMode: 'sync',
    worker: null,
    exports,
    memory,
    mem,
    enginePtr,
    inputPtr,
    planPtr,
    dynamicStrokesPtr,
    sanctuaryDescPtr,
    manifest,
    staticSliceFirsts,
    ribbonIndexCount,
    assets: {
      atlasU8: mem.subU8(manifest.atlasPtr, manifest.atlasByteLen),
      gradU8: mem.subU8(manifest.gradPtr, manifest.gradByteLen),
      weaveU8: mem.subU8(manifest.weavePtr, manifest.weaveByteLen),
      stripVertsU8: mem.subU8(
        manifest.stripVertsPtr,
        manifest.stripVertexCount * manifest.stripVertexStrideBytes
      ),
      stripIndicesU8: mem.subU8(manifest.stripIndicesPtr, manifest.stripIndexCount * 2),
      stripLodVertsU8: mem.subU8(
        manifest.stripLodVertsPtr,
        manifest.stripLodVertexCount * manifest.stripVertexStrideBytes
      ),
      stripLodIndicesU8: mem.subU8(manifest.stripLodIndicesPtr, manifest.stripLodIndexCount * 2),
      strokesU8: mem.subU8(manifest.strokesPtr, strokesByteLen),
      ribbonVertsU8: mem.subU8(ribbonVertsPtr, ribbonVertFloats * 4),
      ribbonIndicesU8: mem.subU8(ribbonIndicesPtr, ribbonIndexCount * 2),
    },
  }
}

// ============================================================================
// Main Bootstrap & Render Loop
// ============================================================================

async function boot() {
  const canvas = document.getElementById('painted-canvas')
  if (!canvas) throw new Error('Missing #painted-canvas element')

  // 1. Acquire WebGL2 context & classify hardware quality tier (zero HUD chrome)
  const gl = canvas.getContext('webgl2', {
    antialias: false,
    alpha: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
  })
  if (!gl) throw new Error('WebGL2 is not supported in this browser')
  gl.depthFunc(gl.LEQUAL)

  const query = parseBootQueryParams()
  const { tier: initialTier, capabilities } = classifyHardwareTier(gl, query.tierOverride)
  let activeTier = initialTier
  let activeProfile = getTierProfile(activeTier, capabilities)
  let lastStyleId = query.initialStyleId

  canvas.dataset.tier = activeProfile.name
  canvas.dataset.style = STYLE_NAMES[lastStyleId] || 'impasto'

  // 2. Kick off off-main-thread WASM compile + ignition_init immediately in Web Worker
  const wasmUrl = new URL('./painted_ignition.wasm', import.meta.url).href
  let workerBootPromise = null
  if (!query.disableWorker && typeof Worker !== 'undefined') {
    workerBootPromise = bootWasmViaWorker(wasmUrl, activeTier, query.initialStyleId).catch(
      (workerErr) => {
        console.warn('[Painted Ignition] Worker boot fallback to sync:', workerErr)
        return null
      }
    )
  }

  // 3. Kick off asynchronous GLSL ES 3.00 shader compilation & linking on the GPU process
  // while the Web Worker runs WASM compile + ignition_init in parallel (zero sync stall!).
  await yieldToMain()
  const pendingStrokeProg = startProgramLink(gl, STROKE_CLOUD_VERTEX, STROKE_CLOUD_FRAGMENT, [
    'modelMatrix',
    'viewMatrix',
    'projectionMatrix',
    'cameraPosition',
    'uBrush',
    'uBrushGrad',
    'uInvAtlasSize',
    'uTime',
    'uAwaken',
    'uAwakenAge',
    'uDabScale',
    'uSwirlAmp',
    'uTwoTone',
    'uInkLine',
    'uIrisRadius',
    'uRetractRadius',
    'uRevealHead',
    'uOpacity',
    'uSkyPaletteTint',
    'uPxScale',
    'uPointerNdc',
    'uPointerVel',
    'uPointerInfluence',
    'uSunDir',
    'uSunColor',
    'uSkyColor',
    'uGroundColor',
    'uFogColor',
    'uFogDensity',
    'uFogHeight',
    'uUnderDark',
    'uUnderLight',
    'uPointLightPos',
    'uPointLightCol',
    'uHeight',
    'uRelief',
    'uMicro',
    'uGloss',
    'uStreak',
    'uWash',
    'uKnifeBias',
    'uGoldBoost',
    'uIsAdditive',
    'uIsTranslucent',
    'uOpaqueSkyBase',
    'uPortalClipActive',
    'uPortalApertureRadius',
    'uPortalCamZ',
    'uSkyPortalMode',
  ])
  const pendingRibbonProg = startProgramLink(gl, ONE_THREAD_RIBBON_VERTEX, ONE_THREAD_RIBBON_FRAGMENT, [
    'viewMatrix',
    'projectionMatrix',
    'cameraPosition',
    'uTime',
    'uRadius',
    'uMinPx',
    'uRayOrigin',
    'uRayDir',
    'uCursorActive',
    'uCursorEnergy',
    'uHeadL',
    'uTotalLength',
    'uCameraPos',
    'uPortalClipActive',
    'uPortalApertureRadius',
    'uFocusDim',
    'uOpacity',
    'uGoldBoost',
  ])
  const pendingPassThroughProg = startProgramLink(
    gl,
    PASS_THROUGH_QUAD_VERT,
    PASS_THROUGH_QUAD_FRAG,
    [
      'viewMatrix',
      'projectionMatrix',
      'uAtlas',
      'cameraPosition',
      'uPortalApertureRadius',
      'uPortalCamZ',
    ]
  )
  const pendingExtractProg = startProgramLink(gl, FULLSCREEN_VERT, BLOOM_EXTRACT_FRAG, [
    'tColor',
    'tAux',
    'uThreshold',
  ])
  const pendingBlurProg = startProgramLink(gl, FULLSCREEN_VERT, GAUSSIAN_BLUR_FRAG, [
    'tInput',
    'uTexelStep',
  ])
  const pendingRayProg = startProgramLink(gl, FULLSCREEN_VERT, LIGHT_SHAFTS_FRAG, [
    'tExtract',
    'uLightScreenPos',
    'uRayColor',
    'uRayActive',
    'uRayStepCount',
  ])
  const pendingCompositeProg = startProgramLink(gl, FULLSCREEN_VERT, COMPOSITE_FRAG, [
    'tColor',
    'tAux',
    'tWeave',
    'tBloomQuarter',
    'tBloomTwelfth',
    'tRays',
    'uResolution',
    'uWeaveOffset',
    'uCanvas',
    'uWeaveStrength',
    'uWeaveScale',
    'uImpastoRelief',
    'uCreviceAO',
    'uCompositeGloss',
    'uBloomStrength',
    'uRayStrength',
    'uContourStrength',
    'uSaturation',
    'uExposure',
    'uWarmPaper',
    'uColorHasAlpha',
  ])

  // Await Worker boot result (overlapping GPU shader compile/link!) or fall back cleanly to sync
  let bootData = workerBootPromise ? await workerBootPromise : null
  if (!bootData) {
    bootData = await bootWasmSync(wasmUrl, activeTier, query.initialStyleId)
  }

  // Finalize linked programs (already compiled in background during Worker init)
  const strokeProg = finishProgramLink(gl, pendingStrokeProg)
  const ribbonProg = finishProgramLink(gl, pendingRibbonProg)
  const passThroughProg = finishProgramLink(gl, pendingPassThroughProg)
  const extractProg = finishProgramLink(gl, pendingExtractProg)
  const blurProg = finishProgramLink(gl, pendingBlurProg)
  const rayProg = finishProgramLink(gl, pendingRayProg)
  const compositeProg = finishProgramLink(gl, pendingCompositeProg)

  // Bind fixed sampler units once per program
  gl.useProgram(strokeProg.prog)
  gl.uniform1i(strokeProg.u.uBrush, 0)
  gl.uniform1i(strokeProg.u.uBrushGrad, 1)

  gl.useProgram(passThroughProg.prog)
  gl.uniform1i(passThroughProg.u.uAtlas, 0)

  gl.useProgram(extractProg.prog)
  gl.uniform1i(extractProg.u.tColor, 0)
  gl.uniform1i(extractProg.u.tAux, 1)

  gl.useProgram(blurProg.prog)
  gl.uniform1i(blurProg.u.tInput, 0)

  gl.useProgram(rayProg.prog)
  gl.uniform1i(rayProg.u.tExtract, 0)

  gl.useProgram(compositeProg.prog)
  gl.uniform1i(compositeProg.u.tColor, 0)
  gl.uniform1i(compositeProg.u.tAux, 1)
  gl.uniform1i(compositeProg.u.tWeave, 2)
  gl.uniform1i(compositeProg.u.tBloomQuarter, 3)
  gl.uniform1i(compositeProg.u.tBloomTwelfth, 4)
  gl.uniform1i(compositeProg.u.tRays, 5)

  const {
    exports,
    memory,
    mem,
    enginePtr,
    inputPtr,
    planPtr,
    dynamicStrokesPtr,
    sanctuaryDescPtr,
    manifest,
    staticSliceFirsts,
    ribbonIndexCount,
    assets,
    worker,
  } = bootData

  canvas.dataset.bootMode = bootData.bootMode
  canvas.dataset.loadedSanctuaries = '0'
  canvas.dataset.sanctuaryOrder = ''
  canvas.dataset.hoveredTarget = '0'
  canvas.dataset.audioEnabled = '0'
  canvas.dataset.audioState = 'idle'
  if (query.shotPresetId !== 0) {
    canvas.dataset.shotPreset = String(query.shotPresetId)
    canvas.dataset.shotReady = 'false'
  }

  gl.useProgram(strokeProg.prog)
  gl.uniform2f(strokeProg.u.uInvAtlasSize, 1.0 / manifest.atlasWidth, 1.0 / manifest.atlasHeight)

  if (bootData.bootMode === 'worker') {
    await yieldToMain()
  }

  // 4. Zero-copy GPU uploads (yield between heavy uploads so main-thread tasks stay < 50 ms)
  const extAniso =
    gl.getExtension('EXT_texture_filter_anisotropic') ||
    gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic') ||
    gl.getExtension('MOZ_EXT_texture_filter_anisotropic')
  const maxAniso = extAniso ? gl.getParameter(extAniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1 : 1

  function applyBrushAnisotropy(anisoCap) {
    if (!extAniso) return
    gl.bindTexture(gl.TEXTURE_2D, brushTex)
    const level = Math.max(1, Math.min(anisoCap, maxAniso))
    gl.texParameterf(gl.TEXTURE_2D, extAniso.TEXTURE_MAX_ANISOTROPY_EXT, level)
  }

  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)

  const brushTex = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, brushTex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA8,
    manifest.atlasWidth,
    manifest.atlasHeight,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    assets.atlasU8
  )
  gl.generateMipmap(gl.TEXTURE_2D)
  applyBrushAnisotropy(activeProfile.anisoCap)

  if (bootData.bootMode === 'worker') {
    await yieldToMain()
  }

  // Half-resolution RG8 Brush Tip height-gradient texture (uBrushGrad)
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 2)
  const brushGradTex = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, brushGradTex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RG8,
    manifest.gradWidth,
    manifest.gradHeight,
    0,
    gl.RG,
    gl.UNSIGNED_BYTE,
    assets.gradU8
  )
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)

  const weaveTex = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, weaveTex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT)
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA8,
    manifest.weaveWidth,
    manifest.weaveHeight,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    assets.weaveU8
  )
  gl.generateMipmap(gl.TEXTURE_2D)

  const blackTex = createBlackPixelTexture(gl)

  if (bootData.bootMode === 'worker') {
    await yieldToMain()
  }

  // 2048x2048 Canvas2D Pass-Through Typography Atlas (top half: 32 Tech CODE_TOKENS; bottom half: Ticket 08 hook)
  const passThroughAtlas = createPassThroughAtlas(gl, {
    extAniso,
    maxAniso,
    anisoCap: activeProfile.anisoCap,
  })
  window.__passThroughAtlas = passThroughAtlas

  if (bootData.bootMode === 'worker') {
    await yieldToMain()
  }

  // Upload both 6x2 foreground and 2x1 distant/sky brushstroke strip geometries
  const stripVbo = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, stripVbo)
  gl.bufferData(gl.ARRAY_BUFFER, assets.stripVertsU8, gl.STATIC_DRAW)
  const stripIbo = gl.createBuffer()
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, stripIbo)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, assets.stripIndicesU8, gl.STATIC_DRAW)

  const stripLodVbo = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, stripLodVbo)
  gl.bufferData(gl.ARRAY_BUFFER, assets.stripLodVertsU8, gl.STATIC_DRAW)
  const stripLodIbo = gl.createBuffer()
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, stripLodIbo)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, assets.stripLodIndicesU8, gl.STATIC_DRAW)

  // Pre-allocated static + streamed Sanctuary Stroke Cloud VBO (single allocation at boot)
  const totalVboStrokeCapacity = manifest.totalStrokeCount + STREAMED_SANCTUARY_STROKE_CAPACITY
  const strokesVbo = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, strokesVbo)
  gl.bufferData(
    gl.ARRAY_BUFFER,
    totalVboStrokeCapacity * STROKE_STRIDE_BYTES,
    gl.STATIC_DRAW
  )
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, assets.strokesU8)
  let streamedStrokeCursor = manifest.totalStrokeCount

  const dynamicStrokesVbo = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, dynamicStrokesVbo)
  gl.bufferData(
    gl.ARRAY_BUFFER,
    manifest.maxDynamicStrokes * manifest.strokeStrideBytes,
    gl.DYNAMIC_DRAW
  )

  // Release references to transferred ArrayBuffers immediately after GPU upload
  bootData.assets = null

  const INSTANCE_ATTRS = [
    [2, 4, 0],
    [3, 4, 16],
    [4, 4, 32],
    [5, 4, 48],
    [6, 4, 64],
    [7, 4, 80],
    [8, 4, 96],
    [9, 3, 112],
  ]

  // Dedicated per-slice VAOs for both 6x2 and 2x1 strip meshes:
  // created at slice registration time so steady-state renderFrame issues 0 vertexAttribPointer calls.
  const staticVao6x2 = new Map()
  const staticVao2x1 = new Map()
  const dynamicVao6x2 = new Map()
  const dynamicVao2x1 = new Map()

  function buildSliceVao(instanceVbo, firstStroke, useLod2x1) {
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)

    gl.bindBuffer(gl.ARRAY_BUFFER, useLod2x1 ? stripLodVbo : stripVbo)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, manifest.stripVertexStrideBytes, 0)
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, manifest.stripVertexStrideBytes, 12)

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, useLod2x1 ? stripLodIbo : stripIbo)

    gl.bindBuffer(gl.ARRAY_BUFFER, instanceVbo)
    const byteBase = firstStroke * STROKE_STRIDE_BYTES
    for (const [loc, size, offset] of INSTANCE_ATTRS) {
      gl.enableVertexAttribArray(loc)
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, STROKE_STRIDE_BYTES, byteBase + offset)
      gl.vertexAttribDivisor(loc, 1)
    }

    gl.bindVertexArray(null)
    return vao
  }

  function registerSliceVaos(isDynamic, firstStroke) {
    const map6 = isDynamic ? dynamicVao6x2 : staticVao6x2
    const map2 = isDynamic ? dynamicVao2x1 : staticVao2x1
    const vbo = isDynamic ? dynamicStrokesVbo : strokesVbo
    if (!map6.has(firstStroke)) {
      map6.set(firstStroke, buildSliceVao(vbo, firstStroke, false))
    }
    if (!map2.has(firstStroke)) {
      map2.set(firstStroke, buildSliceVao(vbo, firstStroke, true))
    }
  }

  function getSliceVao(isDynamic, firstStroke, useLod2x1) {
    const map = isDynamic
      ? (useLod2x1 ? dynamicVao2x1 : dynamicVao6x2)
      : (useLod2x1 ? staticVao2x1 : staticVao6x2)
    let vao = map.get(firstStroke)
    if (!vao) {
      vao = buildSliceVao(isDynamic ? dynamicStrokesVbo : strokesVbo, firstStroke, useLod2x1)
      map.set(firstStroke, vao)
    }
    return vao
  }

  // Pre-create dedicated 6x2 & 2x1 VAOs for all registered static slices + dynamic slices at boot
  for (let i = 0; i < staticSliceFirsts.length; i++) {
    registerSliceVaos(false, staticSliceFirsts[i] >>> 0)
  }
  registerSliceVaos(true, 0)
  registerSliceVaos(true, GLIDER_DYNAMIC_MOTE_OFFSET)
  registerSliceVaos(true, SPATIAL_GRAPHS_DYNAMIC_OFFSET)

  // Progressive zero-copy Sanctuary slab streaming (Worker or sync fallback) + at-most-1/frame GPU upload
  const readySanctuarySlabs = []
  const uploadedSanctuaryMask = new Uint8Array(SANCTUARY_SLUGS.length)
  const uploadedSanctuaryOrder = []
  let loadedSanctuaryCount = 0
  let prioritySanctuaryId = query.shotPrioritySanctuaryId

  function validatePisb1Buffer(buffer, expectedSanctuaryId) {
    if (
      !(buffer instanceof ArrayBuffer) ||
      buffer.byteLength < PISB_HEADER_BYTES ||
      (buffer.byteLength & 3) !== 0
    ) {
      throw new Error(`Invalid PISB1 buffer length (${buffer ? buffer.byteLength : 0})`)
    }
    const hdr = new Uint32Array(buffer, 0, 8)
    const magic = hdr[0] >>> 0
    const version = hdr[1] >>> 0
    const sid = hdr[2] >>> 0
    const layerCount = hdr[3] >>> 0
    const totalStrokes = hdr[4] >>> 0
    const payloadByteOffset = hdr[5] >>> 0
    const payloadByteLength = hdr[6] >>> 0
    if (magic !== PISB_MAGIC || version !== PISB_VERSION) {
      throw new Error(`Invalid PISB1 header: magic=0x${magic.toString(16)}, version=${version}`)
    }
    if (expectedSanctuaryId >= 0 && sid !== expectedSanctuaryId) {
      throw new Error(`PISB1 sanctuary_id mismatch: expected ${expectedSanctuaryId}, got ${sid}`)
    }
    if (layerCount < 1 || layerCount > PISB_MAX_LAYERS || totalStrokes === 0) {
      throw new Error(`Invalid PISB1 counts: layers=${layerCount}, strokes=${totalStrokes}`)
    }
    if (payloadByteOffset !== PISB_HEADER_BYTES) {
      throw new Error(`Invalid PISB1 payloadByteOffset: ${payloadByteOffset}`)
    }
    const expectedPayloadBytes = totalStrokes * STROKE_STRIDE_BYTES
    if (
      payloadByteLength !== expectedPayloadBytes ||
      buffer.byteLength !== payloadByteOffset + payloadByteLength
    ) {
      throw new Error(`Invalid PISB1 payload size (${payloadByteLength} vs ${expectedPayloadBytes})`)
    }
    return { sid, layerCount, totalStrokes, payloadByteOffset, payloadByteLength }
  }

  function enqueueSanctuarySlab(sanctuaryId, buffer) {
    if (sanctuaryId < 0 || sanctuaryId >= SANCTUARY_SLUGS.length) return
    if (uploadedSanctuaryMask[sanctuaryId]) return
    for (let i = 0; i < readySanctuarySlabs.length; i++) {
      if (readySanctuarySlabs[i].sanctuaryId === sanctuaryId) return
    }
    if (sanctuaryId === prioritySanctuaryId) {
      readySanctuarySlabs.unshift({ sanctuaryId, buffer })
    } else {
      readySanctuarySlabs.push({ sanctuaryId, buffer })
    }
  }

  function uploadAndRegisterSanctuarySlab(expectedSanctuaryId, buffer) {
    if (expectedSanctuaryId < 0 || expectedSanctuaryId >= SANCTUARY_SLUGS.length) return
    if (uploadedSanctuaryMask[expectedSanctuaryId]) return

    const info = validatePisb1Buffer(buffer, expectedSanctuaryId)
    if (streamedStrokeCursor + info.totalStrokes > totalVboStrokeCapacity) {
      console.error(
        `[Painted Ignition] Sanctuary VBO overflow for id=${info.sid}: ` +
          `${streamedStrokeCursor} + ${info.totalStrokes} > ${totalVboStrokeCapacity}`
      )
      return
    }

    const hdrU32 = new Uint32Array(buffer, 0, PISB_HEADER_WORDS)
    const hdrF32 = new Float32Array(buffer, 0, PISB_HEADER_WORDS)
    const payloadU8 = new Uint8Array(buffer, info.payloadByteOffset, info.payloadByteLength)

    // Single zero-copy sub-buffer upload directly into pre-allocated GPU VBO
    gl.bindBuffer(gl.ARRAY_BUFFER, strokesVbo)
    gl.bufferSubData(gl.ARRAY_BUFFER, streamedStrokeCursor * STROKE_STRIDE_BYTES, payloadU8)

    // Pack compact 264-word SanctuaryDesc into reusable WASM scratch pointer (0 static vertices in WASM!)
    const dstU32 = mem.subU32(sanctuaryDescPtr, SANCTUARY_DESC_WORDS)
    const dstF32 = mem.subF32(sanctuaryDescPtr, SANCTUARY_DESC_WORDS)
    dstU32.fill(0)
    dstU32[0] = info.sid
    dstU32[1] = info.layerCount
    dstU32[2] = info.totalStrokes
    dstU32[3] = 0
    dstF32.set(hdrF32.subarray(8, 12), 4) // group_offset [4]
    dstF32.set(hdrF32.subarray(12, 76), 8) // pivots [64]

    for (let li = 0; li < info.layerCount; li++) {
      const srcBase = 76 + li * SANCTUARY_LAYER_DESC_WORDS
      const dstBase = 72 + li * SANCTUARY_LAYER_DESC_WORDS
      const localFirst = hdrU32[srcBase + 0] >>> 0
      const globalFirst = (streamedStrokeCursor + localFirst) >>> 0

      dstU32[dstBase + 0] = globalFirst
      dstU32[dstBase + 1] = hdrU32[srcBase + 1] >>> 0
      dstU32[dstBase + 2] = hdrU32[srcBase + 2] >>> 0
      dstU32[dstBase + 3] = hdrU32[srcBase + 3] >>> 0
      dstU32[dstBase + 4] = hdrU32[srcBase + 4] >>> 0
      dstU32[dstBase + 5] = 0
      dstU32[dstBase + 6] = 0
      dstU32[dstBase + 7] = 0
      dstF32[dstBase + 8] = hdrF32[srcBase + 8]
      dstF32[dstBase + 9] = hdrF32[srcBase + 9]
      dstF32[dstBase + 10] = hdrF32[srcBase + 10]
      dstF32[dstBase + 11] = hdrF32[srcBase + 11]

      // Pre-create dedicated 6x2 and 2x1 WebGL2 VAOs right at upload/registration time
      registerSliceVaos(false, globalFirst)
    }

    const regOk = exports.ignition_register_sanctuary(enginePtr, sanctuaryDescPtr) >>> 0
    if (regOk === 0) {
      console.error(`[Painted Ignition] ignition_register_sanctuary failed for id=${info.sid}`)
      return
    }

    streamedStrokeCursor += info.totalStrokes
    uploadedSanctuaryMask[info.sid] = 1
    loadedSanctuaryCount++
    uploadedSanctuaryOrder.push(info.sid)
    canvas.dataset.loadedSanctuaries = String(loadedSanctuaryCount)
    canvas.dataset.sanctuaryOrder = uploadedSanctuaryOrder.join(',')
  }

  // Sync fallback streaming queue (used when ?worker=0 or Web Workers are unavailable)
  const sanctuaryBaseUrl = new URL('./sanctuaries/', import.meta.url).href
  const syncSanctuaryQueue = ONE_THREAD_TOUR_SANCTUARY_ORDER.slice()
  const syncFetchedSanctuaries = new Set()
  let syncInFlightSanctuaryId = -1
  let syncStreamRunning = false

  async function pumpSyncSanctuaryQueue() {
    if (syncStreamRunning) return
    syncStreamRunning = true
    try {
      while (syncSanctuaryQueue.length > 0) {
        const sid = syncSanctuaryQueue.shift()
        if (syncFetchedSanctuaries.has(sid) || uploadedSanctuaryMask[sid]) continue
        syncInFlightSanctuaryId = sid
        try {
          const slug = SANCTUARY_SLUGS[sid]
          const resp = await fetch(new URL(`${slug}.bin`, sanctuaryBaseUrl).href)
          if (!resp.ok) {
            throw new Error(`Failed to fetch ${slug}.bin (${resp.status})`)
          }
          const buffer = await resp.arrayBuffer()
          validatePisb1Buffer(buffer, sid)
          syncFetchedSanctuaries.add(sid)
          syncInFlightSanctuaryId = -1
          enqueueSanctuarySlab(sid, buffer)
        } catch (err) {
          syncInFlightSanctuaryId = -1
          console.warn(`[Painted Ignition] Sync sanctuary fetch failed (id=${sid}):`, err)
        }
      }
    } finally {
      syncStreamRunning = false
      if (syncSanctuaryQueue.length > 0) {
        pumpSyncSanctuaryQueue()
      }
    }
  }

  function prioritizeSanctuaryStream(sanctuaryId) {
    if (typeof sanctuaryId !== 'number' || !Number.isFinite(sanctuaryId)) return
    const sid = sanctuaryId | 0
    if (sid < 0 || sid >= SANCTUARY_SLUGS.length) return
    prioritySanctuaryId = sid
    if (uploadedSanctuaryMask[sid]) return

    for (let i = 0; i < readySanctuarySlabs.length; i++) {
      if (readySanctuarySlabs[i].sanctuaryId === sid) {
        if (i > 0) {
          const [item] = readySanctuarySlabs.splice(i, 1)
          readySanctuarySlabs.unshift(item)
        }
        return
      }
    }

    if (worker) {
      worker.postMessage({ type: 'prioritize-sanctuary', sanctuaryId: sid })
    } else if (!syncFetchedSanctuaries.has(sid) && syncInFlightSanctuaryId !== sid) {
      const idx = syncSanctuaryQueue.indexOf(sid)
      if (idx >= 0) syncSanctuaryQueue.splice(idx, 1)
      syncSanctuaryQueue.unshift(sid)
      if (!syncStreamRunning) {
        pumpSyncSanctuaryQueue()
      }
    }
  }

  window.__prioritizeSanctuary = prioritizeSanctuaryStream

  if (worker) {
    worker.addEventListener('message', (event) => {
      const msg = event.data
      if (!msg || typeof msg.type !== 'string') return
      if (msg.type === 'sanctuary-slab' && msg.buffer instanceof ArrayBuffer) {
        enqueueSanctuarySlab(msg.sanctuaryId | 0, msg.buffer)
      } else if (msg.type === 'sanctuary-error') {
        console.warn(
          `[Painted Ignition] Worker sanctuary stream error (id=${msg.sanctuaryId}): ${msg.message}`
        )
      }
    })
    worker.postMessage({
      type: 'start-sanctuary-stream',
      baseUrl: sanctuaryBaseUrl,
      priorityId: prioritySanctuaryId >= 0 ? prioritySanctuaryId : undefined,
    })
  } else {
    if (prioritySanctuaryId >= 0) {
      const idx = syncSanctuaryQueue.indexOf(prioritySanctuaryId)
      if (idx > 0) {
        syncSanctuaryQueue.splice(idx, 1)
        syncSanctuaryQueue.unshift(prioritySanctuaryId)
      }
    }
    pumpSyncSanctuaryQueue()
  }

  // Dedicated static VBO/IBO/VAO for the 900-segment One Thread continuous luminous ribbon
  const ribbonVbo = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, ribbonVbo)
  gl.bufferData(gl.ARRAY_BUFFER, assets.ribbonVertsU8, gl.STATIC_DRAW)

  const ribbonIbo = gl.createBuffer()
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ribbonIbo)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, assets.ribbonIndicesU8, gl.STATIC_DRAW)

  const ribbonVao = gl.createVertexArray()
  gl.bindVertexArray(ribbonVao)
  gl.bindBuffer(gl.ARRAY_BUFFER, ribbonVbo)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ribbonIbo)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, RIBBON_VERT_STRIDE_BYTES, 0)
  gl.enableVertexAttribArray(1)
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, RIBBON_VERT_STRIDE_BYTES, 12)
  gl.enableVertexAttribArray(2)
  gl.vertexAttribPointer(2, 1, gl.FLOAT, false, RIBBON_VERT_STRIDE_BYTES, 24)
  gl.enableVertexAttribArray(3)
  gl.vertexAttribPointer(3, 1, gl.FLOAT, false, RIBBON_VERT_STRIDE_BYTES, 28)
  gl.enableVertexAttribArray(4)
  gl.vertexAttribPointer(4, 1, gl.FLOAT, false, RIBBON_VERT_STRIDE_BYTES, 32)
  gl.bindVertexArray(null)

  const fullscreenVao = gl.createVertexArray()
  gl.bindVertexArray(null)

  // Dedicated pre-created VAO & dynamic instance VBO for up to 192 PassThroughQuad cards
  // (0 steady-state vertexAttribPointer calls in renderFrame)
  const passThroughCornerVbo = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, passThroughCornerVbo)
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5]),
    gl.STATIC_DRAW
  )

  const passThroughQuadIbo = gl.createBuffer()
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, passThroughQuadIbo)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW)

  const passThroughVbo = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, passThroughVbo)
  gl.bufferData(
    gl.ARRAY_BUFFER,
    MAX_PASS_THROUGH_QUADS * PASS_THROUGH_QUAD_STRIDE_BYTES,
    gl.DYNAMIC_DRAW
  )

  const passThroughVao = gl.createVertexArray()
  gl.bindVertexArray(passThroughVao)
  gl.bindBuffer(gl.ARRAY_BUFFER, passThroughCornerVbo)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, passThroughQuadIbo)
  gl.bindBuffer(gl.ARRAY_BUFFER, passThroughVbo)
  for (let attrIdx = 0; attrIdx < 4; attrIdx++) {
    const loc = 2 + attrIdx
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, PASS_THROUGH_QUAD_STRIDE_BYTES, attrIdx * 16)
    gl.vertexAttribDivisor(loc, 1)
  }
  gl.bindVertexArray(null)
  let lastPassThroughQuadCount = -1

  // 5. Render targets, native scroll track sync, & resize handling
  const scrollTrack = document.getElementById('scroll-track')
  let viewportW = 1
  let viewportH = 1
  let pixelRatio = 1
  let targets = null

  function getMaxScrollY() {
    const trackHeight = scrollTrack
      ? scrollTrack.scrollHeight
      : document.documentElement.scrollHeight
    return Math.max(1, trackHeight - (window.innerHeight || viewportH || 1))
  }

  function readScrollNorm() {
    const norm = (window.scrollY || 0) / getMaxScrollY()
    return Math.min(1, Math.max(0, Number.isFinite(norm) ? norm : 0))
  }

  let lastScrollNorm = readScrollNorm()
  let expectedScrollY = null
  let syncScrollFromBlood = false
  let prevBloodTimelineNorm = -1
  let settledSyncFrames = 0

  // 6. Input state (native scrollbar + wheel/keys + mouse drag-look + multi-touch scroll/look)
  let pendingScrollDelta = query.shotPresetId === 0 ? 0 : lastScrollNorm
  let pendingDragX = 0
  let pendingDragY = 0
  let pendingKeyAction = KEY_ACTION_NONE
  const actionQueue = []
  let pointerNdcX = 0
  let pointerNdcY = 0
  let pointerActive = 0
  let isDragging = 0
  let activeMousePointerId = null
  let lastMouseX = 0
  let lastMouseY = 0
  let pointerDownX = 0
  let pointerDownY = 0
  let pointerMaxTravelPx = 0
  let lastHoveredTargetId = 0
  const activeTouches = new Map()
  let twoFingerPrevY = null
  let lastNavPhase = NAV_PHASE_ENTRY_CORRIDOR

  function enqueueAction(code, arg = 0) {
    actionQueue.push({ code, arg })
    if (
      code === EDITORIAL_ACTIONS.DISMISS_INTRO ||
      code === EDITORIAL_ACTIONS.JUMP_STOP ||
      code === EDITORIAL_ACTIONS.STEP_STOP ||
      code === EDITORIAL_ACTIONS.JUMP_TIMELINE_MILLI ||
      code === ACTION_POINTER_CLICK_3D
    ) {
      syncScrollFromBlood = true
      settledSyncFrames = 0
    }
  }

  const soundEngine = createSoundEngine()
  let lastAudioEnabledAttr = '0'
  let lastAudioStateAttr = 'idle'
  let shotReadyMarked = false

  const editorialRoot = document.getElementById('editorial-root')
  const editorial = editorialRoot
    ? createEditorialProjector({
        root: editorialRoot,
        initialBypassIntro: query.shotPresetId !== 0,
        isShotMode: query.shotPresetId !== 0,
        onAction: enqueueAction,
        onKeyAction: (keyAct) => {
          pendingKeyAction = keyAct
        },
        onWheelDismiss: (deltaNorm) => {
          pendingScrollDelta += deltaNorm
          syncScrollFromBlood = true
          settledSyncFrames = 0
        },
        onPrioritizeSanctuary: (sanctuaryId) => {
          if (typeof window.__prioritizeSanctuary === 'function') {
            window.__prioritizeSanctuary(sanctuaryId)
          }
        },
        onAudioGesture: (willEnable) => {
          if (willEnable) {
            soundEngine.unlockFromGesture(true)
          }
        },
      })
    : null

  function applyVirtualScrollDelta(deltaNorm) {
    if (!Number.isFinite(deltaNorm) || deltaNorm === 0) return
    syncScrollFromBlood = false
    const nextNorm = Math.min(1, Math.max(0, lastScrollNorm + deltaNorm))
    const applied = nextNorm - lastScrollNorm
    if (applied === 0) return
    pendingScrollDelta += applied
    lastScrollNorm = nextNorm
    const targetY = nextNorm * getMaxScrollY()
    expectedScrollY = targetY
    window.scrollTo(0, targetY)
  }

  function resize(force = false) {
    const rawDpr = window.devicePixelRatio || 1
    pixelRatio = Math.min(rawDpr, activeProfile.dprCap) * activeProfile.renderScale
    viewportW = Math.max(1, window.innerWidth || canvas.clientWidth || 1280)
    viewportH = Math.max(1, window.innerHeight || canvas.clientHeight || 720)
    const fbW = Math.max(2, Math.floor(viewportW * pixelRatio))
    const fbH = Math.max(2, Math.floor(viewportH * pixelRatio))

    // Preserve normalized scroll position across viewport height changes without phantom delta
    const targetY = lastScrollNorm * getMaxScrollY()
    if (Math.abs((window.scrollY || 0) - targetY) > 1.5) {
      expectedScrollY = targetY
      window.scrollTo(0, targetY)
    }

    if (!force && targets && targets.w === fbW && targets.h === fbH) return

    canvas.width = fbW
    canvas.height = fbH
    disposeRenderTargets(gl, targets)
    targets = createRenderTargets(gl, fbW, fbH, capabilities, activeProfile)
    canvas.dataset.samples = String(targets.samples)
  }

  resize(true)
  window.addEventListener('resize', () => resize(false))

  // Closed-loop rolling-window one-way step-down (strictly disabled whenever ?tier= is in URL)
  const stepDownMonitor = createFrameStepDownMonitor({
    enabled: !query.tierLockedByUrl,
    initialTier: activeTier,
    onStepDown(nextTier) {
      activeTier = nextTier
      activeProfile = getTierProfile(activeTier, capabilities)
      canvas.dataset.tier = activeProfile.name
      applyBrushAnisotropy(activeProfile.anisoCap)
      passThroughAtlas.setAnisotropy(activeProfile.anisoCap)
      resize(true)
    },
  })

  window.addEventListener(
    'scroll',
    () => {
      if (query.shotPresetId !== 0) return
      if (editorial && !editorial.getIntroDismissed()) return
      const y = window.scrollY || 0
      if (expectedScrollY !== null && Math.abs(y - expectedScrollY) <= 4.0) {
        expectedScrollY = null
        return
      }
      expectedScrollY = null
      syncScrollFromBlood = false
      const nextNorm = readScrollNorm()
      const delta = nextNorm - lastScrollNorm
      if (delta !== 0) {
        pendingScrollDelta += delta
        lastScrollNorm = nextNorm
      }
    },
    { passive: true }
  )

  // Passive window pointer tracking feeds parallax even while hovering Intro Cover / Sanctuary Pages
  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch') return
      pointerNdcX = (e.clientX / viewportW) * 2 - 1
      pointerNdcY = -(e.clientY / viewportH) * 2 + 1
      pointerActive = 1
    },
    { passive: true }
  )

  function getTouchCentroidY() {
    let sumY = 0
    let count = 0
    for (const pt of activeTouches.values()) {
      sumY += pt.y
      count++
      if (count === 2) break
    }
    return count > 0 ? sumY / count : 0
  }

  function clearAllDragState() {
    activeMousePointerId = null
    activeTouches.clear()
    twoFingerPrevY = null
    isDragging = 0
  }

  const coarseMq = window.matchMedia('(pointer: coarse)')
  const reducedMotionMq = window.matchMedia('(prefers-reduced-motion: reduce)')
  let guardFlags = 0
  function updateGuardFlags() {
    guardFlags =
      (coarseMq.matches ? GUARD_COARSE_POINTER : 0) |
      (reducedMotionMq.matches ? GUARD_REDUCED_MOTION : 0)
  }
  updateGuardFlags()
  coarseMq.addEventListener?.('change', updateGuardFlags)
  reducedMotionMq.addEventListener?.('change', updateGuardFlags)

  // Trusted mouse wheel & trackpad scroll flow natively through #scroll-track -> window 'scroll'
  // (zero double-counting); untrusted synthetic WheelEvents are synced cleanly via applyVirtualScrollDelta.
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (e.isTrusted) return
      const scale = e.deltaMode === 1 ? 0.04 : e.deltaMode === 2 ? 0.35 : 0.0012
      applyVirtualScrollDelta(e.deltaY * scale)
    },
    { passive: true }
  )

  canvas.addEventListener('pointerdown', (e) => {
    pointerNdcX = (e.clientX / viewportW) * 2 - 1
    pointerNdcY = -(e.clientY / viewportH) * 2 + 1
    pointerActive = 1

    if (e.pointerType === 'touch') {
      activeTouches.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
        downX: e.clientX,
        downY: e.clientY,
        maxTravel: 0,
      })
      isDragging = activeMousePointerId !== null ? 1 : 0
      twoFingerPrevY = activeTouches.size >= 2 ? getTouchCentroidY() : null
      return
    }

    if (e.button !== 0) return
    activeMousePointerId = e.pointerId
    lastMouseX = e.clientX
    lastMouseY = e.clientY
    pointerDownX = e.clientX
    pointerDownY = e.clientY
    pointerMaxTravelPx = 0
    isDragging = 1
    canvas.setPointerCapture?.(e.pointerId)
  })

  canvas.addEventListener('pointermove', (e) => {
    pointerNdcX = (e.clientX / viewportW) * 2 - 1
    pointerNdcY = -(e.clientY / viewportH) * 2 + 1
    pointerActive = 1

    const invH = 1 / Math.max(1, viewportH)

    if (e.pointerType === 'touch') {
      const prev = activeTouches.get(e.pointerId)
      if (!prev) return
      const dy = (e.clientY - prev.y) * invH
      prev.x = e.clientX
      prev.y = e.clientY
      const travel = Math.hypot(e.clientX - prev.downX, e.clientY - prev.downY)
      if (travel > prev.maxTravel) prev.maxTravel = travel

      isDragging = activeMousePointerId !== null ? 1 : 0

      // Trusted touch drags scroll natively via touch-action: pan-y -> #scroll-track -> window 'scroll'
      // (zero double-counting and no freecam drag-look on mobile); untrusted synthetic touch events
      // still drive virtual scroll cleanly.
      if (!e.isTrusted) {
        if (activeTouches.size >= 2) {
          const avgY = getTouchCentroidY()
          if (twoFingerPrevY !== null) {
            applyVirtualScrollDelta(-(avgY - twoFingerPrevY) * invH * 2.2)
          }
          twoFingerPrevY = avgY
        } else {
          applyVirtualScrollDelta(-dy * 1.8)
        }
      } else if (activeTouches.size >= 2) {
        twoFingerPrevY = getTouchCentroidY()
      }
      return
    }

    if (activeMousePointerId !== null && e.pointerId === activeMousePointerId) {
      // Guard against missed pointerup outside the window
      if (e.pointerType === 'mouse' && (e.buttons & 1) === 0) {
        activeMousePointerId = null
        isDragging = 0
        return
      }
      const dx = (e.clientX - lastMouseX) * invH
      const dy = (e.clientY - lastMouseY) * invH
      lastMouseX = e.clientX
      lastMouseY = e.clientY
      const travel = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY)
      if (travel > pointerMaxTravelPx) pointerMaxTravelPx = travel
      pendingDragX += dx
      pendingDragY += dy
    }
  })

  const endPointer = (e) => {
    if (e.pointerType === 'touch' || activeTouches.has(e.pointerId)) {
      const touchInfo = activeTouches.get(e.pointerId)
      const wasSingleTouch = activeTouches.size === 1
      activeTouches.delete(e.pointerId)
      if (activeTouches.size >= 2) {
        twoFingerPrevY = getTouchCentroidY()
      } else {
        twoFingerPrevY = null
        let didTap3d = false
        if (
          e.type === 'pointerup' &&
          wasSingleTouch &&
          touchInfo &&
          (!editorial || editorial.getIntroDismissed())
        ) {
          const finalTravel = Math.max(
            touchInfo.maxTravel,
            Math.hypot(e.clientX - touchInfo.downX, e.clientY - touchInfo.downY)
          )
          if (finalTravel < POINTER_CLICK_MAX_TRAVEL_PX) {
            pointerNdcX = (e.clientX / viewportW) * 2 - 1
            pointerNdcY = -(e.clientY / viewportH) * 2 + 1
            pointerActive = 1
            enqueueAction(ACTION_POINTER_CLICK_3D, 0)
            didTap3d = true
          }
        }
        if (!didTap3d && activeTouches.size === 0 && activeMousePointerId === null) {
          pointerActive = 0
        }
      }
      isDragging = activeMousePointerId !== null ? 1 : 0
    }
    if (e.pointerId === activeMousePointerId) {
      if (e.type === 'pointerup' && e.button === 0) {
        const finalTravel = Math.max(
          pointerMaxTravelPx,
          Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY)
        )
        pointerNdcX = (e.clientX / viewportW) * 2 - 1
        pointerNdcY = -(e.clientY / viewportH) * 2 + 1
        pointerActive = 1
        if (
          finalTravel < POINTER_CLICK_MAX_TRAVEL_PX &&
          (!editorial || editorial.getIntroDismissed())
        ) {
          enqueueAction(ACTION_POINTER_CLICK_3D, 0)
        }
      }
      activeMousePointerId = null
      isDragging = 0
    }
  }
  canvas.addEventListener('pointerup', endPointer)
  canvas.addEventListener('pointercancel', endPointer)
  canvas.addEventListener('lostpointercapture', endPointer)
  canvas.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'touch' && activeMousePointerId === null) {
      pointerActive = 0
    }
  })
  window.addEventListener('blur', clearAllDragState)
  document.addEventListener('visibilitychange', () => {
    stepDownMonitor.resetGap()
    if (document.hidden) clearAllDragState()
  })

  window.addEventListener('keydown', (e) => {
    if (editorial && editorial.handleKeyDown(e)) return
    if (e.metaKey || e.ctrlKey || e.altKey) return
    switch (e.code) {
      case 'ArrowDown':
        if (!e.isTrusted) applyVirtualScrollDelta(0.12)
        break
      case 'ArrowUp':
        if (!e.isTrusted) applyVirtualScrollDelta(-0.12)
        break
      case 'PageDown':
        if (!e.isTrusted) applyVirtualScrollDelta(0.35)
        break
      case 'PageUp':
        if (!e.isTrusted) applyVirtualScrollDelta(-0.35)
        break
      default:
        break
    }
  })

  // Reusable scratch buffers & cached linear-memory views for zero-GC render loop
  const clearColor0 = new Float32Array(4)
  let cachedBuf = null
  let inF32 = null
  let inU32 = null
  let pF32 = null
  let pU32 = null

  function syncFrameViews() {
    if (memory.buffer !== cachedBuf) {
      cachedBuf = memory.buffer
      inF32 = new Float32Array(cachedBuf, inputPtr, INPUT_WORDS)
      inU32 = new Uint32Array(cachedBuf, inputPtr, INPUT_WORDS)
      pF32 = new Float32Array(cachedBuf, planPtr, PLAN_TOTAL_WORDS)
      pU32 = new Uint32Array(cachedBuf, planPtr, PLAN_TOTAL_WORDS)
    }
  }

  // 7. Single-crossing frame loop
  let startTimeMs = null
  let prevTimeMs = null

  function renderFrame(nowMs) {
    if (startTimeMs === null) {
      startTimeMs = nowMs
      prevTimeMs = nowMs - 16.6667
    }
    const timeSec = (nowMs - startTimeMs) * 0.001
    const rawDtMs = nowMs - prevTimeMs
    const rawDt = rawDtMs * 0.001
    const dtSec = Math.min(0.1, Math.max(0.001, rawDt))
    prevTimeMs = nowMs

    stepDownMonitor.recordFrame(rawDtMs, document.hidden)

    // Progressive GPU streaming: upload & register at most ONE Sanctuary slab per frame
    if (readySanctuarySlabs.length > 0) {
      const nextSlab = readySanctuarySlabs.shift()
      uploadAndRegisterSanctuarySlab(nextSlab.sanctuaryId, nextSlab.buffer)
    }

    // Write v2 FrameInput directly into WASM linear memory
    syncFrameViews()
    inF32[0] = timeSec
    inF32[1] = dtSec
    inF32[2] = viewportW
    inF32[3] = viewportH
    inF32[4] = pixelRatio
    inF32[5] = pendingScrollDelta
    inF32[6] = pointerNdcX
    inF32[7] = pointerNdcY
    inF32[8] = pendingDragX
    inF32[9] = pendingDragY
    inU32[10] = pointerActive
    inU32[11] = isDragging
    inU32[12] = guardFlags
    inU32[13] = pendingKeyAction
    inU32[14] = activeTier
    const nextAction = actionQueue.length > 0 ? actionQueue.shift() : null
    inU32[15] = nextAction ? nextAction.code : ACTION_NONE
    inU32[16] = nextAction ? nextAction.arg : 0
    inU32[17] = query.shotPresetId
    inU32[18] = 0
    inU32[19] = 0

    // Reset one-shot input accumulators
    pendingScrollDelta = 0
    pendingDragX = 0
    pendingDragY = 0
    pendingKeyAction = KEY_ACTION_NONE

    // Single WASM crossing per frame
    exports.ignition_frame(
      enginePtr,
      inputPtr,
      planPtr,
      dynamicStrokesPtr,
      MAX_DYNAMIC_STROKE_FLOATS
    )
    syncFrameViews()

    const batchCount = Math.min(MAX_DRAW_BATCHES, pU32[PLAN_BATCH_COUNT_WORD] >>> 0)
    const activeStyleId = pU32[PLAN_ACTIVE_STYLE_ID_WORD] >>> 0
    if (activeStyleId !== lastStyleId) {
      lastStyleId = activeStyleId
      canvas.dataset.style = STYLE_NAMES[activeStyleId] || 'impasto'
    }
    const hoveredTargetId = pU32[PLAN_HOVERED_TARGET_WORD] >>> 0
    if (hoveredTargetId !== lastHoveredTargetId) {
      lastHoveredTargetId = hoveredTargetId
      canvas.dataset.hoveredTarget = String(hoveredTargetId)
      canvas.style.cursor = hoveredTargetId !== 0 ? 'pointer' : ''
    }
    lastNavPhase = pU32[PLAN_NAV_PHASE_WORD] >>> 0

    // Project stateless vanilla editorial surfaces strictly from Blood's FramePlan
    const bloodTimelineNorm = pF32[PLAN_TIMELINE_PROGRESS_WORD]
    const introDismissed = pU32[PLAN_RESERVED_HDR_WORD + 3] >>> 0
    const audioEnabled = pU32[PLAN_RESERVED_HDR_WORD + 1] >>> 0
    const audioFlags = pU32[PLAN_AUDIO_FLAGS_WORD] >>> 0
    const shotReady = pU32[PLAN_SHOT_READY_WORD] >>> 0

    // Project continuous envelopes & rising-edge one-shots onto gesture-unlocked WebAudio
    soundEngine.applyFrame(pF32, PLAN_AUDIO_ENVELOPES_WORD, audioFlags, audioEnabled)
    const audioEnabledStr = String(audioEnabled)
    if (audioEnabledStr !== lastAudioEnabledAttr) {
      lastAudioEnabledAttr = audioEnabledStr
      canvas.dataset.audioEnabled = audioEnabledStr
    }
    const audioStateStr = soundEngine.getState().contextState
    if (audioStateStr !== lastAudioStateAttr) {
      lastAudioStateAttr = audioStateStr
      canvas.dataset.audioState = audioStateStr
    }

    if (editorial) {
      editorial.update({
        introDismissed,
        introDismissProgress: pF32[PLAN_INTRO_DISMISS_WORD],
        cleanCanvasActive: pU32[PLAN_CLEAN_CANVAS_WORD] >>> 0,
        audioEnabled,
        timelineProgress: bloodTimelineNorm,
        activeSanctuaryIndex: pU32[PLAN_ACTIVE_SANCTUARY_WORD] >>> 0,
        activeAct: pU32[PLAN_ACTIVE_ACT_WORD] >>> 0,
        textZoneRight: pU32[PLAN_RESERVED_HDR_WORD] >>> 0,
        activeCaseOrMode: pU32[PLAN_ACTIVE_CASE_MODE_WORD] >>> 0,
        activeStyleId,
        pointerNdcX: pF32[40],
        pointerNdcY: pF32[41],
        pointerInfluence: pF32[44],
        guardFlags,
      })
    }

    // Keep native #scroll-track synchronized during Blood-driven jumps without scroll-fight loops
    if (syncScrollFromBlood && introDismissed !== 0) {
      const clampedNorm = Math.min(1, Math.max(0, Number.isFinite(bloodTimelineNorm) ? bloodTimelineNorm : 0))
      lastScrollNorm = clampedNorm
      const targetY = Math.round(clampedNorm * getMaxScrollY())
      if (Math.abs((window.scrollY || 0) - targetY) > 1.5) {
        expectedScrollY = targetY
        window.scrollTo(0, targetY)
      }
      if (Math.abs(clampedNorm - prevBloodTimelineNorm) < 0.00002) {
        settledSyncFrames++
        if (settledSyncFrames >= 4) syncScrollFromBlood = false
      } else {
        settledSyncFrames = 0
      }
      prevBloodTimelineNorm = clampedNorm
    }
    const dynamicStrokeCount = Math.min(
      manifest.maxDynamicStrokes,
      pU32[PLAN_DYNAMIC_STROKE_COUNT_WORD] >>> 0
    )

    if (dynamicStrokeCount > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, dynamicStrokesVbo)
      gl.bufferSubData(
        gl.ARRAY_BUFFER,
        0,
        mem.subU8(dynamicStrokesPtr, dynamicStrokeCount * STROKE_STRIDE_BYTES)
      )
    }

    // ------------------------------------------------------------------
    // Pass 0: Render 3D Stroke Cloud batches into 4x MSAA Dual-Target MRT
    // ------------------------------------------------------------------
    // Unbind previous frame's MRT textures on units 1..5 to avoid feedback warnings when samples == 0
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, null)
    gl.activeTexture(gl.TEXTURE3)
    gl.bindTexture(gl.TEXTURE_2D, null)
    gl.activeTexture(gl.TEXTURE4)
    gl.bindTexture(gl.TEXTURE_2D, null)
    gl.activeTexture(gl.TEXTURE5)
    gl.bindTexture(gl.TEXTURE_2D, null)

    const mrtFbo = targets.samples > 0 ? targets.msaaFbo : targets.singleMrtFbo
    gl.bindFramebuffer(gl.FRAMEBUFFER, mrtFbo)
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1])
    gl.viewport(0, 0, targets.w, targets.h)
    gl.disable(gl.CULL_FACE)
    gl.colorMask(true, true, true, true)
    gl.depthMask(true)

    clearColor0[0] = pF32[177]
    clearColor0[1] = pF32[178]
    clearColor0[2] = pF32[179]
    clearColor0[3] = 0.0
    gl.clearBufferfv(gl.COLOR, 0, clearColor0)
    gl.clearBufferfv(gl.COLOR, 1, CLEAR_ZERO)
    gl.clearBufferfv(gl.DEPTH, 0, CLEAR_DEPTH_ONE)

    gl.useProgram(strokeProg.prog)
    const su = strokeProg.u

    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, brushTex)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, brushGradTex)

    // Frame-level uniforms
    gl.uniformMatrix4fv(su.viewMatrix, false, pF32, 0, 16)
    gl.uniformMatrix4fv(su.projectionMatrix, false, pF32, 16, 16)
    gl.uniform3f(su.cameraPosition, pF32[32], pF32[33], pF32[34])

    gl.uniform1f(su.uTime, pF32[36])
    gl.uniform1f(su.uPxScale, pF32[37])
    gl.uniform1f(su.uPortalApertureRadius, pF32[38])
    gl.uniform1f(su.uPortalCamZ, pF32[39])

    gl.uniform2f(su.uPointerNdc, pF32[40], pF32[41])
    gl.uniform2f(su.uPointerVel, pF32[42], pF32[43])
    gl.uniform1f(su.uPointerInfluence, pF32[44])

    gl.uniform3f(su.uSunDir, pF32[48], pF32[49], pF32[50])
    gl.uniform3f(su.uSunColor, pF32[52], pF32[53], pF32[54])
    gl.uniform3f(su.uSkyColor, pF32[56], pF32[57], pF32[58])
    gl.uniform3f(su.uGroundColor, pF32[60], pF32[61], pF32[62])
    gl.uniform3f(su.uFogColor, pF32[64], pF32[65], pF32[66])
    gl.uniform1f(su.uFogDensity, pF32[67])
    gl.uniform3f(su.uUnderDark, pF32[68], pF32[69], pF32[70])
    gl.uniform1f(su.uFogHeight, pF32[71])
    gl.uniform3f(su.uUnderLight, pF32[72], pF32[73], pF32[74])

    gl.uniform4fv(su.uPointLightPos, pF32, 76, 32)
    gl.uniform4fv(su.uPointLightCol, pF32, 108, 32)

    // Paint Style stroke uniforms (words 140..151)
    gl.uniform1f(su.uHeight, pF32[140])
    gl.uniform1f(su.uRelief, pF32[141])
    gl.uniform1f(su.uMicro, pF32[142])
    gl.uniform1f(su.uGloss, pF32[143])
    gl.uniform1f(su.uTwoTone, pF32[144])
    gl.uniform1f(su.uStreak, pF32[145])
    gl.uniform1f(su.uWash, pF32[146])
    gl.uniform1f(su.uKnifeBias, pF32[147])
    gl.uniform1f(su.uSwirlAmp, pF32[148])
    gl.uniform1f(su.uGoldBoost, pF32[149])
    const baseDabScale = pF32[150]
    gl.uniform1f(su.uDabScale, baseDabScale)
    gl.uniform1f(su.uInkLine, pF32[151])

    for (let i = 0; i < batchCount; i++) {
      const b = PLAN_BATCHES_START_WORD + i * DRAW_BATCH_WORDS
      const firstStroke = pU32[b + 0] >>> 0
      const strokeCount = pU32[b + 1] >>> 0
      const blendMode = pU32[b + 2] >>> 0
      const flags = pU32[b + 3] >>> 0
      const opacity = pF32[b + 20]

      if (strokeCount === 0 || opacity <= 0.001) continue

      const useLod2x1 = (flags & BATCH_FLAG_STRIP_2X1) !== 0
      const isOpaqueSkyBase = (flags & BATCH_FLAG_OPAQUE_SKY_BASE) !== 0
      const isDynamic = (flags & BATCH_FLAG_DYNAMIC_SLICE) !== 0

      if ((flags & BATCH_FLAG_DEPTH_TEST) !== 0) {
        gl.enable(gl.DEPTH_TEST)
      } else {
        gl.disable(gl.DEPTH_TEST)
      }
      gl.depthMask((flags & BATCH_FLAG_DEPTH_WRITE) !== 0)
      gl.uniform1f(su.uPortalClipActive, (flags & BATCH_FLAG_PORTAL_CLIP) !== 0 ? 1.0 : 0.0)
      gl.uniform1f(su.uOpaqueSkyBase, isOpaqueSkyBase ? 1.0 : 0.0)

      if (blendMode === BLEND_ADDITIVE) {
        gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE)
        gl.enable(gl.BLEND)
        gl.blendEquation(gl.FUNC_ADD)
        gl.blendFunc(gl.ONE, gl.ONE)
        gl.uniform1f(su.uIsAdditive, 1.0)
        gl.uniform1f(su.uIsTranslucent, 0.0)
      } else if (blendMode === BLEND_TRANSLUCENT) {
        gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE)
        gl.enable(gl.BLEND)
        gl.blendEquation(gl.FUNC_ADD)
        gl.blendFuncSeparate(
          gl.SRC_ALPHA,
          gl.ONE_MINUS_SRC_ALPHA,
          gl.ONE,
          gl.ONE_MINUS_SRC_ALPHA
        )
        gl.uniform1f(su.uIsAdditive, 0.0)
        gl.uniform1f(su.uIsTranslucent, 1.0)
      } else {
        // BLEND_OPAQUE
        gl.disable(gl.BLEND)
        gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE)
        gl.uniform1f(su.uIsAdditive, 0.0)
        gl.uniform1f(su.uIsTranslucent, 0.0)
      }

      gl.uniformMatrix4fv(su.modelMatrix, false, pF32, b + 4, 16)
      gl.uniform1f(su.uOpacity, opacity)
      gl.uniform1f(su.uAwaken, pF32[b + 21])
      gl.uniform1f(su.uAwakenAge, pF32[b + 22])
      gl.uniform1f(su.uIrisRadius, pF32[b + 23])
      gl.uniform1f(su.uRetractRadius, pF32[b + 24])
      gl.uniform1f(su.uRevealHead, pF32[b + 25])
      const skyPortalMode = pF32[b + 26]
      const batchTintOrDab = pF32[b + 27]
      const dabScaleMul = skyPortalMode < 0.5 && batchTintOrDab > 0.01 ? batchTintOrDab : 1.0
      const skyPaletteTint = skyPortalMode >= 0.5 ? batchTintOrDab : 0.0
      gl.uniform1f(su.uDabScale, baseDabScale * dabScaleMul)
      gl.uniform1f(su.uSkyPortalMode, skyPortalMode)
      gl.uniform1f(su.uSkyPaletteTint, skyPaletteTint)

      // Bind dedicated pre-created slice VAO (0 vertexAttribPointer calls in render loop)
      gl.bindVertexArray(getSliceVao(isDynamic, firstStroke, useLod2x1))

      gl.drawElementsInstanced(
        gl.TRIANGLES,
        useLod2x1 ? manifest.stripLodIndexCount : manifest.stripIndexCount,
        gl.UNSIGNED_SHORT,
        0,
        strokeCount
      )
    }

    // Pass 0b: Continuous 900-segment luminous One Thread filament ribbon (additive MRT, gAux = 0)
    const tu = PLAN_THREAD_UNIFORMS_WORD
    const ribbonOpacity = pF32[tu + 11]
    if (ribbonOpacity > 0.004) {
      gl.useProgram(ribbonProg.prog)
      const ru = ribbonProg.u
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE)
      gl.enable(gl.DEPTH_TEST)
      gl.depthMask(false)
      gl.enable(gl.BLEND)
      gl.blendEquation(gl.FUNC_ADD)
      gl.blendFunc(gl.ONE, gl.ONE)

      gl.uniformMatrix4fv(ru.viewMatrix, false, pF32, 0, 16)
      gl.uniformMatrix4fv(ru.projectionMatrix, false, pF32, 16, 16)
      gl.uniform3f(ru.cameraPosition, pF32[32], pF32[33], pF32[34])
      gl.uniform1f(ru.uTime, pF32[36])
      gl.uniform1f(ru.uPortalApertureRadius, pF32[38])
      gl.uniform1f(ru.uGoldBoost, pF32[149])

      gl.uniform3f(ru.uRayOrigin, pF32[tu + 0], pF32[tu + 1], pF32[tu + 2])
      gl.uniform1f(ru.uCursorActive, pF32[tu + 3])
      gl.uniform3f(ru.uRayDir, pF32[tu + 4], pF32[tu + 5], pF32[tu + 6])
      gl.uniform1f(ru.uCursorEnergy, pF32[tu + 7])
      gl.uniform1f(ru.uHeadL, pF32[tu + 8])
      gl.uniform1f(ru.uTotalLength, pF32[tu + 9])
      gl.uniform3f(ru.uCameraPos, pF32[32], pF32[33], pF32[34])
      gl.uniform1f(ru.uFocusDim, pF32[tu + 10])
      gl.uniform1f(ru.uOpacity, ribbonOpacity)
      gl.uniform1f(ru.uPortalClipActive, pF32[tu + 12])
      gl.uniform1f(ru.uRadius, pF32[tu + 13])
      gl.uniform1f(ru.uMinPx, pF32[tu + 14])

      gl.bindVertexArray(ribbonVao)
      gl.drawElements(gl.TRIANGLES, ribbonIndexCount, gl.UNSIGNED_SHORT, 0)
    }

    // Pass 0c: Instanced crisp gAux.b = -3.0 PassThroughQuad cards (Tech 105 code-glyph streams & study plates)
    const passThroughQuadCount = Math.min(
      MAX_PASS_THROUGH_QUADS,
      pU32[PLAN_PASS_THROUGH_QUAD_COUNT_WORD] >>> 0
    )
    if (passThroughQuadCount !== lastPassThroughQuadCount) {
      lastPassThroughQuadCount = passThroughQuadCount
      canvas.dataset.passThroughQuads = String(passThroughQuadCount)
    }
    if (passThroughQuadCount > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, passThroughVbo)
      gl.bufferSubData(
        gl.ARRAY_BUFFER,
        0,
        pF32,
        PLAN_PASS_THROUGH_QUADS_START_WORD,
        passThroughQuadCount * PASS_THROUGH_QUAD_WORDS
      )

      gl.useProgram(passThroughProg.prog)
      const pu = passThroughProg.u
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE)
      gl.enable(gl.DEPTH_TEST)
      gl.depthMask(false)
      gl.enable(gl.BLEND)
      gl.blendEquation(gl.FUNC_ADD)
      gl.blendFuncSeparate(
        gl.SRC_ALPHA,
        gl.ONE_MINUS_SRC_ALPHA,
        gl.ONE,
        gl.ONE_MINUS_SRC_ALPHA
      )

      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, passThroughAtlas.texture)

      gl.uniformMatrix4fv(pu.viewMatrix, false, pF32, 0, 16)
      gl.uniformMatrix4fv(pu.projectionMatrix, false, pF32, 16, 16)
      gl.uniform3f(pu.cameraPosition, pF32[32], pF32[33], pF32[34])
      gl.uniform1f(pu.uPortalApertureRadius, pF32[38])
      gl.uniform1f(pu.uPortalCamZ, pF32[39])

      gl.bindVertexArray(passThroughVao)
      gl.drawElementsInstanced(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0, passThroughQuadCount)
    }

    // Resolve MSAA dual attachments into single-sample textures
    if (targets.samples > 0) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, targets.msaaFbo)

      gl.readBuffer(gl.COLOR_ATTACHMENT0)
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, targets.resolveColorFbo)
      gl.blitFramebuffer(
        0,
        0,
        targets.w,
        targets.h,
        0,
        0,
        targets.w,
        targets.h,
        gl.COLOR_BUFFER_BIT,
        gl.NEAREST
      )

      gl.readBuffer(gl.COLOR_ATTACHMENT1)
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, targets.resolveAuxFbo)
      gl.blitFramebuffer(
        0,
        0,
        targets.w,
        targets.h,
        0,
        0,
        targets.w,
        targets.h,
        gl.COLOR_BUFFER_BIT,
        gl.NEAREST
      )
    }

    // ------------------------------------------------------------------
    // Fullscreen Post Passes (reset blend/depth/coverage state)
    // ------------------------------------------------------------------
    gl.disable(gl.BLEND)
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE)
    gl.disable(gl.DEPTH_TEST)
    gl.depthMask(false)
    gl.bindVertexArray(fullscreenVao)

    const bloomEnabled = pF32[168] > 0.5
    const bloomThreshold = pF32[169]
    const lightShaftsEnabled = pF32[170] > 0.5
    const rayActive = pF32[173]
    const raysShouldRun = lightShaftsEnabled && rayActive >= 0.005
    const rayStepCount = pU32[PLAN_RAY_STEP_COUNT_WORD] || 16

    if (bloomEnabled || raysShouldRun) {
      // Pass 1: Bloom bright + emissive + ray-energy extract -> 1/4 res
      gl.bindFramebuffer(gl.FRAMEBUFFER, targets.bloomQuarterA.fbo)
      gl.viewport(0, 0, targets.qw, targets.qh)
      gl.useProgram(extractProg.prog)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, targets.colorTex)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, targets.auxTex)
      gl.uniform1f(extractProg.u.uThreshold, bloomThreshold)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    if (raysShouldRun) {
      // Pass 2 (conditional): 12-16 tap IGN dithered quarter-res crepuscular light shafts
      // Executed before blur overwrites bloomQuarterA; skipped completely when ray_active < 0.005.
      gl.bindFramebuffer(gl.FRAMEBUFFER, targets.rayTarget.fbo)
      gl.viewport(0, 0, targets.qw, targets.qh)
      gl.useProgram(rayProg.prog)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, targets.bloomQuarterA.tex)
      gl.uniform2f(rayProg.u.uLightScreenPos, pF32[171], pF32[172])
      gl.uniform1f(rayProg.u.uRayActive, rayActive)
      gl.uniform3f(rayProg.u.uRayColor, pF32[174], pF32[175], pF32[176])
      gl.uniform1i(rayProg.u.uRayStepCount, rayStepCount)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    if (bloomEnabled) {
      // Pass 3 & 4: Tight Gaussian blur H & V (1/4 res)
      gl.useProgram(blurProg.prog)
      gl.activeTexture(gl.TEXTURE0)

      gl.bindFramebuffer(gl.FRAMEBUFFER, targets.bloomQuarterB.fbo)
      gl.bindTexture(gl.TEXTURE_2D, targets.bloomQuarterA.tex)
      gl.uniform2f(blurProg.u.uTexelStep, 1.2 / targets.qw, 0.0)
      gl.drawArrays(gl.TRIANGLES, 0, 3)

      gl.bindFramebuffer(gl.FRAMEBUFFER, targets.bloomQuarterA.fbo)
      gl.bindTexture(gl.TEXTURE_2D, targets.bloomQuarterB.tex)
      gl.uniform2f(blurProg.u.uTexelStep, 0.0, 1.2 / targets.qh)
      gl.drawArrays(gl.TRIANGLES, 0, 3)

      // Pass 5 & 6: Wide Gaussian blur H & V (1/12 res)
      gl.viewport(0, 0, targets.tw, targets.th)

      gl.bindFramebuffer(gl.FRAMEBUFFER, targets.bloomTwelfthB.fbo)
      gl.bindTexture(gl.TEXTURE_2D, targets.bloomQuarterA.tex)
      gl.uniform2f(blurProg.u.uTexelStep, 1.5 / targets.tw, 0.0)
      gl.drawArrays(gl.TRIANGLES, 0, 3)

      gl.bindFramebuffer(gl.FRAMEBUFFER, targets.bloomTwelfthA.fbo)
      gl.bindTexture(gl.TEXTURE_2D, targets.bloomTwelfthB.tex)
      gl.uniform2f(blurProg.u.uTexelStep, 0.0, 1.5 / targets.th)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    // Pass 7: Final Noise-Free Painterly Canvas Composite -> screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, targets.w, targets.h)
    gl.useProgram(compositeProg.prog)
    const cu = compositeProg.u

    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, targets.colorTex)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, targets.auxTex)
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, weaveTex)
    gl.activeTexture(gl.TEXTURE3)
    gl.bindTexture(gl.TEXTURE_2D, bloomEnabled ? targets.bloomQuarterA.tex : blackTex)
    gl.activeTexture(gl.TEXTURE4)
    gl.bindTexture(gl.TEXTURE_2D, bloomEnabled ? targets.bloomTwelfthA.tex : blackTex)
    gl.activeTexture(gl.TEXTURE5)
    gl.bindTexture(gl.TEXTURE_2D, raysShouldRun ? targets.rayTarget.tex : blackTex)

    gl.uniform2f(cu.uResolution, targets.w, targets.h)
    gl.uniform3f(cu.uCanvas, pF32[152], pF32[153], pF32[154])
    gl.uniform1f(cu.uWeaveStrength, pF32[155])
    gl.uniform1f(cu.uWeaveScale, pF32[156])
    gl.uniform1f(cu.uImpastoRelief, pF32[157])
    gl.uniform1f(cu.uCreviceAO, pF32[158])
    gl.uniform1f(cu.uCompositeGloss, pF32[159])
    gl.uniform1f(cu.uBloomStrength, pF32[160])
    gl.uniform1f(cu.uRayStrength, raysShouldRun ? pF32[161] : 0.0)
    gl.uniform1f(cu.uContourStrength, pF32[162])
    gl.uniform1f(cu.uSaturation, pF32[163])
    gl.uniform1f(cu.uExposure, pF32[164])
    gl.uniform1f(cu.uWarmPaper, pF32[165])
    gl.uniform2f(cu.uWeaveOffset, pF32[166], pF32[167])
    gl.uniform1f(cu.uColorHasAlpha, targets.colorHasAlpha ? 1.0 : 0.0)

    gl.drawArrays(gl.TRIANGLES, 0, 3)

    if (query.shotPresetId !== 0 && shotReady === 1 && !shotReadyMarked) {
      shotReadyMarked = true
      canvas.dataset.shotReady = 'true'
    }

    requestAnimationFrame(renderFrame)
  }

  requestAnimationFrame(renderFrame)
}

boot().catch((err) => {
  console.error('[Painted Ignition]', err)
})
