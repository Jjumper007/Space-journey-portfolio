# 01: End-to-End Painterly Canvas Tracer Bullet

**What to build:** Opening the web app in a browser boots the `painted_ignition` Blood WebAssembly module, generates the sixteen-profile procedural `Brush Tip` atlas and linen canvas-weave texture in Blood linear memory, renders an initial 3D `Stroke Cloud` of instanced 6x2 curved brushstroke strips into a dual-target 4x MSAA WebGL2 MRT framebuffer (`color` + `aux`), and presents the composited impasto relief, crevice ambient occlusion, depth-jump silhouette contour, and uncovered canvas weave on a full-viewport HUD-less canvas at 60 fps via a single-crossing declarative `@repr(C)` frame plan.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] The Blood package builds cleanly for both native `blood test` and `wasm32-unknown-unknown` (`cdylib` with exported memory and zero JavaScript imports), and includes reproducible local build and dev-server commands serving the web host on `127.0.0.1:5173`.
- [x] At initialization, Blood deterministically generates the 16 `Brush Tip` profiles (`2048x1024`), the linen canvas-weave texture (`512x512`), the 6x2 subdivided strip mesh (`21` vertices, `72` indices), and an initial 3D `Stroke Cloud` buffer (`31` floats / `124` bytes per brushstroke with packed 13-bit flags), exposing them through an `@repr(C)` initialization manifest read zero-copy by the thin WebGL2 host.
- [x] Each animation frame crosses from JavaScript into Blood once (`ignition_frame`) and returns an `@repr(C)` frame plan containing camera/lighting/composite uniforms and ordered instanced draw commands (`opaque` and `additive` blend modes).
- [x] The thin WebGL2 host renders the instanced `Stroke Cloud` into a 4x MSAA dual-attachment `RGBA16F` framebuffer (`gColor` + `gAux`), resolves it, and runs the noise-free painterly composite pass (impasto height-slope lighting, crevice AO, studio gloss, charcoal depth-discontinuity contour, and camera-tracking linen weave strictly on uncovered canvas).
- [x] Native `blood test` suites verify 13-bit stroke flag round-tripping, `Stroke Cloud` buffer layout and bounding spheres, deterministic `Brush Tip` interior coverage invariants, initialization manifest integrity, and `@budget(max_heap_allocs: 0)` during steady-state `ignition_frame` stepping.

## Comments

### 2026-12-29 — Implementation & Code Review Fixes Verified

- Implemented zero-copy `@repr(C)` ABI contract (`abi_types.blood`), 16-profile procedural `Brush Tip` atlas + seamless linen canvas-weave (`brush_atlas.blood`), 31-float `Stroke Cloud` + 6x2 strip mesh + seeded tracer-bullet scene (`stroke_cloud.blood`, `stroke_scatter.blood`), `@export` WASM entrypoints (`wasm_abi.blood`), thin vanilla WebGL2 MRT host (`web/host.js`), and portable build/dev scripts (`scripts/build-wasm.sh`, `scripts/dev-server.mjs`).
- Addressed code-review findings:
  1. Fixed convex dome height inversion on `BRUSH_SPLAT` and `BRUSH_DOT` (`s_arg = clamp01(0.5 * (1.0 - radial_norm))`) with regression assertions in `brush_atlas_tests.blood` (`splatCenterR = 202`, `dotCenterR = 209`, strictly exceeding outer rim height).
  2. Aligned all `Brush Tip` identifiers/comments/tests with `GLOSSARY.md` (`BRUSH_TIP_WIDTH`/`BRUSH_TIP_HEIGHT`, `TipScratch`, `generate_brush_tip_into`, removed duplicate `TIP_*` constants in `stroke_scatter.blood`).
  3. Made `scripts/build-wasm.sh` look up `blood` portably via `BLOOD_BIN="${BLOOD:-$(command -v blood || echo /home/juan/.local/bin/blood)}"`.
  4. Verified `@budget(max_heap_allocs: 0)` + `std.perf.heap_allocs()` delta `== 0` directly targeting `@export ignition_frame` across 60 consecutive steady-state frames via `@inline` wrapper in `wasm_abi_tests.blood`.
  5. Aligned canonical Entry Portal `sunDir` `[-0.42, 0.56, 0.71]` (normalized `[-0.4212, 0.5617, 0.7121]`) across `abi_types.blood`, `stroke_scatter.blood`, and `wasm_abi.blood`.
  6. Hardened WebGL2 `RGBA16F` MSAA sample selection in `web/host.js` via `gl.getInternalformatParameter(..., gl.SAMPLES)` with clean fallback to non-MSAA dual-target MRT FBO, and removed the `window.__PAINTED_IGNITION__` debug global.
- Final verification: `blood test` (21/21 passed), `blood check` (ok), `blood lint` (0 errors, 0 warnings), `./scripts/build-wasm.sh` (`web/painted_ignition.wasm`, 135,979 bytes, 0 JS imports), `node --check web/host.js` (ok), and Node.js WASM ABI smoke test (`magic = 0x5049474e`, `totalStrokes = 1143`, `batchCount = 2`, 0 linear-memory growth over 60 frames).
