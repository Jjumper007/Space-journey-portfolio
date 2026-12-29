# 10: Procedural WebAudio Soundscape, Shot Presets, and Full-Portfolio Verification

**What to build:** Visitors can toggle the corner audio control or press `M` to hear the complete procedural WebAudio soundscape synthesized from Blood's continuous state envelopes and one-shot event flags, while developers and automated checks can load any deterministic `?shot=<PRESET_ID>` across the `Entry Portal` and all seven `Sanctuaries` (`data-shot-ready="true"`) to verify visual fidelity, 60 FPS GPU budgets across `High` / `Balanced` / `Low` tiers, `< 50 ms` main-thread boot blocking, and zero steady-state allocations across the complete rewritten portfolio.

**Blocked by:** 07: AYA Old-Code Arbiter Rigid-Body Kinematics and Four-Case Audit Interactions, 08: DataHelper and ValenHack 3D Spatial Graphs, Traveling Pulses, and Pass-Through Study Plates, 09: Stateless Vanilla Editorial Surfaces — Intro Cover, Chapter Rail, and Three-Act Sanctuary Pages

**Status:** done

- [x] Blood computes continuous audio synthesis envelopes (warm atmospheric pad gain/filter, `Glider` wind-silk scroll shimmer, and `Entry Portal` threshold resonance) plus one-shot trigger bitflags (first-time `Sanctuary` awakening pentatonic chimes, harmonic pulse ripple, and `Companion Robot` / UI interaction cues) inside `FramePlan` with zero heap allocations, and the thin vanilla host projects them onto a gesture-unlocked WebAudio graph toggled via the corner audio button or `M` (working both normally and in `H` *Clean Canvas* mode).
- [x] Passing `?shot=<PRESET_ID>` in the URL injects the deterministic preset ID into Blood, locking scroll, hiding editorial chrome, overriding camera/act/pulse/case state deterministically across all supported `Entry Portal` and `Sanctuary` shot presets, prioritizing the target `Sanctuary` binary in the `Web Worker`, and setting `data-shot-ready="true"` on the `<canvas>` element only after the required `Sanctuary` slab is uploaded and rendered.
- [x] Full end-to-end verification passes across native `blood test` (`blood check`, `blood test`, `blood lint`, `@budget(max_heap_allocs: 0)` across full-universe frames) and browser WebGL2 runs across `?tier=high`, `?tier=balanced`, and `?tier=low`, all five `Paint Style` presets, and representative `?shot=` views of all seven `Sanctuaries`, confirming zero WebGL/console errors, `< 50 ms` main-thread startup Long Task, hitch-free progressive `Sanctuary` streaming, and target GPU frame-time budgets.

## Comments

### Wave 6A Final Full-Portfolio E2E Verification & Hardware GPU Benchmark (`wt/w6-verify`)

- **Full-Portfolio Zero-Allocation Native Suite (`full_portfolio_e2e_tests.blood`)**:
  - Exercises the entire integrated Blood engine with all 7 Sanctuaries registered (`0x7F`), `Intro Cover` dismissal with sound, full tour from `Entry Corridor` across `Entry Portal` through `Origins`, `Tech` (105 glyphs), `Python & AI` (`Companion Robot` 3D raycast click + Q&A reaction + `AUDIO_FLAG_ROBOT_CHIME`), `AYA` (all 4 cases + 3D pan click), `ValenHack` (20-node graph + 23 `PassThroughQuad`s + 4 routes + 3D node click), `DataHelper` (20-node KG+SQL graph + 23 `PassThroughQuad`s + 4 modes + 3D node click), and `Data Science` (alpenglow thermal light), all 5 global `Paint Styles`, all 3 quality tiers (`High`/`Balanced`/`Low` Halton prefix LOD + ray step counts), all 13 `?shot=` presets (`S01..S05`, `ORIGINS`, `TECH`, `PYTHON_AI`, `AYA`, `AYA_EQUILIBRIUM`, `DATAHELPER`, `VALENHACK`, `DATA_SCIENCE`), and procedural audio envelopes/one-shot bitflags over `> 300` consecutive frames with `@budget(max_heap_allocs: 0)` and `std.perf.heap_allocs()` delta `== 0`.
  - Native checks: `blood check` OK, `blood test` `111/111` passed (`0` failed), `blood lint` clean (`0` new warnings), `node scripts/test-pack-sanctuaries.mjs` PASS (`7` PISB1 binaries, `252,244` strokes, `53` layers, `12` LOD layers), `./scripts/build-wasm.sh` -> `web/painted_ignition.wasm` (`553,696` bytes, `0` JS imports, `23` exports).
- **Visual Inspection & Polish Fixes**:
  - Visually inspected all 13 deterministic `?shot=` captures (`1920x1080x1`, `?tier=high`) and fixed three issues discovered during full-portfolio inspection:
    1. Added smooth near-camera lens fade on `One Thread` luminous ribbon (`ONE_THREAD_RIBBON_FRAGMENT`) and long `facing == 0` sheath strokes (`STROKE_CLOUD_VERTEX` in `web/host.js`) so `One Thread` never slashes across the camera lens while docked at `Tech`, `ValenHack`/`S04`, `DataHelper`, or `Data Science` (while remaining 100% luminous in `S05` panoramic vista and travel flight).
    2. Added `.audio-toggle[hidden] { display: none; }` in `web/editorial.css` so `?shot=` hides all 2D chrome including the corner audio button (while keeping it visible in interactive `H` *Clean Canvas* mode).
    3. Added macrotask yields between post-Worker GPU setup steps (`web/host.js`) and font-ready `PassThroughQuad` atlas re-rasterization (`web/pass_through_atlas.js`), bringing main-thread Worker boot Long Tasks down to `0` (`< 50 ms`).
- **Browser WebGL2 Verification (`Google Chrome 157`, `ANGLE Vulkan 1.4.357`, `NVIDIA GeForce RTX 5070 Laptop GPU`, `1920x1080x1`)**:
  - **All 13 `?shot=` Presets**: `13/13` reached `data-shot-ready="true"` with target Sanctuary prioritized first in `data-sanctuary-order`, exact `PassThroughQuad` counts (`105` on `TECH`/`S01`, `23` on `DATAHELPER`/`VALENHACK`/`S04`), `0` console/page errors, `0` WebGL errors (`gl.getError() === 0`), and `0` steady-state `gl.vertexAttribPointer` calls.
  - **3 Tiers × 5 Paint Styles Matrix**: `15/15` passed with `0` console/page/WebGL errors, `0` steady-state `gl.vertexAttribPointer` calls, MSAA `4x` (`High`) / `2x` (`Balanced`) / `0x` (`Low`), and `0` `blitFramebuffer` resolves on all `Low` runs.
  - **Worker Boot & Progressive Streaming**: `bootMode === "worker"`, `0` main-thread Long Tasks (`maxLongTaskMs: 0`, strictly `< 50 ms`), `7/7` Sanctuaries streamed at `<= 1` upload/frame with `maxUploadCpuMs: 1.70 ms` (`< 16.6 ms`).
  - **Interactive User Journey**: Intro Cover `"Enter with sound"` click unlocked WebAudio (`audioEnabled: "1"`, `audioState: "running"`), Chapter Rail jumps & `[`/`]` stepping worked across Sanctuaries, Act 2 case/mode tab selection confirmed (`AYA` Case 4 & `DataHelper` Mode 2), live 3D raycast picking hit & clicked `DataHelper` node `104`, `H` *Clean Canvas* hid/restored chrome, and `M` toggled audio cleanly (`1 -> 0 -> 1`) while inside *Clean Canvas* (`0` errors, `0` steady-state `vertexAttribPointer` calls).
- **Hardware GPU Frame-Time Benchmarks (`EXT_disjoint_timer_query_webgl2`, un-throttled `1920x1080x1`, ~95–115 resolved queries per cell, `0` disjoints, `0` WebGL errors, `0` steady-state `vertexAttribPointer`)**:

| View | High (`4x` MSAA) `p50` / `p95` | Balanced (`2x` MSAA) `p50` / `p95` | Low (`0x` MSAA, 0 blits) `p50` / `p95` |
|---|---|---|---|
| **Corridor (`S02`)** | `1.439 ms` / `1.845 ms` | `0.947 ms` / `1.293 ms` | `1.009 ms` / `1.331 ms` |
| **Origins Fan Vista (`S05`, all 7 Sanctuaries)** | `6.647 ms` / `7.959 ms` | `2.967 ms` / `3.550 ms` | `2.507 ms` / `2.992 ms` |
| **Tech (`105` glyphs)** | `4.847 ms` / `6.642 ms` | `2.718 ms` / `3.162 ms` | `2.567 ms` / `3.020 ms` |
| **Python & AI (`Companion Robot`)** | `4.059 ms` / `6.098 ms` | `2.602 ms` / `3.053 ms` | `2.570 ms` / `3.055 ms` |
| **AYA (`Old-Code Arbiter`)** | `5.404 ms` / `6.465 ms` | `2.551 ms` / `3.096 ms` | `2.451 ms` / `3.068 ms` |
| **ValenHack (`20` nodes + `23` quads)** | `4.819 ms` / `5.696 ms` | `2.675 ms` / `3.159 ms` | `2.463 ms` / `3.175 ms` |
| **DataHelper (`20` nodes + `23` quads)** | `4.795 ms` / `6.752 ms` | `2.790 ms` / `3.482 ms` | `2.552 ms` / `3.038 ms` |
