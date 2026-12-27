# 03: Painterly Sanctuary Silhouette Separation Without Depth-of-Field Blur

**What to build:** Establish unmistakable painterly figure-ground separation between every `Sanctuary` and the dense post-portal `Painted Sky Dome` across all five `Paint Styles` without optical Depth-of-Field blur—combining impasto relief and gloss hierarchy, 3D atmospheric silhouette cushions with warm grazing rim light behind each `Sanctuary`, and canvas-modulated charcoal edge accents restricted strictly to large depth discontinuities.

**Blocked by:** 01: Expanded Panoramic Sanctuary Fan and Scaled Flight Envelope, 02: Dual-Threshold Painted Sky Dome with Full Brushstroke Coverage Beyond Entry Portal

**Status:** done

- [x] No Depth-of-Field or far-plane optical blur is applied anywhere in the pipeline; both distant `Sanctuaries` and the fine directional brushstrokes of the inner `Painted Sky Dome` remain razor-sharp.
- [x] Foreground and midground `Sanctuaries` retain full sculptural impasto bristle relief, crevice ambient occlusion, two-tone pigment splits, and wet studio gloss, whereas the `Painted Sky Dome` renders with nearly flat impasto relief (`~10%`) and zero specular gloss so the eye immediately separates physical foreground oil sculpture from the painted celestial background.
- [x] Each `Sanctuary` is backed by a subtle 3D atmospheric halo/cushion of deep calm brushstrokes that quiets high-frequency sky texture directly behind its silhouette, paired with warm grazing backlight rim illumination along outer `Sanctuary` contours.
- [x] The auxiliary MRT buffer records true monotonic depth (independent of per-style ink-line scaling), and the composite pass applies a fine, canvas-weave-modulated charcoal/umber contour strictly across large depth jumps (outer `Sanctuary` silhouettes against the sky or distant void) without outlining individual internal strokes, sky dabs, or pass-through crisp typography.
- [x] Automated tests and static WebGL2 MRT shader audit across all five `Paint Styles` (`Impasto`, `Swirl`, `Palette Knife`, `Watercolour`, and `Gold Leaf`) confirm clear `Sanctuary` silhouette separation invariants. *(Note: live browser screenshot QA via `ecc_chrome-devtools` was blocked by an already-running Chrome instance holding `/home/juan/.cache/chrome-devtools-mcp/chrome-profile`.)*

## Comments

### Implementation Summary
- **Impasto Relief & Specular Gloss Hierarchy (`src/paint/strokeCloud.js`, `src/paint/PaintedCanvasComposer.jsx`)**:
  - Attenuated `isDome` bristle relief and MRT `gAux.r` `paintHeight` by `0.09x`, and suppressed per-stroke Blinn-Phong specular sheen on `isDome`.
  - Added `worldGlossMask = 1.0 - smoothstep(0.92, 0.96, resolvedDepth)` in `PaintedCanvasComposer.jsx` so screen-space studio gloss renders strictly on foreground/midground `Sanctuaries` and never on the sky dome/background.
  - Confirmed zero Depth-of-Field or far-plane optical blur anywhere in `PaintedCanvasComposer.jsx` or `PostFX.jsx`.
- **Warm Grazing Backlight Rim (`src/paint/strokeCloud.js`)**:
  - Disabled grazing rim on `isDome` and added warm grazing backlight rim illumination (`pow(1.0 - abs(dot(N, V)), 2.4)` tinted with `mix(vec3(1.0, 0.82, 0.58), uSunColor, 0.55)`) on non-dome `Sanctuary` strokes.
- **True Monotonic Depth & Large-Depth-Jump Charcoal Contour (`src/paint/strokeCloud.js`, `src/paint/mrtMaterialPatch.js`, `src/paint/PaintedCanvasComposer.jsx`)**:
  - Replaced `vLine`-coupled depth with pure monotonic `gAux.g = isDome ? 1.0 : clamp(log2(1.0 + vDist) / 11.0, 0.01, 0.92)` (synced in `mrtMaterialPatch.js` for transitional meshes while preserving `gAux.b = -1.0` for crisp typography).
  - Updated `PaintedCanvasComposer.jsx` to apply a linen-weave-modulated charcoal/umber contour strictly on large 4-neighbor depth discontinuities (`smoothstep(0.14, 0.24, maxDepthJump)`), excluding pass-through typography (`gAux.b < -0.5`), internal strokes, and sky dome dabs.
- **3D Atmospheric Silhouette Cushions (`src/paint/sanctuaryCushionBuilder.js`, `src/paint/SanctuarySilhouetteCushion.jsx`, `src/scene/SectorNodes.jsx`)**:
  - Added a deterministic concave atmospheric cushion (`60` soft nocturnal strokes in 1 instanced draw call, `8%–16%` sRGB luminance, `isDome`, `soft`, `portalClip`, `NOOP_RAYCAST`, airtight `dispose()`) behind all 6 `Sanctuaries` along each Sanctuary's local `-Z` diorama back axis.
- **Verification**:
  - `node --test tests/painterlySeparation.test.js tests/sanctuaryCushions.test.js`: 12/12 passed.
  - `node --test tests/*.test.js`: 56/56 passed.
  - `npm run build`: clean production build (`2.46s`).
  - Independent WebGL2 MRT shader & lifecycle audit: **PASS** (0 blocking bugs).
