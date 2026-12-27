# 03: End-to-End 3D Stroke Cloud and MRT Canvas Pipeline on Sky Dome and Entry Portal

**What to build:** Deliver the complete *Painted Worlds* rendering architecture end-to-end in live flight by building the procedural 16-brush bristle/relief atlas, the world-anchored 3D instanced `Stroke Cloud` renderer writing into a WebGL2 dual-target framebuffer (color + auxiliary paint height, log-distance, emission/pass flag, and coverage), and the custom canvas-weave and impasto-relief composite pass, proven live on the `Painted Sky Dome`, `Celestial Bodies`, `Entry Portal`, and `One Thread`.

**Blocked by:** 02: Forward Sanctuary Fan Layout and Sightline Alignment

**Status:** done

- [x] A procedural 16-brush atlas (`round`, `flat`, `dry`, `dab`, `knife`, `liner`, `blade`, `fan`, `splat`, `wash`, `dot`) provides per-bristle height relief, ragged bristle alpha fronts, and pigment streak variation to 3D curved instanced brushstroke strips.
- [x] The scene renders into a WebGL2 multi-render-target buffer outputting linear paint color alongside an auxiliary buffer encoding stroke impasto height, logarithmic depth for contour detection, emission/`pass` bypass flags, and paint coverage.
- [x] The final composite pass renders camera-tracking woven canvas texture (rotating with camera yaw and pitch rather than sticking to the viewport glass), upper-left studio impasto slope lighting with crevice shadow and wet-paint gloss, canvas tooth showing through thin coverage, dual-radius bloom, crepuscular light shafts, optional Laplacian ink contours, and a color-preserving highlight shoulder (`tanh`) that keeps bright paint saturated instead of clipping to white.
- [x] The `Painted Sky Dome` and `Celestial Bodies` replace legacy digital star points and sky domes with layered swirling sky brushstrokes, painted nebula banks, and concentric `Halo` dash rings around major stars and `Celestial Bodies`.
- [x] The `Entry Portal` (carved anchor monoliths, spiral event horizon, electric arcs, and alignment beams) and `One Thread` branches render entirely through the painterly pipeline with reversible portal-iris dilation intact.

## Comments

- **Core Painterly Engine (`src/paint/*`)**:
  - `src/paint/brushAtlas.js`: Deterministic `2048×512` (`4×4` cells of `512×128`) procedural 16-brush RGBA `DataTexture` (`R` = impasto height/ridge/endBead, `G` = ragged bristle coverage, `B` = per-bristle tone/streak) + tileable `512×512` plain-weave linen `tWeave` texture.
  - `src/paint/paintStyleStore.js`: Reactive `useSyncExternalStore` + 60fps `paintRuntimeRef` for all 5 curated `Paint Styles` (`Impasto`, `Swirl`, `Palette Knife`, `Watercolour`, `Gold Leaf`), all 6 `Sanctuary Palettes` + `Entry Portal`, spatial `frontAt(pos, seed)` wave helper, and `wet = exp(-age / 2.5)` drying decay.
  - `src/paint/strokeCloud.js` & `src/paint/strokeScatter.js`: 3-segment curved instanced quad-strip, 13-bit flag packing (`facing` 0..3 incl. concentric `Halo` rings, `body == 3` `Gold Leaf`, `dome`, `portalClip`), GLSL3 MRT shader (`layout(location = 0) out vec4 gColor`, `layout(location = 1) out vec4 gAux`) with `alphaToCoverage` on opaque strokes, Porter-Duff over blending on translucent washes, additive glow zero-aux writing, near-eye thinning, Euclidean `Entry Portal` aperture clip, and reusable surface/sphere/curve/ring/dome scatterers.
  - `src/paint/mrtMaterialPatch.js`: Idempotent WebGL2 MRT material patcher injecting `layout(location = 1) out highp vec4 gAux;` for crisp `pass` typography (`gAux.b = -1.0`), transitional Three.js materials, and legacy GLSL1/custom GLSL3 `ShaderMaterial`s.
  - `src/paint/PaintedCanvasComposer.jsx`: WebGL2 Dual-Target HalfFloat 4x MSAA MRT render loop with camera-tracking focal-scaled linen weave (`0.5 * 1080 * projectionMatrix[5]`), upper-left studio (`normalize(-0.5, 0.62, 0.6)`) impasto height-slope relief + crevice AO + wet gloss, `aux.a` premultiplied canvas ground & `pass` bypass, dual-radius Gaussian bloom (`1/4` + `1/12`), 32-tap radial crepuscular light shafts, optional Laplacian ink contours, `tanh` highlight shoulder (`m > 0.59`), and complete `dispose()` cleanup.
- **Scene Integration**:
  - Wired `PaintedCanvasComposer` into `src/scene/PostFX.jsx` and configured WebGL2 MRT precompilation (`count: 2` HalfFloat warmup RT + `patchSceneMaterialsForMRT`) and `window.__IGNITION_PAINT__` / `?style=` hook in `src/App.jsx`.
  - Replaced legacy star points, smooth sky sphere, aura billboards, and legacy planet meshes in `src/scene/SpaceBackdrop.jsx` with `PaintedSkyDome` and `PaintedCelestialBodies` aligned to `CELESTIAL_BODIES` (`[-28, 64, -254]` & `[178, 68, -264]`) with strict `+Z` `Entry Portal` sealing and live local `paintRuntimeRef` point-light syncing.
  - Replaced legacy shader planes/tubes/sparks in `src/scene/CoreLaserCross.jsx` with `PaintedEntryPortal` (8 carved `Anchor Monoliths` with `Gold Leaf` runes, swirling spiral Event Horizon with reversible dilating iris, perimeter electric arcs, retracting alignment beams) and `PaintedOneThread`.
  - Replaced legacy PBR boulder meshes & procedural rune atlases in `src/scene/AsteroidField.jsx` with pure `Stroke Cloud` `Entry Corridor` marker stones, drifting corridor flow brushstrokes, and portal-clipped inner horizon shards (re-exporting `ANCHOR_MONOLITHS`).
- **Verification**: `node --test tests/*.test.js` (`27/27` pass, incl. `tests/paintCore.test.js` `6/6`) and `npm run build` clean (`1751 modules`, `2.08s`, zero errors).
