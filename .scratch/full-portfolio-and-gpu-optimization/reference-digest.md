# Reference Architecture Digest (`paintbrushrework` -> Blood/WebGL2 Rewrite)

Exact engineering reference extracted verbatim from `/home/juan/Desktop/Programacion/Proyectos/Portfolio/paintbrushrework/src/` and `public/sanctuaries/` so Waves 2–6 can implement Blood WASM modules and vanilla JS/CSS surfaces directly without re-scanning the legacy React/Three.js repo.

---

## 0. `PISB1` Binary Format & Canonical Layer Roles (`scripts/pack-sanctuaries.mjs`)

- **Totals**: `7` sanctuaries, `53` layers, `252,244` strokes (`7,819,564` finite `f32`, `29.84 MiB` total).
- **Layout** (little-endian, 4-byte aligned, fixed `1072`-byte / `268`-word header, 16-byte aligned payload offset):
  - Words `0..7` (32 B): `magic = 0x42534950 ("PISB")`, `version = 1`, `sanctuary_id (0..6)`, `layer_count (<=16)`, `total_strokes`, `payload_byte_offset = 1072`, `payload_byte_length = total_strokes * 124`, `flags = 0`.
  - Words `8..11` (16 B): `group_offset: [f32; 4]` (`[gx, gy, gz, 0.0]`).
  - Words `12..75` (256 B): `pivots: [f32; 64]` (unused = `0.0`):
    - `0 = origins`: `pivots[0..31]` = 8 `fragmentOffsets` packed as `8 * [x, y, z, 0]`.
    - `2 = python-ai`: `pivots[0] = 1.48 (robotScale)`, `pivots[1] = 0.95 (robotRootY)`.
    - `3 = aya`: `[0..3] = [beamPivot.xyz, armHalfSpan=3.4]`, `[4..7] = [oldPanPivot.xyz, panDrop=2.3]`, `[8..11] = [newPanPivot.xyz, 0]`, `[12..15] = [sweepCrownCenter.xyz, 0]`, `[16..19] = [signoffStoneAnchor.xyz, 0]`, `[20..43] = 6 * [tierAnchor.xyz, 0]`.
  - Words `76..267` (768 B): `16` fixed `SanctuaryLayerDesc` (`12` words = `48` B each):
    - `w0`: `local_first_stroke: u32`, `w1`: `stroke_count: u32`, `w2`: `blend_mode: u32` (`0=OPAQUE, 1=TRANSLUCENT, 2=ADDITIVE`), `w3`: `flags: u32` (`1=DEPTH_TEST | 2=DEPTH_WRITE | 4=PORTAL_CLIP | (1<<16)=LOD_ELIGIBLE`), `w4`: `layer_role: u32`, `w5..7`: 12 zero-padded ASCII bytes of `layer.name`, `w8..11`: `bounding_sphere: [f32; 4]`.
  - Payload (byte `1072`, `31 f32` = `124 B` / stroke): `aPosPart[4], aDirLen[4], aNormWid[4], aColEmit[4], aStyle[4], aReveal[4], aShape[4], aCurvature[3]`. Bit `12` (`1 << 12`) `portal_clip` is guaranteed set in `aStyle.w`.
  - **LOD Prefix Permutation**: All 12 static environment layers with `count >= 1000` (`origins/solid`, `tech/solid`, `python-ai/terrace_solid`, `python-ai/pool_water`, `aya/solid`, `aya/water`, `datahelper/opaque`, `datahelper/translucent`, `valenhack/opaque`, `valenhack/translucent`, `data-science/terrain`, `data-science/foliage`) are Morton+Halton stratified across an `8x8x8` AABB grid so prefix truncation `[0..floor(N*ratio))` retains `>= 97.2%` coarse 3D cell coverage at `50%` with `< 0.03` world-unit centroid drift.

| `sanctuary_id` | Slug | `group_offset` | Layers (name, count, blend, role, LOD) |
|---|---|---|---|
| `0` | `origins` | `[0, 0, 0]` | `solid`(34394,0,0,LOD), `water`(520,1,1), `glow`(127,2,2), `orbit`(268,2,3), `fragment_0..7`(209×8,0,10..17) |
| `1` | `tech` | `[0, -4.2, 0]` | `solid`(33095,0,0,LOD), `wash`(156,1,20), `glow`(474,2,2), `math`(1128,0,21), `code`(1245,0,22) |
| `2` | `python-ai` | `[0, -3.55, 0]` | `terrace_solid`(21361,0,0,LOD), `pool_water`(2682,0,1,LOD), `pool_glint`(320,2,30), `robot_head_solid`(5858,0,31), `robot_head_glow`(23,2,32), `robot_torso_solid`(3185,0,33), `robot_torso_glow`(30,2,34), `robot_left_arm`(1120,0,35), `robot_right_arm`(1120,0,36), `robot_hover_wave_0..2`(24×3,2,37..39) |
| `3` | `aya` | `[0, 0, 0]` | `solid`(26308,0,0,LOD), `water`(1372,1,1,LOD), `glow`(277,2,2), `signoff_stone`(779,0,40), `beam`(857,0,41), `old_pan`(1044,0,42), `new_pan`(1044,0,43), `sweep_stream`(249,2,44), `tier_glow_1..6`(43,45,47,49,51,53,2,45..50) |
| `4` | `datahelper` | `[0, 0, 0]` | `opaque`(34905,0,0,LOD), `translucent`(1472,1,0,LOD), `additive`(529,2,0) |
| `5` | `valenhack` | `[0, 0, 0]` | `opaque`(32815,0,0,LOD), `translucent`(2498,1,0,LOD), `additive`(144,2,0) |
| `6` | `data-science` | `[0, -2.4, 0]` | `terrain`(35961,0,0,LOD), `foliage`(2524,0,0,LOD), `wind`(280,2,60), `packets`(48,2,61) |

---

## 1. `One Thread` & `Sanctuary Fan` Layout

### 1.1 World Anchors & Fan Coordinates (`sanctuaryFanMath.js`)
- `PAINTED_SKY_DOME_RADIUS = 720`, `FREE_FLIGHT_ORBIT_RADIUS = 450`, `CAMERA_FAR_CLIP = 1600`.
- `ENTRY_PORTAL_ANCHOR`: `pos = [0, 0, 0]`, `ringRadius = 13.6`, `startPosition = [0, 1.4, 36]`, `introCameraPos = [0, 2.2, 46]`, `introCameraTarget = [0, 0.4, 0]`.
- `TOUR_FAN_STOP_ORDER`: `['entry-portal', 'origins', 'tech', 'python-ai', 'aya', 'data-science', 'valenhack', 'datahelper']`.
- `CELESTIAL_BODIES`:
  - `originsRingedWorld`: `worldPos = [-64, 152, -488]`, `radius = 62`, `ringInnerRadius = 78`, `ringOuterRadius = 132`, `ringRotation = [1.28, -0.22, 0.38]`.
  - `bandedGiant`: `worldPos = [338, 164, -488]`, `radius = 58`, `coronaSize = 212`.
- **Approach & Diorama Yaw Formula**:
  - `approachOrigin = (id === 'origins') ? [0,0,0] : [0,0,-56]`.
  - `approachDir = normalize([approachOrigin.x - pos.x, 0, approachOrigin.z - pos.z])`.
  - `dioramaYaw = atan2(approachDir.x, approachDir.z)` (rotates local `+Z` toward approachOrigin).
  - `localToWorld(center, yaw, [lx, ly, lz]) = [cx + lx*cos(yaw) + lz*sin(yaw), cy + ly, cz - lx*sin(yaw) + lz*cos(yaw)]`.
  - `arrivalPosition` (downstream): `pos + approachDir * (radius + 17.5) + [0, 2.2, 0]`.
  - `isSealedBehindEntryPortal(cameraZ, apertureRadius) = (cameraZ > 0.25 && apertureRadius <= 0.08)`.

| Sanctuary | World Position | Radius | BoundR | InteractR | `lateralBowRad` | `dioramaYaw` (rad) | `arrivalPosition` |
|---|---|---|---|---|---|---|---|
| `origins` | `[0, 0, -56]` | `6.4` | `12.0` | `40` | `0` | `0.0000` | `[0, 1.2, -20.5]` |
| `tech` | `[245, -14, -243]` | `7.0` | `12.0` | `36` | `+0.050` | `-0.9188` | `[225.51, -11.8, -228.12]` |
| `python-ai` | `[163, 20, -320]` | `6.6` | `11.5` | `36` | `+0.032` | `-0.5531` | `[150.34, 22.2, -299.50]` |
| `aya` | `[57, -16, -363]` | `8.2` | `12.5` | `40` | `+0.012` | `-0.1836` | `[52.31, -13.8, -337.73]` |
| `data-science` | `[-57, 16, -363]` | `7.4` | `12.5` | `38` | `-0.012` | `+0.1836` | `[-52.46, 18.2, -338.52]` |
| `valenhack` | `[-163, -15, -320]` | `8.5` | `12.5` | `42` | `-0.032` | `+0.5531` | `[-149.34, -12.8, -297.89]` |
| `datahelper` | `[-245, 18, -243]` | `8.5` | `12.5` | `42` | `-0.050` | `+0.9188` | `[-224.31, 20.2, -227.21]` |

### 1.2 Main Flight Curve (`flightCurve.js` & `buildMainFlightWaypoints`)
- Centripetal Catmull-Rom (`alpha = 0.5`), `5000` uniform arc-length samples (`10000` arc-length divisions), world-up-stabilized parallel-transport frames `{pos, T, U, S}` (`stabilizeWeight = 0.045 * smoothstep(0.12, 0.55, |projWorldUp|)`).
- **20 Control Waypoints** (`stopWaypointIndices`: `entry-portal: 0, origins: 4, tech: 8, python-ai: 10, aya: 12, data-science: 14, valenhack: 16, datahelper: 18`):
  - `0..4`: `[0, 1.4, 36]`, `[0, 0.9, 14]`, `[0, 0.4, 0]`, `[0, 0.9, -10.5]`, `[0, 1.2, -20.5]`
  - `5..8`: `[24, 1.8, -32]`, `[52, 0.5, -66]`, `[136, -6.8, -148]`, `tech.arrivalPosition`
  - For each consecutive downstream pair `(a, b)` (`i = 0..4`): insert inner-arc pulled midpoint `orig + (mid - orig) * 0.90` on XZ with `y = 0.5*(a.y + b.y) + 3.2`, then `b`.
  - `19`: outgoing 24u tangent tail past `datahelper.arrivalPosition` (`towardOrigDot >= 0.08`).
- **Chase Camera (`chase(L, opts)`)**:
  - `rider = frame.pos + frame.U * hover` (`hover = 0.6`).
  - `flat` blends `fwd = smoothForward(L, 4.5)` toward horizontal & `up` toward `WORLD_UP`.
  - `camPos = rider - fwd*back + up*lift + frame.S*side`; `camLook = rider + fwd*ahead + up*lookLift`.
  - Optional `lw` look-to-focus with angular cone clamp `keep` (default `0.35 rad`).

### 1.3 Scroll Timeline & Continuous Story Spline (`scrollTimelineMath.js`, `storyTimeline.js`, `threadFlightMath.js`)
- `SCROLL_SPACER_VH = 2200`.
- Segment weights (14 alternating segments: 7 travel + 7 three-act sanctuary spans):
  - `ENTRY_CORRIDOR_WEIGHT = 1.15`, `TRAVEL_WEIGHT = 1.0`, `SANCTUARY_ACT_WEIGHT = 0.42`, `SANCTUARY_SPAN_WEIGHT = 1.26` (`3 * 0.42`).
  - Total weight = `1.15 + 6*1.0 + 7*1.26 = 15.97`.
  - Normalized widths: `entry-corridor = 0.07201`, each `travel = 0.06262`, each `sanctuary = 0.07890` (`actSpan = 0.02630`).
  - Chapter rail centers (`getSanctuaryActTimelineCenter(id, 0)`): `entry-portal = 0`, `origins = 0.08516`, `tech = 0.22668`, `python-ai = 0.36819`, `aya = 0.50971`, `data-science = 0.65122`, `valenhack = 0.79274`, `datahelper = 0.93425`.
  - Act boundary hysteresis: `ACT_BOUNDARY_HYSTERESIS = 0.02` around `1/3` and `2/3` of `actLocalProgress`.
- **Story Keyframe Spline (`PORTFOLIO_STORY`)**:
  - `44` keyframes (`4` entry-corridor + `6 * 3` travel leg keys + `7 * 3` sanctuary act keys + `1` final hold at `t = 1.0`).
  - Uses centripetal `CatmullRomCurve3` for `pos`, `look`, `focus`; Fritsch-Carlson monotonic PCHIP for `L`, `fly`, `par`, `flat`, `lw` (guaranteeing flat `L` plateaus inside Sanctuaries); uniform Catmull-Rom for `up`, `fov`, `roll`, `back`, `lift`, `side`, `ahead`, `lookLift`, `hover`, `keep`.
  - Entry Corridor keys: `t=0 (fly=0, fov=48)`, `u=0.14 (L=0.25*L_portal, fly=1, fov=49)`, `u=0.56 (L=L_portal, fly=1, fov=52)`, `u=0.88 (L=lerp(L_portal,L_origins,0.78), fly=0.75, fov=48)`.
  - Travel leg keys (`sideSign = +1, -1, +1, ...`): `u=0.16 (fly=0.88, side=0.8*s, fov=51.5, roll=0.6°*s)`, `u=0.50 (fly=1.0, side=1.6*s, fov=53, roll=1.2°*s)`, `u=0.84 (fly=0.88, side=0.8*s, fov=51.5, roll=0.6°*s)`.
  - Sanctuary roll: `0°` for project sanctuaries & `python-ai` act 2; `+0.6°` act 1, `-0.6°` act 2 for discipline sanctuaries. Parallax `par = 0.35` on tight close-ups (`python-ai` act 2, `aya` acts 1–2, `valenhack`/`datahelper` act 1), else `0.65`.
- **Speed Limiter (`threadFlightMath.js`)**:
  - `MAX_TIMELINE_SPEED_CORRIDOR = 0.046`, `MAX_TIMELINE_SPEED_TRAVEL = 0.044`, `MAX_TIMELINE_SPEED_SANCTUARY = 0.115` (`t/s`); `MAX_THREAD_WORLD_SPEED = 105 u/s`; `MAX_SCROLL_TARGET_LEAD = 0.032` (`0.036` in sanctuary); `MAX_WHEEL_DELTA_PX = 120`; `followRate = 5.4`, `accelRate = 11.5`; `MAX_THREAD_CRAB_DEG = 5.0°`.
  - Portal metrics (`updatePortalAndPhaseMetrics`): `z = min(shipZ, cameraZ)` when `cameraZ < 2`:
    - `portalCrossingProgress`: `z >= 0 ? 0.5*(1 - clamp(z/34,0,1)) : 0.5 + 0.5*clamp(-z/24,0,1)`.
    - `portalAperture = smoothstep(26, 2, z)*0.38 + smoothstep(2, -10, z)*0.62`.
    - `portalApertureWorldRadius`: `0` (`z>=26`), `smoothstep(26,24.5,z)*0.5 + smoothstep(26,1,z)*11.7` (`1<=z<26`), `lerp(12.2, 900, smoothstep(1,-12,z)^1.6)` (`z<1`).
    - `portalBeamOpenness = smoothstep(24, 6, |z|) * smoothstep(18, 9, xyRadius)`.
    - `portalWingStreamIntensity = smoothstep(24, 0, z) * smoothstep(-19.5, -6, z) * smoothstep(20, 10, xyRadius)`.
    - `portalExitWake = smoothstep(1, -5, z) * smoothstep(-18.5, -8.5, z) * smoothstep(20, 10, xyRadius)`.
    - `oneThreadIgnition = smoothstep(0.42, 0.92, portalCrossingProgress)`.

### 1.4 `One Thread` Luminous Ribbon & Sheath (`PaintedMainFlightLine.jsx`)
- **Layer 1 Ribbon**: `900` segments (`1802` verts, `5400` indices) along `MAIN_FLIGHT_CURVE`. Attributes: `position`, `aTangent`, `aSideSign (±1)`, `aArcLength`, `aArcU`.
  - Uniforms: `uRadius = 0.085`, `uMinPx = 0.0013`, `uFocusDim` (`0.38` when focused, `1.0` in flight, damped rate `5.0`).
  - **Cursor Pluck Wave**: perpendicular push `env = exp(-d^2 / (2.5 + along*0.03)) * smoothstep(220, 0, along) * uCursorActive`, `ring = 0.18 + 0.65*uCursorEnergy + sin(uTime*28 - aArcLength*0.85)*0.28*uCursorEnergy`.
  - **Width & Glow**: `headWiden = exp(-((L - uHeadL)/10.5)^2) * 0.04`, `halfW = max(uRadius + headWiden, dist * uMinPx)`. Fragment: `core = (1-|vSide|)^1.75`, `halo = (1-|vSide|)^0.75 * 0.22`, `train = (0.5+0.5*sin(vArcL*0.14 - t*4))^28`, `fine = (0.5+0.5*sin(vArcL*1.15 - t*9.5))^10 * 0.32`, `head = exp(-((vArcL - uHeadL)/9.5)^2)`, `wake = smoothstep(uHeadL+18, uHeadL-6, vArcL)`. Colors: `ahead=[0.96,0.55,0.28]`, `wake=[1.22,0.76,0.36]`, `crest=[1.88,1.52,1.12]`, additive `gColor = vec4(col*alpha, 0)`, `gAux = vec4(0)` + Entry Portal `-Z` aperture clip.
- **Layer 2 Sheath**: `580` additive ribbon strokes (`36 + 18` on `+Z` corridor with `portalClip=false`; `380 + 146` on `-Z` with `portalClip=true`, `opacity = 0.52 * focusDim`).

### 1.5 `Glider` Stroke Recipe & Berth Pose (`gliderStrokes.js`, `PaintedGlider.jsx`, `sanctuaryCameraChoreography.js`)
- `GLIDER_HULL_SCALE = 0.84`.
- **Hull Solid** (~2,400 cap): Lofted teardrop fuselage (`460` layered strokes, `z: -2.35..1.68`, obsidian `#181d28/#232a39` nose/aft/belly/spine, warm ceramic `#f4f1ea/#e6e1d8` cheeks); 2 swept crescent gull-wings (`340` each, `x: ±(0.36..2.60)`); optical canopy (`145` strokes, `#0a0f18..#162332`); dorsal fin (`72` strokes); 2 titanium-gold wing seam inlays (`22` liner strokes each).
- **Hull Glow**: 2 canopy specular glints (`10` teal + `10` amber), rear diffuser bar at `[0, 0.02, 1.71]` (`16` strokes `#ffe7bc/#ff9440`), wingtip beacons at `[±2.56, 0.21, 0.96]` (`#c8f5ff`).
- **Portal Crossing Plasma Streams**: `6` Catmull-Rom ribbons (`42` strokes each = `252` additive, `#ffda8a/#ff7a28/#e62e10/#a81408`).
- **Dynamic Trails**: `36` center plume + `24` left tip + `24` right tip (`84` additive ribbon strokes), updated from emitter anchors `[0, 0.02, 1.7]*0.84` and `[±2.54, 0.21, 0.96]*0.84`.
- **Ambient Motes**: `96` ribbon strokes drifting in ship-local `38×22×44` box (`speed > 0.8` fade).
- **Harmonic Pulse Ripple**: primary ring (`72` strokes `r=0.88..1.0`), echo ring (`52` strokes `r=0.62..0.72`, `scale=0.76*r`), `64` billboard komorebi dabs.
- **Behind-Camera Berth Pose (`computeGliderBerthPose`)**:
  - `side = (textZone === 'left') ? +1 : -1`, `hoverBob = sin(t * 0.9) * 0.25`.
  - `pos = camPos - camFwd * 11.5 + camRight * (side * 5.2) + camUp * (-2.6 + hoverBob)`, oriented `lookAt(pos, camTarget, WORLD_UP)`.

### 1.6 `Silhouette Cushion` (`sanctuaryCushionBuilder.js`, `SanctuarySilhouetteCushion.jsx`)
- `60` translucent `SURFACE` strokes (`dome=true, unlit=true, nofog=true, portalClip=true, depthWrite=false`, `wash`/`fan` brushes) arranged in 3 concentric golden-angle layers (`core 27%`, `mid 40%`, `rim 33%`) strictly behind each Sanctuary at `backOffset = -(boundingRadius * 1.18 + 3.2)`, `bowlDepth = boundingRadius * 0.34`, `radiusX = boundingRadius * 1.68`, `radiusY = boundingRadius * 1.32`, `centerY = 0.9`.
- Nocturnal sRGB tint derived from `0.52*canvasGround + 0.30*fogColor + 0.18*skyColor`, desaturated `42%`, normalized to luminance `[0.08, 0.16]`.
- Locked calm uniforms: `uRelief = uHeight = 0.08`, `uGloss = 0`, `uMicro = 0.04`, `uTwoTone = 0.12`, `uStreak = 0.10`, `uGoldBoost = 0`, `uInkLine = 0`, `uPointerInfluence = 0`.
- Effective opacity: `clamp(0.46 * (1 - washAmt*0.22) * (isFocused ? 1.2 : 1.0), 0, 0.72)`.

---

## 2. Camera Choreography & `Sanctuary Palettes`

### 2.1 3-Act Local Camera Compositions (`sanctuaryCameraChoreography.js`)
Local frame transformed via `localToWorld(layout.position, layout.dioramaYaw, localVec)`. Living hover sway (`time > 0`): `ampScale = 0.35` (`python-ai` act 2), `0.45` (`aya` acts 1–2), `1.0` otherwise; `swayAngle = sin(t * 0.16) * 0.025 * ampScale` around Y + `ly += sin(t * 0.22) * 0.4 * ampScale`.

| Sanctuary | Act 0 (`localCam` / `localTarget` / `fov` / `zone`) | Act 1 (`localCam` / `localTarget` / `fov` / `zone`) | Act 2 (`localCam` / `localTarget` / `fov` / `zone`) |
|---|---|---|---|
| `origins` | `[-4.2,4.8,34.5]` / `[-5.8,-0.4,0]` / `45` / `left` | `[8.6,6.2,26.8]` / `[5.4,-0.8,-0.6]` / `43` / `right` | `[-10.4,7.6,25.2]` / `[-5.2,-0.5,-1.2]` / `44` / `left` |
| `tech` | `[-4.4,4.6,29.2]` / `[-5.2,1.4,0]` / `44` / `left` | `[9.8,5.8,24.6]` / `[5.0,1.6,-0.5]` / `42` / `right` | `[-9.2,8.8,23.4]` / `[-4.8,1.2,-0.4]` / `43` / `left` |
| `python-ai` | `[-4.8,4.6,27.6]` / `[-5.2,0.8,0]` / `44` / `left` | `[9.4,5.2,22.8]` / `[4.8,1.1,-0.4]` / `42` / `right` | `[-3.2,2.3,13.4]` / `[-3.1,1.65,0]` / `40` / `left` |
| `aya` | `[-6.4,7.2,34.8]` / `[-7.2,1.4,-0.4]` / `44` / `left` | `[-3.4,7.2,19.6]` / `[-4.8,4.1,-1.2]` / `42` / `left` | `[4.2,3.8,21.4]` / `[3.8,1.8,4.4]` / `42` / `right` |
| `datahelper` | `[-4.2,5.4,37.8]` / `[-1.2,1.4,-2.0]` / `46` / `left` | `[-2.8,2.8,31.2]` / `[0.4,1.5,-1.6]` / `44` / `left` | `[4.6,8.6,31.8]` / `[1.8,4.4,-8.5]` / `44` / `left` |
| `valenhack` | `[-4.4,5.4,37.2]` / `[0.8,1.8,-4.5]` / `46` / `left` | `[-1.5,2.6,30.8]` / `[2.6,1.8,-5.5]` / `44` / `left` | `[4.8,9.6,30.2]` / `[3.4,7.2,-13.0]` / `44` / `left` |
| `data-science` | `[-4.2,8.2,33.4]` / `[-5.8,1.2,0]` / `45` / `left` | `[10.8,7.8,27.6]` / `[5.8,1.5,-0.6]` / `43` / `right` | `[-9.8,11.4,25.4]` / `[-5.4,1.4,-0.8]` / `43` / `left` |

- **Pointer Reactivity (`pointerReactivity.js`)**: `cameraMaxYaw = 1.8°`, `cameraMaxPitch = 1.1°`; editorial plane max px: `headline = 6px`, `emblem = 10px`, `prose = 3px`. Damping rates: `pos = 6.5`, `vel = 9.0`, `infRise = 5.5`, `infFall = 4.5`. Suppressed when dragging, `cameraOverride`, coarse pointer, `prefers-reduced-motion`, or free-flight steering.

### 2.2 All 8 `Sanctuary Palettes` & Recommended `Paint Styles` (`paintStyleStore.js`)
Default mode: `perSanctuaryStyle = true` (Auto Best); manual `P` / `1..5` switches global style (`impasto`, `swirl`, `palette-knife`, `watercolour`, `gold-leaf`). Weighting: `focusedId ? 1.0 : 1 / (1 + (d / 64)^2.2)` (plus `entry-portal` for `cz > -6`: `clamp((cz+6)/22, 0, 1) * (0.45 + 1.8 * max(0, 1 - dist/90))`). Atmospheric damping rate: `k = 1 - exp(-dt * 4.5)`.

| ID | Rec. Style | `sunDir` | `sunColor` | `skyColor` | `groundColor` | `fogColor` | `fogDens` | `fogH` | `canvasGround` | `underDark` / `underLight` | `accent` / `secondary` | `rayColor` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `entry-portal` | `impasto` | `[-.42,.56,.71]` | `#ff9658` | `#26141a` | `#120a0d` | `#190c10` | `0.0024` | `42` | `#140c0f` | `#1b1416` / `#4d3a36` | `#ff4a24` / `#ffb870` | `#ff6e36` |
| `origins` | `gold-leaf` | `[-.48,.62,-.62]` | `#ffbf76` | `#202b44` | `#1b1714` | `#191d2b` | `0.0019` | `48` | `#161822` | `#201e1c` / `#665b4e` | `#ffb067` / `#ffe3b8` | `#ffae62` |
| `tech` | `palette-knife` | `[.52,.54,-.66]` | `#ffb16b` | `#183742` | `#1c1816` | `#13262e` | `0.0021` | `44` | `#122026` | `#192224` / `#5a6868` | `#3cc8b4` / `#e87e3c` | `#f09448` |
| `python-ai` | `impasto` | `[.46,.64,-.61]` | `#9ed6ff` | `#182b46` | `#161a24` | `#132033` | `0.0019` | `48` | `#121b28` | `#1b2029` / `#5d6775` | `#5ab8e8` / `#f5e6d3` | `#76c4f0` |
| `aya` | `gold-leaf` | `[-.42,.62,-.66]` | `#b8e8ff` | `#16243d` | `#101622` | `#151929` | `0.0018` | `48` | `#111624` | `#161c28` / `#58687c` | `#4ce0b3` / `#ffd28a` | `#76dec6` |
| `data-science` | `impasto` | `[-.58,.56,-.59]` | `#ffd49e` | `#1b354a` | `#161f24` | `#132430` | `0.0019` | `44` | `#111c24` | `#19222a` / `#6b757d` | `#56cfe1` / `#ee7b44` | `#ffc88a` |
| `valenhack` | `swirl` | `[-.36,.68,-.64]` | `#ff9c6e` | `#261a26` | `#171514` | `#1f1419` | `0.0017` | `52` | `#191216` | `#211b1c` / `#685958` | `#ff5e3a` / `#ffd6ba` | `#ff7d52` |
| `datahelper` | `palette-knife` | `[.38,.66,-.65]` | `#ffbd7c` | `#26202b` | `#191513` | `#1f1715` | `0.0017` | `52` | `#1a1412` | `#221d1a` / `#6c5f54` | `#ff884d` / `#ffead0` | `#ffa463` |

- **Paint Front Controller**: `stepPaintFrontController(state, target, dt, {pulseBoost, sweepSpeed})` (`0.54` Origins, `0.56` Tech; `4.2*dt` exponential lerp for other sanctuaries). `frontAt(pos, seed, origin, radius) = clamp((dist/R)*0.76 + (dy/max(1,R))*0.14 + organic*0.09 + (fract(seed)-0.5)*0.10 + 0.06, 0.02, 0.96)`. Wet sheen decay: `exp(-age / 2.5)`.

---

## 3. World Kinetics, Point Light Slots, & Pass-Through Glyph Streams

### 3.1 Shared 8-Slot Point Light Allocation (`paintRuntimeRef.pointLightPos/Col[0..7]`)
`pointLightPos[i] = [wx, wy, wz, 1 / (range * range)]`, `pointLightCol[i] = [r, g, b, intensity]`.
- **Slot 0**: Entry Portal core (existing).
- **Slot 1 (`Origins`)**: `[nodeX, nodeY + groupOffset.y + 5.2, nodeZ - 0.6, 1/(34^2)]`, col `[1.0, 0.72, 0.34, (0.35 + awaken*0.95 + pulse*0.55) * (1 - smoothstep(camDist, 56, 128))]`.
- **Slot 2 (`Tech` Horizon Sun)**: local `[13.8, 3.55, -22.0]` rotated by `dioramaYaw`, `range = 54`, col `[1.0, 0.48, 0.18, (0.28 + awaken*0.95) * detailFade]`.
- **Slot 3 (`Python & AI` Companion Robot)**: `[robotX, robotY - 0.8, robotZ, 1/(22^2)]` when `camDist < 62`, col `[0.45, 0.80, 0.96, 0.45 + glowAmt*0.65 + reactEnv*0.65]`.
- **Slot 4 (`AYA` Arbiter Light)**: local `k.lightPosition` rotated by `dioramaYaw`, `range = 28` (`camDist < 78`, `falloff = clamp((78 - camDist)/28, 0, 1)`), col `k.lightColorLinear`, intensity `(0.9 + lightGain*1.45) * falloff`.
- **Slot 6 (`Data Science` Alpenglow Thermal)**: local `[-4.5, 5.4, -2.3]` rotated by `dioramaYaw`, `range = 24` (`camDist < 62`), col `[1.0, 0.58, 0.26, (0.35 + effectiveAwaken*0.85 + pulse*0.55) * (1 - smoothstep(camDist, 68, 128))]`.
- **Slot 7 (`Tech` Hero Portal / `Glider` Pulse or Thruster)**: at `Tech` local `[0.4, 2.6, 0.2]`, `range = 28`, col `[0.28, 0.86, 0.78, (0.22 + awaken*0.72 + pulse*0.45) * detailFade]`; elsewhere yields to Glider pulse (`range = 28`) or thruster (`range = 12`).

### 3.2 `Origins` Kinetics (`OriginsSanctuary.jsx`)
- `orbit` layer Y-rotation: `sin(t * 0.22) * 0.06`.
- `water` layer Y-offset: `sin(t * 2.4) * 0.04`.
- `fragment_0..7` base offsets: `[-14.6,1.6,5.2], [14.8,2.4,4.4], [-13.2,-3.2,-6.5], [13.6,-2.6,-5.8], [-8.2,6.2,-10.2], [8.8,5.8,-9.6], [-11.2,-5.8,6.8], [11.4,-5.2,6.2]`.
  - Per-frame: `y = base[1] + sin(t * (0.75 + i*0.11) + i*1.4) * 0.42`; `rotY = t * (0.14 + (i % 3)*0.05) * (i % 2 === 0 ? 1 : -1)`.
- Layer opacities: `water = 0.36 + awakenVis*0.52`, `glow = min(1.25, (0.08 + awakenVis*0.86)*pulseLift)`, `orbit = min(1.20, (0.06 + awakenVis*0.88)*pulseLift)`.

### 3.3 `Technical Journey` Kinetics & 105 Pass-Through Code Glyphs (`TechJourneySanctuary.jsx`, `techJourneyStrokes.js`)
- `math` Y-offset: `sin(t * 0.85) * 0.22`; `code` Y-offset: `sin(t * 0.72 + 1.2) * 0.14`.
- `detailFade = 1 - smoothstep(camDist, 64, 128)`. `wash` opacity `(0.28 + awakenVis*0.54) * (0.35 + 0.65*detailFade)`. `glow` opacity `min(1.25, (0.06 + awakenVis*0.88) * pulseLift * detailFade)`.
- **32 `CODE_TOKENS`** (packed into `8×4` `2048×1024` canvas atlas, font `700 {38|54|74}px JetBrains Mono/IBM Plex Mono`):
  `['{ }','=>','fn','const','gl_Position','∫','λ','∑','01','[]','vec3','return','async','mat4','∂/∂t','shader','React','THREE','GLSL','SQL','RAG','0xFF','∇·v','float','uTime','mix()','dot()','map()','import','class','for()','//']`.
- **5 S-Curve Stream Splines**: Main curve points `[-15.5,4.95,-4.6], [-10.2,5.2,-3.4], [-5.2,5.55,-1.6], [0.4,5.8,0.2], [5.6,5.45,-1.4], [10.8,5.25,-3.0], [15.8,5.85,-1.8]`; 4 offset curves `(dy, dz, freq) = (0.28,-0.18,1.05), (-0.26,0.18,1.15), (0.14,0.20,0.90), (-0.14,-0.18,1.00)` with `y += dy + sin(idx*freq)*0.11`, `z += dz + cos(idx*freq*0.85)*0.14`.
- **105 Glyph Quads (`1.22 × 0.62`, seed `8831 + 11588 = 20419`)**:
  - `u = fract(t0 + t * speed)` (`speed = 0.025 + rng*0.018`), `curveIdx = i % 5`.
  - `endFade = smoothstep(u, 0.02, 0.14) * (1 - smoothstep(u, 0.86, 0.98))`, `spread = 0.34 + |u - 0.5| * 0.58`, `wobbleY = sin(t*1.35 + wobblePhase)*0.08`.
  - `rot = [0.04, atan2(tan.x, |tan.z| + 2.4)*0.24, tan.y*0.24]`, `scale = item.scale * endFade`.
  - Fragment colors: `cEmerald = [0.28,0.86,0.80]`, `cIvory = [0.92,0.98,0.96]`, `cWarmAmber = [1.0,0.64,0.26]` blended by `colorMix` & `thresholdProx = exp(-|(xz - [0.4,0.2])|^2 / 14.5)`; `streamEnvelope = smoothstep(-5.2,-1.6,x) * (1 - smoothstep(4.2,10.2,x))`.
- **MRT Pass-Through Protocol (`mrtMaterialPatch.js`)**: Crisp typography/glyph/card shaders output `gAux = vec4(0.0, 0.0, -1.0, smoothstep(0.08, 0.42, alpha))` so the composite shader skips impasto relief and bloom washout while preserving background paint behind transparent glyph padding. Additive glow shaders output `gAux = vec4(0.0)`.

---

## 4. `Companion Robot` & 3D Picking (`PaintedCompanionRobot.jsx`, `PythonAiSanctuary.jsx`)

- **Placement**: Child of `python-ai` world anchor `[163, 20, -320]` (NO `dioramaYaw` on root — chassis tracks visitor directly!), `robotScale = 1.48`, `robotRootY = 0.95`.
- **Root Hover + Hop**: `y = anchorY + 0.95 + sin(t*1.45)*0.30 + reactEnv*0.42 + sin(reactProgress*TAU)*0.08*reactEnv`, where `sinceReact = t - robotReactionTime`, active for `0 <= sinceReact < 1.6`, `reactProgress = sinceReact / 1.6`, `reactEnv = sin(reactProgress * PI)`.
- **Chassis Gaze Tracking**: Aims at `camera.position` when `focusedNodeId === 'python-ai'` or `cameraOverride`, else `shipPosition`: `targetYaw = atan2(dx, dz)`, `targetPitch = clamp(-atan2(dy, horizLen)*0.32, -0.22, 0.22)`, `roll = sin(t*0.9)*0.035` (`YXZ` Euler -> slerp `min(1, dt*3.8)`).
- **Joint Hierarchy (local to scaled chassis)**:
  - `robot-head` (`robot_head_solid` + `robot_head_glow`): `pos = [0, 1.62 + sin(t*2.2)*0.03 + reactEnv*0.05, 0]`; `rot = [sin(t*1.15)*0.045 + sin(sinceReact*PI*3.2)*0.24*reactEnv, sin(t*0.65)*0.08, cos(t*0.78)*0.05 + sin(sinceReact*PI*1.4)*0.14*reactEnv]`.
  - `robot-torso` (`robot_torso_solid` + `robot_torso_glow`): fixed at `[0, 0, 0]`.
  - `robot-left-arm`: `pos = [-1.36 - reactEnv*0.08, 0.12 + sin(t*1.85+0.6)*0.075, 0.08]`, `rot = [0.06 + sin(t*1.5)*0.08, 0.12, -0.24 - sin(t*1.2)*0.06 - reactEnv*0.16]`.
  - `robot-right-arm`: `pos = [1.36 + reactEnv*0.14, 0.12 + sin(t*1.85+2.2)*0.075 + reactEnv*0.52, 0.08 + reactEnv*0.18]`, `rot = [0.06 - reactEnv*0.28 - sin(t*1.5)*0.08, -0.12, 0.24 + sin(t*1.2)*0.06 + reactEnv*1.05 + sin(sinceReact*15.0)*0.26*reactEnv]`.
  - `robot_hover_wave_0..2`: `phase = fract(t*0.65 + i/3)`, `scale = [0.78 + phase*0.55 + reactEnv*0.14, 1, same]`, `y = -1.48 - phase*0.85`, `opacity = min(1, (1-phase)*0.9*(0.55 + glowAmt*0.45))`.
  - **Expanding Reaction Ripple Rings**:
    - Under robot (`42` strokes `r=1.1`, `#74d6ff/#fff0d8`): `y = -1.62 - reactProgress*0.95`, `scaleXZ = 0.72 + reactProgress*2.15`, `rotY = t*0.45`, `opacity = (1 - reactProgress)^1.35 * 0.95`.
    - On pool surface (`PythonAiSanctuary`, `36` strokes `r=1.0, y=0.14`, `#78d8ff/#e6f5ff`): `scaleXZ = 0.7 + reactProgress*(PYTHON_AI_POOL_RADIUS - 0.8)`, `rotY = t*0.28`, `opacity = (1 - reactProgress)^1.3 * 0.95`.
- **3D Pick Hitbox**: Sphere radius `2.1` at chassis local `[0, 0.5, 0]` (world radius `2.1 * 1.48 = 3.108`). Clicking scrolls to `('python-ai', focusedNodeId === 'python-ai' ? 2 : 0)`.
- **6 `ROBOT_QA` Prompt/Answer Pairs**:
  1. *How did AYA earn human trust at Junction 2026?* -> Built in Finland for the Tieto Challenge at Junction 2026, AYA never asks you to believe a second LLM. It compiles Old vs. New C# on Roslyn, lets the old code act as the arbiter across 2,500+ rule-built inputs, drops 15 model false alarms, and ranks every touched unit across 6 tiers for a named human to sign.
  2. *What is Centinela (Wildfire Prediction)?* -> Beep boop. Centinela is Juan’s physics-based wildfire propagation engine in Python and Numba. On a 30 m topographic grid, it combines Rothermel spread, WindNinja terrain wind, ember spotting, and 6 weather scenarios—reaching 77% ±3 h arrival accuracy across 158 free-burning first-24h wildfires and 86% on unobstructed free paths.
  3. *What is ValenHack?* -> ValenHack is a hackathon Chrome extension (Manifest V3) and Python server for València City Council. Speak via Alt+G or type in natural Spanish: Claude selects from 911 indexed procedures, BFS finds the shortest verified path across 941 pages and 3,839 links with zero hallucinated URLs, and an animated bat guides you click by click.
  4. *How does DataHelper avoid hallucinations?* -> DataHelper indexes messy PDFs, spreadsheets, and audio twice: a Knowledge Graph handles global relationships while a Relational SQL layer computes exact numbers deterministically.
  5. *What does Juan study and build with?* -> Juan studies Data Science at Universitat Politècnica de València (UPV), combining Python, SQL, and machine learning with React, Three.js, and custom GLSL shaders.
  6. *How did Juan start coding?* -> At age thirteen with a single line of code. Whether debugging shaders, training models, or mixing frequencies in a DAW, his rule is perseverance over talent.

---

## 5. `AYA` Arbiter Kinematics (`ayaArbiterKinematics.js`, `PaintedProjectSanctuaries.jsx`)

- **Pivots (from `aya.bin` header `pivots[0..43]`)**:
  - `beamPivot = [0, 5.2, -0.4]`, `armHalfSpan = 3.4`, `panDrop = 2.3`.
  - `oldPanPivot = [-3.4, 2.9, -0.4]`, `newPanPivot = [3.4, 2.9, -0.4]`.
  - `sweepCrownCenter = [0, 7.6, -0.4]`, `signoffStoneAnchor = [-1.6, 0.56, 8.5]`.
  - `tierAnchors[0..5]`: `[-4.4589,6.71,-2.6014]`, `[-3.1091,6.11,-3.8914]`, `[-1.2217,5.56,-4.6297]`, `[1.2217,5.01,-4.6297]`, `[3.1091,4.51,-3.8914]`, `[4.4589,4.01,-2.6014]`.
- **Spring-Damper Rigid-Body Equations**:
  - Case change impulse: `tiltVel += (sign(target.tiltRad - tiltRad) || (equilibrium ? 1 : -1)) * 0.26`.
  - Integration (`dt <= 0.05`): `accel = (target.tiltRad - tiltRad) * 42.0 - tiltVel * 10.8`; `tiltVel += accel*dt`; `tiltRad += tiltVel*dt`.
  - Breathing micro-sway: `effectiveTiltRad = tiltRad + sin(t*0.75) * (equilibrium ? 0.0028 : 0.01)`.
  - Crucible kinematics (pans stay strictly upright, `rot = [0,0,0]`):
    - `beam.rotation.z = effectiveTiltRad`
    - `oldPan.pos = [bx - 3.4*cos(θ), by - 3.4*sin(θ) - 2.3, bz]`
    - `newPan.pos = [bx + 3.4*cos(θ), by + 3.4*sin(θ) - 2.3, bz]`
  - Exponential damping (`alpha = 1 - exp(-dt * 6.8)`): `alarmBlend`, `equilibriumBlend`, `signoffGlow` (`1.0` in Act 2, `0.28` otherwise), and `tierOpacities[0..5]` (active tiers > 0.5 shimmer `* (1 + sin(t*2.4 + i*0.85)*0.06)`).
  - Tier material opacity: `addOpacity * (0.10 + tierLevel * 1.12)`. Sweep stream Y-scale anchored at `crownY = 7.6`: `scaleY = 0.985 + sweepPulse*(0.028 + sweepSurge*0.022)`, `posY = crownY * (1 - scaleY)`.
- **Light Colors**: Alarm `#ff6e48`, Equilibrium `#4ce0b3`, Gilt Review `#ffd28a`. Blend equilibrium->gilt by `giltMix = (1 - alarm) * (0.22 + act3Blend*0.45)`, then -> alarm by `alarm`. Position shifts from `[bx, by-0.5, bz+0.8]` toward `[newPanX, newPanY+0.95, newPanZ+0.9]` by `alarm*0.9`, and toward `[signoff.x, signoff.y+2.2, signoff.z+0.4]` by `act3Blend*0.42` in Act 2.
- **4 Audit Cases (`AYA_ARBITER_TARGETS`)**:

| Case ID | Prompt | Tilt | Active Tiers | `tierTargets[0..5]` | Alarm | Sweep Mode / Rate / Surge | Readout |
|---|---|---|---|---|---|---|---|
| `ju26-issue-2297` | `#2297 · Coverage Attribute (237 files)` | `-14°` | `[1]` | `[1,.08,.08,.08,.08,.08]` | `1.00` | `surge` / `3.6` / `1.00` | `TIER 1 · 2,995 SWEEP INPUTS · 1,811 SELF-DIFFS FILTERED · 3 USER BUILDS FAIL (CS0579)` |
| `ju26-issue-2283` | `#2283 · Referenced Assembly Crash (4 files)` | `-10°` | `[1,3]` | `[1,.08,.94,.08,.08,.08]` | `0.82` | `mutate-revert` / `2.6` / `0.78` | `TIERS 1 & 3 · 2,542 SWEEP · REFERENCED-TYPE ERRORS DROPPED · FILTER NEEDED BY 1 AGENT TEST` |
| `ju26-issue-2234` | `#2234 · Analyzer & Suppress Gen (4 files)` | `-12°` | `[1,2]` | `[1,.96,.08,.08,.08,.08]` | `0.92` | `syntax-divergence` / `3.1` / `0.88` | `TIERS 1 & 2 · 2,542 SWEEP (49 DIFFS) · LOST DIAGNOSTIC & REPEATED-KEY COMPILE BREAK · 4 UNNEEDED LINES` |
| `ju26-issue-2129` | `#2129 · Cross-Assembly Formatters (28 files · New Feature)` | `0°` | `[3,4]` | `[.08,.08,.92,.92,.08,.08]` | `0.00` | `equilibrium` / `1.4` / `0.52` | `TIERS 3 & 4 · 0 REGRESSIONS (2,542 SWEEP) · 0/5 REQ ITEMS PROVEN · 65 LINES UNEXECUTED → HUMAN REVIEW` |

- **3D Pick Router**: `old_pan` toggles `2129 <-> 2297`; `new_pan` cycles all 4 cases; `tier_1` cycles `2297 -> 2283 -> 2234`; `tier_2 -> 2234`; `tier_3 -> 2283`; `tier_4..6 -> 2129`. Hitboxes: pan cylinders (`r=1.35, h=2.6`, local `[0,0.75,0]`); Tier 1–4 boxes (`1.3 × max(2.2, topY - 1.45) × 1.3`).

---

## 6. `ValenHack` & `DataHelper` 3D Spatial Graphs & Study Plates

- **Distance Cull Fade**: `dFade = 1 - smoothstep(78, 118, camDist)`.
- **Wave-Sea Topography (`MAX_TOPOGRAPHY_STROKES = 4000`)**:
  - `sampleWaveTopographyHeight(x, z, slopeZ, t)`: `w1 = sin(0.118x + 0.072z + 0.26t)*cos(0.132z - 0.044x - 0.19t)*2.75`, `w2 = sin(0.215x - 0.165z + 0.34t)*1.18`, `w3 = cos(0.068x + 0.112z - 0.15t)*1.48`, `w4 = sin(0.34x + 0.26z - 0.42t)*0.32`; `leftAmp = 0.52 + 0.48*smoothstep(-16, 6, x)`; `h = (w1+w2+w3+w4)*leftAmp - (1-leftAmp)*2.1 - z*slopeZ`.

### 6.1 `ValenHack` 20-Node Directed Municipal Graph (`graphGroupPos = [6.2, 2.1, -6.5]`, `scale = [0.94, 1.02, 1.0]`)
- **20 Nodes (`id | label | tier | raw pos`)**:
  `portal | Portal valencia.es | 0 | [-9.2,1.4,2.2]`, `sede | Sede Electrónica | 0 | [-4.8,2.3,-0.8]`, `catalogo | Catálogo Trámites | 0 | [-4.2,-0.4,3.6]`, `carpeta | Carpeta Ciudadana | 1 | [-0.6,3.4,-2.6]`, `hacienda | Hacienda y Tributos | 1 | [-0.2,2.1,1.8]`, `padron | Padrón Municipal | 1 | [0.4,0.2,-1.4]`, `movilidad | Movilidad y ORA | 1 | [-0.8,-1.5,3.2]`, `urbanismo | Licencias y Obras | 1 | [1.8,-1.9,-3.4]`, `cultura | Cultura y Museos | 1 | [-3.4,-2.1,-2.8]`, `cita | Cita Previa Municipal | 1 | [3.2,2.9,-3.8]`, `oficina-tributaria | Oficina Tributaria | 2 | [4.0,2.4,2.4]`, `autoliquidacion | Autoliquidación IBI / IVTM | 2 | [7.6,2.9,1.2]`, `pasarela-pago | Pago Online Tributos | 2 | [11.0,3.4,-0.2]`, `cambio-domicilio | Cambio de Domicilio | 2 | [4.6,0.5,-0.8]`, `alta-padron | Solicitud Empadronamiento | 2 | [8.4,0.9,-1.8]`, `volante-padron | Volante / Certificado Padrón | 2 | [5.2,1.7,-3.4]`, `descarga-firma | Descarga PDF Firmado | 2 | [9.6,2.1,-3.8]`, `tarjeta-residente | Distintivo Residente ORA | 2 | [3.8,-1.3,3.6]`, `ayudas-alquiler | Bono Vivienda Joven | 2 | [6.4,-1.8,0.8]`, `declaracion-obra | Declaración Responsable | 2 | [6.8,-2.2,-3.2]`.
- **25 Directed Edges**: `(portal,sede),(portal,catalogo),(portal,cultura),(sede,carpeta),(sede,hacienda),(sede,padron),(sede,cita),(catalogo,hacienda),(catalogo,padron),(catalogo,movilidad),(catalogo,urbanismo),(carpeta,volante-padron),(carpeta,oficina-tributaria),(carpeta,cita),(hacienda,oficina-tributaria),(oficina-tributaria,autoliquidacion),(autoliquidacion,pasarela-pago),(padron,cambio-domicilio),(cambio-domicilio,alta-padron),(padron,volante-padron),(volante-padron,descarga-firma),(cita,alta-padron),(movilidad,tarjeta-residente),(catalogo,ayudas-alquiler),(urbanismo,declaracion-obra)`.
- **4 Routes**:
  - `tributos`: `«quiero pagar los tributos municipales»` -> `portal -> sede -> hacienda -> oficina-tributaria -> autoliquidacion -> pasarela-pago`
  - `mudanza`: `«me he mudado de piso»` -> `portal -> sede -> padron -> cambio-domicilio -> alta-padron`
  - `certificado`: `«quiero el certificado de empadronamiento»` -> `portal -> sede -> carpeta -> volante-padron -> descarga-firma`
  - `ora`: `«solicitar tarjeta de residente aparcamiento»` -> `portal -> catalogo -> movilidad -> tarjeta-residente`
- **Dynamic Animation**: `16` light pulses (`u = fract(b/16 + t*0.18)`), Bat Guide (`u = fract(0.12 + t*0.13)`, `0.56` when deterministic, `y += 0.44 + sin(t*7.5)*0.08`, `scale = 0.72 + s2*0.36`), `3` Stage-2 voice halo rings (`phaseU = fract(t*0.55 + r*0.33)`, `scale = 0.55 + phaseU*2.5`).
- **3 Floating Study Plates (`VALEN_CARD_SPECS`, group offset `[1.2, 0.3, 0]`)**:
  - `panel-crawl` (`valencia.es · Crawl` / `941 pages · 3,839 links`): `basePos [-0.2,9.65,-13.4]`, `rot [0.10,0.30,-0.035]`, `size [5.2,3.2]`, `stageZ [1.0,-0.4,2.4]`.
  - `panel-voice` (`Alt+G · Voice & Bat` / `Chrome DOM Guide`): `basePos [7.6,10.85,-16.2]`, `rot [0.06,-0.04,0.012]`, `size [5.1,3.15]`, `stageZ [0.2,-0.4,2.8]`.
  - `panel-bfs` (`Shortest-Path BFS` / `Zero hallucinated URLs`): `basePos [15.3,9.85,-12.8]`, `rot [0.11,-0.32,0.035]`, `size [5.2,3.2]`, `stageZ [0.4,-0.4,2.6]`.

### 6.2 `DataHelper` 20-Node Dual-Layer Graph (`graphGroupPos = [3.4, 0.35, -1.6]`, `scale = [0.92, 1.0, 0.96]`)
- **Community Palette**: `core #fff0db`, `legal #ffb872`, `ops #7bc6e6`, `finance #ff8248`.
- **12 Upper KG Nodes**: `kg-ingest (Multimodal Ingest, core, [-7.8,3.8,1.4])`, `kg-contracts (Master Agreements, legal, [-4.4,4.9,-1.6])`, `kg-clauses (SLA & Penalty Clauses, legal, [-1.2,5.4,-2.8])`, `kg-renewals (Renewal Timelines, legal, [-2.4,3.6,-0.4])`, `kg-suppliers (Vendor Entities, ops, [0.8,4.6,1.6])`, `kg-shipments (Logistics Notes (PDF), ops, [3.8,5.2,2.2])`, `kg-voice (Call Transcripts (WAV), ops, [2.4,3.5,-1.2])`, `kg-clients (Account Hierarchy, ops, [5.6,4.3,-0.4])`, `kg-invoices (Invoice Graph (XML), finance, [4.8,3.2,2.8])`, `kg-budgets (Q4 Cost Centers, finance, [8.2,4.7,1.0])`, `kg-risks (Compliance Summary, finance, [7.4,5.5,-2.0])`, `kg-router (Hybrid Query Router, core, [10.4,3.9,-0.4])`.
- **8 Lower SQL Nodes (`y = -2.2`)**: `sql-vendors (sql.dim_vendors, ops, [-5.8,-2.2,0.8])`, `sql-contracts (sql.fact_contracts, legal, [-2.4,-2.2,-1.6])`, `sql-lineitems (sql.invoice_items, finance, [1.2,-2.2,2.2])`, `sql-ledger (sql.general_ledger, finance, [4.6,-2.2,2.4])`, `sql- shipments (sql.delivery_logs, ops, [3.2,-2.2,-1.4])`, `sql-kpi (sql.quarterly_totals, finance, [7.8,-2.2,0.8])`, `sql-audit (sql.variance_checks, legal, [6.8,-2.2,-2.2])`, `sql-verified (Exact Numeric Answer, core, [10.6,-2.2,-0.4])`.
- **Edges**: `15` KG edges, `9` SQL edges, `7` vertical bridge edges (`kg-contracts->sql-contracts`, `kg-suppliers->sql-vendors`, `kg-invoices->sql-lineitems`, `kg-shipments->sql- shipments`, `kg-budgets->sql-kpi`, `kg-risks->sql-audit`, `kg-router->sql-verified`).
- **4 Modes**: `hybrid` (`both`, 8 nodes), `graph-community` (`kg`, 5 nodes), `exact-sql` (`sql`, 5 nodes), `multimodal-tether` (`both`, 7 nodes).
- **Dynamic Animation**: `26` traveling packets (`18` bridge `speed 0.22..0.44` + `8` intra-layer `speed 0.26..0.50`), `2` Stage-2 convergence halo rings at `kg-router` & `sql-verified` (`phaseU = fract(t*0.48 + r*0.45)`, `scale = 0.6 + phaseU*2.3`).
- **3 Floating Study Plates (`DATA_CARD_SPECS`, group offset `[1.4, 0.2, 0]`)**:
  - `dh-pdf` (`PDF · Contracts` / `Entity Extraction`): `basePos [0.6,8.9,-11.4]`, `rot [0.08,0.22,-0.02]`, `size [5.6,3.5]`.
  - `dh-xls` (`XLS · Ledgers` / `SQL Table Schema`): `basePos [14.4,1.2,-10.4]`, `rot [-0.04,-0.28,0.02]`, `size [5.6,3.5]`.
  - `dh-wav` (`WAV · Voice Notes` / `Audio Graph Nodes`): `basePos [8.0,9.8,-12.6]`, `rot [0.10,-0.08,0]`, `size [5.5,3.35]`.

---

## 7. Editorial Surfaces, Shot Presets, & Procedural WebAudio

### 7.1 Editorial UI & Keyboard Shortcuts (`IntroScreen`, `ChapterRail`, `SanctuaryPage`, `globalShortcuts.js`, `tokens.css`)
- **Design Tokens**: `--void-bg: #0b0a10`, `--ink-primary: #f4f6fa`, `--ink-secondary: rgba(244,246,250,0.80)`, `--ink-muted: rgba(244,246,250,0.62)`, `--border-subtle: rgba(244,246,250,0.14)`, `--border-strong: rgba(244,246,250,0.34)`. Fonts: `Schibsted Grotesk` (display/editorial) + `IBM Plex Mono` (code/metrics/routes/keycaps). Easing: `--ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1)`, crossfade exit `420 ms`, intro exit `480 ms` (`120 ms` reduced motion).
- **Intro Screen**: Monumental `<h1>Juan López Garda</h1>` above open central portal window (`min-height: clamp(160px, 34vh, 360px)`), two buttons below: `Enter with sound` & `Enter muted`. Dismissible by `Enter`, mouse wheel (`deltaY >= 4px` -> nudges timeline `0.018..0.045`), or vertical touch swipe (`> 18px`).
- **Chapter Rail (`#rail`)**: 8 stops (`00 Threshold`, `01 Origins`, `02 Technical Journey`, `03 Python & AI`, `04 AYA`, `05 Data Science`, `06 ValenHack`, `07 DataHelper`) positioned along vertical progress track (`scaleY(timelineProgress)`).
- **Sanctuary Page**: Frameless typography positioned on `data-zone="left" | "right"`, crossfading across Acts `0..2` with 3-plane pointer parallax (`headline 6px`, `emblem 10px`, `prose 3px`).
  - **Discipline Acts**: Act 0 = sculptural headline + inline emblem + subtitle; Act 1 = lead + prose + optional metrics; Act 2 = lead + prose + metrics (except `python-ai` Act 2 = interactive `tablist` of 6 `ROBOT_QA` prompts + answer panel).
  - **Project Acts**: Act 0 = headline + label/subtitle + body + metrics + external GitHub link (`aya` -> `https://github.com/Jjumper007/ValenTech-Junction`, `valenhack` -> `https://github.com/Jjumper007/ValenHack`); Act 1 = interactive `tablist` (`aya` 4 PR cases / `valenhack` 4 citizen routes / `datahelper` 4 retrieval modes) + mono hop/case readout; Act 2 = lead + prose + metrics.
- **Global Shortcuts** (active after start, ignored in editable elements): `H` toggle clean-canvas UI hidden, `M` toggle audio, `P` cycle paint style, `1..5` select paint style (`impasto`, `swirl`, `palette-knife`, `watercolour`, `gold-leaf`), `[` / `]` jump prev/next Chapter Rail stop.

### 7.2 URL Parameters & Deterministic `?shot=S01..S05` Presets (`App.jsx`, `sanctuaryFanMath.js`)
Supports `?shot=S01..S05` and `?style=impasto|swirl|palette-knife|watercolour|gold-leaf`.

| Shot | Camera Pos | Camera Target | Ship Pos | Ship LookAt | FOV | Mode | Focused / Stage | Portal Aperture |
|---|---|---|---|---|---|---|---|---|
| `S01` (`tech`) | `[224.28,-9.60,-226.44]` | `[245.12,-11.80,-242.84]` | `[233.03,-12.35,-237.54]` | `[245.24,-11.50,-242.68]` | `42` | `third` | `null` / `0` | `1` (open) |
| `S02` (Portal) | `[0,0.35,34.8]` | `[0,0,0]` | `[8,-14,26]` | `[0,0,0]` | `43` | `first` | `null` / `0` | `0` (sealed) |
| `S03` (`data-science`) | `[-50.33,23.60,-336.98]` | `[-57.20,17.90,-362.96]` | `[-51.37,19.35,-350.22]` | `[-57.64,18.10,-363.70]` | `43` | `third` | `null` / `0` | `1` (open) |
| `S04` (`valenhack`) | `[-148.03,-12.60,-292.95]` | `[-160.62,-15.20,-321.47]` | `[-148.59,-17.00,-279.64]` | `[-163,-15,-320]` | `44` | `first` | `valenhack` / `1` | `1` (open) |
| `S05` (Fan Vista) | `[0,9.5,-16]` | `[0,6,-305]` | `[0,1.2,-30]` | `[0,2,-280]` | `65` | `third` | `null` / `0` | `1` (open) |

### 7.3 Procedural WebAudio (`soundEngine.js`)
- **Master Bus**: `masterGain` (`0.5` active / `0.0001` muted, `setTargetAtTime` tau `0.25s` / `0.14s`) -> `DynamicsCompressor` (`threshold -18 dB, knee 22, ratio 3.2, attack 0.015s, release 0.28s`).
- **Atmospheric Pad (`padGain 0.17` -> LP `265 Hz, Q 0.72` modulated by `0.055 Hz` LFO `±72 Hz`)**: 6 D-major pentatonic oscillators: `73.42 Hz sine (0.42)`, `110.0 Hz sine (0.28)`, `146.83 Hz tri (0.16)`, `147.25 Hz sine (0.14)`, `185.0 Hz sine (0.09)`, `220.0 Hz sine (0.07)`.
- **Wind-Silk Glide**: 3.0s pink-weighted noise loop -> BP (`310 + energy*420 + boost*260 Hz`, `Q 1.05 + energy*0.6`) -> gain (`0.015 + energy*0.095 + boost*0.055`); paired with airy fifth shimmer (`220.0 Hz` & `329.63 Hz` sines -> LP `720 Hz`, pitch lift `1 + energy*0.035 + boost*0.025`).
- **Portal Resonance**: `73.42 Hz tri` + `220.6 Hz sine` -> BP (`165 + s*310 + w*220 Hz`, `Q 1.4 + s*1.35`, gain `0.002 + energy*0.095`).
- **One-Shots**:
  - `pulse()`: singing bowl `146.83 -> 145.6 Hz` (2.4s) + pentatonic bells `[293.66, 440.0, 587.33, 659.25] Hz` (staggered `0.01..0.17s` -> LP `1850 -> 520 Hz`) + 1.5s filtered noise veil (`BP 680 -> 240 Hz`).
  - `awaken()`: ascending D-major pentatonic chime `[293.66, 369.99, 440.0, 587.33, 659.25] Hz` (delays `0, 0.09, 0.19, 0.31, 0.44s` -> LP `2100 -> 680 Hz`).
  - `dock()`: warm chord `[146.83, 220.0, 369.99] Hz` -> LP `760 -> 260 Hz` (1.5s).
  - `portalCrossing(dir)`: sub-harmonic swell (`65.41 -> 146.83 -> 73.42 Hz` forward) + 1.65s plasma-silk BP whoosh (`210 -> 1380 -> 340 Hz`) + emergence triad (`[293.66, 440.0, 659.25] Hz` forward, `[440.0, 293.66, 220.0] Hz` reverse).
  - `stageStep(dir)`: tactile pluck `440.0 Hz` (`*1.03`) forward or `329.63 Hz` (`*0.97`) reverse (0.36s).
