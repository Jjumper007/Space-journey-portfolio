# 05: Five Paint Styles, Dual-Radius Bloom, and Crepuscular Light Shafts

**What to build:** The visitor can switch or cycle live across all five `Paint Style` presets using `P` and keys `1–5` while dual-radius separable Gaussian bloom (`1/4` and `1/12` resolution) and 32-tap radial crepuscular light shafts radiate from the fiery `Entry Portal` core on approach and from the inner celestial sun direction after crossing, completing the full six-pass painterly MRT canvas pipeline.

**Blocked by:** 03: Entry Portal Architecture — Anchor Monoliths, Event Horizon, Plasma, and Alignment Beams, 04: Dual-Threshold Painted Sky Dome and Celestial Bodies

**Status:** resolved

- [x] Pressing `P` cycles forward and pressing `1–5` selects each of the five `Paint Style` presets (`Oil Impasto`, `Watercolour`, `Heavy Knife`, `Gilt Nocturne`, `Charcoal Sketch` / canonical style presets), smoothly interpolating per-stroke and composite parameters (impasto relief, brush edge/bristle contrast, gloss, crevice AO, contour ink, canvas weave, cold-press warm paper tooth in Watercolour mode, saturation, and exposure).
- [x] The WebGL2 compositor executes the complete multi-pass post-MRT pipeline driven by Blood's `FramePlan`: emissive/bright bloom extraction, separable 9-tap Gaussian blur at `1/4` and `1/12` resolution, and 32-tap radial crepuscular light shafts before the final impasto/canvas composite with color-preserving `tanh` highlight shoulder.
- [x] Blood projects the active light-shaft screen origin and intensity envelope per frame—anchoring shafts to the `Entry Portal` core (`[0, 0, 0]`) while approaching from `z > 2.0` and smoothly transitioning to the inner sun direction once inside (`z <= 2.0`), attenuating cleanly when off-screen.
- [x] Opaque 3D brushwork remains 100% free of screen-space white-noise grain or canvas-weave normal distortion (linen weave confined strictly to uncovered background canvas `1 - cov`; cold-press paper tooth confined strictly to Watercolour style).
- [x] Native `blood test` suites verify all five `Paint Style` preset invariants and interpolation bounds, keyboard action transitions (`P` and `1–5`), light-shaft screen projection and off-screen attenuation, and `@budget(max_heap_allocs: 0)` across full-scene frame updates.

## Comments

### 2026-12-29 — Ticket 05 Integrated & Verified

- Integrated `paint_style.blood` and `paint_style_tests.blood` into `painted_ignition` and wired `PaintStyleRuntime` into `@repr(C) @derive(Copy)` `EngineState` (`548` bytes, zero heap pointers) in `wasm_abi.blood`.
- `ignition_frame` steps `step_paint_style(mut engine.paint_style, input.key_action, dt_sec, reduced_motion)` for live `P` (`KEY_ACTION_NEXT_STYLE`) and `1–5` (`KEY_ACTION_STYLE_1..5`) switching across all five canonical `Paint Style` presets (`Impasto`, `Swirl`, `Palette Knife`, `Watercolour`, `Gold Leaf`), projects crepuscular light shafts (`compute_light_shaft_projection` anchoring to `[0, 0, 0]` on `z > 2.0` and transitioning smoothly to the inner `-Z` Origins sun `normalize(-0.48, 0.62, -0.62)` with `#ffae62` ray color on `z <= 2.0`), enables dual-radius bloom (`1/4` + `1/12` res) and 32-tap radial crepuscular light shafts via `write_paint_style_and_post_fx_to_plan(..., true, true, mut plan)` before `write_camera_to_frame_plan` (keeping `weave_offset` scaled by live `weave_scale`), and blends uncovered `uCanvas` with threshold `canvasGround` using `0.55 * (1.0 - warm_paper * 0.72)` so Watercolour preserves warm cold-press paper.
- Final verification:
  - `blood test`: **62/62 passed** (`failed=0, skipped=0, refused=0`), including `@budget(max_heap_allocs: 0)` + `std.perf.heap_allocs()` delta `== 0` directly calling `@export ignition_frame` across 90 mixed style-switching, scroll, pointer, drag-look, bloom, and light-shaft frames.
  - `blood check`: **ok**; `blood lint`: **0 errors, 0 warnings**.
  - `./scripts/build-wasm.sh`: `web/painted_ignition.wasm` (**218,594 bytes**, **0 JS imports**).
  - Node.js WASM smoke test confirmed `P` cycling (`[1,2,3,4,0]`), `1..5` direct selection (`uWarmPaper = 1.0` strictly in Watercolour with `canvasR = 0.187`, `0.0` in all other 4 styles), `bloomEnabled = 1`, `shaftsEnabled = 1`, corridor shafts (`z = 46`: `uv = [0.5, 0.494]`, `rayActive = 0.65`), inner Origins shafts (`z = -12`: `uv = [0.082, 1.46]`, `rayActive = 0.321`), 180° drag-look attenuation (`rayActive = 0.0`), and 0 bytes linear-memory growth (`18,022,400` bytes).
