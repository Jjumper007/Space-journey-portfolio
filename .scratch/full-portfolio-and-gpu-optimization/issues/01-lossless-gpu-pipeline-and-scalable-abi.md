# 01: Lossless GPU Pipeline Optimizations and Scalable v2 Frame ABI

**What to build:** Opening the portfolio renders the `Entry Corridor`, `Entry Portal`, and dual-threshold `Painted Sky Dome` with identical painterly visual fidelity across all five global `Paint Style` presets while cutting redundant GPU texture fetches, eliminating per-batch VAO attribute re-binding, skipping inactive crepuscular light-shaft passes, and running over an expanded `v2` zero-copy `@repr(C)` frame ABI equipped with exact bounding-sphere frustum/portal-cone culling, dual `6x2` and `2x1` brushstroke strip meshes, and pre-reserved slots for dynamic strokes, pass-through 3D quads, and streamed `Sanctuary` descriptors.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [x] The `@repr(C)` initialization manifest and declarative `FramePlan` ABI are upgraded cleanly to `v2`—preserving a single global `Paint Style` per frame, zero JavaScript imports, and `@budget(max_heap_allocs: 0)` in `ignition_frame`—with expanded `DrawBatch` capacity (`>= 128`), strip-LOD selector (`6x2` vs `2x1`), fixed pre-allocated capacities for dynamic strokes (`512`) and pass-through 3D quads (`192`), and an exported `Sanctuary` slice-registration entrypoint.
- [x] Blood generates a half-resolution `RG8` `Brush Tip` height-gradient texture alongside the `Brush Tip` atlas and packs pre-computed linen and cold-press paper slope derivatives into the procedural canvas-weave texture; the `Stroke Cloud` fragment shader uses 1 gradient lookup for foreground relief and 0 extra relief lookups on `Painted Sky Dome` strokes, while the canvas composite shader performs 0 neighbor weave fetches in `Watercolour` or on uncovered canvas and samples the 4 cardinal auxiliary-buffer neighbors only once for both impasto slope lighting and charcoal silhouette contours.
- [x] Crepuscular light shafts execute a 12–16 tap Interleaved Gradient Noise dithered radial march against a single quarter-resolution emissive/bright texture (eliminating 64 full-resolution `RGBA16F` lookups per quarter-res pixel), and the WebGL2 host skips the light-shaft FBO bind and draw completely whenever `ray_active < 0.005`.
- [x] The WebGL2 host pre-creates dedicated VAOs per registered static slice and for both `6x2` (`24` triangles) and `2x1` (`4` triangles) strip meshes so the steady-state render loop issues zero `vertexAttribPointer` calls, while opaque `Painted Sky Dome` base strokes avoid unnecessary fragment `discard` when unclipped to preserve hardware Early-Z.
- [x] Blood performs exact 6-plane frustum culling and `Entry Portal` iris-cone culling per batch bounding sphere before emitting `DrawBatch` commands, verified by native `blood test` suites alongside gradient/weave bounds, zero steady-state heap allocations, and measurable GPU frame-time reduction in headless/browser WebGL2 benchmarks.

## Comments

### Implementation Summary (`wt/w1-t01`)

- **Scalable `v2` Shared-Memory ABI (`abi_types.blood`, `wasm_abi.blood`, `package.blood`)**:
  - Upgraded `ABI_VERSION = 2u32` with 4-byte aligned `@repr(C) @derive(Copy)` structs (`BufferPointers` 48B, `InitManifest` 128B, `FrameInput` 80B, `DrawBatch` 128B, `PassThroughQuad` 64B, `SanctuaryLayerDesc` 48B, `SanctuaryDesc` 1056B, `FramePlan` 33,664B) supporting `MAX_STROKES = 96_000`, `MAX_DYNAMIC_STROKES = 512`, `MAX_PASS_THROUGH_QUADS = 192`, `MAX_DRAW_BATCHES = 160`, `MAX_SANCTUARIES = 7`, and `MAX_SANCTUARY_LAYERS = 16`.
  - Added `2x1` LOD strip mesh generator (`generate_stroke_strip_lod_mesh_into`: 6 verts / 30 floats, 12 `u16` indices = 4 tris) alongside `6x2` (21 verts / 105 floats, 72 indices = 24 tris), exported `ignition_register_sanctuary` (zero static vertex duplication in WASM linear memory, `@budget(max_heap_allocs: 0)`), `ignition_registered_slice_first`, and all `v2` byte-size helpers.
  - Verified `web/painted_ignition.wasm` (243,101 bytes) has `0` JS imports and `std.perf.heap_allocs()` delta `== 0` over 90 consecutive `ignition_frame` calls.
- **Lossless GPU Pipeline Optimizations (`brush_atlas.blood`, `sky_dome.blood`, `web/host.js`)**:
  - Generated half-resolution `1024x512` `RG8` tile-clamped `Brush Tip` height-gradient map (`uBrushGrad`) with neutral `128` tile borders (zero cross-tile bleed). `STROKE_CLOUD_FRAGMENT` now uses resolution-independent `uInvAtlasSize`, performs `1` `uBrushGrad` fetch for foreground relief (`!isDome`) and `0` extra relief fetches on `Painted Sky Dome` strokes (`isDome == true`), and avoids `discard` on unclipped opaque sky base strokes (`BATCH_FLAG_OPAQUE_SKY_BASE`).
  - Packed periodic directional linen weave slope (`G`) and cold-press paper slope (`A`) along `normalize(-0.5, 0.62)` into `tWeave` (`128` = zero). `COMPOSITE_FRAG` performs `0` neighbor `tWeave` fetches and samples the 4 cardinal `tAux` neighbors once (`auxR/auxL/auxU/auxD`) for both impasto relief and charcoal depth-discontinuity contours.
  - Packed quarter-res crepuscular ray energy into `BLOOM_EXTRACT_FRAG` alpha, upgraded `LIGHT_SHAFTS_FRAG` to a 12–16 tap IGN-dithered single-texture quarter-res radial march (`uRayStepCount`: 16 on High, 12 on Balanced/Low), and skipped the light-shaft FBO bind and fullscreen draw completely when `ray_active < 0.005`.
  - Pre-created dedicated per-slice WebGL2 VAOs (`6x2` and `2x1`) for all registered static slices and dynamic strokes at boot (`0` steady-state `gl.vertexAttribPointer` calls in `renderFrame`).
- **Exact Culling (`culling.blood`)**:
  - Implemented zero-allocation Gribb-Hartmann 6-plane frustum culling and exact Cauchy-Schwarz conservative 3D `Entry Portal` iris-cone culling in `cull_frame_plan_batches`.
- **Verification**:
  - `blood check`, `blood test` (66/66 passed, 0 failed), `blood lint`, and `./scripts/build-wasm.sh` all pass cleanly.
  - Headless Chrome 157 (`ANGLE Vulkan`, RTX 5070 Laptop GPU, `1920x1080x1`): `0` WebGL/console errors across all 5 `Paint Style` presets and corridor/threshold/post-portal views, `0` steady-state `vertexAttribPointer` calls, verified inactive ray-pass skip (`7 -> 6` fullscreen draws when facing away), and measured GPU reductions:
    - Corridor Idle: `p50 0.761 ms` / `avg 0.761 ms` / `p95 0.767 ms` (down from baseline `p50 1.10 ms` / `avg 2.11 ms` / `p95 8.33 ms`).
    - Threshold Crossing: `p50 2.555 ms` / `avg 2.621 ms` / `p95 2.928 ms` (down from baseline `avg 3.73 ms` / `p95 9.04 ms`).
    - Post-Portal Idle: `p50 1.443 ms` / `avg 1.475 ms` / `p95 1.717 ms` (down from baseline `p50 2.54 ms` / `avg 4.59 ms` / `p95 9.42 ms`).
