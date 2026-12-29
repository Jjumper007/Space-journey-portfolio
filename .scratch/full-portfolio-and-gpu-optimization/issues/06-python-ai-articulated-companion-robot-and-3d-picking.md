# 06: Articulated Companion Robot Kinematics, Gaze Tracking, and 3D Raycast Picking

**What to build:** Visiting the `Python & AI` `Discipline Sanctuary` brings the articulated porcelain-and-cobalt `Companion Robot` to life above its reflecting pool—tracking the visitor's gaze smoothly, breathing with three glowing hover-wave rings, responding to 3D pointer hover and click raycast picking across `Sanctuaries` and actors, and performing its cheerful hop, double-nod, right-arm wave, and expanding pool ripple choreography when clicked in 3D or triggered by Q&A prompt selection.

**Blocked by:** 04: Pre-Interleaved Sanctuary Asset Packer, Progressive Worker Streaming, and Prefix LOD

**Status:** done

- [x] Blood unprojects pointer NDC coordinates against the active camera matrices to perform allocation-free 3D ray-sphere / bounding-volume hover and click hit-testing across `Sanctuaries` and interactive 3D actors, exposing hovered target state in `FramePlan` (so the thin host updates pointer cursor affordances) and dispatching 3D click focus/interaction actions without any JavaScript raycaster.
- [x] Blood computes articulated hierarchical `model_matrix` transforms for all `Companion Robot` layers (`robot_head_solid`, `robot_head_glow`, `robot_torso_solid`, `robot_torso_glow`, `robot_left_arm`, `robot_right_arm`, and `robot_hover_wave_0..2`) plus a procedural expanding reaction ripple ring in the `Python & AI` reflecting pool.
- [x] During idle and inspection, the `Companion Robot` smoothly yaws/pitches its head toward the visitor camera within natural joint limits and modulates hover-wave phase and pool glint intensity; clicking the robot in 3D or selecting any Q&A prompt triggers the 1.6-second reaction envelope (hop, double-nod, right-arm wave, and expanding pool ripple ring) and focuses `Python & AI` if not already inspected.
- [x] Native `blood test` suites verify 3D raycast hit/miss precision, `Companion Robot` joint-angle clamping, deterministic reaction choreography envelopes, and `@budget(max_heap_allocs: 0)`.

## Comments

- Implemented allocation-free 3D pointer unprojection, Entry Portal aperture clipping, `Companion Robot` + `Sanctuary` sphere raycast picking (`HOVER_TARGET_COMPANION_ROBOT = 10`, `HOVER_TARGET_SANCTUARY_BASE = 1..7`), and `ACTION_POINTER_CLICK_3D = 10` click routing in `picking.blood`.
- Implemented articulated `Companion Robot` hierarchical kinematics (`roles 31..39`), damped gaze tracking with strict `[-0.22, +0.22]` rad pitch clamping, hover-wave phase/opacity modulation, pool glint modulation, Point Light Slot 3, and 2 static procedural reaction ripple ring slices (`42` + `36` additive strokes, total `31` registered static slices) in `companion_robot.blood` & `sanctuary_world.blood`.
- Wired `web/host.js` for primary-button `< 6 px` 3D click dispatch on `pointerup` and `canvas.style.cursor` / `canvas.dataset.hoveredTarget` projection from `FramePlan.hovered_target_id` (word `188`), keeping `abi_types.blood` 100% byte-identical.
- Verified with `blood check`, `blood test` (89/89 passed, 0 heap allocs), `blood lint`, `./scripts/build-wasm.sh` (`399,504` bytes, `0` JS imports), and headless Chrome E2E (`0` WebGL/console/page errors, `0` steady-state `vertexAttribPointer` calls, hover `hoveredTarget="10"` + `cursor: pointer`, 3D click Act 3 Q&A transition, and visible wave + pool ripple).
