# Spec: GPU Pipeline, Adaptive Quality Tier, and Non-Blocking Boot Optimization

**Status:** ready-for-agent

## Problem Statement

While the Blood WebAssembly `Stroke Cloud` engine already cuts core bundle weight (~5×), startup latency (~2.9×), JS heap (~33×), and main-thread CPU time per frame (~2.5×–11.5×, ~5 µs inside the WASM frame planner) compared to the original React + Three.js implementation, real-device profiling reveals two remaining bottlenecks that degrade frame pacing on low-end integrated GPUs and mobile devices:

1. **GPU fragment, texture-unit, and memory-bandwidth saturation:** Every fragment of the dense `Painted Sky Dome` evaluates four extra finite-difference `Brush Tip` atlas lookups with 8× anisotropic filtering even though sky relief is attenuated to 9%; the radial crepuscular light-shaft pass executes 32 steps × 2 full-resolution `RGBA16F` random-walk texture lookups per quarter-resolution pixel; the final painterly canvas composite samples the four neighboring auxiliary-buffer texels twice at identical offsets; every draw batch mutates a single shared vertex array object per frame; and the pipeline unconditionally allocates 4× MSAA dual `RGBA16F` MRT renderbuffers plus full-resolution resolves at up to `2×` device pixel ratio regardless of hardware tier. On a discrete laptop GPU this shows up as elevated GPU tail latency (`p95` 8–10 ms vs `p50` 1.1–2.5 ms) and drops to ~57 FPS under 4× CPU throttling during `Paint Style` switching; on low-end integrated GPUs and budget mobile GPUs it projects to 14–30 FPS in the post-portal `Painted Sky Dome`.
2. **Synchronous main-thread initialization stall:** Procedural generation of the `Brush Tip` atlas, linen canvas-weave texture, and initial `Stroke Cloud` runs synchronously on the main thread during startup (~267 ms on a fast laptop, ~1,000 ms under 4× CPU throttling, and ~1.2–1.8 s on a budget mobile CPU), causing a single long task that delays first responsiveness and risks visible jank before the first frame appears.

## Solution

Reduce GPU fragment, texture-fetch, and memory-bandwidth cost across two complementary layers—while preserving the world-space 3D `Stroke Cloud` medium, painterly figure-ground separation, and HUD-less experience—and remove the synchronous startup stall:

1. **Lossless GPU pipeline optimizations (active on all devices):** Eliminate redundant auxiliary-buffer lookups in the canvas composite pass, replace per-fragment 4-tap finite-difference relief lookups on the `Painted Sky Dome` and foreground brushwork with pre-baked gradient data or zero-extra-tap paths, lower crepuscular light-shaft cost via a dithered 12–16 tap single-texture quarter-resolution march, pre-create one VAO per registered draw batch slice, and avoid fragment `discard` on the opaque base layer of the `Painted Sky Dome` to restore hardware Early-Z and tile-based GPU efficiency.
2. **Automatic hardware-aware quality tiers (High / Balanced / Low-Mobile):** Automatically select appropriate MSAA sample count (`4×` vs `0×`/`2×`), render-target precision (`RGBA16F` vs compact `R11F_G11F_B10F`/`RGBA8`), effective DPR / internal render scale, anisotropic filtering level, and optional `Painted Sky Dome` stroke density scaling so low-end PCs and mid-to-low-end mobile phones sustain 60 FPS with thermal headroom and spare GPU budget for future `Sanctuary` worlds—while high-end desktops retain full visual fidelity.
3. **Non-blocking startup initialization:** Move procedural `Brush Tip` atlas, canvas-weave, and `Stroke Cloud` generation off the main UI thread into a dedicated Web Worker (with seamless synchronous fallback when Workers or transferables are unavailable), and allow reduced atlas resolution on the Low-Mobile tier so first interaction and first painted frame remain responsive even on budget mobile CPUs.

## User Stories

1. As a visitor on a low-end laptop with an integrated GPU, I want the `Entry Corridor`, `Entry Portal`, and post-portal `Painted Sky Dome` to render smoothly at 60 FPS across all five `Paint Style` presets, so that exploring the portfolio feels fluid rather than sluggish.
2. As a visitor on a mid-to-low-end mobile phone, I want the renderer to automatically adapt resolution scaling, MSAA, and render-target bandwidth to my device, so that I get steady 60 FPS without rapid thermal throttling or battery drain.
3. As a visitor on a high-end desktop or laptop GPU, I want the renderer to preserve full 4× MSAA, full-resolution `Brush Tip` fidelity, crisp impasto relief, dual-radius bloom, and crepuscular light shafts, so that optimization never degrades visual quality on capable hardware.
4. As a visitor on any device, I want zero redundant texture fetches in the painterly canvas composite pass, so that impasto relief, crevice AO, and charcoal depth contours look identical while consuming less GPU bandwidth.
5. As a visitor looking through the `Entry Portal` into the inner `Painted Sky Dome`, I want the sky canopy to maintain its individual directional brushstrokes and painterly figure-ground separation without wasting 4 extra relief texture lookups per sky fragment, so that crossing the threshold stays locked at high frame rates.
6. As a visitor watching crepuscular light shafts radiate from the `Entry Portal` core or inner celestial sun, I want smooth, banding-free rays rendered at a fraction of the current texture-fetch cost, so that the atmospheric effect never stalls bandwidth-constrained GPUs.
7. As a visitor cycling rapidly through all five `Paint Style` presets (`Impasto`, `Swirl`, `Palette Knife`, `Watercolour`, `Gold Leaf`), I want zero frame drops or GPU spikes during live transitions, even when `uDabScale` increases stroke footprint.
8. As a visitor scrolling reversibly forward and backward through the `Entry Corridor` and across the `Event Horizon` iris, I want stable frame pacing with low `p95`/`p99` GPU latency and zero VAO re-mutation overhead, so that camera motion feels silky on 60 Hz and 120 Hz displays alike.
9. As a visitor opening the site on a slow CPU or mobile device, I want startup initialization of the `Brush Tip` atlas, canvas weave, and `Stroke Cloud` to run off the main thread in a Web Worker, so that the browser tab stays responsive with no multi-hundred-millisecond main-thread freeze.
10. As a visitor on a browser environment where Web Workers are unavailable or blocked, I want initialization to fall back transparently to the synchronous main-thread path, so that the experience still boots reliably everywhere.
11. As a visitor on a mobile device with a coarse pointer or constrained GPU, I want a compact `Brush Tip` atlas option and reduced sky-dome overdraw tier, so that both startup time and VRAM footprint shrink substantially while keeping the painterly aesthetic intact.
12. As a visitor experiencing the HUD-less portfolio, I want quality tier selection to happen automatically without adding settings menus, FPS counters, or visual chrome to the viewport, so that the frameless artistic presentation remains untouched.
13. As a developer or QA engineer benchmarking performance, I want a non-intrusive URL query parameter (such as `?tier=high|balanced|low`) to force any quality tier deterministically, so that I can test, screenshot, and profile every tier on a single machine.
14. As a developer preparing to port full `Sanctuary` worlds into the Blood WASM engine, I want the `Entry Portal` and `Painted Sky Dome` GPU footprint to leave at least 9–10 ms of GPU headroom per 16.6 ms frame on low-end PC and mobile hardware, so that future `Sanctuary` geometry can render at 50–60 FPS.
15. As a developer maintaining the Blood engine, I want steady-state per-frame planning to keep its strict zero-heap-allocation guarantee and single WASM crossing per frame, so that CPU overhead remains negligible across all hardware tiers.
16. As a visitor using the `Watercolour` `Paint Style`, I want cold-press paper tooth and wash granulation to stay visually faithful without triggering redundant canvas-weave neighbor fetches per pixel, so that `Watercolour` no longer represents the worst-case GPU drop.
17. As a visitor with a high-DPR mobile screen (2×–3×), I want the internal framebuffer DPR capped appropriately for the active quality tier while CSS canvas sizing stays full-bleed, so that the viewport fills the screen cleanly without paying for invisible sub-pixel fillrate.
18. As a developer verifying visual correctness, I want crisp pass-through typography flagging in the auxiliary buffer, reversible `Event Horizon` iris dilation, `Alignment Beams` retraction, and `Paint Front` wet-edge sheen to remain completely intact under every quality tier and shader optimization.

## Implementation Decisions

### 1. Lossless Shader & WebGL2 Pipeline Optimizations (All Tiers)

- **Canvas Composite Pass — Reuse Auxiliary & Pre-Baked Weave Gradients:**
  - The canvas composite shader must sample the four cardinal neighbors of the auxiliary buffer (`±1.25 texels`) once per pixel into four `vec4` temporaries and reuse those exact samples for both impasto height-slope relief (`r` channel) and charcoal silhouette depth contours (`g`/`b`/`a` channels), eliminating 4 full-resolution `RGBA16F` fetches per pixel with identical output.
  - The procedural linen canvas-weave texture generator in the Blood brush-atlas module currently leaves channels `G` and `A` unused by the composite shader (only `R` linen height and `B` cold-press paper tooth are sampled). Repurpose or pack pre-computed linen weave derivatives—or bake weave/paper slope data into unused texture channels during initialization—so the composite pass no longer performs 4–8 extra neighbor weave fetches per pixel on uncovered canvas or in `Watercolour` mode.

- **Stroke Cloud Fragment Shader — Eliminate Sky-Dome 4-Tap Relief & Reduce Anisotropy:**
  - Bypass the 4-tap finite-difference normal perturbation loop completely when the stroke belongs to the `Painted Sky Dome` (`isDome == true`), where relief is already attenuated to 9% and visually negligible against the distant canopy. This drops sky-dome fragment lookups from 5 `uBrush` fetches to 1.
  - For foreground strokes (`Entry Portal` `Anchor Monolith` pillars, `Event Horizon`, `Entry Corridor`, and future `Sanctuary` worlds), replace the 4 runtime finite-difference `uBrush` fetches with either a pre-baked compact two-channel height-gradient texture generated alongside the `Brush Tip` atlas during `ignition_init` (e.g., half-resolution `RG8` storing `(dh/du, dh/dv)`), or analytic/screen-space gradients gated by tier—reducing foreground `uBrush` lookups from 5–6 down to 1–2 while preserving impasto specular highlights and micro-relief.
  - Cap `EXT_texture_filter_anisotropic` on the `Brush Tip` atlas by quality tier: `4×` on High, `2×` on Balanced, and `1×` (disabled) on Low-Mobile, eliminating excessive TMU cycles on oblique sky strokes.

- **Crepuscular Light Shafts — Quarter-Resolution Single-Texture Dithered March:**
  - Replace the 32-step dual-texture full-resolution march (`tColor` + `tAux` = 64 `RGBA16F` lookups per quarter-res pixel) with a **12–16 tap radial march** sampling a single already-downsampled quarter-resolution luminance/emissive source texture (such as the Pass 1 bloom-extract target, optionally carrying sky openness in its alpha channel) combined with an interleaved gradient noise per-pixel start-offset dither to prevent stepping bands. This reduces light-shaft texture bandwidth by ~4×–6× while preserving smooth crepuscular rays.
  - Skip executing the light-shaft pass entirely on frames where `ray_active < 0.005` (already gated in the shader, should also skip the FBO bind and fullscreen draw on the host).

- **Early-Z & Tile-Based GPU (TBDR) Friendly Sky Base + Per-Batch VAOs:**
  - Pre-create one dedicated WebGL2 Vertex Array Object (VAO) per registered `DrawBatch` slice (up to 14–24 lightweight VAOs) during host initialization after uploading the static instanced stroke VBO, rather than re-issuing eight `vertexAttribPointer` calls per batch on a single shared VAO every frame.
  - On the opaque base under-weave layer of the `Painted Sky Dome`, ensure alpha coverage does not trigger unnecessary `discard` + `SAMPLE_ALPHA_TO_COVERAGE` stalls on opaque gap-sealing background strokes when not portal-clipped, improving Early-Z and mobile TBDR tile efficiency.
  - Consider a lower-subdivision strip mesh option (e.g., `2×1` or `4×1` segments instead of `6×2`) for distant `Painted Sky Dome` strokes if vertex throughput becomes measurable on low-end GPUs, keeping `6×2` curved strips for foreground sculptural geometry.

### 2. Automatic Hardware-Aware Quality Tiers

- **Three Canonical Tiers (`High`, `Balanced`, `Low`):**
  - **High** (desktop / discrete GPUs, capable Apple Silicon / flagship GPUs):
    - `4×` MSAA dual-attachment MRT (`RGBA16F`), full DPR up to `min(devicePixelRatio, 2.0)` (capped at sensible max pixel count if desired), `4×` anisotropy, 16-tap dithered light shafts, full `Brush Tip` atlas (`2048×1024`), 100% `Painted Sky Dome` stroke budget.
  - **Balanced** (integrated desktop GPUs such as Intel UHD / AMD Vega, mid-high mobile GPUs):
    - `2×` MSAA (or `0×` single-sample MRT when bandwidth-limited), compact float/unorm targets (`R11F_G11F_B10F` or `RGBA16F` color + `RGBA8` aux where color-buffer-float/half-float allows), render scale `~0.80×` (or DPR cap `1.5`), `2×` anisotropy, 12-tap dithered light shafts, full atlas, 100% strokes.
  - **Low** (budget mobile GPUs such as Adreno 610/619 or Mali-G57, older low-end iGPUs, or `coarse` pointer + low concurrency/memory):
    - `0×` MSAA (single-sample MRT, zero `blitFramebuffer` resolves; soft brush edges come directly from the atlas alpha), `RGBA8` (or `R11F_G11F_B10F` color + `RGBA8` aux — 2× lower memory bandwidth), DPR cap `1.0–1.25` (or ~720p internal scale on low-end desktop), `1×` anisotropy (off), 12-tap light shafts (or optional toggle), compact `Brush Tip` atlas (`1024×512` = 4× faster init & 4× less atlas VRAM), and optional ~30% sky-dome stroke density reduction with compensating `uDabScale` width boost so coverage stays seamless with less overdraw.

- **Detection & Deterministic Override (No UI Chrome):**
  - The thin WebGL2 host detects the initial quality tier at boot using a deterministic heuristic combining `WEBGL_debug_renderer_info` (identifying known low-end iGPUs / mobile GPUs), `(pointer: coarse)`, `navigator.hardwareConcurrency`, `navigator.deviceMemory`, and WebGL2 extension capabilities (`EXT_color_buffer_float`, `MAX_SAMPLES`).
  - Support an explicit URL query override (`?tier=high`, `?tier=balanced`, `?tier=low`) for deterministic QA, visual regression screenshots, and automated benchmarking, while keeping the viewport completely HUD-less per ADR 0003.
  - Optional closed-loop adaptive downgrade: if sustained frame times exceed a budget threshold over a multi-second rolling window (without reacting to single-frame spikes), the host may step down render scale or MSAA cleanly once, never oscillating rapidly.

### 3. Shared Linear-Memory ABI Evolution

- Preserve strict `@repr(C)` 4-byte alignment, zero JS imports from WASM, and zero heap allocations in `ignition_frame` (`@budget(max_heap_allocs: 0)`).
- Pass the active quality tier / capability flags into the Blood engine via existing reserved fields in `FrameInput` (e.g., `reserved0` repurposed as `quality_tier: u32`) and initialization options (or an init config struct / compact atlas parameter) without inflating per-frame crossing overhead.
- If a pre-baked `RG8` brush-gradient texture or compact `1024×512` atlas dimensions are produced by `ignition_init`, expose their pointer, width, height, and byte length cleanly in `InitManifest` (bumping `ABI_VERSION` if struct size changes, or using reserved fields if layout stays fixed) so host GPU uploads remain 100% zero-copy from WASM linear memory.
- When the `Low` tier requests reduced `Painted Sky Dome` stroke count, Blood's sky-dome generator scales stroke counts deterministically during `ignition_init` (widening surviving strokes slightly to preserve gap-free coverage) so the GPU never processes culled/wasted instances.

### 4. Non-Blocking Web Worker Initialization

- Offload WASM instantiation and `ignition_init` execution to a lightweight, zero-dependency vanilla Web Worker during boot:
  - Worker fetches/compiles the Blood WASM module, allocates the linear-memory buffers, runs `ignition_init` off the main thread, and transfers the populated `ArrayBuffer` slices (atlas, optional brush-gradient map, weave, strip geometry, stroke slab, manifest, and initialized `EngineState` bytes) to the main thread via zero-copy `postMessage(..., transferList)`—or instantiates the WASM runtime cleanly on the main thread with the transferred initialized state and buffers so steady-state `ignition_frame` stays synchronous on the main thread with a single zero-copy crossing per frame.
  - Keep a clean synchronous fallback path when `Worker` is unavailable so environments without Worker support boot identically.
  - Because `EngineState` is already a flat `@repr(C) @derive(Copy)` value struct (~548 bytes) with zero heap pointers, copying those bytes from the Worker's `ignition_init` into the main thread's WASM instance requires zero serialization logic and guarantees exact state continuity.

## Testing Decisions

### Proposed Testing Seams

Following the principle of minimal, highest-level seams using existing boundaries:

1. **Native Blood ABI Seam (`ignition_init` + `ignition_frame` via `blood test`)** — *Existing primary seam.*
   - Tests the entire Blood engine as a black box across quality tiers (`High`, `Balanced`, `Low`), verifying `InitManifest` invariants (including compact atlas dimensions and gradient-map or weave-slope channel bounds), deterministic `Painted Sky Dome` stroke count scaling and coverage guarantees under `Low` tier, `FramePlan` uniform validity, and `@budget(max_heap_allocs: 0)` + `std.perf.heap_allocs()` delta `== 0` across steady-state frames.
   - Prior art: existing native ABI tests in `wasm_abi_tests.blood`, `brush_atlas_tests.blood`, `sky_dome_tests.blood`, and `paint_style_tests.blood`.

2. **Browser / WebGL2 End-to-End Performance & Visual Seam (headless/DevTools Chrome against served `web/` build with `?tier=high|balanced|low`)** — *Existing host seam.*
   - Tests the real compiled WASM + Worker bootstrap + WebGL2 shaders + MRT render targets end-to-end as a black box:
     - Zero WebGL/console errors across all 3 tiers (`?tier=high`, `?tier=balanced`, `?tier=low`) and across all 5 `Paint Style` presets (`1–5` / `P`).
     - Startup Long Task duration on main thread (`< 50 ms` once Worker offload is active) and Time-to-First-Painted-Frame.
     - Per-frame WebGL2 telemetry (draw calls, VAO re-binds, FBO binds, zero `vertexAttribPointer` churn inside the frame loop, and `EXT_disjoint_timer_query_webgl2` GPU `p50`/`p95` frame times across Corridor Idle, Threshold Crossing, Post-Portal Idle, and Style Cycling).
     - Visual regression comparison (before vs after optimization on `High`, plus acceptable fidelity check on `Balanced` and `Low`) ensuring painterly figure-ground separation, `Event Horizon` iris dilation, crepuscular rays, impasto relief, and `Watercolour` paper tooth remain intact.

### What Makes a Good Test Here

- Assert **external observable behavior and measurable budgets** (manifest dimensions/validity, zero steady-state heap allocations, zero WebGL errors, measurable GPU frame-time reduction, main-thread startup blocking `< 50 ms`, visual parity of rendered frames), never internal shader variable names or private helper functions.
- Benchmark comparisons must hold viewport resolution, DPR, and camera state constant (e.g., emulated `1920×1080×1` and simulated mobile `390×844` + 4× CPU throttling) so before/after gains are verified quantitatively.

## Out of Scope

- Porting the 7 baked `Sanctuary` worlds, `One Thread`, `Glider`, `Companion Robot`, or `Sanctuary Page` UI from the original repository (this spec strictly optimizes the shared renderer, `Entry Corridor`, `Entry Portal`, `Painted Sky Dome`, and `Paint Style` pipeline so future `Sanctuary` porting inherits the GPU headroom).
- Adding user-facing graphics settings menus, FPS counters, or debug HUDs to the portfolio viewport (violates ADR 0003).
- Switching away from WebGL2 to WebGPU (WebGL2 remains the universal target for maximum browser/mobile compatibility).
- Adding npm/bundler build dependencies or external JS libraries to the thin host (violates ADR 0004).
- Replacing the world-space 3D `Stroke Cloud` with 2D post-process painterly filters or Depth-of-Field blur (violates ADR 0001 and ADR 0002).

## Further Notes

### Measured Baseline (Reference for Before/After Verification)

Recorded on **Chrome 157 (Linux x86_64), NVIDIA GeForce RTX 5070 Laptop GPU, `1920×1080` DPR 1.0, 120 Hz window**:

- **Cold Startup (median of 3 runs):** DOMContentLoaded `32.5 ms`, `ignition_init` `267.0 ms`, Time-to-First-Frame `351.3 ms`, Boot Long Task `1 × 322 ms` (rises to `1,000 ms` `ignition_init` under 4× CPU throttling).
- **Runtime (1× CPU):**
  - Corridor Idle (7,959 strokes, 17 draws): CPU `0.16 ms`, GPU `p50 1.10 ms` / `avg 2.11 ms` / `p95 8.33 ms`.
  - Threshold Crossing (22,218 strokes, 21 draws): CPU `0.16 ms`, GPU `p50 2.34 ms` / `avg 3.73 ms` / `p95 9.04 ms`.
  - Post-Portal Idle (18,540 strokes, 16 draws): CPU `0.35 ms`, GPU `p50 2.54 ms` / `avg 4.59 ms` / `p95 9.42 ms`.
  - Style Cycling (`1..5`): CPU `0.32 ms`, GPU `p50 4.03 ms` / `avg 5.27 ms` / `p95 10.29 ms` (drops to `57.4 FPS` under 4× CPU throttling despite `0.35 ms` CPU).
- **Pure WASM `ignition_frame` microbenchmark:** `4.47–5.34 µs/frame` over 10,000 iterations, `0` bytes linear-memory growth (`17.19 MB` fixed slab).

### Target Post-Optimization Budgets

- **High Tier (RTX 5070, `1920×1080×1`):** GPU `p50 ≤ 0.65 ms` (Corridor) / `≤ 1.35 ms` (Post-Portal) / `≤ 2.2 ms` (worst-case style); GPU `p95` tail tightened dramatically with zero per-frame VAO mutations; main-thread boot Long Task `< 50 ms`.
- **Projected Low-End PC (Intel UHD 620 / Vega 3, `Balanced`/`Low`):** Steady `60 FPS` across Corridor, Threshold Crossing, Post-Portal, and all 5 `Paint Style` presets (~6.5–10 ms GPU/frame at 720p–768p internal scale).
- **Projected Mid-Low Mobile (Snapdragon 680/695 / Helio G99, `Low` tier at DPR `1.0–1.25`):** Steady `55–60 FPS` sustained across all scenes (~4–10 ms GPU/frame) with ~9–10 ms headroom remaining on Corridor/Post-Portal for future `Sanctuary` worlds.
