# 02: Reversible First-Person Threshold Flight and Entry Corridor

**What to build:** The visitor travels in first person along the threshold approach (`z: +46` through `0` to `-20.5`) and back using continuous reversible scroll, gliding past the sixteen sculpted painted stone markers and drifting guiding embers of the `Entry Corridor` while threshold aperture metrics evolve reversibly and first-person look adapts smoothly from subtle corridor parallax to wide post-portal look-around (including 360-degree pointer/touch drag-look).

**Blocked by:** 01: End-to-End Painterly Canvas Tracer Bullet

**Status:** resolved

- [x] Continuous vertical scroll (mouse wheel, scrollbar, or touch swipe) drives damped, reversible first-person camera travel between the `Entry Corridor` start (`z = +46`) and post-portal emergence (`z = -20.5`) with zero flight chrome or HUD overlays.
- [x] Blood computes smooth, reversible threshold state metrics from visitor position (crossing progress, `Event Horizon` iris progress, world-space portal aperture radius, `Alignment Beams` openness, and emergence wake) that cleanly open on approach/crossing and close again when scrolling back into the `Entry Corridor`.
- [x] First-person look applies bounded pointer parallax (`±4°`) inside the `Entry Corridor` so the threshold stays framed, then smoothly widens after crossing (`z < -2`) to `±24°` pointer look plus 360-degree click/touch drag-look that gently realigns forward when scrolling resumes (respecting reduced-motion and coarse-pointer guards).
- [x] The `Entry Corridor` renders as pure `Stroke Clouds` generated deterministically in Blood: sixteen flanking faceted marker stones with warm inward portal-bounce pigment (`rXY >= 13.5` clear flight tunnel) plus drifting gilded and ember ribbon/billboard wayfinding strokes.
- [x] Native `blood test` suites verify monotonic scroll-to-Z mapping, full reversibility of threshold aperture metrics when scrolling forward and backward, clear corridor tunnel bounds (`rXY >= 13.5`), and adaptive look / drag-realignment clamping.

## Comments

### 2026-12-29 — Ticket 02 Integrated & Verified

- Integrated `camera.blood`, `camera_tests.blood`, `entry_corridor.blood`, and `entry_corridor_tests.blood` into `painted_ignition` and wired them through `wasm_abi.blood` and `wasm_abi_tests.blood`.
- Embedded `CameraFlightState` (`@repr(C) @derive(Copy)`, zero heap pointers) in `EngineState` (`3280` bytes).
- `ignition_init` packs `EntryCorridorCloud` (16 flanking sculpted volcanic stone markers with `rXY >= 13.5` clear flight tunnel + warm inward portal-bounce pigment + drifting gilded/ember wayfinding strokes) alongside the `z = 0` focal anchor (`2126` total strokes across `4` registered batches).
- `ignition_frame` steps `step_camera_flight`, writes lighting/style/composite uniforms before calling `write_camera_to_frame_plan` (scaling `weave_offset` by `composite_style[4]`), and emits ordered `opaque -> translucent -> additive` draw batches with reversible `Entry Corridor` opacity modulation and culling (`<= 0.005`).
- Final verification:
  - `blood test`: **39/39 passed** (`failed=0, skipped=0, refused=0`), including `@budget(max_heap_allocs: 0)` + `std.perf.heap_allocs()` delta `== 0` directly on `@export ignition_frame` over 90 mixed scroll/pointer/drag frames.
  - `blood check`: **ok**; `blood lint`: **0 errors, 0 warnings**.
  - `./scripts/build-wasm.sh`: `web/painted_ignition.wasm` (**157,784 bytes**, **0 JS imports**).
  - Node.js WASM smoke test verified reversible scroll flight (`z = +46.0 -> 0.0 -> -20.5 -> +46.0`), threshold aperture opening (`0 -> 900 -> 0`), iris (`0 -> 1 -> 0`), peak beam openness (`0.979 -> 0`), navigation phase transitions (`0 -> 1 -> 0`), translucent corridor fade & restoration to `BLEND_OPAQUE`, and 0 bytes linear-memory growth over 521 frames.
