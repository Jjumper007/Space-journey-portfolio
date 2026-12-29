# Spec: Full Painted Ignition Portfolio Rewrite in Blood WASM with GPU, Quality-Tier, and Worker Boot Optimizations

**Status:** ready-for-agent

## Problem Statement

The Blood WebAssembly rewrite currently renders only the threshold experience (`Entry Corridor`, `Entry Portal`, dual-threshold `Painted Sky Dome`, `Celestial Bodies`, and the five `Paint Style` presets), leaving out the complete portfolio journey beyond the portal: `One Thread`, the `Glider`, the seven `Sanctuaries` (`Origins`, `Tech`, `Python & AI`, `AYA`, `DataHelper`, `ValenHack`, and `Data Science`), the articulated `Companion Robot`, interactive 3D project demonstrations with crisp pass-through typography, the frameless editorial surfaces (`Intro Cover`, `Chapter Rail`, three-act `Sanctuary Pages`), and procedural WebAudio.

At the same time, real-device profiling shows two bottlenecks that must be resolved as the scene scales from ~22K threshold brushstrokes to ~276K full-portfolio brushstrokes:
1. GPU fragment, texture-unit, and memory-bandwidth saturation from redundant neighbor lookups in the canvas composite pass, 4-tap finite-difference `Brush Tip` relief lookups on distant sky brushwork, 64-fetch full-resolution crepuscular light-shaft marches, per-batch VAO attribute re-binding, and unconditional 4x MSAA `RGBA16F` full-DPR rendering on integrated and mobile GPUs—compounded once `252,244` baked `Sanctuary` brushstrokes enter view across the `Sanctuary Fan`.
2. Synchronous main-thread startup blocking (~267 ms on a fast laptop, >1 s on mobile/throttled CPUs) during procedural `Brush Tip` atlas, weave, and `Stroke Cloud` generation, plus the 57 ms GPU upload stall and 116 MB JS heap spike seen in the reference implementation when loading all seven baked `Sanctuaries` on the main thread.

## Solution

Deliver a complete, dependency-free 1:1 functional and visual rewrite of the entire Painted Ignition portfolio powered natively by the Blood WebAssembly engine and a stateless vanilla WebGL2/DOM/WebAudio projector, built directly atop an optimized GPU, adaptive quality-tier, and background Web Worker streaming pipeline:

1. **Lossless GPU pipeline optimizations and scalable `v2` shared-memory ABI** across all devices: pre-baked half-resolution `RG8` `Brush Tip` gradients for 1-tap foreground relief and 0-tap `Painted Sky Dome` relief, pre-baked canvas/paper weave slopes, single-pass 4-tap auxiliary neighbor reuse in the composite pass, 12–16 tap dithered quarter-resolution light shafts (skipped when inactive), dedicated per-slice VAOs with dual `6x2` and `2x1` brushstroke strip meshes, Early-Z friendly opaque sky base coverage, and exact bounding-sphere frustum plus portal-aperture cone culling in Blood.
2. **Automatic HUD-less hardware quality tiers (`High`, `Balanced`, `Low`) and Web Worker boot/streaming**: automatic boot capability detection with one-way sustained rolling-window step-down (and deterministic `?tier=`, `?style=`, `?shot=` URL overrides), off-main-thread WASM initialization (`< 50 ms` main-thread Long Task) with synchronous fallback, and zero-copy progressive Worker streaming of pre-interleaved `124-byte` `Sanctuary` binary slabs straight into GPU VRAM with zero static vertex duplication in WASM linear memory and zero-VRAM-overhead Halton prefix Level of Detail.
3. **Complete Blood-driven universe, interactive 3D demonstrations, editorial surfaces, and procedural soundscape**: unified reversible scroll flight along `One Thread` (plucked continuous filament ribbon + brushstroke sheath), third-person chase `Glider` with dynamic wake trails, harmonic pulse, and `Sanctuary` berthing, smooth 3-act camera choreography with post-portal empty-canvas drag-look, all seven `Sanctuary Palettes` and `Silhouette Cushions`, articulated kinematics and 3D raycast picking for `Origins`, `Tech`, `Python & AI` (`Companion Robot`), `AYA`, `DataHelper`, `ValenHack`, and `Data Science`, crisp `gAux.b = -1.0` pass-through 3D typography quads, stateless vanilla DOM `Intro Cover`, `Chapter Rail`, 3-act `Sanctuary Pages`, and procedural WebAudio.

## User Stories

1. As a visitor on a low-end laptop or mid-to-low-end mobile phone, I want the renderer to automatically select an appropriate quality tier (`High`, `Balanced`, or `Low`) and step down smoothly once if sustained frame times exceed budget, so that I experience steady 55–60 FPS across all seven `Sanctuaries` without any graphics settings HUD.
2. As a visitor on a high-end desktop GPU, I want full 4x MSAA `RGBA16F` rendering, full `2048x1024` `Brush Tip` fidelity, dual-radius bloom, crepuscular light shafts, and 100% `Stroke Cloud` density preserved without visual degradation.
3. As a visitor opening the portfolio on any device, I want procedural `Brush Tip`, weave, and initial `Stroke Cloud` generation to execute in a Web Worker off the main thread (falling back transparently if Workers are unavailable), so that main-thread blocking stays under 50 ms and the `Intro Cover` over the `Entry Corridor` responds immediately.
4. As a visitor arriving at the `Intro Cover`, I want subtle pointer parallax on the title typography and immediate dismissal via scroll, touch swipe, click, or `Enter`, so that transitioning into flight along `One Thread` feels effortless.
5. As a visitor scrolling forward and backward through the universe, I want continuous reversible travel along `One Thread` where the camera tracks the `Glider` in third-person chase view from the `Entry Corridor` through the dilating `Entry Portal` into `Origins` and across the `Sanctuary Fan`, smoothly blending into each `Sanctuary`'s 3-act camera choreography while the `Glider` berths beside it.
6. As a visitor exploring beyond the `Entry Portal`, I want dragging on empty canvas to let me look 360 degrees around the inner `Painted Sky Dome`, `Celestial Bodies`, and `Sanctuary Fan`, gently realigning with the active flight or act view when I resume scrolling.
7. As a visitor sweeping my pointer across `One Thread`, I want the luminous guiding filament to vibrate like a plucked string and propagate a traveling wave crest inside its brushstroke bristle sheath.
8. As a visitor watching the `Glider` fly between `Sanctuaries`, I want dynamic world-space brushstroke wake trails and drifting motes tinted by the local `Sanctuary Palette`, and I want to trigger an expanding harmonic pulse wave that illuminates nearby `Sanctuaries`.
9. As a visitor approaching any `Sanctuary`—or jumping directly to one via the `Chapter Rail` or `[` and `]` shortcuts while assets are still streaming—I want the `Web Worker` to dynamically prioritize that `Sanctuary`'s download, upload at most one `Sanctuary` per frame zero-copy to VRAM, and awaken it organically via an `Underpainting` to wet `Paint Front` wave with zero frame hitches or pop-in.
10. As a visitor gazing from `Origins` across all six downstream `Sanctuaries` in the `Sanctuary Fan`, I want each world separated cleanly from the inner `Painted Sky Dome` by its low-luminance `Silhouette Cushion` and `Sanctuary Palette` without optical Depth-of-Field blur, while frustum culling, `2x1` distant strip meshes, and Halton prefix LOD keep frame rates locked on constrained GPUs.
11. As a visitor inspecting `Origins` and `Tech`, I want `Origins`' eight levitating mineral fragments and orbital ribbons to breathe around the obsidian monolith, and `Tech`'s math/code sculptures plus 105 crisp pass-through syntax code-glyph cards to stream cleanly without impasto distortion or bloom washout.
12. As a visitor inspecting the `Python & AI` `Discipline Sanctuary`, I want the articulated `Companion Robot` to track my gaze, hover gently over the reflecting pool, react to 3D clicks on its body, and perform its hop, double-nod, right-arm wave, and pool ripple choreography when I select Q&A prompts in Act 3 of its `Sanctuary Page`.
13. As a visitor inspecting the `AYA` `Project Sanctuary`, I want to switch across all four audit cases either via 3D click/hover or via Act 2 of its `Sanctuary Page`, watching the Old-Code Arbiter balance beam, suspended pans, six review-tier monoliths, and alarm/equilibrium lighting settle with physical rigid-body kinematics.
14. As a visitor inspecting the `DataHelper` and `ValenHack` `Project Sanctuaries`, I want interactive 3D node-link spatial graphs with wave-sea brushstroke topographies, traveling edge data pulses, crisp `gAux.b = -1.0` billboard node labels and floating study plates, and 3D node/route/mode picking synchronized with Act 2 controls.
15. As a visitor inspecting the `Data Science` `Discipline Sanctuary`, I want its sculpted alpine twin-peak massif, conifers, glacial tarn, cascades, wind ribbons, and golden-hour `Sanctuary Palette` rendered in full painterly relief.
16. As a visitor reading any `Sanctuary Page`, I want frameless three-act editorial typography, sculptural headlines, metrics, and external GitHub links positioned in the choreographed negative-space text zone, with `H` toggling a clean canvas free of all 2D UI.
17. As a visitor toggling audio via the corner button or `M`, I want a procedural WebAudio soundscape—warm atmospheric pad, scroll wind-glide shimmer, `Entry Portal` threshold resonance, pentatonic `Sanctuary` awakening chimes, and interaction cues—driven directly by Blood's state envelopes.
18. As a visitor pressing `P` or `1–5`, I want to switch or cycle live across all five global `Paint Style` presets (`Impasto`, `Swirl`, `Palette Knife`, `Watercolour`, `Gold Leaf`) with smooth exponential interpolation and zero frame drops.
19. As a developer or QA engineer, I want `?tier=high|balanced|low`, `?style=<id>`, and `?shot=<PRESET_ID>` (exposing `data-shot-ready="true"` once the target `Sanctuary` slab is uploaded and rendered) to verify every tier, style, and `Sanctuary` deterministically, while steady-state `ignition_frame` maintains zero heap allocations and zero JS imports.

## Implementation Decisions

### 1. Lossless Shader & WebGL2 Pipeline Optimizations
- Sample the four cardinal neighbors of the auxiliary buffer once per pixel in the canvas composite shader and reuse them for both impasto height-slope lighting and charcoal depth-discontinuity contours.
- Bake linen weave and cold-press paper slope derivatives directly into the procedural canvas-weave texture during initialization so uncovered canvas and `Watercolour` mode require zero neighbor weave fetches per pixel.
- Generate a half-resolution `RG8` `Brush Tip` height-gradient map `(dh/du, dh/dv)` in Blood during initialization for 1-tap foreground normal perturbation, and bypass per-fragment normal perturbation completely on `Painted Sky Dome` strokes (`isDome == true`).
- Replace the 32-step dual-texture full-resolution crepuscular light-shaft march with a 12–16 tap Interleaved Gradient Noise dithered radial march over a single quarter-resolution emissive/bright source texture, skipping the light-shaft FBO bind and draw entirely on the host when `ray_active < 0.005`.
- Pre-create dedicated WebGL2 VAOs per registered draw slice and provide both `6x2` (`24` triangles) foreground and `2x1` (`4` triangles) sky/distant strip index/vertex bindings so the frame loop performs zero `vertexAttribPointer` mutations; keep opaque `Painted Sky Dome` base coverage free of unnecessary fragment `discard` when unclipped to preserve Early-Z and mobile TBDR efficiency.

### 2. Hardware Quality Tiers & Non-Blocking Worker Boot
- Support three HUD-less quality tiers (`High`, `Balanced`, `Low`) selected at boot from WebGL2 capabilities, renderer heuristics, coarse-pointer media queries, and device concurrency/memory, overridable deterministically via `?tier=high|balanced|low`:
  - `High`: `4x` MSAA `RGBA16F` dual MRT, DPR up to `2.0`, `4x` anisotropy, 16-tap light shafts, `2048x1024` `Brush Tip` atlas, 100% strokes.
  - `Balanced`: `2x` (or `0x`) MSAA, compact float/unorm targets (`R11F_G11F_B10F` / `RGBA16F` color + `RGBA8` aux where supported), ~`0.80x` render scale or `1.5` DPR cap, `2x` anisotropy, 12-tap light shafts, `2048x1024` atlas, Halton prefix LOD on distant `Sanctuaries` (`> 110u`) using the `2x1` strip VAO.
  - `Low`: `0x` MSAA single-sample MRT (zero `blitFramebuffer` resolves), `RGBA8` / `R11F_G11F_B10F` color + `RGBA8` aux, DPR cap `1.0–1.25`, `1x` anisotropy (disabled), 12-tap light shafts, compact `1024x512` `Brush Tip` atlas (`512x256` `RG8` gradient map), ~30% `Painted Sky Dome` stroke reduction with compensating `dab_scale`, and stronger distant `Sanctuary` prefix LOD with the `2x1` strip VAO.
- Include a one-way closed-loop sustained rolling-window step-down (ignoring single-frame spikes and backgrounded tabs, and strictly bypassed when `?tier=` is present) that steps down render scale/tier once if sustained frame times exceed budget.
- Run WASM compilation and `ignition_init` inside a zero-dependency Web Worker during boot (with transparent synchronous fallback when Workers are unavailable), transferring populated zero-copy `ArrayBuffer` slices and `@repr(C)` `EngineState` bytes to the main thread so startup main-thread blocking stays `< 50 ms` while steady-state `ignition_frame` executes synchronously on the main thread with a single crossing per frame.

### 3. Scalable `v2` Shared-Memory ABI & Single Global Paint Style
- Keep all shared ABI structs `@repr(C) @derive(Copy)` using 4-byte aligned scalars/arrays, zero JS imports from WASM, and `@budget(max_heap_allocs: 0)` on `ignition_frame`.
- Retain a single global `Paint Style` per frame (`Impasto`, `Swirl`, `Palette Knife`, `Watercolour`, `Gold Leaf`) selected via `P`, `1–5`, or `?style=` and smoothly damped in Blood—without per-batch `Paint Style` overrides—while smoothly blending atmospheric lighting, fog, sky tint, and uncovered canvas ground across all `Sanctuary Palettes`.
- Expand `FramePlan` batch capacity to accommodate all visible sky, threshold, `One Thread`, `Glider`, `Silhouette Cushion`, articulated `Sanctuary` sub-layers, and interactive 3D graph batches; perform exact 6-plane frustum culling and `Entry Portal` iris-cone culling per `BatchSlice` bounding sphere inside Blood before emitting draw commands.
- Pre-allocate a bounded dynamic stroke ring-slice (`512` strokes) and a bounded `PassThroughQuad` instance array (`192` quads) in Blood linear memory so dynamic `Glider` wake trails/motes, traveling graph edge pulses, `Tech` flowing code glyphs, and `DataHelper`/`ValenHack` node labels and study plates animate with zero heap allocations and at most one small `gl.bufferSubData` upload when active.

### 4. Offline Pre-Interleaved Sanctuary Packer & Zero-Copy Worker Streaming
- Provide a reproducible build/pack tool that converts the seven lossless `SCB1` `Sanctuary` assets (`252,244` strokes across `46` layers) into Blood's exact `124-byte` (`31-float`) interleaved layout with `@repr(C)` layer headers, pivot metadata, and a deterministic uniform prefix permutation (Halton/Blue-Noise) on large solid layers.
- Stream the seven packed `.bin` slabs progressively in the Web Worker in `One Thread` tour order (`origins`, `tech`, `python-ai`, `aya`, `datahelper`, `valenhack`, `data-science`), dynamically re-prioritizing the queue whenever the visitor jumps via the `Chapter Rail` or boots with `?shot=`.
- Transfer each completed `.bin` `ArrayBuffer` zero-copy to the main thread, upload at most one `Sanctuary` per frame into a pre-reserved WebGL2 VBO range via `gl.bufferSubData`, and register only compact `BatchSlice` bounds and pivot metadata into Blood (`ignition_register_sanctuary`) so `31 MB` of static vertices are never duplicated inside WASM linear memory; trigger an organic `Underpainting` → `Paint Front` reveal when a `Sanctuary` finishes uploading.

### 5. Three GPU Primitives & Stateless Vanilla Host Projector
- Keep the WebGL2 renderer strictly confined to three lightweight primitives and fixed GLSL ES 3.00 shaders:
  1. Instanced `6x2` and `2x1` curved `Stroke Cloud` strips.
  2. The continuous 900-segment luminous `One Thread` filament ribbon with cursor-pluck string vibration and traveling wave train.
  3. Instanced `gAux.b = -1.0` pass-through 3D quads backed by a crisp Canvas2D typography/diagram atlas rendered once using local `.woff2` *Schibsted Grotesk* and *IBM Plex Mono* fonts.
- Keep 100% of state and simulation inside Blood: `Intro Cover` lifecycle, unified scroll timeline and act resolution (`0..2`), third-person chase `Glider` physics/berthing/harmonic pulse, 3-act camera choreography, post-portal drag-look with scroll realignment, `Origins` fragments, `Tech` sculptures and 105 glyph stream poses, `Python & AI` `Companion Robot` kinematics/gaze/Q&A reactions, `AYA` rigid-body balance/pan/monolith kinematics across 4 cases, `DataHelper` and `ValenHack` 3D graphs/pulses, 3D pointer raycast hover/click hit-testing, clean-canvas flag (`H`), and continuous + one-shot procedural audio parameters (`M`).
- Keep the vanilla JS host completely stateless: each frame it writes `FrameInput` (scroll/pointer/drag/ray/key & UI action codes), calls `ignition_frame` once, executes the `FramePlan` WebGL2 passes, patches changed DOM attributes/classes on `Intro Cover`, `Chapter Rail`, `Sanctuary Page`, and audio toggle, and updates WebAudio gain/filter/chime nodes.

## Testing Decisions

### Testing Seams
1. **Native Blood ABI & Simulation Seam (`blood test`)** — *Primary seam.*
   - Exercises the entire Blood engine as a black box through its exported ABI and public domain modules across all quality tiers, verifying `InitManifest` texture/gradient/weave invariants, deterministic Halton prefix LOD and `Low`-tier sky scaling, frustum and `Entry Portal` cone culling, `One Thread` arc-length parameterization and 3-act timeline monotonicity/reversibility, `Glider` berthing and dynamic trail bounds, `Sanctuary` descriptor registration and `Paint Front` awakening, `Companion Robot` and `AYA` Arbiter kinematics, 3D graph pulse/picking state transitions, audio envelope/chime triggers, `?shot=` preset determinism, and `@budget(max_heap_allocs: 0)` (`std.perf.heap_allocs()` delta `== 0`) across steady-state frames.
2. **Offline Binary Packer Seam**
   - Verifies lossless conversion of all seven `SCB1` `Sanctuary` binaries (`252,244` total strokes, `46` layers) into `124-byte` interleaved slabs, validating magic/version headers, bounding spheres, kinematic pivot metadata, finite attribute bounds, and uniform prefix-permutation spatial coverage at `50%` and `70%` prefix truncations.
3. **End-to-End Browser WebGL2 / Worker / Editorial / Audio Seam**
   - Exercises the served `web/` build in headless/DevTools browser runs across `?tier=high|balanced|low`, all five `Paint Style` presets, and `?shot=` presets across all seven `Sanctuaries`:
     - Zero console or WebGL errors, zero per-frame `vertexAttribPointer` churn, and main-thread startup Long Task `< 50 ms`.
     - Quantitative before/after GPU frame-time verification (`EXT_disjoint_timer_query_webgl2`) and smooth streaming upload without `> 16.6 ms` main-thread stalls.
     - Interactive DOM and 3D verification (`Intro Cover` dismissal, `Chapter Rail` jumps and `[`/`]` shortcuts, 3-act `Sanctuary Pages`, `AYA` case switching, `DataHelper`/`ValenHack` graph mode/route picking, `Companion Robot` Q&A reaction, `H` clean-canvas toggle, `M` WebAudio toggle, and `data-shot-ready="true"` visual checks).

### What Makes a Good Test
- Assert observable outputs at module/ABI boundaries (`FramePlan` matrices, batch counts, culling behavior, uniform bounds, zero heap allocations, rendered pixel/FBO invariants, DOM state attributes, and measured CPU/GPU timings) rather than internal private helpers or shader local variable names.

## Out of Scope

- Off-spline WASD free-flight navigation outside `One Thread` (superseded by ADR-0003).
- Per-`Sanctuary` automatic `Paint Style` overrides per `DrawBatch` (a single global `Paint Style` per frame is used across the scene).
- User-facing graphics quality menus, FPS counters, or debug HUD chrome (violates ADR-0003).
- Adding React, Three.js, npm runtime dependencies, or JS bundlers to `web/` (violates ADR-0004).
- Switching from WebGL2 to WebGPU, or using screen-space painterly filters / optical Depth-of-Field blur (violates ADR-0001 and ADR-0002).

## Further Notes

- Reference baseline assets (`7` `SCB1` binaries, local `.woff2` fonts, editorial copy, graph topologies, and kinematic constants) reside in the sibling reference repository and should be packed/ported deterministically without introducing runtime dependencies on that repository.
